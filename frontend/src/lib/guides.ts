/** What each page is for, how to start, what an empty list means, and every feature with its purpose.
 *  Every line is written "ગુજરાતી · English"; only the chosen language shows. */
export type Guide = { why: string; start?: string; empty?: string; how: string[] };

export const GUIDES = {
  home: {
    why: "આપણા સમાજના બધા પરિવારો એક જગ્યાએ: કોણ ક્યાં રહે છે, શું કામ કરે છે અને કેવી રીતે એકબીજાને મદદ કરી શકીએ. · All our community's families in one place: who lives where, what they do, and how we can help each other.",
    start: "પહેલા તમારી પ્રોફાઇલ તપાસો અને ખૂટતી વિગતો ભરો. · Start by checking your own profile and filling in what is missing.",
    how: [
      "શોધ: નામ, ગામ, વ્યવસાય કે નંબરથી કોઈને પણ શોધો. · Search: find anyone by name, village, work or number.",
      "નકશો: પરિવારો ક્યાં રહે છે તે ગુજરાત, ભારત અને દુનિયામાં જુઓ. · Map: see where families live, in Gujarat, India and the world.",
      "વંશવૃક્ષ: કોણ કોના પરિવારમાંથી છે તે ઝાડ રૂપે જુઓ. · Clan tree: see who comes from which family, drawn as a tree.",
      "સમાજ: મદદ, રક્તદાતા, માર્ગદર્શન, સમાચાર, કાર્યક્રમ અને વધુ. · Community: help, blood donors, mentoring, news, events and more.",
      "ગોપનીયતા: તમે નક્કી કરો કે તમારી કઈ વિગત બીજાને દેખાય. · Privacy: you decide which of your details others can see.",
    ],
  },
  search: {
    why: "સમાજમાં કોઈને પણ ઝડપથી શોધવા માટે: ડૉક્ટર, CA, કોઈ ગામના લોકો કે કોઈ ખાસ નામ. · To find anyone in the community quickly: a doctor, a CA, people from a village or a particular name.",
    start: "નામ, વ્યવસાય (જેમ કે ડૉક્ટર) કે #નંબર લખીને શોધો. · Type a name, a profession (like doctor) or a #number to search.",
    empty: "કોઈ મળ્યું નથી. બીજી જોડણી કે અંગ્રેજીમાં પ્રયત્ન કરો. · No one found. Try another spelling, or English.",
    how: [
      "ગુજરાતી કે અંગ્રેજી બંનેમાં લખો. મળતી જોડણી (Hemant, Himant, હેમંત) ‘મળતી જોડણી’ નીચે દેખાય છે. · Type in Gujarati or English. Similar spellings (Hemant, Himant, Haimant) show under ‘Likely matches’.",
      "બે વસ્તુ સાથે લખી શકાય, જેમ કે ‘ડૉક્ટર રાજકોટ’. દરેક ફિલ્ટરમાં પણ લખીને શોધી શકાય. · Combine words, like ‘doctor rajkot’. You can type inside every filter too.",
      "દરેક વ્યક્તિનો એક નંબર છે (#12). એ નંબરથી સીધું શોધી શકાય. · Every person has a number (#12). Search by it to jump straight there.",
      "પહેલા પરિવારો, પછી લોકો દેખાય છે. · Families show first, then people.",
      "છુપાવેલી વિગતો (ફોન, સરનામું) શોધમાં પણ દેખાતી નથી. · Details people hid (phone, address) stay hidden in search too.",
    ],
  },
  map: {
    why: "આપણા પરિવારો ક્યાં ક્યાં વસે છે તે જોવા, જેથી નજીકના લોકો એકબીજાને મળી અને મદદ કરી શકે. · To see where our families live, so people nearby can meet and help each other.",
    start: "ગુજરાતથી શરૂ કરો, પછી ભારત અને દુનિયા જુઓ. કોઈ જગ્યા પર ક્લિક કરો. · Start with Gujarat, then India and the world. Click a place.",
    how: [
      "દરેક ટપકું એક જગ્યા છે; અંદરનો આંકડો ત્યાંના પરિવારો બતાવે છે. · Each dot is a place; the number shows how many families live there.",
      "ટપકા પર ક્લિક કરવાથી ત્યાંના પરિવારો અને લોકો દેખાય છે. · Click a dot to see the families and people there.",
      "નકશો પરિવારને તેના શહેર કે ગામ પર બતાવે છે; ઘરની ચોક્કસ જગ્યા ફક્ત પરિવાર સરનામું બતાવવાનું પસંદ કરે ત્યારે જ. · The map shows each family at its town or village; the exact house only if the family chooses to show its address.",
    ],
  },
  tree: {
    why: "વંશવૃક્ષ બતાવે છે કે આપણે બધા કેવી રીતે જોડાયેલા છીએ: કોણ કોના દીકરા-દીકરી છે અને કયો પરિવાર કઈ શાખામાંથી આવ્યો. · The clan tree shows how we are all connected: who is whose son or daughter, and which family branched from which.",
    start: "તમારી અટક અને ગામ ખોલો, અને તમારો પરિવાર શોધો. કંઈ ખોટું લાગે તો ‘ફેરફાર સૂચવો’ દબાવો. · Open your surname and village and find your family. If something looks wrong, press ‘Suggest a change’.",
    empty: "આ અટકમાં હજુ કોઈ પરિવાર નથી. · No families under this surname yet.",
    how: [
      "દરેક ખાનું એક વ્યક્તિ છે, નીચે તેમના સંતાન. · Each box is a person, with their children below.",
      "નામ દબાવો તો તેમની આખી શાખા ખૂલે: પત્ની, સંતાન અને આગળની પેઢીઓ. · Press a name to open their whole branch: wife, children and the generations after.",
      "ઉપરના − / + બટનથી ઝાડ નાનું-મોટું કરો; બાજુમાં સરકાવીને ફરો. · Use the − / + buttons to zoom out or in; scroll sideways to move around.",
      "અટક બટનથી કુળ પસંદ કરો (વાઢેર, ખેર...). નવા સભ્યો જોડાય તેમ ઝાડ અને બટન આપોઆપ બદલાય છે. · Pick a clan with the surname buttons (Vadher, Kher...). The tree and buttons update by themselves as new members join.",
      "#નંબર દરેક વ્યક્તિનો કાયમી નંબર છે; એડમિન તેનાથી ઝડપથી ઉમેરો કે સુધારો કરી શકે. · The #number is each person's permanent number; admins use it to add or fix things quickly.",
      "‘સંભવિત’ શાખા નામ પરથી ધારેલી છે; એડમિન ખાતરી કરે પછી ‘ચકાસેલું’ બને છે. · A ‘likely’ branch is guessed from names; it becomes ‘checked’ once an admin confirms it.",
      "સભ્યો ફેરફાર માગી શકે; એડમિન મંજૂર કરે પછી ઝાડ બદલાય છે. · Members can ask for a change; the tree changes once an admin approves.",
      "સફેદ ખાનું પુરુષ, ગુલાબી ખાનું સ્ત્રી. રંગ ભૂલ બતાવતો નથી. · White boxes are men and pink boxes are women. The colour doesn't mean a mistake.",
      "ટપકાંવાળું ખાનું: એ લોકો ઉપરના પરિવારથી બીજા ગામ કે શહેરમાં રહે છે; નામ ઉપર લખેલું છે. · A dotted box: these people live in another place than the family above; its name is on the box.",
      "એડમિન કોઈ પણ વ્યક્તિને ખેંચીને (ફોન પર ⠿ પકડીને) બીજા પર મૂકી શકે: સંતાન, ભાઈ-બહેન કે પતિ-પત્ની તરીકે. ⋯ દબાવવાથી પણ એ જ થાય. · Admins can drag anyone (on a phone, by ⠿) onto someone else: as their child, brother or sister, or wife or husband. Pressing ⋯ does the same.",
      "યાદીમાં ન હોય તેવા વડવાનું નામ ઉમેરીને ભાઈઓના પરિવાર જોડી શકાય. · A forefather who is in no list can be added, to join the families of brothers.",
      "દરેક ફેરફાર ‘ઇતિહાસ’માં રહે છે અને પાછો લઈ શકાય છે. · Every change is kept in ‘History’ and can be undone.",
      "‘કોષ્ટક’ એ જ વૃક્ષ હરોળમાં બતાવે છે; ત્યાં કરેલો ફેરફાર વૃક્ષમાં પણ દેખાય છે. · ‘Table’ shows the same tree as rows; a change made there shows in the tree too.",
    ],
  },
  community: {
    why: "આ વિભાગ સમાજમાં એકબીજાને મદદ કરવા માટે છે: મુશ્કેલીમાં સાથ, માર્ગદર્શન, વડીલોની સંભાળ અને સારા સમાચાર વહેંચવા. · This section is for helping each other: support in hard times, guidance on any topic, care for elders and sharing good news.",
    start: "તમે શું આપી શકો તે પસંદ કરો: રક્તદાન, સ્વયંસેવા કે માર્ગદર્શન. · Pick one thing you can give: blood, time as a volunteer, or guidance.",
    how: [
      "મદદ: સારા કામ માટે મદદની વિનંતી; બે એડમિન તપાસે પછી જ દેખાય છે. · Help: requests for good causes; shown only after two admins check them.",
      "રક્તદાતા, સ્વયંસેવક, માર્ગદર્શક: જે લોકો મદદ માટે તૈયાર છે તેમની યાદી. · Blood donors, volunteers, mentors: lists of people ready to help.",
      "વડીલ સંભાળ: ફોન કે મુલાકાત ઇચ્છતા વડીલો, ફક્ત ચકાસાયેલા સ્વયંસેવકો જુએ છે. · Elder care: elders who would like a call or visit, seen only by checked volunteers.",
      "સમાચાર, કાર્યક્રમ, વ્યવસાય, નોકરી, શિષ્યવૃત્તિ: એડમિન તપાસે પછી બધાને દેખાય. · News, events, businesses, jobs, scholarships: shown to all after an admin checks.",
      "બધું ફક્ત સભ્યો માટે છે; બહારના કોઈ જોઈ શકતા નથી. · Everything is for members only; nobody outside can see it.",
    ],
  },
  help: {
    why: "કોઈ પરિવારને બીમારી, ભણતર કે મુશ્કેલીમાં મદદ જોઈએ ત્યારે સમાજ સાથે ઊભો રહે, પારદર્શક રીતે. · When a family needs help with illness, studies or hardship, the community stands with them, openly.",
    start: "મદદ જોઈએ છે? ‘મદદ માગો’ દબાવો. મદદ કરવી છે? નીચેની વિનંતી ખોલો. · Need help? Press ‘Ask for help’. Want to help? Open a request below.",
    empty: "હાલ કોઈ ખુલ્લી વિનંતી નથી. એ સારા સમાચાર છે! · No open requests right now. That's good news!",
    how: [
      "દરેક વિનંતી બે એડમિન તપાસે પછી જ સભ્યોને દેખાય છે. · Each request is shown to members only after two admins check it.",
      "પૈસા કેવી રીતે આપવા તે એડમિન જણાવશે; સાઇટ હાલ કોઈ UPI બતાવતી નથી. · Admins will tell you how to give; the site shows no UPI details for now.",
      "મળેલી મદદ અને ખર્ચ બધા જોઈ શકે તે માટે નોંધાય છે. · Help received and how it was spent are recorded for everyone to see.",
    ],
  },
  birthdays: {
    why: "જન્મદિવસ અને લગ્નતિથિ યાદ રાખી શુભેચ્છા આપવાથી સંબંધો મજબૂત થાય છે. · Remembering birthdays and anniversaries keeps our bonds strong.",
    start: "તમારી પૂરી જન્મતારીખ પ્રોફાઇલમાં ઉમેરો, જેથી બીજા તમને શુભેચ્છા આપી શકે. · Add your full date of birth to your profile so others can wish you.",
    empty: "આજે કોઈનો જન્મદિવસ નોંધાયેલો નથી. પૂરી જન્મતારીખ ઉમેરશો તો અહીં દેખાશે. · No birthdays recorded for today. Add full birth dates and they'll show here.",
    how: [
      "ફક્ત જેમની પૂરી જન્મતારીખ ઉમેરાઈ છે તે જ દેખાય છે. · Only people whose full birth date has been added appear.",
      "જન્મતારીખ છુપાવી હોય તો અહીં પણ દેખાતી નથી. · If someone hid their birth date, they don't appear here.",
      "WhatsApp બટનથી સીધી શુભેચ્છા મોકલો. · Use the WhatsApp button to send wishes directly.",
    ],
  },
  blood: {
    why: "તાત્કાલિક લોહી જોઈએ ત્યારે આપણા જ સમાજમાંથી દાતા મળી રહે. · So that in an emergency, a blood donor can be found within our own community.",
    start: "તમે રક્તદાન કરી શકો? ‘રક્તદાતા બનો’ દબાવી તમારું બ્લડ ગ્રુપ ઉમેરો. · Can you give blood? Press ‘Offer to donate’ and add your blood group.",
    empty: "હજુ કોઈ રક્તદાતા નથી. પહેલા દાતા બની બીજાને પ્રેરણા આપો! · No donors yet. Be the first and inspire others!",
    how: [
      "બ્લડ ગ્રુપ અને શહેરથી શોધો, પછી સીધો ફોન કે WhatsApp કરો. · Search by blood group and city, then call or WhatsApp directly.",
      "તમે ગમે ત્યારે ‘બંધ’ કરી શકો; બંધ હોય ત્યારે બીજાને દેખાતું નથી. · You can pause any time; while paused, others don't see you.",
      "છેલ્લે ક્યારે રક્તદાન કર્યું તે નોંધો, જેથી લોકો યોગ્ય સમયે જ ફોન કરે. · Note when you last gave blood so people call at the right time.",
    ],
  },
  volunteer: {
    why: "કટોકટીમાં તરત મદદ કરી શકે તેવા લોકો: હોસ્પિટલ, વાહન, કાગળકામ કે વડીલોની મુલાકાત. · People ready to help at once in an emergency: hospital, transport, paperwork or visiting elders.",
    start: "થોડો સમય આપી શકો? ‘સ્વયંસેવક બનો’ દબાવો; એડમિન તમને ફોન કરશે. · Can you give some time? Press ‘Volunteer’; an admin will call you.",
    empty: "હજુ કોઈ સ્વયંસેવક નથી. પહેલા બનો! · No volunteers yet. Be the first!",
    how: [
      "બધા એડમિન આપોઆપ સ્વયંસેવક છે. · All admins are volunteers automatically.",
      "નવા સ્વયંસેવકને એડમિન ફોન કરી મંજૂરી આપે છે; પછી તેઓ વડીલ સંભાળ યાદી જોઈ શકે છે. · An admin calls and approves each new volunteer; then they can see the elder care list.",
      "આવડત અને શહેરથી શોધો. · Search by skill and city.",
    ],
  },
  mentor: {
    why: "કોઈને પણ, કોઈ પણ વિષયમાં સાચું માર્ગદર્શન મળે: ભણતર, કારકિર્દી, ધંધો, ખેતી, કાયદો, આરોગ્ય. આપણા જ અનુભવી લોકો મદદ કરે. · So anyone gets the right guidance on any topic: studies, careers, business, farming, legal matters, health, from our own experienced people.",
    start: "તમે માર્ગદર્શન આપી શકો? ‘માર્ગદર્શક બનો’ દબાવો. સલાહ જોઈએ છે? ‘માર્ગદર્શન માગો’ ખોલો. · Can you guide? Press ‘Offer to mentor’. Need advice? Open ‘Ask for a mentor’.",
    empty: "હજુ કોઈ માર્ગદર્શક નથી. તમારો અનુભવ કોઈનું જીવન બદલી શકે! · No mentors yet. Your experience could change someone's life!",
    how: [
      "માર્ગદર્શકો પોતાના વિષયો સાથે અહીં દેખાય છે. · Mentors are listed here with their subjects.",
      "કોઈ પણ સભ્ય કોઈ પણ વ્યક્તિને માર્ગદર્શન માટે વિનંતી મોકલી શકે. · Any member can send a mentoring request to anyone.",
      "માર્ગદર્શક સ્વીકારે ત્યારે જવાબદારી લે છે, અને બંનેને એકબીજાનો નંબર દેખાય છે. · When the mentor accepts, they take responsibility, and both see each other's number.",
    ],
  },
  elder: {
    why: "એકલા રહેતા કે બીમાર વડીલોને નિયમિત ફોન કે મુલાકાત મળે, જેથી કોઈ એકલું ન પડે. · So elders who live alone or are unwell get a regular call or visit, and nobody is left alone.",
    start: "તમારા ઘરના વડીલને ફોન કે મુલાકાત જોઈએ? ‘વડીલ ઉમેરો’ દબાવો. · Would an elder in your family like calls or visits? Press ‘Add an elder’.",
    empty: "હજુ કોઈ વડીલ નોંધાયેલા નથી. · No elders listed yet.",
    how: [
      "ફક્ત ચકાસાયેલા સ્વયંસેવકો અને એડમિન આ યાદી જુએ છે. · Only checked volunteers and admins see this list.",
      "દરેક મુલાકાત કે ફોન નોંધાય છે, જેથી પરિવાર જાણી શકે. · Every call or visit is noted, so the family knows.",
    ],
  },
  news: {
    why: "આપણા પરિવારોના સુખ-દુઃખના સમાચાર: બેસણું, લગ્ન, જન્મ અને સિદ્ધિઓ. · News from our families, joyful and sad: condolences, weddings, births and achievements.",
    start: "કોઈ સમાચાર છે? ‘સમાચાર મૂકો’ દબાવો; એડમિન તપાસી બધાને બતાવશે. · Have news? Press ‘Post news’; an admin checks it and shares it with all.",
    empty: "હજુ કોઈ સમાચાર નથી. પહેલા સમાચાર તમે મૂકો! · No news yet. Post the first!",
    how: ["દરેક સમાચાર એડમિન તપાસે પછી દેખાય છે. · Each post shows after an admin checks it.", "મૂકનાર કે એડમિન ગમે ત્યારે કાઢી શકે. · The poster or an admin can take it down any time."],
  },
  event: {
    why: "સમાજની સભા, તહેવાર અને રમતગમતની જાણ બધાને એક જગ્યાએ. · Samaj meetings, festivals and sports days, announced to all in one place.",
    start: "કાર્યક્રમ ગોઠવો છો? ‘કાર્યક્રમ ઉમેરો’ દબાવો. આવવાના હો તો ‘હા’ દબાવો. · Organising one? Press ‘Add an event’. Coming? Press ‘Yes’.",
    empty: "હાલ કોઈ કાર્યક્રમ નથી. આવતી સભા કે તહેવાર ઉમેરો! · No events right now. Add the next meeting or festival!",
    how: ["આવનારા કાર્યક્રમ પહેલા, જૂના પછી. · Upcoming events first, past ones after.", "કેટલા લોકો આવે છે તે ગોઠવનારને દેખાય છે. · Organisers see how many people are coming."],
  },
  business: {
    why: "આપણા પરિવારોના વ્યવસાય: પોતાના લોકો પાસેથી ખરીદી કરી એકબીજાને આગળ વધારીએ. · Businesses run by our families: buy from our own and help each other grow.",
    start: "તમારો વ્યવસાય છે? ‘વ્યવસાય ઉમેરો’ દબાવો. · Run a business? Press ‘List a business’.",
    empty: "હજુ કોઈ વ્યવસાય નથી. તમારો વ્યવસાય પહેલો ઉમેરો! · No businesses yet. List yours first!",
    how: [
      "નામ, વસ્તુ, કામ કે શહેરથી શોધો, ગુજરાતી કે અંગ્રેજીમાં. · Search by name, product, work or city, in Gujarati or English.",
      "અત્યારે ખુલ્લું, ઘરે ડિલિવરી, ભરતી કે સમાજ માટે ખાસ ભાવ પ્રમાણે ફિલ્ટર કરો. · Filter by open now, home delivery, hiring or a community discount.",
      "તમારો વ્યવસાય બદલો ત્યારે એડમિન તપાસે ત્યાં સુધી જૂની વિગત દેખાય છે. · When you change your listing, the earlier version shows until an admin checks it.",
      "થોડા સમય માટે બંધ હોય તો ‘બંધ કરો’ દબાવો; ફરી ચાલુ કરવા મંજૂરી જરૂરી નથી. · Closed for a while? Press Pause; showing it again needs no approval.",
      "કામ સારું લાગે તો ભલામણ કરો. તમારું નામ દેખાય છે, અને ખરાબ ટિપ્પણીની જગ્યા નથી. · Recommend good work. Your name shows, and there is no place for negative comments.",
      "એડમિન છાપેલી યાદીમાંથી વ્યવસાય ઉમેરી શકે, પરિવારને પૂછ્યા પછી. · Admins can add businesses from the printed list, after asking the family."],
  },
  job: {
    why: "નોકરી શોધતા યુવાનો અને વિદ્યાર્થીઓ માટે સમાજના લોકોની જાણમાં આવેલી નોકરીઓ. · Openings our members know of, for young people and students looking for work.",
    start: "તમારી કંપનીમાં જગ્યા છે? ‘નોકરી મૂકો’ દબાવો. · Is there an opening where you work? Press ‘Post an opening’.",
    empty: "હાલ કોઈ નોકરી નથી. તમારી જાણમાં હોય તો મૂકો! · No openings right now. Post one you know of!",
    how: ["મૂકનાર મારફતે અરજી કરો. · Apply through the person who posted it."],
  },
  scholarship: {
    why: "વિદ્યાર્થીઓને ભણતરમાં પૈસાની તકલીફ ન પડે તે માટે શિષ્યવૃત્તિ અને ફી સહાયની માહિતી. · Scholarships and fee help, so money never stops a student from studying.",
    start: "કોઈ શિષ્યવૃત્તિની જાણ છે? ‘શિષ્યવૃત્તિ ઉમેરો’ દબાવો. · Know of a scholarship? Press ‘Add a scholarship’.",
    empty: "હજુ કોઈ શિષ્યવૃત્તિ નથી. જાણમાં હોય તે ઉમેરો! · No scholarships yet. Add one you know of!",
    how: ["છેલ્લી તારીખ જોઈ સમયસર અરજી કરો. · Check the deadline and apply in time."],
  },
  villages: {
    why: "દરેક વતન ગામ: તેના પરિવારો, મંદિર અને ઇતિહાસ, જેથી નવી પેઢી મૂળ જાણે. · Each native village: its families, temple and history, so the next generation knows its roots.",
    start: "તમારું ગામ ખોલો અને તેનો ઇતિહાસ કે મંદિરની વિગત એડમિનને મોકલો. · Open your village and send its history or temple details to an admin.",
    empty: "હજુ કોઈ ગામ નથી. · No villages yet.",
    how: ["ગામ પર ક્લિક કરવાથી ત્યાંના પરિવારો દેખાય છે. · Click a village to see its families.", "એડમિન ગામનો ઇતિહાસ અને મંદિરની વિગત ઉમેરી શકે. · Admins can add the village's history and temple."],
  },
  mentoring: {
    why: "કોઈ પણ સભ્ય, કોઈ પણ વિષયમાં, અનુભવી વ્યક્તિને સીધી વિનંતી મોકલી શકે. તેઓ સ્વીકારે ત્યારે જવાબદારી લે છે. · Any member can ask an experienced person for guidance on any topic. When they accept, they take responsibility for it.",
    start: "‘માર્ગદર્શન માગો’ દબાવો, વ્યક્તિ શોધો અને શું મદદ જોઈએ તે લખો. · Press ‘Ask for a mentor’, find the person and write what you need.",
    empty: "હજુ કોઈ માર્ગદર્શન વિનંતી નથી. કોઈ મોટાને પૂછતાં ખચકાશો નહીં! · No mentoring requests yet. Don't hesitate to ask an elder!",
    how: [
      "પૂછનાર કે તેનો પરિવાર વિનંતી મોકલે; ફક્ત જેને પૂછ્યું હોય તે જવાબ આપી શકે. · The person asking, or their family, sends the request; only the person asked can answer.",
      "સ્વીકારતી વખતે માર્ગદર્શક વચન આપે: કાળજી, આદર અને ગોપનીયતા. · On accepting, the mentor makes a promise: care, respect and privacy.",
      "સ્વીકાર્યા પછી બંનેને એકબીજાનો નંબર દેખાય છે. · After acceptance both see each other's number.",
      "દરેક વાતચીતની ટૂંકી નોંધ રાખો; પૂરું થાય ત્યારે નોંધ સાથે બંધ કરો. · Keep a short note of each talk; close it with a note when done.",
      "એડમિન બધી ચાલુ જોડી જોઈ શકે, જેથી કોઈ મદદ વગર ન રહે. · Admins see every open pair, so nobody is left without help.",
    ],
  },
  matrimony: {
    why: "આપણા જ સમાજમાં યોગ્ય જીવનસાથી શોધવા માટે, ગોપનીયતા અને આદર સાથે. · To find a suitable life partner within our community, with privacy and respect.",
    start: "પહેલા બાયોડેટા ભરો. એડમિન તપાસે પછી તમે બીજા પ્રોફાઇલ જોઈ શકશો. · First fill in the bio data. Once an admin checks it, you can see other profiles.",
    empty: "હજુ કોઈ પ્રોફાઇલ નથી. · No profiles yet.",
    how: [
      "ફક્ત અપરણિત યુવક (23+) કે યુવતી (21+) અને તેમના માતા-પિતા આ વિભાગ જોઈ શકે છે. · Only an unmarried man (23+) or woman (21+) and their parents can see this section.",
      "બાયોડેટા ફરજિયાત છે અને મેટ્રિમોની એડમિન તપાસે પછી જ દેખાય છે. · The bio data is required and shows only after a matrimony admin checks it.",
      "પહેલા ફક્ત પ્રથમ નામ, ઉંમર, ભણતર, કામ અને શહેર દેખાય છે; અટક, ફોટો કે નંબર નહીં. · At first only first name, age, education, work and city show; no surname, photo or number.",
      "બંને પક્ષ રસ સ્વીકારે પછી જ નંબર દેખાય છે. · The number shows only after both sides accept an interest.",
      "આપણો સમાજ નાનો છે, તેથી નામ, ઉંમર અને ગામ પરથી કોઈ ઓળખી પણ શકે. કૃપા કરી આદરથી જુઓ અને વાત બહાર ન કરો. · Our community is small, so someone may still guess who it is from first name, age and village. Please browse with respect and keep it private.",
      "એક જ ગોત્ર કે કુટુંબ હોય તો ચેતવણી દેખાય છે. · A warning shows if both are of the same gotra or family line.",
      "કોણે તમારો પ્રોફાઇલ જોયો તે તમે જોઈ શકો; એક ક્લિકે છુપાવો કે કાઢી નાખો. · You can see who viewed your profile; hide or delete it with one tap.",
    ],
  },
  do: {
    why: "સમાજ માટે શું કરી શકાય તેની બધી રીતો એક જગ્યાએ: નાની બાબતોથી મોટી જવાબદારી સુધી. · Every way to help the community in one place, from small things to bigger responsibilities.",
    start: "ઝડપી કામથી શરૂ કરો: પ્રોફાઇલ પૂરી કરો. · Start with a quick one: complete your profile.",
    how: [
      "કંઈ પણ ફરજિયાત નથી; જે ગમે તે પસંદ કરો. · Nothing is required; pick what you like.",
      "દરેક કાર્ડમાં કેમ, કેવી રીતે અને જવાબદારી લખેલી છે. · Each card says why, how, and any responsibility.",
      "નવી સુવિધા ઉમેરાય ત્યારે આ પાનું પણ આપોઆપ વધે છે. · When a new feature is added, it appears here too.",
    ],
  },
  admin: {
    why: "એડમિન સભ્યોને મંજૂરી આપે, માહિતી સાચી રાખે અને સમાજની સેવાઓ પર નજર રાખે. · Admins approve members, keep the information right and look after the community services.",
    start: "‘વિનંતીઓ’ ટેબથી શરૂ કરો: નવા સભ્યો અને રાહ જોતી પોસ્ટ. · Start with the ‘Requests’ tab: new members and posts waiting for a check.",
    how: [
      "વિનંતીઓ: નવા સભ્યો, પોસ્ટ, સ્વયંસેવક અને વંશવૃક્ષ ફેરફાર. · Requests: new members, posts, volunteers and clan tree changes.",
      "સભ્યો: ભૂમિકા બદલો, લોગિનને વ્યક્તિ સાથે જોડો. · Members: change roles and link a login to a person.",
      "આમંત્રણ: એક વખત વાપરી શકાય તેવી લિંક મોકલો. · Invite: send a one-time link.",
      "પ્રવૃત્તિ: કોણે શું બદલ્યું તે જુઓ. · Activity: see who changed what.",
    ],
  },
} satisfies Record<string, Guide>;

export type GuideKey = keyof typeof GUIDES;
