"use client";

import { useRequireMember } from "@/lib/useMember";
import { bi } from "@/lib/lang";
import { UPDATES } from "@/lib/updates";
import { Card, Spinner, Title } from "@/components/ui";

export default function UpdatesPage() {
  const { ok } = useRequireMember();
  if (!ok) return <Spinner />;
  return (
    <div className="space-y-5">
      <Title gu="નવું શું છે" en="What's new" sub="How the website is growing: what we added, when, and why." />
      {UPDATES.map((u, i) => (
        <Card key={i}>
          <div className="text-xs font-semibold uppercase tracking-wide text-gold-700">
            {bi(`${new Date(u.date).toLocaleDateString("gu-IN", { day: "numeric", month: "long", year: "numeric" })} · ${new Date(u.date).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}`)}
          </div>
          <h2 className="font-serif text-xl font-semibold text-maroon-800">{bi(u.title)}</h2>
          {u.why && <p className="mt-1 text-sm italic text-muted">{bi(u.why)}</p>}
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {u.items.map((t) => <li key={t}>{bi(t)}</li>)}
          </ul>
        </Card>
      ))}
    </div>
  );
}
