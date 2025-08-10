import { z } from 'zod';
import { VaultManager } from '../obsidian/vault.js';

const SearchFilesSchema = z.object({
  vault_name: z.string().optional(),
  query: z.string().min(1),
  directory_path: z.string().default(''),
  case_sensitive: z.boolean().default(false),
  whole_word: z.boolean().default(false),
  max_results: z.number().int().positive().default(50),
  include_context: z.boolean().default(true),
});

export type SearchFilesArgs = z.infer<typeof SearchFilesSchema>;

export class SearchFilesTool {
  constructor(private vaultManager: VaultManager) {}

  get name(): string {
    return 'search_content';
  }

  get description(): string {
    return 'Search for text content across markdown files in the vault';
  }

  get inputSchema(): typeof SearchFilesSchema {
    return SearchFilesSchema;
  }

  async execute(args: unknown) {
    const {
      vault_name,
      query,
      directory_path,
      case_sensitive,
      whole_word,
      max_results,
      include_context,
    } = SearchFilesSchema.parse(args);

    try {
      const results = await this.vaultManager.searchContent(
        query,
        vault_name || null,
        directory_path,
        {
          caseSensitive: case_sensitive,
          wholeWord: whole_word,
          maxResults: max_results,
          includeContext: include_context,
        }
      );

      const formattedResults = results.map((result) => ({
        file: {
          path: result.file.path,
          name: result.file.name,
          vault: result.file.vault,
          extension: result.file.extension,
          size: result.file.size,
          modified: result.file.mtime.toISOString(),
        },
        matches: result.matches.map((match) => ({
          line: match.line,
          text: match.text,
          start: match.start,
          end: match.end,
          matchedText: match.text.substring(match.start, match.end),
        })),
        matchCount: result.matches.length,
      }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                query,
                searchParams: {
                  vault: vault_name || 'default',
                  directory: directory_path || '.',
                  caseSensitive: case_sensitive,
                  wholeWord: whole_word,
                  maxResults: max_results,
                },
                totalResults: results.length,
                totalMatches: results.reduce((sum, result) => sum + result.matches.length, 0),
                results: formattedResults,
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
            text: `Error searching files: ${(error as Error).message}`,
          },
        ],
        isError: true,
      };
    }
  }
}
