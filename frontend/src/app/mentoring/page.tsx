"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api, handleAuthError } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { showPhone, telLink, waLink } from "@/lib/format";
import { bi, NameText } from "@/lib/lang";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, Modal, Spinner, Title } from "@/components/ui";
import PersonPicker from "@/components/PersonPicker";
import { Empty, HowItWorks, Intro } from "@/components/Guide";

type Who = { id?: string; no?: number; name?: string; name_en?: string };
type Note = { at: string; by: "mentor" | "student"; text: string };
type Item = {
  id: string; status: "pending" | "accepted" | "declined" | "closed" | "withdrawn"; topic: string; message: string;
  created_at: string; answered_at?: string; answer_note?: string; closed_at?: string; close_note?: string; promise?: string;
  student: Who; mentor: Who; i_am_mentor: boolean; i_am_student: boolean; notes: Note[];
  student_contact?: string; mentor_contact?: string;
};
type Data = { items: Item[]; family: { id: string; name: string }[]; promise: string; all?: Item[] };

const STATUS: Record<Item["status"], [string, "gold" | "green" | "stone" | "maroon"]> = {
  pending: ["જવાબની રાહ · Waiting for an answer", "gold"],
  accepted: ["ચાલુ · Mentoring", "green"],
  declined: ["ના પાડી · Declined", "stone"],
  closed: ["પૂરું · Completed", "stone"],
  withdrawn: ["પાછું ખેંચ્યું · Withdrawn", "stone"],
};

function Mentoring() {
  const { ok } = useRequireMember();
  const params = useSearchParams();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState(params.get("ask") === "1");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => {
    api<Data>("/api/mentoring").then(setData).catch((e) => handleAuthError(e) || setErr(e.message));
  }, []);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);
  if (!ok) return <Spinner />;

  const asMentor = data?.items.filter((i) => i.i_am_mentor) ?? [];
  const asStudent = data?.items.filter((i) => i.i_am_student && !i.i_am_mentor) ?? [];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu="માર્ગદર્શન" en="Mentoring" sub="Anyone can ask, on any topic; mentors accept and take responsibility." />
        <div className="flex gap-2">
          <Link href="/registers/?kind=mentor" className="rounded-lg border border-maroon-700 px-4 py-2 text-sm font-semibold text-maroon-700 hover:bg-maroon-50">
            {bi("માર્ગદર્શકો · Mentor list")}
          </Link>
          <Button onClick={() => setAsking(true)}>{bi("+ માર્ગદર્શન માગો · Ask for a mentor")}</Button>
        </div>
      </div>
      <Intro page="mentoring" />
      {notice && <Alert kind="ok">{notice}</Alert>}
      {err && <Alert>{err}</Alert>}
      {!data && !err && <Spinner />}
      {data && asMentor.length > 0 && (
        <section className="space-y-3">
          <Heading>{`હું માર્ગદર્શક છું · People who asked me (${asMentor.length})`}</Heading>
          {asMentor.map((i) => <ItemCard key={i.id} i={i} promise={data.promise} onChanged={load} />)}
        </section>
      )}
      {data && (
        <section className="space-y-3">
          <Heading>{"મારી વિનંતીઓ · My requests"}</Heading>
          {asStudent.length === 0 ? (
            <Empty page="mentoring">
              <Button onClick={() => setAsking(true)}>{bi("+ માર્ગદર્શન માગો · Ask for a mentor")}</Button>
            </Empty>
          ) : (
            asStudent.map((i) => <ItemCard key={i.id} i={i} promise={data.promise} onChanged={load} />)
          )}
        </section>
      )}
      {data?.all && data.all.length > 0 && (
        <section className="space-y-3">
          <Heading>{`એડમિન: બધી ચાલુ જોડી · Admin: all open mentoring (${data.all.length})`}</Heading>
          <ul className="divide-y divide-gold-100 rounded-xl border border-gold-300/60 bg-white text-sm">
            {data.all.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span>
                  #{i.student.no} <NameText gu={i.student.name ?? ""} en={i.student.name_en} /> → #{i.mentor.no} <NameText gu={i.mentor.name ?? ""} en={i.mentor.name_en} />
                  <span className="text-muted"> · {i.topic}</span>
                </span>
                <Badge tone={STATUS[i.status][1]}>{STATUS[i.status][0]}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
      {asking && data && (
        <Modal title="માર્ગદર્શન માગો · Ask for a mentor" onClose={() => setAsking(false)}>
          <AskForm family={data.family} onDone={() => { setAsking(false); setNotice("Request sent. You'll see the answer here."); load(); }} />
        </Modal>
      )}
      <HowItWorks page="mentoring" />
    </div>
  );
}

function Contact({ label, phone }: { label: string; phone?: string }) {
  if (!phone) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold">{bi(label)}</span>
      <a className="rounded-md border border-gold-300 px-3 py-1 hover:bg-gold-100" href={telLink(phone)}>📞 {showPhone(phone)}</a>
      <a className="rounded-md border border-gold-300 px-3 py-1 hover:bg-gold-100" href={waLink(phone)} target="_blank" rel="noreferrer">WhatsApp</a>
    </div>
  );
}

