/**
 * Every thing a member (or an admin) can do on the site, in one place. The "What I can do" page, the admin
 * responsibilities, and the FAQ are all built from this list, so a new feature added here shows up everywhere.
 * When you build a new feature, add it here (and a line in updates.ts).
 * Every text is written "ગુજરાતી · English"; only the chosen language shows.
 */
export type Effort = "quick" | "regular" | "commitment";
export type Feature = {
  id: string;
  icon: string;
  title: string;
  href: string;
  who: "member" | "admin";
  effort: Effort;
  why: string;
  how: string[];
  nudge: string;
  cta: string;
  responsibility?: string;
};

export const EFFORT: Record<Effort, [string, string]> = {
  quick: ["⚡ ઝડપી કામ (2-5 મિનિટ) · Quick things (2-5 minutes)", "આજે જ કરી શકાય તેવી નાની બાબતો. · Small things you can do today."],
  regular: ["🤲 સમયાંતરે મદદ · Help now and then", "જ્યારે કોઈને જરૂર હોય ત્યારે સાથ. · Being there when someone needs it."],
  commitment: ["🛡 મોટી જવાબદારી · Bigger responsibilities", "સમય અને કાળજી માગે છે, પણ સમાજ માટે સૌથી મૂલ્યવાન. · Takes time and care, and means the most to the community."],
};

