"""Occupations: one list used for the search by work, the occupation picker and the business categories.

How a person gets an occupation:
  1. the occupations they (or their family) picked on the edit form. These are final;
  2. otherwise, words in their own work line are matched. Only whole words count, so "સીએનસી" (CNC) is never read
     as "સીએ" (CA). A word ending in * also matches longer words that begin with it;
  3. a degree (MBBS, LL.B. …) counts separately, as "studied for it".

To fix a wrong grouping, add the word to the right entry, or to `skip` of the wrong one, and add a test.
"""
from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

GROUPS = [
    ("farm", "ખેતી અને પશુપાલન", "Farming and animals"),
    ("drilling", "બોરવેલ અને મશીનરી", "Borewell and heavy machines"),
    ("build", "બાંધકામ અને મિલકત", "Construction and property"),
    ("factory", "કારખાનાં અને ઉત્પાદન", "Factories and manufacturing"),
    ("shop", "દુકાન અને વેપાર", "Shops and trade"),
    ("transport", "વાહન અને ટ્રાન્સપોર્ટ", "Vehicles and transport"),
    ("electric", "ઈલેક્ટ્રિક અને રિપેરિંગ", "Electrical and repairs"),
    ("it", "કોમ્પ્યુટર અને ડિઝાઇન", "Computers and design"),
    ("health", "આરોગ્ય", "Health"),
    ("finance", "હિસાબ, કાયદો અને નાણાં", "Accounts, law and finance"),
    ("education", "શિક્ષણ", "Education"),
    ("public", "સરકારી અને જાહેર સેવા", "Government and public service"),
    ("food", "હોટલ, ખાણીપીણી અને પ્રસંગ", "Hotels, food and events"),
    ("personal", "ઘર અને અંગત સેવા", "Home and personal services"),
    ("job", "નોકરી અને અન્ય", "Jobs and other work"),
]

