"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, isAdmin, type Place } from "@/lib/api";
import { type BizContent, type Business, EMPTY } from "@/lib/business";
import { useRequireMember } from "@/lib/useMember";
import { bi } from "@/lib/lang";
import BusinessForm from "@/components/BusinessForm";
import PersonPicker from "@/components/PersonPicker";
import { Alert, Card, LinkButton, Spinner, Title } from "@/components/ui";

type Owner = { id: string; name: string; name_en?: string };
type Start = { owner?: string; work_line?: string; family: Owner[]; prefill: Partial<BizContent> };
type Ready = { initial: BizContent; family: Owner[]; owners: string[]; workLine?: string };

/** Only the parts the form edits, with nothing left undefined. */
const fill = (x: Partial<BizContent>) => Object.fromEntries(Object.entries(EMPTY).map(([k, d]) => [k, (x as Record<string, unknown>)[k] ?? d])) as BizContent;

function Edit() {
  const { ok, member } = useRequireMember();
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const [owner, setOwner] = useState(params.get("owner") ?? "");
  const [ready, setReady] = useState<Ready | null>(null);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [done, setDone] = useState<{ id: string; status: string } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ok) return;
    setReady(null);
    api<{ places: Place[] }>("/api/places").then((r) => setPlaces(r.places)).catch(() => setPlaces([]));
    const start = (o: string) => api<Start>("/api/business/start", { query: o ? { owner: o } : {} });
    const load = async () => {
      if (!id) {
        const s = await start(owner);
        return setReady({ initial: fill({ ...EMPTY, ...s.prefill }), family: s.family, owners: s.owner ? [s.owner] : [], workLine: s.work_line });
      }
      const { item } = await api<{ item: Business }>("/api/business/one", { query: { id } });
      const now = { ...item, ...(item.draft ?? {}) };
      const ids = item.draft?.owner_pids ?? item.owners.map((x) => x.id);
      const s = await start(ids[0] ?? "").catch(() => ({ family: [] as Owner[] }));
      const family = [...item.owners, ...s.family.filter((x) => !item.owners.some((y) => y.id === x.id))];
      setReady({ initial: fill(now), family, owners: ids });
    };
    load().catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok, id, owner]);

  if (!ok || !member) return <Spinner />;
  if (done)
    return (
      <Card className="space-y-4 text-center">
        <p className="text-3xl">🎉</p>
        <p className="font-serif text-lg text-maroon-800">
          {done.status === "approved"
            ? bi("વ્યવસાય હવે બધા સભ્યોને દેખાય છે. · The business now shows to all members.")
            : done.status === "draft"
              ? bi("ફેરફાર મોકલાયા. એડમિન તપાસે ત્યાં સુધી જૂની વિગત દેખાશે. · Changes sent. The earlier version shows until an admin checks them.")
              : bi("મોકલાયો. એડમિન તપાસે પછી બધાને દેખાશે. · Sent. It shows to everyone once an admin checks it.")}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <LinkButton href={`/business/view/?id=${encodeURIComponent(done.id)}`}>કેવું દેખાય છે તે જુઓ · See how it looks</LinkButton>
          <LinkButton kind="outline" href="/business/">બધા વ્યવસાય · All businesses</LinkButton>
        </div>
      </Card>
    );
  return (
    <div className="space-y-5">
      <Title gu={id ? "વ્યવસાય બદલો" : "વ્યવસાય ઉમેરો"} en={id ? "Edit business" : "List a business"} sub="નામ અને એક સંપર્ક પૂરતો છે; બાકીનું ગમે ત્યારે ઉમેરી શકો. · A name and one contact is enough; you can add the rest any time." />
      {isAdmin(member) && !id && (
        <Card>
          <p className="mb-2 text-sm font-semibold">{bi("કોના માટે ઉમેરો છો? (એડમિન) · Who is it for? (admins)")}</p>
          <PersonPicker onPick={(h) => setOwner(h.id)} />
        </Card>
      )}
      {error && <Alert>{error}</Alert>}
      {!ready || !places ? !error && <Spinner /> : (
        <>
          {ready.workLine && !id && <Alert kind="info">{bi("પ્રોફાઇલમાં કામ · Work on the profile")}: {ready.workLine}</Alert>}
          <BusinessForm key={id + owner} id={id || undefined} {...ready} places={places} onDone={(i, status) => { setDone({ id: i, status }); window.scrollTo(0, 0); }} />
        </>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <Edit />
    </Suspense>
  );
}
