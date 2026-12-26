import test from 'node:test';
import assert from 'node:assert/strict';
import { cheapestSet, demoSet, outline, prepare, checkSet, tierCap } from '../public/js/shared/planner.js';
import { applyPlan, readPlan } from '../public/js/shared/describe.js';
import { buildCatalog, guessMapping, roomKind } from '../public/js/shared/domain.js';
import { readRoom } from '../server/validate.js';
import { planRoom } from '../server/ai.js';
import { sampleSheet } from '../public/js/samples.js';

const [head, ...rows] = sampleSheet('en');
const items = buildCatalog(rows, guessMapping(head)).items;
const room = { type: 'other', name: 'Kids room', length: 500, width: 400, height: 270, wallColor: '#ffffff', budget: 1500000, style: '', doors: [], windows: [], wishes: [], extras: [], must: { categories: [], ids: [] } };

test('any named room gets valid sets without the AI', () => {
  const ctx = prepare(room, items);
  assert.equal(outline(ctx).problem, null);
  for (const tier of ['value', 'balanced', 'premium']) assert.deepEqual(checkSet(demoSet(ctx, tier, cheapestSet(ctx)).lines, ctx, tierCap(tier, room.budget)), []);
});

test('the room name reaches the server, cleaned and limited', () => {
  assert.equal(roomKind(readRoom(room)), 'Kids room');
  assert.equal(roomKind({ type: 'living', name: 'Kids room' }), 'living');
  assert.equal(readRoom({ ...room, name: undefined }).name, '');
  assert.throws(() => readRoom({ ...room, name: { a: 1 } }));
});

test('a described room keeps its own name, and another type without a name is not used', () => {
  assert.deepEqual([readPlan({ type: 'other', name: 'Kitchen' }, []), readPlan({ type: 'other' }, []), readPlan({ type: 'office', name: 'x' }, [])].map((p) => [p.type, p.name]), [['other', 'Kitchen'], [null, ''], ['office', '']]);
  const now = { ...room, type: 'living', name: '' };
  assert.equal(applyPlan(readPlan({ type: 'other', name: 'Kitchen' }, []), now).room.name, 'Kitchen');
  assert.equal(applyPlan(readPlan({}, []), room).room.name, 'Kids room');
});

test('only a bare room name lets the AI choose the kinds', async () => {
  const asked = [];
  const gemini = { askJson: async (q) => (asked.push(q.system), { type: 'other', name: 'Kids room', wishes: [{ kind: 'bed', qty: 2 }] }) };
  const plan = await planRoom({ gemini, description: 'Kids room', styles: [], roomOnly: true });
  await planRoom({ gemini, description: 'Kids room with a bed', styles: [] });
  assert.equal(plan.wishes[0].qty, 2);
  const kitchen = await planRoom({ gemini: { askJson: async () => ({ wishes: [{ kind: 'cabinet', qty: 8, fill: true, at: 'left' }, { kind: 'table', qty: 1, at: 'center' }, { kind: 'chair', qty: 4, at: 'table' }] }) }, description: 'Kitchen', styles: [], roomOnly: true });
  assert.deepEqual(kitchen.wishes.map((w) => [w.qty, w.fill, w.at]), [[2, false, null], [1, false, null], [4, false, null]]);
  const ctx = prepare({ ...room, name: 'Kitchen', wishes: kitchen.wishes }, items);
  for (const tier of ['balanced', 'premium']) assert.ok(demoSet(ctx, tier).lines.some((l) => ctx.byId.get(l.id).category === 'table' && ctx.byId.get(l.id).h > 62), `${tier}: a table to sit at`);
  assert.ok(asked[0].includes('only the name of a room') && !asked[0].includes('Never add kinds'));
  assert.ok(!asked[1].includes('only the name of a room') && asked[1].includes('Never add kinds'));
});
