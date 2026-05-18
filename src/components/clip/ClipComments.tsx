"use client";

/**
 * Threaded comments thread for a single clip.
 *
 * Used inside the project detail page. Owner + team members can read/write.
 * Comments are NOT public — invisible on /share routes.
 *
 * Threading is shallow: top-level + one level of replies. Deep nesting hurts
 * UX in agency review use cases (TikTok-style flat threads work better).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/components/providers/ToastProvider";
import { cn } from "@/lib/utils";

interface Author {
  id: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
}

interface Comment {
  id: string;
  body: string;
  parentId: string | null;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
  author: Author;
}

interface ThreadedComment extends Comment {
  replies: Comment[];
}

interface Props {
  clipId: string;
  /** Current user ID — used to show/hide delete buttons */
  currentUserId: string;
}

function group(comments: Comment[]): ThreadedComment[] {
  const top: ThreadedComment[] = [];
  const map = new Map<string, ThreadedComment>();
  for (const c of comments) {
    if (!c.parentId) {
      const t: ThreadedComment = { ...c, replies: [] };
      top.push(t);
      map.set(c.id, t);
    }
  }
  for (const c of comments) {
    if (c.parentId) {
      const parent = map.get(c.parentId);
      if (parent) parent.replies.push(c);
      else top.push({ ...c, replies: [] }); // orphaned reply becomes top-level
    }
  }
  return top;
}

function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  const sec = Math.round(diff / 1000);
  if (sec < 60) return "şimdi";
  if (sec < 3600) return `${Math.round(sec / 60)}dk önce`;
  if (sec < 86400) return `${Math.round(sec / 3600)}sa önce`;
  if (sec < 604800) return `${Math.round(sec / 86400)}g önce`;
  return new Date(iso).toLocaleDateString("tr-TR");
}

export default function ClipComments({ clipId, currentUserId }: Props) {
  const toast = useToast();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/clips/${clipId}/comments`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Yüklenemedi");
      setComments(json.data.comments as Comment[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hata");
    } finally {
      setLoading(false);
    }
  }, [clipId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const threaded = useMemo(() => group(comments), [comments]);

  async function send() {
    if (!draft.trim() || posting) return;
    setPosting(true);
    try {
      const res = await fetch(`/api/clips/${clipId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: draft.trim(),
          parentId: replyTo,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Gönderilemedi");
      setDraft("");
      setReplyTo(null);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata");
    } finally {
      setPosting(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("Bu yorumu silmek istediğine emin misin?")) return;
    try {
      const res = await fetch(`/api/clips/${clipId}/comments/${id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Silinemedi");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata");
    }
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <span className="text-base">💬</span>
          İç Notlar
          {comments.length > 0 && (
            <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-400">
              {comments.length}
            </span>
          )}
        </h3>
        <span className="text-[10px] uppercase tracking-widest text-zinc-500">
          Takım gizli
        </span>
      </div>

      {/* Compose */}
      <div className="mb-3 space-y-2">
        {replyTo && (
          <div className="flex items-center justify-between rounded-lg border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-[10px] text-violet-300">
            <span>Yanıtlanıyor</span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="hover:text-violet-100"
            >
              İptal
            </button>
          </div>
        )}
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={replyTo ? "Yanıtını yaz…" : "Bir not ekle…"}
          rows={2}
          className="w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
          maxLength={2000}
        />
        <div className="flex items-center justify-between text-[10px]">
          <span className="text-zinc-600">{draft.length}/2000</span>
          <button
            type="button"
            onClick={send}
            disabled={posting || !draft.trim()}
            className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
          >
            {posting ? "Gönderiliyor…" : "Gönder"}
          </button>
        </div>
      </div>

      {/* Thread */}
      {loading ? (
        <ul className="space-y-2">
          {[0, 1, 2].map((i) => (
            <li
              key={i}
              className="h-12 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
            />
          ))}
        </ul>
      ) : error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-300">
          ⚠️ {error}
        </p>
      ) : threaded.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          Henüz not yok. İlk yorumu sen yaz.
        </p>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {threaded.map((c) => (
              <CommentItem
                key={c.id}
                comment={c}
                currentUserId={currentUserId}
                onReply={() => setReplyTo(c.id)}
                onDelete={() => remove(c.id)}
                onDeleteReply={remove}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}

function CommentItem({
  comment,
  currentUserId,
  onReply,
  onDelete,
  onDeleteReply,
}: {
  comment: ThreadedComment;
  currentUserId: string;
  onReply: () => void;
  onDelete: () => void;
  onDeleteReply: (id: string) => void;
}) {
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3"
    >
      <CommentBody comment={comment} />
      <div className="mt-2 flex items-center gap-2 text-[10px]">
        <button
          type="button"
          onClick={onReply}
          className="text-zinc-500 hover:text-violet-300"
        >
          ↳ Yanıtla
        </button>
        {comment.author.id === currentUserId && !comment.deleted && (
          <button
            type="button"
            onClick={onDelete}
            className="text-zinc-500 hover:text-red-300"
          >
            Sil
          </button>
        )}
      </div>
      {comment.replies.length > 0 && (
        <ul className="mt-2 space-y-2 border-l border-zinc-800 pl-3">
          {comment.replies.map((r) => (
            <li
              key={r.id}
              className="rounded-lg bg-zinc-900/40 p-2.5"
            >
              <CommentBody comment={r} />
              {r.author.id === currentUserId && !r.deleted && (
                <button
                  type="button"
                  onClick={() => onDeleteReply(r.id)}
                  className="mt-1 text-[10px] text-zinc-500 hover:text-red-300"
                >
                  Sil
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </motion.li>
  );
}

function CommentBody({ comment }: { comment: Comment }) {
  return (
    <div className="flex items-start gap-2">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-600/20">
        {comment.author.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={comment.author.avatarUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-[10px] font-bold text-violet-300">
            {(comment.author.name ?? comment.author.email ?? "?")[0]?.toUpperCase()}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="truncate text-xs font-semibold text-zinc-200">
            {comment.author.name ?? comment.author.email ?? "Anonim"}
          </span>
          <span className="text-[10px] text-zinc-600">
            {relativeTime(comment.createdAt)}
          </span>
        </div>
        <p
          className={cn(
            "mt-0.5 whitespace-pre-wrap break-words text-xs",
            comment.deleted ? "italic text-zinc-600" : "text-zinc-300"
          )}
        >
          {comment.body}
        </p>
      </div>
    </div>
  );
}
