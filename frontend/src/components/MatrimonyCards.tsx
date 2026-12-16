import { bi } from "@/lib/lang";
import { Card } from "@/components/ui";

export type CardT = {
  id: string; first_name: string; gender: "M" | "F"; age: number | null; height_cm?: number; education?: string; work?: string;
  city?: string; native?: { name_gu: string; name_en: string } | null; gotra?: string | null; status?: string;
  about?: string; looking_for?: string; family_note?: string; siblings?: string; birth_time?: string; birth_place?: string;
  income?: string; diet?: string;
};

export function ProfileCard({ c }: { c: CardT }) {
  return (
    <Card className="h-full hover:border-maroon-500">
      <div className="flex items-center justify-between">
        <span className="font-serif text-lg font-semibold text-maroon-800">{c.first_name}</span>
        <span className="text-sm">{c.age ? `${c.age} yrs` : ""}{c.height_cm ? ` · ${c.height_cm} cm` : ""}</span>
      </div>
      <div className="text-sm">{[c.education, c.work].filter(Boolean).join(" · ")}</div>
      <div className="text-sm text-muted">{[c.city, c.native ? bi(`${c.native.name_gu} · ${c.native.name_en}`) : null, c.gotra].filter(Boolean).map((x, i) => <span key={i}>{i ? " · " : ""}{x}</span>)}</div>
    </Card>
  );
}

export function Details({ c }: { c: CardT }) {
  const rows: [string, string | undefined][] = [
    ["વિશે · About", c.about], ["શું શોધે છે · Looking for", c.looking_for], ["પરિવાર · Family", c.family_note],
    ["ભાઈ-બહેન · Brothers and sisters", c.siblings], ["જન્મ સમય અને સ્થળ · Birth time and place", [c.birth_time, c.birth_place].filter(Boolean).join(", ")],
    ["આવક · Income", c.income], ["આહાર · Diet", c.diet],
  ];
  return (
    <dl className="space-y-1 text-sm">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k}><dt className="inline font-semibold">{bi(k)}: </dt><dd className="inline">{v}</dd></div>
      ))}
    </dl>
  );
}

