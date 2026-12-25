import { displayAnswer, formatText, getField, rowId, visibleGroups, visibleRowFields } from "./answers";
import { EXTRA } from "./extra-forms";
import { SECTIONS } from "./sections";
import type { Answers, Field, Row, Section, Value } from "./types";

// What the agency does with a submitted application: comments and changes.

export type Comment = { id: string; target: string; text: string; createdAt: number };
export type Change = {
  id: number;
  /** "assistant" is the agency working through an AI assistant. */
  by: "agency" | "assistant" | "traveller";
  label: string;
  before: string;
  after: string;
  createdAt: number;
};

export const MAX_COMMENT = 2000;

/** Answers only the traveller may give: their confirmation and signature. */
const TRAVELLER_ONLY = new Set(
  SECTIONS.flatMap((s) => s.groups.filter((g) => g.travellerOnly).flatMap((g) => g.fields)).map(
    (f) => f.id,
  ),
);
export const agencyMayEdit = (sections: Section[], id: string) =>
  getField(sections, id) !== undefined && !TRAVELLER_ONLY.has(id);

/** Removes the traveller's confirmation and signature, so they sign again. */
export const withoutSignature = (answers: Answers): Answers =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => !TRAVELLER_ONLY.has(id)));

/** For comments about the application as a whole. */
export const WHOLE = "application";

export const sectionTarget = (id: string) => `section:${id}`;

/**
 * The name of what a comment is about: everything (WHOLE), a section ("section:trip"), a question
 * ("surname"), or a question about one list entry ("companions.ab12.mobile").
 */
export function describeTarget(sections: Section[], target: string): string | undefined {
  if (target === WHOLE) return "Whole application";
  if (target.startsWith("section:")) {
    return sections.find((s) => sectionTarget(s.id) === target)?.title;
  }
  const [id, , innerId, ...rest] = target.split(".");
  const field = getField(sections, id);
  if (target === id || !field) return field?.label;
  const inner = field.fields?.find((f) => f.id === innerId);
  return inner && !rest.length ? `${field.label}: ${inner.label}` : undefined;
}

/** The section a comment belongs to. */
export const sectionOf = (sections: Section[], target: string) =>
  sections.find(
    (section) =>
      sectionTarget(section.id) === target ||
      section.groups.some((group) => group.fields.some((f) => f.id === target.split(".")[0])),
  )?.id;

/** Where the form keeps a comment's question: "companions.0.mobile". */
export function fieldPath(target: string, answers: Answers): string | undefined {
  if (target === WHOLE || target.startsWith("section:")) return;
  const [id, entry, innerId] = target.split(".");
  if (!entry) return id;
  const index = ((answers[id] ?? []) as Row[]).findIndex((row, i) => rowId(row, i) === entry);
  return index < 0 ? undefined : `${id}.${index}.${innerId}`;
}

/** Whether the summary shows this question, so a comment on it has a place. */
export function isShown(sections: Section[], target: string, answers: Answers): boolean {
  const [id, entry, innerId] = target.split(".");
  if (target === WHOLE || target.startsWith("section:")) return true;
  const field = sections.flatMap((s) => visibleGroups(s, answers).flatMap((g) => g.fields)).find(
    (f) => f.id === id,
  );
  // Extra questions are shown even while blank.
  if (field && sectionOf(sections, id) === EXTRA) return true;
  if (!field || !answers[id]?.length) return false;
  if (!entry) return true;
  const row = ((answers[id] ?? []) as Row[]).find((r, i) => rowId(r, i) === entry);
  return (
    row !== undefined &&
    visibleRowFields(field, answers, row).some((inner) => inner.id === innerId) &&
    Boolean(row[innerId] || answers[target]?.length)
  );
}

function display(field: Field, value: Value | undefined): string {
  if (!value?.length) return "";
  if (typeof value === "string") return formatText(field, value);
  if (field.type === "multi") {
    return (value as string[])
      .map((id) => field.options?.find((option) => option[0] === id)?.[1] ?? id)
      .join(", ");
  }
  return "";
}

/** Readable differences between two versions of the answers. */
export function describeChanges(
  sections: Section[],
  before: Answers,
  after: Answers,
  ids: string[],
) {
  const changes: { label: string; before: string; after: string }[] = [];
  const compare = (label: string, field: Field, a?: Value, b?: Value) => {
    const [from, to] = [display(field, a), display(field, b)];
    if (from !== to) changes.push({ label, before: from, after: to });
  };

  for (const id of ids) {
    const field = getField(sections, id);
    if (!field || field.type === "files") continue;
    if (field.type !== "list") {
      compare(field.label, field, before[id], after[id]);
      continue;
    }
    const old = ((before[id] ?? []) as Row[]).map((row, i) => ({ row, key: rowId(row, i), i }));
    const now = ((after[id] ?? []) as Row[]).map((row, i) => ({ row, key: rowId(row, i), i }));
    for (const { row, key, i } of now) {
      const previous = old.find((o) => o.key === key);
      if (!previous)
        changes.push({ label: `${field.label}: entry ${i + 1}`, before: "", after: "Added" });
      for (const inner of field.fields ?? [])
        compare(
          `${field.label} ${i + 1}: ${inner.label}`,
          inner,
          previous?.row[inner.id],
          row[inner.id],
        );
    }
    for (const { key, i } of old)
      if (!now.some((n) => n.key === key))
        changes.push({
          label: `${field.label}: entry ${i + 1}`,
          before: "On the form",
          after: "Removed",
        });
  }
  return changes;
}

const join = (answers: Answers, ids: string[], separator: string) =>
  ids
    .map((id) => displayAnswer(answers, id))
    .filter(Boolean)
    .join(separator);

export type Status = "review" | "updated" | "confirmed" | "returned";

export const STATUS_LABELS: Record<Status, string> = {
  review: "Sent for Review",
  updated: "Updated",
  confirmed: "Confirmed",
  returned: "Sent back",
};

/** Where an application stands with the agency. */
export function statusOf(application: {
  returnedAt: number | null;
  confirmedAt: number | null;
  returnCount: number;
}): Status {
  if (application.returnedAt) return "returned";
  if (application.confirmedAt) return "confirmed";
  return application.returnCount ? "updated" : "review";
}

/** "8 to 16 Mar 2027", leaving out what both dates share. */
function shortRange(from: string, to: string) {
  if (!from || !to) return from || to;
  const [day, month, year] = from.split(" ");
  const [, toMonth, toYear] = to.split(" ");
  if (year !== toYear) return `${from} to ${to}`;
  return month === toMonth ? `${day} to ${to}` : `${day} ${month} to ${to}`;
}

/** The basics shown in the agency's table. */
export const overview = (answers: Answers) => ({
  name: join(answers, ["givenNames", "surname"], " "),
  mobile: displayAnswer(answers, "mobile"),
  email: displayAnswer(answers, "contactEmail"),
  trip: join(answers, ["destination", "visaType"], ", "),
  dates: join(answers, ["arrivalDate", "departureDate"], " to "),
  shortDates: shortRange(
    displayAnswer(answers, "arrivalDate"),
    displayAnswer(answers, "departureDate"),
  ),
});

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** "25 Dec 2026, 1:05 pm" in Indian time, the same on server and browser. */
export function formatTime(time: number) {
  const date = new Date(time + 5.5 * 60 * 60 * 1000);
  const hours = date.getUTCHours();
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${hours % 12 || 12}:${minutes} ${hours < 12 ? "am" : "pm"}`;
}
