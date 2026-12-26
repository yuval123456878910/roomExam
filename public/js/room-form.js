import { $, button, el } from './dom.js';
import { t } from './i18n.js';
import { saveState, state } from './state.js';
import { CATEGORIES, ROOM_TYPES, WALLS } from './shared/domain.js';
import { wallLength } from './shared/layout.js';

const SWATCHES = ['#ffffff', '#e9e2d6', '#cbc4b5', '#c7b3b3', '#999896', '#8f5956'];
let open = {}; // which <details> stay open between renders

export function roomErrors(room) {
  const ok = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
  const errors = {};
  if (!ok(room.length, 100, 2000)) errors.length = t('badLength');
  if (!ok(room.width, 100, 2000)) errors.width = t('badWidth');
  if (!ok(room.height, 180, 600)) errors.height = t('badHeight');
  if (!ok(room.budget, 100, 1_000_000_000)) errors.budget = t('badBudget');
  if (!errors.length && !errors.width && [...room.doors, ...room.windows].some((o) => !ok(o.offset, 0, 2000) || !ok(o.width, 30, 600) || o.offset + o.width > wallLength(room, o.wall))) errors.openings = t('badOpening');
  return errors;
}

export function renderRoomForm(root, { changed, build }) {
  const { room } = state;
  const error = el('p', { className: 'field-error', role: 'alert', id: 'room-error' });
  const update = () => {
    saveState();
    changed();
  };
  const redraw = () => {
    update();
    renderRoomForm(root, { changed, build });
  };

  const number = (key, scale = 1) => {
    const input = el('input', { id: `room-${key}`, type: 'number', inputMode: 'decimal', min: '0', value: Number.isFinite(room[key]) ? String(room[key] / scale) : '', oninput: (e) => {
      room[key] = e.target.value === '' ? NaN : Math.round(Number(e.target.value) * scale);
      input.removeAttribute('aria-invalid');
      error.textContent = '';
      update();
    } });
    return el('div', {}, el('label', { htmlFor: input.id }, t(key)), key === 'budget' ? el('div', { className: 'money' }, input) : input);
  };

  const picker = el('input', { type: 'color', id: 'wall-color', value: room.wallColor, 'aria-label': t('otherColor'), oninput: (e) => {
    room.wallColor = e.target.value;
    for (const s of swatches) s.setAttribute('aria-pressed', 'false');
    update();
  } });
  const swatches = SWATCHES.map((c) => button('', () => {
    room.wallColor = c;
    redraw();
  }, { className: 'swatch', css: { '--c': c }, 'aria-label': c, 'aria-pressed': String(room.wallColor === c) }));

  const opening = (kind, o) => {
    const field = (key, label) => {
      const id = `o-${kind}-${room[kind].indexOf(o)}-${key}`;
      return el('div', {}, el('label', { htmlFor: id }, t(label)), el('input', { id, type: 'number', inputMode: 'decimal', min: '0', value: String(o[key]), oninput: (e) => {
        o[key] = e.target.value === '' ? NaN : Number(e.target.value);
        update();
      } }));
    };
    const id = `o-${kind}-${room[kind].indexOf(o)}-wall`;
    const wall = el('select', { id, onchange: (e) => {
      o.wall = e.target.value;
      update();
    } }, WALLS.map((w) => el('option', { value: w }, t(w))));
    wall.value = o.wall;
    return el('div', { className: 'opening' }, el('div', {}, el('label', { htmlFor: id }, t(kind === 'doors' ? 'door' : 'window')), wall), field('offset', 'fromCorner'), field('width', 'openingWidth'),
      button('×', () => {
        room[kind].splice(room[kind].indexOf(o), 1);
        redraw();
      }, { 'aria-label': t('remove') }));
  };
  const addOpening = (kind, value) => () => {
    room[kind].push(value);
    redraw();
  };

  const styles = [...new Set(state.catalog.map((i) => i.style).filter(Boolean))].sort();
  const style = el('select', { id: 'room-style', onchange: (e) => {
    room.style = e.target.value;
    update();
  } }, el('option', { value: '' }, t('anyStyle')), styles.map((s) => el('option', { value: s }, s)));
  style.value = room.style;

  const names = new Map(state.catalog.map((i) => [i.id, i.name]));
  const must = el('select', { id: 'room-must', onchange: (e) => {
    const [kind, value] = e.target.value.split(':');
    const target = kind === 'c' ? room.must.categories : room.must.ids;
    if (!target.includes(value) && room.must.ids.length < 12) target.push(value);
    redraw();
    $('room-must')?.focus();
  } }, el('option', { value: '' }, t('choose')),
  el('optgroup', { label: t('categories') }, CATEGORIES.map((c) => el('option', { value: `c:${c}` }, t(c)))),
  el('optgroup', { label: t('products') }, state.catalog.filter((i) => i.stock > 0 && i.category).map((i) => el('option', { value: `p:${i.id}` }, i.name))));
  const chip = (label, bucket, value) => button(label, () => {
    room.must[bucket] = room.must[bucket].filter((v) => v !== value);
    redraw();
  }, { 'aria-label': `${t('remove')} ${label}` });

  const more = (key, title, ...content) => el('details', { open: open[key], ontoggle: (e) => {
    open[key] = e.target.open;
  } }, el('summary', {}, title), content);

  const keep = root.querySelector('.scroll')?.scrollTop || 0;
  const submit = () => {
    const errors = roomErrors(room);
    const first = Object.keys(errors)[0];
    if (first) {
      error.textContent = Object.values(errors).join(' ');
      if (errors.openings) root.querySelector('details').open = true;
      const input = errors.openings && first === 'openings' ? root.querySelector('.opening input') : $(`room-${first}`);
      input?.setAttribute('aria-invalid', 'true');
      input?.focus();
      return;
    }
    build();
  };
  root.replaceChildren(
    el('div', { className: 'scroll' }, el('div', { className: 'form' },
      el('div', { className: 'choices', role: 'group', 'aria-label': t('roomType') }, ROOM_TYPES.map((type) => button(t(type), () => {
        room.type = type;
        redraw();
      }, { 'aria-pressed': String(room.type === type) }))),
      number('budget', 100),
      el('div', { className: 'trio' }, number('length'), number('width'), number('height')),
      el('div', {}, el('label', { htmlFor: 'wall-color' }, t('wallColor')), el('div', { className: 'colors' }, swatches, picker)),
      el('div', {}, el('label', { htmlFor: 'room-style' }, t('style')), style),
      el('div', {}, el('label', { htmlFor: 'room-must' }, t('mustHave')), must,
        room.must.categories.length + room.must.ids.length
          ? el('div', { className: 'chips' }, room.must.categories.map((c) => chip(t(c), 'categories', c)), room.must.ids.map((id) => chip(names.get(id) || id, 'ids', id)))
          : null),
      more('openings', t('doorsWindows'), room.doors.map((o) => opening('doors', o)), room.windows.map((o) => opening('windows', o)),
        el('div', { className: 'inline' },
          button(t('addDoor'), addOpening('doors', { wall: 'front', offset: 50, width: 90 }), { disabled: room.doors.length >= 4 }),
          button(t('addWindow'), addOpening('windows', { wall: 'left', offset: 100, width: 140, sill: 90 }), { disabled: room.windows.length >= 6 }))),
    )),
    el('div', { className: 'foot' }, error, button(t('build'), submit, { className: 'primary', id: 'build', disabled: !state.catalog.length })),
  );
  root.querySelector('.scroll').scrollTop = keep;
}
