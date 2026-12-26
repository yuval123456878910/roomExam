// Turns the AI's description of a product into parts that can be built in 3D. Pure code shared by browser and server.
// The AI only describes. Everything here checks it, drops what cannot stand, and fits it to the product's real size.
import { isHex } from './colors.js';

export const FORMS = ['box', 'cushion', 'cylinder', 'ball', 'curve'];
export const MATERIALS = ['fabric', 'leather', 'wood', 'metal', 'glass', 'stone', 'plastic', 'light'];
export const MIRRORS = ['none', 'x', 'z', 'xz'];
export const AXES = ['x', 'y', 'z'];
const MAX_PARTS = 30;
const MAX_PIECES = 120;
const FACES_FRONT = ['sofa', 'armchair', 'chair', 'bed']; // the tall side is the back

const number = (v, min, max, fallback) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback);
const oneOf = (list, v, fallback) => (list.includes(v) ? v : fallback);

// Everything is in cm. x and z are measured from the middle of the product, y is the part's underside.
function readPart(raw, size) {
  const most = { w: size.w * 1.3, h: size.h * 1.3, d: size.d * 1.3 };
  const [w, h, d] = ['w', 'h', 'd'].map((k) => number(raw?.[k], 0.3, most[k], null));
  if (!FORMS.includes(raw?.form) || !isHex(raw.color) || w === null || h === null || d === null) return null;
  const part = {
    form: raw.form, w, h, d,
    x: number(raw.x, -size.w, size.w, 0), y: number(raw.y, 0, size.h, 0), z: number(raw.z, -size.d, size.d, 0),
    color: raw.color.toLowerCase(), material: oneOf(MATERIALS, raw.material, 'fabric'),
    mirror: oneOf(MIRRORS, raw.mirror, 'none'), around: Math.round(number(raw.around, 1, 8, 1)),
    count: Math.round(number(raw.count, 1, 16, 1)), step: number(raw.step, -200, 200, 0), along: oneOf(AXES, raw.along, 'x'),
    axis: oneOf(AXES, raw.axis, 'y'), taper: number(raw.taper, 0.2, 5, 1),
    tilt: number(raw.tilt, -45, 45, 0), splay: number(raw.splay, 0, 40, 0), turn: number(raw.turn, -180, 180, 0),
  };
  // Copies that would sit inside one another were meant for the thin side: boards go up, slats go sideways.
  const side = { x: w, y: h, z: d };
  if (part.count > 1 && Math.abs(part.step) < side[part.along] * 0.9) part.along = AXES.reduce((a, b) => (side[b] < side[a] ? b : a));
  // Copies that would run past the product are left out.
  const [low, high] = { x: [-size.w / 2, size.w / 2], y: [0, size.h], z: [-size.d / 2, size.d / 2] }[part.along];
  const inside = (n) => part[part.along] + part.step * n >= low - 1 && part[part.along] + part.step * n <= high + 1;
  while (part.count > 1 && (!part.step || !inside(part.count - 1))) part.count -= 1;
  return part;
}

const rad = (deg) => (deg * Math.PI) / 180;

// Half the space a turned part takes along x, y and z. The turns match three.js Euler order YXZ.
function reach({ w, h, d, rx, ry, rz }) {
  const [a, b, c, s, e, f] = [Math.cos(rx), Math.cos(ry), Math.cos(rz), Math.sin(rx), Math.sin(ry), Math.sin(rz)];
  const m = [
    [b * c + e * s * f, e * s * c - b * f, e * a],
    [a * f, a * c, -s],
    [b * s * f - e * c, e * f + b * s * c, b * a],
  ];
  return m.map((row) => (Math.abs(row[0]) * w + Math.abs(row[1]) * h + Math.abs(row[2]) * d) / 2);
}

