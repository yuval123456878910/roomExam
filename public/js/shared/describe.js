// Turns the AI's reading of a room description into room settings. Shared by browser and server.
import { readExtras, readWishes } from './wishes.js';
import { ROOM_TYPES, WALLS, clean } from './domain.js';
import { isHex } from './colors.js';
import { wallLength } from './layout.js';

const between = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : null);
const opening = (o) => (WALLS.includes(o?.wall) ? { wall: o.wall, width: between(o.width, 30, 600), offset: between(o.offset, 0, 2000) } : null);
const openings = (raw, max) => (Array.isArray(raw) ? raw.map(opening).filter(Boolean).slice(0, max) : []);

// Every AI reading of a room goes through this. Anything missing or out of range becomes null.
export function readPlan(raw, styles) {
  const name = raw?.type === 'other' && typeof raw.name === 'string' ? clean(raw.name, 40) : '';
  return {
    type: ROOM_TYPES.includes(raw?.type) && (raw.type !== 'other' || name) ? raw.type : null,
    name,
    length: between(raw?.length, 100, 2000),
    width: between(raw?.width, 100, 2000),
    height: between(raw?.height, 180, 600),
    budget: between(raw?.budget, 1, 10_000_000), // shekels
    wallColor: isHex(raw?.wallColor) ? raw.wallColor.toLowerCase() : null,
    floorColor: isHex(raw?.floorColor) ? raw.floorColor.toLowerCase() : null,
    style: styles.includes(raw?.style) ? raw.style : '',
    wishes: readWishes(raw?.wishes),
    extras: readExtras(raw?.extras),
    doors: openings(raw?.doors, 4),
    windows: openings(raw?.windows, 6),
  };
}

// Puts a plan over the current room. Returns the new room and what the description did not say.
export function applyPlan(plan, now) {
  const room = structuredClone(now);
  for (const k of ['type', 'length', 'width', 'height', 'wallColor', 'floorColor']) if (plan[k] !== null) room[k] = plan[k];
  if (plan.type !== null) room.name = plan.name;
  if (plan.budget !== null) room.budget = plan.budget * 100;
  room.style = plan.style;
  room.wishes = plan.wishes;
  room.extras = plan.extras;
  room.suggested = '';
  room.must = { categories: [], ids: [] };
  // Openings without a stated place go in the middle of their wall.
  const place = (list, usual) => list.map((o) => {
    const width = o.width ?? usual.width;
    return { ...usual, wall: o.wall, width, offset: o.offset ?? Math.round((wallLength(room, o.wall) - width) / 2) };
  });
  if (plan.doors.length) room.doors = place(plan.doors, { width: 90 });
  if (plan.windows.length) room.windows = place(plan.windows, { width: 140, sill: 90 });
  // The room may have shrunk, so openings are kept on their wall.
  const keep = (list) => list
    .map((o) => ({ ...o, width: Math.min(o.width, wallLength(room, o.wall)) }))
    .map((o) => ({ ...o, offset: Math.max(0, Math.min(o.offset, wallLength(room, o.wall) - o.width)) }));
  room.doors = keep(room.doors);
  room.windows = keep(room.windows);
  return { room, unsaid: { size: plan.length === null || plan.width === null, budget: plan.budget === null } };
}
