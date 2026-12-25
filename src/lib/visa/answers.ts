import { COUNTRIES } from "./countries";
import { SCANS } from "./files";
import { SECTIONS } from "./sections";
import type { Answers, Field, Row, Section, Value } from "./types";

// Cleaning, validating and formatting answers. Used by the browser for instant
// feedback and by the server, whose result is the one that counts.

export type Errors = Record<string, string>;

const MAX_ROWS = 30;
const NO_ROW: Row = {};
const COUNTRY_NAMES = new Map(COUNTRIES);

// Most functions take the sections of the application's form: the usual ones,
// plus any extra forms of its own (see extra-forms.ts).
const maps = new WeakMap<Section[], Map<string, Field>>();
function fieldsOf(sections: Section[]) {
  let map = maps.get(sections);
  if (!map) {
    map = new Map(sections.flatMap((s) => s.groups.flatMap((g) => g.fields)).map((f) => [f.id, f]));
    maps.set(sections, map);
  }
  return map;
}

/**
 * Each entry of a list has an id of its own, kept in `_id`, so its uploads stay
 * with it when other entries are removed.
 */
const ROW_ID = /^[a-z0-9]{1,24}$/;
export const rowId = (row: Row, index: number) => row._id ?? `row${index}`;

/** Where the files of a field inside a list entry are kept: "companions.ab12.photo". */
export const rowFileKey = (list: Field, row: Row, index: number, inner: Field) =>
  `${list.id}.${rowId(row, index)}.${inner.id}`;

/** The upload field behind a key, which is a field id or a rowFileKey. */
function fileField(sections: Section[], key: string): Field | undefined {
  const [id, row, innerId, ...rest] = key.split(".");
  const field = getField(sections, id);
  if (row === undefined) return field?.type === "files" ? field : undefined;
  if (rest.length || !ROW_ID.test(row)) return;
  const inner = field?.fields?.find((f) => f.id === innerId);
  return inner?.type === "files" ? inner : undefined;
}

const isFileField = (sections: Section[], key: string) => fileField(sections, key) !== undefined;

/** What may be uploaded to a field, or undefined if it takes no files. */
export function allowedFileTypes(sections: Section[], key: string) {
  const field = fileField(sections, key);
  return field && (field.fileTypes ?? SCANS);
}

/** File answers are worked out from the files table, so they are never saved. */
export const withoutFiles = (sections: Section[], answers: Answers): Answers =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => !isFileField(sections, id)));

export const getField = (sections: Section[], id: string) => fieldsOf(sections).get(id);

export const maxLength = (field: Field) =>
  field.max ?? (field.type === "textarea" ? 2000 : 150);

// ---------------------------------------------------------------- cleaning

export function cleanText(field: Field, raw: unknown): string {
  if (typeof raw !== "string") return "";
  const value = raw
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    // Drop invisible control and text-direction characters; keep line breaks.
    .replace(/[^\P{Cc}\n]|[\u202A-\u202E\u2066-\u2069\uFEFF]/gu, "")
    .replace(/\n/g, field.type === "textarea" ? "\n" : " ")
    .trim()
    .slice(0, maxLength(field));

  switch (field.type) {
    case "yesno":
      return value === "yes" || value === "no" ? value : "";
    case "check":
      return value === "yes" ? value : "";
    case "country":
      return COUNTRY_NAMES.has(value) ? value : "";
    case "select":
      return field.options?.some(([id]) => id === value) ? value : "";
    default:
      return field.format === "document" ? value.toUpperCase() : value;
  }
}

function cleanValue(field: Field, raw: unknown): Value {
  if (field.type === "multi") {
    return Array.isArray(raw)
      ? (field.options ?? []).map(([id]) => id).filter((id) => raw.includes(id))
      : [];
  }
  if (field.type === "list") {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, MAX_ROWS).map((item) => {
      const source = (item ?? {}) as Record<string, unknown>;
      const row: Row = {};
      if (typeof source._id === "string" && ROW_ID.test(source._id)) row._id = source._id;
      for (const inner of field.fields ?? []) {
        if (inner.type === "files") continue;
        const value = cleanText(inner, source[inner.id]);
        if (value) row[inner.id] = value;
      }
      return row;
    });
  }
  return cleanText(field, raw);
}

/** Merges untrusted changes into saved answers. Unknown fields are ignored. */
export function applyChanges(sections: Section[], saved: Answers, changes: unknown): Answers {
  const result = { ...saved };
  if (typeof changes !== "object" || changes === null) return result;
  for (const [id, raw] of Object.entries(changes)) {
    const field = getField(sections, id);
    if (!field || field.type === "files") continue;
    const value = cleanValue(field, raw);
    if (value.length) result[id] = value;
    else delete result[id];
  }
  return result;
}

// -------------------------------------------------------------- visibility

export function visibleGroups(section: Section, answers: Answers) {
  return section.groups
    .filter((group) => group.when?.(answers) ?? true)
    .map((group) => ({
      ...group,
      fields: group.fields.filter((f) => f.when?.(answers, NO_ROW) ?? true),
    }));
}

