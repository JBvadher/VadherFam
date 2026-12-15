"use client";

import { useEffect, useState } from "react";

/**
 * Gujarati / English / both. The choice is a data-lang attribute on <html>, set before the page paints
 * (see layout.tsx), and CSS hides the other language. Text is rendered in both languages, so pages need no
 * reload and the static pages stay the same for everyone.
 */
export type Lang = "gu" | "en" | "both";
import { LANG_KEY } from "./langKey";

const GUJ = /[઀-૿]/;

/** "ગુજરાતી · English" -> both parts tagged, so the chosen language shows. Other text is returned as is. */
export function bi(s: React.ReactNode): React.ReactNode {
  if (typeof s !== "string") return s;
  const i = s.indexOf(" · ");
  if (i < 0) return s;
  const gu = s.slice(0, i);
  const en = s.slice(i + 3);
  if (!GUJ.test(gu) || GUJ.test(en)) return s;
  return <T gu={gu} en={en} />;
}

export function T({ gu, en }: { gu: React.ReactNode; en?: React.ReactNode | null }) {
  if (!en) return <>{gu}</>;
  return (
    <>
      <span className="lang-gu">{gu}</span>
      <span className="lang-sep">{"\u00a0·\u00a0"}</span>
      <span className="lang-en">{en}</span>
    </>
  );
}

/** A Gujarati name with its English spelling: one line in either language, two lines for "both". */
export function NameText({ gu, en, className = "" }: { gu: string; en?: string | null; className?: string }) {
  if (!en) return <span className={className}>{gu}</span>;
  return (
    <>
      <span className={`lang-gu ${className}`}>{gu}</span>
      <span className={`lang-en-only ${className}`}>{en}</span>
    </>
  );
}

export function useLang(): [Lang, (l: Lang) => void] {
  const [lang, setLang] = useState<Lang>("both");
  useEffect(() => {
    setLang((document.documentElement.dataset.lang as Lang) || "both");
  }, []);
  return [
    lang,
    (l: Lang) => {
      document.documentElement.dataset.lang = l;
      try {
        localStorage.setItem(LANG_KEY, l);
      } catch {
        /* private mode: the choice lasts for this page only */
      }
      setLang(l);
    },
  ];
}

export function LangToggle() {
  const [lang, setLang] = useLang();
  const opts: [Lang, string][] = [
    ["gu", "ગુ"],
    ["en", "EN"],
    ["both", "ગુ+EN"],
  ];
  return (
    <div className="flex overflow-hidden rounded-md border border-gold-300/60 text-[11px]" role="group" aria-label="Language">
      {opts.map(([l, label]) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`px-2 py-1 ${lang === l ? "bg-gold-300 font-bold text-maroon-900" : "text-gold-100 hover:bg-maroon-700"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
