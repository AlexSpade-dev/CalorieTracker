import { PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts } from '@expo-google-fonts/plus-jakarta-sans';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { LogBox, Pressable, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import DeleteAccountSheet from './src/components/DeleteAccountSheet';
import { AppHeader, Avatar, BottomNav, C, Card, CTA, HeaderCtx, Icon, IconBox, Row, Scroll, T } from './src/components/kit';
import { deleteAccount, ensureProfile, signInWithEmail, signOut, signUpWithEmail, toUser } from './src/lib/auth';
import { baseBurn, calcGoal, describeDuration, estimateTime, GOAL_LABEL, goalType } from './src/lib/calories';
import { playNotify } from './src/lib/sounds';
import { supabase } from './src/lib/supabase';
import Admin from './src/screens/Admin';
import Analytics from './src/screens/Analytics';
import Dashboard from './src/screens/Dashboard';
import { GoalHit, Overdraft, QuickAdd } from './src/screens/Dialogs';
import FeedbackSheet from './src/screens/Feedback';
import Inquiry from './src/screens/Inquiry';
import Login from './src/screens/Login';
import Recipes from './src/screens/Recipes';
import { SignUp1, SignUp2 } from './src/screens/SignUp';
import SplashScreen from './src/screens/SplashScreen';

// web only: react-native-svg onPress on <Rect> logs this harmless warning
LogBox.ignoreLogs(['Unknown event handler property', 'VirtualizedLists should never be nested']);

// demo account from the design (Login: alex@example.com / 1412)
const DEMO = { name: 'Alex', email: 'alex@example.com', password: '1412', goal: 2200 };
const DEMO_MEALS = [
  { id: 1, meal: 'Breakfast', name: 'Oatmeal with Berries & Whey', kcal: 420, carbs: 60, protein: 25, fats: 10 },
  { id: 2, meal: 'Lunch', name: 'Grilled Salmon Bowl & Quinoa', kcal: 680, carbs: 75, protein: 55, fats: 20 },
  { id: 3, meal: 'Snack', name: 'Greek Yogurt & Almonds', kcal: 350, carbs: 30, protein: 30, fats: 15 },
];

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// streak = consecutive days (ending today, or yesterday) with at least one logged meal
const calcStreak = (days) => {
  const set = new Set(days);
  const d = new Date();
  if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(dayKey(d))) { n += 1; d.setDate(d.getDate() - 1); }
  return n;
};

function Toast({ toast, onClose }) {
  if (!toast) return null;
  return (
    <SafeAreaView edges={['top']} pointerEvents="box-none" style={{ position: 'absolute', top: 8, left: 0, right: 0, zIndex: 50 }}>
      <Row style={{ marginHorizontal: 16, padding: 12, borderRadius: 16, backgroundColor: '#1a1c3e', borderWidth: 1, borderColor: 'rgba(121,209,255,0.4)', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 12, elevation: 12 }}>
        <Icon n="check_circle" s={22} c={C.primary} />
        <View style={{ flex: 1, marginLeft: 10 }}><T w="bold" s={13}>{toast.title}</T><T s={11} c={C.onSurfaceVariant}>{toast.body}</T></View>
        <Pressable onPress={onClose} hitSlop={10}><Icon n="close" s={18} c={C.outline} /></Pressable>
      </Row>
    </SafeAreaView>
  );
}

