"use client";

import { visibleGroups, type Errors } from "@/lib/visa/answers";
import type { Answers, Group, Section, Value } from "@/lib/visa/types";
import { FieldInput } from "./field-input";
import type { Uploads } from "./file-upload";
import { PlaceLookup } from "./place-lookup";

/** The editable questions of one section. Used by travellers and the agency. */
export function SectionFields({
  section,
  answers,
  errors,
  uploads,
  onChange,
  skip,
}: {
  section: Section;
  answers: Answers;
  errors: { all: Errors; show: boolean };
  uploads: Uploads;
  onChange: (id: string, value: Value) => void;
  skip?: (group: Group) => boolean;
}) {
  const visible = new Map(visibleGroups(section, answers).map((group) => [group.title, group]));
  return section.groups
    .filter((group) => !skip?.(group))
    .map(({ title, whenHidden }) => {
      const group = visible.get(title);
      if (!group)
        return (
          whenHidden && (
            <section key={title} className="mt-9">
              <h2 className="border-b border-slate-200 pb-2 text-lg font-semibold text-teal-950">
                {title}
              </h2>
              <p className="mt-2 text-sm text-slate-600">{whenHidden}</p>
            </section>
          )
        );
      return (
        <section key={group.title} className="mt-9">
          <h2 className="border-b border-slate-200 pb-2 text-lg font-semibold text-teal-950">
            {group.title}
          </h2>
          {group.hint && (
            <p className="mt-2 text-sm text-slate-600">
              {group.hint}
              {group.place && (
                // OpenStreetMap requires this credit wherever its data is used.
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                  className="ml-1 text-xs text-slate-500 hover:underline"
                >
                  © OpenStreetMap contributors
                </a>
              )}
            </p>
          )}
          <GroupFields group={group} answers={answers} onChange={onChange}>
            <div className="mt-5 grid items-start gap-x-6 gap-y-6 sm:grid-cols-2">
              {group.fields.map((field) => (
                <FieldInput
                  key={field.id}
                  field={field}
                  answers={answers}
                  errors={errors}
                  uploads={uploads}
                  onChange={onChange}
                />
              ))}
            </div>
          </GroupFields>
        </section>
      );
    });
}

/** Adds the place lookup to groups that describe a place. */
function GroupFields({
  group,
  answers,
  onChange,
  children,
}: {
  group: Group;
  answers: Answers;
  onChange: (id: string, value: Value) => void;
  children: React.ReactNode;
}) {
  if (!group.place) return children;
  return (
    <PlaceLookup
      place={group.place}
      answers={answers}
      onFill={(changes) => {
        for (const [id, value] of Object.entries(changes)) onChange(id, value);
      }}
    >
      {children}
    </PlaceLookup>
  );
}
