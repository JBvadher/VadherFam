"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, type Person, type Place } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import PersonCard from "@/components/PersonCard";

type Overview = { places: Place[]; surnames: string[] };
type Result = { people: Person[]; term: { label_en: string; label_gu: string } | null };

function Search() {
  const { ok } = useRequireMember();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const place = params.get("place") ?? "";
  const surname = params.get("surname") ?? "";
  const [overview, setOverview] = useState<Overview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (ok) api<Overview>("/api/overview").then(setOverview).catch(handleAuthError);
  }, [ok]);

  useEffect(() => {
    if (!ok || !(q.trim() || place || surname)) return;
    setResult(null);
    api<Result>("/api/search", { query: { q, place, surname } })
      .then(setResult)
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok, q, place, surname]);

  if (!ok) return null;
  const hasQuery = q.trim() || place || surname;

  return (
    <div className="space-y-6">
      <form key={`${q}|${place}|${surname}`} className="grid gap-2 rounded-xl bg-white p-4 shadow sm:grid-cols-[1fr_auto_auto_auto]">
        <input name="q" defaultValue={q} placeholder="નામ, વ્યવસાય, અભ્યાસ… name, CA, doctor, B.Com" className="rounded border px-3 py-2" />
        <select name="place" defaultValue={place} className="rounded border px-2 py-2" aria-label="Place">
          <option value="">બધા ગામ · All places</option>
          {overview?.places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name_gu} · {p.name_en} ({p.people})
            </option>
          ))}
        </select>
        <select name="surname" defaultValue={surname} className="rounded border px-2 py-2" aria-label="Surname">
          <option value="">બધી અટક · All surnames</option>
          {overview?.surnames.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button className="rounded bg-orange-700 px-5 py-2 font-semibold text-white">શોધો</button>
      </form>

      {error && <p className="text-sm text-red-700">{error}</p>}
      {hasQuery && !result && !error && <p className="text-sm text-stone-500">Searching…</p>}
      {result && (
        <section>
          <p className="mb-3 text-sm text-stone-600">
            {result.term && (
              <>
                Showing everyone linked to <b>{result.term.label_gu} · {result.term.label_en}</b> by education or family work.{" "}
              </>
            )}
            {result.people.length === 0 ? "કોઈ મળ્યું નહીં · No one found." : `${result.people.length} found`}
          </p>
          <ul className="space-y-3">
            {result.people.map((p) => (
              <PersonCard key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense>
      <Search />
    </Suspense>
  );
}
