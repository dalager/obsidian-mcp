import { readFile, writeFile, stat, mkdir } from 'fs/promises';
import { resolve, join, dirname, extname, basename, relative } from 'path';
import { glob } from 'glob';
import {
  ServerConfig,
  VaultConfig,
  FileInfo,
  SearchResult,
  FileMetadata,
} from '../config/types.js';
import { MetadataParser } from './metadata.js';
import {
  ObsidianFile,
  VaultPath,
  ReadFileOptions,
  WriteFileOptions,
  SearchOptions,
  SUPPORTED_TEXT_EXTENSIONS,
} from './types.js';
import { logger } from '../utils/logger.js';

export class VaultManager {
  private config: ServerConfig;
  private maxFileSize: number;

  constructor(config: ServerConfig) {
    this.config = config;
    this.maxFileSize = this.parseFileSize(config.maxFileSize);
    logger.info('VaultManager initialized', {
      maxFileSize: this.maxFileSize,
      maxFileSizeBytes: this.maxFileSize,
      vaultCount: config.vaults.length,
      vaults: config.vaults.map(v => ({ name: v.name, path: v.path })),
      supportedExtensions: config.fileExtensions
    });
  }

  async verifyVaultAccess(): Promise<void> {
    logger.info('Starting vault verification process');

    for (const vault of this.config.vaults) {
      try {
        const timer = logger.startTimer();
        logger.info('Verifying vault access', { vaultName: vault.name, path: vault.path });

        let verificationTarget = '';
        if (vault.allowedPaths && vault.allowedPaths.length > 0) {
          // Use the FULL first allowed path exactly (normalized), not just its first segment
          const raw = vault.allowedPaths[0] ?? '';
            verificationTarget = this.normalizeConfigPath(raw);
          logger.debug('Using allowed path for verification', {
            vaultName: vault.name,
            rawAllowedPath: raw,
            normalizedAllowedPath: verificationTarget
          });
        }

        const vaultPath = this.resolveVaultPath(vault.name, verificationTarget);
        await this.validatePath(vaultPath, true); // allowNonExistent keeps startup tolerant

        // Optionally check existence (non-fatal) of the full allowed path if provided
        if (verificationTarget) {
          try {
            await stat(vaultPath.absolutePath);
            logger.info('Allowed path exists', {
              vaultName: vault.name,
              allowedPath: verificationTarget,
              absolutePath: vaultPath.absolutePath
            });
          } catch (e) {
            logger.warn('Allowed path does not exist (non-fatal)', {
              vaultName: vault.name,
              allowedPath: verificationTarget,
              absolutePath: vaultPath.absolutePath,
              error: (e as Error).message
            });
          }
        }

        logger.info('Vault access verified', {
          vaultName: vault.name,
          path: vaultPath.absolutePath,
          verifiedPath: verificationTarget || 'root'
        });

        // Only enumerate folders beneath the verification target if it exists (avoid noise)
        const folders = await this.getTopFolders(vault.name, 10, verificationTarget);

        timer.done({
          message: 'Vault verification completed',
          vaultName: vault.name,
          foldersFound: folders.length
        });

        if (folders.length > 0) {
          logger.info('Top folders in vault', {
            vaultName: vault.name,
            base: verificationTarget || 'root',
            folders: folders.map(f => ({
              name: f.name,
              path: f.path,
              fileCount: f.fileCount
            }))
          });
        } else {
          logger.warn('No folders found in vault', { vaultName: vault.name, base: verificationTarget || 'root' });
        }

      } catch (error) {
        logger.error('Vault verification failed', {
          vaultName: vault.name,
          path: vault.path,
          error: (error as Error).message
        });
      }
    }

    logger.info('Vault verification process completed');
  }

