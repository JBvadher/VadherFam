"use client";

import { bi } from "@/lib/lang";
import { inputCls } from "./ui";

/** A search box with a ✕ that empties it. Gujarati and English both work: match with lib/match.ts or on the server. */
export function SearchInput({ value, onChange, className = "", ...p }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-full">
      <input {...p} type="text" enterKeyHint="search" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} pr-10 ${className}`} />
      {value && (
        <button type="button" onClick={() => onChange("")} className="absolute inset-y-0 right-1.5 my-auto h-8 w-8 rounded text-muted hover:bg-stone-100" aria-label="સાફ કરો · Clear">
          ✕
        </button>
      )}
    </div>
  );
}

/** Marks a result found through a similar spelling, not exactly what was typed. */
export function LikelyTag() {
  return <span className="mb-1 inline-block rounded-full bg-gold-100 px-2 py-0.5 text-xs font-semibold text-gold-700 ring-1 ring-gold-300">≈ {bi("મળતી જોડણી · Similar spelling")}</span>;
}

/** The small "Clear all" at the top of a search: resets the words and every filter. Shows only when there is something to clear. */
export function ClearAll({ show, onClear }: { show: boolean; onClear: () => void }) {
  return (
    <div className="mb-1 flex min-h-6 justify-end">
      {show && (
        <button type="button" onClick={onClear} className="rounded-full border border-maroon-700 px-2.5 py-0.5 text-xs font-semibold text-maroon-700 hover:bg-maroon-50">
          ✕ {bi("બધું સાફ કરો · Clear all")}
        </button>
      )}
    </div>
  );
}
