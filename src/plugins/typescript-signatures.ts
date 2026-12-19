import type { ContextPlugin } from "../types.js";

const FUNCTION_START = /^\s*(?:export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s*[\w$]+\s*(?:<[^{}]*>)?\s*\([^{}]*\)[^{}]*\{\s*$/;
const SIMPLE_INTERPOLATION = /^[ \t]*[\w$]+(?:\.[\w$]+)*[ \t]*$/;

// Mask non-code spans in place so every brace offset still matches the source.
// If the lightweight scanner cannot distinguish a literal from code, keep the
// original file rather than risk losing unrelated declarations.
function maskLiterals(source: string): string | undefined {
  const mask = source.split("");
  function hide(start: number, end: number): void {
    for (let i = start; i < end; i++) {
      if (mask[i] !== "\n" && mask[i] !== "\r") mask[i] = " ";
    }
  }

  for (let i = 0; i < source.length; ) {
    const start = i;
    const char = source[i++];
    if (char === "/") {
      if (source[i] === "/") {
        while (i < source.length && source[i] !== "\n" && source[i] !== "\r") i++;
      } else if (source[i] === "*") {
        const close = source.indexOf("*/", i + 1);
        if (close < 0) return;
        i = close + 2;
      } else {
        // JavaScript division and regex both start with a slash.
        return;
      }
    } else if (char === '"' || char === "'" || char === "`") {
      let closed = false;
      while (i < source.length) {
        const next = source[i++];
        if (next === "\\") {
          if (source[i] === "\r" && source[i + 1] === "\n") i++;
          i++;
        } else if (next === char) {
          closed = true;
          break;
        } else if (char === "`" && next === "$" && source[i] === "{") {
          const close = source.indexOf("}", i + 1);
          if (close < 0 || !SIMPLE_INTERPOLATION.test(source.slice(i + 1, close))) return;
          i = close + 1;
        } else if (char !== "`" && (next === "\r" || next === "\n")) {
          return;
        }
      }
      if (!closed) return;
    } else {
      continue;
    }
    hide(start, i);
  }
  return mask.join("");
}

export const typescriptSignaturesPlugin: ContextPlugin = {
  name: "typescript-signatures",
  description: "Preserves declarations and folds straightforward multiline function bodies.",
  extensions: [".ts", ".tsx", ".js", ".jsx", ".mts", ".cts"],

  transform(content: string, filePath: string): string {
    if (/\.[jt]sx$/i.test(filePath)) return content;
    const masked = maskLiterals(content);
    if (masked === undefined) return content;

    const edits: Array<{ start: number; end: number }> = [];
    let depth = 0;
    let lineStart = 0;
    let open = -1;
    for (let i = 0; i < masked.length; i++) {
      const char = masked[i];
      if (char === "\n") {
        lineStart = i + 1;
      } else if (char === "{") {
        if (depth === 0 && FUNCTION_START.test(masked.slice(lineStart, i + 1))) {
          const lineEnd = masked.indexOf("\n", i);
          if (lineEnd !== -1 && !masked.slice(i + 1, lineEnd).trim()) open = i;
        }
        depth++;
      } else if (char === "}") {
        if (--depth < 0) return content;
        if (depth === 0 && open !== -1) {
          if (lineStart > open) edits.push({ start: open + 1, end: i });
          open = -1;
        }
      }
    }
    if (depth !== 0) return content;

    let offset = 0;
    const chunks: string[] = [];
    for (const edit of edits) {
      chunks.push(content.slice(offset, edit.start), " /* ... */ ");
      offset = edit.end;
    }
    chunks.push(content.slice(offset));
    return chunks.join("");
  },
};
