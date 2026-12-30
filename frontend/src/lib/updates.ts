/**
 * "What's new": how the website is growing, newest first. Add an entry with every update that members will notice:
 * what changed, and why. Every text is written "ગુજરાતી · English".
 */
export type Update = { date: string; title: string; items: string[]; why?: string };

export const UPDATES: Update[] = [
  {
    date: "2026-12-30",
    title: "વ્યવસાય વિભાગ નવો, અને કામ પ્રમાણે સાચી શોધ · A new business section, and correct search by work",
    why: "પોતાના લોકોનો ધંધો સહેલાઈથી મળે, અને દરેકનું કામ સાચી જગ્યાએ દેખાય. · So our own businesses are easy to find, and everyone's work shows in the right place.",
    items: [
      "વ્યવસાયમાં હવે ફોટો, ભાવ, સમય, સરનામું, ઘરે ડિલિવરી, ભરતી અને બીજું ઘણું ઉમેરી શકાય. · Listings can now have photos, prices, hours, address, home delivery, hiring and much more.",
      "સારા કામની ભલામણ કરો, અને WhatsApp પર શેર કરો. · Recommend good work, and share a listing on WhatsApp.",
      "CNC મશીનનું કામ ભૂલથી CA માં દેખાતું હતું; એ અને એવી બીજી ભૂલો સુધારી. · CNC machine work was wrongly shown under CA; that and similar mistakes are fixed.",
      "પ્રોફાઇલમાં 130 કામની યાદીમાંથી તમારું કામ શોધીને પસંદ કરો. · On your profile, search and choose your work from a list of 130 occupations.",
    ],
  },
  {
    date: "2026-12-30",
    title: "વધુ સમજદાર શોધ · Smarter search",
    why: "નામની જોડણી અલગ હોય તો પણ વ્યક્તિ મળે. · So you find people even when a name is spelled differently.",
    items: [
      "મળતી જોડણી પણ બતાવે: Hemant, Himant, Haimant કે હેમંત. · Similar spellings show as likely matches: Hemant, Himant or Haimant.",
      "દરેક શોધ ગુજરાતી અને અંગ્રેજી બંનેમાં ચાલે છે. · Every search works in both Gujarati and English.",
      "ફિલ્ટરમાં લખીને શોધો, અને ‘બધું સાફ કરો’ બટનથી ફરી શરૂ કરો. · Type to find a choice in any filter, and start again with ‘Clear all’.",
    ],
  },
  {
    date: "2026-12-30",
    title: "નવું વંશવૃક્ષ · A new clan tree",
    why: "દરેક શાખા સાચી રીતે જોડાય અને તપાસવું સહેલું બને. · So every branch is joined correctly, and checking it is easy.",
    items: [
      "કોઈ પણ વ્યક્તિને ખેંચીને જોડી શકાય, ફોન પર પણ; સંતાન, ભાઈ-બહેન કે પતિ-પત્ની તરીકે. સભ્યોનું સૂચન એડમિન તપાસે છે. · Anyone can be dragged and linked, on phones too: as a child, brother or sister, or wife or husband. Members' suggestions are checked by an admin.",
      "રહેઠાણ અને વતન પ્રમાણે ફિલ્ટર. · Filters for where people live and their native village.",
      "પરિવારથી બીજે રહેતા લોકો ગામ-શહેરના નામ સાથે ટપકાંવાળા ખાનામાં દેખાય છે. · People living away from the family show in a dotted box with the place name.",
      "આખું વૃક્ષ કોષ્ટક રૂપે જોવાનું બટન. · A button to see the whole tree as a table.",
    ],
  },
  {
    date: "2026-12-30",
    title: "430 નવા પરિવાર ઉમેરાયા · 430 new families added",
    why: "ડાભી, ગોહિલ, સિંધવ, ચાવડા, રાઠોડ, ખેર, ડોડ, ડોડીયા અને બીજા પરિવારો પણ હવે એક જ નિર્દેશિકામાં. · Dabhi, Gohil, Sindhav, Chavda, Rathod, Kher, Dod, Dodiya and other families are now in the same directory.",
    items: [
      "છાપેલી યાદીમાંથી 2,001 નવા લોકો, ભુપગઢ અને બીજા શહેરોના. · 2,001 more people from the printed lists, in Bhupgadh and other cities.",
      "નકશા પર સુરત, કામરેજ, અમદાવાદ, અંકલેશ્વર, ભરૂચ અને બીજા ગામ-શહેર. · Surat, Kamrej, Ahmedabad, Ankleshwar, Bharuch and more towns on the map.",
      "તમારું નામ શોધો અને ભૂલ હોય તો સુધારો. · Search for your name and correct anything that is wrong.",
    ],
  },
  {
    date: "2026-12-16",
    title: "વધુ ગોપનીયતા અને નવું પ્રતીક-ચિહ્ન · More privacy, and the emblem as the site icon",
    why: "દરેક પરિવારની સલામતી પહેલાં. · Every family's safety comes first.",
    items: [
      "શહેર, રાજ્ય અને વતન બધાને દેખાય છે; ઘરનું પૂરું સરનામું પરિવાર પસંદ કરે તો જ. · City, state and native village show to everyone; the full home address only if the family chooses.",
      "નકશા પર ઘર નહીં, ગામ કે શહેર દેખાય છે, સિવાય કે પરિવાર સરનામું બતાવે. · The map shows the town or village, not the house, unless the family shows its address.",
      "20 વર્ષથી નાના સભ્યોના નંબર ફક્ત પરિવાર અને એડમિન જુએ છે. · Numbers of members under 20 are seen only by their family and admins.",
      "બ્રાઉઝર ટેબમાં હવે આપણું પ્રતીક દેખાય છે. · The browser tab now shows our emblem.",
    ],
  },
  {
    date: "2026-12-16",
    title: "સાચા સંબંધ, વંશવૃક્ષમાં · Right relations in the clan tree",
    why: "છાપેલી યાદી સંબંધો માટે સાચી છે; બાકીની વિગતો પરિવાર પોતે સુધારી શકે. · The printed book is right about relations; families can correct everything else.",
    items: [
      "પુત્રવધૂ અને પૌત્રવધૂ હવે પતિની બાજુમાં દેખાય છે, સંતાન તરીકે નહીં. · Daughters-in-law and granddaughters-in-law now show beside their husband, not as children.",
      "માતા કે પિતા યાદીમાં હોય તો તેઓ પરિવારના વડાની ઉપર દેખાય છે. · A listed mother or father now shows above the head of the family.",
      "નામનો સ્પેલિંગ સુધારવાથી વંશવૃક્ષના જોડાણ તૂટતા નથી. · Fixing a name's spelling no longer breaks links in the clan tree.",
      "સંબંધ છાપેલી યાદી પ્રમાણે રહે છે; બદલવા એડમિનને પૂછો. · Relations stay as in the printed book; ask an admin to change them.",
    ],
  },
  {
    date: "2026-12-16",
    title: "શોધ, વંશવૃક્ષ અને ‘હું શું કરી શકું’ · Search, clan tree and ‘What I can do’",
    why: "સભ્યોના સૂચન પરથી: બધું સહેલું શોધાય અને દરેક જાણે કે સમાજ માટે શું કરી શકાય. · From members' suggestions: so everything is easy to find, and everyone knows how they can help.",
    items: [
      "નવું ‘હું શું કરી શકું’ પાનું: નાની-મોટી દરેક રીત, કેવી રીતે અને કેમ. · New ‘What I can do’ page: every way to help, big or small, with how and why.",
      "શોધમાં બધા વ્યવસાય બટન અને ઉંમર, ગામ, વતન, બ્લડ ગ્રુપ જેવા ફિલ્ટર. · Search has buttons for every kind of work, and filters for age, place, native village, blood group and more.",
      "વંશવૃક્ષમાં ઝૂમ, અટકના બટન, અને કોઈ નામ દબાવી આખી શાખા જોવાની સુવિધા. · The clan tree has zoom, surname buttons, and opens any person's whole branch.",
      "‘આપણા એડમિન’ યાદી અને એડમિન બનવાની વિનંતી. · ‘Our admins’ list, and a way to ask to become an admin.",
      "પ્રોફાઇલમાં તમારો વ્યવસાય ઉમેરો. · Add your business on your own profile.",
      "શોધી શકાય તેવા પ્રશ્નો અને નિયમો. · Searchable FAQ.",
      "માર્ગદર્શન હવે ફક્ત વિદ્યાર્થીઓ માટે નહીં, કોઈ પણ વિષયમાં કોઈ પણ માટે. · Mentoring is now for anyone, on any topic, not only students.",
      "લગ્ન વિષયક ન દેખાય તો તેનું કારણ બતાવે છે; મેટ્રિમોની એડમિનના સાધનો એડમિન પેનલમાં. · Matrimony now says why it isn't open to you; matrimony admin tools moved to the Admin panel.",
    ],
  },
  {
    date: "2026-12-16",
    title: "વંશવૃક્ષ, માર્ગદર્શન અને લગ્ન વિષયક · Clan tree, mentoring and matrimony",
    why: "આપણા મૂળ સાચવવા, યુવાનોને માર્ગ બતાવવા અને પરિવારોને જોડવા. · To keep our roots, guide our young people, and bring families together.",
    items: [
      "દરેક સભ્ય માટે વંશવૃક્ષ, દરેક વ્યક્તિનો કાયમી #નંબર. · A clan tree for every member, with a permanent #number for each person.",
      "માર્ગદર્શન વિનંતી: માર્ગદર્શક વચન સાથે જવાબદારી લે છે. · Mentoring requests: the mentor accepts with a promise of responsibility.",
      "લગ્ન વિષયક: અપરણિત યુવક (23+), યુવતી (21+) અને તેમના માતા-પિતા માટે, ગોપનીયતા સાથે. · Matrimony: for unmarried men (23+), women (21+) and their parents, with privacy first.",
      "પ્રોફાઇલમાં દરેક વિગત બાજુમાં છુપાવવાનું બટન. · A hide button beside every detail on your profile.",
      "દરેક પાને ટૂંકો પરિચય અને ‘આ પાનું કેવી રીતે કામ કરે છે’. · Every page has a short intro and ‘How this page works’.",
    ],
  },
  {
    date: "2026-12-16",
    title: "નવું પ્રતીક અને એક ભાષા · New emblem, one language at a time",
    items: [
      "ઢાલ, તલવાર, સૂર્ય અને મુગટ સાથે નવું રાજપૂત પ્રતીક. · A new Rajput emblem with shield, swords, sun and crown.",
      "ગુજરાતી કે અંગ્રેજી, એક સમયે એક જ ભાષા. · Gujarati or English, one language at a time.",
      "મદદ, રક્તદાતા, સ્વયંસેવક, વડીલ સંભાળ, સમાચાર, કાર્યક્રમ, વ્યવસાય, નોકરી, શિષ્યવૃત્તિ, ગામ અને જન્મદિવસ. · Help, blood donors, volunteers, elder care, news, events, businesses, jobs, scholarships, villages and birthdays.",
    ],
  },
  {
    date: "2026-12-15",
    title: "રાજપૂત નાડોદા પરિવાર · Rajput Nadoda Parivar",
    why: "સદ્‌ભાવના, આનંદ અને એકબીજાને મદદ માટે આખા સમાજની એક ખાનગી નિર્દેશિકા. · One private directory for the whole community, for goodwill, happiness and helping each other.",
    items: [
      "છાપેલી પરિવાર પરિચય પુસ્તિકાના 67 પરિવાર અને 319 લોકો. · 67 families and 319 people from the printed family book.",
      "નકશો: ગુજરાત, ભારત અને દુનિયા. · Map: Gujarat, India and the world.",
      "પાસવર્ડથી લોગિન; દરેક નવું ખાતું એડમિન તપાસે છે. · Password login; an admin checks every new account.",
      "દરેક પરિવાર પોતાની વિગતો બદલી શકે. · Every family can update its own details.",
    ],
  },
];
