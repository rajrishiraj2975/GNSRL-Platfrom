import assert from "node:assert/strict";
import test from "node:test";

import { createApiClient, type FetchImplementation } from "./index.ts";

test("client joins URLs and supplies the configured access token", async () => {
  let receivedUrl = "";
  let receivedAuthorization = "";
  const fetch: FetchImplementation = async (input, init) => {
    receivedUrl = String(input);
    receivedAuthorization = new Headers(init?.headers).get("authorization") ?? "";
    return new Response(JSON.stringify({ id: "member-1" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  const client = createApiClient({
    baseUrl: "https://api.example.test/v1/",
    fetch,
    getAccessToken: () => "access-token",
  });

  const result = await client.get<{ id: string }>("members/member-1");

  assert.equal(receivedUrl, "https://api.example.test/v1/members/member-1");
  assert.equal(receivedAuthorization, "Bearer access-token");
  assert.deepEqual(result, { ok: true, data: { id: "member-1" } });
});

test("client converts an unsuccessful response into a stable API failure", async () => {
  const client = createApiClient({
    baseUrl: "/api",
    fetch: async () =>
      new Response(JSON.stringify({ detail: "Member was not found" }), { status: 404 }),
  });

  const result = await client.get("/members/missing");

  assert.deepEqual(result, {
    ok: false,
    error: { code: "HTTP_404", message: "Member was not found" },
  });
});

test("client does not permit a request path to replace the configured host", async () => {
  let fetchCalled = false;
  const client = createApiClient({
    baseUrl: "https://api.example.test",
    fetch: async () => {
      fetchCalled = true;
      return new Response(null, { status: 204 });
    },
  });

  const result = await client.get("https://untrusted.example.test/members");

  assert.equal(fetchCalled, false);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.error.code, "NETWORK_ERROR");
});

test("client returns a stable failure when access-token retrieval fails", async () => {
  const client = createApiClient({
    baseUrl: "/api",
    fetch: async () => new Response(null, { status: 204 }),
    getAccessToken: () => {
      throw new Error("Session is unavailable");
    },
  });

  const result = await client.get("members");

  assert.deepEqual(result, {
    ok: false,
    error: { code: "NETWORK_ERROR", message: "Session is unavailable" },
  });
});
