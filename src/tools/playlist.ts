import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';

export function registerPlaylistTools(server: McpServer): void {
  // ---- user_playlists ----
  server.tool(
    'user_playlists',
    'List current user playlists (created and subscribed)',
    {
      limit: z
        .number()
        .min(1)
        .max(100)
        .default(50)
        .describe('Max playlists to return'),
      offset: z.number().min(0).default(0).describe('Pagination offset'),
    },
    async ({ limit, offset }) => {
      const result = await weapiPost<any>(ENDPOINTS.userPlaylist, {
        uid: 0,
        limit,
        offset,
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const playlists = (result.data?.playlist ?? []).map((p: any) => ({
        id: p.id,
        name: p.name,
        trackCount: p.trackCount,
        coverUrl: p.coverImgUrl,
        creator: {
          id: p.creator?.userId ?? 0,
          nickname: p.creator?.nickname ?? '',
        },
      }));
      return {
        content: [
          { type: 'text', text: JSON.stringify(playlists, null, 2) },
        ],
      };
    },
  );

  // ---- liked_songs ----
  server.tool(
    'liked_songs',
    'Get liked songs (我喜欢的音乐)',
    {
      limit: z
        .number()
        .min(1)
        .max(200)
        .default(50)
        .describe('Songs per page'),
      offset: z.number().min(0).default(0).describe('Pagination offset'),
    },
    async ({ limit, offset }) => {
      const result = await weapiPost<any>(ENDPOINTS.likelist, {
        uid: 0,
        limit,
        offset,
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const ids = (result.data?.ids ?? []) as number[];
      const pageIds = ids.slice(offset, offset + limit).join(',');
      if (!pageIds) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                { songs: [], total: ids.length },
                null,
                2,
              ),
            },
          ],
        };
      }
      const detailResult = await weapiPost<any>(ENDPOINTS.songDetail, {
        c: pageIds,
        ids: `[${pageIds}]`,
      });
      const songs = (detailResult.data?.songs ?? []).map((s: any) => ({
        id: s.id,
        name: s.name,
        artists: (s.ar ?? []).map((a: any) => ({ id: a.id, name: a.name })),
        album: {
          id: s.al?.id ?? 0,
          name: s.al?.name ?? '',
          coverUrl: s.al?.picUrl ?? '',
        },
        duration: s.dt ?? 0,
      }));
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ songs, total: ids.length }, null, 2),
          },
        ],
      };
    },
  );

  // ---- playlist_detail ----
  server.tool(
    'playlist_detail',
    'Get playlist metadata and full track list',
    { playlistId: z.number().describe('Playlist ID') },
    async ({ playlistId }) => {
      const result = await weapiPost<any>(ENDPOINTS.playlistDetail, {
        id: playlistId,
        n: 1000,
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      const pl = result.data?.playlist ?? {};
      const info = {
        id: pl.id,
        name: pl.name,
        coverUrl: pl.coverImgUrl,
        trackCount: pl.trackCount,
        creator: {
          id: pl.creator?.userId ?? 0,
          nickname: pl.creator?.nickname ?? '',
        },
        tracks: (pl.tracks ?? []).map((t: any) => ({
          id: t.id,
          name: t.name,
          artists: (t.ar ?? []).map((a: any) => ({
            id: a.id,
            name: a.name,
          })),
          album: {
            id: t.al?.id ?? 0,
            name: t.al?.name ?? '',
            coverUrl: t.al?.picUrl ?? '',
          },
          duration: t.dt ?? 0,
        })),
      };
      return {
        content: [
          { type: 'text', text: JSON.stringify(info, null, 2) },
        ],
      };
    },
  );

  // ---- playlist_create ----
  server.tool(
    'playlist_create',
    'Create a new playlist',
    {
      name: z.string().min(1).max(100).describe('Playlist name'),
      privacy: z
        .enum(['public', 'private'])
        .default('private')
        .describe('Playlist visibility'),
    },
    async ({ name, privacy }) => {
      const result = await weapiPost<any>(ENDPOINTS.playlistCreate, {
        name,
        privacy: privacy === 'private' ? 10 : 0,
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              result.data?.playlist ?? result.data,
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  // ---- playlist_tracks ----
  server.tool(
    'playlist_tracks',
    'Add or remove tracks from a playlist',
    {
      playlistId: z.number().describe('Playlist ID'),
      operation: z
        .enum(['add', 'remove'])
        .describe('Add or remove tracks'),
      trackIds: z
        .array(z.number())
        .describe('Song IDs to add or remove'),
    },
    async ({ playlistId, operation, trackIds }) => {
      const result = await weapiPost<any>(ENDPOINTS.playlistTracks, {
        op: operation === 'add' ? 'add' : 'del',
        pid: playlistId,
        trackIds: JSON.stringify(trackIds),
      });
      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              { success: true, operation, count: trackIds.length },
              null,
              2,
            ),
          },
        ],
      };
    },
  );
}