/** The questions of one list entry that apply to it. */
export const visibleRowFields = (list: Field, answers: Answers, row: Row) =>
  (list.fields ?? []).filter((inner) => inner.when?.(answers, row) ?? true);

/** Keeps only answers to questions that apply. Used when submitting. */
export function dropHidden(sections: Section[], answers: Answers): Answers {
  const result: Answers = {};
  for (const section of sections)
    for (const group of visibleGroups(section, answers))
      for (const field of group.fields) {
        const value = answers[field.id];
        if (value === undefined) continue;
        result[field.id] = value;
        if (field.type !== "list") continue;
        result[field.id] = (value as Row[]).map((row, index) => {
          const kept: Row = { _id: rowId(row, index) };
          for (const inner of visibleRowFields(field, answers, row)) {
            const key = rowFileKey(field, row, index, inner);
            if (inner.type === "files" && answers[key]) result[key] = answers[key];
            else if (row[inner.id]) kept[inner.id] = row[inner.id];
          }
          return kept;
        });
      }
  return result;
}

// -------------------------------------------------------------- validation

const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

function isRealDate(value: string) {
  if (!/^(19|20)\d\d-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function textError(field: Field, raw: string, answers: Answers, row: Row) {
  const value = raw.trim();
  if (!value) {
    if (!field.required) return;
    if (field.type === "check") return "Tick this box to continue.";
    if (["select", "country", "yesno"].includes(field.type)) return "Choose an answer.";
    return "Fill this in.";
  }
  switch (field.type) {
    case "email":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
        return "Enter a full email address, like name@example.com.";
      break;
    case "tel":
      if (!/^\+?[\d ()-]+$/.test(value) || !/^\d{6,15}$/.test(value.replace(/\D/g, "")))
        return "Enter a phone number with 6 to 15 digits, like +91 98765 43210.";
      break;
    case "number":
      if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) return "Enter a number.";
      break;
    case "date":
      if (!isRealDate(value)) return "Enter a real date.";
      // One day of slack, because the traveller's time zone may be ahead or behind.
      if (field.date === "past" && value > dayFromNow(1)) return "This date can't be in the future.";
      if (field.date === "future" && value < dayFromNow(-1)) return "This date has already passed.";
      break;
  }
  if (field.format === "name" && !/^[A-Za-z][A-Za-z .'-]*$/.test(value))
    return "Use English letters only, as printed in the passport.";
  if (field.format === "document" && !/^[A-Za-z0-9]{5,20}$/.test(value))
    return "Use 5 to 20 letters and numbers, without spaces.";
  return field.check?.(value, answers, row);
}

/** Errors for one field, keyed by path: "surname", or "children.0.name". */
export function fieldErrors(field: Field, answers: Answers): Errors {
  const value = answers[field.id];
  if (field.type === "multi") {
    return field.required && !value?.length ? { [field.id]: "Choose at least one." } : {};
  }
  if (field.type === "files") {
    return field.required && !value?.length ? { [field.id]: "Upload at least one file." } : {};
  }
  if (field.type === "list") {
    const rows = (value ?? []) as Row[];
    if (field.required && !rows.length) return { [field.id]: `Add at least one ${field.itemName}.` };
    const errors: Errors = {};
    rows.forEach((row, index) => {
      for (const inner of visibleRowFields(field, answers, row)) {
        const error =
          inner.type === "files"
            ? inner.required && !answers[rowFileKey(field, row, index, inner)]?.length
              ? "Upload at least one file."
              : undefined
            : textError(inner, row[inner.id] ?? "", answers, row);
        if (error) errors[`${field.id}.${index}.${inner.id}`] = error;
      }
    });
    return errors;
  }
  const error = textError(field, (value as string) ?? "", answers, NO_ROW);
  return error ? { [field.id]: error } : {};
}

export function sectionErrors(section: Section, answers: Answers): Errors {
  return Object.assign(
    {},
    ...visibleGroups(section, answers).flatMap((group) =>
      group.fields.map((field) => fieldErrors(field, answers)),
    ),
  );
}

export const completedSections = (sections: Section[], answers: Answers) =>
  sections.filter((s) => !Object.keys(sectionErrors(s, answers)).length).length;

// -------------------------------------------------------------- formatting

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

export function formatDate(value: string) {
  if (!isRealDate(value)) return value;
  const [year, month, day] = value.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function formatText(field: Field, value: string): string {
  if (field.type === "country") return COUNTRY_NAMES.get(value) ?? value;
  if (field.type === "select") return field.options?.find(([id]) => id === value)?.[1] ?? value;
  if (field.type === "yesno" || field.type === "check") return value === "yes" ? "Yes" : "No";
  if (field.type === "date") return formatDate(value);
  return value;
}

/** Displayed text for a saved single-value answer to one of the usual questions. */
export function displayAnswer(answers: Answers, id: string) {
  const field = getField(SECTIONS, id);
  const value = answers[id];
  return field && typeof value === "string" ? formatText(field, value) : "";
}
