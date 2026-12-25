import { cleanText } from "./answers";
import { FILE_TYPES, type FileType } from "./files";
import { PAPERS, PROFILE_SECTIONS, SECTIONS, TRIP_SECTIONS } from "./sections";
import type { Field, Section } from "./types";

// Extra forms: questions and documents that only one application needs, such as
// what a destination asks for on top of the usual form. The agency's AI assistant
// adds them. They are plain data, saved with the application, and become one more
// section of its form, so they are filled in, checked and reviewed like the rest.

export type ExtraForm = {
  id: string;
  title: string;
  hint?: string;
  fields: Field[];
};

export const EXTRA = "extra";
export const EXTRA_TITLE = "Extra forms";
export const MAX_FORMS = 20;
export const MAX_QUESTIONS = 40;

/** All sections of one application's form. Extra forms go before the declaration. */
export const sectionsWith = (forms: ExtraForm[]): Section[] =>
  forms.length
    ? [
        ...TRIP_SECTIONS.slice(0, -1),
        { id: EXTRA, title: EXTRA_TITLE, groups: forms },
        ...TRIP_SECTIONS.slice(-1),
        ...PROFILE_SECTIONS,
      ]
    : SECTIONS;

/** Question types as the assistant names them. */
const TYPES = {
  text: "text",
  long_text: "textarea",
  number: "number",
  date: "date",
  email: "email",
  phone: "tel",
  country: "country",
  yes_no: "yesno",
  choice: "select",
  multiple_choice: "multi",
  document: "files",
} as const satisfies Record<string, Field["type"]>;

export type QuestionType = keyof typeof TYPES;
export const QUESTION_TYPES = Object.keys(TYPES) as [
  QuestionType,
  ...QuestionType[],
];
export const DOCUMENT_TYPES = Object.keys(FILE_TYPES) as [
  FileType,
  ...FileType[],
];

export type NewForm = {
  title: string;
  instructions?: string;
  questions: {
    label: string;
    type: QuestionType;
    required: boolean;
    help?: string;
    choices?: string[];
    file_types?: FileType[];
  }[];
};

const clean = (value: string | undefined, max: number) =>
  cleanText({ id: "", label: "", type: "text", max }, value);

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Turns the assistant's forms into form sections, or says what is wrong with them. */
export function buildForms(
  existing: ExtraForm[],
  wanted: NewForm[],
  newId: () => string,
): { forms: ExtraForm[] } | { errors: string[] } {
  const errors: string[] = [];
  const forms: ExtraForm[] = [];
  if (existing.length + wanted.length > MAX_FORMS)
    errors.push(`An application can have at most ${MAX_FORMS} extra forms.`);

  for (const { title: rawTitle, instructions, questions } of wanted) {
    const title = clean(rawTitle, 120);
    if (!title) errors.push("Every form needs a title.");
    if ([...existing, ...forms].some((form) => same(form.title, title)))
      errors.push(
        `"${title}": this application already has an extra form with this title.`,
      );

    const fields = questions.map((question): Field => {
      const label = clean(question.label, 300);
      const problem = (text: string) =>
        errors.push(`"${title}", "${label}": ${text}`);
      if (!label) problem("Every question needs a label.");
      if (
        questions.filter((other) => same(clean(other.label, 300), label))
          .length > 1
      )
        problem("This question is there twice.");

      const type = TYPES[question.type];
      const field: Field = { id: `${EXTRA}_${newId()}`, label, type };
      if (question.required) field.required = true;
      const hint = clean(question.help, 500);
      if (hint) field.hint = hint;

      if (type === "select" || type === "multi") {
        const choices = (question.choices ?? [])
          .map((choice) => clean(choice, 150))
          .filter(Boolean);
        if (choices.length < 2) problem("Give at least two choices.");
        if (
          new Set(choices.map((choice) => choice.toLowerCase())).size <
          choices.length
        )
          problem("Two choices are the same.");
        // Edits name several choices separated by commas.
        if (type === "multi" && choices.some((choice) => choice.includes(",")))
          problem(
            "Choices of a multiple_choice question can't contain commas.",
          );
        field.options = choices.map((choice, i) => [`choice${i + 1}`, choice]);
      }
      if (type === "files")
        field.fileTypes = question.file_types?.length
          ? [...new Set(question.file_types)]
          : PAPERS;
      return field;
    });

    const hint = clean(instructions, 1000);
    forms.push({ id: newId(), title, ...(hint && { hint }), fields });
  }
  return errors.length ? { errors: [...new Set(errors)] } : { forms };
}
