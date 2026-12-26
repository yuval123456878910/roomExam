// The only file that knows the Gemini key. It is sent in a header and never logged or returned.

const HOST = 'https://generativelanguage.googleapis.com/v1beta';

export class GeminiError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason; // no_key | bad_key | no_model | busy | slow | bad_reply | unreachable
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

// Long thinking makes a customer wait and adds little to these short tasks.
export function lightThinking(model) {
  const version = Number(model.match(/^gemini-(\d+(?:\.\d+)?)/)?.[1]);
  if (version >= 3) return { thinkingConfig: { thinkingLevel: 'low' } };
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingConfig: { thinkingBudget: 512 } };
  return {};
}

export function createGemini({ apiKey, model, fetchImpl = fetch, log = console.warn, now = Date.now }) {
  const key = (apiKey || '').trim();
  const fixed = (model || '').trim().replace(/^models\//, '');
  let models = null;
  let health = null;
  let checking = null;

  async function call(path, body, timeout) {
    let res;
    try {
      res = await fetchImpl(`${HOST}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeout),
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
    if (res.status === 429 || res.status >= 500) throw new GeminiError('busy');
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

  // Tries models in order until one answers. The whole wait stays under the given limit.
  async function firstAnswer(names, body, { each, total, giveUp }, read) {
    const end = now() + total;
    let last;
    for (const name of names) {
      const started = now();
      if (end - started < 5000) break;
      try {
        const generationConfig = { ...body.generationConfig, ...lightThinking(name) };
        const data = await call(`/models/${encodeURIComponent(name)}:generateContent`, { ...body, generationConfig }, Math.min(each, end - started));
        return read(data);
      } catch (e) {
        last = e;
        log(`Gemini model ${name}: ${e.reason || 'error'} after ${Math.round((now() - started) / 1000)}s`);
        if (giveUp.includes(e.reason)) break;
      }
    }
    if (last.reason === 'bad_key') health = { value: { configured: true, working: false }, until: now() + 60_000 };
    throw last;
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
    async askSearch({ system, text }) {
      if (!key) throw new GeminiError('no_key');
      const body = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text }] }], tools: [{ googleSearch: {} }] };
      const names = await modelList();
      // Keys without billing may search only with the 2.5 models, so one of those is always tried.
      const tries = [...new Set([...names.slice(0, 2), names.find((n) => n.startsWith('gemini-2.5-flash'))].filter(Boolean))];
      return firstAnswer(tries, body, { each: 45_000, total: 80_000, giveUp: ['bad_key', 'unreachable'] }, (data) => {
        const { content, groundingMetadata: g = {} } = data.candidates?.[0] || {};
        return {
          parts: (content?.parts || []).map((p) => (p.thought ? '' : p.text || '')),
          sources: (g.groundingChunks || []).map((c) => ({ uri: c.web?.uri, title: c.web?.title || '' })),
          supports: (g.groundingSupports || []).map((s) => ({ part: s.segment?.partIndex || 0, from: s.segment?.startIndex || 0, to: s.segment?.endIndex || 0, sources: s.groundingChunkIndices || [] })),
          suggestions: g.searchEntryPoint?.renderedContent || '',
        };
      });
    },

    // Returns parsed JSON that follows the schema's shape. Callers still validate the content.
    async askJson({ system, parts, schema }) {
      if (!key) throw new GeminiError('no_key');
      const body = {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
      };
      return firstAnswer((await modelList()).slice(0, 3), body, { each: 25_000, total: 45_000, giveUp: ['bad_key', 'unreachable', 'bad_reply'] }, (data) => {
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
