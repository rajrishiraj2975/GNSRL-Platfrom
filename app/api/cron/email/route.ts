import { json, prepareDatabase, processDueEmailDeliveries } from "../../_backend/bridge";

export const runtime = "nodejs";

export const GET = async (request: Request) => {
  const configured = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!configured || authorization !== `Bearer ${configured}`) {
    return json({ detail: "Cron authorization required" }, 401);
  }
  await prepareDatabase();
  const result = await processDueEmailDeliveries();
  return json({ status: "completed", ...result });
};