export const FEATURES: Feature[] = [
  // --- quick ---
  {
    id: "profile", icon: "🪪", who: "member", effort: "quick", href: "/me/",
    title: "પ્રોફાઇલ પૂરી કરો · Complete your profile",
    why: "સાચી વિગતથી લોકો તમને શોધી શકે, મદદ માગી શકે અને શુભેચ્છા આપી શકે. · Correct details let people find you, ask you for help and send you wishes.",
    how: ["મારી પ્રોફાઇલ ખોલો અને ‘બદલો’ દબાવો. · Open My profile and press Edit.", "* વાળી વિગતો ભરો; જે ન બતાવવું હોય તેની બાજુમાં 🔒 દબાવો. · Fill in the boxes marked *; press 🔒 beside anything you'd rather keep private.", "સાચવો. · Save."],
    nudge: "ફક્ત 3 મિનિટ, અને આખો પરિવાર સાચો દેખાય. · Just 3 minutes, and your whole family shows correctly.",
    cta: "પ્રોફાઇલ ખોલો · Open my profile",
  },
  {
    id: "family", icon: "👨‍👩‍👧", who: "member", effort: "quick", href: "/me/",
    title: "પરિવારના સભ્યો ઉમેરો · Add your family members",
    why: "નવા જન્મ, વહુ કે ખૂટતા સભ્યો ઉમેરવાથી વંશવૃક્ષ પૂરું થાય છે. · Adding new babies, daughters-in-law or anyone missing completes the clan tree.",
    how: ["તમારા પરિવારનું પાનું ખોલો. · Open your family's page.", "‘પરિવારનો સભ્ય ઉમેરો’ દબાવો અને પૂરું નામ લખો (અટક, નામ, પિતાનું નામ). · Press ‘Add family member’ and type the full name (surname, name, father's name)."],
    nudge: "દરેક નામ આવનારી પેઢી માટે ઇતિહાસ છે. · Every name is history for the next generation.",
    cta: "મારો પરિવાર · My family",
  },
  {
    id: "tree", icon: "🌳", who: "member", effort: "quick", href: "/tree/",
    title: "વંશવૃક્ષ તપાસો · Check the clan tree",
    why: "કોણ કોના પરિવારમાંથી છે તે સાચું રહે તો આપણા મૂળ સચવાય. · When the tree is right, our roots are kept for our children.",
    how: ["તમારી અટક પસંદ કરો અને તમારો પરિવાર શોધો. · Pick your surname and find your family.", "કોઈ નામ દબાવી તેની આખી શાખા જુઓ. · Press a name to see the whole branch.", "કંઈ ખોટું લાગે તો ‘ફેરફાર સૂચવો’ દબાવો. · If something is wrong, press ‘Suggest a change’."],
    nudge: "તમારા દાદા-પરદાદાનાં નામ સાચાં છે? · Are your grandparents' names right?",
    cta: "વંશવૃક્ષ ખોલો · Open the clan tree",
  },
  {
    id: "birthday", icon: "🎂", who: "member", effort: "quick", href: "/birthdays/",
    title: "જન્મદિવસની શુભેચ્છા આપો · Wish someone a happy birthday",
    why: "એક નાનો સંદેશ સંબંધ જીવંત રાખે છે. · A small message keeps a bond alive.",
    how: ["આજના જન્મદિવસ ખોલો. · Open today's birthdays.", "WhatsApp બટન દબાવી શુભેચ્છા મોકલો. · Press the WhatsApp button to send your wishes."],
    nudge: "આજે કોઈનો જન્મદિવસ છે? એક સંદેશ મોકલો. · Is it someone's birthday today? Send a message.",
    cta: "આજના જન્મદિવસ · Today's birthdays",
  },
  {
    id: "news", icon: "📰", who: "member", effort: "quick", href: "/board/?kind=news",
    title: "સમાચાર વહેંચો · Share news",
    why: "લગ્ન, જન્મ, સિદ્ધિ કે બેસણું: આખો સમાજ જાણે તો સાથે ઊભો રહે. · Weddings, births, achievements or condolences: when everyone knows, everyone can be there.",
    how: ["સમાચાર ખોલો અને ‘સમાચાર મૂકો’ દબાવો. · Open News and press ‘Post news’.", "એડમિન તપાસે પછી બધાને દેખાશે. · It shows to everyone after an admin checks it."],
    nudge: "તમારા ઘરમાં કોઈ સારા સમાચાર છે? · Any good news at home?",
    cta: "સમાચાર · News",
  },
  {
    id: "suggest", icon: "💡", who: "member", effort: "quick", href: "/faq/",
    title: "સૂચન આપો · Suggest an idea",
    why: "આ સાઇટ સમાજની છે; તમારા વિચારથી તે સારી બને છે. · This site belongs to the community; your ideas make it better.",
    how: ["કોઈ પણ પાનાના તળિયે ‘સૂચન પેટી’ દબાવો. · Press ‘Suggestion box’ at the bottom of any page."],
    nudge: "શું ખૂટે છે? અમને કહો. · What's missing? Tell us.",
    cta: "પ્રશ્નો અને નિયમો · FAQ & rules",
  },
  // --- now and then ---
  {
    id: "blood", icon: "🩸", who: "member", effort: "regular", href: "/registers/?kind=blood",
    title: "રક્તદાતા બનો · Offer to give blood",
    why: "તાત્કાલિક જરૂર પડે ત્યારે આપણા જ સમાજમાંથી દાતા મળી રહે. · In an emergency, a donor can be found within our own community.",
    how: ["રક્તદાતા ખોલો અને ‘રક્તદાતા બનો’ દબાવો. · Open Blood donors and press ‘Offer to donate’.", "બ્લડ ગ્રુપ, શહેર અને નંબર લખો. · Add your blood group, city and number.", "ગમે ત્યારે ‘બંધ’ કરી શકો. · You can pause any time."],
    responsibility: "ફોન આવે ત્યારે શક્ય હોય તો જવાબ આપવો, ન હોય તો પ્રેમથી ના કહેવી. · Answer when called if you can, and say no kindly if you can't.",
    nudge: "એક રક્તદાન ત્રણ જીવ બચાવી શકે. · One donation can save up to three lives.",
    cta: "રક્તદાતા બનો · Offer to donate",
  },
  {
    id: "help", icon: "🙏", who: "member", effort: "regular", href: "/help/",
    title: "મદદ કરો કે મદદ માગો · Help someone, or ask for help",
    why: "બીમારી, ભણતર કે મુશ્કેલીમાં કોઈ પરિવાર એકલો ન પડે. · No family should face illness, studies or hardship alone.",
    how: ["મદદ ખોલો. · Open Help.", "મદદ જોઈએ તો ‘મદદ માગો’; બે એડમિન તપાસે પછી દેખાય છે. · To ask, press ‘Ask for help’; two admins check it before it shows.", "મદદ કરવી હોય તો વિનંતી ખોલો; કેવી રીતે આપવું તે એડમિન જણાવશે. · To help, open a request; admins will tell you how to give."],
    nudge: "આજે કોઈને તમારી જરૂર હોઈ શકે. · Someone may need you today.",
    cta: "મદદ ખોલો · Open Help",
  },
  {
    id: "mentee", icon: "🧭", who: "member", effort: "regular", href: "/mentoring/?ask=1",
    title: "માર્ગદર્શન માગો · Find a mentor for yourself",
    why: "ભણતર, કારકિર્દી, વ્યવસાય કે જીવનના નિર્ણયમાં અનુભવી વ્યક્તિની સલાહ ઘણું બદલી શકે. · Advice from someone experienced can change a lot: studies, career, business or life decisions.",
    how: ["‘માર્ગદર્શન માગો’ દબાવો. · Press ‘Ask for a mentor’.", "નામ કે વ્યવસાયથી વ્યક્તિ શોધો અને શું મદદ જોઈએ તે લખો. · Find the person by name or work and write what you need.", "તેઓ સ્વીકારે પછી બંનેને નંબર દેખાશે. · Once they accept, you both see each other's number."],
    nudge: "પૂછવામાં કોઈ શરમ નથી; આપણા વડીલો રાહ જુએ છે. · There's no shame in asking; our elders are glad to help.",
    cta: "માર્ગદર્શન માગો · Ask for a mentor",
  },
  {
    id: "event", icon: "📅", who: "member", effort: "regular", href: "/board/?kind=event",
    title: "કાર્યક્રમમાં જોડાઓ કે ગોઠવો · Join or organise an event",
    why: "મળવાથી જ સમાજ બને છે. · A community is made by meeting.",
    how: ["કાર્યક્રમ ખોલો; આવવાના હો તો ‘હા’ દબાવો. · Open Events; press ‘Yes’ if you're coming.", "ગોઠવતા હો તો ‘કાર્યક્રમ ઉમેરો’. · Organising one? Press ‘Add an event’."],
    nudge: "આવતી સભામાં તમે આવશો? · Will you come to the next meeting?",
    cta: "કાર્યક્રમ · Events",
  },
  {
    id: "business", icon: "🏪", who: "member", effort: "regular", href: "/business/",
    title: "તમારો વ્યવસાય ઉમેરો · List your business",
    why: "પોતાના લોકો પાસેથી ખરીદી કરવાથી આખો સમાજ આગળ વધે. · Buying from our own helps the whole community grow.",
    how: ["તમારી પ્રોફાઇલમાં ‘વ્યવસાય’ વિભાગમાં ‘+ વ્યવસાય ઉમેરો’ દબાવો. · On your profile, press ‘+ Add a business’ under Businesses.", "નામ, કામ, શહેર અને સંપર્ક લખો; ભાવ, સમય અને ફોટો પણ ઉમેરી શકો. એડમિન તપાસે પછી દેખાશે. · Add the name, work, city and contact, and prices, hours and photos if you like. It shows after an admin checks it."],
    nudge: "તમારી દુકાન કે સેવા વિશે સમાજને ખબર છે? · Does the community know about your shop or service?",
    cta: "વ્યવસાય · Businesses",
  },
  {
    id: "job", icon: "💼", who: "member", effort: "regular", href: "/board/?kind=job",
    title: "નોકરી કે શિષ્યવૃત્તિ મૂકો · Post a job or scholarship",
    why: "તમારી જાણમાં આવેલી એક તક કોઈ યુવાનનું ભવિષ્ય બદલી શકે. · One opening you know of can change a young person's future.",
    how: ["નોકરી કે શિષ્યવૃત્તિ ખોલો અને ઉમેરો. · Open Jobs or Scholarships and add one.", "કેવી રીતે અરજી કરવી તે લખો. · Say how to apply."],
    nudge: "તમારી કંપનીમાં જગ્યા છે? · Is there an opening where you work?",
    cta: "નોકરી · Jobs",
  },
  {
    id: "village", icon: "🛕", who: "member", effort: "regular", href: "/villages/",
    title: "ગામનો ઇતિહાસ મોકલો · Share your village's history",
    why: "ગામ, મંદિર અને વડવાઓની વાતો નવી પેઢી સુધી પહોંચે. · So stories of our villages, temples and ancestors reach the next generation.",
    how: ["ગામ ખોલો. · Open Villages.", "ઇતિહાસ કે મંદિરની વિગત એડમિનને સંદેશમાં મોકલો. · Send the history or temple details to the admins in a message."],
    nudge: "તમારા વડીલો પાસે કઈ વાતો છે? · What stories do your elders know?",
    cta: "ગામ · Villages",
  },
  // --- bigger responsibilities ---
  {
    id: "mentor", icon: "🎓", who: "member", effort: "commitment", href: "/registers/?kind=mentor",
    title: "માર્ગદર્શક બનો · Become a mentor",
    why: "તમારો અનુભવ કોઈના જીવનનો રસ્તો બતાવી શકે: ભણતર, નોકરી, વ્યવસાય, આરોગ્ય, કાયદો કે બીજું કંઈ. · Your experience can show someone the way: studies, jobs, business, health, law or anything else.",
    how: ["‘માર્ગદર્શક બનો’ દબાવો અને તમે શેમાં મદદ કરી શકો તે લખો. · Press ‘Offer to mentor’ and write what you can help with.", "કોઈ વિનંતી મોકલે ત્યારે વચન સાથે સ્વીકારો કે પ્રેમથી ના પાડો. · When someone asks, accept with the promise, or decline kindly.", "દરેક વાતચીતની ટૂંકી નોંધ રાખો. · Keep a short note of each talk."],
    responsibility: "સ્વીકાર્યા પછી સમય આપવો, આદર અને ગોપનીયતા રાખવી, અને ચિંતા લાગે તો પરિવાર કે એડમિનને જણાવવું. · Once you accept: give time, keep it respectful and private, and tell the family or an admin if anything worries you.",
    nudge: "મહિને એક કલાક પણ કોઈનું ભવિષ્ય બદલી શકે. · Even an hour a month can change someone's future.",
    cta: "માર્ગદર્શક બનો · Offer to mentor",
  },
  {
    id: "volunteer", icon: "🤝", who: "member", effort: "commitment", href: "/registers/?kind=volunteer",
    title: "સ્વયંસેવક બનો · Become a volunteer",
    why: "હોસ્પિટલ, વાહન, કાગળકામ કે વડીલોની મુલાકાત: કટોકટીમાં તમે પહેલા પહોંચી શકો. · Hospital visits, driving, paperwork or visiting elders: in an emergency, you can be there first.",
    how: ["‘સ્વયંસેવક બનો’ દબાવો અને તમારી આવડત લખો. · Press ‘Volunteer’ and write your skills.", "એડમિન ફોન કરી મંજૂરી આપશે. · An admin will call you and approve you.", "મંજૂરી પછી વડીલ સંભાળ યાદી જોઈ શકશો. · Once approved, you can see the elder care list."],
    responsibility: "વડીલો અને પરિવારોની વિગત ખાનગી રાખવી, અને દરેક મુલાકાત નોંધવી. · Keep elders' and families' details private, and note every visit.",
    nudge: "કોઈ વડીલ તમારા ફોનની રાહ જોઈ રહ્યા હોઈ શકે. · An elder may be waiting for your call.",
    cta: "સ્વયંસેવક બનો · Volunteer",
  },
  {
    id: "elder", icon: "🧓", who: "member", effort: "commitment", href: "/registers/?kind=elder",
    title: "વડીલની સંભાળ · Care for an elder",
    why: "એકલા રહેતા વડીલોને નિયમિત ફોન કે મુલાકાત મળે. · Elders who live alone get a regular call or visit.",
    how: ["ઘરના વડીલને ઉમેરો, કે સ્વયંસેવક તરીકે મુલાકાત લો. · Add an elder from your family, or visit as a volunteer."],
    responsibility: "નિયમિત રહેવું; એકવાર શરૂ કરો તો વડીલ રાહ જુએ છે. · Be regular; once you start, the elder will look forward to it.",
    nudge: "આ અઠવાડિયે એક વડીલને ફોન કરશો? · Will you call one elder this week?",
    cta: "વડીલ સંભાળ · Elder care",
  },
  {
    id: "admin", icon: "🛡", who: "member", effort: "commitment", href: "/me/#admin",
    title: "એડમિન બનવા વિનંતી કરો · Ask to become an admin",
    why: "એડમિન સભ્યોને મંજૂરી આપે, માહિતી સાચી રાખે અને સમાજની સેવાઓ સંભાળે. · Admins approve members, keep the information right and look after the community services.",
    how: ["મારી પ્રોફાઇલમાં ‘એડમિન બનવા વિનંતી’ ખોલો. · Open ‘Ask to become an admin’ on My profile.", "જવાબદારીઓ વાંચો અને વિનંતી મોકલો; એડમિન તમને ફોન કરીને વાત કરશે. · Read the responsibilities and send the request; an admin will call you to talk it over."],
    responsibility: "નીચેની બધી એડમિન જવાબદારીઓ. · All the admin responsibilities listed below.",
    nudge: "સમાજ માટે થોડો વધુ સમય આપી શકો? · Can you give a little more time to the community?",
    cta: "વિનંતી કરો · Ask",
  },
  // --- admin responsibilities ---
  {
    id: "a_approve", icon: "✅", who: "admin", effort: "regular", href: "/admin/",
    title: "નવા સભ્યોને મંજૂરી · Approve new members",
    why: "ફક્ત આપણા જ લોકો વિગતો જુએ. · So only our own people see the details.",
    how: ["વિનંતીઓ ટેબ ખોલો. · Open the Requests tab.", "વ્યક્તિ કે સગાને ફોન કરી ખાતરી કરો, પછી મંજૂરી આપો અને સાચા પરિવાર સાથે જોડો. · Call the person or a relative to check, then approve and link them to the right family."],
    responsibility: "ખાતરી કર્યા વગર કોઈને મંજૂરી ન આપવી. · Never approve anyone without checking.",
    nudge: "", cta: "એડમિન · Admin",
  },
  {
    id: "a_posts", icon: "📝", who: "admin", effort: "regular", href: "/admin/",
    title: "પોસ્ટ અને મદદની વિનંતીઓ તપાસો · Check posts and help requests",
    why: "સમાચાર, કાર્યક્રમ, વ્યવસાય અને મદદ સાચાં અને સન્માનજનક રહે. · So news, events, businesses and help requests stay true and respectful.",
    how: ["વિનંતીઓ ટેબમાં રાહ જોતી પોસ્ટ ખોલો. · Open waiting posts in the Requests tab.", "મંજૂર કરો, કે કારણ લખી પાછી મોકલો. · Approve, or send back with a reason.", "મદદની વિનંતી બે એડમિન તપાસે છે. · Two admins check each help request."],
    responsibility: "ના પાડો તો હંમેશાં કારણ લખવું. · Always give a reason when saying no.",
    nudge: "", cta: "એડમિન · Admin",
  },
  {
    id: "a_tree", icon: "🌳", who: "admin", effort: "regular", href: "/tree/",
    title: "વંશવૃક્ષ સાચું રાખો · Keep the clan tree right",
    why: "પરિવારો સાચી શાખા નીચે રહે. · So families sit under the right branch.",
    how: ["પરિવારને ખેંચી બીજા પરિવારની વ્યક્તિ પર મૂકો, કે #નંબરથી જોડો. · Drag a family onto a person in another family, or link by #number.", "સભ્યોની ફેરફાર વિનંતી મંજૂર કે નામંજૂર કરો. · Approve or answer members' change requests."],
    nudge: "", cta: "વંશવૃક્ષ · Clan tree",
  },
  {
    id: "a_volunteers", icon: "🤝", who: "admin", effort: "regular", href: "/admin/",
    title: "સ્વયંસેવકોને ફોન કરી મંજૂરી · Call and approve volunteers",
    why: "વડીલોની યાદી ફક્ત વિશ્વાસુ લોકો જુએ. · So only trusted people see the elder care list.",
    how: ["નવા સ્વયંસેવકને ફોન કરો, પછી મંજૂરી આપો. · Call each new volunteer, then approve them."],
    nudge: "", cta: "એડમિન · Admin",
  },
  {
    id: "a_greet", icon: "📣", who: "admin", effort: "quick", href: "/admin/#greetings",
    title: "WhatsApp ગ્રુપ માટે શુભેચ્છા · Greetings for WhatsApp groups",
    why: "આજના જન્મદિવસ અને લગ્નતિથિનો તૈયાર સંદેશ. · A ready message for today's birthdays and anniversaries.",
    how: ["શુભેચ્છા ટેબ ખોલો અને સંદેશ કૉપી કરો. · Open the Greetings tab and copy the message."],
    nudge: "", cta: "શુભેચ્છા · Greetings",
  },
  {
    id: "a_inbox", icon: "📥", who: "admin", effort: "regular", href: "/admin/#inbox",
    title: "સંદેશ અને સૂચનોનો જવાબ · Answer messages and suggestions",
    why: "સભ્યોને લાગે કે તેમની વાત સંભળાય છે. · So members feel heard.",
    how: ["ઇનબોક્સ ટેબ ખોલો, જવાબ આપો અને ‘પૂરું’ દબાવો. · Open the Inbox tab, reply, and press Done."],
    nudge: "", cta: "ઇનબોક્સ · Inbox",
  },
  {
    id: "a_matrimony", icon: "💍", who: "admin", effort: "commitment", href: "/admin/#matrimony",
    title: "લગ્ન વિષયક બાયોડેટા તપાસો (મેટ્રિમોની એડમિન) · Check matrimony bio data (matrimony admins)",
    why: "લગ્ન વિભાગમાં ફક્ત સાચી અને સંમતિવાળી પ્રોફાઇલ દેખાય. · So only true profiles, given with consent, show in Matrimony.",
    how: ["એડમિન પેનલમાં ‘લગ્ન વિષયક’ ટેબ ખોલો. · Open the Matrimony tab in the Admin panel.", "વ્યક્તિ કે માતા-પિતાને ફોન કરી ખાતરી કરો, શું તપાસ્યું તે લખો અને મંજૂર કરો. · Call the person or a parent, note what you checked, then approve.", "સાઇટને માતા-પિતા ન મળે તો #નંબરથી નક્કી કરો. · If the site can't find the parents, set them by #number."],
    responsibility: "આ વિગતો સૌથી ખાનગી છે; કોઈને આગળ ન કહેવી. · These are the most private details; never pass them on.",
    nudge: "", cta: "લગ્ન વિષયક · Matrimony",
  },
  {
    id: "a_privacy", icon: "🔐", who: "admin", effort: "commitment", href: "/faq/",
    title: "ગોપનીયતા સાચવો · Protect everyone's privacy",
    why: "એડમિન છુપાવેલી વિગતો પણ જોઈ શકે છે, તેથી વિશ્વાસ સૌથી મહત્વનો છે. · Admins can see even hidden details, so trust matters most.",
    how: ["વિગતો ફક્ત સમાજના કામ માટે વાપરો. · Use details only for community matters.", "કોઈની યાદી કે નંબર આગળ ન મોકલો. · Never forward anyone's list or numbers.", "દરેક ફેરફાર નોંધાય છે. · Every change is recorded."],
    responsibility: "ખોટો ઉપયોગ થાય તો એડમિન પદ જાય છે. · Misuse means losing the admin role.",
    nudge: "", cta: "નિયમો · Rules",
  },
];

export const memberFeatures = () => FEATURES.filter((f) => f.who === "member");
export const adminDuties = () => FEATURES.filter((f) => f.who === "admin");
