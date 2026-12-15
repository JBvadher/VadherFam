"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, type Person } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { age, MARITAL } from "@/lib/format";
import { Phones } from "@/components/PersonCard";

type Label = { id: string; name_gu: string; name_en: string } | null;
type Data = {
  person: Person;
  household: {
    id: string;
    source?: string;
    occupation_text?: string;
    inlaws_text?: string;
    residence_text?: string;
    note?: string;
    residence: Label;
    native: Label;
    phones: string[];
  };
  family: Person[];
};

function PersonView() {
  const { ok } = useRequireMember();
  const id = useSearchParams().get("id") ?? "";
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ok || !id) return;
    api<Data>("/api/person", { query: { id } })
      .then(setD)
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok, id]);

  if (!ok) return null;
  if (error) return <p className="text-red-700">{error}</p>;
  if (!d) return <p className="text-stone-500">Loading…</p>;
  const { person: p, household: h } = d;

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold">{p.full_name}</h1>
        <p className="text-stone-500">{p.full_name_en}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <Item label="સંબંધ (પરિવારના વડા સાથે) · Relation to head" value={[p.relation_to_head, p.relation_en].filter(Boolean).join(" · ")} />
          <Item label="જન્મ તારીખ · Born" value={[p.birth_text, age(p.birth_year)].filter(Boolean).join(" · ")} />
          <Item label="અભ્યાસ · Education" value={p.education} />
          <Item label="લગ્ન · Marital status" value={p.marital_status ? MARITAL[p.marital_status] : null} />
          <Item label="મૂળ વતન · Native village" value={h.native ? `${h.native.name_gu} · ${h.native.name_en}` : null} />
          <Item label="રહેણાંક · Lives at" value={h.residence_text ?? h.residence?.name_gu} />
        </dl>
      </section>

      <section className="rounded-xl bg-white p-6 shadow">
        <h2 className="text-lg font-semibold">પરિવાર · Household</h2>
        <ul className="mt-3 divide-y">
          {d.family.map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <Link href={`/person/?id=${encodeURIComponent(m.id)}`} className={m.id === p.id ? "font-bold" : "text-orange-800 hover:underline"}>
                {m.full_name}
                <span className="ml-2 text-xs text-stone-500">{m.full_name_en}</span>
              </Link>
              <span className="text-sm text-stone-600">
                {[m.relation_to_head, age(m.birth_year), m.education ? `Std/Deg: ${m.education}` : null, m.marital_status ? MARITAL[m.marital_status] : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <Item label="વ્યવસાય · Work (as printed for the household)" value={h.occupation_text} />
          <Item label="સસરા પક્ષ · In-laws (as printed)" value={h.inlaws_text} />
          {h.note && <Item label="નોંધ · Note" value={h.note} />}
          <Item label="Source" value={h.source} />
        </dl>
        <Phones phones={h.phones} />
      </section>
    </div>
  );
}

function Item({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-stone-500">{label}</dt>
      <dd className="whitespace-pre-line">{value || "-"}</dd>
    </div>
  );
}

export default function PersonPage() {
  return (
    <Suspense>
      <PersonView />
    </Suspense>
  );
}
