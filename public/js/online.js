import { button, el, openDialog, textBox, toast } from './dom.js';
import { api } from './api.js';
import { t } from './i18n.js';
import { state } from './state.js';
import { keepPhoto, photosForAi } from './photos.js';
import { asLink, linkShop } from './shared/online.js';
import { CATEGORIES, clean, formatMoney, formatSize, parsePrice } from './shared/domain.js';
import { fitsRoom } from './shared/layout.js';

// True when Gemini works. Otherwise says why not.
export function aiReady() {
  if (state.ai.working) return true;
  openDialog(t('modeTitle'), el('p', {}, t(state.ai.configured ? 'needAiBroken' : 'needAiMissing')));
  return false;
}

export const pieces = (items) => items.filter((i) => i.category !== 'decor').slice(0, 24).map(({ category, color, style }) => ({ category, color, style }));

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

function kindSelect(id, value) {
  const select = el('select', { id }, CATEGORIES.map((c) => el('option', { value: c }, t(c))));
  select.value = value;
  return select;
}

// Asks the AI how the product looks. Without an answer the item keeps the plain shape of its kind.
export async function addShape(item) {
  if (item.category === 'rug') return true; // flat either way
  const { name, category, w, d, h, color, style, look } = item;
  try {
    const images = (await photosForAi([item], 1, 384)).map((i) => ({ ...i, id: 'photo' }));
    item.shape = (await api('shape', { item: { name, category, w, d, h, color, style, look }, images })).shape || undefined;
  } catch { /* the plain shape is used */ }
  return Boolean(item.shape);
}

// Asks for whatever the page did not state, and lets the salesperson correct the rest.
function confirmItem(found, label, choose, anyKind = false) {
  const error = el('p', { className: 'field-error', role: 'alert' });
  const progress = el('p', { role: 'status' });
  const go = el('button', { type: 'submit', className: 'primary' }, label);
  const field = (key, name, value) => {
    const input = el('input', { id: `online-${key}`, type: 'number', inputMode: 'decimal', min: '0', step: 'any', value: value === null ? '' : String(value) });
    return { input, box: el('div', {}, el('label', { htmlFor: input.id }, t(name)), input) };
  };
  const sort = anyKind ? kindSelect('online-sort', found.category) : null;
  const title = found.name ? null : el('input', { id: 'online-name', type: 'text', maxLength: 120, autocomplete: 'off' });
  const photo = el('input', { id: 'online-photo', type: 'file', accept: 'image/*' });
  const price = field('price', 'itemPrice', found.price === null ? null : found.price / 100);
  const sides = [['w', 'width'], ['d', 'depth'], ['h', 'height']].map(([k, name]) => [k, field(k, name, found[k])]);
  const submit = async (e) => {
    e.preventDefault();
    if (go.disabled) return;
    const cost = parsePrice(price.input.value).value;
    const name = found.name || clean(title.value);
    const size = Object.fromEntries(sides.map(([k, f]) => [k, Number(f.input.value)]));
    const bad = [name ? null : title, cost ? null : price.input, ...sides.map(([k, f]) => (size[k] >= 1 && size[k] <= 1000 ? null : f.input))].filter(Boolean);
    for (const input of [title, price.input, ...sides.map(([, s]) => s.input)]) input?.removeAttribute('aria-invalid');
    for (const input of bad) input.setAttribute('aria-invalid', 'true');
    const item = { ...found, ...size, name, category: sort?.value || found.category, price: cost, stock: null, photo: '', online: true, id: `W${Date.now().toString(36)}` };
    error.textContent = bad.length ? t(name ? 'itemNeeds' : 'itemNeedsName') : fitsRoom(item, state.room) ? '' : t('itemTooBig');
    if (error.textContent) return (bad[0] || sides[0][1].input).focus();

    go.disabled = true;
    progress.textContent = t('shaping');
    if (photo.files[0]) {
      try {
        await keepPhoto(photo.files[0], `${item.id}.jpg`);
        item.photo = `${item.id}.jpg`;
      } catch {
        go.disabled = false;
        progress.textContent = '';
        error.textContent = t('photoUnreadable');
        return photo.focus();
      }
    }
    const shaped = await addShape(item);
    if (!form.isConnected || !form.closest('dialog').open) return; // closed while waiting
    close();
    state.online.push(item);
    choose(item);
    if (!shaped) toast(t('plainShape'));
  };
  const form = el('form', { className: 'form online-form', noValidate: true, onsubmit: submit },
    el('p', {}, t(found.name ? 'checkPage' : 'pageClosed'), ' ', shopLink(found)),
    sort && el('div', {}, el('label', { htmlFor: sort.id }, t('category')), sort),
    title && el('div', {}, el('label', { htmlFor: title.id }, t('itemName')), title),
    price.box, el('div', { className: 'trio' }, sides.map(([, f]) => f.box)),
    found.category === 'rug' ? null : el('div', {}, el('label', { htmlFor: photo.id }, t('shapePhoto')), photo),
    error, progress, go);
  const close = openDialog(found.name || t('searchOnline'), form);
}

// category is fixed when swapping. choose(item) gets a complete item.
export function openOnline({ category = '', items, label, choose }) {
  if (!aiReady()) return;
  const out = el('div', { role: 'status' });
  const kind = kindSelect('online-kind', category || 'sofa');
  kind.disabled = Boolean(category);
  const query = textBox({ id: 'online-query', rows: 1, maxLength: 2000 });
  const go = el('button', { type: 'submit', className: 'primary' }, t('search'));

  const search = async (e) => {
    e.preventDefault();
    const link = asLink(query.value);
    // A page the AI cannot open still gives a link, and the salesperson fills in the rest.
    const byHand = () => confirmItem({ name: '', category: kind.value, price: null, w: null, d: null, h: null, color: '', style: '', look: '', shop: linkShop(link), link }, label, choose, !category);
    go.disabled = true;
    out.replaceChildren(el('p', {}, t(link ? 'readingPage' : 'searchingOnline')));
    try {
      const reply = await api('online', { room: state.room, category: kind.value, pieces: pieces(items), ...(link ? { link, fixed: Boolean(category) } : { query: query.value.slice(0, 300) }) });
      if (!out.isConnected || !out.closest('dialog').open) return;
      if (link) return reply.items.length ? confirmItem(reply.items[0], label, choose) : byHand();
      out.replaceChildren(...[
        reply.items.length ? el('ul', { className: 'options online' }, reply.items.map((f) => el('li', {},
          el('div', {}, el('h3', {}, el('bdi', {}, f.name)),
            el('div', { className: 'meta' }, el('strong', {}, f.price === null ? t('noPrice') : formatMoney(f.price)), el('span', {}, f.w && f.d && f.h ? formatSize(f) : t('noSize')), f.color ? el('span', {}, f.color) : null),
            shopLink(f)),
          button(t('pick'), () => confirmItem(f, label, choose))))) : el('p', {}, t('noOnline')),
        googleSuggestions(reply.suggestions),
      ].filter(Boolean));
    } catch (err) {
      if (!out.isConnected || !out.closest('dialog').open) return;
      if (link && err.code !== 'too_many') return byHand();
      out.replaceChildren(el('p', {}, t(err.code === 'too_many' ? 'onlineLimit' : 'onlineDown')));
    }
    go.disabled = false;
  };
  openDialog(t('searchOnline'), el('div', {}, el('form', { className: 'online-search', onsubmit: search },
    el('div', {}, el('label', { htmlFor: 'online-kind' }, t('category')), kind),
    el('div', {}, el('label', { htmlFor: 'online-query' }, t('onlineQuery')), query), go), out));
  query.focus();
}
