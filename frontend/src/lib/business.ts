import type { Place } from "./api";

export type Offer = { name: string; price: string };
export type BizContent = {
  title: string; title_en: string; sub: string; tagline: string; body: string; trade: string; occupations: string[];
  city: string; area: string; address: string; pincode: string; service_area: string; map_link: string;
  contact: string; contact_name: string; contact2: string; whatsapp: string; email: string;
  link: string; instagram: string; facebook: string; youtube: string;
  year: number | string; days: string[]; open: string; close: string; hours_note: string; open_24x7: boolean; by_appointment: boolean;
  payments: string[]; features: string[]; offers: Offer[]; member_offer: string; hiring_note: string; photos: string[];
};
export type Business = Partial<BizContent> & {
  id: string; kind: "business"; title: string; sub: string; status: "pending" | "approved" | "rejected"; created_at: string; updated_at: string;
  paused: boolean; can_edit: boolean; by: string; thumb?: string | null; owners: { id: string; name: string; name_en?: string }[];
  recommends: number; recommended: boolean; recommended_by?: string[]; review_note?: string | null; has_draft?: boolean;
  draft_note?: string | null; draft?: (Partial<BizContent> & { owner_pids?: string[] }) | null;
  is_edit?: boolean; ver?: number; before?: Partial<BizContent> | null;
};

export const KINDS: Record<string, string> = {
  shop: "દુકાન / શોરૂમ · Shop / showroom",
  service: "સેવા · Service",
  manufacturing: "ઉત્પાદન / કારખાનું · Manufacturing",
  professional: "પ્રોફેશનલ પ્રેક્ટિસ · Professional practice",
  contractor: "કોન્ટ્રાક્ટ કામ · Contract work",
  wholesale: "હોલસેલ / ડીલર · Wholesale / dealer",
  online: "ઓનલાઈન કે ઘરેથી · Online or from home",
  farming: "ખેતી અને ડેરી · Farm and dairy",
  other: "અન્ય · Other",
};
export const DAYS: [string, string][] = [
  ["mon", "સોમ · Mon"], ["tue", "મંગળ · Tue"], ["wed", "બુધ · Wed"], ["thu", "ગુરુ · Thu"], ["fri", "શુક્ર · Fri"], ["sat", "શનિ · Sat"], ["sun", "રવિ · Sun"],
];
export const PAYMENTS: Record<string, string> = {
  cash: "રોકડ · Cash", upi: "યુપીઆઈ · UPI", card: "કાર્ડ · Card", bank: "બેંક ટ્રાન્સફર · Bank transfer", credit: "ઉધાર ખાતું · Credit account", emi: "હપ્તા · EMI",
};
export const FEATURES: Record<string, string> = {
  home_delivery: "ઘરે ડિલિવરી · Home delivery", home_visit: "ઘરે આવીને સેવા · Comes to you", online_orders: "ઓનલાઈન / WhatsApp ઓર્ડર · Online / WhatsApp orders",
  ships_india: "આખા ભારતમાં મોકલે · Ships across India", wholesale: "જથ્થાબંધ ભાવ · Wholesale rates", custom_orders: "ઓર્ડર પ્રમાણે બનાવે · Made to order",
  emergency: "તાત્કાલિક સેવા · Emergency service", free_quote: "મફત અંદાજ · Free quote", warranty: "ગેરંટી / વોરંટી · Warranty", repair: "રિપેરિંગ · Repairs",
  rental: "ભાડે આપે · Rental", gst_bill: "GST બિલ · GST bill", parking: "પાર્કિંગ · Parking", women_run: "મહિલા સંચાલિત · Run by women", home_based: "ગૃહ ઉદ્યોગ · Home business",
  hiring: "માણસોની જરૂર છે · Hiring now", trainees: "કામ શીખવે · Takes trainees", member_discount: "સમાજ માટે ખાસ ભાવ · Community discount",
};

export const EMPTY: BizContent = {
  title: "", title_en: "", sub: "shop", tagline: "", body: "", trade: "", occupations: [], city: "", area: "", address: "", pincode: "", service_area: "", map_link: "",
  contact: "", contact_name: "", contact2: "", whatsapp: "", email: "", link: "", instagram: "", facebook: "", youtube: "", year: "", days: [], open: "", close: "",
  hours_note: "", open_24x7: false, by_appointment: false, payments: [], features: [], offers: [], member_offer: "", hiring_note: "", photos: [],
};

/** "Rajkot" -> "રાજકોટ · Rajkot" when the town is one we know; anything else as typed. */
export function cityLabel(city: string, places: Place[]): string {
  const c = city.trim().toLowerCase();
  const p = places.find((x) => x.name_en.toLowerCase() === c || x.name_gu === city.trim());
  return p ? `${p.name_gu} · ${p.name_en}` : city;
}

const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "AM" : "PM"}`;
};
export const hoursText = (b: Partial<BizContent>) => (b.open && b.close ? `${clock(b.open)} - ${clock(b.close)}` : "");

/** Open at this moment in India, or null when the listing doesn't say. */
export function isOpenNow(b: Partial<BizContent>, now = new Date()): boolean | null {
  if (b.open_24x7) return true;
  if (!b.open || !b.close) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]),
  );
  const t = `${parts.hour}:${parts.minute}`;
  const today = parts.weekday.toLowerCase();
  const order = DAYS.map(([d]) => d);
  const works = (d: string) => !b.days?.length || b.days.includes(d);
  if (b.open <= b.close) return works(today) && t >= b.open && t < b.close;
  const yesterday = order[(order.indexOf(today) + 6) % 7]; // closes after midnight
  return (works(today) && t >= b.open) || (works(yesterday) && t < b.close);
}

const b64 = (blob: Blob) =>
  new Promise<string>((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1]);
    r.onerror = () => bad(r.error);
    r.readAsDataURL(blob);
  });

/** Makes a phone photo small enough to send, plus a tiny square one for the list. Redrawing also drops the hidden location data. */
export async function shrinkPhoto(file: File): Promise<{ data: string; thumb: string }> {
  const img = await createImageBitmap(file);
  const draw = async (w: number, h: number, square: boolean, limit: number) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, w, h);
    const s = Math.min(img.width, img.height);
    if (square) g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, w, h);
    else g.drawImage(img, 0, 0, w, h);
    for (let q = 0.82; q > 0.1; q -= 0.12) {
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", q));
      if (blob && blob.size <= limit) return b64(blob);
    }
    return null;
  };
  for (const side of [1280, 960, 640]) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const data = await draw(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)), false, 195_000);
    const thumb = (await draw(180, 180, true, 11_500)) ?? (await draw(110, 110, true, 11_500));
    if (data && thumb) return { data, thumb };
  }
  throw new Error("too big");
}
