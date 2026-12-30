import Link from "next/link";
import type { Place } from "@/lib/api";
import { type Business, cityLabel, FEATURES, KINDS } from "@/lib/business";
import { showPhone, telLink, waLink } from "@/lib/format";
import { both, type Catalogue } from "@/lib/occupations";
import { bi, NameText } from "@/lib/lang";
import { OpenBadge } from "./BusinessDetails";
import { Badge } from "./ui";

/** Where a listing stands, for the family that runs it. */
export function StatusBadges({ b }: { b: Business }) {
  return (
    <>
      {b.status === "pending" && <Badge tone="gold">એડમિન તપાસે છે · Waiting for an admin</Badge>}
      {b.status === "rejected" && <Badge tone="maroon">સુધારો જરૂરી · Needs changes</Badge>}
      {b.has_draft && <Badge tone="gold">ફેરફાર તપાસમાં · Changes waiting for an admin</Badge>}
      {b.draft_note && <Badge tone="maroon">ફેરફાર મંજૂર નથી · Changes not approved</Badge>}
      {b.paused && <Badge tone="stone">હાલ બંધ, બીજાને દેખાતું નથી · Paused, hidden from others</Badge>}
    </>
  );
}

export default function BusinessCard({ b, cat, places }: { b: Business; cat: Catalogue | null; places: Place[] }) {
  const href = `/business/view/?id=${encodeURIComponent(b.id)}`;
  const occ = (b.occupations ?? []).map((c) => cat?.items.find((o) => o.code === c)).filter((o) => !!o);
  const wa = b.whatsapp || b.contact;
  const btn = "rounded-md border border-gold-300 bg-white px-3 py-1.5 hover:bg-gold-100";
  return (
    <li className="flex flex-col rounded-2xl border border-gold-300/60 bg-paper p-4 shadow-sm transition hover:shadow-md">
      <div className="flex gap-3">
        <Link href={href} className="shrink-0" tabIndex={-1} aria-hidden>
          {b.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`data:image/jpeg;base64,${b.thumb}`} alt="" className="h-20 w-20 rounded-xl object-cover" />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-xl bg-gold-100 text-3xl">🏪</span>
          )}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={href} className="font-serif text-lg font-semibold leading-snug text-maroon-800 hover:underline">
            <NameText gu={b.title} en={b.title_en || undefined} />
          </Link>
          {(b.tagline || b.trade) && <p className="text-sm">{b.tagline || b.trade}</p>}
          <p className="text-xs text-muted">
            {b.city && <>📍 {b.area ? `${b.area}, ` : ""}{bi(cityLabel(b.city, places))}</>}
            {b.recommends > 0 && <span className="ml-2 font-semibold text-gold-700">👍 {b.recommends}</span>}
          </p>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <StatusBadges b={b} />
        {occ.length ? occ.slice(0, 3).map((o) => <Badge key={o.code} tone="maroon">{both(o)}</Badge>) : <Badge>{KINDS[b.sub] ?? b.sub}</Badge>}
        <OpenBadge b={b} />
        {b.features?.includes("hiring") && <Badge tone="green">{FEATURES.hiring}</Badge>}
        {(b.member_offer || b.features?.includes("member_discount")) && <Badge>🎁 {bi(FEATURES.member_discount)}</Badge>}
      </div>
      <div className="mt-auto flex flex-wrap gap-2 pt-3 text-sm">
        {b.contact && <a className={btn} href={telLink(b.contact)}>📞 {showPhone(b.contact)}</a>}
        {wa && <a className={btn} href={waLink(wa)} target="_blank" rel="noreferrer noopener">WhatsApp</a>}
        <Link className={`${btn} ml-auto font-semibold text-maroon-700`} href={href}>{bi("વધુ જુઓ · See more")}</Link>
      </div>
    </li>
  );
}
