export function age(birthYear?: number | null): string {
  if (!birthYear) return "";
  return `${new Date().getFullYear() - birthYear} yrs`;
}

export function waLink(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return `https://wa.me/${d.length === 10 ? "91" + d : d}`;
}

export function telLink(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return `tel:${phone.trim().startsWith("+") ? "+" + d : "+91" + d}`;
}

export const MARITAL: Record<string, string> = { married: "પરણિત · Married", unmarried: "અપરણિત · Unmarried" };
