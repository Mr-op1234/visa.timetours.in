"use client";

import { useState } from "react";
import {
  FILE_ERRORS,
  fileAccept,
  fileProblem,
  fileRules,
  formatSize,
  MAX_FILES,
  SCANS,
  type FileInfo,
} from "@/lib/visa/files";
import type { Field } from "@/lib/visa/types";
import { inputId } from "./input-id";

type Problem = { name: string; error: string };

/** The application's files, and what to do when one is added or removed. */
export type Uploads = {
  applicationId: string;
  files: FileInfo[];
  onAdd: (file: FileInfo) => void;
  onRemove: (file: FileInfo) => void;
};

export const deleteFile = (file: FileInfo) =>
  fetch(`/api/files/${file.id}`, { method: "DELETE" }).catch(() => null);

export function FileUpload({
  field,
  path,
  fileKey,
  uploads: { applicationId, files: allFiles, onAdd, onRemove },
  error,
}: {
  field: Field;
  path: string;
  /** What the files are stored under: the field id, or a rowFileKey. */
  fileKey: string;
  uploads: Uploads;
  error?: string;
}) {
  const files = allFiles.filter((file) => file.field === fileKey);
  const [uploading, setUploading] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [dragging, setDragging] = useState(false);
  const full = files.length >= MAX_FILES;
  const id = inputId(path);
  const types = field.fileTypes ?? SCANS;

  async function upload(chosen: File[]) {
    if (uploading || !chosen.length) return;
    const found: Problem[] = [];
    let count = files.length;
    setProblems([]);
    for (const file of chosen) {
      let problem = fileProblem(file.name, file.size, types) ?? (count >= MAX_FILES ? FILE_ERRORS.count : undefined);
      if (!problem) {
        setUploading(file.name);
        const response = await fetch(`/api/applications/${applicationId}/files?field=${encodeURIComponent(fileKey)}`, {
          method: "POST",
          headers: { "X-File-Name": encodeURIComponent(file.name) },
          body: file,
        }).catch(() => null);
        const result = await response?.json().catch(() => null);
        if (response?.ok && result) {
          onAdd(result as FileInfo);
          count++;
        } else {
          problem = result?.error ?? "The upload didn't finish. Check your connection and try again.";
        }
      }
      if (problem) found.push({ name: file.name, error: problem });
    }
    setUploading(null);
    setProblems(found);
  }

  async function remove(file: FileInfo) {
    setRemoving(file.id);
    const response = await deleteFile(file);
    setRemoving(null);
    // 404 means it is already gone.
    if (response?.ok || response?.status === 404) {
      onRemove(file);
      setProblems([]);
    } else {
      setProblems([{ name: file.name, error: "Couldn't remove this file. Try again." }]);
    }
  }

  return (
    <div className="min-w-0 sm:col-span-2">
      <p id={`${id}-label`} className="text-sm font-medium text-slate-800">
        {field.label}
        {!field.required && <span className="font-normal text-slate-500"> (optional)</span>}
      </p>
      {field.hint && <p className="mt-0.5 text-sm text-slate-600">{field.hint}</p>}
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void upload([...event.dataTransfer.files]);
        }}
        className={`mt-1.5 block rounded-md border border-dashed px-4 py-3 has-focus-visible:border-teal-700 has-focus-visible:ring-2 has-focus-visible:ring-teal-700/25 ${
          full || uploading ? "cursor-not-allowed border-slate-300 bg-slate-50" : "cursor-pointer hover:border-teal-700 hover:bg-teal-50"
        } ${dragging ? "border-teal-700 bg-teal-50" : error ? "border-red-600" : "border-slate-400"}`}
      >
        <input
          id={id}
          type="file"
          multiple
          accept={fileAccept(types)}
          disabled={full || uploading !== null}
          aria-labelledby={`${id}-label ${id}-action`}
          aria-describedby={`${id}-rules${error ? ` ${id}-error` : ""}`}
          className="sr-only"
          onChange={(event) => {
            void upload([...(event.target.files ?? [])]);
            event.target.value = ""; // So the same file can be chosen again.
          }}
        />
        <span id={`${id}-action`} className="block font-medium break-words text-teal-900">
          {uploading
            ? `Uploading ${uploading}`
            : full
              ? `All ${MAX_FILES} files added`
              : "Choose files or drop them here"}
        </span>
        <span id={`${id}-rules`} className="block text-sm text-slate-600">
          {fileRules(types)}
        </span>
      </label>

      <div role="alert">
        {problems.map(({ name, error: problem }, index) => (
          <p key={index} className="mt-3 text-sm break-words text-red-700">
            <span className="font-medium">{name}:</span> {problem}
          </p>
        ))}
      </div>
      {error && !problems.length && (
        <p id={`${id}-error`} className="mt-2 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-200 border-b border-slate-200">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-4 px-4 py-2.5">
              <FileLink file={file} />
              <span className="ml-auto text-sm whitespace-nowrap text-slate-600">
                {formatSize(file.size)}
              </span>
              <button
                type="button"
                disabled={removing === file.id}
                onClick={() => remove(file)}
                className="cursor-pointer text-sm font-medium text-red-700 hover:underline disabled:opacity-60"
              >
                Remove<span className="sr-only"> {file.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FileLink({ file }: { file: FileInfo }) {
  return (
    <a
      href={`/api/files/${file.id}`}
      target="_blank"
      rel="noreferrer"
      className="min-w-0 break-words text-teal-800 underline"
    >
      {file.name}
    </a>
  );
}
