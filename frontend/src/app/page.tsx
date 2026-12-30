"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, go, handleAuthError, type Person, type Place } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { Card, Heading, LinkButton, Monogram, Ornament, Spinner } from "@/components/ui";
import { SearchInput } from "@/components/SearchBar";
import { bi, NameText, T } from "@/lib/lang";
import WaitingAlert from "@/components/WaitingAlert";


type Overview = { households: number; people: number; places: Place[]; me: Person | null; terms?: { code: string; label_en: string; label_gu: string; people: number }[] };

export default function Home() {
  const { ok, member } = useRequireMember();
  const [o, setO] = useState<Overview | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    if (ok) api<Overview>("/api/overview").then(setO).catch(handleAuthError);
  }, [ok]);
  if (!ok || !o) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="font-serif text-sm tracking-widest text-gold-700">॥ જય માતાજી ॥</p>
        <h1 className="lang-gu mt-1 block font-serif text-3xl font-bold text-maroon-800 sm:text-4xl">રાજપૂત નાડોદા પરિવાર</h1>
        <p className="lang-en title-en font-serif text-gold-700">Rajput Nadoda Parivar</p>
        <p className="text-sm text-muted">{bi("સદ્‌ભાવના, આનંદ અને એકબીજાને મદદ · Goodwill, happiness and helping each other grow")}</p>
      </div>

      <WaitingAlert member={member} />

      <Card>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) go(`/search/?q=${encodeURIComponent(q.trim())}`);
          }}
          className="flex gap-2"
        >
          <SearchInput value={q} onChange={setQ} placeholder="નામ, ગામ, વ્યવસાય, મોબાઈલ… દા.ત. મોહનભાઈ, આણંદ, ડૉક્ટર · Name, village, work, mobile… e.g. Mohanbhai, Anand, doctor, 98xxx" className="py-3 text-lg" />
          <button className="rounded-lg bg-maroon-700 px-6 font-semibold text-white hover:bg-maroon-800">{bi("શોધો · Search")}</button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {(o.terms ?? []).filter((t) => t.people > 0).slice(0, 12).map((t) => (
            <Link key={t.code} href={`/search/?occ=${encodeURIComponent(t.code)}`} className="rounded-full border border-gold-300 bg-gold-100/60 px-3 py-1 text-maroon-800 hover:bg-gold-100">
              {bi(`${t.label_gu} · ${t.label_en}`)} <span className="opacity-70">({t.people})</span>
            </Link>
          ))}
          <Link href="/search/" className="rounded-full px-3 py-1 font-semibold text-maroon-700 underline">
            {bi("બધા ફિલ્ટર · All filters")}
          </Link>
        </div>
      </Card>

      <div className="grid grid-cols-3 gap-3 text-center">
        <Stat n={o.households} gu="પરિવારો" en="Households" />
        <Stat n={o.people} gu="સભ્યો" en="People" />
        <Stat n={o.places.length} gu="ગામ / શહેર" en="Places" />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <Heading>મારી પ્રોફાઇલ · My profile</Heading>
          {o.me ? (
            <div className="flex items-center gap-3">
              <Monogram name={o.me.full_name} />
              <div className="min-w-0 flex-1">
                <div className="font-serif font-semibold text-maroon-800"><NameText gu={o.me.full_name} en={o.me.full_name_en} /></div>
                <div className="text-sm text-muted">Keep your education, work and contact details up to date.</div>
              </div>
              <LinkButton href={`/edit/?id=${o.me.id}`} kind="outline">Edit</LinkButton>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-muted">
                {member?.household_id ? "Pick yourself from your family, or add yourself." : "Your login is not linked to a person yet. Add your details, or ask an admin to link you to your entry in the list."}
              </p>
              <LinkButton href="/me/">Set up my profile</LinkButton>
            </div>
          )}
        </Card>

        <Card>
          <Heading right={<Link href="/map/" className="text-sm text-maroon-700 underline">Map →</Link>}>ક્યાં રહે છે · Where we live</Heading>
          <ul className="divide-y divide-gold-100 text-sm">
            {o.places.slice(0, 8).map((p) => (
              <li key={p.id}>
                <Link href={`/search/?place=${p.id}`} className="flex items-center justify-between py-2 hover:text-maroon-700">
                  <span>
                    <T gu={p.name_gu} en={p.name_en} />
                  </span>
                  <span className="text-muted">
                    <b className="text-ink">{p.households}</b> households · <b className="text-ink">{p.people}</b> people
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Ornament />
    </div>
  );
}

function Stat({ n, gu, en }: { n?: number; gu: string; en: string }) {
  return (
    <div className="rounded-2xl border border-gold-300/60 bg-paper p-4 shadow-sm">
      <div className="font-serif text-3xl font-bold text-maroon-700">{n ?? "…"}</div>
      <div className="text-sm font-semibold">
        <T gu={gu} en={en} />
      </div>
    </div>
  );
}
