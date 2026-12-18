import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { packRepository } from "../src/core/engine.js";
import { typescriptSignaturesPlugin } from "../src/plugins/typescript-signatures.js";

describe("typescriptSignaturesPlugin", () => {
  it("preserves interfaces and collapses exported function bodies", () => {
    const sample = `
export interface User {
  id: string;
  email: string;
}

export function formatUser(u: User): string {
  const clean = u.email.trim().toLowerCase();
  return \`\${u.id}:\${clean}\`;
}
`;
    const pruned = typescriptSignaturesPlugin.transform(sample, "user.ts");
    assert.match(pruned, /export interface User/);
    assert.match(pruned, /email: string;/);
    assert.match(pruned, /export function formatUser\(u: User\): string \{ \/\* \.\.\. \*\/ \}/);
    assert.doesNotMatch(pruned, /trim\(\)\.toLowerCase\(\)/);
  });
});

describe("packRepository", () => {
  it("respects maxTokens budget and calculates savings", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "ctxslim-"));
    try {
      await writeFile(
        path.join(tmpDir, "a.ts"),
        "export function heavy(): number {\n" + "  const x = 1;\n".repeat(40) + "  return 1;\n}\n"
      );
      await writeFile(path.join(tmpDir, "b.ts"), "export const SMALL = true;\n");

      const res = await packRepository({
        rootDir: tmpDir,
        maxTokens: 200,
        plugins: [typescriptSignaturesPlugin],
      });

      assert.equal(res.files.length, 2);
      assert.ok(res.savedPercent > 50, `Expected >50% savings, got ${res.savedPercent}%`);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
