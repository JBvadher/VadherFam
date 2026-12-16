"use client";

import { isAdmin } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { bi } from "@/lib/lang";
import { adminDuties, EFFORT, memberFeatures, type Effort } from "@/lib/features";
import { Heading, Spinner, Title } from "@/components/ui";
import FeatureCard from "@/components/FeatureCard";
import { HowItWorks, Intro } from "@/components/Guide";

const ORDER: Effort[] = ["quick", "regular", "commitment"];

export default function WhatICanDo() {
  const { ok, member } = useRequireMember();
  if (!ok || !member) return <Spinner />;
  const all = memberFeatures();
  return (
    <div className="space-y-6">
      <Title gu="હું શું કરી શકું" en="What I can do" sub="Every way you can help the community, small or big. Nothing is required; pick what feels right." />
      <Intro page="do" />
      {ORDER.map((e) => {
        const items = all.filter((f) => f.effort === e);
        if (!items.length) return null;
        return (
          <section key={e}>
            <Heading>{EFFORT[e][0]}</Heading>
            <p className="-mt-1 mb-3 text-sm text-muted">{bi(EFFORT[e][1])}</p>
            <ul className="grid gap-3 sm:grid-cols-2">
              {items.map((f) => <li key={f.id}><FeatureCard f={f} /></li>)}
            </ul>
          </section>
        );
      })}
      {isAdmin(member) && (
        <section id="admin-duties" className="scroll-mt-24">
          <Heading>{"🛡 મારી એડમિન જવાબદારીઓ · My admin responsibilities"}</Heading>
          <ul className="grid gap-3 sm:grid-cols-2">
            {adminDuties().map((f) => <li key={f.id}><FeatureCard f={f} /></li>)}
          </ul>
        </section>
      )}
      <HowItWorks page="do" />
    </div>
  );
}
