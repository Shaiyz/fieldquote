import type { Locale } from "./config";

/** Content of the public /demo walkthrough: one sample HVAC job from voice note to paid invoice, then a pitch sheet for referrers. */
export type DemoLine = { name: string; qty: string; price: number; flag?: boolean };
export type DemoContent = {
  seoTitle: string; title: string; intro: string; start: string; next: string; back: string; restart: string; stepOf: string; skipToPitch: string;
  currency: string; company: string; client: string; totalLabel: string;
  steps: { key: string; label: string; title: string; body: string; point: string }[];
  record: { tap: string; recording: string; transcript: string; photos: string; draft: string };
  draft: { title: string; lines: DemoLine[]; flagNote: string; measure: string; confirm: string; confirmed: string; time: string };
  options: { tiers: { tier: string; name: string; desc: string; total: number; tag?: string }[]; addon: string; addonPrice: number; hint: string };
  whatsapp: { chatName: string; message: string; open: string; sentVia: string };
  approve: { view: string; pick: string; sign: string; signHere: string; deposit: string; pay: string; done: string; signed: string };
  job: { quoted: string; actual: string; materials: string; labor: string; change: string; changeName: string; changeAmount: number; margin: string };
  invoice: { title: string; balance: string; timeline: { day: string; text: string }[]; paid: string };
  dash: { winRate: string; collected: string; avgTime: string; hint: string; hintText: string };
  pitch: {
    title: string; intro: string; whoTitle: string; who: string[]; lineTitle: string; lines: string[]; objTitle: string; objections: { q: string; a: string }[];
    priceTitle: string; prices: { plan: string; price: string; users: string }[]; trial: string;
    earnTitle: string; earnIntro: string; referrals: string; plan: string; perMonth: string; perYear: string; earnNote: string;
    stepsTitle: string; howSteps: string[]; ctaTrial: string; ctaPartner: string;
  };
};

