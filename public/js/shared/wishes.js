// What the customer asked for: how many of a kind and where. Pure code shared by browser and server.
import { CATEGORIES, WALLS, clean, guessCategory } from './domain.js';

export const PLACES = ['center', 'table', ...WALLS];

// A wish is { kind, qty, fill, at, note }. fill means a whole wall of it.
export function readWishes(raw) {
  return (Array.isArray(raw) ? raw : []).filter((w) => CATEGORIES.includes(w?.kind)).slice(0, 10).map((w) => ({
    kind: w.kind,
    qty: Number.isInteger(w.qty) ? Math.min(8, Math.max(1, w.qty)) : 1,
    fill: w.fill === true && ['shelf', 'cabinet'].includes(w.kind),
    at: PLACES.includes(w.at) ? w.at : null,
    note: typeof w.note === 'string' ? clean(w.note, 60) : '',
  }));
}

// Things the customer asked for that the shop does not sell. They are shown for illustration, never priced.
// kind is 'decor' for small objects, or a kind of furniture for a special build such as a table with three legs.
export const MAX_EXTRAS = 5;
export function readExtras(raw) {
  const side = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= max ? Math.round(v * 10) / 10 : null);
  return (Array.isArray(raw) ? raw : []).slice(0, 12).map((x) => {
    const kind = CATEGORIES.includes(x?.kind) ? x.kind : 'decor';
    const max = kind === 'decor' ? 150 : 400;
    return {
      name: typeof x?.name === 'string' ? clean(x.name, 60) : '', kind, w: side(x?.w, max), d: side(x?.d, max), h: side(x?.h, max),
      qty: Number.isInteger(x?.qty) ? Math.min(6, Math.max(1, x.qty)) : 1,
      at: PLACES.includes(x?.at) ? x.at : null, look: typeof x?.look === 'string' ? clean(x.look, 300) : '',
    };
  }).filter((x) => x.name && x.w && x.d && x.h).slice(0, MAX_EXTRAS);
}
export const extraItems = (room) => (room.extras || []).map((x, n) => ({
  id: `X${n + 1}`, name: x.name, category: x.kind, w: x.w, d: x.d, h: x.h, at: x.at, look: x.look, price: 0, stock: null, photo: '', color: '', style: '', extra: true,
}));
export const extraUnits = (room) => extraItems(room).flatMap((item, n) => Array.from({ length: room.extras[n].qty }, (_, k) => ({ uid: `${item.id}-${k + 1}`, item })));

const NUMBERS = new Map(['one|אחד|אחת', 'two|שני|שתי|שניים|שתיים', 'three|שלושה|שלוש|שלושת', 'four|ארבעה|ארבע|ארבעת', 'five|חמישה|חמש', 'six|שישה|שש', 'seven|שבעה|שבע', 'eight|שמונה']
  .flatMap((words, n) => words.split('|').map((w) => [w, n + 1])));
// "3 leg table" and "2 seat sofa" count parts of one piece, and "4 metres" is a size.
const PART = /^(leg|seat|door|drawer|tier|shelf|shelves|level|piece|person|people|wall|cm|mm|m$|met|רגל|מושב|דלת|מגיר|מדפ|קומ|קיר|חלק|מטר|ס"מ|ס״מ|מ$)/i;

// The amounts written in the text, by kind. The AI sometimes loses one.
export function statedCounts(text) {
  const out = {};
  for (const part of String(text).toLowerCase().split(/[,.;\n]|\band\b|\bwith\b/)) {
    const words = part.trim().split(/\s+/);
    for (let n = 0; n < words.length - 1; n++) {
      const count = /^\d$/.test(words[n]) ? Number(words[n]) : NUMBERS.get(words[n]);
      if (!count || PART.test(words[n + 1].replace(/^-/, ''))) continue;
      for (let end = n + 2; end <= Math.min(words.length, n + 5); end++) {
        if (/^\d/.test(words[end - 1])) break;
        const kind = guessCategory(words[end - 1]);
        if (!kind) continue;
        out[kind] = (out[kind] || 0) + count;
        break;
      }
    }
  }
  return out;
}

export function correctCounts(wishes, extras, text) {
  const same = (kind) => (kind === 'armchair' || kind === 'chair' ? ['chair', 'armchair'] : [kind]);
  const out = wishes.map((w) => ({ ...w }));
  for (const [kind, count] of Object.entries(statedCounts(text))) {
    const mine = out.filter((w) => same(kind).includes(w.kind) && !w.fill);
    const have = [...mine, ...extras.filter((x) => same(kind).includes(x.kind))].reduce((n, w) => n + w.qty, 0);
    if (mine.length && have < count) mine[0].qty = Math.min(8, mine[0].qty + count - have);
  }
  return out;
}

// A small armchair is a fine answer to "a chair", but a dining chair is no answer to "an armchair".
export const wishMatches = (kind, item) => item.category === kind || (kind === 'chair' && item.category === 'armchair');
export const wishRole = (kind) => (kind === 'chair' ? 'seat' : kind);

// The longest stretch of wall without a door.
function longestRun(room) {
  return Math.max(...WALLS.map((wall) => {
    const length = wall === 'back' || wall === 'front' ? room.length : room.width;
    let from = 0;
    let best = 0;
    for (const d of (room.doors || []).filter((o) => o.wall === wall).sort((a, b) => a.offset - b.offset)) {
      best = Math.max(best, d.offset - from);
      from = d.offset + d.width;
    }
    return Math.max(best, length - from);
  }));
}

// Fits the wishes to what is in stock, on the wall and in the budget.
// Returns the wishes with real numbers and what had to be cut:
// short is [{ kind, why: 'none' | 'stock' | 'budget', have }], where have is how many are in stock.
export function resolveWishes(wishes, room, usable) {
  const short = new Map();
  const out = [];
  for (const kind of new Set(wishes.map((w) => w.kind))) {
    const pool = usable.filter((i) => wishMatches(kind, i)).sort((a, b) => a.price - b.price);
    const have = pool.reduce((n, i) => n + i.stock, 0);
    let left = have;
    const cut = (why) => short.has(kind) || short.set(kind, { kind, why, have });
    const mine = wishes.filter((w) => w.kind === kind);
    const wall = mine.find((w) => w.fill);
    // Shelves with no place of their own are part of the full wall, so they do not take stock from it.
    const others = mine.filter((w) => w !== wall && !(wall && (w.fill || !w.at)));
    if (!left) {
      cut('none');
      continue;
    }
    let row = 0;
    if (wall) {
      const width = Math.min(...pool.map((i) => i.w));
      const fits = Math.max(1, Math.floor(longestRun(room) / width));
      const pays = Math.max(1, Math.floor((room.budget * 0.4) / pool[0].price));
      // One piece is kept for each other place that was asked for.
      row = Math.max(1, Math.min(fits, pays, 12, left - others.length));
      left -= row;
      if (row < Math.min(fits, Math.floor(Math.min(room.length, room.width) / width), 12)) cut(pays < left + row - others.length ? 'budget' : 'stock');
      out.push({ ...wall, qty: row });
    }
    others.forEach((w, n) => {
      const qty = Math.min(w.qty, left - (others.length - n - 1));
      if (qty < w.qty) cut('stock');
      if (qty < 1) return;
      left -= qty;
      out.push({ ...w, qty });
    });
  }
  return { wishes: out, short: [...short.values()] };
}
