import { $, button, el, openDialog, saveFile, toast } from './dom.js';
import { t } from './i18n.js';
import { itemsById, saveState, state } from './state.js';
import { openOnline, shopLink } from './online.js';
import { maxQty } from './shared/online.js';
import { photoImg, settle } from './photos.js';
import { CATEGORIES, formatMoney, formatSize, isolate } from './shared/domain.js';
import { TIERS, tierCap, totalOf } from './shared/planner.js';
import { clampToRoom, findProblems, fitsRoom, pairCollides, placeOne, restsOn, roleOf } from './shared/layout.js';

let hooks; // { viewer(), refresh(), editRoom(), editColors(), goUnlimited() }
export const setHooks = (h) => {
  hooks = h;
};

export const activeSet = () => state.sets?.[state.active] || null;
const total = (set) => totalOf(set.lines, itemsById());
const PROBLEM_TEXT = { overlap: 'overlap', door: 'doorBlocked', outside: 'outside' };

/* ---------- changing a set ---------- */

const uidFor = (set, id) => {
  let n = 1;
  while (set.placements.some((p) => p.uid === `${id}-${n}`)) n += 1;
  return `${id}-${n}`;
};

function changed() {
  saveState();
  hooks.refresh();
}

// Adds one unit without moving anything. When nothing is free it goes in the middle, marked red.
function putUnit(set, item) {
  const unit = { uid: uidFor(set, item.id), item };
  const spot = placeOne(state.room, unit, set.placements);
  if (!spot) toast(t('noRoomFor', { name: item.name }), 7000);
  set.placements.push(spot || clampToRoom(state.room, { ...unit, x: 0, z: 0, rot: 0 }));
  return unit.uid;
}

const most = (item) => maxQty(item, state.room.unlimited);

function addUnit(set, item) {
  const line = set.lines.find((l) => l.id === item.id);
  if ((line?.qty || 0) >= most(item)) return false;
  if (line) line.qty += 1;
  else set.lines.push({ id: item.id, qty: 1, reason: null });
  state.selected = putUnit(set, item);
  changed();
  return true;
}

function removeUnit(set, uid) {
  const p = set.placements.find((x) => x.uid === uid);
  if (!p) return;
  set.placements = set.placements.filter((x) => x !== p);
  const line = set.lines.find((l) => l.id === p.item.id);
  line.qty -= 1;
  if (!line.qty) set.lines = set.lines.filter((l) => l !== line);
  if (state.selected === uid) state.selected = null;
  changed();
}

function removeLine(set, id) {
  set.lines = set.lines.filter((l) => l.id !== id);
  set.placements = set.placements.filter((p) => p.item.id !== id);
  state.selected = null;
  changed();
}

function swapLine(set, id, next) {
  const line = set.lines.find((l) => l.id === id);
  const old = set.placements.filter((p) => p.item.id === id);
  const twin = set.lines.find((l) => l.id === next.id);
  if (twin) {
    twin.qty += line.qty;
    set.lines = set.lines.filter((l) => l !== line);
  } else Object.assign(line, { id: next.id, reason: null });
  set.placements = set.placements.filter((p) => p.item.id !== id);
  for (const p of old) {
    const unit = { uid: uidFor(set, next.id), item: next };
    // Same place and same back edge, so a sofa stays against its wall.
    const shift = (next.d - p.item.d) / 2;
    const [dx, dz] = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] }[p.rot];
    const same = clampToRoom(state.room, { ...unit, x: p.x + dx * shift, z: p.z + dz * shift, rot: p.rot });
    const others = [...set.placements, ...old.slice(old.indexOf(p) + 1)];
    const clear = !others.some((o) => pairCollides(same, o)) && !findProblems(state.room, [same]).size;
    set.placements.push(clear ? same : placeOne(state.room, unit, set.placements) || same);
    state.selected = unit.uid;
  }
  changed();
}

export function moveUnit(uid, x, z) {
  const set = activeSet();
  const p = set.placements.find((i) => i.uid === uid);
  // What stands on a piece travels with it.
  for (const o of set.placements) if (o !== p && restsOn(o, [p])) Object.assign(o, { x: o.x + x - p.x, z: o.z + z - p.z });
  Object.assign(p, { x, z });
}

function rotateUnit(set, uid) {
  const p = set.placements.find((i) => i.uid === uid);
  Object.assign(p, clampToRoom(state.room, { ...p, rot: (p.rot + 90) % 360 }));
  changed();
}

/* ---------- swap and add dialogs ---------- */