  private async getTopFolders(vaultName: string, limit: number = 10, directoryPath: string = ''): Promise<Array<{name: string, path: string, fileCount: number}>> {
    const vaultPath = this.resolveVaultPath(vaultName, directoryPath);

    try {
      // Get all directories in the vault
      const pattern = `${vaultPath.absolutePath.replace(/\\/g, '/')}/**/`;
      const allPaths = await glob(pattern, {
        dot: false,
        ignore: ['**/.*', '**/.obsidian/**', '**/node_modules/**']
      });


      logger.debug('Found directories in vault', { 
        vaultName, 
        directoryPath: directoryPath || 'root',
        directoryCount: allPaths.length 
      });


      // Filter to only directories using stat
      const directories = [];
      for (const path of allPaths) {
        try {
          const stats = await stat(path);
          if (stats.isDirectory()) {
            directories.push(path);
          }
        } catch {
          // Ignore inaccessible paths
        }
      }

      // Get folder info with file counts
      const folderInfo = await Promise.all(
        directories.slice(0, limit * 2).map(async (dir) => {
          try {
            const relativePath = relative(vaultPath.absolutePath, dir);
            const name = basename(dir);

            // Count files in this directory (non-recursive)
            const filePattern = join(dir, `*{${this.config.fileExtensions.join(',')}}`).replace(/\\/g, '/');
            const files = await glob(filePattern, {
              nodir: true,
              dot: false
            });

            return {
              name,
              path: relativePath,
              fileCount: files.length,
              fullPath: dir
            };
          } catch {
            return null;
          }
        })
      );

      // Filter out nulls and sort by file count (descending)
      return folderInfo
        .filter((info): info is NonNullable<typeof info> => info !== null)
        .sort((a, b) => b.fileCount - a.fileCount)
        .slice(0, limit)
        .map(({ name, path, fileCount }) => ({ name, path, fileCount }));

    } catch (error) {
      logger.warn('Failed to get folder information', {
        vaultName,
        directoryPath: directoryPath || 'root',
        error: (error as Error).message
      });
      return [];
    }
  }

  async readFile(
    vaultName: string | null,
    filePath: string,
    options: ReadFileOptions = {}
  ): Promise<ObsidianFile> {
    logger.debug('Reading file', { vaultName, filePath, options });

    const vaultPath = this.resolveVaultPath(vaultName, filePath);
    await this.validatePath(vaultPath);

    const stats = await stat(vaultPath.absolutePath);
    if (stats.isDirectory()) {
      logger.error('Attempted to read directory as file', { filePath });
      throw new Error(`Path is a directory: ${filePath}`);
    }

    if (stats.size > this.maxFileSize) {
      logger.warn('File size exceeds limit', {
        filePath,
        fileSize: stats.size,
        maxSize: this.maxFileSize
      });
      throw new Error(`File size exceeds limit: ${stats.size} > ${this.maxFileSize} bytes`);
    }

    const isTextFile = this.isTextFile(vaultPath.absolutePath);
    const file: ObsidianFile = {
      path: vaultPath.relativePath,
      name: basename(vaultPath.absolutePath),
      extension: extname(vaultPath.absolutePath),
      vault: vaultPath.vault,
      size: stats.size,
      created: stats.birthtime,
      modified: stats.mtime,
    };

    if (options.includeContent && isTextFile) {
      logger.debug('Reading file content', { filePath });
      const content = await readFile(vaultPath.absolutePath, 'utf-8');

      if (options.includeFrontmatter && extname(vaultPath.absolutePath) === '.md') {
        logger.debug('Parsing frontmatter', { filePath });
        const parsed = MetadataParser.parseFrontmatter(content);
        file.frontmatter = parsed.frontmatter;
        file.content = parsed.content;
      } else {
        file.content = content;
      }
    }

    logger.info('File read successfully', {
      vaultName,
      filePath,
      size: stats.size,
      isTextFile
    });
    return file;
  }

  async writeFile(
    vaultName: string | null,
    filePath: string,
    content: string,
    options: WriteFileOptions = {}
  ): Promise<ObsidianFile> {
    logger.debug('Writing file', { vaultName, filePath, contentLength: content.length, options });

    if (!this.isTextFile(filePath)) {
      logger.error('Attempted to write to non-text file', { filePath });
      throw new Error('Can only write to text files (markdown, txt)');
    }

    const vaultPath = this.resolveVaultPath(vaultName, filePath);
    await this.validatePath(vaultPath, true);

    if (options.createDirectories) {
      logger.debug('Creating directories', { path: dirname(vaultPath.absolutePath) });
      await mkdir(dirname(vaultPath.absolutePath), { recursive: true });
    }

    let finalContent = content;
    if (options.frontmatter && extname(filePath) === '.md') {
      logger.debug('Serializing frontmatter', { filePath });
      finalContent = MetadataParser.serializeFrontmatter(options.frontmatter, content);
    }

    await writeFile(vaultPath.absolutePath, finalContent, 'utf-8');
    logger.info('File written successfully', {
      vaultName,
      filePath,
      contentLength: finalContent.length
    });

    return this.readFile(vaultName, filePath, { includeContent: true, includeFrontmatter: true });
  }

