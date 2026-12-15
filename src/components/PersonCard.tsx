import Link from "next/link";
import type { PersonResult } from "@/lib/search";
import { age, MARITAL, telLink, waLink } from "@/lib/format";

export default function PersonCard({ p }: { p: PersonResult }) {
  const h = p.households;
  const phones = h?.contact_points ?? [];
  return (
    <li className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-stone-200">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link href={`/person/${p.id}`} className="text-lg font-semibold text-orange-800 hover:underline">
            {p.full_name}
          </Link>
          <div className="text-sm text-stone-500">{p.full_name_en}</div>
        </div>
        <div className="text-right text-sm text-stone-600">
          {h?.residence ? `${h.residence.name_gu} · ${h.residence.name_en}` : ""}
        </div>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-stone-500">સંબંધ</dt>
          <dd>{[p.relation_to_head, age(p.birth_year)].filter(Boolean).join(" · ")}</dd>
        </div>
        <div>
          <dt className="text-stone-500">અભ્યાસ · Education</dt>
          <dd>{p.education ?? "-"}</dd>
        </div>
        <div>
          <dt className="text-stone-500">Status</dt>
          <dd>{p.marital_status ? MARITAL[p.marital_status] : "-"}</dd>
        </div>
        <div>
          <dt className="text-stone-500">વ્યવસાય (પરિવાર) · Work</dt>
          <dd>{h?.occupation_text ?? "-"}</dd>
        </div>
      </dl>
      {phones.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {phones.map((c) => (
            <span key={c.value} className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1">
              <a href={telLink(c.value)} className="font-semibold text-stone-800">
                📞 {c.value}
              </a>
              <a href={waLink(c.value)} target="_blank" rel="noreferrer" className="ml-1 text-green-700">
                WhatsApp
              </a>
            </span>
          ))}
        </div>
      )}
    </li>
  );
}