const usable = (item) => most(item) > 0 && item.category && fitsRoom(item, state.room);

function optionList(items, label, choose, note) {
  if (!items.length) return el('p', {}, note);
  return el('ul', { className: 'options' }, items.slice(0, 80).map((item) => el('li', {}, photoImg(item),
    el('div', {}, el('h3', {}, el('bdi', {}, item.name)), el('div', { className: 'meta' }, el('strong', {}, formatMoney(item.price)), el('span', {}, formatSize(item)), el('span', {}, [item.color, item.style].filter(Boolean).join(', ')))),
    button(label, () => choose(item)))));
}

const setItems = (set) => set.placements.map((p) => p.item);

function openSwap(set, id) {
  const line = set.lines.find((l) => l.id === id);
  const current = itemsById().get(id);
  const taken = (i) => set.lines.find((l) => l.id === i.id)?.qty || 0;
  const options = state.catalog
    .filter((i) => i.id !== id && i.category === current.category && usable(i) && most(i) - taken(i) >= line.qty)
    .sort((a, b) => Number(roleOf(b) === roleOf(current)) - Number(roleOf(a) === roleOf(current)) || Math.abs(a.price - current.price) - Math.abs(b.price - current.price));
  const swap = (item) => {
    close();
    swapLine(set, id, item);
  };
  const online = button(t('searchOnline'), () => openOnline({ category: current.category, items: setItems(set), label: t('swap'), choose: swap }), { className: 'to-online' });
  const close = openDialog(t('swapTitle', { name: current.name }), el('div', {}, online, optionList(options, t('pick'), swap, t('noSwap'))));
}

function findOnline(set, category) {
  openOnline({ category, items: setItems(set), label: t('add'), choose: (item) => {
    if (addUnit(set, item) && !findProblems(state.room, set.placements).size) toast(t('added', { name: item.name }));
  } });
}

function openAdd(set) {
  const box = el('div');
  const select = el('select', { 'aria-label': t('category'), onchange: () => fill() }, el('option', { value: '' }, t('allCategories')), CATEGORIES.map((c) => el('option', { value: c }, t(c))));
  const fill = () => {
    const items = state.catalog
      .filter((i) => usable(i) && (!select.value || i.category === select.value) && most(i) > (set.lines.find((l) => l.id === i.id)?.qty || 0))
      .sort((a, b) => a.price - b.price);
    box.replaceChildren(optionList(items, t('add'), add, t('noItems')));
  };
  const add = (item) => {
    close();
    if (addUnit(set, item) && !findProblems(state.room, set.placements).size) toast(t('added', { name: item.name }));
  };
  const online = button(t('searchOnline'), () => openOnline({ items: setItems(set), label: t('add'), choose: add }), { id: 'add-online' });
  const close = openDialog(t('addItem'), el('div', {}, el('div', { className: 'add-tools' }, select, online), box));
  fill();
}

/* ---------- exports ---------- */

const roomTitle = (room) => (room.type === 'other' && room.name ? isolate(room.name) : t(room.type));
const roomText = () => {
  const { room } = state;
  return t('roomLine', { type: roomTitle(room), size: formatSize({ w: room.length, d: room.width, h: room.height }) });
};
const today = () => new Date().toLocaleDateString(document.documentElement.lang === 'he' ? 'he-IL' : 'en-GB');

async function printQuote(set) {
  toast(t('preparing'), 3000);
  const byId = itemsById();
  const scene = await hooks.viewer()?.capture(true);
  const cells = (l) => {
    const i = byId.get(l.id);
    return el('tr', {}, el('td', {}, photoImg(i)), el('td', {}, el('bdi', {}, i.name), i.online ? [' (', el('bdi', {}, i.shop), ')'] : null), el('td', { className: 'num' }, formatSize(i)), el('td', { className: 'num' }, formatMoney(i.price)), el('td', { className: 'num' }, String(l.qty)), el('td', { className: 'num' }, formatMoney(i.price * l.qty)));
  };
  const sheet = $('quote');
  sheet.replaceChildren(
    el('header', {}, el('h1', {}, t('quoteTitle')), el('span', {}, today())),
    el('p', {}, roomText()),
    ...(scene ? [el('img', { className: 'scene', src: scene, alt: '' })] : []),
    el('table', {}, el('thead', {}, el('tr', {}, ['photo', 'name', 'sizeHead', 'unitPrice', 'qty', 'sum'].map((k) => el('th', {}, t(k))))),
      el('tbody', {}, priced(set).map(cells)),
      el('tfoot', {}, el('tr', {}, el('td', { colSpan: 5 }, t('total')), el('td', { className: 'num' }, formatMoney(total(set)))))),
  );
  const drawn = set.lines.filter((l) => byId.get(l.id).extra).map((l) => isolate(byId.get(l.id).name));
  if (drawn.length) sheet.append(el('p', {}, t('illustration', { names: drawn.join(', ') })));
  await settle([...sheet.querySelectorAll('img')]);
  window.print();
}

