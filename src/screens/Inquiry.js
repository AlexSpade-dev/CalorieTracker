import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Field } from '../components/Field';
import FullScreen from '../components/FullScreen';
import { C, CTA, Icon, IconBox, Pill, Row, T } from '../components/kit';
import { supabase } from '../lib/supabase';

const TOPICS = ['Account', 'Meal logging', 'Analytics', 'Recipes', 'Other'];
const border = 'rgba(62,72,79,0.45)';
const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

// Users ask a question; an admin answers it from the Admin dashboard and the answer shows up here.
export default function Inquiry({ visible, onClose, user }) {
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const signedIn = !!(user && user.id);

  const load = async () => {
    if (!signedIn) return;
    setLoading(true);
    const { data, error } = await supabase.from('inquiries').select('id,subject,message,status,reply,replied_at,created_at')
      .eq('user_id', user.id).order('created_at', { ascending: false });
    if (error) setMsg({ ok: false, text: /relation|schema cache|does not exist/i.test(error.message) ? 'Questions are not set up yet. Run support-admin.sql in Supabase first.' : error.message });
    else setList(data || []);
    setLoading(false);
  };
  useEffect(() => { if (visible) { setMsg(null); load(); } }, [visible]);

  const ok = subject.trim().length >= 3 && message.trim().length >= 5;
  const send = async () => {
    if (!ok || sending || !signedIn) return;
    setSending(true); setMsg(null);
    const { error } = await supabase.from('inquiries').insert({ user_id: user.id, subject: subject.trim(), message: message.trim() });
    setSending(false);
    if (error) { setMsg({ ok: false, text: `Could not send your question. ${error.message}` }); return; }
    setSubject(''); setMessage('');
    setMsg({ ok: true, text: 'Question sent. Our team will reply here.' });
    load();
  };

  const answered = list.filter((i) => i.status === 'answered').length;
  return (
    <FullScreen visible={visible} onClose={onClose} title="Ask a Question" subtitle={signedIn ? `${list.length} sent - ${answered} answered` : 'Support inbox'} onRefresh={signedIn ? load : null}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!signedIn ? (
          <View style={{ padding: 18, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: border, alignItems: 'center' }}>
            <Icon n="lock" s={28} c={C.outline} />
            <T w="bold" s={15} style={{ marginTop: 10 }}>Sign in to ask a question</T>
            <T s={12} c={C.onSurfaceVariant} style={{ marginTop: 4, textAlign: 'center' }}>Questions are linked to your account so we can reply to you. The demo account can't send them.</T>
          </View>
        ) : (
          <View style={{ padding: 16, borderRadius: 20, backgroundColor: C.surface, borderWidth: 1, borderColor: border }}>
            <Row><IconBox n="help" size={38} s={20} r={19} /><View style={{ marginLeft: 10 }}><T w="bold" s={16}>New question</T><T s={11} c={C.onSurfaceVariant}>We reply inside the app</T></View></Row>
            <T w="semibold" s={12} style={{ marginTop: 14, marginBottom: 8 }}>Topic</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {TOPICS.map((t) => { const on = subject === t; return (
                <Pressable key={t} onPress={() => setSubject(t)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginRight: 8, marginBottom: 8, borderColor: on ? C.primary : 'rgba(62,72,79,0.6)', backgroundColor: on ? 'rgba(121,209,255,0.14)' : 'transparent' }}>
                  <T w="semibold" s={12} c={on ? C.primary : C.onSurfaceVariant}>{t}</T></Pressable>); })}
            </Row>
            <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={120} placeholder="e.g. How do I change my calorie goal?" style={{ marginTop: 4, marginBottom: 10 }} />
            <Field label="Your question" multiline value={message} onChangeText={setMessage} maxLength={2000} placeholder="Describe what you need help with..." style={{ marginBottom: 12 }} />
            {msg ? <T s={12} c={msg.ok ? C.green : C.error} style={{ marginBottom: 10 }}>{msg.text}</T> : null}
            <CTA title={sending ? 'Sending...' : 'Send Question'} icon="send" disabled={!ok || sending} onPress={send} />
          </View>
        )}

        {signedIn && (
          <>
            <T w="bold" s={10} c={C.onSurfaceVariant} style={{ letterSpacing: 1.1, marginTop: 22, marginBottom: 10 }}>MY QUESTIONS</T>
            {loading && list.length === 0 ? <T s={12} c={C.onSurfaceVariant}>Loading...</T> : null}
            {!loading && list.length === 0 ? <T s={12} c={C.onSurfaceVariant}>You haven't asked anything yet.</T> : null}
            {list.map((q) => (
              <View key={q.id} style={{ padding: 14, borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: border, marginBottom: 10 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T w="bold" s={14} style={{ flex: 1, paddingRight: 8 }} numberOfLines={2}>{q.subject}</T>
                  <Pill tone={q.status === 'answered' ? 'primary' : 'muted'}><T w="bold" s={9} c={q.status === 'answered' ? C.primary : C.onSurfaceVariant}>{q.status === 'answered' ? 'ANSWERED' : 'WAITING'}</T></Pill>
                </Row>
                <T s={10} c={C.outline} style={{ marginTop: 2 }}>{fmtDate(q.created_at)}</T>
                <T s={13} c={C.onSurfaceVariant} style={{ marginTop: 8, lineHeight: 19 }}>{q.message}</T>
                {q.reply ? (
                  <View style={{ marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: 'rgba(121,209,255,0.08)', borderWidth: 1, borderColor: 'rgba(121,209,255,0.22)' }}>
                    <Row><Icon n="support_agent" s={16} c={C.primary} /><T w="bold" s={11} c={C.primary} style={{ marginLeft: 6 }}>Support reply{q.replied_at ? ` - ${fmtDate(q.replied_at)}` : ''}</T></Row>
                    <T s={13} style={{ marginTop: 6, lineHeight: 19 }}>{q.reply}</T>
                  </View>
                ) : null}
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </FullScreen>
  );
}
