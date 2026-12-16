"use client";

import { useCallback, useEffect, useState } from "react";
import { api, handleAuthError, isAdmin } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { showPhone, telLink, waLink } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, Modal, Spinner, Title } from "@/components/ui";
import { Empty, HowItWorks, Intro } from "@/components/Guide";

type CardT = {
  id: string; first_name: string; gender: "M" | "F"; age: number | null; height_cm?: number; education?: string; work?: string;
  city?: string; native?: { name_gu: string; name_en: string } | null; gotra?: string | null; status?: string;
  about?: string; looking_for?: string; family_note?: string; siblings?: string; birth_time?: string; birth_place?: string;
  income?: string; diet?: string;
};
type Interest = { profile: CardT; status: string; at: string; mine: string; contact?: { name?: string; phone?: string } };
type Mine = CardT & {
  person_id: string; person_name: string; show_gotra: boolean; gotra_value?: string; contact_name?: string; contact_phone?: string; review_note?: string;
  father_name?: string; mother_name?: string; birth_date?: string;
  views: { at: string; by: string }[]; incoming: Interest[]; outgoing: Interest[];
};
type MineData = {
  visible: boolean; profiles: Mine[]; family: { id: string; name: string; gender: string; age: number | null; birth_date: string; self: boolean }[];
  can_browse: boolean; reviewer: boolean; min_age: { M: number; F: number };
};
type Viewed = CardT & { warnings: string[]; viewer_pid?: string; my_interest?: string; their_interest?: string; contact?: { name?: string; phone?: string }; watermark?: string };

const STATUS: Record<string, [string, "gold" | "green" | "stone" | "maroon"]> = {
  pending: ["એડમિન તપાસે છે · Being checked", "gold"],
  approved: ["દેખાય છે · Live", "green"],
  rejected: ["સુધારો જરૂરી · Needs changes", "maroon"],
  hidden: ["છુપાવેલ · Hidden", "stone"],
};
const WARN: Record<string, string> = {
  same_gotra: "⚠ એક જ ગોત્ર · Same gotra",
  same_family_line: "⚠ એક જ અટક અને વતન · Same surname and native village",
  same_household: "⚠ એક જ પરિવાર · Same family",
};

