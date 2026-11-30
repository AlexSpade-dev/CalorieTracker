// Date and period helpers used by the Analytics screen (kept here so they can be unit-tested).
// A "day key" is a local-time string like "2026-11-27".

export const MIN_YEAR = 1900;
export const MAX_YEAR = 5000;
export const MIN_KEY = `${MIN_YEAR}-01-01`;
export const MAX_KEY = `${MAX_YEAR}-12-31`;

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
export const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();

// first and last day of the period that contains date `a`
export function bounds(range, a) {
  if (range === 'Day') return [a, a];
  if (range === 'Week') { const m = mondayOf(a); return [m, addDays(m, 6)]; }
  if (range === 'Month') return [new Date(a.getFullYear(), a.getMonth(), 1), new Date(a.getFullYear(), a.getMonth() + 1, 0)];
  return [new Date(a.getFullYear(), 0, 1), new Date(a.getFullYear(), 11, 31)];
}

// every day key in the period (Year only lists days that have data)
export function keysFor(range, a, byDay) {
  if (range === 'Day') return [dayKey(a)];
  if (range === 'Week') { const m = mondayOf(a); return Array.from({ length: 7 }, (_, i) => dayKey(addDays(m, i))); }
  if (range === 'Month') return Array.from({ length: daysIn(a.getFullYear(), a.getMonth()) }, (_, i) => dayKey(new Date(a.getFullYear(), a.getMonth(), i + 1)));
  const y = String(a.getFullYear());
  return Object.keys(byDay || {}).filter((k) => k.startsWith(y)).sort();
}
