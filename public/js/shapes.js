// Simple furniture built from boxes and cylinders at the item's real width, depth and height.
// Units are metres. The origin is on the floor at the centre, the front faces +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { resolveColor } from './shared/domain.js';
import { isTableLamp, roleOf } from './shared/layout.js';
import { solveShape } from './shared/shape.js';

const WOOD = '#6b5442';
const METAL = '#545959';

const shade = (hex, amount) => {
  const c = new THREE.Color(hex);
  return `#${(amount > 0 ? c.lerp(new THREE.Color('#ffffff'), amount) : c.lerp(new THREE.Color('#000000'), -amount)).getHexString()}`;
};
const material = (color, rough = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });

function kit() {
  const group = new THREE.Group();
  const add = (geometry, mat, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  return {
    group,
    // y is the bottom of the box
    box: (w, h, d, x, y, z, mat, radius = 0) => {
      const r = Math.min(radius, w / 2.2, h / 2.2, d / 2.2);
      return add(r > 0.004 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z);
    },
    tube: (top, bottom, h, x, y, z, mat, sides = 24) => add(new THREE.CylinderGeometry(top, bottom, h, sides), mat, x, y + h / 2, z),
  };
}

function legs(k, w, d, h, thick, mat, inset = 0.03) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(thick, h, thick, sx * (w / 2 - inset - thick / 2), 0, sz * (d / 2 - inset - thick / 2), mat);
}

function seat(k, { w, d, h, color, cushions }) {
  const cloth = material(color);
  const pad = material(shade(color, 0.08));
  const foot = Math.min(0.1, h * 0.14);
  const seatTop = Math.min(0.45, h * 0.55);
  const arm = Math.min(0.18, w * 0.12);
  const back = Math.min(0.22, d * 0.25);
  const armTop = Math.min(h * 0.92, seatTop + 0.18);
  legs(k, w, d, foot, 0.05, material(WOOD, 0.6));
  k.box(w, seatTop * 0.62 - foot, d, 0, foot, 0, cloth, 0.03);
  k.box(w, h - foot, back, 0, foot, -d / 2 + back / 2, cloth, 0.06);
  for (const s of [-1, 1]) k.box(arm, armTop - foot, d, s * (w / 2 - arm / 2), foot, 0, cloth, 0.05);
  const inner = w - arm * 2;
  const n = cushions;
  const base = seatTop * 0.62;
  for (let i = 0; i < n; i++) {
    const x = -inner / 2 + (inner * (i + 0.5)) / n;
    k.box(inner / n - 0.012, seatTop - base, d - back - 0.01, x, base, back / 2, pad, 0.045);
    k.box(inner / n - 0.03, (h - seatTop) * 0.86, 0.14, x, seatTop, -d / 2 + back + 0.06, pad, 0.06);
  }
}

