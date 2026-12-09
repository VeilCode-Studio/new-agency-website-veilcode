import test from "node:test";
import assert from "node:assert/strict";
import { matchesRecordVersion } from "../lib/mcp/version.ts";

test("MCP versions preserve DB Date milliseconds while still rejecting stale edits", () => {
  const version = "2026-12-09T15:35:39.510Z";
  const databaseValue = new Date(version);
  // Regression: coercing the DB Date through String used to drop .510 and reject a fresh read.
  assert.notEqual(new Date(String(databaseValue)).getTime(), databaseValue.getTime());
  assert.equal(matchesRecordVersion(databaseValue, version), true);
  assert.equal(matchesRecordVersion(version, version), true);
  assert.equal(matchesRecordVersion(new Date("2026-12-09T15:35:39.511Z"), version), false);
  assert.equal(matchesRecordVersion(databaseValue, "2026-12-09T15:35:39.000Z"), false);
  assert.equal(matchesRecordVersion("invalid", version), false);
  assert.equal(matchesRecordVersion(databaseValue, "invalid"), false);
});