  async listFiles(vaultName: string | null, directoryPath = ''): Promise<FileInfo[]> {
    logger.debug('Listing files', { vaultName, directoryPath });

    const vaultPath = this.resolveVaultPath(vaultName, directoryPath);
    await this.validatePath(vaultPath);

    const pattern = join(
      vaultPath.absolutePath,
      '**',
      `*{${this.config.fileExtensions.join(',')}}`
    ).replace(/\\/g, '/');
    logger.debug('Using glob pattern', { pattern });

    const files = await glob(pattern, {
      nodir: true,
      dot: false,
      ignore: ['**/.*', '**/.obsidian/**'],
    });

    const fileInfos: FileInfo[] = [];

    for (const filePath of files) {
      try {
        const stats = await stat(filePath);
        const relativePath = relative(this.getVaultPath(vaultPath.vault), filePath);

        const fileInfo: FileInfo = {
          path: relativePath,
          name: basename(filePath),
          extension: extname(filePath),
          size: stats.size,
          mtime: stats.mtime,
          vault: vaultPath.vault,
          isDirectory: false,
        };

        fileInfos.push(fileInfo);
      } catch (error) {
        // Skip files that can't be accessed
        continue;
      }
    }

    logger.info('Files listed successfully', {
      vaultName,
      directoryPath,
      fileCount: fileInfos.length
    });
    return fileInfos.sort((a, b) => a.path.localeCompare(b.path));
  }

  async searchContent(
    query: string,
    vaultName: string | null = null,
    directoryPath = '',
    options: SearchOptions = {}
  ): Promise<SearchResult[]> {
    const timer = logger.startTimer();
    logger.info('Starting content search', {
      query,
      vaultName,
      directoryPath,
      options,
      searchId: `search_${Date.now()}`
    });

    const files = await this.listFiles(vaultName, directoryPath);
    const textFiles = files.filter((file) => SUPPORTED_TEXT_EXTENSIONS.includes(file.extension));

    logger.debug('Filtering to text files', { totalFiles: files.length, textFiles: textFiles.length });

    const results: SearchResult[] = [];
    const flags = options.caseSensitive ? 'g' : 'gi';
    const searchRegex = options.wholeWord
      ? new RegExp(`\\b${this.escapeRegex(query)}\\b`, flags)
      : new RegExp(this.escapeRegex(query), flags);

    for (const file of textFiles) {
      try {
        const obsidianFile = await this.readFile(vaultName, file.path, { includeContent: true });
        if (!obsidianFile.content) continue;

        const lines = obsidianFile.content.split('\n');
        const matches: SearchResult['matches'] = [];

        lines.forEach((line, index) => {
          const lineMatches = [...line.matchAll(searchRegex)];

          for (const match of lineMatches) {
            if (match.index !== undefined) {
              matches.push({
                line: index + 1,
                text: line.trim(),
                start: match.index,
                end: match.index + match[0].length,
              });
            }
          }
        });

        if (matches.length > 0) {
          results.push({ file, matches });

          if (options.maxResults && results.length >= options.maxResults) {
            break;
          }
        }
      } catch (error) {
        logger.warn('Failed to search in file', {
          filePath: file.path,
          error: (error as Error).message
        });
        continue;
      }
    }

    timer.done({ message: 'Content search completed',
      query,
      resultCount: results.length,
      filesSearched: textFiles.length,
      matchingFiles: results.length
    });
    return results;
  }

