"use client";

import Link from "next/link";
import type { Member } from "@/lib/api";
import { bi } from "@/lib/lang";
import { useWaiting } from "@/lib/useWaiting";
import { total, type Waiting } from "@/lib/waiting";

const KINDS: [keyof Waiting, string, string, string][] = [
  ["adminRequests", "🛡", "એડમિન બનવાની વિનંતી · Wants to be an admin", "/admin/#inbox"],
  ["signups", "👤", "નવી નોંધણી · New sign-ups", "/admin/#requests"],
  ["help", "🙏", "મદદની વિનંતી · Help requests", "/admin/#requests"],
  ["posts", "📝", "સમાજની પોસ્ટ · Community posts", "/admin/#requests"],
  ["volunteers", "🤝", "નવા સ્વયંસેવક · New volunteers", "/admin/#requests"],
  ["messages", "✉️", "સંદેશા અને સૂચનો · Messages and suggestions", "/admin/#inbox"],
];

/** Home page, admins only: what is waiting for them. Shows nothing when all is done. */
export default function WaitingAlert({ member }: { member: Member | null }) {
  const w = useWaiting(member);
  if (!w || total(w) === 0) return null;
  return (
    <section role="status" className="rounded-2xl border-2 border-maroon-700 bg-gold-100 p-4 shadow-sm">
      <h2 className="font-serif text-lg font-bold text-maroon-800">
        🔔 {bi("એડમિનની રાહ જુએ છે · Waiting for an admin")} ({total(w)})
      </h2>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        {KINDS.filter(([k]) => w[k] > 0).map(([k, icon, label, to]) => (
          <Link key={k} href={to} className="inline-flex items-center gap-2 rounded-lg border border-gold-300 bg-white px-3 py-2 font-semibold text-maroon-800 hover:bg-gold-100">
            <span aria-hidden>{icon}</span>
            <span>{bi(label)}</span>
            <span className="rounded-full bg-maroon-700 px-2 text-xs leading-5 text-white">{w[k]}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