# code, group, Gujarati, English, words in a work line, {edu: degrees, skip: phrases that mean something else,
# types: occupation_type values, names: other words people type for it, strict: never guessed from a long business description}
_LIST: list[tuple] = [
    # farm
    ("farming", "farm", "ખેતી", "Farming", "farming|farmer|agriculture|ખેતી|ખેત|ખેતીકામ|ખેડૂત", {"types": ["farming"]}),
    ("dairy", "farm", "ડેરી અને દૂધ", "Dairy and milk", "dairy|milk|ડેરી|ડેરીફાર્મ|દૂધ|દૂધવાટીકા|મિલ્ક", {}),
    ("cattle_feed", "farm", "પશુઆહાર", "Cattle feed", "cattle feed|પશુઆહાર|પશુ આહાર|ખોળ|કપાસીયા ખોળ", {}),
    ("agro", "farm", "એગ્રો, બિયારણ અને ખાતર", "Agro, seeds and fertiliser", "agro|seeds|fertilizer|fertiliser|pesticide|એગ્રો|બિયારણ|ખાતર|જંતુનાશક", {}),
    ("tractor", "farm", "ટ્રેક્ટર", "Tractor work", "tractor*|ટ્રેક્ટર*", {}),
    ("thresher", "farm", "થ્રેસર", "Thresher", "thresher|harvester|થ્રેસર|થ્રેશર|હાર્વેસ્ટર", {}),
    ("commission_agent", "farm", "કમિશન એજન્ટ (જણસી)", "Commission agent (crops)", "commission agent|market yard|કમિશન એજન્ટ|જણસી|માર્કેટ યાર્ડ", {}),
    # drilling
    ("borewell", "drilling", "બોરવેલ અને ડ્રિલિંગ", "Borewell and drilling",
     "borewell|bore well|boring|drilling|tubewell|tube well|બોરવેલ*|બોર|બોરિંગ*|ટ્યુબવેલ|ડ્રિલિંગ|ડ્રીલિગ|ડ્રાયલીંગ|દ્રાયલસ", {}),
    ("piling", "drilling", "પાઈલિંગ અને ફાઉન્ડેશન", "Piling and foundation", "piling|pile foundation|પાઈલિંગ|પાયલિંગ|ફાઉન્ડેશન", {}),
    ("earthmover", "drilling", "અર્થમૂવર્સ / જે.સી.બી.", "Earthmovers / JCB", "earthmover*|earth mover*|jcb|excavator|hitachi|poclain|અર્થમૂવ*|અર્થમુર્વ*|જે.સી.બી.|જેસીબી|હિટાચી", {}),
    ("crane", "drilling", "ક્રેઈન સર્વિસ", "Crane service", "crane|ક્રેઈન|ક્રેન", {}),
    ("compressor", "drilling", "એર કમ્પ્રેસર", "Air compressor",
     "compressor|air compressor|કમ્પ્રેસર|કમ્પ્રેશર|કોમ્પ્રેસર|એરકમ્પ્રેસર|એરકમ્પ્રેશર|એરકંપ્રશન|એરકોમ્પ્રેસર|કમ્પ્રેશન|કિમપ્રેશન", {}),
    ("pump", "drilling", "પંપ અને સબમર્સિબલ", "Pumps and submersibles", "pump|pumps|submersible|પંપ|પંપ્સ|સબમર્સિબલ|સબમર્શિબલ", {"skip": "petrol pump|પેટ્રોલ પંપ"}),
    ("machinery", "drilling", "મશીનરી અને ટૂલ્સ", "Machinery and tools", "machinery|tools|મશીનરી|ટૂલ્સ", {}),
    ("water_supply", "drilling", "પાણી પુરવઠો", "Water supply", "water supply|water tanker|ro water|વોટર સપ્લાય|વોટરસપ્લાય|વોટરસપ્લાઈ|પાણી પુરવઠો", {}),
    # build
    ("contractor", "build", "કોન્ટ્રાક્ટર અને બાંધકામ", "Contractor and construction",
     "contractor*|construction*|builder|builders|infra|infrastructure|કોન્ટ્રાક્ટર*|કન્સ્ટ્રક્શન|કન્ટ્રકશન|બાંધકામ|બિલ્ડર|બિલ્ડર્સ|ઈન્ફ્રા|સેન્ટીંગ", {}),
    ("civil", "build", "સિવિલ એન્જિનિયર", "Civil engineer", "civil engineer|સિવિલ એન્જીનીયર|સિવિલ એન્જિનિયર|સિવિલ એન્જી", {"edu": "be civil*|becivil*|dip civil|dipl ce|civil engineer*|btech civil", "strict": True}),
    ("architect", "build", "આર્કિટેક્ટ", "Architect", "architect|આર્કિટેક્ટ", {"edu": "barch", "strict": True}),
    ("mason", "build", "કડિયાકામ", "Mason", "mason|masonry|કડિયા|કડિયાકામ|ખીલાસળી|ચણતર", {}),
    ("carpenter", "build", "સુથારીકામ", "Carpenter", "carpenter|carpentry|સુથાર|સુથારી|સુથારીકામ", {}),
    ("plumber", "build", "પ્લમ્બિંગ", "Plumber", "plumber|plumbing|પ્લમ્બર|પ્લમ્બિંગ|પમ્બલિંગ", {}),
    ("painter", "build", "કલરકામ", "Painting", "painter|house painting|કલરકામ|પેઇન્ટર|પેન્ટર", {}),
    ("tiles", "build", "ટાઇલ્સ અને માર્બલ", "Tiles and marble", "tiles|marble|granite|ટાઇલ્સ|માર્બલ|ગ્રેનાઈટ", {}),
    ("interior", "build", "ઇન્ટિરિયર", "Interior work", "interior|interiors|interior design*|ઇન્ટિરિયર", {}),
    ("building_material", "build", "બિલ્ડિંગ મટિરિયલ", "Building materials", "building material*|cement|bricks|sand supplier|બિલ્ડીંગ મટિરિયલ|સિમેન્ટ|ઈંટ|રેતી|કપચી", {}),
    ("property", "build", "જમીન-મકાન લે-વેચ", "Land and property", "real estate|property|land developer*|જમીન|જમીન લે વેચ|લેન્ડ ડેવલોપર્સ|રિયલ એસ્ટેટ|પ્રોપર્ટી", {}),
    # factory
    ("engineering_works", "factory", "એન્જિનિયરિંગ વર્કસ / વર્કશોપ", "Engineering works / workshop",
     "engineering|engineering works|workshop|fabrication|lathe|એન્જિનિયરીંગ|એન્જીનીયરગ|એન્જી|વર્કશોપ|ફેબ્રિકેશન|લેથ",
     {"skip": "software engineering|સોફ્ટવેર એન્જી|સિવિલ એન્જી"}),
    ("cnc", "factory", "સી.એન.સી. / વી.એમ.સી. મશીન", "CNC / VMC machines", "cnc*|vmc|સી.એન.સી.|સીએનસી|વી.એમ.સી.|વીએમસી", {}),
    ("welding", "factory", "વેલ્ડિંગ", "Welding", "welding|welder|વેલ્ડિંગ|વેલ્ડર|વેલ્ડગ", {}),
    ("factory_owner", "factory", "કારખાનું / ઇન્ડસ્ટ્રીઝ", "Factory / industries",
     "factory owner|industries|industry|manufactur*|ઈન્ડસ્ટ્રીઝ|ઇન્ડસ્ટ્રી|ઈન્ડ|કારખાનું|કારખાનુ|મેન્યુફેક્ચર*|મેન્યુફેકચર*|મેન્યુ|ઉત્પાદન", {}),
    ("wire", "factory", "વાયર પ્રોડક્ટ", "Wire products", "wire product*|વાયર પ્રોડક્ટ*", {}),
    ("oil_mill", "factory", "ઓઈલ મિલ", "Oil mill", "oil mill|ઓઈલ મિલ|ઓઈલમીલ|ઓઈલ મીલી|તેલ મીલ", {}),
    ("imitation", "factory", "ઈમિટેશન જ્વેલરી", "Imitation jewellery", "imitation*|ઈમિટેશન", {}),
    ("coating", "factory", "કોટિંગ, પ્લાસ્ટિક અને પેકેજિંગ", "Coating, plastic and packaging", "coating|powder coating|plastic|packaging|કોટિંગ|પ્લાસ્ટિક|પેકેજિંગ|પેકિંગ", {}),
    ("chemical", "factory", "કેમિકલ્સ", "Chemicals", "chemical|chemicals|કેમિકલ|કેમીકલ્સ|બી કેમીકલ્સ", {}),
    ("food_products", "factory", "ફૂડ પ્રોડક્ટ", "Food products", "foods|food products|namkeen|ફૂડ પ્રોડક્ટ|ફૂડ્સ|નમકીન|ફરસાણ|મિલ્ક પ્રોડક્ટ", {}),
    ("diamond", "factory", "હીરા ઉદ્યોગ", "Diamond work", "diamond|diamonds|હીરા|હીરાકામ|રત્નકલાકાર|ડાયમંડ", {}),
    ("textile", "factory", "કાપડ અને ટેક્સટાઇલ", "Textiles", "textile|textiles|embroidery|ટેક્સટાઇલ|એમ્બ્રોઇડરી|કાપડ|લૂમ્સ", {}),
    ("agarbatti", "factory", "અગરબત્તી અને ગૃહઉદ્યોગ", "Agarbatti and home industry", "agarbatti|incense|અગરબતી|અગરબત્તી|ગૃહઉદ્યોગ|ગૃહ ઉદ્યોગ", {}),
    # shop
    ("business", "shop", "વ્યવસાય / વેપાર", "Business / trading",
     "business|trader|traders|trading|enterprise|enterprises|shop|store|dealer|distributor|વ્યવસાય|વેપાર|વેપારી|ધંધો|દુકાન|દુકાનદાર|સ્ટોર|એન્ટરપ્રાઈઝ|એન્ટ|ટ્રેડર્સ|ડીલર|ડીલર્સશીપ|ડીલરશીપ|એજન્સી|agency|ઈન્ટરનેશનલ",
     {"types": ["business"]}),
    ("grocery", "shop", "કરિયાણા", "Grocery shop", "grocery|kirana|provision store|કરિયાણા|કરિયાણાની|કરીયાણા|અનાજ", {}),
    ("general_store", "shop", "જનરલ અને કટલરી સ્ટોર", "General and cutlery store", "general store|cutlery|gift shop|handicraft|જનરલ સ્ટોર|કટલરી|હેન્ડીક્રાફ્ટ|ગિફ્ટ", {}),
    ("hardware", "shop", "હાર્ડવેર", "Hardware", "hardware|હાર્ડવેર|હાર્ડવરે|હાડવેર", {"skip": "hardware engineer|computer hardware"}),
    ("medical_store", "shop", "મેડિકલ સ્ટોર", "Medical store", "medical store|medical shop|medical|pharmacy|chemist|મેડિકલ|મેડિકલ સ્ટોર|ફાર્મસી",
     {"skip": "medical representative|medical rep|medical officer|મેડિકલ રીપ્રેઝન્ટેટિવ|મેડિકલ રીપ્રેઝીકીટીવ|મેડિકલ ઓફિસર"}),
    ("mobile_shop", "shop", "મોબાઈલ શોપ", "Mobile shop", "mobile shop|mobile|mobile repairing|મોબાઈલ|મોબાઈલ શોપ", {}),
    ("stationery", "shop", "સ્ટેશનરી અને ઝેરોક્ષ", "Stationery and photocopy", "stationery|xerox|photocopy|lamination|સ્ટેશનરી|ઝેરોક્ષ|લેમિનેશન",
     {"skip": "xerox machine|ઝેરોક્ષ મશીન"}),
    ("clothes_shop", "shop", "કપડાં અને સાડી", "Clothes and sarees", "garment|garments|saree|sarees|readymade|cloth store|કપડાં|સાડી|ગારમેન્ટ|રેડીમેડ|સાફા", {}),
    ("footwear", "shop", "બૂટ-ચંપલ", "Footwear", "footwear|shoes|બૂટ|ચંપલ|ફૂટવેર", {}),
    ("jeweller", "shop", "સોના-ચાંદી", "Jeweller", "jeweller|jewellers|gold|silver|જ્વેલર્સ|સોની|સોના ચાંદી", {"skip": "imitation jewellers"}),
    ("furniture", "shop", "ફર્નિચર", "Furniture", "furniture|ફર્નિચર", {}),
    ("electronics_shop", "shop", "ઈલેક્ટ્રોનિક્સ", "Electronics", "electronics|ઈલેક્ટ્રોનિક્સ|ઈલેકટ્રોનીકસ", {}),
    ("cosmetics", "shop", "કોસ્મેટિક", "Cosmetics", "cosmetic|cosmetics|beauty products|કોસ્મેટિક", {}),
    ("supari", "shop", "સોપારી અને પાન-મસાલા", "Supari and pan masala", "supari|tobacco|સોપારી|તમાકુ", {}),
    ("petrol_pump", "shop", "પેટ્રોલ પંપ", "Petrol pump", "petrol pump|પેટ્રોલ પંપ|પેટ્રોલ પંમ્પ", {}),
    ("online_sales", "shop", "ઓનલાઈન વેચાણ", "Online selling", "online sales|online selling|ecommerce|e commerce|amazon|flipkart|ઓનલાઈન સેલ્સ|એમેઝોન", {}),
    # transport
    ("driver", "transport", "ડ્રાઈવિંગ", "Driving", "driver|driving|ડ્રાઈવિંગ|ડ્રાઈવર|ડ્રાઇવિંગ|ડ્રાઇવર", {"skip": "driving school|ડ્રાઇવિંગ સ્કૂલ"}),
    ("transport", "transport", "ટ્રાન્સપોર્ટ / રોડવેઝ", "Transport / roadways",
     "transport|transporter|transportation|roadways|roadlines|logistics|ટ્રાન્સપોર્ટ|ટ્રાન્સપોર્ટેશન|ટ્રાન્સપોટેશન|રોડવેઝ|રોડવેઈઝ|રોડલાઈન્સ|લોજિસ્ટિક્સ|કાર્ટિગ|કાર્ટિંગ", {}),
    ("garage", "transport", "ગેરેજ અને વાહન રિપેર", "Garage and vehicle repair", "garage|auto repair|auto parts|car service|ગેરેજ|ઓટો પાર્ટ્સ", {}),
    ("tyre", "transport", "ટાયર", "Tyres", "tyre|tyres|tire|ટાયર|ટાયર્સ", {}),
    ("car_decor", "transport", "કાર ડેકોર", "Car decor", "car decor|car accessories|કાર ડેકોર", {}),
    ("vehicle_sales", "transport", "વાહન લે-વેચ", "Vehicle sales", "vehicle sales|car dealer|auto consultant|ઓટો કન્સલ્ટ|ઓટો કન્સલ્ટન્ટ", {}),
    ("travels", "transport", "ટ્રાવેલ્સ અને ટૂર", "Travel agency", "travels|travel agency|tours|holiday|holidays|ટ્રાવેલ્સ|ટૂર|ટૂર્સ|હોલીડે", {}),
    ("courier", "transport", "કુરિયર અને ડિલિવરી", "Courier and delivery", "courier|delivery boy|કુરિયર|ડિલિવરી", {}),
    # electric
    ("electrician", "electric", "ઈલેક્ટ્રિશિયન / ઈલેક્ટ્રિક", "Electrician / electrical",
     "electrician|electric|electrical|electricals|ઈલેક્ટ્રિશિયન|ઈલેકટ્રોશિયન|ઈલેક્ટ્રિક|ઈલેક્ટ્રિકલ|ઈલે|વાયરમેન|wireman", {"edu": "iti ele|iti electrician"}),
    ("motor_rewinding", "electric", "મોટર રિવાઈન્ડિંગ", "Motor rewinding",
     "motor rewinding|rewinding|રિવાઈન્ડિંગ|રિવાન્ડીંગ|રીવાઈડીંગ|રિવાઈડર|રિવાઈન્ડર", {}),
    ("solar", "electric", "સોલાર", "Solar", "solar|સોલાર|સોલર", {}),
    ("power_line", "electric", "હાઈટેન્શન પાવર લાઈન", "Power lines", "power line|high tension|હાઈટેન્સન|હાઈટેન્શન|પાવર લાઈન", {}),
    ("ac_repair", "electric", "એ.સી. અને ફ્રીજ રિપેર", "AC and fridge repair", "ac repair|ac technician|refrigeration|એસી રિપેર|એ.સી. રિપેર|ફ્રીજ", {}),
    ("cctv", "electric", "સી.સી.ટી.વી.", "CCTV", "cctv|સીસીટીવી|સી.સી.ટી.વી.", {}),
    ("printer_service", "electric", "પ્રિન્ટર અને ઝેરોક્ષ મશીન સર્વિસ", "Printer and copier service", "printer|copier|xerox machine|પ્રિન્ટર|કોપિયર|ઝેરોક્ષ મશીન", {}),
    ("technician", "electric", "ટેકનિશિયન / મિકેનિક / ફિટર", "Technician / mechanic / fitter",
     "technician|mechanic|mechanical|fitter|instrument|automation|ટેકનિશિયન|ટેકનિશિન|મિકેનિક|મિકેનિકલ|ફિટર|ઓટોમેશન", {"skip": "lab technician|mechanical engineer*|મિકેનિકલ એન્જી*"}),
    ("iti", "electric", "આઈ.ટી.આઈ.", "ITI trained", "iti|આઈટીઆઈ|આઈ.ટી.આઈ.", {"edu": "iti*|આઈટીઆઈ", "strict": True}),
    # it
    ("it", "it", "સોફ્ટવેર / આઈ.ટી.", "Software / IT",
     "it|software*|programmer|web developer*|app developer|data analyst|data scientist|infotech|આઈ.ટી.|આઈટી|સોફ્ટવેર|સોફટવેર|વેબ ડેવલપર|વેબ ડેવલોપર|વેબ ડેલલોપર્સ|ઈન્ફોટેક|ઈન્ફોવે|પ્રોગ્રામર",
     {"edu": "bca|mca|be it|beit|btech it|it eng|software eng*|com eng|comeng|be com|computer eng*|bsc it|msc it", "skip": "cnc programmer|vmc programmer|સીએનસી પ્રોગ્રામર|સી.એન.સી. પ્રોગ્રામર", "strict": True}),
    ("computer_shop", "it", "કોમ્પ્યુટર સેલ્સ અને સર્વિસ", "Computer sales and service", "computer|computers|laptop|કોમ્પ્યુટર|કોમ્પ્યુ|કોમ્પુ|લેપટોપ",
     {"skip": "computer classes|computer class|computer operator|કોમ્પ્યુ કલાસીસ|કોમ્પ્યુટર કલાસીસ|કોમ્પ્યુટર ઓપરેટર"}),
    ("online_services", "it", "ઓનલાઈન ફોર્મ અને સી.એસ.સી.", "Online forms and CSC centre", "csc|online forms|online centre|online hub|ઓનલાઈન હબ|ઓનલાઈન ફોર્મ|સીએસસી|સોલ્યુશન સેન્ટર", {}),
    ("designer", "it", "ગ્રાફિક અને પ્રોડક્ટ ડિઝાઈનર", "Designer (graphic, product)",
     "designer|design|graphic*|motion graphics|ડિઝાઈનર|ડિઝાઈન|ગ્રાફિક|ગ્રાફિકસ", {"edu": "bdes|bfa", "skip": "interior design*"}),
    ("marketing", "it", "માર્કેટિંગ અને જાહેરાત", "Marketing and advertising", "marketing|digital marketing|advertising|seo|માર્કેટિંગ|જાહેરાત", {}),
    # health
    ("doctor", "health", "ડોક્ટર", "Doctor", "doctor|dr|surgeon|physician|mbbs|bhms|bams|ડોક્ટર|ડોકટર|ડૉક્ટર|સર્જન|તબીબ",
     {"edu": "mbbs|bhms|bams|md|bds|dm", "skip": "veterinary doctor|vet doctor|વેટરનરી ડોક્ટર|વેરન્નરી ડોક્ટર|પશુ ડોક્ટર", "strict": True}),
    ("dentist", "health", "દાંતના ડોક્ટર", "Dentist", "dentist|dental|bds|ડેન્ટિસ્ટ|ડેન્ટલ|દાંતના ડોક્ટર", {"edu": "bds|mds", "strict": True}),
    ("physio", "health", "ફિઝિયોથેરાપિસ્ટ", "Physiotherapist", "physio*|ફિઝિયો*|ફિઝીઓ*", {"edu": "bpt|mpt", "strict": True}),
    ("vet", "health", "પશુ ડોક્ટર", "Veterinary doctor", "vet|veterinary|વેટરનરી|વેરન્નરી|પશુ ડોક્ટર|પશુચિકિત્સક", {"edu": "bvsc*", "strict": True}),
    ("nurse", "health", "નર્સ અને આરોગ્ય કાર્યકર", "Nurse and health worker", "nurse|nursing|health worker|નર્સ|નર્સિંગ|હેલ્થ વર્કર|આશા વર્કર", {"edu": "gnm|anm|bsc nursing", "strict": True}),
    ("pharmacist", "health", "ફાર્માસિસ્ટ", "Pharmacist", "pharmacist|ફાર્માસિસ્ટ", {"edu": "bpharm|dpharm|mpharm", "strict": True}),
    ("lab", "health", "લેબોરેટરી", "Laboratory", "laboratory|pathology|lab technician|લેબોરેટરી|પેથોલોજી", {"edu": "bsc dmlt|dmlt|bscdmlt", "strict": True}),
    ("medical_rep", "health", "મેડિકલ રિપ્રેઝન્ટેટિવ", "Medical representative", "medical representative|medical rep|મેડિકલ રીપ્રેઝન્ટેટિવ|મેડિકલ રીપ્રેઝીકીટીવ", {}),
    ("optician", "health", "ચશ્માં", "Optician", "optician|optical|opticals|ચશ્મા|ચશ્માં|ઓપ્ટિકલ", {}),
    ("fitness", "health", "યોગ અને જિમ", "Yoga and fitness", "yoga|gym|fitness trainer|યોગ|જિમ", {}),
    # finance
    ("ca", "finance", "સી.એ.", "Chartered Accountant", "ca|chartered accountant|chartered accountants|સી.એ.|સીએ|ચાર્ટર્ડ એકાઉન્ટન્ટ",
     {"edu": "ca|chartered accountant", "skip": "ca aspirant|ca student|ca inter|ca final|ca foundation|ca article*", "strict": True}),
    ("ca_student", "finance", "સી.એ. વિદ્યાર્થી / આર્ટિકલશિપ", "CA student / articleship", "articleship|article assistant|ca student|ca article*|આર્ટિકલશિપ|આર્ટિકલ",
     {"edu": "ca aspirant|ca student|ca inter|ca final|ca foundation", "strict": True}),
    ("accountant", "finance", "એકાઉન્ટન્ટ", "Accountant", "accountant|accounts|accounting|bookkeeping|એકાઉન્ટન્ટ|એકાઉન્ટ|એકાઉન્ટિંગ|હિસાબનીશ|નામું", {"skip": "chartered accountant|chartered accountants|ચાર્ટર્ડ એકાઉન્ટન્ટ", "strict": True}),
    ("tax", "finance", "ટેક્સ અને જી.એસ.ટી. સલાહકાર", "Tax and GST consultant", "tax consultant|gst consultant|income tax consultant|ટેક્સ કન્સલ્ટન્ટ|જીએસટી", {"strict": True}),
    ("lawyer", "finance", "વકીલ", "Lawyer", "lawyer|advocate|notary|વકીલ|એડવોકેટ|નોટરી", {"edu": "llb|ba llb|ballb|llm|bcomllb", "strict": True}),
    ("bank", "finance", "બેંક અને ફાઇનાન્સ", "Banking and finance", "bank|banking|finance|loan|loans|બેંક|બેન્ક|ફાઇનાન્સ|લોન", {"strict": True}),
    ("insurance", "finance", "વીમા એજન્ટ", "Insurance agent", "insurance|lic|lic agent|વીમા|વીમો|એલ.આઈ.સી.|એલઆઈસી", {}),
    ("stock_broker", "finance", "શેર બજાર", "Stock market", "stock broker|share market|stock market|mutual fund|શેર બજાર|શેરબજાર", {}),
    ("broker", "finance", "દલાલ / બ્રોકર", "Broker", "broker|brokerage|બ્રોકર|દલાલ|દલાલી", {"skip": "stock broker"}),
    ("consultant", "finance", "કન્સલ્ટન્સી", "Consultancy", "consultant|consultancy|associates|કન્સલ્ટન્ટ|કન્સલ્ટન્સી|કન્સલટન્સી|એસોસીએટ", {"skip": "tax consultant|gst consultant|auto consultant|chartered accountants associates", "strict": True}),
    # education
    ("teacher", "education", "શિક્ષક", "Teacher", "teacher|શિક્ષક|શિક્ષિકા|ટીચર", {"edu": "ptc|bed|med|ba bed|msc bed|dled", "strict": True}),
    ("professor", "education", "પ્રોફેસર", "Professor", "professor|lecturer|પ્રોફેસર|પ્રાધ્યાપક|પ્રાદ્યાપક|લેક્ચરર", {"strict": True}),
    ("tuition", "education", "ટ્યુશન અને ક્લાસીસ", "Tuition and classes", "tuition|classes|coaching|ટ્યુશન|ક્લાસીસ|કોચિંગ", {}),
    ("anganwadi", "education", "આંગણવાડી", "Anganwadi", "anganwadi|આંગણવાડી", {}),
    ("driving_school", "education", "ડ્રાઇવિંગ સ્કૂલ", "Driving school", "driving school|ડ્રાઇવિંગ સ્કૂલ", {}),
    # public
    ("police", "public", "પોલીસ", "Police", "police|psi|constable|પોલીસ", {"skip": "પોલીસની તૈયારી|કોલેજ પોલીસની", "strict": True}),
    ("army", "public", "સેના", "Armed forces", "army|navy|air force|bsf|crpf|soldier|આર્મી|સેના|ફોજી", {"strict": True}),
    ("govt", "public", "સરકારી નોકરી", "Government job",
     "government job|govt job|government employee|revenue|collector|mamlatdar|talati|સરકારી|સરકારી નોકરી|રેવન્યુ|કલેકટર|મામલતદાર|તલાટી|સિંચાઈ વિભાગ|ગ્રામસેવક",
     {"skip": "સરકારી પરીક્ષાની", "strict": True}),
    ("electricity_board", "public", "વીજ કંપની (પી.જી.વી.સી.એલ.)", "Electricity board", "pgvcl|geb|getco|dgvcl|torrent power|પી.જી.વી.સી.એલ.|પીજીવીસીએલ|જી.ઈ.બી.|જીઈબી|જેટકો", {"skip": "geb contractor|pgvcl contractor|જી.ઈ.બી. કોન્ટ્રાક્ટર", "strict": True}),
    ("cooperative", "public", "સહકારી મંડળી", "Cooperative society", "cooperative|co operative|સહકારી|સહકારી મંડળી|મંડળી", {}),
    ("social", "public", "સામાજિક કાર્ય અને રાજકારણ", "Social work and politics", "social work|social worker|ngo|politics|sarpanch|સામાજિક કાર્ય|સામાજીક કાર્ય|સંસ્થા|ભાજપ|કોંગ્રેસ|સરપંચ|bjp|congress",
     {"edu": "msw"}),
    # food
    ("hotel", "food", "હોટલ અને રેસ્ટોરન્ટ", "Hotel and restaurant", "hotel|restaurant|dhaba|cafe|હોટલ|હોટેલ|રેસ્ટોરન્ટ|ઢાબા|ધાબા|કાફે", {}),
    ("tea_pan", "food", "ચા અને પાન", "Tea stall and pan shop", "tea stall|pan shop|pan centre|ટી સ્ટોલ|ચા|પાન|પાન સેન્ટર", {}),
    ("catering", "food", "કેટરિંગ", "Catering", "caterer|caterers|catering|cook|કેટરર્સ|કેટરિંગ|રસોઈયા|રસોઈ", {}),
    ("bakery", "food", "બેકરી અને મીઠાઈ", "Bakery and sweets", "bakery|sweets|sweet shop|cake|ice cream|બેકરી|મીઠાઈ|કેક|આઈસ્ક્રીમ", {}),
    ("mandap", "food", "મંડપ અને ડેકોરેશન", "Mandap and decoration", "mandap|decoration|event|events|event management|મંડપ|મંડપ સર્વિસ|ડેકોરેશન|ઇવેન્ટ", {}),
    ("photo", "food", "ફોટોગ્રાફી અને સ્ટુડિયો", "Photography and studio", "photographer|photography|photo studio|colour lab|color lab|videography|ફોટો|ફોટોગ્રાફર|ફોટોગ્રાફી|ફોટોસ્ટુડીયો|સ્ટુડિયો|કલરલેબ|કલર લેબ", {}),
    ("music", "food", "સંગીત, ડી.જે. અને સાઉન્ડ", "Music, DJ and sound", "dj|sound|singer|musician|orchestra|ડીજે|ડી.જે.|સાઉન્ડ|ગાયક|સંગીત|ડાયરો", {}),
    # personal
    ("tailor", "personal", "દરજીકામ અને સિલાઈ", "Tailoring", "tailor|tailoring|stitching|boutique|દરજી|દરજીકામ|સિલાઈ|સિવણ|બુટિક", {}),
    ("beauty", "personal", "બ્યુટી પાર્લર અને મહેંદી", "Beauty parlour and mehndi", "beauty parlour|beauty parlor|makeup artist|mehndi|બ્યુટી પાર્લર|મહેંદી|મેકઅપ", {}),
    ("barber", "personal", "હેર સલૂન", "Hair salon", "barber|hair salon|salon|હેર સલૂન|સલૂન", {}),
    ("laundry", "personal", "લોન્ડ્રી અને સફાઈ", "Laundry and cleaning", "laundry|dry clean|cleaning service|housekeeping|લોન્ડ્રી|ધોબી|સફાઈ", {}),
    ("priest", "personal", "પૂજારી અને જ્યોતિષ", "Priest and astrology", "priest|pujari|astrologer|vastu|પૂજારી|જ્યોતિષ|વાસ્તુ", {}),
    ("security", "personal", "સિક્યોરિટી", "Security", "security guard|security service|watchman|સિક્યોરિટી|ચોકીદાર", {}),
    # job
    ("service", "job", "નોકરી", "Job", "job|private job|employee|નોકરી|જોબ|પ્રાઈવેટ નોકરી|પ્રાઈવેટ જોબ",
     {"types": ["job"], "names": "service|job service|સર્વિસ", "strict": True}),
    ("engineer", "job", "એન્જિનિયર", "Engineer", "engineer|engineers|એન્જિનિયર|ઈજનેર|સોફ્ટવેર એન્જી|સિવિલ એન્જી",
     {"edu": "be|beme|be me|beeee|beec|beic|beee|bee|btech|mtech|bengg|dip eng|dipl eng|dilp eng|diploma eng*|engineer*|eng|beit|becivil*|મિકેનીકલએન્જી|dee|dipl ce|dip civil|be civil*", "skip": "b.a. eng", "strict": True}),
    ("manager", "job", "મેનેજર", "Manager", "manager|supervisor|મેનેજર|સુપરવાઈઝર", {"strict": True}),
    ("clerk", "job", "ક્લાર્ક અને ઓફિસ કામ", "Clerk and office work", "clerk|office work|office|computer operator|data entry|ક્લાર્ક|ઓફિસ|ઓફિસ વર્ક|કોમ્પ્યુટર ઓપરેટર", {"strict": True}),
    ("sales", "job", "સેલ્સ", "Sales", "salesman|sales executive|sales manager|સેલ્સમેન|સેલ્સ એક્ઝિક્યુટિવ", {"strict": True}),
    ("factory_worker", "job", "કંપની / કારખાનામાં કામ", "Factory worker", "factory worker|machine operator|company worker|કંપની વર્કર|મશીન ઓપરેટર|કારીગર", {"strict": True}),
    ("labour", "job", "મજૂરી અને હેલ્પર", "Labour and helper", "labour|labourer|helper|મજૂરી|મજુરી|હેલ્પર", {"strict": True}),
    ("housework", "job", "ઘરકામ", "Homemaker", "homemaker|housewife|housework|ઘરકામ|ધરકામ|ગૃહિણી", {"types": ["homemaker"], "strict": True}),
    ("other_work", "job", "અન્ય", "Other work", "", {}),
]

