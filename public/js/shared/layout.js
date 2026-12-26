// Placement rules. Everything is in centimetres on the floor plane, with the origin in the
// middle of the room. x runs left to right, z runs from the back wall to the front wall.
// rot is 0, 90, 180 or 270. At rot 0 an item has its back to the back wall and faces the front.

import { wishMatches } from './wishes.js';

const EPS = 0.5;
export const WALK = 70;
const DOOR_CLEAR = 90;
const WALL_ROT = { back: 0, left: 90, front: 180, right: 270 };
const DIR = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] };

export const roleOf = (item) => (item.category === 'table' ? (item.h <= 62 ? 'lowTable' : 'highTable') : item.category);
export const isTableLamp = (item) => item.category === 'lamp' && item.h <= 70;
// Small things that stand on furniture.
export const isTopper = (item) => isTableLamp(item) || item.category === 'decor';
const isNightstand = (item) => item.category === 'cabinet' && item.w <= 65 && item.h <= 75;
export const canHost = (item) => ['table', 'cabinet', 'shelf'].includes(item.category) && item.h <= 110;

export const footprint = (item, rot) => (rot % 180 ? { w: item.d, d: item.w } : { w: item.w, d: item.d });

export function rectOf(p) {
  const f = footprint(p.item, p.rot);
  return { x0: p.x - f.w / 2, x1: p.x + f.w / 2, z0: p.z - f.d / 2, z1: p.z + f.d / 2 };
}
const hit = (a, b) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS;
const within = (a, b) => a.x0 >= b.x0 - EPS && a.x1 <= b.x1 + EPS && a.z0 >= b.z0 - EPS && a.z1 <= b.z1 + EPS;
export const roomRect = (room) => ({ x0: -room.length / 2, x1: room.length / 2, z0: -room.width / 2, z1: room.width / 2 });
export const wallLength = (room, wall) => (wall === 'back' || wall === 'front' ? room.length : room.width);

export function fitsRoom(item, room) {
  if (item.h > room.height) return false;
  return (item.w <= room.length && item.d <= room.width) || (item.d <= room.length && item.w <= room.width);
}

// An opening's offset is measured from the left corner when you stand inside and face its wall.
export function openingSpan(room, o) {
  const len = wallLength(room, o.wall);
  const start = o.offset - len / 2;
  const [a, b] = o.wall === 'back' || o.wall === 'right' ? [start, start + o.width] : [-start - o.width, -start];
  return { a, b };
}

function openingZone(room, o, depth) {
  const { a, b } = openingSpan(room, o);
  const r = roomRect(room);
  if (o.wall === 'back') return { x0: a, x1: b, z0: r.z0, z1: r.z0 + depth };
  if (o.wall === 'front') return { x0: a, x1: b, z0: r.z1 - depth, z1: r.z1 };
  if (o.wall === 'left') return { x0: r.x0, x1: r.x0 + depth, z0: a, z1: b };
  return { x0: r.x1 - depth, x1: r.x1, z0: a, z1: b };
}
export const doorZones = (room) => (room.doors || []).map((d) => openingZone(room, d, Math.min(DOOR_CLEAR, d.width)));

/* ---------- collisions, also used live while dragging ---------- */

export function restsOn(p, others) {
  if (!isTopper(p.item)) return null;
  const r = rectOf(p);
  return others.find((o) => o !== p && canHost(o.item) && within(r, rectOf(o))) || null;
}

export function pairCollides(a, b) {
  if ((a.item.category === 'rug') !== (b.item.category === 'rug')) return false;
  if (!hit(rectOf(a), rectOf(b))) return false;
  return !(restsOn(a, [b]) || restsOn(b, [a]));
}

// Returns Map uid -> 'overlap' | 'door' | 'outside'
export function findProblems(room, placements) {
  const problems = new Map();
  const bounds = roomRect(room);
  const doors = doorZones(room);
  placements.forEach((p, i) => {
    const r = rectOf(p);
    if (!within(r, bounds)) problems.set(p.uid, 'outside');
    else if (p.item.category !== 'rug' && doors.some((z) => hit(z, r))) problems.set(p.uid, 'door');
    for (let j = i + 1; j < placements.length; j++) {
      if (pairCollides(p, placements[j])) {
        problems.set(p.uid, 'overlap');
        problems.set(placements[j].uid, 'overlap');
      }
    }
  });
  return problems;
}