const en: DemoContent = {
  seoTitle: "FieldQuote demo: from voice note to paid invoice",
  title: "See FieldQuote in 2 minutes",
  intro: "Follow one real-looking HVAC job, from the technician's voice note to a paid invoice. Tap through each step. No signup needed.",
  start: "Start the demo", next: "Next", back: "Back", restart: "Start again", stepOf: "Step {n} of {total}", skipToPitch: "For referrers: how to sell it",
  currency: "USD", company: "Cool Breeze HVAC", client: "Sarah Mitchell", totalLabel: "Total",
  steps: [
    { key: "record", label: "Voice note", title: "1. The tech talks, FieldQuote listens", body: "On site, the technician records a 30-second voice note and snaps two photos. No typing, no laptop.", point: "Works on any phone browser, in English or Arabic." },
    { key: "draft", label: "AI draft", title: "2. AI writes the itemized quote", body: "FieldQuote turns the voice note and photos into line items, priced from the company's own price book, not made-up prices.", point: "Items not in the price book are flagged so nothing goes out unpriced." },
    { key: "options", label: "Options", title: "3. Good, better, best", body: "One tap builds three options. Customers who see choices pick the middle or top option far more often.", point: "Add-ons like a smart thermostat raise the ticket without a hard sell." },
    { key: "whatsapp", label: "WhatsApp", title: "4. Sent on WhatsApp in seconds", body: "The customer gets the quote link on WhatsApp (or SMS or email) while the tech is still in the driveway.", point: "Speed wins jobs: the first good quote usually gets the job." },
    { key: "approve", label: "Sign and pay", title: "5. Customer signs and pays the deposit", body: "From their phone the customer picks an option, signs with a finger and pays the deposit by card.", point: "No printing, no chasing signatures, money upfront." },
    { key: "job", label: "Job costing", title: "6. The job tracks real profit", body: "Receipts and hours go on the job. Extra work becomes a signed change order. The owner sees the real margin, live.", point: "Most contractors only learn their margin at tax time." },
    { key: "invoice", label: "Invoice", title: "7. Invoice and automatic reminders", body: "One tap turns the job into an invoice. FieldQuote sends polite reminders until it's paid, so nobody has to chase.", point: "Quotes that go unanswered get follow-ups too." },
    { key: "dash", label: "Dashboard", title: "8. The owner sees everything", body: "Win rate, money collected, time to send a quote, and pricing tips from past wins and losses.", point: "Built for HVAC, plumbing, electrical, roofing and remodeling." },
  ],
  record: { tap: "Tap to record", recording: "Recording…", transcript: "Replacing a 3-ton condenser at the Mitchell house. Old unit is R-22, 15 years old. Need a new 25-foot line set, a new pad, and haul away the old unit. Customer asked about a smart thermostat. About 6 hours for two techs.", photos: "2 photos attached", draft: "Make the quote" },
  draft: { title: "AC condenser replacement", lines: [
    { name: "3-ton condenser, 14.3 SEER2", qty: "1", price: 3850 }, { name: "Line set 3/8 x 3/4", qty: "25 ft", price: 425 },
    { name: "Condenser pad", qty: "1", price: 95 }, { name: "Labor, 2 techs", qty: "12 h", price: 1320 },
    { name: "Haul away and recycle old unit", qty: "1", price: 150 }, { name: "Refrigerant R-454B", qty: "8 lb", price: 0, flag: true }],
    flagNote: "Not in your price book: set a price before sending.", measure: "Line set length heard: 25 ft", confirm: "Confirm", confirmed: "Confirmed", time: "Drafted in 9 seconds" },
  options: { tiers: [
    { tier: "Good", name: "14.3 SEER2 single-stage", desc: "Reliable, 10-year parts warranty", total: 6450 },
    { tier: "Better", name: "16 SEER2 two-stage", desc: "Quieter, lower bills, 10-year parts + 2-year labor", total: 7980, tag: "Recommended" },
    { tier: "Best", name: "Variable-speed inverter", desc: "Lowest bills, whisper quiet, 12-year full warranty", total: 10900 }],
    addon: "Smart Wi-Fi thermostat", addonPrice: 289, hint: "Tap an option to see what the customer sees." },
  whatsapp: { chatName: "Cool Breeze HVAC", message: "Hi Sarah, here is your quote for the AC replacement (3 options). You can review, sign and pay the deposit here:", open: "View quote", sentVia: "Sent by FieldQuote on WhatsApp" },
  approve: { view: "Your quote from Cool Breeze HVAC", pick: "Choose an option", sign: "Sign to approve", signHere: "Tap to sign", deposit: "Deposit (30%)", pay: "Approve and pay deposit", done: "Approved and deposit paid", signed: "Signed by Sarah Mitchell" },
  job: { quoted: "Quoted cost", actual: "Actual cost", materials: "Materials", labor: "Labor", change: "Change order signed", changeName: "Replace corroded disconnect box", changeAmount: 340, margin: "Profit margin" },
  invoice: { title: "Invoice INV-1042", balance: "Balance due", timeline: [
    { day: "Day 0", text: "Invoice sent on WhatsApp and email" }, { day: "Day 3", text: "Friendly reminder sent automatically" },
    { day: "Day 5", text: "Customer paid the balance by card" }], paid: "Paid in full" },
  dash: { winRate: "Win rate", collected: "Collected this month", avgTime: "Time to send a quote", hint: "Pricing tip", hintText: "You win 68% of quotes with 3 options vs 41% with one. Your 'Better' option is picked most." },
  pitch: {
    title: "For referrers: how to sell FieldQuote", intro: "Everything you need to explain FieldQuote to a contractor in under 2 minutes.",
    whoTitle: "Who to call", who: ["HVAC, plumbing, electrical, roofing and remodeling companies", "1 to 15 technicians, owner still writes the quotes", "Sends 10+ quotes a month", "Uses paper, Word, Excel or a generic invoice app", "Complains about chasing customers or late payments"],
    lineTitle: "What to say", lines: ["“Your techs record a voice note on site and the customer gets a full quote on WhatsApp before they leave.”", "“Customers sign and pay the deposit from their phone. No chasing.”", "“With 3 options, many customers pick the middle or top one, so jobs get bigger.”", "“Try it free. If it doesn't save you hours in the first week, don't pay.”"],
    objTitle: "Common objections", objections: [
      { q: "“I already have software.”", a: "Most tools make you type every line. FieldQuote writes the quote from a voice note and sends it on WhatsApp, and it works alongside what they use." },
      { q: "“My techs aren't techy.”", a: "If they can send a voice note on WhatsApp, they can use FieldQuote." },
      { q: "“It's expensive.”", a: "One extra job won a month pays for a year. The trial is free, no card needed to start." },
      { q: "“Will AI get prices wrong?”", a: "Prices come from their own price book. Anything unknown is flagged and can't be sent until they price it." }],
    priceTitle: "Pricing", prices: [{ plan: "Solo", price: "$79/mo", users: "1 user" }, { plan: "Team", price: "$139/mo", users: "up to 5 users" }, { plan: "Business", price: "$199/mo", users: "up to 15 users" }],
    trial: "Free trial. Yearly plans get 2 months free.",
    earnTitle: "What you earn", earnIntro: "You earn a share of every subscription payment from companies you bring in. Move the slider to see an example.",
    referrals: "Paying companies you referred", plan: "Plan", perMonth: "per month", perYear: "per year", earnNote: "Example at {pct}% for {months} months. Your exact percent is shown on your Refer and earn page.",
    stepsTitle: "How referring works", howSteps: ["Share your link or code (on WhatsApp, a call, or in person)", "The contractor signs up with it, or enters your code during setup", "When they pay, your commission appears automatically", "After the refund window, it's paid out to you"],
    ctaTrial: "Start a free trial", ctaPartner: "Get my referral link",
  },
};

