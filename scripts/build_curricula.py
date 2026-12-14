# Build data/curricula.json from extracted CIPS syllabuses + owner-supplied material.
import json, re, sys
src = '/tmp/src/'; msg = open(src + 'msg.txt').read().split('\n')
TODAY = '2026-12-14'
def prov(kind, doc, **kw): return {'kind': kind, 'document': doc, 'receivedFrom': 'Project owner', 'received': TODAY, **kw}
progs = []
CIPS_DOCS = {
 2: ('CIPS Quals_L2_Syllabus.pdf', '2018 Syllabus, Version 1', '603/3282/7', 'Certificate in Procurement and Supply Operations'),
 3: ('CIPS Quals_L3_Syllabus_..._WEB1.pdf', '2018 Syllabus, Version 1', '603/3283/9', 'Advanced Certificate in Procurement and Supply Operations'),
 4: ('L4 Syllabus 2023 - Diploma in Procurement and Supply.pdf', '2018 Syllabus, Version 2 (file dated 2023)', '603/3924/X', 'Diploma in Procurement and Supply'),
 5: ('CIPS Level 5 Syllabus_March 2026.pdf', 'Version 2 (file dated March 2026)', None, 'Advanced Diploma in Procurement and Supply'),
}
TITLES = {'L2M1': 'Introducing Procurement and Supply', 'L2M2': 'Procurement and Supply Operations', 'L2M3': 'Stakeholder Relationships', 'L2M4': 'Systems Technology', 'L2M5': 'Inventory, Logistics and Expediting',
 'L3M1': 'Procurement and Supply Environments', 'L3M2': 'Ethical Procurement and Supply', 'L3M3': 'Contract Administration', 'L3M4': 'Team Dynamics and Change', 'L3M5': 'Socially Responsible Procurement', 'L3M6': 'Socially Responsible Warehousing and Distribution'}
for L, (doc, ver, ref, title) in CIPS_DOCS.items():
    mods = json.load(open(f'{src}l{L}.json'))
    contents = open(src + [f for f in __import__('os').listdir(src) if f.startswith({2:'CIPS_Quals_L2',3:'CIPS_Quals_L3',4:'L4_',5:'CIPS_Level_5'}[L])][0]).read()
    for m in mods:
        t = re.search(r'^\s*([A-Z][A-Za-z ,&\'-]+?) \(' + m['code'] + r'\)', contents, re.M)
        m['title'] = TITLES.get(m['code']) or (t.group(1).strip() if t else m['title'])
        if L in (2, 3):
            import subprocess
            raw = subprocess.run(['pdftotext', '-f', str(m['page']), '-l', str(m['page']), '/mnt/user-data/uploads/' + {2: '22c0590e-CIPS_Quals_L2_Syllabus__1_.pdf', 3: 'fb56b342-CIPS_Quals_L3_Syllabus_20pp_A4_Doc_AMENDS_0119_WEB1__1_.pdf'}[L], '-'], capture_output=True, text=True).stdout
            if re.search(r'OBJECTIVE\s+RESPONSE', raw): m['exam'] = 'Objective response'
            m['credits'] = m.get('credits') or {'L2M1': '6', 'L3M1': '6', 'L3M3': '6'}.get(m['code'])
        if m.get('type') is None and L in (2, 3): m['type'] = 'Elective' if m['code'] in ('L3M5', 'L3M6') else 'Core'
    progs.append({'id': f'cips-l{L}', 'cert': 'cips', 'org': 'CIPS', 'level': L, 'name': f'CIPS Level {L} {title}', 'version': ver, 'ref': ref,
        'provenance': prov('official-document', doc, note='Official CIPS syllabus PDF. Modules, learning outcomes and assessment criteria extracted automatically with page references; indicative content is not reproduced.'),
        'modules': mods})
