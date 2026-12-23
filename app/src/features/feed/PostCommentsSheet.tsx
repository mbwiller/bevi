import { useQueryClient } from '@tanstack/react-query';
import { isApiError, type Comment } from '@bevi/shared';
import { useEffect, useMemo, useState } from 'react';

import {
  flattenPages,
  useAddComment,
  useAddReply,
  useCommentReplies,
  useCommentThreads,
  useMe,
  useRemoveComment,
  useToggleCommentLike,
} from '@/api/hooks';
import { keys } from '@/api/keys';
import { CommentsSheet } from '@/components/CommentsSheet';

import { useOpenProfile } from '../profile/useOpenProfile';
import { SafetyFlow } from '../safety/SafetyFlow';
import { useSafetyTarget } from '../safety/useSafetyTarget';
import { commentErrorMessage } from './commentError';

export interface PostCommentsSheetProps {
  /** The feed post whose comments are open; null closes the sheet. */
  eventId: string | null;
  onClose: () => void;
  /** The post is gone or hidden ('not_found' from the thread or from posting): close and say so. */
  onGone: () => void;
}

const isGone = (e: unknown) => isApiError(e) && e.code === 'not_found';

/**
 * CommentsSheet over a feed post's comments, Instagram-style (contract 3.30.0). `comments.threads`
 * pages its top-level comments newest first; the sheet reads oldest first, so the pages are
 * flattened and reversed, and "Load earlier comments" at the top fetches the next (older) page. A
 * thread's replies load when it is opened ("View N replies"), and posting a reply opens its thread.
 * Posting, replying, liking and deleting go through useAddComment / useAddReply /
 * useToggleCommentLike / useRemoveComment, which keep the threads and the post in the feed in step.
 */
export function PostCommentsSheet({ eventId, onClose, onGone }: PostCommentsSheetProps) {
  // Keep showing the last post's thread while the sheet animates closed.
  const [shownId, setShownId] = useState(eventId);
  if (eventId && eventId !== shownId) setShownId(eventId);
  const qc = useQueryClient();

  const me = useMe();
  const thread = useCommentThreads(shownId);
  const add = useAddComment();
  const addReply = useAddReply();
  const remove = useRemoveComment();
  const [error, setError] = useState<string | null>(null);
  // The threads opened on this post, in the order they were opened.
  const [openThreads, setOpenThreads] = useState<string[]>([]);
  const replyQueries = useCommentReplies(openThreads);
  const replies = useMemo(() => {
    const out: Record<string, Comment[] | undefined> = {};
    openThreads.forEach((id, i) => (out[id] = replyQueries[i]?.data));
    return out;
  }, [openThreads, replyQueries]);
  const loadingThreads = openThreads.filter((_, i) => replyQueries[i]?.isPending);
  const like = useToggleCommentLike({
    onFailed: (_vars, e) => {
      if (!isGone(e)) setError(commentErrorMessage('like', e));
    },
  });
  const [deleting, setDeleting] = useState<string[]>([]);
  // Someone else's comment whose More menu is open. Its sheet opens over this one, never in the root layout.
  const safety = useSafetyTarget();
  const openProfile = useOpenProfile();

  // Each opening starts without the last one's error, and with every thread folded.
  useEffect(() => {
    if (!eventId) return;
    setError(null);
    setOpenThreads([]);
  }, [eventId]);

  const comments = useMemo(() => {
    const seen = new Set<string>();
    const out: Comment[] = [];
    for (const c of flattenPages(thread.data)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      out.push(c);
    }
    return out.reverse();
  }, [thread.data]);

  const gone = !!eventId && isGone(thread.error);
  useEffect(() => {
    if (!gone || !shownId) return;
    // Drop the failed thread so the error can't greet a later opening.
    qc.removeQueries({ queryKey: keys.commentThreads(shownId) });
    onGone();
  }, [gone, shownId, onGone, qc]);

  const post = async (body: string, replyTo?: Comment): Promise<boolean> => {
    if (!shownId) return false;
    setError(null);
    try {
      if (replyTo) {
        const reply = await addReply.mutateAsync({ eventId: shownId, commentId: replyTo.id, body });
        const parent = reply.parentId;
        // The reply shows where it went: its thread opens.
        if (parent) setOpenThreads((open) => (open.includes(parent) ? open : [...open, parent]));
      } else {
        await add.mutateAsync({ eventId: shownId, body });
      }
      return true;
    } catch (e) {
      // A reply whose comment has gone is not the post going: say so and keep the draft.
      if (isGone(e) && !replyTo) onGone();
      else setError(commentErrorMessage(replyTo ? 'reply' : 'post', e));
      return false;
    }
  };

  const del = async (id: string) => {
    if (!shownId) return;
    setError(null);
    setDeleting((d) => [...d, id]);
    try {
      await remove.mutateAsync({ eventId: shownId, id });
    } catch (e) {
      // 'not_found': it's already gone (the hook refetches the thread); nothing to say.
      if (!isGone(e)) setError(commentErrorMessage('delete', e));
    } finally {
      setDeleting((d) => d.filter((x) => x !== id));
    }
  };

  return (
    <CommentsSheet
      open={!!eventId}
      comments={comments}
      replies={replies}
      openThreads={openThreads}
      loadingThreads={loadingThreads}
      onToggleThread={(id) => setOpenThreads((open) => (open.includes(id) ? open.filter((x) => x !== id) : [...open, id]))}
      onLike={(c) => like.mutate({ id: c.id, like: !c.likedByMe })}
      me={me.data}
      onClose={onClose}
      onPost={post}
      onDelete={(id) => void del(id)}
      onMore={(c) => safety.open({ kind: 'comment', id: c.id, author: c.author })}
      // The sheet is a Modal over the screen: it closes as the profile pushes beneath it.
      onOpenProfile={(id) => {
        onClose();
        openProfile(id);
      }}
      error={error}
      posting={add.isPending || addReply.isPending}
      deleting={deleting}
      loading={thread.isPending && !!shownId}
      loadError={thread.isError && !thread.data && !isGone(thread.error) ? thread.error : undefined}
      onRetry={() => void thread.refetch()}
      hasEarlier={thread.hasNextPage}
      loadingEarlier={thread.isFetchingNextPage}
      onLoadEarlier={() => {
        if (thread.hasNextPage && !thread.isFetchingNextPage) void thread.fetchNextPage();
      }}
    >
      {/* Inside the comments sheet's Modal, not beside it: on iOS a second Modal presented from the
          screen that already presents the first is refused, and a nested one presents from the first. */}
      <SafetyFlow target={safety.target} onClose={safety.close} />
    </CommentsSheet>
  );
}
