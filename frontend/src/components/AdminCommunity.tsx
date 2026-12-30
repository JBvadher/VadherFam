"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, handleAuthError, type BoardItem, type RegisterItem } from "@/lib/api";
import type { Business } from "@/lib/business";
import { showPhone, telLink, waShare } from "@/lib/format";
import { bi, NameText } from "@/lib/lang";
import { rank } from "@/lib/match";
import { refreshWaiting } from "@/lib/useWaiting";
import { both, occupationOptions, useOccupations } from "@/lib/occupations";
import BusinessDetails from "./BusinessDetails";
import { ClearAll, SearchInput } from "./SearchBar";
import SearchSelect from "./SearchSelect";
import { Alert, Badge, Button, Card, Heading, inputCls, LinkButton } from "./ui";

type Pending = (BoardItem & { ver?: undefined }) | Business;
const isBiz = (p: Pending): p is Business => p.kind === "business";

/** Which details of a live listing the family wants to change. */
const changed = (p: Business) => {
  const empty = (x: unknown) => x == null || x === "" || x === false || (Array.isArray(x) && !x.length);
  return Object.entries(p.before ?? {}).filter(([k, was]) => {
    const now = p[k as keyof Business];
    return k !== "owner_pids" && !(empty(was) && empty(now)) && JSON.stringify(was) !== JSON.stringify(now);
  }).map(([k]) => k);
};

/** Board posts waiting for an admin: approve, or reject with a reason the member sees. */
export function PendingPosts({ onCount }: { onCount?: (n: number) => void }) {
  const [items, setItems] = useState<Pending[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ items: Pending[] }>("/api/admin/board")
      .then((r) => {
        setItems(r.items);
        onCount?.(r.items.length);
      })
      .catch(handleAuthError);
  }, [onCount]);
  useEffect(load, [load]);
  if (items.length === 0) return null;
  const review = async (id: string, decision: string, ver?: number) => {
    setErr("");
    await api("/api/admin/board/review", { body: { id, decision, ver, note: notes[id] ?? "" } }).catch((e) => setErr(e.message));
    load();
    refreshWaiting();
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
            {isBiz(p) ? (
              <div className="mt-2">
                {p.is_edit && <p className="mb-2 font-semibold text-gold-700">{bi("ચાલુ વ્યવસાયમાં ફેરફાર · Change to a live listing")}: {changed(p).map((k) => <Badge key={k} tone="stone">{k}</Badge>)}</p>}
                <BusinessDetails b={p} />
              </div>
            ) : (
              <>
                {p.date && <div>📅 {p.date}</div>}
                {p.body && <p className="mt-1 whitespace-pre-wrap">{p.body}</p>}
              </>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button onClick={() => review(p.id, "approve", p.ver)}>✓ Approve</Button>
              <input className={`${inputCls} max-w-xs`} placeholder="Reason, if not approving" value={notes[p.id] ?? ""} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} />
              <Button kind="danger" onClick={() => review(p.id, "reject", p.ver)}>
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
    refreshWaiting();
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

type Suggestion = { person_id: string; name: string; name_en?: string; text: string; occupations: string[]; residence?: { name_gu: string; name_en: string } | null; phones: string[] };

/** Work lines from the printed list that look like a business. An admin checks with the family, then adds it. */
export function BusinessSuggestions() {
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [q, setQ] = useState("");
  const [occ, setOcc] = useState("");
  const [shown, setShown] = useState(40);
  const [err, setErr] = useState("");
  const cat = useOccupations();
  useEffect(() => {
    api<{ items: Suggestion[] }>("/api/admin/business-suggestions").then((r) => setItems(r.items)).catch((e) => handleAuthError(e) || setErr(e.message));
  }, []);
  const counts = useMemo(() => {
    const n: Record<string, number> = {};
    items?.forEach((s) => s.occupations.forEach((c) => (n[c] = (n[c] ?? 0) + 1)));
    return n;
  }, [items]);
  const rows = useMemo(
    () => rank((items ?? []).filter((s) => !occ || s.occupations.includes(occ)), (s) => [s.name, s.name_en, s.text, s.residence?.name_gu, s.residence?.name_en, s.phones.join(" ")].filter(Boolean).join(" "), q),
    [items, occ, q],
  );
  const label = (c: string) => {
    const o = cat?.items.find((x) => x.code === c);
    return o ? both(o) : c;
  };
  return (
    <Card>
      <Heading>{`યાદીમાંથી વ્યવસાય · Businesses from the family list${items ? ` (${items.length})` : ""}`}</Heading>
      <p className="mb-3 text-sm text-muted">
        {bi("છાપેલી યાદીમાં વ્યવસાય જેવી લાગતી કામની વિગતો. પરિવારને પૂછીને ઉમેરો; ઉમેર્યા પછી જ સભ્યો જુએ છે. · Work lines from the printed list that look like a business. Check with the family, then add it; members see it only after you add it.")}
      </p>
      {err && <Alert>{err}</Alert>}
      <ClearAll show={!!(q || occ)} onClear={() => (setQ(""), setOcc(""))} />
      <div className="mb-3 grid gap-2 sm:grid-cols-2">
        <SearchInput value={q} onChange={setQ} placeholder="નામ, કામ, શહેર · Name, work, city" />
        <SearchSelect options={occupationOptions(cat, counts).filter((o) => o.count)} value={occ} onChange={setOcc} placeholder="કામ: બધા · Work: all" />
      </div>
      {items && items.length === 0 && <p className="text-sm text-muted">{bi("બધું જોવાઈ ગયું. · Nothing left to check.")}</p>}
      <ul className="divide-y divide-gold-100 text-sm">
        {rows.slice(0, shown).map(({ row: s }) => (
          <li key={s.person_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="min-w-0 flex-1">
              <Link href={`/person/?id=${encodeURIComponent(s.person_id)}`} className="font-semibold underline"><NameText gu={s.name} en={s.name_en} /></Link>
              <div className="text-muted">{s.text}{s.residence ? <> · {bi(`${s.residence.name_gu} · ${s.residence.name_en}`)}</> : ""}</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {s.occupations.map((c) => <Badge key={c} tone="maroon">{label(c)}</Badge>)}
                {s.phones.map((p) => <a key={p} className="underline" href={telLink(p)}>📞 {showPhone(p)}</a>)}
              </div>
            </div>
            <LinkButton kind="outline" href={`/business/edit/?owner=${encodeURIComponent(s.person_id)}`}>+ વ્યવસાયમાં ઉમેરો · Add to businesses</LinkButton>
          </li>
        ))}
      </ul>
      {rows.length > shown && <Button kind="ghost" onClick={() => setShown(shown + 40)}>{`વધુ બતાવો (${rows.length - shown}) · Show more (${rows.length - shown})`}</Button>}
    </Card>
  );
}