// Repeats, mirrors and circles the parts. x, y, z become the middle of each piece.
function expand(parts) {
  const pieces = [];
  const add = (p, index, x, y, z, rx, ry) => {
    const piece = { index, form: p.form, color: p.color, material: p.material, axis: p.axis, taper: p.taper, w: p.w, h: p.h, d: p.d, x, y: y + p.h / 2, z, rx, ry, rz: 0 };
    if (p.splay) {
      // The foot stays where it is and the top moves in towards the middle.
      const inward = (p.h / 2) * Math.tan(rad(p.splay));
      const far = Math.hypot(x, z) || 1;
      Object.assign(piece, { h: p.h / Math.cos(rad(p.splay)), x: x - (x / far) * inward, z: z - (z / far) * inward, rx: -rad(p.splay), ry: Math.atan2(x, z) });
    }
    const [hx, hy, hz] = reach(piece);
    pieces.push({ ...piece, box: { x0: piece.x - hx, x1: piece.x + hx, y0: piece.y - hy, y1: piece.y + hy, z0: piece.z - hz, z1: piece.z + hz } });
  };
  for (const [index, p] of parts.entries()) {
    for (let n = 0; n < p.count; n++) {
      const at = { x: p.x, y: p.y, z: p.z };
      at[p.along] += p.step * n;
      if (p.around > 1) {
        for (let k = 0; k < p.around; k++) {
          const a = (2 * Math.PI * k) / p.around;
          add(p, index, at.x * Math.cos(a) + at.z * Math.sin(a), at.y, at.z * Math.cos(a) - at.x * Math.sin(a), rad(-p.tilt), rad(p.turn) + a);
        }
        continue;
      }
      for (const sx of p.mirror.includes('x') && Math.abs(at.x) > 0.5 ? [1, -1] : [1])
        for (const sz of p.mirror.includes('z') && Math.abs(at.z) > 0.5 ? [1, -1] : [1]) add(p, index, sx * at.x, at.y, sz * at.z, rad(-p.tilt * sz), rad(p.turn * sx * sz));
    }
  }
  return pieces;
}

const span = (pieces) => pieces.reduce((s, { box: b }) => ({
  x0: Math.min(s.x0, b.x0), x1: Math.max(s.x1, b.x1), y0: Math.min(s.y0, b.y0), y1: Math.max(s.y1, b.y1), z0: Math.min(s.z0, b.z0), z1: Math.max(s.z1, b.z1),
}), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity });

// The pieces that reach the floor through one another. Anything else would hang in the air.
function standing(pieces, size) {
  const gap = Math.max(1.5, Math.max(size.w, size.h, size.d) * 0.015);
  const floor = Math.min(...pieces.map((p) => p.box.y0));
  const kept = new Set(pieces.filter((p) => p.box.y0 <= floor + gap));
  const touch = (a, b) => AXES.every((k) => a[`${k}0`] <= b[`${k}1`] + gap && b[`${k}0`] <= a[`${k}1`] + gap);
  for (const p of kept) for (const o of pieces) if (!kept.has(o) && touch(p.box, o.box)) kept.add(o);
  return pieces.filter((p) => kept.has(p));
}

// Highest solid point above (x, z), both given as a share of the size from the middle, and from the floor as a share of the height.
function heightAt(pieces, s, x, z) {
  const px = (s.x0 + s.x1) / 2 + x * (s.x1 - s.x0);
  const pz = (s.z0 + s.z1) / 2 + z * (s.z1 - s.z0);
  const top = pieces.filter((p) => {
    const { x0, x1, z0, z1 } = p.box;
    if (px < x0 || px > x1 || pz < z0 || pz > z1) return false;
    if (p.form === 'curve') { // hollow in the middle
      const wall = Math.min(p.w, p.d) * 0.16;
      return ((px - p.x) / (p.w / 2 - wall)) ** 2 + ((pz - z1) / (p.d - wall)) ** 2 >= 1;
    }
    return p.form !== 'cylinder' || p.axis !== 'y' || ((px - p.x) / ((x1 - x0) / 2)) ** 2 + ((pz - p.z) / ((z1 - z0) / 2)) ** 2 <= 1;
  }).reduce((n, p) => Math.max(n, p.box.y1), s.y0);
  return (top - s.y0) / (s.y1 - s.y0);
}

