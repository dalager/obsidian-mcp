import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

import { ConfigLoader } from './config/loader.js';
import { ServerConfig } from './config/types.js';
import { VaultManager } from './obsidian/vault.js';
import { logger } from './utils/logger.js';

import { ReadFileTool } from './tools/read-file.js';
import { WriteFileTool } from './tools/write-file.js';
import { ListFilesTool } from './tools/list-files.js';
import { SearchFilesTool } from './tools/search-files.js';
import { GetMetadataTool } from './tools/get-metadata.js';

export class ObsidianMcpServer {
  private server: Server;
  private vaultManager: VaultManager;
  private tools: Map<string, any>;

  constructor(private config: ServerConfig) {
    logger.debug('Initializing MCP server', { 
      vaultCount: config.vaults.length,
      logLevel: config.logLevel
    });

    this.server = new Server(
      {
        name: 'obsidian-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.vaultManager = new VaultManager(config);
    this.tools = new Map();
    this.setupTools();
    this.setupHandlers();
    
    logger.info('MCP server initialized successfully');
  }

  private setupTools(): void {
    logger.debug('Setting up MCP tools');
    
    const tools = [
      new ReadFileTool(this.vaultManager),
      new WriteFileTool(this.vaultManager),
      new ListFilesTool(this.vaultManager),
      new SearchFilesTool(this.vaultManager),
      new GetMetadataTool(this.vaultManager),
    ];

    for (const tool of tools) {
      this.tools.set(tool.name, tool);
      logger.debug('Registered tool', { toolName: tool.name });
    }
    
    logger.info('Tools setup completed', { toolCount: this.tools.size });
  }

  private setupHandlers(): void {
    logger.debug('Setting up request handlers');
    
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      logger.debug('Handling list_tools request');
      
      const tools = Array.from(this.tools.values()).map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: {
          type: 'object',
          properties: Object.fromEntries(
            Object.entries(tool.inputSchema.shape).map(([key, schema]) => [
              key,
              this.zodSchemaToJsonSchema(schema),
            ])
          ),
          required: Object.keys(tool.inputSchema.shape).filter(
            (key) => !tool.inputSchema.shape[key].isOptional()
          ),
        },
      }));

      logger.info('Listing available tools', { toolCount: tools.length });
      return { tools };
    });

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      logger.debug('Handling tool call', { toolName: name, args });
      
      const tool = this.tools.get(name);

      if (!tool) {
        logger.error('Tool not found', { toolName: name });
        throw new Error(`Tool not found: ${name}`);
      }

      try {
        logger.debug('Executing tool', { toolName: name });
        const result = await tool.execute(args);
        logger.info('Tool executed successfully', { toolName: name });
        return result;
      } catch (error) {
        logger.error('Tool execution failed', { 
          toolName: name, 
          error: (error as Error).message 
        });
        throw error;
      }
    });
    
    logger.info('Request handlers setup completed');
  }

  private zodSchemaToJsonSchema(schema: any): any {
    // Basic Zod to JSON Schema conversion
    // This is a simplified version - you might want to use a proper library
    if (schema._def.typeName === 'ZodString') {
      const jsonSchema: any = { type: 'string' };
      if (schema._def.checks) {
        for (const check of schema._def.checks) {
          if (check.kind === 'min') {
            jsonSchema.minLength = check.value;
          }
        }
      }
      return jsonSchema;
    }

    if (schema._def.typeName === 'ZodNumber') {
      const jsonSchema: any = { type: 'number' };
      if (schema._def.checks) {
        for (const check of schema._def.checks) {
          if (check.kind === 'int') {
            jsonSchema.type = 'integer';
          }
          if (check.kind === 'min') {
            jsonSchema.minimum = check.value;
          }
        }
      }
      return jsonSchema;
    }

    if (schema._def.typeName === 'ZodBoolean') {
      return { type: 'boolean' };
    }

    if (schema._def.typeName === 'ZodOptional') {
      return this.zodSchemaToJsonSchema(schema._def.innerType);
    }

    if (schema._def.typeName === 'ZodDefault') {
      const innerSchema = this.zodSchemaToJsonSchema(schema._def.innerType);
      innerSchema.default = schema._def.defaultValue();
      return innerSchema;
    }

    if (schema._def.typeName === 'ZodRecord') {
      return {
        type: 'object',
        additionalProperties: this.zodSchemaToJsonSchema(schema._def.valueType),
      };
    }

    return { type: 'string' }; // fallback
  }

  async start(): Promise<void> {
    logger.info('Starting MCP server transport');
    
    // Verify vault access before starting the transport (if enabled)
    if (this.config.verifyVaultsOnStartup) {
      logger.info('Performing vault verification before server startup');
      await this.vaultManager.verifyVaultAccess();
    } else {
      logger.info('Vault verification disabled - skipping startup verification');
    }
    
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    logger.info('MCP server transport connected successfully');
  }

  static async create(configPath?: string): Promise<ObsidianMcpServer> {
    logger.info('Creating MCP server instance', { configPath });
    
    let config: ServerConfig;

    if (configPath) {
      config = await ConfigLoader.loadFromFile(configPath);
    } else {
      config = ConfigLoader.createDefaultConfig();
    }

    const server = new ObsidianMcpServer(config);
    logger.info('MCP server instance created successfully');
    return server;
  }
}
