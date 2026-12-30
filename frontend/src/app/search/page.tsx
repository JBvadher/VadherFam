"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, handleAuthError, type Person, type Place } from "@/lib/api";
import { MARITAL, WORK_TYPES } from "@/lib/format";
import { useRequireMember } from "@/lib/useMember";
import PersonCard from "@/components/PersonCard";
import SearchSelect, { type Option } from "@/components/SearchSelect";
import { ClearAll, SearchInput } from "@/components/SearchBar";
import { Alert, Card, Heading, inputCls, Spinner } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";
import { bi } from "@/lib/lang";
import { clean } from "@/lib/match";

type Occ = { code: string; label_en: string; label_gu: string; group?: string; words?: string[]; people: number };
type Overview = { places: Place[]; surnames: string[]; surnames_en?: Record<string, string>; natives?: { id: string; name_gu: string; name_en: string; households: number }[]; terms?: Occ[] };
type Catalogue = { groups: { code: string; label_gu: string; label_en: string }[]; items: Occ[] };
type Result = { people: Person[]; term: { label_en: string; label_gu: string } | null };

const FILTER_KEYS = ["q", "occ", "surname", "place", "native", "gender", "age_min", "age_max", "marital", "blood", "work", "edu"] as const;
type FKey = (typeof FILTER_KEYS)[number];
type Filters = Record<FKey, string>;
const MORE: FKey[] = ["gender", "marital", "blood", "work", "edu"];
const AGES: [string, string, string][] = [["", "17", "બાળકો · Children (under 18)"], ["18", "25", "યુવા · Young (18-25)"], ["26", "40", "26-40"], ["41", "60", "41-60"], ["61", "", "વડીલ · Elders (61+)"]];
const opts = (o: Record<string, string>): Option[] => Object.entries(o).map(([value, label]) => ({ value, label }));
const GENDERS = opts({ M: "પુરુષ · Men", F: "સ્ત્રી · Women" });
const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => ({ value: b, label: b }));
const placeOpts = (l?: { id: string; name_gu: string; name_en: string; households: number }[]): Option[] =>
  (l ?? []).map((p) => ({ value: p.id, label: `${p.name_gu} · ${p.name_en}`, count: p.households }));

