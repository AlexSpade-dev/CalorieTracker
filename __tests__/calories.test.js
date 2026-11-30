import { calcGoal } from '../src/lib/calories';

// Mifflin-St Jeor: BMR = 10*kg + 6.25*cm - 5*age + (male +5 / female -161), then x activity.
// Expected numbers below were worked out by hand, not copied from the function.
describe('calcGoal (daily calorie goal)', () => {
  const man = { sex: 'Male', age: 30, height: 175, weight: 70, target: 70, level: 'moderate' };

  test('returns null when body details are missing or not positive', () => {
    expect(calcGoal()).toBeNull();
    expect(calcGoal({})).toBeNull();
    expect(calcGoal({ ...man, age: 0 })).toBeNull();
    expect(calcGoal({ ...man, height: '' })).toBeNull();
    expect(calcGoal({ ...man, weight: -5 })).toBeNull();
  });

  test('maintaining weight, moderate activity (man)', () => {
    // BMR 1648.75, x1.55 = 2555.56 -> rounded to nearest 10
    const r = calcGoal(man);
    expect(r.bmr).toBe(1649);
    expect(r.tdee).toBe(2556);
    expect(r.goal).toBe(2560);
  });

  test('female formula and light activity', () => {
    // BMR 1345.25, x1.2 = 1614.3
    const r = calcGoal({ sex: 'Female', age: 25, height: 165, weight: 60, target: 60, level: 'light' });
    expect(r.bmr).toBe(1345);
    expect(r.goal).toBe(1610);
  });

  test('wants to lose weight: 500 kcal deficit', () => {
    // BMR 1748.75 x1.55 = 2710.56, minus 500 = 2210.56
    expect(calcGoal({ ...man, weight: 80, target: 70 }).goal).toBe(2210);
  });

  test('wants to gain weight: 300 kcal surplus', () => {
    // BMR 1548.75 x1.55 = 2400.56, plus 300 = 2700.56
    expect(calcGoal({ ...man, weight: 60, target: 65 }).goal).toBe(2700);
  });

  test('a target within half a kilo counts as maintaining', () => {
    expect(calcGoal({ ...man, target: 70.4 }).goal).toBe(2560);
    expect(calcGoal({ ...man, target: 69.6 }).goal).toBe(2560);
  });

  test('no target given means no adjustment', () => {
    expect(calcGoal({ ...man, target: '' }).goal).toBe(2560);
  });

  test('goal never drops below 1200 kcal', () => {
    // BMR 664 x1.2 = 796.8, minus 500 = 296.8 -> clamped
    expect(calcGoal({ sex: 'Female', age: 80, height: 140, weight: 35, target: 30, level: 'light' }).goal).toBe(1200);
  });

  test('goal never goes above 6000 kcal', () => {
    expect(calcGoal({ sex: 'Male', age: 20, height: 210, weight: 250, target: 270, level: 'very' }).goal).toBe(6000);
  });

  test('unknown activity level behaves like moderate', () => {
    expect(calcGoal({ ...man, level: 'banana' }).goal).toBe(2560);
    expect(calcGoal({ ...man, level: undefined }).goal).toBe(2560);
  });

  test('numbers typed as text (from form fields) work', () => {
    expect(calcGoal({ sex: 'Male', age: '30', height: '175', weight: '70', target: '70', level: 'moderate' }).goal).toBe(2560);
  });
});
