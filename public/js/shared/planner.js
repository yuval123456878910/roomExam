// Budget, stock, essentials and the Demo mode picker. Pure code shared by browser and server.
// Nothing here trusts an AI reply: every set goes through checkSet().

import { CATEGORIES, harmony, hexToHsl, resolveColor, styleKey, styleMatch } from './domain.js';
import { maxQty } from './online.js';
import { extraUnits, readWishes, resolveWishes, wishRole } from './wishes.js';
import { canHost, fitsRoom, isTableLamp, layoutRoom, roleOf, toUnits } from './layout.js';

export const TIERS = ['value', 'balanced', 'premium'];
const TIER_SHARE = { value: 75, balanced: 90, premium: 100 };
export const tierCap = (tier, budget) => Math.floor((budget * TIER_SHARE[tier]) / 100);

const ESSENTIALS = {
  living: { sofa: 1, lowTable: 1 },
  bedroom: { bed: 1, cabinet: 1 },
  dining: { highTable: 1, chair: 2 },
  office: { highTable: 1, chair: 1 },
  other: { table: 1, seat: 1 }, // used when the AI has not said what the room needs
};
const EXTRAS = {
  living: ['rug', 'lamp', 'armchair', 'cabinet', 'shelf', 'lamp', 'armchair'],
  bedroom: ['rug', 'lamp', 'cabinet', 'lamp', 'armchair', 'shelf'],
  dining: ['chairs', 'rug', 'lamp', 'cabinet', 'shelf'],
  office: ['lamp', 'shelf', 'cabinet', 'rug', 'armchair'],
  other: ['shelf', 'lamp', 'rug', 'cabinet'],
};
// Rough share of the budget each role gets when the Demo rules pick a price level.
const SHARE = { sofa: 0.38, bed: 0.4, highTable: 0.3, lowTable: 0.12, chair: 0.09, cabinet: 0.18, shelf: 0.12, armchair: 0.18, lamp: 0.06, rug: 0.12 };

export const totalOf = (lines, byId) => lines.reduce((sum, l) => sum + byId.get(l.id).price * l.qty, 0);
const matches = (role, item) => (role === 'table' ? item.category === 'table' : role === 'seat' ? ['chair', 'armchair'].includes(item.category) : roleOf(item) === role);
const unitsFor = (role, lines, byId) => lines.reduce((n, l) => n + (matches(role, byId.get(l.id)) ? l.qty : 0), 0);

export function mergeLines(lines) {
  const out = new Map();
  for (const l of lines) {
    const prev = out.get(l.id);
    if (prev) prev.qty += l.qty;
    else out.set(l.id, { ...l });
  }
  return [...out.values()];
}

/* ---------- filtering and requirements ---------- */

export function prepare(room, catalog) {
  const excluded = { stock: [], size: [], budget: [], category: [] };
  const physical = []; // in stock and fits, whatever it costs
  for (const listed of catalog) {
    const item = room.unlimited ? { ...listed, stock: maxQty(listed, true) } : listed;
    if (!CATEGORIES.includes(item.category)) excluded.category.push(item.id);
    else if (item.stock < 1) excluded.stock.push(item.id);
    else if (!fitsRoom(item, room)) excluded.size.push(item.id);
    else {
      physical.push(item);
      if (item.price > room.budget) excluded.budget.push(item.id);
    }
  }
  const usable = physical.filter((i) => i.price <= room.budget);
  const byId = new Map(physical.map((i) => [i.id, i]));

  // When the customer said what they want, that is the set. Otherwise the usual pieces for the room type.
  const { wishes, short } = resolveWishes(readWishes(room.wishes), room, usable);
  const need = wishes.length ? {} : { ...ESSENTIALS[room.type] };
  for (const w of wishes) need[wishRole(w.kind)] = (need[wishRole(w.kind)] || 0) + w.qty;
  if (need.seat && need.armchair) need.seat += need.armchair; // an armchair counts as a seat too
  for (const c of room.must?.categories || []) {
    if (c === 'table') {
      if (!need.lowTable && !need.highTable) need.table = 1;
    } else if (!need[c]) need[c] = 1;
  }
  const wanted = room.must?.ids || [];
  const mustIds = wanted.filter((id) => byId.has(id));
  const missingMust = wanted.filter((id) => !byId.has(id));
  const missingRoles = Object.keys(need).filter((role) => physical.filter((i) => matches(role, i)).reduce((n, i) => n + i.stock, 0) < need[role]);
  const roles = [...Object.keys(need), 'lamp', 'rug'];
  const allowed = wishes.length ? (i) => wanted.includes(i.id) || roles.some((r) => matches(r, i)) : () => true;
  return { room: { ...room, wishes }, short, allowed, usable, physical, byId, excluded, need, mustIds, missingMust, missingRoles };
}

