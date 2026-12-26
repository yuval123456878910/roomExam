import { $, button, el, openDialog, toast } from './dom.js';
import { api } from './api.js';
import { applyLanguage, lang, t } from './i18n.js';
import { loadState, saveState, state } from './state.js';
import { photosForAi } from './photos.js';
import { onCatalogChange, render as renderCatalog } from './catalog.js';
import { renderRoomForm, roomErrors } from './room-form.js';
import { activeSet, moveUnit, renderCard, renderResults, select, setHooks } from './results.js';
import { TIERS, checkSet, cheapestAsSet, fillWithRules, outline, prepare, shortlist, tierCap } from './shared/planner.js';
import { findProblems, layoutRoom, toUnits } from './shared/layout.js';

let viewer = null;
let building = false;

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
  const message = building ? [el('p', {}, t('building'))]
    : !state.catalog.length ? [el('p', {}, t('needCatalog')), button(t('openCatalog'), () => show('catalog'), { className: 'primary' })]
      : !viewer ? [el('p', {}, t('no3d'))] : null;
  box.hidden = !message;
  box.replaceChildren(...(message || []));
  renderCard();
}

function refresh() {
  if (state.editing) renderRoomForm($('panel'), { changed: refreshStage, build });
  else renderResults($('panel'));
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
  $('mode').hidden = state.ai.allowed && state.ai.working;
  $('mode').textContent = t('modeDemo');
  $('sign-out').hidden = !state.ai.allowed;
}

/* ---------- building sets ---------- */

async function build() {
  if (building) return;
  building = true;
  const room = structuredClone(state.room);
  $('build').disabled = true;
  Object.assign(state, { sets: null, problem: null, notices: [], selected: null });
  refreshStage();
  await new Promise((done) => {
    setTimeout(done, 30); // let the loading state paint
  });

  try {
    const ctx = prepare(room, state.catalog);
    const plan = outline(ctx);
    const sets = {};
    const notices = [];
    if (ctx.missingMust.length) notices.push({ key: 'mustSkipped', values: { names: ctx.missingMust.map((id) => state.catalog.find((i) => i.id === id)?.name || id).join(', ') } });
    state.problem = plan.problem;
    state.missing = ctx.missingRoles;

    if (plan.open.length && state.ai.allowed && state.ai.working) {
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
        if (e.code === 'signed_out') return askToSignIn();
        notices.push({ key: 'aiDown' });
      }
    }
    fillWithRules(ctx, plan.open, plan.cheapest, sets);
    if (plan.cheapest) for (const tier of TIERS) sets[tier] ||= { ...cheapestAsSet(ctx, plan.cheapest), floor: plan.cheapest.total };

    for (const set of Object.values(sets)) {
      const { placements, unplaced, tight } = layoutRoom(room, toUnits(set.lines.map((l) => ({ item: ctx.byId.get(l.id), qty: l.qty }))));
      if (unplaced.length) throw new Error('layout');
      Object.assign(set, { placements, tight });
    }
    state.sets = plan.cheapest ? sets : null;
    state.notices = notices;
    state.active = plan.problem === 'budget' ? 'value' : 'balanced';
    state.editing = false;
  } catch (e) {
    console.error(e);
    toast(t('serverError'));
  } finally {
    building = false;
    saveState();
    refresh();
  }
}

/* ---------- sign in and AI status ---------- */

async function loadHealth() {
  if (state.ai.allowed) Object.assign(state.ai, await api('health').catch(() => ({ configured: true, working: false })));
  refreshMode();
}

function askToSignIn(notReady = false) {
  $('app').hidden = true;
  $('login').hidden = false;
  $('login-demo').hidden = !notReady;
  $('login-error').textContent = notReady ? t('passwordNotSet') : '';
  $('login-error').dataset.key = notReady ? 'passwordNotSet' : '';
  $('password').disabled = notReady;
  $('login-form').querySelector('.primary').hidden = notReady;
  if (!notReady) $('password').focus();
}

async function enter(allowed) {
  state.ai.allowed = allowed;
  $('login').hidden = true;
  $('app').hidden = false;
  if (!viewer) {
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
  }
  refreshMode();
  show(state.catalog.length ? 'room' : 'catalog');
  await loadHealth();
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').textContent = '';
  try {
    await api('login', { password: $('password').value });
    $('password').value = '';
    await enter(true);
  } catch (err) {
    $('login-error').textContent = t({ wrong_password: 'wrongPassword', too_many: 'tooMany', offline: 'offline' }[err.code] || 'serverError');
  }
});
$('login-demo').addEventListener('click', () => enter(false));
$('sign-out').addEventListener('click', async () => {
  await api('logout', {}).catch(() => {});
  location.reload();
});
$('mode').addEventListener('click', () => openDialog(t('modeTitle'), el('p', {}, t(!state.ai.allowed ? 'modeLocked' : state.ai.configured ? 'modeBroken' : 'modeMissing'))));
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
    if ($('app').hidden) {
      const { key } = $('login-error').dataset;
      $('login-error').textContent = key ? t(key) : '';
      return;
    }
    refreshMode();
    show(state.view);
  });
}
setHooks({
  viewer: () => viewer,
  refresh,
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
api('session')
  .then((s) => (s.signedIn ? enter(true) : askToSignIn(!s.ready)))
  .catch(() => {
    askToSignIn();
    $('login-error').textContent = t('offline');
  });
