"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api, go, isAdmin, isApproved, token } from "@/lib/api";
import { useMember } from "@/lib/useMember";

export default function Nav() {
  const { member } = useMember();
  const path = usePathname();
  const approved = isApproved(member);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    token.clear();
    go("/login/");
  }

  const links: [string, string, string][] = [
    ["/", "મુખ્ય", "Home"],
    ["/search/", "શોધો", "Search"],
    ["/map/", "નકશો", "Map"],
    ["/me/", "મારી પ્રોફાઇલ", "My profile"],
    ["/rules/", "નિયમો", "Rules"],
  ];
  if (isAdmin(member)) links.push(["/admin/", "એડમિન", "Admin"]);

  return (
    <header className="sticky top-0 z-[1000] border-b-2 border-gold-500 bg-maroon-800 text-white shadow-md">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-gold-300 bg-maroon-700 font-serif text-xl font-bold text-gold-100">
            વ
          </span>
          <span className="leading-tight">
            <span className="block font-serif text-lg font-bold tracking-wide text-gold-100">વાઢેર પરિવાર</span>
            <span className="block text-[11px] uppercase tracking-[0.2em] text-gold-300">Vadher Parivar</span>
          </span>
        </Link>
        {member && (
          <button onClick={logout} className="ml-auto rounded-md border border-gold-300/60 px-3 py-1 text-xs text-gold-100 hover:bg-maroon-700">
            Log out
          </button>
        )}
      </div>
      {approved && (
        <nav className="border-t border-maroon-700 bg-maroon-900/40">
          <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 text-sm">
            {links.map(([to, gu, en]) => {
              const active = to === "/" ? path === "/" : path?.startsWith(to);
              return (
                <Link
                  key={to}
                  href={to}
                  className={`whitespace-nowrap border-b-2 px-3 py-2 ${active ? "border-gold-300 text-gold-100" : "border-transparent text-white/80 hover:text-white"}`}
                >
                  {gu} <span className="hidden text-xs opacity-70 sm:inline">· {en}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
