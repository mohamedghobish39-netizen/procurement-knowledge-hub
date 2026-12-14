# Extract modules -> learning outcomes -> assessment criteria (-> indicative content refs) from CIPS syllabus PDFs.
import sys, re, json, pdfplumber
NUM2 = re.compile(r'^\d{1,2}\.\d{1,2}$'); NUM3 = re.compile(r'^\d{1,2}\.\d{1,2}\.\d{1,2}$')
CODE = re.compile(r'[\(\[](L\dM\d+)[\)\]]')
def lines_of(words):
    rows = []
    for w in sorted(words, key=lambda w: (round(w['top']), w['x0'])):
        if rows and abs(rows[-1][0]['top'] - w['top']) < 3: rows[-1].append(w)
        else: rows.append([w])
    return rows
def extract(path, level):
    pdf = pdfplumber.open(path)
    modules, cur = {}, None
    for pno, pg in enumerate(pdf.pages, 1):
        text = pg.extract_text() or ''
        codes = list(dict.fromkeys(CODE.findall(text) + re.findall(r'^\s*(L\dM\d+)(?:\s+STANDARD)?\s*$', text, re.M)))
        if len(codes) > 2: continue          # contents / overview page
        words = [w for w in pg.extract_words(keep_blank_chars=False, use_text_flow=False) if 'cips.org' not in w['text']]
        if codes:
            cur = codes[-1]
            new = cur not in modules
            m = modules.setdefault(cur, {'code': cur, 'title': None, 'page': pno, 'los': []})
            if new:
                import subprocess
                raw = subprocess.run(['pdftotext', '-f', str(pno), '-l', str(pno), path, '-'], capture_output=True, text=True).stdout
                for pat, key in [(r'(\d+)\s*\n\s*CREDITS', 'credits'), (r'(\d+)\s*(?:Hours module learning time|HRS\s*\n+\s*MODULE)', 'hours'), (r'([\d.]+)\s*\n*\s*(?:Hours exam duration|HRS\s*\n+\s*EXAM DURATION)', 'examHours')]:
                    r = re.search(pat, raw, re.I)
                    if r: m[key] = r.group(1)
                t = re.search(r'([^\n]*(?:\n[^\n]+){0,3}?)\s*\n?\((' + cur + r')\)', raw)
                if t: m['title'] = re.sub(r'\s+', ' ', t.group(1)).strip()
            mm = re.search(r'credits', text, re.I)
            for pat, key in [(r'(\d+)\s*\n?\s*CREDITS', 'credits'), (r'(\d+)\s*Hours?\s*module\s*learning', 'hours'), (r'(Constructed response|Objective response)', 'exam'), (r'\b(Core|Elective)\s+module', 'type'), (r'(\d+(?:\.\d+)?)\s*Hours?\s*exam', 'examHours')]:
                r = re.search(pat, text, re.I)
                if r and key not in m: m[key] = r.group(1).capitalize() if key in ('exam', 'type') else r.group(1)
        if not cur: continue
        def nxt_word(t):
            c = [w for w in words if abs(w['top'] - t['top']) < 3 and w['x0'] > t['x1']]
            return min(c, key=lambda w: w['x0'])['text'] if c else ''
        if 'learning outcomes' not in text.lower() and re.search(r'module purpose|global\s*standard', text, re.I): continue
        toks = [w for w in words if NUM2.match(w['text']) and nxt_word(w).lower() not in ('hours', 'hour')]
        if not toks: continue
        m = modules[cur]
        xs = sorted({round(t['x0'] / 20) * 20 for t in toks})
        ind = [w for w in words if NUM3.match(w['text'])]
        bounds = sorted(xs + [round(min(w['x0'] for w in ind)) - 2] if ind else xs)
        def col_right(x):
            nxt = [b for b in bounds if b > x + 25]
            return nxt[0] if nxt else pg.width
        items = []
        for t in toks:
            colx = round(t['x0'] / 20) * 20
            same = sorted([u for u in toks if abs(round(u['x0'] / 20) * 20 - colx) < 1 and u['top'] > t['top'] + 2], key=lambda u: u['top'])
            bottom = same[0]['top'] - 2 if same else pg.height - 40
            if t['text'].endswith('.0'):
                below = [u['top'] for u in (toks + ind if ind else same) if u['top'] > t['top'] + 2]
                if below: bottom = min(bottom, min(below) - 2)
            right = pg.width if (t['text'].endswith('.0') and ind) else col_right(t['x0'])
            ws = [w for w in words if w is not t and w['x0'] >= t['x1'] - 1 and w['x0'] < right and t['top'] - 3 <= w['top'] < bottom and not NUM2.match(w['text']) and not NUM3.match(w['text'])]
            out = []
            for row in lines_of(ws):
                s = ' '.join(w['text'] for w in row)
                if s.startswith('•') or re.fullmatch(r'\d+', s): break
                out.append(s)
            txt = re.sub(r'\s+', ' ', ' '.join(out)).strip()
            items.append((t['text'], txt, pno))
        for no, txt, p in items:
            a, b = no.split('.')
            if b == '0':
                ex = next((l for l in m['los'] if l['no'] == no), None)
                if ex: ex['text'] = ex['text'] or txt
                else: m['los'].append({'no': no, 'text': txt, 'page': p, 'acs': []})
            else:
                lo = next((l for l in m['los'] if l['no'] == a + '.0'), None)
                if lo is None: lo = {'no': a + '.0', 'text': '', 'page': p, 'acs': []}; m['los'].append(lo)
                if not any(x['no'] == no for x in lo['acs']): lo['acs'].append({'no': no, 'text': txt, 'page': p})
    for m in modules.values():
        m['los'].sort(key=lambda l: int(l['no'].split('.')[0]))
        for l in m['los']: l['acs'].sort(key=lambda x: int(x['no'].split('.')[1]))
    return list(modules.values())
if __name__ == '__main__':
    print(json.dumps(extract(sys.argv[1], sys.argv[2]), indent=1, ensure_ascii=False))
