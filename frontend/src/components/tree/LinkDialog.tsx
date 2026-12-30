"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { age } from "@/lib/format";
import { bi, NameText } from "@/lib/lang";
import { placeLabel, searchNames, within, type As, type Index, type Places, type Rec } from "@/lib/tree";
import { SearchInput } from "@/components/SearchBar";
import SearchSelect from "@/components/SearchSelect";
import { Alert, Button, Field, inputCls, Modal } from "@/components/ui";

export type Move = { id: string; parent_pid: string; as?: As; forefather?: { name: string; father: string }; text?: string };
export type Acts = {
  /** Each returns an error message, or "" when it worked. */
  move: (m: Move[]) => Promise<string>;
  reset: (id: string) => Promise<string>;
  forefather: (body: { above?: string; id?: string; name?: string; father?: string; remove?: boolean }) => Promise<string>;
  place: (r: Rec, city: string, wholeFamily: boolean) => Promise<string>;
};

const WHY: Record<string, string> = {
  name: "પિતાનું નામ મળે છે · father's name matches",
  native: "વતન એક જ · same native village",
  age: "ઉંમર બંધબેસે છે · ages fit",
};
const ISSUES: Record<string, string> = {
  parent_young: "ઉપરની વ્યક્તિ માતા-પિતા હોવા માટે બહુ નાની છે. · The person above is too young to be a parent.",
  parent_old: "ઉપરની વ્યક્તિ અને આમની ઉંમરમાં બહુ મોટો ફેર છે. · The age gap to the person above is very large.",
  gender: "નામ અને પુરુષ/સ્ત્રી મેળ ખાતા નથી. વિગતો બદલીને સુધારો. · The name doesn't fit male/female. Correct it in Edit details.",
};

export function PersonLine({ r, places }: { r: Rec; places: Places }) {
  const father = r.up && r.kind === "child" ? r.up.n : null;
  return (
    <span>
      <b className="text-maroon-800"><NameText gu={r.n.name} en={r.n.name_en} /></b>
      <span className="block text-xs text-muted">
        {r.n.no != null && `#${r.n.no} `}
        {r.n.forefather && bi("ઉમેરેલા વડવા · Added forefather")} {r.n.birth_year ? age(r.n.birth_year) : ""}
        {r.n.place && <> 📍 {bi(placeLabel(places, r.n.place))}</>}
        {father && <> ↑ <NameText gu={father.name} en={father.name_en} /></>}
      </span>
    </span>
  );
}

const box = "w-full rounded-lg border border-gold-300 bg-white p-2 text-left hover:bg-gold-100/60";

