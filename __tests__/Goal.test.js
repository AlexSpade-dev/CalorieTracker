import { baseBurn, calcGoal, checkBody, describeDuration, estimateTime, goalType } from '../src/lib/calories';

const man = { sex: 'Male', age: 30, height: 175, weight: 80, target: 70, level: 'moderate' };

describe('goalType', () => {
  test('lose, gain and maintain from weight versus target', () => {
    expect(goalType({ weight: 80, target: 70 })).toBe('lose');
    expect(goalType({ weight: 60, target: 65 })).toBe('gain');
    expect(goalType({ weight: 70, target: 70.4 })).toBe('maintain');
  });
  test('missing details count as maintain', () => {
    expect(goalType()).toBe('maintain');
    expect(goalType({ weight: 70 })).toBe('maintain');
  });
});

describe('baseBurn', () => {
  test('is the maintenance burn from the profile, or null without details', () => {
    expect(baseBurn(man)).toBe(2711);
    expect(baseBurn({})).toBeNull();
  });
});

describe('estimateTime', () => {
  test('losing 10 kg on a 500 kcal deficit takes about 154 days', () => {
    const g = calcGoal(man);
    const r = estimateTime({ weight: 80, target: 70, goal: g.goal, tdee: g.tdee });
    expect(r.type).toBe('lose');
    expect(r.days).toBe(154);
    expect(r.perWeek).toBe(0.46);
  });
  test('gaining 5 kg on a 300 kcal surplus takes about 129 days', () => {
    const g = calcGoal({ ...man, weight: 60, target: 65 });
    expect(estimateTime({ weight: 60, target: 65, goal: g.goal, tdee: g.tdee }).days).toBe(129);
  });
  test('maintaining needs no time', () => {
    expect(estimateTime({ weight: 70, target: 70.2, goal: 2560, tdee: 2556 }).days).toBe(0);
  });
  test('returns null when the goal does not move weight the right way', () => {
    expect(estimateTime({ weight: 35, target: 30, goal: 1200, tdee: 900 })).toBeNull();
    expect(estimateTime({ weight: 80, target: 70 })).toBeNull();
  });
});

describe('describeDuration', () => {
  test('days, weeks, months and years', () => {
    expect(describeDuration(5)).toBe('5 days');
    expect(describeDuration(40)).toBe('about 6 weeks');
    expect(describeDuration(200)).toBe('about 7 months');
    expect(describeDuration(500)).toBe('about 1 year 4 months');
  });
});

describe('checkBody (sanity checks)', () => {
  test('blocks impossible values', () => {
    const r = checkBody({ age: '130', height: '90', weight: '20', target: '400' });
    expect(r.errors.map((e) => e.field).sort()).toEqual(['age', 'height', 'target', 'weight']);
  });
  test('empty fields are not errors here', () => {
    expect(checkBody({ age: '', height: '', weight: '', target: '' }).errors).toEqual([]);
  });
  test('warns for under 18, a target below BMI 18.5, and very large changes', () => {
    expect(checkBody({ age: '15' }).warnings).toHaveLength(1);
    expect(checkBody({ height: '170', target: '50' }).warnings[0]).toMatch(/BMI/);
    expect(checkBody({ weight: '120', target: '80' }).warnings[0]).toMatch(/big change/);
  });
  test('normal values give no warnings', () => {
    const r = checkBody({ age: '25', height: '170', weight: '75', target: '68' });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
});