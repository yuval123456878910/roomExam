// Catalog vocabulary and parsing. Shared by the browser and the server, no DOM and no Node APIs.
// Money is always an integer number of agorot, sizes are always centimetres.

export const CATEGORIES = ['sofa', 'armchair', 'bed', 'table', 'chair', 'cabinet', 'shelf', 'lamp', 'rug'];
export const ROOM_TYPES = ['living', 'bedroom', 'dining', 'office', 'other'];
// The AI gets the name the salesperson gave the room when it is none of the usual ones.
export const roomKind = (room) => (room.type === 'other' && room.name ? room.name : room.type);
export const WALLS = ['back', 'right', 'front', 'left'];

export const clean = (value, max = 120) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const fold = (value) => clean(value, 200).toLowerCase().replace(/["'`׳״’”]/g, '');

/* ---------- columns ---------- */

export const FIELDS = ['name', 'photo', 'price', 'size', 'color', 'style', 'stock', 'category'];
export const REQUIRED_FIELDS = ['name', 'price', 'size', 'stock'];

const COLUMN_WORDS = {
  name: ['name', 'product', 'product name', 'item', 'title', 'שם', 'שם מוצר', 'שם המוצר', 'מוצר', 'פריט', 'שם פריט'],
  photo: ['photo', 'image', 'picture', 'img', 'image url', 'photo url', 'תמונה', 'צילום', 'קישור לתמונה', 'קובץ תמונה'],
  price: ['price', 'cost', 'price ils', 'מחיר', 'מחיר לצרכן', 'עלות', 'מחיר בשח'],
  size: ['size', 'dimensions', 'dimension', 'measurements', 'size cm', 'מידות', 'מידה', 'גודל', 'מימדים', 'ממדים'],
  color: ['color', 'colour', 'צבע', 'גוון'],
  style: ['style', 'design style', 'סגנון', 'סגנון עיצוב'],
  stock: ['stock', 'quantity', 'qty', 'in stock', 'inventory', 'units', 'מלאי', 'כמות', 'כמות במלאי', 'יחידות במלאי'],
  category: ['category', 'type', 'department', 'קטגוריה', 'קטגוריית מוצר', 'סוג', 'מחלקה'],
};

export function guessMapping(headers) {
  const folded = headers.map((h) => fold(h).replace(/[()_\-:₪*]/g, ' ').replace(/\s+/g, ' ').trim());
  const mapping = {};
  const used = new Set();
  const take = (field, test) => {
    if (mapping[field] !== undefined) return;
    const i = folded.findIndex((h, n) => h && !used.has(n) && test(h));
    if (i >= 0) {
      mapping[field] = i;
      used.add(i);
    }
  };
  for (const f of FIELDS) take(f, (h) => COLUMN_WORDS[f].includes(h));
  for (const f of FIELDS) take(f, (h) => COLUMN_WORDS[f].some((w) => w.length > 2 && ` ${h} `.includes(` ${w} `)));
  return mapping;
}

/* ---------- cell parsing. Each returns { value } or { error } ---------- */

export function parsePrice(raw) {
  if (raw === null || raw === undefined || clean(raw) === '') return { error: 'price_missing' };
  const text = fold(raw).replace(/₪|ils|nis|שח|ש ח/g, '').replace(/\s/g, '');
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(text)) return { error: 'price_invalid' };
  const value = Math.round(Number(text.replace(/,/g, '')) * 100);
  if (value <= 0 || value > 100_000_000) return { error: 'price_invalid' };
  return { value };
}

export function parseSize(raw) {
  if (clean(raw) === '') return { error: 'size_missing' };
  const text = fold(raw).replace(/cm|סמ|ס מ/g, '').trim();
  const parts = text.split(/\s*[x×х*]\s*/);
  if (parts.length !== 3 || !parts.every((p) => /^\d+(\.\d+)?$/.test(p))) return { error: 'size_invalid' };
  const [w, d, h] = parts.map(Number);
  if ([w, d, h].some((n) => n <= 0)) return { error: 'size_invalid' };
  if ([w, d, h].some((n) => n > 1000)) return { error: 'size_range' };
  return { value: { w, d, h } };
}

export function parseStock(raw) {
  if (raw === null || raw === undefined || clean(raw) === '') return { error: 'stock_missing' };
  const text = clean(raw).replace(/,(?=\d{3}\b)/g, '');
  if (!/^\d+(\.0+)?$/.test(text)) return { error: 'stock_invalid' };
  const value = Number(text);
  return value > 100_000 ? { error: 'stock_invalid' } : { value };
}

/* ---------- categories ---------- */

const CATEGORY_WORDS = [
  ['rug', ['rug', 'carpet', 'שטיח', 'שטיחים', 'שטיחון']],
  ['lamp', ['lamp', 'light', 'lighting', 'מנורה', 'מנורת', 'מנורות', 'גוף תאורה', 'תאורה', 'אהיל']],
  ['armchair', ['armchair', 'recliner', 'lounge chair', 'כורסא', 'כורסה', 'כורסת', 'כורסאות']],
  ['chair', ['chair', 'stool', 'כיסא', 'כסא', 'כיסאות', 'כסאות', 'שרפרף']],
  ['cabinet', ['cabinet', 'wardrobe', 'dresser', 'sideboard', 'nightstand', 'buffet', 'credenza', 'tv unit', 'tv stand', 'tv console', 'closet',
    'ארון', 'ארונות', 'ארונית', 'שידה', 'שידת', 'שידות', 'מזנון', 'מזנונים', 'קומודה', 'ויטרינה']],
  ['shelf', ['shelf', 'shelves', 'shelving', 'bookcase', 'bookshelf', 'כוננית', 'כונניות', 'מדף', 'מדפים', 'ספרייה', 'ספריה']],
  ['table', ['table', 'desk', 'שולחן', 'שולחנות', 'שולחנון', 'מכתבה']],
  ['sofa', ['sofa', 'couch', 'loveseat', 'ספה', 'ספת', 'ספות', 'סלון פינתי']],
  ['bed', ['bed', 'מיטה', 'מיטת', 'מיטות']],
];

// Keeps a name such as "3-leg table" in order inside text of the other direction.
export const isolate = (text) => `\u2068${text}\u2069`;

// The first furniture word in the name decides, because "bed table" style compounds are rare
// in Hebrew and the head noun comes first there. In English the last word is the head noun.
export function guessCategory(text) {
  const t = ` ${fold(text).replace(/[-_/,.()]/g, ' ')} `;
  if (!t.trim()) return null;
  const hits = [];
  for (const [category, words] of CATEGORY_WORDS) {
    for (const word of words) {
      const hebrew = /[א-ת]/.test(word);
      for (const form of hebrew ? [word, `ה${word}`] : [word, `${word}s`]) {
        const at = t.indexOf(` ${form} `);
        if (at >= 0) hits.push({ category, at, hebrew, len: form.length });
      }
    }
  }
  if (!hits.length) return null;
  const hebrew = hits.filter((h) => h.hebrew);
  if (hebrew.length) return hebrew.sort((a, b) => a.at - b.at || b.len - a.len)[0].category;
  return hits.sort((a, b) => b.at + b.len - (a.at + a.len) || b.len - a.len)[0].category;
}

export function parseCategory(raw) {
  const text = fold(raw);
  if (!text) return null;
  return CATEGORIES.includes(text) ? text : guessCategory(text);
}

/* ---------- colours ---------- */

const COLOR_WORDS = {
  '#f4f2ee': ['white', 'לבן', 'לבנה'],
  '#efe6d5': ['cream', 'ivory', 'off white', 'offwhite', 'שמנת', 'קרם', 'שנהב'],
  '#d9c7ab': ['beige', 'sand', 'בז', 'חול'],
  '#cdbfa9': ['linen', 'פשתן'],
  '#8f8d8a': ['gray', 'grey', 'אפור', 'אפורה'],
  '#bdbcb8': ['light gray', 'light grey', 'אפור בהיר'],
  '#4a4c4e': ['dark gray', 'dark grey', 'charcoal', 'anthracite', 'graphite', 'אפור כהה', 'פחם', 'אנתרציט', 'גרפיט'],
  '#2b2a29': ['black', 'שחור', 'שחורה'],
  '#7a5237': ['brown', 'חום', 'חומה'],
  '#5b3d2a': ['walnut', 'dark brown', 'wenge', 'אגוז', 'חום כהה', 'וונגה'],
  '#c79f6d': ['oak', 'wood', 'natural', 'light wood', 'אלון', 'עץ', 'טבעי', 'עץ טבעי', 'עץ בהיר'],
  '#d9b98c': ['pine', 'birch', 'beech', 'bamboo', 'אורן', 'ליבנה', 'בוק', 'במבוק'],
  '#a9713f': ['camel', 'cognac', 'caramel', 'קאמל', 'קוניאק', 'קרמל'],
  '#a4906f': ['taupe', 'mocha', 'טאופ', 'מוקה'],
  '#a63d33': ['red', 'אדום', 'אדומה'],
  '#74343a': ['burgundy', 'bordeaux', 'wine', 'בורדו', 'יין'],
  '#b4623f': ['terracotta', 'rust', 'brick', 'טרקוטה', 'חלודה', 'חמרה'],
  '#cf7a3a': ['orange', 'כתום', 'כתומה'],
  '#d1a13c': ['yellow', 'mustard', 'צהוב', 'צהובה', 'חרדל'],
  '#b79255': ['gold', 'brass', 'זהב', 'פליז'],
  '#5f7a56': ['green', 'ירוק', 'ירוקה'],
  '#6f7350': ['olive', 'זית', 'ירוק זית'],
  '#9aab93': ['sage', 'mint', 'מרווה', 'מנטה'],
  '#2f7075': ['teal', 'petrol', 'turquoise', 'טורקיז', 'פטרול'],
  '#4a6d94': ['blue', 'כחול', 'כחולה'],
  '#9db7cb': ['light blue', 'sky blue', 'תכלת', 'כחול בהיר'],
  '#2c3a52': ['navy', 'dark blue', 'נייבי', 'כחול כהה'],
  '#75577f': ['purple', 'סגול', 'סגולה'],
  '#d3a6a4': ['pink', 'blush', 'dusty pink', 'ורוד', 'ורודה', 'ורוד עתיק', 'פודרה'],
  '#b9bcbe': ['silver', 'chrome', 'metal', 'steel', 'כסף', 'כרום', 'מתכת', 'ניקל'],
  '#cfdadb': ['glass', 'clear', 'transparent', 'זכוכית', 'שקוף'],
};
const COLOR_INDEX = Object.entries(COLOR_WORDS)
  .flatMap(([hex, words]) => words.map((word) => [word, hex]))
  .sort((a, b) => b[0].length - a[0].length);

export const UNKNOWN_COLOR = '#999896';

export function resolveColor(text) {
  const t = fold(text);
  const hex = t.match(/#([0-9a-f]{6})\b/);
  if (hex) return { hex: `#${hex[1]}`, known: true };
  const padded = ` ${t.replace(/[-_/,.()+]/g, ' ')} `;
  let best = null;
  for (const [word, value] of COLOR_INDEX) {
    const at = padded.indexOf(` ${word} `);
    if (at >= 0 && (!best || at < best.at)) best = { at, value };
  }
  return best ? { hex: best.value, known: true } : { hex: UNKNOWN_COLOR, known: false };
}

export function hexToHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;
  if (!delta) return { h: 0, s: 0, l };
  const s = delta / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { h: h * 60, s, l };
}

// 0 (clash) to 1 (sits well together)
export function harmony(hexA, hexB) {
  const a = hexToHsl(hexA);
  const b = hexToHsl(hexB);
  const quiet = (c) => c.s < 0.2 || c.l > 0.9 || c.l < 0.14;
  const contrast = Math.min(1, Math.abs(a.l - b.l) / 0.25);
  if (quiet(a) || quiet(b)) return 0.72 + 0.18 * contrast;
  const gap = Math.min(Math.abs(a.h - b.h), 360 - Math.abs(a.h - b.h));
  if (gap <= 30) return 0.8 + 0.2 * contrast;
  if (gap >= 150) return 0.7;
  if (gap <= 60) return 0.55;
  return 0.3;
}

/* ---------- styles ---------- */

const STYLE_WORDS = {
  modern: ['modern', 'contemporary', 'מודרני', 'מודרנית', 'עכשווי'],
  scandinavian: ['scandinavian', 'nordic', 'scandi', 'סקנדינבי', 'סקנדינבית', 'נורדי', 'נורדית'],
  classic: ['classic', 'classical', 'traditional', 'קלאסי', 'קלאסית', 'מסורתי'],
  industrial: ['industrial', 'loft', 'תעשייתי', 'תעשייתית'],
  rustic: ['rustic', 'farmhouse', 'country', 'כפרי', 'כפרית', 'רוסטיק'],
  boho: ['boho', 'bohemian', 'בוהו', 'בוהמי'],
  minimalist: ['minimalist', 'minimal', 'מינימליסטי', 'מינימליסטית'],
};
const STYLE_FRIENDS = {
  modern: ['minimalist', 'scandinavian', 'industrial'],
  scandinavian: ['minimalist', 'modern', 'boho'],
  minimalist: ['modern', 'scandinavian'],
  industrial: ['modern', 'rustic'],
  rustic: ['classic', 'boho', 'industrial'],
  boho: ['rustic', 'scandinavian'],
  classic: ['rustic'],
};

export function styleKey(text) {
  const t = fold(text);
  if (!t) return '';
  for (const [key, words] of Object.entries(STYLE_WORDS)) if (words.some((w) => t.includes(w))) return key;
  return t;
}

export function styleMatch(a, b) {
  const x = styleKey(a);
  const y = styleKey(b);
  if (!x || !y) return 0.5;
  if (x === y) return 1;
  return STYLE_FRIENDS[x]?.includes(y) ? 0.6 : 0.15;
}

/* ---------- rows ---------- */

// rows: arrays of cells. mapping: field -> column index. Returns { items, invalid }.
export function buildCatalog(rows, mapping, firstRowNumber = 2) {
  const items = [];
  const invalid = [];
  rows.forEach((row, n) => {
    if (!row || row.every((c) => clean(c) === '')) return;
    const cell = (f) => (mapping[f] === undefined || mapping[f] === null ? '' : row[mapping[f]]);
    const line = firstRowNumber + n;
    const name = clean(cell('name'));
    const price = parsePrice(cell('price'));
    const size = parseSize(cell('size'));
    const stock = parseStock(cell('stock'));
    const reasons = [name ? null : 'name_missing', price.error, size.error, stock.error].filter(Boolean);
    if (reasons.length) {
      invalid.push({ line, name, reasons });
      return;
    }
    const category = parseCategory(cell('category'));
    items.push({
      id: `P${String(line).padStart(4, '0')}`,
      line,
      name,
      photo: clean(cell('photo'), 1000),
      price: price.value,
      ...size.value,
      stock: stock.value,
      color: clean(cell('color'), 40),
      style: clean(cell('style'), 40),
      category,
      categorySource: category ? 'sheet' : null,
    });
  });
  return { items, invalid };
}

/* ---------- formatting ---------- */

const LRI = '\u2066';
const PDI = '\u2069';
export const formatSize = (i) => `${LRI}${i.w}×${i.d}×${i.h}${PDI}`;

export function formatMoney(agorot) {
  const sign = agorot < 0 ? '-' : '';
  const abs = Math.abs(agorot);
  const text = (abs / 100).toLocaleString('en-US', {
    minimumFractionDigits: abs % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${LRI}${sign}₪${text}${PDI}`;
}
