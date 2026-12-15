"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api, handleAuthError, type PlaceRef } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { age } from "@/lib/format";
import { NameText, T } from "@/lib/lang";
import { Alert, Card, inputCls, Spinner, Title } from "@/components/ui";

type Node = {
  id: string;
  name: string;
  name_en?: string;
  relation?: string;
  relation_en?: string;
  gender?: "M" | "F";
  birth_year?: number;
  late?: boolean;
  household_id?: string;
  residence?: string;
  spouses: Node[];
  children: Node[];
  branches: Node[];
};
type Group = { surname: string; surname_en: string; villages: { native: PlaceRef; families: Node[] }[] };

function count(n: Node): number {
  return 1 + n.spouses.length + n.children.reduce((s, c) => s + count(c), 0) + n.branches.reduce((s, b) => s + count(b), 0);
}

function matches(n: Node, q: string): boolean {
  const own = `${n.name} ${n.name_en ?? ""}`.toLowerCase().includes(q) || n.spouses.some((s) => `${s.name} ${s.name_en ?? ""}`.toLowerCase().includes(q));
  return own || n.children.some((c) => matches(c, q)) || n.branches.some((b) => matches(b, q));
}

function Person({ n, q }: { n: Node; q: string }) {
  const hit = q && `${n.name} ${n.name_en ?? ""}`.toLowerCase().includes(q);
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-1 ${hit ? "rounded bg-gold-300/60 px-1" : ""}`}>
      <Link href={`/person/?id=${n.id}`} className={`hover:underline ${n.gender === "F" ? "text-maroon-600" : "font-semibold text-maroon-800"}`}>
        <NameText gu={n.name} en={n.name_en} />
      </Link>
      {n.late && <span className="text-xs text-muted">(સ્વ.)</span>}
      {n.birth_year ? <span className="text-xs text-muted">{age(n.birth_year)}</span> : null}
    </span>
  );
}

function Branch({ n, q, depth }: { n: Node; q: string; depth: number }) {
  const kids = [...n.children, ...n.branches];
  const [open, setOpen] = useState(depth < 1);
  useEffect(() => {
    if (q) setOpen(true);
  }, [q]);
  return (
    <li className="relative pl-5 before:absolute before:left-1.5 before:top-0 before:h-full before:border-l before:border-gold-300 after:absolute after:left-1.5 after:top-3 after:w-3 after:border-t after:border-gold-300 last:before:h-3">
      <div className="flex flex-wrap items-center gap-x-2 py-0.5 text-sm">
        {kids.length > 0 ? (
          <button onClick={() => setOpen((o) => !o)} className="w-4 text-xs text-gold-700" aria-label={open ? "Collapse" : "Expand"}>
            {open ? "▾" : "▸"}
          </button>
        ) : (
          <span className="w-4" />
        )}
        <Person n={n} q={q} />
        {n.spouses.map((s) => (
          <span key={s.id} className="text-xs text-muted">
            ⚭ <Person n={s} q={q} />
          </span>
        ))}
        {n.household_id && depth > 0 && (
          <span className="rounded bg-stone-100 px-1.5 text-[10px] text-muted" title="A separate family in the list. Linked because the head's father has this name; please check.">
            separate family{n.residence ? ` · ${n.residence}` : ""} · likely link
          </span>
        )}
        {kids.length > 0 && !open && <span className="text-xs text-muted">+{kids.reduce((s, k) => s + count(k), 0)}</span>}
      </div>
      {open && kids.length > 0 && (
        <ul>
          {kids.map((c) => (
            <Branch key={c.id} n={c} q={q} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function TreePage() {
  const { ok, member } = useRequireMember(["superadmin"]);
  const [tree, setTree] = useState<Group[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [surname, setSurname] = useState("");

  useEffect(() => {
    if (!ok) return;
    api<{ tree: Group[] }>("/api/admin/tree")
      .then((r) => setTree(r.tree))
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok]);

  const query = q.trim().toLowerCase();
  const shown = useMemo(
    () =>
      (tree ?? [])
        .filter((g) => !surname || g.surname === surname)
        .map((g) => ({ ...g, villages: g.villages.map((v) => ({ ...v, families: v.families.filter((f) => !query || matches(f, query)) })).filter((v) => v.families.length) }))
        .filter((g) => g.villages.length),
    [tree, surname, query],
  );

  if (error) return <Alert>{error}</Alert>;
  if (!ok || !member || !tree) return <Spinner />;

  return (
    <div className="space-y-5">
      <Title gu="પરિવાર વૃક્ષ" en="Clan tree" sub="Built from the printed lists: each person sits under the family member whose name is their father's or husband's. Links between separate families are likely, not certain." />
      <Card>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a name in the tree" className={inputCls} />
          <select value={surname} onChange={(e) => setSurname(e.target.value)} className={inputCls}>
            <option value="">All surnames</option>
            {tree.map((g) => (
              <option key={g.surname} value={g.surname}>
                {g.surname} · {g.surname_en}
              </option>
            ))}
          </select>
        </div>
      </Card>
      {shown.map((g) => (
        <Card key={g.surname}>
          <h2 className="mb-2 font-serif text-xl font-bold text-maroon-800">
            <T gu={g.surname} en={g.surname_en} />{" "}
            <span className="text-sm font-normal text-muted">· {g.villages.reduce((s, v) => s + v.families.length, 0)} family trees</span>
          </h2>
          {g.villages.map((v) => (
            <div key={v.native.id ?? v.native.name_en} className="mb-3">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gold-700">
                મૂળ વતન · Native: <T gu={v.native.name_gu} en={v.native.name_en} />
              </div>
              <ul>
                {v.families.map((f) => (
                  <Branch key={f.id} n={f} q={query} depth={0} />
                ))}
              </ul>
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}
