import Link from "next/link";
import type { Person } from "@/lib/api";
import { age, education, MARITAL, showPhone, telLink, waLink, WORK_TYPES } from "@/lib/format";
import { Badge, Monogram } from "./ui";
import { NameText, T } from "@/lib/lang";

export function workLine(p: Person) {
  return [p.occupation, p.business_name].filter(Boolean).join(" · ") || (p.occupation_type ? WORK_TYPES[p.occupation_type]?.split(" · ")[1] : "");
}

export default function PersonCard({ p }: { p: Person }) {
  const h = p.household;
  // each person's own number; the printed family numbers only on the head of the family
  const own = [p.mobile, p.whatsapp].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  const phones = own.length ? own : Number(p.member_no) === 1 ? h?.phones ?? [] : [];
  const work = workLine(p);
  return (
    <li className="rounded-xl border border-gold-300/60 bg-paper p-4 shadow-sm transition hover:shadow-md">
      <div className="flex items-start gap-3">
        <Monogram name={p.full_name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <Link href={`/person/?id=${encodeURIComponent(p.id)}`} className="font-serif text-lg font-semibold text-maroon-800 hover:underline">
              {p.no ? <span className="mr-1 text-sm font-normal text-gold-700">#{p.no}</span> : null}
              <NameText gu={p.full_name} en={p.full_name_en} />
            </Link>
            {h?.residence && (
              <span className="text-xs text-muted">
                📍 <T gu={h.residence.name_gu} en={h.residence.name_en} />
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.relation_to_head && (
              <Badge tone="stone">
                <T gu={p.relation_to_head} en={p.relation_en} />
              </Badge>
            )}
            {p.birth_year ? <Badge tone="stone">{age(p.birth_year)}</Badge> : null}
            {p.marital_status && <Badge tone="stone">{MARITAL[p.marital_status] ?? p.marital_status}</Badge>}
            {p.education && <Badge tone="gold">🎓 {education(p.education)}</Badge>}
            {p.occupation_labels?.map((l) => <Badge key={l} tone="maroon">{l}</Badge>)}
            {work && <Badge tone="maroon">💼 {work}</Badge>}
            {p.matched_by === "studies" && <Badge tone="green">અભ્યાસ પ્રમાણે · Matched by studies</Badge>}
          </div>
          <Phones phones={phones} />
        </div>
      </div>
    </li>
  );
}

export function Phones({ phones }: { phones: string[] }) {
  if (!phones.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2 text-sm">
      {phones.map((v) => (
        <span key={v} className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1">
          <a href={telLink(v)} className="font-semibold text-ink">
            📞 {showPhone(v)}
          </a>
          <a href={waLink(v)} target="_blank" rel="noreferrer noopener" className="text-green-700">
            WhatsApp
          </a>
        </span>
      ))}
    </div>
  );
}
