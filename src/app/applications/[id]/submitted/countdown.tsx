"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Counts down, then opens the home dashboard with fresh data. */
export function Countdown({ seconds }: { seconds: number }) {
  const router = useRouter();
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    if (left > 0) {
      const timer = setTimeout(() => setLeft(left - 1), 1000);
      return () => clearTimeout(timer);
    }
    // Replaces this page, so the browser's Back button doesn't return to it.
    router.replace("/");
  }, [left, router]);

  return (
    <>
      <p className="mt-2 text-lg text-slate-700">
        Redirecting you to the home screen in <span className="tabular-nums">{left}s</span>
      </p>
      <Link href="/" replace className="mt-5 font-medium text-teal-800 underline">
        Go now
      </Link>
    </>
  );
}
