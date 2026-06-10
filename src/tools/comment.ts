import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { weapiPost } from '../netease/api.js';
import { ENDPOINTS } from '../netease/endpoints.js';

const COMMENT_TYPE_MAP: Record<string, number> = {
  song: 0,
  playlist: 2,
  album: 1,
};

function mapComment(c: any) {
  return {
    commentId: c.commentId,
    user: {
      id: c.user?.userId ?? 0,
      nickname: c.user?.nickname ?? '',
      avatarUrl: c.user?.avatarUrl ?? '',
    },
    content: c.content,
    time: c.time,
    likedCount: c.likedCount ?? 0,
  };
}

export function registerCommentTools(server: McpServer): void {
  server.tool(
    'comments',
    'Get comments for a song, playlist, or album',
    {
      type: z
        .enum(['song', 'playlist', 'album'])
        .describe('Resource type'),
      resourceId: z
        .number()
        .describe('Song, playlist, or album ID'),
      limit: z
        .number()
        .min(1)
        .max(100)
        .default(20)
        .describe('Comments per page'),
      offset: z
        .number()
        .min(0)
        .default(0)
        .describe('Pagination offset'),
    },
    async ({ type, resourceId, limit, offset }) => {
      const typeNum = COMMENT_TYPE_MAP[type] ?? 0;
      const result = await weapiPost<any>(ENDPOINTS.comment, {
        rid: resourceId,
        type: typeNum,
        limit,
        offset,
        needHot: 'true',
      });

      if (!result.success) {
        return {
          content: [
            { type: 'text', text: `Failed: ${result.error?.message}` },
          ],
          isError: true,
        };
      }

      const hotComments = (result.data?.hotComments ?? []).map(mapComment);
      const comments = (result.data?.comments ?? []).map(mapComment);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                hotComments,
                comments,
                total: result.data?.total ?? comments.length,
                hasMore: result.data?.more ?? false,
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );
}
