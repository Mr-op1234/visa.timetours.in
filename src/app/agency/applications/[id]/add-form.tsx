"use client";

import { useRef, useState, useTransition } from "react";
import {
  DOCUMENT_TYPES,
  MAX_QUESTIONS,
  type NewForm,
  type QuestionType,
} from "@/lib/visa/extra-forms";
import type { FileType } from "@/lib/visa/files";
import { addForm } from "../../actions";

const TYPE_LABELS: Record<QuestionType, string> = {
  text: "Short text",
  long_text: "Long text",
  number: "Number",
  date: "Date",
  email: "Email",
  phone: "Phone",
  country: "Country",
  yes_no: "Yes or no",
  choice: "Choose one",
  multiple_choice: "Choose several",
  document: "Document upload",
};

const BOX =
  "mt-1.5 block w-full rounded-md border border-slate-400 bg-white px-3 py-2 font-normal text-slate-900 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/25";
const LABEL = "block min-w-0 text-sm font-medium text-slate-800";
const CHECK = "size-4 shrink-0 accent-teal-800";
const ADD =
  "cursor-pointer rounded-md border border-teal-800 px-4 py-2 text-sm font-medium text-teal-900 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-60";

type Question = {
  key: number;
  label: string;
  type: QuestionType;
  required: boolean;
  help: string;
  /** One per line. */
  choices: string;
  fileTypes: FileType[];
};

const blank = (key: number, type: QuestionType = "text"): Question => ({
  key,
  label: "",
  type,
  required: true,
  help: "",
  choices: "",
  fileTypes: [...DOCUMENT_TYPES],
});

const hasChoices = (type: QuestionType) =>
  type === "choice" || type === "multiple_choice";

