"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { MAX_COMMENT } from "@/lib/visa/review";
import { returnToTraveller } from "../../actions";

/** Returns the application to the traveller, with a message. */
export function SendBack({
  applicationId,
  hasComments,
  onClose,
}: {
  applicationId: string;
  hasComments: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string>();
  const [sending, start] = useTransition();

  function send() {
    start(async () => {
      const result = await returnToTraveller(applicationId, message).catch(() => null);
      if (result?.ok) {
        router.push("/agency");
        return;
      }
      setError(result?.error ?? "Couldn't reach the server. Your message is still here, so try again.");
    });
  }

  return (
    <section className="mt-8 rounded-md border border-slate-300 p-5">
      <h2 className="text-lg font-semibold">Send back for corrections</h2>
      <p className="mt-1 text-sm text-slate-600">
        The traveller can then edit the form and must sign and submit it again. You can&apos;t
        change it until they do.
      </p>
      <label className="mt-4 block text-sm font-medium text-slate-800">
        What should they correct?
        {hasComments && (
          <span className="font-normal text-slate-500"> (optional, they also see your comments)</span>
        )}
        <textarea
          autoFocus
          rows={3}
          value={message}
          maxLength={MAX_COMMENT}
          onChange={(event) => setMessage(event.target.value)}
          className="mt-1.5 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 font-normal outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/25"
        />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="mt-4 flex items-center gap-4 text-sm font-medium">
        <button
          type="button"
          disabled={sending || (!hasComments && !message.trim())}
          onClick={send}
          className="cursor-pointer rounded-md bg-teal-800 px-4 py-2 text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Send back
        </button>
        <button type="button" onClick={onClose} className="cursor-pointer text-slate-700 hover:underline">
          Cancel
        </button>
      </div>
    </section>
  );
}
