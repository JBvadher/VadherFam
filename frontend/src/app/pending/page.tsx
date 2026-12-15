"use client";

import { useEffect, useState } from "react";
import { api, go, type Member } from "@/lib/api";
import { useMember } from "@/lib/useMember";
import { Alert, Button, Card, Field, inputCls, Spinner, Title } from "@/components/ui";

export default function PendingPage() {
  const { loading, member } = useMember();
  const [m, setM] = useState<Member | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!member) return go("/login/");
    if (member.role === "member" || member.role === "admin") return go("/");
    setM(member);
  }, [loading, member]);

  if (!m) return <Spinner />;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const r = await api<{ member: Member }>("/api/join", { body: { name, note } });
      setM(r.member);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Card>
        <Title gu="મંજૂરીની રાહ" en="Waiting for approval" />
        {m.role === "blocked" ? (
          <div className="mt-4">
            <Alert>This account is blocked. Please contact a family admin.</Alert>
          </div>
        ) : m.join_note ? (
          <div className="mt-4 space-y-3 text-sm">
            <p>
              Thank you, <b>{m.claimed_name}</b>. A family admin will check your request and approve it. Please check back later, or ask an admin directly.
            </p>
            <Alert kind="info">
              You wrote: “{m.join_note}”
            </Alert>
          </div>
        ) : (
          <form onSubmit={send} className="mt-4 space-y-4">
            <p className="text-sm text-muted">Tell the admins who you are so they can approve you.</p>
            <Field label="પૂરું નામ · Full name">
              <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} required />
            </Field>
            <Field label="ઓળખ · How are you related?">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={inputCls} required />
            </Field>
            <Button>Send request</Button>
            {error && <Alert>{error}</Alert>}
          </form>
        )}
      </Card>
    </div>
  );
}
