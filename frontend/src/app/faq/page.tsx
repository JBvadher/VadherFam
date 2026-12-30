"use client";

import { useState } from "react";
import { useRequireMember } from "@/lib/useMember";
import { Card, Heading, Spinner, Title } from "@/components/ui";
import { SearchInput } from "@/components/SearchBar";
import { rank } from "@/lib/match";
import { bi, pick, useLang } from "@/lib/lang";
import { adminDuties, FEATURES } from "@/lib/features";

/** Who can do what. The super admin is not listed separately: to members, every admin is an admin. */
const ROLES: [string, string, string[], string[]][] = [
  [
    "એડમિન · Admin",
    "સુપર એડમિને પસંદ કરેલા વિશ્વાસુ સભ્યો. · Trusted members chosen to look after the site.",
    ["નવા સભ્યોને મંજૂરી કે બ્લોક · Approve or block people who sign up", "કોઈ પણ પરિવારની વિગત સુધારે અને નવો પરિવાર ઉમેરે · Correct any family's details and add new families", "પોસ્ટ, મદદની વિનંતી અને સ્વયંસેવક તપાસે · Check posts, help requests and volunteers", "વંશવૃક્ષમાં પરિવાર જોડે · Link families in the clan tree"],
    ["બીજા એડમિન બનાવવા કે બદલવા · Make or change other admins", "પોતાનો કે બીજા એડમિનનો પાસવર્ડ લિંકથી બદલવો · Reset their own or another admin's password with a link"],
  ],
  [
    "સભ્ય · Member",
    "એડમિને મંજૂર કરેલા પરિવારના સભ્યો. · Family members approved by an admin.",
    ["નિર્દેશિકા, શોધ, નકશો અને વંશવૃક્ષ જુએ · See the directory, search, map and clan tree", "પોતાના પરિવારની વિગત બદલે · Edit their own family's details", "પોતાની કોઈ પણ વિગત છુપાવે · Hide any of their own details", "સમાજની બધી સેવાઓ વાપરે · Use all the community services"],
    ["એડમિનનાં પાનાં કે કોઈની પ્રવૃત્તિ જોવી · See the admin pages or anyone's activity"],
  ],
  ["રાહ જોતા · Waiting", "સાઇન અપ કર્યું છે, એડમિન તપાસે છે. · Signed up; an admin is checking who they are.", [], ["કોઈ પરિવારની વિગત જોવી · See any family details"]],
  ["બ્લોક · Blocked", "એડમિને દૂર કર્યા છે. · Removed by an admin.", [], ["લોગ ઇન કરવું · Log in"]],
];

const CONDUCT = [
  "અંગત કે પારિવારિક મતભેદ, ધર્મ અને રાજકારણની ચર્ચા અહીં ન લાવીએ; કેમ, તે આ પાનાના પ્રશ્નોમાં વાંચો. · Keep personal or family disputes, religion and politics out of this space; read why in the questions on this page.",
  "અહીંના નંબર અને સરનામાં ફક્ત પરિવાર અને સમાજના કામ માટે વાપરો; વેચાણ, લોન, રાજકારણ કે યાદી આગળ મોકલવા માટે ક્યારેય નહીં. · Use the numbers and addresses here only for family and community matters. Never for selling, loans, politics or forwarding lists.",
  "તમારો પાસવર્ડ કે એક વખતની લિંક ક્યારેય કોઈને ન આપો. · Never share your password or a one-time link with anyone.",
  "એડમિન: મંજૂરી પહેલાં વ્યક્તિ કે સગાને ફોન કરી ખાતરી કરો. · Admins: before approving, call the person or a relative to check who they are.",
  "ફક્ત તમારા પરિવારની વિગત બદલો, સિવાય કે એડમિન તરીકે કોઈની વિનંતીથી મદદ કરતા હો. · Change details only for your own family, unless you are an admin helping someone who asked.",
  "દરેક લોગિન, શોધ અને ફેરફાર નોંધાય છે, તેથી ખોટો ઉપયોગ પકડાય છે. · Every login, search and change is recorded, so misuse can be traced.",
  "તમારી વિગત સુધારવી કે કાઢવી હોય તો કોઈ પણ એડમિનને કહો. · To have your details corrected or removed, ask any admin.",
];

