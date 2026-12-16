"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { api, handleAuthError, type HelpDetail } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { CAUSES, inr } from "@/lib/format";
import { bi } from "@/lib/lang";
import { Progress } from "@/components/HelpCard";
import { Alert, Badge, Button, Card, Field, Heading, inputCls, Spinner } from "@/components/ui";

function upiLink(r: HelpDetail, amount?: string) {
  const q = new URLSearchParams({ pa: r.upi_id ?? "", pn: r.beneficiary_name, cu: "INR", tn: `Help ${r.id}` });
  if (amount) q.set("am", amount);
  return `upi://pay?${q.toString()}`;
}

function View() {
  const { ok, member } = useRequireMember();
  const id = useSearchParams().get("id") ?? "";
  const [r, setR] = useState<HelpDetail | null>(null);
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");
  const load = useCallback(() => {
    api<{ request: HelpDetail }>("/api/help/one", { query: { id } })
      .then((x) => setR(x.request))
      .catch((e) => handleAuthError(e) || setError(e.message));
  }, [id]);
  useEffect(() => {
    if (ok && id) load();
  }, [ok, id, load]);
  useEffect(() => {
    if (r?.upi_id && r.status === "approved") QRCode.toDataURL(upiLink(r), { margin: 1, width: 220 }).then(setQr);
  }, [r]);

  if (error && !r) return <Alert>{error}</Alert>;
  if (!ok || !member || !r) return <Spinner />;

  const act = async (path: string, body: object) => {
    setError("");
    try {
      await api(path, { body: { id: r.id, ...body } });
      load();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <div className="mb-2 flex flex-wrap gap-2">
          <Badge tone="stone">{CAUSES[r.cause] ?? r.cause}</Badge>
          <Badge tone={r.status === "approved" ? "green" : r.status === "rejected" ? "maroon" : "gold"}>{r.status}</Badge>
          <span className="text-xs text-muted">
            {r.id} · raised by {r.raised_by_name} on {new Date(r.created_at).toLocaleDateString("en-IN")}
          </span>
        </div>
        <h1 className="font-serif text-2xl font-bold text-maroon-800">{r.title}</h1>
        <p className="mb-3 text-muted">For {r.beneficiary_name}</p>
        <p className="mb-4 whitespace-pre-wrap text-sm">{r.story}</p>
        <Progress given={r.given} confirmed={r.confirmed} needed={r.amount_needed} />
        {r.deadline && <p className="mt-1 text-xs text-muted">Needed by {new Date(r.deadline).toLocaleDateString("en-IN")}</p>}
      </Card>

      {error && <Alert>{error}</Alert>}

      {r.status === "pending" && (r.reviewers_short ?? 0) > 0 && (
        <Alert>
          This request can&apos;t be approved yet: it needs {r.reviewers_short} more admin{r.reviewers_short === 1 ? "" : "s"} who
          didn&apos;t raise it and aren&apos;t from the family it helps. Ask the super admin to add another admin.
        </Alert>
      )}

      {r.status === "approved" && <Give r={r} qr={qr} onGive={(b) => act("/api/help/give", b)} />}

      {r.can_review && <Review onReview={(b) => act("/api/admin/help/review", b)} approvals={r.approvals.length} />}

      <Card>
        <Heading>મંજૂરી · Checked and approved by</Heading>
        {r.approvals.length === 0 && <p className="text-sm text-muted">Not approved yet.</p>}
        <ul className="space-y-1 text-sm">
          {r.approvals.map((a, i) => (
            <li key={i}>
              ✓ <b>{a.name}</b> · {new Date(a.at).toLocaleDateString("en-IN")} · <span className="text-muted">{a.note}</span>
            </li>
          ))}
        </ul>
        {r.rejection && <Alert>Not approved by {r.rejection.name}: {r.rejection.note}</Alert>}
      </Card>

      <Card>
        <Heading>ભેટ · Gifts ({r.gifts_list.filter((g) => !g.reversed).length})</Heading>
        {r.gifts_list.length === 0 && <p className="text-sm text-muted">No gifts recorded yet.</p>}
        <ul className="divide-y divide-gold-100 text-sm">
          {r.gifts_list.map((g) => (
            <li key={g.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2 ${g.reversed ? "text-muted line-through" : ""}`}>
              <span className="w-24 text-xs text-muted">{new Date(g.at).toLocaleDateString("en-IN")}</span>
              <span className="flex-1">
                {g.name}
                {g.private && g.name !== "A member" ? " (name hidden from others)" : ""}
                {g.mine ? " · you" : ""}
                {g.ref ? <span className="text-xs text-muted"> · ref {g.ref}</span> : null}
              </span>
              <b>{inr(g.amount)}</b>
              {g.reversed ? (
                <span className="text-xs">not received</span>
              ) : g.confirmed ? (
                <Badge tone="green">received ✓</Badge>
              ) : r.can_manage ? (
                <span className="flex gap-1">
                  <Button kind="ghost" onClick={() => act("/api/help/confirm", { gift_id: g.id })}>
                    ✓ Received
                  </Button>
                  <Button kind="ghost" onClick={() => window.confirm("Mark this gift as NOT received?") && act("/api/help/confirm", { gift_id: g.id, not_received: true })}>
                    Not received
                  </Button>
                </span>
              ) : (
                <span className="text-xs text-muted">waiting for the family to confirm</span>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <Heading>ખર્ચ · Where the money went ({inr(r.spent)})</Heading>
        {r.spends.length === 0 && <p className="text-sm text-muted">Nothing recorded yet.</p>}
        <ul className="divide-y divide-gold-100 text-sm">
          {r.spends.map((s, i) => (
            <li key={i} className="flex flex-wrap gap-x-3 py-2">
              <span className="w-24 text-xs text-muted">{new Date(s.at).toLocaleDateString("en-IN")}</span>
              <span className="flex-1">
                {s.what} <span className="text-xs text-muted">· added by {s.by}</span>
              </span>
              <b>{inr(s.amount)}</b>
            </li>
          ))}
        </ul>
        {r.can_manage && (r.status === "approved" || r.status === "closed") && <Spend onSpend={(b) => act("/api/help/spend", b)} />}
      </Card>

      {r.status === "approved" && member.role !== "member" && r.can_manage && (
        <div className="text-right">
          <Button kind="outline" onClick={() => window.confirm("Close this request? No more gifts can be recorded.") && act("/api/admin/help/close", {})}>
            Close this request
          </Button>
        </div>
      )}
    </div>
  );
}

function Give({ r, qr, onGive }: { r: HelpDetail; qr: string; onGive: (b: object) => Promise<boolean> }) {
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [priv, setPriv] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <Card>
      <Heading>મદદ કરો · Give</Heading>
      <div className="grid gap-5">
        {r.upi_id && (
        <div className="text-center">
          {qr && <img src={qr} alt="UPI QR code" width={180} height={180} className="mx-auto rounded-lg border border-gold-300" />}
          <div className="mt-1 font-mono text-sm">{r.upi_id}</div>
          <a href={upiLink(r, amount)} className="mt-2 inline-block rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white sm:hidden">
            Pay with a UPI app
          </a>
        </div>
        )}
        <div className="space-y-3 text-sm">
          <p>
            {bi("1. કેવી રીતે આપવું તે એડમિન જણાવશે; પૈસા સીધા પરિવારને જાય છે, આ સાઇટ દ્વારા ક્યારેય નહીં. · 1. The admins will tell you how to give; money goes straight to the family, never through this site.")}
          </p>
          <p>{bi("2. આપ્યા પછી અહીં નોંધો, જેથી બધા કુલ રકમ જોઈ શકે. પૈસા મળે ત્યારે પરિવાર ખાતરી કરે છે. · 2. After you give, record it here so everyone can see the total. The family confirms when it arrives.")}</p>
          {done ? (
            <Alert kind="ok">{bi("આભાર! · Thank you! Your gift is on the record.")}</Alert>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await onGive({ amount, ref, private: priv })) setDone(true);
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <Field label="રકમ (₹) · Amount (₹)">
                <input value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} inputMode="numeric" required />
              </Field>
              <Field label="સંદર્ભ નં. · Reference no. (optional)" hint="Helps the family match it.">
                <input value={ref} onChange={(e) => setRef(e.target.value)} className={inputCls} />
              </Field>
              <label className="flex items-center gap-2 sm:col-span-2">
                <input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} /> {bi("મારું નામ છુપાવો · Hide my name (the amount still shows; admins see the name)")}
              </label>
              <div className="sm:col-span-2">
                <Button>{bi("મેં આપ્યું · I gave")}</Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Card>
  );
}

function Review({ onReview, approvals }: { onReview: (b: object) => Promise<boolean>; approvals: number }) {
  const [note, setNote] = useState("");
  return (
    <Card>
      <Heading>એડમિન તપાસ · Admin check</Heading>
      <p className="mb-2 text-sm text-muted">
        Call the family and check the papers. Approved by {approvals} so far; it opens when two admins approve.
      </p>
      <Field label="What did you check? / Reason if not approving">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={inputCls} />
      </Field>
      <div className="mt-3 flex gap-2">
        <Button onClick={() => onReview({ decision: "approve", note })}>✓ Approve</Button>
        <Button kind="danger" onClick={() => onReview({ decision: "reject", note })}>
          Don&apos;t approve
        </Button>
      </div>
    </Card>
  );
}

function Spend({ onSpend }: { onSpend: (b: object) => Promise<boolean> }) {
  const [amount, setAmount] = useState("");
  const [what, setWhat] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onSpend({ amount, what })) {
          setAmount("");
          setWhat("");
        }
      }}
      className="mt-3 grid gap-2 border-t border-gold-100 pt-3 sm:grid-cols-[1fr_8rem_auto]"
    >
      <input value={what} onChange={(e) => setWhat(e.target.value)} placeholder="Spent on (e.g. hospital bill no. 123)" className={inputCls} required />
      <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹" className={inputCls} inputMode="numeric" required />
      <Button>+ Add</Button>
    </form>
  );
}

export default function HelpView() {
  return (
    <Suspense>
      <View />
    </Suspense>
  );
}
