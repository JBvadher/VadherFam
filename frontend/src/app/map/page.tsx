"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { api, handleAuthError, type Place } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";

const PeopleMap = dynamic(() => import("@/components/PeopleMap"), {
  ssr: false,
  loading: () => <div className="h-[60vh] animate-pulse rounded-xl bg-stone-200" />,
});

export default function MapPage() {
  const { ok } = useRequireMember();
  const [places, setPlaces] = useState<Place[] | null>(null);
  useEffect(() => {
    if (ok) api<{ places: Place[] }>("/api/places").then((r) => setPlaces(r.places)).catch(handleAuthError);
  }, [ok]);
  if (!ok) return null;

  const all = places ?? [];
  const onMap = all.filter((p) => p.lat != null && p.lng != null);
  const total = all.reduce((s, p) => s + p.people, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">પરિવાર ક્યાં રહે છે · Where the family lives</h1>
        <p className="text-sm text-stone-600">
          {total} people in {all.length} places. Hover a dot to see how many people live there. Zoom out to see totals for Gujarat, India and the world.
        </p>
      </div>
      {places ? <PeopleMap places={onMap} /> : <div className="h-[60vh] animate-pulse rounded-xl bg-stone-200" />}
      <table className="w-full overflow-hidden rounded-xl bg-white text-sm shadow">
        <thead className="bg-stone-100 text-left">
          <tr>
            <th className="p-2">ગામ / શહેર · Place</th>
            <th className="p-2 text-right">People</th>
            <th className="p-2 text-right">Households</th>
          </tr>
        </thead>
        <tbody>
          {all.map((p) => (
            <tr key={p.id} className="border-t">
              <td className="p-2">
                <a href={`/search/?place=${p.id}`} className="text-orange-800 hover:underline">
                  {p.name_gu} · {p.name_en}
                </a>
                {p.approximate && p.lat != null && <span className="ml-2 text-xs text-stone-500">(pin approximate)</span>}
                {p.lat == null && <span className="ml-2 text-xs text-stone-500">(not on map yet)</span>}
              </td>
              <td className="p-2 text-right">{p.people}</td>
              <td className="p-2 text-right">{p.households}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
