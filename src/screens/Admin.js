import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Field } from '../components/Field';
import FullScreen from '../components/FullScreen';
import { C, CTA, Icon, IconBox, Pill, Row, Sheet, T } from '../components/kit';
import { supabase } from '../lib/supabase';

const border = 'rgba(62,72,79,0.45)';
const TABS = ['Overview', 'Feedback', 'Inquiries', 'Users'];
const fmtDT = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '--');
const fmtD = (iso) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '--');
const who = (row) => (row && row.profiles && row.profiles.full_name) || 'Anonymous';

const Stat = ({ icon, label, value, sub, onPress, hot }) => (
  <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => ({ width: '48%', padding: 14, borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: hot ? C.primary : border, marginBottom: 10, opacity: pressed ? 0.8 : 1 })}>
    <Row style={{ justifyContent: 'space-between' }}><Icon n={icon} s={18} c={C.primary} />{hot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary }} /> : null}</Row>
    <T w="extrabold" s={26} style={{ marginTop: 8, letterSpacing: -0.5 }}>{value}</T>
    <T w="semibold" s={11} c={C.onSurfaceVariant}>{label}</T>
    {sub ? <T s={10} c={C.outline} style={{ marginTop: 2 }}>{sub}</T> : null}
  </Pressable>
);
const Stars = ({ n }) => <Row>{[1, 2, 3, 4, 5].map((i) => <Icon key={i} n="star" s={14} c={i <= n ? C.primary : 'rgba(136,146,154,0.4)'} />)}</Row>;
const Chip = ({ on, children, onPress, badge }) => (
  <Pressable onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginRight: 8, borderColor: on ? C.primary : 'rgba(62,72,79,0.6)', backgroundColor: on ? 'rgba(121,209,255,0.14)' : 'transparent' }}>
    <T w="semibold" s={12} c={on ? C.primary : C.onSurfaceVariant}>{children}{badge ? `  ${badge}` : ''}</T>
  </Pressable>
);

