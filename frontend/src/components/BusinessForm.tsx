"use client";

import { useMemo, useRef, useState } from "react";
import { api, type Place } from "@/lib/api";
import { type BizContent, DAYS, FEATURES, KINDS, PAYMENTS, shrinkPhoto } from "@/lib/business";
import { bi, NameText } from "@/lib/lang";
import { BizPhoto } from "./BusinessDetails";
import OccupationPicker from "./OccupationPicker";
import SearchSelect from "./SearchSelect";
import { Alert, Button, Card, Field, Heading, inputCls } from "./ui";

type Person = { id: string; name: string; name_en?: string };
const MAX_PHOTOS = 6;

function Chips({ options, value, onChange }: { options: [string, string][]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([k, l]) => {
        const on = value.includes(k);
        return (
          <button key={k} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== k) : [...value, k])}
            className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-maroon-700 bg-maroon-700 font-semibold text-white" : "border-stone-300 bg-white hover:bg-gold-100"}`}>
            {on ? "✓ " : ""}{bi(l)}
          </button>
        );
      })}
    </div>
  );
}

function Label({ children }: { children: string }) {
  return <span className="mb-1 block text-sm font-semibold text-ink">{bi(children)}</span>;
}

/** What still makes a listing easier to find and trust. Nothing here is required. */
const HELPFUL: [string, (v: BizContent) => boolean][] = [
  ["કામનો પ્રકાર · Kind of work", (v) => v.occupations.length > 0],
  ["શહેર · City", (v) => !!v.city],
  ["વિગત · Description", (v) => v.body.length > 30],
  ["વસ્તુ કે સેવાની યાદી · List of products or services", (v) => v.offers.some((o) => o.name.trim())],
  ["સમય · Opening hours", (v) => v.open_24x7 || v.by_appointment || (!!v.open && !!v.close)],
  ["ફોટો · Photos", (v) => v.photos.length > 0],
  ["સંપર્ક નંબર · Phone number", (v) => !!v.contact],
];

