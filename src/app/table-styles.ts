// The spreadsheet look shared by the traveller's and the agency's tables.

const LINE = "border-r border-b border-slate-200 last:border-r-0";

export const FRAME = "overflow-x-auto rounded-md border border-slate-300";
export const TABLE = "w-full border-separate border-spacing-0 text-sm text-slate-800";
export const HEAD = `${LINE} bg-slate-100 px-2.5 py-2.5 text-left font-semibold whitespace-nowrap text-slate-800`;
export const CELL = `${LINE} bg-white px-2.5 py-2.5 whitespace-nowrap group-hover:bg-teal-50`;
/** Keeps the last column in view while the others scroll sideways. */
export const PINNED = "sticky -right-px border-l";

export const BADGE = "inline-block rounded px-2 py-0.5 font-medium";
export const BADGE_COLOURS = {
  amber: "bg-amber-100 text-amber-950",
  sky: "bg-sky-100 text-sky-950",
  emerald: "bg-emerald-100 text-emerald-950",
  slate: "bg-slate-200 text-slate-800",
};
