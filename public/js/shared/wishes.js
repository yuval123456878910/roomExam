// What the customer asked for: how many of a kind and where. Pure code shared by browser and server.
import { CATEGORIES, WALLS, clean } from './domain.js';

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
