import test from 'node:test';
import assert from 'node:assert/strict';
import { correctCounts, extraItems, readExtras, statedCounts } from '../public/js/shared/wishes.js';
import { arrange, cheapestSet, demoSet, outline, prepare } from '../public/js/shared/planner.js';
import { findProblems, restsOn } from '../public/js/shared/layout.js';
import { buildCatalog, guessMapping } from '../public/js/shared/domain.js';
import { sampleSheet } from '../public/js/samples.js';

const [head, ...rows] = sampleSheet('en');
const items = buildCatalog(rows, guessMapping(head)).items;
const words = 'create a wood room with dark brown with , ight yellow on walls, add tables and shelfs , a wall of libary and 4 tiny cushens chair in the middle in a circle, and shelfs near the table and a 3 leg table in the middle of the center, add a penic case, moniter on the table';

test('numbers in the text are counted, but not legs, seats or metres', () => {
  assert.deepEqual(statedCounts(words), { chair: 4 });
  assert.deepEqual(statedCounts('5 by 4 metres, a 3 seat sofa, two small tables and six chairs'), { table: 2, chair: 6 });
  assert.deepEqual(statedCounts('ארבעה כיסאות קטנים, שולחן עם 3 רגליים, 2 כונניות'), { chair: 4, shelf: 2 });
  assert.deepEqual(statedCounts(''), {});
});

test('a count the AI lost is put right, and one it got right is left alone', () => {
  const one = [{ kind: 'chair', qty: 1, fill: false, at: 'center' }, { kind: 'table', qty: 2, fill: false, at: null }];
  assert.deepEqual(correctCounts(one, [], words).map((w) => w.qty), [4, 2]);
  assert.deepEqual(correctCounts([{ ...one[0], qty: 3 }, { ...one[0], kind: 'armchair' }], [], words).map((w) => w.qty), [3, 1]);
  assert.equal(correctCounts([{ kind: 'table', qty: 1 }], [{ kind: 'table', qty: 1 }], '2 tables')[0].qty, 1);
});

const extras = readExtras([
  { name: '3-leg table', kind: 'table', qty: 1, w: 70, d: 70, h: 45, at: 'center', look: 'three legs' },
  { name: 'Monitor', kind: 'decor', qty: 1, w: 55, d: 20, h: 42, at: 'table' }, { name: 'Pencil case', kind: 'spaceship', qty: 99, w: 21, d: 8, h: 6, at: 'moon' },
  { name: '', w: 5, d: 5, h: 5 }, { name: 'No size' }, { name: 'Huge', w: 9000, d: 5, h: 5 }, null,
]);

test('illustrated pieces are limited to readable ones and never have a price', () => {
  assert.deepEqual(extras.map((x) => [x.name, x.kind, x.qty, x.at]), [['3-leg table', 'table', 1, 'center'], ['Monitor', 'decor', 1, 'table'], ['Pencil case', 'decor', 6, null]]);
  assert.ok(extraItems({ extras }).every((i) => i.price === 0 && i.extra));
});

test('four chairs stand in a circle round the middle table and face it, small things stand on a table', () => {
  const room = {
    type: 'office', length: 500, width: 400, height: 270, wallColor: '#fff3c4', budget: 20000000, style: '', windows: [], doors: [{ wall: 'front', offset: 10, width: 90 }], must: {},
    wishes: [{ kind: 'table', qty: 2 }, { kind: 'shelf', qty: 1, fill: true }, { kind: 'chair', qty: 4, at: 'center' }, { kind: 'shelf', qty: 1, at: 'table' }], extras: [extras[0], extras[1], { ...extras[2], qty: 1 }],
  };
  for (const unlimited of [false, true]) {
    const ctx = prepare({ ...room, unlimited }, items);
    assert.equal(outline(ctx).problem, null);
    for (const lines of [cheapestSet(ctx).lines, ...['value', 'balanced', 'premium'].map((t) => demoSet(ctx, t).lines)]) {
      const { placements, unplaced } = arrange(ctx, lines);
      assert.deepEqual(unplaced, []);
      assert.equal(findProblems(room, placements).size, 0);
      const middle = placements.find((p) => p.item.name === '3-leg table');
      assert.ok(Math.hypot(middle.x, middle.z) <= 60);
      const seats = placements.filter((p) => ['chair', 'armchair'].includes(p.item.category));
      assert.equal(seats.length, 4);
      assert.equal(new Set(seats.map((p) => p.rot)).size, 4, 'one on each side');
      for (const p of seats) {
        const [fx, fz] = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] }[p.rot];
        assert.ok((middle.x - p.x) * fx + (middle.z - p.z) * fz > 40, 'faces the table');
      }
      for (const name of ['Monitor', 'Pencil case']) assert.equal(restsOn(placements.find((p) => p.item.name === name), placements)?.item.category, 'table', name);
      const onMiddle = arrange({ ...ctx, room: { ...ctx.room, extras: ctx.room.extras.map((x) => ({ ...x, at: 'center' })) } }, lines);
      assert.deepEqual(onMiddle.unplaced, []);
      for (const name of ['Monitor', 'Pencil case']) assert.equal(restsOn(onMiddle.placements.find((p) => p.item.name === name), onMiddle.placements)?.item.name, '3-leg table');
    }
  }
});

test('seats without a table, and any number of them, still make a circle', () => {
  for (const qty of [2, 3, 5, 6]) {
    const ctx = prepare({ type: 'living', length: 600, width: 600, height: 270, wallColor: '#ffffff', budget: 20000000, style: '', windows: [], doors: [], must: {}, wishes: [{ kind: 'chair', qty, at: 'center' }] }, items);
    const { placements, unplaced } = arrange(ctx, cheapestSet(ctx).lines);
    assert.deepEqual(unplaced, []);
    const far = placements.map((p) => Math.hypot(p.x, p.z));
    assert.ok(Math.max(...far) - Math.min(...far) < 2, `${qty} seats at one distance`);
  }
});
