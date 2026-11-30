// Supabase Edge Function: parse-meal
// Turns "2 eggs and a slice of toast" into foods with estimated calories and macros.
// The AI key lives ONLY here (as a secret), never in the app.
//
// Setup (Supabase dashboard):
//   1. Edge Functions -> Deploy a new function -> name it exactly:  parse-meal  -> paste this file -> Deploy
//   2. Edge Functions -> Secrets -> add  ANTHROPIC_API_KEY  (from console.anthropic.com)
//   3. Keep "Verify JWT" turned ON for this function.

const MODEL = 'claude-haiku-5-5';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SYSTEM = `You estimate nutrition for a food diary. The user describes what they ate.
Split it into separate foods. If no portion is given, assume a typical single serving.
Reply with ONLY valid JSON, no other text, in exactly this shape:
{"items":[{"name":"Scrambled egg","quantity":"2 large","kcal":156,"protein_g":12.6,"carbs_g":1.2,"fats_g":10.6}]}
All numbers are for the whole quantity eaten (not per 100 g). kcal is a whole number.
If the text is not about food, reply {"items":[]}.`;

// With "Verify JWT" on, the platform has already checked the signature. Here we only make sure the caller
// is a signed-in user and not just someone holding the public anon key.
function callerIsSignedIn(req: Request): boolean {
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64));
    return payload.role === 'authenticated' && !!payload.sub;
  } catch (_e) {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  if (!callerIsSignedIn(req)) return json({ error: 'Please sign in' }, 401);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'ANTHROPIC_API_KEY is not set' }, 500);

  let text = '';
  try {
    const body = await req.json();
    text = String(body?.text ?? '').trim().slice(0, 500);
  } catch (_e) {
    return json({ error: 'Invalid request' }, 400);
  }
  if (text.length < 2) return json({ error: 'Tell me what you ate' }, 400);

  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 800, system: SYSTEM, messages: [{ role: 'user', content: text }] }),
    });
    if (!r.ok) return json({ error: `AI service error (${r.status})` }, 502);
    const data = await r.json();
    const raw: string = data?.content?.[0]?.text ?? '';
    const start = raw.indexOf('{'), end = raw.lastIndexOf('}');
    if (start < 0 || end < start) return json({ items: [] });
    const parsed = JSON.parse(raw.slice(start, end + 1));
    return json({ items: Array.isArray(parsed.items) ? parsed.items.slice(0, 12) : [] });
  } catch (_e) {
    return json({ error: 'Could not read the AI answer' }, 502);
  }
});
