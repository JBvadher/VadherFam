import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Member = {
  user_id: string;
  phone: string | null;
  role: "pending" | "member" | "admin" | "blocked";
  household_id: string | null;
  claimed_name: string | null;
  join_note: string | null;
};

export async function getSession() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, member: null };
  const { data: member } = await supabase.from("members").select("*").eq("user_id", user.id).maybeSingle<Member>();
  return { supabase, user, member };
}

/** For pages only approved members may see. */
export async function requireMember() {
  const s = await getSession();
  if (!s.user) redirect("/login");
  if (!s.member || s.member.role === "pending") redirect("/pending");
  if (s.member.role === "blocked") redirect("/pending");
  return { supabase: s.supabase, user: s.user, member: s.member };
}

export async function requireAdmin() {
  const s = await requireMember();
  if (s.member.role !== "admin") redirect("/");
  return s;
}

export async function audit(action: string, target?: string, detail?: Record<string, unknown>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("audit_log").insert({ user_id: user.id, action, target: target ?? null, detail: detail ?? null });
}
