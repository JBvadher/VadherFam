"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, type RegisterItem, type RegisterKind } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { showPhone, telLink, waLink } from "@/lib/format";
import { bi, NameText } from "@/lib/lang";
import { Alert, Badge, Button, Card, Field, inputCls, Modal, Spinner, Title } from "@/components/ui";
import SearchSelect from "@/components/SearchSelect";
import { ClearAll, LikelyTag, SearchInput } from "@/components/SearchBar";
import { Empty, HowItWorks, Intro } from "@/components/Guide";

const KINDS: Record<RegisterKind, { gu: string; en: string; sub: string; join: string; empty: string }> = {
  blood: { gu: "રક્તદાતા", en: "Blood donors", sub: "Members who have offered to give blood. Call them directly; please be kind and only call for real need.", join: "+ રક્તદાતા બનો · Offer to donate", empty: "No donors match yet." },
  volunteer: { gu: "સ્વયંસેવક", en: "Volunteers", sub: "People ready to help in an emergency: driving, hospital visits, paperwork and more. An admin calls each new volunteer; once approved, volunteers can also see the elder care list.", join: "+ સ્વયંસેવક બનો · Volunteer", empty: "No volunteers listed yet." },
  mentor: { gu: "માર્ગદર્શન", en: "Mentors", sub: "Members who will guide anyone, on studies, careers, business, farming, legal or government work, health and more. Call or WhatsApp them.", join: "+ માર્ગદર્શક બનો · Offer to mentor", empty: "No mentors listed yet." },
  elder: { gu: "વડીલ સંભાળ", en: "Elder care", sub: "Elders who would like a regular call or visit. Only volunteers and admins see this list.", join: "+ વડીલ ઉમેરો · Add an elder", empty: "No elders listed yet." },
};

type Data = { items: RegisterItem[]; family: { id: string; name: string }[]; blood_groups: string[]; can_see_elders: boolean };

function Registers() {
  const { ok } = useRequireMember();
  const raw = useSearchParams().get("kind") ?? "blood";
  const kind: RegisterKind = raw in KINDS ? (raw as RegisterKind) : "blood";
  const k = KINDS[kind];
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ city: "", blood_group: "", q: "" });
  const reqNo = useRef(0);
  const [editing, setEditing] = useState<Partial<RegisterItem> | null>(null);

  const load = useCallback(() => {
    setError("");
    const no = ++reqNo.current; // while typing, a slow older answer must not replace a newer one
    api<Data>("/api/registers", { query: { kind, ...filters } })
      .then((r) => no === reqNo.current && setData(r))
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [kind, filters]);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);

  if (!ok) return <Spinner />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu={k.gu} en={k.en} sub={k.sub} />
        {data && <Button onClick={() => setEditing({ active: true })}>{k.join}</Button>}
      </div>
      <Intro page={kind} />
      <Card>
        <ClearAll show={!!(filters.city || filters.blood_group || filters.q)} onClear={() => setFilters({ city: "", blood_group: "", q: "" })} />
        <div className="grid gap-2 sm:grid-cols-3">
          <SearchInput placeholder="શહેર / ગામ · City or village" value={filters.city} onChange={(city) => setFilters({ ...filters, city })} />
          {kind === "blood" ? (
            <SearchSelect value={filters.blood_group} onChange={(blood_group) => setFilters({ ...filters, blood_group })} placeholder="બધા બ્લડ ગ્રુપ · All blood groups"
              options={(data?.blood_groups ?? []).map((g) => ({ value: g, label: g }))} />
          ) : (
            <SearchInput placeholder="નામ, આવડત કે વિષય શોધો · Search names, skills or subjects" value={filters.q} onChange={(q) => setFilters({ ...filters, q })} />
          )}
        </div>
      </Card>
      {error && <Alert>{error}</Alert>}
      {!data && !error && <Spinner />}
      {data && data.items.length === 0 && <Empty page={kind} />}
      <ul className="grid gap-3 sm:grid-cols-2">
        {data && data.items.map((r) => (
          <li key={r.person_id}>
            {r.likely && <LikelyTag />}
            <ItemCard r={r} kind={kind} canCheck={data.can_see_elders} onEdit={() => setEditing(r)} onChanged={load} />
          </li>
        ))}
      </ul>
      {editing && data && (
        <Modal title={k.join.replace("+ ", "")} onClose={() => setEditing(null)}>
          <JoinForm kind={kind} start={editing} data={data} onDone={() => { setEditing(null); load(); }} />
        </Modal>
      )}
      <HowItWorks page={kind} />
    </div>
  );
}

