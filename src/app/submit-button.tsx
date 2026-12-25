"use client";

import { useFormStatus } from "react-dom";

/** A form button that disables itself while its action runs. */
export function SubmitButton({
  children,
  className,
  confirm,
}: {
  children: React.ReactNode;
  className: string;
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      onClick={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
      className={`cursor-pointer disabled:cursor-wait disabled:opacity-60 ${className}`}
    >
      {children}
    </button>
  );
}
