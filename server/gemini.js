// The only file that knows the Gemini key. It is sent in a header and never logged or returned.

const HOST = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiError extends Error {
  constructor(reason, limit = '') {
    super(reason);
    this.limit = limit; // the name of Google's quota, when it says which one ran out
    this.reason = reason; // no_key | bad_key | no_model | quota | busy | slow | bad_reply | unreachable
  }
}

// Newest stable Flash first, then Flash-Lite, then previews. Skips variants made for audio or image output.
export function rankFlashModels(models) {
  return models
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, ''))
    .map((name) => {
      const match = name.match(/^gemini-(\d+(?:\.\d+)?)-flash(-lite)?(-preview[\w-]*|-exp[\w-]*|-\d{3})?$/);
      if (!match || Number(match[1]) < 1.5) return null; // 1.5 was the first Flash with image input
      if (/tts|image|audio|live/.test(name)) return null;
      const preview = /preview|exp/.test(match[3] || '');
      return { name, rank: Number(match[1]) - (match[2] ? 100 : 0) - (preview ? 1000 : 0) + (match[3] ? 0 : 0.001) };
    })
    .filter(Boolean)
    .sort((a, b) => b.rank - a.rank)
    .map((m) => m.name);
}

// The newest model first, then the best Flash-Lite, which is quicker and has room when the big one is full.
export function modelOrder(names, resting = () => false) {
  const lite = names.find((n) => n.includes('-lite'));
  const order = [...new Set([names[0], lite, ...names])].filter(Boolean);
  return [...order.filter((n) => !resting(n)), ...order.filter(resting)];
}

const limitName = (data) => {
  const ids = (data?.error?.details || []).flatMap((d) => d.violations || []).map((v) => String(v.quotaId || v.quotaMetric || ''));
  return [...new Set(ids)].filter((i) => /^[\w./-]{1,120}$/.test(i)).join(', ');
};

// Long thinking makes a customer wait and adds little to these short tasks.
// `careful` is for work that needs measuring.
export function lightThinking(model, careful = false) {
  const version = Number(model.match(/^gemini-(\d+(?:\.\d+)?)/)?.[1]);
  if (version >= 3) return { thinkingConfig: { thinkingLevel: careful ? 'medium' : 'low' } };
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingConfig: { thinkingBudget: careful ? 2048 : 512 } };
  return {};
}

