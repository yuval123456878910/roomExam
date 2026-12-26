import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalog, formatMoney, guessCategory, guessMapping, parsePrice, parseSize, parseStock, resolveColor } from '../public/js/shared/domain.js';
import { findProblems, layoutRoom, placeOne, rectOf, toUnits } from '../public/js/shared/layout.js';
import { TIERS, checkSet, cheapestSet, demoSet, fillWithRules, outline, prepare, shortlist, tierCap, totalOf } from '../public/js/shared/planner.js';
import { sampleSheet } from '../public/js/samples.js';
import { missingKeys } from '../public/js/i18n.js';

export const catalog = (lang = 'he') => {
  const [h, ...rows] = sampleSheet(lang);
  return buildCatalog(rows, guessMapping(h)).items;
};
export const room = (over = {}) => ({ type: 'living', length: 500, width: 400, height: 270, wallColor: '#e9e2d6', budget: 1500000, style: '', doors: [{ wall: 'right', offset: 290, width: 90 }], windows: [], must: { categories: [], ids: [] }, ...over });

test('both languages have the same strings', () => assert.deepEqual(missingKeys(), []));

test('cells are parsed strictly and nothing is invented', () => {
  assert.equal(parsePrice('₪1,290.50').value, 129050);
  assert.equal(parsePrice('1290 ש"ח').value, 129000);
  for (const bad of ['', null, 'abc', '-5', '0', '1,29', '12-15']) assert.ok(parsePrice(bad).error, String(bad));
  assert.deepEqual(parseSize('220x95x85').value, { w: 220, d: 95, h: 85 });
  assert.deepEqual(parseSize('220 × 95 × 85.5 ס"מ').value, { w: 220, d: 95, h: 85.5 });
  for (const bad of ['', '220x95', '220x95x', 'big', '0x5x5', '2200x950x850']) assert.ok(parseSize(bad).error, bad);
  assert.equal(parseStock(0).value, 0);
  for (const bad of ['', 'yes', '-1', '2.5']) assert.ok(parseStock(bad).error, bad);
});

test('sample has 30 valid products in both languages, with every colour and category known', () => {
  for (const lang of ['he', 'en']) {
    const items = catalog(lang);
    assert.equal(items.length, 30);
    assert.equal(new Set(items.map((i) => i.id)).size, 30);
    for (const i of items) assert.ok(i.category && resolveColor(i.color).known, `${i.name} ${i.color}`);
    // names alone lead to the same category in most cases
    const right = items.filter((i) => guessCategory(i.name) === i.category).length;
    assert.ok(right >= 28, `${lang}: ${right}`);
  }
});

test('bad rows are listed with reasons and the real row number', () => {
  const rows = [['ok', '', 100, '10x10x10', '', '', 1], ['', '', '', '', '', '', ''], ['x', '', '', '10x10', '', '', 'many'], ['', '', 5, '1x1x1', '', '', 1]];
  const { items, invalid } = buildCatalog(rows, { name: 0, photo: 1, price: 2, size: 3, color: 4, style: 5, stock: 6 }, 2);
  assert.equal(items.length, 1);
  assert.deepEqual(invalid, [{ line: 4, name: 'x', reasons: ['price_missing', 'size_invalid', 'stock_invalid'] }, { line: 5, name: '', reasons: ['name_missing'] }]);
});

function verify(ctx, lines, cap, r) {
  assert.deepEqual(checkSet(lines, ctx, cap), []);
  let sum = 0;
  for (const l of lines) {
    const item = ctx.byId.get(l.id);
    assert.ok(item.stock >= l.qty && item.stock > 0);
    for (let n = 0; n < l.qty; n++) sum += item.price;
  }
  assert.equal(sum, totalOf(lines, ctx.byId));
  assert.ok(sum <= cap);
  const { placements, unplaced } = layoutRoom(r, toUnits(lines.map((l) => ({ item: ctx.byId.get(l.id), qty: l.qty }))));
  assert.equal(unplaced.length, 0);
  assert.equal(findProblems(r, placements).size, 0);
  for (const p of placements) {
    const b = rectOf(p);
    assert.ok(b.x0 >= -r.length / 2 - 1 && b.x1 <= r.length / 2 + 1 && b.z0 >= -r.width / 2 - 1 && b.z1 <= r.width / 2 + 1);
  }
}

