"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, go, handleAuthError, isAdmin, type Household, type Person } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import ProfileForm from "@/components/ProfileForm";
import { Alert, Spinner, Title } from "@/components/ui";

type Data = { person: Person; household: Household };

function Edit() {
  const { ok, member } = useRequireMember();
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const householdId = params.get("household") ?? "";
  const newFamily = params.get("new") === "1";
  const me = params.get("me") === "1";
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ok || !id) return;
    api<Data>("/api/person", { query: { id } })
      .then((r) => (r.person.can_edit ? setD(r) : setError("You can change only your own family's details.")))
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [ok, id]);

  if (error) return <Alert>{error}</Alert>;
  if (!ok || (id && !d)) return <Spinner />;

  const title = id ? d!.person.full_name : newFamily ? "નવો પરિવાર · New family" : "નવો સભ્ય · New family member";
  return (
    <div className="space-y-6">
      <Title gu={title} en={id ? "વિગતો બદલો · Edit details" : undefined} sub="Fill in what you know; everything is optional except the name. Family members who are logged in can see these details." />
      <ProfileForm
        person={d?.person}
        household={d?.household}
        householdId={householdId || undefined}
        newHousehold={newFamily}
        thisIsMe={me}
        isAdmin={isAdmin(member)}
        onSaved={(p) => go(`/person/?id=${p.id}`)}
      />
    </div>
  );
}

export default function EditPage() {
  return (
    <Suspense>
      <Edit />
    </Suspense>
  );
}
