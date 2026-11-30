// Cloudflare Pages Function: POST /api/ai
// Builds the prompt on the server (the browser only sends the task name and the CV text),
// so this endpoint can't be used as a general-purpose AI proxy.
// Needs: secret ANTHROPIC_API_KEY. Optional: variable MODEL, KV binding RATE (per-IP daily limit).

const PROMPTS={
 summary:d=>`Write the professional summary for a ${d.doc==='cv'?'CV':'resume'}.
Target role: ${d.role||'not given'}
Work history: ${d.exp||'not given'}
Education: ${d.edu||'not given'}
Skills: ${d.skills||'not given'}
Current draft (may be empty): ${d.summary||''}
Rules: 3 or 4 sentences, 55 to 90 words. Implied first person: no "I", no name. Specific and plain, no clichés such as "hardworking", "team player", "go-getter", "results-driven", "passionate". Never invent employers, numbers, qualifications or years that are not given above. British English. Reply with the summary text only.`,
 bullets:d=>`You are an expert CV writer. ${d.bullets.trim()?'Rewrite these achievement bullets':'Write 3 or 4 starter achievement bullets'} for the job "${d.title||'unspecified'}" at "${d.org||'unspecified'}".
${d.bullets.trim()?'Bullets:\n'+d.bullets:''}
Rules: each bullet starts with a strong ${d.current?'present':'past'}-tense action verb, is one line of at most 25 words, and shows impact or scope. Keep every fact given; never invent numbers or results. Where a figure would strengthen a bullet, insert a placeholder such as [X%] or [number] for the person to fill in. British English. No full stops at the end.
Reply with JSON only: {"bullets":["..."]}`,
 skills:d=>`Suggest 10 skills for a CV targeting the role "${d.role||'general professional'}".
Work history: ${d.exp||'not given'}
Already listed (exclude these): ${d.skills||'none'}
Mix technical skills and tools used in that field (including in Nigeria where relevant) with two or three specific soft skills. Each skill 1 to 4 words.
Reply with JSON only: {"skills":["..."]}`,
 match:d=>d.jd.trim()?`Act as an experienced Nigerian recruiter and an applicant-tracking system. Compare the CV with the job advert.
JOB ADVERT:
${d.jd}
CV:
${d.cv}
Reply with JSON only: {"score": integer 0-100 for how well the CV matches the advert, "matched": [up to 10 key requirements or keywords the CV already shows], "missing": [up to 10 important requirements or keywords that are missing or weak], "tips": [3 to 6 specific edits, one sentence each], "summary": "a 55-90 word professional summary tailored to this job, using only facts in the CV, no name, no 'I'"}`
 :`Act as an experienced Nigerian recruiter. Review this CV for a "${d.role||'general'}" role.
CV:
${d.cv}
Reply with JSON only: {"score": integer 0-100 for overall quality, "matched": [up to 6 strengths], "missing": [up to 6 gaps or weaknesses], "tips": [3 to 6 specific edits, one sentence each], "summary": "an improved 55-90 word professional summary using only facts in the CV, no name, no 'I'"}`
};

const LIMIT_PER_DAY = 40;
const MAX_FIELD = 9000;

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const task = body && body.task;
  if (!Object.prototype.hasOwnProperty.call(PROMPTS, task)) return json({ error: 'unknown_task' }, 400);

  // Keep every field a short string or boolean.
  const data = {};
  for (const [k, v] of Object.entries(body.data || {})) {
    data[k] = typeof v === 'boolean' ? v : String(v ?? '').slice(0, MAX_FIELD);
  }
  for (const k of ['doc', 'role', 'exp', 'edu', 'skills', 'summary', 'title', 'org', 'bullets', 'jd', 'cv']) if (!(k in data)) data[k] = '';

  // Simple per-IP daily limit. The IP is hashed and the counter expires after a day (data minimisation).
  if (env.RATE) {
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + new Date().toISOString().slice(0, 10))))]
      .map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
    const used = parseInt(await env.RATE.get(hash) || '0', 10);
    if (used >= LIMIT_PER_DAY) return json({ error: 'rate_limited' }, 429);
    await env.RATE.put(hash, String(used + 1), { expirationTtl: 86400 });
  }

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: env.MODEL || 'claude-haiku-5-5',
      max_tokens: 1200,
      messages: [{ role: 'user', content: PROMPTS[task](data) }],
    }),
  });
  if (r.status === 429) return json({ error: 'rate_limited' }, 429);
  if (!r.ok) return json({ error: 'ai_failed' }, 502);
  const out = await r.json();
  const text = (out.content || []).filter(c => c.type === 'text').map(c => c.text).join('').trim();
  return json({ text });
}

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});
