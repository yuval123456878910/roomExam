// Everything lives in this tab: memory first, sessionStorage so a refresh does not lose work.
export const state = {
  catalog: [],
  invalid: [],
  room: {
    type: 'living', length: 500, width: 400, height: 270, wallColor: '#e9e2d6', budget: 1500000, style: '',
    doors: [{ wall: 'front', offset: 10, width: 90 }], windows: [], must: { categories: [], ids: [] },
  },
  sets: null, // { value|balanced|premium: { lines, source, placements, tight } }
  problem: null, // null | 'missing' | 'space' | 'budget'
  missing: [],
  notices: [],
  active: 'balanced',
  selected: null,
  view: 'room',
  editing: true,
  ai: { allowed: false, configured: false, working: false },
};

const KEY = 'rsb-work-1';

export function saveState() {
  const { catalog, invalid, room, sets, problem, missing, notices, active, editing } = state;
  const slim = sets && Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, { ...s, placements: s.placements.map(({ uid, item, x, z, rot }) => ({ uid, id: item.id, x, z, rot })) }]));
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ catalog, invalid, room, sets: slim, problem, missing, notices, active, editing }));
  } catch { /* storage is full or blocked, memory still has it */ }
}

export function loadState() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (!saved) return;
    const byId = new Map(saved.catalog.map((i) => [i.id, i]));
    if (saved.sets) for (const s of Object.values(saved.sets)) s.placements = s.placements.filter((p) => byId.has(p.id)).map((p) => ({ uid: p.uid, item: byId.get(p.id), x: p.x, z: p.z, rot: p.rot }));
    Object.assign(state, saved);
  } catch { /* nothing usable saved */ }
}

export const itemsById = () => new Map(state.catalog.map((i) => [i.id, i]));
