"use client";

import Link from "next/link";
import { useState } from "react";
import { bi } from "@/lib/lang";

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-gold-300/60 bg-paper p-5 shadow-[0_1px_0_rgba(240,138,28,.25),0_8px_24px_-16px_rgba(107,21,10,.35)] sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function Title({ gu, en, sub }: { gu: string; en?: string; sub?: string }) {
  return (
    <div>
      <h1 className={`font-serif text-2xl font-bold text-maroon-800 sm:text-3xl ${en ? "lang-gu block" : ""}`}>{gu}</h1>
      {en && <div className="lang-en title-en font-serif text-lg text-gold-700">{en}</div>}
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </div>
  );
}

export function Heading({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3 border-b border-gold-300/60 pb-2">
      <h2 className="font-serif text-lg font-semibold text-maroon-800">{bi(children)}</h2>
      {right}
    </div>
  );
}

export function Ornament({ children }: { children?: React.ReactNode }) {
  return <div className="ornament my-6 text-sm font-serif">{children ?? "❖"}</div>;
}

const btn = {
  primary: "bg-maroon-700 text-white hover:bg-maroon-800 shadow-sm",
  gold: "bg-gold-500 text-white hover:bg-gold-700 shadow-sm",
  outline: "border border-maroon-700 text-maroon-700 hover:bg-maroon-50",
  ghost: "text-maroon-700 hover:bg-maroon-50",
  danger: "border border-red-700 text-red-700 hover:bg-red-50",
};

export function Button({ kind = "primary", className = "", children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof btn }) {
  return (
    <button
      {...p}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${btn[kind]} ${className}`}
    >
      {bi(children)}
    </button>
  );
}

export function LinkButton({ kind = "primary", className = "", href, children }: { kind?: keyof typeof btn; className?: string; href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${btn[kind]} ${className}`}>
      {bi(children)}
    </Link>
  );
}

export const inputCls =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-base text-ink outline-none transition focus:border-gold-500 focus:ring-2 focus:ring-gold-300/50";

export function Field({ label, hint, children }: { label: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink">{bi(label)}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? "text" : "password"} className={`${inputCls} pr-20`} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-2 my-auto h-8 rounded px-2 text-xs font-semibold text-maroon-700 hover:bg-maroon-50"
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "ok" | "info"; children: React.ReactNode }) {
  const cls = {
    error: "border-red-200 bg-red-50 text-red-800",
    ok: "border-green-200 bg-green-50 text-green-800",
    info: "border-gold-300 bg-gold-100 text-gold-700",
  }[kind];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>{children}</div>;
}

export function Spinner() {
  return <div className="py-16 text-center font-serif text-muted">{bi("લોડ થાય છે… · Loading…")}</div>;
}

export function Badge({ children, tone = "gold" }: { children: React.ReactNode; tone?: "gold" | "maroon" | "green" | "stone" }) {
  const cls = {
    gold: "bg-gold-100 text-gold-700 ring-gold-300",
    maroon: "bg-maroon-50 text-maroon-700 ring-maroon-100",
    green: "bg-green-50 text-green-800 ring-green-200",
    stone: "bg-stone-100 text-stone-700 ring-stone-200",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${cls}`}>{bi(children)}</span>;
}

export function Monogram({ name, size = 48 }: { name: string; size?: number }) {
  const parts = name.trim().split(/\s+/);
  const ch = (parts[1] || parts[0] || "?").charAt(0);
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full border-2 border-gold-300 bg-maroon-700 font-serif font-bold text-gold-100"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {ch}
    </div>
  );
}

/** A simple popup. Closes on the ✕ button, a click outside, or Escape. */
export function Modal({ title, onClose, children }: { title: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-paper p-5 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3 border-b border-gold-300/60 pb-2">
          <h2 className="font-serif text-lg font-semibold text-maroon-800">{bi(title)}</h2>
          <button onClick={onClose} className="rounded px-2 text-lg text-muted hover:bg-stone-100" aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
