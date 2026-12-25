import { describeTarget, formatTime, type Comment } from "@/lib/visa/review";

/** Comments to read. `named` says what each is about, for use away from it. */
export function CommentList({ comments, named }: { comments: Comment[]; named?: boolean }) {
  if (!comments.length) return null;
  return (
    <ul className="mt-2 space-y-1.5 whitespace-normal">
      {comments.map((comment) => (
        <li key={comment.id} className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {named && <p className="font-medium">{describeTarget(comment.target)}</p>}
          <p className="break-words whitespace-pre-line">{comment.text}</p>
          <p className="mt-0.5 text-xs text-amber-900">{formatTime(comment.createdAt)}</p>
        </li>
      ))}
    </ul>
  );
}
