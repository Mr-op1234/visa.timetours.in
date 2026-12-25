"use client";

import { Fragment, useState } from "react";
import { maxLength, rowFileKey, rowId, visibleRowFields, type Errors } from "@/lib/visa/answers";
import { COUNTRIES, COUNTRY_ALIASES } from "@/lib/visa/countries";
import type { Answers, Field, Row, Value } from "@/lib/visa/types";
import { Combobox } from "./combobox";
import { deleteFile, FileUpload, type Uploads } from "./file-upload";
import { inputId } from "./input-id";
import { PlaceLookup } from "./place-lookup";

const BOX =
  "mt-1.5 block w-full rounded-md border bg-white px-3 py-2 text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/25";

const CHOICE = "size-4 shrink-0 accent-teal-800";

type InputProps = {
  field: Field;
  path: string;
  value: string;
  error?: string;
  warning?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
};

/** One top-level question, including lists and multiple choice. */
export function FieldInput({
  field,
  answers,
  errors,
  uploads,
  onChange,
}: {
  field: Field;
  answers: Answers;
  uploads: Uploads;
  /** Every current error; this component decides when to show them. */
  errors: { all: Errors; show: boolean };
  onChange: (id: string, value: Value) => void;
}) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const touch = (path: string) => () => setTouched((t) => ({ ...t, [path]: true }));

  // A wrong answer shows once you leave the field. A missing one waits until
  // the traveller has been to the review page.
  const errorFor = (path: string, value: unknown) =>
    errors.show || (touched[path] && value) ? errors.all[path] : undefined;

  if (field.type === "files") {
    return (
      <FileUpload
        field={field}
        path={field.id}
        fileKey={field.id}
        uploads={uploads}
        error={errors.show ? errors.all[field.id] : undefined}
      />
    );
  }

  if (field.type === "list") {
    const rows = (answers[field.id] ?? []) as Row[];
    return (
      <ListInput
        field={field}
        rows={rows}
        answers={answers}
        uploads={uploads}
        error={errors.show ? errors.all[field.id] : undefined}
        errorFor={errorFor}
        touch={touch}
        onChange={(next) => onChange(field.id, next)}
      />
    );
  }

  if (field.type === "multi") {
    const chosen = (answers[field.id] ?? []) as string[];
    const error = errors.show ? errors.all[field.id] : undefined;
    return (
      <fieldset className="sm:col-span-2" id={inputId(field.id)} tabIndex={-1}>
        <Legend field={field} />
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {field.options?.map(([id, label]) => (
            <label key={id} className="flex items-center gap-3">
              <input
                type="checkbox"
                className={CHOICE}
                checked={chosen.includes(id)}
                onChange={(event) =>
                  onChange(
                    field.id,
                    event.target.checked ? [...chosen, id] : chosen.filter((c) => c !== id),
                  )
                }
              />
              {label}
            </label>
          ))}
        </div>
        <Messages path={field.id} error={error} />
      </fieldset>
    );
  }

  const value = (answers[field.id] as string) ?? "";
  return (
    <SingleInput
      field={field}
      path={field.id}
      value={value}
      error={errorFor(field.id, value)}
      warning={value ? field.warn?.(value, answers, {}) : undefined}
      onChange={(next) => onChange(field.id, next)}
      onBlur={touch(field.id)}
    />
  );
}

function SingleInput({ field, path, value, error, warning, onChange, onBlur }: InputProps) {
  const id = inputId(path);
  const describedBy =
    [field.hint && `${id}-hint`, error && `${id}-error`, warning && `${id}-warning`]
      .filter(Boolean)
      .join(" ") || undefined;

  if (field.type === "yesno") {
    return (
      <fieldset className="sm:col-span-2" aria-describedby={describedBy}>
        <Legend field={field} hintId={`${id}-hint`} />
        <div className="mt-2 flex gap-8">
          {["yes", "no"].map((option) => (
            <label key={option} className="flex items-center gap-2.5">
              <input
                type="radio"
                id={option === "yes" ? id : undefined}
                name={path}
                className={CHOICE}
                checked={value === option}
                onChange={() => onChange(option)}
              />
              {option === "yes" ? "Yes" : "No"}
            </label>
          ))}
          {value && !field.required && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="cursor-pointer text-sm text-slate-600 underline"
            >
              Clear
            </button>
          )}
        </div>
        <Messages path={path} error={error} />
      </fieldset>
    );
  }

  if (field.type === "check") {
    return (
      <div className="sm:col-span-2">
        <label className="flex items-start gap-3">
          <input
            id={id}
            type="checkbox"
            className={`mt-1 ${CHOICE}`}
            checked={value === "yes"}
            aria-describedby={describedBy}
            onChange={(event) => onChange(event.target.checked ? "yes" : "")}
          />
          {field.label}
        </label>
        <Messages path={path} error={error} />
      </div>
    );
  }

  const shared = {
    id,
    value,
    onBlur,
    "aria-describedby": describedBy,
    "aria-invalid": error ? true : undefined,
    "aria-required": field.required,
    className: `${BOX} ${error ? "border-red-600" : "border-slate-400"}`,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => onChange(event.target.value),
  };
  const options = field.type === "country" ? COUNTRIES : field.options;

  return (
    <div className={`min-w-0 ${field.type === "textarea" ? "sm:col-span-2" : ""}`}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {field.label}
        <Optional field={field} />
      </label>
      {field.type === "textarea" ? (
        <textarea rows={3} maxLength={maxLength(field)} {...shared} />
      ) : field.type === "select" || field.type === "country" ? (
        <Combobox
          {...shared}
          options={options ?? []}
          aliases={field.type === "country" ? COUNTRY_ALIASES : undefined}
          onChange={onChange}
        />
      ) : (
        <input
          type={field.type === "number" ? "text" : field.type}
          inputMode={field.type === "number" ? "decimal" : undefined}
          maxLength={field.type === "date" ? undefined : maxLength(field)}
          min={field.type === "date" ? "1900-01-01" : undefined}
          max={field.type === "date" ? "2099-12-31" : undefined}
          autoComplete="off"
          {...shared}
        />
      )}
      <Hint field={field} id={`${id}-hint`} />
      <Messages path={path} error={error} warning={warning} />
    </div>
  );
}

