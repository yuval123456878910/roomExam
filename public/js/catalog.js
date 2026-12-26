import { $, button, el, saveFile, toast } from './dom.js';
import { api } from './api.js';
import { lang, t } from './i18n.js';
import { saveState, state } from './state.js';
import { addPhotoFiles, clearPhotos, missingPhotos, photoImg, photosForAi } from './photos.js';
import { samplePhotoFiles, sampleSheet } from './samples.js';
import { CATEGORIES, FIELDS, REQUIRED_FIELDS, buildCatalog, clean, formatMoney, formatSize, guessCategory, guessMapping, resolveColor } from './shared/domain.js';

const MAX_ROWS = 2000;
const PAGE = 60;
let pending = null; // a parsed file waiting for column mapping
let busy = false;
let query = '';
let shown = PAGE;
let onChange = () => {};
export const onCatalogChange = (fn) => {
  onChange = fn;
};

const XLSX = () => window.XLSX;
const list = (names) => (names.length > 4 ? `${names.slice(0, 4).join(', ')}…` : names.join(', '));

/* ---------- reading files ---------- */

function decodeCsv(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1255').decode(buffer); // what Hebrew Excel writes for plain CSV
  }
}

function readTable(book) {
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name];
    if (!sheet['!ref']) continue;
    const top = XLSX().utils.decode_range(sheet['!ref']).s.r;
    const rows = XLSX().utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '', blankrows: true });
    // The header is the row, among the first ten, that names the most known columns.
    let head = -1;
    let score = 0;
    rows.slice(0, 10).forEach((r, i) => {
      const n = Object.keys(guessMapping(r.map(String))).length;
      if (n > score) [head, score] = [i, n];
    });
    if (head < 0) head = rows.findIndex((r) => r.some((c) => clean(c)));
    if (head < 0) continue;
    const headers = Array.from(rows[head], (h) => clean(h, 60));
    const body = rows.slice(head + 1);
    if (!body.some((r) => r.some((c) => clean(c)))) continue;
    return { headers, rows: body.slice(0, MAX_ROWS), firstLine: top + head + 2, cut: body.length > MAX_ROWS };
  }
  return null;
}

async function openSheet(file) {
  if (!file) return;
  if (file.size > 10_000_000) return toast(t('bigFile'));
  const csv = /\.csv$/i.test(file.name);
  if (!csv && !/\.xlsx$/i.test(file.name)) return toast(t('badFile'));
  let table;
  try {
    const buffer = await file.arrayBuffer();
    const book = csv ? XLSX().read(decodeCsv(buffer), { type: 'string', raw: true }) : XLSX().read(buffer, { type: 'array' });
    table = readTable(book);
  } catch {
    return toast(t('badFile'));
  }
  if (!table) return toast(t('noRows'));
  if (table.cut) toast(t('tooManyRows'));
  pending = { ...table, mapping: guessMapping(table.headers) };
  render();
}

async function finishImport({ items, invalid }, { keepPhotos = false } = {}) {
  pending = null;
  query = '';
  shown = PAGE;
  if (!keepPhotos) clearPhotos();
  Object.assign(state, { catalog: items, invalid, online: [], coloring: false, sets: null, problem: null, notices: [], editing: true, selected: null });
  Object.assign(state.room, { must: { categories: [], ids: [] }, wishes: [], extras: [], words: '' });
  if (!items.some((i) => i.style === state.room.style)) state.room.style = '';
  commit();
  await suggestCategories();
}

function commit() {
  saveState();
  onChange();
  render();
}

async function suggestCategories() {
  const open = state.catalog.filter((i) => !i.category);
  if (!open.length) return;
  busy = true;
  render();
  if (state.ai.working) {
    for (let i = 0; i < open.length; i += 20) {
      const batch = open.slice(i, i + 20);
      try {
        const { categories } = await api('categories', { items: batch.map(({ id, name }) => ({ id, name })), images: await photosForAi(batch, 20) });
        for (const item of batch) if (categories[item.id] && !item.category) Object.assign(item, { category: categories[item.id], categorySource: 'suggested' });
      } catch {
        break; // the name rules below cover the rest
      }
    }
  }
  for (const item of open) {
    if (item.category) continue;
    const guess = guessCategory(item.name);
    if (guess) Object.assign(item, { category: guess, categorySource: 'suggested' });
  }
  busy = false;
  commit();
}

