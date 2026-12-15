"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, go, handleAuthError, type Household, type Person } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { age, education, MARITAL, PRECISION, WORK_TYPES } from "@/lib/format";
import { Phones, workLine } from "@/components/PersonCard";
import InviteButton from "@/components/InviteButton";
import { Alert, Badge, Button, Card, Heading, LinkButton, Monogram, Spinner } from "@/components/ui";

type Data = { person: Person; household: Household; family: Person[] };

function PersonView() {
  const { ok, member } = useRequireMember();
  const id = useSearchParams().get("id") ?? "";
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ok || !id) return;
    setD(null);
    api<Data>("/api/person", { query: { id } })
      .then(setD)
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok, id]);

  if (error) return <Alert>{error}</Alert>;
  if (!ok || !d) return <Spinner />;
  const { person: p, household: h } = d;
  const isAdmin = member?.role === "admin";
  const phones = [p.mobile, p.whatsapp].filter((x): x is string => !!x);

  async function remove() {
    if (!window.confirm(`Remove ${p.full_name} from the directory?`)) return;
    await api("/api/person/remove", { body: { person_id: p.id } }).catch((e) => setError(e.message));
    go("/");
  }

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <Monogram name={p.full_name} size={72} />
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-2xl font-bold text-maroon-800 sm:text-3xl">{p.full_name}</h1>
            <div className="text-muted">{p.full_name_en}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.relation_to_head && <Badge tone="stone">{p.relation_to_head}{p.relation_en ? ` · ${p.relation_en}` : ""}</Badge>}
              {p.is_deceased && <Badge tone="stone">સ્વર્ગસ્થ · Late</Badge>}
              {p.blood_group && <Badge tone="maroon">🩸 {p.blood_group}</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {p.can_edit && <LinkButton href={`/edit/?id=${p.id}`}>✎ વિગતો બદલો · Edit</LinkButton>}
            {isAdmin && <InviteButton personId={p.id} name={p.full_name} />}
          </div>
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <Heading>અંગત · Personal</Heading>
          <dl className="space-y-2 text-sm">
            <Item label="જન્મ · Born" value={[p.birth_date, !p.birth_date && p.birth_year ? String(p.birth_year) : "", age(p.birth_year)].filter(Boolean).join(" · ")} />
            <Item label="લગ્ન · Marital status" value={p.marital_status ? MARITAL[p.marital_status] ?? p.marital_status : null} />
            <Item label="પિતા / પતિ · Father / husband" value={p.father_or_husband} />
            <Item label="અભ્યાસ · Education" value={[education(p.education), p.education_detail].filter(Boolean).join(" · ")} />
            <Item label="વિશે · About" value={p.about} />
          </dl>
        </Card>
        <Card>
          <Heading>વ્યવસાય અને સંપર્ક · Work & contact</Heading>
          <dl className="space-y-2 text-sm">
            <Item label="કામ · Work" value={[p.occupation_type ? WORK_TYPES[p.occupation_type] : "", workLine(p)].filter(Boolean).join(" — ")} />
            {p.occupation_from_list && <p className="text-xs text-muted">From the printed family list (the family&apos;s work line).</p>}
            <Item label="વિગત · Business / job details" value={p.business_details} />
            <Item label="ક્યાં · Works at" value={p.work_place} />
            <Item label="ઇમેઇલ · Email" value={p.email} />
            <Item label="સરનામું · Own address" value={[p.address_text, p.city, p.country].filter(Boolean).join(", ")} />
          </dl>
          <Phones phones={phones} />
        </Card>
      </div>

      <Card>
        <Heading
          right={
            h.can_edit ? (
              <LinkButton kind="outline" href={`/edit/?household=${h.id}`}>
                + સભ્ય ઉમેરો · Add family member
              </LinkButton>
            ) : null
          }
        >
          પરિવાર · Family
        </Heading>
        <ul className="divide-y divide-gold-100">
          {d.family.map((f) => (
            <li key={f.id} className={`flex items-center gap-3 py-2.5 ${f.id === p.id ? "font-semibold" : ""}`}>
              <Monogram name={f.full_name} size={34} />
              <div className="min-w-0 flex-1">
                <Link href={`/person/?id=${f.id}`} className="text-maroon-800 hover:underline">
                  {f.full_name}
                </Link>
                <div className="text-xs text-muted">
                  {[f.relation_to_head, f.relation_en, age(f.birth_year), education(f.education), workLine(f)].filter(Boolean).join(" · ")}
                </div>
              </div>
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-3 border-t border-gold-100 pt-4 text-sm sm:grid-cols-2">
          <Item label="રહેણાંક · Home address" value={h.residence_text ?? h.residence?.name_gu} />
          <Item
            label="નકશા પર · On the map"
            value={h.location ? `${h.location.label ?? ""}${h.location.precision ? ` (${PRECISION[h.location.precision] ?? h.location.precision})` : ""}` : "not placed yet"}
          />
          <Item label="મૂળ વતન · Native village" value={h.native ? `${h.native.name_gu} · ${h.native.name_en}` : null} />
          <Item label="વ્યવસાય (છાપેલ) · Family work (as printed)" value={h.occupation_text} />
          <Item label="સાસરું / મોસાળ · In-laws" value={h.inlaws_text} />
          <Item label="સ્ત્રોત · Source" value={h.source} />
        </dl>
        <Phones phones={h.phones} />
      </Card>

      {isAdmin && (
        <div className="text-right">
          <Button kind="danger" onClick={remove}>
            Remove this person
          </Button>
        </div>
      )}
    </div>
  );
}

function Item({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-ink">{value || "—"}</dd>
    </div>
  );
}

export default function PersonPage() {
  return (
    <Suspense>
      <PersonView />
    </Suspense>
  );
}
