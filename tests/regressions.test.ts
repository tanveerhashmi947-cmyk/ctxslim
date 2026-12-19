import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { estimateTokens } from "../src/core/engine.js";
import { typescriptSignaturesPlugin } from "../src/plugins/typescript-signatures.js";

const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));

function run(root: string, ...args: string[]) {
  const result = spawnSync(process.execPath, [cli, root, ...args], { encoding: "utf8" });
  assert.ifError(result.error);
  return result;
}

async function fixture(test: (root: string) => Promise<void>): Promise<void> {
  const root = await mkdtemp(path.join(os.tmpdir(), "ctxslim-check-"));
  try {
    await test(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

it("omits common sensitive files in root and subfolders, even without pruning", async () => {
  await fixture(async (root) => {
    await mkdir(path.join(root, "nested"));
    for (const file of [".env", "nested/.env.local", "nested/.dev.vars", ".npmrc", "nested/private.PEM"]) {
      await writeFile(path.join(root, file), "FAKE_TEST_MARKER=not-a-secret");
    }
    await writeFile(path.join(root, "nested", "public.txt"), "regular content");

    for (const args of [[], ["--no-prune"]]) {
      const result = run(root, ...args, "--stats");
      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /regular content/);
      assert.doesNotMatch(result.stdout, /FAKE_TEST_MARKER/);
      assert.match(result.stderr, /files=1\b/);
    }
  });
});

it("rejects non-integer, non-positive and unsafe budget values", async () => {
  await fixture(async (root) => {
    for (const bad of ["12abc", "1.5", "1e3", "0", "-1", "9007199254740992", ""]) {
      const result = run(root, `--max-tokens=${bad}`);
      assert.equal(result.status, 1, bad);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /must be a positive integer/);
    }
    assert.equal(run(root, "--max-tokens", "0012").status, 0);
  });
});

it("counts headers, file names and separators in the stdout budget and reported stats", async () => {
  await fixture(async (root) => {
    await writeFile(path.join(root, "a.txt"), "a");
    await writeFile(path.join(root, "b.txt"), "b");
    const tiny = run(root, "--max-tokens", "1", "--stats");
    assert.equal(tiny.status, 0);
    assert.equal(tiny.stdout, "");
    assert.match(tiny.stderr, /files=0 tokens=0 saved=0% skipped=2/);

    const full = run(root, "--max-tokens", "500", "--stats");
    const fullBudget = estimateTokens(full.stdout);
    assert.match(full.stdout, /=== FILE: a\.txt/);
    assert.match(full.stdout, /=== FILE: b\.txt/);
    assert.match(full.stderr, new RegExp(`tokens=${fullBudget}\\b`));

    const exact = run(root, "--max-tokens", String(fullBudget), "--stats");
    assert.equal(exact.stdout, full.stdout);
    const reduced = run(root, "--max-tokens", String(fullBudget - 1), "--stats");
    assert.ok(estimateTokens(reduced.stdout) <= fullBudget - 1);
    assert.match(reduced.stderr, /skipped=1\b/);
  });
});

it("preserves exports after literal and comment braces while folding a function body", () => {
  const source = [
    'export const open = "{";',
    "export function keep(): number {",
    '  /* the braces } and { are not code */',
    '  const close = "}"; // {',
    "  return close.length;",
    "}",
    "export const second = 42;",
  ].join("\n");
  const packed = typescriptSignaturesPlugin.transform(source, "example.ts");
  assert.match(packed, /export const open = "\{";/);
  assert.match(packed, /export function keep\(\): number \{ \/\* \.\.\. \*\/ \}/);
  assert.match(packed, /export const second = 42;/);
  assert.doesNotMatch(packed, /return close/);
});

it("keeps ambiguous regex, nested templates, and JSX unmodified", () => {
  for (const [filename, content] of [
    ["example.ts", "export const re = /{/;\nexport const second = 42;"],
    ["example.ts", 'export const nested = `${`nested`}`;\nexport const second = 42;'],
    ["example.tsx", "export const view = <main>{1}</main>;"],
  ]) {
    assert.equal(typescriptSignaturesPlugin.transform(content, filename), content);
  }
});
