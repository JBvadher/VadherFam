"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

function toE164(input: string, cc: string) {
  const d = input.replace(/\D/g, "");
  if (input.trim().startsWith("+")) return "+" + d;
  return `+${cc}${d.replace(/^0+/, "")}`;
}

export default function LoginPage() {
  const supabase = createClient();
  const [cc, setCc] = useState("91");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const e164 = toE164(phone, cc);
    if (e164.replace(/\D/g, "").length < 11) return setError("Enter a valid mobile number · સાચો મોબાઈલ નંબર લખો");
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ phone: e164 });
    setBusy(false);
    if (error) return setError(error.message);
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ phone: toE164(phone, cc), token: code.trim(), type: "sms" });
    setBusy(false);
    if (error) return setError(error.message);
    // full page load so the server sees the new session cookie
    window.location.assign("/");
  }

  return (
    <div className="mx-auto mt-10 max-w-sm rounded-xl bg-white p-6 shadow">
      <h1 className="text-xl font-bold">લૉગ ઇન · Log in</h1>
      <p className="mt-1 text-sm text-stone-600">
        Only family members can see this directory. Log in with your mobile number.
      </p>

      {step === "phone" ? (
        <form onSubmit={sendCode} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold">
            મોબાઈલ નંબર · Mobile number
            <div className="mt-1 flex gap-2">
              <select value={cc} onChange={(e) => setCc(e.target.value)} className="rounded border px-2 py-2" aria-label="Country code">
                <option value="91">+91</option>
                <option value="1">+1</option>
                <option value="44">+44</option>
                <option value="61">+61</option>
                <option value="971">+971</option>
              </select>
              <input
                inputMode="tel"
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98xxx xxxxx"
                className="w-full rounded border px-3 py-2 text-lg"
                required
              />
            </div>
          </label>
          <button disabled={busy} className="w-full rounded bg-orange-700 py-2 font-semibold text-white disabled:opacity-60">
            {busy ? "Sending…" : "OTP મોકલો · Send OTP"}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-6 space-y-4">
          <p className="text-sm">
            OTP sent to <b>{toE164(phone, cc)}</b>.{" "}
            <button type="button" className="text-orange-700 underline" onClick={() => setStep("phone")}>
              Change
            </button>
          </p>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit code"
            className="w-full rounded border px-3 py-2 text-center text-2xl tracking-widest"
            required
          />
          <button disabled={busy} className="w-full rounded bg-orange-700 py-2 font-semibold text-white disabled:opacity-60">
            {busy ? "Checking…" : "ચકાસો · Verify"}
          </button>
        </form>
      )}
      {error && <p className="mt-4 rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
