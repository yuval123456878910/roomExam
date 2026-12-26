import { $, button, el, openDialog, toast } from './dom.js';
import { api } from './api.js';
import { addShape, aiReady } from './online.js';
import { applyPlan, readPlan } from './shared/describe.js';
import { applyLanguage, lang, t } from './i18n.js';
import { loadState, saveState, state } from './state.js';
import { photosForAi } from './photos.js';
import { onCatalogChange, render as renderCatalog } from './catalog.js';
import { renderColors } from './colors.js';
import { renderRoomForm, roomErrors } from './room-form.js';
import { activeSet, moveUnit, renderCard, renderResults, select, setHooks } from './results.js';
import { TIERS, arrange, checkSet, cheapestAsSet, fillWithRules, outline, prepare, shortlist, tierCap } from './shared/planner.js';
import { isolate } from './shared/domain.js';
import { extraItems } from './shared/wishes.js';
import { findProblems } from './shared/layout.js';

let viewer = null;
let building = ''; // the message key while the AI or the planner works

/* ---------- screen updates ---------- */

function refreshStage() {
  const box = $('stage-message');
  const set = state.editing ? null : activeSet();
  if (viewer) {
    if (!Object.keys(roomErrors({ ...state.room, budget: 100 })).length) viewer.setRoom(structuredClone(state.room));
    viewer.setItems(set?.placements || []);
    viewer.setProblems(set ? findProblems(state.room, set.placements) : new Map());
    viewer.select(state.editing ? null : state.selected);
  }
  const message = building ? [el('p', {}, t(building))]
    : !state.catalog.length ? [el('p', {}, t('needCatalog')), button(t('openCatalog'), () => show('catalog'), { className: 'primary' })]
      : !viewer ? [el('p', {}, t('no3d'))] : null;
  box.hidden = !message;
  box.replaceChildren(...(message || []));
  renderCard();
}

// A reason that praises the old wall colour is no longer true.
function dropWallReasons() {
  for (const set of Object.values(state.sets)) for (const l of set.lines) if (l.reason && /קיר|\bwall/i.test(`${l.reason.he} ${l.reason.en}`)) l.reason = null;
}

function refresh() {
  if (state.editing) renderRoomForm($('panel'), { changed: refreshStage, build: () => build(), describe });
  else if (state.coloring && activeSet()) {
    renderColors($('panel'), {
      set: activeSet(),
      items: activeSet().placements.map((p) => p.item),
      changed() {
        dropWallReasons();
        saveState();
        refreshStage();
      },
      done() {
        state.coloring = false;
        refresh();
        $('room-colors')?.focus();
      },
    });
  } else renderResults($('panel'));
  refreshStage();
}

