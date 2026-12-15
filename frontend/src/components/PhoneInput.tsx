"use client";

import { inputCls } from "./ui";

export function toE164(input: string, cc: string) {
  const d = input.replace(/\D/g, "");
  if (input.trim().startsWith("+")) return "+" + d;
  return `+${cc}${d.replace(/^0+/, "")}`;
}

export default function PhoneInput({ cc, setCc, phone, setPhone }: { cc: string; setCc: (v: string) => void; phone: string; setPhone: (v: string) => void }) {
  return (
    <div className="flex gap-2">
      <select value={cc} onChange={(e) => setCc(e.target.value)} className={`${inputCls.replace("w-full", "")} w-24 shrink-0`} aria-label="Country code">
        <option value="91">+91</option>
        <option value="1">+1</option>
        <option value="44">+44</option>
        <option value="61">+61</option>
        <option value="971">+971</option>
        <option value="65">+65</option>
        <option value="64">+64</option>
      </select>
      <input
        name="username"
        inputMode="tel"
        autoComplete="username"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="98xxx xxxxx"
        className={inputCls}
        required
      />
    </div>
  );
}
