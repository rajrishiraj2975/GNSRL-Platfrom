import { createHash } from "node:crypto";
import { firstRow, numberValue, prepareDatabase, stringValue } from "../../_backend/bridge";

export const runtime = "nodejs";

export const GET = async (_request: Request, context: { params: Promise<{ token: string }> }) => {
  await prepareDatabase();
  const { token } = await context.params;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const archive = await firstRow(
    "SELECT * FROM audit_archives WHERE download_token_hash = ? AND datetime(expires_at) > CURRENT_TIMESTAMP",
    [tokenHash],
  );
  if (!archive) return new Response("This Audit archive link is invalid or expired.", { status: 410 });
  const body = Buffer.from(stringValue(archive.content_base64), "base64");
  return new Response(body, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${stringValue(archive.file_name).replaceAll('"', "")}"`,
      "Content-Length": String(numberValue(archive.byte_size)),
      "Content-Type": stringValue(archive.mime_type) || "application/zip",
      "X-Content-Type-Options": "nosniff",
    },
  });
};
