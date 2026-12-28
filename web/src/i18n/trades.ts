import type { Locale } from "./config";

export const TRADE_SLUGS = ["hvac", "plumbing", "electrical", "roofing", "remodeling"] as const;
export type TradeSlug = (typeof TRADE_SLUGS)[number];

type Line = [name: string, qty: string, total: number];
export type TradePage = {
  seoTitle: string; seoDescription: string; eyebrow: string; h1: string; sub: string; cta: string;
  pains: { title: string; body: string }[];
  example: { title: string; say: string; tiers: { name: string; total: number }[]; lines: Line[] };
  features: { title: string; body: string }[];
  faq: { q: string; a: string }[];
};

const EN: Record<TradeSlug, TradePage> = {
  hvac: {
    seoTitle: "HVAC estimate and quoting app with AI", seoDescription: "Quote AC and furnace replacements from a voice note or a photo of the nameplate. Good-better-best options, e-signature and deposit in one link.",
    eyebrow: "For HVAC contractors", h1: "Quote the AC swap before you leave the driveway.",
    sub: "Say the job or snap the nameplate. FieldQuote reads the tonnage, builds repair vs replace options from your price book, and your customer signs and pays the deposit from their phone.",
    cta: "Start free as an HVAC contractor",
    pains: [
      { title: "Evenings lost to estimates", body: "No more typing up three system options after a 12-hour day in attics." },
      { title: "The other guy quotes first", body: "Homeowners with a dead AC in July sign the first clear quote they get." },
      { title: "Repair or replace?", body: "Show both side by side so the customer chooses, not you." },
    ],
    example: { title: "AC replacement, 3 ton", say: "\"Carrier 3 ton condenser is shot, replace condenser and coil, new 25 ft line set, about 6 hours, add a smart thermostat.\"",
      tiers: [{ name: "Good: 14 SEER", total: 5890 }, { name: "Better: 16 SEER", total: 7240 }, { name: "Best: heat pump", total: 9480 }],
      lines: [["3 ton 16 SEER condenser", "1", 2835], ["Evaporator coil 3 ton", "1", 878], ["Line set 3/8 × 3/4, 25 ft", "1", 189], ["Refrigerant R-410A", "3 lb", 255], ["Labor: HVAC technician", "6 hr", 750]] },
    features: [
      { title: "Reads the nameplate", body: "A photo of the data plate gives model, tonnage and age, so you quote the right size every time." },
      { title: "Maintenance plans as add-ons", body: "Offer a service plan or duct cleaning as a tick-box the customer adds themselves." },
      { title: "Follows up for you", body: "No answer in 2 days? A polite text goes out between 9 and 7, and stops when they sign." },
    ],
    faq: [
      { q: "Can it price from my supplier costs?", a: "Yes. Your price book holds your cost and price or margin for every unit, coil and part. The AI only picks items and quantities." },
      { q: "Does it handle service calls too?", a: "Yes: diagnostic fee, parts and labor on one quote, approved and paid on the spot." },
      { q: "What about financing?", a: "The quote shows the deposit due today. Financing links can be added in the scope or terms." },
    ],
  },
  plumbing: {
    seoTitle: "Plumbing estimate app: quotes from a voice note", seoDescription: "Water heaters, re-pipes and fixtures quoted in minutes from your own price book. Client signs and pays the deposit from a link.",
    eyebrow: "For plumbing contractors", h1: "Water heater quoted, signed and deposit paid in one visit.",
    sub: "Talk through the job or photograph the old tank's label. FieldQuote counts fixtures and pipe runs, prices them from your book, and gives your customer tank vs tankless options to sign on the spot.",
    cta: "Start free as a plumber",
    pains: [
      { title: "Callbacks to send a price", body: "Quote while you're still in the basement instead of promising to email tonight." },
      { title: "Per-foot math", body: "Pipe runs, fittings and fixtures add up correctly every time, with your margin." },
      { title: "Surprise extras", body: "Found rotten shutoffs? Add a change order the customer signs before you do the work." },
    ],
    example: { title: "Water heater replacement, 50 gal", say: "\"Old 40 gallon gas tank is leaking. Replace with 50 gallon, new shutoff and expansion tank, haul away, permit, 4 hours.\"",
      tiers: [{ name: "Good: 50 gal tank", total: 2390 }, { name: "Better: 50 gal + expansion", total: 2780 }, { name: "Best: tankless", total: 4650 }],
      lines: [["Water heater 50 gal gas", "1", 1283], ["Shutoff valve", "2", 130], ["Labor: plumber", "4 hr", 460], ["Haul-away", "1", 150], ["Permit", "1", 200]] },
    features: [
      { title: "Reads labels and counts fixtures", body: "Gallons and fuel type from the tank label; fixtures and runs from photos of the bathroom." },
      { title: "Drain jobs in one tap", body: "Snake vs hydro-jet as two options so the customer picks the level of fix." },
      { title: "Get paid before you leave", body: "Invoice the balance with the deposit already credited, paid from a link by card or bank." },
    ],
    faq: [
      { q: "Can I quote per foot of pipe?", a: "Yes. Any unit works: ft, ea, hr, fixture. The AI fills quantities and you confirm measured ones." },
      { q: "Emergency calls?", a: "Use a service-call fee and labor rate in your price book; the quote is ready in a minute." },
      { q: "Do my techs need training?", a: "If they can record a voice note, they can quote. You control prices in the price book." },
    ],
  },
  electrical: {
    seoTitle: "Electrical estimating app: panels, EV chargers, rewires", seoDescription: "Quote panel upgrades and EV chargers from a photo of the panel. Permits, labor and materials priced from your book; e-signature and deposit included.",
    eyebrow: "For electrical contractors", h1: "Panel upgrade quoted from one photo of the panel.",
    sub: "Snap the panel label and say the job. FieldQuote reads amps and spaces, counts the circuits and outlets, adds permit and labor, and sends a clean quote your customer signs on their phone.",
    cta: "Start free as an electrician",
    pains: [
      { title: "Site visit, then a week of silence", body: "Leave with a signed quote and a deposit instead of a to-do list." },
      { title: "Underquoted wire runs", body: "Runs come with the route and slack written down, so you can check them before you send." },
      { title: "EV charger requests everywhere", body: "A ready template: charger, circuit, run length, permit, labor." },
    ],
    example: { title: "200A panel upgrade + EV charger", say: "\"100 amp Square D panel, full. Upgrade to 200 amp, add a 60 amp circuit for a Level 2 charger, 35 ft run to the garage.\"",
      tiers: [{ name: "Good: panel only", total: 3150 }, { name: "Better: panel + EV circuit", total: 4380 }, { name: "Best: + surge protection", total: 4775 }],
      lines: [["Panel upgrade 200A", "1", 1890], ["EV charger Level 2", "1", 743], ["Romex 6/3", "39 ft", 137], ["Labor: electrician", "9 hr", 1080], ["Permit", "1", 250]] },
    features: [
      { title: "Reads the panel", body: "Amps, brand and free spaces from the label; breaker count from the photo." },
      { title: "Runs with their working", body: "Every derived length shows how it was measured, so you confirm before the quote goes out." },
      { title: "Change orders on site", body: "Found aluminum wiring? Add it, the customer signs, and it lands on the invoice." },
    ],
    faq: [
      { q: "Can it quote commercial work?", a: "It's built for residential and light commercial service jobs. Large bids with takeoffs are better in a full estimating suite." },
      { q: "Are permits included?", a: "Add permits as fee items in your price book; the AI includes them when the job needs one." },
      { q: "Can techs see my margins?", a: "Techs can quote; costs and margins are visible in the app but never to the customer." },
    ],
  },
  roofing: {
    seoTitle: "Roofing estimate app: roof squares from photos", seoDescription: "Measure roof squares, pitch and waste from photos and notes, price from your book, and get the homeowner's signature and deposit the same day.",
    eyebrow: "For roofing contractors", h1: "Roof measured, priced and signed while you're still on the ladder.",
    sub: "Photograph the roof and your sketch. FieldQuote works out squares with pitch and waste, shows exactly how it measured, and builds repair, overlay and full replacement options for the homeowner to sign.",
    cta: "Start free as a roofer",
    pains: [
      { title: "Storm season backlog", body: "Hundreds of inspections, and every quote typed by hand at night." },
      { title: "Measurement mistakes", body: "Wrong squares cost you the margin. Every number shows its basis, and you confirm it before sending." },
      { title: "Insurance and upgrades", body: "Base scope plus upgrades (ice and water, ridge vent) as add-ons the homeowner picks." },
    ],
    example: { title: "Full replacement, 28 squares", say: "\"Two-story gable, two planes about 40 by 30, 6/12 pitch, one layer to tear off, replace 4 sheets of decking, 3 pipe boots.\"",
      tiers: [{ name: "Good: 3-tab", total: 14100 }, { name: "Better: architectural", total: 16950 }, { name: "Best: + ice and water, ridge vent", total: 18900 }],
      lines: [["Architectural shingles", "28.0 sq", 4536], ["Tear-off and disposal", "28.0 sq", 2660], ["Synthetic underlayment", "28.0 sq", 680], ["Plywood decking", "4 sheet", 440], ["Labor: roofing crew", "64 hr", 5440]] },
    features: [
      { title: "Squares from photos", body: "Planes, pitch factor and 10-15% waste, with the reference used for scale written next to the number." },
      { title: "Upgrades as add-ons", body: "Ice and water shield, ridge vent and gutters as tick-boxes that lift the ticket." },
      { title: "Job costing per roof", body: "Log the dumpster, materials and crew hours to see what each job really made." },
    ],
    faq: [
      { q: "How accurate are photo measurements?", a: "Each one has a confidence and the method used. Low confidence means measure it yourself; nothing is sent until you confirm." },
      { q: "Can I use my aerial report numbers?", a: "Yes. Type or say the squares and they're used as given, no estimating needed." },
      { q: "Insurance jobs?", a: "Put the insurer's scope in the notes; the quote follows it and adds upgrades as options." },
    ],
  },
  remodeling: {
    seoTitle: "Remodeling estimate app for kitchens and baths", seoDescription: "Kitchen and bathroom remodel quotes by the square foot from photos and notes. Good-better-best finishes, change orders and job costing.",
    eyebrow: "For remodeling contractors", h1: "Kitchen and bath quotes with three finish levels, in minutes.",
    sub: "Walk the room recording notes and photos. FieldQuote works out floor and wall areas, prices demo, drywall, tile and cabinets from your book, and lets the client pick standard, mid or premium finishes.",
    cta: "Start free as a remodeler",
    pains: [
      { title: "Long proposals, slow answers", body: "Clients wait a week for a 10-page quote. Send a clear one the same day." },
      { title: "Scope creep", body: "Every extra becomes a signed change order with its price, before the work." },
      { title: "Margins vanish mid-job", body: "Track materials and crew hours against the budget as you go." },
    ],
    example: { title: "Bathroom remodel, 64 sq ft", say: "\"Gut the hall bath, 8 by 8 floor, tile shower surround, new 36 inch vanity, LVP outside the shower, paint, about 5 days.\"",
      tiers: [{ name: "Good: standard finishes", total: 11800 }, { name: "Better: porcelain + quartz", total: 14650 }, { name: "Best: custom tile + vanity", total: 18900 }],
      lines: [["Demolition", "64 sq ft", 384], ["Porcelain tile installed", "70 sq ft", 1260], ["Shower tile surround", "1", 3800], ["Bathroom vanity 36 in", "1", 950], ["Labor: carpenter", "40 hr", 3800]] },
    features: [
      { title: "Areas from the walk-through", body: "Floor and wall areas with doors and windows taken out and waste added, each confirmed by you." },
      { title: "Finish levels as options", body: "Standard, mid and premium in one proposal so clients choose up instead of shopping around." },
      { title: "Change orders that get signed", body: "Client approves extras on their phone; they flow into the final invoice." },
    ],
    faq: [
      { q: "Can I add allowances?", a: "Yes. Add allowance lines (fixtures, tile) in your price book and adjust per job." },
      { q: "Progress payments?", a: "Take a deposit at signing, record progress payments, and invoice the balance." },
      { q: "Do clients see my costs?", a: "Never. They see prices and totals only." },
    ],
  },
};

