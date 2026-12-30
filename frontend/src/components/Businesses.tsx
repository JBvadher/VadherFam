"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Business } from "@/lib/business";
import { useOccupations } from "@/lib/occupations";
import { bi } from "@/lib/lang";
import BusinessCard from "./BusinessCard";
import { Card, Heading, LinkButton } from "./ui";

/** Businesses on a person's profile. The person or their family can add one; an admin checks it before others see it. */
export default function Businesses({ personId, canEdit }: { personId: string; canEdit: boolean }) {
  const [items, setItems] = useState<Business[] | null>(null);
  const cat = useOccupations();
  useEffect(() => {
    api<{ items: Business[] }>("/api/business", { query: { person: personId } }).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [personId]);
  if (!items) return null;
  if (!items.length && !canEdit) return null;
  return (
    <Card>
      <Heading right={canEdit ? <LinkButton kind="outline" href={`/business/edit/?owner=${encodeURIComponent(personId)}`}>+ વ્યવસાય ઉમેરો · Add a business</LinkButton> : null}>
        🏪 વ્યવસાય · Businesses
      </Heading>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{bi("દુકાન, સેવા, ખેતી કે ઉદ્યોગ હોય તો અહીં ઉમેરો, જેથી સમાજના લોકો તમારી પાસેથી ખરીદી શકે અને તમને શોધી શકે. · Run a shop, service, farm or factory? Add it here so community members can find you and buy from you.")}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">{items.map((b) => <BusinessCard key={b.id} b={b} cat={cat} places={[]} />)}</ul>
      )}
      <p className="mt-2 text-xs text-muted">
        <Link href="/business/" className="underline">{bi("સમાજના બધા વ્યવસાય જુઓ · See all community businesses")}</Link>
      </p>
    </Card>
  );
}
