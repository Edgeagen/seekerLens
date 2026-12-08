import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const cssPath = path.join(repoRoot, "landing/styles/primitives.css");
const generatorPath = path.join(repoRoot, "scripts/generate-design-tokens.mjs");

test("landing CSS is generated from canonical design tokens", () => {
  execFileSync(process.execPath, [generatorPath, "--check"]);
});

test("landing primitives include visible keyboard focus and reduced-motion support", async () => {
  const css = await readFile(cssPath, "utf8");
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.sl-button:active\s*\{\s*transform:\s*none/s);
});
