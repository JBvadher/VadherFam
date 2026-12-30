"use client";

import { useEffect, useState } from "react";
import { api } from "./api";

export type Occupation = { code: string; group: string; label_gu: string; label_en: string; words: string[] };
export type Catalogue = { groups: { code: string; label_gu: string; label_en: string }[]; items: Occupation[]; max: number };

let cached: Promise<Catalogue> | null = null;

/** The list of occupations (backend/src/handlers/professions.py), loaded once per visit. */
export function useOccupations(): Catalogue | null {
  const [c, setC] = useState<Catalogue | null>(null);
  useEffect(() => {
    cached ??= api<Catalogue>("/api/occupations").catch((e) => {
      cached = null; // try again next time
      throw e;
    });
    cached.then(setC).catch(() => {});
  }, []);
  return c;
}

export const both = (x: { label_gu: string; label_en: string }) => `${x.label_gu} · ${x.label_en}`;

/** Options for SearchSelect, grouped, found by any of the words an occupation is known by. */
export function occupationOptions(c: Catalogue | null, counts?: Record<string, number>) {
  if (!c) return [];
  const group = Object.fromEntries(c.groups.map((g) => [g.code, both(g)]));
  return c.items.map((o) => ({ value: o.code, label: both(o), group: group[o.group], keywords: o.words.join(" "), count: counts?.[o.code] }));
}
