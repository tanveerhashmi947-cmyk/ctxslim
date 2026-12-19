# ctxslim

[![MIT License](https://img.shields.io/badge/license-MIT-green.svg)](https://github.com/tanveerhashmi947-cmyk/ctxslim/blob/main/LICENSE)
[![CI](https://github.com/tanveerhashmi947-cmyk/ctxslim/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/tanveerhashmi947-cmyk/ctxslim/actions/workflows/ci.yml)

ctxslim is a zero-dependency TypeScript CLI that packs local repositories into token-budgeted LLM context using pluggable language pruners.

## Architecture

```mermaid
flowchart LR
    A["CLI: path and flags"] --> B["Walk and filter repository files"]
    B --> C["Apply matching pruners in order"]
    C --> D["Estimate full output (with headers) and skip files that do not fit"]
    D --> E["Packed context to stdout"]
    D --> F["Optional stats to stderr"]
```

## Quickstart

With Node.js 20 or newer, clone the repo and run from its root:

```sh
npm install && npm run build && node dist/src/cli.js . --max-tokens 16000 --stats
```

Replace `.` with the path to the repository you want to pack. Token counts are estimates (roughly one token per four characters); the budget includes file headers and separators. Common sensitive files (such as `.env`, `.env.*`, `.npmrc` and private key files) are excluded even with `--no-prune`. ctxslim does not apply arbitrary `.gitignore` rules or inspect files for secrets, so pack only trusted directories and review the output before sharing.

## CLI flags

| Flag | Description |
| --- | --- |
| `--max-tokens <n>`, `-t <n>` | Set the estimated output token budget. Defaults to `32000`. |
| `--no-prune` | Skip the built-in pruner; the budget still applies. |
| `--stats`, `-s` | Print file counts, estimated tokens, character savings, and budget skips to stderr. |
| `--help`, `-h` | Print usage and exit. |

The bundled TypeScript/JavaScript pruner folds straightforward multiline function bodies. It leaves files unchanged when it cannot safely distinguish literals from code, including JSX/TSX files.

## Add Your Own Plugin (<50 lines)

Create `src/plugins/python-comments.ts`. This example removes full-line Python comments from the context, not from the source files. Like a simple text filter, it is not a parser and can also match lines inside multiline strings.

```ts
import type { ContextPlugin } from "../types.js";

export const pythonComments: ContextPlugin = {
  name: "python-comments",
  description: "Drops Python lines beginning with a comment marker.",
  extensions: [".py"],
  transform(content, _filePath) {
    return content
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("#"))
      .join("\n");
  },
};
```

In `src/cli.ts`, add `import { pythonComments } from "./plugins/python-comments.js";` and change the enabled list to `[typescriptSignaturesPlugin, pythonComments]` (keep the empty list for `--no-prune`). Then rerun `npm run build`. If you call `packRepository` directly, pass your plugin in its `plugins` array instead. List lowercase, dotted extensions, or use `"*"` to match all files.

See [CONTRIBUTING.md](CONTRIBUTING.md) for local checks and PR guidelines.