test('demo sets hold every rule across random rooms, budgets and stock', () => {
  let seed = 7;
  const rnd = (a, b) => {
    seed = (seed * 16807) % 2147483647;
    return a + (seed % (b - a + 1));
  };
  let built = 0;
  for (let n = 0; n < 60; n++) {
    const items = catalog().map((i) => ({ ...i, stock: rnd(0, 3) ? i.stock : 0 }));
    const r = room({ type: ['living', 'bedroom', 'dining', 'office'][n % 4], length: rnd(200, 800), width: rnd(200, 700), budget: rnd(1000, 25000) * 100, doors: n % 3 ? [{ wall: ['back', 'left', 'front', 'right'][n % 4], offset: rnd(0, 100), width: 90 }] : [] });
    const ctx = prepare(r, items);
    const plan = outline(ctx);
    if (plan.problem === 'budget') assert.ok(plan.cheapest.total > tierCap('premium', r.budget) );
    for (const tier of plan.open) {
      verify(ctx, demoSet(ctx, tier, plan.cheapest).lines, tierCap(tier, r.budget), r);
      built += 1;
    }
  }
  assert.ok(built > 60, `built ${built}`);
});

test('default room gives three different sets that rise in price', () => {
  for (const type of ['living', 'bedroom', 'dining', 'office']) {
    const r = room({ type });
    const ctx = prepare(r, catalog());
    const sets = fillWithRules(ctx, TIERS, cheapestSet(ctx));
    const totals = TIERS.map((t) => totalOf(sets[t].lines, ctx.byId));
    assert.ok(totals[0] <= totals[1] && totals[1] <= totals[2], `${type} ${totals}`);
    assert.ok(totals[0] < totals[2], `${type} ${totals}`);
    assert.equal(new Set(TIERS.map((t) => JSON.stringify(sets[t].lines.map((l) => [l.id, l.qty]).sort()))).size, 3, `${type} sets differ`);
  }
});

test('very low budget reports the cheapest possible set', () => {
  const ctx = prepare(room({ budget: 50000 }), catalog());
  const plan = outline(ctx);
  assert.equal(plan.problem, 'budget');
  assert.equal(plan.cheapest.total, 189000 + 34000); // 2-seat sofa and side table
});

test('very small room reports lack of space', () => {
  const plan = outline(prepare(room({ length: 130, width: 130, doors: [] }), catalog()));
  assert.ok(['space', 'missing'].includes(plan.problem));
});

test('an exact-budget set is allowed and one agora less is not', () => {
  const total = cheapestSet(prepare(room(), catalog())).total;
  assert.deepEqual(outline(prepare(room({ budget: total }), catalog())).open, ['premium']);
  assert.equal(outline(prepare(room({ budget: total - 1 }), catalog())).problem, 'budget');
});

test('must-haves are included, and skipped with a report when out of stock', () => {
  const items = catalog();
  const lamp = items.find((i) => i.category === 'lamp');
  const gone = items.find((i) => i.stock === 0);
  const r = room({ must: { categories: ['shelf'], ids: [lamp.id, gone.id] } });
  const ctx = prepare(r, items);
  assert.deepEqual(ctx.missingMust, [gone.id]);
  const { lines } = demoSet(ctx, 'premium');
  assert.ok(lines.some((l) => l.id === lamp.id));
  assert.ok(lines.some((l) => ctx.byId.get(l.id).category === 'shelf'));
  assert.ok(!lines.some((l) => l.id === gone.id));
});

