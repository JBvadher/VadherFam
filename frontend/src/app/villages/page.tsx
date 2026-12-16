"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, handleAuthError, type Village } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { NameText } from "@/lib/lang";
import { Alert, Spinner, Title } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";

export default function VillagesPage() {
  const { ok } = useRequireMember();
  const [list, setList] = useState<Village[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (ok) api<{ villages: Village[] }>("/api/villages").then((r) => setList(r.villages)).catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok]);
  if (error) return <Alert>{error}</Alert>;
  if (!ok || !list) return <Spinner />;
  return (
    <div className="space-y-5">
      <Title gu="ગામ" en="Villages" sub="Our native villages (વતન): the families from each, its temple and history." />
      <Intro page="villages" />
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((v) => (
          <li key={v.place.id}>
            <Link href={`/villages/view/?id=${encodeURIComponent(v.place.id)}`} className="block rounded-xl border border-gold-300/70 bg-white/80 p-4 shadow-sm hover:border-maroon-500">
              <div className="font-serif text-xl font-semibold text-maroon-800">
                🛕 <NameText gu={v.place.name_gu} en={v.place.name_en} />
              </div>
              <div className="text-sm text-muted">
                {v.households} families · {v.people} people
              </div>
              <div className="mt-1 text-sm">{v.surnames.join(", ")}</div>
            </Link>
          </li>
        ))}
      </ul>
      <HowItWorks page="villages" />
    </div>
  );
}
