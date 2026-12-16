"use client";

import { useEffect, useState } from "react";
import { api, go, handleAuthError, ROLE_LABEL, token, type Person } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { Alert, Button, Card, Field, Heading, LinkButton, Modal, Monogram, PasswordInput, Spinner, Title } from "@/components/ui";
import { showPhone } from "@/lib/format";
import AdminRequest from "@/components/AdminRequest";

export default function MePage() {
  const { ok, member } = useRequireMember();
  const [family, setFamily] = useState<Person[] | null>(null);

  useEffect(() => {
    if (!ok || !member) return;
    if (member.person_id) return setFamily([]);
    api<{ family: Person[] }>("/api/me/family").then((r) => setFamily(r.family)).catch(handleAuthError);
  }, [ok, member]);

  if (!ok || !member || !family) return <Spinner />;

  async function claim(id: string) {
    await api("/api/me/claim", { body: { person_id: id } });
    go(`/edit/?id=${id}`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title
          gu="મારું ખાતું"
          en="My account"
          sub={`${member.person_name ? member.person_name + " · " : ""}${showPhone("+" + member.phone)} · ${ROLE_LABEL[member.role]}`}
        />
        <ChangePassword phone={member.phone} />
      </div>

      <Card>
        <Heading>મારી પ્રોફાઇલ · My profile</Heading>
        {member.person_id ? (
          <div className="flex flex-wrap gap-2">
            <LinkButton href={`/person/?id=${member.person_id}`} kind="outline">View my page</LinkButton>
            <LinkButton href={`/edit/?id=${member.person_id}`}>✎ Edit my details</LinkButton>
          </div>
        ) : family.length ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">Which one is you? Pick yourself, then fill in your details.</p>
            <ul className="divide-y divide-gold-100">
              {family.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  <Monogram name={p.full_name} size={34} />
                  <div className="flex-1">
                    <div>{p.full_name}</div>
                    <div className="text-xs text-muted">{[p.relation_to_head, p.relation_en].filter(Boolean).join(" · ")}</div>
                  </div>
                  <Button kind="outline" onClick={() => claim(p.id)}>
                    This is me
                  </Button>
                </li>
              ))}
            </ul>
            <LinkButton href={`/edit/?household=${member.household_id}&me=1`} kind="ghost">
              I&apos;m not in this list, add me
            </LinkButton>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <p className="text-muted">You are not linked to an entry in the family list yet. If you are in the printed list, ask an admin to link you. Otherwise add your own details and family now.</p>
            <LinkButton href="/edit/?new=1&me=1">+ Add my details and family</LinkButton>
          </div>
        )}
      </Card>

      <AdminRequest member={member} />
    </div>
  );
}

function ChangePassword({ phone }: { phone: string }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setMsg({ kind: "error", text: "The two new passwords are not the same." });
    try {
      const r = await api<{ token: string }>("/api/auth/change-password", { body: { current, password: pw } });
      token.set(r.token);
      setCurrent("");
      setPw("");
      setPw2("");
      setMsg({ kind: "ok", text: "Password changed. Use the new one next time. Other phones and computers were logged out." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    }
  }

  if (!open)
    return (
      <Button kind="outline" onClick={() => (setOpen(true), setMsg(null))}>
        🔑 પાસવર્ડ બદલો · Change password
      </Button>
    );

  return (
    <Modal title="પાસવર્ડ બદલો · Change password" onClose={() => setOpen(false)}>
      <form onSubmit={save} className="grid gap-4">
        <input type="text" name="username" autoComplete="username" className="hidden" value={phone} readOnly />
        <Field label="હાલનો પાસવર્ડ · Current password">
          <PasswordInput autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </Field>
        <Field label="નવો પાસવર્ડ · New password" hint="At least 8 characters.">
          <PasswordInput autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} />
        </Field>
        <Field label="ફરીથી · New password again">
          <PasswordInput autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required minLength={8} />
        </Field>
        <div>
          <Button>Save new password</Button>
        </div>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      </form>
    </Modal>
  );
}
