"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, handleAuthError, type HelpSummary } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { bi } from "@/lib/lang";
import HelpCard from "@/components/HelpCard";
import { Card, Heading, LinkButton, Spinner, Title } from "@/components/ui";
import { Empty, HowItWorks, Intro } from "@/components/Guide";

export default function HelpPage() {
  const { ok, member } = useRequireMember();
  const [list, setList] = useState<HelpSummary[] | null>(null);
  useEffect(() => {
    if (ok) api<{ requests: HelpSummary[] }>("/api/help").then((r) => setList(r.requests)).catch(handleAuthError);
  }, [ok]);
  if (!ok || !member || !list) return <Spinner />;
  const open = list.filter((r) => r.status === "approved");
  const mine = list.filter((r) => r.status === "pending" || r.status === "rejected");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title gu="મદદ" en="Help each other" sub="Requests checked and approved by two admins. You give straight to the family; this site never holds money." />
        <LinkButton href="/help/new/">+ મદદ માટે વિનંતી · Ask for help</LinkButton>
      </div>
      <Intro page="help" />
      <Card>
        <Heading>ખુલ્લી વિનંતીઓ · Open requests</Heading>
        {open.length === 0 ? <Empty page="help" /> : <ul className="space-y-3">{open.map((r) => <HelpCard key={r.id} r={r} />)}</ul>}
      </Card>
      {mine.length > 0 && (
        <Card>
          <Heading>મંજૂરી બાકી · Waiting or not approved</Heading>
          <p className="mb-3 text-sm text-muted">Only admins and the member who raised a request see it before it is approved.</p>
          <ul className="space-y-3">
            {mine.map((r) => (
              <HelpCard key={r.id} r={r} />
            ))}
          </ul>
        </Card>
      )}
      <p className="text-center text-sm">
        <Link href="/help/record/" className="underline">
          {bi("સંપૂર્ણ હિસાબ · Full record of all help given")}
        </Link>
      </p>
      <HowItWorks page="help" />
    </div>
  );
}