export function clampToRoom(room, p) {
  const f = footprint(p.item, p.rot);
  const limit = (v, half) => (half <= 0 ? 0 : Math.max(-half, Math.min(half, v)));
  return { ...p, x: limit(p.x, (room.length - f.w) / 2), z: limit(p.z, (room.width - f.d) / 2) };
}

/* ---------- walking space ---------- */

function strip(p, rot, depth) {
  const r = rectOf(p);
  const [dx, dz] = DIR[rot];
  if (dx > 0) return { ...r, x0: r.x1, x1: r.x1 + depth };
  if (dx < 0) return { ...r, x1: r.x0, x0: r.x0 - depth };
  if (dz > 0) return { ...r, z0: r.z1, z1: r.z1 + depth };
  return { ...r, z1: r.z0, z0: r.z0 - depth };
}

function zones(p, clear, room) {
  const { category } = p.item;
  if (!clear || ['lamp', 'rug', 'table', 'decor'].includes(category)) return [];
  if (category === 'chair') return [strip(p, (p.rot + 180) % 360, clear)];
  const front = strip(p, p.rot, clear);
  if (category !== 'bed') return [front];
  // A bed also needs one side you can walk along, past the nightstand.
  const sides = [strip(p, (p.rot + 90) % 360, clear), strip(p, (p.rot + 270) % 360, clear)].map((s) => {
    const [dx, dz] = DIR[p.rot];
    const cut = Math.min(60, p.item.d / 2);
    if (dx > 0) return { ...s, x0: s.x0 + cut };
    if (dx < 0) return { ...s, x1: s.x1 - cut };
    if (dz > 0) return { ...s, z0: s.z0 + cut };
    return { ...s, z1: s.z1 - cut };
  });
  const bounds = roomRect(room);
  return [front, within(sides[0], bounds) ? sides[0] : sides[1]];
}

const PAIRS = new Set(['table|chair', 'table|armchair', 'table|sofa', 'armchair|sofa', 'chair|chair']);
const related = (a, b) => PAIRS.has(`${a.category}|${b.category}`) || PAIRS.has(`${b.category}|${a.category}`);

function isFree(p, placed, clear, room, bounds, doors) {
  const r = rectOf(p);
  if (!within(r, bounds)) return false;
  if (p.item.category === 'rug') return !placed.some((o) => o.item.category === 'rug' && hit(r, rectOf(o)));
  if (doors.some((z) => hit(z, r))) return false;
  const raised = restsOn(p, placed); // a lamp on a table is in nobody's way
  const mine = zones(p, clear, room);
  if (mine.some((z) => !within(z, bounds))) return false;
  for (const o of placed) {
    if (o.item.category === 'rug') continue;
    if (pairCollides(p, o)) return false;
    if (raised || restsOn(o, placed)) continue;
    if (!clear || related(p.item, o.item) || (p.hint === 'center' && o.hint === 'center')) continue; // a circle of seats belongs together
    const theirs = rectOf(o);
    if (mine.some((z) => hit(z, theirs))) return false;
    if (zones(o, clear, room).some((z) => hit(z, r))) return false;
  }
  return true;
}

/* ---------- candidate positions ---------- */

function atWall(room, wall, item, t) {
  const rot = WALL_ROT[wall];
  const r = roomRect(room);
  if (wall === 'back') return { x: t, z: r.z0 + item.d / 2, rot };
  if (wall === 'front') return { x: t, z: r.z1 - item.d / 2, rot };
  if (wall === 'left') return { x: r.x0 + item.d / 2, z: t, rot };
  return { x: r.x1 - item.d / 2, z: t, rot };
}

const wallOf = (rot) => Object.keys(WALL_ROT).find((w) => WALL_ROT[w] === rot);
const opposite = { back: 'front', front: 'back', left: 'right', right: 'left' };

function windowPenalty(room, wall, item, t) {
  let cost = 0;
  for (const w of room.windows || []) {
    if (w.wall !== wall || item.h <= (w.sill ?? 90)) continue;
    const { a, b } = openingSpan(room, w);
    const overlap = Math.min(b, t + item.w / 2) - Math.max(a, t - item.w / 2);
    if (overlap > 0) cost += item.h > 120 ? 60 : 12;
  }
  return cost;
}

