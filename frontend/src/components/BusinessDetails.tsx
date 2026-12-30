"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type Place } from "@/lib/api";
import { type Business, cityLabel, DAYS, FEATURES, hoursText, isOpenNow, KINDS, PAYMENTS } from "@/lib/business";
import { showPhone, telLink, waLink } from "@/lib/format";
import { both, useOccupations } from "@/lib/occupations";
import { bi, NameText } from "@/lib/lang";
import { Badge } from "./ui";

export function BizPhoto({ listing, photo, className = "" }: { listing: string; photo: string; className?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let on = true;
    api<{ data: string }>("/api/business/photo", { query: { id: listing, photo } }).then((r) => on && setSrc(`data:image/jpeg;base64,${r.data}`)).catch(() => {});
    return () => {
      on = false;
    };
  }, [listing, photo]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className={className} /> : <div className={`animate-pulse bg-gold-100 ${className}`} />;
}

export function OpenBadge({ b }: { b: Business }) {
  const open = isOpenNow(b);
  if (open === null) return null;
  return open ? <Badge tone="green">{b.open_24x7 ? "24 કલાક ખુલ્લું · Open 24 hours" : "અત્યારે ખુલ્લું · Open now"}</Badge> : <Badge tone="stone">અત્યારે બંધ · Closed now</Badge>;
}

const linkCls = "inline-flex items-center gap-1 rounded-lg border border-gold-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-gold-100";

