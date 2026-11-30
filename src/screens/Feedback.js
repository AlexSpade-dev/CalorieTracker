import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Field } from '../components/Field';
import { C, CTA, Icon, IconBox, Row, Sheet, T } from '../components/kit';
import { supabase } from '../lib/supabase';

export const AREAS = ['Nutrition Logging', 'Recipe Sync', 'Analytics', 'General Bug', 'UI Design'];
export const RATING = ['', 'Poor', 'Fair', 'Good', 'Great', 'Radiant'];
const newRef = () => `FB-${Math.floor(10000 + Math.random() * 90000)}-CT`;

// "Share Your Feedback" form. Saved to the `feedback` table in Supabase.
// Signed-in users can choose to send it anonymously (no user id is stored).
// From the login screen there is no user, so it is always anonymous.
export default function FeedbackSheet({ visible, onClose }) {
  const [stars, setStars] = useState(5);
  const [areas, setAreas] = useState(['Analytics']);
  const [text, setText] = useState('');
  const [anon, setAnon] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [done, setDone] = useState(null); // { ref, anon } once saved
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // find out whether the user is signed in each time the form opens
  useEffect(() => {
    if (!visible) return;
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!(data && data.session && data.session.user))).catch(() => setSignedIn(false));
  }, [visible]);

  const close = () => {
    if (busy) return;
    if (done) { setText(''); setStars(5); setAreas(['Analytics']); setAnon(false); }
    setDone(null); setErr('');
    onClose();
  };
  const toggle = (a) => setAreas((x) => (x.includes(a) ? x.filter((i) => i !== a) : [...x, a]));

  const submit = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const { data } = await supabase.auth.getSession();
      const uid = (data && data.session && data.session.user && data.session.user.id) || null;
      const ref = newRef();
      const { error } = await supabase.from('feedback').insert({
        user_id: anon ? null : uid, ref, rating: stars, areas, message: text.trim(),
      });
      if (error) throw error;
      setDone({ ref, anon: anon || !uid });
    } catch (e) {
      const m = e && e.message ? e.message : 'Please try again.';
      setErr(/relation|schema cache|does not exist/i.test(m) ? 'Feedback is not set up yet. Run support-admin.sql in Supabase first.' : `Could not send feedback. ${m}`);
    }
    setBusy(false);
  };

  return (
    <Sheet visible={visible} onClose={close}>
      {done ? (
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <IconBox n="check_circle" size={56} s={30} r={28} bg="rgba(85,214,164,0.14)" c={C.green} />
          <T w="bold" s={20} style={{ marginTop: 12 }}>Feedback Submitted!</T>
          <T s={13} c={C.onSurfaceVariant} style={{ textAlign: 'center', marginTop: 6, lineHeight: 19 }}>
            Thank you for your feedback! {done.anon ? 'It was sent anonymously' : 'It was saved'} and helps us improve CalorieTracker+.
          </T>
          <Row style={{ marginTop: 14, padding: 10, borderRadius: 12, backgroundColor: C.bg, alignSelf: 'stretch', justifyContent: 'space-between' }}><T s={12} c={C.outline}>Confirmation Ref</T><T w="bold" s={12} c={C.primary}>#{done.ref}</T></Row>
          <CTA title="Done" icon={null} onPress={close} style={{ alignSelf: 'stretch', marginTop: 16 }} />
        </View>
      ) : (
        <ScrollView style={{ maxHeight: 560 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <Row style={{ justifyContent: 'space-between' }}>
            <Row>
              <IconBox n="rate_review" size={40} s={20} style={{ borderWidth: 1, borderColor: 'rgba(121,209,255,0.25)' }} />
              <View style={{ marginLeft: 12 }}><T w="bold" s={18}>Share Your Feedback</T><T s={11} c={C.primary}>CalorieTracker+ Precision Health</T></View>
            </Row>
            <Pressable onPress={close} hitSlop={10}><Icon n="close" s={20} c={C.outline} /></Pressable>
          </Row>
          <View style={{ height: 1, backgroundColor: 'rgba(62,72,79,0.5)', marginVertical: 14 }} />
          <Row style={{ justifyContent: 'space-between' }}><T w="semibold" s={13}>Master your tracking experience</T><T w="bold" s={11} c={C.primary}>{stars} / 5 • {RATING[stars]}</T></Row>
          <Row style={{ marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: C.bg, justifyContent: 'space-between' }}>
            <Row>{[1, 2, 3, 4, 5].map((i) => <Pressable key={i} onPress={() => setStars(i)} hitSlop={4}><Icon n="star" s={30} c={i <= stars ? C.primary : 'rgba(136,146,154,0.4)'} style={{ marginRight: 6 }} /></Pressable>)}</Row>
            <T s={11} c={C.outline}>Tap to rate</T>
          </Row>
          <Row style={{ justifyContent: 'space-between', marginTop: 16 }}><T w="semibold" s={13}>What area are you reviewing?</T><T s={10} c={C.primary}>Select one or more</T></Row>
          <Row style={{ flexWrap: 'wrap', marginTop: 10 }}>
            {AREAS.map((a) => { const on = areas.includes(a); return (
              <Pressable key={a} onPress={() => toggle(a)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginRight: 8, marginBottom: 8, borderColor: on ? C.primary : 'rgba(62,72,79,0.6)', backgroundColor: on ? 'rgba(121,209,255,0.14)' : 'transparent' }}>
                <T w="semibold" s={12} c={on ? C.primary : C.onSurfaceVariant}>{a}</T>
              </Pressable>); })}
          </Row>
          <T w="semibold" s={13} style={{ marginTop: 8, marginBottom: 8 }}>Your Comments & Suggestions</T>
          <Field multiline value={text} onChangeText={setText} maxLength={2000} placeholder="Tell us what worked and what didn't..." style={{ marginBottom: 14 }} />

          {signedIn ? (
            <Pressable onPress={() => setAnon(!anon)} style={{ flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: C.bg, marginBottom: 14 }}>
              <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: anon ? C.primaryContainer : 'rgba(62,72,79,0.6)', backgroundColor: anon ? C.primaryContainer : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {anon ? <Icon n="check" s={14} c={C.onPrimaryContainer} /> : null}
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <T w="semibold" s={13}>Send anonymously</T>
                <T s={11} c={C.onSurfaceVariant} style={{ marginTop: 1 }}>{anon ? 'Your name will not be attached to this feedback.' : 'Your name is shared with the team so they can follow up.'}</T>
              </View>
            </Pressable>
          ) : (
            <T s={11} c={C.outline} style={{ marginBottom: 14 }}>You are not signed in, so this feedback is sent without your name.</T>
          )}

          {err ? <T s={12} c={C.error} style={{ marginBottom: 10 }}>{err}</T> : null}
          <Row style={{ gap: 12 }}>
            <CTA tone="ghost" title="Cancel" icon={null} disabled={busy} onPress={close} style={{ flex: 1 }} />
            <CTA title={busy ? 'Sending...' : 'Submit Feedback'} icon="send" disabled={busy} onPress={submit} style={{ flex: 1.5 }} />
          </Row>
        </ScrollView>
      )}
    </Sheet>
  );
}