const builders = {
  sofa: (k, i) => seat(k, { ...i, cushions: Math.max(1, Math.min(4, Math.round((i.w - 0.3) / 0.72))) }),
  armchair: (k, i) => seat(k, { ...i, cushions: 1 }),

  bed(k, { w, d, h, color }) {
    const frame = material(color);
    const linen = material('#f2ede4');
    const top = Math.min(0.55, h * 0.62);
    const base = top * 0.5;
    k.box(w, h, 0.08, 0, 0, -d / 2 + 0.04, frame, 0.03);
    k.box(w, base - 0.06, d - 0.08, 0, 0.06, 0.04, frame, 0.02);
    k.box(w - 0.06, top - base, d - 0.14, 0, base, 0.05, linen, 0.06);
    k.box(w - 0.02, (top - base) * 0.7, d * 0.55, 0, base + (top - base) * 0.38, d * 0.2, material(shade(color, 0.35)), 0.04);
    const pillows = w > 1.2 ? 2 : 1;
    for (let n = 0; n < pillows; n++) k.box(Math.min(0.66, (w / pillows) * 0.82), 0.13, 0.4, pillows === 1 ? 0 : (n - 0.5) * w * 0.48, top, -d / 2 + 0.36, linen, 0.06);
  },

  table(k, { w, d, h, color }) {
    const wood = material(color, 0.6);
    const top = Math.min(0.045, h * 0.14);
    k.box(w, top, d, 0, h - top, 0, wood, 0.012);
    const thick = Math.min(0.065, w * 0.09, d * 0.14);
    legs(k, w, d, h - top, thick, wood, Math.min(0.05, w * 0.05));
    if (h > 0.62) {
      const rail = material(shade(color, -0.12), 0.65);
      for (const s of [-1, 1]) k.box(w - 0.2, 0.07, 0.02, 0, h - top - 0.07, s * (d / 2 - 0.08), rail);
    } else if (w > 0.7) k.box(w - 0.2, 0.02, d - 0.18, 0, h * 0.3, 0, wood);
  },

  chair(k, { w, d, h, color }) {
    const mat = material(color, 0.75);
    const seatY = Math.min(0.46, h * 0.55);
    const leg = material(WOOD, 0.6);
    legs(k, w, d, seatY - 0.05, 0.035, leg, 0.015);
    k.box(w, 0.06, d, 0, seatY - 0.06, 0, mat, 0.025);
    for (const s of [-1, 1]) k.box(0.035, h - seatY - 0.04, 0.035, s * (w / 2 - 0.045), seatY, -d / 2 + 0.03, leg);
    k.box(w, (h - seatY) * 0.5, 0.04, 0, h - (h - seatY) * 0.5, -d / 2 + 0.025, mat, 0.018);
  },

  cabinet(k, { w, d, h, color }) {
    const body = material(color, 0.65);
    const face = material(shade(color, 0.1), 0.6);
    const knob = material(METAL, 0.4, { metalness: 0.4 });
    const foot = h > 0.5 ? 0.08 : 0.05;
    legs(k, w, d, foot, 0.045, material(WOOD, 0.6));
    k.box(w, h - foot, d - 0.02, 0, foot, -0.01, body, 0.008);
    const tall = h > 1.2;
    const cols = Math.max(1, Math.round(w / (tall ? 0.5 : 0.55)));
    const rows = tall ? 1 : Math.max(1, Math.round((h - foot) / 0.24));
    const cw = (w - 0.03) / cols;
    const rh = (h - foot - 0.03) / rows;
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) {
        const x = -w / 2 + 0.015 + cw * (c + 0.5);
        const y = foot + 0.015 + rh * r;
        k.box(cw - 0.012, rh - 0.012, 0.018, x, y + 0.006, d / 2 - 0.009 - 0.004, face);
        if (tall) k.box(0.014, 0.18, 0.012, x + (c % 2 ? -1 : 1) * (cw / 2 - 0.05), foot + (h - foot) * 0.45, d / 2 - 0.006, knob);
        else k.box(Math.min(0.12, cw * 0.4), 0.014, 0.012, x, y + rh * 0.55, d / 2 - 0.006, knob);
      }
  },

  shelf(k, { w, d, h, color }) {
    const wood = material(color, 0.65);
    const t = 0.025;
    for (const s of [-1, 1]) k.box(t, h, d, s * (w / 2 - t / 2), 0, 0, wood);
    k.box(w, h, 0.012, 0, 0, -d / 2 + 0.006, material(shade(color, -0.12), 0.8));
    const n = Math.max(1, Math.round(h / 0.36));
    const tones = ['#8f5956', '#cfbca7', '#545959', '#c2a27e', '#999896', '#fae3c8'];
    for (let i = 0; i <= n; i++) {
      const y = i === n ? h - t : (h / n) * i;
      k.box(w - t * 2, t, d - 0.012, 0, y, 0.006, wood);
      if (i === n || h / n < 0.2) continue;
      // A few books so the shelf reads as a shelf.
      let x = -w / 2 + 0.06 + (i % 2) * w * 0.35;
      for (let b = 0; b < 5 && x < w / 2 - 0.08; b++) {
        const bw = 0.028 + ((b * 7 + i * 3) % 4) * 0.007;
        const bh = (h / n) * (0.55 + ((b * 5 + i) % 4) * 0.07);
        k.box(bw, bh, Math.min(0.16, d * 0.6), x + bw / 2, y + t, 0, material(tones[(b + i * 2) % tones.length]));
        x += bw + 0.003;
      }
    }
  },

  lamp(k, item) {
    const { w, d, h, color } = item;
    const r = Math.min(w, d) / 2;
    const metal = material(METAL, 0.4, { metalness: 0.5 });
    const glow = material(shade(color, 0.3), 0.9, { emissive: '#fae3c8', emissiveIntensity: 0.45, side: THREE.DoubleSide });
    const shadeH = Math.min(h * (item.small ? 0.45 : 0.2), 0.4);
    k.tube(r * 0.55, r * 0.6, 0.025, 0, 0, 0, metal, 32);
    if (item.small) k.tube(r * 0.28, r * 0.42, h - shadeH * 0.9, 0, 0.02, 0, material(color, 0.5));
    else k.tube(0.013, 0.013, h - shadeH * 0.6, 0, 0.02, 0, metal, 12);
    k.tube(r * 0.72, r, shadeH, 0, h - shadeH, 0, glow, 32).castShadow = false;
    // The shade is round, so stretch it when width and depth differ.
    k.group.scale.set(w / (r * 2), 1, d / (r * 2));
  },

  decor(k, { w, d, h, color }) {
    k.box(w, h, d, 0, 0, 0, material(color, 0.7), 0.01);
  },

  rug(k, { w, d, h, color }) {
    const t = Math.min(Math.max(h, 0.008), 0.03);
    k.box(w, t, d, 0, 0, 0, material(color, 1)).castShadow = false;
    const m = Math.min(0.1, w * 0.07);
    k.box(w - m * 2, 0.002, d - m * 2, 0, t, 0, material(shade(color, 0.22), 1)).castShadow = false;
    k.box(w - m * 2.6, 0.002, d - m * 2.6, 0, t + 0.002, 0, material(color, 1)).castShadow = false;
  },
};