/** Every way to reach a business, as buttons. */
export function ReachButtons({ b }: { b: Business }) {
  const wa = b.whatsapp || b.contact;
  const map = b.map_link || (b.address || b.area ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([b.title, b.address || b.area, b.city, b.pincode].filter(Boolean).join(", "))}` : "");
  const ext = { target: "_blank", rel: "noreferrer noopener", className: linkCls };
  return (
    <div className="flex flex-wrap gap-2">
      {b.contact && <a className={linkCls} href={telLink(b.contact)}>📞 {showPhone(b.contact)}</a>}
      {b.contact2 && <a className={linkCls} href={telLink(b.contact2)}>📞 {showPhone(b.contact2)}</a>}
      {wa && <a {...ext} href={waLink(wa, `જય માતાજી 🙏 "${b.title}" વિશે પૂછવું હતું. (રાજપૂત નાડોદા પરિવાર વેબસાઇટ)`)}>💬 WhatsApp</a>}
      {map && <a {...ext} href={map}>📍 {bi("રસ્તો જુઓ · Directions")}</a>}
      {b.email && <a className={linkCls} href={`mailto:${b.email}`}>✉️ {b.email}</a>}
      {b.link && <a {...ext} href={b.link}>🔗 {bi("વેબસાઇટ · Website")}</a>}
      {b.instagram && <a {...ext} href={b.instagram}>Instagram</a>}
      {b.facebook && <a {...ext} href={b.facebook}>Facebook</a>}
      {b.youtube && <a {...ext} href={b.youtube}>YouTube</a>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="w-44 shrink-0 text-xs font-semibold text-gold-700 sm:pt-0.5">{bi(label)}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** The whole listing. Used on its own page and when an admin checks it. */
export default function BusinessDetails({ b, places = [] }: { b: Business; places?: Place[] }) {
  const cat = useOccupations();
  const [big, setBig] = useState<string | null>(null);
  const occ = (b.occupations ?? []).map((c) => cat?.items.find((o) => o.code === c)).filter((o) => !!o);
  const days = b.days ?? [];
  const hours = hoursText(b);
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap gap-1.5">
        <Badge>{KINDS[b.sub] ?? b.sub}</Badge>
        {occ.map((o) => <Badge key={o.code} tone="maroon">{both(o)}</Badge>)}
        <OpenBadge b={b} />
      </div>
      {b.member_offer && (
        <p className="rounded-lg border border-gold-300 bg-gold-100 p-3 font-semibold text-gold-700">🎁 {bi("સમાજના સભ્યો માટે · For community members")}: {b.member_offer}</p>
      )}
      {b.body && <p className="whitespace-pre-wrap text-base">{b.body}</p>}
      <ReachButtons b={b} />
      {!!b.photos?.length && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {b.photos.map((p) => (
            <button key={p} type="button" onClick={() => setBig(p)} aria-label="ફોટો મોટો જુઓ · See larger photo">
              <BizPhoto listing={b.id} photo={p} className="aspect-[4/3] w-full rounded-lg object-cover" />
            </button>
          ))}
        </div>
      )}
      {!!b.offers?.length && (
        <div>
          <h3 className="mb-1 font-serif text-base font-semibold text-maroon-800">{bi("શું મળે છે · What they offer")}</h3>
          <ul className="divide-y divide-gold-100 rounded-lg border border-gold-300/60 bg-white">
            {b.offers.map((o, i) => (
              <li key={i} className="flex justify-between gap-3 px-3 py-2">
                <span>{o.name}</span>
                {o.price && <span className="shrink-0 font-semibold text-maroon-800">{o.price}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <dl className="space-y-2">
        {b.trade && <Row label="ખાસિયત · Speciality">{b.trade}</Row>}
        {(b.address || b.area || b.city) && <Row label="સરનામું · Address">{[b.address, b.area].filter(Boolean).join(", ")}{(b.address || b.area) && b.city ? ", " : ""}{bi(cityLabel(b.city ?? "", places))} {b.pincode}</Row>}
        {b.service_area && <Row label="ક્યાં સેવા આપે છે · Works in">{b.service_area}</Row>}
        {(hours || days.length > 0 || b.open_24x7 || b.by_appointment || b.hours_note) && (
          <Row label="સમય · Hours">
            {days.length > 0 && (
              <span className="mr-2 inline-flex flex-wrap gap-1">
                {DAYS.map(([d, l]) => <span key={d} className={`rounded px-1.5 text-xs ${days.includes(d) ? "bg-green-50 font-semibold text-green-800" : "text-stone-400 line-through"}`}>{bi(l)}</span>)}
              </span>
            )}
            {b.open_24x7 ? bi("24 કલાક · 24 hours") : hours} {b.by_appointment && <Badge tone="stone">સમય લઈને આવવું · By appointment</Badge>} {b.hours_note}
          </Row>
        )}
        {!!b.features?.length && <Row label="સગવડ · Good to know"><span className="flex flex-wrap gap-1.5">{b.features.map((f) => <Badge key={f} tone="stone">{FEATURES[f] ?? f}</Badge>)}</span></Row>}
        {!!b.payments?.length && <Row label="ચુકવણી · Payment"><span className="flex flex-wrap gap-1.5">{b.payments.map((f) => <Badge key={f} tone="stone">{PAYMENTS[f] ?? f}</Badge>)}</span></Row>}
        {b.hiring_note && <Row label="ભરતી · Hiring">{b.hiring_note}</Row>}
        {b.year ? <Row label="શરૂઆત · Since">{String(b.year)}</Row> : null}
        {b.contact_name && <Row label="કોને પૂછવું · Ask for">{b.contact_name}</Row>}
        {b.owners.length > 0 && (
          <Row label="કોણ ચલાવે છે · Run by">
            <span className="flex flex-wrap gap-x-3">
              {b.owners.map((o) => <Link key={o.id} className="font-semibold text-maroon-800 underline" href={`/person/?id=${encodeURIComponent(o.id)}`}><NameText gu={o.name} en={o.name_en} /></Link>)}
            </span>
          </Row>
        )}
      </dl>
      {big && (
        <button type="button" onClick={() => setBig(null)} className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/80 p-4" aria-label="બંધ કરો · Close">
          <BizPhoto listing={b.id} photo={big} className="max-h-full min-h-40 min-w-40 max-w-full rounded-lg object-contain" />
        </button>
      )}
    </div>
  );
}
