import { requireMember } from "@/lib/auth";
import MapLoader from "./MapLoader";

export type PlaceCount = {
  id: string;
  name_gu: string;
  name_en: string;
  kind: string;
  district: string | null;
  state: string | null;
  country: string;
  lat: number | null;
  lng: number | null;
  approximate: boolean;
  people: number;
  households: number;
};

export default async function MapPage() {
  const { supabase } = await requireMember();
  const { data } = await supabase.from("place_counts").select("*").order("people", { ascending: false });
  const places = (data ?? []) as PlaceCount[];
  const onMap = places.filter((p) => p.lat != null && p.lng != null);
  const offMap = places.filter((p) => p.lat == null || p.lng == null);
  const total = places.reduce((s, p) => s + p.people, 0);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">પરિવાર ક્યાં રહે છે · Where the family lives</h1>
        <p className="text-sm text-stone-600">
          {total} people in {places.length} places. Hover a dot to see how many people live there. Zoom out to see totals for Gujarat,
          India and the world.
        </p>
      </div>
      <MapLoader places={onMap} />
      <table className="w-full overflow-hidden rounded-xl bg-white text-sm shadow">
        <thead className="bg-stone-100 text-left">
          <tr>
            <th className="p-2">ગામ / શહેર · Place</th>
            <th className="p-2 text-right">People</th>
            <th className="p-2 text-right">Households</th>
          </tr>
        </thead>
        <tbody>
          {places.map((p) => (
            <tr key={p.id} className="border-t">
              <td className="p-2">
                <a href={`/search?place=${p.id}`} className="text-orange-800 hover:underline">
                  {p.name_gu} · {p.name_en}
                </a>
                {p.approximate && p.lat != null && <span className="ml-2 text-xs text-stone-500">(pin approximate)</span>}
                {p.lat == null && <span className="ml-2 text-xs text-stone-500">(not on map yet)</span>}
              </td>
              <td className="p-2 text-right">{p.people}</td>
              <td className="p-2 text-right">{p.households}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {offMap.length > 0 && <p className="text-xs text-stone-500">Places without a pin need coordinates added by an admin.</p>}
    </div>
  );
}
