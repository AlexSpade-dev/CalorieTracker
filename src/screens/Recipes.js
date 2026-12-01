import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader, BottomNav, C, CTA, Icon, Pill, Row, Scroll, Sheet, T } from '../components/kit';
import { NO_SESSION, fetchFavorites, fetchRecipeDetails, fetchRecipes, matchesQuery, sampleRecipes, scaleIngredient, setFavorite, sortRows } from '../lib/recipes';

const border = 'rgba(62,72,79,0.45)';
const SORTS = [['default', 'Featured first'], ['kcalAsc', 'Calories: low to high'], ['kcalDesc', 'Calories: high to low'], ['protein', 'Protein: most first'], ['time', 'Prep time: quickest']];
const MEAL_SLOTS = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
const r1 = (n) => Math.round(n * 10) / 10;
const FILTERS = ['All', 'Favorites', 'Saved', 'High Protein', 'Keto', 'Low Calorie (<400)', 'Quick Prep (<15m)', 'Vegan'];
const VIEW_OF = { Favorites: 'like', Saved: 'save' }; // these two chips read from the device/account copy, not the recipe API

// q / onQ: the search text lives in App.js so the Dashboard search bar and this screen share it
export default function Recipes({ tab, onTab, onAddRecipe, remaining, proteinLeft, goalType = 'lose', q = '', onQ = () => {}, autoFocusSearch = false }) {
  const [f, setF] = useState('All');
  const [saved, setSaved] = useState({});
  const [liked, setLiked] = useState({});
  const [sort, setSort] = useState('default');
  const [sortOpen, setSortOpen] = useState(false);
  const [pick, setPick] = useState(null); // recipe waiting for a meal choice
  const [serv, setServ] = useState(1); // servings, 0.5 steps
  const [detail, setDetail] = useState(null); // recipe open in the detail sheet
  const [dInfo, setDInfo] = useState(null);
  const [dLoading, setDLoading] = useState(false);
  const [dError, setDError] = useState(null);
  const [recipes, setRecipes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(false); // demo account / no session: show sample recipes
  const [dq, setDq] = useState(q);
  const [reload, setReload] = useState(0);

  // wait 300 ms after typing stops before querying
  useEffect(() => { const t = setTimeout(() => setDq(q), 300); return () => clearTimeout(t); }, [q]);

  const viewMode = VIEW_OF[f] || null; // 'like' | 'save' | null

  useEffect(() => {
    if (viewMode) { setLoading(false); setError(null); setOffline(false); return undefined; } // Favorites / Saved need no API call
    let live = true;
    setLoading(true);
    fetchRecipes({ q: dq, filter: f, sort })
      .then((rows) => { if (live) { setRecipes(rows); setError(null); setOffline(false); } })
      .catch((e) => {
        if (!live) return;
        setRecipes(sampleRecipes({ q: dq, filter: f, sort }));
        setOffline(true);
        setError(e.message === NO_SESSION ? null : e.message || 'Could not load recipes');
      })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [dq, f, sort, reload, viewMode]);

  useEffect(() => { fetchFavorites().then((x) => { setLiked(x.like); setSaved(x.save); }).catch(() => {}); }, []);

  useEffect(() => {
    if (!detail) return;
    let live = true;
    setDInfo(null); setDError(null); setDLoading(true);
    fetchRecipeDetails(detail.id)
      .then((d) => { if (live) setDInfo(d); })
      .catch((e) => { if (live) setDError(e.message || 'Could not load this recipe'); })
      .finally(() => { if (live) setDLoading(false); });
    return () => { live = false; };
  }, [detail]);

  const step = (d) => setServ((v) => Math.min(10, Math.max(0.5, r1(v + d))));

  // the map keeps the whole recipe (not just true) so the Favorites / Saved views can list it without the API
  const flip = (kind, r) => {
    const cur = kind === 'like' ? liked : saved;
    const set = kind === 'like' ? setLiked : setSaved;
    const on = !cur[r.id];
    set((s) => ({ ...s, [r.id]: on ? r : undefined }));
    setFavorite(r, kind, on).catch(() => set((s) => ({ ...s, [r.id]: on ? undefined : r }))); // undo if the save failed
  };

  const kept = (m) => Object.values(m).filter((r) => r && typeof r === 'object');
  const list = viewMode ? sortRows(kept(viewMode === 'like' ? liked : saved).filter((r) => matchesQuery(r, q)), sort) : recipes;
  const feat = !viewMode && sort === 'default' ? list.find((r) => r.featured) : null;
  const others = feat ? list.filter((r) => !r.featured) : list;
  const favs = viewMode ? [] : others.filter((r) => liked[r.id]); // favorites go above the rest
  const savedRows = viewMode ? [] : others.filter((r) => saved[r.id] && !liked[r.id]); // saved recipes get their own section
  const rest = viewMode ? others : others.filter((r) => !liked[r.id] && !saved[r.id]);
  const searching = q.trim().length > 0;
  const openDetail = (r) => { setServ(1); setDetail(r); };
  const add = (r) => { setServ(1); setPick(r); }; // opens the "which meal?" sheet
  const sectionHead = (icon, color, label, count) => (
    <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
      <Row><Icon n={icon} s={14} c={color} /><T w="bold" s={11} c={color} style={{ marginLeft: 6, letterSpacing: 1.1 }}>{label}</T></Row>
      <T w="semibold" s={11} c={C.outline}>{count}</T>
    </Row>
  );
  const confirmAdd = (slot) => {
    const r = pick;
    setPick(null);
    const k = serv;
    onAddRecipe({ meal: slot, name: k === 1 ? r.name : `${r.name} (${k} servings)`, kcal: Math.round(r.kcal * k), protein: r1(r.protein * k), carbs: r1(r.carbs * k), fats: r1(r.fats * k) });
  };

  const renderRow = (r) => (
      <Row key={r.id} style={{ alignItems: 'flex-start', padding: 12, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginBottom: 12 }}>
        <Pressable onPress={() => openDetail(r)} style={{ width: 92, height: 92, borderRadius: 14, overflow: 'hidden', backgroundColor: C.surfaceHigh }}>
          <Image source={{ uri: r.img }} style={{ width: 92, height: 92 }} />
          <View style={{ position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(13,15,50,0.85)' }}><T w="bold" s={9} c={C.text}>{r.time ?? '–'} min</T></View>
        </Pressable>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Pressable onPress={() => openDetail(r)} style={{ flex: 1 }}><T w="bold" s={14} style={{ lineHeight: 18 }}>{r.name}</T></Pressable>
            <Row>
              <Pressable onPress={() => flip('like', r)} hitSlop={8} accessibilityLabel={liked[r.id] ? 'Remove from favorites' : 'Add to favorites'}><Icon n="favorite" s={17} c={liked[r.id] ? '#ff7a90' : C.outline} style={{ marginLeft: 6 }} /></Pressable>
              <Pressable onPress={() => flip('save', r)} hitSlop={8} accessibilityLabel={saved[r.id] ? 'Remove bookmark' : 'Save recipe'}><Icon n="bookmark" s={17} c={saved[r.id] ? C.primary : C.outline} style={{ marginLeft: 8 }} /></Pressable>
            </Row>
          </Row>
          <Row style={{ marginTop: 4 }}><T w="bold" s={12} c={C.primary}>{r.kcal} kcal</T><T s={11} c={C.outline}>  •  {r.protein}g P  {r.carbs}g C</T></Row>
          <Row style={{ justifyContent: 'space-between', marginTop: 10 }}>
            <Pressable onPress={() => openDetail(r)} style={{ flex: 1 }}><T s={10} c={C.primary} numberOfLines={1}>{r.label} · View recipe ›</T></Pressable>
            <Pressable onPress={() => add(r)} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: C.primaryContainer }}>
              <Icon n="add" s={13} c={C.onPrimaryContainer} /><T w="bold" s={11} c={C.onPrimaryContainer} style={{ marginLeft: 2 }}>Add to Log</T>
            </Pressable>
          </Row>
        </View>
      </Row>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: C.bg }}><AppHeader recipes /></SafeAreaView>
      <Scroll>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <T w="extrabold" s={28} style={{ letterSpacing: -0.6 }}>Recipe Browser</T>
            <T s={12} c={C.onSurfaceVariant} style={{ marginTop: 3 }}>{{ lose: 'Fuel your deficit', maintain: 'Stay on target', gain: 'Build your surplus' }[goalType] || 'Fuel your goal'} with macro-aligned precision</T>
          </View>
          <Pressable onPress={() => setSortOpen(true)} accessibilityLabel="Sort recipes" style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: sort === 'default' ? C.surface : 'rgba(121,209,255,0.16)', borderWidth: 1, borderColor: sort === 'default' ? border : C.primary, alignItems: 'center', justifyContent: 'center' }}><Icon n="tune" s={18} c={C.primary} /></Pressable>
        </Row>

        <Row style={{ marginTop: 16, paddingHorizontal: 12, height: 46, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: border }}>
          <Icon n="search" s={19} c={C.outline} />
          <TextInput value={q} onChangeText={onQ} autoFocus={autoFocusSearch} autoCorrect={false} returnKeyType="search" placeholder="Search healthy recipes, ingredients..." placeholderTextColor="rgba(136,146,154,0.7)" style={{ flex: 1, color: C.text, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, marginHorizontal: 8 }} />
          {searching ? <Pressable onPress={() => onQ('')} hitSlop={8} accessibilityLabel="Clear search" style={{ marginRight: 8 }}><Icon n="close" s={18} c={C.outline} /></Pressable> : null}
          <Icon n="mic" s={19} c={C.primary} />
        </Row>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
          {FILTERS.map((x) => { const on = f === x; return (
            <Pressable key={x} onPress={() => setF(x)} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 34, borderRadius: 999, borderWidth: 1, marginRight: 8, borderColor: on ? C.primary : border, backgroundColor: on ? C.primary : C.surface }}>
              {x === 'All' && <Icon n="local_fire_department" s={14} c={on ? C.onPrimaryContainer : C.primary} style={{ marginRight: 4 }} />}
              {x === 'Favorites' && <Icon n="favorite" s={14} c={on ? C.onPrimaryContainer : '#ff7a90'} style={{ marginRight: 4 }} />}
              {x === 'Saved' && <Icon n="bookmark" s={14} c={on ? C.onPrimaryContainer : C.primary} style={{ marginRight: 4 }} />}
              <T w="bold" s={12} c={on ? C.onPrimaryContainer : C.onSurfaceVariant}>{x}</T>
            </Pressable>); })}
        </ScrollView>

        {loading && <ActivityIndicator color={C.primary} style={{ marginTop: 20 }} />}
        {error && (
          <Pressable onPress={() => setReload((n) => n + 1)} style={{ marginTop: 16, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: border, backgroundColor: C.surface }}>
            <T w="bold" s={12}>Couldn’t reach the recipe server</T>
            <T s={11} c={C.onSurfaceVariant} style={{ marginTop: 2 }}>{error} · Showing sample recipes. Tap to retry.</T>
          </Pressable>
        )}

        {feat && (
          <View style={{ marginTop: 20 }}>
            <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <Row><Icon n="star" s={13} c={C.primary} /><T w="bold" s={10} c={C.primary} style={{ marginLeft: 5, letterSpacing: 1.1 }}>FEATURED RECIPE OF THE DAY</T></Row>
              <T w="semibold" s={11} c={C.outline}>Daily Pick</T>
            </Row>
            <View style={{ borderRadius: 24, borderWidth: 1, borderColor: border, backgroundColor: C.surface, overflow: 'hidden' }}>
              <View style={{ height: 200, backgroundColor: C.surfaceHigh }}>
                <Image source={{ uri: feat.img }} style={{ width: '100%', height: 200 }} />
                <LinearGradient colors={['rgba(13,15,50,0)', 'rgba(13,15,50,0.55)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 }} />
                <Row style={{ position: 'absolute', top: 12, left: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(13,15,50,0.8)', borderWidth: 1, borderColor: 'rgba(121,209,255,0.4)' }}>
                  <Icon n="star" s={12} c={C.primary} /><T w="bold" s={10} c={C.primary} style={{ marginLeft: 4 }}>Top Chef Pick</T>
                </Row>
                <Pressable onPress={() => flip('save', feat)} style={{ position: 'absolute', top: 10, right: 12, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(13,15,50,0.8)', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon n="bookmark" s={18} c={saved[feat.id] ? C.primary : C.text} />
                </Pressable>
              </View>
              <View style={{ padding: 16 }}>
                <Pressable onPress={() => openDetail(feat)}><T w="bold" s={20} style={{ letterSpacing: -0.3, lineHeight: 25 }}>{feat.name}</T></Pressable>
                <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
                  <Icon n="schedule" s={14} c={C.outline} /><T s={11} c={C.onSurfaceVariant} style={{ marginLeft: 4, marginRight: 12 }}>{feat.time ?? '–'} min</T>
                  <Icon n="speed" s={14} c={C.outline} /><T s={11} c={C.onSurfaceVariant} style={{ marginLeft: 4, marginRight: 12 }}>Easy Prep</T>
                  <Pill><T w="bold" s={10} c={C.primary}>{feat.label}</T></Pill>
                </Row>
                <Row style={{ gap: 8, marginTop: 14 }}>
                  {[['Calories', feat.kcal, 'kcal'], ['Protein', feat.protein + 'g', 'P'], ['Fat', feat.fats + 'g', 'F']].map(([l, v, u]) => (
                    <View key={l} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: C.bg, borderWidth: 1, borderColor: border }}>
                      <T s={10} c={C.outline}>{l}</T>
                      <Row style={{ alignItems: 'baseline', marginTop: 2 }}><T w="bold" s={18}>{v}</T><T s={10} c={C.outline}> {u}</T></Row>
                    </View>
                  ))}
                </Row>
                <CTA title="Quick Log Recipe" icon="add_circle" onPress={() => add(feat)} style={{ marginTop: 14 }} />
                <Pressable onPress={() => openDetail(feat)} style={{ alignSelf: 'center', paddingVertical: 12 }}><T w="bold" s={12} c={C.primary}>View ingredients & recipe ›</T></Pressable>
              </View>
            </View>
          </View>
        )}

        <Row style={{ justifyContent: 'space-between', marginTop: 24, marginBottom: 12 }}>
          <T w="bold" s={19}>{viewMode === 'like' ? 'Your Favorites' : viewMode === 'save' ? 'Saved Recipes' : 'Curated Macros'}</T><T w="semibold" s={12} c={C.primary}>{sort === 'default' ? `${list.length} recipes` : SORTS.find((x) => x[0] === sort)[1]}</T>
        </Row>
        {favs.length > 0 && (
          <View style={{ marginTop: 6, marginBottom: 6 }}>
            {sectionHead('favorite', '#ff7a90', 'YOUR FAVORITES', `${favs.length} liked`)}
            {favs.map(renderRow)}
          </View>
        )}
        {savedRows.length > 0 && (
          <View style={{ marginTop: 6, marginBottom: 6 }}>
            {sectionHead('bookmark', C.primary, 'SAVED', `${savedRows.length} saved`)}
            {savedRows.map(renderRow)}
          </View>
        )}
        {(favs.length > 0 || savedRows.length > 0) && rest.length > 0 && (
          <Row style={{ justifyContent: 'space-between', marginTop: 6, marginBottom: 12 }}>
            <T w="bold" s={11} c={C.outline} style={{ letterSpacing: 1.1 }}>{f === 'All' ? 'ALL RECIPES' : f.toUpperCase()}</T>
          </Row>
        )}
        {rest.map(renderRow)}
        {!loading && !list.length && (
          <View style={{ alignItems: 'center', padding: 30 }}>
            {searching ? (
              <>
                <Icon n="search_off" s={34} c={C.outline} />
                <T w="bold" s={15} style={{ marginTop: 10, textAlign: 'center' }}>No results show up</T>
                <T s={12} c={C.onSurfaceVariant} style={{ marginTop: 4, textAlign: 'center' }}>Nothing matches “{q.trim()}”{f !== 'All' ? ` in ${f}` : ''}. Try another word, or clear the search.</T>
                <Pressable onPress={() => onQ('')} accessibilityLabel="Clear search" style={{ marginTop: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 40, borderRadius: 999, backgroundColor: C.primaryContainer }}>
                  <Icon n="close" s={15} c={C.onPrimaryContainer} /><T w="bold" s={12} c={C.onPrimaryContainer} style={{ marginLeft: 4 }}>Clear search</T>
                </Pressable>
              </>
            ) : viewMode ? (
              <>
                <Icon n={viewMode === 'like' ? 'favorite' : 'bookmark'} s={34} c={C.outline} />
                <T s={13} c={C.onSurfaceVariant} style={{ marginTop: 10, textAlign: 'center' }}>{viewMode === 'like' ? 'No favorites yet. Tap the heart on a recipe.' : 'No saved recipes yet. Tap the bookmark on a recipe.'}</T>
              </>
            ) : (
              <>
                <Icon n="search" s={30} c={C.outline} />
                <T s={13} c={C.onSurfaceVariant} style={{ marginTop: 8, textAlign: 'center' }}>No recipes match “{f}”. Try another filter.</T>
              </>
            )}
          </View>
        )}

        <Row style={{ padding: 14, borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginTop: 4, justifyContent: 'space-between' }}>
          <Row style={{ flex: 1 }}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(121,209,255,0.1)', alignItems: 'center', justifyContent: 'center' }}><Icon n="pie_chart" s={19} c={C.primary} /></View>
            <View style={{ marginLeft: 12, flex: 1 }}><T w="bold" s={13}>Target Remaining Today</T><T s={11} c={C.onSurfaceVariant} style={{ marginTop: 2 }}>{Math.round(remaining).toLocaleString('en-US')} kcal • {Math.max(0, Math.round(proteinLeft))}g Protein left</T></View>
          </Row>
          <Pill><T w="bold" s={10} c={C.primary}>In Range</T></Pill>
        </Row>
      </Scroll>
      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <T w="bold" s={20}>Sort recipes</T>
          <Pressable onPress={() => setSortOpen(false)} hitSlop={10}><Icon n="close" s={20} c={C.outline} /></Pressable>
        </Row>
        {SORTS.map(([id, label]) => { const on = sort === id; return (
          <Pressable key={id} onPress={() => { setSort(id); setSortOpen(false); }} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 14, marginBottom: 8, borderWidth: 1, borderColor: on ? C.primary : border, backgroundColor: on ? '#123a56' : C.bg }}>
            <T w={on ? 'bold' : 'semibold'} s={14} c={on ? C.primary : C.text}>{label}</T>
            {on && <Icon n="check" s={18} c={C.primary} />}
          </Pressable>); })}
      </Sheet>
      <Sheet visible={!!detail} onClose={() => setDetail(null)} style={{ height: '90%' }}>
        {detail && (
          <>
            <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
              <T w="bold" s={18} style={{ flex: 1, lineHeight: 23, marginRight: 10 }} numberOfLines={2}>{detail.name}</T>
              <Row style={{ gap: 14 }}>
                <Pressable onPress={() => flip('like', detail)} hitSlop={8} accessibilityLabel={liked[detail.id] ? 'Remove from favorites' : 'Add to favorites'}><Icon n="favorite" s={20} c={liked[detail.id] ? '#ff7a90' : C.outline} /></Pressable>
                <Pressable onPress={() => flip('save', detail)} hitSlop={8} accessibilityLabel={saved[detail.id] ? 'Remove bookmark' : 'Save recipe'}><Icon n="bookmark" s={20} c={saved[detail.id] ? C.primary : C.outline} /></Pressable>
                <Pressable onPress={() => setDetail(null)} hitSlop={10}><Icon n="close" s={20} c={C.outline} /></Pressable>
              </Row>
            </Row>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
              {detail.img ? <Image source={{ uri: detail.img }} style={{ width: '100%', height: 180, borderRadius: 16, backgroundColor: C.surfaceHigh }} /> : null}
              <Row style={{ gap: 8, marginTop: 12 }}>
                {[['Calories', Math.round(detail.kcal * serv), 'kcal'], ['Protein', r1(detail.protein * serv) + 'g', ''], ['Carbs', r1(detail.carbs * serv) + 'g', ''], ['Fat', r1(detail.fats * serv) + 'g', '']].map(([l, v, u]) => (
                  <View key={l} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: C.bg, borderWidth: 1, borderColor: border }}>
                    <T s={10} c={C.outline}>{l}</T>
                    <Row style={{ alignItems: 'baseline', marginTop: 2 }}><T w="bold" s={15}>{v}</T>{u ? <T s={9} c={C.outline}> {u}</T> : null}</Row>
                  </View>
                ))}
              </Row>
              <Row style={{ justifyContent: 'space-between', marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: C.bg, borderWidth: 1, borderColor: border }}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <T s={11} c={C.onSurfaceVariant}>Servings</T>
                  <T w="bold" s={15} style={{ marginTop: 2 }}>{serv.toFixed(1)} {serv === 1 ? 'serving' : 'servings'}</T>
                  <T s={10} c={C.outline} style={{ marginTop: 2 }}>{detail.kcal} kcal per serving{dInfo?.servings ? ` · recipe makes ${dInfo.servings}` : ''}{detail.time != null ? ` · ${detail.time} min` : ''}</T>
                </View>
                <Row style={{ gap: 10 }}>
                  <Pressable onPress={() => step(-0.5)} disabled={serv <= 0.5} accessibilityLabel="Fewer servings" style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.primary, backgroundColor: 'rgba(121,209,255,0.1)', alignItems: 'center', justifyContent: 'center', opacity: serv <= 0.5 ? 0.35 : 1 }}><T w="bold" s={20} c={C.primary}>−</T></Pressable>
                  <Pressable onPress={() => step(0.5)} disabled={serv >= 10} accessibilityLabel="More servings" style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.primary, backgroundColor: 'rgba(121,209,255,0.1)', alignItems: 'center', justifyContent: 'center', opacity: serv >= 10 ? 0.35 : 1 }}><T w="bold" s={20} c={C.primary}>+</T></Pressable>
                </Row>
              </Row>

              {dLoading && <ActivityIndicator color={C.primary} style={{ marginTop: 24 }} />}
              {dError && <T s={12} c={C.onSurfaceVariant} style={{ marginTop: 20 }}>{dError}</T>}
              {!dLoading && !dError && !dInfo && <T s={12} c={C.onSurfaceVariant} style={{ marginTop: 20 }}>Full recipe details aren’t available for this recipe.</T>}
              {dInfo && !dInfo.ingredients.length && !dInfo.steps.length && <T s={12} c={C.onSurfaceVariant} style={{ marginTop: 20 }}>This recipe has no listed ingredients or steps.</T>}
              {dInfo && dInfo.ingredients.length > 0 && (
                <View>
                  <T w="bold" s={16} style={{ marginTop: 20, marginBottom: 8 }}>Ingredients{serv !== 1 ? ` · ${serv.toFixed(1)} servings` : ''}</T>
                  {dInfo.ingredients.map((x, i) => (
                    <Row key={i} style={{ alignItems: 'flex-start', marginBottom: 6 }}>
                      <T s={13} c={C.primary} style={{ marginRight: 8 }}>•</T>
                      <T s={13} style={{ flex: 1, lineHeight: 19 }}>{scaleIngredient(x, serv, dInfo.servings)}</T>
                    </Row>
                  ))}
                </View>
              )}
              {dInfo && dInfo.steps.length > 0 && (
                <View>
                  <T w="bold" s={16} style={{ marginTop: 18, marginBottom: 8 }}>Instructions</T>
                  {dInfo.steps.map((x, i) => (
                    <Row key={i} style={{ alignItems: 'flex-start', marginBottom: 10 }}>
                      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(121,209,255,0.14)', alignItems: 'center', justifyContent: 'center', marginRight: 10, marginTop: 1 }}><T w="bold" s={11} c={C.primary}>{i + 1}</T></View>
                      <T s={13} style={{ flex: 1, lineHeight: 19 }}>{x}</T>
                    </Row>
                  ))}
                </View>
              )}
              {dInfo?.sourceUrl ? (
                <Pressable onPress={() => Linking.openURL(dInfo.sourceUrl)} style={{ marginTop: 6, paddingVertical: 8 }}><T w="bold" s={12} c={C.primary}>View original recipe ›</T></Pressable>
              ) : null}
            </ScrollView>
            <CTA title="Add to Log" icon="add_circle" onPress={() => { const r = detail; setDetail(null); setTimeout(() => setPick(r), 350); }} />
          </>
        )}
      </Sheet>
      <Sheet visible={!!pick} onClose={() => setPick(null)}>
        <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
          <T w="bold" s={20}>Add to which meal?</T>
          <Pressable onPress={() => setPick(null)} hitSlop={10}><Icon n="close" s={20} c={C.outline} /></Pressable>
        </Row>
        {pick && (
          <View>
            <T s={12} c={C.onSurfaceVariant} style={{ marginBottom: 12 }} numberOfLines={2}>{pick.name}</T>
            <Row style={{ justifyContent: 'space-between', padding: 12, borderRadius: 14, backgroundColor: C.bg, borderWidth: 1, borderColor: border }}>
              <View>
                <T s={11} c={C.onSurfaceVariant}>Portion / serving size</T>
                <T w="bold" s={15} style={{ marginTop: 2 }}>{serv.toFixed(1)} {serv === 1 ? 'serving' : 'servings'}</T>
              </View>
              <Row style={{ gap: 10 }}>
                <Pressable onPress={() => step(-0.5)} disabled={serv <= 0.5} accessibilityLabel="Fewer servings" style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.primary, backgroundColor: 'rgba(121,209,255,0.1)', alignItems: 'center', justifyContent: 'center', opacity: serv <= 0.5 ? 0.35 : 1 }}><T w="bold" s={20} c={C.primary}>−</T></Pressable>
                <Pressable onPress={() => step(0.5)} disabled={serv >= 10} accessibilityLabel="More servings" style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.primary, backgroundColor: 'rgba(121,209,255,0.1)', alignItems: 'center', justifyContent: 'center', opacity: serv >= 10 ? 0.35 : 1 }}><T w="bold" s={20} c={C.primary}>+</T></Pressable>
              </Row>
            </Row>
            <Row style={{ gap: 8, marginTop: 12 }}>
              {[['ENERGY', Math.round(pick.kcal * serv), 'kcal'], ['PROTEIN', r1(pick.protein * serv), 'g'], ['CARBS', r1(pick.carbs * serv), 'g'], ['FATS', r1(pick.fats * serv), 'g']].map(([l, v, u]) => (
                <View key={l} style={{ flex: 1, padding: 10, borderRadius: 12, backgroundColor: C.bg, borderWidth: 1, borderColor: border }}>
                  <T w="bold" s={9} c={C.outline} style={{ letterSpacing: 0.8 }}>{l}</T>
                  <Row style={{ alignItems: 'baseline', marginTop: 3 }}><T w="bold" s={16}>{v}</T><T s={10} c={C.outline}> {u}</T></Row>
                </View>
              ))}
            </Row>
            {Math.round(pick.kcal * serv) > remaining && <T s={11} c={C.error} style={{ marginTop: 10 }}>This is {Math.round(pick.kcal * serv - remaining).toLocaleString('en-US')} kcal over what you have left today.</T>}
            <T w="bold" s={12} c={C.onSurfaceVariant} style={{ marginTop: 16, marginBottom: 8 }}>Choose a meal</T>
          </View>
        )}
        {MEAL_SLOTS.map((m) => { const sug = pick?.slot === m; return (
          <Pressable key={m} onPress={() => confirmAdd(m)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 14, marginBottom: 8, borderWidth: 1, borderColor: sug ? C.primary : border, backgroundColor: sug ? '#123a56' : C.bg }}>
            <T w={sug ? 'bold' : 'semibold'} s={14} c={sug ? C.primary : C.text}>{m}</T>
            {sug && <T w="bold" s={10} c={C.primary}>Suggested</T>}
          </Pressable>); })}
      </Sheet>
      <BottomNav active={tab} onChange={onTab} />
    </View>
  );
}