/** Adds an extra form, with its questions and documents, to one application. */
export function AddForm({
  applicationId,
  onClose,
  onAdded,
}: {
  applicationId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [questions, setQuestions] = useState(() => [blank(0)]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, start] = useTransition();
  const nextKey = useRef(1);

  const full = questions.length >= MAX_QUESTIONS;
  const incomplete =
    !title.trim() || questions.some((question) => !question.label.trim());

  function addQuestion(type?: QuestionType) {
    const question = blank(nextKey.current++, type);
    setQuestions((current) => [...current, question]);
  }

  function update(key: number, changes: Partial<Question>) {
    setQuestions((current) =>
      current.map((question) =>
        question.key === key ? { ...question, ...changes } : question,
      ),
    );
  }

  function cancel() {
    const typed = [
      title,
      instructions,
      ...questions.flatMap(({ label, help, choices }) => [
        label,
        help,
        choices,
      ]),
    ].some((text) => text.trim());
    if (typed && !window.confirm("Discard this form?")) return;
    onClose();
  }

  function add() {
    const form: NewForm = {
      title,
      ...(instructions.trim() && { instructions }),
      questions: questions.map(
        ({ label, type, required, help, choices, fileTypes }) => ({
          label,
          type,
          required,
          ...(help.trim() && { help }),
          ...(hasChoices(type) && {
            choices: choices.split("\n").filter((choice) => choice.trim()),
          }),
          // Leaving the list out allows every type.
          ...(type === "document" &&
            fileTypes.length < DOCUMENT_TYPES.length && {
              file_types: fileTypes,
            }),
        }),
      ),
    };
    setErrors([]);
    start(async () => {
      const result = await addForm(applicationId, form).catch(() => null);
      if (result?.ok) {
        onAdded();
        return;
      }
      setErrors(
        result?.errors ?? [
          "Couldn't reach the server. Your form is still here, so try again.",
        ],
      );
    });
  }

  return (
    <section className="mt-8 rounded-md border border-slate-300 p-5">
      <h2 className="text-lg font-semibold">Add a form</h2>
      <p className="mt-1 text-sm text-slate-600">
        The client can fill it in after you send the application back.
      </p>

      <label className={`mt-4 ${LABEL}`}>
        Form title
        <input
          autoFocus
          value={title}
          maxLength={120}
          autoComplete="off"
          aria-required
          onChange={(event) => setTitle(event.target.value)}
          className={BOX}
        />
      </label>
      <label className={`mt-4 ${LABEL}`}>
        Instructions for the client
        <span className="font-normal text-slate-500"> (optional)</span>
        <textarea
          rows={2}
          value={instructions}
          maxLength={1000}
          onChange={(event) => setInstructions(event.target.value)}
          className={BOX}
        />
      </label>

      {questions.map((question, index) => {
        const { key, type } = question;
        return (
          <fieldset
            key={key}
            className="mt-6 min-w-0 border-l-2 border-teal-800 pl-4"
          >
            <legend className="sr-only">Question {index + 1}</legend>
            <div className="flex items-center justify-between gap-4">
              <p aria-hidden className="font-medium">
                Question {index + 1}
              </p>
              {questions.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setQuestions((current) =>
                      current.filter((other) => other.key !== key),
                    )
                  }
                  className="cursor-pointer text-sm font-medium text-red-700 hover:underline"
                >
                  Remove<span className="sr-only"> question {index + 1}</span>
                </button>
              )}
            </div>
            <div className="mt-2 grid items-start gap-x-4 gap-y-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
              <label className={LABEL}>
                {type === "document" ? "Document name" : "Question"}
                <input
                  // Only added questions take focus; the title has it at first.
                  autoFocus={key > 0}
                  value={question.label}
                  maxLength={300}
                  autoComplete="off"
                  aria-required
                  onChange={(event) =>
                    update(key, { label: event.target.value })
                  }
                  className={BOX}
                />
              </label>
              <label className={LABEL}>
                Answer type
                <select
                  value={type}
                  onChange={(event) =>
                    update(key, { type: event.target.value as QuestionType })
                  }
                  className={BOX}
                >
                  {Object.entries(TYPE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`sm:col-span-2 ${LABEL}`}>
                Help text
                <span className="font-normal text-slate-500"> (optional)</span>
                <input
                  value={question.help}
                  maxLength={500}
                  autoComplete="off"
                  onChange={(event) =>
                    update(key, { help: event.target.value })
                  }
                  className={BOX}
                />
              </label>
              {hasChoices(type) && (
                <label className={`sm:col-span-2 ${LABEL}`}>
                  Choices
                  <span className="font-normal text-slate-500">
                    {" "}
                    (one per line, at least two)
                  </span>
                  <textarea
                    rows={3}
                    value={question.choices}
                    onChange={(event) =>
                      update(key, { choices: event.target.value })
                    }
                    className={BOX}
                  />
                </label>
              )}
              {type === "document" && (
                <fieldset className="min-w-0 sm:col-span-2">
                  <legend className="text-sm font-medium text-slate-800">
                    Allowed file types
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    {DOCUMENT_TYPES.map((fileType) => {
                      const ticked = question.fileTypes.includes(fileType);
                      return (
                        <label
                          key={fileType}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="checkbox"
                            className={CHECK}
                            checked={ticked}
                            // At least one type has to stay allowed.
                            disabled={ticked && question.fileTypes.length === 1}
                            onChange={(event) =>
                              update(key, {
                                fileTypes: event.target.checked
                                  ? [...question.fileTypes, fileType]
                                  : question.fileTypes.filter(
                                      (other) => other !== fileType,
                                    ),
                              })
                            }
                          />
                          {fileType.toUpperCase()}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                className={CHECK}
                checked={question.required}
                onChange={(event) =>
                  update(key, { required: event.target.checked })
                }
              />
              Required
            </label>
          </fieldset>
        );
      })}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={full}
          onClick={() => addQuestion()}
          className={ADD}
        >
          Add question
        </button>
        <button
          type="button"
          disabled={full}
          onClick={() => addQuestion("document")}
          className={ADD}
        >
          Add document
        </button>
      </div>
      {full && (
        <p className="mt-2 text-sm text-slate-600">
          A form can have up to {MAX_QUESTIONS} questions.
        </p>
      )}

      {errors.length > 0 && (
        <div role="alert" className="mt-4 text-sm font-medium text-red-700">
          {errors.map((error) => (
            <p key={error} className="break-words">
              {error}
            </p>
          ))}
        </div>
      )}
      <div className="mt-5 flex items-center gap-4 border-t border-slate-200 pt-4 text-sm font-medium">
        <button
          type="button"
          disabled={saving || incomplete}
          onClick={add}
          className="cursor-pointer rounded-md bg-teal-800 px-4 py-2 text-white hover:bg-teal-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Add form
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={cancel}
          className="cursor-pointer text-slate-700 hover:underline disabled:cursor-wait"
        >
          Cancel
        </button>
      </div>
    </section>
  );
}
