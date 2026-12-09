import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePageNumber, safeRedirectTarget } from "./search-params";

test("search-params: normalizePageNumber 将非法或非正页码安全收敛为 1", () => {
  assert.equal(normalizePageNumber(undefined), 1);
  assert.equal(normalizePageNumber(null), 1);
  assert.equal(normalizePageNumber(Number.NaN), 1);
  assert.equal(normalizePageNumber(0), 1);
  assert.equal(normalizePageNumber(-5), 1);
  assert.equal(normalizePageNumber(1), 1);
  assert.equal(normalizePageNumber(3.8), 3);
});

test("search-params: safeRedirectTarget 仅放行站内相对路径并阻断开放重定向", () => {
  assert.equal(safeRedirectTarget(null), "/");
  assert.equal(safeRedirectTarget(""), "/");
  assert.equal(safeRedirectTarget("   "), "/");
  assert.equal(safeRedirectTarget("/posts/hello-dimo"), "/posts/hello-dimo");
  assert.equal(safeRedirectTarget("/posts/hello?cp=2"), "/posts/hello?cp=2");
  assert.equal(safeRedirectTarget("https://evil.com/phish"), "/");
  assert.equal(safeRedirectTarget("http://evil.com"), "/");
  assert.equal(safeRedirectTarget("//evil.com/steal"), "/");
  assert.equal(safeRedirectTarget("/\\evil.com"), "/");
  assert.equal(safeRedirectTarget("javascript:alert(1)"), "/");
});