MAX_PICKS = 6
# work that is usually someone's own business, used to suggest listings from the printed family lists
BUSINESS_CODES = {r[0] for r in _LIST if r[1] in ("drilling", "build", "factory", "shop", "transport", "electric", "food", "personal")} \
    - {"driver", "civil", "iti", "technician", "security"} \
    | {"dairy", "cattle_feed", "agro", "tractor", "thresher", "commission_agent", "computer_shop", "online_services",
       "medical_store", "insurance", "broker", "consultant", "tuition"}


# --- text ------------------------------------------------------------------------------------------

_SAME = str.maketrans({"ી": "િ", "ૂ": "ુ", "ઈ": "ઇ", "ઊ": "ઉ", "ૉ": "ો", "ઑ": "ઓ", "ૅ": "ે", "ઍ": "એ", "ઁ": "ં",
                       "્": None, "઼": None, "\u200c": None, "\u200d": None})


def norm(text: str) -> str:
    """One spelling for the many ways a word is written: બોરીંગ = બોરિંગ, ટ્રેકટર = ટ્રેક્ટર, પંમ્પ = પંપ."""
    s = unicodedata.normalize("NFC", str(text or "")).lower().replace("šગ", "િંગ").translate(_SAME)
    s = re.sub(r"ંમ", "મ", s)
    s = re.sub(r"ં(?=[પફબભ])", "મ", s)
    return s.replace("ં", "ન")


