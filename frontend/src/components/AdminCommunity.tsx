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

type Suggestion = { person_id: string; name: string; text: string; business_name: string; work_place: string; residence?: { name_en: string } | null; phones: string[] };

/** Work lines from the printed list that look like a business. An admin checks with the family, then adds it. */
export function BusinessSuggestions() {
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [edit, setEdit] = useState<Record<string, { title: string; trade: string; city: string; contact: string }>>({});
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ items: Suggestion[] }>("/api/admin/business-suggestions").then((r) => setItems(r.items)).catch((e) => handleAuthError(e) || setErr(e.message));
  }, []);
  useEffect(load, [load]);
  const add = async (s: Suggestion) => {
    setErr("");
    const v = edit[s.person_id] ?? { title: s.business_name || s.text, trade: "", city: s.residence?.name_en ?? "", contact: s.phones[0] ?? "" };
    await api("/api/admin/business-from-list", { body: { person_id: s.person_id, ...v } }).catch((e) => setErr(e.message));
    load();
  };
  return (
    <Card>
      <Heading>{`યાદીમાંથી વ્યવસાય · Businesses from the family list${items ? ` (${items.length})` : ""}`}</Heading>
      <p className="mb-3 text-sm text-muted">
        {bi("છાપેલી યાદીમાં વ્યવસાય જેવી લાગતી કામની વિગતો. પરિવારને પૂછીને નામ સુધારો, પછી ઉમેરો; ઉમેર્યા પછી જ સભ્યો જુએ છે. · Work lines from the printed list that look like a business. Check with the family, correct the name, then add it; members see it only after you add it.")}
      </p>
      {err && <Alert>{err}</Alert>}
      {items && items.length === 0 && <p className="text-sm text-muted">{bi("બધું જોવાઈ ગયું. · Nothing left to check.")}</p>}
      <ul className="space-y-3">
        {items?.map((s) => {
          const v = edit[s.person_id] ?? { title: s.business_name || s.text, trade: "", city: s.residence?.name_en ?? "", contact: s.phones[0] ?? "" };
          const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setEdit({ ...edit, [s.person_id]: { ...v, [k]: e.target.value } });
          return (
            <li key={s.person_id} className="rounded-lg border border-gold-300 bg-white p-3 text-sm">
              <div className="mb-2">
                <Link href={`/person/?id=${encodeURIComponent(s.person_id)}`} className="font-semibold underline">{s.name}</Link>
                <span className="text-muted"> · {s.text}</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-4">
                <input className={inputCls} value={v.title} onChange={set("title")} placeholder="Business name" />
                <input className={inputCls} value={v.trade} onChange={set("trade")} placeholder="e.g. Borewell" />
                <input className={inputCls} value={v.city} onChange={set("city")} placeholder="City" />
                <input className={inputCls} value={v.contact} onChange={set("contact")} placeholder="98xxx xxxxx" />
              </div>
              <Button className="mt-2" kind="outline" onClick={() => add(s)}>
                {bi("+ વ્યવસાયમાં ઉમેરો · Add to businesses")}
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
