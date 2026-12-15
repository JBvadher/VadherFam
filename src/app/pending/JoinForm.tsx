"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function JoinForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await createClient().rpc("submit_join_request", { p_name: name, p_note: note });
    if (error) return setError(error.message);
    router.refresh();
  }

  return (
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
  );
}
