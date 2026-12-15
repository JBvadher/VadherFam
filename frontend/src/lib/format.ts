export function age(birthYear?: number | null): string {
  if (!birthYear) return "";
  return `${new Date().getFullYear() - birthYear} yrs`;
}

export function digits(phone: string) {
  return phone.replace(/\D/g, "");
}

export function waLink(phone: string, text?: string): string {
  const d = digits(phone);
  const n = d.length === 10 ? "91" + d : d;
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export function waShare(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function telLink(phone: string): string {
  const d = digits(phone);
  return `tel:${phone.trim().startsWith("+") ? "+" + d : d.length === 10 ? "+91" + d : "+" + d}`;
}

export function showPhone(p: string) {
  const d = digits(p);
  if (d.length === 12 && d.startsWith("91")) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return p;
}

export const MARITAL: Record<string, string> = {
  married: "પરણિત · Married",
  unmarried: "અપરણિત · Unmarried",
  engaged: "સગાઈ · Engaged",
  widowed: "વિધુર/વિધવા · Widowed",
  divorced: "છૂટાછેડા · Divorced",
};

export const WORK_TYPES: Record<string, string> = {
  job: "નોકરી · Job",
  business: "વ્યવસાય · Business",
  profession: "પ્રોફેશનલ · Professional (CA, doctor, lawyer…)",
  farming: "ખેતી · Farming",
  student: "અભ્યાસ · Student",
  homemaker: "ગૃહિણી · Homemaker",
  retired: "નિવૃત્ત · Retired",
  other: "અન્ય · Other",
};

export const PRECISION: Record<string, string> = {
  address: "exact address",
  landmark: "near a landmark",
  street: "street",
  area: "area",
  town: "town",
  village: "village (approximate)",
  pin: "set by admin",
};

/** The printed lists give school education as a bare number (e.g. "8" = Std 8). */
export function education(e?: string | null): string {
  if (!e) return "";
  return /^\d{1,2}$/.test(e.trim()) ? `ધોરણ ${e.trim()} · Std ${e.trim()}` : e;
}
