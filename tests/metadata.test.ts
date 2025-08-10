import { MetadataParser } from '../src/obsidian/metadata';

describe('MetadataParser', () => {
  describe('parseFrontmatter', () => {
    test('should parse valid frontmatter', () => {
      const content = `---
title: Test Note
tags: [test, example]
created: 2024-01-01
---

# Content

This is the body content.`;

      const result = MetadataParser.parseFrontmatter(content);

      expect(result.frontmatter).toEqual({
        title: 'Test Note',
        tags: ['test', 'example'],
        created: '2024-01-01',
      });
      expect(result.content).toBe('# Content\n\nThis is the body content.');
    });

    test('should handle content without frontmatter', () => {
      const content = '# Just Content\n\nNo frontmatter here.';

      const result = MetadataParser.parseFrontmatter(content);

      expect(result.frontmatter).toBeNull();
      expect(result.content).toBe(content);
    });

    test('should handle empty frontmatter', () => {
      const content = `---

---
Content after empty frontmatter.`;

      const result = MetadataParser.parseFrontmatter(content);

      expect(result.frontmatter).toBeNull();
      expect(result.content).toBe('Content after empty frontmatter.');
    });

    test('should throw error for invalid YAML', () => {
      const content = `---
title: Test Note
invalid: [ unclosed array
---

Content`;

      expect(() => MetadataParser.parseFrontmatter(content)).toThrow(
        'Failed to parse YAML frontmatter'
      );
    });
  });

  describe('serializeFrontmatter', () => {
    test('should serialize frontmatter correctly', () => {
      const frontmatter = {
        title: 'Test Note',
        tags: ['test', 'example'],
        created: '2024-01-01',
      };
      const content = '# Content\n\nBody text.';

      const result = MetadataParser.serializeFrontmatter(frontmatter, content);

      expect(result).toMatch(/^---\n/);
      expect(result).toMatch(/title: Test Note\n/);
      expect(result).toMatch(/tags:\n {2}- test\n {2}- example\n/);
      expect(result).toMatch(/---\n# Content\n\nBody text\.$/);
    });

    test('should return content only when frontmatter is empty', () => {
      const content = '# Just Content';

      expect(MetadataParser.serializeFrontmatter(null, content)).toBe(content);
      expect(MetadataParser.serializeFrontmatter({}, content)).toBe(content);
    });
  });

  describe('extractTitle', () => {
    test('should extract title from frontmatter', () => {
      const frontmatter = { title: 'My Document' };
      const filename = 'document.md';

      const title = MetadataParser.extractTitle(frontmatter, filename);

      expect(title).toBe('My Document');
    });

    test('should use filename when no title in frontmatter', () => {
      const frontmatter = { tags: ['test'] };
      const filename = 'my-document.md';

      const title = MetadataParser.extractTitle(frontmatter, filename);

      expect(title).toBe('my-document');
    });

    test('should use filename when frontmatter is null', () => {
      const filename = 'test-file.md';

      const title = MetadataParser.extractTitle(null, filename);

      expect(title).toBe('test-file');
    });
  });

  describe('extractTags', () => {
    test('should extract tags from array', () => {
      const frontmatter = { tags: ['tag1', 'tag2', 'tag3'] };

      const tags = MetadataParser.extractTags(frontmatter);

      expect(tags).toEqual(['tag1', 'tag2', 'tag3']);
    });

    test('should extract tags from string', () => {
      const frontmatter = { tags: 'tag1, tag2, tag3' };

      const tags = MetadataParser.extractTags(frontmatter);

      expect(tags).toEqual(['tag1', 'tag2', 'tag3']);
    });

    test('should filter non-string tags from array', () => {
      const frontmatter = { tags: ['tag1', 123, 'tag2', null, 'tag3'] };

      const tags = MetadataParser.extractTags(frontmatter);

      expect(tags).toEqual(['tag1', 'tag2', 'tag3']);
    });

    test('should return empty array when no tags', () => {
      expect(MetadataParser.extractTags({ other: 'value' })).toEqual([]);
      expect(MetadataParser.extractTags(null)).toEqual([]);
    });
  });
});