function Search() {
  const { ok } = useRequireMember();
  const router = useRouter();
  const params = useSearchParams();
  const f = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? ""])) as Filters;
  const fkey = FILTER_KEYS.map((k) => f[k]).join("|");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState(f.q);
  const [more, setMore] = useState(() => MORE.some((k) => f[k]));
  const [shown, setShown] = useState(100);

  useEffect(() => {
    if (!ok) return;
    api<Overview>("/api/overview").then(setOverview).catch(handleAuthError);
    api<Catalogue>("/api/occupations").then(setCatalogue).catch(() => {}); // only adds groups and other words for each occupation
  }, [ok]);

  useEffect(() => setQ(f.q), [f.q]);
  useEffect(() => {
    const query = Object.fromEntries(FILTER_KEYS.filter((k) => f[k]).map((k) => [k, f[k]]));
    setResult(null);
    setShown(100);
    setError("");
    if (!ok || !Object.keys(query).length) return;
    let old = false; // the filters changed again before this answer came
    api<Result>("/api/search", { query })
      .then((r) => old || setResult(r))
      .catch((e) => old || handleAuthError(e) || setError(e.message));
    return () => {
      old = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, fkey]);

  const occupations = useMemo<Option[]>(() => {
    const groups = Object.fromEntries((catalogue?.groups ?? []).map((g) => [g.code, `${g.label_gu} · ${g.label_en}`]));
    const words = Object.fromEntries((catalogue?.items ?? []).map((i) => [i.code, (i.words ?? []).join(" ")]));
    return (overview?.terms ?? []).filter((t) => t.people > 0).map((t) => ({ value: t.code, label: `${t.label_gu} · ${t.label_en}`, count: t.people, group: groups[t.group ?? ""], keywords: words[t.code] }));
  }, [overview, catalogue]);
  const surnames = useMemo<Option[]>(
    () => (overview?.surnames ?? []).map((sn) => ({ value: sn, label: overview?.surnames_en?.[sn] && overview.surnames_en[sn] !== sn ? `${sn} · ${overview.surnames_en[sn]}` : sn })),
    [overview],
  );

  if (!ok) return <Spinner />;
  const hasQuery = FILTER_KEYS.some((k) => f[k]);
  const setF = (patch: Partial<Filters>) => {
    const next = { ...f, q: q.trim(), ...patch };
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v) as [string, string][]).toString();
    router.push(`/search/${qs ? `?${qs}` : ""}`, { scroll: false });
  };
  const set = (k: FKey) => (v: string) => setF({ [k]: v });
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${on ? "border-maroon-700 bg-maroon-700 text-white" : "border-gold-300 bg-gold-100/60 text-maroon-800 hover:bg-gold-100"}`;
  const heading = "mb-1 text-xs font-semibold uppercase tracking-wide text-gold-700";
  const activeMore = MORE.filter((k) => f[k]).length;
  const sure = result?.people.filter((p) => !p.likely) ?? [];
  const likely = result?.people.filter((p) => p.likely) ?? [];
  const households = new Set(sure.map((p) => p.household_id)).size;

  return (
    <div className="space-y-6">
      <Card>
        <ClearAll show={hasQuery || !!q} onClear={() => { setQ(""); router.push("/search/", { scroll: false }); }} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setF({});
          }}
          className="flex gap-2"
        >
          <SearchInput value={q} onChange={(v) => { setQ(v); if (!v && f.q) setF({ q: "" }); }}
            placeholder="નામ, વ્યવસાય, ગામ, મોબાઈલ, #નંબર… દા.ત. હેમંત, ડૉક્ટર રાજકોટ · Name, work, village, mobile, #number… e.g. Hemant, doctor rajkot" />
          <button className="rounded-lg bg-maroon-700 px-6 py-2.5 font-semibold text-white hover:bg-maroon-800">{bi("શોધો · Search")}</button>
        </form>

        <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <SearchSelect value={f.occ} onChange={set("occ")} options={occupations} placeholder="વ્યવસાય: બધા · Work: any" />
          <SearchSelect value={f.surname} onChange={set("surname")} options={surnames} placeholder="અટક: બધી · Surname: any" />
          <SearchSelect value={f.place} onChange={set("place")} options={placeOpts(overview?.places)} placeholder="ક્યાં રહે છે: બધે · Lives in: anywhere" />
          <SearchSelect value={f.native} onChange={set("native")} options={placeOpts(overview?.natives)} placeholder="વતન: બધા · Native village: any" />
        </div>

        {/* on a phone, once a search is on, the results matter more than the shortcuts */}
        <div className={`mt-4 ${hasQuery ? "hidden sm:block" : ""}`}>
          <div className={heading}>{bi("મુખ્ય વ્યવસાય · Common work")}</div>
          <div className="flex flex-wrap gap-2">
            {occupations.slice(0, 10).map((t) => (
              <button key={t.value} type="button" className={chip(f.occ === t.value)} onClick={() => setF({ occ: f.occ === t.value ? "" : t.value })}>
                {bi(t.label)} <span className="opacity-70">({t.count})</span>
              </button>
            ))}
          </div>
        </div>

        <div className={`mt-3 ${hasQuery && !f.age_min && !f.age_max ? "hidden sm:block" : ""}`}>
          <div className={heading}>{bi("ઉંમર · Age")}</div>
          <div className="flex flex-wrap items-center gap-2">
            {AGES.map(([lo, hi, l]) => {
              const on = f.age_min === lo && f.age_max === hi;
              return (
                <button key={l} type="button" className={chip(on)} onClick={() => setF(on ? { age_min: "", age_max: "" } : { age_min: lo, age_max: hi })}>
                  {bi(l)}
                </button>
              );
            })}
            {(["age_min", "age_max"] as const).map((k) => (
              <input key={k + f[k]} className={`${inputCls.replace("w-full", "w-24")} py-1 text-sm`} inputMode="numeric" defaultValue={f[k]} placeholder={k === "age_min" ? "ઉંમરથી · From" : "સુધી · To"}
                onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onBlur={(e) => { const v = clean(e.target.value).replace(/\D/g, ""); if (v !== f[k]) setF({ [k]: v }); }} />
            ))}
          </div>
        </div>

        <button type="button" className="mt-3 text-sm font-semibold text-maroon-700 underline" onClick={() => setMore((m) => !m)}>
          {more ? bi("ઓછા ફિલ્ટર · Fewer filters") : bi(`વધુ ફિલ્ટર · More filters${activeMore ? ` (${activeMore})` : ""}`)}
        </button>
        {more && (
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <SearchSelect value={f.gender} onChange={set("gender")} options={GENDERS} placeholder="પુરુષ / સ્ત્રી: બધા · Men and women" />
            <SearchSelect value={f.marital} onChange={set("marital")} options={opts(MARITAL)} placeholder="લગ્ન સ્થિતિ: બધા · Marital status: any" />
            <SearchSelect value={f.blood} onChange={set("blood")} options={BLOOD} placeholder="બ્લડ ગ્રુપ: બધા · Blood group: any" />
            <SearchSelect value={f.work} onChange={set("work")} options={opts(WORK_TYPES)} placeholder="કામનો પ્રકાર: બધા · Type of work: any" />
            <input key={f.edu} className={inputCls} defaultValue={f.edu} placeholder="અભ્યાસ (દા.ત. B.Com) · Studies (e.g. B.Com)"
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onBlur={(e) => e.target.value.trim() !== f.edu && setF({ edu: e.target.value.trim() })} />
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
            {result.people.length === 0
              ? bi("કોઈ મળ્યું નહીં. બીજી જોડણી કે ઓછા ફિલ્ટર અજમાવો. · No one found. Try another spelling or fewer filters.")
              : sure.length === 0
                ? bi("બરાબર આ જોડણીથી કોઈ મળ્યું નહીં, પણ મળતી જોડણીવાળા લોકો નીચે છે. · No one with exactly this spelling, but these are close.")
                : bi(`${households} પરિવાર, ${sure.length} લોકો · ${households} households, ${sure.length} people`)}
          </p>
          <ul className="space-y-3">
            {sure.slice(0, shown).map((p) => (
              <PersonCard key={p.id} p={p} />
            ))}
          </ul>
          {likely.length > 0 && shown > sure.length && (
            <div className={sure.length ? "mt-6" : ""}>
              <Heading>{`મળતી જોડણી (${likely.length}) · Likely matches (${likely.length})`}</Heading>
              <ul className="space-y-3">
                {likely.slice(0, shown - sure.length).map((p) => (
                  <PersonCard key={p.id} p={p} />
                ))}
              </ul>
            </div>
          )}
          {result.people.length > shown && (
            <div className="mt-3 text-center">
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
