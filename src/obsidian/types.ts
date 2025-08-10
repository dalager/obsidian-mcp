export interface ObsidianFile {
  path: string;
  name: string;
  extension: string;
  vault: string;
  content?: string;
  frontmatter?: Record<string, unknown> | null;
  size: number;
  created: Date;
  modified: Date;
}

export interface VaultPath {
  vault: string;
  relativePath: string;
  absolutePath: string;
}

export interface ReadFileOptions {
  includeContent?: boolean;
  includeFrontmatter?: boolean;
}

export interface WriteFileOptions {
  frontmatter?: Record<string, unknown> | null;
  createDirectories?: boolean;
}

export interface SearchOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  maxResults?: number;
  includeContext?: boolean;
  contextLines?: number;
}

export const SUPPORTED_TEXT_EXTENSIONS = ['.md', '.txt'];
export const SUPPORTED_BINARY_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.pdf'];
export const DEFAULT_EXTENSIONS = [...SUPPORTED_TEXT_EXTENSIONS, ...SUPPORTED_BINARY_EXTENSIONS];
