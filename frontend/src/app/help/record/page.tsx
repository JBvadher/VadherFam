"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, handleAuthError, type HelpSummary } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { CAUSES, inr } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Card, Spinner, Title } from "@/components/ui";

export default function HelpRecord() {
  const { ok } = useRequireMember();
  const [list, setList] = useState<HelpSummary[] | null>(null);
  useEffect(() => {
    if (ok) api<{ requests: HelpSummary[] }>("/api/help").then((r) => setList(r.requests.filter((x) => x.status === "approved" || x.status === "closed"))).catch(handleAuthError);
  }, [ok]);
  if (!ok || !list) return <Spinner />;
  const total = (k: "given" | "confirmed" | "amount_needed") => list.reduce((s, r) => s + r[k], 0);
  return (
    <div className="space-y-5">
      <Title gu="હિસાબ" en="Record of help" sub="Every approved request, every gift and where the money went. Open to all members; nothing is ever deleted." />
      <Card>
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div>
            <dt className="text-xs text-muted">{bi("વિનંતીઓ · Requests")}</dt>
            <dd className="font-serif text-xl font-bold text-maroon-800">{list.length}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{bi("આપ્યું · Given")}</dt>
            <dd className="font-serif text-xl font-bold text-maroon-800">{inr(total("given"))}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{bi("મળ્યાની ખાતરી · Confirmed received")}</dt>
            <dd className="font-serif text-xl font-bold text-green-800">{inr(total("confirmed"))}</dd>
          </div>
        </dl>
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="py-2">Request</th>
                <th>Cause</th>
                <th className="text-right">Needed</th>
                <th className="text-right">Given</th>
                <th className="text-right">Confirmed</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="border-t border-gold-100">
                  <td className="py-2">
                    <Link href={`/help/view/?id=${r.id}`} className="text-maroon-800 underline">
                      {r.title}
                    </Link>
                    <div className="text-xs text-muted">{new Date(r.created_at).toLocaleDateString("en-IN")}</div>
                  </td>
                  <td>{bi(CAUSES[r.cause] ?? r.cause)}</td>
                  <td className="text-right">{inr(r.amount_needed)}</td>
                  <td className="text-right">{inr(r.given)}</td>
                  <td className="text-right">{inr(r.confirmed)}</td>
                  <td>{r.status === "closed" ? "Closed" : "Open"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
