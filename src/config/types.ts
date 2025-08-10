import { z } from 'zod';

export const VaultConfigSchema = z.object({
  name: z.string().min(1),
  path: z.string().min(1),
  allowedPaths: z.array(z.string()).optional(),
});

export const ServerConfigSchema = z.object({
  vaults: z.array(VaultConfigSchema).min(1),
  fileExtensions: z.array(z.string()).default(['.md', '.png', '.pdf']),
  maxFileSize: z.string().default('10MB'),
  logLevel: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
  logToFile: z.boolean().default(true),
  verifyVaultsOnStartup: z.boolean().default(true),
  logFolder: z.string().default('logs'),
});

export type VaultConfig = z.infer<typeof VaultConfigSchema>;
export type ServerConfig = z.infer<typeof ServerConfigSchema>;

export interface FileInfo {
  path: string;
  name: string;
  extension: string;
  size: number;
  mtime: Date;
  vault: string;
  isDirectory: boolean;
}

export interface SearchResult {
  file: FileInfo;
  matches: Array<{
    line: number;
    text: string;
    start: number;
    end: number;
  }>;
}

export interface FileMetadata {
  frontmatter?: Record<string, unknown> | null;
  stats: {
    size: number;
    created: Date;
    modified: Date;
  };
  vault: string;
  path: string;
}
