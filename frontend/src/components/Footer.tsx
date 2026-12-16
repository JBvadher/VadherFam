"use client";

import Link from "next/link";
import { isApproved } from "@/lib/api";
import { bi } from "@/lib/lang";
import { useMember } from "@/lib/useMember";
import SendToAdmin from "./SendToAdmin";
import OurAdmins from "./OurAdmins";

export default function Footer() {
  const { member } = useMember();
  const link = "underline decoration-gold-300 underline-offset-2 hover:text-maroon-700";
  return (
    <footer className="border-t border-gold-300/50 py-6 text-center text-xs text-muted">
      <div className="font-serif text-sm text-gold-700">❖ {bi("રાજપૂત નાડોદા પરિવાર · Rajput Nadoda Parivar")} ❖</div>
      <div className="mt-1">{bi("સદ્‌ભાવના, આનંદ અને એકબીજાને મદદ · Goodwill, happiness and helping each other grow")}</div>
      <div className="mt-1">{bi("ખાનગી સમાજ નિર્દેશિકા · Private community directory")} · {bi("ફક્ત મંજૂર સભ્યો માટે · Only for approved members")} · {bi("દરેક શોધ નોંધાય છે · Every search is recorded")}</div>
      {isApproved(member) && (
        <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
          <Link href="/faq/" className={link}>
            {bi("પ્રશ્નો અને નિયમો · FAQ & rules")}
          </Link>
          <Link href="/updates/" className={link}>
            {bi("નવું શું છે · What's new")}
          </Link>
          <OurAdmins className={link} />
          <Link href="/help/record/" className={link}>
            {bi("મદદનો હિસાબ · Record of help")}
          </Link>
          <SendToAdmin kind="suggestion" label={bi("સૂચન પેટી · Suggestion box")} className={link} />
          <SendToAdmin kind="message" label={bi("એડમિનને સંદેશ · Message the admins")} className={link} />
        </div>
      )}
    </footer>
  );
}
