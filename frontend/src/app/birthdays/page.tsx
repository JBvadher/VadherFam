"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, handleAuthError } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { waLink } from "@/lib/format";
import { bi, NameText } from "@/lib/lang";
import { Alert, Card, Heading, inputCls, Spinner, Title } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";

type Row = { id: string; name: string; name_en?: string; mobile?: string | null };
type Day = { date: string; birthdays: (Row & { age: number })[]; anniversaries: (Row & { years: number })[] };

export default function BirthdaysPage() {
  const { ok } = useRequireMember();
  const [date, setDate] = useState("");
  const [d, setD] = useState<Day | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (ok) api<Day>("/api/birthdays", { query: date ? { date } : {} }).then(setD).catch((e) => handleAuthError(e) || setErr(e.message));
  }, [ok, date]);
  if (!ok) return <Spinner />;
  const wish = (r: Row, kind: "b" | "a") =>
    r.mobile ? (
      <a className="rounded-md border border-gold-300 px-3 py-1 text-sm hover:bg-gold-100" href={waLink(r.mobile, kind === "b" ? "જન્મદિવસની હાર્દિક શુભેચ્છા! 🎂 Happy birthday!" : "લગ્નતિથિની હાર્દિક શુભેચ્છા! 💐 Happy anniversary!")} target="_blank" rel="noreferrer">
        {bi("WhatsApp પર શુભેચ્છા · Wish on WhatsApp")}
      </a>
    ) : null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu="જન્મદિવસ" en="Birthdays" sub="Wish each other on birthdays and wedding anniversaries. Add your own dates under Edit on your profile to be included." />
        <input type="date" className={`${inputCls} w-auto`} value={date || d?.date || ""} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </div>
      <Intro page="birthdays" />
      {err && <Alert>{err}</Alert>}
      {!d && !err && <Spinner />}
      {d && (
        <>
          <Card>
            <Heading>🎂 જન્મદિવસ · Birthdays</Heading>
            {d.birthdays.length === 0 ? (
              <p className="text-sm text-muted">{bi("આ દિવસે કોઈનો જન્મદિવસ નોંધાયેલો નથી. · No birthdays recorded for this day.")}</p>
            ) : (
              <ul className="divide-y divide-gold-100">
                {d.birthdays.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/person/?id=${encodeURIComponent(b.id)}`} className="font-semibold text-maroon-800 hover:underline">
                      <NameText gu={b.name} en={b.name_en} /> · {b.age}
                    </Link>
                    {wish(b, "b")}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <Heading>💐 લગ્નતિથિ · Wedding anniversaries</Heading>
            {d.anniversaries.length === 0 ? (
              <p className="text-sm text-muted">{bi("આ દિવસે કોઈની લગ્નતિથિ નોંધાયેલી નથી. · No anniversaries recorded for this day.")}</p>
            ) : (
              <ul className="divide-y divide-gold-100">
                {d.anniversaries.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <Link href={`/person/?id=${encodeURIComponent(a.id)}`} className="font-semibold text-maroon-800 hover:underline">
                      <NameText gu={a.name} en={a.name_en} /> · {a.years} {bi("વર્ષ · years")}
                    </Link>
                    {wish(a, "a")}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      <HowItWorks page="birthdays" />
    </div>
  );
}