// What a person would notice at once: a sofa without a back, a shelf unit without shelves.
function faults(pieces, item) {
  const s = span(pieces);
  const out = [];
  const real = [s.x1 - s.x0, s.y1 - s.y0, s.z1 - s.z0];
  const want = [item.w, item.h, item.d];
  if (real.some((v, n) => v < want[n] * 0.8 || v > want[n] * 1.2)) out.push(`together the parts measure ${real.map(Math.round).join(' x ')} cm (w x h x d) instead of ${want.map(Math.round).join(' x ')}`);
  const at = (x, z) => heightAt(pieces, s, x, z);
  const kind = item.category;
  if (['sofa', 'armchair', 'chair'].includes(kind)) {
    const seat = at(0.04, 0.12);
    if (seat < 0.2) out.push('there is no seat in the middle');
    if (seat > 0.78) out.push('the seat is as high as the back, so there is nothing to lean on: put the seat top at about 45 cm or lower');
    const back = Math.max(...[-0.49, -0.44, -0.38, -0.32, -0.25].flatMap((z) => [-0.3, -0.15, 0, 0.15, 0.3].map((x) => at(x, z))));
    if (back < Math.min(0.85, seat + 0.15)) out.push('there is no back at the rear (negative z) that rises above the seat to the full height');
  }
  if (kind === 'bed' && at(0.04, 0.1) < 0.15) out.push('there is no mattress in the middle');
  if (kind === 'table') {
    const grid = [-0.4, -0.2, 0, 0.2, 0.4].flatMap((x) => [-0.4, -0.2, 0, 0.2, 0.4].map((z) => at(x, z) > 0.88));
    if (grid.filter(Boolean).length < 13) out.push('the table top does not cover the table at its full height');
  }
  if (kind === 'shelf') {
    const boards = pieces.filter((p) => p.w >= item.w * 0.55 && p.h <= Math.max(6, item.h * 0.05) && p.d >= item.d * 0.4);
    const levels = new Set(boards.map((p) => Math.round(p.y / Math.max(6, item.h * 0.08))));
    if (levels.size < (item.h > 70 ? 3 : 2)) out.push('there are too few horizontal shelf boards at different heights: use count with along y and a step');
  }
  if (kind === 'cabinet') {
    const body = pieces.find((p) => p.w > item.w * 0.85 && p.h > item.h * 0.6 && p.d > item.d * 0.8);
    if (body && !pieces.some((p) => p !== body && p.box.z1 > body.box.z1 + 0.2 && p.h > item.h * 0.08)) out.push('the doors or drawer fronts are hidden inside the body: make the body 2 cm less deep and put the fronts ahead of it, or build open compartments from boards');
  }
  if (kind === 'lamp' && !pieces.some((p) => p.material === 'light')) out.push('no part has the material light');
  return out;
}

// Returns { shape, faults }. shape is null unless the parts make a believable piece of furniture.
export function checkShape(raw, item) {
  const no = (...why) => ({ shape: null, faults: why });
  let parts = (Array.isArray(raw?.parts) ? raw.parts : []).slice(0, MAX_PARTS).map((p) => readPart(p, item)).filter(Boolean);
  const all = expand(parts);
  if (all.length < 2) return no('there are fewer than two readable parts');
  if (all.length > MAX_PIECES) return no('there are too many parts');
  const kept = new Set(standing(all, item));
  // Parts are kept or dropped whole, so what is stored is what is built.
  const loose = new Set(all.filter((p) => !kept.has(p)).map((p) => p.index));
  if (all.filter((p) => loose.has(p.index)).length > all.length * 0.2) return no(`parts number ${[...loose].map((n) => n + 1).join(', ')} hang in the air: move them until they touch their neighbours`);
  parts = parts.filter((_, n) => !loose.has(n));
  let pieces = expand(parts);
  if (pieces.length < 2) return no('there are fewer than two connected parts');

  if (FACES_FRONT.includes(item.category)) {
    const s = span(pieces);
    const high = pieces.filter((p) => p.y > s.y0 + (s.y1 - s.y0) * 0.6);
    const weight = high.reduce((n, p) => n + p.w * p.h * p.d, 0);
    // Drawn back to front: turn it half way round.
    if (high.reduce((n, p) => n + p.z * p.w * p.h * p.d, 0) / (weight || 1) > item.d * 0.1) {
      parts = parts.map((p) => ({ ...p, x: -p.x, z: -p.z, step: p.along === 'y' ? p.step : -p.step, turn: p.turn > 0 ? p.turn - 180 : p.turn + 180 }));
      pieces = expand(parts);
    }
  }
  const wrong = faults(pieces, item);
  return wrong.length ? no(...wrong) : { shape: { parts }, faults: [] };
}
export const readShape = (raw, item) => checkShape(raw, item).shape;

// Pieces in cm, plus the scale and shift that make the whole exactly item.w x item.d x item.h.
export function solveShape(shape, item) {
  const pieces = expand(shape.parts);
  const s = span(pieces);
  const scale = { x: item.w / (s.x1 - s.x0), y: item.h / (s.y1 - s.y0), z: item.d / (s.z1 - s.z0) };
  return { pieces, scale, shift: { x: (-(s.x0 + s.x1) / 2) * scale.x, y: -s.y0 * scale.y, z: (-(s.z0 + s.z1) / 2) * scale.z } };
}
