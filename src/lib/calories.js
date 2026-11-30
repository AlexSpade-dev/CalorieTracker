// Daily calorie goal from the sign-up body details (Mifflin-St Jeor + activity multiplier).
// Used by SignUp step 2 (live preview) and App.js (saved to the profile).
const MULT = { light: 1.2, moderate: 1.55, very: 1.75 };

export function calcGoal({ sex, age, height, weight, target, level } = {}) {
  const a = +age, h = +height, w = +weight, t = +target;
  if (!(a > 0 && h > 0 && w > 0)) return null;
  const bmr = 10 * w + 6.25 * h - 5 * a + (sex === 'Female' ? -161 : 5);
  const tdee = bmr * (MULT[level] || 1.55);
  const diff = t > 0 ? t - w : 0; // negative = wants to lose weight
  const adj = diff < -0.5 ? -500 : diff > 0.5 ? 300 : 0; // deficit / surplus / maintain
  const goal = Math.min(6000, Math.max(1200, Math.round((tdee + adj) / 10) * 10));
  return { bmr: Math.round(bmr), tdee: Math.round(tdee), goal };
}
// ---------------------------------------------------------------------------------------------
// Goal type, base burn, time-to-goal estimate and input sanity checks
// ---------------------------------------------------------------------------------------------
export const GOAL_LABEL = { lose: 'Lose weight', maintain: 'Maintain weight', gain: 'Gain weight' };
const KCAL_PER_KG = 7700; // rule of thumb: about 7,700 kcal of surplus or deficit per kg of body weight

// lose / maintain / gain, from current weight versus target weight (within 0.5 kg counts as maintain)
export function goalType({ weight, target } = {}) {
  const w = +weight, t = +target;
  if (!(w > 0 && t > 0)) return 'maintain';
  if (t < w - 0.5) return 'lose';
  if (t > w + 0.5) return 'gain';
  return 'maintain';
}

// estimated calories burned per day (maintenance level) from the profile; null when details are missing
export function baseBurn(p = {}) {
  const r = calcGoal({ ...p, target: p.weight });
  return r ? r.tdee : null;
}

// How long to reach the target weight at the daily goal. Returns null when the goal would not move
// the weight the right way (for example the 1,200 kcal floor leaves no deficit).
export function estimateTime({ weight, target, goal, tdee } = {}) {
  const w = +weight, t = +target, g = +goal, b = +tdee;
  if (!(w > 0 && t > 0 && g > 0 && b > 0)) return null;
  const diff = t - w;
  if (Math.abs(diff) <= 0.5) return { type: 'maintain', days: 0, perWeek: 0, date: null };
  const daily = g - b; // kcal per day above (+) or below (-) maintenance
  if ((diff < 0 && daily >= 0) || (diff > 0 && daily <= 0)) return null;
  const perDay = Math.abs(daily) / KCAL_PER_KG;
  const days = Math.ceil(Math.abs(diff) / perDay);
  return { type: diff < 0 ? 'lose' : 'gain', days, perWeek: Math.round(perDay * 7 * 100) / 100, date: new Date(Date.now() + days * 86400000) };
}

export function describeDuration(days) {
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`;
  if (days < 70) return `about ${Math.round(days / 7)} weeks`;
  const m = Math.round(days / 30.4);
  if (m < 12) return `about ${m} months`;
  const y = Math.floor(m / 12), r = m % 12;
  return `about ${y} ${y === 1 ? 'year' : 'years'}${r ? ` ${r} ${r === 1 ? 'month' : 'months'}` : ''}`;
}

export const bmi = (weightKg, heightCm) => (+weightKg > 0 && +heightCm > 0 ? +weightKg / ((+heightCm / 100) ** 2) : null);

// Realistic ranges (errors block sign-up) and gentle warnings. Empty fields are ignored here.
export function checkBody({ age, height, weight, target } = {}) {
  const errors = [], warnings = [];
  const has = (v) => v !== '' && v != null && +v > 0;
  const a = +age, h = +height, w = +weight, t = +target;
  if (has(age) && (a < 5 || a > 120)) errors.push({ field: 'age', msg: 'Age must be between 5 and 120.' });
  if (has(height) && (h < 100 || h > 250)) errors.push({ field: 'height', msg: 'Height must be between 100 and 250 cm.' });
  if (has(weight) && (w < 30 || w > 300)) errors.push({ field: 'weight', msg: 'Weight must be between 30 and 300 kg.' });
  if (has(target) && (t < 30 || t > 300)) errors.push({ field: 'target', msg: 'Target weight must be between 30 and 300 kg.' });
  if (has(age) && a >= 5 && a < 18) warnings.push('The calorie formula is meant for adults. For under 18, ask a doctor or dietitian for a calorie goal.');
  if (has(height) && has(target) && h >= 100 && h <= 250 && t >= 30 && t <= 300) {
    const b = bmi(t, h);
    if (b < 18.5) warnings.push(`A target of ${t} kg gives a BMI of ${b.toFixed(1)}, below the healthy range (18.5 to 24.9). A doctor or dietitian can help you pick a safe target.`);
  }
  if (has(weight) && has(target) && Math.abs(t - w) > 30) warnings.push('That is a big change. Consider reaching it in smaller steps, such as 5 kg at a time.');
  return { errors, warnings };
}