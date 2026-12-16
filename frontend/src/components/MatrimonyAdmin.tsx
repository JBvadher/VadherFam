"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { showPhone } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Alert, Badge, Button, Card, Heading, inputCls, Spinner } from "@/components/ui";
import { Details, ProfileCard, type CardT } from "@/components/MatrimonyCards";

type Q = CardT & { person_id: string; person_name: string; contact_phone?: string; self_joined: boolean };

/** The Admin panel's Matrimony tab: bio data to check, matrimony admins (super admin only) and parents. */
export default function MatrimonyAdmin({ superAdmin }: { superAdmin: boolean }) {
  const [queue, setQueue] = useState<Q[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ profiles: Q[] }>("/api/matrimony/queue").then((q) => setQueue(q.profiles)).catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  return (
    <div className="space-y-3">
      {err && <Alert>{err}</Alert>}
      <Card>
        <Heading>{bi(`તપાસવાના બાયોડેટા · Bio data to check (${queue?.length ?? 0})`)}</Heading>
        {!queue ? <Spinner /> : queue.length === 0 ? <p className="text-sm text-muted">{bi("હાલ કોઈ બાકી નથી. · Nothing waiting.")}</p> : (
          <div className="space-y-3">{queue.map((q) => <Review key={q.person_id} q={q} onDone={load} />)}</div>
        )}
      </Card>
      {superAdmin && <Reviewers />}
      <Parents />
    </div>
  );
}

function Review({ q, onDone }: { q: Q; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const decide = (decision: string) =>
    api("/api/matrimony/review", { method: "POST", body: { person_id: q.person_id, decision, note } }).then(onDone).catch((e) => setErr(e.message));
  return (
    <Card>
      <div className="font-semibold">{q.person_name} · {q.age}</div>
      <ProfileCard c={q} />
      <div className="mt-2"><Details c={q} /></div>
      <p className="mt-1 text-xs text-muted">{q.self_joined ? bi("પોતે ઉમેર્યું · Added by themselves") : bi("માતા-પિતાએ ઉમેર્યું (સંમતિ સાથે) · Added by a parent (with consent)")} {q.contact_phone ? `· ${showPhone(q.contact_phone)}` : ""}</p>
      <input className={`${inputCls} mt-2`} placeholder="શું તપાસ્યું (જરૂરી) · What you checked (needed)" value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <Alert>{err}</Alert>}
      <div className="mt-2 flex gap-2">
        <Button disabled={!note.trim()} onClick={() => decide("approve")}>{bi("✓ મંજૂર · Approve")}</Button>
        <Button kind="outline" disabled={!note.trim()} onClick={() => decide("reject")}>{bi("સુધારો માગો · Ask for changes")}</Button>
      </div>
    </Card>
  );
}

function Reviewers() {
  const [list, setList] = useState<{ phone: string; name?: string; gender?: string }[] | null>(null);
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ reviewers: { phone: string; name?: string; gender?: string }[] }>("/api/admin/matrimony-admins").then((r) => setList(r.reviewers)).catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  const set = (p: string, on: boolean) =>
    api("/api/admin/matrimony-admin", { method: "POST", body: { phone: p, on } }).then(() => { setPhone(""); load(); }).catch((e) => setErr(e.message));
  return (
    <Card>
      <Heading>{"મેટ્રિમોની એડમિન · Matrimony admins"}</Heading>
      <p className="mb-2 text-sm text-muted">{bi("2-3 વિશ્વાસુ લોકો, ઓછામાં ઓછી એક મહિલા. તમે હંમેશાં એડમિન છો. · 2-3 trusted people, at least one woman. You are always one.")}</p>
      <ul className="mb-2 space-y-1 text-sm">
        {list?.map((r) => (
          <li key={r.phone} className="flex items-center justify-between">
            <span>{r.name ?? showPhone(r.phone)}</span>
            <button className="text-maroon-700 underline" onClick={() => set(r.phone, false)}>{bi("કાઢો · Remove")}</button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input className={inputCls} inputMode="tel" placeholder="લોગિન મોબાઈલ · Login mobile" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Button kind="outline" disabled={!phone.trim()} onClick={() => set(phone, true)}>{bi("ઉમેરો · Add")}</Button>
      </div>
      {err && <Alert>{err}</Alert>}
    </Card>
  );
}

type ParentRow = { id: string; no?: number; name: string; age: number | null; by_hand: boolean; parents: { id: string; no?: number; name: string }[] };

/** Admins: who qualifies now, with the parents the site found. Parents it couldn't find can be set by number. */
function Parents() {
  const [rows, setRows] = useState<ParentRow[] | null>(null);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ people: ParentRow[] }>("/api/matrimony/parents").then((r) => setRows(r.people)).catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  const save = (id: string, nos: string[]) =>
    api("/api/matrimony/parents", { method: "POST", body: { person_id: id, parent_nos: nos } })
      .then(() => { const e = { ...edit }; delete e[id]; setEdit(e); load(); })
      .catch((e) => setErr(e.message));
  return (
    <Card>
      <Heading>{"એડમિન: માતા-પિતા · Admin: parents"}</Heading>
      <p className="mb-2 text-sm text-muted">{bi("માતા-પિતા જ આ વિભાગ જોઈ શકે છે. સાઇટને ન મળ્યા હોય તો બંનેના #નંબર લખો (પિતા, માતા); જે લખશો તે જૂની વિગતને બદલશે. · Only parents can open this section. If the site didn't find them, type both #numbers (father, mother); what you save replaces the old entry.")}</p>
      {err && <Alert>{err}</Alert>}
      {!rows ? <Spinner /> : (
        <ul className="divide-y divide-gold-100 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="space-y-1 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>#{r.no} {r.name} {r.age ? `· ${r.age}` : ""}</span>
                <Badge tone={r.parents.length >= 2 ? "green" : r.parents.length ? "gold" : "maroon"}>
                  {r.parents.length >= 2 ? "બંને મળ્યા · Both found" : r.parents.length ? "એક મળ્યા · One found" : "નથી મળ્યા · None found"}
                </Badge>
              </div>
              <div className="text-muted">{r.parents.map((p) => `#${p.no} ${p.name}`).join(", ") || "—"} {r.by_hand && bi("(એડમિને નક્કી કર્યા) · (set by an admin)")}</div>
              <div className="flex gap-2">
                <input className={inputCls} placeholder="#12, #13" value={edit[r.id] ?? r.parents.map((p) => `#${p.no}`).join(", ")} onChange={(e) => setEdit({ ...edit, [r.id]: e.target.value })} />
                <Button kind="outline" disabled={edit[r.id] === undefined || !edit[r.id].trim()} onClick={() => save(r.id, edit[r.id].split(/[,\s]+/).filter(Boolean))}>{bi("સાચવો · Save")}</Button>
                {r.by_hand && <Button kind="ghost" onClick={() => save(r.id, [])}>{bi("અનુમાન પર પાછા · Back to the guess")}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
