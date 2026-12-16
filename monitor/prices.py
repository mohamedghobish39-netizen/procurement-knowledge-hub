#!/usr/bin/env python3
"""Prices collector: exchange rates, energy spot prices and monthly commodity prices from official free sources.

Sources (all public, free, shown on the site with source name and data date):
  - Precious metals: daily official gold, silver, platinum and palladium prices (Central Bank of Azerbaijan) via Frankfurter.
  - Exchange rates: central-bank rates (CBE, SAMA, CBUAE, ECB) through the Frankfurter API (api.frankfurter.dev, no key).
  - Energy: U.S. EIA daily spot price history files (Brent, WTI, Henry Hub), public, no key.
  - Metals, grains and other commodities: World Bank "Pink Sheet" monthly averages (xlsx).

Never invents a value: a group whose fetch fails keeps its last good data with its original dates, and the
page marks it as old. Usage: python3 monitor/prices.py [dataDir]   (needs: pip install xlrd openpyxl)
"""
import datetime as dt
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

UA = 'ProcXpertKnowledgeHub/0.7 (price listing; https://github.com/mohamedghobish39-netizen/procurement-knowledge-hub)'
FX_API = 'https://api.frankfurter.dev/v2/rates'
WB_INDEX = 'https://www.worldbank.org/en/research/commodity-markets'


