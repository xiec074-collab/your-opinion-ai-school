import { createClient } from 'npm:@supabase/supabase-js@2.112.3';

const origin = 'https://xiec074-collab.github.io';
const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type, apikey', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const integer = (n: unknown) => Number.isSafeInteger(n) && Number(n) >= 0;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  if (req.headers.get('origin') !== origin) return reply({ error: 'Origin not allowed' }, 403);
  if (Number(req.headers.get('content-length') || 0) > 2048) return reply({ error: 'Too large' }, 413);
  const publicKey = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default;
  if (!publicKey || req.headers.get('apikey') !== publicKey) return reply({ error: 'Invalid key' }, 401);
  let data: Record<string, unknown>;
  try { data = await req.json(); } catch { return reply({ error: 'Invalid JSON' }, 400); }
  if (typeof data.sessionId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.sessionId)
    || typeof data.displaySessionId !== 'string' || !/^\d{4}$/.test(data.displaySessionId)
    || !integer(data.browseSeconds) || Number(data.browseSeconds) > 86400
    || !Array.isArray(data.timeline) || data.timeline.length !== 9 || !data.timeline.every(v => ['S','N','O'].includes(v))
    || !integer(data.opinionChanges) || Number(data.opinionChanges) > 100000
    || !(data.fastestChange === null || integer(data.fastestChange))
    || !['S','N','O'].includes(String(data.finalDecision))) return reply({ error: 'Invalid receipt data' }, 400);
  const row = { session_id: data.sessionId, display_session_id: data.displaySessionId, browse_seconds: data.browseSeconds, timeline: data.timeline, opinion_changes: data.opinionChanges, fastest_change: data.fastestChange, final_decision: data.finalDecision };
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error } = await admin.from('print_jobs').insert(row);
  if (!error) return reply({ accepted: true, sessionId: data.sessionId });
  if (error.code === '23505') return reply({ accepted: true, sessionId: data.sessionId, duplicate: true });
  console.error('Receipt insert failed', error.code);
  return reply({ error: 'Could not save receipt' }, 503);
});