function ItemCard({ r, kind, canCheck, onEdit, onChanged }: { r: RegisterItem; kind: RegisterKind; canCheck: boolean; onEdit: () => void; onChanged: () => void }) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const checkin = async () => {
    try {
      await api("/api/registers/checkin", { method: "POST", body: { person_id: r.person_id, note } });
      setNote("");
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Card className={r.active ? "" : "opacity-60"}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold">
            <NameText gu={r.name ?? ""} en={r.name_en} />
          </div>
          <div className="text-sm text-muted">{r.city}</div>
        </div>
        {kind === "blood" && <span className="rounded-lg bg-maroon-700 px-2 py-1 font-bold text-white">{r.blood_group}</span>}
        {!r.active && <Badge tone="stone">{bi("બંધ · Paused")}</Badge>}
        {r.admin && <Badge tone="maroon">{bi("એડમિન · Admin")}</Badge>}
        {kind === "volunteer" && r.approved && !r.admin && <Badge tone="green">{bi("✓ એડમિન દ્વારા ચકાસાયેલ · Checked by an admin")}</Badge>}
        {kind === "volunteer" && !r.approved && r.can_edit && <Badge tone="stone">{bi("એડમિનની મંજૂરી બાકી · Waiting for an admin")}</Badge>}
      </div>
      {r.skills && <p className="mt-2 text-sm">{r.skills}</p>}
      {r.subjects && <p className="mt-2 text-sm">{r.subjects}</p>}
      {r.needs && <p className="mt-2 text-sm">{r.needs}</p>}
      {r.note && <p className="mt-1 text-sm text-muted">{r.note}</p>}
      {r.last_donated && <p className="mt-1 text-xs text-muted">Last gave blood: {new Date(r.last_donated).toLocaleDateString("en-IN")}</p>}
      {r.contact && (
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <a className="rounded-md border border-gold-300 px-3 py-1 hover:bg-gold-100" href={telLink(r.contact)}>
            📞 {r.contact_name ? `${r.contact_name} · ` : ""}
            {showPhone(r.contact)}
          </a>
          <a className="rounded-md border border-gold-300 px-3 py-1 hover:bg-gold-100" href={waLink(r.contact)} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </div>
      )}
      {kind === "elder" && (
        <div className="mt-3 border-t border-gold-100 pt-2 text-sm">
          <div className="mb-1 font-semibold">{bi("મુલાકાત · Check-ins")}</div>
          {(r.checkins ?? []).length === 0 && <p className="text-muted">No check-ins yet.</p>}
          <ul className="space-y-1">
            {r.checkins?.map((c, i) => (
              <li key={i}>
                <span className="text-xs text-muted">{new Date(c.at).toLocaleDateString("en-IN")}</span> · {c.by}: {c.note}
              </li>
            ))}
          </ul>
          {canCheck && <div className="mt-2 flex gap-2">
            <input className={inputCls} placeholder="e.g. Called, all well" value={note} onChange={(e) => setNote(e.target.value)} />
            <Button kind="gold" onClick={checkin} disabled={!note.trim()}>
              {bi("નોંધો · Note")}
            </Button>
          </div>}
          {err && <Alert>{err}</Alert>}
        </div>
      )}
      {r.can_edit && (
        <button onClick={onEdit} className="mt-3 text-sm text-maroon-700 underline">
          {bi("બદલો · Edit or pause")}
        </button>
      )}
    </Card>
  );
}

