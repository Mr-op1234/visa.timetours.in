"use client";

import { useEffect, useRef, useState } from "react";
import type { Option } from "@/lib/visa/types";

/** Lowercase, without accents, so "aland" finds "Åland". */
const simplify = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Matching options, best first: exact alias ("UK"), label start, then word start, then anywhere. */
function search(options: Option[], aliases: Record<string, string>, query: string) {
  const wanted = simplify(query);
  if (!wanted) return options;
  const rank = ([value, label]: Option) => {
    const name = simplify(label);
    const other = simplify(aliases[value] ?? "");
    if (` ${other} `.includes(` ${wanted} `)) return 0;
    if (name.startsWith(wanted)) return 1;
    if (` ${other}`.includes(` ${wanted}`)) return 2;
    if (name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(wanted))) return 3;
    return name.includes(wanted) ? 4 : -1;
  };
  return options
    .map((option) => ({ option, rank: rank(option) }))
    .filter((match) => match.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.option);
}

type Props = Omit<React.ComponentProps<"input">, "value" | "onChange" | "onBlur"> & {
  id: string;
  value: string;
  options: Option[];
  aliases?: Record<string, string>;
  onChange: (value: string) => void;
  onBlur: () => void;
};

const NO_ALIASES = {};
const LIST_HEIGHT = 256;
const GAP = 12;

/** Where the list fits on screen, so opening it never moves the page. */
function placeList(input: HTMLElement) {
  const box = input.getBoundingClientRect();
  const below = (window.visualViewport?.height ?? window.innerHeight) - box.bottom - GAP;
  const above = box.top - (document.getElementById("form-bar")?.offsetHeight ?? 0) - GAP;
  const up = below < LIST_HEIGHT && above > below;
  return { up, height: Math.max(100, Math.min(LIST_HEIGHT, up ? above : below)) };
}

/** A dropdown you can type in. The answer only changes when an option is picked. */
export function Combobox({
  id,
  value,
  options,
  aliases = NO_ALIASES,
  onChange,
  onBlur,
  className,
  ...rest
}: Props) {
  // Null until the traveller types; then the text that filters the list.
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState({ up: false, height: LIST_HEIGHT });
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const label = options.find(([option]) => option === value)?.[1] ?? "";
  const matches = query === null ? options : search(options, aliases, query);

  function show(highlight = Math.max(0, options.findIndex(([option]) => option === value))) {
    setActive(highlight);
    if (open) return;
    if (input.current) setPlacement(placeList(input.current));
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setQuery(null);
  }

  function pick(option: Option | undefined) {
    if (option) onChange(option[0]);
    close();
  }

  useEffect(() => {
    // Scroll only the list, never the page.
    const item = list.current?.children[active] as HTMLElement | undefined;
    if (!open || !item || !list.current) return;
    const { scrollTop, clientHeight } = list.current;
    if (item.offsetTop < scrollTop) list.current.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > scrollTop + clientHeight)
      list.current.scrollTop = item.offsetTop + item.offsetHeight - clientHeight;
  }, [open, active]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (!open) return show();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive(Math.min(Math.max(active + step, 0), Math.max(matches.length - 1, 0)));
        return;
      }
      case "Enter":
        event.preventDefault();
        if (open && query !== "") pick(matches[active]);
        else if (!open) show();
        return;
      case "Escape":
        close();
        return;
      case "Tab":
        // Tabbing on after typing takes the highlighted match.
        if (open && query) pick(matches[active]);
    }
  }

  return (
    <div className="relative">
      <input
        {...rest}
        ref={input}
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        placeholder="Choose or type"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-option-${active}` : undefined}
        className={`${className} truncate pr-10 placeholder:text-slate-500`}
        value={query ?? label}
        onClick={(event) => {
          if (open) return;
          event.currentTarget.select();
          show();
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          show(0);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          // Emptying the box clears the answer. Unfinished text is dropped,
          // unless it is exactly one of the options.
          if (query !== null) {
            const typed = simplify(query);
            const exact = options.find(([, name]) => simplify(name) === typed);
            if (!typed) onChange("");
            else if (exact) onChange(exact[0]);
          }
          close();
          onBlur();
        }}
      />
      <svg
        aria-hidden
        viewBox="0 0 20 20"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 fill-none stroke-slate-700 stroke-2"
      >
        <path d="m5 7.5 5 5 5-5" />
      </svg>
      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          // Keep focus in the text box while clicking or scrolling the list.
          onMouseDown={(event) => event.preventDefault()}
          style={{ maxHeight: placement.height }}
          className={`absolute inset-x-0 z-20 overflow-y-auto rounded-md border border-slate-300 bg-white py-1 shadow-lg ${placement.up ? "bottom-full mb-1" : "top-full mt-1"}`}
        >
          {matches.map((option, index) => (
            <li
              key={option[0]}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={option[0] === value}
              // Ignore the list appearing under a still pointer.
              onMouseMove={(event) => {
                if (event.movementX || event.movementY) setActive(index);
              }}
              onClick={() => pick(option)}
              className={`cursor-pointer px-3 py-2 ${index === active ? "bg-teal-50 text-teal-950" : "text-slate-800"} ${option[0] === value ? "font-medium" : ""}`}
            >
              {option[1]}
            </li>
          ))}
          {matches.length === 0 && (
            <li role="option" aria-disabled aria-selected={false} className="px-3 py-2 text-slate-600">
              No match. Check the spelling or clear the box to see all options.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
