"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { bi } from "@/lib/lang";
import { SearchInput } from "./SearchBar";
import { Button } from "./ui";

type Hit = { id: string; full_name: string; full_name_en?: string; household_id: string; relation_en?: string; residence?: string; likely?: boolean };

/** Find a person in the directory by name (admins: the admin lookup; members: the ordinary search). */
export default function PersonPicker({ onPick, initial = "", members = false }: { onPick: (h: Hit) => void; initial?: string; members?: boolean }) {
  const [q, setQ] = useState(initial);
  const [hits, setHits] = useState<Hit[] | null>(null);

  async function find() {
    if (!q.trim()) return;
    if (members) {
      type P = { likely?: boolean; id: string; full_name: string; full_name_en?: string; household_id: string; relation_en?: string; household?: { residence?: { name_en: string } | null } };
      const r = await api<{ people: P[] }>("/api/search", { query: { q } });
      setHits(r.people.slice(0, 20).map((p) => ({ ...p, residence: p.household?.residence?.name_en })));
      return;
    }
    const r = await api<{ people: Hit[] }>("/api/admin/lookup", { query: { q } });
    setHits(r.people);
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <SearchInput
          value={q}
          onChange={(v) => (setQ(v), v || setHits(null))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              find();
            }
          }}
          placeholder="નામ કે #નંબર, ગુજરાતી કે અંગ્રેજીમાં · Name or #number, in Gujarati or English"
        />
        <Button type="button" kind="outline" onClick={find}>
          Find
        </Button>
      </div>
      {hits && (
        <ul className="max-h-60 divide-y divide-gold-100 overflow-y-auto rounded-lg border border-gold-300/60 bg-white text-sm">
          {hits.length === 0 && <li className="p-2 text-muted">No one found.</li>}
          {hits.map((h) => (
            <li key={h.id}>
              <button type="button" onClick={() => onPick(h)} className="w-full p-2 text-left hover:bg-gold-100/60">
                {h.full_name} <span className="text-muted">· {[h.relation_en, h.residence, h.household_id].filter(Boolean).join(" · ")}</span>
                {h.likely && <span className="text-xs text-gold-700"> ≈ {bi("મળતી જોડણી · similar spelling")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
