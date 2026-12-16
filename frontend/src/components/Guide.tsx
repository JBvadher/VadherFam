"use client";

import { bi } from "@/lib/lang";
import { GUIDES, type Guide, type GuideKey } from "@/lib/guides";

/** The short card at the top of a page: why this page exists and how to start. */
export function Intro({ page }: { page: GuideKey }) {
  const g: Guide | undefined = GUIDES[page];
  if (!g) return null;
  return (
    <section className="rounded-2xl border border-gold-300 bg-gradient-to-r from-gold-100/70 to-white p-4 text-sm shadow-sm">
      <p className="text-ink">{bi(g.why)}</p>
      {g.start && <p className="mt-1 font-semibold text-maroon-800">👉 {bi(g.start)}</p>}
    </section>
  );
}

/** A friendly message for an empty list: what will appear here, and a nudge to be the first. */
export function Empty({ page, children }: { page: GuideKey; children?: React.ReactNode }) {
  const g: Guide | undefined = GUIDES[page];
  return (
    <div className="rounded-2xl border border-dashed border-gold-300 bg-white/70 p-6 text-center">
      <p className="font-serif text-lg text-maroon-800">{bi(g?.empty ?? "હજુ કંઈ નથી · Nothing here yet")}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

/** "How this works": every feature on the page and the purpose behind it, at the end of the page. */
export function HowItWorks({ page }: { page: GuideKey }) {
  const g: Guide | undefined = GUIDES[page];
  if (!g?.how?.length) return null;
  return (
    <details className="rounded-2xl border border-gold-300/60 bg-paper p-4 text-sm" open={false}>
      <summary className="cursor-pointer font-serif text-base font-semibold text-maroon-800">{bi("આ પાનું કેવી રીતે કામ કરે છે · How this page works")}</summary>
      <ul className="mt-3 list-disc space-y-1.5 pl-5">
        {g.how.map((h) => (
          <li key={h}>{bi(h)}</li>
        ))}
      </ul>
    </details>
  );
}