function Profile({ user, goal, goalType: gType, projection, photo, onPick, onRemovePhoto, tab, onTab, onSignOut, onDeleteAccount, onPreviewOverdraft, onPreviewGoal }) {
  const [delOpen, setDelOpen] = useState(false);
  const [sheet, setSheet] = useState(null); // 'feedback' | 'inquiry' | 'admin'
  const isAdmin = user.role === 'admin';
  const row = (icon, title, sub, onPress, last) => (
    <Pressable key={title} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: last ? 0 : 1, borderColor: 'rgba(62,72,79,0.4)', opacity: pressed ? 0.7 : 1 })}>
      <IconBox n={icon} size={38} s={19} r={19} />
      <View style={{ flex: 1, marginLeft: 12 }}><T w="bold" s={14}>{title}</T><T s={11} c={C.onSurfaceVariant}>{sub}</T></View>
      <Icon n="chevron_right" s={20} c={C.outline} />
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: C.bg }}><AppHeader /></SafeAreaView>
      <Scroll>
        <View style={{ alignItems: 'center', marginTop: 10, marginBottom: 20 }}>
          <Avatar size={96} uri={photo} onPress={onPick} badge />
          <Pressable onPress={onPick} hitSlop={8} style={{ marginTop: 10 }}><T w="semibold" s={12} c={C.primary}>{photo ? 'Change photo' : 'Add profile photo'}</T></Pressable>
          {photo ? <Pressable onPress={onRemovePhoto} hitSlop={8} style={{ marginTop: 4 }}><T s={11} c={C.outline}>Remove photo</T></Pressable> : null}
          <T w="extrabold" s={24} style={{ marginTop: 12 }}>{user.name}</T>
          <T s={13} c={C.onSurfaceVariant}>{user.email}</T>
        </View>
        <Card style={{ padding: 16, marginBottom: 16 }}>
          <Row style={{ justifyContent: 'space-between' }}><T s={13} c={C.onSurfaceVariant}>Daily calorie goal</T><T w="bold" s={14} c={C.primary}>{goal.toLocaleString('en-US')} kcal</T></Row>
        </Card>
        <Card style={{ padding: 16, marginBottom: 16 }}>
          <Row style={{ justifyContent: 'space-between' }}><T s={13} c={C.onSurfaceVariant}>Goal type</T><T w="bold" s={14} c={C.primary}>{GOAL_LABEL[gType]}</T></Row>
          {projection && projection.days > 0 ? (
            <View>
              <Row style={{ justifyContent: 'space-between', marginTop: 8 }}><T s={13} c={C.onSurfaceVariant}>Time to {user.profile?.target} kg</T><T w="bold" s={13}>{describeDuration(projection.days)}</T></Row>
              <T s={10} c={C.outline} style={{ marginTop: 6, lineHeight: 15 }}>About {projection.perWeek} kg per week, around {projection.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. An estimate only; real progress varies.</T>
            </View>
          ) : null}
        </Card>
        <Card style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 2, marginBottom: 16 }}>
          <T w="bold" s={13}>Help & Support</T>
          {row('rate_review', 'Send Feedback', 'Rate the app and tell us what to improve', () => setSheet('feedback'), false)}
          {row('help', 'Ask a Question', 'Message our team and read the replies', () => setSheet('inquiry'), !isAdmin)}
          {isAdmin ? row('admin_panel_settings', 'Admin Dashboard', 'Monitor users, feedback and questions', () => setSheet('admin'), true) : null}
        </Card>
        <Card style={{ padding: 16, marginBottom: 16 }}>
          <T w="bold" s={13} style={{ marginBottom: 10 }}>Preview dialogs</T>
          <CTA tone="ghost" title="Calorie Overdraft" icon="warning" onPress={onPreviewOverdraft} style={{ marginBottom: 10 }} />
          <CTA tone="ghost" title="Daily Goal Hit" icon="military_tech" onPress={onPreviewGoal} />
        </Card>
        <CTA tone="ghost" title="Sign Out" icon="logout" onPress={onSignOut} />
        <Pressable onPress={() => setDelOpen(true)} hitSlop={8} style={{ alignItems: 'center', marginTop: 18, marginBottom: 8 }}>
          <T w="semibold" s={13} c={C.error}>Delete account</T>
        </Pressable>
      </Scroll>
      <BottomNav active={tab} onChange={onTab} />
      <FeedbackSheet visible={sheet === 'feedback'} onClose={() => setSheet(null)} />
      <Inquiry visible={sheet === 'inquiry'} onClose={() => setSheet(null)} user={user} />
      {isAdmin ? <Admin visible={sheet === 'admin'} onClose={() => setSheet(null)} /> : null}
      <DeleteAccountSheet visible={delOpen} onClose={() => setDelOpen(false)}
        onConfirm={async () => { await onDeleteAccount(); setDelOpen(false); }} />
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  const [screen, setScreen] = useState('welcome'); // welcome | login | signup1 | signup2 | app
  const [tab, setTab] = useState('Log');
  const [user, setUser] = useState(DEMO);
  const [draft, setDraft] = useState({});
  const [meals, setMeals] = useState(DEMO_MEALS);
  const [water, setWater] = useState(1800);
  const [toast, setToast] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [activeDays, setActiveDays] = useState([]); // days on which a meal was logged
  const [seen, setSeen] = useState([]); // notification ids already opened
  const [quick, setQuick] = useState(false);
  const [recipeQ, setRecipeQ] = useState(''); // search text shared by the Dashboard search bar and the Recipes screen
  const [searchFocus, setSearchFocus] = useState(false); // true when the Recipes tab was opened by typing on the Dashboard
  const [pending, setPending] = useState(null);
  const [goalHit, setGoalHit] = useState(false);
  const [goalDemo, setGoalDemo] = useState(false);
  const goalShown = useRef(false);
  const timer = useRef(null);
  const uid = useRef(null);
  const [viewDay, setViewDay] = useState(dayKey()); // day shown on the Log tab (calendar)
  const [history, setHistory] = useState({ meals: [], water: [], weighIns: [] }); // everything the Analytics tab needs

  // ----- database helpers -----
  const fromRow = (r) => ({ id: r.id, meal: r.slot, name: r.name, kcal: r.kcal, carbs: Number(r.carbs_g), protein: Number(r.protein_g), fats: Number(r.fats_g) });

  const loadToday = async (id, day = dayKey()) => {
    const today = day;
    const [m, w, a] = await Promise.all([
      supabase.from('meals').select('*').eq('user_id', id).eq('eaten_on', today).order('created_at'),
      supabase.from('water_logs').select('ml').eq('user_id', id).eq('logged_on', today),
      supabase.from('daily_activity').select('day').eq('user_id', id),
    ]);
    if (m.data) setMeals(m.data.map(fromRow));
    if (w.data) setWater(w.data.reduce((n, r) => n + r.ml, 0));
    if (a.data) setActiveDays(a.data.map((r) => r.day));
  };

  // pages through a table 1000 rows at a time (Supabase's default page size)
  const fetchAll = async (table, cols, id) => {
    const out = [];
    for (let from = 0; from < 50000; from += 1000) {
      const { data, error } = await supabase.from(table).select(cols).eq('user_id', id).order('id').range(from, from + 999);
      if (error || !data) break;
      out.push(...data);
      if (data.length < 1000) break;
    }
    return out;
  };
  // full history for the Analytics tab (Day / Week / Month / Year views)
  const loadHistory = async (id) => {
    try {
      const [meals, water, weighIns] = await Promise.all([
        fetchAll('meals', 'id,eaten_on,slot,name,kcal,carbs_g,protein_g,fats_g', id),
        fetchAll('water_logs', 'id,logged_on,ml', id),
        fetchAll('weigh_ins', 'id,logged_on,weight_kg', id),
      ]);
      setHistory({ meals, water, weighIns });
    } catch (e) { /* keep whatever we already had */ }
  };

  const saveMeal = async (m, tempId) => {
    if (!uid.current) return;
    const slot = ['Breakfast', 'Lunch', 'Snack', 'Dinner'].includes(m.meal) ? m.meal : 'Snack';
    const { data, error } = await supabase.from('meals').insert({
      user_id: uid.current, eaten_on: dayKey(), slot, name: m.name, kcal: Math.round(m.kcal),
      carbs_g: m.carbs || 0, protein_g: m.protein || 0, fats_g: m.fats || 0,
    }).select().single();
    if (error) { say('Meal not saved', error.message); return; }
    setMeals((x) => x.map((i) => (i.id === tempId ? { ...i, id: data.id } : i)));
  };

  const saveWater = async (ml) => {
    if (!uid.current) return;
    const { error } = await supabase.from('water_logs').insert({ user_id: uid.current, logged_on: dayKey(), ml });
    if (error) say('Water not saved', error.message);
  };

  const hasProfile = async (id) => {
    const { data } = await supabase.from('profiles').select('id').eq('id', id).maybeSingle();
    return !!data;
  };

  // refresh the history every time the Analytics tab is opened
  useEffect(() => { if (screen === 'app' && tab === 'Analytics' && uid.current) loadHistory(uid.current); }, [tab, screen]);

  const goal = user.goal || 2200;
  const consumed = meals.reduce((n, m) => n + m.kcal, 0);
  const split = user.profile?.macros || { c: 40, p: 30, f: 30 };
  const profile = user.profile || {};
  const gType = goalType(profile); // lose | maintain | gain, from weight vs target weight
  const burn = baseBurn(profile) || 1820; // estimated daily burn
  const projection = estimateTime({ weight: profile.weight, target: profile.target, goal, tdee: burn });
  const proteinLeft = (goal * split.p) / 400 - meals.reduce((n, m) => n + (m.protein || 0), 0);

  const streak = calcStreak(activeDays);
  const notifs = [
    streak > 0
      ? { id: `streak-${streak}`, icon: 'local_fire_department', title: `${streak}-day streak`, body: 'Great job! Log a meal tomorrow to keep it going.' }
      : { id: 'streak-0', icon: 'local_fire_department', title: 'Start your streak', body: 'Log a meal today to begin your daily streak.' },
    ...(meals.length === 0 ? [{ id: 'first-meal', icon: 'restaurant', title: 'No meals logged yet', body: 'Use Quick Add or browse Recipes to log your first meal.' }] : []),
    ...(water < 1000 ? [{ id: 'water-low', icon: 'water_drop', title: 'Stay hydrated', body: `You've logged ${(water / 1000).toFixed(1)}L of 2.5L today.` }] : []),
    ...(gType === 'gain' && new Date().getHours() >= 17 && consumed < goal * 0.9 ? [{ id: 'below-goal', icon: 'trending_up', tone: 'warn', title: 'Below your target', body: `You're ${Math.round(goal - consumed).toLocaleString('en-US')} kcal under today's surplus goal. A snack would help.` }] : []),
    ...((gType === 'gain' ? consumed > goal * 1.1 : consumed > goal) ? [{ id: 'over-goal', icon: 'warning', tone: 'warn', title: 'Over your target', body: `You're ${Math.round(consumed - goal).toLocaleString('en-US')} kcal above today's goal.` }] : []),
    { id: 'photo', icon: 'person', title: 'Make it yours', body: 'Open Profile to add a profile photo.' },
  ];
  const unread = notifs.filter((n) => !seen.includes(n.id)).length;
  // chime whenever a new notification lands on the bell
  const prevUnread = useRef(unread);
  useEffect(() => { if (screen === 'app' && unread > prevUnread.current) playNotify(); prevUnread.current = unread; }, [unread, screen]);
  const headerCtx = { streak, notifs, unread, onOpenNotifs: () => setSeen(notifs.map((n) => n.id)) };

  const say = (title, body) => {
    playNotify();
    setToast({ title, body });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const pickPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!r.canceled && r.assets && r.assets[0]) { setPhoto(r.assets[0].uri); say('Photo updated', 'Your profile picture was changed.'); }
  };

  // ----- auth (Supabase) -----
  const startSession = (u) => {
    setUser(u); setPhoto(u.avatar || null); setViewDay(dayKey());
    setMeals([]); setWater(0); setActiveDays([]); setSeen([]); setHistory({ meals: [], water: [], weighIns: [] });
    goalShown.current = false;
    setTab('Log');
    setScreen('app');
  };
  const enter = async (authUser) => {
    uid.current = authUser.id;
    startSession(toUser(authUser, await ensureProfile(authUser)));
    loadToday(authUser.id);
  };
  const login = async (email, pw) => {
    try { await enter(await signInWithEmail(email, pw)); return { ok: true }; }
    catch (e) { return { ok: false, error: e?.message || 'Could not sign in.' }; }
  };

  // Google/Apple: existing users go straight in, new users finish sign-up first
  const socialLogin = async () => {
    try {
      const { data } = await supabase.auth.getUser();
      const u = data?.user;
      if (!u) return;
      if (await hasProfile(u.id)) { await enter(u); return; }
      setDraft({ name: u.user_metadata?.full_name || '', email: u.email, social: true });
      setScreen('signup1');
    } catch (e) { say('Sign-in failed', e?.message || 'Please try again.'); }
  };

  // Saves the profile for a new Google/Apple user (no password account is created)
  const finishSocial = async (d2 = {}) => {
    try {
      const { data } = await supabase.auth.getUser();
      const u = data?.user;
      if (!u) { say('Sign up failed', 'Please sign in again.'); setScreen('login'); return; }
      const num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : undefined);
      const mc = d2.macros;
      const macroOk = mc && +mc.c + +mc.p + +mc.f === 100;
      const row = {
        id: u.id,
        full_name: draft.name?.trim() || u.user_metadata?.full_name || u.user_metadata?.name || u.email?.split('@')[0] || 'User',
        daily_goal_kcal: calcGoal(d2)?.goal ?? 2200,
        avatar_url: u.user_metadata?.avatar_url || u.user_metadata?.picture || null,
        ...(['Male', 'Female'].includes(d2.sex) ? { sex: d2.sex } : {}),
        ...(num(d2.age) ? { age: num(d2.age) } : {}),
        ...(num(d2.height) ? { height_cm: num(d2.height) } : {}),
        ...(num(d2.weight) ? { weight_kg: num(d2.weight) } : {}),
        ...(num(d2.target) ? { target_kg: num(d2.target) } : {}),
        ...(macroOk ? { macro_carbs_pct: +mc.c, macro_protein_pct: +mc.p, macro_fats_pct: +mc.f } : {}),
      };
      const { error } = await supabase.from('profiles').upsert(row);
      if (error) throw error;
      await enter(u);
    } catch (e) { say('Sign up failed', e?.message || 'Please try again.'); }
  };

  const register = async (d1, d2) => {
    try {
      const r = await signUpWithEmail({ ...d1, goal: calcGoal(d2)?.goal ?? 2200 }, d2);
      if (r.needsConfirm) { say('Check your email', 'Confirm your account, then sign in.'); setScreen('login'); }
      else await enter(r.user);
    } catch (e) { say('Sign up failed', e?.message || 'Please try again.'); }
  };
  const doSignOut = async () => { await signOut(); setScreen('login'); };
  // permanently deletes the Supabase account + all its data; throws on failure so the sheet can show the error
  const doDeleteAccount = async () => {
    await deleteAccount();
    uid.current = null;
    setScreen('login');
    say('Account deleted', 'All your data has been removed.');
  };

  // stay signed in after closing the app (only if the profile exists)
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const u = data?.session?.user;
      if (u && (await hasProfile(u.id))) enter(u).catch(() => {});
    });
  }, []);

  // ----- logging -----
  const commit = (m, msg) => {
    const total = consumed + m.kcal;
    const tempId = Date.now() + Math.random();
    setMeals((x) => [...x, { id: tempId, ...m }]);
    saveMeal(m, tempId);
    const key = dayKey();
    const isNewDay = !activeDays.includes(key);
    const nextDays = isNewDay ? [...activeDays, key] : activeDays;
    if (isNewDay) setActiveDays(nextDays);
    const extra = isNewDay ? ` 🔥 ${calcStreak(nextDays)}-day streak!` : '';
    say(msg ? msg[0] : 'Action confirmed', (msg ? msg[1] : 'Update saved successfully.') + extra);
    if (!goalShown.current && total >= goal * (gType === 'gain' ? 1 : 0.95) && total <= goal * (gType === 'gain' ? 1.1 : 1)) {
      goalShown.current = true;
      setTimeout(() => setGoalHit(true), 500);
    }
  };
  const attempt = (m) => {
    if (gType !== 'gain' && consumed + m.kcal > goal) { setTimeout(() => setPending(m), 350); return; } // overdraft: lose and maintain only
    commit(m);
  };
  const settle = (pick) => {
    const over = consumed + pending.kcal - goal;
    const msg = pick === 'borrow' ? ['Meal logged', `Tomorrow's target set to ${(goal - over).toLocaleString('en-US')} kcal.`]
      : pick === 'burn' ? ['Meal logged', 'Rest day burn credit of 250 kcal applied.'] : ['Meal logged', 'Surplus logged. Baseline resets tomorrow.'];
    commit(pending, msg);
    setPending(null);
  };
  const adjust = () => {
    const k = 0.75;
    const p = { ...pending, kcal: Math.round(pending.kcal * k), carbs: (pending.carbs || 0) * k, protein: (pending.protein || 0) * k, fats: (pending.fats || 0) * k, sub: '0.75 serving' };
    if (consumed + p.kcal <= goal) { setPending(null); commit(p, ['Portion adjusted', 'Logged at 75% to stay within your target.']); } else setPending(p);
  };

  // ----- meal history: edit / delete a logged meal -----
  const MEAL_SLOTS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
  const updateMeal = async (id, m) => {
    const row = { slot: MEAL_SLOTS.includes(m.meal) ? m.meal : 'Snack', name: m.name, kcal: Math.round(m.kcal), carbs_g: m.carbs || 0, protein_g: m.protein || 0, fats_g: m.fats || 0 };
    if (uid.current) {
      const { data, error } = await supabase.from('meals').update(row).eq('id', id).eq('user_id', uid.current).select('id');
      if (error || !data || data.length === 0) { say('Could not update meal', error ? error.message : 'That meal was not found.'); return false; }
      setHistory((h) => ({ ...h, meals: h.meals.map((r) => (r.id === id ? { ...r, ...row } : r)) }));
    }
    setMeals((x) => x.map((i) => (i.id === id ? { ...i, meal: row.slot, name: row.name, kcal: row.kcal, carbs: row.carbs_g, protein: row.protein_g, fats: row.fats_g } : i)));
    say('Meal updated', 'Your changes were saved.');
    return true;
  };
  const deleteMeal = async (id) => {
    if (uid.current) {
      const { data, error } = await supabase.from('meals').delete().eq('id', id).eq('user_id', uid.current).select('id');
      if (error || !data || data.length === 0) { say('Could not delete meal', error ? error.message : 'That meal was not found.'); return false; }
      const gone = history.meals.find((r) => r.id === id);
      if (gone && !history.meals.some((r) => r.id !== id && r.eaten_on === gone.eaten_on)) setActiveDays((d) => d.filter((k) => k !== gone.eaten_on));
      setHistory((h) => ({ ...h, meals: h.meals.filter((r) => r.id !== id) }));
    }
    setMeals((x) => x.filter((i) => i.id !== id));
    say('Meal deleted', 'It was removed from your log.');
    return true;
  };

  // calendar: look at another day's log (read-only; logging only works on today)
  const isToday = viewDay === dayKey();
  const pickDay = (key) => { setViewDay(key); if (uid.current) loadToday(uid.current, key); };
  const guard = (fn) => (...a) => {
    if (!isToday) { say('Viewing a past day', 'Go back to today to log meals or water.'); return; }
    fn(...a);
  };

  if (!fontsLoaded) return null;

  let body;
  if (screen === 'welcome') body = <SplashScreen onStart={() => setScreen('signup1')} onLogin={() => setScreen('login')} />;
  else if (screen === 'login') body = <Login onLogin={login} onSocial={socialLogin} onSignUp={() => setScreen('signup1')} />;
  else if (screen === 'signup1') body = <SignUp1 draft={draft} onBack={() => setScreen('welcome')} onSignIn={() => setScreen('login')} onNext={(d) => { setDraft(d); setScreen('signup2'); }} />;
  else if (screen === 'signup2') body = (
    <SignUp2
      draft={draft.step2}
      onBack={() => setScreen(draft.social ? 'login' : 'signup1')}
      onComplete={(d2) => (draft.social ? finishSocial(d2) : register(draft, d2))}
      onSkip={() => (draft.social ? finishSocial({}) : register(draft, {}))}
    />
  );
  else {
    const common = { tab, onTab: (t) => { if (t !== 'Log' && !isToday) pickDay(dayKey()); setSearchFocus(false); setTab(t); } };
    // typing on the Dashboard moves to the Recipes tab, which shows the results and keeps the keyboard open
    const onSearch = (text) => {
      setRecipeQ(text);
      if (text.trim() && tab !== 'Recipes') { common.onTab('Recipes'); setSearchFocus(true); }
    };
    body = (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        {tab === 'Log' && <Dashboard {...common} split={split} name={user.name} goal={goal} goalType={gType} baseBurn={burn} meals={meals} water={water}
          viewDay={viewDay} activeDays={activeDays} onPickDay={pickDay} search={recipeQ} onSearch={onSearch}
          onAddWater={guard((ml) => { setWater((w) => w + ml); saveWater(ml); say('Action confirmed', 'Update saved successfully.'); })}
          onLogMeal={guard(attempt)} onQuickAdd={guard(() => setQuick(true))} />}
        {tab === 'Recipes' && <Recipes {...common} q={recipeQ} onQ={setRecipeQ} autoFocusSearch={searchFocus} goalType={gType} remaining={Math.max(0, goal - consumed)} proteinLeft={proteinLeft} onAddRecipe={guard(attempt)} />}
        {tab === 'Analytics' && <Analytics {...common} split={split} history={history} live={uid.current ? null : { meals, water }} onUpdateMeal={updateMeal} onDeleteMeal={deleteMeal} goal={goal} baseBurn={burn} weight={+user.profile?.weight || null} targetWeight={+user.profile?.target || null} />}
        {tab === 'Profile' && <Profile {...common} user={user} goal={goal} goalType={gType} projection={projection} photo={photo} onPick={pickPhoto} onRemovePhoto={() => setPhoto(null)} onSignOut={doSignOut} onDeleteAccount={doDeleteAccount}
          onPreviewOverdraft={() => setPending({ meal: 'Snack', name: 'Late Night Ramen Bowl', kcal: Math.max(goal - consumed, 0) + 180, carbs: 72, protein: 24, fats: 22, sub: 'Tonkotsu Broth • 1 serving (480g)' })}
          onPreviewGoal={() => { setGoalDemo(true); setGoalHit(true); }} />}
        <QuickAdd visible={quick} consumed={consumed} goal={goal} onClose={() => setQuick(false)} onAdd={(m) => { setQuick(false); attempt(m); }} />
        <Overdraft visible={!!pending} pending={pending} consumed={consumed} goal={goal} onConfirm={settle} onAdjust={adjust} onCancel={() => setPending(null)} />
        <GoalHit visible={goalHit} consumed={goalDemo ? Math.round(goal * (gType === 'gain' ? 1.03 : 0.98)) : consumed} goal={goal}
          streak={goalDemo ? Math.max(streak, 1) : streak} activeDays={goalDemo ? [...activeDays, dayKey()] : activeDays}
          onDone={() => { setGoalHit(false); setGoalDemo(false); say('Check-in saved', 'Nice work hitting your goal today.'); }}
          onReview={() => { setGoalHit(false); setGoalDemo(false); setTab('Log'); }} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <HeaderCtx.Provider value={headerCtx}>{body}</HeaderCtx.Provider>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </SafeAreaProvider>
  );
}