import { z } from 'zod';
import { VaultManager } from '../obsidian/vault.js';
import { logger } from '../utils/logger.js';

const ReadFileSchema = z.object({
  vault_name: z.string().optional(),
  file_path: z.string(),
  include_content: z.boolean().default(true),
  include_frontmatter: z.boolean().default(true),
});

export type ReadFileArgs = z.infer<typeof ReadFileSchema>;

export class ReadFileTool {
  constructor(private vaultManager: VaultManager) {}

  get name(): string {
    return 'read_file';
  }

  get description(): string {
    return 'Read content from a markdown file or get metadata from binary files (png, pdf)';
  }

  get inputSchema(): typeof ReadFileSchema {
    return ReadFileSchema;
  }

  async execute(args: unknown) {
    const { vault_name, file_path, include_content, include_frontmatter } =
      ReadFileSchema.parse(args);

    const operationId = `read_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const timer = logger.startTimer();
    
    logger.info('Executing read_file tool', {
      operationId,
      vault_name,
      file_path,
      include_content,
      include_frontmatter,
      tool: 'read_file'
    });

    try {
      const file = await this.vaultManager.readFile(vault_name || null, file_path, {
        includeContent: include_content,
        includeFrontmatter: include_frontmatter,
      });

      if (file.content !== undefined) {
        // Text file - return full content
        timer.done({
          message: 'read_file tool completed successfully',
          operationId,
          file_path,
          vault_name,
          file_size: file.size,
          content_length: file.content.length,
          has_frontmatter: !!file.frontmatter,
          result_type: 'text_file'
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  file: {
                    path: file.path,
                    name: file.name,
                    vault: file.vault,
                    size: file.size,
                    modified: file.modified.toISOString(),
                    extension: file.extension,
                  },
                  content: file.content,
                  frontmatter: file.frontmatter || null,
                },
                null,
                2
              ),
            },
          ],
        };
      } else {
        // Binary file - return metadata only
        timer.done({
          message: 'read_file tool completed successfully',
          operationId,
          file_path,
          vault_name,
          file_size: file.size,
          result_type: 'binary_file'
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  file: {
                    path: file.path,
                    name: file.name,
                    vault: file.vault,
                    size: file.size,
                    modified: file.modified.toISOString(),
                    extension: file.extension,
                  },
                  message: 'Binary file - content not available as text',
                  frontmatter: null,
                },
                null,
                2
              ),
            },
          ],
        };
      }
    } catch (error) {
      logger.error('read_file tool failed', {
        operationId,
        file_path,
        vault_name,
        error: (error as Error).message,
        stack: (error as Error).stack,
        tool: 'read_file'
      });

      return {
        content: [
          {
            type: 'text',
            text: `Error reading file: ${(error as Error).message}`,
          },
        ],
        isError: true,
      };
    }
  }
}
