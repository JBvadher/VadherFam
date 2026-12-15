"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, go, token, type Member } from "@/lib/api";
import PhoneInput, { toE164 } from "@/components/PhoneInput";
import { Alert, Button, Card, Field, inputCls, PasswordInput, Spinner, Title } from "@/components/ui";
import { showPhone } from "@/lib/format";

type Check = { phone: string; name: string; existing: boolean };

function Invite() {
  const t = useSearchParams().get("t") ?? "";
  const [c, setC] = useState<Check | null>(null);
  const [error, setError] = useState("");
  const [cc, setCc] = useState("91");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Check>("/api/invite", { query: { t } })
      .then((r) => {
        setC(r);
        setName(r.name);
      })
      .catch((e) => setError(e.message));
  }, [t]);

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setError("The two passwords are not the same.");
    setError("");
    setBusy(true);
    try {
      const r = await api<{ token: string; member: Member }>("/api/invite/accept", {
        body: { t, password: pw, name, phone: c?.phone ? undefined : toE164(phone, cc) },
      });
      token.set(r.token);
      go(r.member.person_id ? `/edit/?id=${r.member.person_id}` : "/me/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  if (error && !c) return <div className="mx-auto max-w-md"><Alert>{error}</Alert></div>;
  if (!c) return <Spinner />;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <Title gu="સ્વાગત છે 🙏" en="Welcome to the Rajput Nadoda Parivar directory" sub={c.existing ? "Set a new password for your account." : "Choose a password, then fill in your details."} />
      {c.existing && (
        <Alert>
          This link sets a new password for the account of <b>{c.name || showPhone("+" + c.phone)}</b> ({showPhone("+" + c.phone)}). If this is not your
          account, stop here and close this page. To join the directory yourself, use Sign up on the login page.
        </Alert>
      )}
      <Card>
        <form onSubmit={accept} className="space-y-4">
          {c.phone ? (
            <Field label="મોબાઈલ નંબર · Mobile number">
              <input value={showPhone("+" + c.phone)} readOnly className={`${inputCls} bg-stone-50`} name="username" autoComplete="username" />
            </Field>
          ) : (
            <Field label="મોબાઈલ નંબર · Your mobile number" hint="You will log in with this number.">
              <PhoneInput cc={cc} setCc={setCc} phone={phone} setPhone={setPhone} />
            </Field>
          )}
          {!c.existing && (
            <Field label="પૂરું નામ · Full name">
              <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} required />
            </Field>
          )}
          <Field label="પાસવર્ડ · Password" hint="At least 8 characters. Don't use your mobile number.">
            <PasswordInput autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} />
          </Field>
          <Field label="ફરીથી · Password again">
            <PasswordInput autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required minLength={8} />
          </Field>
          <Button disabled={busy} className="w-full py-3 text-base">
            {busy ? "Saving…" : "આગળ વધો · Continue"}
          </Button>
          {error && <Alert>{error}</Alert>}
        </form>
      </Card>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense>
      <Invite />
    </Suspense>
  );
}