function wallScan(room, item, score = () => 0) {
  const out = [];
  for (const wall of ['back', 'left', 'right', 'front']) {
    const half = (wallLength(room, wall) - item.w) / 2;
    if (half < 0) continue;
    const steps = Math.max(1, Math.ceil((half * 2) / 12));
    for (let i = 0; i <= steps; i++) {
      const t = -half + (half * 2 * i) / steps;
      out.push({ ...atWall(room, wall, item, t), score: score(wall, t, half) - windowPenalty(room, wall, item, t) });
    }
  }
  return out;
}

function gridScan(room, item, score = () => 0) {
  const out = [];
  for (const rot of [0, 90, 180, 270]) {
    const f = footprint(item, rot);
    const hx = (room.length - f.w) / 2;
    const hz = (room.width - f.d) / 2;
    if (hx < 0 || hz < 0) continue;
    const nx = Math.max(1, Math.ceil((hx * 2) / 30));
    const nz = Math.max(1, Math.ceil((hz * 2) / 30));
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const x = -hx + (hx * 2 * i) / nx;
        const z = -hz + (hz * 2 * j) / nz;
        out.push({ x, z, rot, score: score(x, z, rot) });
      }
  }
  return out;
}

// Position relative to a placed item: `ahead` along its facing direction, `side` to its left.
function near(p, ahead, side, rot) {
  const [fx, fz] = DIR[p.rot];
  return { x: p.x + fx * ahead + fz * side, z: p.z + fz * ahead - fx * side, rot: (rot + 360) % 360 };
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function candidates(room, item, placed, hint = null) {
  const find = (role) => placed.find((p) => roleOf(p.item) === role);
  const role = roleOf(item);
  const sofa = find('sofa');
  const bed = find('bed');
  const low = find('lowTable');
  const high = find('highTable');
  const corner = (wall, t, half) => (half ? Math.abs(t) / half : 1);

  if (hint === 'center') return gridScan(room, item, (x, z) => 40 - Math.hypot(x, z) / 5);
  if (hint === 'table') {
    const tables = placed.filter((p) => p.item.category === 'table');
    if (tables.length) return wallScan(room, item).map((c) => ({ ...c, score: c.score + 60 - Math.min(...tables.map((t) => dist(c, t))) / 5 }));
  } else if (hint) return wallScan(room, item, (wall, t, half) => (wall === hint ? 60 : 0) + (half ? 1 - Math.abs(t) / half : 1) * 5);

  if (role === 'lowTable') {
    const out = gridScan(room, item, (x, z) => -20 - Math.hypot(x, z) / 40);
    const seat = sofa || placed.find((p) => p.hint === 'center' && ['chair', 'armchair'].includes(p.item.category)) || find('armchair');
    if (seat) for (const gap of [40, 35, 45, 30]) out.push({ ...near(seat, seat.item.d / 2 + gap + item.d / 2, 0, seat.rot), score: 50 - Math.abs(gap - 40) });
    // A second table stands beside the seat, never squeezed in behind it.
    if (seat && placed.some((p) => roleOf(p.item) === 'lowTable')) {
      for (const gap of [15, 25]) for (const s of [1, -1]) out.push({ ...near(seat, 0, s * (seat.item.w / 2 + gap + item.d / 2), seat.rot + 90), score: 30 - gap / 10 });
    }
    return out;
  }
  if (role === 'chair') {
    const out = [];
    if (high) {
      const gap = 3;
      const perSide = Math.max(1, Math.floor(high.item.w / Math.max(58, item.w + 8)));
      const desk = high.anchored;
      for (let i = 0; i < perSide; i++) {
        const side = perSide === 1 ? 0 : -high.item.w / 2 + (high.item.w * (i + 0.5)) / perSide;
        const ahead = high.item.d / 2 + gap + item.d / 2;
        out.push({ ...near(high, ahead, side, high.rot + 180), score: 40 - Math.abs(side) / 100 });
        if (!desk) out.push({ ...near(high, -ahead, side, high.rot), score: 39.9 - Math.abs(side) / 100 });
      }
      if (!desk && high.item.d >= 70) {
        const side = high.item.w / 2 + gap + item.d / 2;
        out.push({ ...near(high, 0, side, high.rot + 270), score: 30 }, { ...near(high, 0, -side, high.rot + 90), score: 30 });
      }
    }
    return out.concat(wallScan(room, item, (w, t, h) => -30 + corner(w, t, h) * 5));
  }
  if (role === 'armchair') {
    const out = wallScan(room, item, (w, t, h) => corner(w, t, h) * 6);
    if (low && sofa) {
      const side = low.item.w / 2 + 45 + item.d / 2;
      const ahead = low.item.d / 2 + 45 + item.d / 2;
      out.push({ ...near(low, 0, side, low.rot + 270), score: 40 }, { ...near(low, 0, -side, low.rot + 90), score: 40 });
      out.push({ ...near(low, ahead, 0, low.rot + 180), score: 25 });
    }
    return out;
  }
  if (role === 'cabinet' && isNightstand(item) && bed) {
    const side = bed.item.w / 2 + 5 + item.w / 2;
    const ahead = -(bed.item.d / 2 - item.d / 2);
    return [
      { ...near(bed, ahead, side, bed.rot), score: 60 },
      { ...near(bed, ahead, -side, bed.rot), score: 60 },
      ...wallScan(room, item, (w, t, h) => corner(w, t, h) * 5),
    ];
  }
  if (role === 'cabinet' || role === 'shelf') {
    const main = sofa || bed;
    return wallScan(room, item, (wall, t, half) => {
      if (main && item.h <= 110 && wall === opposite[wallOf(main.rot)]) {
        const centre = wall === 'back' || wall === 'front' ? main.x : main.z;
        return 30 - Math.abs(t - centre) / 15;
      }
      return corner(wall, t, half) * 10 - (main && wall === wallOf(main.rot) ? 4 : 0);
    });
  }
  if (role === 'decor') {
    const out = [];
    const hosts = placed.filter((p) => canHost(p.item));
    for (const p of hosts) {
      // "On the table" is a desk or dining table before a coffee table. The middle table is taken when it was the one meant, or when there is no other.
      const liking = p.item.category !== 'table' ? 20 : (roleOf(p.item) === 'highTable' ? 60 : 50) - (p.hint === 'center' ? (item.at === 'center' ? -40 : 15) : 0);
      const slack = { side: Math.max(0, (p.item.w - item.w) / 2 - 2), ahead: Math.max(0, (p.item.d - item.d) / 2 - 2) };
      for (const s of [0, 0.6, -0.6, 1, -1]) for (const a of item.h > 25 ? [-1, 0, 1] : [1, 0, -1]) out.push({ ...near(p, a * slack.ahead, s * slack.side, p.rot), score: liking - Math.abs(s) * 3 - (a === (item.h > 25 ? -1 : 1) ? 0 : 2) });
    }
    return out.concat(wallScan(room, item, (w, t, h) => -40 + corner(w, t, h)));
  }
  if (role === 'lamp') {
    const out = [];
    if (isTableLamp(item)) {
      for (const p of placed) {
        if (!canHost(p.item)) continue;
        const score = isNightstand(p.item) ? 70 : p.item.category === 'cabinet' ? 60 : p.item === high?.item ? 50 : 40;
        const slack = Math.max(0, p.item.w / 2 - item.w / 2 - 4);
        const taken = placed.some((o) => isTableLamp(o.item) && restsOn(o, [p]));
        out.push({ ...near(p, 0, high === p || p.item.category === 'cabinet' ? slack : 0, p.rot), score: score - (taken ? 30 : 0) });
      }
    }
    const seat = sofa || bed || find('armchair') || high;
    if (seat) {
      for (const s of [1, -1]) {
        out.push({ ...near(seat, -(seat.item.d / 2 - item.d / 2), s * (seat.item.w / 2 + 6 + item.w / 2), seat.rot), score: 30 + s });
      }
    }
    return out.concat(wallScan(room, item, (w, t, h) => corner(w, t, h) * 14 - (seat ? dist(atWall(room, w, item, t), seat) / 80 : 0)));
  }
  if (role === 'rug') {
    const out = [];
    const spots = [];
    if (low) spots.push([near(low, 0, 0, low.rot), low.rot, 60]);
    if (sofa) spots.push([near(sofa, sofa.item.d / 2 + item.d / 2 - 25, 0, sofa.rot), sofa.rot, 50]);
    if (high) spots.push([{ x: high.x, z: high.z }, high.rot, 55]);
    if (bed) spots.push([near(bed, bed.item.d / 2 - item.d / 4, 0, bed.rot), bed.rot, 50]);
    spots.push([{ x: 0, z: 0 }, room.length >= room.width ? 0 : 90, 20]);
    for (const [at, rot, score] of spots) {
      const long = item.w >= item.d ? rot : rot + 90;
      for (const [r, s] of [[long % 180, score], [(long + 90) % 180, score - 15]]) {
        const c = clampToRoom(room, { item, x: at.x, z: at.z, rot: r });
        out.push({ x: c.x, z: c.z, rot: r, score: s - dist(c, at) / 10 });
      }
    }
    return out;
  }
  // Sofa, bed or high table that is not the anchor.
  if (role === 'highTable') return wallScan(room, item, () => 5).concat(gridScan(room, item));
  return wallScan(room, item, (w, t, h) => (h ? 1 - Math.abs(t) / h : 1) * 10);
}

const ORDER = ['bed', 'sofa', 'highTable', 'lowTable', 'chair', 'nightstand', 'cabinet', 'shelf', 'armchair', 'lamp', 'decor', 'rug'];
const orderKey = (item) => ORDER.indexOf(isNightstand(item) ? 'nightstand' : roleOf(item));

function pickSpot(room, unit, placed, options, bounds, doors, steps = [WALK, 45, 0]) {
  options.sort((a, b) => b.score - a.score);
  for (const clear of steps) {
    for (const c of options) {
      const p = { uid: unit.uid, item: unit.item, x: c.x, z: c.z, rot: c.rot, hint: unit.hint };
      if (isFree(p, placed, clear, room, bounds, doors)) return { p, clear, score: c.score };
    }
  }
  return null;
}

// The largest piece is tried in several places and the best whole arrangement wins.
function anchorSpots(room, item) {
  const role = roleOf(item);
  if (role === 'highTable' && room.type !== 'office') {
    const out = [];
    for (const rot of room.length >= room.width ? [0, 90] : [90, 0]) {
      const f = footprint(item, rot);
      const hx = (room.length - f.w) / 2;
      const hz = (room.width - f.d) / 2;
      if (hx < 0 || hz < 0) continue;
      for (const [i, j] of [[0, 0], [0, -0.5], [0, 0.5], [-0.5, 0], [0.5, 0], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]])
        out.push({ x: hx * i, z: hz * j, rot, score: 20 - 8 * (Math.abs(i) + Math.abs(j)) });
    }
    return out;
  }
  const out = [];
  const longest = Math.max(room.length, room.width);
  for (const wall of ['back', 'left', 'right', 'front']) {
    const half = (wallLength(room, wall) - item.w) / 2;
    if (half < 0) continue;
    for (const k of half ? [0, -1, 1, -0.5, 0.5] : [0]) {
      const t = half * k;
      out.push({
        ...atWall(room, wall, item, t),
        anchored: role === 'highTable',
        score: 24 - 10 * Math.abs(k) + (wallLength(room, wall) === longest ? 6 : 0) - (wall === 'front' ? 5 : 0) + (wall === 'back' ? 2 : 0) - windowPenalty(room, wall, item, t) / 4,
      });
    }
  }
  return out;
}

