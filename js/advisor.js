// Rule-based certification advisor. No AI service, no data sent anywhere.
// Each candidate lists the work areas it fits and a suggested experience band.
// Bands are this hub's guidance for choosing, NOT official eligibility rules,
// except where `rule` quotes a stated requirement (source in data/bodies.json / certifications.json).

export const AREAS = ['purchasing', 'strategic', 'category', 'negotiation', 'contracts', 'cost', 'quality', 'audit', 'projects', 'public', 'diversity', 'planning', 'production', 'warehouse', 'logistics', 'trade', 'e2e', 'transformation', 'analytics', 'ai'];

// Keywords (EN + AR, already lower-case; Arabic is normalised by norm()) that point to each area.
const KW = {
  purchasing: ['buyer', 'purchas', 'procure', 'po ', 'purchase order', 'rfq', 'quotation', 'tender', 'vendor', 'supplier', 'sourcing', 'مشتري', 'مشتريات', 'شراء', 'توريد', 'عروض اسعار', 'طلب عرض', 'مورد', 'موردين', 'مناقص', 'امر شراء'],
  strategic: ['category', 'strategic', 'strategy', 'spend', 'negotiat', 'cost reduction', 'savings', 'head of', 'chief procurement', 'director', 'فئات', 'استراتيج', 'تفاوض', 'خفض التكالي', 'وفورات', 'مدير', 'انفاق'],
  contracts: ['contract', 'claims', 'legal', 'subcontract', 'عقود', 'عقد', 'مطالبات', 'مقاول'],
  diversity: ['diversity', 'inclusion', 'small business', 'local content', 'تنوع', 'محتوى محلي', 'منشات صغيره'],
  public: ['government', 'public sector', 'municipal', 'ministry', 'state agency', 'حكوم', 'وزار', 'قطاع عام', 'بلدي', 'اعتماد', 'etimad'],
  planning: ['planner', 'planning', 'inventory', 'forecast', 'demand', 'mrp', 'erp', 'production', 'master schedul', 'stock', 'تخطيط', 'مخزون', 'تنبؤ', 'تخطيط الطلب', 'انتاج', 'مخطط'],
  logistics: ['logistic', 'warehouse', 'transport', 'shipping', 'freight', 'distribution', 'fleet', 'customs', 'لوجست', 'مستودع', 'مخازن', 'نقل', 'شحن', 'توزيع', 'جمارك', 'استيراد', 'تصدير', 'اسطول'],
  e2e: ['supply chain', 'scm', 'end to end', 'end-to-end', 'operations', 'سلاسل الامداد', 'سلسله الامداد', 'سلاسل الإمداد', 'عمليات'],
  transformation: ['transformation', 'digital', 'improvement', 'lean', 'six sigma', 'تحول', 'رقمي', 'تحسين'],
  category: ['category', 'categories', 'spend analysis', 'spend cube', 'فئات', 'اداره الفئات', 'فئه'],
  negotiation: ['negotiat', 'تفاوض', 'مفاوض'],
  cost: ['cost analys', 'should cost', 'should-cost', 'pricing', 'price analys', 'estimat', 'budget', 'finance', 'financial', 'accounting', 'landed cost', 'تكلفه', 'تكاليف', 'تسعير', 'ماليه', 'محاسب', 'ميزاني', 'تقدير'],
  quality: ['quality', 'supplier audit', ' qa ', ' qc ', ' iso ', 'ppap', 'apqp', 'inspection', 'جوده', 'فحص'],
  audit: ['audit', 'compliance', 'internal control', 'governance', 'تدقيق', 'مراجعه داخليه', 'رقابه داخليه', 'امتثال', 'حوكمه'],
  projects: ['project', 'epc', 'construction', 'pmp', 'مشروع', 'مشاريع', 'مشروعات', 'انشاءات', 'مقاولات'],
  production: ['production', 'manufactur', 'factory', 'shop floor', 'mrp', 'jit', 'انتاج', 'مصنع', 'تصنيع'],
  warehouse: ['warehouse', 'inventory', 'stock', 'storekeeper', 'store keeper', 'stores', 'مستودع', 'مخازن', 'مخزن', 'مخزون', 'امين مخزن'],
  trade: ['import ', 'importer', 'imports', 'importing', 'export', 'international trade', 'shipping', 'incoterm', 'customs', 'freight forward', 'استيراد', 'تصدير', 'تجاره دوليه', 'شحن', 'جمارك'],
  ai: ['artificial intelligence', ' ai ', 'machine learning', 'automation', 'genai', 'chatgpt', 'ذكاء اصطناعي', 'الذكاء الاصطناعي', 'اتمته'],
  analytics: ['analyst', 'analytics', 'data', 'report', 'dashboard', 'power bi', 'excel', 'محلل', 'تحليل', 'بيانات', 'تقارير']
};

