#!/usr/bin/env node
import { parseArgs } from "node:util";
import { formatPackedFile, packRepository } from "./core/engine.js";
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
  const rawMaxTokens = values["max-tokens"] ?? "32000";
  const maxTokens = Number(rawMaxTokens);
  if (!/^[0-9]+$/.test(rawMaxTokens) || !Number.isSafeInteger(maxTokens) || maxTokens <= 0) {
    process.stderr.write("Error: --max-tokens must be a positive integer.\n");
    process.exitCode = 1;
    return;
  }

  const plugins = values["no-prune"] ? [] : [typescriptSignaturesPlugin];
  const result = await packRepository({ rootDir, maxTokens, plugins });

  for (const file of result.files) {
    process.stdout.write(formatPackedFile(file));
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
