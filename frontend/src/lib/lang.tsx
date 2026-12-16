"use client";

import { useEffect, useState } from "react";
import { LANG_KEY } from "./langKey";
import { GU, GU_API } from "./gu";

/**
 * Gujarati or English, one at a time. The choice is a data-lang attribute on <html>, set before the page
 * paints (see layout.tsx).
 *
 * Text is written once as "ગુજરાતી · English". Two things make only the chosen half show:
 *  - <T>/bi() render the halves as tagged spans that CSS hides;
 *  - <LangDom/> rewrites every other text node and placeholder/title on the page (dropdown options,
 *    button labels built from variables, server messages), so nothing shows both languages.
 */
export type Lang = "gu" | "en";
export const LANGS: Lang[] = ["gu", "en"];

const GUJ = /[઀-૿]/;
const LATIN = /[A-Za-z]/;
const SEP = " · ";

/** Split "ગુજરાતી · English" into its halves, or null if the text isn't written that way. */
export function splitBi(s: string): [string, string] | null {
  const i = s.indexOf(SEP);
  if (i < 0) return null;
  const gu = s.slice(0, i);
  const en = s.slice(i + SEP.length);
  if (!GUJ.test(gu) || GUJ.test(en) || !LATIN.test(en)) return null;
  return [gu, en];
}

/** The half of a bilingual string for this language; other text is returned as is. */
export function pick(s: string, lang: Lang): string {
  const parts = splitBi(s);
  if (!parts) {
    if (lang !== "gu") return s;
    const key = s.trim();
    const gu = GU[key] ?? GU_API[key];
    return gu ? s.replace(key, gu) : s;
  }
  const lead = s.match(/^\s*/)?.[0] ?? "";
  // a trailing count such as " (52 / 248)" belongs to both languages
  const count = parts[1].match(/\s*\([\d\s/,.]+\)\s*$/)?.[0] ?? "";
  const en = count ? parts[1].slice(0, -count.length) : parts[1];
  const tail = count || (s.match(/\s*$/)?.[0] ?? "");
  return lang === "en" ? en.trim() + tail : lead + parts[0].trim() + (count ? count : "");
}

/** "ગુજરાતી · English" -> both parts tagged, so the chosen language shows. Other text is returned as is. */
export function bi(s: React.ReactNode): React.ReactNode {
  if (typeof s !== "string") return s;
  const parts = splitBi(s);
  return parts ? <T gu={parts[0]} en={parts[1]} /> : s;
}

export function T({ gu, en }: { gu: React.ReactNode; en?: React.ReactNode | null }) {
  if (!en) return <>{gu}</>;
  return (
    <>
      <span className="lang-gu">{gu}</span>
      <span className="lang-en">{en}</span>
    </>
  );
}

/** A Gujarati name with its English spelling: shown in the chosen language. */
export function NameText({ gu, en, className = "" }: { gu: string; en?: string | null; className?: string }) {
  if (!en) return <span className={className}>{gu}</span>;
  return (
    <>
      <span className={`lang-gu ${className}`}>{gu}</span>
      <span className={`lang-en ${className}`}>{en}</span>
    </>
  );
}

export function currentLang(): Lang {
  if (typeof document === "undefined") return "gu";
  return document.documentElement.dataset.lang === "en" ? "en" : "gu";
}

