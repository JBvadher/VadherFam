import Link from "next/link";
import type { HelpSummary } from "@/lib/api";
import { CAUSES, inr } from "@/lib/format";
import { Badge } from "./ui";

const STATUS: Record<string, [string, "gold" | "green" | "stone" | "maroon"]> = {
  pending: ["મંજૂરી બાકી · Waiting for admins", "gold"],
  approved: ["ખુલ્લું · Open for help", "green"],
  closed: ["પૂર્ણ · Closed", "stone"],
  rejected: ["નામંજૂર · Not approved", "maroon"],
};

export function Progress({ given, confirmed, needed }: { given: number; confirmed: number; needed: number }) {
  const pct = (n: number) => `${Math.min(100, (n / Math.max(needed, 1)) * 100)}%`;
  return (
    <div>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-stone-200">
        <div className="absolute inset-y-0 left-0 bg-gold-300" style={{ width: pct(given) }} />
        <div className="absolute inset-y-0 left-0 bg-green-700" style={{ width: pct(confirmed) }} />
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-x-3 text-xs text-muted">
        <span>
          <b className="text-ink">{inr(given)}</b> given of {inr(needed)} · {inr(confirmed)} confirmed received
        </span>
      </div>
    </div>
  );
}

export default function HelpCard({ r }: { r: HelpSummary }) {
  const [label, tone] = STATUS[r.status] ?? [r.status, "stone"];
  return (
    <li className="rounded-xl border border-gold-300/60 bg-paper p-4 shadow-sm">
      <div className="mb-1 flex flex-wrap items-center gap-2">
        <Badge tone={tone}>{label}</Badge>
        <Badge tone="stone">{CAUSES[r.cause] ?? r.cause}</Badge>
        {r.deadline && r.status === "approved" && <span className="text-xs text-muted">by {new Date(r.deadline).toLocaleDateString("en-IN")}</span>}
      </div>
      <Link href={`/help/view/?id=${r.id}`} className="font-serif text-lg font-semibold text-maroon-800 hover:underline">
        {r.title}
      </Link>
      <div className="mb-2 text-sm text-muted">For {r.beneficiary_name}</div>
      <Progress given={r.given} confirmed={r.confirmed} needed={r.amount_needed} />
    </li>
  );
}
