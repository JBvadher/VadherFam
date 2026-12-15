"use client";

import { useState } from "react";
import { api, href } from "@/lib/api";
import { waLink, waShare } from "@/lib/format";
import { Alert, Button } from "./ui";

/** Admin: make a one-time form link for a person (or a phone number) and share it on WhatsApp. */
export default function InviteButton({ personId, phone, name, label = "Send form link" }: { personId?: string; phone?: string; name?: string; label?: string }) {
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function make() {
    setError("");
    try {
      const r = await api<{ token: string }>("/api/admin/invite", { body: { person_id: personId, phone, name } });
      setLink(`${window.location.origin}${href("/invite/")}?t=${r.token}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!link)
    return (
      <span className="inline-flex flex-col gap-1">
        <Button kind="gold" onClick={make} type="button">
          ✉ {label}
        </Button>
        {error && <Alert>{error}</Alert>}
      </span>
    );

  const text = `જય માતાજી 🙏 Please fill in your details in the Vadher Parivar directory (link works once, for 7 days): ${link}`;
  return (
    <div className="w-full space-y-2 rounded-lg border border-gold-300 bg-gold-100/50 p-3 text-sm">
      <div className="break-all font-mono text-xs">{link}</div>
      <div className="flex flex-wrap gap-2">
        <a href={phone ? waLink(phone, text) : waShare(text)} target="_blank" rel="noreferrer noopener" className="rounded-lg bg-green-700 px-3 py-1.5 font-semibold text-white">
          Share on WhatsApp
        </a>
        <Button
          kind="outline"
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(link).then(() => setCopied(true));
          }}
        >
          {copied ? "Copied ✓" : "Copy link"}
        </Button>
      </div>
      <p className="text-xs text-muted">Whoever opens this link can set a password and fill in this person&apos;s details. Send it only to them.</p>
    </div>
  );
}