/** Questions about how and why the site works the way it does. Keep adding as the site grows. */
const QA: [string, string, string][] = [
  // [topic, question, answer]
  ["start", "આ વેબસાઇટ શા માટે છે? · What is this website for?", "આપણા સમાજના બધા પરિવારો એક જગ્યાએ: કોણ ક્યાં રહે છે, શું કરે છે, અને એકબીજાને કેવી રીતે મદદ કરી શકીએ. હેતુ સદ્‌ભાવના, આનંદ અને એકબીજાને મદદ છે. · All our community's families in one place: who lives where, what they do, and how we can help each other. The aim is goodwill, happiness and helping each other grow."],
  ["start", "આ માહિતી ક્યાંથી આવી? · Where did this information come from?", "શરૂઆતની યાદી છાપેલી ‘પરિવાર પરિચય’ પુસ્તિકામાંથી છે. પછી દરેક પરિવાર પોતાની વિગત સુધારે છે. · The first list comes from the printed family introduction book. After that, every family keeps its own details up to date."],
  ["start", "આ સાઇટ કોણ જોઈ શકે? · Who can see this site?", "ફક્ત એડમિને મંજૂર કરેલા સભ્યો. બહારના લોકો કે સર્ચ એન્જિન કંઈ જોઈ શકતા નથી. · Only members an admin has approved. Outsiders and search engines can't see anything."],
  ["login", "લોગિન માટે મોબાઇલ OTP કેમ નથી? · Why is there no mobile OTP login?", "ભારતમાં SMS દ્વારા લોગિન કોડ મોકલવા માટે DLT નોંધણી (દર વર્ષે આશરે ₹5,900, 1-2 અઠવાડિયા, PAN/આધાર) અને દરેક SMSનો ખર્ચ થાય છે. હાલ સમાજ પર ખર્ચ ન આવે તે માટે પાસવર્ડથી લોગિન છે અને દરેક નવું ખાતું એડમિન તપાસે છે. ભવિષ્યમાં OTP ઉમેરી શકાય. · Sending login codes by SMS in India needs DLT registration (about ₹5,900 a year, 1-2 weeks, PAN/Aadhaar) and a charge for every SMS. To keep costs off the community for now, login is by password and an admin checks every new account. OTP can be added later."],
  ["login", "પાસવર્ડ ભૂલી ગયા? · I forgot my password", "કોઈ એડમિનને નવી પાસવર્ડ લિંક માટે કહો. તે એક જ વખત, 24 કલાક માટે, ફક્ત તમારા નંબર માટે કામ કરે છે. આગળ ન મોકલો. · Ask an admin for a password reset link. It works once, for 24 hours, only for your number. Never forward it."],
  ["login", "ભાષા કેવી રીતે બદલું? · How do I change the language?", "ઉપર ‘ગુજરાતી / English’ બટન દબાવો. એક સમયે એક જ ભાષા દેખાય છે. · Press ‘ગુજરાતી / English’ at the top. One language shows at a time."],
  ["privacy", "કોઈ વિગત છુપાવવી હોય તો? · Can I hide some details?", "હા. પ્રોફાઇલ બદલતી વખતે દરેક વિગતની બાજુમાં 🔒 દબાવો. છુપાવેલી વિગત ફક્ત તમારો પરિવાર અને એડમિન જુએ છે, અને શોધ કે ફિલ્ટરમાં પણ દેખાતી નથી. · Yes. When editing your profile, press 🔒 beside any detail. Hidden details are seen only by your family and the admins, and don't show in search or filters either."],
  ["privacy", "બીજા સભ્યો મારું સરનામું અને નંબર જોઈ શકે? · Can other members see my address and number?", "શહેર, જિલ્લો, રાજ્ય અને વતન બધાને દેખાય છે. ઘરનું પૂરું સરનામું ફક્ત પરિવાર અને એડમિન જુએ છે, સિવાય કે પરિવાર ‘બધાને બતાવો’ પસંદ કરે; નકશા પર પણ ઘર નહીં, ગામ દેખાય છે. 20 વર્ષથી નાના (કે જેમની ઉંમર ખબર નથી) તેમનો નંબર પણ ફક્ત પરિવાર અને એડમિન જુએ છે. · City, district, state and native village show to everyone. The full home address is seen only by the family and admins unless the family chooses to show it; the map shows the town, not the house. Numbers of anyone under 20 (or whose age isn't known) are also seen only by the family and admins."],
  ["privacy", "મારી વિગતો કાઢી નાખવી છે · I want my details removed", "કોઈ પણ પાનાના તળિયેથી એડમિનને સંદેશ મોકલો. · Message the admins from the bottom of any page."],
  ["privacy", "કોઈ ખોટી પ્રોફાઇલ દેખાય તો? · I see a fake or wrong profile", "તે પ્રોફાઇલ ખોલો અને ‘રિપોર્ટ’ દબાવો. ફક્ત એડમિન રિપોર્ટ જુએ છે. · Open it and press Report. Only admins see reports."],
  ["money", "જરૂરિયાતમંદને સાઇટ પરથી સીધું પૈસા કેમ નથી મોકલી શકાતા? · Why can't I pay someone in need through the site?", "સાઇટ પૈસા લેતી કે રાખતી નથી. પૈસા ભેગા કરવા કે આપવા માટે કાયદાકીય અને હિસાબી જવાબદારી આવે છે, અને એ કેવી રીતે કરવું તે હજુ નક્કી કરવાનું બાકી છે. ત્યાં સુધી બે એડમિન દરેક વિનંતી તપાસે છે અને કેવી રીતે આપવું તે જણાવે છે, અને મળેલી મદદની નોંધ બધા જોઈ શકે છે. · The site doesn't collect or hold money. Collecting or passing on money brings legal and accounting responsibilities, and how to do it is still to be decided. Until then, two admins check each request and tell you how to give, and the help received is recorded for everyone to see."],
  ["money", "UPI નંબર કેમ દેખાતો નથી? · Why don't I see a UPI ID?", "આ નિર્ણય બાકી છે, તેથી હાલ સાઇટ કોઈ UPI બતાવતી નથી. · This is still being decided, so the site shows no UPI details for now."],
  ["money", "સમાજનું કોઈ ટ્રસ્ટ છે? · Does the community have a trust?", "હજુ નક્કી થયું નથી. ટ્રસ્ટ હોય કે બને તો તેની વિગત અહીં ઉમેરાશે. · Not decided yet. If there is or will be a trust, its details will be added here."],
  ["matrimony", "મને લગ્ન વિષયક કેમ દેખાતું નથી? · Why can't I see Matrimony?", "તે ફક્ત અપરણિત યુવક (23+) કે યુવતી (21+) અને તેમના માતા-પિતા માટે છે. લગ્ન વિષયક પાનું ખોલશો તો કારણ દેખાશે. · It's only for an unmarried man (23+) or woman (21+) and their parents. Open the Matrimony page to see why."],
  ["matrimony", "લગ્ન વિષયકમાં મારી ગોપનીયતા કેવી રીતે સચવાય છે? · How is my privacy kept in Matrimony?", "પહેલા ફક્ત પ્રથમ નામ, ઉંમર, ભણતર, કામ અને શહેર દેખાય છે; બંને પક્ષ સ્વીકારે પછી જ નંબર. મેટ્રિમોની એડમિન દરેક બાયોડેટા તપાસે છે. આપણો સમાજ નાનો છે, તેથી કોઈ ઓળખી પણ શકે. · At first only first name, age, education, work and city show; the number only after both sides accept. A matrimony admin checks every bio data. Our community is small, so someone may still recognise a person."],
  ["tree", "વંશવૃક્ષમાં ‘સંભવિત’ એટલે શું? · What does ‘likely’ mean in the clan tree?", "નામ પરથી ધારેલું જોડાણ. એડમિન ખાતરી કરે પછી ‘ચકાસેલું’ બને છે. · A link guessed from names. It becomes ‘checked’ once an admin confirms it."],
  ["tree", "#નંબર શું છે? · What is the #number?", "દરેક વ્યક્તિનો કાયમી નંબર. શોધમાં #12 લખી સીધું વ્યક્તિ 12 સુધી પહોંચો. · Each person's permanent number. Type #12 in search to go straight to person 12."],
  ["start", "અંગત મતભેદ, ધર્મ અને રાજકારણ અહીં કેમ નહીં? · Why do we keep personal disputes, religion and politics out?", "આ જગ્યા આપણા સૌની છે. (1) આ જગ્યા એકબીજાને ઓળખવા અને મદદ કરવા માટે છે. ચર્ચા વિવાદમાં ફેરવાય તો મદદ માગનારનો અવાજ દબાઈ જાય છે. (2) એક જ પરિવારમાં પણ વિચારો જુદા હોય છે. કોઈને પોતાના વિચારોને લીધે અહીં પારકાપણું ન લાગવું જોઈએ. (3) લખેલા શબ્દોનો ખોટો અર્થ સહેલાઈથી નીકળે છે, અને તેનું દુઃખ વર્ષો સુધી રહી શકે છે. (4) પરિવારની અંગત વાત બધા સામે આવે તો બાળકો અને વડીલો સહિત આખા પરિવારને અસર થાય છે. એવી વાત રૂબરૂ કે વિશ્વાસુ વડીલ સાથે કરવી સારી. (5) આનો અર્થ એ નથી કે શ્રદ્ધા કે વિચારો મહત્ત્વના નથી. તે એટલા મહત્ત્વના છે કે અહીંની દલીલનો વિષય ન બનવા જોઈએ. આપણી પરંપરા, તહેવારો અને ગામના મંદિરની માહિતી આવકાર્ય છે. (6) આવી પોસ્ટ એડમિન મંજૂર નહીં કરે અને કારણ જણાવશે. કંઈ ખોટું લાગે તો જવાબ આપવાને બદલે એડમિનને જણાવો. · This space belongs to all of us. (1) Help comes first. This space is for knowing and helping each other. When talk turns into argument, the person asking for help is no longer heard. (2) Everyone belongs. Even within one family, views differ. Nobody should feel like an outsider here because of what they believe. (3) Written words hurt longer. They are easily misunderstood, and the hurt can last for years. (4) Private matters affect the whole family. When a private family matter is made public, it affects everyone, children and elders included. It is better discussed in person or with an elder you trust. (5) It is out of respect. Faith and opinions matter too much to become arguments here. Our traditions, festivals and village temple information are welcome. (6) What happens to such posts: admins won't approve them and will give the reason. If something seems wrong, tell an admin instead of replying."],
  ["site", "નવી સુવિધાઓ ક્યાં જોઉં? · Where can I see what's new?", "તળિયે ‘નવું શું છે’ દબાવો. · Press ‘What's new’ at the bottom of any page."],
  ["site", "મારે કોઈ સુવિધા જોઈએ છે · I'd like a new feature", "તળિયે ‘સૂચન પેટી’ દબાવી લખો. · Write it in the ‘Suggestion box’ at the bottom of any page."],
];

