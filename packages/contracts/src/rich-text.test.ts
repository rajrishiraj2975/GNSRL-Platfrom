import assert from "node:assert/strict";
import test from "node:test";

import { managedQaHtml, managedRichHtml } from "./rich-text.ts";

test("managed content rejects source typography and unsafe markup", () => {
  const value = '<script>bad()</script><p style="font-family: Arial; font-size: 80px; color: red">Clean</p><span style="font-family: Inter; color: #1268f3">Approved</span>';

  assert.equal(
    managedRichHtml(value),
    "<p>Clean</p><span>Approved</span>",
  );
});

test("managed content retains semantic structure and safe links while locking presentation", () => {
  const value = '<h2 style="font:80px Arial;color:red">Section</h2><p style="text-align:center">Read <a href="https://example.org/source?part=1">the source</a>.</p><table><tbody><tr><th>Item</th><td>Value</td></tr></tbody></table>';
  assert.equal(
    managedRichHtml(value),
    '<h2>Section</h2><p style="text-align:center">Read <a href="https://example.org/source?part=1" target="_blank" rel="noopener noreferrer">the source</a>.</p><table><tbody><tr><th>Item</th><td>Value</td></tr></tbody></table>',
  );
});

test("managed written interviews separate Word questions from answers", () => {
  const value = '<div class="WordSection"><h1>1. First question?</h1><p>First answer.</p><h1>2. Second question?</h1><p>Second answer.</p></div>';

  assert.equal(
    managedQaHtml(value),
    "<h2>First question?</h2><p>First answer.</p><h2>Second question?</h2><p>Second answer.</p>",
  );
});

test("managed written interviews enforce the Q&A type and colour hierarchy", () => {
  const value = '<h1 style="font-family:Arial;font-size:36px;color:#c76800">Question?</h1><p style="font-family:Manrope;font-size:24px;color:#1268f3">Answer.</p><h4 style="color:#a62a2a">A supporting point</h4>';

  assert.equal(
    managedQaHtml(value),
    "<h2>Question?</h2><p>Answer.</p><h3>A supporting point</h3>",
  );
});
