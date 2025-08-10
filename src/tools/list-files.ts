import { z } from 'zod';
import { VaultManager } from '../obsidian/vault.js';

const ListFilesSchema = z.object({
  vault_name: z.string().optional(),
  directory_path: z.string().default(''),
});

export type ListFilesArgs = z.infer<typeof ListFilesSchema>;

export class ListFilesTool {
  constructor(private vaultManager: VaultManager) {}

  get name(): string {
    return 'list_files';
  }

  get description(): string {
    return 'List files in a vault directory with filtering by supported extensions';
  }

  get inputSchema(): typeof ListFilesSchema {
    return ListFilesSchema;
  }

  async execute(args: unknown) {
    const { vault_name, directory_path } = ListFilesSchema.parse(args);

    try {
      const files = await this.vaultManager.listFiles(vault_name || null, directory_path);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                directory: directory_path || '.',
                vault: vault_name || 'default',
                totalFiles: files.length,
                files: files.map((file) => ({
                  path: file.path,
                  name: file.name,
                  extension: file.extension,
                  size: file.size,
                  modified: file.mtime.toISOString(),
                  vault: file.vault,
                })),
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
            text: `Error listing files: ${(error as Error).message}`,
          },
        ],
        isError: true,
      };
    }
  }
}
