import { useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Field } from '../components/Field';
import { C, CTA, Icon, IconBox, Row, Sheet, T } from '../components/kit';

const SLOTS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
const SLOT_ICON = { Breakfast: 'wb_twilight', Lunch: 'wb_sunny', Snack: 'cookie', Dinner: 'nights_stay' };
const border = 'rgba(62,72,79,0.45)';
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const g = (n) => `${Math.round((n || 0) * 10) / 10}g`;

// Full-screen list of the meals in the period chosen in Analytics, grouped by day (newest first).
// days     = [{ key: '2026-11-27', meals: [{ id, meal, name, kcal, carbs, protein, fats }] }]
// onUpdate = async (id, { meal, name, kcal, carbs, protein, fats }) => true | false
// onDelete = async (id) => true | false
export default function MealHistory({ visible, onClose, label, days, goal, todayKey, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(null); // meal being edited
  const [deleting, setDeleting] = useState(null); // meal waiting for delete confirmation
  const [busy, setBusy] = useState(false);
  const count = days.reduce((n, d) => n + d.meals.length, 0);
  const thisYear = new Date().getFullYear();

  const confirmDelete = async () => {
    if (!deleting || busy) return;
    setBusy(true);
    await onDelete(deleting.id);
    setBusy(false);
    setDeleting(null);
  };

  const renderDay = ({ item: d }) => {
    const date = parseKey(d.key);
    const total = d.meals.reduce((n, m) => n + m.kcal, 0);
    return (
      <View style={{ marginBottom: 14 }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <Row>
            <T w="bold" s={14}>{date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(date.getFullYear() !== thisYear ? { year: 'numeric' } : {}) })}</T>
            {d.key === todayKey ? <View style={{ marginLeft: 8, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(121,209,255,0.14)' }}><T w="bold" s={9} c={C.primary}>TODAY</T></View> : null}
          </Row>
          <T w="bold" s={12} c={total > goal ? C.error : C.primary}>{fmt(total)} kcal</T>
        </Row>
        {d.meals.map((m) => (
          <Row key={m.id} style={{ padding: 12, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginBottom: 8 }}>
            <IconBox n={SLOT_ICON[m.meal] || 'restaurant'} size={38} s={19} r={19} bg="rgba(121,209,255,0.08)" />
            <View style={{ flex: 1, marginHorizontal: 10 }}>
              <T w="bold" s={13} numberOfLines={1}>{m.name}</T>
              <T s={10} c={C.onSurfaceVariant} numberOfLines={1} style={{ marginTop: 2 }}>{m.meal} - C {g(m.carbs)} - P {g(m.protein)} - F {g(m.fats)}</T>
            </View>
            <View style={{ alignItems: 'flex-end', marginRight: 6 }}><T w="bold" s={15}>{fmt(m.kcal)}</T><T s={9} c={C.outline}>kcal</T></View>
            <Pressable onPress={() => setEditing(m)} hitSlop={6} accessibilityLabel={`Edit ${m.name}`}
              style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(121,209,255,0.12)', alignItems: 'center', justifyContent: 'center', marginLeft: 4, opacity: pressed ? 0.6 : 1 })}>
              <Icon n="edit" s={17} c={C.primary} />
            </Pressable>
            <Pressable onPress={() => setDeleting(m)} hitSlop={6} accessibilityLabel={`Delete ${m.name}`}
              style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,180,171,0.12)', alignItems: 'center', justifyContent: 'center', marginLeft: 6, opacity: pressed ? 0.6 : 1 })}>
              <Icon n="delete" s={17} c={C.error} />
            </Pressable>
          </Row>
        ))}
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SafeAreaView edges={['top']} style={{ backgroundColor: C.bg }}>
          <Row style={{ paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'space-between' }}>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close meal history"
              style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.surface, borderWidth: 1, borderColor: border, alignItems: 'center', justifyContent: 'center' }}>
              <Icon n="arrow_back" s={20} c={C.primary} />
            </Pressable>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <T w="extrabold" s={20} style={{ letterSpacing: -0.4 }}>Meal History</T>
              <T s={11} c={C.onSurfaceVariant}>{label} - {count} {count === 1 ? 'meal' : 'meals'}</T>
            </View>
          </Row>
        </SafeAreaView>

        <FlatList data={days} keyExtractor={(d) => d.key} renderItem={renderDay} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          initialNumToRender={12} showsVerticalScrollIndicator={false}
          ListEmptyComponent={(
            <View style={{ alignItems: 'center', paddingVertical: 60 }}>
              <Icon n="restaurant" s={34} c={C.outline} />
              <T w="bold" s={15} style={{ marginTop: 12 }}>No meals logged in this period</T>
              <T s={12} c={C.onSurfaceVariant} style={{ marginTop: 4, textAlign: 'center' }}>Go back and use the arrows to pick another day, week, month or year.</T>
            </View>
          )} />

        {editing ? <EditMeal key={editing.id} meal={editing} onClose={() => setEditing(null)} onSave={async (patch) => { const ok = await onUpdate(editing.id, patch); if (ok) setEditing(null); return ok; }} /> : null}

        <Sheet visible={!!deleting} onClose={() => !busy && setDeleting(null)} mode="center">
          <Row>
            <IconBox n="delete" size={38} s={20} r={19} c={C.error} bg="rgba(255,180,171,0.14)" />
            <T w="bold" s={17} style={{ marginLeft: 10 }}>Delete this meal?</T>
          </Row>
          {deleting ? <T s={13} c={C.onSurfaceVariant} style={{ marginTop: 12, lineHeight: 19 }}><T w="bold" s={13}>{deleting.name}</T> ({fmt(deleting.kcal)} kcal) will be removed from your log. This can't be undone.</T> : null}
          <Row style={{ gap: 10, marginTop: 18 }}>
            <CTA tone="ghost" title="Cancel" icon={null} disabled={busy} onPress={() => setDeleting(null)} style={{ flex: 1 }} />
            <Pressable disabled={busy} onPress={confirmDelete}
              style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,180,171,0.16)', borderWidth: 1, borderColor: C.error, opacity: busy ? 0.5 : pressed ? 0.8 : 1 })}>
              <T w="semibold" s={16} c={C.error}>{busy ? 'Deleting...' : 'Delete'}</T>
            </Pressable>
          </Row>
        </Sheet>
      </View>
    </Modal>
  );
}

function EditMeal({ meal, onClose, onSave }) {
  const [name, setName] = useState(meal.name);
  const [slot, setSlot] = useState(SLOTS.includes(meal.meal) ? meal.meal : 'Snack');
  const [kcal, setKcal] = useState(String(meal.kcal));
  const [c, setC] = useState(String(Math.round((meal.carbs || 0) * 10) / 10));
  const [p, setP] = useState(String(Math.round((meal.protein || 0) * 10) / 10));
  const [f, setF] = useState(String(Math.round((meal.fats || 0) * 10) / 10));
  const [saving, setSaving] = useState(false);
  const num = (set) => (v) => set(v.replace(/[^0-9.]/g, ''));
  const ok = name.trim().length > 0 && +kcal > 0;
  const save = async () => {
    if (!ok || saving) return;
    setSaving(true);
    await onSave({ meal: slot, name: name.trim(), kcal: Math.round(+kcal), carbs: +c || 0, protein: +p || 0, fats: +f || 0 });
    setSaving(false);
  };
  return (
    <Sheet visible onClose={() => !saving && onClose()} mode="center">
      <Row style={{ justifyContent: 'space-between' }}>
        <Row><IconBox n="edit" size={38} s={19} r={19} /><View style={{ marginLeft: 10 }}><T w="bold" s={17}>Edit Meal</T><T s={11} c={C.onSurfaceVariant}>Update what you logged</T></View></Row>
        <Pressable onPress={onClose} hitSlop={10}><Icon n="close" s={20} c={C.outline} /></Pressable>
      </Row>
      <Field label="Meal Name" value={name} onChangeText={setName} style={{ marginTop: 16, marginBottom: 10 }} />
      <T w="semibold" s={12} style={{ marginBottom: 6 }}>Meal</T>
      <Row style={{ gap: 6, marginBottom: 12 }}>
        {SLOTS.map((s) => { const on = slot === s; return (
          <Pressable key={s} onPress={() => setSlot(s)} style={{ flex: 1, height: 36, borderRadius: 10, borderWidth: on ? 1.5 : 1, borderColor: on ? C.primary : 'rgba(62,72,79,0.6)', backgroundColor: on ? 'rgba(121,209,255,0.14)' : C.bg, alignItems: 'center', justifyContent: 'center' }}>
            <T w="bold" s={10} c={on ? C.primary : C.onSurfaceVariant} numberOfLines={1}>{s}</T></Pressable>); })}
      </Row>
      <Field label="Total Calories" value={kcal} onChangeText={num(setKcal)} keyboardType="numeric" maxLength={5} right={<T s={12} c={C.outline}>kcal</T>} style={{ marginBottom: 10 }} />
      <T w="semibold" s={12} style={{ marginBottom: 6 }}>Macro Breakdown</T>
      <Row style={{ gap: 8 }}>
        {[['Carbs', c, setC], ['Protein', p, setP], ['Fats', f, setF]].map(([l, v, s]) => (
          <View key={l} style={{ flex: 1 }}>
            <T w="bold" s={9} c={C.outline} style={{ letterSpacing: 0.8, marginBottom: 4 }}>{l.toUpperCase()}</T>
            <Field value={v} onChangeText={num(s)} keyboardType="numeric" maxLength={5} right={<T s={11} c={C.outline}>g</T>} style={{ marginBottom: 0 }} />
          </View>
        ))}
      </Row>
      <Row style={{ gap: 10, marginTop: 18 }}>
        <CTA tone="ghost" title="Cancel" icon={null} disabled={saving} onPress={onClose} style={{ flex: 1 }} />
        <CTA title={saving ? 'Saving...' : 'Save Changes'} icon="check" disabled={!ok || saving} onPress={save} style={{ flex: 1.6 }} />
      </Row>
    </Sheet>
  );
}
