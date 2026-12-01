// Helpers for the Scan Barcode and AI Voice Log features (no React in here, so they can be unit-tested).

const round1 = (n) => Math.round(n * 10) / 10;
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

// ---------------------------------------------------------------- barcodes
export const cleanBarcode = (s) => String(s == null ? '' : s).replace(/\D/g, '');
// EAN-8, UPC-A (12), EAN-13 and ITF-14
export const validBarcode = (s) => [8, 12, 13, 14].includes(cleanBarcode(s).length);

// ---------------------------------------------------------------- food or drink?
const LIQUID = { ml: 1, cl: 10, dl: 100, l: 1000, floz: 29.5735 };
const SOLID = { g: 1, kg: 1000, oz: 28.3495 };

// "330 ml", "1,5 L", "6 x 250 ml", "1 can (330 ml)" -> { amount: 330, kind: 'ml' } (grams for solids). null if none.
export function parseAmount(text) {
  const t = String(text == null ? '' : text).toLowerCase().replace(',', '.');
  const m = t.match(/(\d+(?:\.\d+)?)\s*(fl\.?\s*oz|kg|ml|cl|dl|g|l|oz)\b/);
  if (!m) return null;
  const unit = m[2].replace(/[.\s]/g, '');
  const value = Number(m[1]);
  if (LIQUID[unit]) return value > 0 ? { amount: Math.round(value * LIQUID[unit] * 10) / 10, kind: 'ml' } : null;
  if (SOLID[unit]) return value > 0 ? { amount: Math.round(value * SOLID[unit] * 10) / 10, kind: 'g' } : null;
  return null;
}

const DRINK_TAGS = ['en:beverages', 'en:waters', 'en:alcoholic-beverages', 'en:sodas', 'en:juices', 'en:fruit-juices', 'en:energy-drinks', 'en:milks', 'en:iced-teas', 'en:plant-based-beverages'];
const NOT_DRINK_TAGS = ['en:sauces', 'en:oils', 'en:condiments', 'en:vinegars', 'en:dressings', 'en:syrups'];

// true when Open Food Facts files the product as a drink. Uses its categories first;
// only when it has no categories at all does it fall back to "sold by volume (ml, cl, l)".
export function isDrinkProduct(p) {
  if (!p) return false;
  const tags = Array.isArray(p.categories_tags) ? p.categories_tags : [];
  if (tags.some((t) => NOT_DRINK_TAGS.includes(t))) return false;
  if (tags.some((t) => DRINK_TAGS.includes(t))) return true;
  if (tags.length === 0) {
    const a = parseAmount(p.serving_size) || parseAmount(p.quantity);
    return !!(a && a.kind === 'ml');
  }
  return false;
}

// Turns an Open Food Facts "product" into what the app needs. Returns null when it has no calories.
// Amounts are in grams for food and millilitres for drinks (Open Food Facts stores a drink's "per 100 ml" in the _100g fields).
export function nutritionFromProduct(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null && num(n['energy_100g']) !== null) kcal = num(n['energy_100g']) / 4.184; // kJ -> kcal
  if (kcal === null || kcal < 0) return null;
  const name = String(p.product_name || p.product_name_en || '').trim() || 'Scanned food';
  const isDrink = isDrinkProduct(p);
  const unit = isDrink ? 'ml' : 'g';
  const sq = num(p.serving_quantity);
  const st = parseAmount(p.serving_size);
  const pk = parseAmount(p.quantity);
  const pq = num(p.product_quantity);
  return {
    name,
    brand: String(p.brands || '').split(',')[0].trim(),
    per100: { kcal: round1(kcal), protein: round1(num(n.proteins_100g) || 0), carbs: round1(num(n.carbohydrates_100g) || 0), fats: round1(num(n.fat_100g) || 0) },
    isDrink,
    unit,
    servingAmount: sq && sq > 0 ? sq : st && st.kind === unit ? st.amount : null,
    servingText: String(p.serving_size || '').trim(),
    packAmount: pk && pk.kind === unit ? pk.amount : pq && pq > 0 ? pq : null,
  };
}

// amount (grams for food, ml for drinks) -> nutrition for that amount
export const scale = (per100, amount) => {
  const g = Math.max(0, Number(amount) || 0);
  return { kcal: Math.round((per100.kcal * g) / 100), protein: round1((per100.protein * g) / 100), carbs: round1((per100.carbs * g) / 100), fats: round1((per100.fats * g) / 100) };
};

// Looks a barcode up in Open Food Facts (free, no key). Returns { product } or { error }.
// error is one of: 'invalid' | 'notfound' | 'nonutrition' | 'network'
export async function lookupBarcode(code, fetchFn) {
  const f = fetchFn || (typeof fetch === 'function' ? fetch : null);
  const c = cleanBarcode(code);
  if (!validBarcode(c)) return { error: 'invalid' };
  if (!f) return { error: 'network' };
  const res = await f(`https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=product_name,product_name_en,brands,nutriments,serving_size,serving_quantity,quantity,product_quantity,categories_tags`);
  if (!res || !res.ok) return { error: 'network' };
  const j = await res.json();
  if (!j || j.status !== 1 || !j.product) return { error: 'notfound' };
  const product = nutritionFromProduct(j.product);
  return product ? { product } : { error: 'nonutrition' };
}

// ---------------------------------------------------------------- AI voice log
// Cleans whatever the AI returned so the app never shows or saves nonsense.
export function sanitizeItems(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const clamp = (v, max) => Math.min(max, Math.max(0, num(v) === null ? 0 : num(v)));
  return list
    .map((i) => (i && typeof i === 'object' ? i : {}))
    .filter((i) => String(i.name || '').trim() && num(i.kcal) !== null)
    .slice(0, 12)
    .map((i) => ({
      name: String(i.name).trim().slice(0, 60),
      quantity: String(i.quantity || '').trim().slice(0, 40),
      kcal: Math.round(clamp(i.kcal, 5000)),
      protein: round1(clamp(i.protein_g != null ? i.protein_g : i.protein, 500)),
      carbs: round1(clamp(i.carbs_g != null ? i.carbs_g : i.carbs, 800)),
      fats: round1(clamp(i.fats_g != null ? i.fats_g : i.fats, 500)),
    }));
}
export const sumItems = (items) => items.reduce((t, i) => ({ kcal: t.kcal + i.kcal, protein: round1(t.protein + i.protein), carbs: round1(t.carbs + i.carbs), fats: round1(t.fats + i.fats) }), { kcal: 0, protein: 0, carbs: 0, fats: 0 });
// One short name for the log, e.g. "2 large eggs, Toast"
export function describeItems(items) {
  const s = items.map((i) => (i.quantity ? `${i.quantity} ${i.name}` : i.name)).join(', ');
  return s.length > 80 ? `${s.slice(0, 77)}...` : s;
}