const newRowId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);

function ListInput({
  field,
  rows,
  answers,
  uploads,
  error,
  errorFor,
  touch,
  onChange,
}: {
  field: Field;
  rows: Row[];
  answers: Answers;
  uploads: Uploads;
  error?: string;
  errorFor: (path: string, value: unknown) => string | undefined;
  touch: (path: string) => () => void;
  onChange: (rows: Row[]) => void;
}) {
  const update = (index: number, changes: Row) =>
    onChange(
      rows.map((row, i) => (i === index ? { ...row, _id: rowId(row, i), ...changes } : row)),
    );

  function remove(row: Row, index: number) {
    const prefix = `${field.id}.${rowId(row, index)}.`;
    const files = uploads.files.filter((file) => file.field.startsWith(prefix));
    const filled = Object.keys(row).filter((id) => id !== "_id" && row[id]).length;
    // Ask first when a lot of work would be lost.
    if (
      (files.length || filled > 5) &&
      !window.confirm(`Remove ${field.itemName} ${index + 1} with all their answers and documents?`)
    )
      return;
    // Any that fail to delete here are cleared when the application is submitted.
    for (const file of files) {
      void deleteFile(file);
      uploads.onRemove(file);
    }
    onChange(rows.map((r, i) => ({ ...r, _id: rowId(r, i) })).filter((_, i) => i !== index));
  }

  return (
    <fieldset className="min-w-0 sm:col-span-2">
      <Legend field={field} />
      {rows.map((row, index) => {
        const inputs = (
          <div className="mt-3 grid items-start gap-x-6 gap-y-5 sm:grid-cols-2">
            {visibleRowFields(field, answers, row).map((inner) => {
              const path = `${field.id}.${index}.${inner.id}`;
              const value = row[inner.id] ?? "";
              return (
                <Fragment key={inner.id}>
                  {inner.heading && (
                    <p className="mt-3 border-b border-slate-200 pb-1.5 font-semibold text-teal-950 sm:col-span-2">
                      {inner.heading}
                    </p>
                  )}
                  {inner.type === "files" ? (
                    <FileUpload
                      field={inner}
                      path={path}
                      fileKey={rowFileKey(field, row, index, inner)}
                      uploads={uploads}
                      error={errorFor(path, "")}
                    />
                  ) : (
                    <SingleInput
                      field={inner}
                      path={path}
                      value={value}
                      error={errorFor(path, value)}
                      warning={value ? inner.warn?.(value, answers, row) : undefined}
                      onBlur={touch(path)}
                      onChange={(next) => update(index, { [inner.id]: next })}
                    />
                  )}
                </Fragment>
              );
            })}
          </div>
        );
        return (
          <div key={rowId(row, index)} className="mt-4 border-l-2 border-teal-800 pl-5">
            <div className="flex items-center justify-between gap-4">
              <p className="font-medium first-letter:uppercase">
                {field.itemName} {index + 1}
              </p>
              <button
                type="button"
                onClick={() => remove(row, index)}
                className="cursor-pointer text-sm font-medium text-red-700 hover:underline"
              >
                Remove
                <span className="sr-only">
                  {" "}
                  {field.itemName} {index + 1}
                </span>
              </button>
            </div>
            {field.place ? (
              <PlaceLookup
                place={field.place}
                answers={row}
                onFill={(changes) => update(index, changes)}
              >
                {inputs}
              </PlaceLookup>
            ) : (
              inputs
            )}
          </div>
        );
      })}
      {rows.length < 30 && (
        <button
          type="button"
          id={inputId(field.id)}
          onClick={() => onChange([...rows, { _id: newRowId() }])}
          className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-md border border-teal-800 px-4 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50"
        >
          <svg
            aria-hidden
            viewBox="0 0 16 16"
            className="size-4 shrink-0 fill-none stroke-current stroke-2"
          >
            <path d="M8 2.5v11M2.5 8h11" />
          </svg>
          {rows.length
            ? `Add another ${field.itemName}`
            : `Add ${/^[aeiou]/.test(field.itemName ?? "") ? "an" : "a"} ${field.itemName}`}
        </button>
      )}
      <Messages path={field.id} error={error} />
    </fieldset>
  );
}

function Optional({ field }: { field: Field }) {
  return field.required ? null : (
    <span className="font-normal text-slate-500"> (optional)</span>
  );
}

function Hint({ field, id }: { field: Field; id?: string }) {
  return field.hint ? (
    <span id={id} className="mt-1 block text-sm font-normal text-slate-600">
      {field.hint}
    </span>
  ) : null;
}

function Legend({ field, hintId }: { field: Field; hintId?: string }) {
  return (
    <legend className="text-sm font-medium text-slate-800">
      {field.label}
      <Optional field={field} />
      <Hint field={field} id={hintId} />
    </legend>
  );
}

function Messages({ path, error, warning }: { path: string; error?: string; warning?: string }) {
  const id = inputId(path);
  return (
    <>
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {warning && !error && (
        <p id={`${id}-warning`} className="mt-1.5 text-sm font-medium text-amber-800">
          {warning}
        </p>
      )}
    </>
  );
}
