import { z } from 'zod';
import { VaultManager } from '../obsidian/vault.js';

const WriteFileSchema = z.object({
  vault_name: z.string().optional(),
  file_path: z.string(),
  content: z.string(),
  frontmatter: z.record(z.unknown()).optional().nullable(),
  create_directories: z.boolean().default(true),
});

export type WriteFileArgs = z.infer<typeof WriteFileSchema>;

export class WriteFileTool {
  constructor(private vaultManager: VaultManager) {}

  get name(): string {
    return 'write_file';
  }

  get description(): string {
    return 'Create or update a markdown file with optional frontmatter';
  }

  get inputSchema(): typeof WriteFileSchema {
    return WriteFileSchema;
  }

  async execute(args: unknown) {
    const { vault_name, file_path, content, frontmatter, create_directories } =
      WriteFileSchema.parse(args);

    try {
      const file = await this.vaultManager.writeFile(vault_name || null, file_path, content, {
        frontmatter: frontmatter || null,
        createDirectories: create_directories,
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                success: true,
                file: {
                  path: file.path,
                  name: file.name,
                  vault: file.vault,
                  size: file.size,
                  modified: file.modified.toISOString(),
                },
                message: 'File written successfully',
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error writing file: ${(error as Error).message}`,
          },
        ],
        isError: true,
      };
    }
  }
}
