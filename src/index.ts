#!/usr/bin/env node

import { program } from 'commander';
import { ObsidianMcpServer } from './server.js';
import { logger } from './utils/logger.js';

async function main(): Promise<void> {
  program
    .name('obsidian-mcp-server')
    .description('MCP server for Obsidian vault access')
    .version('1.0.0')
    .option('-c, --config <path>', 'Path to configuration file')
    .option('-l, --log-level <level>', 'Log level (error, warn, info, debug)', 'info')
    .action(async (options) => {
      try {
        // Set initial log level from command line
        if (options.logLevel) {
          logger.setLevel(options.logLevel);
        }

        logger.info('Starting Obsidian MCP Server', { 
          version: '1.0.0',
          config: options.config,
          logLevel: options.logLevel
        });

        const server = await ObsidianMcpServer.create(options.config);

        if (options.config) {
          logger.info('Using configuration file', { config: options.config });
        } else {
          logger.info('Using default configuration');
        }

        await server.start();
        logger.info('Server started successfully');

      } catch (error) {
        logger.error('Failed to start server', { error: (error as Error).message });
        process.exit(1);
      }
    });

  program.parse();
}

// Handle process termination gracefully
process.on('SIGINT', () => {
  logger.info('Received SIGINT, shutting down gracefully');
  process.exit(0);
});

process.on('SIGTERM', () => {
  logger.info('Received SIGTERM, shutting down gracefully');
  process.exit(0);
});

main().catch((error) => {
  logger.error('Fatal error occurred', { error: (error as Error).message });
  process.exit(1);
});
