"use client";

import { useRouter } from "next/navigation";

/** A table row that opens the application, unless text is being selected. */
export function ApplicationRow({ href, children }: { href: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <tr
      onClick={(event) => {
        // Links and buttons inside the row handle their own clicks.
        if ((event.target as HTMLElement).closest("a, button")) return;
        if (!window.getSelection()?.toString()) router.push(href);
      }}
      className="group cursor-pointer"
    >
      {children}
    </tr>
  );
}