function ItemCard({ i, promise, onChanged }: { i: Item; promise: string; onChanged: () => void }) {
  const [note, setNote] = useState("");
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const post = async (path: string, body: object) => {
    setBusy(true);
    setErr("");
    try {
      await api(path, { method: "POST", body: { id: i.id, ...body } });
      setNote("");
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-maroon-800">{i.topic}</div>
          <div className="text-sm">
            {bi("પૂછનાર · Asked by")}: <NameText gu={i.student.name ?? ""} en={i.student.name_en} /> · {bi("માર્ગદર્શક · Mentor")}: <NameText gu={i.mentor.name ?? ""} en={i.mentor.name_en} />
          </div>
          <div className="text-xs text-muted">{new Date(i.created_at).toLocaleDateString("en-IN")}</div>
        </div>
        <Badge tone={STATUS[i.status][1]}>{STATUS[i.status][0]}</Badge>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm">{i.message}</p>
      {i.answer_note && <p className="mt-2 text-sm text-muted">{bi("માર્ગદર્શકનો જવાબ · Mentor's note")}: {i.answer_note}</p>}
      {i.status === "accepted" && (
        <div className="mt-3 space-y-2 rounded-lg bg-green-50 p-3">
          <p className="text-xs text-green-900">✓ {bi("માર્ગદર્શકે જવાબદારી લીધી છે · The mentor has taken responsibility")}: “{i.promise}”</p>
          {i.i_am_student && <Contact label="માર્ગદર્શક · Mentor" phone={i.mentor_contact} />}
          {i.i_am_mentor && <Contact label="પૂછનાર / પરિવાર · The person asking or family" phone={i.student_contact} />}
        </div>
      )}
      {i.notes.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-gold-100 pt-2 text-sm">
          {i.notes.map((n, k) => (
            <li key={k}>
              <span className="text-xs text-muted">{new Date(n.at).toLocaleDateString("en-IN")} · {n.by === "mentor" ? bi("માર્ગદર્શક · Mentor") : bi("પૂછનાર · Asked by")}</span>: {n.text}
            </li>
          ))}
        </ul>
      )}
      {i.close_note && <p className="mt-2 text-sm text-muted">{bi("અંતિમ નોંધ · Closing note")}: {i.close_note}</p>}
      {err && <div className="mt-2"><Alert>{err}</Alert></div>}

      {i.status === "pending" && i.i_am_mentor && (
        <div className="mt-3 space-y-2 border-t border-gold-100 pt-3">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            <span>{promise}</span>
          </label>
          <input className={inputCls} placeholder="નોંધ (ના પાડો તો જરૂરી) · Note (needed if you decline)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button disabled={!agree || busy} onClick={() => post("/api/mentoring/answer", { decision: "accept", promise: true, note })}>
              {bi("✓ સ્વીકારું છું અને જવાબદારી લઉં છું · I accept and take responsibility")}
            </Button>
            <Button kind="outline" disabled={!note.trim() || busy} onClick={() => post("/api/mentoring/answer", { decision: "decline", note })}>
              {bi("ના પાડો · Decline")}
            </Button>
          </div>
          <p className="text-xs text-muted">{bi("સ્વીકારશો તો તમારો નંબર પૂછનાર અને તેમના પરિવારને દેખાશે. · If you accept, the person asking and their family will see your number.")}</p>
        </div>
      )}
      {i.status === "pending" && i.i_am_student && !i.i_am_mentor && (
        <div className="mt-3">
          <Button kind="ghost" disabled={busy} onClick={() => post("/api/mentoring/close", {})}>{bi("વિનંતી પાછી ખેંચો · Withdraw request")}</Button>
        </div>
      )}
      {i.status === "accepted" && (
        <div className="mt-3 space-y-2 border-t border-gold-100 pt-3">
          <input className={inputCls} placeholder="આજની વાતચીતની નોંધ, કે અંતિમ નોંધ · Note on today's talk, or a closing note" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button kind="gold" disabled={!note.trim() || busy} onClick={() => post("/api/mentoring/note", { note })}>{bi("નોંધ ઉમેરો · Add note")}</Button>
            <Button kind="outline" disabled={!note.trim() || busy} onClick={() => post("/api/mentoring/close", { note })}>{bi("પૂરું કરો · Mark completed")}</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function AskForm({ family, onDone }: { family: { id: string; name: string }[]; onDone: () => void }) {
  const [student, setStudent] = useState(family[0]?.id ?? "");
  const [mentor, setMentor] = useState<{ id: string; full_name: string } | null>(null);
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentor) return setErr("Please find and choose the person to ask.");
    setBusy(true);
    setErr("");
    try {
      await api("/api/mentoring/request", { method: "POST", body: { student_pid: student, mentor_pid: mentor.id, topic, message } });
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={send} className="space-y-3">
      <Field label="કોના માટે · Who needs guidance">
        <select className={inputCls} value={student} onChange={(e) => setStudent(e.target.value)}>
          {family.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
      </Field>
      <Field label="કોને પૂછવું · Whom to ask" hint="નામ કે વ્યવસાય (જેમ કે CA, ડૉક્ટર) લખી શોધો. · Search by name or profession (e.g. CA, doctor).">
        {mentor ? (
          <div className="flex items-center justify-between rounded-lg border border-gold-300 bg-white p-2 text-sm">
            <span>{mentor.full_name}</span>
            <button type="button" className="text-maroon-700 underline" onClick={() => setMentor(null)}>{bi("બદલો · Change")}</button>
          </div>
        ) : (
          <PersonPicker members onPick={(h) => setMentor(h)} />
        )}
      </Field>
      <Field label="શેમાં મદદ જોઈએ · What you need help with">
        <input className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Choosing a course after 12th" required />
      </Field>
      <Field label="સંદેશ · Message">
        <textarea className={inputCls} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required />
      </Field>
      {err && <Alert>{err}</Alert>}
      <Button disabled={busy}>{bi("વિનંતી મોકલો · Send request")}</Button>
    </form>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <Mentoring />
    </Suspense>
  );
}
