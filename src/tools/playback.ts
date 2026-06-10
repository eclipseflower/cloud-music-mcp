import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getPlaybackState,
  sendCommand,
  playSong,
} from '../desktop/client.js';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';

export function registerPlaybackTools(server: McpServer): void {
  // ---- playback_state ----
  server.tool(
    'playback_state',
    'Get current playback state from the Netease desktop client',
    {},
    async () => {
      try {
        const state = await getPlaybackState();
        return {
          content: [
            { type: 'text', text: JSON.stringify(state, null, 2) },
          ],
        };
      } catch (err: unknown) {
        return {
          content: [
            {
              type: 'text',
              text: `Desktop client not available: ${(err as Error).message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );

  // ---- playback_control ----
  server.tool(
    'playback_control',
    'Control playback: pause, resume, next, or previous track',
    {
      command: z
        .enum(['pause', 'resume', 'next', 'prev'])
        .describe('Playback command'),
    },
    async ({ command }) => {
      try {
        await sendCommand(command);
        return {
          content: [
            {
              type: 'text',
              text: `Command '${command}' sent successfully`,
            },
          ],
        };
      } catch (err: unknown) {
        return {
          content: [
            {
              type: 'text',
              text: `Playback control failed: ${(err as Error).message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );

  // ---- play_song ----
  server.tool(
    'play_song',
    'Play a specific song on the Netease desktop client',
    { songId: z.number().describe('Song ID to play') },
    async ({ songId }) => {
      try {
        await playSong(songId);
        return {
          content: [
            { type: 'text', text: `Playing song ${songId}` },
          ],
        };
      } catch (err: unknown) {
        return {
          content: [
            {
              type: 'text',
              text: `Failed to play song: ${(err as Error).message}`,
            },
          ],
          isError: true,
        };
      }
    },
  );

  // ---- recently_played ----
  server.tool(
    'recently_played',
    'Get recently played songs',
    {
      limit: z
        .number()
        .min(1)
        .max(100)
        .default(20)
        .describe('Number of items'),
    },
    async ({ limit }) => {
      const result = await weapiPost<any>(ENDPOINTS.recentPlay, {
        limit,
        type: 1,
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const items = (result.data?.data?.list ?? []).map((item: any) => {
        const data = item.data ?? item;
        return {
          id: data.id,
          name: data.name,
          type: 'song' as const,
          artist: data.artists
            ? data.artists.map((a: any) => a.name).join('/')
            : undefined,
          coverUrl: data.album?.picUrl ?? data.al?.picUrl,
          playedAt: new Date(item.playTime ?? item.time).toISOString(),
        };
      });
      return {
        content: [
          { type: 'text', text: JSON.stringify(items, null, 2) },
        ],
      };
    },
  );
}
