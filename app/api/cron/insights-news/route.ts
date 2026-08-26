import { json, prepareDatabase, processInsightNewsSources } from "../../_backend/bridge";

export const runtime = "nodejs";

export const GET = async (request: Request) => {
  const configured = process.env.CRON_SECRET;
  if (!configured || request.headers.get("authorization") !== `Bearer ${configured}`) {
    return json({ detail: "Cron authorization required" }, 401);
  }
  await prepareDatabase();
  return json({ status: "completed", ...await processInsightNewsSources() });
};
