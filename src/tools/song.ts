import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';
import type {
  SongUrlInfo,
  QualityLevel,
  SongDetail,
  LyricData,
} from '../types/index.js';

const QUALITY_DOWNGRADE: QualityLevel[] = [
  'lossless',
  'exhigh',
  'higher',
  'standard',
];

function isQualityAtOrBelow(q: QualityLevel, max: QualityLevel): boolean {
  const idx = QUALITY_DOWNGRADE.indexOf(q);
  const maxIdx = QUALITY_DOWNGRADE.indexOf(max);
  return idx >= maxIdx;
}

function getBitrate(q: QualityLevel): number {
  switch (q) {
    case 'standard':
      return 96000;
    case 'higher':
      return 160000;
    case 'exhigh':
      return 320000;
    case 'lossless':
      return 999000;
  }
}

export function registerSongTools(server: McpServer): void {
  // ---- song_url ----
  server.tool(
    'song_url',
    'Get playable URLs for songs with auto quality downgrade',
    {
      songIds: z
        .array(z.number())
        .min(1)
        .max(100)
        .describe('Song IDs'),
      quality: z
        .enum(['standard', 'higher', 'exhigh', 'lossless'])
        .default('exhigh')
        .describe('Desired audio quality'),
    },
    async ({ songIds, quality }) => {
      const idStr = songIds.join(',');

      let lastError: string | undefined;
      for (const q of QUALITY_DOWNGRADE) {
        if (!isQualityAtOrBelow(q, quality as QualityLevel)) continue;

        const result = await weapiPost<any>(ENDPOINTS.songUrl, {
          ids: `[${idStr}]`,
          br: getBitrate(q),
        });

        if (!result.success || !result.data?.data) {
          lastError = result.error?.message;
          continue;
        }

        const data = result.data.data as any[];
        if (!data.length || data.every((d) => !d.url)) {
          lastError = 'No playable URL at this quality';
          continue;
        }

        const urls: SongUrlInfo[] = data.map((d: any) => ({
          id: d.id,
          url: d.url || null,
          actualQuality: q,
          requestedQuality: quality as QualityLevel,
          validSeconds: d.time ?? d.expi ?? 300,
          available: !!d.url,
          reason: d.url
            ? undefined
            : d.freeTrialInfo
              ? 'VIP restricted'
              : 'unavailable',
        }));

        return {
          content: [
            { type: 'text', text: JSON.stringify(urls, null, 2) },
          ],
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: `Failed to get playable URLs: ${lastError}`,
          },
        ],
        isError: true,
      };
    },
  );

  // ---- song_detail ----
  server.tool(
    'song_detail',
    'Get song metadata (name, artist, album, duration)',
    {
      songIds: z
        .array(z.number())
        .min(1)
        .max(100)
        .describe('Song IDs'),
    },
    async ({ songIds }) => {
      const idStr = songIds.join(',');
      const result = await weapiPost<any>(ENDPOINTS.songDetail, {
        c: idStr,
        ids: `[${idStr}]`,
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const songs: SongDetail[] = (result.data?.songs ?? []).map(
        (s: any) => ({
          id: s.id,
          name: s.name,
          artists: (s.ar ?? []).map((a: any) => ({
            id: a.id,
            name: a.name,
          })),
          album: {
            id: s.al?.id ?? 0,
            name: s.al?.name ?? '',
            coverUrl: s.al?.picUrl ?? '',
          },
          duration: s.dt ?? 0,
          mvId: s.mv ?? undefined,
        }),
      );
      return {
        content: [
          { type: 'text', text: JSON.stringify(songs, null, 2) },
        ],
      };
    },
  );

  // ---- lyric ----
  server.tool(
    'lyric',
    'Get lyrics for a song (original + translated)',
    { songId: z.number().describe('Song ID') },
    async ({ songId }) => {
      const result = await weapiPost<any>(ENDPOINTS.lyric, {
        id: songId,
        lv: -1,
        tv: -1,
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const lyric: LyricData = {
        lyric: result.data?.lrc?.lyric ?? '',
        tlyric: result.data?.tlyric?.lyric || undefined,
      };
      return {
        content: [
          { type: 'text', text: JSON.stringify(lyric, null, 2) },
        ],
      };
    },
  );
}
