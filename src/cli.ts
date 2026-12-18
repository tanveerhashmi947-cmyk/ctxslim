#!/usr/bin/env node
import { parseArgs } from "node:util";
import { packRepository } from "./core/engine.js";
import { typescriptSignaturesPlugin } from "./plugins/typescript-signatures.js";

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "max-tokens": { type: "string", short: "t", default: "32000" },
      "no-prune": { type: "boolean", default: false },
      stats: { type: "boolean", short: "s", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help) {
    process.stdout.write(
      "Usage: ctxslim [dir] [--max-tokens 32000] [--no-prune] [--stats]\n"
    );
    return;
  }

  const rootDir = positionals[0] ?? ".";
  const maxTokens = Number.parseInt(values["max-tokens"] ?? "32000", 10);
  if (Number.isNaN(maxTokens) || maxTokens <= 0) {
    process.stderr.write("Error: --max-tokens must be a positive integer.\n");
    process.exitCode = 1;
    return;
  }

  const plugins = values["no-prune"] ? [] : [typescriptSignaturesPlugin];
  const result = await packRepository({ rootDir, maxTokens, plugins });

  for (const file of result.files) {
    process.stdout.write(`=== FILE: ${file.relativePath} (${file.estimatedTokens} tok) ===\n`);
    process.stdout.write(`${file.content}\n\n`);
  }

  if (values.stats) {
    process.stderr.write(
      `[ctxslim] files=${result.files.length} tokens=${result.totalTokens} saved=${result.savedPercent}% skipped=${result.skippedByBudget.length}\n`
    );
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`Fatal: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
