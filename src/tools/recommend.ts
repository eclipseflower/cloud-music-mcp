import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';

export function registerRecommendTools(server: McpServer): void {
  // ---- daily_recommend ----
  server.tool(
    'daily_recommend',
    'Get daily recommended songs (refreshed once per day)',
    {},
    async () => {
      const result = await weapiPost<any>(ENDPOINTS.dailyRecommend, {});
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const songs = (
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
      const result = await weapiPost<any>(ENDPOINTS.personalFm, {});
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const raw = result.data?.data ?? [];
      if (!raw.length) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                { song: null, message: 'No FM songs available' },
                null,
                2,
              ),
            },
          ],
        };
      }
      const s = raw[0];
      const song = {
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
      return {
        content: [
          { type: 'text', text: JSON.stringify(song, null, 2) },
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
      if (action === 'trash') {
        const result = await weapiPost<any>(ENDPOINTS.fmTrash, {
          id: songId,
          time: 25,
        });
        if (!result.success) {
          return {
            content: [
              {
                type: 'text',
                text: `Failed: ${result.error?.message}`,
              },
            ],
            isError: true,
          };
        }
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              { success: true, action, songId },
              null,
              2,
            ),
          },
        ],
      };
    },
  );
}
