import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, type Comment, type CommentsApi, type Page, type PageParams } from '@bevi/shared';
import { mapError } from './errors';
import { mapComment, type CommentRpcRow } from './mappers';
import { clampLimit, decodeCursor, encodeCursor } from './paging';

interface CommentCursor {
  beforeId: number;
}

interface ReplyCursor {
  afterId: number;
}

export function createCommentsApi(client: SupabaseClient): CommentsApi {
  return {
    async list(eventId: string, page?: PageParams): Promise<Page<Comment>> {
      const limit = clampLimit(page?.limit);
      const cursor = decodeCursor<CommentCursor>(page?.cursor);

      const { data, error } = await client.rpc('get_comments', {
        p_event_id: Number(eventId),
        p_limit: limit,
        p_before_id: cursor?.beforeId ?? null,
      });
      if (error) throw mapError(error);

      const rows = data as CommentRpcRow[];
      const items = rows.map((row) => mapComment(client, row));
      const last = rows[rows.length - 1];
      const nextCursor =
        rows.length === limit && last ? encodeCursor({ beforeId: last.id } satisfies CommentCursor) : null;
      return { items, nextCursor };
    },

    async add(eventId: string, body: string): Promise<Comment> {
      const { data, error } = await client.rpc('add_comment', {
        p_event_id: Number(eventId),
        p_body: body,
      });
      if (error) throw mapError(error);

      const row = (data as CommentRpcRow[])[0];
      if (!row) throw new ApiError('unknown', 'add_comment returned no row');
      return mapComment(client, row);
    },

    async remove(id: string): Promise<void> {
      const { error } = await client.rpc('delete_comment', { p_id: Number(id) });
      if (error) throw mapError(error);
    },

    async threads(eventId: string, page?: PageParams): Promise<Page<Comment>> {
      const limit = clampLimit(page?.limit);
      const cursor = decodeCursor<CommentCursor>(page?.cursor);

      const { data, error } = await client.rpc('get_comment_threads', {
        p_event_id: Number(eventId),
        p_limit: limit,
        p_before_id: cursor?.beforeId ?? null,
      });
      if (error) throw mapError(error);

      const rows = data as CommentRpcRow[];
      const last = rows[rows.length - 1];
      const nextCursor =
        rows.length === limit && last ? encodeCursor({ beforeId: last.id } satisfies CommentCursor) : null;
      return { items: rows.map((row) => mapComment(client, row)), nextCursor };
    },

    async replies(commentId: string, page?: PageParams): Promise<Page<Comment>> {
      const limit = clampLimit(page?.limit);
      const cursor = decodeCursor<ReplyCursor>(page?.cursor);

      const { data, error } = await client.rpc('get_comment_replies', {
        p_comment_id: Number(commentId),
        p_limit: limit,
        p_after_id: cursor?.afterId ?? null,
      });
      if (error) throw mapError(error);

      const rows = data as CommentRpcRow[];
      const last = rows[rows.length - 1];
      const nextCursor =
        rows.length === limit && last ? encodeCursor({ afterId: last.id } satisfies ReplyCursor) : null;
      return { items: rows.map((row) => mapComment(client, row)), nextCursor };
    },

    async reply(commentId: string, body: string): Promise<Comment> {
      const { data, error } = await client.rpc('add_reply', {
        p_comment_id: Number(commentId),
        p_body: body,
      });
      if (error) throw mapError(error);

      const row = (data as CommentRpcRow[])[0];
      if (!row) throw new ApiError('unknown', 'add_reply returned no row');
      return mapComment(client, row);
    },

    async like(commentId: string): Promise<void> {
      const { error } = await client.rpc('like_comment', { p_comment_id: Number(commentId) });
      if (error) throw mapError(error);
    },

    async unlike(commentId: string): Promise<void> {
      const { error } = await client.rpc('unlike_comment', { p_comment_id: Number(commentId) });
      if (error) throw mapError(error);
    },
  };
}
