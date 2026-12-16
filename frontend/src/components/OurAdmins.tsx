"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { showPhone, telLink, waLink } from "@/lib/format";
import { bi, NameText } from "@/lib/lang";
import { adminDuties } from "@/lib/features";
import { Alert, Modal, Spinner } from "./ui";

type Admin = { name: string; name_en?: string; person_id?: string; no?: number; city: string; mobile: string; matrimony: boolean };

/** "Our admins": a small link that opens who the admins are and how to reach them. */
export default function OurAdmins({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Admin[] | null>(null);
  const [err, setErr] = useState("");
  const show = () => {
    setOpen(true);
    if (!list) api<{ admins: Admin[] }>("/api/admins").then((r) => setList(r.admins)).catch((e) => setErr(e.message));
  };
  return (
    <>
      <button onClick={show} className={className}>{bi("આપણા એડમિન · Our admins")}</button>
      {open && (
        <Modal title="આપણા એડમિન · Our admins" onClose={() => setOpen(false)}>
          <p className="mb-3 text-sm text-muted">{bi("એડમિન સભ્યોને મંજૂરી આપે, માહિતી સાચી રાખે અને સમાજની સેવાઓ સંભાળે. · Admins approve members, keep the information right and look after the community services.")}</p>
          {err && <Alert>{err}</Alert>}
          {!list && !err && <Spinner />}
          <ul className="divide-y divide-gold-100 text-sm">
            {list?.map((a, i) => (
              <li key={i} className="py-2">
                <div className="font-semibold">
                  {a.person_id ? (
                    <Link href={`/person/?id=${encodeURIComponent(a.person_id)}`} className="text-maroon-800 hover:underline"><NameText gu={a.name} en={a.name_en} /></Link>
                  ) : a.name}
                  {a.matrimony && <span className="ml-2 text-xs font-normal text-gold-700">{bi("· લગ્ન વિષયક પણ · also matrimony")}</span>}
                </div>
                {a.city && <div className="text-muted">📍 {a.city}</div>}
                {a.mobile && (
                  <div className="mt-1 flex gap-2">
                    <a className="rounded-md border border-gold-300 px-2 py-0.5" href={telLink(a.mobile)}>📞 {showPhone(a.mobile)}</a>
                    <a className="rounded-md border border-gold-300 px-2 py-0.5" href={waLink(a.mobile)} target="_blank" rel="noreferrer">WhatsApp</a>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            {bi(`એડમિનની ${adminDuties().length} જવાબદારીઓ છે. · Admins have ${adminDuties().length} responsibilities.`)}{" "}
            <Link href="/do/" className="text-maroon-700 underline">{bi("જુઓ · See them")}</Link>
          </p>
        </Modal>
      )}
    </>
  );
}
