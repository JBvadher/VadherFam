"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api, go, isAdmin, isApproved, token } from "@/lib/api";
import { useMember } from "@/lib/useMember";
import { bi, LangToggle } from "@/lib/lang";
import { useWaiting } from "@/lib/useWaiting";
import { total } from "@/lib/waiting";
import Emblem from "./Emblem";

export default function Nav() {
  const { member } = useMember();
  const path = usePathname();
  const approved = isApproved(member);
  const w = useWaiting(member);
  const waiting = w ? total(w) : 0;

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    token.clear();
    go("/login/");
  }

  const links: [string, string, string][] = [
    ["/", "મુખ્ય", "Home"],
    ["/search/", "શોધો", "Search"],
    ["/map/", "નકશો", "Map"],
    ["/tree/", "પરિવાર વૃક્ષ", "Clan tree"],
    ["/community/", "સમાજ", "Community"],
    ["/do/", "હું શું કરી શકું", "What I can do"],
    [member?.person_id ? `/person/?id=${encodeURIComponent(member.person_id)}` : "/me/", "મારી પ્રોફાઇલ", "My profile"],
  ];
  if (isAdmin(member) || member?.matrimony_admin) links.push(["/admin/", "એડમિન", "Admin"]);


  return (
    <header className="sticky top-0 z-[1000] border-b-2 border-gold-500 bg-maroon-800 text-white shadow-md">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-3">
          <Emblem size={44} />
          <span className="leading-tight">
            <span className="lang-gu block font-serif text-lg font-bold tracking-wide text-gold-100">રાજપૂત નાડોદા પરિવાર</span>
            <span className="lang-en block text-[11px] uppercase tracking-[0.2em] text-gold-300 [html[data-lang=en]_&]:text-sm [html[data-lang=en]_&]:font-bold [html[data-lang=en]_&]:text-gold-100">
              Rajput Nadoda Parivar
            </span>
          </span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <LangToggle />
          {member && (
            <button onClick={logout} className="rounded-md border border-gold-300/60 px-3 py-1 text-xs text-gold-100 hover:bg-maroon-700">
              Log out
            </button>
          )}
        </div>
      </div>
      {approved && (
        <nav className="border-t border-maroon-700 bg-maroon-900/40">
          <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 text-sm">
            {links.map(([to, gu, en]) => {
              const active = to === "/" ? path === "/" : path?.startsWith(to.split("?")[0]);
              return (
                <Link
                  key={to}
                  href={to}
                  className={`whitespace-nowrap border-b-2 px-3 py-2 ${active ? "border-gold-300 text-gold-100" : "border-transparent text-white/80 hover:text-white"}`}
                >
                  {bi(`${gu} · ${en}`)}
                  {to === "/admin/" && waiting > 0 && (
                    <span title={`${waiting} રાહ જુએ છે · ${waiting} waiting`} className="ml-1.5 inline-block rounded-full bg-gold-300 px-1.5 text-xs font-bold leading-5 text-maroon-900">
                      {waiting}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