// Only what is for sale. Pieces drawn for illustration have no price.
function priced(set) {
  const byId = itemsById();
  return set.lines.filter((l) => !byId.get(l.id).extra);
}

async function saveScreenshot() {
  const blob = await hooks.viewer()?.capture();
  if (blob) saveFile(blob, 'room.png');
  else toast(t('no3d'));
}

export function whatsappText(set) {
  const byId = itemsById();
  return [
    `*${roomText()}*`,
    ...priced(set).map((l) => {
      const i = byId.get(l.id);
      return `• ${i.name}${i.online ? ` (${i.shop})` : ''}${l.qty > 1 ? ` ×${l.qty}` : ''}, ${formatSize(i)}, ${formatMoney(i.price * l.qty)}`;
    }),
    `*${t('total')}: ${formatMoney(total(set))}*`,
  ].join('\n');
}

async function copyWhatsapp(set) {
  const text = whatsappText(set);
  try {
    await navigator.clipboard.writeText(text);
    toast(t('copied'));
  } catch {
    const area = el('textarea', { rows: 12, readOnly: true, value: text, 'aria-label': t('summary'), className: 'copy' });
    openDialog(t('summary'), el('div', {}, el('p', {}, t('copyFailed')), area));
    area.select();
  }
}

/* ---------- panel ---------- */

function noticeText(n) {
  return t(n.key, Object.fromEntries(Object.entries(n.values || {}).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => t(x)).join(', ') : typeof v === 'number' ? formatMoney(v) : v])));
}

