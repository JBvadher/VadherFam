"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, handleAuthError, type PlaceRef } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { bi, NameText } from "@/lib/lang";
import { Alert, Button, Card, Field, Heading, inputCls, Spinner } from "@/components/ui";

type Data = {
  place: PlaceRef;
  families: { household_id: string; members: number; head_id?: string; head_name?: string; head_name_en?: string; surname?: string; residence?: PlaceRef | null; residence_text?: string }[];
  info: { temple: string; history: string; notes: string };
  updated_at?: string;
  can_edit: boolean;
};

function View() {
  const { ok } = useRequireMember();
  const id = useSearchParams().get("id") ?? "";
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<Data["info"] | null>(null);
  const load = useCallback(() => {
    api<Data>("/api/village", { query: { id } }).then(setD).catch((e) => handleAuthError(e) || setError(e.message));
  }, [id]);
  useEffect(() => {
    if (ok && id) load();
  }, [ok, id, load]);
  if (error) return <Alert>{error}</Alert>;
  if (!ok || !d) return <Spinner />;
  const save = async () => {
    try {
      await api("/api/admin/village", { method: "POST", body: { id, ...edit } });
      setEdit(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const info = d.info;
  return (
    <div className="space-y-5">
      <h1 className="font-serif text-3xl font-bold text-maroon-800">
        🛕 <NameText gu={d.place.name_gu} en={d.place.name_en} />
      </h1>
      <Card>
        <Heading right={d.can_edit && !edit ? <Button kind="ghost" onClick={() => setEdit(info)}>{bi("બદલો · Edit")}</Button> : undefined}>
          ગામ વિશે · About the village
        </Heading>
        {edit ? (
          <div className="space-y-3">
            <Field label="મંદિર · Temple">
              <textarea className={inputCls} rows={2} value={edit.temple} onChange={(e) => setEdit({ ...edit, temple: e.target.value })} />
            </Field>
            <Field label="ઇતિહાસ · History">
              <textarea className={inputCls} rows={5} value={edit.history} onChange={(e) => setEdit({ ...edit, history: e.target.value })} />
            </Field>
            <Field label="અન્ય · Other notes">
              <textarea className={inputCls} rows={2} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
            </Field>
            <div className="flex gap-2">
              <Button onClick={save}>{bi("સાચવો · Save")}</Button>
              <Button kind="ghost" onClick={() => setEdit(null)}>{bi("રદ · Cancel")}</Button>
            </div>
          </div>
        ) : info.temple || info.history || info.notes ? (
          <div className="space-y-2 text-sm">
            {info.temple && <p><b>{bi("મંદિર · Temple")}:</b> {info.temple}</p>}
            {info.history && <p className="whitespace-pre-wrap">{info.history}</p>}
            {info.notes && <p className="text-muted">{info.notes}</p>}
          </div>
        ) : (
          <p className="text-sm text-muted">Nothing written yet. Admins can add the temple and history; send them what you know with “Message the admins” below.</p>
        )}
      </Card>
      <Card>
        <Heading>{`પરિવારો · Families (${d.families.length})`}</Heading>
        <ul className="divide-y divide-gold-100">
          {d.families.map((f) => (
            <li key={f.household_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              {f.head_id ? (
                <Link href={`/person/?id=${encodeURIComponent(f.head_id)}`} className="font-semibold text-maroon-800 underline-offset-2 hover:underline">
                  <NameText gu={f.head_name ?? ""} en={f.head_name_en} />
                </Link>
              ) : (
                <span>{f.household_id}</span>
              )}
              <span className="text-muted">
                {f.members} people
                {f.residence ? (
                  <>
                    {" · "}
                    <NameText gu={f.residence.name_gu} en={f.residence.name_en} />
                  </>
                ) : f.residence_text ? ` · ${f.residence_text}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </Card>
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
