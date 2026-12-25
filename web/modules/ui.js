import { state } from './state.js';
export const $ = (id) => document.getElementById(id);

export const app = $('app');

export const modal = $('modal');

export const modalBody = $('modalBody');

export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );

export const money = (n) => '৳' + Number(n).toLocaleString('en-BD');

export const pretty = (s) =>
  String(s)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

export const cleanError = (e) => e.message || 'Please try again.';

export function toast(s) {
  $('toast').textContent = s;
  $('toast').hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => ($('toast').hidden = true), 5200);
}

export function run(fn) {
  if (state.busy) return;
  state.busy = true;
  document.body.setAttribute('aria-busy', 'true');
  return Promise.resolve()
    .then(fn)
    .catch((e) => toast(cleanError(e)))
    .finally(() => {
      state.busy = false;
      document.body.removeAttribute('aria-busy');
    });
}

export function showModal(content) {
  modalBody.innerHTML = content;
  if (!modal.open) modal.showModal();
}

export function closeModal() {
  modal.close();
}

// The entry point registers the renderer once; feature modules need no circular imports.
let renderPage;
export function registerRenderer(fn) {
  renderPage = fn;
}
export function requestRender() {
  if (!renderPage) throw Error('Renderer has not been registered');
  return renderPage();
}
