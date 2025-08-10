import { ConfigLoader } from '../src/config/loader';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import { TestVaultSetup } from './setup';

declare const global: {
  testSetup: TestVaultSetup;
};

describe('ConfigLoader', () => {
  describe('parseFileSize', () => {
    test('should parse various size formats', () => {
      expect(ConfigLoader.parseSizeString('1B')).toBe(1);
      expect(ConfigLoader.parseSizeString('1KB')).toBe(1024);
      expect(ConfigLoader.parseSizeString('1MB')).toBe(1024 * 1024);
      expect(ConfigLoader.parseSizeString('1GB')).toBe(1024 * 1024 * 1024);
      expect(ConfigLoader.parseSizeString('1.5MB')).toBe(Math.floor(1.5 * 1024 * 1024));
    });

    test('should throw error for invalid formats', () => {
      expect(() => ConfigLoader.parseSizeString('invalid')).toThrow('Invalid size format');
      expect(() => ConfigLoader.parseSizeString('1TB')).toThrow('Invalid size format');
      expect(() => ConfigLoader.parseSizeString('')).toThrow('Invalid size format');
    });
  });

  describe('loadFromFile', () => {
    test('should load valid config file', async () => {
      await global.testSetup.createTestVault(); // Ensure temp dir exists
      const configPath = join(global.testSetup.getTempDir(), 'config.json');
      const configData = {
        vaults: [
          {
            name: 'test',
            path: process.cwd(),
          },
        ],
        fileExtensions: ['.md', '.txt'],
        maxFileSize: '5MB',
      };

      await writeFile(configPath, JSON.stringify(configData, null, 2));

      const config = await ConfigLoader.loadFromFile(configPath);

      expect(config.vaults).toHaveLength(1);
      expect(config.vaults[0]!.name).toBe('test');
      expect(config.fileExtensions).toEqual(['.md', '.txt']);
      expect(config.maxFileSize).toBe('5MB');
    });

    test('should throw error for invalid JSON', async () => {
      await global.testSetup.createTestVault(); // Ensure temp dir exists
      const configPath = join(global.testSetup.getTempDir(), 'invalid.json');
      await writeFile(configPath, '{ invalid json }');

      await expect(ConfigLoader.loadFromFile(configPath)).rejects.toThrow('Invalid JSON');
    });

    test('should throw error for non-existent vault path', async () => {
      await global.testSetup.createTestVault(); // Ensure temp dir exists
      const configPath = join(global.testSetup.getTempDir(), 'config.json');
      const configData = {
        vaults: [
          {
            name: 'test',
            path: '/non/existent/path',
          },
        ],
      };

      await writeFile(configPath, JSON.stringify(configData, null, 2));

      await expect(ConfigLoader.loadFromFile(configPath)).rejects.toThrow('not accessible');
    });
  });

  describe('createDefaultConfig', () => {
    test('should create valid default config', () => {
      const config = ConfigLoader.createDefaultConfig();

      expect(config.vaults).toHaveLength(1);
      expect(config.vaults[0]!.name).toBe('default');
      expect(config.vaults[0]!.path).toBe(process.cwd());
      expect(config.fileExtensions).toEqual(['.md', '.png', '.pdf']);
      expect(config.maxFileSize).toBe('10MB');
    });
  });
});