def _spaced(s: str) -> str:
    return " " + " ".join(re.sub(r"[^0-9a-z\u0A80-\u0AFF]+", " ", s).split()) + " "


@lru_cache(maxsize=20000)
def _forms(text: str) -> tuple[str, ...]:
    """The text as spaced words, with dots both dropped ("સી.એ." -> "સીએ") and read as gaps ("B.Com.LLB")."""
    n = norm(text)
    return tuple(dict.fromkeys((_spaced(n.replace(".", "")), _spaced(n))))


def _pattern(words: str, both: bool = False) -> re.Pattern | None:
    """`both`: match an abbreviation with its dots read as gaps too, like the second of _forms."""
    alts = []
    for w in filter(None, words.split("|")):
        star = w.endswith("*")
        n = norm(w.rstrip("*"))
        for x in {n.replace(".", ""), n} if both else {n.replace(".", "")}:
            alts.append(re.escape(_spaced(x).strip()) + ("" if star else "(?= )"))
    return re.compile("(?<= )(?:" + "|".join(sorted(set(alts), key=len, reverse=True)) + ")") if alts else None


class Occupation:
    def __init__(self, code, group, gu, en, words, opts):
        self.code, self.group, self.label_gu, self.label_en = code, group, gu, en
        self.types, self.strict = opts.get("types", []), bool(opts.get("strict"))
        self.words = [w.rstrip("*") for w in words.split("|") if w]
        self._work, self._edu, self._skip = _pattern(words), _pattern(opts.get("edu", "")), _pattern(opts.get("skip", ""), both=True)
        self.names = {_forms(x)[0].strip() for x in (code, en, gu, *self.words, *filter(None, opts.get("names", "").split("|")))}

    def _hit(self, pattern, text: str) -> bool:
        if not pattern or not text:
            return False
        for f in _forms(text):
            if self._skip:
                f = self._skip.sub("·", f)
            if pattern.search(f):
                return True
        return False

    def in_work(self, text: str, details: str = "") -> bool:
        return self._hit(self._work, text) or (not self.strict and self._hit(self._work, details))

    def in_studies(self, text: str) -> bool:
        return self._hit(self._edu, text)

    def out(self) -> dict:
        return {"code": self.code, "group": self.group, "label_gu": self.label_gu, "label_en": self.label_en}


