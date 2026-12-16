"use client";

import { useCallback, useEffect, useState } from "react";
import { api, handleAuthError, isAdmin } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { MARITAL, showPhone, telLink, waLink } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, LinkButton, Modal, Spinner, Title } from "@/components/ui";
import { Empty, HowItWorks, Intro } from "@/components/Guide";
import { Details, ProfileCard, type CardT } from "@/components/MatrimonyCards";

type Interest = { profile: CardT; status: string; at: string; mine: string; contact?: { name?: string; phone?: string } };
type Mine = CardT & {
  person_id: string; person_name: string; show_gotra: boolean; gotra_value?: string; contact_name?: string; contact_phone?: string; review_note?: string;
  father_name?: string; mother_name?: string; birth_date?: string;
  views: { at: string; by: string }[]; incoming: Interest[]; outgoing: Interest[];
};
type MineData = {
  visible: boolean; profiles: Mine[]; family: { id: string; name: string; gender: string; age: number | null; birth_date: string; self: boolean }[];
  can_browse: boolean; reviewer: boolean; min_age: { M: number; F: number }; why_not?: string[];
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

function whyText(code: string, min: { M: number; F: number }): string {
  if (code === "not_linked") return "તમારું લોગિન હજી પરિવાર યાદીમાં તમારા નામ સાથે જોડાયેલું નથી. ‘મારું ખાતું’ ખોલો. · Your login isn't linked to your name in the family list yet. Open My account.";
  if (code.startsWith("status_")) {
    const st = code.slice(7);
    const [g, e] = (MARITAL[st] ?? `${st} · ${st}`).split(" · ");
    return `તમારી પ્રોફાઇલમાં લગ્ન સ્થિતિ "${g}" છે; આ વિભાગ અપરણિત લોકો માટે છે. · Your profile says "${e}"; this section is for unmarried people.`;
  }
  if (code === "no_gender") return "તમારી પ્રોફાઇલમાં પુરુષ / સ્ત્રી નોંધાયેલું નથી. · Your profile doesn't say male or female.";
  if (code === "no_birth") return "તમારી પ્રોફાઇલમાં જન્મતારીખ કે જન્મવર્ષ નથી, તેથી ઉંમર ખબર નથી. · Your profile has no date or year of birth, so the site can't tell your age.";
  if (code === "too_young_M") return `યુવકો માટે ઓછામાં ઓછી ${min.M} વર્ષની ઉંમર જોઈએ. · Men need to be at least ${min.M}.`;
  if (code === "too_young_F") return `યુવતીઓ માટે ઓછામાં ઓછી ${min.F} વર્ષની ઉંમર જોઈએ. · Women need to be at least ${min.F}.`;
  if (code === "no_child") return `તમારા કોઈ દીકરા (${min.M}+) કે દીકરી (${min.F}+) અપરણિત તરીકે તમારી સાથે જોડાયેલા નથી. · No unmarried son (${min.M}+) or daughter (${min.F}+) is linked to you as their parent.`;
  return code;
}

export default function MatrimonyPage() {
  const { ok, member } = useRequireMember();
  const [d, setD] = useState<MineData | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; self: boolean; start?: Mine } | null>(null);
  const [list, setList] = useState<CardT[] | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = useCallback(() => {
    api<MineData>("/api/matrimony/mine")
      .then((r) => {
        setD(r);
        if (r.can_browse) api<{ profiles: CardT[] }>("/api/matrimony/browse").then((b) => setList(b.profiles)).catch(() => setList([]));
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
          <p>{bi(`આ વિભાગ ફક્ત અપરણિત યુવક (${d.min_age.M}+) કે યુવતી (${d.min_age.F}+) અને તેમના માતા-પિતા માટે છે, જેથી કોઈની વિગતો બીજા ન જુએ. · This section is only for an unmarried man (${d.min_age.M}+) or woman (${d.min_age.F}+) and their parents, so nobody else sees their details.`)}</p>
        </Card>
        <Card>
          <Heading>{"તમને કેમ દેખાતું નથી · Why you can't see it"}</Heading>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {(d.why_not ?? []).map((w) => <li key={w}>{bi(whyText(w, d.min_age))}</li>)}
          </ul>
          <p className="mt-3 text-sm text-muted">{bi("કંઈ ખોટું લાગે તો પ્રોફાઇલમાં જન્મતારીખ, જાતિ અને લગ્ન સ્થિતિ સુધારો, કે એડમિનને જણાવો. માતા-પિતાનું નામ ખૂટતું હોય તો મેટ્રિમોની એડમિન તે જોડી શકે છે. · If something is wrong, fix the date of birth, gender or marital status on the profile, or tell an admin. If a parent link is missing, a matrimony admin can set it.")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <LinkButton href={member.person_id ? `/edit/?id=${member.person_id}` : "/me/"} kind="outline">{bi("✎ મારી વિગતો તપાસો · Check my details")}</LinkButton>
          </div>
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

      {d.reviewer && (
        <Card>
          <p className="text-sm">{bi("બાયોડેટા તપાસવા અને માતા-પિતા નક્કી કરવા એડમિન પેનલમાં જાઓ. · To check bio data and set parents, open the Admin panel.")}</p>
          <div className="mt-2"><LinkButton href="/admin/#matrimony" kind="outline">{bi("એડમિન: લગ્ન વિષયક · Admin: Matrimony")}</LinkButton></div>
        </Card>
      )}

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

