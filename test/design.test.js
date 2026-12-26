import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const doc = fs.readFileSync('DESIGN.md', 'utf8').split('---')[1];
const css = fs.readFileSync('public/css/app.css', 'utf8');
const block = (name) => doc.match(new RegExp(`^${name}:\\n((?:  .*\\n)+)`, 'm'))[1];

test('the stylesheet and DESIGN.md use the same colours', () => {
  const full = (hex) => (hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex);
  const documented = new Set([...block('colors').matchAll(/"(#[0-9a-f]{6})"/g)].map((m) => m[1]));
  const used = new Set([...css.matchAll(/#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![\w-])/g)].map((m) => full(m[0])));
  assert.deepEqual([...used].sort(), [...documented].sort());
});

test('screen text sizes and corners come from DESIGN.md', () => {
  const sizes = new Set([...block('typography').matchAll(/fontSize: (\d+px)/g)].map((m) => m[1]));
  const corners = new Set([...block('rounded').matchAll(/: (\d+px)/g)].map((m) => m[1]));
  for (const [, v] of css.matchAll(/font-size: (\d+px)/g)) assert.ok(sizes.has(v), `font-size ${v}`);
  for (const [, v] of css.matchAll(/border-radius: (\d+px)/g)) assert.ok(corners.has(v), `border-radius ${v}`);
});