// Lays out a set together with the things that are only shown for illustration.
export const arrange = (ctx, lines, options) =>
  layoutRoom(ctx.room, [...toUnits(lines.map((l) => ({ item: ctx.byId.get(l.id), qty: l.qty }))), ...extraUnits(ctx.room)], options);
const canPlace = (ctx, lines) =>
  arrange(ctx, lines, { quick: true }).unplaced.length === 0;

/* ---------- the check every set must pass ---------- */

export function checkSet(lines, ctx, cap) {
  const errors = [];
  if (!Array.isArray(lines) || !lines.length) return ['the set is empty'];
  const known = [];
  for (const l of lines) {
    const item = ctx.byId.get(l.id);
    if (!item) errors.push(`product ${JSON.stringify(String(l.id).slice(0, 40))} is not in the list`);
    else if (!Number.isInteger(l.qty) || l.qty < 1) errors.push(`${l.id}: quantity must be a whole number of 1 or more`);
    else {
      if (l.qty > item.stock) errors.push(`${l.id}: quantity ${l.qty} is more than the ${item.stock} in stock`);
      if (!ctx.allowed(item)) errors.push(`${l.id}: the customer did not ask for this kind of furniture`);
      known.push(l);
    }
  }
  if (new Set(lines.map((l) => l.id)).size !== lines.length) errors.push('a product is listed more than once');
  if (errors.length) return errors;
  const total = totalOf(known, ctx.byId);
  if (total > cap) errors.push(`total ${total / 100} is over the limit of ${cap / 100}`);
  for (const [role, min] of Object.entries(ctx.need)) {
    const have = unitsFor(role, known, ctx.byId);
    if (have < min) errors.push(`needs at least ${min} of ${role}, has ${have}`);
  }
  for (const id of ctx.mustIds) if (!known.some((l) => l.id === id)) errors.push(`required product ${id} is missing`);
  const units = known.reduce((n, l) => n + l.qty, 0);
  if (units > 24) errors.push('more than 24 pieces');
  else if (!errors.length && !canPlace(ctx, known)) errors.push('the pieces do not all fit on the floor plan, use fewer or smaller pieces');
  return errors;
}

/* ---------- cheapest possible set ---------- */

const mustLines = (ctx) => ctx.mustIds.map((id) => ({ id, qty: 1 }));

function cheapestFill(role, count, lines, pool) {
  const out = [];
  for (const item of pool) {
    if (count <= 0) break;
    const used = lines.find((l) => l.id === item.id)?.qty || 0;
    const qty = Math.min(count, item.stock - used);
    if (qty > 0) {
      out.push({ id: item.id, qty });
      count -= qty;
    }
  }
  return count > 0 ? null : out;
}

// Lowest total that covers the essentials and must-haves and can stand in the room.
// Ignores the budget on purpose. Returns { lines, total } or null.
export function cheapestSet(ctx) {
  if (ctx.missingRoles.length) return null;
  const base = mustLines(ctx);
  const slots = [];
  for (const [role, min] of Object.entries(ctx.need)) {
    const count = min - unitsFor(role, base, ctx.byId);
    if (count <= 0) continue;
    const pool = ctx.physical.filter((i) => matches(role, i)).sort((a, b) => a.price - b.price || a.w * a.d - b.w * b.d);
    const options = [];
    for (let skip = 0; skip < pool.length; skip++) {
      const fill = cheapestFill(role, count, base, pool.slice(skip));
      if (fill) options.push({ fill, cost: totalOf(fill, ctx.byId) });
    }
    if (!options.length) return null;
    options.sort((a, b) => a.cost - b.cost);
    slots.push(options);
  }
  // Walk combinations from cheapest up until one can be placed.
  const start = slots.map(() => 0);
  const cost = (pick) => pick.reduce((sum, k, i) => sum + slots[i][k].cost, 0);
  const queue = [start];
  const seen = new Set([start.join()]);
  for (let tries = 0; queue.length && tries < 250; tries++) {
    queue.sort((a, b) => cost(a) - cost(b));
    const pick = queue.shift();
    const lines = mergeLines(base.concat(pick.flatMap((k, i) => slots[i][k].fill)));
    if (canPlace(ctx, lines)) return { lines, total: totalOf(lines, ctx.byId) };
    pick.forEach((k, i) => {
      if (k + 1 >= slots[i].length) return;
      const next = pick.map((v, n) => (n === i ? v + 1 : v));
      if (!seen.has(next.join())) {
        seen.add(next.join());
        queue.push(next);
      }
    });
  }
  return null;
}

