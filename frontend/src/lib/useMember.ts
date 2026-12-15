"use client";

import { useEffect, useState } from "react";
import { api, ApiError, token, type Member } from "./api";

let cached: Promise<Member | null> | null = null;

export function loadMember(): Promise<Member | null> {
  if (!token.get()) return Promise.resolve(null);
  cached ??= api<{ member: Member }>("/api/me")
    .then((r) => r.member)
    .catch((e) => {
      cached = null; // try again next time; only a real "logged out" answer ends the session
      if (e instanceof ApiError && e.status === 401) token.clear();
      return null;
    });
  return cached;
}

export function useMember() {
  const [state, setState] = useState<{ loading: boolean; member: Member | null }>({ loading: true, member: null });
  useEffect(() => {
    loadMember().then((member) => setState({ loading: false, member }));
  }, []);
  return state;
}

/** For pages only approved members may open. */
export function useRequireMember(roles: Member["role"][] = ["member", "admin"]) {
  const s = useMember();
  useEffect(() => {
    if (s.loading) return;
    if (!s.member) window.location.assign("/login/");
    else if (!roles.includes(s.member.role)) window.location.assign(s.member.role === "admin" || s.member.role === "member" ? "/" : "/pending/");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.loading, s.member]);
  const ok = !!s.member && roles.includes(s.member.role);
  return { ...s, ok };
}
