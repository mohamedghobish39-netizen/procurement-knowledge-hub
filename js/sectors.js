// News sectors: each headline gets one or more sectors from its source plus keyword rules.
export const SECTORS = ['procurement', 'supply-chain', 'logistics', 'tech', 'risk', 'sustainability', 'mena'];
const RULES = {
  procurement: /procure|purchas|sourcing|tender|supplier|vendor|\bbids?\b|contract award|category manag|\bCPO\b|spend manag|مشتريات|المشتريات|مناقص|توريد|موردين|المورد|ترسية|عقود/i,
  'supply-chain': /supply chain|supply-chain|inventory|demand planning|s&op|sourcing|manufactur|سلاسل الإمداد|سلسلة الإمداد|سلاسل التوريد|المخزون/i,
  logistics: /logistic|freight|shipping|\bports?\b|container|carrier|trucking|warehous|\brail|air cargo|parcel|last.mile|vessel|maritime|لوجست|شحن|الموانئ|ميناء|مستودع|النقل|حاويات/i,
  tech: /\bAI\b|artificial intelligence|machine learning|generative|automation|digital|software|robot|blockchain|\bdata\b|analytics|\bERP\b|الذكاء الاصطناعي|رقمي|رقمنة|أتمتة|التقنية/,
  risk: /tariff|sanction|disrupt|shortage|strike|geopolit|\brisk|trade war|red sea|suez|resilien|cyber|recall|رسوم جمركية|اضطراب|مخاطر|نقص|عقوبات|البحر الأحمر/i,
  sustainability: /sustainab|\bESG\b|emission|carbon|green|net.zero|climate|scope 3|circular|استدام|انبعاث|كربون|المناخ|الأخضر/i,
  mena: /saudi|\bksa\b|uae|dubai|abu dhabi|egypt|qatar|oman|kuwait|bahrain|\bgcc\b|middle east|riyadh|jeddah|neom|السعود|الإمارات|مصر|الخليج|قطر|عمان|الكويت|البحرين|الرياض|جدة|نيوم|دبي/i
};
export function sectorsOf(item, src) {
  const out = new Set(src?.sectors || []);
  const text = `${item.title || ''} ${item.publisher || ''}`;
  for (const [k, re] of Object.entries(RULES)) if (re.test(text)) out.add(k);
  if (item.lang === 'ar' && /مصر|السعود|الخليج|الإمارات/.test(text)) out.add('mena');
  return [...out];
}