const AR: Record<TradeSlug, TradePage> = {
  hvac: {
    seoTitle: "تطبيق عروض أسعار التكييف بالذكاء الاصطناعي", seoDescription: "جهّز عروض تغيير المكيفات من ملاحظة صوتية أو صورة لوحة البيانات. خيارات جيد وأفضل والأفضل، وتوقيع ودفعة مقدمة من رابط واحد.",
    eyebrow: "لمقاولي التكييف والتبريد", h1: "عرض تغيير المكيف جاهز قبل أن تغادر الموقع.",
    sub: "صف العمل أو صوّر لوحة بيانات الوحدة. يقرأ FieldQuote الطن ويبني خياري الإصلاح والاستبدال من قائمة أسعارك، ويوقّع عميلك ويدفع المقدّم من جواله.",
    cta: "ابدأ مجاناً كمقاول تكييف",
    pains: [
      { title: "سهر على العروض", body: "لا مزيد من كتابة ثلاثة خيارات بعد يوم عمل طويل على الأسطح." },
      { title: "المنافس يرسل أولاً", body: "صاحب البيت مع مكيف متعطل في الصيف يوقّع أول عرض واضح يصله." },
      { title: "إصلاح أم استبدال؟", body: "اعرض الخيارين جنباً إلى جنب ليختار العميل بنفسه." },
    ],
    example: { title: "تغيير مكيف 3 طن", say: "\"الوحدة الخارجية 3 طن متعطلة، تغيير الوحدة والكويل، مواسير جديدة 8 أمتار، حوالي 6 ساعات، مع ثرموستات ذكي.\"",
      tiers: [{ name: "جيد: كفاءة عادية", total: 22100 }, { name: "أفضل: كفاءة عالية", total: 27150 }, { name: "الأفضل: مضخة حرارية", total: 35550 }],
      lines: [["وحدة خارجية 3 طن", "1", 10630], ["كويل داخلي 3 طن", "1", 3290], ["مواسير نحاس 8 م", "1", 710], ["فريون R-410A", "3 رطل", 960], ["عمالة فني تكييف", "6 س", 2100]] },
    features: [
      { title: "يقرأ لوحة البيانات", body: "صورة اللوحة تعطي الموديل والطن والعمر لتسعّر المقاس الصحيح دائماً." },
      { title: "عقود الصيانة كإضافات", body: "اعرض عقد صيانة أو تنظيف مجاري كخيار يضيفه العميل بنفسه." },
      { title: "يتابع عنك", body: "لم يرد العميل خلال يومين؟ تُرسل رسالة لطيفة بين 9 صباحاً و7 مساءً وتتوقف عند التوقيع." },
    ],
    faq: [
      { q: "هل يسعّر من تكلفة موردي؟", a: "نعم. قائمة أسعارك تحفظ التكلفة والسعر أو الهامش لكل وحدة وقطعة. الذكاء الاصطناعي يختار البنود والكميات فقط." },
      { q: "وزيارات الصيانة؟", a: "نعم: رسوم الكشف والقطع والعمالة في عرض واحد يُعتمد ويُدفع فوراً." },
      { q: "هل يدعم الريال وضريبة القيمة المضافة؟", a: "نعم، العروض بالريال مع ضريبة 15% وتظهر بالعربية للعميل." },
    ],
  },
  plumbing: {
    seoTitle: "تطبيق عروض أسعار السباكة من ملاحظة صوتية", seoDescription: "سخانات وتمديدات وأدوات صحية تُسعّر في دقائق من قائمة أسعارك. يوقّع العميل ويدفع المقدّم من رابط.",
    eyebrow: "لمقاولي السباكة", h1: "عرض السخان جاهز وموقّع ومدفوع المقدّم في زيارة واحدة.",
    sub: "صف العمل أو صوّر ملصق السخان القديم. يعد FieldQuote الأدوات الصحية والتمديدات ويسعّرها من قائمتك، ويعطي عميلك خيار الخزان أو الفوري ليوقّع فوراً.",
    cta: "ابدأ مجاناً كمقاول سباكة",
    pains: [
      { title: "اتصالات لاحقة لإرسال السعر", body: "سعّر وأنت ما زلت في الموقع بدل الوعد بالإرسال مساءً." },
      { title: "حسابات المتر", body: "التمديدات والقطع والأدوات تُجمع بدقة كل مرة مع هامشك." },
      { title: "مفاجآت أثناء العمل", body: "وجدت محابس تالفة؟ أضف أمر تغيير يوقّعه العميل قبل التنفيذ." },
    ],
    example: { title: "تغيير سخان 190 لتر", say: "\"السخان القديم يسرّب. تغييره بسخان 190 لتر، محابس جديدة، إزالة القديم، حوالي 4 ساعات.\"",
      tiers: [{ name: "جيد: سخان خزان", total: 4480 }, { name: "أفضل: خزان + خزان تمدد", total: 5210 }, { name: "الأفضل: سخان فوري", total: 8710 }],
      lines: [["سخان 190 لتر", "1", 2405], ["محبس", "2", 245], ["عمالة سباك", "4 س", 1290], ["إزالة القديم", "1", 280]] },
    features: [
      { title: "يقرأ الملصقات ويعد الأدوات", body: "السعة ونوع الطاقة من الملصق، والأدوات والتمديدات من صور الحمام." },
      { title: "تسليك بنقرة", body: "التسليك العادي أو بضغط الماء كخيارين يختار العميل بينهما." },
      { title: "حصّل قبل أن تغادر", body: "فاتورة المتبقي مع خصم المقدّم، تُدفع من رابط." },
    ],
    faq: [
      { q: "هل أسعّر بالمتر؟", a: "نعم، أي وحدة: متر، قطعة، ساعة. الذكاء الاصطناعي يملأ الكميات وتؤكد أنت المقاسة." },
      { q: "الطوارئ؟", a: "ضع رسوم الزيارة وسعر الساعة في قائمتك، والعرض جاهز خلال دقيقة." },
      { q: "هل يحتاج الفنيون تدريباً؟", a: "إذا استطاع تسجيل ملاحظة صوتية يستطيع التسعير. وأنت تتحكم بالأسعار." },
    ],
  },
  electrical: {
    seoTitle: "تطبيق عروض أسعار الكهرباء: لوحات وشواحن سيارات", seoDescription: "سعّر تحديث اللوحات وشواحن السيارات من صورة اللوحة. التصاريح والعمالة والمواد من قائمتك مع توقيع ومقدّم.",
    eyebrow: "لمقاولي الكهرباء", h1: "عرض تحديث اللوحة من صورة واحدة للوحة.",
    sub: "صوّر ملصق اللوحة وصف العمل. يقرأ FieldQuote الأمبير والمخارج ويعد الدوائر، ويضيف التصريح والعمالة، ويرسل عرضاً واضحاً يوقّعه عميلك من جواله.",
    cta: "ابدأ مجاناً ككهربائي",
    pains: [
      { title: "زيارة ثم أسبوع صمت", body: "غادر بعرض موقّع ومقدّم بدل قائمة مهام." },
      { title: "تمديدات مسعّرة بأقل من حقها", body: "الأطوال تأتي مع المسار والزيادة مكتوبة لتراجعها قبل الإرسال." },
      { title: "طلبات شواحن السيارات", body: "قالب جاهز: الشاحن والدائرة وطول التمديد والتصريح والعمالة." },
    ],
    example: { title: "تحديث لوحة 200 أمبير + شاحن سيارة", say: "\"لوحة 100 أمبير ممتلئة. تحديث إلى 200 أمبير ودائرة 60 أمبير لشاحن، تمديد 11 متراً للكراج.\"",
      tiers: [{ name: "جيد: اللوحة فقط", total: 11810 }, { name: "أفضل: لوحة + دائرة الشاحن", total: 16430 }, { name: "الأفضل: + حماية من التيار", total: 17900 }],
      lines: [["تحديث لوحة 200 أمبير", "1", 7090], ["شاحن سيارة المستوى 2", "1", 2790], ["كابل 6 مم", "12 م", 510], ["عمالة كهربائي", "9 س", 4050]] },
    features: [
      { title: "يقرأ اللوحة", body: "الأمبير والعلامة والمخارج الفارغة من الملصق، وعدد القواطع من الصورة." },
      { title: "أطوال مع طريقة حسابها", body: "كل طول محسوب يظهر كيف قيس لتؤكده قبل الإرسال." },
      { title: "أوامر تغيير في الموقع", body: "وجدت أسلاكاً قديمة؟ أضفها ويوقّع العميل وتدخل الفاتورة." },
    ],
    faq: [
      { q: "هل يصلح للمشاريع التجارية؟", a: "مصمم لأعمال الصيانة السكنية والتجارية الخفيفة. المناقصات الكبيرة أنسب لبرامج الحصر المتخصصة." },
      { q: "التصاريح؟", a: "أضفها كرسوم في قائمتك ويضيفها الذكاء الاصطناعي عند الحاجة." },
      { q: "هل يرى العميل هامشي؟", a: "أبداً. يرى الأسعار والإجماليات فقط." },
    ],
  },
  roofing: {
    seoTitle: "تطبيق عروض أسعار الأسقف والعزل من الصور", seoDescription: "احسب مساحة السطح والميل والهدر من الصور والملاحظات، وسعّر من قائمتك، واحصل على توقيع المالك والمقدّم في اليوم نفسه.",
    eyebrow: "لمقاولي الأسقف والعزل", h1: "السطح مقاس ومسعّر وموقّع وأنت ما زلت في الموقع.",
    sub: "صوّر السطح والمخطط. يحسب FieldQuote المساحة مع الميل والهدر ويوضح كيف قاسها، ويبني خيارات الإصلاح والعزل والتجديد الكامل ليوقّعها المالك.",
    cta: "ابدأ مجاناً كمقاول أسقف",
    pains: [
      { title: "ضغط المواسم", body: "معاينات كثيرة وكل عرض يُكتب يدوياً ليلاً." },
      { title: "أخطاء القياس", body: "المساحة الخاطئة تأكل هامشك. كل رقم يظهر أساسه وتؤكده قبل الإرسال." },
      { title: "الإضافات", body: "النطاق الأساسي مع الإضافات كخيارات يختارها المالك." },
    ],
    example: { title: "عزل سطح كامل 260 م²", say: "\"سطح فيلا مسطح حوالي 16 في 16 متراً، إزالة العزل القديم، عزل مائي وحراري جديد، مع تصريف المياه.\"",
      tiers: [{ name: "جيد: عزل مائي", total: 31500 }, { name: "أفضل: مائي + حراري", total: 42300 }, { name: "الأفضل: مع ضمان 10 سنوات", total: 49800 }],
      lines: [["إزالة العزل القديم", "260 م²", 6240], ["عزل مائي", "260 م²", 13000], ["عزل حراري", "260 م²", 10400], ["عمالة فريق الأسقف", "64 س", 10240]] },
    features: [
      { title: "المساحة من الصور", body: "الأسطح ومعامل الميل وهدر 10-15% مع المرجع المستخدم للقياس بجانب الرقم." },
      { title: "الإضافات كخيارات", body: "العزل الحراري والتصريف والضمان كخيارات ترفع قيمة العمل." },
      { title: "تكلفة كل سطح", body: "سجّل الحاوية والمواد وساعات الفريق لتعرف ربح كل عمل." },
    ],
    faq: [
      { q: "ما دقة القياس من الصور؟", a: "كل قياس له درجة ثقة والطريقة المستخدمة. الثقة المنخفضة تعني قِس بنفسك، ولا يُرسل شيء قبل تأكيدك." },
      { q: "هل أستخدم قياساتي؟", a: "نعم. اكتب أو قل المساحة وتُستخدم كما هي." },
      { q: "الضمانات؟", a: "أضف الضمان كبند أو إضافة في قائمة أسعارك." },
    ],
  },
  remodeling: {
    seoTitle: "تطبيق عروض أسعار الترميم للمطابخ والحمامات", seoDescription: "عروض ترميم المطابخ والحمامات بالمتر المربع من الصور والملاحظات. خيارات تشطيب، أوامر تغيير وتكلفة العمل.",
    eyebrow: "لمقاولي الترميم والتشطيب", h1: "عروض المطابخ والحمامات بثلاثة مستويات تشطيب في دقائق.",
    sub: "تجوّل في الغرفة وسجّل ملاحظاتك وصورك. يحسب FieldQuote مساحات الأرض والجدران، ويسعّر الهدم والجبس والبلاط والخزائن من قائمتك، ويختار العميل مستوى التشطيب.",
    cta: "ابدأ مجاناً كمقاول ترميم",
    pains: [
      { title: "عروض طويلة وردود بطيئة", body: "العملاء ينتظرون أسبوعاً لعرض من 10 صفحات. أرسل عرضاً واضحاً في اليوم نفسه." },
      { title: "توسّع النطاق", body: "كل إضافة تصبح أمر تغيير موقّعاً بسعره قبل التنفيذ." },
      { title: "الهامش يضيع أثناء العمل", body: "تابع المواد وساعات الفريق مقابل الميزانية أولاً بأول." },
    ],
    example: { title: "ترميم حمام 6 م²", say: "\"هدم الحمام بالكامل، أرضية 2.5 في 2.5 متر، بلاط جدران الدش، مغسلة 90 سم، دهان، حوالي 5 أيام.\"",
      tiers: [{ name: "جيد: تشطيب عادي", total: 18900 }, { name: "أفضل: بورسلان وكوارتز", total: 23400 }, { name: "الأفضل: تشطيب فاخر", total: 30200 }],
      lines: [["هدم", "6 م²", 1440], ["بلاط بورسلان مركب", "7 م²", 4720], ["تكسية جدران الدش", "1", 14250], ["مغسلة 90 سم", "1", 3560]] },
    features: [
      { title: "المساحات من الجولة", body: "مساحات الأرض والجدران بعد طرح الأبواب والنوافذ وإضافة الهدر، وتؤكدها أنت." },
      { title: "مستويات التشطيب كخيارات", body: "عادي ومتوسط وفاخر في عرض واحد ليختار العميل الأعلى بدل البحث عن غيرك." },
      { title: "أوامر تغيير موقّعة", body: "يعتمد العميل الإضافات من جواله وتدخل الفاتورة النهائية." },
    ],
    faq: [
      { q: "هل أضيف مبالغ تقديرية؟", a: "نعم. أضف بنود تقديرية للأدوات والبلاط وعدّلها لكل عمل." },
      { q: "الدفعات المرحلية؟", a: "خذ مقدّماً عند التوقيع وسجّل الدفعات المرحلية وأصدر فاتورة المتبقي." },
      { q: "هل يرى العملاء تكاليفي؟", a: "أبداً. يرون الأسعار والإجماليات فقط." },
    ],
  },
};

export const tradePage = (locale: Locale, slug: TradeSlug) => (locale === "ar" ? AR : EN)[slug];
export const isTrade = (v: string): v is TradeSlug => (TRADE_SLUGS as readonly string[]).includes(v);