function JoinForm({ kind, start, data, onDone }: { kind: RegisterKind; start: Partial<RegisterItem>; data: Data; onDone: () => void }) {
  const [v, setV] = useState({
    person_id: start.person_id ?? data.family[0]?.id ?? "",
    city: start.city ?? "", contact: start.contact ?? "", contact_name: start.contact_name ?? "", note: start.note ?? "",
    skills: start.skills ?? "", subjects: start.subjects ?? "", needs: start.needs ?? "",
    blood_group: start.blood_group ?? "", last_donated: start.last_donated ?? "", active: start.active ?? true,
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV({ ...v, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await api("/api/registers/save", { method: "POST", body: { kind, ...v } });
      onDone();
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    await api("/api/registers/remove", { method: "POST", body: { kind, person_id: v.person_id } }).catch((x) => setErr(x.message));
    onDone();
  };
  const people = start.person_id && !data.family.some((f) => f.id === start.person_id) ? [{ id: start.person_id, name: start.name ?? "" }, ...data.family] : data.family;
  return (
    <form onSubmit={save} className="space-y-3">
      <Field label="કોણ · Who">
        <select className={inputCls} value={v.person_id} onChange={set("person_id")} disabled={!!start.person_id}>
          {people.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </Field>
      {kind === "blood" && (
        <>
          <Field label="બ્લડ ગ્રુપ · Blood group">
            <select className={inputCls} value={v.blood_group} onChange={set("blood_group")} required>
              <option value="">—</option>
              {data.blood_groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </Field>
          <Field label="છેલ્લે રક્તદાન · Last gave blood (optional)">
            <input type="date" className={inputCls} value={v.last_donated} onChange={set("last_donated")} />
          </Field>
        </>
      )}
      {kind === "volunteer" && (
        <Field label="કેવી રીતે મદદ કરી શકો · How you can help" hint="e.g. driving, hospital visits, paperwork, cooking for events">
          <input className={inputCls} value={v.skills} onChange={set("skills")} required />
        </Field>
      )}
      {kind === "mentor" && (
        <Field label="વિષય · What you can guide on" hint="e.g. CA, NEET, starting a business, farming, property papers, government jobs">
          <input className={inputCls} value={v.subjects} onChange={set("subjects")} required />
        </Field>
      )}
      {kind === "elder" && (
        <Field label="જરૂરિયાત · What would help" hint="e.g. lives alone, a weekly call, help with medicines">
          <textarea className={inputCls} rows={2} value={v.needs} onChange={set("needs")} />
        </Field>
      )}
      <Field label="શહેર / ગામ · City or village">
        <input className={inputCls} value={v.city} onChange={set("city")} required />
      </Field>
      <Field label="સંપર્ક નંબર · Number to call" hint={kind === "elder" ? "A family member's number is best." : "Shown to members on this list."}>
        <input className={inputCls} inputMode="tel" value={v.contact} onChange={set("contact")} required />
      </Field>
      {kind === "elder" && (
        <Field label="સંપર્ક વ્યક્તિ · Contact person (optional)">
          <input className={inputCls} value={v.contact_name} onChange={set("contact_name")} />
        </Field>
      )}
      <Field label="નોંધ · Note (optional)">
        <input className={inputCls} value={v.note} onChange={set("note")} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={v.active} onChange={set("active")} />
        {bi("યાદીમાં બતાવો · Show on the list (untick to pause)")}
      </label>
      {err && <Alert>{err}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "…" : bi("સાચવો · Save")}
        </Button>
        {start.person_id && (
          <Button type="button" kind="ghost" onClick={remove}>
            {bi("યાદીમાંથી કાઢો · Remove from list")}
          </Button>
        )}
      </div>
    </form>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <Registers />
    </Suspense>
  );
}