/** Where does this person or family belong? Admins change it; members send the same thing as a suggestion. */
export default function LinkDialog({ ix, places, id, target, manage, acts, onPick, onClose }: {
  ix: Index; places: Places; id: string; target?: string; manage: boolean; acts: Acts; onPick: () => void; onClose: () => void;
}) {
  const me = ix.by.get(id);
  const [to, setTo] = useState<string | undefined>(target);
  const [as, setAs] = useState<As>(me?.kind === "spouse" ? "spouse" : "child");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [part, setPart] = useState<"" | "forefather" | "brothers" | "place">("");
  const goal = to ? ix.by.get(to) : undefined;
  const found = useMemo(() => {
    if (!q.trim()) return [];
    const m = searchNames(ix, q);
    return ix.list
      .map((r, i) => ({ r, m: m[i] }))
      .filter((x) => x.m && !within(ix, x.r.n.id, id))
      .sort((a, b) => b.m - a.m || Number(b.r.clan === me?.clan) - Number(a.r.clan === me?.clan))
      .slice(0, 25);
  }, [ix, q, id, me?.clan]);
  if (!me) return null;
  const n = me.n;
  const run = async (f: Promise<string>) => {
    setBusy(true);
    setErr("");
    const e = await f;
    setBusy(false);
    if (e) setErr(e);
    else onClose();
  };
  const move = (m: Omit<Move, "id">) => run(acts.move([{ id, ...m, text: note.trim() || undefined }]));

  if (goal) {
    const needsFather = as === "sibling" && !goal.up;
    return (
      <Modal title="ક્યાં જોડવું? · Where do they belong?" onClose={onClose}>
        <Chosen key={goal.n.id} me={me} goal={goal} places={places} as={as} setAs={setAs} needsFather={needsFather} busy={busy} manage={manage} note={note} setNote={setNote}
          onSave={(f) => move({ parent_pid: goal.n.id, as, forefather: f })} onBack={() => { setTo(undefined); setErr(""); }} />
        {err && <div className="mt-3"><Alert>{err}</Alert></div>}
      </Modal>
    );
  }

  return (
    <Modal title="આ પરિવાર કે વ્યક્તિને જોડો · Link this person or family" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div className="rounded-lg bg-gold-100/60 p-2">
          <PersonLine r={me} places={places} />
          {me.size > 1 && <p className="mt-1 text-xs">{bi(`તેમની નીચેના બધા (${me.size} લોકો) સાથે ખસે છે. · Everyone below moves too (${me.size} people).`)}</p>}
        </div>
        {n.issues?.map((i) => <Alert key={i} kind="info">⚠️ {bi(ISSUES[i])}</Alert>)}

        {me.up && (
          <section>
            <p className="mb-1 font-semibold">{bi(me.kind === "spouse" ? "હાલમાં આમનાં પતિ/પત્ની · Now shown as wife/husband of" : "હાલમાં આમની નીચે · Now under")}</p>
            <div className="rounded-lg border border-gold-300 bg-white p-2"><PersonLine r={me.up} places={places} /></div>
            {manage && (
              <div className="mt-2 flex flex-wrap gap-2">
                {n.link === "likely" && <Button disabled={busy} onClick={() => move({ parent_pid: me.up!.n.id, as: "child" })}>{"✓ સાચું છે · ✓ This is right"}</Button>}
                <Button kind="outline" disabled={busy} onClick={() => move({ parent_pid: "" })}>
                  {n.link === "likely" ? "✕ ખોટું છે, અલગ રાખો · ✕ Not right, keep apart" : "અલગ કરો · Take out, on their own"}
                </Button>
              </div>
            )}
          </section>
        )}

        {!!n.suggest?.length && (
          <section>
            <p className="mb-1 font-semibold">{bi("કદાચ આમના સંતાન · May be the child of")}</p>
            <ul className="space-y-1">
              {n.suggest.map((s) => {
                const r = ix.by.get(s.id);
                return r && (
                  <li key={s.id}>
                    <button type="button" className={box} onClick={() => { setAs("child"); setTo(s.id); }}>
                      <PersonLine r={r} places={places} />
                      <span className="mt-1 flex flex-wrap gap-1">{s.why.map((w) => <span key={w} className="rounded-full bg-green-50 px-2 text-[11px] text-green-800">✓ {bi(WHY[w])}</span>)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {manage && !!n.brothers?.length && !me.up && (part === "brothers"
          ? <Brothers me={me} ix={ix} places={places} busy={busy} onSave={(moves) => run(acts.move(moves))} />
          : (
            <button type="button" className={box} onClick={() => setPart("brothers")}>
              <b className="text-maroon-800">{bi(`👥 ${n.brothers.length} પરિવારમાં પિતાનું નામ આ જ છે · 👥 ${n.brothers.length} more with the same father's name`)}</b>
              <span className="block text-xs text-muted">{bi("ભાઈઓ હોય તો પિતાનું નામ ઉમેરીને એક સાથે જોડો. · If they are brothers, add the father and join them in one go.")}</span>
            </button>
          ))}

        <section>
          <p className="mb-1 font-semibold">{bi("બીજી વ્યક્તિ પસંદ કરો · Choose someone else")}</p>
          <SearchInput value={q} onChange={setQ} placeholder="નામ કે #નંબર · Name or #number" />
          {q.trim() && (
            <ul className="mt-1 max-h-60 space-y-1 overflow-y-auto">
              {!found.length && <li className="p-2 text-muted">{bi("કોઈ મળ્યું નહીં. · No one found.")}</li>}
              {found.map(({ r, m }) => (
                <li key={r.n.id}>
                  <button type="button" className={box} onClick={() => setTo(r.n.id)}>
                    <PersonLine r={r} places={places} />
                    {m === 1 && <span className="text-[11px] text-amber-800">{bi("મળતું નામ · similar name")}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="mt-2 text-maroon-700 underline" onClick={onPick}>{bi("👆 અથવા વૃક્ષમાં વ્યક્તિને દબાવીને પસંદ કરો · 👆 Or pick them by pressing their box in the tree")}</button>
        </section>

        {manage && (
          <section className="space-y-2 border-t border-gold-300/60 pt-3">
            <div className="flex flex-wrap gap-2">
              {me.kind !== "spouse" && <Button kind="ghost" onClick={() => setPart(part === "forefather" ? "" : "forefather")}>{n.forefather ? "✎ નામ બદલો · ✎ Rename" : "＋ ઉપર વડવા ઉમેરો · ＋ Add a forefather above"}</Button>}
              {n.forefather && <Button kind="ghost" onClick={() => setPart(part === "brothers" ? "" : "brothers")}>{"＋ ઉપર વડવા ઉમેરો · ＋ Add a forefather above"}</Button>}
              {n.forefather && <Button kind="danger" disabled={busy} onClick={() => run(acts.forefather({ id, remove: true }))}>{"કાઢી નાખો · Remove"}</Button>}
              {!n.forefather && <Button kind="ghost" onClick={() => setPart(part === "place" ? "" : "place")}>{"📍 ક્યાં રહે છે · 📍 Where they live"}</Button>}
              {!n.forefather && <Link className="px-4 py-2 font-semibold text-maroon-700 hover:underline" href={`/edit/?id=${encodeURIComponent(id)}`}>{bi("✎ વિગતો બદલો · ✎ Edit details")}</Link>}
              {(n.link === "admin" || n.link === "alone") && <Button kind="ghost" disabled={busy} onClick={() => run(acts.reset(id))}>{"↺ યાદી પ્રમાણે પાછું · ↺ Back to the lists"}</Button>}
            </div>
            {part === "forefather" && (
              <FatherForm start={n.forefather ? { name: "", father: "" } : { name: n.father ?? "", father: "" }} busy={busy}
                onSave={(f) => run(acts.forefather(n.forefather ? { id, ...f } : { above: id, ...f }))} />
            )}
            {part === "brothers" && n.forefather && <FatherForm start={{ name: "", father: "" }} busy={busy} onSave={(f) => run(acts.forefather({ above: id, ...f }))} />}
            {part === "place" && <PlaceForm me={me} places={places} busy={busy} onSave={(c, w) => run(acts.place(me, c, w))} />}
          </section>
        )}
        {err && <Alert>{err}</Alert>}
      </div>
    </Modal>
  );
}

function Chosen({ me, goal, places, as, setAs, needsFather, busy, manage, note, setNote, onSave, onBack }: {
  me: Rec; goal: Rec; places: Places; as: As; setAs: (a: As) => void; needsFather: boolean; busy: boolean; manage: boolean;
  note: string; setNote: (s: string) => void; onSave: (f?: { name: string; father: string }) => void; onBack: () => void;
}) {
  const [f, setF] = useState({ name: goal.n.father ?? me.n.father ?? "", father: "" });
  const kinds: [As, string][] = [
    ["child", "તેમના દીકરા / દીકરી · Their son or daughter"],
    ["sibling", "તેમના ભાઈ / બહેન · Their brother or sister"],
    ["spouse", "તેમનાં પત્ની / પતિ · Their wife or husband"],
  ];
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-lg bg-gold-100/60 p-2"><PersonLine r={me} places={places} /></div>
      <fieldset className="space-y-1">
        {kinds.map(([v, label]) => (
          <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 ${as === v ? "border-maroon-700 bg-maroon-50 font-semibold" : "border-gold-300 bg-white"}`}>
            <input type="radio" name="as" checked={as === v} onChange={() => setAs(v)} /> <span>{bi(label)}</span>
          </label>
        ))}
      </fieldset>
      <div className="rounded-lg border border-gold-300 bg-white p-2"><PersonLine r={goal} places={places} /></div>
      {needsFather && (
        <div className="space-y-2 rounded-lg border border-dashed border-gold-500 p-2">
          <p>{bi("બંનેના પિતા યાદીમાં નથી, એટલે તેમનું નામ ઉમેરો. · Their father isn't in the lists, so add his name.")}</p>
          <FatherFields f={f} setF={setF} />
        </div>
      )}
      {!manage && <Field label="નોંધ (મરજિયાત) · Note (optional)"><textarea rows={2} className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || (needsFather && !f.name.trim())} onClick={() => onSave(needsFather ? f : undefined)}>{manage ? "✓ જોડો · ✓ Link" : "એડમિનને મોકલો · Send to admins"}</Button>
        <Button kind="outline" onClick={onBack}>{"બીજી વ્યક્તિ · Someone else"}</Button>
      </div>
    </div>
  );
}

function FatherFields({ f, setF }: { f: { name: string; father: string }; setF: (f: { name: string; father: string }) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label="વડવા / પિતાનું નામ · Father's / forefather's name"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="તેમના પિતાનું નામ · His father's name"><input className={inputCls} value={f.father} onChange={(e) => setF({ ...f, father: e.target.value })} /></Field>
    </div>
  );
}

function FatherForm({ start, busy, onSave }: { start: { name: string; father: string }; busy: boolean; onSave: (f: { name: string; father: string }) => void }) {
  const [f, setF] = useState(start);
  return (
    <div className="space-y-2 rounded-lg border border-dashed border-gold-500 p-2">
      <p className="text-xs text-muted">{bi("જે વડવા કોઈ યાદીમાં નથી તેમનું નામ. અટક આપોઆપ ઉમેરાય છે. · A forefather who is in no list. The surname is added by itself.")}</p>
      <FatherFields f={f} setF={setF} />
      <Button disabled={busy || !f.name.trim()} onClick={() => onSave(f)}>{"સાચવો · Save"}</Button>
    </div>
  );
}

function Brothers({ me, ix, places, busy, onSave }: { me: Rec; ix: Index; places: Places; busy: boolean; onSave: (m: Move[]) => void }) {
  const all = (me.n.brothers ?? []).map((b) => ix.by.get(b)).filter((r): r is Rec => !!r && !r.up);
  const [on, setOn] = useState<string[]>([]);
  const [f, setF] = useState({ name: me.n.father ?? "", father: "" });
  return (
    <div className="space-y-2 rounded-lg border border-dashed border-gold-500 p-2">
      <p>{bi("આમાંથી કોણ સગા ભાઈ છે? · Which of these are his real brothers?")}</p>
      {all.map((r) => (
        <label key={r.n.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-gold-300 bg-white p-2">
          <input type="checkbox" className="mt-1" checked={on.includes(r.n.id)} onChange={(e) => setOn(e.target.checked ? [...on, r.n.id] : on.filter((x) => x !== r.n.id))} />
          <PersonLine r={r} places={places} />
        </label>
      ))}
      <FatherFields f={f} setF={setF} />
      <Button disabled={busy || !on.length || !f.name.trim()} onClick={() => onSave(on.map((b, i) => ({ id: b, parent_pid: me.n.id, as: "sibling", forefather: i ? undefined : f })))}>
        {"ભાઈ તરીકે જોડો · Join as brothers"}
      </Button>
    </div>
  );
}

function PlaceForm({ me, places, busy, onSave }: { me: Rec; places: Places; busy: boolean; onSave: (city: string, whole: boolean) => void }) {
  const [city, setCity] = useState("");
  const [whole, setWhole] = useState(false);
  return (
    <div className="space-y-2 rounded-lg border border-dashed border-gold-500 p-2">
      <p className="text-xs text-muted">{bi("ઉપરના પરિવારથી બીજે રહેતા હોય તો તેમની આસપાસ ટપકાંવાળું ખાનું દેખાશે. · If it differs from the family above, a dotted box with the place name shows around them.")}</p>
      <SearchSelect allowCustom value={city} onChange={setCity} placeholder="ગામ કે શહેર · Town or city" options={Object.values(places).map((p) => ({ value: p.name_en, label: placeLabel(places, p.id) }))} />
      {me.n.household_id && (
        <label className="flex items-center gap-2"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> {bi("આખો પરિવાર અહીં રહે છે · The whole family lives here")}</label>
      )}
      <p className="text-xs text-muted">{bi("તેમની સાથે યાદીમાં હોય તે પત્ની અને સંતાન પણ ત્યાં ગણાય છે. · The wife and children listed with them count as living there too.")}</p>
      <Button disabled={busy || !city.trim()} onClick={() => onSave(city.trim(), whole)}>{"સાચવો · Save"}</Button>
    </div>
  );
}