/* ---------- Demo mode rules ---------- */

const colorOf = (item) => resolveColor(item.color).hex;

// Names say what the nine categories cannot: a desk is a poor dining table, a TV unit a poor wardrobe.
const HINTS = [
  { words: /desk|כתיבה|עבודה|משרדי|office/i, wrong: ['dining', 'living', 'bedroom'] },
  { words: /dining|אוכל/i, wrong: ['office', 'living', 'bedroom'] },
  { words: /\btv\b|טלוויזיה/i, wrong: ['bedroom', 'dining', 'office'] },
  { words: /nightstand|לילה/i, wrong: ['living', 'dining', 'office'] },
  { words: /wardrobe|ארון/i, wrong: ['living', 'dining', 'office'] },
];
const misfit = (item, type) => (HINTS.some((h) => h.words.test(item.name) && h.wrong.includes(type)) ? 3 : 0);

function taste(item, ctx, style, chosen) {
  const wall = harmony(colorOf(item), ctx.room.wallColor);
  const mates = chosen.length ? chosen.reduce((s, c) => s + harmony(colorOf(item), colorOf(c)), 0) / chosen.length : wall;
  return styleMatch(item.style, style) * 1.2 + wall * 0.5 + mates * 0.7;
}

// Every reason is a true statement about the item. Each kind is used as little as possible in one set.
const iso = (text) => `\u2068${text}\u2069`; // keeps Hebrew names in order inside English text and the reverse

function reasonsFor(ctx, lines) {
  const items = lines.map((l) => ctx.byId.get(l.id));
  const main = items.find((i) => ctx.need[roleOf(i)]) || items[0];
  const quiet = (i) => hexToHsl(colorOf(i)).s < 0.35;
  const used = {};
  return items.map((item) => {
    if (ctx.mustIds.includes(item.id)) return { he: 'סומן כפריט חובה', en: 'Marked as a must-have' };
    const known = resolveColor(item.color).known;
    const twin = known && items.find((o) => o !== item && colorOf(o) === colorOf(item));
    const peers = ctx.physical.filter((i) => roleOf(i) === roleOf(item));
    const options = [];
    const say = (kind, he, en) => options.push({ kind, he, en });
    if (ctx.room.style && item.style && styleKey(item.style) === styleKey(ctx.room.style)) say('asked', `בסגנון שביקשתם: ${iso(item.style)}`, `The style you asked for: ${iso(item.style)}`);
    if (twin) say('twin', `אותו גוון כמו ${iso(twin.name)} (${iso(item.color)})`, `Same colour as ${iso(twin.name)} (${iso(item.color)})`);
    if (known && !quiet(item) && items.filter((i) => !quiet(i)).length === 1) say('accent', `הצבע החזק היחיד בסט: ${iso(item.color)}`, `The one strong colour in the set: ${iso(item.color)}`);
    if (item !== main && item.style && styleKey(item.style) === styleKey(main.style)) say('style', `${iso(item.style)}, כמו ${iso(main.name)}`, `${iso(item.style)}, like ${iso(main.name)}`);
    if (known && harmony(colorOf(item), ctx.room.wallColor) >= 0.75) say('wall', `הגוון (${iso(item.color)}) מסתדר עם צבע הקיר`, `The colour (${iso(item.color)}) works with the wall`);
    if (peers.length > 1 && peers.every((i) => i.price >= item.price)) say('price', 'הזול מסוגו בקטלוג שנכנס לחדר הזה', 'The lowest-priced of its kind that fits this room');
    if (peers.length > 1 && peers.every((i) => i.w * i.d >= item.w * item.d)) say('small', `הקטן מסוגו בקטלוג, ${item.w} ס״מ רוחב`, `The smallest of its kind in the catalog, ${item.w} cm wide`);
    if (!options.length) say('fits', `נכנס לחדר ברוחב ${item.w} ס״מ`, `Fits the room at ${item.w} cm wide`);
    const pick = options.reduce((best, o) => ((used[o.kind] || 0) < (used[best.kind] || 0) ? o : best));
    used[pick.kind] = (used[pick.kind] || 0) + 1;
    return { he: pick.he, en: pick.en };
  });
}

