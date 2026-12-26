import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildFurniture, dispose } from './shapes.js';
import { clampToRoom, footprint, restsOn, wallLength } from './shared/layout.js';

const m = (cm) => cm / 100;
const BACKDROP = '#7a746d';
const RED = new THREE.Color('#d0231b');

function floorTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const tone = (shift) => `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.max(0, parseInt(color.slice(i, i + 2), 16) + shift))).join(' ')})`;
  const tones = [0, -8, 6, -4, 3].map(tone);
  const row = 64;
  for (let y = 0; y < 8; y++) {
    const shift = (y * 197) % 512;
    for (let x = -1; x < 3; x++) {
      const left = x * 256 + (shift % 256);
      g.fillStyle = tones[(y * 3 + x + 5) % tones.length];
      g.fillRect(left, y * row, 256, row);
      g.fillStyle = 'rgba(84,72,58,.35)';
      g.fillRect(left, y * row, 1.5, row);
    }
    g.fillStyle = 'rgba(84,72,58,.35)';
    g.fillRect(0, y * row, 512, 1.5);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class Viewer {
  // on: { select(uid|null), move(uid, x, z), moved(uid) }
  constructor(canvas, on) {
    this.canvas = canvas;
    this.on = on;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(BACKDROP);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.addEventListener('change', () => this.draw());

    this.scene.add(new THREE.HemisphereLight('#ffffff', '#efe4d4', 2.35));
    this.sun = new THREE.DirectionalLight('#fff6ea', 1.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);

    this.roomGroup = new THREE.Group();
    this.itemGroup = new THREE.Group();
    this.scene.add(this.roomGroup, this.itemGroup);
    this.walls = [];
    this.nodes = new Map();
    this.placements = [];
    this.problems = new Map();
    this.selected = null;

    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.bindPointer();
    this.bindKeys();
  }

  /* ---------- drawing, only when something changed ---------- */

  draw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      if (this.flight) this.fly();
      this.controls.update();
      this.renderNow();
    });
  }

  renderNow() {
    for (const w of this.walls) w.group.visible = w.normal.dot(this.camera.position) < w.at + 0.02;
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.room && !this.touched) this.resetView(true);
    this.renderNow();
  }

  /* ---------- room ---------- */

  setRoom(room) {
    const grew = !this.room || this.room.length !== room.length || this.room.width !== room.width || this.room.height !== room.height;
    this.room = room;
    dispose(this.roomGroup);
    this.roomGroup.clear();
    this.walls = [];
    const L = m(room.length);
    const W = m(room.width);
    const H = m(room.height);

    const map = floorTexture(room.floorColor);
    map.repeat.set(L / 1.6, W / 1.6);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L, W), new THREE.MeshStandardMaterial({ map, roughness: 0.8 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(L + 0.2, 0.1, W + 0.2), new THREE.MeshStandardMaterial({ color: '#857f73', roughness: 1 }));
    slab.position.y = -0.052;
    this.roomGroup.add(floor, slab);

    this.addWall('back', L, H, new THREE.Vector3(0, 0, -W / 2), 0, new THREE.Vector3(0, 0, -1), W / 2);
    this.addWall('front', L, H, new THREE.Vector3(0, 0, W / 2), Math.PI, new THREE.Vector3(0, 0, 1), W / 2);
    this.addWall('left', W, H, new THREE.Vector3(-L / 2, 0, 0), Math.PI / 2, new THREE.Vector3(-1, 0, 0), L / 2);
    this.addWall('right', W, H, new THREE.Vector3(L / 2, 0, 0), -Math.PI / 2, new THREE.Vector3(1, 0, 0), L / 2);

    const span = Math.max(L, W);
    this.sun.position.set(span * 0.45, H + span * 0.9, span * 0.6);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -span * 0.85;
    cam.right = cam.top = span * 0.85;
    cam.far = span * 4 + H;
    cam.updateProjectionMatrix();
    if (grew) this.resetView(true);
    this.draw();
  }

  // Built facing +z with its inner face at z = 0, then turned into place.
  addWall(side, len, H, position, turn, normal, at) {
    const { room } = this;
    const group = new THREE.Group();
    group.position.copy(position);
    group.rotation.y = turn;
    const shape = new THREE.Shape([[-len / 2, 0], [len / 2, 0], [len / 2, H], [-len / 2, H]].map(([x, y]) => new THREE.Vector2(x, y)));
    // Along each wall's own x axis, the left corner seen from inside is always -len / 2.
    const local = (o) => m(o.offset) - m(wallLength(room, side)) / 2;
    const frameMat = new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.6 });
    const trim = (w, h, d, x, y, z, mat = frameMat) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      group.add(mesh);
    };
    const cut = (x, y, w, h) => {
      const p = new THREE.Path();
      p.moveTo(x, y);
      p.lineTo(x, y + h);
      p.lineTo(x + w, y + h);
      p.lineTo(x + w, y);
      p.closePath();
      shape.holes.push(p);
    };
    const gaps = [];
    for (const o of (room.doors || []).filter((d) => d.wall === side)) {
      const x = local(o);
      const w = m(o.width);
      const h = Math.min(2.05, H - 0.1);
      cut(x, 0.001, w, h);
      gaps.push([x, x + w]);
      trim(w - 0.08, h - 0.04, 0.04, x + w / 2, (h - 0.04) / 2, -0.05, new THREE.MeshStandardMaterial({ color: '#cfbca7', roughness: 0.6 }));
      trim(0.05, h, 0.12, x + 0.02, h / 2, -0.045);
      trim(0.05, h, 0.12, x + w - 0.02, h / 2, -0.045);
      trim(w, 0.05, 0.12, x + w / 2, h - 0.02, -0.045);
      trim(0.1, 0.02, 0.04, x + w - 0.14, 1.02, -0.02, new THREE.MeshStandardMaterial({ color: '#545959', metalness: 0.5, roughness: 0.4 }));
    }
    for (const o of (room.windows || []).filter((d) => d.wall === side)) {
      const x = local(o);
      const w = m(o.width);
      const y = Math.min(m(o.sill ?? 90), H - 0.5);
      const h = Math.min(1.2, H - y - 0.2);
      cut(x, y, w, h);
      const pane = new THREE.MeshStandardMaterial({ color: '#dfe9ea', emissive: '#dfe9ea', emissiveIntensity: 0.35, roughness: 0.2 });
      trim(w, h, 0.01, x + w / 2, y + h / 2, -0.06, pane);
      for (const fx of [x + 0.02, x + w / 2, x + w - 0.02]) trim(0.045, h, 0.08, fx, y + h / 2, -0.05);
      for (const fy of [y + 0.02, y + h - 0.02]) trim(w, 0.045, 0.08, x + w / 2, fy, -0.05);
      trim(w + 0.1, 0.03, 0.12, x + w / 2, y - 0.015, 0.02);
    }
    const wall = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: room.wallColor, emissive: room.wallColor, emissiveIntensity: 0.14, roughness: 0.95 }));
    wall.position.z = -0.1;
    wall.receiveShadow = true;
    group.add(wall);
    // Skirting between the doors
    let from = -len / 2;
    for (const [a, b] of [...gaps.sort((p, q) => p[0] - q[0]), [len / 2, len / 2]]) {
      if (a - from > 0.02) trim(a - from, 0.07, 0.012, (from + a) / 2, 0.035, 0.006);
      from = b;
    }
    this.roomGroup.add(group);
    this.walls.push({ group, normal, at });
  }

  /* ---------- furniture ---------- */

  setItems(placements) {
    this.placements = placements;
    const alive = new Set(placements.map((p) => p.uid));
    for (const [uid, node] of this.nodes) {
      const p = placements.find((x) => x.uid === uid);
      if (alive.has(uid) && node.item === p.item) continue;
      dispose(node.object);
      this.itemGroup.remove(node.object);
      this.nodes.delete(uid);
    }
    for (const p of placements) {
      if (!this.nodes.has(p.uid)) {
        const object = buildFurniture(p.item);
        const holder = new THREE.Group();
        holder.add(object);
        const size = new THREE.Vector3(m(p.item.w), Math.max(0.02, m(p.item.h)), m(p.item.d));
        const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x + 0.02, size.y + 0.02, size.z + 0.02)), new THREE.LineBasicMaterial({ color: '#8f5956' }));
        outline.position.y = size.y / 2;
        outline.visible = false;
        holder.add(outline);
        holder.userData.uid = p.uid;
        this.itemGroup.add(holder);
        this.nodes.set(p.uid, { object: holder, outline, item: p.item });
      }
    }
    if (this.selected && !alive.has(this.selected)) this.selected = null;
    this.sync();
  }

  sync() {
    for (const p of this.placements) {
      const node = this.nodes.get(p.uid);
      const host = restsOn(p, this.placements);
      node.object.position.set(m(p.x), host ? m(host.item.h) : 0.001, m(p.z));
      node.object.rotation.y = (p.rot * Math.PI) / 180;
      const bad = this.problems.has(p.uid);
      node.outline.visible = bad || p.uid === this.selected;
      node.outline.material.color.set(bad ? RED : '#8f5956');
      if (node.bad !== bad) {
        node.bad = bad;
        node.object.traverse((n) => {
          if (!n.isMesh) return;
          n.userData.color ??= n.material.color.clone();
          n.material.color.copy(n.userData.color);
          if (bad) n.material.color.lerp(RED, 0.65);
        });
      }
    }
    this.draw();
  }

  setProblems(problems) {
    this.problems = problems;
    this.sync();
  }

  select(uid) {
    this.selected = uid;
    this.sync();
  }

  /* ---------- camera ---------- */

  viewDistance(halfWidth, halfHeight) {
    const v = Math.tan((this.camera.fov * Math.PI) / 360);
    return Math.max(halfHeight / v, halfWidth / (v * this.camera.aspect));
  }

  goTo(position, target, instant) {
    this.controls.maxDistance = Math.max(12, position.distanceTo(target) * 2.2);
    this.controls.minDistance = 0.8;
    if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.flight = null;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      this.draw();
      return;
    }
    this.flight = { from: this.camera.position.clone(), to: position, look: this.controls.target.clone(), target, start: performance.now() };
    this.draw();
  }

  fly() {
    const f = this.flight;
    const k = Math.min(1, (performance.now() - f.start) / 450);
    const e = 1 - (1 - k) ** 3;
    this.camera.position.lerpVectors(f.from, f.to, e);
    this.controls.target.lerpVectors(f.look, f.target, e);
    if (k >= 1) this.flight = null;
    requestAnimationFrame(() => this.draw());
  }

  resetView(instant = false) {
    if (!this.room) return;
    this.touched = false;
    const L = m(this.room.length);
    const W = m(this.room.width);
    const H = m(this.room.height);
    const target = new THREE.Vector3(0, H * 0.32, 0);
    const dir = new THREE.Vector3(0.55, 0.72, 1).normalize();
    // Step back until every corner of the room is inside the frame.
    const probe = this.camera.clone();
    let distance = 2;
    for (; distance < 80; distance *= 1.04) {
      probe.position.copy(target).addScaledVector(dir, distance);
      probe.lookAt(target);
      probe.updateMatrixWorld();
      let inside = true;
      for (const x of [-L / 2, L / 2]) for (const y of [0, H]) for (const z of [-W / 2, W / 2]) {
        if (y && x > 0 && z > 0) continue; // the corner nearest the camera is hidden with its walls
        const p = new THREE.Vector3(x, y, z).project(probe);
        if (Math.abs(p.x) > 0.93 || Math.abs(p.y) > 0.9) inside = false;
      }
      if (inside) break;
    }
    this.goTo(target.clone().addScaledVector(dir, distance), target, instant);
  }

  topView() {
    if (!this.room) return;
    this.touched = true;
    const distance = this.viewDistance(m(this.room.length) * 0.56, m(this.room.width) * 0.6) + m(this.room.height);
    this.goTo(new THREE.Vector3(0, distance, 0.001), new THREE.Vector3(0, 0, 0), false);
  }

  // The room from the current angle, without selection or collision marks. A data URL gets a white backdrop for print.
  async capture(asUrl = false) {
    const { selected, problems } = this;
    this.selected = null;
    this.problems = new Map();
    if (asUrl) this.renderer.setClearColor('#ffffff');
    this.sync();
    this.renderNow();
    const result = asUrl ? this.canvas.toDataURL('image/jpeg', 0.9) : await new Promise((done) => {
      this.canvas.toBlob(done, 'image/png');
    });
    this.renderer.setClearColor(BACKDROP);
    this.selected = selected;
    this.problems = problems;
    this.sync();
    return result;
  }

  /* ---------- touch, mouse and keyboard ---------- */

  bindPointer() {
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const at = new THREE.Vector3();
    const pointers = new Set();
    let grab = null;
    let press = null;
    const aim = (e) => {
      const r = this.canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    };
    const pick = (e) => {
      aim(e);
      const found = ray.intersectObjects(this.itemGroup.children, true).find((h) => h.object.isMesh);
      if (!found) return null;
      let node = found.object;
      while (!node.userData.uid) node = node.parent;
      return { uid: node.userData.uid, point: found.point };
    };
    const release = () => {
      if (grab?.moving) this.on.moved(grab.uid);
      grab = null;
      this.controls.enabled = true;
    };

    // Runs before OrbitControls sees the event, so a drag that starts on furniture never turns the camera.
    this.canvas.addEventListener('pointerdown', (e) => {
      pointers.add(e.pointerId);
      this.touched = true;
      this.flight = null;
      if (pointers.size > 1) {
        press = null;
        release();
        return;
      }
      if (e.button !== 0) return;
      press = { x: e.clientX, y: e.clientY, hit: pick(e) };
      if (!press.hit) return;
      const p = this.placements.find((i) => i.uid === press.hit.uid);
      plane.constant = -press.hit.point.y;
      grab = { uid: p.uid, id: e.pointerId, dx: m(p.x) - press.hit.point.x, dz: m(p.z) - press.hit.point.z, moving: false };
      this.controls.enabled = false;
      this.canvas.setPointerCapture(e.pointerId);
    }, { capture: true });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      if (!grab.moving && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return;
      if (!grab.moving) {
        grab.moving = true;
        this.on.select(grab.uid);
      }
      aim(e);
      if (!ray.ray.intersectPlane(plane, at)) return;
      this.moveTo(grab.uid, (at.x + grab.dx) * 100, (at.z + grab.dz) * 100, 8);
    });

    const end = (e) => {
      pointers.delete(e.pointerId);
      if (press && e.type === 'pointerup' && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) this.on.select(press.hit?.uid ?? null);
      press = null;
      release();
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  bindKeys() {
    this.canvas.addEventListener('keydown', (e) => {
      const p = this.placements.find((i) => i.uid === this.selected);
      if (!p) return;
      const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
      if (step) {
        e.preventDefault();
        this.moveTo(p.uid, p.x + step[0], p.z + step[1], 0);
        this.on.moved(p.uid);
      } else if (e.key === 'Escape') this.on.select(null);
    });
  }

  // Keeps the item inside the room and lets it settle against a wall that is within `snap` cm.
  moveTo(uid, x, z, snap) {
    const p = this.placements.find((i) => i.uid === uid);
    const next = clampToRoom(this.room, { ...p, x, z });
    const f = footprint(p.item, p.rot);
    const hx = (this.room.length - f.w) / 2;
    const hz = (this.room.width - f.d) / 2;
    if (Math.abs(Math.abs(next.x) - hx) < snap) next.x = Math.sign(next.x) * hx;
    if (Math.abs(Math.abs(next.z) - hz) < snap) next.z = Math.sign(next.z) * hz;
    this.on.move(uid, next.x, next.z);
  }
}

