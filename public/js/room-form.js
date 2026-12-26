import { maxQty } from './shared/online.js';
import { $, button, el, textBox } from './dom.js';
import { colorRow } from './colors.js';
import { t } from './i18n.js';
import { saveState, state } from './state.js';
import { CATEGORIES, ROOM_TYPES, WALLS, isolate } from './shared/domain.js';
import { wallLength } from './shared/layout.js';

let words = ''; // the room as the salesperson described it
let asked = ''; // the last text that was sent to the AI
let open = {}; // which <details> stay open between renders

export function roomErrors(room) {
  const ok = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
  const errors = {};
  if (room.type === 'other' && !room.name.trim()) errors.name = t('badName');
  if (!ok(room.length, 100, 2000)) errors.length = t('badLength');
  if (!ok(room.width, 100, 2000)) errors.width = t('badWidth');
  if (!ok(room.height, 180, 600)) errors.height = t('badHeight');
  if (!ok(room.budget, 100, 1_000_000_000)) errors.budget = t('badBudget');
  if (!errors.length && !errors.width && [...room.doors, ...room.windows].some((o) => !ok(o.offset, 0, 2000) || !ok(o.width, 30, 600) || o.offset + o.width > wallLength(room, o.wall))) errors.openings = t('badOpening');
  return errors;
}

const catalogStyles = () => [...new Set(state.catalog.map((i) => i.style).filter(Boolean))].sort();

export function renderRoomForm(root, { changed, build, describe }) {
  const { room } = state;
  const error = el('p', { className: 'field-error', role: 'alert', id: 'room-error' });
  const update = () => {
    saveState();
    changed();
  };
  const redraw = () => {
    update();
    renderRoomForm(root, { changed, build, describe });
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

  const styles = catalogStyles();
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
  el('optgroup', { label: t('products') }, state.catalog.filter((i) => maxQty(i, room.unlimited) > 0 && i.category).map((i) => el('option', { value: `p:${i.id}` }, i.name))));
  const chip = (label, bucket, value) => button(label, () => {
    room.must[bucket] = room.must[bucket].filter((v) => v !== value);
    redraw();
  }, { 'aria-label': `${t('remove')} ${label}` });

  // What the AI understood from the description, so it can be checked and taken out.
  const wish = (w) => {
    const label = [t(w.kind) + (w.fill ? `, ${t('fullWall')}` : w.qty > 1 ? ` ×${w.qty}` : ''), w.at && t({ center: 'inMiddle', table: 'nearTable' }[w.at] || w.at)].filter(Boolean).join(', ');
    return button(label, () => {
      room.wishes = room.wishes.filter((x) => x !== w);
      if (!room.wishes.length) room.words = '';
      redraw();
    }, { 'aria-label': `${t('remove')} ${label}` });
  };
  const extra = (x) => {
    const label = isolate(x.name) + (x.qty > 1 ? ` ×${x.qty}` : '');
    return button(label, () => {
      room.extras = room.extras.filter((o) => o !== x);
      redraw();
    }, { 'aria-label': `${t('remove')} ${label}` });
  };
  const more = (key, title, ...content) => el('details', { open: open[key], ontoggle: (e) => {
    open[key] = e.target.open;
  } }, el('summary', {}, title), content);

  const keep = root.querySelector('.scroll')?.scrollTop || 0;
  const ask = () => {
    asked = words.trim();
    describe(asked, styles.slice(0, 40));
  };
  const submit = () => {
    // Text that was typed but not read yet comes first, or the room would be the one from before.
    if (state.ai.working && words.trim() && words.trim() !== asked) return ask();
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
    const name = room.name.trim();
    // Furniture for a named room comes from the AI, unless the salesperson already said what goes in it.
    if (state.ai.working && room.type === 'other' && name !== room.suggested && (room.suggested || !room.wishes.length)) {
      forget();
      return describe(name, styles.slice(0, 40), true);
    }
    build();
  };
  // Furniture the AI suggested for one room does not belong in the next.
  const forget = () => {
    if (room.suggested) Object.assign(room, { wishes: [], suggested: '' });
  };
  const name = el('input', { id: 'room-name', type: 'text', maxLength: 40, autocomplete: 'off', value: room.name, placeholder: t('roomNameExample'), oninput: (e) => {
    room.name = e.target.value;
    name.removeAttribute('aria-invalid');
    error.textContent = '';
    update();
  } });
  root.replaceChildren(
    el('div', { className: 'scroll' }, el('div', { className: 'form' },
      el('form', { className: 'ask', onsubmit: (e) => {
        e.preventDefault();
        if (words.trim()) ask();
        else $('room-words').focus();
      } }, el('label', { htmlFor: 'room-words' }, t('describeRoom')),
      textBox({ id: 'room-words', rows: 3, maxLength: 600, value: words, placeholder: t('describeExample'), oninput: (e) => {
        words = e.target.value;
      } }), button(t('createRoom'), undefined, { type: 'submit', id: 'create-room', disabled: !state.catalog.length })),
      el('div', { className: 'choices', role: 'group', 'aria-label': t('roomType') }, ROOM_TYPES.map((type) => button(t(type), () => {
        if (room.type !== type) forget();
        room.type = type;
        redraw();
        if (type === 'other') $('room-name').focus();
      }, { 'aria-pressed': String(room.type === type) }))),
      room.type === 'other' ? el('div', {}, el('label', { htmlFor: 'room-name' }, t('roomName')), name) : null,
      number('budget', 100),
      el('label', { className: 'check' }, el('input', { type: 'checkbox', id: 'room-unlimited', checked: Boolean(room.unlimited), onchange: (e) => {
        room.unlimited = e.target.checked;
        redraw();
        $('room-unlimited').focus();
      } }), t('unlimited')),
      el('div', { className: 'trio' }, number('length'), number('width'), number('height')),
      colorRow('wallColor', update),
      colorRow('floorColor', update),
      el('div', {}, el('label', { htmlFor: 'room-style' }, t('style')), style),
      el('div', {}, el('label', { htmlFor: 'room-must' }, t('mustHave')), must,
        room.wishes.length + room.extras.length + room.must.categories.length + room.must.ids.length
          ? el('div', { className: 'chips' }, room.wishes.map(wish), room.extras.map(extra), room.must.categories.map((c) => chip(t(c), 'categories', c)), room.must.ids.map((id) => chip(names.get(id) || id, 'ids', id)))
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
