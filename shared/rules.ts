/**
 * The spray and dose table. Every product, dose and waiting period on this page is copied from the
 * Central Insecticides Board & Registration Committee's "Major Uses of Pesticides", the registered
 * label claims, as published on 30 September 2026:
 *
 *   Fungicides   https://ppqs.gov.in/sites/default/files/Fungicide%20MUP%20%20as%20on%2030.09.2026.pdf
 *   Insecticides https://ppqs.gov.in/sites/default/files/MUP%20%28insecticide%29%20%2030.09.2026.pdf
 *
 * Nothing here is generated, and no language model may add to it or change a number in it: a wrong
 * dose or a wrong waiting period is a residue violation and a rejected consignment. `page` is the
 * line in the extracted text each row came from, so an agronomist can check every row against the
 * source. An agronomist still has to sign this table off before any real farmer sees it.
 */

export type Product = {
  /** The registered formulation, exactly as the label claim names it. */
  readonly product: string;
  /** Marathi name for the farmer's screen. */
  readonly mr: string;
  /** Formulation per hectare, as registered (g or ml). */
  readonly perHa: number;
  readonly unit: 'g' | 'ml';
  /** Spray water per hectare, litres, as registered. */
  readonly water: number;
  /** Waiting period: days that must pass between this spray and picking. */
  readonly waitDays: number;
  /** FRAC/IRAC group, for rotating chemistry so resistance does not build. */
  readonly group: string;
  readonly page: number;
  /** True when rain within a few hours washes it off: a protectant that has to dry on the leaf. */
  readonly rainSensitive: boolean;
};

export type Treatment = {
  readonly id: string;
  readonly crop: 'tomato' | 'grape';
  /** The class the leaf model predicts, or a pest a farmer reports. */
  readonly forClass: string;
  readonly label: string;
  readonly mr: string;
  /** What the farmer does, in one line. */
  readonly action: string;
  readonly actionMr: string;
  readonly options: readonly Product[];
  /** Things to do that cost nothing and are not a spray. */
  readonly cultural: readonly string[];
  readonly culturalMr: readonly string[];
  /** How many days the farmer can wait before this costs yield. */
  readonly urgencyDays: number;
};

const P = (
  product: string,
  mr: string,
  perHa: number,
  unit: 'g' | 'ml',
  water: number,
  waitDays: number,
  group: string,
  page: number,
  rainSensitive = false,
): Product => ({ product, mr, perHa, unit, water, waitDays, group, page, rainSensitive });

