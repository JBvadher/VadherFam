"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, href, type Place } from "@/lib/api";
import { type Business, cityLabel, FEATURES, isOpenNow, KINDS } from "@/lib/business";
import { rank } from "@/lib/match";
import { both, occupationOptions, useOccupations } from "@/lib/occupations";
import { useRequireMember } from "@/lib/useMember";
import { bi } from "@/lib/lang";
import BusinessCard from "@/components/BusinessCard";
import { Empty, HowItWorks, Intro } from "@/components/Guide";
import { ClearAll, SearchInput } from "@/components/SearchBar";
import SearchSelect from "@/components/SearchSelect";
import { Alert, Card, LinkButton, Spinner, Title } from "@/components/ui";

const KEYS = ["q", "group", "occ", "city", "sub", "quick", "sort"] as const;
type F = Record<(typeof KEYS)[number], string>;
const NONE = Object.fromEntries(KEYS.map((k) => [k, ""])) as F;
const QUICK: [string, string][] = [
  ["open", "અત્યારે ખુલ્લું · Open now"], ["home_delivery", FEATURES.home_delivery], ["home_visit", FEATURES.home_visit], ["offer", FEATURES.member_discount],
  ["hiring", FEATURES.hiring], ["trainees", FEATURES.trainees], ["wholesale", FEATURES.wholesale], ["women_run", FEATURES.women_run], ["mine", "મારા પરિવારના · My family's"],
];
const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "border-maroon-700 bg-maroon-700 text-white" : "border-gold-300 bg-gold-100/60 text-maroon-800 hover:bg-gold-100"}`;

function Directory() {
  const { ok } = useRequireMember();
  const params = useSearchParams();
  const [f, setAll] = useState<F>(() => Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? ""])) as F);
  const [items, setItems] = useState<Business[] | null>(null);
  const [people, setPeople] = useState<Record<string, number>>({});
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState("");
  const cat = useOccupations();

  useEffect(() => {
    if (!ok) return;
    api<{ items: Business[]; people: Record<string, number> }>("/api/business").then((r) => (setItems(r.items), setPeople(r.people))).catch((e) => handleAuthError(e) || setError(e.message));
    api<{ places: Place[] }>("/api/places").then((r) => setPlaces(r.places)).catch(() => {});
  }, [ok]);

  // the filters stay in the address, so "back" from a listing and shared links keep them
  const set = (patch: Partial<F>) => {
    const next = { ...f, ...patch };
    setAll(next);
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v)).toString();
    window.history.replaceState(null, "", href(`/business/${qs ? `?${qs}` : ""}`));
  };

  const occOf = useMemo(() => new Map((cat?.items ?? []).map((o) => [o.code, o])), [cat]);
  const counts = useMemo(() => {
    const occ: Record<string, number> = {}, group: Record<string, number> = {}, city: Record<string, number> = {};
    for (const b of items ?? []) {
      const add = (m: Record<string, number>, k?: string) => k && (m[k] = (m[k] ?? 0) + 1);
      new Set(b.occupations ?? []).forEach((c) => add(occ, c));
      new Set((b.occupations ?? []).map((c) => occOf.get(c)?.group)).forEach((g) => add(group, g));
      add(city, cityLabel(b.city ?? "", places));
    }
    return { occ, group, city };
  }, [items, occOf, places]);

  const shown = useMemo(() => {
    const quick = f.quick.split(",").filter(Boolean);
    const rows = (items ?? []).filter(
      (b) =>
        (!f.sub || b.sub === f.sub) &&
        (!f.occ || b.occupations?.includes(f.occ)) &&
        (!f.group || b.occupations?.some((c) => occOf.get(c)?.group === f.group)) &&
        (!f.city || cityLabel(b.city ?? "", places) === f.city) &&
        quick.every((q) => (q === "open" ? isOpenNow(b) : q === "mine" ? b.can_edit : q === "offer" ? b.member_offer || b.features?.includes("member_discount") : b.features?.includes(q))),
    );
    if (f.sort === "name") rows.sort((a, b) => a.title.localeCompare(b.title, "gu"));
    if (f.sort === "best") rows.sort((a, b) => b.recommends - a.recommends);
    const text = (b: Business) =>
      [b.title, b.title_en, b.tagline, b.trade, b.body, cityLabel(b.city ?? "", places), b.area, b.service_area, b.offers?.map((o) => o.name).join(" "), KINDS[b.sub],
        b.owners.map((o) => `${o.name} ${o.name_en ?? ""}`).join(" "), (b.occupations ?? []).map((c) => { const o = occOf.get(c); return o ? `${both(o)} ${o.words.join(" ")}` : ""; }).join(" ")].filter(Boolean).join(" ");
    return rank(rows, text, f.q);
  }, [items, f, occOf, places]);

  if (!ok) return <Spinner />;
  const dirty = KEYS.some((k) => k !== "sort" && f[k]);
  const quick = f.quick.split(",").filter(Boolean);
  const sure = shown.filter((r) => !r.likely), likely = shown.filter((r) => r.likely);
  const occ = occOf.get(f.occ);
  const alsoDo = Object.entries(people).filter(([c]) => (f.occ ? c === f.occ : f.group ? occOf.get(c)?.group === f.group : false)).map(([c, n]) => ({ o: occOf.get(c)!, n }));
  const grid = (rows: typeof shown) => <ul className="grid gap-3 md:grid-cols-2">{rows.map(({ row }) => <BusinessCard key={row.id} b={row} cat={cat} places={places} />)}</ul>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu="વ્યવસાય" en="Businesses" sub="આપણા પરિવારોની દુકાનો, સેવાઓ અને ઉદ્યોગો. · Shops, services and industries run by our families." />
        <LinkButton href="/business/edit/">+ વ્યવસાય ઉમેરો · List a business</LinkButton>
      </div>
      <Intro page="business" />
      <Card>
        <ClearAll show={dirty} onClear={() => set(NONE)} />
        <SearchInput value={f.q} onChange={(q) => set({ q })} placeholder="નામ, વસ્તુ, સેવા, શહેર શોધો · Search name, product, service, city" aria-label="શોધો · Search" />
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <SearchSelect options={occupationOptions(cat, counts.occ).sort((a, b) => Number(!!b.count) - Number(!!a.count))} value={f.occ} onChange={(occ) => set({ occ, group: "" })} placeholder="કામ: બધા · Work: all" />
          <SearchSelect options={Object.entries(counts.city).map(([c, n]) => ({ value: c, label: c, count: n }))} value={f.city} onChange={(city) => set({ city })} placeholder="શહેર: બધા · City: all" />
          <SearchSelect options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} value={f.sub} onChange={(sub) => set({ sub })} placeholder="પ્રકાર: બધા · Type: all" />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={quick.includes(k)} className={chip(quick.includes(k))} onClick={() => set({ quick: (quick.includes(k) ? quick.filter((x) => x !== k) : [...quick, k]).join(",") })}>
              {bi(l)}
            </button>
          ))}
        </div>
      </Card>

      {cat && (
        <div className="flex flex-wrap gap-2">
          {cat.groups.filter((g) => counts.group[g.code] || cat.items.some((o) => o.group === g.code && people[o.code])).map((g) => (
            <button key={g.code} type="button" aria-pressed={f.group === g.code} className={chip(f.group === g.code)} onClick={() => set({ group: f.group === g.code ? "" : g.code, occ: "" })}>
              {bi(both(g))} <span className="opacity-70">({counts.group[g.code] ?? 0})</span>
            </button>
          ))}
        </div>
      )}

      {error && <Alert>{error}</Alert>}
      {!items && !error && <Spinner />}
      {items && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
            <span>{bi(`${shown.length} વ્યવસાય · ${shown.length} businesses`)}</span>
            <span className="flex gap-2">
              {[["", "નવા પહેલા · Newest"], ["best", "વધુ ભલામણ · Most recommended"], ["name", "નામ પ્રમાણે · By name"]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => set({ sort: k })} className={f.sort === k ? "font-semibold text-maroon-800" : "underline"}>{bi(l)}</button>
              ))}
            </span>
          </div>
          {items.length === 0 && <Empty page="business"><LinkButton href="/business/edit/">+ વ્યવસાય ઉમેરો · List a business</LinkButton></Empty>}
          {items.length > 0 && shown.length === 0 && <p className="rounded-2xl border border-dashed border-gold-300 bg-white/70 p-6 text-center">{bi("આ પ્રમાણે કોઈ વ્યવસાય મળ્યો નહીં. ઓછા ફિલ્ટર અજમાવો. · No business matches. Try fewer filters.")}</p>}
          {grid(sure)}
          {likely.length > 0 && (
            <>
              <h2 className="font-serif font-semibold text-gold-700">{bi("મળતી જોડણી · Likely matches")}</h2>
              {grid(likely)}
            </>
          )}
        </>
      )}
      {alsoDo.length > 0 && (
        <Card>
          <h2 className="font-serif text-base font-semibold text-maroon-800">{bi("ડિરેક્ટરીમાં આ કામ કરતા લોકો · People in the directory who do this work")}</h2>
          <p className="mb-2 text-xs text-muted">{bi("તેમણે હજુ વ્યવસાય ઉમેર્યો ન હોય તો પણ અહીંથી મળી શકે. · You can reach them here even if they haven't listed a business yet.")}</p>
          <div className="flex flex-wrap gap-2">
            {alsoDo.sort((a, b) => b.n - a.n).map(({ o, n }) => (
              <Link key={o.code} href={`/search/?q=${encodeURIComponent(o.label_en)}`} className={chip(false)}>{bi(both(o))} ({n})</Link>
            ))}
          </div>
        </Card>
      )}
      {occ && f.occ && !people[f.occ] && items && !counts.occ[f.occ] && (
        <p className="text-center text-sm text-muted">{bi("આ કામ કરતું કોઈ હજુ યાદીમાં નથી. · No one is listed for this work yet.")}</p>
      )}
      <HowItWorks page="business" />
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <Directory />
    </Suspense>
  );
}
