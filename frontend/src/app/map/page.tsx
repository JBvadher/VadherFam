"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, handleAuthError, type MapPoint, type Place } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { Card, Heading, Spinner, Title } from "@/components/ui";
import { HowItWorks, Intro } from "@/components/Guide";
import { bi } from "@/lib/lang";

const PeopleMap = dynamic(() => import("@/components/PeopleMap"), {
  ssr: false,
  loading: () => <div className="h-[65vh] animate-pulse rounded-2xl bg-gold-100" />,
});

type Data = { points: MapPoint[]; places: Place[] };

export default function MapPage() {
  const { ok } = useRequireMember();
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    if (ok) api<Data>("/api/places").then(setD).catch(handleAuthError);
  }, [ok]);
  if (!ok || !d) return <Spinner />;

  const hh = d.places.reduce((s, p) => s + p.households, 0);
  const people = d.places.reduce((s, p) => s + p.people, 0);

  return (
    <div className="space-y-5">
      <Title
        gu="પરિવાર ક્યાં રહે છે"
        en="Where the family lives"
        sub={`${hh} households · ${people} people. Each circle shows households (top) and people (below). Hover for the place; zoom out for Gujarat, India and the world.`}
      />
      <Intro page="map" />
      <PeopleMap points={d.points} />
      <Card>
        <Heading>ગામ / શહેર પ્રમાણે · By town or village</Heading>
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="py-2">Place</th>
              <th className="py-2 text-right">Households</th>
              <th className="py-2 text-right">People</th>
            </tr>
          </thead>
          <tbody>
            {d.places.map((p) => (
              <tr key={p.id} className="border-t border-gold-100">
                <td className="py-2">
                  <Link href={`/search/?place=${p.id}`} className="text-maroon-800 hover:underline">
                    {bi(`${p.name_gu} · ${p.name_en}`)}
                  </Link>
                </td>
                <td className="py-2 text-right font-semibold">{p.households}</td>
                <td className="py-2 text-right">{p.people}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <HowItWorks page="map" />
    </div>
  );
}