export function useLang(): [Lang, (l: Lang) => void] {
  const [lang, setLang] = useState<Lang>("gu");
  useEffect(() => {
    setLang(currentLang());
    const obs = new MutationObserver(() => setLang(currentLang()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-lang"] });
    return () => obs.disconnect();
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
    },
  ];
}

export function LangToggle() {
  const [lang, setLang] = useLang();
  const opts: [Lang, string][] = [
    ["gu", "ગુજરાતી"],
    ["en", "English"],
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

const ATTRS = ["placeholder", "title", "aria-label"];

/**
 * Rewrites bilingual text anywhere on the page to the chosen language and keeps it that way as React
 * re-renders. The original text is remembered, so switching language back and forth works.
 */
export function LangDom() {
  useEffect(() => {
    const orig = new WeakMap<Node, string>();
    const wrote = new WeakMap<Node, string>();
    const origAttr = new WeakMap<Element, Record<string, string>>();
    const wroteAttr = new WeakMap<Element, Record<string, string>>();

    const fixText = (n: Text, lang: Lang) => {
      const now = n.nodeValue ?? "";
      if (wrote.get(n) !== now) orig.set(n, now); // React (or anyone) put new text here
      const src = orig.get(n) ?? now;
      const want = pick(src, lang);
      if (want !== now) n.nodeValue = want;
      wrote.set(n, want);
    };
    // "{gu} · {en}" in JSX becomes three text nodes; hide the half that isn't wanted (and the dot).
    const setText = (n: Text, v: string) => {
      if (wrote.get(n) !== (n.nodeValue ?? "")) orig.set(n, n.nodeValue ?? "");
      if (n.nodeValue !== v) n.nodeValue = v;
      wrote.set(n, v);
    };
    const fixSplit = (sep: Text, lang: Lang) => {
      const a = sep.previousSibling, b = sep.nextSibling;
      if (!a || !b || a.nodeType !== Node.TEXT_NODE || b.nodeType !== Node.TEXT_NODE) return;
      const s0 = orig.get(sep) ?? sep.nodeValue ?? "";
      if (s0.trim() !== "·") return;
      const ga = orig.get(a) ?? a.nodeValue ?? "", eb = orig.get(b) ?? b.nodeValue ?? "";
      if (!GUJ.test(ga) || GUJ.test(eb) || !LATIN.test(eb)) return;
      setText(sep, "");
      setText(a as Text, lang === "gu" ? ga : "");
      setText(b as Text, lang === "gu" ? "" : eb);
    };
    const fixSplits = (el: Element, lang: Lang) => {
      if (el.tagName === "OPTION") return;
      el.childNodes.forEach((n) => {
        if (n.nodeType === Node.TEXT_NODE && (orig.get(n) ?? n.nodeValue ?? "").trim() === "·") fixSplit(n as Text, lang);
      });
    };
    // A dropdown option is often built from several text nodes ("{gu} · {en}"); its shown text is set
    // through the label attribute instead, so React's own text nodes are left alone.
    const fixOption = (o: HTMLOptionElement, lang: Lang) => {
      const full = o.textContent ?? "";
      const want = pick(full, lang);
      if (want !== full) {
        if (o.label !== want) o.setAttribute("label", want);
      } else if (o.hasAttribute("label")) o.removeAttribute("label");
    };
    const fixAttrs = (el: Element, lang: Lang) => {
      if (el.tagName === "OPTION") fixOption(el as HTMLOptionElement, lang);
      for (const a of ATTRS) {
        const now = el.getAttribute(a);
        if (now === null) continue;
        const o = origAttr.get(el) ?? {};
        const w = wroteAttr.get(el) ?? {};
        if (w[a] !== now) o[a] = now;
        const want = pick(o[a] ?? now, lang);
        if (want !== now) el.setAttribute(a, want);
        w[a] = want;
        origAttr.set(el, o);
        wroteAttr.set(el, w);
      }
    };
    const walk = (root: Node, lang: Lang) => {
      if (root.nodeType === Node.TEXT_NODE) return fixText(root as Text, lang);
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      const el = root as Element;
      if (el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.closest("[data-lang-keep]")) return;
      fixAttrs(el, lang);
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      const els: Element[] = [el];
      for (let n = tw.nextNode(); n; n = tw.nextNode()) {
        if (n.nodeType === Node.TEXT_NODE) fixText(n as Text, lang);
        else {
          fixAttrs(n as Element, lang);
          els.push(n as Element);
        }
      }
      els.forEach((e) => fixSplits(e, lang));
    };

    walk(document.body, currentLang());
    const obs = new MutationObserver((muts) => {
      const lang = currentLang();
      for (const m of muts) {
        if (m.type === "attributes" && m.target === document.documentElement) {
          walk(document.body, lang);
          walk(document.head.querySelector("title") ?? document.body, lang);
          continue;
        }
        if (m.type === "characterData") {
          fixText(m.target as Text, lang);
          if ((m.target as Text).parentElement) fixSplits((m.target as Text).parentElement as Element, lang);
          const opt = (m.target as Text).parentElement;
          if (opt?.tagName === "OPTION") fixOption(opt as HTMLOptionElement, lang);
        }
        else if (m.type === "attributes") fixAttrs(m.target as Element, lang);
        else {
          m.addedNodes.forEach((n) => walk(n, lang));
          if ((m.target as Element).tagName === "OPTION") fixOption(m.target as HTMLOptionElement, lang);
        }
      }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-lang"] });
    return () => obs.disconnect();
  }, []);
  return null;
}
