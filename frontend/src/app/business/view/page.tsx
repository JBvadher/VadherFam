"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, go, handleAuthError, href, type Place } from "@/lib/api";
import type { Business } from "@/lib/business";
import { waShare } from "@/lib/format";
import { useRequireMember } from "@/lib/useMember";
import { bi, NameText } from "@/lib/lang";
import BusinessDetails from "@/components/BusinessDetails";
import { StatusBadges } from "@/components/BusinessCard";
import { Alert, Button, Card, LinkButton, Spinner } from "@/components/ui";

function View() {
  const { ok } = useRequireMember();
  const id = useSearchParams().get("id") ?? "";
  const [b, setB] = useState<Business | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [draft, setDraft] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<{ item: Business }>("/api/business/one", { query: { id } }).then((r) => setB(r.item)).catch((e) => handleAuthError(e) || setError(e.message));
  }, [id]);
  useEffect(() => {
    if (!ok) return;
    load();
    api<{ places: Place[] }>("/api/places").then((r) => setPlaces(r.places)).catch(() => {});
  }, [ok, load]);

  if (error && !b) return <Alert>{error}</Alert>;
  if (!ok || !b) return <Spinner />;
  const act = (path: string, body: object) => {
    setError("");
    return api<{ item?: Business }>(path, { body: { id, ...body } }).then((r) => (r.item ? setB(r.item) : load())).catch((e) => setError(e.message));
  };
  const shown = draft && b.draft ? { ...b, ...b.draft } : b;
  return (
    <div className="space-y-5">
      <Link href="/business/" className="text-sm text-maroon-700 underline">← {bi("બધા વ્યવસાય · All businesses")}</Link>
      <Card>
        <div className="mb-4 flex flex-wrap items-start gap-4 border-b border-gold-300/60 pb-4">
          {b.thumb && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`data:image/jpeg;base64,${b.thumb}`} alt="" className="h-20 w-20 rounded-xl object-cover" />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-2xl font-bold text-maroon-800"><NameText gu={shown.title} en={shown.title_en || undefined} /></h1>
            {shown.tagline && <p className="text-muted">{shown.tagline}</p>}
            <div className="mt-1 flex flex-wrap gap-1.5"><StatusBadges b={b} /></div>
          </div>
        </div>
        {b.can_edit && b.status === "rejected" && b.review_note && <Alert>{bi("એડમિનની નોંધ · Admin's note")}: {b.review_note}</Alert>}
        {b.can_edit && b.draft_note && <Alert>{bi("ફેરફાર મંજૂર ન થયા · Your changes were not approved")}: {b.draft_note}</Alert>}
        {b.draft && (
          <p className="mb-3 text-sm">
            {bi("તમારા ફેરફાર એડમિન તપાસે ત્યાં સુધી બીજાને જૂની વિગત દેખાય છે. · Others see the earlier version until an admin checks your changes.")}{" "}
            <button type="button" className="font-semibold text-maroon-700 underline" onClick={() => setDraft(!draft)}>{draft ? bi("હાલ દેખાતી વિગત · See the live version") : bi("મારા ફેરફાર જુઓ · See my changes")}</button>
          </p>
        )}
        <BusinessDetails b={shown} places={places} />
      </Card>
      {error && <Alert>{error}</Alert>}
      {b.status === "approved" && !b.paused && (
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            {!b.can_edit && (
              <Button kind={b.recommended ? "primary" : "outline"} aria-pressed={b.recommended} onClick={() => act("/api/business/recommend", { on: !b.recommended })}>
                {b.recommended ? "👍 તમે ભલામણ કરી છે · You recommend this" : "👍 ભલામણ કરો · Recommend"}
              </Button>
            )}
            <a className="inline-flex rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800" target="_blank" rel="noreferrer noopener"
              href={waShare(`🏪 ${b.title}${b.tagline ? `\n${b.tagline}` : ""}\n${typeof window === "undefined" ? "" : window.location.origin}${href(`/business/view/?id=${encodeURIComponent(b.id)}`)}`)}>
              {bi("WhatsApp પર શેર કરો · Share on WhatsApp")}
            </a>
          </div>
          <p className="mt-2 text-sm text-muted">
            {b.recommends > 0
              ? <>👍 <b className="text-ink">{b.recommends}</b> {bi("સભ્યોની ભલામણ · recommended by members")}{b.recommended_by?.length ? `: ${b.recommended_by.join(", ")}` : ""}</>
              : bi("કામ સારું લાગ્યું હોય તો ભલામણ કરો; તમારું નામ દેખાશે. · If their work was good, recommend them. Your name will show.")}
          </p>
        </Card>
      )}
      {b.can_edit && (
        <Card>
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/business/edit/?id=${encodeURIComponent(b.id)}`}>✎ વિગતો બદલો · Edit</LinkButton>
            <Button kind="outline" onClick={() => act("/api/business/pause", { paused: !b.paused })}>{b.paused ? "ફરી ચાલુ કરો · Show it again" : "થોડા સમય માટે બંધ કરો · Pause for a while"}</Button>
            {sure ? (
              <Button kind="danger" onClick={() => api("/api/business/remove", { body: { id } }).then(() => go("/business/")).catch((e) => setError(e.message))}>ખાતરી છે, કાઢો · Yes, take it down</Button>
            ) : (
              <Button kind="ghost" onClick={() => setSure(true)}>કાઢી નાખો · Take down</Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <View />
    </Suspense>
  );
}
