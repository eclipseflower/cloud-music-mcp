#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerLoginTools } from './tools/login.js';
import { registerSearchTools } from './tools/search.js';
import { registerPlaylistTools } from './tools/playlist.js';
import { registerRecommendTools } from './tools/recommend.js';
import { registerSongTools } from './tools/song.js';
import { registerPlaybackTools } from './tools/playback.js';
import { registerCommentTools } from './tools/comment.js';

async function main() {
  const server = new McpServer({
    name: 'cloud-music-mcp',
    version: '0.1.0',
  });

  registerLoginTools(server);
  registerSearchTools(server);
  registerPlaylistTools(server);
  registerRecommendTools(server);
  registerSongTools(server);
  registerPlaybackTools(server);
  registerCommentTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('[cloud-music-mcp] Server started');
}

main().catch((err) => {
  console.error('[cloud-music-mcp] Fatal error:', err);
  process.exit(1);
});