ALL = [Occupation(*row) for row in _LIST]
BY_CODE = {o.code: o for o in ALL}


def clean_codes(value) -> list[str]:
    """Known codes only, in the order picked. Raises ValueError for anything else."""
    if value in (None, ""):
        return []
    if not isinstance(value, list) or any(str(c) not in BY_CODE for c in value):
        raise ValueError("Unknown occupation.")
    return list(dict.fromkeys(str(c) for c in value))[:MAX_PICKS]


def find(q: str) -> Occupation | None:
    """The occupation someone typed ("CA", "doctor", "બોરવેલ"), or None when it isn't an occupation word."""
    v = _forms(q or "")[0].strip()
    if not v:
        return None
    # its own name first, then any of its words
    return next((o for o in ALL if v in {_forms(x)[0].strip() for x in (o.code, o.label_en, o.label_gu)}), None) \
        or next((o for o in ALL if v in o.names), None)


# --- people ----------------------------------------------------------------------------------------

# Many people share the same work line or degree, so each distinct text is worked out only once.

@lru_cache(maxsize=8000)
def _work_codes(text: str, details: str = "") -> frozenset:
    return frozenset(o.code for o in ALL if o.in_work(text, details))


@lru_cache(maxsize=8000)
def _study_codes(*texts: str) -> frozenset:
    return frozenset(o.code for o in ALL if any(o.in_studies(t) for t in texts))


def matches(p: dict, o: Occupation, hide=frozenset()) -> str | None:
    """"work" when it is the person's work, "studies" when they only have the degree, else None.
    Details in `hide` never count, so hiding can't be worked around."""
    def val(k):
        return "" if k in hide else str(p.get(k) or "")
    picked = [] if "occupations" in hide else (p.get("occupations") or [])
    if picked:
        if o.code in picked:
            return "work"
    elif val("occupation_type") in o.types:
        return "work"
    elif o.code in _work_codes(f"{val('occupation')} / {val('business_name')}", val("business_details")):
        return "work"
    return "studies" if o.code in _study_codes(val("education"), val("education_detail")) else None


def codes_of_text(text: str) -> list[str]:
    found = _work_codes(text)
    return [o.code for o in ALL if o.code in found]


def catalogue() -> dict:
    return {"groups": [{"code": c, "label_gu": g, "label_en": e} for c, g, e in GROUPS],
            "items": [{**o.out(), "words": o.words} for o in ALL], "max": MAX_PICKS}
