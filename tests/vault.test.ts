import { VaultManager } from '../src/obsidian/vault';
import { TestVaultSetup } from './setup';

declare const global: {
  testSetup: TestVaultSetup;
};

describe('VaultManager', () => {
  let vaultManager: VaultManager;

  beforeEach(async () => {
    const { config } = await global.testSetup.createTestVault();
    vaultManager = new VaultManager(config);
  });

  describe('readFile', () => {
    test('should read markdown file with frontmatter', async () => {
      const file = await vaultManager.readFile('test', 'notes/test.md', {
        includeContent: true,
        includeFrontmatter: true,
      });

      expect(file.name).toBe('test.md');
      expect(file.vault).toBe('test');
      expect(file.extension).toBe('.md');
      expect(file.content).toContain('This is a test note');
      expect(file.frontmatter).toEqual({
        title: 'Test Note',
        tags: ['test', 'example'],
      });
    });

    test('should read markdown file without frontmatter', async () => {
      const file = await vaultManager.readFile('test', 'simple.md', {
        includeContent: true,
      });

      expect(file.content).toBe('Just a simple markdown file without frontmatter.');
      expect(file.frontmatter).toBeUndefined();
    });

    test('should read text file', async () => {
      const file = await vaultManager.readFile('test', 'readme.txt', {
        includeContent: true,
      });

      expect(file.content).toBe('This is a plain text file.');
      expect(file.extension).toBe('.txt');
    });

    test('should throw error for non-existent file', async () => {
      await expect(vaultManager.readFile('test', 'nonexistent.md')).rejects.toThrow(
        'Path does not exist'
      );
    });

    test('should throw error for path outside vault', async () => {
      await expect(vaultManager.readFile('test', '../outside.md')).rejects.toThrow(
        'Path is outside vault'
      );
    });

    test('should read files in root directory', async () => {
      // Should work now that we removed allowedPaths restriction
      await expect(vaultManager.readFile('test', 'simple.md')).resolves.toBeDefined();
    });
  });

  describe('writeFile', () => {
    test('should write markdown file with frontmatter', async () => {
      const frontmatter = {
        title: 'New Note',
        tags: ['new', 'test'],
      };
      const content = 'This is a new note.';

      const file = await vaultManager.writeFile('test', 'notes/new.md', content, {
        frontmatter,
        createDirectories: true,
      });

      expect(file.name).toBe('new.md');
      expect(file.frontmatter).toEqual(frontmatter);
      expect(file.content).toBe(content);
    });

    test('should write simple markdown file', async () => {
      const content = '# Simple Note\n\nJust content.';

      const file = await vaultManager.writeFile('test', 'notes/simple-new.md', content);

      expect(file.content).toBe(content);
      expect(file.frontmatter).toBeNull();
    });

    test('should throw error for binary file', async () => {
      await expect(vaultManager.writeFile('test', 'notes/image.png', 'content')).rejects.toThrow(
        'Can only write to text files'
      );
    });
  });

  describe('listFiles', () => {
    test('should list all files', async () => {
      const files = await vaultManager.listFiles('test');

      expect(files.length).toBeGreaterThan(0);
      expect(files.some((f) => f.name === 'test.md')).toBe(true);
      expect(files.some((f) => f.name === 'project1.md')).toBe(true);
      expect(files.every((f) => f.vault === 'test')).toBe(true);
    });

    test('should list files in subdirectory', async () => {
      const files = await vaultManager.listFiles('test', 'notes');

      expect(files.length).toBe(1);
      expect(files[0]!.name).toBe('test.md');
      expect(files[0]!.path).toBe('notes/test.md');
    });
  });

  describe('searchContent', () => {
    test('should find text across files', async () => {
      const results = await vaultManager.searchContent('test');

      expect(results.length).toBeGreaterThan(0);
      expect(results.some((r) => r.file.name === 'test.md')).toBe(true);

      const testResult = results.find((r) => r.file.name === 'test.md');
      expect(testResult?.matches.length).toBeGreaterThan(0);
    });

    test('should handle case sensitivity', async () => {
      const caseSensitive = await vaultManager.searchContent('Test', null, '', {
        caseSensitive: true,
      });
      const caseInsensitive = await vaultManager.searchContent('Test', null, '', {
        caseSensitive: false,
      });

      expect(caseInsensitive.length).toBeGreaterThanOrEqual(caseSensitive.length);
    });

    test('should limit results', async () => {
      const results = await vaultManager.searchContent('is', null, '', {
        maxResults: 1,
      });

      expect(results.length).toBeLessThanOrEqual(1);
    });
  });

  describe('verifyVaultAccess', () => {
    test('should verify vault access for root when no allowedPaths', async () => {
      // This should not throw an error
      await expect(vaultManager.verifyVaultAccess()).resolves.not.toThrow();
    });

    test('should verify vault access for first allowedPath when configured', async () => {
      // Create a vault config with allowedPaths
      const { config, vaultPath } = await global.testSetup.createTestVault();
      const vault = config.vaults[0];
      expect(vault).toBeDefined();
      
      const configWithAllowedPaths = {
        ...config,
        vaults: [
          {
            name: vault!.name,
            path: vault!.path,
            allowedPaths: ['notes', 'projects'] // First path should be verified
          }
        ]
      };
      
      const vaultManagerWithAllowedPaths = new VaultManager(configWithAllowedPaths);
      
      // This should not throw an error as 'notes' directory exists
      await expect(vaultManagerWithAllowedPaths.verifyVaultAccess()).resolves.not.toThrow();
    });

    test('should handle non-existent allowedPath gracefully', async () => {
      // Create a vault config with non-existent allowedPath
      const { config } = await global.testSetup.createTestVault();
      const vault = config.vaults[0];
      expect(vault).toBeDefined();
      
      const configWithInvalidAllowedPaths = {
        ...config,
        vaults: [
          {
            name: vault!.name,
            path: vault!.path,
            allowedPaths: ['non-existent-folder'] // This doesn't exist
          }
        ]
      };
      
      const vaultManagerWithInvalidPaths = new VaultManager(configWithInvalidAllowedPaths);
      
      // This should not throw an error due to allowNonExistent=true in validatePath
      await expect(vaultManagerWithInvalidPaths.verifyVaultAccess()).resolves.not.toThrow();
    });

    test('should allow reading file when allowedPath contains spaces', async () => {
      const { config } = await global.testSetup.createTestVault();
      const vault = config.vaults[0]!;
      const configWithSpacedAllowedPath = {
        ...config,
        vaults: [
          { name: vault.name, path: vault.path, allowedPaths: ['notes with space'] }
        ]
      };
      const vm = new VaultManager(configWithSpacedAllowedPath);
      const file = await vm.readFile('test', 'notes with space/spaced.md', { includeContent: true, includeFrontmatter: true });
      expect(file.frontmatter?.title).toBe('Spaced Note');
    });

    test('should allow reading file when allowedPath has surrounding quotes and spaces', async () => {
      const { config } = await global.testSetup.createTestVault();
      const vault = config.vaults[0]!;
      const configWithQuotedAllowedPath = {
        ...config,
        vaults: [
          { name: vault.name, path: vault.path, allowedPaths: ['  "notes with space"  '] }
        ]
      };
      const vm = new VaultManager(configWithQuotedAllowedPath);
      const file = await vm.readFile('test', 'notes with space/spaced.md', { includeContent: true, includeFrontmatter: true });
      expect(file.frontmatter?.title).toBe('Spaced Note');
    });
  });

  describe('getMetadata', () => {
    test('should get file metadata', async () => {
      const metadata = await vaultManager.getMetadata('test', 'notes/test.md');

      expect(metadata.vault).toBe('test');
      expect(metadata.path).toBe('notes/test.md');
      expect(metadata.frontmatter).toEqual({
        title: 'Test Note',
        tags: ['test', 'example'],
      });
      expect(metadata.stats.size).toBeGreaterThan(0);
    });
  });
});
