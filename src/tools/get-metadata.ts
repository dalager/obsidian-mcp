import { z } from 'zod';
import { VaultManager } from '../obsidian/vault.js';

const GetMetadataSchema = z.object({
  vault_name: z.string().optional(),
  file_path: z.string(),
});

export type GetMetadataArgs = z.infer<typeof GetMetadataSchema>;

export class GetMetadataTool {
  constructor(private vaultManager: VaultManager) {}

  get name(): string {
    return 'get_metadata';
  }

  get description(): string {
    return 'Get file metadata including frontmatter and file stats without reading full content';
  }

  get inputSchema(): typeof GetMetadataSchema {
    return GetMetadataSchema;
  }

  async execute(args: unknown) {
    const { vault_name, file_path } = GetMetadataSchema.parse(args);

    try {
      const metadata = await this.vaultManager.getMetadata(vault_name || null, file_path);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                path: metadata.path,
                vault: metadata.vault,
                stats: {
                  size: metadata.stats.size,
                  created: metadata.stats.created.toISOString(),
                  modified: metadata.stats.modified.toISOString(),
                },
                frontmatter: metadata.frontmatter || null,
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
            text: `Error getting metadata: ${(error as Error).message}`,
          },
        ],
        isError: true,
      };
    }
  }
}
