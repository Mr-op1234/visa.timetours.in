"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Answers, Value } from "@/lib/visa/types";
import { saveDraft, type SaveResult } from "../actions";

const DELAY_MS = 800;

export type SaveState = { status: "saved" | "saving" } | { status: "failed"; error: string };

/** Queues changed answers and saves them shortly after typing stops. */
export function useAutosave(id: string) {
  const [state, setState] = useState<SaveState>({ status: "saved" });
  const pending = useRef<Answers>({});
  const inFlight = useRef<Promise<SaveResult> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Saves everything now. Resolves to false if it could not be saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    while (inFlight.current) await inFlight.current;
    const changes = pending.current;
    if (!Object.keys(changes).length) return true;

    pending.current = {};
    setState({ status: "saving" });
    inFlight.current = saveDraft(id, changes).catch(() => ({
      ok: false,
      error: "Couldn't reach the server.",
    }));
    const result = await inFlight.current;
    inFlight.current = null;

    if (!result.ok) {
      // Newer edits win over the ones that failed to save.
      pending.current = { ...changes, ...pending.current };
      setState({ status: "failed", error: result.error });
      return false;
    }
    if (!Object.keys(pending.current).length) setState({ status: "saved" });
    return true;
  }, [id]);

  const queue = useCallback(
    (fieldId: string, value: Value) => {
      pending.current[fieldId] = value;
      setState({ status: "saving" });
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DELAY_MS);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (inFlight.current || Object.keys(pending.current).length) {
        void flush();
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flush(); // Leaving through a link inside the app.
    };
  }, [flush]);

  return { state, queue, flush };
}