# Level 6: qualification specification has the module table but no learning outcomes.
l6 = [('L6M1','Strategic Ethical Leadership','Core',12,'Constructed response',4,'3:00','50%'),('L6M2','Global Commercial Strategy','Core',12,'Constructed response',4,'3:00','50%'),
 ('L6M3','Global Strategic Supply Chain Management','Core',12,'Constructed response',4,'3:00','50%'),('L6M4','Future Strategic Challenges for the Profession','Core',6,'Constructed response (pre-released theme)',2,'2:00','50%'),
 ('L6M5','Strategic Programme Leadership','Elective',6,'Objective response',3,'1:30','70%'),('L6M7','Commercial Data Management','Elective',6,'Objective response',3,'1:30','70%'),
 ('L6M8','Innovation in Procurement and Supply','Elective',6,'Objective response',3,'1:30','70%'),('L6M9','Supply Network Design','Elective',6,'Objective response',3,'1:30','70%'),
 ('L6M10','Global Logistics Strategy','Elective',6,'Objective response',3,'1:30','70%'),('L6M11','Environmental, Social and Governance (ESG) Principles','Elective',6,'Objective response',3,'1:30','70%')]
progs.append({'id': 'cips-l6', 'cert': 'cips', 'org': 'CIPS', 'level': 6, 'name': 'CIPS Level 6 Professional Diploma in Procurement and Supply', 'version': 'Qualification Specification 2026', 'ref': '603/3926/3',
  'provenance': prov('official-document', 'Level 6 Professional Diploma in Procurement and Supply - Qualification Specification - 2026.pdf', note='Specification lists modules, credits and assessment. Learning outcomes are in the full syllabus content guide, which was not supplied.'),
  'facts': ['4 core modules (42 credits) plus 3 of 6 electives (18 credits).', 'Entry: CIPS Level 5 Advanced Diploma (exemptions may apply).', 'MCIPS also requires Levels 4, 5 and 6 plus at least 3 years\' relevant experience.', 'TQT 600 hours (250 guided learning hours, 335 self-study, 15 assessment).', 'Pass marks: 50% for constructed-response modules, 70% for objective-response modules.'],
  'modules': [{'code': c, 'title': t, 'type': ty, 'credits': str(cr), 'exam': ex, 'loCount': lo, 'examHours': d, 'passMark': pm, 'los': [], 'page': 5} for c, t, ty, cr, ex, lo, d, pm in l6]})
# ASCM key topics from screenshots of ASCM web pages supplied by the owner.
ascm = {'cpim': ['Supply Chains and Strategy', 'Sales and Operations Planning (S&OP)', 'Demand', 'Internal Supply', 'External Supply and Key Support Functions', 'Inventory', 'Detailed Schedules', 'Distribution', 'Quality, Business Investments and Continuous Improvement'],
 'cscp': ['Supply Chains, Demand Management and Forecasting', 'Global Supply Chain Networks', 'Sourcing Products and Services', 'Internal Operations and Inventory', 'Forward and Reverse Logistics', 'Supply Chain Relationships', 'Supply Chain Risk', 'Optimization, Sustainability and Technology'],
 'cltd': ['Logistics fundamentals and strategy', 'Demand management and supply capacity management', 'Customer and order management', 'Warehouse distribution and fulfillment center management', 'Inventory management', 'Transportation management', 'Global logistics', 'Sustainability, reverse logistics and risk management', 'Logistics framework, metrics, network design, transformation and improvement'],
 'ctsc': ['Supply Chain Transformation Overview', 'Preparing for Supply Chain Transformation', 'Executing Supply Chain Transformation', 'Review of Supply Chain Transformation']}
for c, topics in ascm.items():
    progs.append({'id': 'ascm-' + c, 'cert': c, 'org': 'ASCM', 'name': f'ASCM {c.upper()} key topics', 'version': 'As shown on ASCM website (screenshot)',
      'provenance': prov('official-webpage-screenshot', f'Screenshot: "What topics are covered in the {c.upper()}"', note='Topic headings only. Check the current ASCM exam content manual for detail.'),
      'modules': [{'code': f'{c.upper()}-{i+1}', 'title': t, 'los': []} for i, t in enumerate(topics)]})
