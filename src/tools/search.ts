import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';
import type { SearchResponse } from '../types/index.js';

const SEARCH_TYPE_MAP: Record<string, number> = {
  song: 1,
  album: 10,
  artist: 100,
  playlist: 1000,
  user: 1002,
};

export function registerSearchTools(server: McpServer): void {
  server.tool(
    'search',
    'Search Netease Cloud Music for songs, albums, artists, playlists, or users',
    {
      keywords: z.string().describe('Search query'),
      type: z
        .enum(['song', 'album', 'artist', 'playlist', 'user'])
        .default('song')
        .describe('Search type'),
      limit: z
        .number()
        .min(1)
        .max(100)
        .default(20)
        .describe('Results per page'),
      offset: z.number().min(0).default(0).describe('Pagination offset'),
    },
    async ({ keywords, type, limit, offset }) => {
      const typeNum = SEARCH_TYPE_MAP[type] ?? 1;
      const result = await weapiPost<any>(ENDPOINTS.search, {
        s: keywords,
        type: typeNum,
        limit,
        offset,
      });

      if (!result.success) {
        return {
          content: [
            {
              type: 'text',
              text: `Search failed: ${result.error?.message}`,
            },
          ],
          isError: true,
        };
      }

      const raw = result.data?.result;
      const items =
        raw?.songs ??
        raw?.albums ??
        raw?.artists ??
        raw?.playlists ??
        raw?.userprofiles ??
        [];
      const total =
        raw?.songCount ??
        raw?.albumCount ??
        raw?.artistCount ??
        raw?.playlistCount ??
        raw?.userprofileCount ??
        items.length;

      const response: SearchResponse<unknown> = {
        results: items.slice(0, limit),
        total,
        hasMore: offset + limit < total,
      };

      return {
        content: [
          { type: 'text', text: JSON.stringify(response, null, 2) },
        ],
      };
    },
  );
}