test('checkSet rejects what an AI could get wrong', () => {
  const ctx = prepare(room(), catalog());
  const id = (c) => ctx.physical.find((i) => i.category === c).id;
  const cap = tierCap('premium', 1500000);
  const bad = (lines) => assert.ok(checkSet(lines, ctx, cap).length, JSON.stringify(lines));
  bad([]);
  bad(null);
  bad([{ id: 'NOPE', qty: 1 }]);
  bad([{ id: id('sofa'), qty: 1 }]);
  bad([{ id: id('sofa'), qty: 1 }, { id: id('table'), qty: 0 }]);
  bad([{ id: id('sofa'), qty: 1 }, { id: id('table'), qty: 1.5 }]);
  bad([{ id: id('sofa'), qty: 1 }, { id: id('table'), qty: '1' }]);
  bad([{ id: id('sofa'), qty: 99 }, { id: id('table'), qty: 1 }]);
  bad([{ id: id('sofa'), qty: 1 }, { id: id('table'), qty: 1 }, { id: id('table'), qty: 1 }]);
  assert.deepEqual(checkSet([{ id: id('sofa'), qty: 1 }, { id: id('table'), qty: 1 }], ctx, cap), []);
});

test('shortlist stays within its limit and keeps cheap items and must-haves', () => {
  const base = catalog();
  const items = Array.from({ length: 40 }, (_, k) => base.map((i) => ({ ...i, id: `${i.id}_${k}`, price: i.price + k * 100 }))).flat();
  const must = items.find((i) => i.category === 'rug').id;
  const list = shortlist(prepare(room({ must: { categories: [], ids: [must] } }), items));
  assert.ok(list.length <= 95 && list.some((i) => i.id === must));
  assert.ok(list.every((i) => i.stock > 0));
  assert.equal(cheapestSet(prepare(room(), list)).total, cheapestSet(prepare(room(), items)).total);
});

test('one more item is placed without collisions, or not at all', () => {
  const items = catalog();
  const r = room();
  const placed = [];
  for (const item of items) {
    const p = placeOne(r, { uid: item.id, item }, placed);
    if (p) placed.push(p);
  }
  assert.ok(placed.length > 5);
  assert.equal(findProblems(r, placed).size, 0);
});

test('money keeps agorot exact', () => assert.match(formatMoney(129005), /₪1,290\.05/));

test('a described library gets its shelf wall, a chair in the middle and nothing uninvited', () => {
  const [h, ...r] = sampleSheet('en');
  const catalog = buildCatalog(r, guessMapping(h)).items;
  const wishes = [
    { kind: 'table', qty: 2 }, { kind: 'shelf', qty: 1, fill: true }, { kind: 'chair', qty: 1, at: 'center', note: 'tiny, cushioned' }, { kind: 'shelf', qty: 2, at: 'table' },
  ];
  const lib = { type: 'office', length: 500, width: 400, height: 270, wallColor: '#fffacd', budget: 1500000, style: '', doors: [{ wall: 'front', offset: 10, width: 90 }], windows: [], wishes, must: { categories: [], ids: [] } };
  const ctx = prepare(lib, catalog);
  assert.deepEqual(ctx.need, { table: 2, shelf: 5, seat: 1 });
  assert.deepEqual(ctx.short, [{ kind: 'shelf', why: 'stock', have: 5 }]);
  assert.equal(prepare({ ...lib, budget: 20000000 }, catalog).short[0].why, 'stock', 'a big budget is never blamed');
  assert.equal(prepare({ ...lib, budget: 500000 }, catalog).short[0].why, 'budget');
  const loose = prepare({ ...lib, wishes: [{ kind: 'shelf', qty: 2 }, ...wishes] }, catalog);
  assert.equal(loose.room.wishes.find((w) => w.fill).qty, 4, 'loose shelves join the wall');
  assert.ok(checkSet([{ id: catalog.find((i) => i.category === 'sofa').id, qty: 1 }], ctx, 1500000).some((e) => /did not ask/.test(e)));
  for (const tier of TIERS) {
    const { lines } = demoSet(ctx, tier);
    assert.deepEqual(checkSet(lines, ctx, tierCap(tier, lib.budget)), [], tier);
    const { placements, unplaced } = layoutRoom(ctx.room, toUnits(lines.map((l) => ({ item: ctx.byId.get(l.id), qty: l.qty }))));
    assert.deepEqual(unplaced, []);
    assert.equal(findProblems(lib, placements).size, 0);
    assert.ok(placements.every((p) => p.item.category !== 'sofa'));
    const seat = placements.find((p) => ['chair', 'armchair'].includes(p.item.category));
    assert.ok(Math.hypot(seat.x, seat.z) < 60, 'the chair is in the middle');
    const rows = Object.values(Object.groupBy(placements.filter((p) => p.item.category === 'shelf'), (p) => p.rot)).map((l) => l.length);
    assert.ok(Math.max(...rows) >= 4, 'four bookcases share a wall');
  }
});

