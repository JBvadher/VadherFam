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

/** Relation to the head of the family: Gujarati as printed in the lists, with English. */
export const RELATIONS: [string, string][] = [
  ["પોતે", "Self (head)"],
  ["પત્ની", "Wife"],
  ["પતિ", "Husband"],
  ["પુત્ર", "Son"],
  ["પુત્રી", "Daughter"],
  ["પુત્રવધૂ", "Daughter-in-law"],
  ["જમાઈ", "Son-in-law"],
  ["પૌત્ર", "Grandson"],
  ["પૌત્રી", "Granddaughter"],
  ["પૌત્રવધૂ", "Grandson's wife"],
  ["પ્રપૌત્ર", "Great-grandson"],
  ["પ્રપૌત્રી", "Great-granddaughter"],
  ["પિતા", "Father"],
  ["માતા", "Mother"],
  ["દાદા", "Grandfather"],
  ["દાદી", "Grandmother"],
  ["ભાઈ", "Brother"],
  ["બહેન", "Sister"],
  ["ભાભી", "Brother's wife"],
  ["ભત્રીજો", "Nephew (brother's son)"],
  ["ભત્રીજી", "Niece (brother's daughter)"],
  ["ભાણેજ", "Sister's child"],
  ["કાકા", "Uncle (father's brother)"],
  ["કાકી", "Aunt (uncle's wife)"],
  ["ફઈ", "Aunt (father's sister)"],
  ["મામા", "Uncle (mother's brother)"],
];

/** Details a family can hide from people outside the family (admins still see them). */
export const HIDE_OPTIONS: [import("./api").HideGroup, string][] = [
  ["contact", "મોબાઈલ અને ઇમેઇલ · Mobile and email"],
  ["birth", "જન્મ તારીખ / ઉંમર · Birth date and age"],
  ["address", "પોતાનું પૂરું સરનામું · Own full address"],
  ["work", "કામ / ધંધો · Work and business"],
  ["education", "અભ્યાસ · Education"],
  ["inlaws", "સાસરું / મોસાળ · In-laws"],
  ["about", "વિશે · About"],
];

/** ₹4,82,500 (Indian grouping). */
export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

export const CAUSES: Record<string, string> = {
  medical: "સારવાર · Medical",
  death: "અવસાન · A death in the family",
  education: "અભ્યાસ · Studies",
  disaster: "આફત · Disaster or accident",
  other: "બીજું · Other",
};