# ---- IPSCMI material pasted by the owner ----
def block(start_pat, end_pat):
    s = next(i for i, l in enumerate(msg) if re.search(start_pat, l)); e = next(i for i in range(s + 1, len(msg)) if re.search(end_pat, msg[i]))
    return [l.strip() for l in msg[s:e]]
# CIPP Body of Knowledge: Module N title + numbered objectives
bok = block(r'CIPP "Certification BOK', r'CIPM "Certification BOK') + [msg[next(i for i,l in enumerate(msg) if 'CIPM "Certification BOK' in l)].split('"')[0]]
mods = []
for l in bok:
    m = re.match(r'^Module (\d+) (.+)', l)
    if m: mods.append({'code': 'CIPP-M' + m.group(1), 'title': m.group(2).strip(), 'los': []}); continue
    m = re.match(r'^(\d+)\.\s+(.+)', l)
    if m and mods: mods[-1]['los'].append({'no': m.group(1), 'text': m.group(2).split('" .....')[0].strip()})
progs.append({'id': 'ipscmi-cipp-bok', 'cert': 'cipp', 'org': 'IPSCMI', 'name': 'CIPP Certification Body of Knowledge', 'version': 'Not stated',
  'provenance': prov('owner-pasted-text', 'Pasted text labelled "CIPP Certification BOK"', note='Presented as the certifying body\'s body of knowledge. Source page and date not supplied; verify against IPSCMI.'), 'modules': mods})
# CIPM BOK: 38 numbered topics
cipm = block(r'CIPM "Certification BOK', r'Practical Issues in Cross-Cultural') + [l for l in msg if l.startswith('38. Practical Issues')]
items = [re.match(r'^(\d+)\.\s+(.+?)"?\s*(\.\.\.\.\.\.)?$', l) for l in cipm]
progs.append({'id': 'ipscmi-cipm-bok', 'cert': 'cipm', 'org': 'IPSCMI', 'name': 'CIPM Certification Body of Knowledge', 'version': 'Not stated',
  'provenance': prov('owner-pasted-text', 'Pasted text labelled "CIPM Certification BOK"', note='Topic list only. Verify against IPSCMI.'),
  'modules': [{'code': 'CIPM-BOK', 'title': 'Body of knowledge topics', 'los': list({m.group(1): {'no': m.group(1), 'text': m.group(2).strip()} for m in items if m}.values())}]})
# CIPC program outline (roman numerals with lettered subtopics), first occurrence only
cipc = block(r'^Program Outline', r'^Requirements for certification')
mods = []
for l in cipc:
    m = re.match(r'^([IVX]+)\.\s+(.+)', l)
    if m: mods.append({'code': 'CIPC-' + m.group(1), 'title': m.group(2).strip(), 'los': []}); continue
    m = re.match(r'^([a-z])\)\s+(.+)', l)
    if m and mods: mods[-1]['los'].append({'no': m.group(1), 'text': m.group(2).strip()})
progs.append({'id': 'ipscmi-cipc', 'cert': 'cipc', 'org': 'IPSCMI', 'name': 'CIPC Program Outline', 'version': 'Not stated',
  'provenance': prov('owner-pasted-text', 'Pasted CIPC programme description', note='Stated requirements: AA degree or 3+ years in business; CIPM or equivalent; 3-hour exam on the IPCBOK. Verify against IPSCMI.'), 'modules': mods})
# CISCP modules (title + first sentence of description)
cis = block(r'Modules for CISCP Certification', r'Modules for CISCM Certification')
mods = []
for i, l in enumerate(cis):
    m = re.match(r'^Module (\d+) (.+)', l)
    if m:
        desc = next((x for x in cis[i + 1:i + 4] if x and not x.startswith('Module')), '')
        mods.append({'code': 'CISCP-M' + m.group(1), 'title': m.group(2).strip(), 'summary': re.split(r'(?<=\.)\s', desc)[0][:240], 'los': []})
