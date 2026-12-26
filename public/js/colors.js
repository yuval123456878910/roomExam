import { $, button, el, toast } from './dom.js';
import { api } from './api.js';
import { t } from './i18n.js';
import { state } from './state.js';
import { aiReady, pieces } from './online.js';
import { FLOOR_COLORS, WALL_COLORS, checkColors, suggestColors } from './shared/colors.js';

const ROWS = { wallColor: { label: 'wallColor', swatches: WALL_COLORS, id: 'wall-color' }, floorColor: { label: 'floorColor', swatches: FLOOR_COLORS, id: 'floor-color' } };

// A row of swatches and a free picker for the walls or the floor.
export function colorRow(key, changed) {
  const { label, swatches, id } = ROWS[key];
  const { room } = state;
  const mark = () => list.forEach((s, n) => s.setAttribute('aria-pressed', String(room[key] === swatches[n])));
  const list = swatches.map((c) => button('', () => {
    room[key] = c;
    picker.value = c;
    mark();
    changed();
  }, { className: 'swatch', css: { '--c': c }, 'aria-label': `${t(label)} ${c}` }));
  const picker = el('input', { type: 'color', id, value: room[key], 'aria-label': `${t(label)}, ${t('otherColor')}`, oninput: (e) => {
    room[key] = e.target.value;
    mark();
    changed();
  } });
  mark();
  return el('div', {}, el('label', { htmlFor: id }, t(label)), el('div', { className: 'colors' }, list, picker));
}

let ideas = null; // from the AI, for this set only
let ideasFor = null;
let wish = '';
let busy = false;

// The colour panel beside the 3D room. Changes show at once.
export function renderColors(root, { set, items, changed, done }) {
  if (ideasFor !== set) {
    ideas = null;
    ideasFor = set;
  }
  const redraw = () => renderColors(root, { set, items, changed, done });
  const { room } = state;
  const pair = ({ wall, floor }) => button('', () => {
    Object.assign(room, { wallColor: wall, floorColor: floor });
    changed();
    redraw();
  }, { className: 'pair', css: { '--wall': wall, '--floor': floor }, 'aria-label': `${t('wallColor')} ${wall}, ${t('floorColor')} ${floor}`, 'aria-pressed': String(room.wallColor === wall && room.floorColor === floor) });

  const ask = async (e) => {
    e.preventDefault();
    if (busy || !aiReady()) return;
    busy = true;
    redraw();
    try {
      const reply = await api('colors', { room, pieces: pieces(items), wish });
      const good = checkColors(reply.colors);
      if (!good.length) throw new Error('empty');
      if (ideasFor === set) ideas = good;
    } catch (err) {
      toast(t(err.code === 'too_many' ? 'tooMany' : 'colorsDown'));
    }
    busy = false;
    if (state.coloring) redraw();
  };

  // The starting colours are remembered, so a suggestion does not vanish once it is chosen.
  set.colorIdeas ||= suggestColors(room, items);
  root.replaceChildren(
    el('div', { className: 'panel-head' }, el('h2', {}, t('roomColors')), button(t('done'), done, { className: 'quiet', id: 'colors-done' })),
    el('div', { className: 'scroll' }, el('div', { className: 'form' },
      colorRow('wallColor', changed),
      colorRow('floorColor', changed),
      el('div', {}, el('h3', {}, t('colorIdeas')), el('div', { className: 'pairs' }, (ideas || set.colorIdeas).map(pair))),
      el('form', { onsubmit: ask }, el('label', { htmlFor: 'color-wish' }, t('colorWish')),
        el('div', { className: 'ask' }, el('input', { id: 'color-wish', maxLength: 120, value: wish, autocomplete: 'off', oninput: (e) => {
          wish = e.target.value;
        } }), button(t(busy ? 'thinking' : 'askAi'), undefined, { type: 'submit', id: 'ask-colors', disabled: busy }))))),
  );
}
