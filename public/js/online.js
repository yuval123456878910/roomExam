import { button, el, openDialog, toast } from './dom.js';
import { api } from './api.js';
import { t } from './i18n.js';
import { state } from './state.js';
import { CATEGORIES, formatMoney, formatSize, parsePrice } from './shared/domain.js';
import { fitsRoom } from './shared/layout.js';

// True when Gemini works. Otherwise says why not.
export function aiReady() {
  if (state.ai.working) return true;
  openDialog(t('modeTitle'), el('p', {}, t(state.ai.configured ? 'needAiBroken' : 'needAiMissing')));
  return false;
}

export const pieces = (items) => items.slice(0, 24).map(({ category, color, style }) => ({ category, color, style }));

export const shopLink = (item) => el('a', { href: item.link, target: '_blank', rel: 'noopener noreferrer' }, el('bdi', {}, item.shop));

// Google asks that its search suggestions appear with the results, as it made them.
// A shadow root keeps its styles and ours apart, and scripts in it never run.
function googleSuggestions(html) {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const host = el('div', { className: 'google' });
  const root = host.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = [...doc.querySelectorAll('style')].map((s) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(s.textContent);
    return sheet;
  });
  for (const n of doc.querySelectorAll('script, style, link, iframe, object, form, base, meta')) n.remove();
  for (const a of doc.querySelectorAll('a')) {
    if (!/^https:\/\//i.test(a.getAttribute('href') || '')) a.removeAttribute('href');
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  root.append(...doc.body.childNodes);
  return host;
}

// Asks for whatever the page did not state, and lets the salesperson correct the rest.
function confirmItem(found, label, choose) {
  const error = el('p', { className: 'field-error', role: 'alert' });
  const field = (key, name, value) => {
    const input = el('input', { id: `online-${key}`, type: 'number', inputMode: 'decimal', min: '0', step: 'any', value: value === null ? '' : String(value) });
    return { input, box: el('div', {}, el('label', { htmlFor: input.id }, t(name)), input) };
  };
  const price = field('price', 'itemPrice', found.price === null ? null : found.price / 100);
  const sides = [['w', 'width'], ['d', 'depth'], ['h', 'height']].map(([k, name]) => [k, field(k, name, found[k])]);
  const submit = (e) => {
    e.preventDefault();
    const cost = parsePrice(price.input.value).value;
    const size = Object.fromEntries(sides.map(([k, f]) => [k, Number(f.input.value)]));
    const bad = [cost ? null : price.input, ...sides.map(([k, f]) => (size[k] >= 1 && size[k] <= 1000 ? null : f.input))].filter(Boolean);
    for (const f of [price, ...sides.map(([, s]) => s)]) f.input.toggleAttribute('aria-invalid', false);
    for (const input of bad) input.setAttribute('aria-invalid', 'true');
    const item = { ...found, ...size, price: cost, stock: null, photo: '', online: true };
    if (bad.length) error.textContent = t('itemNeeds');
    else if (!fitsRoom(item, state.room)) error.textContent = t('itemTooBig');
    else {
      close();
      item.id = `W${Date.now().toString(36)}`;
      state.online.push(item);
      return choose(item);
    }
    (bad[0] || sides[0][1].input).focus();
  };
  const close = openDialog(found.name, el('form', { className: 'form online-form', noValidate: true, onsubmit: submit },
    el('p', {}, t('checkPage'), ' ', shopLink(found)),
    price.box, el('div', { className: 'trio' }, sides.map(([, f]) => f.box)), error,
    el('button', { type: 'submit', className: 'primary' }, label)));
}

// category is fixed when swapping. choose(item) gets a complete item.
export function openOnline({ category = '', items, label, choose }) {
  if (!aiReady()) return;
  const out = el('div', { role: 'status' });
  const kind = el('select', { id: 'online-kind' }, CATEGORIES.map((c) => el('option', { value: c }, t(c))));
  kind.value = category || 'sofa';
  kind.disabled = Boolean(category);
  const query = el('input', { id: 'online-query', maxLength: 120, autocomplete: 'off' });
  const go = el('button', { type: 'submit', className: 'primary' }, t('search'));

  const search = async (e) => {
    e.preventDefault();
    go.disabled = true;
    out.replaceChildren(el('p', {}, t('searchingOnline')));
    try {
      const reply = await api('online', { room: state.room, category: kind.value, query: query.value, pieces: pieces(items) });
      out.replaceChildren(...[
        reply.items.length ? el('ul', { className: 'options online' }, reply.items.map((f) => el('li', {},
          el('div', {}, el('h3', {}, el('bdi', {}, f.name)),
            el('div', { className: 'meta' }, el('strong', {}, f.price === null ? t('noPrice') : formatMoney(f.price)), el('span', {}, f.w && f.d && f.h ? formatSize(f) : t('noSize')), f.color ? el('span', {}, f.color) : null),
            shopLink(f)),
          button(t('pick'), () => confirmItem(f, label, choose))))) : el('p', {}, t('noOnline')),
        googleSuggestions(reply.suggestions),
      ].filter(Boolean));
    } catch (err) {
      out.replaceChildren(el('p', {}, t(err.code === 'too_many' ? 'onlineLimit' : 'onlineDown')));
    }
    go.disabled = false;
  };
  openDialog(t('searchOnline'), el('div', {}, el('form', { className: 'online-search', onsubmit: search },
    el('div', {}, el('label', { htmlFor: 'online-kind' }, t('category')), kind),
    el('div', {}, el('label', { htmlFor: 'online-query' }, t('onlineQuery')), query), go), out));
  query.focus();
}