/* ---------- shapes described by the AI ---------- */

const FINISH = {
  fabric: [0.95], leather: [0.5], wood: [0.6], metal: [0.35, { metalness: 0.6 }], stone: [0.45], plastic: [0.4],
  glass: [0.08, { transparent: true, opacity: 0.35 }], light: [0.9, { emissive: '#fae3c8', emissiveIntensity: 0.45 }],
};

// A wall that wraps round the back and is open at the front, like a tub chair.
function curveGeometry(w, h, d) {
  const t = Math.min(w, d) * 0.16; // the same share as in shared/shape.js
  const wall = new THREE.Shape();
  wall.absellipse(0, -d / 2, w / 2, d, 0, Math.PI, false, 0);
  wall.absellipse(0, -d / 2, w / 2 - t, d - t, Math.PI, 0, true, 0);
  wall.closePath();
  const g = new THREE.ExtrudeGeometry(wall, { depth: h, bevelEnabled: false, curveSegments: 28 });
  g.rotateX(-Math.PI / 2).translate(0, -h / 2, 0);
  // The top slopes down from the back towards the arms.
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) if (at.getY(i) > 0) at.setY(i, h / 2 - h * 0.28 * Math.min(1, Math.max(0, at.getZ(i) / d + 0.5)) ** 2);
  return g;
}

function pieceGeometry({ form, w, h, d, axis, taper }) {
  if (form === 'ball') return new THREE.SphereGeometry(0.5, 28, 18).scale(w, h, d);
  if (form === 'curve') return curveGeometry(w, h, d);
  if (form === 'cylinder') {
    const g = new THREE.CylinderGeometry(0.5 * Math.min(1, taper), 0.5 * Math.min(1, 1 / taper), 1, 32);
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    return g.scale(w, h, d);
  }
  const thin = Math.min(w, h, d);
  const radius = form === 'cushion' ? Math.min(0.09, thin * 0.42) : Math.min(0.008, thin * 0.3);
  return radius > 0.002 ? new RoundedBoxGeometry(w, h, d, form === 'cushion' ? 5 : 2, radius) : new THREE.BoxGeometry(w, h, d);
}

function buildShape(item) {
  const { pieces, scale, shift } = solveShape(item.shape, item);
  const group = new THREE.Group();
  for (const p of pieces) {
    const [rough, extra] = FINISH[p.material];
    const mesh = new THREE.Mesh(pieceGeometry({ ...p, w: p.w / 100, h: p.h / 100, d: p.d / 100 }), material(p.color, rough, extra));
    mesh.position.set(p.x / 100, p.y / 100, p.z / 100);
    mesh.rotation.set(p.rx, p.ry, p.rz, 'YXZ');
    mesh.castShadow = p.material !== 'light' && p.material !== 'glass';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  group.scale.set(scale.x, scale.y, scale.z);
  group.position.set(shift.x / 100, shift.y / 100, shift.z / 100);
  return group;
}

export function buildFurniture(item) {
  if (item.shape) return buildShape(item);
  const k = kit();
  const dims = { w: item.w / 100, d: item.d / 100, h: item.h / 100, color: resolveColor(item.color).hex, small: isTableLamp(item), role: roleOf(item) };
  (builders[item.category] || builders.cabinet)(k, dims);
  return k.group;
}

export function dispose(object) {
  object.traverse((n) => {
    n.geometry?.dispose();
    for (const m of [n.material].flat()) {
      m?.map?.dispose();
      m?.dispose?.();
    }
  });
}
