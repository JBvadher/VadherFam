import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

async function setRole(formData: FormData) {
  "use server";
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_role", { p_user: String(formData.get("user")), p_role: String(formData.get("role")) });
  if (error) throw error;
  revalidatePath("/admin");
}

type MemberRow = {
  user_id: string;
  phone: string | null;
  role: string;
  household_id: string | null;
  claimed_name: string | null;
  join_note: string | null;
  created_at: string;
};

export default async function AdminPage() {
  const { supabase } = await requireAdmin();
  const [{ data: members }, { data: log }] = await Promise.all([
    supabase.from("members").select("*").order("created_at", { ascending: false }),
    supabase.from("audit_log").select("*").order("at", { ascending: false }).limit(50),
  ]);
  const all = (members ?? []) as MemberRow[];
  const pending = all.filter((m) => m.role === "pending");

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-bold">Join requests ({pending.length})</h1>
        <p className="text-sm text-stone-600">
          People whose number is printed in a family list are approved automatically. Everyone else waits here.
        </p>
        <ul className="mt-3 space-y-3">
          {pending.length === 0 && <li className="text-sm text-stone-500">No one is waiting.</li>}
          {pending.map((m) => (
            <li key={m.user_id} className="rounded-lg bg-white p-4 shadow-sm">
              <div className="font-semibold">{m.claimed_name ?? "(no name given yet)"}</div>
              <div className="text-sm text-stone-600">+{m.phone}</div>
              {m.join_note && <p className="mt-1 text-sm">{m.join_note}</p>}
              <div className="mt-3 flex gap-2">
                <RoleButton user={m.user_id} role="member" label="Approve" className="bg-green-700" />
                <RoleButton user={m.user_id} role="blocked" label="Block" className="bg-stone-600" />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold">All logins ({all.length})</h2>
        <table className="mt-2 w-full rounded-xl bg-white text-sm shadow">
          <thead className="bg-stone-100 text-left">
            <tr>
              <th className="p-2">Phone</th>
              <th className="p-2">Name / household</th>
              <th className="p-2">Role</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {all.map((m) => (
              <tr key={m.user_id} className="border-t">
                <td className="p-2">+{m.phone}</td>
                <td className="p-2">{m.claimed_name ?? m.household_id ?? "-"}</td>
                <td className="p-2">{m.role}</td>
                <td className="p-2 text-right">
                  {m.role !== "admin" && <RoleButton user={m.user_id} role="admin" label="Make admin" className="bg-orange-700" />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2 className="text-lg font-semibold">Recent activity</h2>
        <p className="text-sm text-stone-600">Who searched and whose profile they opened. Kept so misuse of numbers can be traced.</p>
        <ul className="mt-2 space-y-1 text-xs text-stone-700">
          {(log ?? []).map((l) => (
            <li key={l.id}>
              {new Date(l.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · {l.user_id?.slice(0, 8)} · {l.action} {l.target ?? ""}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function RoleButton({ user, role, label, className }: { user: string; role: string; label: string; className: string }) {
  return (
    <form action={setRole}>
      <input type="hidden" name="user" value={user} />
      <input type="hidden" name="role" value={role} />
      <button className={`rounded px-3 py-1 text-xs font-semibold text-white ${className}`}>{label}</button>
    </form>
  );
}