export const toUnits = (lines) => lines.flatMap(({ item, qty }) => Array.from({ length: qty }, (_, n) => ({ uid: `${item.id}-${n + 1}`, item })));

// Gives each unit the place its wish asked for. Pieces for a set spot are taken before a full wall is.
function withHints(room, units) {
  const free = units.filter((u) => !u.item.extra);
  const tagged = new Map();
  const order = (w) => (w.at === 'center' ? 0 : w.fill ? 2 : 1);
  for (const w of [...(room.wishes || [])].sort((a, b) => order(a) - order(b))) {
    let n = w.fill ? Infinity : w.qty;
    // The smallest table goes in the middle, so there is room around it.
    const pool = w.at === 'center' ? [...free].sort((a, b) => a.item.w * a.item.d - b.item.w * b.item.d) : [...free];
    for (const u of pool) {
      if (!n || !wishMatches(w.kind, u.item)) continue;
      n -= 1;
      free.splice(free.indexOf(u), 1);
      if (w.fill || w.at) tagged.set(u.uid, w.fill ? { row: true, wall: w.at } : { hint: w.at });
    }
  }
  return units.map((u) => ({ ...u, ...(u.item.extra && u.item.at && u.item.category !== 'decor' ? { hint: u.item.at } : tagged.get(u.uid)) }));
}

