/* The free brain: a model running on this Mac through Ollama. Takes and gives the same shape of conversation as Claude,
   so the rest of Jarvis does not care which one is thinking. Nothing leaves the Mac. */
export const OLLAMA = process.env.JARVIS_OLLAMA || 'http://127.0.0.1:11434'; const KEEP = '4h';

/* Claude-style messages (tool_use and tool_result blocks) into Ollama's (tool_calls, and role "tool"). */
function convert(system, messages) {
  const out = [{ role: 'system', content: system }], names = new Map();
  for (const m of messages) {
    if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content }); continue; }
    if (m.raw) { for (const c of m.raw.tool_calls || []) if (c.id) names.set(c.id, c.function?.name); out.push(m.raw); continue; }
    if (m.role === 'assistant') {
      const text = m.content.filter(b => b.type === 'text').map(b => b.text).join('\n'), calls = m.content.filter(b => b.type === 'tool_use');
      for (const c of calls) names.set(c.id, c.name);
      out.push({ role: 'assistant', content: text, ...(calls.length ? { tool_calls: calls.map(c => ({ function: { name: c.name, arguments: c.input } })) } : {}) });
    } else for (const b of m.content) {
      if (b.type === 'tool_result') out.push({ role: 'tool', tool_name: names.get(b.tool_use_id) || '', content: typeof b.content === 'string' ? b.content : JSON.stringify(b.content) });
      else if (b.type === 'text') out.push({ role: 'user', content: b.text });
    }
  }
  return out;
}

const toolList = tools => tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
/* Has the model read the start of a request before anyone asks. It can only pick up from a point it saved, and it saves where a request ends,
   so what it is sent ends exactly there. Ollama is asked how it would write the request out (nothing is guessed), and that text is cut at a marker.
   After 30 quiet seconds Ollama also keeps the point on disk, which is what survives when the Mac runs short of memory. */
const MARK = 'zqjarvismark';
export async function readAhead({ model, system, tools, messages = [], keep = KEEP }) {
  const post = async (path, b) => { const r = await fetch(`${OLLAMA}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000), body: JSON.stringify({ model, stream: false, keep_alive: keep, options: { num_ctx: 16384, temperature: 0.2, num_predict: 1 }, ...b }) }); if (!r.ok) throw new Error(`local model: ${r.status}`); return r.json(); };
  const text = (await post('/api/chat', { think: false, messages: convert(system, [...messages, { role: 'user', content: MARK }]), tools: toolList(tools), _debug_render_only: true }))._debug_info?.rendered_template || '', at = text.lastIndexOf(MARK);
  if (at < 1) return false; // an Ollama that can't show it has just read the whole request instead, which helps a little too
  const j = await post('/api/generate', { prompt: text.slice(0, at), raw: true }); if (process.env.JARVIS_TIMING) console.error(`[ahead] ${j.prompt_eval_count} words, ${j.prompt_eval_cached_count || 0} already read, ${j.total_duration / 1e6 | 0}ms`); return true;
}

export async function localCreate({ model, system, tools, messages, think = false }) {
  const r = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(120000),
    body: JSON.stringify({ model, stream: false, think, keep_alive: KEEP, messages: convert(system, messages), options: { num_ctx: 16384, temperature: 0.2, num_predict: 1100 },
      tools: toolList(tools) })
  });
  if (!r.ok) throw new Error(`local model: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const j = await r.json(); if (process.env.JARVIS_TIMING) console.error(`[local] prompt ${j.prompt_eval_count} (${j.prompt_eval_cached_count || 0} already read) in ${j.prompt_eval_duration / 1e6 | 0}ms, wrote ${j.eval_count} in ${j.eval_duration / 1e6 | 0}ms, load ${j.load_duration / 1e6 | 0}ms`);
  const m = j.message || {}, calls = (m.tool_calls || []).filter(c => c.function?.name);
  const content = [...(m.content?.trim() ? [{ type: 'text', text: m.content.replace(/<think>[\s\S]*?<\/think>/g, '').trim() }] : []),
    ...calls.map((c, n) => ({ type: 'tool_use', id: `call_${Date.now()}_${n}`, name: c.function.name, input: typeof c.function.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : c.function.arguments || {} }))];
  for (const [n, c] of calls.entries()) content[content.length - calls.length + n].id = c.id || content[content.length - calls.length + n].id; // keep Ollama's own ids, so the conversation reads back exactly as written
  return { content, stop_reason: calls.length ? 'tool_use' : j.done_reason === 'length' ? 'max_tokens' : 'end_turn', raw: m };
}

/* Is Ollama up, with this model on disk? A yes holds for a minute. A no is asked again after a few seconds, because a busy Mac can be slow to answer. */
let seen = { at: 0, ok: false, model: '' };
export async function localReady(model) {
  if (Date.now() - seen.at < (seen.ok ? 6e4 : 3000) && seen.model === model) return seen.ok;
  const was = seen; let ok = false; try { const r = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(6000) }); ok = r.ok && (await r.json()).models?.some(m => m.name === model || m.model === model); } catch {}
  if (seen === was) seen = { at: Date.now(), ok, model }; return seen.ok && seen.model === model; // unless it arrived while we were asking
}
/* The download just finished: no waiting for the next check. */
export const localLanded = model => { seen = { at: Date.now(), ok: true, model }; };
export const localUp = model => { if (Date.now() - seen.at > (seen.ok ? 6e4 : 3000) || seen.model !== model) localReady(model); return seen.ok && seen.model === model; };
/* Loads the model ahead of time, so the first question after a quiet spell is not slow. */
export const warm = model => fetch(`${OLLAMA}/api/chat`, { method: 'POST', body: JSON.stringify({ model, messages: [], keep_alive: KEEP }) }).catch(() => {});
/* A single answer in a fixed JSON shape, for background jobs like drafting email replies. */
export async function localJSON({ model, system, user, schema }) {
  const r = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', signal: AbortSignal.timeout(180000), body: JSON.stringify({ model, stream: false, think: false, keep_alive: KEEP, format: schema, options: { num_ctx: 8192, temperature: 0.3, num_predict: 700 }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
  if (!r.ok) throw new Error(`local model: ${r.status}`); return JSON.parse((await r.json()).message?.content || '{}');
}
