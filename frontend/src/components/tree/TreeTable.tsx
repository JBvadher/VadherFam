"use client";

import { useMemo, useState } from "react";
import { age } from "@/lib/format";
import { bi, NameText, T } from "@/lib/lang";
import { placeLabel, type Rec } from "@/lib/tree";
import { Button } from "@/components/ui";
import { LinkChip, type Ctx } from "./TreeView";

type Col = "tree" | "no" | "name" | "up" | "native" | "place" | "size" | "link";
const STEP = 100;
const LINK_ORDER = { likely: 0, none: 1, alone: 2, admin: 3 };

/** The same tree as rows: every press does what it does in the tree, and changes show in both. */
export default function TreeTable({ ctx, clan, onShow, onConfirm, manage }: {
  ctx: Ctx; clan: string; onShow: (id: string) => void; onConfirm: (r: Rec, right: boolean) => void; manage: boolean;
}) {
  const [sort, setSort] = useState<{ col: Col; down: boolean }>({ col: "tree", down: false });
  const [heads, setHeads] = useState(false);
  const [max, setMax] = useState(STEP);
  const rows = useMemo(() => {
    const out = ctx.ix.list.filter((r) => (!clan || r.clan === clan) && (!ctx.hits || ctx.hits.has(r.n.id)) && (!heads || r.n.household_id || r.n.forefather));
    if (sort.col === "tree") return ctx.hits ? [...out].sort((a, b) => (ctx.hits!.get(b.n.id) ?? 0) - (ctx.hits!.get(a.n.id) ?? 0)) : out;
    const key = (r: Rec): string | number => {
      switch (sort.col) {
        case "no": return r.n.no ?? 1e9;
        case "up": return r.up?.n.name ?? "";
        case "native": return placeLabel(ctx.places, r.native);
        case "place": return placeLabel(ctx.places, r.n.place);
        case "size": return r.size;
        case "link": return r.up && !r.n.link ? 9 : LINK_ORDER[r.n.link ?? "none"];
        default: return r.n.name;
      }
    };
    const dir = sort.down ? -1 : 1;
    return out.map((r) => ({ r, k: key(r) })).sort((a, b) => dir * (typeof a.k === "number" ? a.k - (b.k as number) : a.k.localeCompare(b.k as string, "gu"))).map((x) => x.r);
  }, [ctx.ix, ctx.hits, ctx.places, clan, heads, sort]);

  const Th = ({ col, children }: { col: Col; children: string }) => (
    <th className="whitespace-nowrap px-2 py-2 text-left" aria-sort={sort.col === col ? (sort.down ? "descending" : "ascending") : undefined}>
      <button type="button" className="font-semibold hover:underline" onClick={() => setSort((s) => ({ col, down: s.col === col && !s.down }))}>
        {bi(children)} <span className="text-[10px]">{sort.col === col ? (sort.down ? "▼" : "▲") : ""}</span>
      </button>
    </th>
  );
  const tab = (on: boolean) => `rounded-full border px-3 py-1 ${on ? "border-maroon-700 bg-maroon-700 text-white" : "border-gold-300 bg-white text-maroon-800 hover:bg-gold-100"}`;
  const act = "whitespace-nowrap rounded border border-gold-300 px-2 py-0.5 text-xs font-semibold text-maroon-700 hover:bg-gold-100";

  return (
    <div className="rounded-2xl border border-gold-300/60 bg-paper">
      <div className="flex flex-wrap items-center gap-2 p-3 text-sm">
        <button type="button" className={tab(!heads)} aria-pressed={!heads} onClick={() => setHeads(false)}>{bi("બધા લોકો · Everyone")}</button>
        <button type="button" className={tab(heads)} aria-pressed={heads} onClick={() => setHeads(true)}>{bi("ફક્ત પરિવારના વડા · Heads of families only")}</button>
        {sort.col !== "tree" && <button type="button" className="text-maroon-700 underline" onClick={() => setSort({ col: "tree", down: false })}>{bi("વૃક્ષના ક્રમમાં · Back to tree order")}</button>}
        <span className="ml-auto text-xs text-muted">{bi(`${rows.length} હરોળ · ${rows.length} rows`)}</span>
      </div>
      <div className="max-h-[75vh] overflow-auto">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-gold-100 text-maroon-800">
            <tr>
              <Th col="no">#</Th>
              <Th col="name">નામ · Name</Th>
              <Th col="up">કોની નીચે · Comes under</Th>
              <Th col="link">જોડાણ · Link</Th>
              <Th col="native">વતન · Native village</Th>
              <Th col="place">ક્યાં રહે છે · Lives in</Th>
              <Th col="size">શાખામાં લોકો · In branch</Th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, max).map((r) => {
              const best = !r.up && r.n.suggest?.length ? ctx.ix.by.get(r.n.suggest[0].id) : undefined;
              return (
                <tr key={r.n.id} className={`border-t border-gold-300/40 align-top hover:bg-gold-100/30 ${ctx.focus === r.n.id ? "bg-gold-100" : ""}`}>
                  <td className="px-2 py-1.5 text-xs text-muted">{r.n.no ?? "–"}</td>
                  <td className="min-w-[13rem] px-2 py-1.5" style={sort.col === "tree" && !ctx.hits && !heads ? { paddingLeft: 8 + Math.min(r.depth, 6) * 16 } : undefined}>
                    <button type="button" className="text-left font-semibold text-maroon-800 hover:underline" onClick={() => ctx.onOpen(r.n)}>
                      {r.kind === "spouse" && "⚭ "}<NameText gu={r.n.name} en={r.n.name_en} />
                    </button>
                    {!!r.n.issues?.length && <span title="તપાસવા જેવું · Please check"> ⚠️</span>}
                    <span className="block text-xs text-muted">
                      {r.n.forefather ? bi("ઉમેરેલા વડવા · Added forefather") : r.n.relation && r.n.relation_en ? <T gu={r.n.relation} en={r.n.relation_en} /> : r.n.relation ?? r.n.relation_en}
                      {" "}{r.n.late && !r.n.forefather ? bi("સ્વ. · Late") : ""} {r.n.birth_year ? age(r.n.birth_year) : ""}
                      {ctx.hits?.get(r.n.id) === 1 && <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">{bi("મળતું નામ · similar name")}</span>}
                    </span>
                  </td>
                  <td className="min-w-[11rem] px-2 py-1.5">
                    {r.up ? (
                      <button type="button" className="text-left text-maroon-700 hover:underline" onClick={() => ctx.onOpen(r.up!.n)}>
                        {r.kind === "spouse" && "⚭ "}<NameText gu={r.up.n.name} en={r.up.n.name_en} />{r.up.n.no != null && <span className="text-xs text-muted"> #{r.up.n.no}</span>}
                      </button>
                    ) : best ? (
                      <button type="button" className="text-left text-xs text-amber-800 underline decoration-dotted" onClick={() => ctx.onMenu(r.n.id)}>
                        {bi("કદાચ · maybe")} <NameText gu={best.n.name} en={best.n.name_en} />?
                      </button>
                    ) : r.n.brothers?.length && !r.n.link ? (
                      <button type="button" className="text-left text-xs text-amber-800 underline decoration-dotted" onClick={() => ctx.onMenu(r.n.id)}>{bi("કદાચ ભાઈઓ છે · may have brothers")}</button>
                    ) : <span className="text-muted">–</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5">
                    <LinkChip link={r.n.link} />
                    {r.n.link === "alone" && <span className="text-xs text-muted">{bi("અલગ રાખેલું · kept apart")}</span>}
                    {manage && r.n.link === "likely" && (
                      <span className="mt-1 flex gap-1">
                        <button type="button" className="rounded border border-green-700 px-1.5 text-xs font-semibold text-green-800 hover:bg-green-50" onClick={() => onConfirm(r, true)}>{bi("✓ સાચું · ✓ Right")}</button>
                        <button type="button" className="rounded border border-red-700 px-1.5 text-xs font-semibold text-red-700 hover:bg-red-50" onClick={() => onConfirm(r, false)}>{bi("✕ ખોટું · ✕ Wrong")}</button>
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-1.5">{bi(placeLabel(ctx.places, r.native))}</td>
                  <td className="px-2 py-1.5">{r.away && "📍 "}{r.n.forefather ? "–" : bi(placeLabel(ctx.places, r.n.place))}</td>
                  <td className="px-2 py-1.5">{r.size > 1 ? r.size : ""}</td>
                  <td className="px-2 py-1.5">
                    <span className="flex gap-1">
                      <button type="button" className={act} onClick={() => ctx.onMenu(r.n.id)}>{bi("⋯ જોડો · ⋯ Link")}</button>
                      <button type="button" className={act} onClick={() => onShow(r.n.id)} title="વૃક્ષમાં બતાવો · Show in tree" aria-label="વૃક્ષમાં બતાવો · Show in tree">🌳</button>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length > max && <div className="p-3 text-center"><Button kind="outline" onClick={() => setMax((m) => m + STEP * 2)}>{`વધુ બતાવો · Show more (${rows.length - max})`}</Button></div>}
      </div>
    </div>
  );
}
