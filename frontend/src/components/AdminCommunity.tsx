"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, handleAuthError, type BoardItem, type RegisterItem } from "@/lib/api";
import { showPhone } from "@/lib/format";
import { waShare } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Alert, Badge, Button, Card, Heading, inputCls } from "./ui";

/** Board posts waiting for an admin: approve, or reject with a reason the member sees. */
export function PendingPosts({ onCount }: { onCount?: (n: number) => void }) {
  const [items, setItems] = useState<BoardItem[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ items: BoardItem[] }>("/api/admin/board")
      .then((r) => {
        setItems(r.items);
        onCount?.(r.items.length);
      })
      .catch(handleAuthError);
  }, [onCount]);
  useEffect(load, [load]);
  if (items.length === 0) return null;
  const review = async (id: string, decision: string) => {
    setErr("");
    await api("/api/admin/board/review", { body: { id, decision, note: notes[id] ?? "" } }).catch((e) => setErr(e.message));
    load();
  };
  return (
    <Card>
      <Heading>{`Community posts waiting (${items.length})`}</Heading>
      {err && <Alert>{err}</Alert>}
      <ul className="space-y-3">
        {items.map((p) => (
          <li key={p.id} className="rounded-lg border border-gold-300 bg-white p-3 text-sm">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <Badge>{p.kind}</Badge>
              <span>{p.sub}</span>
              <span className="text-muted">
                {new Date(p.created_at).toLocaleDateString("en-IN")} · {p.by}
              </span>
            </div>
            <div className="font-semibold">{p.title}</div>
            {p.date && <div>📅 {p.date}</div>}
            {p.body && <p className="mt-1 whitespace-pre-wrap">{p.body}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button onClick={() => review(p.id, "approve")}>✓ Approve</Button>
              <input className={`${inputCls} max-w-xs`} placeholder="Reason, if not approving" value={notes[p.id] ?? ""} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
              <Button kind="danger" onClick={() => review(p.id, "reject")}>
                Not approve
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

type Day = { date: string; birthdays: { id: string; name: string; age: number }[]; anniversaries: { id: string; name: string; years: number }[]; message: string };

/** Today's birthdays and anniversaries, with a message ready to share on WhatsApp. */
export function Greetings() {
  const [date, setDate] = useState("");
  const [d, setD] = useState<Day | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api<Day>("/api/admin/birthdays", { query: date ? { date } : {} }).then(setD).catch((e) => handleAuthError(e) || setErr(e.message));
  }, [date]);
  return (
    <Card>
      <Heading right={<input type="date" className={`${inputCls} w-auto`} value={date || d?.date || ""} onChange={(e) => setDate(e.target.value)} />}>
        શુભેચ્છા · Birthdays and anniversaries
      </Heading>
      <p className="mb-3 text-sm text-muted">From dates families entered on their profiles. People who hid their birth details are left out.</p>
      {err && <Alert>{err}</Alert>}
      {d && !d.message && <p className="text-sm text-muted">No birthdays or anniversaries on this day.</p>}
      {d && d.message && (
        <>
          <ul className="mb-3 space-y-1 text-sm">
            {d.birthdays.map((b) => (
              <li key={"b" + b.id}>
                🎂 <Link className="underline" href={`/person/?id=${encodeURIComponent(b.id)}`}>{b.name}</Link> · {b.age}
              </li>
            ))}
            {d.anniversaries.map((a) => (
              <li key={"a" + a.id}>
                💐 <Link className="underline" href={`/person/?id=${encodeURIComponent(a.id)}`}>{a.name}</Link> · {a.years} {bi("વર્ષ · years")}
              </li>
            ))}
          </ul>
          <pre data-lang-keep className="mb-3 whitespace-pre-wrap rounded-lg bg-gold-100/60 p-3 text-sm">{d.message}</pre>
          <a href={waShare(d.message)} target="_blank" rel="noreferrer" className="inline-flex rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800">
            {bi("WhatsApp પર મોકલો · Share on WhatsApp")}
          </a>
        </>
      )}
    </Card>
  );
}

/** New volunteers waiting for an admin's call. Approved volunteers can see elders' details. */
export function WaitingVolunteers({ onCount }: { onCount?: (n: number) => void }) {
  const [items, setItems] = useState<RegisterItem[]>([]);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ items: RegisterItem[] }>("/api/admin/volunteers")
      .then((r) => {
        setItems(r.items);
        onCount?.(r.items.length);
      })
      .catch(handleAuthError);
  }, [onCount]);
  useEffect(load, [load]);
  if (items.length === 0) return null;
  const approve = async (person_id: string) => {
    setErr("");
    await api("/api/admin/volunteers/approve", { body: { person_id } }).catch((e) => setErr(e.message));
    load();
  };
  return (
    <Card>
      <Heading>{`નવા સ્વયંસેવક · New volunteers to check (${items.length})`}</Heading>
      <p className="mb-2 text-sm text-muted">{bi("મંજૂર થયા પછી તેઓ વડીલોની યાદી જોઈ શકે છે, તેથી પહેલા ફોન કરો. · Once approved they can see the elder care list, so call them first.")}</p>
      {err && <Alert>{err}</Alert>}
      <ul className="divide-y divide-gold-100 text-sm">
        {items.map((v) => (
          <li key={v.person_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b>{v.name}</b> · {v.city} · {v.skills} {v.contact ? `· ${showPhone(v.contact)}` : ""}
            </span>
            <Button kind="outline" onClick={() => approve(v.person_id)}>
              {bi("✓ મંજૂર · Approve")}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
