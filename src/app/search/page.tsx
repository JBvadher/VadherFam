import { audit, requireMember } from "@/lib/auth";
import { searchPeople, type Term } from "@/lib/search";
import PersonCard from "@/components/PersonCard";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; place?: string; surname?: string }> }) {
  const { supabase } = await requireMember();
  const { q = "", place = "", surname = "" } = await searchParams;

  const [{ data: terms }, { data: places }, { data: surnames }] = await Promise.all([
    supabase.from("profession_terms").select("*"),
    supabase.from("place_counts").select("id, name_gu, name_en, people").order("people", { ascending: false }),
    supabase.from("people").select("surname").not("surname", "is", null),
  ]);
  const surnameList = [...new Set((surnames ?? []).map((s) => s.surname as string))].sort();

  const hasQuery = q.trim() || place || surname;
  const result = hasQuery ? await searchPeople(supabase, { q, place, surname, terms: (terms ?? []) as Term[] }) : null;
  if (hasQuery) await audit("search", q || undefined, { place, surname, results: result?.people.length });

  return (
    <div className="space-y-6">
      <form className="grid gap-2 rounded-xl bg-white p-4 shadow sm:grid-cols-[1fr_auto_auto_auto]">
        <input name="q" defaultValue={q} placeholder="નામ, વ્યવસાય, અભ્યાસ… name, CA, doctor, B.Com" className="rounded border px-3 py-2" />
        <select name="place" defaultValue={place} className="rounded border px-2 py-2" aria-label="Place">
          <option value="">બધા ગામ · All places</option>
          {(places ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name_gu} · {p.name_en} ({p.people})
            </option>
          ))}
        </select>
        <select name="surname" defaultValue={surname} className="rounded border px-2 py-2" aria-label="Surname">
          <option value="">બધી અટક · All surnames</option>
          {surnameList.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button className="rounded bg-orange-700 px-5 py-2 font-semibold text-white">શોધો</button>
      </form>

      {result && (
        <section>
          <p className="mb-3 text-sm text-stone-600">
            {result.term ? (
              <>
                Showing everyone linked to <b>{result.term.label_gu} · {result.term.label_en}</b> by education or family work.{" "}
              </>
            ) : null}
            {result.people.length === 0 ? "કોઈ મળ્યું નહીં · No one found." : `${result.people.length} found`}
          </p>
          <ul className="space-y-3">
            {result.people.map((p) => (
              <PersonCard key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
