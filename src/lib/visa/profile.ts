import { sectionsWith, type ExtraForm } from "./extra-forms";
import { PROFILE_SECTIONS } from "./sections";

// A traveller fills in two kinds of form: their personal profile, once, and an
// application for each trip, which starts with a copy of the profile's answers.

export type FormKind = "application" | "profile";

/** The sections of a traveller's form, whichever kind it is. */
export const sectionsFor = ({
  kind,
  extraForms,
}: {
  kind: FormKind;
  extraForms: ExtraForm[];
}) => (kind === "profile" ? PROFILE_SECTIONS : sectionsWith(extraForms));
