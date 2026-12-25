"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { CommentList } from "@/app/comment-list";
import { sectionErrors } from "@/lib/visa/answers";
import { EXTRA, EXTRA_TITLE, type ExtraForm } from "@/lib/visa/extra-forms";
import { sectionsFor, type FormKind } from "@/lib/visa/profile";
import type { FileInfo } from "@/lib/visa/files";
import {
  describeTarget,
  fieldPath,
  formatTime,
  sectionOf,
  type Comment,
} from "@/lib/visa/review";
import type { Answers, Section, Value } from "@/lib/visa/types";
import { submit } from "../actions";
import { inputId } from "./input-id";
import { SectionFields } from "./section-fields";
import { Summary } from "./summary";
import { useAutosave, type SaveState } from "./use-autosave";

const REVIEW = "review";

const PRIMARY =
  "cursor-pointer rounded-md bg-teal-800 px-6 py-2.5 font-medium text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60";
const SECONDARY =
  "cursor-pointer rounded-md border border-slate-400 px-6 py-2.5 font-medium text-slate-800 hover:bg-slate-50";

/** Fills in an application, or the traveller's profile, page by page. */
export function ApplicationForm({
  kind,
  id,
  saved,
  savedFiles,
  extraForms,
  startAtReview,
  returned,
  comments,
}: {
  kind: FormKind;
  id: string;
  saved: Answers;
  savedFiles: FileInfo[];
  extraForms: ExtraForm[];
  /** Opens the last page instead of the first. */
  startAtReview: boolean;
  /** Sent back by the agency, whose comments say what to correct. */
  returned: boolean;
  comments: Comment[];
}) {
  const [answers, setAnswers] = useState(saved);
  const [files, setFiles] = useState(savedFiles);
  const [showMissing, setShowMissing] = useState(false);
  const { state, queue, flush } = useAutosave(id);
  const sections = useMemo(
    () => sectionsFor({ kind, extraForms }),
    [kind, extraForms],
  );
  const steps = [
    ...sections.map((s) => ({ id: s.id, title: s.title })),
    {
      id: REVIEW,
      title: kind === "profile" ? "Check and save" : "Review and submit",
    },
  ];

  // The current step lives in the URL, so Back and reload work.
  const requested =
    useSearchParams().get("step") ?? (startAtReview ? REVIEW : null);
  const index = Math.max(
    0,
    steps.findIndex((step) => step.id === requested),
  );
  const step = steps[index];
  const section = sections.find((s) => s.id === step.id);

  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusNext = useRef<string | null>(null);

  const errors = Object.fromEntries(
    sections.map((s) => [s.id, sectionErrors(s, answers)]),
  );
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
      [fieldId]: ((current[fieldId] as string[]) ?? []).filter(
        (other) => other !== fileId,
      ),
    }));
  }

  const leftOn = (stepId: string) => Object.keys(errors[stepId] ?? {}).length;
  const left = leftOn(step.id);

  return (
    <>
      <div
        id="form-bar"
        className="sticky top-0 z-30 border-b border-slate-200 bg-white"
      >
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
            {kind === "profile" ? "Home" : "All applications"}
          </Link>
          <SaveStatus state={state} onRetry={flush} />
        </div>
        <div
          role="progressbar"
          aria-label="Page"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={index + 1}
          className="h-1 bg-slate-100"
        >
          <div
            className="h-full bg-teal-700"
            style={{ width: `${((index + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>

      <main className="mx-auto w-full max-w-3xl px-6 pt-8 pb-16">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-slate-600">
          <p>
            Page {index + 1} of {steps.length}
          </p>
          <label className="flex items-center gap-2">
            Go to
            <select
              value={step.id}
              onChange={(event) => goTo(event.target.value)}
              className="rounded-md border border-slate-400 bg-white px-2 py-1.5 text-slate-900"
            >
              {steps.map(({ id: stepId, title }, i) => (
                <option key={stepId} value={stepId}>
                  {i + 1}. {title}
                  {stepId !== REVIEW &&
                    (leftOn(stepId) ? ` (${leftOn(stepId)} left)` : " (done)")}
                </option>
              ))}
            </select>
          </label>
        </div>

        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-5 text-3xl font-semibold outline-none"
        >
          {step.title}
        </h1>
        {kind === "profile" && index === 0 && (
          <p className="mt-2 text-slate-600">
            Your profile holds the details that stay the same for every trip. We
            copy them into each visa application you start. Time Tours can see
            your profile.
          </p>
        )}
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
              sections={sections}
              comments={comments.filter(
                (comment) => sectionOf(sections, comment.target) === section.id,
              )}
            />
            <SectionFields
              section={section}
              answers={answers}
              errors={{ all: errors[section.id], show: reviewed }}
              uploads={{
                applicationId: id,
                files,
                onAdd: addFile,
                onRemove: removeFile,
              }}
              onChange={change}
            />
            <div className="mt-12 flex flex-wrap justify-between gap-4 border-t border-slate-200 pt-6">
              {index > 0 && (
                <button
                  type="button"
                  className={SECONDARY}
                  onClick={() => goTo(steps[index - 1].id)}
                >
                  Back
                </button>
              )}
              <button
                type="button"
                className={`${PRIMARY} ml-auto`}
                onClick={() => goTo(steps[index + 1].id)}
              >
                Next: {steps[index + 1].title}
              </button>
            </div>
          </>
        ) : (
          <Review
            kind={kind}
            id={id}
            sections={sections}
            answers={answers}
            files={files}
            returned={returned}
            comments={comments}
            errors={errors}
            goTo={goTo}
            flush={flush}
          />
        )}
      </main>
    </>
  );
}

function SaveStatus({
  state,
  onRetry,
}: {
  state: SaveState;
  onRetry: () => void;
}) {
  return (
    <div role="status" className="text-slate-600">
      {state.status === "saved" && "Saved automatically"}
      {state.status === "saving" && "Saving..."}
      {state.status === "failed" && (
        <p className="text-red-700">
          Your latest answers are not saved. {state.error}{" "}
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer font-medium underline"
          >
            Try again
          </button>
        </p>
      )}
    </div>
  );
}

function Review({
  kind,
  id,
  sections,
  answers,
  files,
  returned,
  comments,
  errors,
  goTo,
  flush,
}: {
  kind: FormKind;
  id: string;
  sections: Section[];
  answers: Answers;
  files: FileInfo[];
  returned: boolean;
  comments: Comment[];
  errors: Record<string, Record<string, string>>;
  goTo: (stepId: string, fieldPath?: string) => void;
  flush: () => Promise<boolean>;
}) {
  const router = useRouter();
  const isProfile = kind === "profile";
  const [submitting, startSubmit] = useTransition();
  const [failure, setFailure] = useState<string>();
  const incomplete = sections.filter((s) => Object.keys(errors[s.id]).length);

  function send() {
    startSubmit(async () => {
      if (!(await flush())) {
        setFailure(
          isProfile
            ? "Your latest answers couldn't be saved. Try again."
            : "Your latest answers couldn't be saved, so nothing was submitted. Try again.",
        );
        return;
      }
      if (isProfile) {
        router.push("/");
        return;
      }
      const result = await submit(id);
      if (result && !result.ok) setFailure(result.error);
    });
  }

  return (
    <>
      {returned && (
        <Corrections
          sections={sections}
          comments={comments}
          answers={answers}
          goTo={goTo}
        />
      )}
      {incomplete.length > 0 ? (
        <Unfinished
          title={
            isProfile
              ? "Finish these to complete your profile"
              : "Finish these before you submit"
          }
          sections={incomplete}
          errors={errors}
          goTo={goTo}
        />
      ) : (
        <p className="mt-3 text-slate-700">
          {isProfile
            ? "Check every answer against your passport. You can change your profile at any time. Applications you have already started keep their own answers."
            : "Check every answer against your passport and bookings. You can't change them after you submit."}
        </p>
      )}

      <Summary
        sections={sections}
        answers={answers}
        files={files}
        onEdit={goTo}
      />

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
          {isProfile ? "Save profile" : "Submit application"}
        </button>
        {incomplete.length > 0 && (
          <p className="mt-2 text-sm text-slate-600">
            {isProfile
              ? "Your answers are saved. You can start a visa application once the list at the top is empty."
              : "You can submit once the list at the top is empty."}
          </p>
        )}
      </div>
    </>
  );
}

/** What the agency asked for, each with a way to its question. */
function Corrections({
  sections,
  comments,
  answers,
  goTo,
}: {
  sections: Section[];
  comments: Comment[];
  answers: Answers;
  goTo: (stepId: string, fieldPath?: string) => void;
}) {
  const extra = sections.find((section) => section.id === EXTRA);
  const blank =
    extra?.groups.flatMap((g) => g.fields).filter((f) => !answers[f.id]?.length) ?? [];
  const required = blank.filter((field) => field.required).length;
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold">
        Time Tours asked for corrections
      </h2>
      <p className="mt-1 text-slate-700">
        Make the changes below, sign the declaration again, then submit.
      </p>
      <ul className="mt-3 space-y-2">
        {blank.length > 0 && (
          <li className="rounded-md border border-slate-300 px-4 py-3">
            <p className="font-medium">{EXTRA_TITLE}</p>
            <p>
              {required
                ? `Your trip needs some extra answers or documents. ${required} required ${required === 1 ? "one is" : "ones are"} still blank.`
                : "Everything required is filled in. Only optional questions are still blank."}
            </p>
            <button
              type="button"
              onClick={() => goTo(EXTRA)}
              className="mt-1 cursor-pointer text-sm font-medium text-teal-800 underline"
            >
              Go there
            </button>
          </li>
        )}
        {comments.map((comment) => {
          const section = sectionOf(sections, comment.target);
          return (
            <li
              key={comment.id}
              className="rounded-md border border-slate-300 px-4 py-3"
            >
              <p className="font-medium">
                {describeTarget(sections, comment.target)}
              </p>
              <p className="break-words whitespace-pre-line">{comment.text}</p>
              <p className="mt-1 flex gap-4 text-sm text-slate-600">
                {formatTime(comment.createdAt)}
                {section && (
                  <button
                    type="button"
                    onClick={() =>
                      goTo(section, fieldPath(comment.target, answers))
                    }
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

const UNFINISHED_CELL = "border-t border-slate-200 px-4 py-2.5 align-top";

/** What is still missing, as a table with a band for each section. */
function Unfinished({
  title,
  sections,
  errors,
  goTo,
}: {
  title: string;
  sections: Section[];
  errors: Record<string, Record<string, string>>;
  goTo: (stepId: string, fieldPath?: string) => void;
}) {
  const total = sections.reduce(
    (sum, { id }) => sum + Object.keys(errors[id]).length,
    0,
  );
  return (
    <section className="mt-6">
      <h2 className="flex flex-wrap items-baseline justify-between gap-x-4 text-lg font-semibold">
        {title}
        <span className="text-sm font-medium text-amber-800">{total} left</span>
      </h2>
      <div className="mt-3 overflow-hidden rounded-md border border-slate-300">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-slate-800">
            <tr>
              <th
                scope="col"
                className="hidden w-1/4 px-4 py-2.5 font-semibold sm:table-cell"
              >
                Part
              </th>
              <th scope="col" className="px-4 py-2.5 font-semibold">
                Question
              </th>
              <th scope="col" className="w-2/5 px-4 py-2.5 font-semibold sm:w-1/4">
                What to do
              </th>
            </tr>
          </thead>
          {sections.map((section) => {
            const missing = Object.entries(errors[section.id]);
            return (
              <tbody key={section.id}>
                <tr className="bg-amber-50 text-amber-950">
                  <th
                    scope="rowgroup"
                    colSpan={3}
                    className="border-t border-slate-300 px-4 py-2 font-semibold"
                  >
                    <span className="flex justify-between gap-4">
                      {section.title}
                      <span className="font-normal whitespace-nowrap">
                        {missing.length} left
                      </span>
                    </span>
                  </th>
                </tr>
                {missing.map(([path, error], index) => {
                  const { part, question } = labelFor(section, path);
                  // Named once for the questions that share it.
                  const repeated =
                    index > 0 &&
                    labelFor(section, missing[index - 1][0]).part === part;
                  return (
                    <tr key={path} className="bg-white hover:bg-teal-50">
                      <td
                        className={`${UNFINISHED_CELL} hidden text-slate-600 sm:table-cell ${repeated ? "border-t-transparent" : ""}`}
                      >
                        <span className={repeated ? "sr-only" : ""}>
                          {part}
                        </span>
                      </td>
                      <td className={UNFINISHED_CELL}>
                        <span className="block text-xs text-slate-600 sm:hidden">
                          {part}
                        </span>
                        <button
                          type="button"
                          onClick={() => goTo(section.id, path)}
                          className="cursor-pointer text-left font-medium text-teal-900 underline"
                        >
                          {question}
                        </button>
                      </td>
                      <td className={`${UNFINISHED_CELL} text-slate-700`}>
                        {error}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </section>
  );
}

/** Where a question is: "Children 1" and "Full name", or "Father" and "First name". */
function labelFor(section: Section, path: string) {
  const [fieldId, row, innerId] = path.split(".");
  for (const group of section.groups) {
    const field = group.fields.find((f) => f.id === fieldId);
    if (!field) continue;
    if (!innerId) return { part: group.title, question: field.label };
    const inner = field.fields?.find((f) => f.id === innerId);
    return {
      part: `${field.label} ${Number(row) + 1}`,
      question: inner?.label ?? field.label,
    };
  }
  return { part: "", question: path };
}
