import { cleanBarcode, describeItems, lookupBarcode, nutritionFromProduct, sanitizeItems, scale, sumItems, validBarcode } from '../src/lib/foodLookup';

const product = { product_name: 'Choco Biscuit', brands: 'Acme, Other', serving_size: '30 g', serving_quantity: '30',
  nutriments: { 'energy-kcal_100g': 480, proteins_100g: 6.5, carbohydrates_100g: 68, fat_100g: 20.25 } };
const fakeFetch = (body, ok = true) => async () => ({ ok, json: async () => body });

describe('barcodes', () => {
  test('cleanBarcode keeps digits only', () => {
    expect(cleanBarcode(' 4800-0166 44801 ')).toBe('480001664480' + '1');
    expect(cleanBarcode(null)).toBe('');
  });
  test('validBarcode accepts EAN-8, UPC-A, EAN-13, ITF-14 and rejects the rest', () => {
    expect(validBarcode('12345670')).toBe(true);
    expect(validBarcode('036000291452')).toBe(true);
    expect(validBarcode('4800016644801')).toBe(true);
    expect(validBarcode('10012345678902')).toBe(true);
    expect(validBarcode('1234567')).toBe(false);
    expect(validBarcode('123456789')).toBe(false);
    expect(validBarcode('')).toBe(false);
  });
});

describe('nutritionFromProduct', () => {
  test('reads calories, macros, brand and serving size', () => {
    const p = nutritionFromProduct(product);
    expect(p.name).toBe('Choco Biscuit');
    expect(p.brand).toBe('Acme');
    expect(p.per100).toEqual({ kcal: 480, protein: 6.5, carbs: 68, fats: 20.3 });
    expect(p.servingG).toBe(30);
  });
  test('converts kilojoules to kcal when only kJ is given', () => {
    const p = nutritionFromProduct({ product_name: 'X', nutriments: { energy_100g: 1000 } });
    expect(p.per100.kcal).toBe(239);
  });
  test('returns null when there are no calories at all', () => {
    expect(nutritionFromProduct({ product_name: 'X', nutriments: {} })).toBeNull();
    expect(nutritionFromProduct(null)).toBeNull();
  });
  test('missing name gets a friendly default, missing macros become 0', () => {
    const p = nutritionFromProduct({ nutriments: { 'energy-kcal_100g': 100 } });
    expect(p.name).toBe('Scanned food');
    expect(p.per100.protein).toBe(0);
    expect(p.servingG).toBeNull();
  });
});

describe('scale', () => {
  test('works out nutrition for the amount eaten', () => {
    expect(scale({ kcal: 480, protein: 6.5, carbs: 68, fats: 20 }, 30)).toEqual({ kcal: 144, protein: 2, carbs: 20.4, fats: 6 });
  });
  test('zero, empty or negative amounts give zero', () => {
    expect(scale({ kcal: 480, protein: 6, carbs: 68, fats: 20 }, 0).kcal).toBe(0);
    expect(scale({ kcal: 480, protein: 6, carbs: 68, fats: 20 }, '').kcal).toBe(0);
    expect(scale({ kcal: 480, protein: 6, carbs: 68, fats: 20 }, -50).kcal).toBe(0);
  });
});

describe('lookupBarcode', () => {
  test('found', async () => {
    const r = await lookupBarcode('4800016644801', fakeFetch({ status: 1, product }));
    expect(r.product.name).toBe('Choco Biscuit');
  });
  test('uses the Open Food Facts address for that barcode', async () => {
    let url = '';
    await lookupBarcode('4800016644801', async (u) => { url = u; return { ok: true, json: async () => ({ status: 0 }) }; });
    expect(url).toContain('world.openfoodfacts.org/api/v2/product/4800016644801.json');
  });
  test('not in the database', async () => {
    expect((await lookupBarcode('4800016644801', fakeFetch({ status: 0 }))).error).toBe('notfound');
  });
  test('in the database without calories', async () => {
    expect((await lookupBarcode('4800016644801', fakeFetch({ status: 1, product: { product_name: 'X', nutriments: {} } }))).error).toBe('nonutrition');
  });
  test('bad barcode never calls the network', async () => {
    let called = false;
    const r = await lookupBarcode('123', async () => { called = true; return { ok: true, json: async () => ({}) }; });
    expect(r.error).toBe('invalid');
    expect(called).toBe(false);
  });
  test('server error', async () => {
    expect((await lookupBarcode('4800016644801', fakeFetch({}, false))).error).toBe('network');
  });
});

describe('AI voice log helpers', () => {
  const raw = [
    { name: 'Scrambled egg', quantity: '2 large', kcal: 156.4, protein_g: 12.6, carbs_g: 1.2, fats_g: 10.6 },
    { name: 'Toast', quantity: '1 slice', kcal: 80, protein_g: 3, carbs_g: 14, fats_g: 1 },
  ];
  test('sanitizeItems keeps good items and rounds calories', () => {
    const items = sanitizeItems(raw);
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({ name: 'Scrambled egg', quantity: '2 large', kcal: 156, protein: 12.6, carbs: 1.2, fats: 10.6 });
  });
  test('drops items with no name or no calorie number', () => {
    expect(sanitizeItems([{ name: '', kcal: 100 }, { name: 'Rice' }, { name: 'Soup', kcal: 'lots' }, null, 5])).toHaveLength(0);
  });
  test('clamps absurd values and negatives', () => {
    const [a] = sanitizeItems([{ name: 'Mystery', kcal: 999999, protein_g: -5, carbs_g: 99999, fats_g: 10 }]);
    expect(a.kcal).toBe(5000);
    expect(a.protein).toBe(0);
    expect(a.carbs).toBe(800);
  });
  test('non-lists and long lists are handled', () => {
    expect(sanitizeItems(undefined)).toEqual([]);
    expect(sanitizeItems('nope')).toEqual([]);
    expect(sanitizeItems(Array.from({ length: 30 }, (_, i) => ({ name: `Food ${i}`, kcal: 10 })))).toHaveLength(12);
  });
  test('sumItems adds everything up', () => {
    expect(sumItems(sanitizeItems(raw))).toEqual({ kcal: 236, protein: 15.6, carbs: 15.2, fats: 11.6 });
  });
  test('describeItems makes one short name for the log', () => {
    expect(describeItems(sanitizeItems(raw))).toBe('2 large Scrambled egg, 1 slice Toast');
    expect(describeItems([{ name: 'x'.repeat(100), quantity: '', kcal: 1, protein: 0, carbs: 0, fats: 0 }]).length).toBe(80);
  });
});
