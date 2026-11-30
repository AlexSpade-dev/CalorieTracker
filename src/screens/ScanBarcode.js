import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import CameraScanner from '../components/CameraScanner';
import { Field } from '../components/Field';
import FullScreen from '../components/FullScreen';
import { C, CTA, Icon, Row, T } from '../components/kit';
import { lookupBarcode, scale } from '../lib/foodLookup';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const border = 'rgba(62,72,79,0.5)';
const MESSAGES = {
  invalid: 'That does not look like a barcode. Food barcodes have 8, 12 or 13 digits.',
  notfound: 'This product is not in the food database yet. Use Quick Add to enter it by hand.',
  nonutrition: 'This product is in the database but has no calorie information.',
  network: 'Could not reach the food database. Check your internet connection and try again.',
};

// Scan (phone) or type (web) a barcode, look the product up in Open Food Facts, pick the amount, add it to the log.
export default function ScanBarcode({ visible, onClose, onAdd, defaultMeal = 'Snack' }) {
  const [manual, setManual] = useState('');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null);
  const [err, setErr] = useState('');
  const [grams, setGrams] = useState('100');
  const [meal, setMeal] = useState(defaultMeal);

  const reset = () => { setManual(''); setFound(null); setErr(''); setActive(true); setBusy(false); setMeal(defaultMeal); };
  useEffect(() => { if (visible) reset(); }, [visible]);

  const search = async (raw) => {
    if (busy) return;
    setBusy(true); setErr(''); setActive(false);
    try {
      const r = await lookupBarcode(raw);
      if (r.product) { setFound(r.product); setGrams(String(Math.round(r.product.servingG || 100))); }
      else setErr(MESSAGES[r.error] || MESSAGES.network);
    } catch (e) { setErr(MESSAGES.network); }
    setBusy(false);
  };

  const g = Math.max(0, +grams || 0);
  const n = found ? scale(found.per100, g) : null;
  const add = () => {
    if (!found || !n || !g) return;
    const name = (found.brand ? `${found.name} (${found.brand})` : found.name).slice(0, 80);
    onAdd({ meal, name, kcal: n.kcal, protein: n.protein, carbs: n.carbs, fats: n.fats });
  };

  return (
    <FullScreen visible={visible} onClose={onClose} title="Scan Barcode" subtitle="Look up a packaged food">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!found ? (
          <>
            <CameraScanner active={active && !busy} onScanned={search} />
            <T w="bold" s={10} c={C.outline} style={{ letterSpacing: 1, marginTop: 18, marginBottom: 8 }}>OR TYPE THE BARCODE NUMBER</T>
            <Field icon="barcode_scanner" value={manual} onChangeText={(v) => setManual(v.replace(/\D/g, '').slice(0, 14))} keyboardType="numeric" maxLength={14} placeholder="e.g. 4800016644801"
              style={{ marginBottom: 10 }} returnKeyType="search" onSubmitEditing={() => search(manual)} />
            <CTA title={busy ? 'Looking it up...' : 'Look Up Product'} icon="search" disabled={busy || manual.length < 8} onPress={() => search(manual)} />
            {err ? (
              <View style={{ marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,180,171,0.1)', borderWidth: 1, borderColor: C.error }}>
                <T s={12} c={C.error}>{err}</T>
                <Pressable onPress={reset} style={{ marginTop: 8 }}><T w="bold" s={12} c={C.primary}>Try again</T></Pressable>
              </View>
            ) : null}
            <T s={10} c={C.outline} style={{ marginTop: 16 }}>Product data comes from Open Food Facts, a free community database. Values can be incomplete, so check them before you add.</T>
          </>
        ) : (
          <>
            <View style={{ padding: 16, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: border }}>
              <Row><Icon n="check_circle" s={18} c={C.green} /><T w="bold" s={11} c={C.green} style={{ marginLeft: 6 }}>PRODUCT FOUND</T></Row>
              <T w="bold" s={18} style={{ marginTop: 8 }}>{found.name}</T>
              {found.brand ? <T s={12} c={C.onSurfaceVariant}>{found.brand}</T> : null}
              <Row style={{ marginTop: 10, flexWrap: 'wrap' }}>
                {[['kcal', found.per100.kcal], ['Protein', `${found.per100.protein}g`], ['Carbs', `${found.per100.carbs}g`], ['Fat', `${found.per100.fats}g`]].map(([l, v]) => (
                  <View key={l} style={{ marginRight: 14 }}><T w="bold" s={14}>{v}</T><T s={9} c={C.outline}>{l} / 100 g</T></View>
                ))}
              </Row>
            </View>

            <Field label="How much did you eat? (grams)" value={grams} onChangeText={(v) => setGrams(v.replace(/[^0-9.]/g, '').slice(0, 6))} keyboardType="numeric" maxLength={6}
              right={<T s={12} c={C.outline}>g</T>} style={{ marginTop: 16, marginBottom: 8 }} />
            <Row style={{ flexWrap: 'wrap' }}>
              {[...(found.servingG ? [[`1 serving (${Math.round(found.servingG)} g)`, found.servingG]] : []), ['50 g', 50], ['100 g', 100], ['200 g', 200]].map(([l, v]) => (
                <Pressable key={l} onPress={() => setGrams(String(Math.round(v)))} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(121,209,255,0.08)', borderWidth: 1, borderColor: 'rgba(121,209,255,0.25)', marginRight: 8, marginBottom: 8 }}>
                  <T w="semibold" s={11} c={C.primary}>{l}</T></Pressable>
              ))}
            </Row>

            <T w="bold" s={10} c={C.outline} style={{ letterSpacing: 1, marginTop: 10, marginBottom: 8 }}>MEAL CATEGORY</T>
            <Row style={{ gap: 8, flexWrap: 'wrap' }}>
              {MEALS.map((m) => { const on = meal === m; return (
                <Pressable key={m} onPress={() => setMeal(m)} style={{ paddingHorizontal: 13, height: 34, borderRadius: 999, backgroundColor: on ? C.primary : C.bg, borderWidth: 1, borderColor: on ? C.primary : border, alignItems: 'center', justifyContent: 'center' }}>
                  <T w="bold" s={12} c={on ? C.onPrimaryContainer : C.onSurfaceVariant}>{m}</T></Pressable>); })}
            </Row>

            <View style={{ marginTop: 18, padding: 14, borderRadius: 18, backgroundColor: C.bg, borderWidth: 1, borderColor: border, alignItems: 'center' }}>
              <T w="extrabold" s={34} c={C.primary}>{n ? n.kcal : 0}<T s={14} c={C.primary}> kcal</T></T>
              <T s={11} c={C.onSurfaceVariant}>Protein {n ? n.protein : 0} g - Carbs {n ? n.carbs : 0} g - Fat {n ? n.fats : 0} g</T>
            </View>

            <CTA title={`Add to Daily Log (${n ? n.kcal : 0} kcal)`} icon="add_task" disabled={!g || !n || n.kcal <= 0} onPress={add} style={{ marginTop: 16 }} />
            <Pressable onPress={reset} style={{ alignItems: 'center', paddingTop: 14 }}><T w="semibold" s={13} c={C.onSurfaceVariant}>Scan another product</T></Pressable>
          </>
        )}
      </ScrollView>
    </FullScreen>
  );
}
