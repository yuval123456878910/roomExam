import test from 'node:test';
import assert from 'node:assert/strict';
import { readShape, solveShape } from '../public/js/shared/shape.js';
import { asLink } from '../public/js/shared/online.js';

const chair = { category: 'armchair', w: 80, d: 75, h: 90 };
const part = (over) => ({ form: 'box', x: 0, y: 0, z: 0, w: 10, h: 10, d: 10, color: '#aa8866', material: 'wood', ...over });
const good = [
  part({ x: -42, z: -42, w: 6, h: 25, d: 6, mirror: 'xz' }),
  part({ form: 'cushion', y: 25, w: 90, h: 20, d: 90, material: 'fabric' }),
  part({ form: 'cushion', y: 45, z: -38, w: 90, h: 50, d: 16, tilt: 8 }),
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
  const floating = part({ form: 'ball', y: 97, z: 45, w: 3, h: 3, d: 3 });
  assert.equal(readShape({ parts: [...good, floating, { form: 'dragon' }, null, part({ color: 'url(x)' }), part({ w: 'big' })] }, chair).parts.length, 3);
  for (const bad of [null, {}, { parts: 'x' }, { parts: [good[1]] }, { parts: [part({}), part({ x: 5 })] }, { parts: [good[1], part({ y: 80, count: 9, step: 0.1 })] }]) assert.equal(readShape(bad, chair), null);
  const many = readShape({ parts: Array.from({ length: 30 }, () => part({ x: 20, z: 20, count: 999, mirror: 'xz' })) }, chair);
  assert.equal(many, null, 'too many pieces');
});

test('a chair drawn back to front is turned round, other furniture is left alone', () => {
  const back = [good[0], good[1], { ...good[2], z: 38, tilt: -8 }];
  const turned = readShape({ parts: back }, chair).parts.at(-1);
  assert.deepEqual([turned.z, turned.tilt], [-38, 8]);
  assert.equal(readShape({ parts: back }, { ...chair, category: 'cabinet' }).parts.at(-1).z, 38);
});

test('only public https product links are read', () => {
  assert.equal(asLink(' http://www.shop.co.il/p/1?a=b#top '), 'https://www.shop.co.il/p/1?a=b');
  for (const bad of ['ספה כחולה', 'https://shop.co.il and more', 'https://localhost/x', 'https://10.0.0.1/', 'https://[::1]/', 'https://a:b@shop.com/', 'https://shop.com:8080/', 'javascript:alert(1)', 'https://db.internal/', 'ftp://shop.com']) assert.equal(asLink(bad), null, bad);
});
