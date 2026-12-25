import "server-only";
import { z } from "zod";
import { getDb } from "./db";
import {
  DOCUMENT_TYPES,
  MAX_QUESTIONS,
  QUESTION_TYPES,
  type ExtraForm,
  type NewForm,
} from "./visa/extra-forms";
import { sectionsFor, type FormKind } from "./visa/profile";

export const parseForms = (saved: string) => JSON.parse(saved) as ExtraForm[];

/** Checks a form the agency typed in by hand, with the same limits the assistant's tool uses. */
export const newFormSchema: z.ZodType<NewForm> = z.object({
  title: z.string().min(1).max(120),
  instructions: z.string().max(1000).optional(),
  questions: z
    .array(
      z.object({
        label: z.string().min(1).max(300),
        type: z.enum(QUESTION_TYPES),
        required: z.boolean(),
        help: z.string().max(500).optional(),
        choices: z.array(z.string().max(150)).max(50).optional(),
        file_types: z.array(z.enum(DOCUMENT_TYPES)).optional(),
      }),
    )
    .min(1)
    .max(MAX_QUESTIONS),
});

/**
 * All sections of an application's form, extra ones included, or of a profile. For checking what
 * a question is; it doesn't check who is asking.
 */
export function sectionsOf(applicationId: string) {
  const row = getDb()
    .prepare("SELECT kind, extra_forms FROM applications WHERE id = ?")
    .get(applicationId) as { kind: FormKind; extra_forms: string } | undefined;
  return sectionsFor({
    kind: row?.kind ?? "application",
    extraForms: parseForms(row?.extra_forms ?? "[]"),
  });
}
