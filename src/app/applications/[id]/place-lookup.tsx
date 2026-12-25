"use client";

import { useEffect, useRef } from "react";
import type { Place } from "@/lib/places";
import { text, type Answers, type Group } from "@/lib/visa/types";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Wraps a group's city, state and country fields. When the traveller leaves one
 * of them, looks the place up and quietly fills in the rest. It only fills empty
 * fields and ones it filled itself, never something the traveller entered.
 */
export function PlaceLookup({
  place,
  answers,
  onFill,
  children,
}: {
  place: NonNullable<Group["place"]>;
  answers: Answers;
  /** Receives all filled fields together. */
  onFill: (changes: Record<string, string>) => void;
  children: React.ReactNode;
}) {
  const current = {
    city: text(answers, place.city).trim(),
    state: text(answers, place.state).trim(),
    country: text(answers, place.country),
  };
  const latest = useRef(current);
  const latestFill = useRef(onFill);
  const checked = useRef(current);
  const filled = useRef<Partial<Place>>({});

  useEffect(() => {
    latest.current = current;
    latestFill.current = onFill;
  });

  async function lookUp() {
    const now = latest.current;
    const before = checked.current;
    if (now.city === before.city && now.state === before.state && now.country === before.country)
      return;
    checked.current = now;

    const mayFill = (field: "state" | "country") =>
      !now[field] || now[field] === filled.current[field];
    if (!now.city && !now.state) return;
    if (!mayFill("state") && !mayFill("country")) return;

    const country = mayFill("country") ? "" : now.country;
    const response = await fetch("/api/places", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(now.city ? { city: now.city, country } : { state: now.state, country }),
    }).catch(() => null);
    if (!response?.ok) return;
    const { places } = (await response.json()) as { places: Place[] };

    // Ignore the answer if the traveller has typed something else meanwhile.
    const after = latest.current;
    if (after.city !== now.city || after.state !== now.state || after.country !== now.country)
      return;

    // With a state the traveller entered, only a match in that state will do.
    const best =
      now.city && !mayFill("state") ? places.find((p) => same(p.state, now.state)) : places[0];
    if (!best) return;

    const next: Partial<Place> = {};
    if (now.city && mayFill("state")) next.state = best.state;
    if (mayFill("country")) next.country = best.country;
    // The lookup took a moment, so use the handler that knows the latest answers.
    latestFill.current({
      ...(next.state !== undefined && { [place.state]: next.state }),
      ...(next.country !== undefined && { [place.country]: next.country }),
    });
    filled.current = { ...filled.current, ...next };
    checked.current = { ...now, ...next };
  }

  return (
    // Wait a moment so the field's own blur handling has updated the answers.
    <div onBlur={() => setTimeout(lookUp)}>{children}</div>
  );
}
