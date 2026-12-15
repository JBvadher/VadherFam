import Link from "next/link";
import { requireMember } from "@/lib/auth";

const QUICK = [
  ["CA", "સી.એ."],
  ["Doctor", "ડોક્ટર"],
  ["Engineer", "એન્જિનિયર"],
  ["Teacher", "શિક્ષક"],
  ["Lawyer", "વકીલ"],
  ["Borewell", "બોરવેલ"],
  ["Farming", "ખેતી"],
  ["Business", "વ્યવસાય"],
];

export default async function Home() {
  const { supabase } = await requireMember();
  const [people, households, places] = await Promise.all([
    supabase.from("people").select("id", { count: "exact", head: true }),
    supabase.from("households").select("id", { count: "exact", head: true }),
    supabase.from("place_counts").select("id", { count: "exact", head: true }),
  ]);

  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-white p-6 shadow">
        <h1 className="text-2xl font-bold">કોને શોધવા છે? · Who are you looking for?</h1>
        <form action="/search" className="mt-4 flex gap-2">
          <input
            name="q"
            autoFocus
            placeholder="નામ, ગામ, વ્યવસાય… e.g. Mohanbhai, Anand, doctor"
            className="w-full rounded border px-3 py-3 text-lg"
          />
          <button className="rounded bg-orange-700 px-5 font-semibold text-white">શોધો</button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {QUICK.map(([en, gu]) => (
            <Link key={en} href={`/search?q=${encodeURIComponent(en)}`} className="rounded-full bg-orange-50 px-3 py-1 text-orange-800 ring-1 ring-orange-200">
              {gu} · {en}
            </Link>
          ))}
        </div>
      </section>

      <section className="grid grid-cols-3 gap-3 text-center">
        <Stat n={people.count ?? 0} gu="સભ્યો" en="People" />
        <Stat n={households.count ?? 0} gu="પરિવારો" en="Households" />
        <Stat n={places.count ?? 0} gu="ગામ / શહેર" en="Places" />
      </section>

      <Link href="/map" className="block rounded-xl bg-white p-6 shadow hover:ring-2 hover:ring-orange-300">
        <h2 className="text-lg font-semibold">🗺️ પરિવાર ક્યાં રહે છે · Where the family lives</h2>
        <p className="text-sm text-stone-600">See everyone on the map of Gujarat, India and the world.</p>
      </Link>
    </div>
  );
}

function Stat({ n, gu, en }: { n: number; gu: string; en: string }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow">
      <div className="text-3xl font-bold text-orange-700">{n}</div>
      <div className="text-sm">{gu}</div>
      <div className="text-xs text-stone-500">{en}</div>
    </div>
  );
}