export default function BusinessForm({ id, initial, family, owners: firstOwners, places, onDone }: {
  id?: string; initial: BizContent; family: Person[]; owners: string[]; places: Place[]; onDone: (id: string, status: string) => void;
}) {
  const [v, setV] = useState(initial);
  const [owners, setOwners] = useState(firstOwners);
  const [local, setLocal] = useState<Record<string, string>>({}); // photos added just now, shown from the phone itself
  const [adding, setAdding] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const put = (patch: Partial<BizContent>) => setV((s) => ({ ...s, ...patch }));
  const cities = useMemo(() => places.map((p) => ({ value: p.name_en, label: `${p.name_gu} · ${p.name_en}` })), [places]);
  const missing = HELPFUL.filter(([, has]) => !has(v));
  const done = HELPFUL.length - missing.length;

  const text = (k: keyof BizContent, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={label} hint={hint}>
      <input className={inputCls} value={String(v[k] ?? "")} onChange={(e) => put({ [k]: e.target.value })} {...props} />
    </Field>
  );
  const area = (k: "body" | "member_offer" | "hiring_note", label: string, rows: number, max: number, placeholder: string) => (
    <Field label={label}>
      <textarea className={inputCls} rows={rows} maxLength={max} placeholder={placeholder} value={v[k]} onChange={(e) => put({ [k]: e.target.value })} />
    </Field>
  );
  const offer = (i: number, patch: Partial<BizContent["offers"][0]>) => put({ offers: v.offers.map((o, j) => (j === i ? { ...o, ...patch } : o)) });

  async function addPhotos(list: FileList | null) {
    const files = [...(list ?? [])].slice(0, MAX_PHOTOS - v.photos.length);
    if (file.current) file.current.value = "";
    setErr("");
    setAdding(files.length);
    for (const f of files) {
      try {
        const small = await shrinkPhoto(f);
        const r = await api<{ id: string }>("/api/business/photo", { body: small });
        setLocal((s) => ({ ...s, [r.id]: `data:image/jpeg;base64,${small.data}` }));
        setV((s) => ({ ...s, photos: [...s.photos, r.id] }));
      } catch (e) {
        setErr(e instanceof Error && e.name === "ApiError" ? e.message : "આ ફોટો ઉમેરી શકાયો નહીં. બીજો અજમાવો. · That photo could not be used. Please try another one.");
      }
      setAdding((n) => n - 1);
    }
    setAdding(0);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    // "instagram.com/name" is how people write it; the https:// is ours to add
    const https = (s: string) => (s.trim() && !/^[a-z]+:/i.test(s.trim()) ? `https://${s.trim()}` : s.trim().replace(/^http:\/\//i, "https://"));
    const insta = v.instagram.trim().startsWith("@") ? `https://www.instagram.com/${v.instagram.trim().slice(1)}` : https(v.instagram);
    const body = { ...v, id, owner_pids: owners, link: https(v.link), map_link: https(v.map_link), instagram: insta, facebook: https(v.facebook), youtube: https(v.youtube) };
    try {
      const r = await api<{ id: string; status: string }>("/api/business/save", { body });
      onDone(r.id, r.status);
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Card>
        <Heading>વ્યવસાય · The business</Heading>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("title", "વ્યવસાયનું નામ * · Business name *", { required: true, maxLength: 140 })}
          {text("title_en", "નામ અંગ્રેજીમાં · Name in English", { maxLength: 140 }, "બંને ભાષામાં શોધવાથી મળે. · So it is found in both languages.")}
          <div className="sm:col-span-2">
            <Label>કયું કામ? એકથી વધુ પસંદ કરી શકો · What work is it? You can choose more than one</Label>
            <OccupationPicker value={v.occupations} onChange={(occupations) => put({ occupations })} />
          </div>
          <div>
            <Label>પ્રકાર · Type</Label>
            <SearchSelect options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} value={v.sub} onChange={(sub) => put({ sub: sub || "other" })} placeholder="પ્રકાર પસંદ કરો · Choose a type" />
          </div>
          {text("year", "કયા વર્ષથી? · Since which year?", { inputMode: "numeric", maxLength: 4, placeholder: "2012" })}
          <div className="sm:col-span-2">{text("tagline", "એક લીટીમાં ઓળખ · In one line", { maxLength: 160, placeholder: "દા.ત. 20 વર્ષથી ભરોસાપાત્ર બોરવેલ કામ · e.g. Trusted borewell work for 20 years" })}</div>
          <div className="sm:col-span-2">{area("body", "વિગત · About the business", 4, 3000, "શું કરો છો, અનુભવ, ખાસિયત · What you do, your experience, what makes you good")}</div>
        </div>
      </Card>

      {family.length > 0 && (
        <Card>
          <Heading>કોણ ચલાવે છે? · Who runs it?</Heading>
          <p className="mb-2 text-sm text-muted">{bi("પસંદ કરેલા દરેકની પ્રોફાઇલ પર આ વ્યવસાય દેખાશે. · The business shows on the profile of everyone you choose.")}</p>
          <div className="flex flex-wrap gap-2">
            {family.map((p) => {
              const on = owners.includes(p.id);
              return (
                <button key={p.id} type="button" aria-pressed={on} disabled={!on && owners.length >= 6} onClick={() => setOwners(on ? owners.filter((x) => x !== p.id) : [...owners, p.id])}
                  className={`rounded-full border px-3 py-1.5 text-sm disabled:opacity-50 ${on ? "border-maroon-700 bg-maroon-700 font-semibold text-white" : "border-stone-300 bg-white hover:bg-gold-100"}`}>
                  {on ? "✓ " : ""}<NameText gu={p.name} en={p.name_en} />
                </button>
              );
            })}
          </div>
        </Card>
      )}

      <Card>
        <Heading>શું મળે છે? · What do you offer?</Heading>
        <div className="space-y-2">
          {v.offers.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input className={inputCls} value={o.name} maxLength={100} onChange={(e) => offer(i, { name: e.target.value })} placeholder="વસ્તુ કે સેવા · Product or service" aria-label="વસ્તુ કે સેવા · Product or service" />
              <input className={`${inputCls} max-w-32`} value={o.price} maxLength={40} onChange={(e) => offer(i, { price: e.target.value })} placeholder="ભાવ · Price" aria-label="ભાવ · Price" />
              <button type="button" className="px-2 text-muted" onClick={() => put({ offers: v.offers.filter((_, j) => j !== i) })} aria-label="કાઢો · Remove">✕</button>
            </div>
          ))}
          {v.offers.length < 30 && <Button type="button" kind="outline" onClick={() => put({ offers: [...v.offers, { name: "", price: "" }] })}>+ વસ્તુ / સેવા ઉમેરો · Add a product or service</Button>}
          <p className="text-xs text-muted">{bi("ભાવ લખવો જરૂરી નથી. · The price is optional.")}</p>
        </div>
        <div className="mt-4 space-y-4">
          <div><Label>સગવડ · What applies to you</Label><Chips options={Object.entries(FEATURES)} value={v.features} onChange={(features) => put({ features })} /></div>
          <div><Label>ચુકવણી · Payment</Label><Chips options={Object.entries(PAYMENTS)} value={v.payments} onChange={(payments) => put({ payments })} /></div>
          {v.features.includes("member_discount") && area("member_offer", "સમાજ માટે શું ખાસ? · What is special for community members?", 2, 300, "દા.ત. 5% ઓછા ભાવે · e.g. 5% off")}
          {(v.features.includes("hiring") || v.features.includes("trainees")) && area("hiring_note", "કેવા માણસ જોઈએ? · Who are you looking for?", 2, 300, "દા.ત. ડ્રાઈવર, હેલ્પર · e.g. a driver, a helper")}
          {text("trade", "ખાસિયત કે બ્રાન્ડ · Speciality or brands", { maxLength: 160 })}
        </div>
      </Card>

      <Card>
        <Heading>ફોટો · Photos</Heading>
        <p className="mb-2 text-sm text-muted">{bi("દુકાન, કામ કે વસ્તુના 6 સુધી ફોટો. પહેલો ફોટો યાદીમાં દેખાય છે. · Up to 6 photos of the shop, your work or products. The first one shows in the list.")}</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {v.photos.map((p, i) => (
            <div key={p} className="relative">
              {local[p] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={local[p]} alt="" className="aspect-square w-full rounded-lg object-cover" />
              ) : (
                <BizPhoto listing={id ?? ""} photo={p} className="aspect-square w-full rounded-lg object-cover" />
              )}
              <button type="button" onClick={() => put({ photos: v.photos.filter((x) => x !== p) })} className="absolute right-1 top-1 h-7 w-7 rounded-full bg-black/60 text-sm text-white" aria-label="ફોટો કાઢો · Remove photo">✕</button>
              {i > 0 && (
                <button type="button" onClick={() => put({ photos: [p, ...v.photos.filter((x) => x !== p)] })} className="absolute inset-x-1 bottom-1 rounded bg-black/60 text-xs text-white">{bi("પહેલો કરો · Make first")}</button>
              )}
            </div>
          ))}
          {v.photos.length < MAX_PHOTOS && (
            <button type="button" disabled={adding > 0} onClick={() => file.current?.click()} className="flex aspect-square items-center justify-center rounded-lg border-2 border-dashed border-gold-300 p-1 text-center text-sm text-maroon-700 hover:bg-gold-100">
              {adding > 0 ? "…" : bi("+ ફોટો · + Photo")}
            </button>
          )}
        </div>
        <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => addPhotos(e.target.files)} />
      </Card>

      <Card>
        <Heading>સંપર્ક · Contact</Heading>
        <p className="mb-3 text-sm text-muted">{bi("ફોન, WhatsApp, ઇમેઇલ કે વેબસાઇટમાંથી એક જરૂરી છે. બધા સભ્યોને દેખાશે. · One of phone, WhatsApp, email or website is needed. All members will see it.")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("contact", "ફોન · Phone", { inputMode: "tel", placeholder: "98xxx xxxxx" })}
          {text("whatsapp", "WhatsApp (અલગ હોય તો) · WhatsApp (if different)", { inputMode: "tel" })}
          {text("contact2", "બીજો ફોન · Second phone", { inputMode: "tel" })}
          {text("contact_name", "કોને પૂછવું? · Whom to ask for?", { maxLength: 80 })}
          {text("email", "ઇમેઇલ · Email", { type: "email" })}
          {text("link", "વેબસાઇટ · Website", { placeholder: "www.example.com" })}
          {text("instagram", "Instagram", { placeholder: "@name" })}
          {text("facebook", "Facebook", { placeholder: "facebook.com/name" })}
          {text("youtube", "YouTube", { placeholder: "youtube.com/@name" })}
        </div>
      </Card>

      <Card>
        <Heading>ક્યાં અને ક્યારે? · Where and when?</Heading>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>શહેર / ગામ · City or village</Label>
            <SearchSelect allowCustom options={cities} value={v.city} onChange={(city) => put({ city })} placeholder="શહેર કે ગામ શોધો · Search city or village" />
          </div>
          {text("area", "વિસ્તાર · Area", { maxLength: 120 })}
          <div className="sm:col-span-2">{text("address", "સરનામું · Address", { maxLength: 300 })}</div>
          {text("pincode", "પિન કોડ · PIN code", { inputMode: "numeric", maxLength: 10 })}
          {text("map_link", "Google Maps લિંક · Google Maps link", { placeholder: "https://maps.app.goo.gl/…" }, "Google Maps માં Share દબાવી લિંક અહીં મૂકો. · In Google Maps press Share and paste the link here.")}
          <div className="sm:col-span-2">{text("service_area", "ક્યાં ક્યાં સેવા આપો છો? · Which areas do you serve?", { maxLength: 200, placeholder: "દા.ત. આખું સૌરાષ્ટ્ર · e.g. all of Saurashtra" })}</div>
        </div>
        <div className="mt-4 space-y-3">
          <Label>કયા દિવસે ખુલ્લું? · Open on</Label>
          <Chips options={DAYS} value={v.days} onChange={(days) => put({ days })} />
          <button type="button" className="text-sm text-maroon-700 underline" onClick={() => put({ days: DAYS.map(([d]) => d) })}>{bi("બધા દિવસ · Every day")}</button>
          <div className="flex flex-wrap items-end gap-3">
            {!v.open_24x7 && (
              <>
                {text("open", "ખૂલે · Opens", { type: "time" })}
                {text("close", "બંધ થાય · Closes", { type: "time" })}
              </>
            )}
            <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" checked={v.open_24x7} onChange={(e) => put({ open_24x7: e.target.checked })} /> {bi("24 કલાક · Open 24 hours")}</label>
            <label className="flex items-center gap-2 pb-2.5 text-sm"><input type="checkbox" checked={v.by_appointment} onChange={(e) => put({ by_appointment: e.target.checked })} /> {bi("સમય લઈને આવવું · By appointment")}</label>
          </div>
          {text("hours_note", "સમય વિશે નોંધ · Note about timings", { maxLength: 160, placeholder: "દા.ત. બપોરે 1 થી 3 બંધ · e.g. closed 1 to 3 pm" })}
        </div>
      </Card>

      <Card className="sticky bottom-2 z-10">
        {err && <div className="mb-3"><Alert>{bi(err)}</Alert></div>}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={busy || adding > 0}>{busy ? "…" : id ? "સાચવો · Save" : "મોકલો · Send"}</Button>
          <div className="min-w-0 flex-1 text-xs text-muted">
            <div className="mb-1 h-2 overflow-hidden rounded-full bg-stone-200"><div className="h-full bg-green-700" style={{ width: `${(done / HELPFUL.length) * 100}%` }} /></div>
            {missing.length ? <>{bi("ઉમેરશો તો વધુ લોકો ભરોસો કરશે · Adding this helps people trust it")}: {bi(missing[0][0])}</> : bi("સરસ! બધી વિગતો છે. · Great, everything is filled in.")}
          </div>
        </div>
      </Card>
    </form>
  );
}
