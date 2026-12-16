"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, go, handleAuthError, type Person, type Place } from "@/lib/api";
import { MARITAL } from "@/lib/format";
import { useRequireMember } from "@/lib/useMember";
import PersonCard from "@/components/PersonCard";
import { Alert, Card, inputCls, Spinner } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";
import { bi } from "@/lib/lang";

type Overview = { places: Place[]; surnames: string[]; surnames_en?: Record<string, string>; natives?: { id: string; name_gu: string; name_en: string; households: number }[]; terms?: { code: string; label_en: string; label_gu: string; people: number }[] };
type Result = { people: Person[]; term: { label_en: string; label_gu: string } | null };

const FILTER_KEYS = ["q", "place", "surname", "native", "gender", "age_min", "age_max", "marital", "blood", "work", "edu"] as const;
type FKey = (typeof FILTER_KEYS)[number];
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const AGES: [string, string, string][] = [["", "17", "બાળકો · Children (under 18)"], ["18", "25", "યુવા · Young (18-25)"], ["26", "40", "26-40"], ["41", "60", "41-60"], ["61", "", "વડીલ · Elders (61+)"]];

function Search() {
  const { ok } = useRequireMember();
  const params = useSearchParams();
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as Record<FKey, string>;
  const fkey = FILTER_KEYS.map((k) => f[k]).join("|");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState(false);
  const [allTerms, setAllTerms] = useState(false);
  const [shown, setShown] = useState(100);

  useEffect(() => {
    if (ok) api<Overview>("/api/overview").then(setOverview).catch(handleAuthError);
  }, [ok]);

  useEffect(() => {
    const query = Object.fromEntries(FILTER_KEYS.filter((k) => f[k]).map((k) => [k, f[k]]));
    if (!ok || !Object.keys(query).length) return;
    setResult(null);
    setShown(100);
    setError("");
    api<Result>("/api/search", { query })
      .then(setResult)
      .catch((e) => handleAuthError(e) || setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, fkey]);

  if (!ok) return <Spinner />;
  const hasQuery = FILTER_KEYS.some((k) => f[k]);
  const households = result ? new Set(result.people.map((p) => p.household_id)).size : 0;
  const setF = (patch: Partial<Record<FKey, string>>) => {
    const next = { ...f, ...patch };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
    go(`/search/${qs ? `?${qs}` : ""}`);
  };
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${on ? "border-maroon-700 bg-maroon-700 text-white" : "border-gold-300 bg-gold-100/60 text-maroon-800 hover:bg-gold-100"}`;
  const terms = (overview?.terms ?? []).filter((t) => t.people > 0);
  const active = FILTER_KEYS.filter((k) => k !== "q" && f[k]).length;

  return (
    <div className="space-y-6">
      <Card>
        <form
          key={fkey}
          onSubmit={(e) => {
            e.preventDefault();
            setF({ q: String(new FormData(e.currentTarget).get("q") ?? "").trim() });
          }}
          className="flex gap-2"
        >
          <input name="q" defaultValue={f.q} placeholder="નામ, વ્યવસાય, અભ્યાસ, મોબાઈલ, #નંબર… · Name, work, studies, mobile, #number… e.g. CA, doctor, B.Com" className={inputCls} />
          <button className="rounded-lg bg-maroon-700 px-6 py-2.5 font-semibold text-white hover:bg-maroon-800">{bi("શોધો · Search")}</button>
        </form>

        <div className="mt-4">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gold-700">{bi("વ્યવસાય · Work")}</div>
          <div className="flex flex-wrap gap-2">
            {(allTerms ? terms : terms.slice(0, 12)).map((t) => (
              <button key={t.code} type="button" className={chip(f.q.toLowerCase() === t.label_en.toLowerCase())} onClick={() => setF({ q: t.label_en })}>
                {bi(`${t.label_gu} · ${t.label_en}`)} <span className="opacity-70">({t.people})</span>
              </button>
            ))}
            {terms.length > 12 && (
              <button type="button" className="text-sm text-maroon-700 underline" onClick={() => setAllTerms((a) => !a)}>
                {allTerms ? bi("ઓછા · Fewer") : bi(`બધા ${terms.length} · All ${terms.length}`)}
              </button>
            )}
          </div>
        </div>

        <div className="mt-3">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gold-700">{bi("અટક · Surname")}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(!f.surname)} onClick={() => setF({ surname: "" })}>{bi("બધા · All")}</button>
            {overview?.surnames.map((sn) => (
              <button key={sn} type="button" className={chip(f.surname === sn)} onClick={() => setF({ surname: sn })}>{overview.surnames_en?.[sn] ? bi(`${sn} · ${overview.surnames_en[sn]}`) : sn}</button>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gold-700">{bi("ઉંમર · Age")}</div>
          <div className="flex flex-wrap gap-2">
            {AGES.map(([lo, hi, l]) => (
              <button key={l} type="button" className={chip(f.age_min === lo && f.age_max === hi && !!(lo || hi))}
                onClick={() => (f.age_min === lo && f.age_max === hi ? setF({ age_min: "", age_max: "" }) : setF({ age_min: lo, age_max: hi }))}>
                {bi(l)}
              </button>
            ))}
          </div>
        </div>

        <button type="button" className="mt-3 text-sm font-semibold text-maroon-700 underline" onClick={() => setMore((m) => !m)}>
          {more ? bi("ઓછા ફિલ્ટર · Fewer filters") : bi(`વધુ ફિલ્ટર · More filters${active ? ` (${active})` : ""}`)}
        </button>
        {more && (
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <select className={inputCls} value={f.place} onChange={(e) => setF({ place: e.target.value })} aria-label="Lives in">
              <option value="">ક્યાં રહે છે: બધે · Lives in: anywhere</option>
              {overview?.places.map((p) => (
                <option key={p.id} value={p.id}>{p.name_gu} · {p.name_en} ({p.households})</option>
              ))}
            </select>
            <select className={inputCls} value={f.native} onChange={(e) => setF({ native: e.target.value })} aria-label="Native village">
              <option value="">વતન: બધા · Native village: any</option>
              {overview?.natives?.map((p) => (
                <option key={p.id} value={p.id}>{p.name_gu} · {p.name_en} ({p.households})</option>
              ))}
            </select>
            <select className={inputCls} value={f.gender} onChange={(e) => setF({ gender: e.target.value })} aria-label="Gender">
              <option value="">પુરુષ / સ્ત્રી: બધા · Men and women</option>
              <option value="M">પુરુષ · Men</option>
              <option value="F">સ્ત્રી · Women</option>
            </select>
            <select className={inputCls} value={f.marital} onChange={(e) => setF({ marital: e.target.value })} aria-label="Marital status">
              <option value="">લગ્ન સ્થિતિ: બધા · Marital status: any</option>
              {Object.entries(MARITAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className={inputCls} value={f.blood} onChange={(e) => setF({ blood: e.target.value })} aria-label="Blood group">
              <option value="">બ્લડ ગ્રુપ: બધા · Blood group: any</option>
              {BLOOD.map((b) => <option key={b}>{b}</option>)}
            </select>
            <input className={inputCls} defaultValue={f.edu} placeholder="અભ્યાસ (દા.ત. B.Com) · Studies (e.g. B.Com)" onBlur={(e) => e.target.value !== f.edu && setF({ edu: e.target.value.trim() })} />
            <div className="flex gap-2">
              <input className={inputCls} inputMode="numeric" defaultValue={f.age_min} placeholder="ઉંમરથી · Age from" onBlur={(e) => e.target.value !== f.age_min && setF({ age_min: e.target.value.replace(/\D/g, "") })} />
              <input className={inputCls} inputMode="numeric" defaultValue={f.age_max} placeholder="સુધી · to" onBlur={(e) => e.target.value !== f.age_max && setF({ age_max: e.target.value.replace(/\D/g, "") })} />
            </div>
            {hasQuery && (
              <button type="button" className="rounded-lg border border-maroon-700 px-4 py-2 text-sm font-semibold text-maroon-700 hover:bg-maroon-50" onClick={() => go("/search/")}>
                {bi("બધું સાફ કરો · Clear all")}
              </button>
            )}
          </div>
        )}
      </Card>
      <Intro page="search" />

      {error && <Alert>{error}</Alert>}
      {hasQuery && !result && !error && <Spinner />}
      {result && (
        <section>
          <p className="mb-3 text-sm text-muted">
            {result.term && (
              <>
                {bi("જેમના પોતાના કામ કે અભ્યાસમાં મળે છે · People whose own work or studies match")}: <b className="text-ink">{bi(`${result.term.label_gu} · ${result.term.label_en}`)}</b>.{" "}
              </>
            )}
            {result.people.length === 0 ? (
              bi("કોઈ મળ્યું નહીં. બીજી જોડણી કે ઓછા ફિલ્ટર અજમાવો. · No one found. Try another spelling or fewer filters.")
            ) : (
              bi(`${households} પરિવાર, ${result.people.length} લોકો · ${households} households, ${result.people.length} people`)
            )}
          </p>
          <ul className="space-y-3">
            {result.people.slice(0, shown).map((p) => (
              <PersonCard key={p.id} p={p} />
            ))}
          </ul>
          {result.people.length > shown && (
            <div className="text-center">
              <button type="button" onClick={() => setShown(shown + 100)} className="rounded-full border border-gold-300 bg-white px-4 py-2 text-sm font-semibold text-maroon-800 hover:bg-gold-100">
                {bi(`વધુ બતાવો (${result.people.length - shown} બાકી) · Show more (${result.people.length - shown} left)`)}
              </button>
            </div>
          )}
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