export default function MatrimonyPage() {
  const { ok, member } = useRequireMember();
  const [d, setD] = useState<MineData | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; self: boolean; start?: Mine } | null>(null);
  const [list, setList] = useState<CardT[] | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [queue, setQueue] = useState<(CardT & { person_id: string; person_name: string; contact_phone?: string; self_joined: boolean })[] | null>(null);

  const load = useCallback(() => {
    api<MineData>("/api/matrimony/mine")
      .then((r) => {
        setD(r);
        if (r.can_browse) api<{ profiles: CardT[] }>("/api/matrimony/browse").then((b) => setList(b.profiles)).catch(() => setList([]));
        if (r.reviewer) api<{ profiles: typeof queue }>("/api/matrimony/queue").then((q) => setQueue(q.profiles)).catch(() => {});
      })
      .catch((e) => handleAuthError(e) || setErr(e.message));
  }, []);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);
  if (!ok || !member) return <Spinner />;
  if (!d) return err ? <Alert>{err}</Alert> : <Spinner />;

  if (!d.visible)
    return (
      <div className="space-y-5">
        <Title gu="લગ્ન વિષયક" en="Matrimony" />
        <Card>
          <p>{bi("આ વિભાગ ફક્ત અપરણિત યુવક (23+) કે યુવતી (21+) અને તેમના માતા-પિતા માટે છે. તમારી પ્રોફાઇલમાં જન્મતારીખ અને લગ્ન સ્થિતિ સાચી હોય તે તપાસો. · This section is only for an unmarried man (23+) or woman (21+) and their parents. Please check that the date of birth and marital status on the profile are right.")}</p>
        </Card>
      </div>
    );

  const without = d.family.filter((f) => !d.profiles.some((p) => p.person_id === f.id));
  return (
    <div className="space-y-5">
      <Title gu="લગ્ન વિષયક" en="Matrimony" sub="For our own families, with privacy first." />
      <Intro page="matrimony" />
      {err && <Alert>{err}</Alert>}

      <section className="space-y-3">
        <Heading>{"બાયોડેટા · Bio data"}</Heading>
        {d.profiles.map((p) => (
          <MyProfile key={p.person_id} p={p} onEdit={() => setEditing({ id: p.person_id, name: p.person_name, self: p.person_id === member.person_id, start: p })} onChanged={load} />
        ))}
        {without.map((f) => (
          <Card key={f.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{f.name} {f.age ? `· ${f.age}` : ""}</span>
              <Button onClick={() => setEditing({ id: f.id, name: f.name, self: f.self })}>{bi("+ બાયોડેટા ભરો · Fill in bio data")}</Button>
            </div>
            <p className="mt-1 text-xs text-muted">{bi("બાયોડેટા ભર્યા અને એડમિને તપાસ્યા પછી જ બીજા પ્રોફાઇલ દેખાશે. · Other profiles show only after the bio data is filled in and checked.")}</p>
          </Card>
        ))}
      </section>

      {d.can_browse && (
        <section className="space-y-3">
          <Heading>{"પ્રોફાઇલ જુઓ · Browse profiles"}</Heading>
          {list === null ? <Spinner /> : list.length === 0 ? <Empty page="matrimony" /> : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {list.map((c) => (
                <li key={c.id}>
                  <button onClick={() => setViewing(c.id)} className="w-full text-left">
                    <ProfileCard c={c} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {d.reviewer && queue && (
        <section className="space-y-3">
          <Heading>{`તપાસવાના બાયોડેટા · Bio data to check (${queue.length})`}</Heading>
          {queue.length === 0 && <p className="text-sm text-muted">{bi("હાલ કોઈ બાકી નથી. · Nothing waiting.")}</p>}
          {queue.map((q) => <Review key={q.person_id} q={q} onDone={load} />)}
        </section>
      )}
      {member.role === "superadmin" && <Reviewers />}
      {d.reviewer && <Parents />}

      {editing && (
        <Modal title={`બાયોડેટા · Bio data: ${editing.name}`} onClose={() => setEditing(null)}>
          <BioForm who={editing} min={d.min_age} onDone={() => { setEditing(null); load(); }} />
        </Modal>
      )}
      {viewing && (
        <Modal title="પ્રોફાઇલ · Profile" onClose={() => setViewing(null)}>
          <View id={viewing} onChanged={load} />
        </Modal>
      )}
      <HowItWorks page="matrimony" />
      {isAdmin(member) && !d.reviewer && <p className="text-xs text-muted">{bi("મેટ્રિમોની એડમિન સુપર એડમિન નક્કી કરે છે. · The super admin chooses the matrimony admins.")}</p>}
    </div>
  );
}

function ProfileCard({ c }: { c: CardT }) {
  return (
    <Card className="h-full hover:border-maroon-500">
      <div className="flex items-center justify-between">
        <span className="font-serif text-lg font-semibold text-maroon-800">{c.first_name}</span>
        <span className="text-sm">{c.age ? `${c.age} yrs` : ""}{c.height_cm ? ` · ${c.height_cm} cm` : ""}</span>
      </div>
      <div className="text-sm">{[c.education, c.work].filter(Boolean).join(" · ")}</div>
      <div className="text-sm text-muted">{[c.city, c.native ? bi(`${c.native.name_gu} · ${c.native.name_en}`) : null, c.gotra].filter(Boolean).map((x, i) => <span key={i}>{i ? " · " : ""}{x}</span>)}</div>
    </Card>
  );
}

function Details({ c }: { c: CardT }) {
  const rows: [string, string | undefined][] = [
    ["વિશે · About", c.about], ["શું શોધે છે · Looking for", c.looking_for], ["પરિવાર · Family", c.family_note],
    ["ભાઈ-બહેન · Brothers and sisters", c.siblings], ["જન્મ સમય અને સ્થળ · Birth time and place", [c.birth_time, c.birth_place].filter(Boolean).join(", ")],
    ["આવક · Income", c.income], ["આહાર · Diet", c.diet],
  ];
  return (
    <dl className="space-y-1 text-sm">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k}><dt className="inline font-semibold">{bi(k)}: </dt><dd className="inline">{v}</dd></div>
      ))}
    </dl>
  );
}

function Contact({ c }: { c?: { name?: string; phone?: string } }) {
  if (!c?.phone) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-green-50 p-2 text-sm">
      <span>✓ {c.name}</span>
      <a className="rounded-md border border-gold-300 px-3 py-1" href={telLink(c.phone)}>📞 {showPhone(c.phone)}</a>
      <a className="rounded-md border border-gold-300 px-3 py-1" href={waLink(c.phone)} target="_blank" rel="noreferrer">WhatsApp</a>
    </div>
  );
}

function MyProfile({ p, onEdit, onChanged }: { p: Mine; onEdit: () => void; onChanged: () => void }) {
  const [err, setErr] = useState("");
  const act = (path: string, body: object) => api(path, { method: "POST", body }).then(onChanged).catch((e) => setErr(e.message));
  const st = STATUS[p.status ?? "pending"] ?? STATUS.pending;
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{p.person_name}</span>
        <Badge tone={st[1]}>{st[0]}</Badge>
      </div>
      {p.review_note && p.status === "rejected" && <p className="mt-1 text-sm text-maroon-800">{p.review_note}</p>}
      <div className="mt-2"><ProfileCard c={p} /></div>
      {p.incoming.length > 0 && (
        <div className="mt-3">
          <div className="text-sm font-semibold">{bi("આવેલા રસ · Interests received")}</div>
          {p.incoming.map((i) => (
            <div key={i.profile.id} className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <span>{i.profile.first_name} · {i.profile.age}</span>
              {i.status === "sent" ? (
                <>
                  <Button kind="gold" onClick={() => act("/api/matrimony/interest", { action: "accept", mine: p.person_id, other: i.profile.id })}>{bi("સ્વીકારો · Accept")}</Button>
                  <Button kind="ghost" onClick={() => act("/api/matrimony/interest", { action: "decline", mine: p.person_id, other: i.profile.id })}>{bi("ના · Decline")}</Button>
                </>
              ) : <Badge tone="stone">{i.status}</Badge>}
              <Contact c={i.contact} />
            </div>
          ))}
        </div>
      )}
      {p.outgoing.length > 0 && (
        <div className="mt-3 text-sm">
          <div className="font-semibold">{bi("મોકલેલા રસ · Interests sent")}</div>
          {p.outgoing.map((i) => (
            <div key={i.profile.id} className="mt-1 flex flex-wrap items-center gap-2">
              <span>{i.profile.first_name} · {i.profile.age}</span> <Badge tone="stone">{i.status}</Badge> <Contact c={i.contact} />
            </div>
          ))}
        </div>
      )}
      {p.views.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer">{bi(`કોણે જોયું · Who viewed (${p.views.length})`)}</summary>
          <ul className="mt-1 text-muted">{p.views.map((v, k) => <li key={k}>{new Date(v.at).toLocaleDateString("en-IN")} · {v.by}</li>)}</ul>
        </details>
      )}
      {err && <Alert>{err}</Alert>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button kind="outline" onClick={onEdit}>{bi("બદલો · Edit")}</Button>
        <Button kind="ghost" onClick={() => act("/api/matrimony/hide", { person_id: p.person_id, hide: p.status !== "hidden" })}>
          {p.status === "hidden" ? bi("ફરી બતાવો · Show again") : bi("છુપાવો · Hide")}
        </Button>
        <Button kind="danger" onClick={() => act("/api/matrimony/hide", { person_id: p.person_id, delete: true })}>{bi("કાઢી નાખો · Delete")}</Button>
      </div>
    </Card>
  );
}

