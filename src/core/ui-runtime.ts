type Port={state:{busy:boolean;toastTimer:number|undefined};unmountEngagementPanel:()=>void;unmountEditor:()=>void;unmountProductDetail:()=>void};
export function createMarketUi(p:Port){
 const {state,unmountEngagementPanel,unmountEditor,unmountProductDetail}=p;
const $ = (id:string) => document.getElementById(id);

const app = $('app')!;

const modal = $('modal') as HTMLDialogElement;

const modalBody = $('modalBody')!;

const esc = (s:unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      } as Record<string,string>)[c],
  );

const money = (n:unknown) => '৳' + Number(n).toLocaleString('en-BD');

const pretty = (s:unknown) =>
  String(s)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const cleanError = (e:unknown) => e instanceof Error?e.message||'Please try again.':e&&typeof e==='object'&&typeof (e as Record<string,unknown>).message==='string'?String((e as Record<string,unknown>).message):'Please try again.';

function toast(s:string) {
  const modalStatus=modal.open&&modal.querySelector('[data-modal-status]');
  if(modalStatus)modalStatus.textContent=s;
  $('toast')!.textContent = s;
  $('toast')!.hidden = false;
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => ($('toast')!.hidden = true), 5200);
}

function run(fn:()=>unknown) {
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

function showModal(content:string, view = '', mount:((host:HTMLElement)=>unknown)|null = null) {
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
function closeModal(transition=false) {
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
let renderPage:(()=>unknown)|undefined;
function registerRenderer(fn:()=>unknown) {
  renderPage = fn;
}
function requestRender() {
  if (!renderPage) throw Error('Renderer has not been registered');
  return renderPage();
}

return {$,app,modal,modalBody,esc,money,pretty,cleanError,toast,run,showModal,closeModal,registerRenderer,requestRender};
}