const ar: DemoContent = {
  seoTitle: "عرض FieldQuote: من رسالة صوتية إلى فاتورة مدفوعة",
  title: "شاهد FieldQuote في دقيقتين",
  intro: "تابع عمل تكييف واحد، من رسالة الفني الصوتية حتى الفاتورة المدفوعة. انتقل بين الخطوات. بدون تسجيل.",
  start: "ابدأ العرض", next: "التالي", back: "السابق", restart: "ابدأ من جديد", stepOf: "الخطوة {n} من {total}", skipToPitch: "للمسوّقين: كيف تبيعه",
  currency: "SAR", company: "نسيم للتكييف", client: "سارة العتيبي", totalLabel: "الإجمالي",
  steps: [
    { key: "record", label: "رسالة صوتية", title: "1. الفني يتكلم وFieldQuote يسمع", body: "في الموقع يسجل الفني رسالة صوتية مدتها 30 ثانية ويلتقط صورتين. بدون كتابة ولا حاسوب.", point: "يعمل من متصفح أي جوال، بالعربية أو الإنجليزية." },
    { key: "draft", label: "مسودة الذكاء الاصطناعي", title: "2. الذكاء الاصطناعي يكتب عرض السعر", body: "يحوّل FieldQuote الرسالة والصور إلى بنود مسعّرة من قائمة أسعار المنشأة نفسها، لا أسعار عشوائية.", point: "البنود غير الموجودة في القائمة تُعلَّم حتى لا يُرسل شيء بدون سعر." },
    { key: "options", label: "الخيارات", title: "3. جيد، أفضل، الأفضل", body: "بنقرة واحدة تُبنى ثلاثة خيارات. العميل الذي يرى خيارات يختار الأوسط أو الأعلى غالباً.", point: "الإضافات مثل الثرموستات الذكي ترفع قيمة العمل بدون إلحاح." },
    { key: "whatsapp", label: "واتساب", title: "4. يُرسل على واتساب خلال ثوانٍ", body: "يصل رابط العرض للعميل على واتساب (أو رسالة نصية أو بريد) والفني ما زال عند الباب.", point: "السرعة تكسب العمل: أول عرض جيد يفوز غالباً." },
    { key: "approve", label: "التوقيع والدفع", title: "5. العميل يوقّع ويدفع العربون", body: "من جواله يختار العميل الخيار ويوقّع بإصبعه ويدفع العربون بالبطاقة.", point: "بدون طباعة ولا ملاحقة توقيعات، والمال مقدماً." },
    { key: "job", label: "تكلفة العمل", title: "6. العمل يُظهر الربح الحقيقي", body: "الفواتير والساعات تُسجل على العمل. العمل الإضافي يصبح أمر تغيير موقّعاً. المالك يرى الهامش الحقيقي مباشرة.", point: "معظم المقاولين يعرفون هامشهم فقط عند الحسابات السنوية." },
    { key: "invoice", label: "الفاتورة", title: "7. فاتورة وتذكيرات تلقائية", body: "بنقرة يتحول العمل إلى فاتورة. يرسل FieldQuote تذكيرات لطيفة حتى الدفع، فلا أحد يلاحق العميل.", point: "العروض التي لم يُرد عليها تحصل على متابعات أيضاً." },
    { key: "dash", label: "لوحة المالك", title: "8. المالك يرى كل شيء", body: "نسبة الفوز، المبالغ المحصلة، وقت إرسال العرض، ونصائح تسعير من الأعمال السابقة.", point: "مصمم للتكييف والسباكة والكهرباء والأسقف والترميم." },
  ],
  record: { tap: "انقر للتسجيل", recording: "جارٍ التسجيل…", transcript: "استبدال وحدة خارجية 3 طن في بيت العتيبي. الوحدة القديمة عمرها 15 سنة. نحتاج مواسير نحاس 25 قدم وقاعدة جديدة ونقل الوحدة القديمة. العميلة سألت عن ثرموستات ذكي. تقريباً 6 ساعات لفنيين.", photos: "صورتان مرفقتان", draft: "أنشئ العرض" },
  draft: { title: "استبدال وحدة تكييف خارجية", lines: [
    { name: "وحدة خارجية 3 طن، 14.3 SEER2", qty: "1", price: 14400 }, { name: "مواسير نحاس 3/8 × 3/4", qty: "25 قدم", price: 1600 },
    { name: "قاعدة الوحدة", qty: "1", price: 350 }, { name: "عمالة، فنيان", qty: "12 ساعة", price: 4950 },
    { name: "نقل وتدوير الوحدة القديمة", qty: "1", price: 560 }, { name: "فريون R-454B", qty: "8 رطل", price: 0, flag: true }],
    flagNote: "غير موجود في قائمة أسعارك: حدد السعر قبل الإرسال.", measure: "طول المواسير المسموع: 25 قدم", confirm: "تأكيد", confirmed: "تم التأكيد", time: "أُنشئت المسودة في 9 ثوانٍ" },
  options: { tiers: [
    { tier: "جيد", name: "14.3 SEER2 سرعة واحدة", desc: "موثوقة، ضمان قطع 10 سنوات", total: 24200 },
    { tier: "أفضل", name: "16 SEER2 سرعتين", desc: "أهدأ وفاتورة أقل، ضمان قطع 10 سنوات وعمالة سنتين", total: 29900, tag: "موصى به" },
    { tier: "الأفضل", name: "إنفرتر متغير السرعة", desc: "أقل استهلاك وهدوء تام، ضمان شامل 12 سنة", total: 40900 }],
    addon: "ثرموستات واي فاي ذكي", addonPrice: 1080, hint: "انقر على خيار لترى ما يراه العميل." },
  whatsapp: { chatName: "نسيم للتكييف", message: "مرحباً سارة، هذا عرض سعر استبدال المكيف (3 خيارات). يمكنك المراجعة والتوقيع ودفع العربون من هنا:", open: "عرض السعر", sentVia: "أُرسل عبر FieldQuote على واتساب" },
  approve: { view: "عرض السعر من نسيم للتكييف", pick: "اختر خياراً", sign: "وقّع للموافقة", signHere: "انقر للتوقيع", deposit: "العربون (30%)", pay: "وافق وادفع العربون", done: "تمت الموافقة ودفع العربون", signed: "وقّعت سارة العتيبي" },
  job: { quoted: "التكلفة المقدرة", actual: "التكلفة الفعلية", materials: "المواد", labor: "العمالة", change: "أمر تغيير موقّع", changeName: "استبدال صندوق فصل متآكل", changeAmount: 1275, margin: "هامش الربح" },
  invoice: { title: "فاتورة INV-1042", balance: "المبلغ المتبقي", timeline: [
    { day: "اليوم 0", text: "أُرسلت الفاتورة على واتساب والبريد" }, { day: "اليوم 3", text: "تذكير لطيف أُرسل تلقائياً" },
    { day: "اليوم 5", text: "العميلة دفعت المتبقي بالبطاقة" }], paid: "مدفوعة بالكامل" },
  dash: { winRate: "نسبة الفوز", collected: "المحصّل هذا الشهر", avgTime: "وقت إرسال العرض", hint: "نصيحة تسعير", hintText: "تفوز بـ 68% من العروض ذات 3 خيارات مقابل 41% بخيار واحد. خيار 'أفضل' هو الأكثر اختياراً." },
  pitch: {
    title: "للمسوّقين: كيف تبيع FieldQuote", intro: "كل ما تحتاجه لشرح FieldQuote لمقاول في أقل من دقيقتين.",
    whoTitle: "من تتصل به", who: ["شركات التكييف والسباكة والكهرباء والأسقف والترميم", "من 1 إلى 15 فنياً، والمالك ما زال يكتب العروض", "يرسل أكثر من 10 عروض شهرياً", "يستخدم الورق أو Word أو Excel أو تطبيق فواتير عام", "يشتكي من ملاحقة العملاء أو تأخر الدفع"],
    lineTitle: "ماذا تقول", lines: ["«فنيوك يسجلون رسالة صوتية في الموقع، والعميل يستلم عرضاً كاملاً على واتساب قبل أن يغادروا.»", "«العميل يوقّع ويدفع العربون من جواله. بدون ملاحقة.»", "«مع 3 خيارات يختار كثير من العملاء الأوسط أو الأعلى، فتكبر قيمة العمل.»", "«جرّبه مجاناً. إذا لم يوفر عليك ساعات في الأسبوع الأول، لا تدفع.»"],
    objTitle: "اعتراضات شائعة", objections: [
      { q: "«عندي برنامج.»", a: "معظم البرامج تتطلب كتابة كل بند. FieldQuote يكتب العرض من رسالة صوتية ويرسله على واتساب، ويعمل بجانب ما يستخدمونه." },
      { q: "«فنييّ ليسوا تقنيين.»", a: "إذا كانوا يرسلون رسائل صوتية على واتساب، يستطيعون استخدام FieldQuote." },
      { q: "«غالي.»", a: "عمل إضافي واحد شهرياً يغطي سنة كاملة. التجربة مجانية بدون بطاقة للبدء." },
      { q: "«هل سيخطئ الذكاء الاصطناعي في الأسعار؟»", a: "الأسعار من قائمتهم. أي بند غير معروف يُعلَّم ولا يمكن إرساله قبل تسعيره." }],
    priceTitle: "الأسعار", prices: [{ plan: "Solo", price: "79$ شهرياً", users: "مستخدم واحد" }, { plan: "Team", price: "139$ شهرياً", users: "حتى 5 مستخدمين" }, { plan: "Business", price: "199$ شهرياً", users: "حتى 15 مستخدماً" }],
    trial: "تجربة مجانية. الخطط السنوية تحصل على شهرين مجاناً.",
    earnTitle: "كم تربح", earnIntro: "تربح نسبة من كل دفعة اشتراك من المنشآت التي تجلبها. حرّك المؤشر لترى مثالاً.",
    referrals: "منشآت مشتركة جلبتها", plan: "الخطة", perMonth: "شهرياً", perYear: "سنوياً", earnNote: "مثال بنسبة {pct}% لمدة {months} شهراً. نسبتك الفعلية تظهر في صفحة ادعُ واربح.",
    stepsTitle: "كيف تعمل الدعوة", howSteps: ["شارك رابطك أو رمزك (واتساب أو مكالمة أو مقابلة)", "المقاول يسجل به، أو يدخل رمزك أثناء الإعداد", "عندما يدفع، تظهر عمولتك تلقائياً", "بعد فترة الاسترداد تُصرف لك"],
    ctaTrial: "ابدأ تجربة مجانية", ctaPartner: "احصل على رابط الدعوة",
  },
};

export const demoContent = (l: Locale): DemoContent => (l === "ar" ? ar : en);
