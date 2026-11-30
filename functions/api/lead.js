// Cloudflare Pages Function: POST /api/lead
// Stores a download lead only when the person has ticked the consent box (NDPA 2023, consent as lawful basis).
// Needs: KV binding LEADS. Optional: secret LEADS_ADMIN_TOKEN to enable GET /api/lead (CSV export) and DELETE /api/lead?email=...
// No IP address, CV content or device data is stored.

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const STATUSES = ['Job seeker', 'Student or recent graduate', 'NYSC corps member', 'Employed, looking to move', 'Changing career'];

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return res({ error: 'bad_request' }, 400); }
  const email = clean(b.email, 160).toLowerCase();
  if (b.consent !== true) return res({ error: 'consent_required' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res({ error: 'bad_email' }, 400);
  const lead = {
    name: clean(b.name, 120),
    email,
    phone: clean(b.phone, 40),
    status: STATUSES.includes(b.status) ? b.status : '',
    targetRole: clean(b.targetRole, 120),
    consent: true,
    marketing: b.marketing === true,
    consentVersion: clean(b.consentVersion, 20),
    consentAt: new Date().toISOString(),
    source: 'cv-builder',
  };
  // One record per email; a repeat download refreshes the consent record.
  await env.LEADS.put('lead:' + email, JSON.stringify(lead));
  return res({ ok: true });
}

// Admin: export all leads as CSV.  curl -H "Authorization: Bearer $TOKEN" https://yoursite/api/lead
export async function onRequestGet({ request, env }) {
  if (!authorised(request, env)) return res({ error: 'unauthorised' }, 401);
  const rows = [];
  let cursor;
  do {
    const page = await env.LEADS.list({ prefix: 'lead:', cursor });
    for (const k of page.keys) { const v = await env.LEADS.get(k.name); if (v) rows.push(JSON.parse(v)); }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = ['Name,Email,Phone,Stage,Target role,Marketing consent,Consent version,Consent date',
    ...rows.map(l => [l.name, l.email, l.phone, l.status, l.targetRole, l.marketing ? 'Yes' : 'No', l.consentVersion, l.consentAt].map(q).join(','))].join('\n');
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store' } });
}

// Admin: erase one person on request.  curl -X DELETE -H "Authorization: Bearer $TOKEN" "https://yoursite/api/lead?email=a@b.com"
export async function onRequestDelete({ request, env }) {
  if (!authorised(request, env)) return res({ error: 'unauthorised' }, 401);
  const email = clean(new URL(request.url).searchParams.get('email'), 160).toLowerCase();
  if (!email) return res({ error: 'email_required' }, 400);
  await env.LEADS.delete('lead:' + email);
  return res({ ok: true });
}

const authorised = (request, env) => !!env.LEADS_ADMIN_TOKEN && request.headers.get('authorization') === 'Bearer ' + env.LEADS_ADMIN_TOKEN;
const res = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
