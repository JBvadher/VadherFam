"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, isAdmin, type BoardItem, type BoardKind } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { showPhone, telLink, waLink } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Alert, Badge, Button, Card, Field, inputCls, Modal, Spinner, Title } from "@/components/ui";
import { Empty, HowItWorks, Intro } from "@/components/Guide";

const KINDS: Record<BoardKind, { gu: string; en: string; sub: string; post: string; empty: string }> = {
  news: { gu: "સમાચાર", en: "News and notices", sub: "Condolences, weddings, births and achievements from our families. An admin checks each post first.", post: "+ સમાચાર મૂકો · Post news", empty: "No news yet." },
  event: { gu: "કાર્યક્રમ", en: "Events", sub: "Samaj meetings, festivals and sports days. Tell the organisers if you're coming.", post: "+ કાર્યક્રમ ઉમેરો · Add an event", empty: "No events yet." },
  business: { gu: "વ્યવસાય", en: "Businesses", sub: "Shops and services run by our families. Buy from your own.", post: "+ વ્યવસાય ઉમેરો · List a business", empty: "No businesses listed yet." },
  job: { gu: "નોકરી", en: "Jobs and internships", sub: "Openings posted by members. Apply through the person who posted it.", post: "+ નોકરી મૂકો · Post an opening", empty: "No openings right now." },
  scholarship: { gu: "શિષ્યવૃત્તિ", en: "Scholarships", sub: "Scholarships and fee help for students. Check the deadline and apply.", post: "+ શિષ્યવૃત્તિ ઉમેરો · Add a scholarship", empty: "No scholarships listed yet." },
};

const SUBS: Record<string, string> = {
  condolence: "બેસણું / શ્રદ્ધાંજલિ · Condolence", wedding: "લગ્ન · Wedding", birth: "જન્મ · Birth", achievement: "સિદ્ધિ · Achievement",
  other: "અન્ય · Other", meeting: "સભા · Meeting", festival: "તહેવાર · Festival", sports: "રમતગમત · Sports",
  shop: "દુકાન · Shop", service: "સેવા · Service", manufacturing: "ઉત્પાદન · Manufacturing", farming: "ખેતી · Farming",
  job: "નોકરી · Job", internship: "ઇન્ટર્નશિપ · Internship", scholarship: "શિષ્યવૃત્તિ · Scholarship", fee_help: "ફી સહાય · Fee help",
};

const dateText = (d?: string) => (d ? new Date(d + "T00:00:00").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "");

function Board() {
  const { ok, member } = useRequireMember();
  const raw = useSearchParams().get("kind") ?? "news";
  const kind: BoardKind = raw in KINDS ? (raw as BoardKind) : "news";
  const k = KINDS[kind];
  const [items, setItems] = useState<BoardItem[] | null>(null);
  const [subs, setSubs] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ city: "", q: "" });
  const [posting, setPosting] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(() => {
    api<{ items: BoardItem[]; subs: string[] }>("/api/board", { query: { kind, ...filters } })
      .then((r) => {
        setItems(r.items);
        setSubs(r.subs);
      })
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [kind, filters]);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);

  if (!ok || !member) return <Spinner />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu={k.gu} en={k.en} sub={k.sub} />
        <Button onClick={() => setPosting(true)}>{k.post}</Button>
      </div>
      <Intro page={kind} />
      {kind !== "news" && kind !== "event" && (
        <Card>
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={inputCls} placeholder="શહેર · City" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} />
            <input className={inputCls} placeholder="શોધો · Search" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
          </div>
        </Card>
      )}
      {notice && <Alert kind="ok">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}
      {!items && !error && <Spinner />}
      {items && items.length === 0 && <Empty page={kind} />}
      <ul className="space-y-3">
        {items &&
          items.map((p) => (
            <li key={p.id}>
              <PostCard p={p} onChanged={load} admin={isAdmin(member)} />
            </li>
          ))}
      </ul>
      {posting && (
        <Modal title={k.post.replace("+ ", "")} onClose={() => setPosting(false)}>
          <PostForm
            kind={kind}
            subs={subs}
            onDone={(status) => {
              setPosting(false);
              setNotice(status === "approved" ? "Posted." : "Thank you. An admin will check it and then everyone will see it.");
              load();
            }}
          />
        </Modal>
      )}
      <HowItWorks page={kind} />
    </div>
  );
}

