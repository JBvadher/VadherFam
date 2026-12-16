"use client";

import Link from "next/link";
import { useState } from "react";
import { api, isAdmin, type Member } from "@/lib/api";
import { adminDuties } from "@/lib/features";
import { bi } from "@/lib/lang";
import { Alert, Button, Card, Field, Heading, inputCls } from "./ui";

/** "Ask to become an admin" on My account. The duties come from features.ts, so new ones show here by themselves. */
export default function AdminRequest({ member }: { member: Member }) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [err, setErr] = useState("");
  const duties = adminDuties();
  const admin = isAdmin(member);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setState("busy");
    try {
      await api("/api/feedback", { body: { kind: "admin_request", text } });
      setState("sent");
    } catch (x) {
      setErr((x as Error).message);
      setState("");
    }
  }

  return (
    <Card>
      <div id="admin" className="scroll-mt-24" />
      <Heading>{admin ? bi("તમારી એડમિન જવાબદારીઓ · Your admin responsibilities") : bi("🛡 એડમિન બનવા વિનંતી · Ask to become an admin")}</Heading>
      <p className="mb-3 text-sm text-muted">
        {admin
          ? bi("તમે એડમિન છો. આ યાદી સાઇટમાં નવું કામ ઉમેરાય ત્યારે આપોઆપ વધે છે. · You are an admin. This list grows by itself as new features are added.")
          : bi("એડમિન સમાજ માટે સમય આપે છે: સભ્યોને મંજૂરી, માહિતી સાચી રાખવી અને સેવાઓ સંભાળવી. પહેલાં જવાબદારીઓ વાંચો. · Admins give time to the community: approving members, keeping information right and looking after the services. Please read the responsibilities first.")}
      </p>
      <ul className="space-y-2 text-sm">
        {duties.map((f) => (
          <li key={f.id} className="rounded-lg border border-gold-200 bg-white p-3">
            <div className="font-semibold">
              {f.icon} {bi(f.title)}
            </div>
            <div className="text-muted">{bi(f.why)}</div>
            {f.responsibility && <div className="mt-1 text-maroon-800">⚖ {bi(f.responsibility)}</div>}
          </li>
        ))}
      </ul>
      {admin ? (
        <p className="mt-3 text-sm">
          <Link href="/do/#admin-duties" className="underline">{bi("કેવી રીતે કરવું તે જુઓ · See how to do each one")}</Link>
        </p>
      ) : state === "sent" ? (
        <Alert kind="ok">{bi("વિનંતી મોકલાઈ. એડમિન તમને ફોન કરશે. આભાર! · Request sent. An admin will call you. Thank you!")}</Alert>
      ) : (
        <form onSubmit={send} className="mt-3 space-y-3">
          <Field label="તમે કેમ મદદ કરવા માંગો છો? · Why would you like to help?" hint="તમે કેટલો સમય આપી શકો અને કયું કામ ગમે તે લખો. · Say how much time you can give and what you would like to do.">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={1500} required className={inputCls} />
          </Field>
          {err && <Alert>{err}</Alert>}
          <Button disabled={state === "busy"}>{bi("મેં જવાબદારીઓ વાંચી, વિનંતી મોકલો · I have read the responsibilities, send my request")}</Button>
        </form>
      )}
    </Card>
  );
}
