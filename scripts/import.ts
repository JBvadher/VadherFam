/**
 * Load a family list into the database.
 *
 *   npx tsx scripts/import.ts data/private/family-list-extracted.json
 *
 * The JSON file holds real people's details, so it lives in data/private/ which git ignores.
 * Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (in .env.local).
 * Safe to run again: rows are upserted by their IDs.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { toLatin, looseKey } from "../src/lib/translit";

function loadEnv(file: string) {
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
    }
  } catch {}
}
loadEnv(".env.local");

const file = process.argv[2];
if (!file) {
  console.error("Usage: npx tsx scripts/import.ts <path-to-json>");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

// Column order written by the PDF extraction tool
type HouseholdRow = [string, string, number, string, string, number, string, string, string, string, string, string];
type PersonRow = [string, string, number, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string];
const data = JSON.parse(readFileSync(file, "utf8")) as { households: HouseholdRow[]; people: PersonRow[] };

// Residence text -> place id. More specific places first ("કરમસદ, આણંદ" is Karamsad).
const RESIDENCE_PLACES: [RegExp, string][] = [
  [/કરમસદ/, "karamsad"],
  [/વિદ્યાનગર|વિધાનગર/, "vallabh-vidyanagar"],
  [/નડીયાદ|નડિયાદ/, "nadiad"],
  [/મોગરી/, "mogri"],
  [/આણંદ|આંણદ/, "anand"],
  [/રાજકોટ/, "rajkot"],
  [/ભુપગઢ/, "bhupgadh"],
];
const NATIVE_PLACES: [RegExp, string][] = [
  [/ભુપગઢ/, "bhupgadh"],
  [/અણીયારા|અણીયાળા/, "aniyara"],
  [/ભાડુઈ/, "bhadui"],
];
const match = (text: string, table: [RegExp, string][]) => table.find(([re]) => re.test(text || ""))?.[1] ?? null;

const STATUS: Record<string, "married" | "unmarried"> = { "પરણિત": "married", "અપરણિત": "unmarried" };

function phoneDigits(v: string): string | null {
  const d = v.replace(/\D/g, "");
  if (v.trim().startsWith("+")) return d;
  if (d.length === 10) return "91" + d;
  return d || null;
}

function parseBirth(text: string, kind: string) {
  const full = text.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (full) {
    const [, d, m, y] = full;
    const dt = new Date(Date.UTC(+y, +m - 1, +d));
    const ok = dt.getUTCDate() === +d && dt.getUTCMonth() === +m - 1;
    return { birth_date: ok ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : null, birth_year: +y };
  }
  if (/^\d{4}$/.test(text)) return { birth_date: null, birth_year: +text };
  const age = text.match(/^(\d{1,3})/);
  if (kind.startsWith("age") && age) return { birth_date: null, birth_year: 2026 - +age[1] }; // list printed in 2026
  return { birth_date: null, birth_year: null };
}

async function main() {
  const households = data.households.map((h) => {
    const [id, source, page, no, , , native, residence, inlaws, occ, , note] = h;
    const nativeId = match(native, NATIVE_PLACES);
    return {
      id,
      source,
      source_page: page,
      printed_no: no,
      native_place_id: nativeId,
      residence_place_id: match(residence, RESIDENCE_PLACES) ?? nativeId,
      residence_text: residence || null,
      inlaws_text: inlaws || null,
      occupation_text: occ || null,
      note: note || null,
    };
  });
  const occByHousehold = new Map(households.map((h) => [h.id, h.occupation_text ?? ""]));

  const people = data.people.map((p) => {
    const [id, hid, no, name, surname, first, fh, rel, relEn, gender, birth, kind, edu, statusGu, , native, residence] = p;
    const nameEn = toLatin(name);
    const search = [name, nameEn, looseKey(nameEn), edu, occByHousehold.get(hid), residence, native, rel, relEn, toLatin(residence || "")]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return {
      id,
      household_id: hid,
      member_no: no,
      full_name: name,
      full_name_en: nameEn,
      surname,
      first_name: first,
      father_or_husband: fh || null,
      relation_to_head: rel || null,
      relation_en: relEn || null,
      gender: gender === "M" || gender === "F" ? gender : null,
      birth_text: birth || null,
      birth_kind: kind || null,
      ...parseBirth(birth, kind),
      education: edu && edu !== "-" ? edu : null,
      marital_status: STATUS[statusGu] ?? null,
      search_text: search,
    };
  });

  const contacts = data.households.flatMap((h) =>
    (h[10] || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((value) => ({ household_id: h[0], kind: "mobile", value, phone_digits: phoneDigits(value) })),
  );

  let r = await db.from("households").upsert(households);
  if (r.error) throw r.error;
  r = await db.from("people").upsert(people);
  if (r.error) throw r.error;
  // contacts have no natural key: replace them for the households in this file
  r = await db.from("contact_points").delete().in("household_id", households.map((h) => h.id)).is("person_id", null);
  if (r.error) throw r.error;
  r = await db.from("contact_points").insert(contacts);
  if (r.error) throw r.error;

  const unplaced = households.filter((h) => !h.residence_place_id).map((h) => h.id);
  console.log(`Imported ${households.length} households, ${people.length} people, ${contacts.length} phone numbers.`);
  if (unplaced.length) console.log(`No map place for: ${unplaced.join(", ")}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
