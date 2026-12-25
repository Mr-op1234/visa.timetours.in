"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { SectionFields } from "@/app/applications/[id]/section-fields";
import { Summary } from "@/app/applications/[id]/summary";
import { CommentList } from "@/app/comment-list";
import type { Application } from "@/lib/applications";
import { sectionErrors } from "@/lib/visa/answers";
import { EXTRA, sectionsWith } from "@/lib/visa/extra-forms";
import {
  formatTime,
  isShown,
  overview,
  sectionOf,
  WHOLE,
  type Change,
  type Comment,
} from "@/lib/visa/review";
import { isFromProfile } from "@/lib/visa/sections";
import type { Answers } from "@/lib/visa/types";
import { confirmApplication, removeForm, saveChanges } from "../../actions";
import { AddForm } from "./add-form";
import { Comments } from "./comments";
import { SendBack } from "./send-back";

type Mode = "read" | "comment" | "edit";

const MODES: [Mode, string][] = [
  ["read", "Read-only"],
  ["comment", "Comment"],
  ["edit", "Edit"],
];

const CHANGES = "changes";

const CHANGED_BY: Record<Change["by"], string> = {
  agency: "Agency",
  assistant: "Agency, with AI assistant",
  traveller: "Traveller",
};

const STEP =
  "cursor-pointer rounded-md border border-slate-400 px-4 py-2 text-slate-800 hover:bg-slate-50";

