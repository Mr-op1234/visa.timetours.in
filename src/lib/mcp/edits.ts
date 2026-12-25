import {
  applyChanges,
  fieldErrors,
  getField,
  maxLength,
  rowId,
  visibleGroups,
  visibleRowFields,
} from "../visa/answers";
import { COUNTRIES, COUNTRY_ALIASES } from "../visa/countries";
import { agencyMayEdit } from "../visa/review";
import type { Answers, Field, Row, Section, Value } from "../visa/types";

// Turns edits as a language model writes them ("nationality": "India") into
// form answers. Unlike the form, nothing is dropped silently: every edit that
// can't be made comes back as an error it can act on.

export type Edit = { field: string; value: string };

const simplify = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function choose(field: Field, raw: string): string {
  const wanted = simplify(raw);
  if (field.type === "country") {
    const found = COUNTRIES.find(
      ([code, name]) => simplify(code) === wanted || simplify(name) === wanted,
    );
    const alias = Object.entries(COUNTRY_ALIASES).find(([, names]) =>
      ` ${simplify(names)} `.includes(` ${wanted} `),
    );
    const code = found?.[0] ?? alias?.[0];
    if (!code) throw new Error(`"${raw}" isn't a known country.`);
    return code;
  }
  const option = field.options?.find(
    ([id, label]) => simplify(id) === wanted || simplify(label) === wanted,
  );
  if (!option) {
    throw new Error(
      `"${raw}" isn't a choice. Use one of: ${field.options?.map((o) => o[1]).join("; ")}.`,
    );
  }
  return option[0];
}

function toValue(field: Field, raw: Edit["value"]): Value {
  if (!raw.trim()) return "";
  if (field.type === "multi") return raw.split(",").map((item) => choose(field, item));
  if (field.type === "yesno" || field.type === "check") {
    const answer = simplify(raw);
    if (["yes", "true"].includes(answer)) return "yes";
    if (["no", "false"].includes(answer)) return field.type === "check" ? "" : "no";
    throw new Error("Answer yes or no.");
  }
  const value = raw.trim();
  if (field.type === "select" || field.type === "country") return choose(field, value);
  if (field.type === "date" && !/^\d{4}-\d\d-\d\d$/.test(value))
    throw new Error("Write the date as YYYY-MM-DD.");
  if (value.length > maxLength(field))
    throw new Error(`Use at most ${maxLength(field)} characters.`);
  return value;
}

export function resolveEdits(sections: Section[], answers: Answers, edits: Edit[]) {
  const changes: Answers = {};
  const errors: string[] = [];
  const added = new Map<string, string>();
  const touched: { edit: Edit; field: Field; entry?: string; inner?: Field }[] = [];

  for (const edit of edits) {
    try {
      const [id, entry, innerId, ...rest] = edit.field.split(".");
      const field = getField(sections, id);
      if (!field || rest.length) throw new Error("There is no such question.");
      if (!agencyMayEdit(sections, id)) throw new Error("Only the traveller can answer this.");
      if (field.type === "files") throw new Error("Documents can't be edited here.");

      if (field.type !== "list") {
        if (entry) throw new Error("There is no such question.");
        changes[id] = toValue(field, edit.value);
        touched.push({ edit, field });
        continue;
      }

      const example = `${id}.<entry id>.${field.fields?.[0]?.id}`;
      if (!entry) throw new Error(`This is a list. Edit one entry at a time, like ${example}.`);
      const rows = ((changes[id] ?? answers[id] ?? []) as Row[]).map((row, i) => ({
        ...row,
        _id: rowId(row, i),
      }));
      const key = added.get(`${id}.${entry}`) ?? entry;
      let index = rows.findIndex((row) => row._id === key);

      if (!innerId) {
        if (edit.value.trim()) throw new Error("To remove this entry, leave its value empty.");
        if (index < 0) throw new Error("There is no such entry.");
        changes[id] = rows.filter((_, i) => i !== index);
        continue;
      }
      const inner = field.fields?.find((f) => f.id === innerId);
      if (!inner) throw new Error(`Use one of: ${field.fields?.map((f) => f.id).join(", ")}.`);
      if (inner.type === "files") throw new Error("Documents can't be edited here.");
      const value = toValue(inner, edit.value) as string;
      if (index < 0) {
        if (!/^new/i.test(entry))
          throw new Error("There is no such entry. For a new one, use new1.");
        const rowKey = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        added.set(`${id}.${entry}`, rowKey);
        index = rows.push({ _id: rowKey }) - 1;
      }
      rows[index] = { ...rows[index], [innerId]: value };
      changes[id] = rows;
      touched.push({ edit, field, entry: rows[index]._id, inner });
    } catch (error) {
      errors.push(`${edit.field}: ${(error as Error).message}`);
    }
  }
  if (errors.length) return { errors };

  // Check the result as a whole, since answers depend on one another.
  const next = applyChanges(sections, answers, changes);
  const shown = new Set(
    sections.flatMap((s) => visibleGroups(s, next).flatMap((g) => g.fields.map((f) => f.id))),
  );
  for (const { edit, field, entry, inner } of touched) {
    const rows = (field.type === "list" ? (next[field.id] ?? []) : []) as Row[];
    const index = rows.findIndex((row, i) => rowId(row, i) === entry);
    if (inner && index < 0) continue; // Removed again by a later edit.
    const applies =
      shown.has(field.id) &&
      (!inner || visibleRowFields(field, next, rows[index]).some((f) => f.id === inner.id));
    if (!applies) {
      if (edit.value.trim())
        errors.push(`${edit.field}: This question doesn't apply given the other answers.`);
      continue;
    }
    const problems = fieldErrors(field, next);
    const problem = problems[inner ? `${field.id}.${index}.${inner.id}` : field.id];
    if (problem) errors.push(`${edit.field}: ${problem}`);
  }
  // A new entry must be complete.
  for (const [name, key] of added) {
    const field = getField(sections, name.split(".")[0]) as Field;
    const index = ((next[field.id] ?? []) as Row[]).findIndex((row) => row._id === key);
    for (const [path, problem] of Object.entries(fieldErrors(field, next))) {
      const [, at, innerId] = path.split(".");
      const line = `${name}.${innerId}: ${problem}`;
      const isUpload = field.fields?.find((f) => f.id === innerId)?.type === "files";
      if (Number(at) === index && !isUpload && !errors.includes(line)) errors.push(line);
    }
  }
  return errors.length ? { errors } : { changes };
}
