"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, isAdmin, type BoardItem, type BoardKind } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { showPhone, telLink, waLink } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Alert, Badge, Button, Card, inputCls, Modal, Spinner, Title } from "@/components/ui";
import { ClearAll, LikelyTag, SearchInput } from "@/components/SearchBar";
import { Empty, HowItWorks, Intro } from "@/components/Guide";
import PostForm, { SUBS } from "@/components/PostForm";

const KINDS: Record<BoardKind, { gu: string; en: string; sub: string; post: string; empty: string }> = {
  news: { gu: "સમાચાર", en: "News and notices", sub: "Condolences, weddings, births and achievements from our families. An admin checks each post first.", post: "+ સમાચાર મૂકો · Post news", empty: "No news yet." },
  event: { gu: "કાર્યક્રમ", en: "Events", sub: "Samaj meetings, festivals and sports days. Tell the organisers if you're coming.", post: "+ કાર્યક્રમ ઉમેરો · Add an event", empty: "No events yet." },
  business: { gu: "વ્યવસાય", en: "Businesses", sub: "Shops and services run by our families. Buy from your own.", post: "+ વ્યવસાય ઉમેરો · List a business", empty: "No businesses listed yet." },
  job: { gu: "નોકરી", en: "Jobs and internships", sub: "Openings posted by members. Apply through the person who posted it.", post: "+ નોકરી મૂકો · Post an opening", empty: "No openings right now." },
  scholarship: { gu: "શિષ્યવૃત્તિ", en: "Scholarships", sub: "Scholarships and fee help for students. Check the deadline and apply.", post: "+ શિષ્યવૃત્તિ ઉમેરો · Add a scholarship", empty: "No scholarships listed yet." },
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

  const reqNo = useRef(0);
  const load = useCallback(() => {
    const no = ++reqNo.current; // while typing, a slow older answer must not replace a newer one
    api<{ items: BoardItem[]; subs: string[] }>("/api/board", { query: { kind, ...filters } })
      .then((r) => {
        if (no !== reqNo.current) return;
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
          <ClearAll show={!!(filters.city || filters.q)} onClear={() => setFilters({ city: "", q: "" })} />
          <div className="grid gap-2 sm:grid-cols-2">
            <SearchInput placeholder="શહેર · City" value={filters.city} onChange={(city) => setFilters({ ...filters, city })} />
            <SearchInput placeholder="શોધો · Search" value={filters.q} onChange={(q) => setFilters({ ...filters, q })} />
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
              {p.likely && <LikelyTag />}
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
      <p className="mx-auto max-w-2xl text-center text-xs leading-relaxed text-stone-400">
        🙏 {bi("આ જગ્યા આપણા સૌની છે: અહીં આપણે એકબીજાને ઓળખવા, જોડાવા અને મદદ કરવા ભેગા થયા છીએ. દરેકની અંગત વાતો, શ્રદ્ધા અને રાજકીય વિચારો પોતાના છે, અને આપણે સૌનો આદર કરીએ છીએ. એટલે અંગત કે પારિવારિક મતભેદ, ધર્મ અને રાજકારણની ચર્ચા અહીં ન લાવીએ. જે આપણને જોડે છે, તેના પર જ ધ્યાન રાખીએ. · This space belongs to all of us: We are here to know each other, stay connected and help each other. Everyone's private matters, faith and political views are their own, and we respect them all. So let's keep personal or family disputes, religion and politics out of this space, and stay with what brings us together.")}{" "}
        <a href="../faq/" className="underline">{bi("કેમ? · Why?")}</a>
      </p>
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

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <Board />
    </Suspense>
  );
}
