import { sectionsWith, type ExtraForm } from "./extra-forms";
import { SECTIONS } from "./sections";
import type { Section } from "./types";

// The personal profile: the questions of the visa form whose answers belong to
// the person and not to one trip. They keep the same ids, so a new application
// starts with the profile's answers and documents already in place. A question
// added to the visa form joins the profile too, unless it is listed here.

/** Whole parts of the visa form that are about one trip. */
const TRIP_SECTIONS = ["trip", "stay", "declaration"];
const TRIP_GROUPS = [
  "The country you are visiting",
  "Sponsor",
  "Travel insurance",
];

/** Single questions about one trip. For one inside a list: "children.travelling". */
const TRIP_FIELDS = new Set([
  "passportBlankPages",
  "canReturn",
  "fatherInDestination",
  "fatherDestinationStatus",
  "motherInDestination",
  "motherDestinationStatus",
  "spouseTravelling",
  "guardianConsent",
  "guardianFiles",
  "children.travelling",
  "hasRelatives",
  "relatives",
  "relativesFiles",
  "leaveApproved",
  "payer",
  "tripBudget",
  "fundsProof",
  "contagiousDisease",
  "contagiousDiseaseDetails",
  "medicalCondition",
  "medicalConditionDetails",
  "healthFiles",
  "pregnant",
  "dueDate",
  "additionalInfo",
  "additionalFiles",
]);

/** Titles that would only make sense in an application. */
const TITLES: Record<string, string> = {
  money: "Financial status",
  "Passport you will travel on": "Current passport",
  "Paying for the trip": "Income and savings",
  "Children and relatives": "Children and EU family",
};

export const PROFILE_SECTIONS: Section[] = SECTIONS.filter(
  ({ id }) => !TRIP_SECTIONS.includes(id),
).map((section) => ({
  ...section,
  title: TITLES[section.id] ?? section.title,
  groups: section.groups
    .filter((group) => !TRIP_GROUPS.includes(group.title))
    .map((group) => ({
      ...group,
      title: TITLES[group.title] ?? group.title,
      fields: group.fields
        .filter((field) => !TRIP_FIELDS.has(field.id))
        .map((field) =>
          field.fields
            ? {
                ...field,
                fields: field.fields.filter(
                  (inner) => !TRIP_FIELDS.has(`${field.id}.${inner.id}`),
                ),
              }
            : field,
        ),
    })),
}));

export type FormKind = "application" | "profile";

/** The sections of a traveller's form, whichever kind it is. */
export const sectionsFor = ({
  kind,
  extraForms,
}: {
  kind: FormKind;
  extraForms: ExtraForm[];
}) => (kind === "profile" ? PROFILE_SECTIONS : sectionsWith(extraForms));
