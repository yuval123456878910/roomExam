import { CATEGORIES, ROOM_TYPES, WALLS, clean } from '../public/js/shared/domain.js';
import { readExtras, readWishes } from '../public/js/shared/wishes.js';
import { asLink } from '../public/js/shared/online.js';
import { DEFAULT_FLOOR, isHex } from '../public/js/shared/colors.js';

export class BadInput extends Error {}
const fail = (field) => {
  throw new BadInput(field);
};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, min, max, field) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fail(field));
const int = (v, min, max, field) => (Number.isInteger(num(v, min, max, field)) ? v : fail(field));
const text = (v, max, field) => (v === undefined || v === null ? '' : typeof v === 'string' ? clean(v, max) : fail(field));
const list = (v, max, field) => (v === undefined ? [] : Array.isArray(v) && v.length <= max ? v : fail(field));
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const id = (v, field) => (typeof v === 'string' && ID.test(v) ? v : fail(field));

export function readRoom(raw) {
  if (!isObject(raw)) fail('room');
  const length = num(raw.length, 100, 2000, 'room.length');
  const width = num(raw.width, 100, 2000, 'room.width');
  const opening = (o, field) => {
    if (!isObject(o) || !WALLS.includes(o.wall)) fail(field);
    const wall = o.wall === 'back' || o.wall === 'front' ? length : width;
    const w = num(o.width, 30, 600, field);
    const offset = num(o.offset, 0, 2000, field);
    if (offset + w > wall + 0.5) fail(field);
    return { wall: o.wall, offset, width: w };
  };
  return {
    type: ROOM_TYPES.includes(raw.type) ? raw.type : fail('room.type'),
    name: text(raw.name, 40, 'room.name'),
    length,
    width,
    height: num(raw.height, 180, 600, 'room.height'),
    wallColor: typeof raw.wallColor === 'string' && /^#[0-9a-f]{6}$/i.test(raw.wallColor) ? raw.wallColor.toLowerCase() : fail('room.wallColor'),
    floorColor: raw.floorColor === undefined ? DEFAULT_FLOOR : isHex(raw.floorColor) ? raw.floorColor.toLowerCase() : fail('room.floorColor'),
    budget: int(raw.budget, 100, 1_000_000_000, 'room.budget'),
    style: text(raw.style, 40, 'room.style'),
    unlimited: raw.unlimited === true,
    words: text(raw.words, 600, 'room.words'),
    wishes: readWishes(list(raw.wishes, 10, 'room.wishes')),
    extras: readExtras(list(raw.extras, 12, 'room.extras')),
    doors: list(raw.doors, 4, 'room.doors').map((o) => opening(o, 'room.doors')),
    windows: list(raw.windows, 6, 'room.windows').map((o) => ({ ...opening(o, 'room.windows'), sill: num(o.sill ?? 90, 0, 300, 'room.windows') })),
    must: {
      categories: list(raw.must?.categories, CATEGORIES.length, 'room.must').map((c) => (CATEGORIES.includes(c) ? c : fail('room.must'))),
      ids: [...new Set(list(raw.must?.ids, 12, 'room.must').map((v) => id(v, 'room.must')))],
    },
  };
}

export function readItems(raw, max) {
  if (!Array.isArray(raw) || !raw.length || raw.length > max) fail('items');
  const seen = new Set();
  return raw.map((i) => {
    if (!isObject(i)) fail('items');
    const key = id(i.id, 'items.id');
    if (seen.has(key)) fail('items.id');
    seen.add(key);
    return {
      id: key,
      name: text(i.name, 120, 'items.name') || fail('items.name'),
      price: int(i.price, 1, 100_000_000, 'items.price'),
      w: num(i.w, 0.1, 1000, 'items.size'),
      d: num(i.d, 0.1, 1000, 'items.size'),
      h: num(i.h, 0.1, 1000, 'items.size'),
      stock: int(i.stock, 0, 100_000, 'items.stock'),
      color: text(i.color, 40, 'items.color'),
      style: text(i.style, 40, 'items.style'),
      category: CATEGORIES.includes(i.category) ? i.category : fail('items.category'),
    };
  });
}

const MAGIC = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47] };

// Small base64 images made by the browser from uploaded files. Never a URL.
export function readImages(raw, ids, max) {
  return list(raw, max, 'images').map((img) => {
    if (!isObject(img) || !ids.has(img.id) || !MAGIC[img.mime]) fail('images');
    if (typeof img.data !== 'string' || img.data.length > 140_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(img.data)) fail('images');
    const head = Buffer.from(img.data.slice(0, 16), 'base64');
    if (!MAGIC[img.mime].every((b, n) => head[n] === b)) fail('images');
    return { id: img.id, mime: img.mime, data: img.data };
  });
}

export function readNames(raw, max) {
  if (!Array.isArray(raw) || !raw.length || raw.length > max) fail('items');
  return raw.map((i) => ({ id: id(i?.id, 'items.id'), name: text(i?.name, 120, 'items.name') || fail('items.name') }));
}

// What already stands in the room: enough to match colours and style.
export function readPieces(raw) {
  return list(raw, 24, 'pieces').map((p) => ({
    kind: CATEGORIES.includes(p?.category) ? p.category : fail('pieces'),
    color: text(p.color, 40, 'pieces'),
    style: text(p.style, 40, 'pieces'),
  }));
}

export const readLink = (raw) => (raw === undefined ? null : (typeof raw === 'string' && raw.length <= 2000 && asLink(raw)) || fail('link'));

export function readProduct(raw) {
  if (!isObject(raw)) fail('item');
  return {
    name: text(raw.name, 120, 'item.name') || fail('item.name'), category: raw.category === 'decor' ? 'decor' : readCategory(raw.category),
    w: num(raw.w, 1, 1000, 'item.size'), d: num(raw.d, 1, 1000, 'item.size'), h: num(raw.h, 1, 1000, 'item.size'),
    color: text(raw.color, 40, 'item.color'), style: text(raw.style, 40, 'item.style'), look: text(raw.look, 500, 'item.look'),
  };
}

export const readText = (raw, field, max = 300) => text(raw, max, field);
export const readStyles = (raw) => list(raw, 40, 'styles').map((s) => text(s, 40, 'styles')).filter(Boolean);
export const readCategory = (raw) => (CATEGORIES.includes(raw) ? raw : fail('category'));