const TOPICS: Record<string, string> = {
  start: "શરૂઆત · Getting started", login: "લોગિન અને ભાષા · Login and language", privacy: "ગોપનીયતા · Privacy",
  money: "પૈસા અને મદદ · Money and help", matrimony: "લગ્ન વિષયક · Matrimony", tree: "વંશવૃક્ષ · Clan tree",
  how: "હું કેવી રીતે…? · How do I…?", admin: "એડમિનનું કામ · What admins do", site: "વેબસાઇટ · The website",
};

export default function FaqPage() {
  const { ok } = useRequireMember();
  const [lang] = useLang();
  const [q, setQ] = useState("");
  if (!ok) return <Spinner />;
  // every feature becomes a "How do I…?" question, so the FAQ grows with the site
  const fromFeatures: [string, string, string][] = FEATURES.map((f) => [
    f.who === "admin" ? "admin" : "how",
    f.title,
    [f.why, ...f.how, f.responsibility ?? ""].filter(Boolean).map((t) => pick(t, lang)).join(" "),
  ]);
  const all = [...QA, ...fromFeatures];
  const needle = q.trim();
  const shown = rank(all, ([, qq, a]) => `${qq} ${a}`, needle).map((r) => r.row);
  const topics = Object.keys(TOPICS).filter((t) => shown.some(([tt]) => tt === t));

  return (
    <div className="space-y-5">
      <Title gu="પ્રશ્નો અને નિયમો" en="FAQ & rules" sub="How the directory works, who can do what, and what we expect of everyone." />
      <SearchInput value={q} onChange={setQ} placeholder="પ્રશ્ન શોધો (દા.ત. પાસવર્ડ, OTP, લગ્ન) · Search questions (e.g. password, OTP, matrimony)" />
      {topics.length === 0 && <p className="text-center text-muted">{bi("કોઈ પ્રશ્ન મળ્યો નહીં. સૂચન પેટીમાં પૂછો. · No question found. Ask in the Suggestion box.")}</p>}
      {topics.map((t) => (
        <Card key={t}>
          <Heading>{TOPICS[t]}</Heading>
          <div className="space-y-2">
            {shown.filter(([tt]) => tt === t).map(([, qq, a]) => (
              <details key={qq} open={!!needle} className="rounded-lg border border-gold-300/50 bg-white/60 p-3">
                <summary className="cursor-pointer font-semibold text-maroon-800">{bi(qq)}</summary>
                <p className="mt-2 text-sm">{bi(a)}</p>
              </details>
            ))}
          </div>
        </Card>
      ))}
      <Card>
        <Heading>{"નિયમો · Rules for everyone"}</Heading>
        <ol className="list-decimal space-y-2 pl-5 text-sm">
          {CONDUCT.map((c) => <li key={c}>{bi(c)}</li>)}
        </ol>
      </Card>
      <details className="rounded-2xl border border-gold-300/60 bg-paper p-5">
        <summary className="cursor-pointer font-serif text-lg font-semibold text-maroon-800">{bi("ભૂમિકાઓ · Who can do what")}</summary>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {ROLES.map(([role, who, can, cannot]) => (
            <div key={role} className="rounded-xl border border-gold-300/50 p-4">
              <div className="font-semibold text-maroon-800">{bi(role)}</div>
              <p className="mb-2 text-sm text-muted">{bi(who)}</p>
              <ul className="mb-1 space-y-1 text-sm">{can.map((c) => <li key={c}>✓ {bi(c)}</li>)}</ul>
              <ul className="space-y-1 text-sm text-maroon-700">{cannot.map((c) => <li key={c}>✗ {bi(c)}</li>)}</ul>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">{bi(`એડમિનની ${adminDuties().length} જવાબદારીઓ ‘હું શું કરી શકું’ પાનામાં છે. · The ${adminDuties().length} admin responsibilities are on the ‘What I can do’ page.`)}</p>
      </details>
    </div>
  );
}