function PostCard({ p, onChanged, admin }: { p: BoardItem; onChanged: () => void; admin: boolean }) {
  const [err, setErr] = useState("");
  const [people, setPeople] = useState(1);
  const today = new Date().toISOString().slice(0, 10);
  const past = p.kind === "event" && (p.date ?? "") < today;
  const act = async (path: string, body: object) => {
    try {
      await api(path, { method: "POST", body });
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Card className={past ? "opacity-70" : ""}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge>{bi(SUBS[p.sub] ?? p.sub)}</Badge>
        {p.status === "pending" && <Badge tone="stone">{bi("તપાસ બાકી · Waiting for an admin")}</Badge>}
        {p.status === "rejected" && <Badge tone="maroon">{bi("મંજૂર નથી · Not approved")}</Badge>}
        {past && <Badge tone="stone">{bi("પૂર્ણ · Past")}</Badge>}
        <span className="text-muted">{new Date(p.created_at).toLocaleDateString("en-IN")} · {p.by}</span>
      </div>
      <h3 className="mt-2 font-serif text-xl font-semibold text-maroon-800">{p.title}</h3>
      {(p.org || p.trade) && <p className="text-sm font-semibold">{[p.org, p.trade].filter(Boolean).join(" · ")}</p>}
      {p.kind === "event" && (
        <p className="mt-1 text-sm">
          📅 <b>{dateText(p.date)}</b>
          {p.time ? ` · ${p.time}` : ""}
          {p.place ? ` · 📍 ${p.place}` : ""}
        </p>
      )}
      {p.kind !== "event" && p.date && <p className="mt-1 text-sm">⏳ {bi("છેલ્લી તારીખ · Last date")}: {dateText(p.date)}</p>}
      {p.city && <p className="text-sm text-muted">📍 {p.city}</p>}
      {p.body && <p className="mt-2 whitespace-pre-wrap text-sm">{p.body}</p>}
      {p.how_to_apply && <p className="mt-2 text-sm"><b>{bi("કેવી રીતે અરજી કરવી · How to apply")}:</b> {p.how_to_apply}</p>}
      {p.review_note && p.status === "rejected" && <Alert>Not approved: {p.review_note}</Alert>}
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {p.contact && (
          <>
            <a className="rounded-md border border-gold-300 px-3 py-1 hover:bg-gold-100" href={telLink(p.contact)}>
              📞 {showPhone(p.contact)}
            </a>
            <a className="rounded-md border border-gold-300 px-3 py-1 hover:bg-gold-100" href={waLink(p.contact)} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          </>
        )}
        {p.link && (
          <a className="rounded-md border border-gold-300 px-3 py-1 hover:bg-gold-100" href={p.link} target="_blank" rel="noreferrer noopener">
            🔗 {bi("વધુ માહિતી · More details")}
          </a>
        )}
      </div>
      {p.kind === "event" && p.status === "approved" && p.rsvp && (
        <div className="mt-3 rounded-lg bg-gold-100/60 p-3 text-sm">
          <div className="mb-2">
            {bi("આવનાર · Coming")}: <b>{p.rsvp.yes}</b> · {bi("કદાચ · Maybe")}: <b>{p.rsvp.maybe}</b>
          </div>
          {!past && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1">
                {bi("કેટલા લોકો · People")}
                <input type="number" min={1} max={20} value={people} onChange={(e) => setPeople(Number(e.target.value) || 1)} className={`${inputCls} w-16`} />
              </label>
              {(["yes", "maybe", "no"] as const).map((s) => (
                <Button key={s} kind={p.my_rsvp === s ? "primary" : "outline"} onClick={() => act("/api/board/rsvp", { id: p.id, status: s, people })}>
                  {bi({ yes: "આવીશું · Coming", maybe: "કદાચ · Maybe", no: "નહીં આવીએ · Can't come" }[s])}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      {err && <Alert>{err}</Alert>}
      {p.can_remove && (
        <button className="mt-3 text-xs text-muted underline" onClick={() => act("/api/board/remove", { id: p.id })}>
          {bi(p.mine ? "કાઢી નાખો · Take down" : admin ? "એડમિન તરીકે કાઢો · Take down (admin)" : "કાઢી નાખો · Take down")}
        </button>
      )}
    </Card>
  );
}

function PostForm({ kind, subs, onDone }: { kind: BoardKind; subs: string[]; onDone: (status: string) => void }) {
  const [v, setV] = useState({ sub: subs[0] ?? "", title: "", body: "", city: "", place: "", time: "", date: "", org: "", trade: "", how_to_apply: "", link: "", contact: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ status: string }>("/api/board/post", { method: "POST", body: { kind, ...v } });
      onDone(r.status);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const titleLabel = { news: "શીર્ષક · Headline", event: "કાર્યક્રમનું નામ · Event name", business: "વ્યવસાયનું નામ · Business name", job: "પદ · Job title", scholarship: "શિષ્યવૃત્તિનું નામ · Scholarship name" }[kind];
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="પ્રકાર · Type">
        <select className={inputCls} value={v.sub} onChange={set("sub")}>
          {subs.map((s) => (
            <option key={s} value={s}>
              {SUBS[s] ?? s}
            </option>
          ))}
        </select>
      </Field>
      <Field label={titleLabel}>
        <input className={inputCls} value={v.title} onChange={set("title")} required maxLength={140} />
      </Field>
      {(kind === "job" || kind === "scholarship") && (
        <Field label={kind === "job" ? "કંપની · Company or employer" : "આપનાર · Given by"}>
          <input className={inputCls} value={v.org} onChange={set("org")} />
        </Field>
      )}
      {kind === "business" && (
        <Field label="ધંધો · Trade" hint="e.g. hardware, tailoring, transport, CA practice">
          <input className={inputCls} value={v.trade} onChange={set("trade")} />
        </Field>
      )}
      {kind === "event" ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="તારીખ · Date">
            <input type="date" className={inputCls} value={v.date} onChange={set("date")} required />
          </Field>
          <Field label="સમય · Time">
            <input className={inputCls} value={v.time} onChange={set("time")} placeholder="e.g. 10 am" />
          </Field>
        </div>
      ) : (
        (kind === "job" || kind === "scholarship") && (
          <Field label="છેલ્લી તારીખ · Last date (optional)">
            <input type="date" className={inputCls} value={v.date} onChange={set("date")} />
          </Field>
        )
      )}
      {kind === "event" && (
        <Field label="સ્થળ · Place">
          <input className={inputCls} value={v.place} onChange={set("place")} />
        </Field>
      )}
      {kind !== "event" && (
        <Field label="શહેર / ગામ · City or village">
          <input className={inputCls} value={v.city} onChange={set("city")} />
        </Field>
      )}
      <Field label="વિગત · Details">
        <textarea className={inputCls} rows={4} value={v.body} onChange={set("body")} maxLength={3000} />
      </Field>
      {(kind === "job" || kind === "scholarship") && (
        <Field label="કેવી રીતે અરજી કરવી · How to apply">
          <input className={inputCls} value={v.how_to_apply} onChange={set("how_to_apply")} />
        </Field>
      )}
      <Field label="સંપર્ક નંબર · Contact number" hint={kind === "business" || kind === "job" ? "A number, a link or how to apply is needed." : "Optional."}>
        <input className={inputCls} inputMode="tel" value={v.contact} onChange={set("contact")} />
      </Field>
      <Field label="લિંક · Link (optional)" hint="Must start with https://">
        <input className={inputCls} value={v.link} onChange={set("link")} placeholder="https://" />
      </Field>
      {err && <Alert>{err}</Alert>}
      <Button type="submit" disabled={busy}>
        {busy ? "…" : bi("મોકલો · Send")}
      </Button>
    </form>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <Board />
    </Suspense>
  );
}
