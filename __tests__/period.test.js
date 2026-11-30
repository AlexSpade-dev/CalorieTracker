import { MAX_KEY, MAX_YEAR, MIN_KEY, MIN_YEAR, addDays, bounds, dayKey, daysIn, keysFor, mondayOf, parseKey } from '../src/lib/period';

const k = (y, m, d) => dayKey(new Date(y, m - 1, d)); // k(2026, 11, 27) -> '2026-11-27'

describe('day keys', () => {
  test('dayKey pads month and day', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 10, 27))).toBe('2026-11-27');
  });
  test('parseKey and dayKey round-trip', () => {
    expect(dayKey(parseKey('2026-11-27'))).toBe('2026-11-27');
    expect(parseKey('2024-02-29').getDate()).toBe(29);
  });
});

describe('addDays', () => {
  test('crosses month and year ends', () => {
    expect(dayKey(addDays(parseKey('2026-11-30'), 1))).toBe('2026-12-01');
    expect(dayKey(addDays(parseKey('2026-12-31'), 1))).toBe('2027-01-01');
    expect(dayKey(addDays(parseKey('2026-03-01'), -1))).toBe('2026-02-28');
  });
  test('does not change the date it was given', () => {
    const d = parseKey('2026-11-27');
    addDays(d, 10);
    expect(dayKey(d)).toBe('2026-11-27');
  });
});

describe('mondayOf (weeks start on Monday)', () => {
  test('Sunday belongs to the week that started the Monday before', () => {
    expect(dayKey(mondayOf(parseKey('2026-11-29')))).toBe('2026-11-23');
  });
  test('Monday is its own week start', () => {
    expect(dayKey(mondayOf(parseKey('2026-11-23')))).toBe('2026-11-23');
  });
  test('midweek', () => {
    expect(dayKey(mondayOf(parseKey('2026-11-25')))).toBe('2026-11-23');
  });
});

describe('daysIn (month length)', () => {
  test('leap years', () => {
    expect(daysIn(2024, 1)).toBe(29);
    expect(daysIn(2000, 1)).toBe(29);
    expect(daysIn(2028, 1)).toBe(29);
  });
  test('non-leap years, including 2100', () => {
    expect(daysIn(2026, 1)).toBe(28);
    expect(daysIn(2100, 1)).toBe(28);
  });
  test('30 and 31 day months', () => {
    expect(daysIn(2026, 10)).toBe(30); // November
    expect(daysIn(2026, 11)).toBe(31); // December
  });
});

describe('bounds (first and last day of a period)', () => {
  const a = parseKey('2026-11-27');
  const range = (r, d = a) => bounds(r, d).map(dayKey);
  test('Day', () => { expect(range('Day')).toEqual(['2026-11-27', '2026-11-27']); });
  test('Week runs Monday to Sunday', () => { expect(range('Week')).toEqual(['2026-11-23', '2026-11-29']); });
  test('Week that spans two months and two years', () => {
    expect(range('Week', parseKey('2026-12-31'))).toEqual(['2026-12-28', '2027-01-03']);
  });
  test('Month', () => { expect(range('Month')).toEqual(['2026-11-01', '2026-11-30']); });
  test('Month in a leap year', () => { expect(range('Month', parseKey('2024-02-10'))).toEqual(['2024-02-01', '2024-02-29']); });
  test('Year', () => { expect(range('Year')).toEqual(['2026-01-01', '2026-12-31']); });
});

describe('keysFor (days shown in a period)', () => {
  const a = parseKey('2026-11-27');
  test('Day is just that day', () => { expect(keysFor('Day', a, {})).toEqual(['2026-11-27']); });
  test('Week has 7 consecutive days starting Monday', () => {
    const w = keysFor('Week', a, {});
    expect(w).toHaveLength(7);
    expect(w[0]).toBe('2026-11-23');
    expect(w[6]).toBe('2026-11-29');
  });
  test('Month has every day of the month', () => {
    const m = keysFor('Month', a, {});
    expect(m).toHaveLength(30);
    expect(m[0]).toBe('2026-11-01');
    expect(m[29]).toBe('2026-11-30');
  });
  test('February 2028 has 29 days', () => { expect(keysFor('Month', parseKey('2028-02-15'), {})).toHaveLength(29); });
  test('Year lists only days that have data, sorted, for that year only', () => {
    const data = { '2026-11-27': 1, '2025-12-30': 1, '2026-03-02': 1, '2027-01-01': 1 };
    expect(keysFor('Year', a, data)).toEqual(['2026-03-02', '2026-11-27']);
  });
  test('Year with no data (or no data object) is empty', () => {
    expect(keysFor('Year', a, {})).toEqual([]);
    expect(keysFor('Year', a)).toEqual([]);
  });
});

describe('browsing limits (1900 to 5000)', () => {
  test('constants', () => {
    expect(MIN_YEAR).toBe(1900);
    expect(MAX_YEAR).toBe(5000);
    expect(MIN_KEY).toBe('1900-01-01');
    expect(MAX_KEY).toBe('5000-12-31');
  });
  test('day keys sort correctly as text across the whole range', () => {
    expect(MIN_KEY < '2026-11-27').toBe(true);
    expect('2026-11-27' < MAX_KEY).toBe(true);
    expect('999-01-01' < MIN_KEY).toBe(false); // would be wrong without 4-digit years
  });
  test('the last day of the range is Dec 31, 5000 and the next day is past the limit', () => {
    const end = bounds('Year', parseKey('5000-06-15'))[1];
    expect(dayKey(end)).toBe(MAX_KEY);
    expect(dayKey(addDays(end, 1)) > MAX_KEY).toBe(true);
  });
  test('the first day of the range is Jan 1, 1900 and the day before is past the limit', () => {
    const start = bounds('Year', parseKey('1900-06-15'))[0];
    expect(dayKey(start)).toBe(MIN_KEY);
    expect(dayKey(addDays(start, -1)) < MIN_KEY).toBe(true);
  });
  test('weeks and months still build correctly in 1900 and 5000', () => {
    expect(keysFor('Week', parseKey(MIN_KEY), {})).toHaveLength(7);
    expect(keysFor('Month', parseKey(MAX_KEY), {})).toHaveLength(31);
    expect(keysFor('Month', parseKey('1900-02-10'), {})).toHaveLength(28); // 1900 was not a leap year
  });
});