export const TREATMENTS: readonly Treatment[] = [
  {
    id: 'tomato_late_blight',
    crop: 'tomato',
    forClass: 'tomato_late_blight',
    label: 'Tomato late blight (Phytophthora infestans)',
    mr: 'टोमॅटो: उशिरा येणारा करपा',
    action: 'Spray within 24 hours, in a dry window. Late blight doubles after every wet night.',
    actionMr: 'कोरडी वेळ बघून २४ तासांत फवारणी करा. ओल्या रात्रीनंतर करपा दुप्पट वाढतो.',
    options: [
      P('Cymoxanil 8% + Mancozeb 64% WP', 'सायमॉक्सानिल ८% + मॅन्कोझेब ६४% WP', 1500, 'g', 625, 10, 'FRAC 27 + M3', 6294),
      P('Mandipropamid 23.4% SC', 'मॅंडिप्रोपॅमिड २३.४% SC', 800, 'ml', 500, 5, 'FRAC 40', 2241),
      P('Mancozeb 75% WP', 'मॅन्कोझेब ७५% WP', 2000, 'g', 750, 15, 'FRAC M3', 2135, true),
    ],
    cultural: [
      'Pick off and bury the spotted leaves and fruit; do not leave them between the rows.',
      'Water at the base, never over the canopy, until the spots stop spreading.',
    ],
    culturalMr: [
      'डाग असलेली पाने व फळे काढून पुरून टाका; ओळींमध्ये टाकू नका.',
      'डाग थांबेपर्यंत झाडाच्या बुंध्याशी पाणी द्या, वरून फवारू नका.',
    ],
    urgencyDays: 1,
  },
  {
    id: 'tomato_early_blight',
    crop: 'tomato',
    forClass: 'tomato_early_blight',
    label: 'Tomato early blight (Alternaria solani)',
    mr: 'टोमॅटो: लवकर येणारा करपा (अल्टरनेरिया)',
    action: 'Spray in the next dry window, and keep two different groups in rotation.',
    actionMr: 'पुढच्या कोरड्या वेळेत फवारणी करा; दोन वेगळे गट आलटून पालटून वापरा.',
    options: [
      P('Azoxystrobin 23% SC', 'अॅझोक्सिस्ट्रोबिन २३% SC', 500, 'ml', 500, 3, 'FRAC 11', 94),
      P('Mancozeb 75% WG', 'मॅन्कोझेब ७५% WG', 1000, 'g', 500, 6, 'FRAC M3', 2072, true),
      P('Metiram 70% WG', 'मेटिराम ७०% WG', 2500, 'g', 625, 6, 'FRAC M3', 2443, true),
    ],
    cultural: [
      'Strip the lowest leaves that touch the soil: that is where the spores splash up from.',
      'Do not follow tomato with tomato or potato on this plot next season.',
    ],
    culturalMr: [
      'जमिनीला टेकणारी खालची पाने काढा; तिथूनच बीजाणू उडतात.',
      'या प्लॉटवर पुढच्या हंगामात टोमॅटो किंवा बटाटा घेऊ नका.',
    ],
    urgencyDays: 3,
  },
  {
    id: 'tomato_septoria',
    crop: 'tomato',
    forClass: 'tomato_septoria',
    label: 'Septoria leaf spot (Septoria lycopersici)',
    mr: 'टोमॅटो: सेप्टोरिया पानावरील ठिपके',
    action: 'Spray in the next dry window; remove the worst leaves first.',
    actionMr: 'पुढच्या कोरड्या वेळेत फवारणी करा; आधी जास्त बाधित पाने काढा.',
    options: [
      P('Azoxystrobin 25% + Boscalid 35% WG', 'अॅझोक्सिस्ट्रोबिन २५% + बॉस्कालिड ३५% WG', 500, 'g', 500, 10, 'FRAC 11 + 7', 4769),
      P('Mancozeb 75% WG', 'मॅन्कोझेब ७५% WG', 1000, 'g', 500, 6, 'FRAC M3', 2072, true),
    ],
    cultural: [
      'Burn or bury last season\u2019s tomato stubble; the fungus overwinters on it.',
      'Stake the plants so air moves through the row and leaves dry faster.',
    ],
    culturalMr: [
      'मागील हंगामाचे टोमॅटोचे अवशेष जाळा किंवा पुरा; बुरशी त्यावरच राहते.',
      'झाडांना आधार द्या म्हणजे हवा खेळती राहून पाने लवकर वाळतील.',
    ],
    urgencyDays: 4,
  },
  {
    id: 'tomato_leaf_mold',
    crop: 'tomato',
    forClass: 'tomato_leaf_mold',
    label: 'Tomato leaf mould (Passalora fulva)',
    mr: 'टोमॅटो: पानावरील बुरशी (लीफ मोल्ड)',
    action: 'Open the canopy so the leaves dry, then spray.',
    actionMr: 'पाने लवकर वाळावीत म्हणून फांद्या विरळ करा, मग फवारणी करा.',
    options: [
      P('Captan 75% WP', 'कॅप्टन ७५% WP', 1667, 'g', 1000, 6, 'FRAC M4', 349, true),
      P('Mancozeb 75% WG', 'मॅन्कोझेब ७५% WG', 1000, 'g', 500, 6, 'FRAC M3', 2072, true),
    ],
    cultural: [
      'This one lives on damp, still air: widen the spacing and thin the inner leaves.',
      'Water early in the day so the canopy is dry by evening.',
    ],
    culturalMr: [
      'दमट, बंद हवेत ही बुरशी वाढते: अंतर वाढवा व आतली पाने विरळ करा.',
      'सकाळी लवकर पाणी द्या म्हणजे संध्याकाळपर्यंत पाने कोरडी होतील.',
    ],
    urgencyDays: 4,
  },
  {
    id: 'tomato_bacterial_spot',
    crop: 'tomato',
    forClass: 'tomato_bacterial_spot',
    label: 'Bacterial leaf spot (Xanthomonas spp.)',
    mr: 'टोमॅटो: जिवाणूजन्य ठिपके',
    action: 'Copper, and stay out of the wet field: this one travels on hands and clothes.',
    actionMr: 'तांबेयुक्त फवारणी; ओल्या शेतात फिरू नका, हा हातापायांवरून पसरतो.',
    options: [
      P('Copper Hydroxide 61.41% WG', 'कॉपर हायड्रॉक्साईड ६१.४१% WG', 1250, 'g', 500, 3, 'FRAC M1', 981, true),
      P('Copper oxychloride 50% WP', 'कॉपर ऑक्सिक्लोराईड ५०% WP', 2500, 'g', 875, 0, 'FRAC M1', 891, true),
    ],
    cultural: [
      'Never work the rows while the leaves are wet; bacteria move on your hands and tools.',
      'Buy certified seed and treated seedlings: this usually arrives with the nursery.',
    ],
    culturalMr: [
      'पाने ओली असताना ओळींत काम करू नका; जिवाणू हातावरून व अवजारांवरून पसरतात.',
      'प्रमाणित बियाणे व प्रक्रिया केलेली रोपे वापरा; हा रोग बहुधा रोपवाटिकेतून येतो.',
    ],
    urgencyDays: 2,
  },
  {
    id: 'tomato_spider_mites',
    crop: 'tomato',
    forClass: 'tomato_spider_mites',
    label: 'Two-spotted spider mite (Tetranychus urticae)',
    mr: 'टोमॅटो: लाल कोळी (स्पायडर माईट)',
    action: 'Spray the underside of the leaves: that is where they sit.',
    actionMr: 'पानाच्या खालच्या बाजूने फवारणी करा; कोळी तिथेच असतो.',
    options: [
      P('Fenazaquin 10% EC', 'फेनाझाक्विन १०% EC', 1250, 'ml', 500, 7, 'IRAC 21A', 3204),
      P('Spiromesifen 22.9% SC', 'स्पायरोमेसिफेन २२.९% SC', 625, 'ml', 500, 3, 'IRAC 23', 6039),
      P('Abamectin 1.9% EC', 'अबामेक्टिन १.९% EC', 525, 'ml', 500, 3, 'IRAC 6', 83),
    ],
    cultural: [
      'Mites explode in hot, dusty, dry weather: wet the field road and keep dust off the crop.',
      'Do not spray a pyrethroid here; it kills the predatory mites and the problem gets worse.',
    ],
    culturalMr: [
      'उष्ण, धुळीच्या कोरड्या हवेत कोळी झपाट्याने वाढतो: बांधावरची धूळ कमी करा.',
      'इथे पायरेथ्रॉईड फवारू नका; ते मित्रकीटक मारते आणि प्रादुर्भाव वाढतो.',
    ],
    urgencyDays: 3,
  },
  {
    id: 'tomato_leaf_curl_virus',
    crop: 'tomato',
    forClass: 'tomato_leaf_curl_virus',
    label: 'Tomato leaf curl virus (whitefly-borne)',
    mr: 'टोमॅटो: पाने वाकडी होणारा विषाणू',
    action: 'No spray cures the virus. Pull the infected plants out and knock the whitefly down.',
    actionMr: 'विषाणूवर औषध नाही. बाधित झाडे उपटून टाका आणि पांढरी माशी आटोक्यात आणा.',
    options: [
      P('Diafenthiuron 50% WP', 'डायफेन्थियुरॉन ५०% WP', 600, 'g', 500, 5, 'IRAC 12A', 2710),
      P('Imidacloprid 17.8% SL', 'इमिडाक्लोप्रिड १७.८% SL', 175, 'ml', 500, 3, 'IRAC 4A', 4452),
    ],
    cultural: [
      'Uproot and burn the curled plants today; every day they stay, the whitefly carries it further.',
      'Yellow sticky traps at canopy height tell you whether the whitefly is still building.',
    ],
    culturalMr: [
      'वाकडी पाने असलेली झाडे आजच उपटून जाळा; ती राहिली तर माशी रोग पुढे नेते.',
      'पिकाच्या उंचीवर पिवळे चिकट सापळे लावा म्हणजे माशी वाढते आहे का कळेल.',
    ],
    urgencyDays: 1,
  },
  {
    id: 'tomato_mosaic_virus',
    crop: 'tomato',
    forClass: 'tomato_mosaic_virus',
    label: 'Tomato mosaic virus',
    mr: 'टोमॅटो: मोझेक विषाणू',
    action: 'No spray works. Remove the plants, and wash your hands and tools with soap.',
    actionMr: 'यावर फवारणी चालत नाही. झाडे काढा; हात व अवजारे साबणाने धुवा.',
    options: [],
    cultural: [
      'It spreads on hands, knives and tobacco: wash with soap before handling healthy plants.',
      'Take out the affected plants and do not compost them in the field.',
    ],
    culturalMr: [
      'हात, चाकू व तंबाखूवरून पसरतो: निरोगी झाडांना हात लावण्यापूर्वी साबणाने धुवा.',
      'बाधित झाडे काढून टाका; शेतातच कुजवू नका.',
    ],
    urgencyDays: 2,
  },
  {
    id: 'tomato_target_spot',
    crop: 'tomato',
    forClass: 'tomato_target_spot',
    label: 'Target spot (Corynespora cassiicola)',
    mr: 'टोमॅटो: टार्गेट स्पॉट',
    action: 'Spray in the next dry window and clear the fallen leaves.',
    actionMr: 'पुढच्या कोरड्या वेळेत फवारणी करा व गळलेली पाने काढा.',
    options: [
      P('Azoxystrobin 23% SC', 'अॅझोक्सिस्ट्रोबिन २३% SC', 500, 'ml', 500, 3, 'FRAC 11', 94),
      P('Mancozeb 75% WP', 'मॅन्कोझेब ७५% WP', 2000, 'g', 750, 15, 'FRAC M3', 2135, true),
    ],
    cultural: ['Clear fallen leaves from under the plants; the spores sit there.'],
    culturalMr: ['झाडाखाली गळलेली पाने काढा; बीजाणू तिथेच असतात.'],
    urgencyDays: 4,
  },
  {
    id: 'tomato_fruit_borer',
    crop: 'tomato',
    forClass: 'pest_fruit_borer',
    label: 'Fruit borer (Helicoverpa armigera)',
    mr: 'टोमॅटो: फळ पोखरणारी अळी',
    action: 'Spray at dusk, when the caterpillars come out to feed.',
    actionMr: 'संध्याकाळी फवारणी करा; तेव्हाच अळी बाहेर येऊन खाते.',
    options: [
      P('Chlorantraniliprole 18.5% SC', 'क्लोरँट्रानिलिप्रोल १८.५% SC', 150, 'ml', 500, 3, 'IRAC 28', 1272),
      P('Flubendiamide 20% WG', 'फ्लुबेंडामाईड २०% WG', 100, 'g', 440, 5, 'IRAC 28', 3792),
      P('Indoxacarb 14.5% SC', 'इंडोक्साकार्ब १४.५% SC', 450, 'ml', 450, 5, 'IRAC 22A', 4517),
    ],
    cultural: [
      'Pick out the bored fruit and destroy it; one larva moves from fruit to fruit.',
      'Pheromone traps at 5 per acre tell you when the moths arrive, before the damage.',
    ],
    culturalMr: [
      'पोखरलेली फळे काढून नष्ट करा; एक अळी अनेक फळांत जाते.',
      'एकरी ५ कामगंध सापळे लावा; नुकसान दिसण्याआधीच पतंग आल्याचे कळते.',
    ],
    urgencyDays: 2,
  },
  {
    id: 'grape_downy_mildew',
    crop: 'grape',
    forClass: 'grape_leaf_blight',
    label: 'Grape downy mildew (Plasmopara viticola)',
    mr: 'द्राक्ष: डाउनी मिल्ड्यू (केवडा)',
    action: 'Spray before the next wet night. Downy mildew needs free water on the leaf to infect.',
    actionMr: 'पुढच्या ओल्या रात्रीआधी फवारणी करा. पानावर पाणी राहिले की केवडा लागतो.',
    options: [
      P('Mandipropamid 23.4% SC', 'मॅंडिप्रोपॅमिड २३.४% SC', 800, 'ml', 750, 5, 'FRAC 40', 2229),
      P('Metiram 70% WG', 'मेटिराम ७०% WG', 2000, 'g', 625, 7, 'FRAC M3', 2462, true),
      P('Cyazofamid 34.5% SC', 'सायझोफॅमिड ३४.५% SC', 200, 'ml', 500, 7, 'FRAC 21', 1138),
    ],
    cultural: [
      'Export consignments are tested for residue: keep to the waiting period on the label, to the day.',
      'Pull the leaves around the bunches so the canopy dries before dark.',
    ],
    culturalMr: [
      'निर्यातीच्या मालाची उर्वरित अंश तपासणी होते: लेबलवरील प्रतीक्षा कालावधी दिवसागणिक पाळा.',
      'घडाभोवतीची पाने काढा म्हणजे अंधार पडण्याआधी पाने वाळतील.',
    ],
    urgencyDays: 1,
  },
  {
    id: 'grape_black_rot',
    crop: 'grape',
    forClass: 'grape_black_rot',
    label: 'Grape anthracnose / black rot',
    mr: 'द्राक्ष: करपा (अँथ्रॅकनोज)',
    action: 'Spray, and cut out the mummified berries still hanging on the vine.',
    actionMr: 'फवारणी करा आणि वेलीवरची सुकलेली फळे काढून टाका.',
    options: [
      P('Chlorothalonil 75% WP', 'क्लोरोथॅलोनिल ७५% WP', 2000, 'g', 1000, 15, 'FRAC M5', 746, true),
      P('Carbendazim 50% WP', 'कार्बेन्डाझिम ५०% WP', 300, 'g', 600, 7, 'FRAC 1', 569),
    ],
    cultural: ['Cut out and burn the dried, shrivelled berries; they carry the fungus to next season.'],
    culturalMr: ['सुकलेली, आकसलेली फळे काढून जाळा; तीच बुरशी पुढच्या हंगामात नेतात.'],
    urgencyDays: 3,
  },
  {
    id: 'grape_esca',
    crop: 'grape',
    forClass: 'grape_esca',
    label: 'Esca / measles (trunk disease)',
    mr: 'द्राक्ष: एस्का (खोडाचा रोग)',
    action: 'No spray reaches this one. It is a trunk disease; mark the vine and call the officer.',
    actionMr: 'यावर फवारणी पोहोचत नाही. हा खोडाचा रोग आहे; वेल खुणा करा व अधिकाऱ्यांना कळवा.',
    options: [],
    cultural: [
      'Mark the vine and prune it last, so the pruning blade does not carry it down the row.',
      'Seal big pruning cuts; the fungus enters through fresh wounds in the wood.',
    ],
    culturalMr: [
      'वेलीवर खूण करा व तिची छाटणी सर्वात शेवटी करा, म्हणजे कात्रीतून रोग पसरणार नाही.',
      'मोठ्या छाटणीच्या जखमा बुजवा; बुरशी ताज्या जखमेतूनच आत जाते.',
    ],
    urgencyDays: 7,
  },
];

