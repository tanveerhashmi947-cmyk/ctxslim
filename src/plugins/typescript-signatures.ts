import type { ContextPlugin } from "../types.js";

const KEEP_PREFIXES = [
  "import ",
  "export ",
  "interface ",
  "type ",
  "enum ",
  "class ",
  "abstract class ",
  "declare ",
];

export const typescriptSignaturesPlugin: ContextPlugin = {
  name: "typescript-signatures",
  description: "Preserves imports, exports, types, and top-level signatures while collapsing function bodies.",
  extensions: [".ts", ".tsx", ".js", ".jsx", ".mts", ".cts"],

  transform(content: string): string {
    const lines = content.split("\n");
    const output: string[] = [];
    let braceDepth = 0;
    let inInterfaceOrType = false;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith("//")) continue;

      if (braceDepth === 0) {
        const startsTypeBlock = /^(export\s+)?(interface|type|enum)\s+/.test(trimmed);
        if (startsTypeBlock) inInterfaceOrType = true;

        const shouldKeep =
          inInterfaceOrType ||
          KEEP_PREFIXES.some((prefix) => trimmed.startsWith(prefix)) ||
          trimmed.startsWith("/**") ||
          trimmed.startsWith("*");

        const opens = (trimmed.match(/\{/g) ?? []).length;
        const closes = (trimmed.match(/\}/g) ?? []).length;

        if (shouldKeep) {
          if (!inInterfaceOrType && opens > closes) {
            output.push(rawLine.replace(/\{[^}]*$/, "{ /* ... */ }"));
          } else {
            output.push(rawLine);
          }
        }

        braceDepth = Math.max(0, braceDepth + opens - closes);
        if (braceDepth === 0) inInterfaceOrType = false;
      } else {
        const opens = (trimmed.match(/\{/g) ?? []).length;
        const closes = (trimmed.match(/\}/g) ?? []).length;
        if (inInterfaceOrType) {
          output.push(rawLine);
        }
        braceDepth = Math.max(0, braceDepth + opens - closes);
        if (braceDepth === 0) inInterfaceOrType = false;
      }
    }

    return output.join("\n").trim();
  },
};