// How each set leans on price: the share it aims for and how it feels about cheaper or dearer items.
const LEAN = {
  value: { aim: 0.8, below: 0.3, above: 1.3 },
  balanced: { aim: 1, below: 0.8, above: 0.8 },
  premium: { aim: 1.35, below: 1.5, above: 0.4 },
};

const signature = (lines) => lines.map((l) => `${l.id}x${l.qty}`).sort().join();

// others: the lines of sets already built, so the customer sees three different ones.
export function demoSet(ctx, tier, cheapest = cheapestSet(ctx), others = []) {
  const lean = LEAN[tier];
  const cap = tierCap(tier, ctx.room.budget);
  if (!cheapest || cheapest.total > cap) return null;
  const { byId, need, room } = ctx;
  const pool = ctx.physical.filter((i) => i.price <= cap);
  const mainRole = Object.keys(need)[0];
  // Several chairs with no place of their own belong at a table you can sit at.
  const setsTable = room.wishes.some((w) => w.kind === 'chair' && w.qty > 1 && !w.at);
  const used = (id) => others.filter((set) => set.some((l) => l.id === id)).length;
  const seen = new Set(others.map(signature));

  const styles = room.style ? [room.style] : [...new Set(pool.filter((i) => matches(mainRole, i)).map((i) => i.style))].slice(0, 6);
  let best = null;

  for (const style of styles.length ? styles : ['']) {
    const lines = mustLines(ctx);
    const total = () => totalOf(lines, byId);
    const chosen = () => lines.map((l) => byId.get(l.id));
    const rank = (role) => {
      const target = cap * (SHARE[role] || 0.12) * lean.aim;
      const mates = chosen();
      return pool
        .filter((i) => matches(role, i))
        .map((i) => {
          const room_ = i.w * i.d / (room.length * room.width);
          const off = (i.price - target) / target;
          const priceGap = Math.min(1.5, Math.abs(off)) * (off < 0 ? lean.below : lean.above);
          return { item: i, score: taste(i, ctx, style, mates) - priceGap - Math.max(0, room_ - 0.18) * 6 - used(i.id) * (role === mainRole ? 0.6 : 0.3) - misfit(i, room.type) - (role === 'table' && setsTable && roleOf(i) === 'lowTable' ? 2 : 0) };
        })
        .sort((a, b) => b.score - a.score || a.item.price - b.item.price);
    };
    const minCost = (role, count) => totalOf(cheapestFill(role, count, lines, pool.filter((i) => matches(role, i)).sort((a, b) => a.price - b.price)) || [], byId);

    let ok = true;
    const roles = Object.keys(need);
    roles.forEach((role, n) => {
      if (!ok) return;
      const count = need[role] - unitsFor(role, lines, byId);
      if (count <= 0) return;
      const reserve = roles.slice(n + 1).reduce((s, r) => s + minCost(r, Math.max(0, need[r] - unitsFor(r, lines, byId))), 0);
      const pick = rank(role).find(({ item }) => {
        const used = lines.find((l) => l.id === item.id)?.qty || 0;
        if (item.stock - used < count || total() + item.price * count + reserve > cap) return false;
        return canPlace(ctx, mergeLines([...lines, { id: item.id, qty: count }]));
      });
      if (!pick) ok = false;
      else {
        const merged = mergeLines([...lines, { id: pick.item.id, qty: count }]);
        lines.splice(0, lines.length, ...merged);
      }
    });
    if (!ok) continue;

    for (const extra of room.wishes.length ? ['lamp', 'rug'] : EXTRAS[room.type]) {
      if (extra === 'chairs') {
        const table = chosen().find((i) => roleOf(i) === 'highTable');
        const line = lines.find((l) => byId.get(l.id).category === 'chair');
        const seats = table.w >= 150 ? 6 : table.w >= 100 ? 4 : 2;
        while (line.qty < Math.min(seats, byId.get(line.id).stock)) {
          const next = lines.map((l) => (l === line ? { ...l, qty: l.qty + 1 } : l));
          if (totalOf(next, byId) > cap || !canPlace(ctx, next)) break;
          line.qty += 1;
        }
        if (line.qty % 2 && line.qty > need.chair) line.qty -= 1;
        continue;
      }
      let tries = 0;
      for (const { item, score } of rank(extra)) {
        if (lines.some((l) => l.id === item.id) || score < 0) continue;
        if (isTableLamp(item) && !chosen().some(canHost)) continue; // nothing to stand it on
        if (item.category === 'cabinet' && item.h > 150 && room.type !== 'bedroom') continue; // a wardrobe
        if (total() + item.price > cap) continue;
        if (++tries > 4) break;
        const next = [...lines, { id: item.id, qty: 1 }];
        if (canPlace(ctx, next)) {
          lines.push({ id: item.id, qty: 1 });
          break;
        }
      }
    }
    const items = chosen();
    const score = items.reduce((s, i) => s + taste(i, ctx, style, items.filter((x) => x !== i)), 0) / items.length + Math.min(items.length, 7) * 0.05 - used(items.find((i) => matches(mainRole, i))?.id) * 0.5 - (seen.has(signature(lines)) ? 5 : 0);
    if (!best || score > best.score) best = { score, lines, style };
  }

  const lines = best ? best.lines : cheapest.lines;
  if (checkSet(lines, ctx, cap).length) return { lines: withReasons(cheapest.lines, ctx), source: 'rules' };
  return { lines: withReasons(lines, ctx), source: 'rules' };
}

