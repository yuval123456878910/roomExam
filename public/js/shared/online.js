// Products found online. Pure code shared by browser and server.
// Anything unreadable becomes null for the salesperson to fill in. Nothing is guessed.
import { CATEGORIES, clean, parsePrice } from './domain.js';

export const MAX_QTY = 24;
// How many of an item a set may hold. unlimited: the shop can order more than it has.
export const maxQty = (item, unlimited = false) => (item.online || item.extra || unlimited ? MAX_QTY : item.stock);

const side = (v) => {
  const n = typeof v === 'string' ? Number(v.replace(/\s*(cm|ס״מ|ס"מ)\s*$/i, '')) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 1 && n <= 1000 ? Math.round(n * 10) / 10 : null;
};

const isLink = (uri) => typeof uri === 'string' && uri.length < 3000 && /^https:\/\/[^\s"'<>]+$/.test(uri);

// A pasted product link, or null. Google's servers open it, never this app's.
export function asLink(text) {
  const word = String(text).trim();
  if (/\s/.test(word) || !/^https?:\/\//i.test(word)) return null;
  try {
    const url = new URL(word.replace(/^http:/i, 'https:'));
    url.hash = '';
    const named = /\.[a-z][a-z0-9-]+$/i.test(url.hostname) && !/\.(local|internal|localhost)$/i.test(url.hostname);
    return named && !url.username && !url.password && !url.port && isLink(url.href) ? url.href : null;
  } catch {
    return null;
  }
}
export const linkShop = (link) => new URL(link).hostname.replace(/^www\./, '');

const site = (v) => clean(v, 80).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');

// One product per line of the reply. Its link must come from the sources Google returned, never from the reply's text.
// sources: [{ uri, title }], cited(from, to) -> indexes of sources Google tied to that stretch of UTF-8 bytes.
// kindFromReply: a pasted link can be any kind of furniture, so the reply may name it.
export function readFound(text, sources, cited, category, kindFromReply = false) {
  const size = (s) => new TextEncoder().encode(s).length;
  const found = [];
  let at = 0;
  for (const line of text.split('\n')) {
    const from = at;
    at += size(line) + 1;
    let raw;
    try {
      raw = JSON.parse(line.trim().replace(/,$/, ''));
    } catch {
      continue;
    }
    const name = typeof raw?.name === 'string' ? clean(raw.name) : '';
    if (!name) continue;
    const shop = typeof raw.shop === 'string' ? site(raw.shop) : '';
    const options = cited(from, at - 1).map((i) => sources[i]).filter((s) => isLink(s?.uri));
    const same = (s) => shop && site(s.title) === shop;
    const source = options.find(same) || options[0] || sources.find((s) => isLink(s?.uri) && same(s));
    if (!source || found.some((f) => f.name === name && f.link === source.uri)) continue;
    const price = typeof raw.price === 'number' || typeof raw.price === 'string' ? parsePrice(raw.price).value ?? null : null;
    found.push({
      name, category: kindFromReply && CATEGORIES.includes(raw.kind) ? raw.kind : category, price, w: side(raw.width), d: side(raw.depth), h: side(raw.height),
      color: typeof raw.color === 'string' ? clean(raw.color, 40) : '', style: typeof raw.style === 'string' ? clean(raw.style, 40) : '',
      look: typeof raw.look === 'string' ? clean(raw.look, 500) : '',
      shop: clean(source.title, 60) || new URL(source.uri).hostname, link: source.uri,
    });
  }
  return found.slice(0, 8);
}
