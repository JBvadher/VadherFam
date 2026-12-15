"use client";

import { useState } from "react";
import { api, href } from "@/lib/api";
import { waLink, waShare } from "@/lib/format";
import { Alert, Button } from "./ui";

/** Admin: make a one-time form link for a person (or a phone number) and share it on WhatsApp. */
export default function InviteButton({
  personId,
  phone,
  name,
  label = "Send form link",
  reset = false,
}: {
  personId?: string;
  phone?: string;
  name?: string;
  label?: string;
  /** a link that replaces the password of an existing account */
  reset?: boolean;
}) {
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

  const text = reset
    ? `જય માતાજી 🙏 Use this link to set a new password for your Rajput Nadoda Parivar directory account. Open it yourself and don't forward it (works once, for 24 hours): ${link}`
    : `જય માતાજી 🙏 Please fill in your details in the Rajput Nadoda Parivar directory (link works once, for 7 days): ${link}`;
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
      <p className="text-xs text-muted">
        {reset
          ? "Whoever opens this link replaces this person's password and can log in as them. Send it only to this person, on their own number."
          : "Whoever opens this link can set a password and fill in this person's details. Send it only to them."}
      </p>
    </div>
  );
}
