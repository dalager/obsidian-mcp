import { readFile } from 'fs/promises';
import { resolve } from 'path';
import { ServerConfig, ServerConfigSchema } from './types.js';
import { logger } from '../utils/logger.js';

export class ConfigLoader {
  static async loadFromFile(configPath: string): Promise<ServerConfig> {
    try {
      logger.debug('Loading configuration file', { configPath });
      
      const configContent = await readFile(resolve(configPath), 'utf-8');
      const configData = JSON.parse(configContent) as unknown;

      const config = ServerConfigSchema.parse(configData);
      logger.info('Configuration loaded successfully', { 
        vaultCount: config.vaults.length,
        logLevel: config.logLevel,
        maxFileSize: config.maxFileSize,
        extensions: config.fileExtensions.length,
        logFolder: config.logFolder
      });

      // Set the log level from config
      logger.setLevel(config.logLevel);
      
      // Configure file logging
      logger.configureFileLogging(config.logToFile, config.logFolder);

      // Validate vault paths exist
      for (const vault of config.vaults) {
        try {
          logger.debug('Validating vault path', { vaultName: vault.name, path: vault.path });
          await this.validateVaultPath(vault.path);
          logger.debug('Vault path validated successfully', { vaultName: vault.name });
        } catch (error) {
          logger.error('Vault path validation failed', { 
            vaultName: vault.name, 
            path: vault.path,
            error: (error as Error).message
          });
          throw new Error(
            `Vault "${vault.name}" path "${vault.path}" is not accessible: ${(error as Error).message}`
          );
        }
      }

      return config;
    } catch (error) {
      if (error instanceof SyntaxError) {
        logger.error('Invalid JSON in configuration file', { error: error.message });
        throw new Error(`Invalid JSON in config file: ${error.message}`);
      }
      logger.error('Failed to load configuration', { error: (error as Error).message });
      throw error;
    }
  }

  static createDefaultConfig(): ServerConfig {
    logger.info('Creating default configuration');
    return {
      vaults: [
        {
          name: 'default',
          path: process.cwd(),
        },
      ],
      fileExtensions: ['.md', '.png', '.pdf'],
      maxFileSize: '10MB',
      logLevel: 'info',
      logToFile: true,
      verifyVaultsOnStartup: true,
      logFolder: 'logs'
    };
  }

  static parseSizeString(sizeStr: string): number {
    const units = {
      B: 1,
      KB: 1024,
      MB: 1024 * 1024,
      GB: 1024 * 1024 * 1024,
    };

    const match = sizeStr.match(/^(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)$/i);
    if (!match || !match[1] || !match[2]) {
      throw new Error(`Invalid size format: ${sizeStr}. Use format like "10MB", "1.5GB"`);
    }

    const [, numStr, unit] = match;
    const num = parseFloat(numStr);
    const multiplier = units[unit.toUpperCase() as keyof typeof units];

    return Math.floor(num * multiplier);
  }

  private static async validateVaultPath(path: string): Promise<void> {
    const { access } = await import('fs/promises');
    await access(resolve(path));
  }
}
