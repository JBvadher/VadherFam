// The browser and the server must agree on what matches: same cases as backend/tests/test_matching.py.
// Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { match, rank } from "../src/lib/match.ts";

const { cases } = JSON.parse(readFileSync(new URL("../../backend/reference/match_cases.json", import.meta.url), "utf8"));
for (const [text, query, want] of cases) test(`${text} ← ${query}`, () => assert.equal(match(text, query), want));

test("sure matches come first", () =>
  assert.deepEqual(rank(["Himant", "Hemant", "Himat"], String, "hemant"), [{ row: "Hemant", likely: false }, { row: "Himant", likely: true }]));