const FIELDS: [string, string, boolean, string?][] = [
  ["education", "ભણતર · Education", true],
  ["work", "કામ / વ્યવસાય · Work", true],
  ["city", "હાલનું શહેર · Present city", true],
  ["father_name", "પિતાનું નામ · Father's name", true],
  ["mother_name", "માતાનું નામ · Mother's name", true],
  ["family_note", "પરિવાર વિશે · About the family", true, "e.g. Father farmer, mother homemaker, one elder sister married"],
  ["about", "પોતાના વિશે · About them", true],
  ["looking_for", "કેવો જીવનસાથી · Looking for", true],
  ["contact_name", "કોનો સંપર્ક કરવો · Whom to contact", true, "e.g. Father, Rameshbhai"],
  ["siblings", "ભાઈ-બહેન · Brothers and sisters", false],
  ["birth_time", "જન્મ સમય · Birth time", false],
  ["birth_place", "જન્મ સ્થળ · Birth place", false],
  ["gotra", "ગોત્ર · Gotra", false],
  ["income", "આવક · Income", false],
  ["diet", "આહાર · Diet", false],
];

function BioForm({ who, min, onDone }: { who: { id: string; self: boolean; start?: Mine }; min: { M: number; F: number }; onDone: () => void }) {
  const s = who.start as unknown as Record<string, unknown> | undefined;
  const [v, setV] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = { birth_date: String(s?.birth_date ?? ""), height_cm: String(s?.height_cm ?? ""), contact_phone: String(s?.contact_phone ?? "") };
    FIELDS.forEach(([k]) => (o[k] = String((k === "gotra" ? s?.gotra_value : s?.[k]) ?? "")));
    return o;
  });
  const [showGotra, setShowGotra] = useState(!!who.start?.show_gotra);
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/api/matrimony/save", { method: "POST", body: { person_id: who.id, ...v, show_gotra: showGotra, consent } });
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="space-y-3">
      <p className="text-xs text-muted">{bi(`* વાળી બધી વિગતો જરૂરી છે. ઉંમર: યુવક ${min.M}+, યુવતી ${min.F}+. · Everything marked * is needed. Age: men ${min.M}+, women ${min.F}+.`)}</p>
      <Field label="જન્મતારીખ * · Date of birth *">
        <input type="date" className={inputCls} value={v.birth_date} onChange={set("birth_date")} required />
      </Field>
      <Field label="ઊંચાઈ (સેમી) * · Height (cm) *">
        <input type="number" min={120} max={230} className={inputCls} value={v.height_cm} onChange={set("height_cm")} required />
      </Field>
      {FIELDS.map(([k, label, req, hint]) => (
        <Field key={k} label={req ? label.replace(" · ", " * · ") + " *" : label} hint={hint}>
          {["family_note", "about", "looking_for"].includes(k) ? (
            <textarea className={inputCls} rows={3} value={v[k]} onChange={set(k)} required={req} />
          ) : (
            <input className={inputCls} value={v[k]} onChange={set(k)} required={req} />
          )}
        </Field>
      ))}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showGotra} onChange={(e) => setShowGotra(e.target.checked)} /> {bi("ગોત્ર બીજાને બતાવો · Show gotra to others")}
      </label>
      <Field label="સંપર્ક નંબર * · Contact number *" hint="બંને પક્ષ રસ સ્વીકારે પછી જ દેખાશે. · Shown only after both sides accept.">
        <input className={inputCls} inputMode="tel" value={v.contact_phone} onChange={set("contact_phone")} required />
      </Field>
      {!who.self && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
          {bi("મેં દીકરા/દીકરીને પૂછ્યું છે અને તેમની સંમતિ છે. · I have asked my son or daughter and they agree.")}
        </label>
      )}
      {err && <Alert>{err}</Alert>}
      <Button disabled={busy}>{bi("સાચવો અને તપાસ માટે મોકલો · Save and send for checking")}</Button>
    </form>
  );
}

