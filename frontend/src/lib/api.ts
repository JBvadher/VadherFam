"use client";

const BASE = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const KEY = "vp_session";

export type Member = {
  phone: string;
  role: "pending" | "member" | "admin" | "blocked";
  household_id?: string;
  claimed_name?: string;
  join_note?: string;
  created_at?: string;
};

export type Place = { id: string; name_gu: string; name_en: string; lat?: number; lng?: number; approximate: boolean; people: number; households: number };

export type Person = {
  id: string;
  household_id: string;
  member_no?: number;
  full_name: string;
  full_name_en?: string;
  surname?: string;
  relation_to_head?: string;
  relation_en?: string;
  birth_text?: string;
  birth_year?: number;
  education?: string;
  marital_status?: "married" | "unmarried";
  household?: {
    id: string;
    occupation_text?: string;
    residence_text?: string;
    residence?: { id: string; name_gu: string; name_en: string } | null;
    phones: string[];
  };
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const token = {
  get: () => (typeof window === "undefined" ? null : window.localStorage.getItem(KEY)),
  set: (t: string) => window.localStorage.setItem(KEY, t),
  clear: () => window.localStorage.removeItem(KEY),
};

export async function api<T>(path: string, opts: { method?: string; body?: unknown; query?: Record<string, string> } = {}): Promise<T> {
  const qs = opts.query ? "?" + new URLSearchParams(Object.entries(opts.query).filter(([, v]) => v)).toString() : "";
  const t = token.get();
  const res = await fetch(`${BASE}${path}${qs}`, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || "Something went wrong.");
  return data as T;
}

/** Sends people to the right page when they are logged out or not approved yet. */
export function handleAuthError(e: unknown) {
  if (e instanceof ApiError && e.status === 401) {
    token.clear();
    window.location.assign("/login/");
    return true;
  }
  if (e instanceof ApiError && e.status === 403) {
    window.location.assign("/pending/");
    return true;
  }
  return false;
}
