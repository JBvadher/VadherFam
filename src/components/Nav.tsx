import Link from "next/link";
import { getSession } from "@/lib/auth";

export default async function Nav() {
  const { user, member } = await getSession();
  const approved = member && (member.role === "member" || member.role === "admin");
  return (
    <header className="sticky top-0 z-[1000] bg-orange-700 text-white shadow">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
        <Link href="/" className="text-lg font-bold leading-tight">
          વાઢેર પરિવાર
          <span className="block text-xs font-normal opacity-80">Vadher Parivar Directory</span>
        </Link>
        {approved && (
          <nav className="ml-auto flex items-center gap-4 text-sm">
            <Link href="/search">શોધો · Search</Link>
            <Link href="/map">નકશો · Map</Link>
            {member.role === "admin" && <Link href="/admin">Admin</Link>}
          </nav>
        )}
        {user && (
          <form action="/auth/signout" method="post" className={approved ? "" : "ml-auto"}>
            <button className="rounded bg-orange-800 px-3 py-1 text-xs hover:bg-orange-900">Log out</button>
          </form>
        )}
      </div>
    </header>
  );
}
