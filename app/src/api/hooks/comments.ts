import { useInfiniteQuery, useMutation, useQueries, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { isApiError, type Comment, type FeedItem, type Page } from '@bevi/shared';

import { api } from '../client';
import { keys } from '../keys';
import { FEED_ITEM_PREFIXES } from './feed';
import { cursorPaging, filterCachedItems, mapCachedItems } from './util';

/** `FeedItem.comments` holds the post's first this-many comments, oldest first (contract). */
export const FEED_ITEM_COMMENTS = 7;

/** Comments per `comments.list` page. */
export const COMMENTS_PAGE = 20;

/**
 * A post's thread, NEWEST first, 20 per page (as `comments.list` returns it); the next page is older.
 * The sheet reverses it to read oldest first. Throws 'not_found' when the post is gone or hidden.
 */
export function useComments(eventId: string | null) {
  return useInfiniteQuery({
    queryKey: keys.comments(eventId ?? ''),
    queryFn: ({ pageParam }) => api.comments.list(eventId!, { cursor: pageParam, limit: COMMENTS_PAGE }),
    enabled: !!eventId,
    ...cursorPaging,
  });
}

type Thread = InfiniteData<Page<Comment>, string | undefined>;

/** Applies `fn` to the post `eventId` in every FeedItem cache. */
function updatePost(qc: QueryClient, eventId: string, fn: (item: FeedItem) => FeedItem): void {
  for (const queryKey of FEED_ITEM_PREFIXES) {
    qc.setQueriesData({ queryKey }, (data: unknown) => mapCachedItems<FeedItem>(data, (item) => (item.id === eventId ? fn(item) : item)));
  }
}

function invalidatePosts(qc: QueryClient): Promise<unknown> {
  return Promise.all(FEED_ITEM_PREFIXES.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export interface AddCommentVars {
  eventId: string;
  body: string;
}

/**
 * Posts a comment. Not optimistic: the composer keeps the text until the server has it, so a
 * 'validation', 'rate_limited' or 'network' failure leaves the draft to retry. networkMode 'always'
 * makes an offline tap fail at once with 'network' instead of waiting, paused, for a connection.
 *
 * On success the comment goes to the newest end of the thread (the first page) and to the post in
 * every FeedItem cache: `commentCount` + 1, and appended to `comments` while it holds fewer than seven
 * (the contract's first seven, oldest first, so a newer comment never displaces one of them).
 */
export function useAddComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ eventId, body }: AddCommentVars) => api.comments.add(eventId, body),
    networkMode: 'always',
    onSuccess: (comment, { eventId }) => {
      const prepend = (data: Thread | undefined) => {
        if (!data?.pages.length || data.pages.some((p) => p.items.some((c) => c.id === comment.id))) return data;
        const [first, ...rest] = data.pages;
        return { ...data, pages: [{ ...first!, items: [comment, ...first!.items] }, ...rest] };
      };
      qc.setQueryData<Thread>(keys.comments(eventId), prepend);
      qc.setQueryData<Thread>(keys.commentThreads(eventId), prepend);
      updatePost(qc, eventId, (item) =>
        item.comments.some((c) => c.id === comment.id)
          ? item
          : {
              ...item,
              commentCount: item.commentCount + 1,
              comments: item.comments.length < FEED_ITEM_COMMENTS ? [...item.comments, comment] : item.comments,
            },
      );
    },
  });
}

export interface RemoveCommentVars {
  /** The post the comment is on. */
  eventId: string;
  /** The comment's id. */
  id: string;
}

/**
 * Deletes one of your comments (idempotent). On success it leaves every cache that shows it: the
 * thread (a top-level comment takes its replies with it, as on the server), its thread's replies (a
 * reply lowers its top-level comment's `replyCount`), and the post in every FeedItem cache, whose
 * `commentCount` drops by everything that went. When that leaves the post's inline comments short
 * of what it has, or no cache held the comment (so the count can't be trusted to move), the feed
 * refetches. 'not_found' (not yours, or never existed) refetches the threads and the feed.
 */