function withReasons(lines, ctx) {
  const reasons = reasonsFor(ctx, lines);
  return lines.map((l, n) => ({ id: l.id, qty: l.qty, reason: reasons[n] }));
}

// Fills every tier in `open` that `sets` does not have yet.
export function fillWithRules(ctx, open, cheapest, sets = {}) {
  for (const tier of open) {
    if (sets[tier]) continue;
    sets[tier] = demoSet(ctx, tier, cheapest, Object.values(sets).map((s) => s.lines));
  }
  // Keep the tabs in price order. A cheaper set always fits a lower limit, so no cap can break.
  const order = TIERS.filter((t) => sets[t]);
  const sorted = order.map((t) => sets[t]).sort((a, b) => totalOf(a.lines, ctx.byId) - totalOf(b.lines, ctx.byId));
  order.forEach((t, n) => {
    sets[t] = sorted[n];
  });
  return sets;
}

/* ---------- the overall plan ---------- */

// Works out what is possible before any AI is involved.
// problem: null | 'missing' (catalog lacks an essential) | 'space' | 'budget'
export function outline(ctx) {
  if (ctx.missingRoles.length) return { problem: 'missing', cheapest: null, open: [] };
  const cheapest = cheapestSet(ctx);
  if (!cheapest) return { problem: 'space', cheapest: null, open: [] };
  const open = TIERS.filter((t) => cheapest.total <= tierCap(t, ctx.room.budget));
  return { problem: open.length ? null : 'budget', cheapest, open };
}

export function cheapestAsSet(ctx, cheapest) {
  return { lines: withReasons(cheapest.lines, ctx), source: 'cheapest' };
}

// At most `limit` items for the AI: the best matches per role, always with the cheapest and the must-haves.
export function shortlist(ctx, limit = 90) {
  const roles = new Map();
  for (const item of ctx.usable) {
    if (!ctx.allowed(item)) continue;
    const r = roleOf(item);
    if (!roles.has(r)) roles.set(r, []);
    roles.get(r).push(item);
  }
  const keep = new Set(ctx.mustIds.filter((id) => ctx.byId.get(id).price <= ctx.room.budget));
  const queues = [...roles.values()].map((list) => {
    const byPrice = [...list].sort((a, b) => a.price - b.price);
    byPrice.slice(0, 3).forEach((i) => keep.add(i.id));
    return [...list].map((i) => ({ i, s: taste(i, ctx, ctx.room.style, []) })).sort((a, b) => b.s - a.s).map((x) => x.i);
  });
  for (let n = 0; keep.size < limit && queues.some((q) => n < q.length); n++) for (const q of queues) if (q[n] && keep.size < limit) keep.add(q[n].id);
  return ctx.usable.filter((i) => keep.has(i.id));
}
