/**
 * Deliberate server-only adapter for non-catch-all route handlers.
 * Frontend code must use the public API client and must never import this file.
 */
export { processDueEmailDeliveries } from "../../../backend/vercel/adminEmailRoutes";
export { processInsightNewsSources } from "../../../backend/vercel/insightNewsIngestion";
export {
  firstRow,
  numberValue,
  prepareDatabase,
  stringValue,
} from "../../../backend/vercel/database";
export { json } from "../../../backend/vercel/http";
