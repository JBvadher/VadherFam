"use client";

import { useState } from "react";
import { api, type BoardKind } from "@/lib/api";
import { bi } from "@/lib/lang";
import { Alert, Button, Field, inputCls } from "./ui";

export const SUBS: Record<string, string> = {
  condolence: "બેસણું / શ્રદ્ધાંજલિ · Condolence", wedding: "લગ્ન · Wedding", birth: "જન્મ · Birth", achievement: "સિદ્ધિ · Achievement",
  other: "અન્ય · Other", meeting: "સભા · Meeting", festival: "તહેવાર · Festival", sports: "રમતગમત · Sports",
  shop: "દુકાન · Shop", service: "સેવા · Service", manufacturing: "ઉત્પાદન · Manufacturing", farming: "ખેતી · Farming",
  job: "નોકરી · Job", internship: "ઇન્ટર્નશિપ · Internship", scholarship: "શિષ્યવૃત્તિ · Scholarship", fee_help: "ફી સહાય · Fee help",
};

export default function PostForm({ kind, subs, onDone, ownerPid }: { kind: BoardKind; subs: string[]; onDone: (status: string) => void; ownerPid?: string }) {
  const [v, setV] = useState({ sub: subs[0] ?? "", title: "", body: "", city: "", place: "", time: "", date: "", org: "", trade: "", how_to_apply: "", link: "", contact: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ status: string }>("/api/board/post", { method: "POST", body: { kind, ...v, owner_pid: ownerPid } });
      onDone(r.status);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const titleLabel = { news: "શીર્ષક · Headline", event: "કાર્યક્રમનું નામ · Event name", business: "વ્યવસાયનું નામ · Business name", job: "પદ · Job title", scholarship: "શિષ્યવૃત્તિનું નામ · Scholarship name" }[kind];
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="પ્રકાર · Type">
        <select className={inputCls} value={v.sub} onChange={set("sub")}>
          {subs.map((s) => (
            <option key={s} value={s}>
              {SUBS[s] ?? s}
            </option>
          ))}
        </select>
      </Field>
      <Field label={titleLabel}>
        <input className={inputCls} value={v.title} onChange={set("title")} required maxLength={140} />
      </Field>
      {(kind === "job" || kind === "scholarship") && (
        <Field label={kind === "job" ? "કંપની · Company or employer" : "આપનાર · Given by"}>
          <input className={inputCls} value={v.org} onChange={set("org")} />
        </Field>
      )}
      {kind === "business" && (
        <Field label="ધંધો · Trade" hint="e.g. hardware, tailoring, transport, CA practice">
          <input className={inputCls} value={v.trade} onChange={set("trade")} />
        </Field>
      )}
      {kind === "event" ? (
        <div className="grid grid-cols-2 gap-2">
          <Field label="તારીખ · Date">
            <input type="date" className={inputCls} value={v.date} onChange={set("date")} required />
          </Field>
          <Field label="સમય · Time">
            <input className={inputCls} value={v.time} onChange={set("time")} placeholder="e.g. 10 am" />
          </Field>
        </div>
      ) : (
        (kind === "job" || kind === "scholarship") && (
          <Field label="છેલ્લી તારીખ · Last date (optional)">
            <input type="date" className={inputCls} value={v.date} onChange={set("date")} />
          </Field>
        )
      )}
      {kind === "event" && (
        <Field label="સ્થળ · Place">
          <input className={inputCls} value={v.place} onChange={set("place")} />
        </Field>
      )}
      {kind !== "event" && (
        <Field label="શહેર / ગામ · City or village">
          <input className={inputCls} value={v.city} onChange={set("city")} />
        </Field>
      )}
      <Field label="વિગત · Details">
        <textarea className={inputCls} rows={4} value={v.body} onChange={set("body")} maxLength={3000} />
      </Field>
      {(kind === "job" || kind === "scholarship") && (
        <Field label="કેવી રીતે અરજી કરવી · How to apply">
          <input className={inputCls} value={v.how_to_apply} onChange={set("how_to_apply")} />
        </Field>
      )}
      <Field label="સંપર્ક નંબર · Contact number" hint={kind === "business" || kind === "job" ? "A number, a link or how to apply is needed." : "Optional."}>
        <input className={inputCls} inputMode="tel" value={v.contact} onChange={set("contact")} />
      </Field>
      <Field label="લિંક · Link (optional)" hint="Must start with https://">
        <input className={inputCls} value={v.link} onChange={set("link")} placeholder="https://" />
      </Field>
      {err && <Alert>{err}</Alert>}
      <Button type="submit" disabled={busy}>
        {busy ? "…" : bi("મોકલો · Send")}
      </Button>
    </form>
  );
}

