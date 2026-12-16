"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, type Person, type Place } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import PersonCard from "@/components/PersonCard";
import { Alert, Card, inputCls, Spinner } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";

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
    setError("");
    api<Result>("/api/search", { query: { q, place, surname } })
      .then(setResult)
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok, q, place, surname]);

  if (!ok) return <Spinner />;
  const hasQuery = q.trim() || place || surname;
  const households = result ? new Set(result.people.map((p) => p.household_id)).size : 0;

  return (
    <div className="space-y-6">
      <Card>
        <form key={`${q}|${place}|${surname}`} className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
          <input name="q" defaultValue={q} placeholder="નામ, વ્યવસાય, અભ્યાસ, મોબાઈલ… name, CA, doctor, B.Com, 98xxx" className={inputCls} />
          <select name="place" defaultValue={place} className={inputCls} aria-label="Place">
            <option value="">બધા ગામ · All places</option>
            {overview?.places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name_gu} · {p.name_en} ({p.households} / {p.people})
              </option>
            ))}
          </select>
          <select name="surname" defaultValue={surname} className={inputCls} aria-label="Surname">
            <option value="">બધી અટક · All surnames</option>
            {overview?.surnames.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button className="rounded-lg bg-maroon-700 px-6 py-2.5 font-semibold text-white hover:bg-maroon-800">શોધો</button>
        </form>
      </Card>
      <Intro page="search" />

      {error && <Alert>{error}</Alert>}
      {hasQuery && !result && !error && <Spinner />}
      {result && (
        <section>
          <p className="mb-3 text-sm text-muted">
            {result.term && (
              <>
                People whose own work or studies match <b className="text-ink">{result.term.label_gu} · {result.term.label_en}</b>.{" "}
              </>
            )}
            {result.people.length === 0 ? (
              "કોઈ મળ્યું નહીં · No one found."
            ) : (
              <>
                <b className="text-ink">{households}</b> households · <b className="text-ink">{result.people.length}</b> people
              </>
            )}
          </p>
          <ul className="space-y-3">
            {result.people.map((p) => (
              <PersonCard key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}
      <HowItWorks page="search" />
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
