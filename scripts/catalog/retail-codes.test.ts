import test from "node:test";
import assert from "node:assert/strict";
import { loadBevRows } from "./catalog.ts";
import { checkRetailSeed, validateRetailCodes } from "./retail-codes.ts";

const rows = loadBevRows();
test("every dated package has evidence and maps to a real drink in the SQL seed", () => {
  assert.deepEqual(checkRetailSeed(rows), []);
});
test("reject unknown, repeated and invalid codes, missing evidence and drift", () => {
  const pkg = { slug: "unknown", code: "049000000450", pack: "", source: "" };
  const errors = validateRetailCodes(rows, [pkg, pkg, { ...pkg, code: "049000000451" }], "");
  for (const message of ["Unknown product", "Missing evidence", "Seed mismatch", "count differs",
    "Bad or repeated code 049000000450", "Bad or repeated code 049000000451"]) {
    assert.ok(errors.some(error => error.includes(message)), message);
  }
});
