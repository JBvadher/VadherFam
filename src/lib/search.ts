import type { SupabaseClient } from "@supabase/supabase-js";
import { looseKey } from "@/lib/translit";

export type Term = { code: string; label_en: string; label_gu: string; synonyms: string[] };

export type PersonResult = {
  id: string;
  full_name: string;
  full_name_en: string | null;
  surname: string | null;
  relation_to_head: string | null;
  relation_en: string | null;
  gender: string | null;
  birth_year: number | null;
  education: string | null;
  marital_status: string | null;
  household_id: string;
  households: {
    id: string;
    occupation_text: string | null;
    residence_text: string | null;
    residence: { name_gu: string; name_en: string } | null;
    contact_points: { value: string }[];
  };
};

export const PERSON_SELECT =
  "id, full_name, full_name_en, surname, relation_to_head, relation_en, gender, birth_year, education, marital_status, household_id, " +
  "households!inner(id, occupation_text, residence_text, residence_place_id, residence:places!households_residence_place_id_fkey(name_gu, name_en), contact_points(value))";

const quote = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const reEscape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isLatin = (s: string) => /^[\x20-\x7e]+$/.test(s);

/** One synonym -> one PostgREST filter. Short English words must match a whole word ("ca" must not match "chavda"). */
function synonymFilter(s: string): string {
  const v = s.toLowerCase();
  if (isLatin(v) && v.replace(/[^a-z]/g, "").length <= 3) {
    return `search_text.imatch.${quote(`(^|[^a-z0-9.])${reEscape(v)}([^a-z0-9.]|$)`)}`;
  }
  return `search_text.ilike.${quote(`*${v}*`)}`;
}

export function findTerm(q: string, terms: Term[]): Term | undefined {
  const v = q.trim().toLowerCase();
  if (!v) return undefined;
  return terms.find(
    (t) => t.code === v || t.label_en.toLowerCase() === v || t.label_gu === v || t.synonyms.some((s) => s.toLowerCase() === v),
  );
}

export async function searchPeople(
  supabase: SupabaseClient,
  opts: { q: string; place?: string; surname?: string; terms: Term[] },
) {
  let query = supabase.from("people").select(PERSON_SELECT).eq("is_deceased", false);
  const term = findTerm(opts.q, opts.terms);
  if (term) {
    const words = [term.code, term.label_en, term.label_gu, ...term.synonyms];
    query = query.or(words.map(synonymFilter).join(","));
  } else {
    for (const raw of opts.q.trim().split(/\s+/).filter(Boolean).slice(0, 6)) {
      if (isLatin(raw)) {
        // match either the spelling as typed ("b.com") or the loose form ("jaydeep" -> "jaydip")
        const forms = [...new Set([raw.toLowerCase(), looseKey(raw)].filter(Boolean))];
        query = query.or(forms.map((f) => `search_text.ilike.${quote(`*${f}*`)}`).join(","));
      } else {
        query = query.ilike("search_text", `%${raw}%`);
      }
    }
  }
  if (opts.place) query = query.eq("households.residence_place_id", opts.place);
  if (opts.surname) query = query.eq("surname", opts.surname);
  const { data, error } = await query.order("household_id").order("member_no").limit(200);
  if (error) throw error;
  return { people: (data ?? []) as unknown as PersonResult[], term };
}
