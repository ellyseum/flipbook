import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { FlipbookEngine, loadConfig } from '../index.js';
import { TOOLS, handleToolCall } from './tools.js';

/**
 * Flipbook MCP server — stdio transport.
 *
 * Launched via `flipbook serve` or added to Claude Code's MCP settings.
 * Connects to the target app on first tool call that requires it.
 */
export async function startServer(configPath?: string): Promise<void> {
  const config = await loadConfig(configPath);
  const engine = new FlipbookEngine(config);

  const server = new Server(
    { name: 'flipbook', version: '0.1.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS,
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args = {} } = request.params;

    // Lazy-connect on first tool call that needs the browser
    const needsConnection = ![
      'flipbook_status',
      'flipbook_set_mode',
      'flipbook_diff',
    ].includes(name);

    if (needsConnection && !engine.status().connected) {
      try {
        await engine.connect();
      } catch (err: unknown) {
        return {
          isError: true,
          content: [{
            type: 'text' as const,
            text: `Failed to connect to app at ${config.app.url}: ${err instanceof Error ? err.message : String(err)}`,
          }],
        };
      }
    }

    return await handleToolCall(engine, name, args as Record<string, unknown>);
  });

  // Clean up on exit
  const cleanup = async () => {
    await engine.finishRun();
    await engine.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

// Direct execution support
const isMainModule = process.argv[1]?.endsWith('server.js') ||
  process.argv[1]?.endsWith('server.ts');

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start Flipbook MCP server:', err);
    process.exit(1);
  });
}
