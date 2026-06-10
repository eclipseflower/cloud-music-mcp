import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { execSync } from 'node:child_process';
import {
  getPlaybackState,
  sendCommand,
} from '../desktop/client.js';
import { songUrlV1, songDetail, recordRecentSong } from '../netease/api.js';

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
              text: JSON.stringify(
                {
                  playing: false,
                  message: `Desktop client not available: ${(err as Error).message}`,
                },
                null,
                2,
              ),
            },
          ],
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
    'Play a specific song by opening it in the system browser',
    { songId: z.number().describe('Song ID to play') },
    async ({ songId }) => {
      try {
        // Get song info for the response message
        const detail = await songDetail({ ids: String(songId) });
        const song = detail.success && detail.data?.songs?.[0];
        const songName = song
          ? `${song.name} - ${(song.ar || []).map((a: any) => a.name).join('/')}`
          : `Song ${songId}`;

        // Get playable URL
        const urlResult = await songUrlV1({ id: String(songId), level: 'exhigh' });
        if (!urlResult.success || !urlResult.data) {
          return {
            content: [
              {
                type: 'text',
                text: `Failed to get playable URL for song ${songId}: ${urlResult.error?.message || 'No URL available'}`,
              },
            ],
            isError: true,
          };
        }

        // songUrlV1 returns an array (from song_url module) or an object with data array
        const urlData = Array.isArray(urlResult.data) ? urlResult.data : (urlResult.data as any).data;
        const urlItem = Array.isArray(urlData) ? urlData[0] : null;
        const playUrl = urlItem?.url;

        if (!playUrl) {
          return {
            content: [
              {
                type: 'text',
                text: `Song ${songName} is not playable (may require VIP or is unavailable).`,
              },
            ],
            isError: true,
          };
        }

        // Open in system browser
        if (process.platform === 'win32') {
          execSync(`start "" "${playUrl}"`, { shell: 'cmd.exe', stdio: 'ignore' });
        } else if (process.platform === 'darwin') {
          execSync(`open "${playUrl}"`, { stdio: 'ignore' });
        } else {
          execSync(`xdg-open "${playUrl}"`, { stdio: 'ignore' });
        }

        return {
          content: [
            {
              type: 'text',
              text: `Now playing: ${songName}\n\nOpened in browser. Use playback_control (pause/resume/next/prev) to control the desktop client if it's running.`,
            },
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
      const result = await recordRecentSong({ limit });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const items = (result.data?.data?.list ?? result.data?.list ?? []).map((item: any) => {
        const data = item.data ?? item;
        return {
          id: data.id,
          name: data.name,
          type: 'song' as const,
          artist: data.artists
            ? data.artists.map((a: any) => a.name).join('/')
            : data.ar?.map((a: any) => a.name).join('/'),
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
