import { mkdir, writeFile, rm } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import { ServerConfig } from '../src/config/types';

export class TestVaultSetup {
  private tempDir: string;

  constructor() {
    this.tempDir = join(tmpdir(), `obsidian-mcp-test-${Date.now()}`);
  }

  async createTestVault(): Promise<{ config: ServerConfig; vaultPath: string }> {
    await mkdir(this.tempDir, { recursive: true });

    const vaultPath = join(this.tempDir, 'test-vault');
    await mkdir(vaultPath, { recursive: true });

    // Create subdirectories
    await mkdir(join(vaultPath, 'notes'), { recursive: true });
    await mkdir(join(vaultPath, 'projects'), { recursive: true });
    // Directory with spaces to test allowedPaths normalization
    await mkdir(join(vaultPath, 'notes with space'), { recursive: true });

    // Create test markdown files
    await writeFile(
      join(vaultPath, 'notes', 'test.md'),
      '---\ntitle: Test Note\ntags: [test, example]\n---\n\nThis is a test note.\n\nWith some content.'
    );

    await writeFile(
      join(vaultPath, 'projects', 'project1.md'),
      '# Project 1\n\nThis is project one.'
    );

    await writeFile(
      join(vaultPath, 'simple.md'),
      'Just a simple markdown file without frontmatter.'
    );

    // Create a text file
    await writeFile(join(vaultPath, 'readme.txt'), 'This is a plain text file.');

    // File in spaced directory
    await writeFile(
      join(vaultPath, 'notes with space', 'spaced.md'),
      '---\ntitle: Spaced Note\n---\n\nContent in spaced directory.'
    );

    const config: ServerConfig = {
      vaults: [
        {
          name: 'test',
          path: vaultPath,
          // Remove allowedPaths restriction for tests
        },
      ],
      fileExtensions: ['.md', '.txt', '.png', '.pdf'],
      maxFileSize: '1MB',
      logLevel: 'info',
      logToFile: false,
      verifyVaultsOnStartup: false,
      logFolder: 'logs',
    };

    return { config, vaultPath };
  }

  async cleanup(): Promise<void> {
    try {
      await rm(this.tempDir, { recursive: true });
    } catch {
      // Ignore cleanup errors
    }
  }

  getTempDir(): string {
    return this.tempDir;
  }
}

// Global test timeout
jest.setTimeout(10000);

// Make temp directory available globally for tests
declare global {
  // eslint-disable-next-line no-var
  var testSetup: TestVaultSetup;
}

// Extend global interface for Jest
declare global {
  namespace NodeJS {
    interface Global {
      testSetup: TestVaultSetup;
    }
  }
}

beforeEach(() => {
  global.testSetup = new TestVaultSetup();
});

afterEach(async () => {
  if (global.testSetup) {
    await global.testSetup.cleanup();
  }
});
