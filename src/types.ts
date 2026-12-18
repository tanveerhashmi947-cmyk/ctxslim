export interface ContextPlugin {
  readonly name: string;
  readonly description: string;
  readonly extensions: readonly string[];
  transform(content: string, filePath: string): string;
}

export interface PackedFile {
  relativePath: string;
  originalChars: number;
  packedChars: number;
  estimatedTokens: number;
  appliedPlugins: string[];
  content: string;
}

export interface PackOptions {
  rootDir: string;
  maxTokens: number;
  ignoreDirs?: string[];
  plugins: ContextPlugin[];
}

export interface PackResult {
  files: PackedFile[];
  totalTokens: number;
  skippedByBudget: string[];
  savedPercent: number;
}