export const HEALTHY_CLASSES = new Set(['tomato_healthy', 'grape_healthy']);

export const CLASS_LABELS: Readonly<Record<string, { en: string; mr: string }>> = {
  tomato_healthy: { en: 'Healthy tomato leaf', mr: 'निरोगी टोमॅटो पान' },
  grape_healthy: { en: 'Healthy grape leaf', mr: 'निरोगी द्राक्ष पान' },
  tomato_late_blight: { en: 'Tomato late blight', mr: 'टोमॅटो: उशिरा करपा' },
  tomato_early_blight: { en: 'Tomato early blight', mr: 'टोमॅटो: लवकर करपा' },
  tomato_septoria: { en: 'Septoria leaf spot', mr: 'सेप्टोरिया ठिपके' },
  tomato_leaf_mold: { en: 'Tomato leaf mould', mr: 'पानावरील बुरशी' },
  tomato_bacterial_spot: { en: 'Bacterial leaf spot', mr: 'जिवाणूजन्य ठिपके' },
  tomato_spider_mites: { en: 'Two-spotted spider mite', mr: 'लाल कोळी' },
  tomato_target_spot: { en: 'Target spot', mr: 'टार्गेट स्पॉट' },
  tomato_leaf_curl_virus: { en: 'Tomato leaf curl virus', mr: 'पाने वाकडी करणारा विषाणू' },
  tomato_mosaic_virus: { en: 'Tomato mosaic virus', mr: 'मोझेक विषाणू' },
  grape_black_rot: { en: 'Grape anthracnose / black rot', mr: 'द्राक्ष करपा' },
  grape_esca: { en: 'Grape esca (trunk)', mr: 'द्राक्ष एस्का' },
  grape_leaf_blight: { en: 'Grape downy mildew / leaf blight', mr: 'द्राक्ष केवडा' },
  pest_fruit_borer: { en: 'Fruit borer', mr: 'फळ अळी' },
};

