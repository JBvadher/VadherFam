"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, handleAuthError, type PlaceRef } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { age } from "@/lib/format";
import { bi, NameText, T } from "@/lib/lang";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, Modal, Spinner, Title } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";

type Node = {
  id: string;
  no?: number;
  name: string;
  name_en?: string;
  relation?: string;
  relation_en?: string;
  gender?: "M" | "F";
  birth_year?: number;
  late?: boolean;
  household_id?: string;
  residence?: string;
  link?: "admin" | "likely";
  spouses: Node[];
  children: Node[];
  branches: Node[];
};
type Group = { surname: string; surname_en: string; villages: { native: PlaceRef; families: Node[] }[] };
type Req = { id: string; at: string; text: string; family?: string; parent?: string; household_id?: string; status: string; note?: string };

function people(g: Group): number {
  return g.villages.reduce((s, v) => s + v.families.reduce((t, f) => t + count(f), 0), 0);
}
function count(n: Node): number {
  return 1 + n.spouses.length + n.children.reduce((s, c) => s + count(c), 0) + n.branches.reduce((s, b) => s + count(b), 0);
}
const label = (n: Node) => `${n.name} ${n.name_en ?? ""} #${n.no ?? ""}`.toLowerCase();
function matches(n: Node, q: string): boolean {
  return label(n).includes(q) || n.spouses.some((s) => label(s).includes(q)) || n.children.some((c) => matches(c, q)) || n.branches.some((b) => matches(b, q));
}

type Ctx = { q: string; manage: boolean; onDrop: (hid: string, parent: Node) => void; onMenu: (n: Node) => void; onOpen: (n: Node) => void; spouses?: boolean };

