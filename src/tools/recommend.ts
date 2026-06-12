import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { recommendSongs, personalFm, fmTrash, fmLike } from '../netease/api.js';
import { startFmMode } from '../desktop/fm.js';

/** Parse a raw FM song from the API response into a clean shape */
function parseFmSong(s: any) {
  return {
    id: s.id,
    name: s.name,
    artists: (s.artists ?? s.ar ?? []).map((a: any) => ({
      id: a.id,
      name: a.name,
    })),
    album: {
      id: s.album?.id ?? s.al?.id ?? 0,
      name: s.album?.name ?? s.al?.name ?? '',
      coverUrl: s.album?.picUrl ?? s.al?.picUrl ?? '',
    },
    duration: s.duration ?? s.dt ?? 0,
    reason: s.reason ?? undefined,
  };
}

/** Fetch one FM song from the API and parse it */
async function fetchFmSong() {
  const result = await personalFm();
  if (!result.success) return { error: result.error?.message ?? 'Unknown error' };
  const raw = result.data?.data ?? result.data ?? [];
  if (!Array.isArray(raw) || !raw.length) return { error: 'No FM songs available' };
  return { song: parseFmSong(raw[0]) };
}

export function registerRecommendTools(server: McpServer): void {
  // ---- daily_recommend ----
  server.tool(
    'daily_recommend',
    'Get daily recommended songs (refreshed once per day)',
    {},
    async () => {
      const result = await recommendSongs();
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const songs = (
        result.data?.dailySongs ??
        result.data?.data?.dailySongs ??
        result.data?.recommend ??
        []
      ).map((s: any) => ({
        id: s.id,
        name: s.name,
        artists: (s.ar ?? s.artists ?? []).map((a: any) => ({
          id: a.id,
          name: a.name,
        })),
        album: {
          id: s.al?.id ?? s.album?.id ?? 0,
          name: s.al?.name ?? s.album?.name ?? '',
          coverUrl: s.al?.picUrl ?? s.album?.picUrl ?? '',
        },
        duration: s.dt ?? s.duration ?? 0,
        reason: s.reason ?? s.alg ?? undefined,
      }));
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ songs, count: songs.length }, null, 2),
          },
        ],
      };
    },
  );

  // ---- personal_fm ----
  server.tool(
    'personal_fm',
    'Get the current/next song from personal FM (私人漫游). Returns a single song.',
    {},
    async () => {
      const fm = await fetchFmSong();
      if (fm.error) {
        return {
          content: [{ type: 'text', text: `Failed: ${fm.error}` }],
          isError: true,
        };
      }
      return {
        content: [
          { type: 'text', text: JSON.stringify(fm.song, null, 2) },
        ],
      };
    },
  );

  // ---- play_fm ----
  server.tool(
    'play_fm',
    'Start playing personal FM radio. Restarts the desktop client with debug mode and clicks the 私人漫游 button to enter FM mode.',
    {},
    async () => {
      const result = await startFmMode();
      if (!result.success) {
        return {
          content: [{ type: 'text', text: `Failed: ${result.message}` }],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              { success: true, message: result.message },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  // ---- fm_action ----
  server.tool(
    'fm_action',
    'Perform an action on the current personal FM song',
    {
      action: z
        .enum(['like', 'dislike', 'skip', 'trash'])
        .describe('Action to perform'),
      songId: z
        .number()
        .describe('The song ID from personal_fm response'),
    },
    async ({ action, songId }) => {
      if (action === 'like') {
        const result = await fmLike(songId, true);
        if (!result.success) {
          return {
            content: [
              { type: 'text', text: `Failed to like: ${result.error?.message}` },
            ],
            isError: true,
          };
        }
      } else if (action === 'dislike') {
        const result = await fmLike(songId, false);
        if (!result.success) {
          return {
            content: [
              { type: 'text', text: `Failed to dislike: ${result.error?.message}` },
            ],
            isError: true,
          };
        }
      } else if (action === 'trash') {
        const result = await fmTrash(songId);
        if (!result.success) {
          return {
            content: [
              { type: 'text', text: `Failed: ${result.error?.message}` },
            ],
            isError: true,
          };
        }
      }
      // skip: no API call needed — desktop client handles FM song transitions
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ success: true, action, songId }, null, 2),
          },
        ],
      };
    },
  );
}