const SEATS = ['chair', 'armchair'];

// Seats in a circle that face the middle, round whatever stands there. Null when it does not fit.
function circle(room, seats, core, placed, bounds, doors) {
  const n = seats.length;
  const deep = Math.max(...seats.map((s) => s.item.d));
  const f = core ? footprint(core.item, core.rot) : { w: 0, d: 0 };
  for (const offset of [0, Math.PI / n]) {
    for (let gap = core?.item.w ? 6 : 25; gap <= 100; gap += 8) {
      const all = [];
      for (let k = 0; k < n; k++) {
        const a = offset + (2 * Math.PI * k) / n;
        const [dx, dz] = [Math.sin(a), Math.cos(a)];
        // Pieces turn in quarter steps, so each seat faces the nearest one.
        const rot = Math.abs(dz) >= Math.abs(dx) - 1e-9 ? (dz > 0 ? 180 : 0) : dx > 0 ? 270 : 90;
        const p = { uid: seats[k].uid, item: seats[k].item, hint: 'center', x: (core?.x || 0) + dx * (f.w / 2 + gap + deep / 2), z: (core?.z || 0) + dz * (f.d / 2 + gap + deep / 2), rot };
        if (!isFree(p, [...placed, ...all], 0, room, bounds, doors)) break;
        all.push(p);
      }
      if (all.length === n) return all;
    }
  }
  return null;
}

