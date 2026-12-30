"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { api, handleAuthError } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { bi, NameText, T } from "@/lib/lang";
import { buildIndex, findHits, NO_FILTERS, pathsTo, placeOptions, shows, within, type Change, type Filters, type Group, type Node, type Places, type Rec, type Req, type Show } from "@/lib/tree";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, Modal, Spinner, Title } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";
import { ClearAll, SearchInput } from "@/components/SearchBar";
import SearchSelect from "@/components/SearchSelect";
import LinkDialog, { type Acts, type Move } from "@/components/tree/LinkDialog";
import TreeTable from "@/components/tree/TreeTable";
import { Branch, Families, Zoom, type Ctx } from "@/components/tree/TreeView";
import { useTreeDrag } from "@/components/tree/useTreeDrag";

const EMPTY = new Set<string>();
const SHOWS: [Show, string][] = [
  ["all", "બધા · Everyone"],
  ["likely", "? સંભવિત, ખાતરી કરો · ? Likely, to confirm"],
  ["suggest", "પિતા સૂચવેલા · Father suggested"],
  ["brothers", "કદાચ ભાઈઓ · Possible brothers"],
  ["alone", "સૌથી ઉપરના · At the top of a tree"],
  ["away", "📍 પરિવારથી બીજે રહેતા · 📍 Living away from family"],
  ["issues", "⚠️ તપાસવા જેવા · ⚠️ Please check"],
];

