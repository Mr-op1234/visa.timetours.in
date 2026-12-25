"use client";

import { useState } from "react";

/** The addresses for connecting an AI app, with the secret hidden until asked. */
export function McpAddress({
  addresses,
}: {
  addresses: { label: string; url: string; key: string }[];
}) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  async function copy(url: string, key: string) {
    try {
      await navigator.clipboard.writeText(url + key);
      setCopied(url);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setShown(true); // Copying is blocked, so show it to be copied by hand.
    }
  }

  return (
    <section className="mt-5 rounded-md border border-slate-300 px-4 py-3 text-sm">
      <dl className="space-y-2">
        {addresses.map(({ label, url, key }) => (
          <div key={url} className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <dt className="w-36 font-semibold text-slate-900">{label}</dt>
            <dd className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1">
              <code className="min-w-0 font-mono break-all text-slate-800">
                {url}
                {shown ? key : "••••••••"}
              </code>
              <button
                type="button"
                onClick={() => copy(url, key)}
                className="cursor-pointer font-medium text-teal-800 hover:underline"
              >
                {copied === url ? "Copied" : "Copy"}
                <span className="sr-only"> {label}</span>
              </button>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-slate-600">
        Paste this into your AI app to connect it. Keep it private: anyone who has it can read and
        change applications.{" "}
        <button
          type="button"
          onClick={() => setShown(!shown)}
          className="cursor-pointer font-medium text-teal-800 hover:underline"
        >
          {shown ? "Hide key" : "Show key"}
        </button>
      </p>
    </section>
  );
}