// Starting arrangements for wishes: a full wall side by side, and what stands in the middle.
function wishStarts(room, units, bounds, doors) {
  const row = units.filter((u) => u.row).sort((a, b) => b.item.h - a.item.h || a.item.id.localeCompare(b.item.id));
  const middle = units.filter((u) => u.hint === 'center' && u.item.category !== 'rug');
  if (!row.length && !middle.length) return [];
  const starts = [];
  for (const wall of row.length ? ['back', 'left', 'right', 'front'] : [null]) {
    for (const align of row.length ? [0, -1, 1] : [0]) {
      const placed = [];
      let score = 0;
      if (wall) {
        const len = wallLength(room, wall);
        const fit = [];
        let width = 0;
        for (const u of row) {
          if (width + u.item.w > len) continue;
          fit.push(u);
          width += u.item.w;
        }
        let t = -width / 2 + (align * (len - width)) / 2;
        for (const u of fit) {
          const p = { uid: u.uid, item: u.item, ...atWall(room, wall, u.item, t + u.item.w / 2) };
          t += u.item.w;
          if (!isFree(p, placed, 0, room, bounds, doors)) continue;
          placed.push(p);
          score += (60 * u.item.w) / len - windowPenalty(room, wall, u.item, t - u.item.w / 2) / 3;
        }
        score -= (row.length - placed.length) * 40; // a wall that holds the whole row comes first
        score += (row[0].wall === wall ? 80 : 0) + { back: 6, left: 5, right: 0, front: -10 }[wall] - Math.abs(align) * 2;
      }
      const seats = middle.filter((u) => SEATS.includes(u.item.category));
      if (seats.length > 1) {
        const [core, ...others] = middle.filter((u) => !SEATS.includes(u.item.category));
        let found = false;
        // The middle may shift a little to make room for a full wall.
        for (const [x, z] of [[0, 0], [0, 20], [20, 0], [-20, 0], [0, -20], [0, 40], [40, 0], [-40, 0], [0, -40], [0, 60], [60, 0], [-60, 0]]) {
          const heart = core ? { uid: core.uid, item: core.item, hint: 'center', x, z, rot: 0 } : null;
          if (heart && !isFree(heart, placed, 0, room, bounds, doors)) continue;
          const base = heart ? [...placed, heart] : placed;
          const ring = circle(room, seats, heart || { x, z, rot: 0, item: { w: 0, d: 0 } }, base, bounds, doors);
          if (!ring) continue;
          const all = [...base, ...ring];
          for (const u of others) {
            const spot = pickSpot(room, u, all, candidates(room, u.item, all, 'center'), bounds, doors, [0]);
            if (spot) all.push(spot.p);
          }
          starts.push({ placed: all, score: score + 30 - Math.hypot(x, z) / 4 });
          found = true;
          break;
        }
        if (found) continue;
      }
      for (const rot of middle.length ? [0, 90, 270, 180] : [0]) {
        const all = [...placed];
        for (const u of middle) {
          const options = candidates(room, u.item, all, 'center').map((c) => ({ ...c, score: c.score + (c.rot === rot ? 5 : 0) }));
          const spot = pickSpot(room, u, all, [{ x: 0, z: 0, rot, score: 50 }, ...options], bounds, doors, [45, 0]);
          if (spot) all.push({ ...spot.p, hint: 'center' });
        }
        // Sitting with your back to the shelves beats staring at them from up close.
        starts.push({ placed: all, score: score + (wall && WALL_ROT[wall] === rot ? 4 : 0) });
      }
    }
  }
  return starts;
}

