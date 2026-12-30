"use client";

const API = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
const KEY = "vadherfam_session";

/** Full address of a page of this site (needed outside <Link>, e.g. window.location). */
export function href(path: string) {
  return BASE_PATH + path;
}

export function go(path: string) {
  window.location.assign(href(path));
}

export type Role = "pending" | "member" | "admin" | "superadmin" | "blocked";

export const ROLE_LABEL: Record<Role, string> = {
  superadmin: "Super admin",
  admin: "Admin",
  member: "User",
  pending: "Waiting",
  blocked: "Blocked",
};
export const ADMIN_ROLES: Role[] = ["admin", "superadmin"];
export const APPROVED_ROLES: Role[] = ["member", "admin", "superadmin"];
export const isAdmin = (m?: { role: Role } | null) => !!m && ADMIN_ROLES.includes(m.role);
export const isApproved = (m?: { role: Role } | null) => !!m && APPROVED_ROLES.includes(m.role);

export type Member = {
  phone: string;
  role: Role;
  household_id?: string;
  person_id?: string;
  claimed_name?: string;
  join_note?: string;
  listed_household?: string;
  created_at?: string;
  approved_by?: string;
  person_name?: string | null;
  display_name?: string;
  matrimony_admin?: boolean;
  suggestion?: { household_id: string; person_id?: string | null; how: string; person_name?: string | null; head_name?: string | null } | null;
};

export type HideGroup = "contact" | "birth" | "address" | "work" | "education" | "inlaws" | "about";

export type PlaceRef = { id: string; name_gu: string; name_en: string; district?: string | null; state?: string | null };
export type Place = PlaceRef & { people: number; households: number };
export type MapPoint = { lat: number; lng: number; households: number; people: number; labels: string[]; precision?: string };

export type Person = {
  anniversary_date?: string | null;
  /** Found through a similar spelling, not exactly what was typed. */
  likely?: boolean;
  id: string;
  household_id: string;
  member_no?: number;
  no?: number;
  full_name: string;
  full_name_en?: string;
  surname?: string;
  first_name?: string;
  father_or_husband?: string;
  relation_to_head?: string;
  relation_en?: string;
  gender?: "M" | "F";
  birth_year?: number;
  birth_date?: string;
  education?: string;
  education_detail?: string;
  marital_status?: string;
  is_deceased?: boolean;
  occupation?: string;
  occupations?: string[];
  occupation_labels?: string[];
  occupation_type?: string;
  occupation_from_list?: boolean;
  business_name?: string;
  business_details?: string;
  work_place?: string;
  mobile?: string;
  whatsapp?: string;
  email?: string;
  blood_group?: string;
  about?: string;
  address_text?: string;
  city?: string;
  country?: string;
  hide_contact?: boolean;
  show_address?: boolean;
  show_contact?: boolean;
  hidden?: HideGroup[];
  inlaws_text?: string | null;
  source?: string;
  matched_by?: "work" | "studies";
  can_edit?: boolean;
  household?: { id: string; residence_text?: string; residence?: PlaceRef | null; phones: string[] };
};

export type Household = {
  id: string;
  source?: string;
  residence_text?: string;
  hide_phones?: boolean | null;
  show_address?: boolean | null;
  city?: string;
  note?: string;
  residence?: PlaceRef | null;
  native?: PlaceRef | null;
  phones: string[];
  location?: { lat: number; lng: number; precision?: string; label?: string } | null;
  can_edit?: boolean;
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
  let res: Response;
  try {
    res = await fetch(`${API}${path}${qs}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: { "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your internet and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || "Something went wrong.");
  return data as T;
}

/** Sends people to the right page when they are logged out or not approved yet. */
export function handleAuthError(e: unknown) {
  if (e instanceof ApiError && e.status === 401) {
    token.clear();
    go("/login/");
    return true;
  }
  if (e instanceof ApiError && e.status === 403 && /approval/i.test(e.message)) {
    go("/pending/");
    return true;
  }
  return false;
}

export type HelpSummary = {
  id: string;
  title: string;
  cause: string;
  status: "pending" | "approved" | "rejected" | "closed";
  amount_needed: number;
  deadline?: string;
  beneficiary_name: string;
  beneficiary_person_id?: string;
  created_at: string;
  approved_at?: string;
  closed_at?: string;
  given: number;
  confirmed: number;
  gifts: number;
};

export type HelpDetail = HelpSummary & {
  story: string;
  upi_id?: string | null;
  raised_by_name: string;
  approvals: { name: string; note?: string; at: string }[];
  rejection?: { name: string; note: string; at: string } | null;
  reviewers_short?: number;
  can_manage: boolean;
  can_review: boolean;
  gifts_list: { id: string; at: string; amount: number; name: string; private: boolean; confirmed: boolean; reversed: boolean; mine: boolean; ref?: string | null }[];
  spends: { at: string; amount: number; what: string; by: string }[];
  spent: number;
};

export type RegisterKind = "blood" | "volunteer" | "mentor" | "elder";
export type RegisterItem = {
  person_id: string; name?: string; name_en?: string; city?: string; note?: string; skills?: string; subjects?: string;
  needs?: string; blood_group?: string; last_donated?: string; contact_name?: string; contact?: string; active: boolean;
  likely?: boolean; can_edit: boolean; approved?: boolean; admin?: boolean; checkins?: { at: string; by: string; note: string }[];
};
export type BoardKind = "news" | "event" | "business" | "job" | "scholarship";
export type BoardItem = {
  id: string; kind: BoardKind; sub: string; title: string; body?: string; city?: string; place?: string; time?: string;
  date?: string; org?: string; trade?: string; how_to_apply?: string; link?: string; contact?: string;
  status: "pending" | "approved" | "rejected" | "removed"; review_note?: string; created_at: string; by: string; owner_pid?: string;
  likely?: boolean; mine: boolean; can_remove: boolean; rsvp?: { yes: number; maybe: number; no: number }; my_rsvp?: string | null;
};
export type Village = { place: PlaceRef; households: number; people: number; surnames: string[] };