export default function TreePage() {
  const { ok, member } = useRequireMember();
  const [data, setData] = useState<{ tree: Group[]; places: Places } | null>(null);
  const [manage, setManage] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ text: string; undo?: string[] } | null>(null);
  const [f, setF] = useState<Filters>(NO_FILTERS);
  const [view, setView] = useState<"tree" | "table">("tree");
  const [suggesting, setSuggesting] = useState(false);
  const [couples, setCouples] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [branch, setBranch] = useState<string | null>(null);
  const [linking, setLinking] = useState<{ id: string; target?: string } | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | undefined>();
  const [asking, setAsking] = useState(false);
  const [history, setHistory] = useState(false);
  const [reqs, setReqs] = useState<Req[]>([]);

  const load = useCallback(async () => {
    try {
      const r = await api<{ tree: Group[]; can_manage: boolean; places?: Places }>("/api/tree");
      setData({ tree: r.tree, places: r.places ?? {} });
      setManage(r.can_manage);
      if (r.can_manage) api<{ items: Req[] }>("/api/admin/tree/requests").then((x) => setReqs(x.items)).catch(() => {});
    } catch (e) {
      if (!handleAuthError(e)) setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), notice.undo ? 20000 : 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const tree = data?.tree;
  const places = useMemo(() => data?.places ?? {}, [data]);
  const ix = useMemo(() => buildIndex(tree ?? []), [tree]);
  const slow = useDeferredValue(f); // typing stays quick while two thousand boxes catch up
  const hits = useMemo(() => findHits(ix, places, slow), [ix, places, slow]);
  const exact = useMemo(() => (hits ? [...hits.values()].filter((v) => v === 2).length : 0), [hits]);
  const open = useMemo(() => {
    // with a broad filter (a whole town) only the tops open; a short list of people opens all the way
    const ids = [...(hits && hits.size <= 150 ? hits.keys() : []), ...(focus ? [focus] : [])];
    return ids.length ? pathsTo(ix, ids) : EMPTY;
  }, [ix, hits, focus]);
  const shown = useMemo(() => {
    const tops = hits ? pathsTo(ix, hits.keys()) : null;
    const keep = (n: Node) => !tops || tops.has(n.id) || hits!.has(n.id) || (!!focus && within(ix, focus, n.id));
    return (tree ?? [])
      .filter((g) => !slow.clan || g.surname === slow.clan)
      .map((g) => ({ ...g, villages: g.villages.map((v) => ({ ...v, families: v.families.filter(keep) })).filter((v) => v.families.length) }))
      .filter((g) => g.villages.length);
  }, [tree, ix, hits, slow.clan, focus]);

  const opts = useMemo(() => {
    const people = ix.list.filter((r) => !r.n.forefather && (!f.clan || r.clan === f.clan));
    return { live: placeOptions(places, people.map((r) => r.n.place)), native: placeOptions(places, people.map((r) => r.native)) };
  }, [ix, places, f.clan]);
  const clans = useMemo(() => {
    const n = new Map<string, number>();
    ix.list.forEach((r) => !r.n.forefather && n.set(r.clan, (n.get(r.clan) ?? 0) + 1));
    return n;
  }, [ix]);
  const counts = useMemo(() => Object.fromEntries(SHOWS.map(([s]) => [s, ix.list.filter((r) => (!f.clan || r.clan === f.clan) && shows(r, s)).length])), [ix, f.clan]);

  // --- what a press does ---------------------------------------------------------------------------
  const onOpen = useCallback((n: Node) => setBranch(n.id), []);
  const onMenu = useCallback((id: string) => { setPicking(null); setLinking({ id }); }, []);
  const edit = manage || suggesting;
  const ctx: Ctx = useMemo(() => ({ ix, places, hits, open, focus, edit, couples, onMenu, onOpen }), [ix, places, hits, open, focus, edit, couples, onMenu, onOpen]);

  const canDrop = useCallback((id: string, target: string) => !within(ix, target, id), [ix]);
  const onDrop = useCallback((id: string, target: string) => {
    if (target) return setLinking({ id, target });
    setLinking({ id }); // "on their own": the window shows where they are now and the button to take them out
  }, []);
  const { dragging, onPointerDown } = useTreeDrag({ canDrop, onDrop, enabled: edit && !picking });

  useEffect(() => {
    if (!focus || view !== "tree") return;
    const t = setTimeout(() => document.querySelector(`#clan-tree [data-pid="${CSS.escape(focus)}"]`)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }), 150);
    const off = setTimeout(() => setFocus(undefined), 6000);
    return () => { clearTimeout(t); clearTimeout(off); };
  }, [focus, view, tree]);
  const showInTree = (id: string) => {
    setBranch(null);
    setF(NO_FILTERS);
    setView("tree");
    setCouples((c) => c || ix.by.get(id)?.kind === "spouse");
    setFocus(id);
  };

  // --- saving --------------------------------------------------------------------------------------
  const save = useCallback(async (go: () => Promise<string[]>, text = "સાચવ્યું. · Saved."): Promise<string> => {
    const changes: string[] = [];
    let err = "";
    try {
      changes.push(...(await go()));
    } catch (e) {
      err = (e as Error).message;
    }
    await load();
    if (!err) setError("");
    if (!err) setNotice({ text, undo: changes.length ? changes : undefined });
    return err;
  }, [load]);
  const admin = async (path: string, body: object) => (await api<{ change?: string }>(`/api/admin/tree/${path}`, { body })).change ?? "";
  const acts: Acts = {
    move: (moves: Move[]) =>
      manage
        ? save(async () => {
            const done: string[] = [];
            try {
              for (const m of moves) done.push(await admin("move", m));
            } catch (e) {
              if (done.length) throw new Error(`${done.length} of ${moves.length} saved. ${(e as Error).message}`);
              throw e;
            }
            setFocus(view === "tree" ? moves[0].id : undefined);
            return done;
          })
        : save(async () => {
            for (const m of moves) await api("/api/tree/request", { body: { ...m, text: m.text ?? "" } });
            return [];
          }, "Thank you. An admin will check and update the tree."),
    reset: (id) => save(async () => [await admin("move", { id, reset: true })]),
    forefather: (body) => save(async () => [await admin("forefather", body)]),
    place: (r, city, whole) =>
      save(async () => {
        await api("/api/person/save", { body: { person_id: r.n.id, person: { city: whole ? "" : city }, ...(whole ? { household: { city } } : {}) } });
        return [];
      }),
  };
  const undo = async (ids: string[]) => {
    const err = await save(async () => {
      for (const id of [...ids].reverse()) await admin("undo", { id });
      return [];
    }, "પાછું કર્યું. · Undone.");
    if (err) setError(err);
  };
  const confirm = async (r: Rec, right: boolean) => {
    const err = await acts.move([{ id: r.n.id, parent_pid: right ? r.up!.n.id : "", as: "child" }]);
    if (err) setError(err);
  };

  if (error && !data) return <Alert>{error}</Alert>;
  if (!ok || !member || !tree) return <Spinner />;

  const waiting = reqs.filter((r) => r.status === "open");
  const picked = picking ? ix.by.get(picking) : undefined;
  const filtered = !!(f.q || f.clan || f.live.length || f.native.length || f.show !== "all");
  const tab = (on: boolean) => `px-4 py-1.5 text-sm font-semibold ${on ? "bg-maroon-700 text-white" : "bg-white text-maroon-800 hover:bg-gold-100"}`;
  const legend = "inline-block h-3.5 w-5 rounded border align-middle";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu="પરિવાર વૃક્ષ" en="Clan tree" sub="Our families, generation by generation. Each box shows a person's number (#), name and age. Press a name to open their branch." />
        <div className="flex flex-wrap gap-2">
          {manage && <Button kind="outline" onClick={() => setHistory(true)}>{"↺ ફેરફારોનો ઇતિહાસ · ↺ History"}</Button>}
          {!manage && <Button kind="outline" onClick={() => setAsking(true)}>{"✎ ફેરફાર સૂચવો · Suggest a change"}</Button>}
        </div>
      </div>
      <Intro page="tree" />
      {edit && (
        <Alert kind="info">
          {bi("કોઈ પણ ખાનું ખેંચીને (ફોન પર ⠿ પકડીને) બીજી વ્યક્તિ પર મૂકો, અથવા ⋯ દબાવો. · Drag any box onto another person (on a phone, drag it by ⠿), or press ⋯.")}
          {!manage && <> {bi("તમારું સૂચન એડમિન તપાસશે. · An admin will check what you suggest.")} <button type="button" className="font-semibold underline" onClick={() => { setSuggesting(false); setPicking(null); }}>{bi("બંધ કરો · Stop")}</button></>}
        </Alert>
      )}
      {manage && waiting.length > 0 && (
        <Card>
          <Heading>{`ફેરફારની વિનંતીઓ · Change requests (${waiting.length})`}</Heading>
          <ul className="space-y-2 text-sm">
            {waiting.map((r) => (
              <TreeRequest key={r.id} r={r} onShow={showInTree} onDone={load} />
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <ClearAll show={filtered} onClear={() => setF(NO_FILTERS)} />
        <SearchInput value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="નામ કે # નંબર શોધો · Find a name or #number" />
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <SearchSelect multi value={f.live} onChange={(live) => setF({ ...f, live })} options={opts.live} placeholder="📍 ક્યાં રહે છે · 📍 Lives in" />
          <SearchSelect multi value={f.native} onChange={(native) => setF({ ...f, native })} options={opts.native} placeholder="🛕 વતન · 🛕 Native village" />
          <SearchSelect value={f.show === "all" ? "" : f.show} onChange={(s) => setF({ ...f, show: (s || "all") as Show })} placeholder="શું બતાવવું · What to show"
            options={SHOWS.filter(([s]) => s !== "all" && (manage || s !== "issues")).map(([value, label]) => ({ value, label, count: counts[value] }))} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {[{ surname: "", surname_en: "All" }, ...tree].map((g) => (
            <button
              key={g.surname || "all"}
              type="button"
              onClick={() => setF({ ...f, clan: g.surname })}
              className={`rounded-full border px-3 py-1 ${f.clan === g.surname ? "border-maroon-700 bg-maroon-700 text-white" : "border-gold-300 bg-gold-100/60 text-maroon-800 hover:bg-gold-100"}`}
            >
              {g.surname ? bi(`${g.surname} · ${g.surname_en}`) : bi("બધા · All")} <span className="opacity-70">({g.surname ? clans.get(g.surname) ?? 0 : ix.list.filter((r) => !r.n.forefather).length})</span>
            </button>
          ))}
        </div>
        {manage && (
          <div className="mt-3 rounded-lg bg-gold-100/60 p-2 text-sm">
            <b>{bi("ચકાસવાનું બાકી: · Still to check:")}</b>{" "}
            {SHOWS.filter(([s]) => ["likely", "suggest", "brothers", "issues"].includes(s)).map(([s, label]) => (
              <button key={s} type="button" className={`mr-3 underline ${f.show === s ? "font-bold" : ""}`} onClick={() => setF({ ...f, show: f.show === s ? "all" : s })}>{bi(label)} ({counts[s]})</button>
            ))}
          </div>
        )}
      </Card>

      <div className={`${view === "tree" ? "sticky top-28 z-20" : ""} flex flex-wrap items-center justify-between gap-2`}>
        <div className="flex overflow-hidden rounded-full border border-maroon-700 shadow" role="group">
          <button type="button" aria-pressed={view === "tree"} className={tab(view === "tree")} onClick={() => setView("tree")}>{bi("🌳 વૃક્ષ · 🌳 Tree")}</button>
          <button type="button" aria-pressed={view === "table"} className={tab(view === "table")} onClick={() => { setPicking(null); setView("table"); }}>{bi("▤ કોષ્ટક · ▤ Table")}</button>
        </div>
        {view === "tree" && (
          <div className="flex items-center gap-1 rounded-full border border-gold-300 bg-white/95 px-2 py-1 text-sm shadow">
            <label className="flex cursor-pointer items-center gap-1 px-1 text-xs"><input type="checkbox" checked={couples} onChange={(e) => setCouples(e.target.checked)} /> {bi("⚭ પતિ-પત્ની · ⚭ Couples")}</label>
            <Zoom zoom={zoom} setZoom={setZoom} />
          </div>
        )}
      </div>

      {hits && (
        <p className="text-sm">
          {bi(`${exact} લોકો મળ્યા · ${exact} people found`)}
          {hits.size > exact && <>, {bi(`${hits.size - exact} મળતાં નામ · ${hits.size - exact} likely, with a similar name`)}</>}
        </p>
      )}
      {error && <Alert>{error}</Alert>}

      {view === "table" ? (
        <TreeTable ctx={ctx} clan={slow.clan} manage={manage} onShow={showInTree} onConfirm={confirm} />
      ) : (
        <div id="clan-tree" className="space-y-5" onPointerDown={onPointerDown} onDragStart={(e) => e.preventDefault()}
          onClickCapture={picking ? (e) => {
            const to = (e.target as HTMLElement).closest<HTMLElement>("[data-pid]")?.dataset.pid;
            if (!to) return;
            e.preventDefault();
            e.stopPropagation();
            if (canDrop(picking, to)) { setPicking(null); setLinking({ id: picking, target: to }); }
          } : undefined}>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            <span><i className={`${legend} border-gold-300 bg-white`} /> {bi("પુરુષ · Men")}</span>
            <span><i className={`${legend} border-rose-200 bg-rose-50`} /> {bi("સ્ત્રી · Women")}</span>
            <span><i className={`${legend} border-dashed border-stone-400 bg-stone-50`} /> {bi("ઉમેરેલા વડવા · Added forefather")}</span>
            <span><i className={`${legend} border-2 border-dashed border-gold-500`} /> {bi("બીજા ગામ-શહેરમાં રહે છે · Lives in another place")}</span>
            <span><b className="text-green-800">✓</b> {bi("એડમિને ચકાસેલું · Checked by an admin")}</span>
            <span><b className="text-amber-800">?</b> {bi("નામ પરથી ધારેલું · Guessed from names")}</span>
          </p>
          {shown.map((g) => (
            <Card key={g.surname}>
              <h2 className="mb-2 font-serif text-xl font-bold text-maroon-800">
                <T gu={g.surname} en={g.surname_en} />{" "}
                <span className="text-sm font-normal text-muted">· {g.villages.reduce((s, v) => s + v.families.length, 0)}</span>
              </h2>
              {g.villages.map((v) => (
                <div key={v.native.id ?? v.native.name_en} className="mb-4">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gold-700">
                    🛕 <T gu={v.native.name_gu} en={v.native.name_en} />
                  </div>
                  <Families families={v.families} ctx={ctx} zoom={zoom} />
                </div>
              ))}
            </Card>
          ))}
        </div>
      )}
      {hits && !hits.size && <Alert kind="info">{bi("કોઈ મળ્યું નહીં. · No one found.")}</Alert>}

      {/* bottom bar: where a dragged box can be let go, picking by press, or the last change with undo */}
      {dragging && ix.by.get(dragging)?.up ? (
        <div data-alone className="fixed inset-x-4 bottom-4 z-[1500] mx-auto max-w-xl rounded-2xl border-2 border-dashed border-maroon-700 bg-white p-4 text-center font-semibold text-maroon-800 shadow-xl">
          {bi("અલગ કરવા અહીં મૂકો · Drop here to take them out, on their own")}
        </div>
      ) : picked ? (
        <div className="fixed inset-x-4 bottom-4 z-[1500] mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl bg-maroon-800 p-3 text-sm text-white shadow-xl">
          <span className="flex-1">👆 <b><NameText gu={picked.n.name} en={picked.n.name_en} /></b>: {bi("હવે જેની સાથે જોડવું હોય તેનું ખાનું દબાવો. શોધ પણ વાપરી શકો. · now press the box of the person they belong with. You can search too.")}</span>
          <button type="button" className="rounded-lg border border-white px-3 py-1 font-semibold" onClick={() => setPicking(null)}>{bi("રદ · Cancel")}</button>
        </div>
      ) : notice ? (
        <div role="status" className="fixed inset-x-4 bottom-4 z-[1500] mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl border border-green-300 bg-green-50 p-3 text-sm text-green-900 shadow-xl">
          <span className="flex-1">{bi(notice.text)}</span>
          {notice.undo && <button type="button" className="rounded-lg border border-green-800 px-3 py-1 font-semibold" onClick={() => undo(notice.undo!)}>{bi("↺ પાછું કરો · ↺ Undo")}</button>}
          <button type="button" className="px-2" onClick={() => setNotice(null)} aria-label="Close">✕</button>
        </div>
      ) : null}

      {branch && <Branch id={branch} ctx={ctx} onClose={() => setBranch(null)} onShow={showInTree} />}
      {linking && (
        <LinkDialog key={`${linking.id}>${linking.target}`} ix={ix} places={places} id={linking.id} target={linking.target} manage={manage} acts={acts}
          onPick={() => { setPicking(linking.id); setLinking(null); setBranch(null); setView("tree"); }} onClose={() => setLinking(null)} />
      )}
      {asking && (
        <Modal title="ફેરફાર સૂચવો · Suggest a change" onClose={() => setAsking(false)}>
          <div className="mb-4 rounded-lg bg-gold-100/60 p-3 text-sm">
            <p className="mb-2">{bi("સૌથી સહેલું: વૃક્ષમાં જ બતાવો કે કોણ કોની નીચે આવે. · Easiest: show us in the tree itself who comes under whom.")}</p>
            <Button onClick={() => { setSuggesting(true); setAsking(false); }}>{"🌳 વૃક્ષમાં બતાવું · 🌳 Show it in the tree"}</Button>
          </div>
          <AskForm onDone={() => { setAsking(false); setNotice({ text: "Thank you. An admin will check and update the tree." }); }} />
        </Modal>
      )}
      {history && <History onClose={() => setHistory(false)} onUndo={async (id) => { await undo([id]); }} />}
      <HowItWorks page="tree" />
    </div>
  );
}

function AskForm({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const send = async () => {
    setErr("");
    try {
      await api("/api/tree/request", { body: { text } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="space-y-3 text-sm">
      <Field label="અથવા લખીને જણાવો · Or tell us in words">
        <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="દા.ત. અમારો પરિવાર (#12) કમલભાઈ (#40) માંથી છે · e.g. Our family (#12) comes from Kamalbhai (#40)" />
      </Field>
      {err && <Alert>{err}</Alert>}
      <Button disabled={!text.trim()} onClick={send}>{"મોકલો · Send to admins"}</Button>
    </div>
  );
}

const AS: Record<string, string> = { child: "ના સંતાન તરીકે · as child of", spouse: "નાં પતિ/પત્ની તરીકે · as wife/husband of", sibling: "ના ભાઈ/બહેન તરીકે · as brother/sister of" };

function TreeRequest({ r, onDone, onShow }: { r: Req; onDone: () => void; onShow: (id: string) => void }) {
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const answer = async (decision: string) => {
    setErr("");
    try {
      await api("/api/admin/tree/answer", { body: { id: r.id, decision, note } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <li className="rounded-lg border border-gold-300 bg-white p-2">
      <div className="text-xs text-muted">{new Date(r.at).toLocaleDateString("en-IN")}</div>
      {r.text && <p>{r.text}</p>}
      {r.family && (
        <p className="text-xs">
          <button type="button" onClick={() => r.pid && onShow(r.pid)}><Badge>{r.family}</Badge></button>{" "}
          {r.parent && <>{bi(AS[r.as ?? "child"])} <button type="button" onClick={() => r.parent_pid && onShow(r.parent_pid)}><Badge tone="maroon">{r.parent}</Badge></button></>}
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {r.pid && r.parent_pid && <Button onClick={() => answer("approve")}>{"✓ મંજૂર અને લાગુ · Approve and apply"}</Button>}
        <Button kind="outline" onClick={() => answer("done")}>{"✓ થઈ ગયું · Done by hand"}</Button>
        <input className={`${inputCls} max-w-xs`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason, if not approving" />
        <Button kind="danger" onClick={() => answer("reject")}>{"ના · Reject"}</Button>
      </div>
      {err && <Alert>{err}</Alert>}
    </li>
  );
}

const WHAT: Record<string, string> = {
  link: "જોડ્યું · linked", alone: "અલગ કર્યું · set apart", reset: "યાદી પ્રમાણે પાછું · back to the lists", forefather: "ઉપર વડવા ઉમેર્યા · forefather added above",
  forefather_renamed: "વડવાનું નામ બદલ્યું · forefather renamed", forefather_removed: "વડવા કાઢ્યા · forefather removed",
};

/** The latest changes to the tree, newest first, each with an undo. */
function History({ onClose, onUndo }: { onClose: () => void; onUndo: (id: string) => Promise<void> }) {
  const [items, setItems] = useState<Change[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => {
    api<{ items: Change[] }>("/api/admin/tree/log").then((r) => setItems(r.items)).catch((e) => setErr(e.message));
  }, []);
  useEffect(load, [load]);
  return (
    <Modal title="વૃક્ષમાં થયેલા ફેરફાર · Changes to the tree" onClose={onClose}>
      {err && <Alert>{err}</Alert>}
      {!items && !err && <Spinner />}
      {items && !items.length && <p className="text-sm text-muted">{bi("હજુ કોઈ ફેરફાર નથી. · No changes yet.")}</p>}
      <ul className="space-y-2 text-sm">
        {items?.map((c) => (
          <li key={c.id} className={`rounded-lg border border-gold-300 bg-white p-2 ${c.undone ? "opacity-50" : ""}`}>
            <div className="text-xs text-muted">{new Date(c.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} , {c.by}</div>
            <p>
              <b>{c.person ?? "–"}</b> {c.no != null && <span className="text-xs text-muted">#{c.no}</span>}: {bi(WHAT[c.what] ?? c.what)}
              {c.parent && <> → <b>{c.parent}</b> {c.what === "link" && c.as === "spouse" ? "⚭" : ""}</>}
            </p>
            {c.undone ? <span className="text-xs">{bi("પાછું કર્યું · undone")}</span> : (
              <button type="button" className="text-xs font-semibold text-maroon-700 underline" onClick={async () => { await onUndo(c.id); load(); }}>{bi("↺ પાછું કરો · ↺ Undo")}</button>
            )}
          </li>
        ))}
      </ul>
    </Modal>
  );
}
