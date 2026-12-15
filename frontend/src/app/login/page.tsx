"use client";

import Link from "next/link";
import { useState } from "react";
import { api, go, token, type Member } from "@/lib/api";
import PhoneInput, { toE164 } from "@/components/PhoneInput";
import { Alert, Button, Card, Field, inputCls, Ornament, PasswordInput } from "@/components/ui";

const OTP = process.env.NEXT_PUBLIC_OTP === "on";

type Tab = "login" | "signup" | "otp";

export default function LoginPage() {
  const [tab, setTab] = useState<Tab>("login");
  const [cc, setCc] = useState("91");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function done(r: { token: string; member: Member }) {
    token.set(r.token);
    go(r.member.role === "member" || r.member.role === "admin" ? "/" : "/pending/");
  }

  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const login = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => done(await api("/api/auth/password", { body: { phone: toE164(phone, cc), password } })));
  };

  const signup = (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== password2) return setError("The two passwords are not the same.");
    run(async () => done(await api("/api/auth/signup", { body: { phone: toE164(phone, cc), password, name, note } })));
  };

  const otp = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (!codeSent) {
        await api("/api/auth/code", { body: { phone: toE164(phone, cc) } });
        setCodeSent(true);
        setBusy(false);
      } else {
        done(await api("/api/auth/verify", { body: { phone: toE164(phone, cc), code } }));
      }
    });
  };

  const tabs: [Tab, string][] = [
    ["login", "લૉગ ઇન · Log in"],
    ["signup", "નવું ખાતું · Sign up"],
  ];
  if (OTP) tabs.push(["otp", "OTP"]);

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold-500 bg-maroon-700 font-serif text-3xl font-bold text-gold-100 shadow">
          વ
        </div>
        <h1 className="font-serif text-3xl font-bold text-maroon-800">વાઢેર પરિવાર</h1>
        <p className="font-serif text-gold-700">Vadher Parivar · Family Directory</p>
      </div>
      <Card>
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-gold-100 p-1 text-sm font-semibold">
          {tabs.map(([t, label]) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setError("");
              }}
              className={`rounded-md px-3 py-2 ${tab === t ? "bg-white text-maroon-800 shadow" : "text-gold-700"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "login" && (
          <form onSubmit={login} className="space-y-4">
            <Field label="મોબાઈલ નંબર · Mobile number">
              <PhoneInput cc={cc} setCc={setCc} phone={phone} setPhone={setPhone} />
            </Field>
            <Field label="પાસવર્ડ · Password">
              <PasswordInput name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            <Button disabled={busy} className="w-full py-3 text-base">
              {busy ? "Checking…" : "લૉગ ઇન · Log in"}
            </Button>
            <p className="text-center text-xs text-muted">Forgot your password? Ask a family admin to send you a new password link.</p>
          </form>
        )}

        {tab === "signup" && (
          <form onSubmit={signup} className="space-y-4">
            <Field label="પૂરું નામ · Full name">
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="e.g. વાઢેર રમેશભાઈ કાનજીભાઈ" className={inputCls} required />
            </Field>
            <Field label="મોબાઈલ નંબર · Mobile number">
              <PhoneInput cc={cc} setCc={setCc} phone={phone} setPhone={setPhone} />
            </Field>
            <Field label="ઓળખ · How are you related?" hint="Father's name, village, whose son or daughter you are. An admin reads this before approving you.">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className={inputCls} required />
            </Field>
            <Field label="નવો પાસવર્ડ · New password" hint="At least 8 characters. Don't use your mobile number.">
              <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
            </Field>
            <Field label="ફરીથી · Password again">
              <PasswordInput autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required minLength={8} />
            </Field>
            <Button disabled={busy} className="w-full py-3 text-base">
              {busy ? "Sending…" : "વિનંતી મોકલો · Request access"}
            </Button>
            <p className="text-center text-xs text-muted">A family admin checks every new account before it can see the directory.</p>
          </form>
        )}

        {tab === "otp" && (
          <form onSubmit={otp} className="space-y-4">
            <Field label="મોબાઈલ નંબર · Mobile number">
              <PhoneInput cc={cc} setCc={setCc} phone={phone} setPhone={setPhone} />
            </Field>
            {codeSent && (
              <Field label="6-digit code">
                <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} className={`${inputCls} text-center text-2xl tracking-widest`} required />
              </Field>
            )}
            <Button disabled={busy} className="w-full py-3 text-base">
              {codeSent ? "ચકાસો · Verify" : "OTP મોકલો · Send OTP"}
            </Button>
          </form>
        )}

        {error && (
          <div className="mt-4">
            <Alert>{error}</Alert>
          </div>
        )}
      </Card>
      <Ornament />
      <p className="text-center text-xs text-muted">
        Got a link from an admin? Open it directly. <Link href="/" className="underline">Home</Link>
      </p>
    </div>
  );
}