progs.append({'id': 'ipscmi-ciscp', 'cert': 'ciscp', 'org': 'IPSCMI', 'name': 'CISCP Modules', 'version': 'Not stated', 'provenance': prov('owner-pasted-text', 'Pasted text "Modules for CISCP Certification"', note='Module titles and first sentence of each description. Verify against IPSCMI.'), 'modules': mods})
cism = block(r'Modules for CISCM Certification', r'Certified International Supply Chain Consultant \(CISCC')
mods = []
for l in cism:
    m = re.match(r'^Module (\d+) (.+)', l)
    if m: mods.append({'code': 'CISCM-M' + m.group(1), 'title': m.group(2).strip(), 'los': []}); continue
    if l.startswith('•') and mods: mods[-1]['los'].append({'no': str(len(mods[-1]['los']) + 1), 'text': re.sub(r'\s+', ' ', l.lstrip('• ')).strip()})
progs.append({'id': 'ipscmi-ciscm', 'cert': 'ciscm', 'org': 'IPSCMI', 'name': 'CISCM Modules', 'version': 'Not stated', 'provenance': prov('owner-pasted-text', 'Pasted text "Modules for CISCM Certification"', note='Verify against IPSCMI.'), 'modules': mods})
cisc = block(r'^Consulting Knowledge, Skill', r'Personal and interpersonal attributes') + ['Personal and interpersonal attributes of a management consultant']
progs.append({'id': 'ipscmi-ciscc', 'cert': 'ciscc', 'org': 'IPSCMI', 'name': 'CISCC Program Outline', 'version': 'Not stated', 'provenance': prov('owner-pasted-text', 'Pasted CISCC programme description', note='Prerequisite stated: CISCM or equivalent. Verify against IPSCMI.'),
  'modules': [{'code': f'CISCC-{i+1}', 'title': t.strip(), 'los': []} for i, t in enumerate(x for x in cisc if x)]})
# Training-provider course outlines (NOT the awarding body's syllabus)
prov16 = msg[next(i for i, l in enumerate(msg) if l.startswith('1. Introduction to Purchasing')):next(i for i, l in enumerate(msg) if 'CIPM"' in l)]
mods = []
for l in prov16:
    l = l.strip(); m = re.match(r'^(\d+)\.\s+(.+)', l)
    if m: mods.append({'code': 'C' + m.group(1), 'title': m.group(2), 'los': []})
    elif l and mods and not l.startswith('Build'): mods[-1]['los'].append({'no': str(len(mods[-1]['los']) + 1), 'text': l})
progs.append({'id': 'provider-cipp-course', 'cert': 'cipp', 'org': 'Training provider', 'name': 'CIPP preparation course outline (16 modules, 48 hours)', 'version': 'Not stated',
  'provenance': prov('training-provider-outline', 'Pasted course web page', note='A training provider\'s course outline, not the awarding body\'s syllabus. Provider name not supplied.'), 'modules': mods})
ar = msg[next(i for i, l in enumerate(msg) if 'المحاور التدريبية' in l) + 1:next(i for i, l in enumerate(msg) if 'تحليل البيانات لتطوير الأداء' in l) + 1]
mods = []
for l in ar:
    l = l.strip(); m = re.match(r'^(\d+)\.\s+(.+?):?$', l)
    if m: mods.append({'code': 'AR' + m.group(1), 'title': m.group(2).rstrip(':'), 'los': []})
    elif l and mods: mods[-1]['los'].append({'no': str(len(mods[-1]['los']) + 1), 'text': re.sub(r'\s{2,}.*$', '', l).rstrip('.')})
progs.append({'id': 'provider-cipm-diploma-ar', 'cert': 'cipm', 'org': 'Training provider', 'lang': 'ar', 'name': 'دبلوم التأهيل لشهادة CIPM (محاور البرنامج)', 'version': 'Not stated',
  'provenance': prov('training-provider-outline', 'Pasted Arabic course page', note='Arabic training-provider outline for CIPM preparation, not the awarding body\'s syllabus.'), 'modules': mods})
out = {'generated': TODAY, 'programmes': progs}
json.dump(out, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
for p in progs: print(p['id'], len(p['modules']), sum(len(m['los']) for m in p['modules']), sum(len(l.get('acs', [])) for m in p['modules'] for l in m['los']))
