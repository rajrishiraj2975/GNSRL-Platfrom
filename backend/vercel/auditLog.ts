import { execute } from "./database";
import { authorize, type AuthorizedUser } from "./security";
import { requestTimezone } from "./transactionalEvents";

type AuditDetails = {
  action: string;
  area: string;
  summary: string;
  method?: string;
  path?: string;
  targetId?: string;
  statusCode?: number;
};

const areaLabels: Record<string, string> = {
  "account-approvals": "Account Approvals",
  contact: "Contact Details",
  "contact-enquiries": "Contact Enquiries",
  content: "Content",
  "document-uploads": "Document Library",
  "email-message-purposes": "E-mail Purposes",
  "email-messages": "E-mail Messages",
  "email-delivery-settings": "E-mail Delivery",
  legal: "Legal Pages",
  "member-lists": "Member Lists",
  members: "Members",
  "membership-form": "Membership Form",
  "membership-id": "Member IDs",
  "membership-requests": "Applications",
  "insight-news-sources": "Insight News Sources",
  partnerships: "Partners",
  "password-resets": "Password Resets",
  profile: "Admin Profile",
  "publication-categories": "Library Categories",
  roles: "Roles",
  social: "Social Links",
  "ui-settings": "Admin Settings",
  uploads: "Media Library",
  users: "Admin Users",
};

const cleanName = (user: Pick<AuthorizedUser, "full_name" | "username">) => user.full_name.trim() || user.username;

export const transactionallyAuditedPath = (path: string) => [
  /^admin\/content-placements(?:\/|$)/,
  /^admin\/renewals(?:\/|$)/,
  /^admin\/email-settings$/,
  /^admin\/email-settings\/test$/,
  /^admin\/email-delivery-settings(?:\/verify)?$/,
  /^admin\/email-messages\/\d+\/test$/,
  /^admin\/contact\/test-email$/,
  /^admin\/(?:account-approvals|password-resets)\/\d+\/(?:approve|reject)$/,
  /^admin\/partnerships$/,
  /^admin\/contact$/,
  /^admin\/contact-enquiries\/\d+$/,
  /^admin\/social\/[^/]+$/,
  /^admin\/legal\/[^/]+$/,
  /^admin\/super-admins(?:\/|$)/,
  /^admin\/users\/\d+\/roles$/,
  /^admin\/membership-requests\/\d+\/(?:approve|reject)$/,
  /^admin\/members\/\d+\/(?:activation|restore)$/,
].some((pattern) => pattern.test(path));

export const requiresCentralMutationAudit = (method: string, path: string) => (
  path.startsWith("admin/")
  && !path.startsWith("admin/audit-logs")
  && !transactionallyAuditedPath(path)
  && ["POST", "PUT", "PATCH", "DELETE"].includes(method)
);

const actionFor = (method: string, segments: string[]) => {
  const operation = segments.at(-1) ?? "";
  const special: Record<string, string> = {
    activation: "Changed status",
    approve: "Approved",
    delete: "Deleted",
    email: "Changed E-mail",
    order: "Reordered",
    placement: "Changed placement",
    reject: "Rejected",
    restore: "Recovered",
    return: "Returned",
    roles: "Changed roles",
    visibility: "Changed visibility",
  };
  if (special[operation]) return special[operation];
  if (segments.includes("change-request")) return "Requested change";
  if (segments.includes("uploads")) return "Uploaded";
  if (method === "DELETE") return "Deleted";
  if (method === "PUT" || method === "PATCH") return "Updated";
  return "Created";
};

const describeMutation = (user: AuthorizedUser, method: string, path: string) => {
  const segments = path.split("/").filter(Boolean);
  const resource = segments[1] ?? "admin";
  const area = areaLabels[resource] ?? resource.replaceAll("-", " ");
  const action = actionFor(method, segments);
  const targetId = segments.find((segment) => /^\d+$/.test(segment)) ?? "";
  const target = targetId ? ` #${targetId}` : "";
  return {
    action,
    area,
    summary: `${cleanName(user)} ${action.toLowerCase()} ${area}${target}.`,
    targetId,
  };
};

export const recordAudit = async (
  user: Pick<AuthorizedUser, "id" | "username" | "full_name">,
  details: AuditDetails,
  timezone = "UTC",
) => {
  await execute(
    `INSERT INTO admin_audit_logs(
      actor_user_id, actor_name, actor_email, action, area, summary,
      http_method, request_path, target_id, status_code, actor_timezone
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      cleanName(user),
      user.username,
      details.action,
      details.area,
      details.summary,
      details.method ?? "",
      details.path ?? "",
      details.targetId ?? "",
      details.statusCode ?? 200,
      timezone,
    ],
  );
};

export const recordAdminMutation = async (
  request: Request,
  path: string,
  statusCode: number,
  authorizedUser?: AuthorizedUser,
) => {
  if (!requiresCentralMutationAudit(request.method, path) || statusCode >= 400) return;
  const user = authorizedUser ?? await authorize(request);
  const description = describeMutation(user, request.method, path);
  await recordAudit(user, { ...description, method: request.method, path, statusCode }, requestTimezone(request));
};

export const recordFailedAdminMutation = async (request: Request, path: string, statusCode: number) => {
  if (!path.startsWith("admin/") || path.startsWith("admin/audit-logs")) return;
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method) || statusCode < 400) return;
  try {
    const user = await authorize(request);
    const description = describeMutation(user, request.method, path);
    await recordAudit(user, {
      ...description,
      action: `Failed: ${description.action}`,
      summary: `${cleanName(user)} attempted to ${description.action.toLowerCase()} ${description.area}${description.targetId ? ` #${description.targetId}` : ""}; the action was not completed.`,
      method: request.method,
      path,
      statusCode,
    }, requestTimezone(request));
  } catch {
    // Requests without a valid active administrator cannot be attributed safely.
  }
};
