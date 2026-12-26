// Wall and floor colours. Pure code shared by browser and server.
import { harmony, resolveColor } from './domain.js';

export const WALL_COLORS = ['#ffffff', '#e9e2d6', '#cbc4b5', '#c7b3b3', '#999896', '#8f5956'];
export const FLOOR_COLORS = ['#dcc6a4', '#c2a27e', '#9a7350', '#5f4634', '#b9b4aa', '#7d7b78'];
export const DEFAULT_FLOOR = '#c2a27e';

const HEX = /^#[0-9a-f]{6}$/i;
export const isHex = (v) => typeof v === 'string' && HEX.test(v);

// Keeps only real colour pairs, without repeats. Every AI colour reply goes through this.
export function checkColors(raw, max = 3) {
  const out = [];
  for (const c of Array.isArray(raw) ? raw : []) {
    if (!isHex(c?.wall) || !isHex(c?.floor)) continue;
    const pair = { wall: c.wall.toLowerCase(), floor: c.floor.toLowerCase() };
    if (!out.some((o) => o.wall === pair.wall && o.floor === pair.floor)) out.push(pair);
  }
  return out.slice(0, max);
}

// Pairs that sit well with the furniture, each with a different wall, never the current one.
export function suggestColors(room, items, max = 3) {
  const pieces = items.map((i) => resolveColor(i.color)).filter((c) => c.known).map((c) => c.hex);
  const fit = (hex) => (pieces.length ? pieces.reduce((n, p) => n + harmony(hex, p), 0) / pieces.length : 0);
  const walls = [...WALL_COLORS, '#d5dbd0', '#c9d3d8', '#e6d2bd', '#5f6f68'];
  return walls
    .filter((w) => w !== room.wallColor)
    .map((wall) => {
      const floor = FLOOR_COLORS.map((f) => ({ f, score: fit(f) + harmony(wall, f) })).sort((a, b) => b.score - a.score)[0];
      return { wall, floor: floor.f, score: fit(wall) * 2 + floor.score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ wall, floor }) => ({ wall, floor }));
}
