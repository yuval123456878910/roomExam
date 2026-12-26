import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { createGemini, GeminiError } from './gemini.js';
import { buildSets, describeShape, planRoom, readPage, searchOnline, suggestCategories, suggestRoomColors } from './ai.js';
import { BadInput, readCategory, readImages, readLink, readProduct, readItems, readNames, readPieces, readRoom, readStyles, readText } from './validate.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const lib = (p) => path.join(root, 'node_modules', p);

export function createApp({ env = process.env, gemini } = {}) {
  const app = express();
  const live = env.NODE_ENV === 'production';
  const onRender = Boolean(env.RENDER);
  const ai = gemini || createGemini({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL });

  app.disable('x-powered-by');
  app.set('trust proxy', onRender ? 1 : false);

  // The import map is the page's only inline script, so it is allowed by its hash.
  const page = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  const inline = page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  const hash = crypto.createHash('sha256').update(inline).digest('base64');
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", `'sha256-${hash}'`],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'no-referrer' },
      strictTransportSecurity: live,
    }),
  );

  /* ---------- API ---------- */

  const api = express.Router();
  // Render sits behind Cloudflare, which always overwrites cf-connecting-ip.
  const clientKey = (req) => ipKeyGenerator((onRender && req.get('cf-connecting-ip')) || req.ip || 'unknown');
  const limit = (windowMinutes, max, extra = {}) =>
    rateLimit({ windowMs: windowMinutes * 60_000, limit: max, standardHeaders: 'draft-8', legacyHeaders: false, keyGenerator: clientKey, handler: (_req, res) => res.status(429).json({ error: 'too_many' }), ...extra });

  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(limit(1, 120));
  // A JSON body cannot be sent cross-site without a preflight, which this server never grants.
  api.use((req, res, next) => (req.method === 'POST' && !req.is('application/json') ? res.status(415).json({ error: 'bad_request' }) : next()));

  api.get('/health', async (_req, res) => {
    const { configured, working } = await ai.health();
    res.json({ configured, working });
  });
  api.post('/sets', limit(10, 40), express.json({ limit: '2mb' }), async (req, res) => {
    const room = readRoom(req.body?.room);
    const items = readItems(req.body?.items, 150);
    const images = readImages(req.body?.images, new Set(items.map((i) => i.id)), 12);
    res.json(await buildSets({ gemini: ai, room, items, images }));
  });
  api.post('/categories', limit(10, 120), express.json({ limit: '3mb' }), async (req, res) => {
    const items = readNames(req.body?.items, 20);
    const images = readImages(req.body?.images, new Set(items.map((i) => i.id)), 20);
    res.json({ categories: await suggestCategories({ gemini: ai, items, images }) });
  });
  api.post('/colors', limit(10, 30), express.json({ limit: '20kb' }), async (req, res) => {
    const room = readRoom(req.body?.room);
    res.json({ colors: await suggestRoomColors({ gemini: ai, room, pieces: readPieces(req.body?.pieces), wish: readText(req.body?.wish, 'wish') }) });
  });
  api.post('/plan', limit(10, 20), express.json({ limit: '20kb' }), async (req, res) => {
    const description = readText(req.body?.description, 'description', 600);
    if (!description) throw new BadInput('description');
    res.json({ plan: await planRoom({ gemini: ai, description, styles: readStyles(req.body?.styles), roomOnly: req.body?.roomOnly === true }) });
  });
  // Google charges for searches, so there is also one daily limit for the whole site.
  api.post('/online', limit(10, 15), limit(24 * 60, 200, { keyGenerator: () => 'site' }), express.json({ limit: '20kb' }), async (req, res) => {
    const room = readRoom(req.body?.room);
    const link = readLink(req.body?.link);
    if (link) return res.json(await readPage({ gemini: ai, link, category: readCategory(req.body?.category), fixed: req.body?.fixed === true }));
    res.json(await searchOnline({ gemini: ai, room, category: readCategory(req.body?.category), query: readText(req.body?.query, 'query'), pieces: readPieces(req.body?.pieces) }));
  });

  api.post('/shape', limit(10, 30), express.json({ limit: '200kb' }), async (req, res) => {
    const [photo] = readImages(req.body?.images, new Set(['photo']), 1);
    res.json(await describeShape({ gemini: ai, item: readProduct(req.body?.item), photo }));
  });

  api.use((_req, res) => res.status(404).json({ error: 'not_found' }));
  api.use((err, _req, res, _next) => {
    if (err instanceof BadInput) return res.status(400).json({ error: 'bad_input', field: err.message });
    if (err instanceof GeminiError) return res.status(502).json({ error: 'ai_unavailable', reason: err.reason });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'too_large' });
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'bad_request' });
    console.error('Unexpected error:', err.name, err.stack?.split('\n')[1]?.trim());
    res.status(500).json({ error: 'server' });
  });
  app.use('/api', api);

  /* ---------- pages and libraries ---------- */

  const pinned = { maxAge: live ? '1h' : 0, index: false };
  app.use('/vendor/three', express.static(lib('three/build'), pinned));
  app.use('/vendor/three-addons', express.static(lib('three/examples/jsm'), pinned));
  app.use('/vendor/xlsx', express.static(lib('@e965/xlsx/dist'), pinned));
  app.use('/vendor/font', express.static(lib('@fontsource/ibm-plex-sans-hebrew/files'), pinned));
  app.use(express.static(pub, { maxAge: 0 }));
  app.use((_req, res) => res.status(404).type('text').send('Not found'));
  return app;
}
