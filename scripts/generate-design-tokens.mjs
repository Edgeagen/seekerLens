import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const sourcePath = path.join(repoRoot, "mobile/shared/design-tokens.json");
const outputPath = path.join(repoRoot, "landing/styles/tokens.css");
const checkOnly = process.argv.includes("--check");

function kebabCase(value) {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function cssValue(pathParts, value) {
  if (typeof value !== "number")
    return value.replace(/#[\da-f]{3,8}/gi, (hex) => hex.toLowerCase());
  const [group, key] = pathParts;
  if (group === "motion") return `${value}ms`;
  if (group === "font" && key === "displayTracking") return `${value}px`;
  return `${value}px`;
}

function flattenTokens(tokens, parent = []) {
  return Object.entries(tokens).flatMap(([key, value]) => {
    const parts = [...parent, key];
    if (typeof value === "object" && value !== null)
      return flattenTokens(value, parts);
    return [[parts.join("-"), cssValue(parts, value)]];
  });
}

export function renderDesignTokensCss(tokens) {
  const declarations = flattenTokens(tokens)
    .map(([name, value]) => `  --sl-${kebabCase(name)}: ${value};`)
    .join("\n");
  return `/* Generated from mobile/shared/design-tokens.json. Do not edit by hand. */\n:root {\n${declarations}\n}\n`;
}

const tokens = JSON.parse(await readFile(sourcePath, "utf8"));
const css = renderDesignTokensCss(tokens);

if (checkOnly) {
  const existing = await readFile(outputPath, "utf8").catch(() => "");
  if (existing !== css) {
    console.error(
      "Landing CSS tokens are stale. Run: node scripts/generate-design-tokens.mjs",
    );
    process.exitCode = 1;
  }
} else {
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, css);
}
