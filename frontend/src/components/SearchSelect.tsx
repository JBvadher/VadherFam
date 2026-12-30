"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { bi, pick, useLang } from "@/lib/lang";
import { clean, rank } from "@/lib/match";
import { inputCls } from "./ui";

/** `label` is "ગુજરાતી · English" (or plain text). `keywords`: other words that should find it. Rows with the same `group` sit together under it. */
export type Option = { value: string; label: string; group?: string; keywords?: string; count?: number };

type Common = {
  options: Option[];
  placeholder: string;
  ariaLabel?: string;
  /** Lets people add their own text when nothing in the list fits. */
  allowCustom?: boolean;
  disabled?: boolean;
  className?: string;
};
type Single = Common & { multi?: false; value: string; onChange: (v: string) => void };
type Multi = Common & { multi: true; value: string[]; onChange: (v: string[]) => void };

/**
 * A dropdown you can type in, in Gujarati or English; similar spellings show as likely matches.
 * One choice:  <SearchSelect value={place} onChange={setPlace} options={…} placeholder="ગામ · Village" />
 * Several:     <SearchSelect multi value={list} onChange={setList} … />
 */
export default function SearchSelect(props: Single | Multi) {
  const { options, placeholder, ariaLabel, allowCustom, disabled, className = "" } = props;
  const [lang] = useLang();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const chosen = props.multi ? props.value : props.value ? [props.value] : [];
  const text = (v: string) => pick(options.find((o) => o.value === v)?.label ?? v, lang);
  const typed = q.trim();

  const rows = useMemo(() => {
    if (!open) return [];
    const found = rank(options, (o) => `${o.label} ${o.group ?? ""} ${o.keywords ?? ""}`, typed);
    if (typed) return found;
    const groups = [...new Set(options.map((o) => o.group ?? ""))]; // the full list stays grouped
    return groups.flatMap((g) => found.filter((r) => (r.row.group ?? "") === g));
  }, [open, options, typed]);
  const canAdd = !!allowCustom && !!typed && !options.some((o) => o.label.split(" · ").some((h) => clean(h) === clean(typed)));
  const last = rows.length - 1 + (canAdd ? 1 : 0);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: "nearest" });
  }, [open, at, id]);

  function close() {
    setOpen(false);
    setQ("");
    setAt(0);
  }
  function choose(v: string) {
    if (props.multi) {
      props.onChange(chosen.includes(v) ? chosen.filter((x) => x !== v) : [...chosen, v]);
      setQ("");
      input.current?.focus();
    } else {
      props.onChange(v);
      close();
    }
  }
  function clear() {
    if (props.multi) props.onChange([]);
    else props.onChange("");
    close();
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setAt((a) => Math.max(0, Math.min(last, a + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && open) {
      e.preventDefault(); // choose, don't send the form
      if (at < rows.length) choose(rows[at].row.value);
      else if (canAdd) choose(typed);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation(); // close the list, not the popup around it
      close();
    } else if (e.key === "Tab") close();
  }

  return (
    <div ref={box} className={`relative ${className}`}>
      {props.multi && chosen.length > 0 && (
        <div className="mb-1 flex flex-wrap gap-1">
          {chosen.map((v) => (
            <button key={v} type="button" disabled={disabled} onClick={(e) => { e.preventDefault(); choose(v); }} className="rounded-full bg-maroon-700 px-2.5 py-0.5 text-xs font-semibold text-white" title="કાઢો · Remove">
              {text(v)} ✕
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open && last >= 0 ? `${id}-${at}` : undefined}
          aria-label={pick(ariaLabel ?? placeholder, lang)}
          autoComplete="off"
          disabled={disabled}
          value={open ? q : props.multi ? "" : chosen.length ? text(chosen[0]) : ""}
          placeholder={pick(open ? "લખીને શોધો · Type to search" : placeholder, lang)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            // typing over a closed box starts a new search, not an edit of the chosen name
            setQ(open ? e.target.value : ((e.nativeEvent as InputEvent).data ?? ""));
            setAt(0);
            setOpen(true);
          }}
          onKeyDown={onKey}
          className={`${inputCls} pr-9 ${!props.multi && chosen.length && !open ? "border-maroon-700 font-semibold" : ""} disabled:bg-stone-100`}
        />
        {chosen.length > 0 && !disabled ? (
          <button type="button" onClick={(e) => { e.preventDefault(); clear(); }} className="absolute inset-y-0 right-1 my-auto h-7 w-7 rounded text-muted hover:bg-stone-100" aria-label="સાફ કરો · Clear">
            ✕
          </button>
        ) : (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 my-auto h-5 text-xs text-muted">▾</span>
        )}
      </div>
      {open && (
        // preventDefault keeps the keyboard up on phones, and stops a <label> around us from clicking the box again
        <ul id={`${id}-list`} role="listbox" aria-multiselectable={props.multi} onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.preventDefault()}
          className="absolute z-50 mt-1 max-h-64 w-full min-w-[14rem] overflow-y-auto rounded-lg border border-gold-300 bg-white py-1 text-sm font-normal shadow-lg">
          {rows.map(({ row: o, likely }, i) => {
            const before = rows[i - 1];
            const head = typed ? likely && !before?.likely && "મળતી જોડણી · Likely matches" : o.group && o.group !== before?.row.group && o.group;
            const on = chosen.includes(o.value);
            return (
              <li key={o.value} role="presentation">
                {head && <div className="px-3 pb-0.5 pt-2 text-xs font-semibold text-gold-700">{bi(head)}</div>}
                <div id={`${id}-${i}`} role="option" aria-selected={on} onMouseEnter={() => setAt(i)} onClick={() => choose(o.value)}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 ${i === at ? "bg-gold-100" : ""} ${on ? "font-semibold text-maroon-800" : ""}`}>
                  <span>{on ? "✓ " : ""}{text(o.value)}</span>
                  {o.count != null && <span className="text-xs text-muted">{o.count}</span>}
                </div>
              </li>
            );
          })}
          {canAdd && (
            <li role="presentation">
              <div id={`${id}-${rows.length}`} role="option" aria-selected={false} onMouseEnter={() => setAt(rows.length)} onClick={() => choose(typed)}
                className={`cursor-pointer px-3 py-2 text-maroon-700 ${at === rows.length ? "bg-gold-100" : ""}`}>
                + {bi("ઉમેરો · Add")} “{typed}”
              </div>
            </li>
          )}
          {last < 0 && <li className="px-3 py-2 text-muted">{bi("કંઈ મળ્યું નહીં · Nothing found")}</li>}
        </ul>
      )}
    </div>
  );
}
