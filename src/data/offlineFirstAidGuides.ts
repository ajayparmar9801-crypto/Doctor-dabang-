export type FirstAidGuideId =
  | 'heart-attack'
  | 'snake-bite'
  | 'burns'
  | 'road-accident'
  | 'choking'
  | 'fainting';

export interface BilingualText {
  gu: string;
  en: string;
}

export interface OfflineFirstAidTopic {
  id: FirstAidGuideId;
  title: BilingualText;
  summary: BilingualText;
  urgentCallTip: BilingualText;
  dos: BilingualText[];
  donts: BilingualText[];
}

export const OFFLINE_FIRST_AID_GUIDES: OfflineFirstAidTopic[] = [
  {
    id: 'heart-attack',
    title: {
      gu: 'હાર્ટ અટેક (CPR)',
      en: 'Heart Attack (CPR)',
    },
    summary: {
      gu: 'છાતીમાં દબાણ/દુખાવો, ડાબા હાથ કે જડબામાં દુખાવો, પરસેવો કે શ્વાસ ચઢવો.',
      en: 'Chest tightness or pain, pain spreading to arm/jaw, cold sweat, or shortness of breath.',
    },
    urgentCallTip: {
      gu: 'તાત્કાલિક 108 એમ્બ્યુલન્સને કૉલ કરો.',
      en: 'Call 108 ambulance immediately.',
    },
    dos: [
      {
        gu: 'દર્દીને શાંતિથી અર્ધ-બેઠેલી સ્થિતિમાં આરામ કરાવો અને ચુસ્ત કપડાં ઢીલા કરો.',
        en: 'Keep the person calm, seated upright with knees bent, and loosen tight clothing.',
      },
      {
        gu: 'જો દર્દી ભાનમાં હોય અને એસ્પિરિનથી એલર્જી ન હોય, તો 300mg એસ્પિરિન ચાવવા આપો (જો ઉપલબ્ધ હોય).',
        en: 'If conscious and not allergic, let them chew one 300mg aspirin tablet if available.',
      },
      {
        gu: 'જો દર્દી બેભાન થાય અને શ્વાસ ન લેતો હોય, તો તરત CPR શરૂ કરો: છાતીની વચ્ચે મિનિટે 100–120 વાર મજબૂત દબાણ આપો.',
        en: 'If unresponsive and not breathing, start CPR immediately: push hard and fast in the center of the chest at 100–120 compressions/min.',
      },
      {
        gu: 'દરેક દબાણ વખતે છાતી ~5 cm નીચે જાય અને પછી પૂરી ઉપર આવે તેનું ધ્યાન રાખો.',
        en: 'Press down about 5 cm (2 inches) and allow full chest recoil between compressions.',
      },
    ],
    donts: [
      {
        gu: 'દર્દીને ચાલવા, દોડવા કે સીડી ચડવા ન દો.',
        en: 'Do NOT let the person walk, run, or climb stairs.',
      },
      {
        gu: 'બેભાન દર્દીને મોં વાટે પાણી કે કોઈ દવા ન આપો.',
        en: 'Do NOT give water, food, or pills to an unconscious person.',
      },
      {
        gu: 'લક્ષણો ઓછા થવાની રાહ જોઈને સમય બગાડશો નહીં.',
        en: 'Do NOT wait to see if symptoms go away on their own.',
      },
    ],
  },
  {
    id: 'snake-bite',
    title: {
      gu: 'સાપ કરડવો',
      en: 'Snake Bite',
    },
    summary: {
      gu: 'ઝેરી કે બિનઝેરી સાપના ડંખ પછી ગભરાટ વિના હોસ્પિટલ પહોંચવું સૌથી મહત્વનું છે.',
      en: 'Staying calm and reaching an anti-venom hospital fast is the critical priority.',
    },
    urgentCallTip: {
      gu: '108 કૉલ કરો અને નજીકની સરકારી/મોટી હોસ્પિટલમાં લઈ જાઓ.',
      en: 'Call 108 and transport to a hospital stocked with anti-venom.',
    },
    dos: [
      {
        gu: 'દર્દીને બિલકુલ શાંત રાખો; હલનચલન કરવાથી ઝેર શરીરમાં ઝડપથી ફેલાય છે.',
        en: 'Keep the victim completely calm and still — movement speeds up venom spread.',
      },
      {
        gu: 'કરડેલા અંગને હૃદયના સ્તરથી નીચે અથવા સ્થિર રાખીને હળવો સ્પ્લિન્ટ (લાકડી/પટ્ટી) બાંધો.',
        en: 'Immobilize the bitten limb gently with a splint and keep it at or slightly below heart level.',
      },
      {
        gu: 'સોજો વધે તે પહેલાં વીંટી, ઘડિયાળ કે ચુસ્ત બંગડી-કપડાં ઉતારી દો.',
        en: 'Remove rings, watches, bracelets, or tight shoes before swelling develops.',
      },
      {
        gu: 'સાપ કેવો દેખાતો હતો તે યાદ રાખો અથવા દૂરથી સુરક્ષિત ફોટો પાડો.',
        en: 'Note the snake appearance or take a safe photo from a distance for doctors.',
      },
    ],
    donts: [
      {
        gu: 'ડંખની જગ્યાએ બ્લેડથી ચીરો ન પાડો અને મોં વડે ઝેર ચૂસવાનો પ્રયાસ ન કરો.',
        en: 'Do NOT cut the wound or try to suck out the venom by mouth.',
      },
      {
        gu: 'અંગ પર ખૂબ ચુસ્ત દોરી કે ટુર્નિકેટ ન બાંધો — તેનાથી અંગ સડી શકે છે.',
        en: 'Do NOT tie a tight tourniquet or rope — it cuts off blood flow and causes tissue damage.',
      },
      {
        gu: 'બરફ ન લગાવો અને તાંત્રિક/ભૂવા કે ઘરગથ્થુ ઉપચારમાં સમય બગાડશો નહીં.',
        en: 'Do NOT apply ice, herbal pastes, or delay hospital care for folk remedies.',
      },
    ],
  },
  {
    id: 'burns',
    title: {
      gu: 'દાઝવું (Burns)',
      en: 'Burns',
    },
    summary: {
      gu: 'આગ, ગરમ પાણી, તેલ કે રસાયણથી દાઝ્યા પછી તાત્કાલિક ઠંડક આપવી જરૂરી છે.',
      en: 'Immediate cool running water limits deep tissue damage after thermal or scald burns.',
    },
    urgentCallTip: {
      gu: 'ચહેરો, છાતી કે મોટા ભાગમાં દાઝ્યું હોય તો તરત 108 કૉલ કરો.',
      en: 'Call 108 immediately for deep burns or burns on face, hands, or large areas.',
    },
    dos: [
      {
        gu: 'દાઝેલા ભાગ પર 15–20 મિનિટ સુધી સાદું, વહેતું ઠંડું પાણી (નળનું પાણી) રેડો.',
        en: 'Cool the burn under cool (not ice-cold) running tap water for 15–20 minutes.',
      },
      {
        gu: 'દાઝેલા ભાગની આસપાસનાં ઘરેણાં કે ઢીલાં કપડાં હળવેથી ઉતારો (જો ચામડી સાથે ચોંટ્યાં ન હોય).',
        en: 'Gently remove jewelry or loose clothing near the burn unless stuck to skin.',
      },
      {
        gu: 'સ્વચ્છ, ભીના ન હોય તેવા જંતુરહિત કપડા કે ક્લિંગ ફિલ્મથી ઢાંકો.',
        en: 'Cover loosely with a clean, sterile non-stick dressing or clean plastic wrap.',
      },
    ],
    donts: [
      {
        gu: 'બરફ અથવા બરફનું પાણી સીધું ન લગાવો.',
        en: 'Do NOT apply ice or freezing water directly on the burn.',
      },
      {
        gu: 'ટૂથપેસ્ટ, ઘી, તેલ, માખણ, હળદર કે શાહી બિલકુલ ન લગાવો.',
        en: 'Do NOT apply toothpaste, butter, oil, turmeric, or ink — they trap heat and cause infection.',
      },
      {
        gu: 'ફોલ્લા (Blisters) ફોડશો નહીં અને ચોંટેલાં કપડાં ખેંચીને ઉખેડશો નહીં.',
        en: 'Do NOT pop blisters or peel off clothing stuck to burned skin.',
      },
    ],
  },
  {
    id: 'road-accident',
    title: {
      gu: 'રોડ અકસ્માત અને રક્તસ્રાવ',
      en: 'Road Accident & Bleeding',
    },
    summary: {
      gu: 'રક્તસ્રાવ રોકવો અને કરોડરજ્જુ/ગરદનની સુરક્ષા જાળવવી જીવ બચાવી શકે છે.',
      en: 'Stopping severe bleeding while protecting the spine and airway saves lives.',
    },
    urgentCallTip: {
      gu: 'તાત્કાલિક 108 (એમ્બ્યુલન્સ) અને 112 પર જાણ કરો.',
      en: 'Call 108 (Ambulance) and 112 right away.',
    },
    dos: [
      {
        gu: 'પહેલાં ટ્રાફિકથી સલામતી સુનિશ્ચિત કરો (રિફ્લેક્ટર/લાઇટ ચાલુ કરો).',
        en: 'Ensure scene safety from oncoming traffic before approaching the victim.',
      },
      {
        gu: 'વહેતા લોહી પર સ્વચ્છ કપડા કે ગોઝ વડે સતત સીધું દબાણ આપો.',
        en: 'Apply firm, continuous direct pressure over bleeding wounds using a clean cloth or gauze.',
      },
      {
        gu: 'જો કપડું લોહીથી ભીંજાઈ જાય તો તેને હટાવ્યા વગર ઉપર બીજું કપડું મૂકી દબાણ ચાલુ રાખો.',
        en: 'If blood soaks through, place another cloth on top and keep pressing firmly.',
      },
      {
        gu: 'ઇજાગ્રસ્ત વ્યક્તિને ગરમ રાખો અને શ્વાસ ચાલુ છે કે નહીં તે તપાસો.',
        en: 'Keep the person warm and monitor breathing continuously until paramedics arrive.',
      },
    ],
    donts: [
      {
        gu: 'માથા કે ગરદનની ઇજાની શંકા હોય તો દર્દીને હલાવશો કે બેસાડશો નહીં.',
        en: 'Do NOT move or sit up the victim if neck or spine injury is suspected.',
      },
      {
        gu: 'ઘામાં ફસાયેલ કાચ કે કોઈ વસ્તુ ખેંચીને કાઢશો નહીં; તેની આસપાસ દબાણ આપો.',
        en: 'Do NOT pull out embedded glass or objects — press carefully around the edges.',
      },
      {
        gu: 'શ્વાસ લેવામાં મુશ્કેલી ન હોય ત્યાં સુધી બાઇક ચાલકનું હેલ્મેટ બળજબરીથી ઉતારશો નહીં.',
        en: 'Do NOT forcibly remove a helmet unless needed to clear the airway.',
      },
    ],
  },
  {
    id: 'choking',
    title: {
      gu: 'ગળામાં ફસાવું (Choking)',
      en: 'Choking',
    },
    summary: {
      gu: 'ખોરાક કે વસ્તુ શ્વાસનળીમાં ફસાય ત્યારે વ્યક્તિ બોલી કે ઉધરસ ખાઈ શકતી નથી.',
      en: 'Airway blockage prevents coughing, speaking, or breathing normally.',
    },
    urgentCallTip: {
      gu: 'શ્વાસ બંધ થતો લાગે તો તરત 108 કૉલ કરો અને હેમ્લિચ મેન્યુવર શરૂ કરો.',
      en: 'Call 108 if severe choking persists and begin back blows / abdominal thrusts.',
    },
    dos: [
      {
        gu: 'જો વ્યક્તિ ઉધરસ ખાઈ શકતી હોય, તો તેને જોરથી ઉધરસ ખાવાનું ચાલુ રાખવા પ્રોત્સાહિત કરો.',
        en: 'If the person can cough forcefully, encourage them to keep coughing.',
      },
      {
        gu: 'જો શ્વાસ કે અવાજ ન નીકળે, તો આગળ ઝુકાવીને બંને ખભા વચ્ચે હથેળીના મૂળથી 5 તીવ્ર થપાટ મારો.',
        en: 'If unable to breathe or speak, lean them forward and give 5 firm back blows between shoulder blades.',
      },
      {
        gu: 'હજી પણ વસ્તુ ન નીકળે, તો પાછળ ઊભા રહી નાભિની ઉપર મુઠ્ઠી રાખી 5 વખત અંદર-ઉપરની તરફ દબાણ (Heimlich) આપો.',
        en: 'Perform 5 abdominal thrusts (Heimlich maneuver): stand behind, place fist above navel, pull inward and upward.',
      },
    ],
    donts: [
      {
        gu: 'ગળામાં ફસાયેલી વસ્તુ દેખાતી ન હોય તો આંગળી નાખી અંધારામાં કાઢવાનો પ્રયાસ ન કરો.',
        en: 'Do NOT perform blind finger sweeps — it can push the object deeper.',
      },
      {
        gu: 'ચોકિંગ થયેલ વ્યક્તિને પાણી પીવા કે કેળું/રોટલી ગળવા ન કહો.',
        en: 'Do NOT give water or food to swallow while the airway is blocked.',
      },
      {
        gu: '1 વર્ષથી નાના બાળકના પેટ પર જોરથી દબાણ ન આપો (બાળકને ઊલટું રાખી પીઠ પર હળવા થપાટ આપો).',
        en: 'Do NOT perform abdominal thrusts on infants under 1 year — use gentle infant back slaps and chest thrusts.',
      },
    ],
  },
  {
    id: 'fainting',
    title: {
      gu: 'બેભાન થવું / ચક્કર આવવા (Fainting)',
      en: 'Fainting',
    },
    summary: {
      gu: 'મગજમાં થોડી ક્ષણો માટે લોહીનો પ્રવાહ ઘટવાથી વ્યક્તિ અચાનક ઢળી પડે છે.',
      en: 'Sudden brief drop in blood flow to the brain causing temporary loss of consciousness.',
    },
    urgentCallTip: {
      gu: 'જો 1–2 મિનિટમાં ભાન ન આવે કે શ્વાસ અનિયમિત હોય તો તરત 108 કૉલ કરો.',
      en: 'Call 108 immediately if the person does not wake within 1–2 minutes.',
    },
    dos: [
      {
        gu: 'વ્યક્તિને સપાટ સુવડાવીને તેમના પગ લગભગ 12 ઇંચ (30 cm) ઊંચા કરો (જો ઇજા ન હોય તો).',
        en: 'Lay the person flat on their back and elevate their legs about 30 cm (12 inches) if uninjured.',
      },
      {
        gu: 'કોલર, બેલ્ટ અને ચુસ્ત કપડાં ઢીલાં કરો અને આસપાસ તાજી હવા આવવા દો.',
        en: 'Loosen tight collars or belts and ensure plenty of fresh air.',
      },
      {
        gu: 'જો શ્વાસ ચાલુ હોય પરંતુ ઊલટી થવાની શક્યતા હોય, તો પડખે ફેરવી (Recovery Position) સુવડાવો.',
        en: 'If breathing normally but drowsy or nauseated, place them in the side recovery position.',
      },
    ],
    donts: [
      {
        gu: 'બેભાન વ્યક્તિને તરત ઊભી કે બેઠી ન કરો — ફરીથી પડી શકે છે.',
        en: 'Do NOT sit or stand the person up too quickly.',
      },
      {
        gu: 'ભાનમાં ન આવે ત્યાં સુધી મોંમાં પાણી રેડશો કે છાંટા મારશો નહીં.',
        en: 'Do NOT pour water into the mouth of an unconscious person.',
      },
      {
        gu: 'વ્યક્તિને થપ્પડ મારી કે ઝટકા આપીને ઉઠાડવાનો પ્રયાસ ન કરો.',
        en: 'Do NOT slap or shake the person to wake them up.',
      },
    ],
  },
];
