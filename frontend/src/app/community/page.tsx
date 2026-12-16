"use client";

import Link from "next/link";
import { isAdmin } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { bi } from "@/lib/lang";
import { Spinner, Title } from "@/components/ui";

const TILES: [string, string, string, string, boolean?][] = [
  ["/registers/?kind=blood", "🩸", "રક્તદાતા · Blood donors", "Find a donor by blood group and city, or offer to donate."],
  ["/board/?kind=news", "📰", "સમાચાર · News and notices", "Condolences (besnu), weddings, births and achievements."],
  ["/board/?kind=event", "📅", "કાર્યક્રમ · Events", "Samaj meetings, festivals and sports days. Say if you're coming."],
  ["/board/?kind=business", "🏪", "વ્યવસાય · Businesses", "Shops and services run by our families. Buy from your own."],
  ["/board/?kind=job", "💼", "નોકરી · Jobs and internships", "Openings posted by members, for job seekers and students."],
  ["/registers/?kind=mentor", "🎓", "માર્ગદર્શન · Student mentors", "Doctors, CAs, engineers and others who will guide students."],
  ["/board/?kind=scholarship", "📚", "શિષ્યવૃત્તિ · Scholarships", "Scholarships and fee help that students can apply for."],
  ["/registers/?kind=volunteer", "🤝", "સ્વયંસેવક · Volunteers", "People ready to help in an emergency, by skill and city."],
  ["/registers/?kind=elder", "🧓", "વડીલ સંભાળ · Elder care", "Elders who would like a call or visit. Seen by volunteers and admins."],
  ["/villages/", "🛕", "ગામ · Villages", "Each native village: its families, temple and history."],
  ["/admin/#greetings", "🎂", "શુભેચ્છા · Birthday greetings", "Today's birthdays and anniversaries, ready for WhatsApp.", true],
];

export default function CommunityPage() {
  const { ok, member } = useRequireMember();
  if (!ok || !member) return <Spinner />;
  return (
    <div className="space-y-6">
      <Title gu="સમાજ" en="Community" sub="Ways our families help each other. Everything here is for members only." />
      <ul className="grid gap-3 sm:grid-cols-2">
        {TILES.filter((t) => !t[4] || isAdmin(member)).map(([to, icon, label, sub]) => (
          <li key={to}>
            <Link href={to} className="flex h-full gap-3 rounded-xl border border-gold-300/70 bg-white/80 p-4 shadow-sm transition hover:border-maroon-500 hover:shadow">
              <span className="text-3xl" aria-hidden>
                {icon}
              </span>
              <span>
                <span className="block font-serif text-lg font-semibold text-maroon-800">{bi(label)}</span>
                <span className="block text-sm text-muted">{sub}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