async function loadSample() {
  busy = true;
  render();
  const [headers, ...rows] = sampleSheet(lang);
  const result = buildCatalog(rows, guessMapping(headers));
  clearPhotos();
  await addPhotoFiles(await samplePhotoFiles(), result.items);
  busy = false;
  await finishImport(result, { keepPhotos: true });
}

async function takePhotos(files) {
  if (!files.length) return;
  const r = await addPhotoFiles(files, state.catalog);
  const parts = [t('photosMatched', { n: r.matched })];
  if (r.unmatched.length) parts.push(t('photosUnmatched', { names: list(r.unmatched) }));
  if (r.failed.length) parts.push(t('photosFailed', { names: list(r.failed) }));
  if (r.full) parts.push(t('storageFull'));
  toast(parts.join(' '), 8000);
  commit();
  // A photo can settle what the name alone could not.
  if (r.matched && state.catalog.some((i) => !i.category)) await suggestCategories();
}

function download(count, name) {
  const sheet = XLSX().utils.aoa_to_sheet(sampleSheet(lang, count));
  sheet['!cols'] = [30, 26, 10, 16, 14, 16, 8, 14].map((wch) => ({ wch }));
  const book = XLSX().utils.book_new();
  book.Workbook = { Views: [{ RTL: lang === 'he' }] };
  XLSX().utils.book_append_sheet(book, sheet, t('catalogTitle'));
  saveFile(new Blob([XLSX().write(book, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name);
}

/* ---------- screens ---------- */

const filePicker = (label, accept, multiple, handler, primary) =>
  el('label', { className: primary ? 'file primary' : 'file' }, label,
    el('input', { type: 'file', accept, multiple, onchange: (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      handler(files);
    } }));
const sheetPicker = (label, primary) => filePicker(label, '.xlsx,.csv', false, ([f]) => openSheet(f), primary);
const templateButton = () => button(t('template'), () => download(3, 'catalog-template.xlsx'));

function emptyScreen() {
  return el('div', { className: 'empty' },
    el('h1', {}, t('emptyCatalog')), el('p', {}, t('emptyCatalogText')),
    el('div', { className: 'inline' }, sheetPicker(t('upload'), true), button(t('useSample'), loadSample, { id: 'use-sample' }), templateButton()));
}

function mappingScreen() {
  const { headers, rows, mapping } = pending;
  const sample = (col) => (col === undefined ? '' : rows.map((r) => clean(r[col], 60)).find(Boolean) || '');
  const warning = el('p', { className: 'field-error', role: 'alert' });
  const body = FIELDS.map((field) => {
    const example = el('td', { dir: 'auto' }, sample(mapping[field]));
    const select = el('select', { id: `map-${field}`, onchange: (e) => {
      if (e.target.value === '') delete mapping[field];
      else mapping[field] = Number(e.target.value);
      example.textContent = sample(mapping[field]);
    } }, el('option', { value: '' }, t('notInFile')),
    headers.map((h, i) => (h || sample(i) ? el('option', { value: String(i) }, h || `#${i + 1}`) : null)));
    select.value = mapping[field] === undefined ? '' : String(mapping[field]);
    return el('tr', {}, el('td', {}, el('label', { htmlFor: `map-${field}` }, t(field === 'style' ? 'styleHead' : field) + (REQUIRED_FIELDS.includes(field) ? ' *' : ''))), el('td', {}, select), example);
  });
  return el('div', { className: 'mapping' }, el('h1', {}, t('mapTitle')),
    el('div', { className: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['field', 'column', 'example'].map((k) => el('th', {}, t(k))))), el('tbody', {}, body))),
    warning,
    el('div', { className: 'inline' },
      button(t('import'), () => {
        const missing = REQUIRED_FIELDS.filter((f) => mapping[f] === undefined);
        if (missing.length) {
          warning.textContent = t('needColumns', { fields: missing.map((f) => t(f)).join(', ') });
          return;
        }
        finishImport(buildCatalog(pending.rows, mapping, pending.firstLine));
      }, { className: 'primary', id: 'import' }),
      button(t('cancel'), () => {
        pending = null;
        render();
      })));
}

function productRow(item) {
  const color = resolveColor(item.color);
  const select = el('select', { 'aria-label': `${t('category')}: ${item.name}`, onchange: (e) => {
    Object.assign(item, { category: e.target.value, categorySource: 'staff' });
    // Existing sets may rest on the old category.
    Object.assign(state, { sets: null, problem: null, notices: [], editing: true, selected: null });
    saveState();
    onChange();
    row.className = item.stock ? '' : 'out';
    renderNotes();
  } }, item.category ? null : el('option', { value: '', disabled: true }, t('chooseCategory')), CATEGORIES.map((c) => el('option', { value: c }, t(c))));
  select.value = item.category || '';
  const row = el('tr', { className: [item.stock ? '' : 'out', item.category ? (item.categorySource === 'suggested' ? 'suggested' : '') : 'unset'].join(' ').trim() },
    el('td', {}, photoImg(item, renderNotes)), el('td', {}, el('bdi', {}, item.name)),
    el('td', { className: 'num' }, formatMoney(item.price)), el('td', { className: 'num' }, formatSize(item)),
    el('td', {}, item.color ? [color.known ? el('span', { className: 'dot', css: { '--c': color.hex } }) : null, item.color] : ''),
    el('td', {}, item.style), el('td', { className: 'num' }, String(item.stock)), el('td', {}, select));
  return row;
}

function renderNotes() {
  const box = $('catalog-notes');
  if (!box) return;
  const unset = state.catalog.filter((i) => !i.category).length;
  const photos = missingPhotos(state.catalog);
  const text = [
    busy ? t('suggesting') : null,
    !busy && state.catalog.some((i) => i.categorySource === 'suggested') ? t('suggested') : null,
    !busy && unset ? t('unset', { n: unset }) : null,
    photos ? `${t('photosMissing', { n: photos })}. ${t('photosMissingHint')}` : null,
  ].filter(Boolean);
  box.replaceChildren(...(text.length ? [el('div', { className: 'note' }, text.map((x) => el('p', {}, x)))] : []));
}

function listScreen() {
  const body = el('tbody');
  const more = button(t('showMore'), () => {
    shown += PAGE;
    fill();
  }, { className: 'more' });
  const none = el('p', { className: 'more' }, t('noMatch'));
  const fill = () => {
    const q = query.trim().toLowerCase();
    const found = state.catalog.filter((i) => !q || `${i.name} ${i.color} ${i.style} ${i.category ? t(i.category) : ''}`.toLowerCase().includes(q));
    found.sort((a, b) => Number(Boolean(a.category)) - Number(Boolean(b.category)));
    body.replaceChildren(...found.slice(0, shown).map(productRow));
    more.hidden = found.length <= shown;
    none.hidden = found.length > 0;
  };
  fill();
  return el('div', {},
    el('div', { className: 'toolbar' }, el('h1', {}, t('catalogTitle')),
      el('input', { type: 'search', placeholder: t('search'), 'aria-label': t('search'), value: query, oninput: (e) => {
        query = e.target.value;
        shown = PAGE;
        fill();
      } }),
      filePicker(t('uploadPhotos'), 'image/*', true, takePhotos), sheetPicker(t('replaceSheet')), templateButton(),
      button(t('sampleFile'), () => download(undefined, 'sample-catalog.xlsx')),
      button(t('buildRoom'), () => document.querySelector('[data-view=room]').click(), { className: 'primary' })),
    el('div', { id: 'catalog-notes' }), invalidBlock(),
    el('div', { className: 'table-wrap' }, el('table', {}, el('thead', {}, el('tr', {}, ['photo', 'name', 'price', 'sizeHead', 'color', 'style', 'stock', 'category'].map((k) => el('th', {}, t(k === 'style' ? 'styleHead' : k))))), body)), none, more);
}

function invalidBlock() {
  if (!state.invalid.length) return null;
  return el('details', { className: 'invalid', open: state.invalid.length <= 8 }, el('summary', {}, t('invalidRows', { n: state.invalid.length })),
    el('ul', {}, state.invalid.slice(0, 200).map((r) => el('li', {}, `${t('row', { n: r.line })}, ${r.name || t('noName')}: ${r.reasons.map((x) => t(x)).join(', ')}`))));
}

export function render() {
  const root = $('view-catalog');
  if (pending) root.replaceChildren(mappingScreen());
  else if (!state.catalog.length) root.replaceChildren(...[state.invalid.length ? invalidBlock() : null, busy ? el('p', {}, t('building_')) : emptyScreen()].filter(Boolean));
  else {
    root.replaceChildren(listScreen());
    renderNotes();
  }
}

