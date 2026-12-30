import assert from "node:assert/strict";
import { test } from "node:test";
import { countWaiting, NONE, total } from "../src/lib/waiting.ts";

const lists = {
  members: [{ role: "pending" }, { role: "member" }, { role: "blocked" }],
  feedback: [{ kind: "admin_request", status: "open" }, { kind: "admin_request", status: "done" }, { kind: "report", status: "open" }],
  posts: [{}, {}],
  volunteers: [],
  help: [{ status: "pending" }, { status: "approved" }],
};

test("counts only what is still waiting", () => {
  const w = countWaiting(lists);
  assert.deepEqual(w, { signups: 1, adminRequests: 1, messages: 1, posts: 2, volunteers: 0, help: 1 });
  assert.equal(total(w), 6);
  assert.equal(total(NONE), 0);
});

test("a list that failed to load keeps its earlier count", () =>
  assert.deepEqual(countWaiting({ members: [], posts: [] }, countWaiting(lists)), { signups: 0, adminRequests: 1, messages: 1, posts: 0, volunteers: 0, help: 1 }));