/** "1 comment", "2 comments", or nothing for none. */
const count = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? "" : "s"}` : "");

export function AgencyReview({
  application,
  comments,
  changes,
}: {
  application: Application;
  comments: Comment[];
  changes: Change[];
}) {
  const { id, travellerId, files, extraForms, submittedAt, updatedAt, returnedAt, confirmedAt } = application;
  const router = useRouter();
  const sections = useMemo(() => sectionsWith(extraForms), [extraForms]);
  const [mode, setMode] = useState<Mode>("read");
  const [edits, setEdits] = useState<Answers>({});
  const [error, setError] = useState<string>();
  // Only one of the two panels under the heading is open at a time.
  const [panel, setPanel] = useState<"send-back" | "add-form">();
  const [saving, startSave] = useTransition();

  const answers: Answers = { ...application.answers, ...edits };
  const unsaved = Object.keys(edits).length > 0;
  const { name, trip, dates } = overview(application.answers);

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  // The open section lives in the URL, so Back, reload and links work.
  const pages = [
    ...sections.map(({ id: pageId, title }) => ({ id: pageId, title })),
    ...(changes.length ? [{ id: CHANGES, title: "Changes after submitting" }] : []),
  ];
  const requested = useSearchParams().get("section");
  const index = Math.max(
    0,
    pages.findIndex((page) => page.id === requested),
  );
  const page = pages[index];
  const section = sections.find((s) => s.id === page.id);
  const sectionComments = comments.filter((comment) => sectionOf(sections, comment.target) === page.id);

  function open(pageId: string) {
    window.history.pushState(null, "", `?section=${pageId}`);
    window.scrollTo({ top: 0 });
  }

  /** "2 documents, 1 comment" under a section's name in the menu. */
  function contents(pageId: string) {
    if (pageId === CHANGES) return count(changes.length, "change");
    return [
      count(files.filter((file) => sectionOf(sections, file.field) === pageId).length, "document"),
      count(comments.filter((comment) => sectionOf(sections, comment.target) === pageId).length, "comment"),
      Object.keys(edits).some((fieldId) => sectionOf(sections, fieldId) === pageId) && "unsaved edits",
    ]
      .filter(Boolean)
      .join(", ");
  }

  const mayDiscard = () => !unsaved || window.confirm("Discard your unsaved changes?");

  function discard() {
    setEdits({});
    setError(undefined);
  }

  function changeMode(next: Mode) {
    if (!mayDiscard()) return;
    discard();
    setPanel(undefined);
    setMode(next);
  }

  function save() {
    startSave(async () => {
      const result = await saveChanges(id, edits).catch(() => null);
      if (!result?.ok) {
        setError(
          result?.error ?? "Couldn't reach the server. Your changes are still here, so try again.",
        );
        return;
      }
      startSave(() => {
        router.refresh();
        discard();
        setMode("read");
      });
    });
  }

  function setConfirmed(confirmed: boolean) {
    startSave(async () => {
      const result = await confirmApplication(id, confirmed).catch(() => null);
      setError(result?.ok ? undefined : (result?.error ?? "Couldn't reach the server. Try again."));
      startSave(() => {
        setPanel(undefined);
        setMode("read");
        router.refresh();
      });
    });
  }

  function remove(formId: string, title: string) {
    if (
      !window.confirm(`Remove "${title}" with its answers, documents and comments? This can't be undone.`)
    )
      return;
    startSave(async () => {
      const result = await removeForm(id, formId).catch(() => null);
      setError(result?.ok ? undefined : (result?.error ?? "Couldn't reach the server. Try again."));
      startSave(() => router.refresh());
    });
  }

  const commentsOn = (target: string, label: string) => (
    <Comments
      applicationId={id}
      target={target}
      label={label}
      comments={comments.filter((comment) => comment.target === target)}
      editable={mode === "comment"}
    />
  );

  /** Comments away from their question, so each says what it is about. */
  const listed = (title: string, some: Comment[]) =>
    some.length > 0 && (
      <div className="mt-4">
        <h3 className="text-sm font-medium text-slate-900">{title}</h3>
        <CommentList comments={some} sections={sections} />
      </div>
    );

  return (
    <>
      <div id="form-bar" className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 lg:px-10">
          <Link
            href="/agency"
            onNavigate={(event) => {
              if (!mayDiscard()) event.preventDefault();
            }}
            className="text-sm font-medium text-teal-800 hover:underline"
          >
            All applications
          </Link>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            {mode === "edit" && (
              <>
                {unsaved && <p className="text-sm text-amber-800">Unsaved changes</p>}
                <button
                  type="button"
                  disabled={!unsaved || saving}
                  onClick={save}
                  className="cursor-pointer rounded-md bg-teal-800 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Save changes
                </button>
              </>
            )}
            {returnedAt ? (
              <p className="text-sm font-medium text-amber-800">Waiting for the traveller</p>
            ) : (
              <>
                {confirmedAt ? (
                  <>
                    <p className="text-sm font-medium text-emerald-800">Confirmed</p>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmed(false)}
                      className="cursor-pointer text-sm font-medium text-slate-700 underline"
                    >
                      Undo
                    </button>
                  </>
                ) : (
                  // Hidden while a form is being built, so none of them can discard it.
                  mode !== "edit" &&
                  panel !== "add-form" && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setPanel("add-form");
                          window.scrollTo({ top: 0 });
                        }}
                        className="cursor-pointer rounded-md border border-slate-400 px-4 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
                      >
                        Add form
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPanel("send-back");
                          window.scrollTo({ top: 0 });
                        }}
                        className="cursor-pointer rounded-md border border-slate-400 px-4 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
                      >
                        Send back
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setConfirmed(true)}
                        className="cursor-pointer rounded-md bg-teal-800 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-900 disabled:cursor-wait disabled:opacity-60"
                      >
                        Confirm
                      </button>
                    </>
                  )
                )}
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  Mode
                  <select
                    value={mode}
                    disabled={saving || panel === "add-form"}
                    onChange={(event) => changeMode(event.target.value as Mode)}
                    className="rounded-md border border-slate-400 bg-white px-2 py-1.5 text-slate-900"
                  >
                    {MODES.filter(([value]) => !confirmedAt || value !== "edit").map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </>
            )}
          </div>
        </div>
        {mode === "comment" && (
          <p className="bg-amber-50 px-6 py-2 text-center text-sm text-amber-950">
            The traveller can see your comments.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="bg-red-50 px-6 py-2 text-center text-sm font-medium text-red-800"
          >
            {error}
          </p>
        )}
      </div>

      <div className="mx-auto grid w-full max-w-6xl gap-x-10 gap-y-6 px-6 pt-8 pb-16 md:grid-cols-[14rem_minmax(0,1fr)] lg:px-10">
        <header className="md:col-span-2">
          <h1 className="text-3xl font-semibold break-words">{name}</h1>
          <p className="mt-2 text-slate-600">
            {[trip, dates].filter(Boolean).join(", ")}
            <br />
            Submitted {formatTime(submittedAt ?? updatedAt)}
            {" · "}
            <Link
              href={`/agency/clients/${travellerId}`}
              onNavigate={(event) => {
                if (!mayDiscard()) event.preventDefault();
              }}
              className="font-medium text-teal-800 hover:underline"
            >
              Client profile
            </Link>
            {confirmedAt && (
              <>
                <br />
                Confirmed {formatTime(confirmedAt)}. Undo this to edit it or send it back.
              </>
            )}
            {returnedAt && (
              <>
                <br />
                Sent back {formatTime(returnedAt)}. You see their corrections as they make them.
              </>
            )}
          </p>
          {panel === "send-back" && (
            <SendBack
              applicationId={id}
              hasComments={comments.length > 0}
              onClose={() => setPanel(undefined)}
            />
          )}
          {panel === "add-form" && (
            <AddForm
              applicationId={id}
              onClose={() => setPanel(undefined)}
              onAdded={() => {
                setPanel(undefined);
                // Keep this order: a URL change drops a refresh still in flight.
                open(EXTRA);
                router.refresh();
              }}
            />
          )}
          {mode === "edit"
            ? listed(
                "Comments",
                comments.filter((comment) => comment.target === WHOLE),
              )
            : commentsOn(WHOLE, "the whole application")}
        </header>

        <label className="flex items-center gap-2 text-sm text-slate-700 md:hidden">
          Section
          <select
            value={page.id}
            onChange={(event) => open(event.target.value)}
            className="min-w-0 flex-1 rounded-md border border-slate-400 bg-white px-2 py-1.5 text-slate-900"
          >
            {pages.map(({ id: pageId, title }) => (
              <option key={pageId} value={pageId}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <nav
          aria-label="Sections"
          className="hidden self-start md:sticky md:top-20 md:block md:max-h-[calc(100vh-6rem)] md:overflow-y-auto"
        >
          <ol className="space-y-0.5">
            {pages.map(({ id: pageId, title }, i) => (
              <li key={pageId}>
                {(i === 0 || (isFromProfile({ id: pageId }) && !isFromProfile(pages[i - 1]))) && (
                  <p className="px-3 pt-4 pb-1 text-sm text-slate-500 first:pt-0">
                    {i === 0 ? "This trip" : "From the profile"}
                  </p>
                )}
                <button
                  type="button"
                  aria-current={pageId === page.id ? "page" : undefined}
                  onClick={() => open(pageId)}
                  className={`w-full cursor-pointer rounded-md px-3 py-2 text-left ${
                    pageId === page.id
                      ? "bg-teal-800 font-semibold text-white"
                      : "text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  {title}
                  <span
                    className={`block text-xs font-normal empty:hidden ${pageId === page.id ? "text-teal-50" : "text-slate-600"}`}
                  >
                    {contents(pageId)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <main className="min-w-0">
          {page.id === CHANGES ? (
            <>
              <h2 className="text-2xl font-semibold">{page.title}</h2>
              <ul className="mt-3 space-y-3 text-sm">
                {changes.map((change) => (
                  <li key={change.id} className="break-words">
                    <p className="font-medium text-slate-900">{change.label}</p>
                    <p className="text-slate-700">
                      <del className="text-slate-500">{change.before || "Blank"}</del>{" "}
                      <ins className="no-underline">{change.after || "Blank"}</ins>
                    </p>
                    <p className="text-xs text-slate-500">
                      {CHANGED_BY[change.by]},{" "}
                      {formatTime(change.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          ) : mode === "edit" && section ? (
            <>
              <h2 className="text-2xl font-semibold">{section.title}</h2>
              {listed("Comments", sectionComments)}
              <SectionFields
                key={section.id}
                section={section}
                answers={answers}
                errors={{ all: sectionErrors(section, answers), show: false }}
                uploads={{
                  applicationId: id,
                  files,
                  onAdd: () => router.refresh(),
                  onRemove: () => router.refresh(),
                }}
                onChange={(fieldId, value) =>
                  setEdits((current) => ({ ...current, [fieldId]: value }))
                }
                skip={(group) => group.travellerOnly === true}
              />
              {section.id === EXTRA && (
                <div className="mt-9 border-t border-slate-200 pt-5">
                  <h3 className="font-semibold">Remove a form</h3>
                  <ul className="mt-2 space-y-1.5">
                    {extraForms.map((form) => (
                      <li key={form.id}>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => remove(form.id, form.title)}
                          className="cursor-pointer text-left text-sm font-medium text-red-700 hover:underline disabled:cursor-wait"
                        >
                          Remove {form.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {section.groups.some((group) => group.travellerOnly) && (
                <p className="mt-6 text-sm text-slate-600">
                  The traveller&apos;s confirmation and signature can&apos;t be edited.
                </p>
              )}
            </>
          ) : (
            <>
              <Summary sections={sections} answers={answers} files={files} only={page.id} noteFor={commentsOn} />
              {listed(
                "Comments on questions that are now blank or hidden",
                sectionComments.filter((comment) => !isShown(sections, comment.target, answers)),
              )}
            </>
          )}

          <div className="mt-8 flex flex-wrap justify-between gap-4 border-t border-slate-200 pt-5 text-sm font-medium">
            {pages[index - 1] && (
              <button type="button" onClick={() => open(pages[index - 1].id)} className={STEP}>
                Back
              </button>
            )}
            {pages[index + 1] && (
              <button
                type="button"
                onClick={() => open(pages[index + 1].id)}
                className={`${STEP} ml-auto`}
              >
                Next: {pages[index + 1].title}
              </button>
            )}
          </div>
        </main>
      </div>
    </>
  );
}
