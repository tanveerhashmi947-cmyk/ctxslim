import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { ContextPlugin, PackedFile, PackOptions, PackResult } from "../types.js";

const DEFAULT_IGNORE = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  ".next",
  "coverage",
  "__pycache__",
  ".venv",
]);

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

async function walkFiles(dir: string, ignore: Set<string>): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    if (ignore.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      results.push(...(await walkFiles(fullPath, ignore)));
    } else if (entry.isFile()) {
      const info = await stat(fullPath);
      if (info.size <= 512 * 1024) {
        results.push(fullPath);
      }
    }
  }

  return results.sort();
}

export async function packRepository(options: PackOptions): Promise<PackResult> {
  const ignore = new Set([...DEFAULT_IGNORE, ...(options.ignoreDirs ?? [])]);
  const absoluteFiles = await walkFiles(path.resolve(options.rootDir), ignore);

  const packed: PackedFile[] = [];
  const skippedByBudget: string[] = [];
  let totalTokens = 0;
  let totalOriginalChars = 0;
  let totalPackedChars = 0;

  for (const fullPath of absoluteFiles) {
    const ext = path.extname(fullPath).toLowerCase();
    const matchingPlugins: ContextPlugin[] = options.plugins.filter((p) =>
      p.extensions.includes(ext) || p.extensions.includes("*")
    );

    const raw = await readFile(fullPath, "utf8");
    if (raw.includes("\u0000")) continue;

    let transformed = raw;
    const appliedPlugins: string[] = [];

    for (const plugin of matchingPlugins) {
      transformed = plugin.transform(transformed, fullPath);
      appliedPlugins.push(plugin.name);
    }

    const relativePath = path.relative(options.rootDir, fullPath);
    const fileTokens = estimateTokens(transformed);

    if (totalTokens + fileTokens > options.maxTokens) {
      skippedByBudget.push(relativePath);
      continue;
    }

    totalTokens += fileTokens;
    totalOriginalChars += raw.length;
    totalPackedChars += transformed.length;

    packed.push({
      relativePath,
      originalChars: raw.length,
      packedChars: transformed.length,
      estimatedTokens: fileTokens,
      appliedPlugins,
      content: transformed,
    });
  }

  const savedPercent =
    totalOriginalChars === 0
      ? 0
      : Math.max(0, Math.round(((totalOriginalChars - totalPackedChars) / totalOriginalChars) * 100));

  return { files: packed, totalTokens, skippedByBudget, savedPercent };
}
