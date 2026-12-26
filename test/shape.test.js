import test from 'node:test';
import assert from 'node:assert/strict';
import { checkShape, readShape, solveShape } from '../public/js/shared/shape.js';
import { asLink } from '../public/js/shared/online.js';

const chair = { category: 'armchair', w: 80, d: 75, h: 90 };
const part = (over) => ({ form: 'box', x: 0, y: 0, z: 0, w: 10, h: 10, d: 10, color: '#aa8866', material: 'wood', ...over });
const good = [
  part({ x: -34, z: -31, w: 5, h: 22, d: 5, mirror: 'xz' }),
  part({ form: 'cushion', y: 22, w: 74, h: 20, d: 70, material: 'fabric' }),
  part({ form: 'cushion', y: 40, z: -28, w: 74, h: 48, d: 14, tilt: 8, material: 'fabric' }),
];
const extent = (shape, item) => {
  const { pieces, scale, shift } = solveShape(shape, item);
  return ['x', 'y', 'z'].map((k) => [Math.min(...pieces.map((p) => p.box[`${k}0`] * scale[k] + shift[k])), Math.max(...pieces.map((p) => p.box[`${k}1`] * scale[k] + shift[k]))].map((n) => Math.round(n * 10) / 10));
};

test('a described product is built at exactly its real size, standing on the floor', () => {
  const shape = readShape({ parts: good }, chair);
  assert.equal(solveShape(shape, chair).pieces.length, 6, 'one leg becomes four');
  assert.deepEqual(extent(shape, chair), [[-40, 40], [0, 90], [-37.5, 37.5]]);
});

test('parts that float or cannot be read are dropped, and hopeless descriptions are refused', () => {
  const floating = part({ form: 'ball', y: 86, z: 34, w: 3, h: 3, d: 3 });
  assert.equal(readShape({ parts: [...good, floating, { form: 'dragon' }, null, part({ color: 'url(x)' }), part({ w: 'big' })] }, chair).parts.length, 3);
  for (const bad of [null, {}, { parts: 'x' }, { parts: [good[1]] }, { parts: [part({}), part({ x: 5 })] }, { parts: [good[1], part({ y: 80, count: 9, step: 0.1 })] }]) assert.equal(readShape(bad, chair), null);
  const many = readShape({ parts: Array.from({ length: 30 }, () => part({ x: 20, z: 20, count: 999, step: 0.5, mirror: 'xz' })) }, chair);
  assert.equal(many, null, 'too many pieces');
});

test('a chair drawn back to front is turned round', () => {
  const back = [good[0], good[1], { ...good[2], z: 28 }];
  const turned = readShape({ parts: back }, chair).parts.at(-1);
  assert.deepEqual([turned.z, turned.turn], [-28, 180]);
});

test('only public https product links are read', () => {
  assert.equal(asLink(' http://www.shop.co.il/p/1?a=b#top '), 'https://www.shop.co.il/p/1?a=b');
  for (const bad of ['ספה כחולה', 'https://shop.co.il and more', 'https://localhost/x', 'https://10.0.0.1/', 'https://[::1]/', 'https://a:b@shop.com/', 'https://shop.com:8080/', 'javascript:alert(1)', 'https://db.internal/', 'ftp://shop.com']) assert.equal(asLink(bad), null, bad);
});

test('faults a person would notice are named, so the AI can fix them', () => {
  const why = (parts, item) => checkShape({ parts }, item).faults.join();
  assert.match(why([good[0], { ...good[1], h: 68 }], chair), /as high as the back/);
  assert.match(why([good[0], good[1], part({ y: 40, x: 32, w: 8, h: 50, d: 60, mirror: 'x' })], chair), /no back/);
  const unit = { category: 'shelf', w: 60, d: 35, h: 180 };
  const side = part({ x: 29, w: 2, h: 180, d: 35, mirror: 'x' });
  assert.match(why([side, part({ w: 60, h: 2, d: 35 })], unit), /shelf boards/);
  assert.ok(readShape({ parts: [side, part({ w: 60, h: 2, d: 35, count: 5, step: 44, along: 'y' })] }, unit));
  assert.ok(readShape({ parts: [side, part({ w: 60, h: 2, d: 35, count: 5, step: 44 })] }, unit), 'the direction is worked out when the AI leaves it out');
  const over = readShape({ parts: [side, part({ y: 178, w: 60, h: 2, d: 35, count: 9, step: -44, along: 'y' })] }, unit);
  assert.equal(over.parts[1].count, 5, 'copies below the floor are left out');
  assert.match(why([part({ y: 8, w: 180, h: 42, d: 40 }), part({ x: 80, z: 15, w: 4, h: 8, d: 4, mirror: 'xz' }), part({ x: 40, y: 10, z: 18, w: 78, h: 38, d: 2, mirror: 'x' })], { category: 'cabinet', w: 180, d: 40, h: 50 }), /hidden/);
});

test('splayed tripod legs meet under the shade', () => {
  const lamp = { category: 'lamp', w: 50, d: 50, h: 150 };
  const parts = [part({ form: 'cylinder', z: 24, w: 3, h: 115, d: 3, splay: 11, around: 3 }), part({ form: 'cylinder', y: 113, w: 40, h: 37, d: 40, material: 'light' })];
  const { pieces } = solveShape(readShape({ parts }, lamp), lamp);
  assert.equal(pieces.length, 4);
  // Half way up, a leg stands closer to the middle than its foot does.
  for (const leg of pieces.slice(0, 3)) assert.ok(Math.hypot(leg.x, leg.z) < 14);
});
