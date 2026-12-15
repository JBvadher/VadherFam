"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { bi } from "@/lib/lang";
import { Alert, Button, Field, inputCls, Modal } from "./ui";

type Kind = "report" | "message" | "suggestion";

const TEXT: Record<Kind, { title: string; hint: string; placeholder: string }> = {
  report: {
    title: "પ્રોફાઇલની જાણ કરો · Report this profile",
    hint: "Fake, wrong or misused details? Only admins see this, and they see who sent it.",
    placeholder: "What is wrong?",
  },
  message: {
    title: "એડમિનને સંદેશ · Message the admins",
    hint: "Only admins see this. They will reply to you on your mobile number.",
    placeholder: "Your message",
  },
  suggestion: {
    title: "સૂચન પેટી · Suggestion box",
    hint: "Ideas to make the community or this site better. Admins read every one.",
    placeholder: "Your suggestion",
  },
};

export default function SendToAdmin({ kind, personId, label, className = "" }: { kind: Kind; personId?: string; label: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [error, setError] = useState("");
  const t = TEXT[kind];

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setState("busy");
    try {
      await api("/api/feedback", { body: { kind, text, person_id: personId } });
      setState("sent");
      setText("");
    } catch (err) {
      setError((err as Error).message);
      setState("");
    }
  }

  return (
    <>
      <button type="button" onClick={() => (setOpen(true), setState(""))} className={className || "rounded-full border border-stone-300 px-3 py-1 text-muted hover:bg-stone-50"}>
        {label}
      </button>
      {open && (
        <Modal title={t.title} onClose={() => setOpen(false)}>
          {state === "sent" ? (
            <Alert kind="ok">{bi("મોકલાઈ ગયું, આભાર · Sent. Thank you.")}</Alert>
          ) : (
            <form onSubmit={send} className="space-y-3">
              <Field label={t.placeholder} hint={t.hint}>
                <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={1500} required className={inputCls} />
              </Field>
              {error && <Alert>{error}</Alert>}
              <Button disabled={state === "busy"} className="w-full">
                {state === "busy" ? "Sending…" : "મોકલો · Send"}
              </Button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
