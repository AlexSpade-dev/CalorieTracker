import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Field } from '../components/Field';
import FullScreen from '../components/FullScreen';
import { C, CTA, Icon, Row, T } from '../components/kit';
import { describeItems, sanitizeItems, sumItems } from '../lib/foodLookup';
import { supabase } from '../lib/supabase';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const border = 'rgba(62,72,79,0.5)';
// Speech recognition exists in desktop Chrome/Edge. On phones people use the keyboard's microphone key.
const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

// Say or type what you ate -> the AI (a Supabase function, see supabase/functions/parse-meal) estimates the calories -> add to the log.
export default function VoiceLog({ visible, onClose, onAdd, defaultMeal = 'Lunch' }) {
  const [text, setText] = useState('');
  const [items, setItems] = useState(null); // null = not analysed yet
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [meal, setMeal] = useState(defaultMeal);
  const [listening, setListening] = useState(false);
  const rec = useRef(null);

  const reset = () => { setText(''); setItems(null); setErr(''); setBusy(false); setMeal(defaultMeal); stop(); };
  useEffect(() => { if (visible) reset(); return () => stop(); }, [visible]);

  const stop = () => { try { rec.current && rec.current.stop(); } catch (e) { /* ignore */ } setListening(false); };
  const listen = () => {
    if (!SR) return;
    if (listening) { stop(); return; }
    setErr('');
    const r = new SR();
    r.lang = 'en-US'; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setText(t); };
    r.onerror = () => { setListening(false); setErr('The microphone is blocked or unavailable in this browser. You can type instead.'); };
    r.onend = () => setListening(false);
    rec.current = r;
    try { r.start(); setListening(true); } catch (e) { setListening(false); }
  };

  const analyse = async () => {
    const t = text.trim();
    if (t.length < 2 || busy) return;
    stop(); setBusy(true); setErr('');
    try {
      const { data, error } = await supabase.functions.invoke('parse-meal', { body: { text: t } });
      if (error) throw error;
      const list = sanitizeItems(data && data.items);
      if (!list.length) setErr('I could not find any food in that. Try something like "2 eggs and a slice of toast".');
      else setItems(list);
    } catch (e) {
      const m = e && e.message ? e.message : '';
      setErr(/401|jwt|auth/i.test(m) ? 'Sign in with your account to use AI Voice Log.'
        : /404|not found/i.test(m) ? 'AI Voice Log is not set up yet. Deploy the parse-meal function in Supabase first.'
          : 'Could not estimate the calories right now. Check your connection and try again, or use Quick Add.');
    }
    setBusy(false);
  };

  const setKcal = (i, v) => setItems((x) => x.map((it, j) => (j === i ? { ...it, kcal: Math.min(5000, +v.replace(/\D/g, '') || 0) } : it)));
  const remove = (i) => setItems((x) => { const n = x.filter((_, j) => j !== i); return n.length ? n : null; });
  const total = items ? sumItems(items) : null;
  const add = () => {
    if (!items || !total || total.kcal <= 0) return;
    onAdd({ meal, name: describeItems(items), kcal: total.kcal, protein: total.protein, carbs: total.carbs, fats: total.fats });
  };

  return (
    <FullScreen visible={visible} onClose={onClose} title="AI Voice Log" subtitle="Say or type what you ate">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!items ? (
          <>
            <Field multiline value={text} onChangeText={setText} maxLength={500} placeholder={'e.g. "2 eggs and a slice of toast with a cup of coffee"'} style={{ marginBottom: 10 }} />
            {SR ? (
              <Pressable onPress={listen} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 46, borderRadius: 14, borderWidth: 1, borderColor: listening ? C.error : C.primary, backgroundColor: listening ? 'rgba(255,180,171,0.12)' : 'rgba(121,209,255,0.08)', marginBottom: 10, opacity: pressed ? 0.8 : 1 })}>
                <Icon n={listening ? 'stop' : 'mic'} s={20} c={listening ? C.error : C.primary} />
                <T w="bold" s={13} c={listening ? C.error : C.primary} style={{ marginLeft: 8 }}>{listening ? 'Listening... tap to stop' : 'Tap and speak'}</T>
              </Pressable>
            ) : (
              <Row style={{ padding: 10, borderRadius: 12, backgroundColor: 'rgba(121,209,255,0.07)', marginBottom: 10 }}>
                <Icon n="mic" s={16} c={C.primary} /><T s={11} c={C.onSurfaceVariant} style={{ marginLeft: 8, flex: 1 }}>Tip: tap the microphone key on your keyboard to dictate instead of typing.</T>
              </Row>
            )}
            <CTA title={busy ? 'Estimating calories...' : 'Estimate Calories'} icon="auto_awesome" disabled={busy || text.trim().length < 2} onPress={analyse} />
            {err ? (
              <View style={{ marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,180,171,0.1)', borderWidth: 1, borderColor: C.error }}><T s={12} c={C.error}>{err}</T></View>
            ) : null}
            <T s={10} c={C.outline} style={{ marginTop: 16, lineHeight: 15 }}>Your sentence is sent to an AI service to estimate portions and calories. Estimates are approximate, so you can change the numbers before you add them.</T>
          </>
        ) : (
          <>
            <T w="bold" s={10} c={C.outline} style={{ letterSpacing: 1, marginBottom: 8 }}>WHAT I FOUND (EDIT THE CALORIES IF NEEDED)</T>
            {items.map((it, i) => (
              <Row key={`${it.name}-${i}`} style={{ padding: 12, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginBottom: 8 }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <T w="bold" s={13} numberOfLines={2}>{it.name}</T>
                  <T s={10} c={C.onSurfaceVariant}>{it.quantity || 'portion estimated'} - P {it.protein}g - C {it.carbs}g - F {it.fats}g</T>
                </View>
                <TextInput value={String(it.kcal)} onChangeText={(v) => setKcal(i, v)} keyboardType="numeric" maxLength={4}
                  style={{ width: 64, height: 38, borderRadius: 10, backgroundColor: C.bg, borderWidth: 1, borderColor: border, color: C.text, textAlign: 'center', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14 }} />
                <T s={10} c={C.outline} style={{ marginLeft: 4 }}>kcal</T>
                <Pressable onPress={() => remove(i)} hitSlop={8} accessibilityLabel={`Remove ${it.name}`} style={{ marginLeft: 8 }}><Icon n="close" s={18} c={C.error} /></Pressable>
              </Row>
            ))}

            <T w="bold" s={10} c={C.outline} style={{ letterSpacing: 1, marginTop: 10, marginBottom: 8 }}>MEAL CATEGORY</T>
            <Row style={{ gap: 8, flexWrap: 'wrap' }}>
              {MEALS.map((m) => { const on = meal === m; return (
                <Pressable key={m} onPress={() => setMeal(m)} style={{ paddingHorizontal: 13, height: 34, borderRadius: 999, backgroundColor: on ? C.primary : C.bg, borderWidth: 1, borderColor: on ? C.primary : border, alignItems: 'center', justifyContent: 'center' }}>
                  <T w="bold" s={12} c={on ? C.onPrimaryContainer : C.onSurfaceVariant}>{m}</T></Pressable>); })}
            </Row>

            <View style={{ marginTop: 18, padding: 14, borderRadius: 18, backgroundColor: C.bg, borderWidth: 1, borderColor: border, alignItems: 'center' }}>
              <T w="extrabold" s={34} c={C.primary}>{total.kcal}<T s={14} c={C.primary}> kcal</T></T>
              <T s={11} c={C.onSurfaceVariant}>Protein {total.protein} g - Carbs {total.carbs} g - Fat {total.fats} g</T>
            </View>
            <CTA title={`Add to Daily Log (${total.kcal} kcal)`} icon="add_task" disabled={total.kcal <= 0} onPress={add} style={{ marginTop: 16 }} />
            <Pressable onPress={() => setItems(null)} style={{ alignItems: 'center', paddingTop: 14 }}><T w="semibold" s={13} c={C.onSurfaceVariant}>Change what I said</T></Pressable>
          </>
        )}
      </ScrollView>
    </FullScreen>
  );
}