// Arrange every unit. quick stops at the first arrangement where everything fits.
export function layoutRoom(room, list, { quick = false } = {}) {
  if (!list.length) return { placements: [], unplaced: [], tight: false };
  const bounds = roomRect(room);
  const doors = doorZones(room);
  const area = (i) => i.w * i.d;
  const units = withHints(room, list).sort((a, b) => orderKey(a.item) - orderKey(b.item) || area(b.item) - area(a.item));
  const [anchor] = units;
  const ordinary = (['rug', 'lamp'].includes(anchor.item.category) ? candidates(room, anchor.item, []) : anchorSpots(room, anchor.item)).map((start) => ({
    placed: [{ uid: anchor.uid, item: anchor.item, x: start.x, z: start.z, rot: start.rot, anchored: start.anchored }],
    score: start.score,
  }));
  const byScore = (a, b) => b.score - a.score;

  let best = null;
  const run = (starts) => {
    for (const start of starts.sort(byScore).slice(0, 34)) {
      const first = start.placed[0];
      const clear = [WALK, 45, 0].find((c) => start.placed.every((p) => isFree(p, start.placed.filter((o) => o !== p), c, room, bounds, doors)));
      if (!first || clear === undefined) continue;
      const placed = [...start.placed];
      const unplaced = [];
      let score = start.score - (WALK - clear);
      let tight = clear < WALK;
      for (const unit of units) {
        if (placed.some((p) => p.uid === unit.uid)) continue;
        const options = candidates(room, unit.item, placed, unit.hint);
        const spot = pickSpot(room, unit, placed, options, bounds, doors, unit.hint ? [45, 0] : undefined) || (unit.hint ? pickSpot(room, unit, placed, candidates(room, unit.item, placed), bounds, doors) : null);
        if (!spot) {
          unplaced.push(unit.uid);
          score -= 1000;
          continue;
        }
        const before = [...placed];
        placed.push({ ...spot.p, hint: unit.hint });
        score += spot.score - (WALK - spot.clear);
        if (unit.item.category !== 'lamp' && !isFree(spot.p, before, WALK, room, bounds, doors)) tight = true;
      }
      if (!best || score > best.score) best = { score, placements: placed, unplaced, tight };
      if (quick && !best.unplaced.length) return;
    }
  };
  run(wishStarts(room, units, bounds, doors));
  if (!best || best.unplaced.length) run(ordinary);
  if (!best) return { placements: [], unplaced: units.map((u) => u.uid), tight: false };
  return { placements: best.placements.map(({ uid, item, x, z, rot }) => ({ uid, item, x, z, rot })), unplaced: best.unplaced, tight: best.tight };
}

// Find a spot for one more item without moving anything else. Null when there is none.
export function placeOne(room, unit, placed) {
  const spot = pickSpot(room, unit, placed, candidates(room, unit.item, placed).concat(gridScan(room, unit.item, () => -60)), roomRect(room), doorZones(room));
  return spot ? spot.p : null;
}