export function useRemoveComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: RemoveCommentVars) => api.comments.remove(id),
    networkMode: 'always',
    onSuccess: (_data, { eventId, id }) => {
      // What went: the comment, and if it led a thread, its replies.
      let found: Comment | undefined;
      const look = (data: unknown) =>
        mapCachedItems<Comment>(data, (c) => {
          if (c.id === id) found = c;
          return c;
        });
      for (const [, data] of qc.getQueriesData({ queryKey: keys.commentThreadsAll })) look(data);
      for (const [, data] of qc.getQueriesData<Comment[]>({ queryKey: keys.commentRepliesAll })) look(data);
      look(qc.getQueryData(keys.comments(eventId)));

      const gone = (data: unknown) => filterCachedItems<Comment>(data, (c) => c.id !== id && c.parentId !== id);
      qc.setQueryData(keys.comments(eventId), gone);
      qc.setQueryData(keys.commentThreads(eventId), gone);
      qc.setQueriesData({ queryKey: keys.commentRepliesAll }, gone);
      qc.removeQueries({ queryKey: keys.commentReplies(id), exact: true });
      if (found?.parentId) patchComment(qc, found.parentId, (c) => ({ ...c, replyCount: Math.max(0, c.replyCount - 1) }));
      const removed = found ? 1 + (found.parentId ? 0 : found.replyCount) : 0;

      let refill = false;
      updatePost(qc, eventId, (item) => {
        const inline = item.comments.some((c) => c.id === id);
        if (!found && !inline) {
          refill = true;
          return item;
        }
        const comments = item.comments.filter((c) => c.id !== id);
        const commentCount = Math.max(0, item.commentCount - Math.max(removed, inline ? 1 : 0));
        if (inline && commentCount > comments.length) refill = true;
        return { ...item, commentCount, comments };
      });
      if (refill) void invalidatePosts(qc);
    },
    onError: (error, { eventId }) => {
      if (!isApiError(error) || error.code !== 'not_found') return;
      void qc.invalidateQueries({ queryKey: keys.comments(eventId) });
      void qc.invalidateQueries({ queryKey: keys.commentThreads(eventId) });
      void qc.invalidateQueries({ queryKey: keys.commentRepliesAll });
      void invalidatePosts(qc);
    },
  });
}

// ---------------------------------------------------------------------------
// 3.30.0: threads, replies and comment likes
// ---------------------------------------------------------------------------

/**
 * A post's TOP-LEVEL comments, newest first, 20 per page (`comments.threads`); each carries its
 * `replyCount`, and its replies load per thread with `useCommentReplies`. The sheet reverses it to
 * read oldest first. Throws 'not_found' when the post is gone or hidden.
 */
export function useCommentThreads(eventId: string | null) {
  return useInfiniteQuery({
    queryKey: keys.commentThreads(eventId ?? ''),
    queryFn: ({ pageParam }) => api.comments.threads(eventId!, { cursor: pageParam, limit: COMMENTS_PAGE }),
    enabled: !!eventId,
    ...cursorPaging,
  });
}

/** A thread holds at most this many replies on screen; `comments.replies` pages at 50. */
const REPLIES_MAX = 200;

async function allReplies(commentId: string): Promise<Comment[]> {
  const out: Comment[] = [];
  let cursor: string | undefined;
  do {
    const page = await api.comments.replies(commentId, { cursor, limit: 50 });
    out.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && out.length < REPLIES_MAX);
  return out;
}

/**
 * The replies of each thread in `commentIds` (the ones the reader opened), oldest first, each
 * thread fetched whole on opening. Keyed by comment id.
 */
export function useCommentReplies(commentIds: readonly string[]) {
  return useQueries({
    queries: commentIds.map((id) => ({ queryKey: keys.commentReplies(id), queryFn: () => allReplies(id) })),
  });
}