function View({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [p, setP] = useState<Viewed | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ profile: Viewed }>("/api/matrimony/view", { query: { id } }).then((r) => setP(r.profile)).catch((e) => setErr(e.message));
  }, [id]);
  useEffect(load, [load]);
  if (err) return <Alert>{err}</Alert>;
  if (!p) return <Spinner />;
  const act = (action: string) =>
    api("/api/matrimony/interest", { method: "POST", body: { action, mine: p.viewer_pid, other: id } }).then(() => { load(); onChanged(); }).catch((e) => setErr(e.message));
  return (
    <div className="space-y-3">
      <ProfileCard c={p} />
      {p.warnings.map((w) => <Alert key={w} kind="info">{bi(WARN[w] ?? w)}</Alert>)}
      <Details c={p} />
      <Contact c={p.contact} />
      {p.viewer_pid && !p.my_interest && !p.their_interest && <Button onClick={() => act("send")}>{bi("💌 રસ બતાવો · Show interest")}</Button>}
      {p.my_interest === "sent" && <Badge>{bi("રસ મોકલ્યો, જવાબની રાહ · Interest sent, waiting")}</Badge>}
      {p.their_interest === "sent" && <Button kind="gold" onClick={() => act("accept")}>{bi("તેમનો રસ સ્વીકારો · Accept their interest")}</Button>}
      {p.watermark && <p className="text-center text-xs text-stone-400">{bi("જોનાર · Viewed by")} {p.watermark}</p>}
    </div>
  );
}

function Review({ q, onDone }: { q: CardT & { person_id: string; person_name: string; contact_phone?: string; self_joined: boolean }; onDone: () => void }) {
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
    api<{ people: ParentRow[] }>("/api/admin/matrimony-parents").then((r) => setRows(r.people)).catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  const save = (id: string, nos: string[]) =>
    api("/api/admin/matrimony-parents", { method: "POST", body: { person_id: id, parent_nos: nos } })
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
