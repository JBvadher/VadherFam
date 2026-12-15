import Link from "next/link";
import { notFound } from "next/navigation";
import { audit, requireMember } from "@/lib/auth";
import { age, MARITAL, telLink, waLink } from "@/lib/format";

type Row = {
  id: string;
  full_name: string;
  full_name_en: string | null;
  relation_to_head: string | null;
  relation_en: string | null;
  birth_text: string | null;
  birth_year: number | null;
  education: string | null;
  marital_status: string | null;
  member_no: number | null;
};

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireMember();
  const { data: person } = await supabase
    .from("people")
    .select(
      "*, households(id, source, occupation_text, residence_text, inlaws_text, note, residence:places!households_residence_place_id_fkey(name_gu, name_en), native:places!households_native_place_id_fkey(name_gu, name_en), contact_points(value))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!person) notFound();
  await audit("view_person", id);

  const h = person.households;
  const { data: family } = await supabase
    .from("people")
    .select("id, full_name, full_name_en, relation_to_head, relation_en, birth_text, birth_year, education, marital_status, member_no")
    .eq("household_id", person.household_id)
    .order("member_no");

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold">{person.full_name}</h1>
        <p className="text-stone-500">{person.full_name_en}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <Item label="સંબંધ (પરિવારના વડા સાથે) · Relation to head" value={[person.relation_to_head, person.relation_en].filter(Boolean).join(" · ")} />
          <Item label="જન્મ તારીખ · Born" value={[person.birth_text, age(person.birth_year)].filter(Boolean).join(" · ")} />
          <Item label="અભ્યાસ · Education" value={person.education} />
          <Item label="લગ્ન · Marital status" value={person.marital_status ? MARITAL[person.marital_status] : null} />
          <Item label="મૂળ વતન · Native village" value={h?.native ? `${h.native.name_gu} · ${h.native.name_en}` : null} />
          <Item label="રહેણાંક · Lives at" value={h?.residence_text ?? (h?.residence ? h.residence.name_gu : null)} />
        </dl>
      </section>

      <section className="rounded-xl bg-white p-6 shadow">
        <h2 className="text-lg font-semibold">પરિવાર · Household</h2>
        <ul className="mt-3 divide-y">
          {(family as Row[] | null)?.map((m) => (
            <li key={m.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
              <Link href={`/person/${m.id}`} className={m.id === id ? "font-bold" : "text-orange-800 hover:underline"}>
                {m.full_name}
                <span className="ml-2 text-xs text-stone-500">{m.full_name_en}</span>
              </Link>
              <span className="text-sm text-stone-600">
                {[m.relation_to_head, age(m.birth_year), m.education ? `Std/Deg: ${m.education}` : null, m.marital_status ? MARITAL[m.marital_status] : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <Item label="વ્યવસાય · Work (as printed for the household)" value={h?.occupation_text} />
          <Item label="સસરા પક્ષ · In-laws (as printed)" value={h?.inlaws_text} />
          {h?.note && <Item label="નોંધ · Note" value={h.note} />}
          <Item label="Source" value={h?.source} />
        </dl>
        {h?.contact_points?.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {h.contact_points.map((c: { value: string }) => (
              <span key={c.value} className="inline-flex items-center gap-2 rounded-full bg-stone-100 px-3 py-1 text-sm">
                <a href={telLink(c.value)} className="font-semibold">
                  📞 {c.value}
                </a>
                <a href={waLink(c.value)} target="_blank" rel="noreferrer" className="text-green-700">
                  WhatsApp
                </a>
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Item({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-stone-500">{label}</dt>
      <dd className="whitespace-pre-line">{value || "-"}</dd>
    </div>
  );
}
