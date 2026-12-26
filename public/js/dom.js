import { t } from './i18n.js';

export const $ = (id) => document.getElementById(id);

// el('button', { type: 'button', onclick }, 'text', node). Text is always inserted as text, never as HTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'css') for (const [name, v] of Object.entries(value)) node.style.setProperty(name, v);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const button = (label, onclick, props = {}) => el('button', { type: 'button', onclick, ...props }, label);

// A text box that wraps and grows with its text. Enter sends the form, Shift+Enter starts a new line.
export function textBox(props) {
  const fit = () => {
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight + 2}px`;
  };
  const box = el('textarea', { maxLength: 300, autocomplete: 'off', ...props, onkeydown: (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    box.form.requestSubmit();
  } });
  box.addEventListener('input', fit);
  requestAnimationFrame(fit);
  return box;
}

let timer;
export function toast(text, ms = 5000) {
  const box = $('toast');
  box.textContent = text;
  box.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => {
    box.hidden = true;
  }, ms);
}

export function openDialog(title, body) {
  const box = $('dialog');
  const close = () => box.close();
  box.replaceChildren(
    el('div', { className: 'dialog-head' }, el('h2', { id: 'dialog-title' }, title), button(t('close'), close)),
    el('div', { className: 'dialog-body' }, body),
  );
  box.setAttribute('aria-labelledby', 'dialog-title');
  if (!box.open) box.showModal();
  return close;
}

export function saveFile(content, name) {
  const url = URL.createObjectURL(content);
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
