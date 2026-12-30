/** The clan tree as the page uses it: one record per person, with who they hang under and where they live. */
import type { PlaceRef } from "./api";
import { clean, MatchIndex } from "./match";
import type { Option } from "@/components/SearchSelect";

export type Suggestion = { id: string; why: ("name" | "native" | "age")[] };
export type Node = {
  id: string;
  no?: number;
  name: string;
  name_en?: string;
  surname?: string;
  relation?: string;
  relation_en?: string;
  gender?: "M" | "F";
  birth_year?: number;
  late?: boolean;
  forefather?: boolean;
  household_id?: string;
  native?: string;
  place?: string;
  father?: string;
  link?: "admin" | "likely" | "alone";
  suggest?: Suggestion[];
  brothers?: string[];
  issues?: ("parent_young" | "parent_old" | "gender")[];
  spouses: Node[];
  children: Node[];
  branches: Node[];
};
export type Group = { surname: string; surname_en: string; villages: { native: PlaceRef; families: Node[] }[] };
export type Places = Record<string, PlaceRef>;
export type As = "child" | "spouse" | "sibling";
export type Req = { id: string; at: string; text: string; family?: string; parent?: string; pid?: string; parent_pid?: string; as?: As; status: string; note?: string };
export type Change = { id: string; at: string; by: string; what: string; as?: As; person?: string; no?: number; parent?: string; undone: boolean };

export type Rec = {
  n: Node;
  up?: Rec;
  kind: "root" | "child" | "spouse";
  clan: string;
  clanEn: string;
  native?: string;
  depth: number;
  /** Lives somewhere else than the person they hang under. */
  away: boolean;
  /** People in this branch, counting this person, wives and husbands. */
  size: number;
};
export type Index = { list: Rec[]; by: Map<string, Rec>; names: MatchIndex };

export const kidsOf = (n: Node) => [...n.children, ...n.branches];

export function buildIndex(groups: Group[]): Index {
  const list: Rec[] = [];
  const by = new Map<string, Rec>();
  const walk = (n: Node, up: Rec | undefined, kind: Rec["kind"], g: Group, native: string | undefined, depth: number): Rec => {
    let near = up;
    while (near && !near.n.place) near = near.up;
    const r: Rec = { n, up, kind, clan: g.surname, clanEn: g.surname_en, native: n.native || native, depth, away: !!(n.place && near && near.n.place !== n.place), size: n.forefather ? 0 : 1 };
    list.push(r);
    by.set(n.id, r);
    for (const s of n.spouses) r.size += walk(s, r, "spouse", g, r.native, depth).size;
    for (const c of kidsOf(n)) r.size += walk(c, r, "child", g, r.native, depth + 1).size;
    return r;
  };
  for (const g of groups) for (const v of g.villages) for (const f of v.families) walk(f, undefined, "root", g, v.native.id, 0);
  return { list, by, names: new MatchIndex(list.map((r) => `${r.n.name} ${r.n.name_en ?? ""}`)) };
}

/** Is `id` the same person as `top`, or somewhere below them? */
export function within(ix: Index, id: string, top: string): boolean {
  for (let r = ix.by.get(id); r; r = r.up) if (r.n.id === top) return true;
  return false;
}

export type Show = "all" | "likely" | "suggest" | "brothers" | "alone" | "away" | "issues";
export type Filters = { q: string; clan: string; live: string[]; native: string[]; show: Show };
export const NO_FILTERS: Filters = { q: "", clan: "", live: [], native: [], show: "all" };

const isOpenQuestion = (r: Rec) => r.kind === "root" && !r.n.link && !r.n.forefather;

export function shows(r: Rec, show: Show): boolean {
  switch (show) {
    case "likely": return r.n.link === "likely";
    case "suggest": return isOpenQuestion(r) && !!r.n.suggest?.length;
    case "brothers": return isOpenQuestion(r) && !!r.n.brothers?.length;
    case "alone": return r.kind === "root" && !r.n.forefather;
    case "away": return r.away;
    case "issues": return !!r.n.issues?.length;
    default: return true;
  }
}

/** For everyone in ix.list, in order: 2 = this name, 1 = a similar name, 0 = no. "#12" or "12" is person number 12. */
export function searchNames(ix: Index, q: string): number[] {
  const no = clean(q).trim().match(/^#?\s*(\d{1,5})$/);
  if (no) return ix.list.map((r) => (r.n.no === Number(no[1]) ? 2 : 0));
  return ix.names.search(q);
}

const inPlace = (places: Places, id: string | undefined, picked: string[]) =>
  !picked.length || (!!id && picked.some((p) => p === id || (p.startsWith("d:") && places[id]?.district === p.slice(2))));

/** Everyone who passes the filters (2 exact, 1 likely name), or null when nothing is filtered. */
export function findHits(ix: Index, places: Places, f: Filters): Map<string, number> | null {
  const q = f.q.trim();
  if (!q && !f.live.length && !f.native.length && f.show === "all") return null;
  const out = new Map<string, number>();
  const names = q ? searchNames(ix, q) : null;
  for (const [i, r] of ix.list.entries()) {
    if (f.clan && r.clan !== f.clan) continue;
    if (!inPlace(places, r.n.place, f.live) || !inPlace(places, r.native, f.native) || !shows(r, f.show)) continue;
    // an added forefather lives nowhere; he is never a match for a place
    if (r.n.forefather && f.live.length) continue;
    const m = names ? names[i] : 2;
    if (m) out.set(r.n.id, m);
  }
  return out;
}

/** Everyone above the given people, so their branches can be opened. */
export function pathsTo(ix: Index, ids: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const id of ids) for (let r = ix.by.get(id)?.up; r && !out.has(r.n.id); r = r.up) out.add(r.n.id);
  return out;
}

/** Places for a filter, whole districts first, each with how many people. */
export function placeOptions(places: Places, ids: (string | undefined)[]): Option[] {
  const n = new Map<string, number>();
  const d = new Map<string, Set<string>>();
  for (const id of ids) {
    if (!id) continue;
    n.set(id, (n.get(id) ?? 0) + 1);
    const dist = places[id]?.district;
    if (dist) d.set(dist, (d.get(dist) ?? new Set()).add(id));
  }
  const towns = [...n].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ value: id, label: placeLabel(places, id), count, group: "ગામ / શહેર · Towns and villages" }));
  const dists = [...d].filter(([, s]) => s.size > 1).map(([name, s]) => ({
    value: `d:${name}`, label: districtLabel(name), count: [...s].reduce((t, id) => t + (n.get(id) ?? 0), 0), group: "આખો જિલ્લો · Whole districts",
  })).sort((a, b) => b.count - a.count);
  return [...towns, ...dists];
}

const DISTRICTS: Record<string, string> = {
  Ahmedabad: "અમદાવાદ", Anand: "આણંદ", Bharuch: "ભરૂચ", Kheda: "ખેડા", Navsari: "નવસારી", Rajkot: "રાજકોટ", Surat: "સુરત",
  Surendranagar: "સુરેન્દ્રનગર", Thane: "થાણે",
};
const districtLabel = (name: string) => `${DISTRICTS[name] ?? name} જિલ્લો · ${name} district`;

export function placeLabel(places: Places, id?: string): string {
  const p = id ? places[id] : undefined;
  if (!p) return "";
  return p.name_gu && p.name_gu !== p.name_en ? `${p.name_gu} · ${p.name_en}` : p.name_en;
}
