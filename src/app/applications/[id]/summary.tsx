import { formatText, rowFileKey, visibleGroups, visibleRowFields } from "@/lib/visa/answers";
import { EXTRA } from "@/lib/visa/extra-forms";
import { formatSize, type FileInfo } from "@/lib/visa/files";
import { sectionTarget } from "@/lib/visa/review";
import { isFromProfile } from "@/lib/visa/sections";
import type { Answers, Field, Row, Section } from "@/lib/visa/types";
import { FileLink } from "./file-upload";

/** Shows something under a section or an answer, such as comments. */
type NoteFor = (target: string, label: string) => React.ReactNode;

/** Lists with more questions than this are laid out as a form, not a table. */
const MAX_COLUMNS = 10;

// Cells draw their right and bottom lines; the grid is pulled over the frame's
// own edge so that the outer lines don't double up.
const FRAME = "overflow-hidden rounded-md border border-slate-300 bg-white";
const GRID = "-mr-px -mb-px grid sm:grid-cols-2";
const CELL = "min-w-0 border-r border-b border-slate-200 px-4 py-3";

const isWide = (field: Field) =>
  ["list", "textarea", "check", "multi", "files"].includes(field.type);

/** Which answers take a whole row: wide ones, and any that would sit alone. */
function fullRows(fields: Field[]): boolean[] {
  let onLeft = true;
  return fields.map((field, index) => {
    const next = fields[index + 1];
    const full = isWide(field) || (onLeft && (!next || isWide(next)));
    onLeft = full || !onLeft;
    return full;
  });
}

/**
 * Given answers, read-only: every section, or just `only`. Extra forms also show
 * what is still blank, so it's clear what was asked. `onEdit` adds an Edit
 * button per section. `noteFor` adds a note; targets are named as in
 * describeTarget().
 */
export function Summary({
  sections,
  answers,
  files,
  only,
  onEdit,
  noteFor,
}: {
  sections: Section[];
  answers: Answers;
  files: FileInfo[];
  only?: string;
  onEdit?: (sectionId: string) => void;
  noteFor?: NoteFor;
}) {
  return sections
    .filter((section) => !only || section.id === only)
    .map((section, index, shown) => {
    // Where the trip's sections end and the personal ones begin.
    const startsProfile = index > 0 && isFromProfile(section) && !isFromProfile(shown[index - 1]);
    const groups = visibleGroups(section, answers)
      .map((group) => ({
        ...group,
        fields: group.fields.filter(
          (field) => section.id === EXTRA || answers[field.id]?.length,
        ),
      }))
      .filter((group) => group.fields.length);
    return (
      <section key={section.id} id={section.id} className={only ? "" : "mt-12 scroll-mt-6"}>
        {startsProfile && (
          <p className="mb-6 border-t border-slate-300 pt-8 text-slate-600">
            The details below come from the personal profile.
          </p>
        )}
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-semibold text-slate-900">{section.title}</h2>
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(section.id)}
              className="cursor-pointer text-sm font-medium text-teal-800 hover:underline"
            >
              Edit<span className="sr-only"> {section.title}</span>
            </button>
          )}
        </div>
        {noteFor?.(sectionTarget(section.id), section.title)}
        {!groups.length && <p className="mt-3 text-slate-600">Nothing filled in here.</p>}
        {groups.map((group) => {
          const full = fullRows(group.fields);
          return (
            <div key={group.title} className={`mt-5 ${FRAME}`}>
              <h3 className="border-b border-slate-300 bg-slate-100 px-4 py-2.5 font-semibold text-teal-950">
                {group.title}
              </h3>
              <dl className={GRID}>
                {group.fields.map((field, index) => (
                  <Answer
                    key={field.id}
                    full={full[index]}
                    field={field}
                    target={field.id}
                    answers={answers}
                    files={files}
                    noteFor={noteFor}
                  />
                ))}
              </dl>
            </div>
          );
        })}
      </section>
    );
  });
}

function Answer({
  field,
  full,
  target,
  answers,
  files,
  noteFor,
}: {
  field: Field;
  full: boolean;
  target: string;
  answers: Answers;
  files: FileInfo[];
  noteFor?: NoteFor;
}) {
  return (
    <div className={`${CELL} ${full ? "sm:col-span-2" : ""}`}>
      <dt className="text-sm font-normal text-slate-600">{field.label}</dt>
      <dd
        className={`mt-0.5 break-words whitespace-pre-line text-slate-950 ${field.type === "textarea" ? "font-medium" : "font-semibold"}`}
      >
        <AnswerValue field={field} answers={answers} files={files} noteFor={noteFor} />
        <div className="font-normal">{noteFor?.(target, field.label)}</div>
      </dd>
    </div>
  );
}

