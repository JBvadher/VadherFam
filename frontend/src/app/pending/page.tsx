"use client";

import { useEffect, useState } from "react";
import { api, type Member } from "@/lib/api";
import { useMember } from "@/lib/useMember";

export default function PendingPage() {
  const { loading, member: loaded } = useMember();
  const [member, setMember] = useState<Member | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (loading) return;
    if (!loaded) window.location.assign("/login/");
    else if (loaded.role === "member" || loaded.role === "admin") window.location.assign("/");
    else setMember(loaded);
  }, [loading, loaded]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ member: Member }>("/api/join", { body: { name, note } });
      setMember(r.member);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!member) return null;
  if (member.role === "blocked")
    return (
      <div className="mx-auto mt-10 max-w-md rounded-xl bg-white p-6 shadow">
        <h1 className="text-xl font-bold">Access not allowed</h1>
        <p className="mt-2 text-sm text-stone-600">Please contact a family admin if you think this is a mistake.</p>
      </div>
    );

  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl bg-white p-6 shadow">
      <h1 className="text-xl font-bold">મંજૂરી બાકી · Waiting for approval</h1>
      <p className="mt-2 text-sm text-stone-600">
        Your number (+{member.phone}) is not in the family lists yet, so a family admin needs to approve you. Tell them who you are below.
      </p>
      {member.claimed_name ? (
        <p className="mt-4 rounded bg-green-50 p-3 text-sm text-green-800">
          Request sent as <b>{member.claimed_name}</b>. You will get access once an admin approves it.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm font-semibold">
            તમારું પૂરું નામ · Your full name
            <input value={name} onChange={(e) => setName(e.target.value)} required className="mt-1 w-full rounded border px-3 py-2" placeholder="વાઢેર ____ ____" />
          </label>
          <label className="block text-sm font-semibold">
            તમે કોના પરિવારમાંથી છો? · How are you related?
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required
              rows={3}
              className="mt-1 w-full rounded border px-3 py-2"
              placeholder="e.g. Son of Mohanbhai Haribhai Vadher, Bhupgadh"
            />
          </label>
          <button className="w-full rounded bg-orange-700 py-2 font-semibold text-white">Send request</button>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </form>
      )}
    </div>
  );
}
