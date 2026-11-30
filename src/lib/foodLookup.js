// Helpers for the Scan Barcode and AI Voice Log features (no React in here, so they can be unit-tested).

const round1 = (n) => Math.round(n * 10) / 10;
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

// ---------------------------------------------------------------- barcodes
export const cleanBarcode = (s) => String(s == null ? '' : s).replace(/\D/g, '');
// EAN-8, UPC-A (12), EAN-13 and ITF-14
export const validBarcode = (s) => [8, 12, 13, 14].includes(cleanBarcode(s).length);

// Turns an Open Food Facts "product" into what the app needs. Returns null when it has no calories.
export function nutritionFromProduct(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal === null && num(n['energy_100g']) !== null) kcal = num(n['energy_100g']) / 4.184; // kJ -> kcal
  if (kcal === null || kcal < 0) return null;
  const name = String(p.product_name || p.product_name_en || '').trim() || 'Scanned food';
  const servingG = num(p.serving_quantity);
  return {
    name,
    brand: String(p.brands || '').split(',')[0].trim(),
    per100: { kcal: round1(kcal), protein: round1(num(n.proteins_100g) || 0), carbs: round1(num(n.carbohydrates_100g) || 0), fats: round1(num(n.fat_100g) || 0) },
    servingG: servingG && servingG > 0 ? servingG : null,
    servingText: String(p.serving_size || '').trim(),
  };
}

// amount in grams -> nutrition for that amount
export const scale = (per100, grams) => {
  const g = Math.max(0, Number(grams) || 0);
  return { kcal: Math.round((per100.kcal * g) / 100), protein: round1((per100.protein * g) / 100), carbs: round1((per100.carbs * g) / 100), fats: round1((per100.fats * g) / 100) };
};

// Looks a barcode up in Open Food Facts (free, no key). Returns { product } or { error }.
// error is one of: 'invalid' | 'notfound' | 'nonutrition' | 'network'
export async function lookupBarcode(code, fetchFn) {
  const f = fetchFn || (typeof fetch === 'function' ? fetch : null);
  const c = cleanBarcode(code);
  if (!validBarcode(c)) return { error: 'invalid' };
  if (!f) return { error: 'network' };
  const res = await f(`https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=product_name,product_name_en,brands,nutriments,serving_size,serving_quantity`);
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
