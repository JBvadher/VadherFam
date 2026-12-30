"use client";

import Link from "next/link";
import { memo, useEffect, useState } from "react";
import { age } from "@/lib/format";
import { bi, NameText } from "@/lib/lang";
import { kidsOf, placeLabel, type Index, type Node, type Places } from "@/lib/tree";

export type Ctx = {
  ix: Index;
  places: Places;
  /** Who matches the search and filters (2 exact, 1 similar name); null when nothing is filtered. */
  hits: Map<string, number> | null;
  /** Everyone above a match or the focused person: their branches open by themselves. */
  open: Set<string>;
  focus?: string;
  edit: boolean;
  couples: boolean;
  onMenu: (id: string) => void;
  onOpen: (n: Node) => void;
};

/** How this person came to hang here: set by an admin, or guessed from names. */
export function LinkChip({ link }: { link?: Node["link"] }) {
  if (link === "admin") return <span className="rounded-full bg-green-100 px-1.5 text-[10px] font-semibold text-green-800">{bi("✓ ચકાસેલું · ✓ checked")}</span>;
  if (link === "likely") return <span className="rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">{bi("? સંભવિત · ? likely")}</span>;
  return null;
}

function Tools({ n, ctx }: { n: Node; ctx: Ctx }) {
  if (!ctx.edit) return null;
  return (
    <>
      <span data-grip className="tree-grip" title="ખેંચો · Drag" aria-hidden>⠿</span>
      <button type="button" onClick={() => ctx.onMenu(n.id)} className="absolute right-0 top-0 rounded-bl-lg rounded-tr-lg px-1.5 text-sm font-bold leading-5 text-stone-500 hover:bg-gold-100 hover:text-maroon-800" title="જોડો કે બદલો · Link or change" aria-label="જોડો કે બદલો · Link or change">⋯</button>
    </>
  );
}

const ring = (ctx: Ctx, id: string) => {
  if (ctx.focus === id) return "ring-4 ring-gold-500";
  const m = ctx.hits?.get(id);
  return m === 2 ? "ring-2 ring-gold-500" : m === 1 ? "outline-2 outline-dashed outline-gold-500" : "";
};

function PersonBox({ n, ctx }: { n: Node; ctx: Ctx }) {
  const dim = ctx.hits && !ctx.hits.has(n.id) && !n.spouses.some((s) => ctx.hits!.has(s.id)) && ctx.focus !== n.id;
  const look = n.forefather ? "border-dashed border-stone-400 bg-stone-50" : n.gender === "F" ? "border-rose-200 bg-rose-50" : "border-gold-300 bg-white";
  return (
    <div data-pid={n.id} className={`min-w-[8.5rem] max-w-[11rem] rounded-lg border text-center text-xs shadow-sm ${look} ${ring(ctx, n.id)} ${dim ? "opacity-45" : ""}`}>
      <div data-drag={ctx.edit ? n.id : undefined} className={`relative px-4 py-1.5 ${ctx.edit ? "tree-can-drag" : ""}`}>
        <Tools n={n} ctx={ctx} />
        <div className="text-[10px] text-muted">
          {n.forefather ? bi("ઉમેરેલા વડવા · Added forefather") : n.no != null ? `#${n.no}` : ""}
          {!!n.issues?.length && <span title="તપાસવા જેવું · Please check"> ⚠️</span>}
        </div>
        <button type="button" data-name onClick={() => ctx.onOpen(n)} className="font-semibold text-maroon-800 hover:underline" title="શાખા ખોલો · Open this branch">
          <NameText gu={n.name} en={n.name_en} />
        </button>
        <div className="text-[10px] text-muted">
          {n.late && !n.forefather ? bi("સ્વ. · Late") : ""} {n.birth_year ? age(n.birth_year) : ""}
        </div>
        <LinkChip link={n.link} />
      </div>
      {ctx.couples && n.spouses.map((s) => (
        <div key={s.id} data-pid={s.id} data-drag={ctx.edit ? s.id : undefined} className={`relative rounded-b-lg border-t border-dashed border-gold-300 px-4 py-1 ${s.gender === "F" ? "bg-rose-50" : "bg-white"} ${ctx.edit ? "tree-can-drag" : ""} ${ring(ctx, s.id)}`}>
          <Tools n={s} ctx={ctx} />
          <span className="text-maroon-600">⚭ </span>
          <button type="button" data-name onClick={() => ctx.onOpen(s)} className="text-maroon-700 hover:underline">
            <NameText gu={s.name} en={s.name_en} />
          </button>
          {s.no != null && <span className="text-[10px] text-muted"> #{s.no}</span>}
          {ctx.ix.by.get(s.id)?.away && <div className="text-[10px] text-muted">📍 {bi(placeLabel(ctx.places, s.place))}</div>}
        </div>
      ))}
    </div>
  );
}

const TreeNode = memo(function TreeNode({ n, ctx, depth }: { n: Node; ctx: Ctx; depth: number }) {
  const kids = kidsOf(n);
  const wanted = ctx.open.has(n.id);
  const [open, setOpen] = useState(depth < 2 || wanted);
  useEffect(() => {
    if (wanted) setOpen(true);
  }, [wanted, ctx.open]);
  const away = ctx.ix.by.get(n.id)?.away;
  const body = (
    <>
      <PersonBox n={n} ctx={ctx} />
      {kids.length > 0 && (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-0.5 rounded-full bg-gold-100 px-2 text-[10px] text-gold-700 hover:bg-gold-300">
          {open ? "−" : `+ ${kids.length}`}
        </button>
      )}
      {open && kids.length > 0 && (
        <ul>
          {kids.map((c) => (
            <TreeNode key={c.id} n={c} ctx={ctx} depth={depth + 1} />
          ))}
        </ul>
      )}
    </>
  );
  return (
    <li>
      {away ? (
        // lives in another town than the family above: a dotted box around them and those with them, with its name
        <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-gold-500/70 bg-gold-100/25 px-2 pb-2">
          <span className="mb-1 rounded-b-md bg-gold-100 px-2 text-[10px] font-semibold text-gold-700">📍 {bi(placeLabel(ctx.places, n.place))}</span>
          {body}
        </div>
      ) : body}
    </li>
  );
});

export function Families({ families, ctx, zoom }: { families: Node[]; ctx: Ctx; zoom: number }) {
  return (
    <div className="ftree overflow-x-auto pb-3" style={{ zoom }}>
      <ul>
        {families.map((f) => (
          <TreeNode key={f.id} n={f} ctx={ctx} depth={0} />
        ))}
      </ul>
    </div>
  );
}

export function Zoom({ zoom, setZoom }: { zoom: number; setZoom: (f: (z: number) => number) => void }) {
  const cls = "rounded-full px-2 font-bold text-maroon-800 hover:bg-gold-100";
  return (
    <>
      <button type="button" className={cls} onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.1).toFixed(1)))} aria-label="Zoom out">−</button>
      <button type="button" className="min-w-[3.5rem] rounded px-1 text-xs text-muted hover:bg-gold-100" onClick={() => setZoom(() => 1)} title="Reset zoom">{Math.round(zoom * 100)}%</button>
      <button type="button" className={cls} onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(1)))} aria-label="Zoom in">+</button>
    </>
  );
}

