"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { formatTime, MAX_COMMENT, type Comment } from "@/lib/visa/review";
import { postComment, removeComment } from "../../actions";

/** The comments on one question or section, and a way to add one. */
export function Comments({
  applicationId,
  target,
  label,
  comments,
  editable,
}: {
  applicationId: string;
  target: string;
  label: string;
  comments: Comment[];
  editable: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();

  function post() {
    start(async () => {
      const result = await postComment(applicationId, target, draft ?? "").catch(() => null);
      if (!result?.ok) {
        setError(result?.error ?? "Couldn't reach the server. Your comment is still here, so try again.");
        return;
      }
      setDraft(null);
      setError(undefined);
      router.refresh();
    });
  }

  function remove(comment: Comment) {
    if (!window.confirm("Delete this comment?")) return;
    start(async () => {
      const result = await removeComment(applicationId, comment.id).catch(() => null);
      setError(result?.ok ? undefined : (result?.error ?? "Couldn't delete this comment. Try again."));
      router.refresh();
    });
  }

  if (!comments.length && !editable) return null;
  return (
    <div className="mt-1.5 whitespace-normal">
      {comments.map((comment) => (
        <div key={comment.id} className="mb-1.5 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
          <p className="break-words whitespace-pre-line">{comment.text}</p>
          <p className="mt-0.5 text-xs text-amber-900">
            {formatTime(comment.createdAt)}
            {editable && (
              <button
                type="button"
                disabled={busy}
                onClick={() => remove(comment)}
                className="ml-3 cursor-pointer font-medium underline"
              >
                Delete
              </button>
            )}
          </p>
        </div>
      ))}
      {editable &&
        (draft === null ? (
          <button
            type="button"
            onClick={() => setDraft("")}
            className="cursor-pointer text-sm font-medium text-teal-800 hover:underline"
          >
            Comment<span className="sr-only"> on {label}</span>
          </button>
        ) : (
          <div>
            <textarea
              autoFocus
              rows={2}
              value={draft}
              maxLength={MAX_COMMENT}
              aria-label={`Comment on ${label}`}
              onChange={(event) => setDraft(event.target.value)}
              className="block w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-sm outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/25"
            />
            <div className="mt-2 flex gap-4 text-sm font-medium">
              <button
                type="button"
                disabled={busy || !draft.trim()}
                onClick={post}
                className="cursor-pointer rounded-md bg-teal-800 px-3 py-1.5 text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Add comment
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setError(undefined);
                }}
                className="cursor-pointer text-slate-700 hover:underline"
              >
                Cancel
              </button>
            </div>
          </div>
        ))}
      {error && (
        <p role="alert" className="mt-1.5 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
