import AsyncStorage from '@react-native-async-storage/async-storage';
import { IMG } from '../data/images';
import { supabase } from './supabase';

// Recipes come straight from the Spoonacular API (https://spoonacular.com/food-api).
// Put your key in .env:  EXPO_PUBLIC_SPOONACULAR_KEY=your-key
// NOTE: EXPO_PUBLIC_ values are bundled into the app, so anyone can extract the key from a
// published build. Fine for development; before publishing, move the call behind a server
// (e.g. a Supabase Edge Function) that holds the key.
const KEY = process.env.EXPO_PUBLIC_SPOONACULAR_KEY;
const BASE = 'https://api.spoonacular.com/recipes/complexSearch';

// Filter chip -> API query params (all five chips are handled by the API itself)
const FILTER_PARAMS = {
  'High Protein': { minProtein: 30 },
  Keto: { diet: 'ketogenic' },
  Vegan: { diet: 'vegan' },
  'Low Calorie (<400)': { maxCalories: 399 },
  'Quick Prep (<15m)': { maxReadyTime: 14 },
};

const SORT_PARAMS = {
  default: { sort: 'popularity', sortDirection: 'desc' },
  kcalAsc: { sort: 'calories', sortDirection: 'asc' },
  kcalDesc: { sort: 'calories', sortDirection: 'desc' },
  protein: { sort: 'protein', sortDirection: 'desc' },
  time: { sort: 'time', sortDirection: 'asc' },
};

const nutrient = (r, name) => Math.round(r.nutrition?.nutrients?.find((n) => n.name === name)?.amount ?? 0);

const slotFor = (types = []) => {
  const t = types.map((x) => x.toLowerCase());
  if (t.some((x) => ['breakfast', 'morning meal', 'brunch'].includes(x))) return 'Breakfast';
  if (t.some((x) => ['snack', 'appetizer', 'fingerfood', 'dessert', 'beverage', 'drink'].includes(x))) return 'Snack';
  if (t.some((x) => ['lunch', 'salad', 'soup'].includes(x))) return 'Lunch';
  return 'Dinner';
};

// API result -> the shape the Recipes screen already uses (nutrition is per serving)
const fromApi = (r) => {
  const protein = nutrient(r, 'Protein');
  const diets = (r.diets || []).map((d) => d.toLowerCase());
  const slot = slotFor(r.dishTypes);
  const tags = [];
  if (protein >= 30) tags.push('High Protein');
  if (diets.includes('ketogenic')) tags.push('Keto');
  if (diets.includes('vegan')) tags.push('Vegan');
  return {
    id: r.id, name: r.title, img: r.image, time: r.readyInMinutes ?? null,
    kcal: nutrient(r, 'Calories'), protein, carbs: nutrient(r, 'Carbohydrates'), fats: nutrient(r, 'Fat'),
    tags, slot, label: slot, featured: false,
    servings: r.servings ?? null,
    ingredients: [...new Set((r.extendedIngredients || []).map((i) => (i.name || '').toLowerCase()).filter(Boolean))], // names only, used by search
  };
};

const stripHtml = (h = '') => h.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

// ingredients + steps + servings + source link from a Spoonacular recipe object
const parseDetails = (r) => {
  let steps = (r.analyzedInstructions || []).flatMap((g) => (g.steps || []).map((x) => x.step)).filter(Boolean);
  if (!steps.length && r.instructions) steps = stripHtml(r.instructions.replace(/<\/(li|p)>/g, '\n')).split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
  return {
    servings: r.servings ?? null,
    sourceUrl: r.sourceUrl ?? null,
    ingredients: (r.extendedIngredients || []).filter((i) => i.original || i.name).map((i) => ({
      amount: typeof i.amount === 'number' ? i.amount : null, unit: i.unit || '', name: i.name || '', original: i.original || i.name,
    })),
    steps,
  };
};
const detailCache = new Map();