/** The FRAC/IRAC group printed on the label, by product name. */
export const groupOf = (product: string): string =>
  TREATMENTS.flatMap((t) => t.options).find((o) => o.product === product)?.group ?? product;

export const treatmentFor = (cls: string): Treatment | undefined =>
  TREATMENTS.find((t) => t.forClass === cls);

/**
 * Nutrient advice. The dose is the state recommendation for hybrid tomato, split across the season;
 * the symptoms are what a farmer can actually see in the field. A deficiency read off a leaf photo is
 * a prompt to check, never a soil test: the screen says so.
 *
 * Source: Mahatma Phule Krishi Vidyapeeth, Rahuri, recommendation for semi-determinate hybrid tomato:
 * 20 t farmyard manure and 300:150:150 kg N:P2O5:K2O per hectare.
 */
export type Nutrient = {
  readonly id: string;
  readonly label: string;
  readonly mr: string;
  readonly looksLike: string;
  readonly looksLikeMr: string;
  readonly correction: string;
  readonly correctionMr: string;
  readonly perAcre: string;
};

export const NUTRIENTS: readonly Nutrient[] = [
  {
    id: 'nitrogen',
    label: 'Nitrogen',
    mr: 'नत्र (N)',
    looksLike: 'The oldest, lowest leaves go pale green then yellow, evenly, while the tip stays green.',
    looksLikeMr: 'सर्वात जुनी, खालची पाने सारखी पिवळी पडतात; शेंडा हिरवाच राहतो.',
    correction: 'Split urea through the drip over the next two irrigations, not in one dose.',
    correctionMr: 'पुढील दोन पाण्यांत ठिबकमधून युरिया विभागून द्या, एकदम नको.',
    perAcre: '26 kg urea per acre per split (120 kg N/ha season total, MPKV)',
  },
  {
    id: 'potassium',
    label: 'Potassium',
    mr: 'पालाश (K)',
    looksLike: 'Older leaves scorch and curl at the edge while the middle of the leaf stays green.',
    looksLikeMr: 'जुन्या पानांच्या कडा करपतात व वळतात; मधला भाग हिरवा राहतो.',
    correction: 'Potassium through the drip at fruit set; this one shows up right when the fruit is filling.',
    correctionMr: 'फळधारणेच्या वेळी ठिबकमधून पालाश द्या; फळ भरताना हीच कमतरता दिसते.',
    perAcre: '20 kg MOP per acre per split (60 kg K2O/ha, MPKV)',
  },
  {
    id: 'magnesium',
    label: 'Magnesium',
    mr: 'मॅग्नेशियम (Mg)',
    looksLike: 'Yellow between the veins of older leaves, with the veins themselves staying dark green.',
    looksLikeMr: 'जुन्या पानांत शिरांमधली जागा पिवळी, शिरा मात्र गडद हिरव्या.',
    correction: 'Magnesium sulphate as a foliar spray, 10 g per litre, on a cloudy morning.',
    correctionMr: 'मॅग्नेशियम सल्फेट १० ग्रॅम प्रति लिटर, ढगाळ सकाळी फवारा.',
    perAcre: '2 kg magnesium sulphate per acre as a spray',
  },
  {
    id: 'calcium',
    label: 'Calcium (blossom end rot)',
    mr: 'कॅल्शियम (फळाचे टोक सडणे)',
    looksLike: 'A sunken black patch at the bottom of the fruit, worst when watering has been uneven.',
    looksLikeMr: 'फळाच्या खालच्या टोकाला काळा खड्डा; पाणी अनियमित असल्यास जास्त.',
    correction: 'Even irrigation matters more than calcium here. Keep the drip regular, then spray calcium nitrate.',
    correctionMr: 'इथे कॅल्शियमपेक्षा नियमित पाणी महत्त्वाचे. ठिबक नियमित ठेवा, मग कॅल्शियम नायट्रेट फवारा.',
    perAcre: '4 g calcium nitrate per litre as a spray, twice, a week apart',
  },
];
