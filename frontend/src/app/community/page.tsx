"use client";

import Link from "next/link";
import { isAdmin } from "@/lib/api";
import { useRequireMember } from "@/lib/useMember";
import { bi } from "@/lib/lang";
import { Spinner, Title } from "@/components/ui";

const TILES: [string, string, string, string, boolean?][] = [
  ["/help/", "🙏", "મદદ · Help each other", "સારા કામ માટે મદદની વિનંતી, બે એડમિન તપાસે છે. · Requests for help with good causes, checked by two admins."],
  ["/birthdays/", "🎂", "જન્મદિવસ · Birthdays", "આજના જન્મદિવસ અને લગ્નતિથિ; શુભેચ્છા મોકલો. · Today's birthdays and anniversaries; send your wishes."],
  ["/registers/?kind=blood", "🩸", "રક્તદાતા · Blood donors", "બ્લડ ગ્રુપ અને શહેર પ્રમાણે રક્તદાતા શોધો, કે રક્તદાન કરવા તૈયારી બતાવો. · Find a donor by blood group and city, or offer to donate."],
  ["/board/?kind=news", "📰", "સમાચાર · News and notices", "બેસણાં, લગ્ન, જન્મ અને સિદ્ધિઓ. · Condolences (besnu), weddings, births and achievements."],
  ["/board/?kind=event", "📅", "કાર્યક્રમ · Events", "સમાજની સભા, તહેવાર અને રમતગમત. આવવાના હો તો જણાવો. · Samaj meetings, festivals and sports days. Say if you're coming."],
  ["/board/?kind=business", "🏪", "વ્યવસાય · Businesses", "આપણા પરિવારોની દુકાનો અને સેવાઓ. પોતાના લોકો પાસેથી ખરીદો. · Shops and services run by our families. Buy from your own."],
  ["/board/?kind=job", "💼", "નોકરી · Jobs and internships", "નોકરી શોધનારા અને વિદ્યાર્થીઓ માટે સભ્યોએ મૂકેલી નોકરીઓ. · Openings posted by members, for job seekers and students."],
  ["/registers/?kind=mentor", "🎓", "માર્ગદર્શન · Student mentors", "વિદ્યાર્થીઓને માર્ગદર્શન આપનાર ડૉક્ટર, CA, એન્જિનિયર અને અન્ય. · Doctors, CAs, engineers and others who will guide students."],
  ["/board/?kind=scholarship", "📚", "શિષ્યવૃત્તિ · Scholarships", "વિદ્યાર્થીઓ અરજી કરી શકે તેવી શિષ્યવૃત્તિ અને ફી સહાય. · Scholarships and fee help that students can apply for."],
  ["/registers/?kind=volunteer", "🤝", "સ્વયંસેવક · Volunteers", "કટોકટીમાં મદદ માટે તૈયાર લોકો, આવડત અને શહેર પ્રમાણે. · People ready to help in an emergency, by skill and city."],
  ["/registers/?kind=elder", "🧓", "વડીલ સંભાળ · Elder care", "ફોન કે મુલાકાત ઇચ્છતા વડીલો. સ્વયંસેવકો અને એડમિન જુએ છે. · Elders who would like a call or visit. Seen by volunteers and admins."],
  ["/villages/", "🛕", "ગામ · Villages", "દરેક વતન: તેના પરિવારો, મંદિર અને ઇતિહાસ. · Each native village: its families, temple and history."],
  ["/admin/#greetings", "📣", "શુભેચ્છા સંદેશ · Greetings for WhatsApp groups", "આજના જન્મદિવસ અને લગ્નતિથિ, WhatsApp માટે તૈયાર. · Today's birthdays and anniversaries, ready for WhatsApp.", true],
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
                <span className="block text-sm text-muted">{bi(sub)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
