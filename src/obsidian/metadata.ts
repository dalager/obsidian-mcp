import * as yaml from 'yaml';

export interface FrontmatterResult {
  frontmatter: Record<string, unknown> | null;
  content: string;
}

export class MetadataParser {
  static parseFrontmatter(content: string): FrontmatterResult {
    const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
    const match = content.match(frontmatterRegex);

    if (!match) {
      return {
        frontmatter: null,
        content,
      };
    }

    try {
      const frontmatterText = match[1]!;
      const bodyContent = match[2] || '';

      const frontmatter = yaml.parse(frontmatterText) as Record<string, unknown>;

      return {
        frontmatter: frontmatter || null,
        content: bodyContent,
      };
    } catch (error) {
      throw new Error(`Failed to parse YAML frontmatter: ${(error as Error).message}`);
    }
  }

  static serializeFrontmatter(
    frontmatter: Record<string, unknown> | null,
    content: string
  ): string {
    if (!frontmatter || Object.keys(frontmatter).length === 0) {
      return content;
    }

    try {
      const yamlContent = yaml.stringify(frontmatter, {
        lineWidth: 0,
        minContentWidth: 0,
      });

      return `---\n${yamlContent}---\n${content}`;
    } catch (error) {
      throw new Error(`Failed to serialize frontmatter: ${(error as Error).message}`);
    }
  }

  static extractTitle(frontmatter: Record<string, unknown> | null, filename: string): string {
    if (frontmatter?.title && typeof frontmatter.title === 'string') {
      return frontmatter.title;
    }

    // Extract title from filename (remove extension)
    const nameWithoutExt = filename.replace(/\.[^/.]+$/, '');
    return nameWithoutExt;
  }

  static extractTags(frontmatter: Record<string, unknown> | null): string[] {
    const tags = frontmatter?.tags;

    if (Array.isArray(tags)) {
      return tags.filter((tag): tag is string => typeof tag === 'string');
    }

    if (typeof tags === 'string') {
      return tags.split(/[,\s]+/).filter((tag) => tag.length > 0);
    }

    return [];
  }
}
