// Helpers for the Prices page. Pure functions (no DOM) so they can be tested in Node.

// How old the data itself may be before the page flags it as old. FX is published every working day,
// EIA spot prices about a week late, World Bank monthly averages early each month for the month before.
export const MAX_AGE_DAYS = { fx: 5, energy: 16, monthly: 70 };

// '2026-11' (a month) counts from the end of that month; '2026-12-08' from that day.
export function dataAgeDays(date, now = new Date()) {
  if (!date) return Infinity;
  let t;
  if (/^\d{4}-\d{2}$/.test(date)) { const [y, m] = date.split('-').map(Number); t = Date.UTC(y, m, 0); }
  else t = Date.parse(date + 'T00:00:00Z');
  return Number.isNaN(t) ? Infinity : Math.max(0, (now.getTime() - t) / 864e5);
}
export const isOld = (kind, date, now = new Date()) => dataAgeDays(date, now) > MAX_AGE_DAYS[kind];

export function change(it) {
  if (!it || typeof it.prev !== 'number' || typeof it.value !== 'number' || it.prev === 0) return null;
  return { abs: it.value - it.prev, pct: (it.value - it.prev) / it.prev * 100 };
}

// Decimal places that keep 4 to 5 significant digits for the size of the number.
export const decimals = v => { const a = Math.abs(v); return a >= 1000 ? 0 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : 6; };

// Inline SVG sparkline points for a series, scaled into w x h. Returns '' when there is nothing to draw.
export function sparkPoints(vals, w = 80, h = 22) {
  const v = (vals || []).filter(x => typeof x === 'number');
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  return v.map((x, i) => `${(i / (v.length - 1) * w).toFixed(1)},${(h - 1 - (x - lo) / span * (h - 2)).toFixed(1)}`).join(' ');
}
