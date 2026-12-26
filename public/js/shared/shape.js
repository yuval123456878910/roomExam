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

// Positions and sizes are percent of the product's own width (x, w), height (y, h) and depth (z, d).
// x and z are measured from the middle, y is the part's underside.
function readPart(raw) {
  const [w, h, d] = ['w', 'h', 'd'].map((k) => number(raw?.[k], 0.3, 100, null));
  if (!FORMS.includes(raw?.form) || !isHex(raw.color) || w === null || h === null || d === null) return null;
  return {
    form: raw.form, w, h, d,
    x: number(raw.x, -50, 50, 0), y: number(raw.y, 0, 100, 0), z: number(raw.z, -50, 50, 0),
    color: raw.color.toLowerCase(), material: oneOf(MATERIALS, raw.material, 'fabric'),
    mirror: oneOf(MIRRORS, raw.mirror, 'none'),
    count: Math.round(number(raw.count, 1, 16, 1)), step: number(raw.step, -100, 100, 0), along: oneOf(AXES, raw.along, 'x'),
    axis: oneOf(AXES, raw.axis, 'y'), taper: number(raw.taper, 0.2, 5, 1),
    tilt: number(raw.tilt, -45, 45, 0), lean: number(raw.lean, -45, 45, 0), turn: number(raw.turn, -90, 90, 0),
  };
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

// Repeats and mirrors the parts and converts percent to cm. x, y, z become the middle of each piece.
function expand(parts, size) {
  const pieces = [];
  for (const [index, p] of parts.entries()) {
    for (let n = 0; n < p.count; n++) {
      const at = { x: p.x, y: p.y, z: p.z };
      at[p.along] += p.step * n;
      const flipX = p.mirror.includes('x') && Math.abs(at.x) > 0.5 ? [1, -1] : [1];
      const flipZ = p.mirror.includes('z') && Math.abs(at.z) > 0.5 ? [1, -1] : [1];
      for (const sx of flipX) for (const sz of flipZ) {
        const piece = {
          index, form: p.form, color: p.color, material: p.material, axis: p.axis, taper: p.taper,
          w: (p.w * size.w) / 100, h: (p.h * size.h) / 100, d: (p.d * size.d) / 100,
          x: (sx * at.x * size.w) / 100, y: ((at.y + p.h / 2) * size.h) / 100, z: (sz * at.z * size.d) / 100,
          rx: rad(-p.tilt * sz), ry: rad(p.turn * sx * sz), rz: rad(-p.lean * sx),
        };
        const [hx, hy, hz] = reach(piece);
        pieces.push({ ...piece, box: { x0: piece.x - hx, x1: piece.x + hx, y0: piece.y - hy, y1: piece.y + hy, z0: piece.z - hz, z1: piece.z + hz } });
      }
    }
  }
  return pieces;
}

const span = (pieces) => pieces.reduce((s, { box: b }) => ({
  x0: Math.min(s.x0, b.x0), x1: Math.max(s.x1, b.x1), y0: Math.min(s.y0, b.y0), y1: Math.max(s.y1, b.y1), z0: Math.min(s.z0, b.z0), z1: Math.max(s.z1, b.z1),
}), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity });

// The pieces that reach the floor through one another. Anything else would hang in the air.
function standing(pieces, size) {
  const gap = Math.max(1.5, Math.max(size.w, size.h, size.d) * 0.025);
  const floor = Math.min(...pieces.map((p) => p.box.y0));
  const kept = new Set(pieces.filter((p) => p.box.y0 <= floor + gap));
  const touch = (a, b) => AXES.every((k) => a[`${k}0`] <= b[`${k}1`] + gap && b[`${k}0`] <= a[`${k}1`] + gap);
  for (const p of kept) for (const o of pieces) if (!kept.has(o) && touch(p.box, o.box)) kept.add(o);
  return pieces.filter((p) => kept.has(p));
}

// Returns { parts } or null when the description does not make a believable piece of furniture.
export function readShape(raw, item) {
  let parts = (Array.isArray(raw?.parts) ? raw.parts : []).slice(0, MAX_PARTS).map(readPart).filter(Boolean);
  const all = expand(parts, item);
  if (all.length < 2 || all.length > MAX_PIECES) return null;
  const kept = standing(all, item);
  if (kept.length < 2 || kept.length < all.length * 0.7) return null;
  // Parts are kept or dropped whole, so what is stored is what is built.
  const loose = new Set(all.filter((p) => !kept.includes(p)).map((p) => p.index));
  parts = parts.filter((_, n) => !loose.has(n));
  const pieces = expand(parts, item);
  if (pieces.length < 2) return null;
  // Far too small in one direction means the AI misread the measurements.
  const s = span(pieces);
  if (s.x1 - s.x0 < item.w * 0.6 || s.y1 - s.y0 < item.h * 0.6 || s.z1 - s.z0 < item.d * 0.6) return null;

  if (FACES_FRONT.includes(item.category)) {
    const high = pieces.filter((p) => p.y > s.y0 + (s.y1 - s.y0) * 0.6);
    const weight = high.reduce((n, p) => n + p.w * p.h * p.d, 0);
    const lean = high.reduce((n, p) => n + p.z * p.w * p.h * p.d, 0) / (weight || 1);
    // Drawn back to front: turn it half way round.
    if (lean > item.d * 0.1) parts = parts.map((p) => ({ ...p, x: -p.x, z: -p.z, tilt: -p.tilt, lean: -p.lean, step: p.along === 'y' ? p.step : -p.step, back: !p.back }));
  }
  return { parts: parts.map(({ back, ...p }) => (p.form === 'curve' && back ? { ...p, turn: 180 } : p)) };
}

// Pieces in cm, plus the scale and shift that make the whole exactly item.w x item.d x item.h.
export function solveShape(shape, item) {
  const pieces = expand(shape.parts, item);
  const s = span(pieces);
  const scale = { x: item.w / (s.x1 - s.x0), y: item.h / (s.y1 - s.y0), z: item.d / (s.z1 - s.z0) };
  return { pieces, scale, shift: { x: (-(s.x0 + s.x1) / 2) * scale.x, y: -s.y0 * scale.y, z: (-(s.z0 + s.z1) / 2) * scale.z } };
}