// Admin dashboard: monitor the system, read feedback, answer questions, see users.
// Only admins get data back; everyone else is blocked by the database rules (support-admin.sql).
export default function Admin({ visible, onClose }) {
  const [tab, setTab] = useState('Overview');
  const [stats, setStats] = useState(null);
  const [fb, setFb] = useState([]);
  const [inq, setInq] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [fbFilter, setFbFilter] = useState('new'); // new | all
  const [inqFilter, setInqFilter] = useState('open'); // open | answered | all
  const [drafts, setDrafts] = useState({}); // reply text per inquiry id
  const [editing, setEditing] = useState({}); // answered inquiries being edited
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null); // { title, body, run }
  const [note, setNote] = useState('');

  const load = async () => {
    setLoading(true); setErr('');
    const [s, f, i, u] = await Promise.all([
      supabase.rpc('admin_stats'),
      supabase.from('feedback').select('id,ref,rating,areas,message,status,created_at,profiles!feedback_user_id_fkey(full_name)').order('created_at', { ascending: false }).limit(150),
      supabase.from('inquiries').select('id,subject,message,status,reply,replied_at,created_at,profiles!inquiries_user_id_fkey(full_name)').order('created_at', { ascending: false }).limit(150),
      supabase.rpc('admin_users'),
    ]);
    const first = s.error || f.error || i.error || u.error;
    if (first) {
      const m = first.message || 'Something went wrong.';
      setErr(/not allowed/i.test(m) ? 'This account is not an admin.' : /function|relation|schema cache|does not exist/i.test(m) ? 'Admin tools are not set up yet. Run support-admin.sql in Supabase first.' : m);
    }
    if (s.data) setStats(s.data);
    if (f.data) setFb(f.data);
    if (i.data) setInq(i.data);
    if (u.data) setUsers(u.data);
    setLoading(false);
  };
  useEffect(() => { if (visible) { setTab('Overview'); setNote(''); load(); } }, [visible]);

  const toggleFb = async (row) => {
    const status = row.status === 'new' ? 'reviewed' : 'new';
    setBusy(`f${row.id}`);
    const { data, error } = await supabase.from('feedback').update({ status }).eq('id', row.id).select('id');
    setBusy(null);
    if (error || !data || !data.length) { setNote('Could not update feedback.'); return; }
    setFb((x) => x.map((r) => (r.id === row.id ? { ...r, status } : r)));
    setStats((s) => (s ? { ...s, new_feedback: Math.max(0, Number(s.new_feedback) + (status === 'reviewed' ? -1 : 1)) } : s));
  };
  const delFb = (row) => setConfirm({
    title: 'Delete this feedback?', body: `Feedback ${row.ref || `#${row.id}`} will be permanently removed.`,
    run: async () => {
      const { data, error } = await supabase.from('feedback').delete().eq('id', row.id).select('id');
      if (error || !data || !data.length) { setNote('Could not delete feedback.'); return; }
      setFb((x) => x.filter((r) => r.id !== row.id));
      setStats((s) => (s ? { ...s, feedback: Math.max(0, Number(s.feedback) - 1), new_feedback: Math.max(0, Number(s.new_feedback) - (row.status === 'new' ? 1 : 0)) } : s));
    },
  });

  const sendReply = async (q) => {
    const text = (drafts[q.id] || '').trim();
    if (!text) return;
    setBusy(`i${q.id}`);
    const { data: ses } = await supabase.auth.getSession();
    const row = { reply: text, status: 'answered', replied_by: ses?.session?.user?.id ?? null, replied_at: new Date().toISOString() };
    const { data, error } = await supabase.from('inquiries').update(row).eq('id', q.id).select('id');
    setBusy(null);
    if (error || !data || !data.length) { setNote(`Could not send the reply. ${error ? error.message : ''}`); return; }
    setInq((x) => x.map((r) => (r.id === q.id ? { ...r, ...row } : r)));
    setStats((s) => (s && q.status === 'open' ? { ...s, open_inquiries: Math.max(0, Number(s.open_inquiries) - 1) } : s));
    setDrafts((d) => ({ ...d, [q.id]: '' })); setEditing((e) => ({ ...e, [q.id]: false })); setNote('');
  };
  const delInq = (q) => setConfirm({
    title: 'Delete this question?', body: `"${q.subject}" and its reply will be permanently removed.`,
    run: async () => {
      const { data, error } = await supabase.from('inquiries').delete().eq('id', q.id).select('id');
      if (error || !data || !data.length) { setNote('Could not delete the question.'); return; }
      setInq((x) => x.filter((r) => r.id !== q.id));
      setStats((s) => (s && q.status === 'open' ? { ...s, open_inquiries: Math.max(0, Number(s.open_inquiries) - 1) } : s));
    },
  });

  const newFb = fb.filter((r) => r.status === 'new').length;
  const openInq = inq.filter((r) => r.status === 'open').length;
  const fbList = fb.filter((r) => fbFilter === 'all' || r.status === 'new');
  const inqList = inq.filter((r) => inqFilter === 'all' || r.status === inqFilter);
  const n = (v) => (v === null || v === undefined ? '--' : Number(v).toLocaleString('en-US'));

  return (
    <FullScreen visible={visible} onClose={onClose} title="Admin Dashboard" subtitle="Monitor feedback, questions and users" onRefresh={load}>
      <Row style={{ marginHorizontal: 16, marginBottom: 6, padding: 4, borderRadius: 14, backgroundColor: C.surface, borderWidth: 1, borderColor: border }}>
        {TABS.map((t) => { const on = tab === t; const badge = t === 'Feedback' ? newFb : t === 'Inquiries' ? openInq : 0; return (
          <Pressable key={t} onPress={() => setTab(t)} style={{ flex: 1, height: 36, borderRadius: 10, backgroundColor: on ? C.primary : 'transparent', alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}>
            <T w="semibold" s={11} c={on ? C.onPrimaryContainer : C.onSurfaceVariant}>{t}</T>
            {badge ? <View style={{ marginLeft: 4, minWidth: 16, paddingHorizontal: 4, height: 16, borderRadius: 8, backgroundColor: on ? C.onPrimaryContainer : C.primary, alignItems: 'center', justifyContent: 'center' }}><T w="bold" s={9} c={on ? C.primary : C.onPrimaryContainer}>{badge}</T></View> : null}
          </Pressable>); })}
      </Row>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {err ? <View style={{ padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,180,171,0.12)', borderWidth: 1, borderColor: C.error, marginBottom: 12 }}><T s={12} c={C.error}>{err}</T></View> : null}
        {note ? <T s={12} c={C.error} style={{ marginBottom: 10 }}>{note}</T> : null}
        {loading && !stats ? <T s={12} c={C.onSurfaceVariant}>Loading...</T> : null}

        {tab === 'Overview' && stats && (
          <>
            <T w="bold" s={10} c={C.onSurfaceVariant} style={{ letterSpacing: 1.1, marginBottom: 10 }}>SYSTEM HEALTH</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <Stat icon="group" label="Total users" value={n(stats.users)} sub={`+${n(stats.new_users_7d)} this week`} onPress={() => setTab('Users')} />
              <Stat icon="bolt" label="Active today" value={n(stats.active_today)} sub={`${n(stats.active_7d)} in the last 7 days`} />
              <Stat icon="restaurant" label="Meals logged" value={n(stats.meals)} sub={`${n(stats.meals_today)} today`} />
              <Stat icon="star" label="Avg rating" value={stats.avg_rating === null || stats.avg_rating === undefined ? '--' : `${stats.avg_rating}`} sub={`${n(stats.feedback)} feedback total`} />
              <Stat icon="rate_review" label="New feedback" value={n(stats.new_feedback)} sub="Tap to review" hot={Number(stats.new_feedback) > 0} onPress={() => { setFbFilter('new'); setTab('Feedback'); }} />
              <Stat icon="help" label="Open questions" value={n(stats.open_inquiries)} sub="Waiting for a reply" hot={Number(stats.open_inquiries) > 0} onPress={() => { setInqFilter('open'); setTab('Inquiries'); }} />
            </View>
          </>
        )}

        {tab === 'Feedback' && (
          <>
            <Row style={{ marginBottom: 12 }}><Chip on={fbFilter === 'new'} onPress={() => setFbFilter('new')} badge={newFb || ''}>New</Chip><Chip on={fbFilter === 'all'} onPress={() => setFbFilter('all')}>All</Chip></Row>
            {fbList.length === 0 ? <T s={12} c={C.onSurfaceVariant}>{fbFilter === 'new' ? 'No new feedback. Nice and quiet.' : 'No feedback yet.'}</T> : null}
            {fbList.map((r) => (
              <View key={r.id} style={{ padding: 14, borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginBottom: 10 }}>
                <Row style={{ justifyContent: 'space-between' }}><Stars n={r.rating} /><Pill tone={r.status === 'new' ? 'primary' : 'muted'}><T w="bold" s={9} c={r.status === 'new' ? C.primary : C.onSurfaceVariant}>{r.status === 'new' ? 'NEW' : 'REVIEWED'}</T></Pill></Row>
                <T w="bold" s={13} style={{ marginTop: 8 }}>{who(r)}</T>
                <T s={10} c={C.outline}>{fmtDT(r.created_at)}{r.ref ? ` - #${r.ref}` : ''}</T>
                {r.areas && r.areas.length ? <Row style={{ flexWrap: 'wrap', marginTop: 8 }}>{r.areas.map((a) => <View key={a} style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(121,209,255,0.1)', marginRight: 6, marginBottom: 4 }}><T s={10} c={C.primary}>{a}</T></View>)}</Row> : null}
                {r.message ? <T s={13} c={C.onSurfaceVariant} style={{ marginTop: 6, lineHeight: 19 }}>{r.message}</T> : <T s={12} c={C.outline} style={{ marginTop: 6 }}>(no comment)</T>}
                <Row style={{ marginTop: 12, justifyContent: 'space-between' }}>
                  <Pressable disabled={busy === `f${r.id}`} onPress={() => toggleFb(r)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(121,209,255,0.12)' }}>
                    <T w="bold" s={11} c={C.primary}>{r.status === 'new' ? 'Mark as reviewed' : 'Mark as new'}</T></Pressable>
                  <Pressable onPress={() => delFb(r)} hitSlop={6} style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,180,171,0.12)', alignItems: 'center', justifyContent: 'center' }}><Icon n="delete" s={17} c={C.error} /></Pressable>
                </Row>
              </View>
            ))}
          </>
        )}

        {tab === 'Inquiries' && (
          <>
            <Row style={{ marginBottom: 12 }}>
              <Chip on={inqFilter === 'open'} onPress={() => setInqFilter('open')} badge={openInq || ''}>Open</Chip>
              <Chip on={inqFilter === 'answered'} onPress={() => setInqFilter('answered')}>Answered</Chip>
              <Chip on={inqFilter === 'all'} onPress={() => setInqFilter('all')}>All</Chip>
            </Row>
            {inqList.length === 0 ? <T s={12} c={C.onSurfaceVariant}>{inqFilter === 'open' ? 'No open questions.' : 'Nothing here yet.'}</T> : null}
            {inqList.map((q) => {
              const showForm = q.status === 'open' || editing[q.id];
              return (
                <View key={q.id} style={{ padding: 14, borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginBottom: 10 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T w="bold" s={14} style={{ flex: 1, paddingRight: 8 }} numberOfLines={2}>{q.subject}</T>
                    <Pill tone={q.status === 'open' ? 'primary' : 'muted'}><T w="bold" s={9} c={q.status === 'open' ? C.primary : C.onSurfaceVariant}>{q.status === 'open' ? 'OPEN' : 'ANSWERED'}</T></Pill>
                  </Row>
                  <T s={10} c={C.outline} style={{ marginTop: 2 }}>{who(q)} - {fmtDT(q.created_at)}</T>
                  <T s={13} c={C.onSurfaceVariant} style={{ marginTop: 8, lineHeight: 19 }}>{q.message}</T>
                  {q.reply && !showForm ? (
                    <View style={{ marginTop: 10, padding: 12, borderRadius: 14, backgroundColor: 'rgba(121,209,255,0.08)', borderWidth: 1, borderColor: 'rgba(121,209,255,0.22)' }}>
                      <T w="bold" s={11} c={C.primary}>Your reply - {fmtDT(q.replied_at)}</T>
                      <T s={13} style={{ marginTop: 4, lineHeight: 19 }}>{q.reply}</T>
                    </View>
                  ) : null}
                  {showForm ? (
                    <View style={{ marginTop: 10 }}>
                      <Field multiline value={drafts[q.id] !== undefined ? drafts[q.id] : (q.reply || '')} onChangeText={(v) => setDrafts((d) => ({ ...d, [q.id]: v }))} maxLength={2000} placeholder="Write your reply..." style={{ marginBottom: 8 }} />
                      <Row style={{ gap: 8 }}>
                        {q.status === 'answered' ? <CTA tone="ghost" title="Cancel" icon={null} onPress={() => setEditing((e) => ({ ...e, [q.id]: false }))} style={{ flex: 1, height: 42 }} /> : null}
                        <CTA title={busy === `i${q.id}` ? 'Sending...' : q.status === 'answered' ? 'Save Reply' : 'Send Reply'} icon="send" disabled={busy === `i${q.id}` || !((drafts[q.id] !== undefined ? drafts[q.id] : (q.reply || '')).trim())} onPress={() => sendReply(q)} style={{ flex: 1.6, height: 42 }} />
                      </Row>
                    </View>
                  ) : null}
                  <Row style={{ marginTop: 10, justifyContent: 'space-between' }}>
                    {q.status === 'answered' && !showForm ? <Pressable onPress={() => { setDrafts((d) => ({ ...d, [q.id]: q.reply || '' })); setEditing((e) => ({ ...e, [q.id]: true })); }} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(121,209,255,0.12)' }}><T w="bold" s={11} c={C.primary}>Edit reply</T></Pressable> : <View />}
                    <Pressable onPress={() => delInq(q)} hitSlop={6} style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(255,180,171,0.12)', alignItems: 'center', justifyContent: 'center' }}><Icon n="delete" s={17} c={C.error} /></Pressable>
                  </Row>
                </View>
              );
            })}
          </>
        )}

        {tab === 'Users' && (
          <>
            <T w="bold" s={10} c={C.onSurfaceVariant} style={{ letterSpacing: 1.1, marginBottom: 10 }}>LATEST SIGN-UPS ({users.length})</T>
            {users.length === 0 ? <T s={12} c={C.onSurfaceVariant}>No users yet.</T> : null}
            {users.map((u) => (
              <Row key={u.user_id} style={{ padding: 12, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginBottom: 8 }}>
                <IconBox n="person" size={38} s={19} r={19} />
                <View style={{ flex: 1, marginHorizontal: 10 }}>
                  <Row><T w="bold" s={13} numberOfLines={1} style={{ flexShrink: 1 }}>{u.name || 'Unnamed'}</T>{u.user_role === 'admin' ? <View style={{ marginLeft: 6, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, backgroundColor: 'rgba(121,209,255,0.16)' }}><T w="bold" s={9} c={C.primary}>ADMIN</T></View> : null}</Row>
                  <T s={10} c={C.onSurfaceVariant}>Joined {fmtD(u.joined_at)} - last active {u.last_active ? fmtD(u.last_active) : 'never'}</T>
                </View>
                <View style={{ alignItems: 'flex-end' }}><T w="bold" s={14}>{Number(u.meal_count).toLocaleString('en-US')}</T><T s={9} c={C.outline}>meals</T></View>
              </Row>
            ))}
          </>
        )}
      </ScrollView>

      <Sheet visible={!!confirm} onClose={() => setConfirm(null)} mode="center">
        {confirm ? (
          <>
            <Row><IconBox n="delete" size={38} s={20} r={19} c={C.error} bg="rgba(255,180,171,0.14)" /><T w="bold" s={17} style={{ marginLeft: 10, flex: 1 }}>{confirm.title}</T></Row>
            <T s={13} c={C.onSurfaceVariant} style={{ marginTop: 12, lineHeight: 19 }}>{confirm.body} This can't be undone.</T>
            <Row style={{ gap: 10, marginTop: 18 }}>
              <CTA tone="ghost" title="Cancel" icon={null} onPress={() => setConfirm(null)} style={{ flex: 1 }} />
              <Pressable onPress={async () => { const c = confirm; setConfirm(null); await c.run(); }} style={({ pressed }) => ({ flex: 1, height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,180,171,0.16)', borderWidth: 1, borderColor: C.error, opacity: pressed ? 0.8 : 1 })}>
                <T w="semibold" s={16} c={C.error}>Delete</T></Pressable>
            </Row>
          </>
        ) : null}
      </Sheet>
    </FullScreen>
  );
}
