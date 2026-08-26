import assert from "node:assert/strict";
import test from "node:test";

import { isApiFailure, isApiSuccess, type ApiResult } from "./index.ts";

test("API result guards identify success and failure without changing payloads", () => {
  const success: ApiResult<{ id: string }> = { ok: true, data: { id: "member-1" } };
  const failure: ApiResult<never> = {
    ok: false,
    error: { code: "MEMBER_NOT_FOUND", message: "Member was not found" },
  };

  assert.equal(isApiSuccess(success), true);
  assert.equal(isApiFailure(success), false);
  assert.equal(isApiSuccess(failure), false);
  assert.equal(isApiFailure(failure), true);
  assert.deepEqual(success.data, { id: "member-1" });
});
