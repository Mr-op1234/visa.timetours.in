"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CommentList } from "@/app/comment-list";
import { sectionErrors } from "@/lib/visa/answers";
import { SECTIONS } from "@/lib/visa/sections";
import type { FileInfo } from "@/lib/visa/files";
import { describeTarget, fieldPath, formatTime, sectionOf, type Comment } from "@/lib/visa/review";
import type { Answers, Value } from "@/lib/visa/types";
import { submit } from "../actions";
import { inputId } from "./input-id";
import { SectionFields } from "./section-fields";
import { Summary } from "./summary";
import { useAutosave, type SaveState } from "./use-autosave";

const REVIEW = "review";
const STEPS = [...SECTIONS.map(({ id, title }) => ({ id, title })), { id: REVIEW, title: "Review and submit" }];

const PRIMARY =
  "cursor-pointer rounded-md bg-teal-800 px-6 py-2.5 font-medium text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60";
const SECONDARY =
  "cursor-pointer rounded-md border border-slate-400 px-6 py-2.5 font-medium text-slate-800 hover:bg-slate-50";

export function ApplicationForm({
  id,
  saved,
  savedFiles,
  returned,
  comments,
}: {
  id: string;
  saved: Answers;
  savedFiles: FileInfo[];
  /** Sent back by the agency, whose comments say what to correct. */
  returned: boolean;
  comments: Comment[];
}) {
  const [answers, setAnswers] = useState(saved);
  const [files, setFiles] = useState(savedFiles);
  const [showMissing, setShowMissing] = useState(false);
  const { state, queue, flush } = useAutosave(id);

  // The current step lives in the URL, so Back and reload work.
  const requested = useSearchParams().get("step") ?? (returned ? REVIEW : null);
  const index = Math.max(0, STEPS.findIndex((step) => step.id === requested));
  const step = STEPS[index];
  const section = SECTIONS.find((s) => s.id === step.id);

  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<string | null>(null);

  const errors = Object.fromEntries(SECTIONS.map((s) => [s.id, sectionErrors(s, answers)]));
  const reviewed = showMissing || step.id === REVIEW;

  function goTo(stepId: string, fieldPath?: string) {
    if (stepId === REVIEW) setShowMissing(true);
    focusNext.current = fieldPath ? inputId(fieldPath) : "heading";
    window.history.pushState(null, "", `?step=${stepId}`);
    void flush();
  }

  // The browser may reopen this page from its cache with old answers, so ask
  // the server for the current ones each time it is shown.
  useEffect(() => router.refresh(), [router]);

  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    const field = document.getElementById(target);
    if (field) {
      field.scrollIntoView({ block: "center" });
      field.focus({ preventScroll: true });
    } else {
      window.scrollTo({ top: 0 });
      heading.current?.focus({ preventScroll: true });
    }
  }, [step.id]);

  function change(fieldId: string, value: Value) {
    setAnswers((current) => ({ ...current, [fieldId]: value }));
    queue(fieldId, value);
  }

  // Files are stored the moment they upload, so there is nothing to autosave.
  function addFile(file: FileInfo) {
    setFiles((current) => [...current, file]);
    setAnswers((current) => ({
      ...current,
      [file.field]: [...((current[file.field] as string[]) ?? []), file.id],
    }));
  }

  function removeFile({ id: fileId, field: fieldId }: FileInfo) {
    setFiles((current) => current.filter((file) => file.id !== fileId));
    setAnswers((current) => ({
      ...current,
      [fieldId]: ((current[fieldId] as string[]) ?? []).filter((other) => other !== fileId),
    }));
  }

  const leftOn = (stepId: string) => Object.keys(errors[stepId] ?? {}).length;
  const left = leftOn(step.id);

  return (
    <>
      <div id="form-bar" className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-3 text-sm">
          <Link
            href="/"
            // Save first, so the dashboard shows the latest progress.
            onNavigate={async (event) => {
              event.preventDefault();
              if (await flush()) router.push("/");
            }}
            className="font-medium text-teal-800 hover:underline"
          >
            All applications
          </Link>
          <SaveStatus state={state} onRetry={flush} />
        </div>
        <div
          role="progressbar"
          aria-label="Page"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={index + 1}
          className="h-1 bg-slate-100"
        >
          <div
            className="h-full bg-teal-700"
            style={{ width: `${((index + 1) / STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      <main className="mx-auto w-full max-w-3xl px-6 pt-8 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-slate-600">
          <p>
            Page {index + 1} of {STEPS.length}
          </p>
          <label className="flex items-center gap-2">
            Go to
            <select
              value={step.id}
              onChange={(event) => goTo(event.target.value)}
              className="rounded-md border border-slate-400 bg-white px-2 py-1.5 text-slate-900"
            >
              {STEPS.map(({ id: stepId, title }, i) => (
                <option key={stepId} value={stepId}>
                  {i + 1}. {title}
                  {stepId !== REVIEW && (leftOn(stepId) ? ` (${leftOn(stepId)} left)` : " (done)")}
                </option>
              ))}
            </select>
          </label>
        </div>

        <h1 ref={heading} tabIndex={-1} className="mt-5 text-3xl font-semibold outline-none">
          {step.title}
        </h1>
        {section && (
          <p className="mt-2 text-slate-600">
            {left === 0
              ? "Everything needed on this page is filled in."
              : `${left} required ${left === 1 ? "answer" : "answers"} left on this page.`}
          </p>
        )}

        {section ? (
          <>
            <CommentList
              named
              comments={comments.filter((comment) => sectionOf(comment.target) === section.id)}
            />
            <SectionFields
              section={section}
              answers={answers}
              errors={{ all: errors[section.id], show: reviewed }}
              uploads={{ applicationId: id, files, onAdd: addFile, onRemove: removeFile }}
              onChange={change}
            />
            <div className="mt-12 flex flex-wrap justify-between gap-4 border-t border-slate-200 pt-6">
              {index > 0 && (
                <button type="button" className={SECONDARY} onClick={() => goTo(STEPS[index - 1].id)}>
                  Back
                </button>
              )}
              <button type="button" className={`${PRIMARY} ml-auto`} onClick={() => goTo(STEPS[index + 1].id)}>
                Next: {STEPS[index + 1].title}
              </button>
            </div>
          </>
        ) : (
          <Review
            id={id}
            answers={answers}
            files={files}
            returned={returned}
            comments={comments}
            errors={errors} goTo={goTo} flush={flush} />
        )}
      </main>
    </>
  );
}

function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  return (
    <div role="status" className="text-slate-600">
      {state.status === "saved" && "Saved automatically"}
      {state.status === "saving" && "Saving..."}
      {state.status === "failed" && (
        <p className="text-red-700">
          Your latest answers are not saved. {state.error}{" "}
          <button type="button" onClick={onRetry} className="cursor-pointer font-medium underline">
            Try again
          </button>
        </p>
      )}
    </div>
  );
}

function Review({
  id,
  answers,
  files,
  returned,
  comments,
  errors,
  goTo,
  flush,
}: {
  id: string;
  answers: Answers;
  files: FileInfo[];
  returned: boolean;
  comments: Comment[];
  errors: Record<string, Record<string, string>>;
  goTo: (stepId: string, fieldPath?: string) => void;
  flush: () => Promise<boolean>;
}) {
  const [submitting, startSubmit] = useTransition();
  const [failure, setFailure] = useState<string>();
  const incomplete = SECTIONS.filter((s) => Object.keys(errors[s.id]).length);

  function send() {
    startSubmit(async () => {
      if (!(await flush())) {
        setFailure("Your latest answers couldn't be saved, so nothing was submitted. Try again.");
        return;
      }
      const result = await submit(id);
      if (result && !result.ok) setFailure(result.error);
    });
  }

  return (
    <>
      {returned && <Corrections comments={comments} answers={answers} goTo={goTo} />}
      {incomplete.length > 0 ? (
        <div className="mt-6 rounded-md bg-amber-50 p-6">
          <h2 className="font-semibold text-amber-950">Finish these before you submit</h2>
          {incomplete.map((section) => (
            <div key={section.id} className="mt-4">
              <h3 className="text-sm font-medium text-amber-950">{section.title}</h3>
              <ul className="mt-1 space-y-1">
                {Object.entries(errors[section.id]).map(([path, error]) => (
                  <li key={path}>
                    <button
                      type="button"
                      onClick={() => goTo(section.id, path)}
                      className="cursor-pointer text-left text-sm text-teal-900 underline"
                    >
                      {labelFor(section.id, path)}
                    </button>
                    <span className="text-sm text-slate-700"> {error}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-slate-700">
          Check every answer against your passport and bookings. You can&apos;t
          change them after you submit.
        </p>
      )}

      <Summary answers={answers} files={files} onEdit={goTo} />

      <div className="mt-12">
        {failure && (
          <p role="alert" className="mb-4 font-medium text-red-700">
            {failure}
          </p>
        )}
        <button
          type="button"
          className={PRIMARY}
          disabled={incomplete.length > 0 || submitting}
          onClick={send}
        >
          Submit application
        </button>
        {incomplete.length > 0 && (
          <p className="mt-2 text-sm text-slate-600">
            You can submit once the list at the top is empty.
          </p>
        )}
      </div>
    </>
  );
}

/** What the agency asked for, each with a way to its question. */
function Corrections({
  comments,
  answers,
  goTo,
}: {
  comments: Comment[];
  answers: Answers;
  goTo: (stepId: string, fieldPath?: string) => void;
}) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">Time Tours asked for corrections</h2>
      <p className="mt-1 text-slate-700">
        Make the changes below, sign the declaration again, then submit.
      </p>
      <ul className="mt-3 space-y-2">
        {comments.map((comment) => {
          const section = sectionOf(comment.target);
          return (
            <li key={comment.id} className="rounded-md border border-slate-300 px-4 py-3">
              <p className="font-medium">{describeTarget(comment.target)}</p>
              <p className="break-words whitespace-pre-line">{comment.text}</p>
              <p className="mt-1 flex gap-4 text-sm text-slate-600">
                {formatTime(comment.createdAt)}
                {section && (
                  <button
                    type="button"
                    onClick={() => goTo(section, fieldPath(comment.target, answers))}
                    className="cursor-pointer font-medium text-teal-800 underline"
                  >
                    Go there
                  </button>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** "Children 1: Full name", or "Father: Given names". */
function labelFor(sectionId: string, path: string) {
  const [fieldId, row, innerId] = path.split(".");
  for (const group of SECTIONS.find((s) => s.id === sectionId)?.groups ?? []) {
    const field = group.fields.find((f) => f.id === fieldId);
    if (!field) continue;
    if (!innerId) return `${group.title}: ${field.label}`;
    const inner = field.fields?.find((f) => f.id === innerId);
    return `${field.label} ${Number(row) + 1}: ${inner?.label}`;
  }
  return path;
}
