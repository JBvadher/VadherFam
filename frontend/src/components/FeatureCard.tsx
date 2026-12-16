"use client";

import Link from "next/link";
import { bi } from "@/lib/lang";
import type { Feature } from "@/lib/features";

/** One thing you can do: why it matters, a gentle nudge, the button to start, and how (with any responsibility). */
export default function FeatureCard({ f, button = true }: { f: Feature; button?: boolean }) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-gold-300/70 bg-white/80 p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>{f.icon}</span>
        <div className="min-w-0">
          <div className="font-serif text-lg font-semibold text-maroon-800">{bi(f.title)}</div>
          <p className="text-sm text-ink">{bi(f.why)}</p>
          {f.nudge && <p className="mt-1 text-sm italic text-gold-700">{bi(f.nudge)}</p>}
        </div>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-maroon-700">{bi("કેવી રીતે · How")}</summary>
        <ol className="mt-1 list-decimal space-y-1 pl-5">
          {f.how.map((h) => <li key={h}>{bi(h)}</li>)}
        </ol>
        {f.responsibility && (
          <p className="mt-2 rounded-lg bg-gold-100/70 p-2 text-xs">
            <b>{bi("જવાબદારી · Responsibility")}:</b> {bi(f.responsibility)}
          </p>
        )}
      </details>
      {button && (
        <div className="mt-auto pt-3">
          <Link href={f.href} className="inline-flex rounded-lg bg-maroon-700 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-800">
            {bi(f.cta)} →
          </Link>
        </div>
      )}
    </div>
  );
}