  async getMetadata(vaultName: string | null, filePath: string): Promise<FileMetadata> {
    const file = await this.readFile(vaultName, filePath, {
      includeContent: extname(filePath) === '.md', // Need content to parse frontmatter
      includeFrontmatter: extname(filePath) === '.md',
    });

    return {
      frontmatter: file.frontmatter || null,
      stats: {
        size: file.size,
        created: file.created,
        modified: file.modified,
      },
      vault: file.vault,
      path: file.path,
    };
  }

  private resolveVaultPath(vaultName: string | null, filePath: string): VaultPath {
    const vault = vaultName ? this.getVaultByName(vaultName) : this.config.vaults[0];
    if (!vault) {
      throw new Error(`Vault not found: ${vaultName || 'default'}`);
    }

    const vaultPath = resolve(vault.path);
    const absolutePath = resolve(vaultPath, filePath);
    const relativePath = relative(vaultPath, absolutePath);

    // Ensure the path is within the vault
    if (relativePath.startsWith('..')) {
      throw new Error(`Path is outside vault: ${filePath}`);
    }

    return {
      vault: vault.name,
      relativePath,
      absolutePath,
    };
  }

  private async validatePath(vaultPath: VaultPath, allowNonExistent = false): Promise<void> {
    const vault = this.getVaultByName(vaultPath.vault);
    if (!vault) {
      throw new Error(`Vault not found: ${vaultPath.vault}`);
    }

    if (vault.allowedPaths && vault.allowedPaths.length > 0) {
      const relativeNormalized = this.normalizeConfigPath(vaultPath.relativePath);
      const isWindows = process.platform === 'win32';
      const relComp = isWindows ? relativeNormalized.toLowerCase() : relativeNormalized;

      const allowedNormalized = vault.allowedPaths.map(p => this.normalizeConfigPath(p));
      const isAllowed = allowedNormalized.some(allowed => {
        const allowedComp = isWindows ? allowed.toLowerCase() : allowed;
        return relComp === allowedComp || relComp.startsWith(allowedComp + '/');
      });

      if (!isAllowed) {
        logger.warn('Path not allowed', {
          vault: vaultPath.vault,
          attemptedPath: vaultPath.relativePath,
          normalizedAttemptedPath: relativeNormalized,
          allowedPathsRaw: vault.allowedPaths,
          allowedPathsNormalized: allowedNormalized,
          platform: process.platform
        });
        throw new Error(`Path not allowed: ${vaultPath.relativePath}`);
      }
    }

    if (!allowNonExistent) {
      try {
        await stat(vaultPath.absolutePath);
      } catch {
        throw new Error(`Path does not exist: ${vaultPath.relativePath}`);
      }
    }
  }

  private getVaultByName(name: string): VaultConfig | undefined {
    return this.config.vaults.find((vault) => vault.name === name);
  }

  private getVaultPath(vaultName: string): string {
    const vault = this.getVaultByName(vaultName);
    if (!vault) {
      throw new Error(`Vault not found: ${vaultName}`);
    }
    return resolve(vault.path);
  }

  private isTextFile(filePath: string): boolean {
    return SUPPORTED_TEXT_EXTENSIONS.includes(extname(filePath).toLowerCase());
  }

  private parseFileSize(sizeStr: string): number {
    const units = { B: 1, KB: 1024, MB: 1024 * 1024, GB: 1024 * 1024 * 1024 };
    const match = sizeStr.match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)$/i);

    if (!match || !match[1] || !match[2]) {
      throw new Error(`Invalid size format: ${sizeStr}`);
    }

    const [, numStr, unit] = match;
    const num = parseFloat(numStr);
    const multiplier = units[unit.toUpperCase() as keyof typeof units];

    return Math.floor(num * multiplier);
  }

  private escapeRegex(string: string): string {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private normalizeConfigPath(p: string): string {
    let s = p.trim();
    // Remove surrounding matching quotes AFTER trimming
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('\'') && s.endsWith('\''))) {
      s = s.slice(1, -1);
    }
    return s
      .replace(/\\/g, '/') // normalize backslashes to forward slashes
      .replace(/^\.\/+/g, '') // remove leading ./
      .replace(/\/+/g, '/') // collapse duplicate slashes
      .replace(/\/$/, ''); // remove single trailing slash
  }
}
