import { after } from "next/server";
import { handleAdminContentRoutes } from "../../../backend/vercel/adminContentRoutes";
import { handleAdminContentPlacementRoutes } from "../../../backend/vercel/adminContentPlacementRoutes";
import { handleAdminAuditRoutes } from "../../../backend/vercel/adminAuditRoutes";
import { handleAdminEmailRoutes, processDueEmailDeliveries } from "../../../backend/vercel/adminEmailRoutes";
import { handleAdminEmailDeliveryRoutes } from "../../../backend/vercel/adminEmailDeliveryRoutes";
import { handleAdminMembershipRoutes } from "../../../backend/vercel/adminMembershipRoutes";
import { handleAdminRenewalRoutes } from "../../../backend/vercel/adminRenewalRoutes";
import { handleAdminSettingsRoutes } from "../../../backend/vercel/adminSettingsRoutes";
import { handleAdminUserRoutes } from "../../../backend/vercel/adminUserRoutes";
import { handleAdminWorkspaceRoutes } from "../../../backend/vercel/adminWorkspaceRoutes";
import { handleAuthRoutes } from "../../../backend/vercel/authRoutes";
import { handleAdminSetupPasswordRoutes } from "../../../backend/vercel/adminSetupPasswordRoutes";
import { handleAdminSuperAdminRoutes } from "../../../backend/vercel/adminSuperAdminRoutes";
import { handleAdminInsightNewsRoutes } from "../../../backend/vercel/adminInsightNewsRoutes";
import { prepareDatabase, withDatabaseTransaction } from "../../../backend/vercel/database";
import { isDatabaseConfigured, verifyDatabaseConnection } from "../../../backend/vercel/databaseClient";
import { ApiError, handleApiError, json } from "../../../backend/vercel/http";
import { handlePublicRoutes } from "../../../backend/vercel/publicRoutes";
import {
  recordAdminMutation,
  recordFailedAdminMutation,
  requiresCentralMutationAudit,
} from "../../../backend/vercel/auditLog";
import { authorize, type AuthorizedUser } from "../../../backend/vercel/security";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ path?: string[] }> | { path?: string[] };
};

class RollbackResponse extends Error {
  constructor(readonly response: Response) {
    super(`Admin mutation returned HTTP ${response.status}`);
  }
}

const immediateEmailProviderPath = (path: string) => [
  /^admin\/email-settings\/test$/,
  /^admin\/email-messages\/\d+\/test$/,
  /^admin\/contact\/test-email$/,
  /^admin\/email-delivery-settings\/verify$/,
].some((pattern) => pattern.test(path));

const mutatingMethod = (method: string) => ["POST", "PUT", "PATCH", "DELETE"].includes(method);

const scheduleAutomaticEmailDelivery = (request: Request, path: string, response: Response) => {
  if (!response.ok || !mutatingMethod(request.method) || immediateEmailProviderPath(path)) return;
  after(async () => {
    try {
      const result = await processDueEmailDeliveries();
      console.info("GNSRL automatic E-mail worker completed", { path, ...result });
    } catch (error) {
      console.error("GNSRL automatic E-mail worker failed", { path, error });
    }
  });
};

const deploymentTarget = () => process.env.VERCEL
  ? "Vercel"
  : process.env.AWS_REGION || process.env.AWS_EXECUTION_ENV
    ? "AWS"
    : "Self-hosted";

const dispatch = async (request: Request, context: RouteContext) => {
  let path = "";
  try {
    const parameters = await context.params;
    path = (parameters.path ?? []).join("/");
    if (request.method === "GET" && path === "health") {
      const configured = isDatabaseConfigured();
      let connected = false;
      let initialized = false;
      if (configured) {
        try {
          await verifyDatabaseConnection();
          connected = true;
          await prepareDatabase();
          initialized = true;
        } catch (error) {
          console.error("GNSRL database health check failed", error);
        }
      }
      return json({
        status: connected && initialized ? "ok" : "degraded",
        version: "3.5.2",
        build: {
          name: "GNSRL Website",
          release: "v3.5.2",
          date: "2026-08-29",
          target: deploymentTarget(),
        },
        database: {
          configured,
          connected,
          initialized,
        },
      });
    }

    try {
      await prepareDatabase();
    } catch (error) {
      console.error("GNSRL database initialization failed", error);
      throw new ApiError(503, "Database initialization failed. Check the deployment logs and retry.");
    }
    const handlers = [
      handleAuthRoutes,
      handleAdminSetupPasswordRoutes,
      handleAdminSuperAdminRoutes,
      handleAdminAuditRoutes,
      handleAdminWorkspaceRoutes,
      handlePublicRoutes,
      handleAdminUserRoutes,
      handleAdminSettingsRoutes,
      handleAdminContentRoutes,
      handleAdminContentPlacementRoutes,
      handleAdminInsightNewsRoutes,
      handleAdminEmailDeliveryRoutes,
      handleAdminEmailRoutes,
      handleAdminMembershipRoutes,
      handleAdminRenewalRoutes,
    ];
    const handleRoute = async (auditUser?: AuthorizedUser) => {
      for (const handler of handlers) {
        const response = await handler(request, path);
        if (response) {
          if (response.status >= 400 && path.startsWith("admin/")) throw new RollbackResponse(response);
          await recordAdminMutation(request, path, response.status, auditUser);
          return response;
        }
      }
      const missing = json({ detail: "API route not found" }, 404);
      if (path.startsWith("admin/") && ["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
        throw new RollbackResponse(missing);
      }
      return missing;
    };
    if (path.startsWith("admin/") && mutatingMethod(request.method)) {
      // Provider calls stay outside the request-wide transaction. Test delivery
      // commits Audit + outbox first; verification commits its result afterward.
      if (immediateEmailProviderPath(path)) return await handleRoute();
      const response = await withDatabaseTransaction(async () => {
        const auditUser = requiresCentralMutationAudit(request.method, path)
          ? await authorize(request)
          : undefined;
        return handleRoute(auditUser);
      });
      scheduleAutomaticEmailDelivery(request, path, response);
      return response;
    }
    const response = await handleRoute();
    scheduleAutomaticEmailDelivery(request, path, response);
    return response;
  } catch (error) {
    if (error instanceof RollbackResponse) {
      await recordFailedAdminMutation(request, path, error.response.status);
      return error.response;
    }
    const response = handleApiError(error);
    await recordFailedAdminMutation(request, path, response.status);
    return response;
  }
};

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const DELETE = dispatch;
