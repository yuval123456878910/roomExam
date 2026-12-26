import { el } from './dom.js';

const PLACEHOLDER = '/placeholder.svg';
const uploaded = new Map(); // normalised file name -> data URL
const failed = new Set(); // external URLs that did not load
const PREFIX = 'rsb-photo:';

const fileKey = (name) => String(name).normalize('NFC').split(/[\\/]/).pop().trim().toLowerCase();
const stem = (key) => key.replace(/\.[a-z0-9]{2,5}$/, '');

try {
  for (let i = 0; i < sessionStorage.length; i++) {
    const k = sessionStorage.key(i);
    if (k.startsWith(PREFIX)) uploaded.set(k.slice(PREFIX.length), sessionStorage.getItem(k));
  }
} catch { /* storage can be blocked */ }

const isUrl = (photo) => /^https?:\/\//i.test(photo);

export function uploadedPhoto(item) {
  if (!item.photo || isUrl(item.photo)) return null;
  const key = fileKey(item.photo);
  if (uploaded.has(key)) return uploaded.get(key);
  for (const [k, v] of uploaded) if (stem(k) === stem(key)) return v;
  return null;
}

export function photoSource(item) {
  if (isUrl(item.photo)) {
    const url = item.photo.replace(/^http:/i, 'https:');
    return failed.has(url) ? null : url;
  }
  return uploadedPhoto(item);
}

export function photoImg(item, onfail) {
  const src = photoSource(item);
  const img = el('img', { alt: item.name, referrerPolicy: 'no-referrer', decoding: 'async' });
  img.addEventListener('error', () => {
    if (img.src.endsWith(PLACEHOLDER)) return;
    if (isUrl(item.photo)) failed.add(item.photo.replace(/^http:/i, 'https:'));
    img.src = PLACEHOLDER;
    onfail?.();
  });
  img.src = src || PLACEHOLDER;
  return img;
}

// Waits for images before printing. One that is slow or blocked is replaced by the placeholder.
export function settle(imgs, ms = 5000) {
  return Promise.all(
    imgs.map(
      (img) =>
        new Promise((done) => {
          const ok = () => img.complete && img.naturalWidth > 0;
          if (ok()) return done();
          const timer = setTimeout(() => {
            if (!ok()) img.src = PLACEHOLDER;
            setTimeout(done, 200);
          }, ms);
          img.addEventListener('load', () => {
            clearTimeout(timer);
            done();
          });
        }),
    ),
  );
}

async function shrink(source, max, quality) {
  const bitmap = await createImageBitmap(source);
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', { width: Math.max(1, Math.round(bitmap.width * k)), height: Math.max(1, Math.round(bitmap.height * k)) });
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', quality);
}

export async function addPhotoFiles(files, catalog) {
  const wanted = new Set(catalog.filter((i) => i.photo && !isUrl(i.photo)).map((i) => stem(fileKey(i.photo))));
  const result = { matched: 0, unmatched: [], failed: [], full: false };
  for (const file of files) {
    const key = fileKey(file.name);
    let data;
    try {
      if (file.size > 25_000_000) throw new Error('large');
      data = await shrink(file, 640, 0.82);
    } catch {
      result.failed.push(file.name);
      continue;
    }
    if (!wanted.has(stem(key))) {
      result.unmatched.push(file.name);
      continue;
    }
    uploaded.set(key, data);
    result.matched += 1;
    try {
      sessionStorage.setItem(PREFIX + key, data);
    } catch {
      result.full = true;
    }
  }
  return result;
}

export function clearPhotos() {
  uploaded.clear();
  failed.clear();
  try {
    for (const k of Object.keys(sessionStorage)) if (k.startsWith(PREFIX)) sessionStorage.removeItem(k);
  } catch { /* storage can be blocked */ }
}

// Keeps the photo of one product picked online under its own name.
export async function keepPhoto(file, key) {
  if (file.size > 25_000_000) throw new Error('large');
  const data = await shrink(file, 640, 0.82);
  uploaded.set(fileKey(key), data);
  try {
    sessionStorage.setItem(PREFIX + fileKey(key), data);
  } catch { /* storage is full, memory still has it */ }
}

// Small copies of uploaded photos for the AI. External URLs are never included.
export async function photosForAi(items, max, side = 256) {
  const out = [];
  for (const item of items) {
    if (out.length >= max) break;
    const data = uploadedPhoto(item);
    if (!data) continue;
    try {
      const bytes = Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0));
      const small = await shrink(new Blob([bytes], { type: 'image/jpeg' }), side, 0.75);
      out.push({ id: item.id, mime: 'image/jpeg', data: small.split(',')[1] });
    } catch { /* skip an unreadable photo */ }
  }
  return out;
}

export const missingPhotos = (catalog) => catalog.filter((i) => !photoSource(i)).length;
