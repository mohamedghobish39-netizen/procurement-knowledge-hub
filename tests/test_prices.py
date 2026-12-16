"""Tests for monitor/prices.py. Run: python3 -m unittest discover -s tests -p 'test_*.py'"""
import datetime as dt
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'monitor'))
import prices  # noqa: E402

CFG = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'price-sources.json'), encoding='utf-8'))
NOW = dt.datetime(2026, 12, 15, 12, tzinfo=dt.timezone.utc)


class FX(unittest.TestCase):
    def test_url(self):
        g = CFG['fx'][0]
        u = prices.fx_url(g, NOW.date())
        self.assertIn('providers=CBE', u)
        self.assertIn('base=EGP', u)
        self.assertIn('from=2026-11-25', u)

    def test_local_group_is_inverted(self):
        g = {'local': 'EGP', 'quotes': ['USD', 'EUR']}
        rows = [{'date': '2026-12-14', 'quote': 'USD', 'rate': 0.02}, {'date': '2026-12-15', 'quote': 'USD', 'rate': 0.025}, {'date': '2026-12-15', 'quote': 'XXX', 'rate': 1}]
        items = prices.fx_items(g, rows)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['value'], 40.0)
        self.assertEqual(items[0]['prev'], 50.0)
        self.assertEqual(items[0]['date'], '2026-12-15')

    def test_base_group_kept(self):
        items = prices.fx_items({'base': 'USD', 'quotes': ['EUR']}, [{'date': '2026-12-15', 'quote': 'EUR', 'rate': 0.93171}])
        self.assertEqual(items[0]['value'], 0.93171)
        self.assertNotIn('prev', items[0])


class Precious(unittest.TestCase):
    def test_url_and_points(self):
        u = prices.metal_url('CBAR', 'XAU', NOW.date())
        self.assertIn('base=XAU', u)
        self.assertIn('providers=CBAR', u)
        pts = prices.metal_points([{'date': '2026-12-16', 'quote': 'USD', 'rate': 3688.0}, {'date': '2026-12-15', 'quote': 'USD', 'rate': 3703.27}, {'date': '2026-12-15', 'quote': 'EUR', 'rate': 1}])
        self.assertEqual(pts, [('2026-12-15', 3703.27), ('2026-12-16', 3688.0)])


class WorldBank(unittest.TestCase):
    def test_link_found_or_fallback(self):
        html = '<a href="https://thedocs.worldbank.org/en/doc/abc/related/CMO-Historical-Data-Monthly.xlsx">x</a>'
        self.assertTrue(prices.wb_link(html, 'F').endswith('Monthly.xlsx'))
        self.assertEqual(prices.wb_link('nothing', 'F'), 'F')

    def test_items_and_dates(self):
        h = [None, 'Copper', 'Gold']
        u = [None, '($/mt)', '($/troy oz)']
        rows = [('2026M10', 12000.0, '…'), ('2026M11', 13109.0, 3821.0)]
        items = prices.wb_items([{'id': 'copper', 'col': 'Copper', 'group': 'metals'}, {'id': 'gold', 'col': 'Gold', 'group': 'precious'}, {'id': 'x', 'col': 'Missing', 'group': 'g'}], h, u, rows)
        self.assertEqual([i['id'] for i in items], ['copper', 'gold'])
        self.assertEqual(items[0]['date'], '2026-11')
        self.assertEqual(items[0]['prev'], 12000.0)
        self.assertEqual(items[0]['unit'], '$/mt')
        self.assertNotIn('prev', items[1])

    def test_pub_date(self):
        self.assertEqual(prices.pub_date('Updated on December 02, 2026'), '2026-12-02')
        self.assertIsNone(prices.pub_date('something else'))


class Run(unittest.TestCase):
    def test_failures_are_reported_and_old_data_kept(self):
        def get(url):
            raise OSError('down')
        new, runs = prices.collect(CFG, get=get, now=NOW)
        self.assertTrue(all(r['result'] == 'error' for r in runs))
        prev = {'fx': {'egp': {'fetched': 'old', 'items': [{'code': 'USD', 'date': '2026-12-10', 'value': 50}]}}, 'energy': {'items': [1]}, 'monthly': None}
        merged = prices.merge(prev, new, 'now')
        self.assertEqual(merged['fx']['egp']['items'][0]['date'], '2026-12-10')
        self.assertEqual(merged['energy'], {'items': [1]})
        self.assertIsNone(merged['monthly'])


class Disabled(unittest.TestCase):
    def test_monthly_disabled_is_not_fetched_or_kept(self):
        calls = []
        def get(url):
            calls.append(url)
            raise OSError('down')
        cfg = {**CFG, 'monthly': {**CFG['monthly'], 'enabled': False}}
        new, runs = prices.collect(cfg, get=get, now=NOW)
        self.assertFalse(any('worldbank' in u for u in calls))
        self.assertNotIn('monthly', [r['part'] for r in runs])
        self.assertIsNone(prices.merge({'monthly': {'items': [1]}}, new, 'now', cfg)['monthly'])


if __name__ == '__main__':
    unittest.main()
