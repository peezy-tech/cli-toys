import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("generated bindings describe the upstream CLI surface", async () => {
  const source = await readFile(new URL("../src/generated/cli-utility-bindings.ts", import.meta.url), "utf8");
  assert.match(source, /CLI_UTILITY_VERSION = "\d+\.\d+\.\d+"/);
  assert.match(source, /"dump-bindings"/);
  assert.match(source, /generated TypeScript bindings/);
});
