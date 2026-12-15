"use client";

import { useState } from "react";
import { api, go } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { CAUSES } from "@/lib/format";
import PersonPicker from "@/components/PersonPicker";
import { Alert, Badge, Button, Card, Field, inputCls, Spinner, Title } from "@/components/ui";

export default function NewHelp() {
  const { ok } = useRequireMember();
  const [v, setV] = useState({ title: "", cause: "", story: "", beneficiary_name: "", amount_needed: "", deadline: "", upi_id: "" });
  const [pick, setPick] = useState<{ id: string; full_name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!ok) return <Spinner />;
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await api<{ id: string }>("/api/help/raise", { body: { ...v, beneficiary_person_id: pick?.id } });
      go(`/help/view/?id=${r.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <Title gu="મદદ માટે વિનંતી" en="Ask for help" sub="Two admins will call the family and check the papers before the request is shown to everyone." />
      <Card>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="શીર્ષક · Title" hint="e.g. Heart operation for ___, or Fees for nursing studies">
              <input value={v.title} onChange={set("title")} className={inputCls} required maxLength={140} />
            </Field>
          </div>
          <Field label="પ્રકાર · Kind of help">
            <select value={v.cause} onChange={set("cause")} className={inputCls} required>
              <option value="">—</option>
              {Object.entries(CAUSES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </Field>
          <Field label="કોના માટે · For whom" hint="Their name as it should be shown.">
            <input value={v.beneficiary_name} onChange={set("beneficiary_name")} className={inputCls} required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="ડિરેક્ટરીમાં · Their entry in the directory (optional)">
              {pick ? (
                <div className="flex items-center gap-2 text-sm">
                  <Badge>{pick.full_name}</Badge>
                  <button type="button" className="text-xs underline" onClick={() => setPick(null)}>
                    change
                  </button>
                </div>
              ) : (
                <PersonPicker members initial={v.beneficiary_name} onPick={setPick} />
              )}
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="શું થયું · What happened and what the money is for" hint="Doctor's estimate, fee amount, what is already arranged. Admins will ask to see the papers.">
              <textarea value={v.story} onChange={set("story")} rows={6} className={inputCls} required maxLength={3000} />
            </Field>
          </div>
          <Field label="રકમ (₹) · Amount needed (₹)">
            <input value={v.amount_needed} onChange={set("amount_needed")} className={inputCls} inputMode="numeric" required placeholder="50000" />
          </Field>
          <Field label="ક્યાં સુધી · Needed by (optional)">
            <input type="date" value={v.deadline} onChange={set("deadline")} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="પરિવારનું UPI ID · Family's UPI ID" hint="Gifts go straight to this account, never through the site. Admins check it with the family on a call.">
              <input value={v.upi_id} onChange={set("upi_id")} className={inputCls} required placeholder="name@okaxis" autoCapitalize="none" />
            </Field>
          </div>
          {error && (
            <div className="sm:col-span-2">
              <Alert>{error}</Alert>
            </div>
          )}
          <div className="sm:col-span-2">
            <Button disabled={busy} className="w-full py-3 text-base">
              {busy ? "Sending…" : "મોકલો · Send for approval"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
