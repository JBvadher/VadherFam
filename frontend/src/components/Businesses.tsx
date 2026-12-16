"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type BoardItem } from "@/lib/api";
import { showPhone, telLink, waLink } from "@/lib/format";
import { bi } from "@/lib/lang";
import PostForm, { SUBS } from "./PostForm";
import { Alert, Badge, Button, Card, Heading, Modal } from "./ui";

const BIZ_SUBS = ["shop", "service", "manufacturing", "farming", "other"];

/** Businesses on a person's profile. The person or their family can add one; an admin checks it before others see it. */
export default function Businesses({ personId, canEdit, name }: { personId: string; canEdit: boolean; name: string }) {
  const [items, setItems] = useState<BoardItem[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const load = useCallback(() => {
    api<{ items: BoardItem[] }>("/api/board", { query: { kind: "business", person: personId } }).then((r) => setItems(r.items)).catch(() => setItems([]));
  }, [personId]);
  useEffect(load, [load]);
  if (!items) return null;
  if (!items.length && !canEdit) return null;
  return (
    <Card>
      <Heading right={canEdit ? <Button kind="outline" onClick={() => (setAdding(true), setNotice(""))}>{bi("+ વ્યવસાય ઉમેરો · Add a business")}</Button> : null}>
        {bi("🏪 વ્યવસાય · Businesses")}
      </Heading>
      {notice && <Alert kind="ok">{bi(notice)}</Alert>}
      {items.length === 0 ? (
        <p className="text-sm text-muted">{bi("દુકાન, સેવા, ખેતી કે ઉદ્યોગ હોય તો અહીં ઉમેરો, જેથી સમાજના લોકો તમારી પાસેથી ખરીદી શકે અને તમને શોધી શકે. · Run a shop, service, farm or factory? Add it here so community members can find you and buy from you.")}</p>
      ) : (
        <ul className="divide-y divide-gold-100 text-sm">
          {items.map((b) => (
            <li key={b.id} className="space-y-1 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-maroon-800">{b.title}</span>
                <Badge tone="stone">{bi(SUBS[b.sub] ?? b.sub)}</Badge>
                {b.status === "pending" && <Badge tone="gold">{bi("એડમિન તપાસે છે · Waiting for an admin")}</Badge>}
                {b.status === "rejected" && <Badge tone="maroon">{bi("સુધારો જરૂરી · Needs changes")}</Badge>}
              </div>
              <div className="text-muted">{[b.trade, b.city].filter(Boolean).join(" · ")}</div>
              {b.body && <p className="whitespace-pre-wrap">{b.body}</p>}
              {b.status === "rejected" && b.review_note && <p className="text-maroon-800">{b.review_note}</p>}
              <div className="flex flex-wrap gap-2">
                {b.contact && <a className="rounded-md border border-gold-300 px-3 py-1" href={telLink(b.contact)}>📞 {showPhone(b.contact)}</a>}
                {b.contact && <a className="rounded-md border border-gold-300 px-3 py-1" href={waLink(b.contact)} target="_blank" rel="noreferrer">WhatsApp</a>}
                {b.link && <a className="rounded-md border border-gold-300 px-3 py-1" href={b.link} target="_blank" rel="noreferrer">🔗 {bi("વેબસાઇટ · Website")}</a>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-muted">
        <Link href="/board/?kind=business" className="underline">{bi("સમાજના બધા વ્યવસાય જુઓ · See all community businesses")}</Link>
      </p>
      {adding && (
        <Modal title={`વ્યવસાય ઉમેરો · Add a business: ${name}`} onClose={() => setAdding(false)}>
          <PostForm
            kind="business"
            subs={BIZ_SUBS}
            ownerPid={personId}
            onDone={(status) => {
              setAdding(false);
              setNotice(status === "approved" ? "ઉમેરાયો · Added." : "મોકલાયો. એડમિન તપાસે પછી બધાને દેખાશે. · Sent. It shows to everyone once an admin checks it.");
              load();
            }}
          />
        </Modal>
      )}
    </Card>
  );
}