/** One person's branch: their wife or husband, children and every generation below, to explore. */
export function Branch({ id, ctx, onClose, onShow }: { id: string; ctx: Ctx; onClose: () => void; onShow: (id: string) => void }) {
  const [zoom, setZoom] = useState(1);
  const r = ctx.ix.by.get(id);
  if (!r) return null;
  const n = r.n;
  const inner: Ctx = { ...ctx, hits: null, focus: undefined, couples: true, edit: false, open: new Set() };
  const btn = "rounded-lg border border-maroon-700 px-3 py-1 text-sm font-semibold text-maroon-700 hover:bg-maroon-50";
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
              {bi(`${r.size} લોકો આ શાખામાં · ${r.size} people in this branch`)}
              {n.place ? <>, 📍 {bi(placeLabel(ctx.places, n.place))}</> : null}
            </div>
            {r.up && (
              <button type="button" className="text-xs text-maroon-700 underline" onClick={() => ctx.onOpen(r.up!.n)}>
                {r.kind === "spouse" ? "⚭ " : "↑ "}<NameText gu={r.up.n.name} en={r.up.n.name_en} />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={btn} onClick={() => onShow(id)}>{bi("🌳 વૃક્ષમાં બતાવો · 🌳 Show in tree")}</button>
            <button type="button" className={btn} onClick={() => ctx.onMenu(id)}>{bi("⋯ જોડો · ⋯ Link")}</button>
            {!n.forefather && <Link href={`/person/?id=${encodeURIComponent(n.id)}`} className={btn}>{bi("પ્રોફાઇલ જુઓ · View profile")}</Link>}
            <Zoom zoom={zoom} setZoom={setZoom} />
            <button type="button" onClick={onClose} className="rounded px-2 text-lg text-muted hover:bg-stone-100" aria-label="Close">✕</button>
          </div>
        </div>
        <p className="mb-2 text-xs text-muted">{bi("કોઈ પણ નામ દબાવી તેની શાખા ખોલો. ⚭ એટલે પતિ કે પત્ની. · Press any name to open their branch. ⚭ is their wife or husband.")}</p>
        <div className="ftree overflow-auto pb-3" style={{ zoom }}>
          <ul>
            <TreeNode n={n} ctx={inner} depth={-10} />
          </ul>
        </div>
      </div>
    </div>
  );
}