export function createGemini({ apiKey, model, fetchImpl = fetch, log = console.warn, now = Date.now, patience = 5000 }) {
  const key = (apiKey || '').trim();
  const fixed = (model || '').trim().replace(/^models\//, '');
  let models = null;
  let health = null;
  let checking = null;
  const rests = new Map(); // task and model -> until when it is tried last

  async function call(path, body, timeout, cancel) {
    let res;
    try {
      res = await fetchImpl(`${HOST}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: cancel ? AbortSignal.any([AbortSignal.timeout(timeout), cancel]) : AbortSignal.timeout(timeout),
      });
    } catch (e) {
      throw new GeminiError(e?.name === 'TimeoutError' ? 'slow' : 'unreachable');
    }
    const data = await res.json().catch((e) => {
      if (e?.name === 'TimeoutError') throw new GeminiError('slow');
      return null;
    });
    if (res.ok && data) return data;
    const detail = JSON.stringify(data?.error?.details || '') + (data?.error?.message || '');
    if (res.status === 401 || res.status === 403 || (res.status === 400 && /API_KEY|api key/i.test(detail))) throw new GeminiError('bad_key');
    if (res.status === 404) throw new GeminiError('no_model');
    if (res.status === 429) throw new GeminiError('quota', limitName(data));
    if (res.status >= 500) throw new GeminiError('busy');
    log(`Gemini answered with status ${res.status}`);
    throw new GeminiError('bad_reply');
  }

  async function modelList() {
    if (fixed) return [fixed];
    if (!models) {
      const found = [];
      let page = '';
      do {
        const data = await call(`/models?pageSize=1000${page && `&pageToken=${encodeURIComponent(page)}`}`, null, 10_000);
        found.push(...(data.models || []));
        page = data.nextPageToken || '';
      } while (page && found.length < 5000);
      const ranked = rankFlashModels(found);
      if (!ranked.length) throw new GeminiError('no_model');
      models = ranked;
    }
    return models;
  }

  async function check() {
    if (!key) return { configured: false, working: false };
    try {
      if (fixed) await call(`/models/${encodeURIComponent(fixed)}`, null, 10_000);
      else {
        models = null;
        await modelList();
      }
      return { configured: true, working: true };
    } catch (e) {
      log(`Gemini key check failed: ${e.reason || 'error'}`);
      return { configured: true, working: false };
    }
  }

  // Asks models in order and returns the first good answer. The next model starts when one fails,
  // or alongside it after `patience`. The whole wait stays under `total`.
  async function firstAnswer(task, body, { tries, each, total, patience = Infinity, giveUp, careful }, read) {
    const names = modelOrder(await modelList(), (n) => rests.get(task + n) > now()).slice(0, tries);
    const end = now() + total;
    const cancel = new AbortController();
    const running = new Map(); // model -> when it started
    const rest = (name) => rests.set(task + name, now() + 5 * 60_000);
    let timer;
    try {
      return await new Promise((resolve, reject) => {
        let last;
        const next = () => {
          clearTimeout(timer);
          const name = end - now() < 5000 ? null : names.shift();
          if (!name) {
            if (!running.size) reject(last);
            return;
          }
          const started = now();
          running.set(name, started);
          if (patience < Infinity) timer = setTimeout(next, patience);
          const generationConfig = { ...body.generationConfig, ...lightThinking(name, careful) };
          call(`/models/${encodeURIComponent(name)}:generateContent`, { ...body, generationConfig }, Math.min(each, end - started), cancel.signal)
            .then(read)
            .then((answer) => {
              if (cancel.signal.aborted) return;
              running.delete(name);
              rests.delete(task + name);
              // Whoever is still thinking after a later model answered goes last for a while.
              for (const [other, since] of running) if (since < started) rest(other);
              resolve(answer);
            })
            .catch((e) => {
              if (cancel.signal.aborted) return;
              last = e;
              running.delete(name);
              if (['quota', 'busy', 'slow', 'no_model'].includes(e.reason)) rest(name);
              log(`Gemini ${task} with ${name}: ${e.reason || 'error'}${e.limit ? ` (${e.limit})` : ''} after ${Math.round((now() - started) / 1000)}s`);
              if (giveUp.includes(e.reason)) reject(e);
              else next();
            });
        };
        next();
      });
    } catch (e) {
      if (e.reason === 'bad_key') health = { value: { configured: true, working: false }, until: now() + 60_000 };
      throw e;
    } finally {
      clearTimeout(timer);
      cancel.abort();
    }
  }

  return {
    async health() {
      if (health && now() < health.until) return health.value;
      checking ??= check().then((value) => {
        health = { value, until: now() + (value.working || !value.configured ? 10 : 1) * 60_000 };
        checking = null;
        return value;
      });
      return checking;
    },

    // Runs a Google search and returns the reply with Google's own list of sources.
    // Plain text on purpose: JSON mode and the search tool do not work together on every model.
    // With `url`, Google opens that one page instead of searching.
    async askSearch({ system, text, url }) {
      if (!key) throw new GeminiError('no_key');
      const body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text }] }], tools: [url ? { urlContext: {} } : { googleSearch: {} }] };
      // Which models may search depends on the key's plan, and a refusal is instant, so more of them are tried.
      return firstAnswer(url ? 'page' : 'search', body, { tries: 8, each: 35_000, total: 80_000, giveUp: ['bad_key', 'unreachable'] }, (data) => {
        const { content, groundingMetadata: g = {}, urlContextMetadata: u = {} } = data.candidates?.[0] || {};
        return {
          opened: (u.urlMetadata || []).some((m) => m.urlRetrievalStatus === 'URL_RETRIEVAL_STATUS_SUCCESS'),
          parts: (content?.parts || []).map((p) => (p.thought ? '' : p.text || '')),
          sources: (g.groundingChunks || []).map((c) => ({ uri: c.web?.uri, title: c.web?.title || '' })),
          supports: (g.groundingSupports || []).map((s) => ({ part: s.segment?.partIndex || 0, from: s.segment?.startIndex || 0, to: s.segment?.endIndex || 0, sources: s.groundingChunkIndices || [] })),
          suggestions: g.searchEntryPoint?.renderedContent || '',
        };
      });
    },

    // Returns parsed JSON that follows the schema's shape. Callers still validate the content.
    async askJson({ system, parts, schema, careful = false }) {
      if (!key) throw new GeminiError('no_key');
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
      };
      return firstAnswer(careful ? 'careful' : 'json', body, { tries: 7, each: 30_000, total: 50_000, patience: careful ? patience * 3 : patience, careful, giveUp: ['bad_key', 'unreachable', 'bad_reply'] }, (data) => {
        const text = (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
        try {
          return JSON.parse(text);
        } catch {
          throw new GeminiError('bad_reply');
        }
      });
    },
  };
}