function AnswerValue({
  field,
  answers,
  files,
  noteFor,
}: {
  field: Field;
  answers: Answers;
  files: FileInfo[];
  noteFor?: NoteFor;
}) {
  const value = answers[field.id];
  if (!value?.length)
    return (
      <span className="font-normal text-slate-500">
        {field.type === "files" ? "Not uploaded yet" : "Not answered yet"}
        {!field.required && " (optional)"}
      </span>
    );
  if (field.type === "files") {
    return files
      .filter((file) => file.field === field.id)
      .map((file) => <Attachment key={file.id} file={file} />);
  }
  if (field.type === "list") {
    const rows = value as Row[];
    if ((field.fields?.length ?? 0) <= MAX_COLUMNS) return <Table list={field} rows={rows} />;
    return rows.map((row, index) => (
      <Entry
        key={index}
        list={field}
        row={row}
        index={index}
        answers={answers}
        files={files}
        noteFor={noteFor}
      />
    ));
  }
  if (field.type === "multi") {
    return (value as string[])
      .map((id) => field.options?.find((option) => option[0] === id)?.[1])
      .join(", ");
  }
  return formatText(field, value as string);
}

function Attachment({ file }: { file: FileInfo }) {
  return (
    <span className="mt-1.5 flex max-w-xl items-center gap-3 rounded-md border border-slate-300 px-3 py-2">
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="size-4 shrink-0 fill-none stroke-slate-600 stroke-[1.6]"
      >
        <path d="m16.5 9.2-6.4 6.4a4 4 0 0 1-5.7-5.7l6.8-6.8a2.7 2.7 0 0 1 3.8 3.8l-6.8 6.8a1.3 1.3 0 0 1-1.9-1.9l6-6" />
      </svg>
      <FileLink file={file} />
      <span className="ml-auto text-sm font-normal whitespace-nowrap text-slate-600">
        {formatSize(file.size)}
      </span>
    </span>
  );
}

/** A list with few questions: one row per entry, one column per question. */
function Table({ list, rows }: { list: Field; rows: Row[] }) {
  const columns = (list.fields ?? []).filter((inner) => rows.some((row) => row[inner.id]));
  return (
    <div className="mt-1.5 overflow-x-auto rounded-md border border-slate-300 whitespace-normal">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            {columns.map((inner) => (
              <th key={inner.id} scope="col" className="px-3 py-2 font-normal">
                {inner.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t border-slate-200 align-top">
              {columns.map((inner) => (
                <td
                  key={inner.id}
                  className={`px-3 py-2 ${inner.type === "date" || inner.type === "tel" ? "whitespace-nowrap" : ""}`}
                >
                  {row[inner.id] ? formatText(inner, row[inner.id]) : ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One entry of a list with many questions, laid out like the main form. */
function Entry({
  list,
  row,
  index,
  answers,
  files,
  noteFor,
}: {
  list: Field;
  row: Row;
  index: number;
  answers: Answers;
  files: FileInfo[];
  noteFor?: NoteFor;
}) {
  // Answered questions, gathered under their subheadings.
  const parts: { heading?: string; items: { inner: Field; key: string; own: FileInfo[] }[] }[] = [];
  let heading: string | undefined;
  for (const inner of visibleRowFields(list, answers, row)) {
    heading = inner.heading ?? heading;
    const key = rowFileKey(list, row, index, inner);
    // Reuses the normal layout by treating this entry's files as the field's own.
    const own = files.filter((f) => f.field === key).map((f) => ({ ...f, field: inner.id }));
    if (inner.type === "files" ? !own.length : !row[inner.id]) continue;
    if (!parts.length || parts.at(-1)?.heading !== heading) parts.push({ heading, items: [] });
    parts.at(-1)?.items.push({ inner, key, own });
  }

  return (
    <div className={`mt-3 whitespace-normal ${FRAME}`}>
      <p className="border-b border-slate-300 bg-teal-50 px-4 py-2.5 text-teal-950 first-letter:uppercase">
        {list.itemName} {index + 1}
      </p>
      {parts.map((part, i) => {
        const full = fullRows(part.items.map(({ inner }) => inner));
        return (
          <div key={part.heading ?? i}>
            {part.heading && (
              <p className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm text-slate-800">
                {part.heading}
              </p>
            )}
            <dl className={`${GRID} mb-0`}>
              {part.items.map(({ inner, key, own }, position) => (
                <Answer
                  key={inner.id}
                  full={full[position]}
                  field={inner}
                  target={key}
                  answers={row}
                  files={own}
                  noteFor={noteFor}
                />
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}