function show(view) {
  state.view = view;
  $('view-room').hidden = view !== 'room';
  $('view-catalog').hidden = view !== 'catalog';
  for (const b of document.querySelectorAll('[data-view]')) {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  if (view === 'catalog') renderCatalog();
  else refresh();
}

function refreshMode() {
  $('mode').hidden = state.ai.working;
  $('mode').textContent = t('modeDemo');
}

/* ---------- building sets ---------- */

// Reads a description of the room with the AI, fills in the form and builds the sets.
// With roomOnly the text is just the name of a room, and the AI only says which furniture it needs.
async function describe(description, styles, roomOnly = false) {
  if (building || !aiReady()) return;
  building = 'planning';
  $('build').disabled = $('create-room').disabled = true;
  refreshStage();
  let done = null;
  try {
    const reply = await api('plan', { description, styles, roomOnly });
    const plan = readPlan(reply.plan, styles);
    done = roomOnly ? { room: { ...state.room, wishes: plan.wishes, suggested: description }, unsaid: {} } : applyPlan(plan, state.room);
    done.room.words = description;
  } catch (e) {
    toast(t(e.code === 'too_many' ? 'tooMany' : 'planDown'), 7000);
  }
  building = '';
  if (done) state.room = done.room;
  saveState();
  refresh();
  if (!done) return roomOnly ? build() : undefined;
  const errors = Object.values(roomErrors(state.room));
  if (errors.length) return toast(errors.join(' '), 7000);
  const { room } = state;
  const notices = [];
  if (done.unsaid.size && done.unsaid.budget) notices.push({ key: 'unsaidBoth', values: { size: `${room.length}×${room.width}`, budget: room.budget } });
  else if (done.unsaid.size) notices.push({ key: 'unsaidSize', values: { size: `${room.length}×${room.width}` } });
  else if (done.unsaid.budget) notices.push({ key: 'unsaidBudget', values: { budget: room.budget } });
  await build(notices);
}

async function build(notes = []) {
  if (building) return;
  building = 'building';
  const room = structuredClone(state.room);
  $('build').disabled = $('create-room').disabled = true;
  Object.assign(state, { sets: null, online: [], coloring: false, problem: null, notices: [], selected: null });
  refreshStage();
  await new Promise((done) => {
    setTimeout(done, 30); // let the loading state paint
  });

  try {
    let ctx = prepare(room, state.catalog);
    let plan = outline(ctx);
    const crowded = plan.problem === 'space' && room.extras.length;
    if (crowded) { // what is for sale comes before what is only drawn
      room.extras = [];
      ctx = prepare(room, state.catalog);
      plan = outline(ctx);
    }
    const extras = extraItems(ctx.room);
    const sets = {};
    const notices = [...notes];
    if (crowded) notices.push({ key: 'extrasNoRoom', values: { names: state.room.extras.map((x) => isolate(x.name)).join(', ') } });
    if (ctx.missingMust.length) notices.push({ key: 'mustSkipped', values: { names: ctx.missingMust.map((id) => state.catalog.find((i) => i.id === id)?.name || id).join(', ') } });
    for (const { kind, why, have } of ctx.short) notices.push({ key: `short_${why}`, values: { kind: [kind], have: String(have) }, find: why === 'budget' ? null : kind });
    state.problem = plan.problem;
    state.missing = ctx.missingRoles;

    // Shapes and sets are asked for side by side, so the wait is only as long as the slower one.
    const shaped = Promise.all(plan.cheapest && state.ai.working ? extras.map(addShape) : []);
    if (extras.length && plan.cheapest) notices.push({ key: 'illustration', values: { names: extras.map((i) => isolate(i.name)).join(', ') } });
    if (plan.open.length && state.ai.working) {
      try {
        const items = shortlist(ctx);
        const send = items.map(({ id, name, price, w, d, h, stock, color, style, category }) => ({ id, name, price, w, d, h, stock, color, style, category }));
        const safeRoom = { ...room, must: { categories: room.must.categories, ids: ctx.mustIds } };
        const reply = await api('sets', { room: safeRoom, items: send, images: await photosForAi(items, 12) });
        // The server checked these already. The browser checks again against its own catalog.
        for (const tier of plan.open) {
          const s = reply.sets?.[tier];
          if (s && !checkSet(s.lines, ctx, tierCap(tier, room.budget)).length) sets[tier] = s;
        }
        if (reply.aiError) notices.push({ key: ['bad_reply', 'failed_checks'].includes(reply.aiError) ? 'aiFell' : 'aiDown' });
        if (reply.aiError === 'bad_key') await loadHealth();
      } catch (e) {
        notices.push({ key: 'aiDown' });
      }
    }
    await shaped;
    fillWithRules(ctx, plan.open, plan.cheapest, sets);
    if (plan.cheapest) for (const tier of TIERS) sets[tier] ||= { ...cheapestAsSet(ctx, plan.cheapest), floor: plan.cheapest.total };

    for (const set of Object.values(sets)) {
      const { placements, unplaced, tight } = arrange(ctx, set.lines);
      if (unplaced.length) throw new Error('layout');
      const drawn = new Map(extras.map((i) => [i.id, i])); // these carry the shapes from the AI
      for (const p of placements) p.item = drawn.get(p.item.id) || p.item;
      Object.assign(set, { placements, tight, lines: [...set.lines, ...extras.map((i, n) => ({ id: i.id, qty: room.extras[n].qty, reason: null }))] });
    }
    if (plan.cheapest) state.online = extras;
    state.sets = plan.cheapest ? sets : null;
    state.notices = notices;
    state.active = plan.problem === 'budget' ? 'value' : 'balanced';
    state.editing = false;
  } catch (e) {
    console.error(e);
    toast(t('serverError'));
  } finally {
    building = '';
    saveState();
    refresh();
  }
}

/* ---------- AI status and start ---------- */

async function loadHealth() {
  Object.assign(state.ai, await api('health').catch(() => ({ configured: true, working: false })));
  refreshMode();
}

async function start() {
  try {
    const { Viewer } = await import('./viewer.js');
    viewer = new Viewer($('canvas'), {
      select: (uid) => (state.editing ? null : select(uid)),
      move(uid, x, z) {
        moveUnit(uid, x, z);
        viewer.setProblems(findProblems(state.room, activeSet().placements));
      },
      moved() {
        saveState();
        refresh();
      },
    });
  } catch (e) {
    console.warn('3D is not available:', e.message);
    $('canvas').hidden = true;
  }
  show(state.catalog.length ? 'room' : 'catalog');
  await loadHealth();
}

$('mode').addEventListener('click', () => openDialog(t('modeTitle'), el('p', {}, t(state.ai.configured ? 'modeBroken' : 'modeMissing'))));
$('view-top').addEventListener('click', () => viewer?.topView());
$('view-reset').addEventListener('click', () => viewer?.resetView());
$('canvas').addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'r') $('card-rotate')?.click();
});
$('dialog').addEventListener('click', (e) => {
  if (e.target === $('dialog')) $('dialog').close();
});
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => show(b.dataset.view));
for (const b of document.querySelectorAll('[data-lang-toggle]')) {
  b.addEventListener('click', () => {
    applyLanguage(lang === 'he' ? 'en' : 'he');
    refreshMode();
    show(state.view);
  });
}
setHooks({
  viewer: () => viewer,
  refresh,
  goUnlimited() {
    const notes = state.notices.filter((n) => n.key.startsWith('unsaid'));
    Object.assign(state, { editing: true, selected: null });
    state.room.unlimited = true;
    refresh(); // building shows its progress on the room form
    build(notes);
  },
  editColors() {
    state.coloring = true;
    state.selected = null;
    refresh();
    $('colors-done')?.focus();
  },
  editRoom() {
    state.editing = true;
    state.selected = null;
    saveState();
    refresh();
  },
});
onCatalogChange(refreshStage);

applyLanguage();
loadState();
start();