/** Applies `fn` to the comment `id` wherever a cache holds it: threads, replies, the flat list, and posts' inline comments. */
function patchComment(qc: QueryClient, id: string, fn: (c: Comment) => Comment): void {
  const inPage = (data: unknown) =>
    mapCachedItems<Comment>(data, (c) => (c.id === id ? fn(c) : c));
  qc.setQueriesData({ queryKey: keys.commentThreadsAll }, inPage);
  qc.setQueriesData({ queryKey: keys.commentRepliesAll }, (data: Comment[] | undefined) =>
    data?.some((c) => c.id === id) ? data.map((c) => (c.id === id ? fn(c) : c)) : data,
  );
  for (const queryKey of FEED_ITEM_PREFIXES) {
    qc.setQueriesData({ queryKey }, (data: unknown) =>
      mapCachedItems<FeedItem>(data, (item) =>
        item.comments.some((c) => c.id === id) ? { ...item, comments: item.comments.map((c) => (c.id === id ? fn(c) : c)) } : item,
      ),
    );
  }
}

function withLike(c: Comment, liked: boolean): Comment {
  return c.likedByMe === liked ? c : { ...c, likedByMe: liked, likeCount: Math.max(0, c.likeCount + (liked ? 1 : -1)) };
}

export interface CommentLikeVars {
  /** The comment's id. */
  id: string;
  /** Like (true) or take the like back (false). */
  like: boolean;
}

interface CommentLikeChain {
  latest: number;
  confirmed: boolean;
}

const commentLikeChains = new WeakMap<QueryClient, Map<string, CommentLikeChain>>();

/**
 * Likes or unlikes a comment, optimistically: the heart and the count move at once in every cache
 * that holds the comment. Taps run one at a time per comment, and when the last one settles the
 * comment shows what the server confirmed, so a failure (or a refetch that landed mid-tap) puts the
 * heart back where it truly is. 'not_found' (the comment went) refetches the thread.
 */
export function useToggleCommentLike({ onFailed }: { onFailed?: (vars: CommentLikeVars, error: unknown) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, like }: CommentLikeVars) => (like ? api.comments.like(id) : api.comments.unlike(id)),
    scope: { id: 'comments.like' },
    networkMode: 'always',
    onMutate: async ({ id, like }) => {
      let chains = commentLikeChains.get(qc);
      if (!chains) commentLikeChains.set(qc, (chains = new Map()));
      const chain = chains.get(id) ?? { latest: 0, confirmed: !like };
      chain.latest += 1;
      chains.set(id, chain);
      patchComment(qc, id, (c) => withLike(c, like));
      return { seq: chain.latest };
    },
    onSuccess: (_data, { id, like }) => {
      const chain = commentLikeChains.get(qc)?.get(id);
      if (chain) chain.confirmed = like;
    },
    onSettled: (_data, error, vars, ctx) => {
      const chains = commentLikeChains.get(qc);
      const chain = chains?.get(vars.id);
      if (!chains || !chain || ctx?.seq !== chain.latest) return;
      chains.delete(vars.id);
      patchComment(qc, vars.id, (c) => withLike(c, chain.confirmed));
      if (isApiError(error) && error.code === 'not_found') {
        void qc.invalidateQueries({ queryKey: keys.commentThreadsAll });
        void qc.invalidateQueries({ queryKey: keys.commentRepliesAll });
      }
      if (error) onFailed?.(vars, error);
    },
  });
}

export interface AddReplyVars {
  /** The post the thread is on. */
  eventId: string;
  /** The comment being replied to: a top-level comment, or a reply in its thread. */
  commentId: string;
  body: string;
}

/**
 * Posts a reply. Not optimistic, like `useAddComment`: the composer keeps the text until the server
 * has it. On success the reply joins the end of its thread's replies, the top-level comment's
 * `replyCount` goes up by one, and so does the post's `commentCount` in every FeedItem cache.
 */
export function useAddReply() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ commentId, body }: AddReplyVars) => api.comments.reply(commentId, body),
    networkMode: 'always',
    onSuccess: (reply, { eventId }) => {
      const parentId = reply.parentId;
      if (!parentId) return;
      qc.setQueryData<Comment[]>(keys.commentReplies(parentId), (data) =>
        data ? (data.some((c) => c.id === reply.id) ? data : [...data, reply]) : [reply],
      );
      patchComment(qc, parentId, (c) => ({ ...c, replyCount: c.replyCount + 1 }));
      updatePost(qc, eventId, (item) => ({ ...item, commentCount: item.commentCount + 1 }));
    },
  });
}
