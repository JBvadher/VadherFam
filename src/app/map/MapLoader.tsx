"use client";

import dynamic from "next/dynamic";
import type { PlaceCount } from "./page";

const PeopleMap = dynamic(() => import("@/components/PeopleMap"), {
  ssr: false,
  loading: () => <div className="h-[60vh] animate-pulse rounded-xl bg-stone-200" />,
});

export default function MapLoader({ places }: { places: PlaceCount[] }) {
  return <PeopleMap places={places} />;
}