// ---- search + sort helpers (shared by the API path, the offline samples and the Favorites/Saved views) ----
// Every word typed must appear in the recipe name or in one of its ingredients; case is ignored.
export function matchesQuery(r, q = '') {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [r.name || '', ...(r.ingredients || [])].map((x) => x.toLowerCase());
  return words.every((w) => hay.some((h) => h.includes(w)));
}

const SORTERS = {
  kcalAsc: (a, b) => a.kcal - b.kcal,
  kcalDesc: (a, b) => b.kcal - a.kcal,
  protein: (a, b) => b.protein - a.protein,
  time: (a, b) => (a.time ?? Infinity) - (b.time ?? Infinity),
};
export const sortRows = (list, sort) => (SORTERS[sort] ? [...list].sort(SORTERS[sort]) : list);

// ---- servings: scale an ingredient from the recipe's own yield to the servings chosen on screen ----
const FRACS = [[0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞'], [1, '']];
export function fmtAmount(n) {
  if (n >= 10) return String(Math.round(n));
  const whole = Math.floor(n);
  const [val, sym] = FRACS.reduce((best, f) => (Math.abs(f[0] - (n - whole)) < Math.abs(best[0] - (n - whole)) ? f : best));
  const w = val === 1 ? whole + 1 : whole;
  if (w === 0 && !sym) return String(Math.round(n * 100) / 100);
  return `${w || ''}${sym}`;
}

// ing = { amount, unit, name, original }; recipeServings = how many servings those amounts make
export function scaleIngredient(ing, serv, recipeServings) {
  if (typeof ing === 'string') return ing;
  const k = serv / (recipeServings || 1);
  if (ing.amount == null || !ing.name || Math.abs(k - 1) < 1e-9) return ing.original;
  return `${fmtAmount(ing.amount * k)}${ing.unit ? ` ${ing.unit}` : ''} ${ing.name}`;
}

export const NO_SESSION = 'NO_SESSION'; // kept so the screen's import still works; not used with this API

// in-memory cache so repeating a search doesn't spend more of your daily API quota
const cache = new Map();

async function request(params) {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  if (cache.has(qs)) return cache.get(qs);
  const res = await fetch(`${BASE}?${qs}&apiKey=${encodeURIComponent(KEY)}`);
  if (!res.ok) throw new Error(res.status === 402 ? 'Daily recipe quota reached' : `Recipe API error (${res.status})`);
  const json = await res.json();
  const rows = (json.results || []).map(fromApi);
  // if the search already returned the full recipe, keep it so opening a recipe costs no extra request
  (json.results || []).forEach((r) => {
    const d = parseDetails(r);
    if (d.ingredients.length || d.steps.length) detailCache.set(r.id, d);
  });
  cache.set(qs, rows);
  return rows;
}

export async function fetchRecipes({ q = '', filter = 'All', sort = 'default', limit = 20 } = {}) {
  if (!KEY) throw new Error('Missing EXPO_PUBLIC_SPOONACULAR_KEY in .env');
  const base = {
    number: limit, addRecipeNutrition: true, instructionsRequired: true,
    ...(FILTER_PARAMS[filter] || {}),
    ...(SORT_PARAMS[sort] || SORT_PARAMS.default),
  };
  const term = q.trim();
  let rows;
  if (!term) {
    rows = await request(base);
  } else {
    // name search + ingredient search, merged. The ingredient request is optional: if it fails we still show name matches.
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    const [byName, byIngredient] = await Promise.all([
      request({ ...base, query: term }),
      request({ ...base, includeIngredients: words.join(',') }).catch(() => []),
    ]);
    const seen = new Set();
    rows = [...byName, ...byIngredient].filter((r) => (seen.has(r.id) ? false : seen.add(r.id)));
    rows = sortRows(rows, sort);
  }
  // top result becomes the featured card (copy, so cached rows are never changed)
  return rows.map((r, i) => ({ ...r, featured: sort === 'default' && i === 0 }));
}

// Ingredients + cooking steps for one recipe (cached)
export async function fetchRecipeDetails(id) {
  if (SAMPLE_DETAILS[id]) return SAMPLE_DETAILS[id];
  if (typeof id !== 'number') return null;
  if (detailCache.has(id)) return detailCache.get(id);
  if (!KEY) throw new Error('Missing EXPO_PUBLIC_SPOONACULAR_KEY in .env');
  const res = await fetch(`https://api.spoonacular.com/recipes/${id}/information?includeNutrition=false&apiKey=${encodeURIComponent(KEY)}`);
  if (!res.ok) throw new Error(res.status === 402 ? 'Daily recipe quota reached' : `Recipe API error (${res.status})`);
  const d = parseDetails(await res.json());
  detailCache.set(id, d);
  return d;
}

// ---- Hearts (like) and bookmarks (save) ----
// Stored per user in Supabase (table recipe_favorites, see schema.sql) so they follow the account across devices,
// and cached in AsyncStorage so they also work offline and for the demo account (no session -> device only).
// Each entry keeps a small snapshot of the recipe, so the Favorites / Saved views can show it without calling the API.
const FAV_KEY = 'recipe_favorites_v2';
const OLD_FAV_KEY = 'recipe_favorites_v1'; // old format: { like: { id: true }, save: { id: true } } with no snapshots
const empty = () => ({ like: {}, save: {} });
const keyFor = (uid) => `${FAV_KEY}:${uid || 'device'}`;
const slim = (r) => ({
  id: r.id, name: r.name, img: r.img, time: r.time ?? null, kcal: r.kcal, protein: r.protein, carbs: r.carbs, fats: r.fats,
  tags: r.tags || [], slot: r.slot, label: r.label, servings: r.servings ?? null, ingredients: r.ingredients || [],
});

const userId = async () => {
  try { return (await supabase.auth.getSession()).data.session?.user?.id ?? null; } catch { return null; }
};

async function readLocal(uid) {
  try {
    const raw = await AsyncStorage.getItem(keyFor(uid));
    if (raw) return { ...empty(), ...JSON.parse(raw) };
    const old = !uid && (await AsyncStorage.getItem(OLD_FAV_KEY));
    if (old) return { ...empty(), ...JSON.parse(old) };
  } catch { /* fall through */ }
  return empty();
}

export async function fetchFavorites() {
  const uid = await userId();
  const local = await readLocal(uid);
  if (!uid) return local;
  const { data, error } = await supabase.from('recipe_favorites').select('recipe_id, kind, recipe').eq('user_id', uid);
  if (error || !data) return local; // table missing or offline: keep the device copy
  if (!data.length) {
    // nothing online yet: upload whatever this device already had (only entries that have a snapshot)
    const rows = ['like', 'save'].flatMap((kind) => Object.values(local[kind]).filter((r) => r && typeof r === 'object')
      .map((r) => ({ user_id: uid, recipe_id: String(r.id), kind, recipe: r })));
    if (rows.length) await supabase.from('recipe_favorites').upsert(rows, { onConflict: 'user_id,recipe_id,kind' });
    return local;
  }
  const out = empty();
  data.forEach((row) => { if (out[row.kind]) out[row.kind][row.recipe_id] = row.recipe; });
  AsyncStorage.setItem(keyFor(uid), JSON.stringify(out)).catch(() => {});
  return out;
}

// kind: 'like' | 'save'.  Pass the whole recipe so a snapshot can be stored with it.
export async function setFavorite(recipe, kind, on) {
  const uid = await userId();
  const f = await readLocal(uid);
  if (on) f[kind][recipe.id] = slim(recipe); else delete f[kind][recipe.id];
  await AsyncStorage.setItem(keyFor(uid), JSON.stringify(f));
  if (!uid) return;
  const table = supabase.from('recipe_favorites');
  const { error } = on
    ? await table.upsert({ user_id: uid, recipe_id: String(recipe.id), kind, recipe: slim(recipe) }, { onConflict: 'user_id,recipe_id,kind' })
    : await table.delete().eq('user_id', uid).eq('recipe_id', String(recipe.id)).eq('kind', kind);
  if (error) console.warn('recipe_favorites sync failed:', error.message); // device copy is already saved
}

// ---- offline fallback: sample recipes shown if the API can't be reached ----
const RULES = {
  'Low Calorie (<400)': { col: 'kcal', max: 400 },
  'Quick Prep (<15m)': { col: 'minutes', max: 15 },
};

// amounts below are for 1 serving
const ing = (amount, unit, name) => ({ amount, unit, name, original: `${amount} ${unit ? unit + ' ' : ''}${name}` });
const SAMPLE_INGREDIENTS = {
  r1: [ing(1, 'fillet', 'salmon'), ing(1, 'tbsp', 'olive oil'), ing(0.5, '', 'lemon'), ing(1, 'clove', 'garlic'), ing(1, 'tsp', 'dried oregano'), ing(1, 'cup', 'cherry tomatoes')],
  r2: [ing(1, 'slice', 'sourdough bread'), ing(0.5, '', 'avocado'), ing(1, '', 'egg'), ing(1, 'tsp', 'lemon juice'), ing(1, 'pinch', 'chili flakes')],
  r3: [ing(150, 'g', 'chicken breast'), ing(0.5, 'cup', 'quinoa'), ing(1, '', 'lime'), ing(1, 'tbsp', 'olive oil'), ing(0.25, 'cup', 'cilantro')],
  r4: [ing(0.5, 'cup', 'greek yogurt'), ing(2, 'tbsp', 'chia seeds'), ing(0.5, 'cup', 'blueberries'), ing(1, 'tsp', 'honey')],
};
const SAMPLE_DETAILS = Object.fromEntries(Object.entries(SAMPLE_INGREDIENTS).map(([id, ingredients]) => [id, { servings: 1, sourceUrl: null, ingredients, steps: [] }]));
const names = (id) => SAMPLE_INGREDIENTS[id].map((i) => i.name.toLowerCase());

const SAMPLE = [
  { id: 'r1', featured: true, name: 'Mediterranean Lemon Herb Salmon', img: IMG.featured, time: 20, kcal: 485, protein: 42, carbs: 18, fats: 18, tags: ['High Protein', 'Keto'], slot: 'Dinner', label: 'Balanced Macros', servings: 1, ingredients: names('r1') },
  { id: 'r2', name: 'Avocado & Poached Egg Toast', img: IMG.toast, time: 12, kcal: 340, protein: 18, carbs: 22, fats: 17, tags: [], slot: 'Breakfast', label: 'Breakfast', servings: 1, ingredients: names('r2') },
  { id: 'r3', name: 'Zesty Lime Chicken Quinoa', img: IMG.chicken, time: 18, kcal: 520, protein: 46, carbs: 48, fats: 14, tags: ['High Protein'], slot: 'Lunch', label: 'Lunch / Post-WOD', servings: 1, ingredients: names('r3') },
  { id: 'r4', name: 'Blueberry Chia Superfood Parfait', img: IMG.parfait, time: 5, kcal: 290, protein: 15, carbs: 32, fats: 9, tags: [], slot: 'Snack', label: 'Snack / Fast Fuel', servings: 1, ingredients: names('r4') },
];

export function sampleRecipes({ q = '', filter = 'All', sort = 'default' } = {}) {
  const list = SAMPLE.filter((r) => {
    if (!matchesQuery(r, q)) return false;
    if (filter === 'All') return true;
    const rule = RULES[filter];
    if (rule) return (r[rule.col === 'minutes' ? 'time' : rule.col] ?? Infinity) < rule.max;
    return r.tags.includes(filter);
  });
  return sortRows(list, sort);
}