def http_get(url, timeout=60):
    req = urllib.request.Request(url, headers={'user-agent': UA, 'accept': '*/*'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def now_iso(now=None):
    return (now or dt.datetime.now(dt.timezone.utc)).strftime('%Y-%m-%dT%H:%M:%SZ')


# ---------- exchange rates ----------
def fx_url(g, today, days=20):
    base = g.get('base') or g['local']
    q = {'base': base, 'quotes': ','.join(g['quotes']), 'providers': g['provider'],
         'from': (today - dt.timedelta(days=days)).isoformat(), 'to': today.isoformat()}
    return FX_API + '?' + urllib.parse.urlencode(q)


def fx_items(g, rows):
    """rows: [{date, base, quote, rate}] from Frankfurter. For a local-currency group the API gives quote per 1 local,
    so we invert to show '1 USD = x EGP'. For a base group ('base': 'USD') the rate is already '1 USD = x quote'."""
    by = {}
    for r in rows or []:
        if r.get('quote') in g['quotes'] and isinstance(r.get('rate'), (int, float)) and r['rate'] > 0:
            by.setdefault(r['quote'], []).append((r['date'], r['rate']))
    items = []
    for q in g['quotes']:
        pts = sorted(by.get(q, []))
        if not pts:
            continue
        if not g.get('base'):
            pts = [(d, 1 / v) for d, v in pts]
        pts = [(d, round(v, 6 if v < 1 else 4)) for d, v in pts]
        it = {'code': q, 'date': pts[-1][0], 'value': pts[-1][1], 'spark': [v for _, v in pts[-15:]]}
        if len(pts) > 1:
            it['prev'] = pts[-2][1]
            it['prevDate'] = pts[-2][0]
        items.append(it)
    return items


# ---------- precious metals (central-bank daily prices via Frankfurter) ----------
def metal_url(provider, code, today, days=20):
    q = {'base': code, 'quotes': 'USD', 'providers': provider, 'from': (today - dt.timedelta(days=days)).isoformat(), 'to': today.isoformat()}
    return FX_API + '?' + urllib.parse.urlencode(q)


def metal_points(rows):
    return sorted((r['date'], float(r['rate'])) for r in rows or [] if r.get('quote') == 'USD' and isinstance(r.get('rate'), (int, float)) and r['rate'] > 0)


# ---------- energy (EIA history .xls) ----------
def eia_points(xls_bytes, keep=30):
    import xlrd
    b = xlrd.open_workbook(file_contents=xls_bytes)
    s = b.sheet_by_name('Data 1')
    pts = []
    for i in range(3, s.nrows):
        d, v = s.cell_value(i, 0), s.cell_value(i, 1)
        if isinstance(d, float) and isinstance(v, float):
            pts.append((xlrd.xldate_as_datetime(d, b.datemode).date().isoformat(), v))
    return pts[-keep:]


def series_item(sid, pts, extra):
    if not pts:
        return None
    it = {'id': sid, 'date': pts[-1][0], 'value': round(pts[-1][1], 3), 'spark': [round(v, 3) for _, v in pts[-15:]], **extra}
    if len(pts) > 1:
        it['prev'] = round(pts[-2][1], 3)
        it['prevDate'] = pts[-2][0]
    return it


# ---------- World Bank Pink Sheet (monthly .xlsx) ----------
def wb_link(html, fallback):
    m = re.findall(r'https://thedocs\.worldbank\.org/[^"\'\s>]*CMO-Historical-Data-Monthly\.xlsx', html or '')
    return m[0] if m else fallback


def wb_table(xlsx_bytes):
    """Returns (updated_text, headers, units, rows) from the 'Monthly Prices' sheet."""
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(xlsx_bytes), read_only=True, data_only=True)
    ws = wb['Monthly Prices']
    rows = list(ws.iter_rows(values_only=True))
    updated = next((str(r[0]) for r in rows[:6] if r and isinstance(r[0], str) and r[0].startswith('Updated')), '')
    hi = next(i for i, r in enumerate(rows) if r and 'Copper' in r)
    return updated, list(rows[hi]), list(rows[hi + 1]), [r for r in rows[hi + 2:] if r and isinstance(r[0], str) and re.match(r'^\d{4}M\d\d$', r[0])]


def pub_date(text):
    """'Updated on December 02, 2026' -> '2026-12-02' (None if the wording changes)."""
    try:
        return dt.datetime.strptime(text.replace('Updated on', '').strip(), '%B %d, %Y').date().isoformat()
    except ValueError:
        return None


def wb_items(series, headers, units, rows, keep=13):
    items = []
    for s in series:
        if s['col'] not in headers:
            continue
        c = headers.index(s['col'])
        pts = [(f"{r[0][:4]}-{r[0][5:]}", float(r[c])) for r in rows if isinstance(r[c], (int, float))][-keep:]
        unit = str(units[c] or '').strip('()')
        it = series_item(s['id'], pts, {'unit': unit, 'group': s['group']})
        if it:
            items.append(it)
    return items


# ---------- run ----------
def collect(cfg, get=http_get, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    at, today = now_iso(now), now.date()
    out, runs = {'fx': {}, 'precious': None, 'energy': None, 'monthly': None}, []

    for g in cfg['fx']:
        run = {'part': 'fx:' + g['id'], 'at': at}
        try:
            rows = json.loads(get(fx_url(g, today)))
            items = fx_items(g, rows)
            if not items:
                raise ValueError('no rates returned')
            out['fx'][g['id']] = {'fetched': at, 'items': items}
            run.update(result='ok', items=len(items))
        except Exception as e:  # noqa: BLE001 - every failure is reported, none is fatal
            run.update(result='error', error=str(e)[:200])
        runs.append(run)

    pm = cfg.get('precious')
    if pm:
        items, errs = [], []
        for s in pm['series']:
            try:
                it = series_item(s['id'], metal_points(json.loads(get(metal_url(pm['provider'], s['code'], today)))), {'unit': pm['unit']})
                if it:
                    items.append(it)
                else:
                    errs.append(f"{s['id']}: no prices returned")
            except Exception as ex:  # noqa: BLE001
                errs.append(f"{s['id']}: {str(ex)[:120]}")
        if items:
            out['precious'] = {'fetched': at, 'items': items}
        runs.append({'part': 'precious', 'at': at, 'result': 'ok' if items and not errs else 'error' if not items else 'partial', 'items': len(items), **({'error': '; '.join(errs)} if errs else {})})

    e = cfg['energy']
    items, errs = [], []
    for s in e['series']:
        try:
            it = series_item(s['id'], eia_points(get(s['file'])), {'unit': s['unit']})
            if it:
                items.append(it)
        except Exception as ex:  # noqa: BLE001
            errs.append(f"{s['id']}: {str(ex)[:120]}")
        time.sleep(0.5 if get is http_get else 0)
    if items:
        out['energy'] = {'fetched': at, 'items': items}
    runs.append({'part': 'energy', 'at': at, 'result': 'ok' if items and not errs else 'error' if not items else 'partial', 'items': len(items), **({'error': '; '.join(errs)} if errs else {})})

    m = cfg['monthly']
    if m.get('enabled') is False:
        return out, runs
    try:
        try:
            link = wb_link(get(WB_INDEX).decode('utf-8', 'ignore'), m['file'])
        except Exception:  # noqa: BLE001 - fall back to the configured file link
            link = m['file']
        updated, headers, units, rows = wb_table(get(link))
        items = wb_items(m['series'], headers, units, rows)
        if not items:
            raise ValueError('no series found')
        out['monthly'] = {'fetched': at, 'published': pub_date(updated), 'file': link, 'items': items}
        runs.append({'part': 'monthly', 'at': at, 'result': 'ok', 'items': len(items)})
    except Exception as ex:  # noqa: BLE001
        runs.append({'part': 'monthly', 'at': at, 'result': 'error', 'error': str(ex)[:200]})
    return out, runs


def merge(prev, new, at, cfg=None):
    """Keep the last good data for any part that failed this time (with its own old dates)."""
    prev = prev or {}
    fx = dict(prev.get('fx') or {})
    fx.update(new['fx'])
    return {'updated': at, 'fx': fx, 'precious': new.get('precious') or prev.get('precious'), 'energy': new['energy'] or prev.get('energy'), 'monthly': None if (cfg or {}).get('monthly', {}).get('enabled') is False else new['monthly'] or prev.get('monthly')}


def main():
    data_dir = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'data'))
    with open(os.path.join(data_dir, 'price-sources.json'), encoding='utf-8') as f:
        cfg = json.load(f)
    path = os.path.join(data_dir, 'prices', 'prices.json')
    try:
        with open(path, encoding='utf-8') as f:
            prev = json.load(f)
    except Exception:  # noqa: BLE001
        prev = {}
    new, runs = collect(cfg)
    at = runs[0]['at']
    data = merge(prev, new, at, cfg)
    data['runs'] = runs
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    for r in runs:
        print(f"{r['part']}: {r['result']} {r.get('items', 0)} {r.get('error', '')}")
    if not any(r['result'] == 'ok' for r in runs):
        sys.exit(1)


if __name__ == '__main__':
    main()
