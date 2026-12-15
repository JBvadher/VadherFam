"use client";

import { useCallback, useEffect, useState } from "react";
import { api, handleAuthError, type Member } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";

type Event = { at: string; phone: string; action: string; target?: string };

export default function AdminPage() {
  const { ok } = useRequireMember(["admin"]);
  const [members, setMembers] = useState<Member[]>([]);
  const [events, setEvents] = useState<Event[]>([]);

  const load = useCallback(() => {
    api<{ members: Member[] }>("/api/admin/members").then((r) => setMembers(r.members)).catch(handleAuthError);
    api<{ events: Event[] }>("/api/admin/audit").then((r) => setEvents(r.events)).catch(handleAuthError);
  }, []);
  useEffect(() => {
    if (ok) load();
  }, [ok, load]);

  async function setRole(phone: string, role: Member["role"]) {
    await api("/api/admin/role", { body: { phone, role } }).catch((e) => alertLess(e));
    load();
  }

  if (!ok) return null;
  const pending = members.filter((m) => m.role === "pending");

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-bold">Join requests ({pending.length})</h1>
        <p className="text-sm text-stone-600">People whose number is printed in a family list are approved automatically. Everyone else waits here.</p>
        <ul className="mt-3 space-y-3">
          {pending.length === 0 && <li className="text-sm text-stone-500">No one is waiting.</li>}
          {pending.map((m) => (
            <li key={m.phone} className="rounded-lg bg-white p-4 shadow-sm">
              <div className="font-semibold">{m.claimed_name ?? "(no name given yet)"}</div>
              <div className="text-sm text-stone-600">+{m.phone}</div>
              {m.join_note && <p className="mt-1 text-sm">{m.join_note}</p>}
              <div className="mt-3 flex gap-2">
                <button onClick={() => setRole(m.phone, "member")} className="rounded bg-green-700 px-3 py-1 text-xs font-semibold text-white">
                  Approve
                </button>
                <button onClick={() => setRole(m.phone, "blocked")} className="rounded bg-stone-600 px-3 py-1 text-xs font-semibold text-white">
                  Block
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="text-lg font-semibold">All logins ({members.length})</h2>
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
            {members.map((m) => (
              <tr key={m.phone} className="border-t">
                <td className="p-2">+{m.phone}</td>
                <td className="p-2">{m.claimed_name || m.household_id || "-"}</td>
                <td className="p-2">{m.role}</td>
                <td className="p-2 text-right">
                  {m.role === "member" && (
                    <button onClick={() => setRole(m.phone, "blocked")} className="rounded bg-stone-600 px-3 py-1 text-xs font-semibold text-white">
                      Block
                    </button>
                  )}
                  {m.role === "blocked" && (
                    <button onClick={() => setRole(m.phone, "member")} className="rounded bg-green-700 px-3 py-1 text-xs font-semibold text-white">
                      Unblock
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <PasswordForm />

      <section>
        <h2 className="text-lg font-semibold">Recent activity</h2>
        <p className="text-sm text-stone-600">Who logged in, searched and opened which profile. Kept so misuse of numbers can be traced.</p>
        <ul className="mt-2 space-y-1 text-xs text-stone-700">
          {events.map((e, i) => (
            <li key={i}>
              {new Date(e.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} · +{e.phone} · {e.action} {e.target ?? ""}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function alertLess(e: unknown) {
  if (!handleAuthError(e)) console.error(e);
}

function PasswordForm() {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setMsg("The two passwords do not match.");
    try {
      await api("/api/admin/password", { body: { password: pw } });
      setPw("");
      setPw2("");
      setMsg("Password saved. You can now log in with your number and this password.");
    } catch (err) {
      if (!handleAuthError(err)) setMsg((err as Error).message);
    }
  }

  return (
    <section>
      <h2 className="text-lg font-semibold">Your admin password</h2>
      <p className="text-sm text-stone-600">Set or change the password for &quot;Admin? Log in with password&quot;. At least 10 characters.</p>
      <form onSubmit={save} className="mt-2 flex max-w-xl flex-wrap gap-2">
        <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" className="flex-1 rounded border px-3 py-2" required minLength={10} />
        <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Type it again" className="flex-1 rounded border px-3 py-2" required minLength={10} />
        <button className="rounded bg-orange-700 px-4 py-2 font-semibold text-white">Save</button>
      </form>
      {msg && <p className="mt-2 text-sm">{msg}</p>}
    </section>
  );
}
