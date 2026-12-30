import { state } from './state.js';
import {unmountEngagementPanel} from '../storefront/typed/engagement-react.js';
import {unmountEditor} from '../seller/typed/seller-react.js';
import { unmountProductDetail } from '../storefront/typed/catalog-react.js';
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
  const modalStatus=modal.open&&modal.querySelector('[data-modal-status]');
  if(modalStatus)modalStatus.textContent=s;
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

export function showModal(content, view = '', mount = null) {
  const close = modal.querySelector('.modal-close');
  if (close && close.parentElement !== modal) modal.insertBefore(close, modalBody);
  modal.dataset.view = view;
  unmountEngagementPanel();unmountProductDetail();unmountEditor();
  modalBody.innerHTML = content;
  if(typeof mount==='function')mount(modalBody);
  const slot = modalBody.querySelector('[data-modal-close-slot]');
  if (close && slot) slot.append(close);
  if (!modal.open) {
    if(view==='product'&&!history.state?.marketModal)history.pushState({...history.state,marketModal:true},'',location.href);
    modal.showModal();
  }
  modal.scrollTop = 0;
}

let suppressCloseHistory=false;
export function closeModal(transition=false) {
  if(!modal.open)return;
  suppressCloseHistory=transition;
  modal.close();
}
modal.addEventListener('close',()=>{
 if(!modal.open){const close=modal.querySelector('.modal-close');if(close&&close.parentElement!==modal)modal.insertBefore(close,modalBody);unmountEngagementPanel();unmountProductDetail();unmountEditor();modal.onscroll=null;}
  if(suppressCloseHistory){suppressCloseHistory=false;return;}
  if(history.state?.marketModal)history.back();
});

// The entry point registers the renderer once; feature modules need no circular imports.
let renderPage;
export function registerRenderer(fn) {
  renderPage = fn;
}
export function requestRender() {
  if (!renderPage) throw Error('Renderer has not been registered');
  return renderPage();
}
