-- Reference data (no personal information): places and profession synonyms.
-- Pins marked approximate should be checked and corrected by an admin.

insert into public.places (id, name_gu, name_en, kind, district, state, country, lat, lng, approximate) values
  ('bhupgadh',          'ભુપગઢ',            'Bhupgadh',          'village', 'Rajkot', 'Gujarat', 'India', 22.150, 71.040, true),
  ('aniyara',           'અણીયારા',          'Aniyara',           'village', 'Rajkot', 'Gujarat', 'India', null,   null,   true),
  ('bhadui',            'ભાડુઈ',            'Bhadui',            'village', null,     'Gujarat', 'India', null,   null,   true),
  ('rajkot',            'રાજકોટ',           'Rajkot',            'city',    'Rajkot', 'Gujarat', 'India', 22.3039, 70.8022, false),
  ('anand',             'આણંદ',             'Anand',             'city',    'Anand',  'Gujarat', 'India', 22.5645, 72.9289, false),
  ('vallabh-vidyanagar','વલ્લભ વિદ્યાનગર', 'Vallabh Vidyanagar','town',    'Anand',  'Gujarat', 'India', 22.5388, 72.9238, false),
  ('karamsad',          'કરમસદ',            'Karamsad',          'town',    'Anand',  'Gujarat', 'India', 22.5424, 72.9050, false),
  ('mogri',             'મોગરી',            'Mogri',             'village', 'Anand',  'Gujarat', 'India', 22.5800, 72.9550, true),
  ('nadiad',            'નડીયાદ',           'Nadiad',            'city',    'Kheda',  'Gujarat', 'India', 22.6916, 72.8634, false)
on conflict (id) do nothing;

insert into public.profession_terms (code, label_en, label_gu, synonyms) values
  ('ca',         'Chartered Accountant', 'સી.એ.',          array['ca','c.a.','chartered','સી.એ','સીએ','ચાર્ટર્ડ','articleship','આર્ટિકલ']),
  ('accountant', 'Accountant',           'એકાઉન્ટન્ટ',     array['accountant','accounts','એકાઉન્ટ','હિસાબ']),
  ('doctor',     'Doctor',               'ડોક્ટર',         array['doctor','dr.','mbbs','md','bams','bhms','bds','dentist','ડોકટર','ડૉક્ટર','ડોક્ટર','વેટરનરી','bvsc','veterinary','physio']),
  ('engineer',   'Engineer',             'એન્જિનિયર',      array['engineer','engineering','b.e.','b.tech','be','btech','diploma','એન્જી','એન્જિનિયર','ઈજનેર','com. eng']),
  ('lawyer',     'Lawyer',               'વકીલ',           array['lawyer','advocate','llb','વકીલ','એડવોકેટ']),
  ('teacher',    'Teacher',              'શિક્ષક',         array['teacher','ptc','b.ed','bed','શિક્ષક','શિક્ષિકા','ટીચર']),
  ('farming',    'Farming',              'ખેતી',           array['farming','farmer','agriculture','ખેતી','ખેતીકામ']),
  ('borewell',   'Borewell',             'બોરવેલ',         array['borewell','boring','drilling','બોરવેલ','બોરિંગ','બોરીંગ']),
  ('driver',     'Driving / transport',  'ડ્રાઈવિંગ',      array['driver','driving','transport','ડ્રાઈવિંગ','ડ્રાઈવર','ટ્રાન્સપોર્ટ']),
  ('designer',   'Designer',             'ડિઝાઈનર',        array['designer','design','b.des','ડિઝાઈન','ડીઝાઈન']),
  ('it',         'IT / computers',       'આઈ.ટી.',         array['it','software','computer','bca','mca','કોમ્પ્યુટર','સોફ્ટવેર']),
  ('business',   'Business',             'વ્યવસાય',        array['business','shop','trader','enterprise','industries','વેપાર','દુકાન','એન્ટરપ્રાઈઝ','ઈન્ડસ્ટ્રીઝ']),
  ('service',    'Job / service',        'નોકરી',          array['job','service','employee','નોકરી','જોબ','સર્વિસ']),
  ('contractor', 'Contractor',           'કોન્ટ્રાક્ટર',   array['contractor','construction','કોન્ટ્રાક્ટર','બાંધકામ','સેન્ટીંગ']),
  ('iti',        'ITI / technician',     'આઈ.ટી.આઈ.',      array['iti','i.t.i','technician','electrician','આઈ.ટી.આઈ','ઈલેક્ટ્રીશીયન','વેલ્ડીંગ','મિકેનીક'])
on conflict (code) do nothing;
