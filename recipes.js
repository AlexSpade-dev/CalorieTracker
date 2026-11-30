import AsyncStorage from '@react-native-async-storage/async-storage';
import { IMG } from '../data/images';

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
    ingredients: (r.extendedIngredients || []).map((i) => i.original || i.name).filter(Boolean),
    steps,
  };
};
const detailCache = new Map();

export const NO_SESSION = 'NO_SESSION'; // kept so the screen's import still works; not used with this API

// in-memory cache so repeating a search doesn't spend more of your daily API quota
const cache = new Map();

export async function fetchRecipes({ q = '', filter = 'All', sort = 'default', limit = 20 } = {}) {
  if (!KEY) throw new Error('Missing EXPO_PUBLIC_SPOONACULAR_KEY in .env');
  const params = {
    number: limit, addRecipeNutrition: true, instructionsRequired: true,
    ...(q.trim() ? { query: q.trim() } : {}),
    ...(FILTER_PARAMS[filter] || {}),
    ...(SORT_PARAMS[sort] || SORT_PARAMS.default),
  };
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
  if (sort === 'default' && rows.length) rows[0].featured = true; // top result becomes the featured card
  cache.set(qs, rows);
  return rows;
}

// Ingredients + cooking steps for one recipe (cached)
export async function fetchRecipeDetails(id) {
  if (typeof id !== 'number') return null; // offline sample recipes have no details
  if (detailCache.has(id)) return detailCache.get(id);
  if (!KEY) throw new Error('Missing EXPO_PUBLIC_SPOONACULAR_KEY in .env');
  const res = await fetch(`https://api.spoonacular.com/recipes/${id}/information?includeNutrition=false&apiKey=${encodeURIComponent(KEY)}`);
  if (!res.ok) throw new Error(res.status === 402 ? 'Daily recipe quota reached' : `Recipe API error (${res.status})`);
  const d = parseDetails(await res.json());
  detailCache.set(id, d);
  return d;
}

// Hearts / bookmarks are stored on the device
const FAV_KEY = 'recipe_favorites_v1';
const readFavs = async () => {
  try { return { like: {}, save: {}, ...JSON.parse((await AsyncStorage.getItem(FAV_KEY)) || '{}') }; } catch { return { like: {}, save: {} }; }
};
export const fetchFavorites = readFavs;
export async function setFavorite(recipeId, kind, on) {
  const f = await readFavs();
  if (on) f[kind][recipeId] = true; else delete f[kind][recipeId];
  await AsyncStorage.setItem(FAV_KEY, JSON.stringify(f));
}

// ---- offline fallback: sample recipes shown if the API can't be reached ----
const RULES = {
  'Low Calorie (<400)': { col: 'kcal', max: 400 },
  'Quick Prep (<15m)': { col: 'minutes', max: 15 },
};

const SAMPLE = [
  { id: 'r1', featured: true, name: 'Mediterranean Lemon Herb Salmon', img: IMG.featured, time: 20, kcal: 485, protein: 42, carbs: 18, fats: 18, tags: ['High Protein', 'Keto'], slot: 'Dinner', label: 'Deficit-Friendly' },
  { id: 'r2', name: 'Avocado & Poached Egg Toast', img: IMG.toast, time: 12, kcal: 340, protein: 18, carbs: 22, fats: 17, tags: [], slot: 'Breakfast', label: 'Breakfast' },
  { id: 'r3', name: 'Zesty Lime Chicken Quinoa', img: IMG.chicken, time: 18, kcal: 520, protein: 46, carbs: 48, fats: 14, tags: ['High Protein'], slot: 'Lunch', label: 'Lunch / Post-WOD' },
  { id: 'r4', name: 'Blueberry Chia Superfood Parfait', img: IMG.parfait, time: 5, kcal: 290, protein: 15, carbs: 32, fats: 9, tags: [], slot: 'Snack', label: 'Snack / Fast Fuel' },
];

export function sampleRecipes({ q = '', filter = 'All', sort = 'default' } = {}) {
  const term = q.trim().toLowerCase();
  let list = SAMPLE.filter((r) => {
    if (term && !r.name.toLowerCase().includes(term)) return false;
    if (filter === 'All') return true;
    const rule = RULES[filter];
    if (rule) return (r[rule.col === 'minutes' ? 'time' : rule.col] ?? Infinity) < rule.max;
    return r.tags.includes(filter);
  });
  const cmp = { kcalAsc: (a, b) => a.kcal - b.kcal, kcalDesc: (a, b) => b.kcal - a.kcal, protein: (a, b) => b.protein - a.protein, time: (a, b) => a.time - b.time }[sort];
  if (cmp) list = [...list].sort(cmp);
  return list;
}