// min/max = suggested years of experience band. weight per area.
export const CANDS = [
  { id: 'cips-l2', code: 'CIPS L2', body: 'CIPS', cert: 'cips', prog: 'cips-l2', track: 'procurement', min: 0, max: 1, areas: { purchasing: 3, contracts: 1 }, regions: ['mena', 'uk', 'africa', 'global'] },
  { id: 'cips-l3', code: 'CIPS L3', body: 'CIPS', cert: 'cips', prog: 'cips-l3', track: 'procurement', min: 0, max: 3, areas: { purchasing: 3, contracts: 2 }, regions: ['mena', 'uk', 'africa', 'global'] },
  { id: 'cips-l4', code: 'CIPS L4', body: 'CIPS', cert: 'cips', prog: 'cips-l4', track: 'procurement', min: 2, max: 6, areas: { purchasing: 3, contracts: 3, strategic: 1, negotiation: 1 }, regions: ['mena', 'uk', 'africa', 'global'] },
  { id: 'cips-l5', code: 'CIPS L5', body: 'CIPS', cert: 'cips', prog: 'cips-l5', track: 'procurement', min: 4, max: 10, areas: { strategic: 3, purchasing: 2, contracts: 2, negotiation: 1, category: 1 }, regions: ['mena', 'uk', 'africa', 'global'] },
  { id: 'cips-l6', code: 'CIPS L6 / MCIPS', body: 'CIPS', cert: 'cips', prog: 'cips-l6', track: 'procurement', min: 6, max: 40, areas: { strategic: 3, purchasing: 1, contracts: 1, transformation: 1, category: 2 }, regions: ['mena', 'uk', 'africa', 'global'], rule: 'mcips' },
  { id: 'cpsm', code: 'CPSM', body: 'ISM', cert: 'cpsm', track: 'procurement', min: 3, max: 40, areas: { strategic: 3, purchasing: 2, contracts: 1, e2e: 1, category: 1, negotiation: 1 }, regions: ['us', 'global', 'mena'] },
  { id: 'apsm', code: 'APSM', body: 'ISM', track: 'procurement', min: 0, max: 0, student: true, areas: { purchasing: 2, strategic: 1 }, regions: ['us', 'global'], rule: 'apsm' },
  { id: 'cpsd', code: 'CPSD', body: 'ISM', cert: 'cpsd', track: 'procurement', min: 2, max: 40, areas: { diversity: 5, purchasing: 1 }, regions: ['us', 'global'] },
  { id: 'cppb', code: 'CPPB', body: 'UPPCC', track: 'procurement', min: 1, max: 6, areas: { public: 4, purchasing: 2, contracts: 1 }, regions: ['us', 'global'] },
  { id: 'cppo', code: 'CPPO', body: 'UPPCC', track: 'procurement', min: 5, max: 40, areas: { public: 4, strategic: 2, contracts: 1 }, regions: ['us', 'global'] },
  { id: 'cpim', code: 'CPIM', body: 'ASCM', cert: 'cpim', prog: 'ascm-cpim', track: 'supply-chain', min: 1, max: 40, areas: { planning: 5, analytics: 1, production: 2, warehouse: 1 }, regions: ['global', 'us', 'mena', 'africa', 'uk'] },
  { id: 'cscp', code: 'CSCP', body: 'ASCM', cert: 'cscp', prog: 'ascm-cscp', track: 'supply-chain', min: 3, max: 40, areas: { e2e: 4, planning: 1, logistics: 1, strategic: 1 }, regions: ['global', 'us', 'mena', 'africa', 'uk'] },
  { id: 'cltd', code: 'CLTD', body: 'ASCM', cert: 'cltd', prog: 'ascm-cltd', track: 'supply-chain', min: 2, max: 40, areas: { logistics: 5, warehouse: 2, trade: 2 }, regions: ['global', 'us', 'mena', 'africa', 'uk'] },
  { id: 'ctsc', code: 'CTSC', body: 'ASCM', cert: 'ctsc', prog: 'ascm-ctsc', track: 'supply-chain', min: 5, max: 40, areas: { transformation: 4, e2e: 2, strategic: 1, ai: 1 }, regions: ['global', 'us', 'mena', 'africa', 'uk'] },
  { id: 'scpro1', code: 'SCPro L1', body: 'CSCMP', track: 'supply-chain', min: 4, max: 40, areas: { e2e: 3, logistics: 2, planning: 1 }, regions: ['us', 'global'], rule: 'scpro1' },
  { id: 'cipp', code: 'CIPP', body: 'IPSCMI', cert: 'cipp', prog: 'ipscmi-cipp-bok', track: 'procurement', min: 0, max: 4, areas: { purchasing: 3, contracts: 1 }, regions: ['mena', 'africa'] },
  { id: 'cipm', code: 'CIPM', body: 'IPSCMI', cert: 'cipm', prog: 'ipscmi-cipm-bok', track: 'procurement', min: 3, max: 40, areas: { strategic: 2, purchasing: 2, contracts: 1 }, regions: ['mena', 'africa'] },
  { id: 'ciscp', code: 'CISCP', body: 'IPSCMI', cert: 'ciscp', prog: 'ipscmi-ciscp', track: 'supply-chain', min: 0, max: 4, areas: { e2e: 3, logistics: 1, planning: 1 }, regions: ['mena', 'africa'] },
  { id: 'ciscm', code: 'CISCM', body: 'IPSCMI', cert: 'ciscm', prog: 'ipscmi-ciscm', track: 'supply-chain', min: 3, max: 40, areas: { e2e: 3, strategic: 1, logistics: 1 }, regions: ['mena', 'africa'] },
  { id: 'cipc', code: 'CIPC', body: 'IPSCMI', cert: 'cipc', prog: 'ipscmi-cipc', track: 'procurement', min: 7, max: 40, areas: { strategic: 2, purchasing: 2, negotiation: 1, cost: 1 }, regions: ['mena', 'africa'] },
  { id: 'ciscc', code: 'CISCC', body: 'IPSCMI', cert: 'ciscc', prog: 'ipscmi-ciscc', track: 'supply-chain', min: 7, max: 40, areas: { e2e: 3, strategic: 1, transformation: 1 }, regions: ['mena', 'africa'] },
  // IPSCMI specialist courses (ipscmi.org, read 2026-12-15). Bands are this hub's guidance, not IPSCMI rules.
  { id: 'ciccm', code: 'CICCM', body: 'IPSCMI', prog: 'ipscmi-x-ciccm', track: 'procurement', spec: true, min: 2, max: 40, areas: { contracts: 5, negotiation: 1, purchasing: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'cipn', code: 'CIPN', body: 'IPSCMI', prog: 'ipscmi-x-cipn', track: 'procurement', spec: true, min: 1, max: 40, areas: { negotiation: 5, purchasing: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'cism', code: 'CISM', body: 'IPSCMI', prog: 'ipscmi-x-cism', track: 'procurement', spec: true, min: 3, max: 40, areas: { strategic: 3, purchasing: 2, cost: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'cicm', code: 'CICM', body: 'IPSCMI', prog: 'ipscmi-x-cicm', track: 'procurement', spec: true, min: 3, max: 40, areas: { category: 5, strategic: 2 }, regions: ['global', 'mena', 'africa'] },
  { id: 'csqm', code: 'CSQM', body: 'IPSCMI', prog: 'ipscmi-x-csqm', track: 'procurement', spec: true, min: 2, max: 40, areas: { quality: 5, purchasing: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'ciccpa', code: 'CICCPA', body: 'IPSCMI', prog: 'ipscmi-x-ciccpa', track: 'procurement', spec: true, min: 2, max: 40, areas: { cost: 5, contracts: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'cobafp', code: 'COBAF-P', body: 'IPSCMI', prog: 'ipscmi-x-cobafp', track: 'procurement', spec: true, min: 3, max: 40, areas: { cost: 4, analytics: 1, purchasing: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'cipa', code: 'CIPA', body: 'IPSCMI', prog: 'ipscmi-x-cipa', track: 'procurement', spec: true, min: 3, max: 40, areas: { audit: 5, purchasing: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'pmppc', code: 'PMPPC', body: 'IPSCMI', prog: 'ipscmi-x-pmppc', track: 'procurement', spec: true, min: 2, max: 40, areas: { projects: 5, contracts: 2, purchasing: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'caipscm', code: 'CAIPSCM', body: 'IPSCMI', prog: 'ipscmi-x-caipscm', track: 'procurement', spec: true, min: 3, max: 40, areas: { ai: 5, analytics: 2, transformation: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'ciwim', code: 'CIWIM', body: 'IPSCMI', prog: 'ipscmi-x-ciwim', track: 'supply-chain', spec: true, min: 1, max: 40, areas: { warehouse: 5, logistics: 2, planning: 1 }, regions: ['global', 'mena', 'africa'] },
  { id: 'cmpo', code: 'CMPO', body: 'IPSCMI', prog: 'ipscmi-x-cmpo', track: 'supply-chain', spec: true, min: 2, max: 40, areas: { production: 5, planning: 3 }, regions: ['global', 'mena', 'africa'] },
  { id: 'citlp', code: 'CITLP', body: 'IPSCMI', prog: 'ipscmi-x-citlp', track: 'supply-chain', spec: true, min: 0, max: 8, areas: { trade: 4, logistics: 3, warehouse: 1 }, regions: ['mena', 'global', 'africa'] },
  { id: 'cpsp', code: 'CPSP', body: 'ISCEA', track: 'procurement', min: 0, max: 5, areas: { purchasing: 3 }, regions: ['global', 'us'] },
  { id: 'csca', code: 'CSCA', body: 'ISCEA', track: 'supply-chain', min: 0, max: 3, areas: { e2e: 2, analytics: 3 }, regions: ['global', 'us'] },
  { id: 'cfdp', code: 'CFDP', body: 'ISCEA', track: 'supply-chain', min: 1, max: 40, areas: { planning: 3, analytics: 2 }, regions: ['global', 'us'] }
];

const norm = s => String(s || '').toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ًٌٍَُِّْـ]/g, '');

// Detect areas from free text. Returns { area: hits }.
export function detectAreas(text) {
  const t = ' ' + norm(text) + ' ';
  const out = {};
  for (const [a, words] of Object.entries(KW)) {
    const hits = words.filter(w => t.includes(norm(w)));
    if (hits.length) out[a] = hits;
  }
  return out;
}

// input: { years, title, description, areas: [area], region, student }
export function advise(input, n = 5) {
  const years = Math.max(0, Math.min(50, Number(input.years) || 0));
  const detected = detectAreas(`${input.title || ''} ${input.description || ''}`);
  const picked = new Set(input.areas || []);
  const want = {};
  for (const a of AREAS) want[a] = (picked.has(a) ? 3 : 0) + Math.min(3, (detected[a] || []).length * 1.5);
  const any = Object.values(want).some(v => v > 0);
  if (!any) want.purchasing = want.e2e = 1; // nothing given: neutral start
  const region = input.region || 'mena';
  const scored = CANDS.filter(c => !c.student || input.student).map(c => {
    let fit = 0; const why = [];
    for (const [a, w] of Object.entries(c.areas)) if (want[a]) { fit += w * want[a]; why.push({ k: 'area', a }); }
    const inBand = years >= c.min && years <= c.max;
    const gap = years < c.min ? c.min - years : years > c.max ? years - c.max : 0;
    const stage = inBand ? 1 : Math.max(0.15, 1 - gap * 0.25);
    if (inBand) why.push({ k: 'stage' }); else if (years < c.min) why.push({ k: 'later', y: c.min }); else why.push({ k: 'below' });
    const reg = c.regions[0] === region ? 1.3 : c.regions.includes(region) ? 1.1 : 0.85;
    if (c.regions[0] === region || (region === 'mena' && c.body === 'CIPS')) why.push({ k: 'region' });
    if (c.rule) why.push({ k: 'rule', r: c.rule });
    // Specialist courses rank below the main ladders unless their own subject is what the person mainly does.
    const main = Object.entries(c.areas).sort((x, y) => y[1] - x[1])[0][0];
    const top = Math.max(...Object.values(want));
    const specF = !c.spec ? 1 : want[main] >= top && want[main] > 0 ? 1.05 : 0.7;
    if (c.spec && specF > 1) why.unshift({ k: 'spec', a: main });
    // Reward covering more of what the person does, so broad roles get broad programmes.
    const wanted = AREAS.filter(a => want[a] > 0);
    const cover = wanted.length ? wanted.filter(a => c.areas[a]).length / wanted.length : 0;
    return { ...c, score: fit * stage * reg * specF * (0.75 + 0.25 * cover), fit, inBand, why };
  }).filter(c => c.fit > 0).sort((a, b) => b.score - a.score || a.min - b.min);
  // Keep one CIPS level only (the best-fitting) and at most two from any other body, so the list shows real alternatives.
  const out = []; const seenBody = {};
  for (const c of scored) {
    if (c.body === 'CIPS' && seenBody.CIPS) continue;
    if ((seenBody[c.body] || 0) >= 2) continue;
    seenBody[c.body] = (seenBody[c.body] || 0) + 1;
    out.push(c);
    if (out.length === n) break;
  }
  const top = out[0]?.score || 1;
  // Recommended CIPS starting level, always given: the best-scoring CIPS level, or (if the work is not procurement-related) the level that fits the experience.
  const best = scored.find(c => c.body === 'CIPS');
  const byYears = years < 1 ? 'cips-l2' : years < 2 ? 'cips-l3' : years < 4 ? 'cips-l4' : years < 6 ? 'cips-l5' : 'cips-l6';
  const cc = best || CANDS.find(c => c.id === byYears);
  const cips = { id: cc.id, code: cc.code, prog: cc.prog, basis: best ? 'match' : 'experience' };
  return { detected, years, cips, picks: out.map(c => ({ ...c, match: Math.round(100 * c.score / top) })) };
}
