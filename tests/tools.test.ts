import { VaultManager } from '../src/obsidian/vault';
import { ReadFileTool } from '../src/tools/read-file';
import { WriteFileTool } from '../src/tools/write-file';
import { ListFilesTool } from '../src/tools/list-files';
import { SearchFilesTool } from '../src/tools/search-files';
import { GetMetadataTool } from '../src/tools/get-metadata';
import { TestVaultSetup } from './setup';

declare const global: {
  testSetup: TestVaultSetup;
};

describe('MCP Tools', () => {
  let vaultManager: VaultManager;
  let readFileTool: ReadFileTool;
  let writeFileTool: WriteFileTool;
  let listFilesTool: ListFilesTool;
  let searchFilesTool: SearchFilesTool;
  let getMetadataTool: GetMetadataTool;

  beforeEach(async () => {
    const { config } = await global.testSetup.createTestVault();
    vaultManager = new VaultManager(config);

    readFileTool = new ReadFileTool(vaultManager);
    writeFileTool = new WriteFileTool(vaultManager);
    listFilesTool = new ListFilesTool(vaultManager);
    searchFilesTool = new SearchFilesTool(vaultManager);
    getMetadataTool = new GetMetadataTool(vaultManager);
  });

  describe('ReadFileTool', () => {
    test('should have correct name and description', () => {
      expect(readFileTool.name).toBe('read_file');
      expect(readFileTool.description).toContain('Read content');
    });

    test('should execute successfully', async () => {
      const result = await readFileTool.execute({
        vault_name: 'test',
        file_path: 'notes/test.md',
      });

      expect(result.content).toBeDefined();
      expect(result.content![0]!.type).toBe('text');

      const data = JSON.parse(result.content![0]!.text);
      expect(data.file.name).toBe('test.md');
      expect(data.content).toContain('This is a test note');
      expect(data.frontmatter).toBeDefined();
    });

    test('should handle errors gracefully', async () => {
      const result = await readFileTool.execute({
        vault_name: 'test',
        file_path: 'nonexistent.md',
      });

      expect(result.isError).toBe(true);
      expect(result.content![0]!.text).toContain('Error reading file');
    });

    test('should validate input schema', () => {
      expect(() =>
        readFileTool.inputSchema.parse({
          file_path: 'test.md',
        })
      ).not.toThrow();

      expect(() =>
        readFileTool.inputSchema.parse({
          // Missing required file_path
        })
      ).toThrow();
    });
  });

  describe('WriteFileTool', () => {
    test('should have correct name and description', () => {
      expect(writeFileTool.name).toBe('write_file');
      expect(writeFileTool.description).toContain('Create or update');
    });

    test('should execute successfully', async () => {
      const result = await writeFileTool.execute({
        vault_name: 'test',
        file_path: 'notes/new-test.md',
        content: 'New content',
        frontmatter: { title: 'New File' },
      });

      expect(result.content).toBeDefined();

      const data = JSON.parse(result.content![0]!.text);
      expect(data.success).toBe(true);
      expect(data.file.name).toBe('new-test.md');
    });
  });

  describe('ListFilesTool', () => {
    test('should have correct name and description', () => {
      expect(listFilesTool.name).toBe('list_files');
      expect(listFilesTool.description).toContain('List files');
    });

    test('should execute successfully', async () => {
      const result = await listFilesTool.execute({
        vault_name: 'test',
      });

      expect(result.content).toBeDefined();

      const data = JSON.parse(result.content![0]!.text);
      expect(data.files).toBeInstanceOf(Array);
      expect(data.totalFiles).toBeGreaterThan(0);
    });
  });

  describe('SearchFilesTool', () => {
    test('should have correct name and description', () => {
      expect(searchFilesTool.name).toBe('search_content');
      expect(searchFilesTool.description).toContain('Search for text');
    });

    test('should execute successfully', async () => {
      const result = await searchFilesTool.execute({
        vault_name: 'test',
        query: 'test',
      });

      expect(result.content).toBeDefined();

      const data = JSON.parse(result.content![0]!.text);
      expect(data.query).toBe('test');
      expect(data.results).toBeInstanceOf(Array);
    });
  });

  describe('GetMetadataTool', () => {
    test('should have correct name and description', () => {
      expect(getMetadataTool.name).toBe('get_metadata');
      expect(getMetadataTool.description).toContain('Get file metadata');
    });

    test('should execute successfully', async () => {
      const result = await getMetadataTool.execute({
        vault_name: 'test',
        file_path: 'notes/test.md',
      });

      expect(result.content).toBeDefined();

      const data = JSON.parse(result.content![0]!.text);
      expect(data.path).toBe('notes/test.md');
      expect(data.stats).toBeDefined();
      expect(data.frontmatter).toBeDefined();
    });
  });
});