test('a wish for something the shop does not sell is reported, not invented', () => {
  const [h, ...r] = sampleSheet('en');
  const catalog = buildCatalog(r, guessMapping(h)).items.filter((i) => i.category !== 'shelf');
  const ctx = prepare({ type: 'office', length: 500, width: 400, height: 270, wallColor: '#ffffff', budget: 1500000, style: '', wishes: [{ kind: 'shelf', qty: 1, fill: true }, { kind: 'table', qty: 1 }], must: {} }, catalog);
  assert.deepEqual(ctx.short, [{ kind: 'shelf', why: 'none', have: 0 }]);
  assert.deepEqual(ctx.need, { table: 1 });
  assert.deepEqual(ctx.missingRoles, []);
});

test('a second coffee table stands beside the middle chair, not behind it', () => {
  const byName = (w) => catalog('en').find((i) => i.name.includes(w));
  const r = room({ doors: [], wishes: [{ kind: 'chair', qty: 1, fill: false, at: 'center' }, { kind: 'table', qty: 2, fill: false, at: null }] });
  const { placements, unplaced } = layoutRoom(r, toUnits([{ item: byName('Uri'), qty: 1 }, { item: byName('Erez'), qty: 2 }]));
  assert.deepEqual(unplaced, []);
  const chair = placements.find((p) => p.item.category === 'armchair');
  const [fx, fz] = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] }[chair.rot];
  for (const t of placements.filter((p) => p.item.category === 'table')) assert.ok((t.x - chair.x) * fx + (t.z - chair.z) * fz > -5);
});

test('unlimited supply fills the whole wall, and sold-out items can be used', () => {
  const items = catalog();
  const lib = room({ type: 'office', budget: 20000000, unlimited: true, wishes: [{ kind: 'table', qty: 2 }, { kind: 'shelf', qty: 1, fill: true }, { kind: 'chair', qty: 1, at: 'center' }, { kind: 'shelf', qty: 2, at: 'table' }] });
  for (const doors of [[], [{ wall: 'front', offset: 10, width: 90 }], [{ wall: 'back', offset: 200, width: 90 }, { wall: 'front', offset: 200, width: 90 }], [{ wall: 'left', offset: 0, width: 90 }], [{ wall: 'back', offset: 0, width: 90 }, { wall: 'right', offset: 300, width: 90 }]]) {
    const ctx = prepare({ ...lib, doors }, items);
    assert.deepEqual(ctx.short, []);
    assert.equal(outline(ctx).problem, null, JSON.stringify(doors));
  }
  const ctx = prepare({ ...lib, doors: [] }, items);
  assert.equal(ctx.room.wishes.find((w) => w.fill).qty, 6);
  const { placements } = layoutRoom(ctx.room, toUnits(cheapestSet(ctx).lines.map((l) => ({ item: ctx.byId.get(l.id), qty: l.qty }))));
  const walls = Object.values(Object.groupBy(placements.filter((p) => p.item.category === 'shelf'), (p) => `${p.rot} ${p.rot % 180 ? p.x : p.z}`));
  assert.ok(Math.max(...walls.map((w) => w.length)) >= 6, 'the whole row shares one wall');
  assert.ok(ctx.byId.has(items.find((i) => i.stock === 0).id));
  assert.equal(items.find((i) => i.name && i.category === 'shelf').stock, 5, 'the catalog itself is not changed');
  assert.ok(prepare({ ...lib, unlimited: false }, items).short.length);
});
