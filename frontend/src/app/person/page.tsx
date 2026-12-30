"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, go, handleAuthError, isAdmin, type Household, type Person } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { age, education, MARITAL, PRECISION, WORK_TYPES } from "@/lib/format";
import { Phones, workLine } from "@/components/PersonCard";
import InviteButton from "@/components/InviteButton";
import { Alert, Badge, Button, Card, Heading, LinkButton, Monogram, Spinner } from "@/components/ui";
import { bi, NameText, T } from "@/lib/lang";
import SendToAdmin from "@/components/SendToAdmin";
import Businesses from "@/components/Businesses";

type Likes = { count: number; mine: boolean };
type Data = { person: Person; household: Household; family: Person[]; likes?: Likes };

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
  const admin = isAdmin(member);
  const phones = [p.mobile, p.whatsapp].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);

  async function like() {
    const r = await api<Likes>("/api/person/like", { body: { person_id: p.id } }).catch((e) => setError(e.message));
    if (r && d) setD({ ...d, likes: r });
  }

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
            <h1 className="font-serif text-2xl font-bold text-maroon-800 sm:text-3xl">
              {p.no ? <span className="mr-2 text-lg font-normal text-gold-700">#{p.no}</span> : null}
              <NameText gu={p.full_name} en={p.full_name_en} />
            </h1>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.relation_to_head && (
                <Badge tone="stone">
                  <T gu={p.relation_to_head} en={p.relation_en} />
                </Badge>
              )}
              {p.is_deceased && <Badge tone="stone">સ્વર્ગસ્થ · Late</Badge>}
              {p.blood_group && <Badge tone="maroon">🩸 {p.blood_group}</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {p.can_edit && <LinkButton href={`/edit/?id=${p.id}`}>✎ વિગતો બદલો · Edit</LinkButton>}
            {member?.person_id === p.id && (
              <LinkButton href="/me/" kind="outline">
                ⚙ ખાતું અને પાસવર્ડ · Account and password
              </LinkButton>
            )}
            {member?.person_id === p.id && !admin && (
              <LinkButton href="/me/#admin" kind="ghost">
                🛡 એડમિન બનવા વિનંતી · Ask to become an admin
              </LinkButton>
            )}
            {admin && <InviteButton personId={p.id} name={p.full_name} />}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gold-100 pt-3 text-sm">
          <button
            onClick={like}
            className={`rounded-full border px-3 py-1 ${d.likes?.mine ? "border-maroon-700 bg-maroon-50 font-semibold text-maroon-800" : "border-stone-300 text-muted hover:bg-stone-50"}`}
            title="A thumbs-up for this person: helpful, good work for the community"
          >
            👍 {d.likes?.count ?? 0}
          </button>
          <SendToAdmin kind="report" personId={p.id} label={bi("જાણ કરો · Report")} />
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
            <Item label={p.gender === "F" ? "પિયર / મોસાળ · Parents' family / mother's side" : "સાસરું / મોસાળ · In-laws / mother's side"} value={p.inlaws_text} />
            <Item label="વિશે · About" value={p.about} />
          </dl>
        </Card>
        <Card>
          <Heading>વ્યવસાય અને સંપર્ક · Work & contact</Heading>
          <dl className="space-y-2 text-sm">
            <Item label="કામ · Work" value={[p.occupation_type ? WORK_TYPES[p.occupation_type] : "", workLine(p)].filter(Boolean).join(" — ")} />
            {!!p.occupation_labels?.length && (
              <div className="flex flex-wrap gap-1.5">{p.occupation_labels.map((l) => <Badge key={l} tone="maroon">{l}</Badge>)}</div>
            )}
            {p.occupation_from_list && <p className="text-xs text-muted">From the printed family list.</p>}
            <Item label="વિગત · Business / job details" value={p.business_details} />
            <Item label="ક્યાં · Works at" value={p.work_place} />
            <Item label="ઇમેઇલ · Email" value={p.email} />
            <Item label="સરનામું · Own address" value={[p.address_text, p.city, p.country].filter(Boolean).join(", ")} />
          </dl>
          <Phones phones={phones} />
        </Card>
      </div>

      <Businesses personId={p.id} canEdit={!!p.can_edit} />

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
                  <NameText gu={f.full_name} en={f.full_name_en} />
                </Link>
                <div className="text-xs text-muted">
                  {f.relation_to_head && <T gu={f.relation_to_head} en={f.relation_en} />}
                  {[age(f.birth_year), education(f.education), workLine(f)].filter(Boolean).map((x) => ` · ${x}`)}
                </div>
              </div>
              {(f.mobile || f.whatsapp) && <span className="hidden text-xs text-ink sm:inline">📞 {f.mobile || f.whatsapp}</span>}
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-3 border-t border-gold-100 pt-4 text-sm sm:grid-cols-2">
          <Item label="શહેર / ગામ · City or village" value={h.residence ? `${h.residence.name_gu}${h.residence.district ? `, ${h.residence.district}` : ""}${h.residence.state ? `, ${h.residence.state}` : ""} · ${h.residence.name_en}${h.residence.district ? `, ${h.residence.district}` : ""}${h.residence.state ? `, ${h.residence.state}` : ""}` : h.city} />
          {h.residence_text && <Item label="ઘરનું સરનામું · Home address" value={h.residence_text} />}
          <Item
            label="નકશા પર · On the map"
            value={h.location ? `${h.location.label ?? ""}${h.location.precision ? ` (${PRECISION[h.location.precision] ?? h.location.precision})` : ""}` : "not placed yet"}
          />
          <Item label="મૂળ વતન · Native village" value={h.native ? `${h.native.name_gu} · ${h.native.name_en}` : null} />
          <Item label="સ્ત્રોત · Source" value={h.source} />
        </dl>
        {h.phones.length > 0 && (
          <div className="mt-3">
            <div className="text-xs text-muted">{bi("ઘરના ફોન (છાપેલ યાદીમાંથી) · Family numbers (from the printed list)")}</div>
            <Phones phones={h.phones} />
          </div>
        )}
      </Card>

      {admin && (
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
      <dt className="text-xs text-muted">{bi(label)}</dt>
      <dd className="text-ink">{value ? bi(value) : "—"}</dd>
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