export function renderResults(root) {
  const set = activeSet();
  const byId = itemsById();
  const head = el('div', { className: 'panel-head' }, el('h2', { dir: 'auto' }, roomTitle(state.room)), set ? button(t('roomColors'), hooks.editColors, { className: 'quiet', id: 'room-colors' }) : null, button(t('editRoom'), hooks.editRoom, { className: 'quiet', id: 'edit-room' }));
  const notices = state.notices.length ? [el('div', { className: 'note' }, state.notices.map((n) => el('div', {}, el('p', {}, noticeText(n)), n.find && set ? button(t('findMore', { kind: t(n.find) }), () => findOnline(set, n.find), { className: 'quiet', 'data-find': n.find }) : null,
    n.find && !state.room.unlimited ? button(t('useUnlimited'), hooks.goUnlimited, { className: 'quiet', 'data-unlimited': n.find }) : null)))] : [];

  if (!set) {
    root.replaceChildren(head, el('div', { className: 'scroll' }, el('p', { className: 'note bad', role: 'alert' }, state.problem === 'missing' ? t('missingKinds', { kinds: state.missing.map((r) => t(r)).join(', ') }) : t('noSpace')), ...notices));
    return;
  }

  const keep = root.dataset.tab === state.active ? root.querySelector('.scroll')?.scrollTop || 0 : 0;
  root.dataset.tab = state.active;
  const { budget } = state.room;
  const sum = total(set);
  const low = state.problem === 'budget';
  const problems = findProblems(state.room, set.placements);

  const tabs = low ? null : el('div', { className: 'tabs', role: 'tablist' }, TIERS.map((tier) => button([t(tier), el('span', {}, formatMoney(total(state.sets[tier])))], () => {
    state.active = tier;
    state.selected = null;
    changed();
    $(`tab-${tier}`)?.focus();
  }, { id: `tab-${tier}`, role: 'tab', 'aria-selected': String(tier === state.active), 'aria-controls': 'set-lines', tabIndex: tier === state.active ? 0 : -1, onkeydown: (e) => {
    const step = { ArrowLeft: document.dir === 'rtl' ? 1 : -1, ArrowRight: document.dir === 'rtl' ? -1 : 1 }[e.key];
    if (step) $(`tab-${TIERS[(TIERS.indexOf(tier) + step + 3) % 3]}`).click();
  } })));

  const left = budget - sum;
  const sums = el('dl', { className: 'sums', 'aria-live': 'polite' },
    el('div', {}, el('dt', {}, t('total')), el('dd', { id: 'sum-total' }, formatMoney(sum))),
    el('div', {}, el('dt', {}, t('budget')), el('dd', { id: 'sum-budget' }, formatMoney(budget))),
    el('div', {}, el('dt', {}, t(left < 0 ? 'over' : 'left_')), el('dd', { id: 'sum-left', className: left < 0 ? 'over' : '' }, formatMoney(Math.abs(left)))));

  const banners = [];
  if (set.source === 'cheapest') {
    if (low) banners.push(el('p', { className: 'note bad', role: 'alert' }, t('budgetLow', { total: formatMoney(set.floor), gap: formatMoney(set.floor - budget) })));
    else banners.push(el('p', { className: 'note' }, t('tierLow', { total: formatMoney(set.floor), cap: formatMoney(tierCap(state.active, budget)) })));
  }
  if (set.tight) banners.push(el('p', { className: 'note' }, t('tight')));

  const line = (l) => {
    const i = byId.get(l.id);
    const units = set.placements.filter((p) => p.item.id === l.id);
    const bad = units.map((p) => problems.get(p.uid)).find(Boolean);
    return el('li', {},
      button(photoImg(i), () => select(units[0]?.uid), { className: 'pic', 'aria-label': t('showItem', { name: i.name }) }),
      el('h3', {}, el('bdi', {}, i.name)),
      el('div', { className: 'meta' }, el('span', {}, formatSize(i)), i.extra ? el('span', {}, t('notPriced')) : el('strong', {}, formatMoney(i.price * l.qty))),
      l.reason ? el('p', { className: 'reason' }, l.reason[document.documentElement.lang] || l.reason.he || l.reason.en) : null,
      i.online ? shopLink(i) : null,
      !i.online && !i.extra && l.qty > i.stock ? el('p', { className: 'reason' }, t('inStock', { have: String(i.stock) })) : null,
      bad ? el('p', { className: 'problem' }, t(PROBLEM_TEXT[bad])) : null,
      el('div', { className: 'controls' },
        el('div', { className: 'step' },
          button('−', () => removeUnit(set, units.at(-1).uid), { 'aria-label': `${t('less')} ${i.name}`, disabled: l.qty <= 1 }),
          el('output', {}, String(l.qty)),
          button('+', () => addUnit(set, i), { 'aria-label': `${t('more')} ${i.name}`, disabled: l.qty >= most(i) })),
        i.category === 'decor' ? null : button(t('swap'), () => openSwap(set, l.id), { 'data-swap': l.id }),
        button(t('remove'), () => removeLine(set, l.id), { className: 'quiet' })));
  };

  root.replaceChildren(...[
    head, tabs, sums,
    el('div', { className: 'scroll', id: 'set-lines', role: 'tabpanel' }, notices, banners,
      set.lines.length ? el('ul', { className: 'lines' }, set.lines.map(line)) : el('p', {}, t('emptySet')),
      button(t('addItem'), () => openAdd(set), { id: 'add-item' })),
    el('div', { className: 'foot' }, el('div', { className: 'exports' },
      button(t('quote'), () => printQuote(set), { id: 'export-quote', disabled: !priced(set).length }),
      button(t('screenshot'), saveScreenshot, { id: 'export-shot' }),
      button(t('whatsapp'), () => copyWhatsapp(set), { id: 'export-whatsapp', disabled: !priced(set).length }))),
  ].filter(Boolean));
  root.querySelector('.scroll').scrollTop = keep;
}

export function select(uid) {
  state.selected = uid || null;
  hooks.viewer()?.select(state.selected);
  renderCard();
}

export function renderCard() {
  const card = $('card');
  const set = activeSet();
  const p = !state.editing && set?.placements.find((i) => i.uid === state.selected);
  card.hidden = !p;
  if (!p) return card.replaceChildren();
  const bad = findProblems(state.room, set.placements).get(p.uid);
  card.replaceChildren(photoImg(p.item), el('div', { className: 'body' },
    el('h3', {}, el('bdi', {}, p.item.name)),
    el('div', { className: 'row' }, el('span', {}, formatSize(p.item)), p.item.extra ? el('span', {}, t('notPriced')) : el('strong', {}, formatMoney(p.item.price))),
    bad ? el('p', { className: 'problem', role: 'alert' }, t(PROBLEM_TEXT[bad])) : null),
  el('div', { className: 'actions' },
      button(t('rotate'), () => rotateUnit(set, p.uid), { id: 'card-rotate' }), p.item.category === 'decor' ? null : button(t('swap'), () => openSwap(set, p.item.id)),
      button(t('remove'), () => removeUnit(set, p.uid)), button(t('close'), () => select(null))));
}