function PersonBox({ n, ctx, family }: { n: Node; ctx: Ctx; family?: Node }) {
  const [over, setOver] = useState(false);
  const hit = ctx.q && label(n).includes(ctx.q);
  return (
    <div
      onDragOver={ctx.manage ? (e) => { e.preventDefault(); setOver(true); } : undefined}
      onDragLeave={() => setOver(false)}
      onDrop={ctx.manage ? (e) => { e.preventDefault(); setOver(false); const hid = e.dataTransfer.getData("text/family"); if (hid) ctx.onDrop(hid, n); } : undefined}
      className={`min-w-[8.5rem] max-w-[11rem] rounded-lg border px-2 py-1.5 text-center text-xs shadow-sm ${
        n.gender === "F" ? "border-maroon-300 bg-maroon-50" : "border-gold-300 bg-white"
      } ${hit ? "ring-2 ring-gold-500" : ""} ${over ? "ring-2 ring-maroon-600" : ""}`}
    >
      {n.no != null && <div className="text-[10px] text-muted">#{n.no}</div>}
      <button type="button" onClick={() => ctx.onOpen(n)} className="font-semibold text-maroon-800 hover:underline" title="Open this branch">
        <NameText gu={n.name} en={n.name_en} />
      </button>
      <div className="text-[10px] text-muted">
        {n.late ? bi("સ્વ. · Late") + " " : ""}
        {n.birth_year ? age(n.birth_year) : ""}
      </div>
      {ctx.spouses && n.spouses.map((s) => (
        <div key={s.id} className="mt-1 border-t border-dashed border-gold-300 pt-1">
          <span className="text-maroon-600">⚭ </span>
          <Link href={`/person/?id=${encodeURIComponent(s.id)}`} className="text-maroon-700 hover:underline">
            <NameText gu={s.name} en={s.name_en} />
          </Link>
          {s.no != null && <span className="text-[10px] text-muted"> #{s.no}</span>}
        </div>
      ))}
      {family && ctx.manage && (
        <button onClick={() => ctx.onMenu(family)} className="mt-1 rounded bg-stone-100 px-1.5 text-[10px] text-stone-700 hover:bg-stone-200">
          {bi("⋯ જોડો · Link")}
        </button>
      )}
    </div>
  );
}

function TreeNode({ n, ctx, depth }: { n: Node; ctx: Ctx; depth: number }) {
  const kids = [...n.children, ...n.branches];
  const [open, setOpen] = useState(depth < 2);
  useEffect(() => {
    if (ctx.q) setOpen(true);
  }, [ctx.q]);
  const isFamily = !!n.household_id;
  return (
    <li>
      <div
        draggable={ctx.manage && isFamily}
        onDragStart={(e) => isFamily && e.dataTransfer.setData("text/family", n.household_id!)}
        className={`flex flex-col items-center ${isFamily && depth > 0 ? `rounded-xl p-1 ${n.link === "admin" ? "border-2 border-gold-500" : "border-2 border-dashed border-gold-300"}` : ""}`}
        title={isFamily && depth > 0 ? (n.link === "admin" ? "Linked by an admin" : "Likely link, from names; please check") : undefined}
      >
        {isFamily && depth > 0 && (
          <span className="mb-0.5 text-[9px] text-muted">{n.link === "admin" ? bi("જોડેલું · linked") : bi("સંભવિત · likely")}{n.residence ? ` · ${n.residence}` : ""}</span>
        )}
        <PersonBox n={n} ctx={ctx} family={isFamily ? n : undefined} />
        {kids.length > 0 && (
          <button onClick={() => setOpen((o) => !o)} className="mt-0.5 rounded-full bg-gold-100 px-2 text-[10px] text-gold-700">
            {open ? "−" : `+${kids.reduce((s, k) => s + count(k), 0)}`}
          </button>
        )}
      </div>
      {open && kids.length > 0 && (
        <ul>
          {kids.map((c) => (
            <TreeNode key={c.id} n={c} ctx={ctx} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function TreePage() {
  const { ok, member } = useRequireMember();
  const [tree, setTree] = useState<Group[] | null>(null);
  const [manage, setManage] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [q, setQ] = useState("");
  const [surname, setSurname] = useState("");
  const [menu, setMenu] = useState<Node | null>(null);
  const [asking, setAsking] = useState(false);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [zoom, setZoom] = useState(1);
  const [branch, setBranch] = useState<Node | null>(null);

  const load = useCallback(() => {
    api<{ tree: Group[]; can_manage: boolean }>("/api/tree")
      .then((r) => {
        setTree(r.tree);
        setManage(r.can_manage);
        if (r.can_manage) api<{ items: Req[] }>("/api/admin/tree/requests").then((x) => setReqs(x.items)).catch(() => {});
      })
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, []);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);

  const link = async (body: object) => {
    setError("");
    try {
      await api("/api/admin/tree/link", { body });
      setNotice("Saved.");
      setMenu(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const query = q.trim().toLowerCase().replace(/^#/, "#");
  const shown = useMemo(
    () =>
      (tree ?? [])
        .filter((g) => !surname || g.surname === surname)
        .map((g) => ({ ...g, villages: g.villages.map((v) => ({ ...v, families: v.families.filter((f) => !query || matches(f, query)) })).filter((v) => v.families.length) }))
        .filter((g) => g.villages.length),
    [tree, surname, query],
  );
  if (error && !tree) return <Alert>{error}</Alert>;
  if (!ok || !member || !tree) return <Spinner />;

  const ctx: Ctx = {
    q: query,
    manage,
    onDrop: (hid, parent) => {
      if (window.confirm(`Put this family under ${parent.name} (#${parent.no})?`)) link({ household_id: hid, parent_pid: parent.id });
    },
    onMenu: setMenu,
    onOpen: setBranch,
  };
  const open = reqs.filter((r) => r.status === "open");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu="પરિવાર વૃક્ષ" en="Clan tree" sub="Our families, generation by generation. Each box shows a person's number (#), name and age. Press a name to open their branch." />
        <Button kind="outline" onClick={() => setAsking(true)}>
          {bi("✎ ફેરફાર સૂચવો · Suggest a change")}
        </Button>
      </div>
      <Intro page="tree" />
      {manage && (
        <Alert kind="info">
          {bi("એડમિન: એક પરિવારના બોક્સને ખેંચીને બીજા પરિવારની વ્યક્તિ પર મૂકો, અથવા ⋯ જોડો દબાવી નંબર લખો. · Admins: drag a family's box onto a person in another family, or press ⋯ Link and type a number.")}
        </Alert>
      )}
      {manage && open.length > 0 && (
        <Card>
          <Heading>{`ફેરફારની વિનંતીઓ · Change requests (${open.length})`}</Heading>
          <ul className="space-y-2 text-sm">
            {open.map((r) => (
              <TreeRequest key={r.id} r={r} onDone={load} />
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="નામ કે # નંબર શોધો · Find a name or #number" className={inputCls} />
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          {[{ surname: "", surname_en: "All", n: tree.reduce((s, g) => s + people(g), 0) }, ...tree.map((g) => ({ ...g, n: people(g) }))].map((g) => (
            <button
              key={g.surname || "all"}
              onClick={() => setSurname(g.surname)}
              className={`rounded-full border px-3 py-1 ${surname === g.surname ? "border-maroon-700 bg-maroon-700 text-white" : "border-gold-300 bg-gold-100/60 text-maroon-800 hover:bg-gold-100"}`}
            >
              {g.surname ? bi(`${g.surname} · ${g.surname_en}`) : bi("બધા · All")} <span className="opacity-70">({g.n})</span>
            </button>
          ))}
        </div>
      </Card>
      <div className="sticky top-2 z-10 flex justify-end">
        <div className="flex items-center gap-1 rounded-full border border-gold-300 bg-white/95 px-2 py-1 text-sm shadow">
          <button className="rounded-full px-2 font-bold text-maroon-800 hover:bg-gold-100" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(1)))} aria-label="Zoom out">−</button>
          <button className="min-w-[3.5rem] rounded px-1 text-xs text-muted hover:bg-gold-100" onClick={() => setZoom(1)} title="Reset zoom">{Math.round(zoom * 100)}%</button>
          <button className="rounded-full px-2 font-bold text-maroon-800 hover:bg-gold-100" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(1)))} aria-label="Zoom in">+</button>
        </div>
      </div>
      {notice && <Alert kind="ok">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}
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
              <div className="ftree overflow-x-auto pb-3" style={{ zoom }}>
                <ul>
                  {v.families.map((f) => (
                    <TreeNode key={f.id} n={f} ctx={ctx} depth={0} />
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </Card>
      ))}
      {branch && (
        <Branch n={branch} onClose={() => setBranch(null)} onOpen={setBranch} />
      )}
      {menu && (
        <Modal title="પરિવાર જોડો · Link this family" onClose={() => setMenu(null)}>
          <LinkForm family={menu} onLink={link} />
        </Modal>
      )}
      {asking && (
        <Modal title="ફેરફાર સૂચવો · Suggest a change" onClose={() => setAsking(false)}>
          <AskForm onDone={() => { setAsking(false); setNotice("Thank you. An admin will check and update the tree."); }} />
        </Modal>
      )}
      <HowItWorks page="tree" />
    </div>
  );
}

function LinkForm({ family, onLink }: { family: Node; onLink: (b: object) => void }) {
  const [no, setNo] = useState("");
  return (
    <div className="space-y-3 text-sm">
      <p>
        <b>{family.name}</b> #{family.no} {bi("નો પરિવાર · and family")}
      </p>
      <Field label="કોની નીચે? વ્યક્તિનો # નંબર · Under whom? The person's # number">
        <input className={inputCls} inputMode="numeric" value={no} onChange={(e) => setNo(e.target.value.replace(/\D/g, ""))} placeholder="e.g. 42" />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!no} onClick={() => onLink({ household_id: family.household_id, parent_no: Number(no) })}>
          {bi("જોડો · Link")}
        </Button>
        <Button kind="outline" onClick={() => onLink({ household_id: family.household_id, parent_pid: "" })}>
          {bi("અલગ રાખો · Keep on its own")}
        </Button>
        <Button kind="ghost" onClick={() => onLink({ household_id: family.household_id, undo: true })}>
          {bi("પહેલાં જેવું · Back to the automatic guess")}
        </Button>
      </div>
    </div>
  );
}

function AskForm({ onDone }: { onDone: () => void }) {
  const [text, setText] = useState("");
  const [fam, setFam] = useState("");
  const [parent, setParent] = useState("");
  const [err, setErr] = useState("");
  const send = async () => {
    setErr("");
    try {
      let household_id = "";
      if (fam) {
        const r = await api<{ people: { household?: { id?: string } }[] }>("/api/search", { query: { q: `#${fam}` } });
        household_id = r.people[0]?.household?.id ?? "";
      }
      await api("/api/tree/request", { body: { text, household_id, parent_no: parent ? Number(parent) : undefined } });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="space-y-3 text-sm">
      <Field label="શું બદલવું જોઈએ? · What should change?">
        <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Our family (#12) comes from Kamalbhai (#40)" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="પરિવારના કોઈનો # · Someone in the family #">
          <input className={inputCls} inputMode="numeric" value={fam} onChange={(e) => setFam(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label="કોની નીચે # · Should come under #">
          <input className={inputCls} inputMode="numeric" value={parent} onChange={(e) => setParent(e.target.value.replace(/\D/g, ""))} />
        </Field>
      </div>
      {err && <Alert>{err}</Alert>}
      <Button disabled={!text.trim()} onClick={send}>
        {bi("મોકલો · Send to admins")}
      </Button>
    </div>
  );
}

function TreeRequest({ r, onDone }: { r: Req; onDone: () => void }) {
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
      <p>{r.text}</p>
      {r.family && (
        <p className="text-xs">
          <Badge>{r.family}</Badge> → <Badge tone="maroon">{r.parent ?? "—"}</Badge>
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {r.household_id && <Button onClick={() => answer("approve")}>{bi("✓ મંજૂર અને લાગુ · Approve and apply")}</Button>}
        <Button kind="outline" onClick={() => answer("done")}>{bi("✓ થઈ ગયું · Done by hand")}</Button>
        <input className={`${inputCls} max-w-xs`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason, if not approving" />
        <Button kind="danger" onClick={() => answer("reject")}>{bi("ના · Reject")}</Button>
      </div>
      {err && <Alert>{err}</Alert>}
    </li>
  );
}

/** One person's branch: their wife or husband, children and every generation below, to explore. */
function Branch({ n, onClose, onOpen }: { n: Node; onClose: () => void; onOpen: (n: Node) => void }) {
  const [zoom, setZoom] = useState(1);
  const ctx: Ctx = { q: "", manage: false, onDrop: () => {}, onMenu: () => {}, onOpen, spouses: true };
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-t-2xl bg-paper p-4 shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-gold-300/60 pb-2">
          <div>
            <div className="font-serif text-lg font-semibold text-maroon-800">
              {n.no != null && <span className="mr-1 text-gold-700">#{n.no}</span>}
              <NameText gu={n.name} en={n.name_en} />
            </div>
            <div className="text-xs text-muted">
              {bi(`${count(n)} લોકો આ શાખામાં · ${count(n)} people in this branch`)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/person/?id=${encodeURIComponent(n.id)}`} className="rounded-lg border border-maroon-700 px-3 py-1 text-sm font-semibold text-maroon-700 hover:bg-maroon-50">
              {bi("પ્રોફાઇલ જુઓ · View profile")}
            </Link>
            <button className="rounded-full px-2 font-bold text-maroon-800 hover:bg-gold-100" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(1)))} aria-label="Zoom out">−</button>
            <span className="text-xs text-muted">{Math.round(zoom * 100)}%</span>
            <button className="rounded-full px-2 font-bold text-maroon-800 hover:bg-gold-100" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(1)))} aria-label="Zoom in">+</button>
            <button onClick={onClose} className="rounded px-2 text-lg text-muted hover:bg-stone-100" aria-label="Close">✕</button>
          </div>
        </div>
        <p className="mb-2 text-xs text-muted">{bi("કોઈ પણ નામ દબાવી તેની શાખા ખોલો. ⚭ એટલે પતિ કે પત્ની. · Press any name to open their branch. ⚭ is their wife or husband.")}</p>
        <div className="ftree overflow-auto pb-3" style={{ zoom }}>
          <ul>
            <TreeNode n={n} ctx={ctx} depth={-10} />
          </ul>
        </div>
      </div>
    </div>
  );
}
