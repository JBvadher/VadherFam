"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, isAdmin, type Member } from "./api";
import { countWaiting, type Waiting } from "./waiting";

const STALE_MS = 60_000;
let now: Waiting | null = null;
let loadedAt = 0;
let run = 0;
const listeners = new Set<(w: Waiting) => void>();

/** Count again, e.g. after an admin approves something. The menu and the home page update together. */
export async function refreshWaiting() {
  loadedAt = Date.now();
  const mine = ++run;
  const get = <T,>(path: string) => api<T>(path).catch(() => undefined);
  const [m, f, p, v, h] = await Promise.all([
    get<{ members: { role: string }[] }>("/api/admin/members"),
    get<{ items: { kind: string; status: string }[] }>("/api/admin/feedback"),
    get<{ items: unknown[] }>("/api/admin/board"),
    get<{ items: unknown[] }>("/api/admin/volunteers"),
    get<{ requests: { status: string }[] }>("/api/help"),
  ]);
  if (mine !== run) return; // a newer count is on its way
  now = countWaiting({ members: m?.members, feedback: f?.items, posts: p?.items, volunteers: v?.items, help: h?.requests }, now ?? undefined);
  const w = now;
  listeners.forEach((l) => l(w));
}

/** What is waiting, for admins only; null for everyone else and until the first count arrives. */
export function useWaiting(member: Member | null): Waiting | null {
  const [w, setW] = useState<Waiting | null>(now);
  const admin = isAdmin(member);
  const path = usePathname();
  useEffect(() => {
    if (!admin) return;
    listeners.add(setW);
    if (now) setW(now);
    return () => void listeners.delete(setW);
  }, [admin]);
  // counted on login, then again when an admin changes page or comes back to the site
  useEffect(() => {
    if (!admin) return;
    const check = () => {
      if (document.visibilityState === "visible" && Date.now() - loadedAt > STALE_MS) refreshWaiting();
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [admin, path]);
  return admin ? w : null;
}
