import type { FileType } from "./files";

export type Row = Record<string, string>;
export type Value = string | string[] | Row[];
/** One application's answers, keyed by field id. */
export type Answers = Record<string, Value | undefined>;

export type Option = [value: string, label: string];

/** `row` is set when the field sits inside a repeating list. */
type Condition = (answers: Answers, row: Row) => boolean;
type Check = (value: string, answers: Answers, row: Row) => string | undefined;

export type Field = {
  id: string;
  label: string;
  type:
    | "text"
    | "textarea"
    | "email"
    | "tel"
    | "date"
    | "number"
    | "select"
    | "country"
    | "yesno"
    | "check"
    | "multi"
    | "list"
    /** Uploads. The answer is the list of file ids, taken from the files table. */
    | "files";
  required?: boolean;
  hint?: string;
  options?: Option[];
  /** Only ask when this is true. Hidden answers are dropped on submit. */
  when?: Condition;
  max?: number;
  format?: "name" | "document";
  date?: "past" | "future";
  /** Blocks submission. */
  check?: Check;
  /** Shown as advice; does not block submission. */
  warn?: Check;
  /** For type "list": the fields of each entry, and what one entry is called. */
  fields?: Field[];
  itemName?: string;
  /** For type "list": inner fields that describe one place, like Group.place. */
  place?: Group["place"];
  /** For a field inside a list: a subheading shown above it. */
  heading?: string;
  /** For type "files": what may be uploaded. Images and PDF if left out. */
  fileTypes?: FileType[];
};

export type Group = {
  title: string;
  hint?: string;
  when?: (answers: Answers) => boolean;
  /** Shown on the form in place of the questions while `when` is false. */
  whenHidden?: string;
  /** Field ids that describe one place. Filling one helps fill in the others. */
  place?: { city: string; state: string; country: string };
  /** Only the traveller can answer these; the agency can't change them. */
  travellerOnly?: boolean;
  fields: Field[];
};

export type Section = { id: string; title: string; groups: Group[] };

export const text = (answers: Answers, id: string) => {
  const value = answers[id];
  return typeof value === "string" ? value : "";
};
