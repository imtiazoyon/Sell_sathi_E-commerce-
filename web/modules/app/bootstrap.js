import {session,handleRedirect,logoutAccount} from '../core/account-session.js';
import {state} from '../core/state.js';
import {app,run,requestRender,toast} from '../core/ui.js';
import {resetLocal} from '../customer/auth.js';
import {rpc,refresh} from '../core/api.js';
import {linkedProduct,routePage} from './router.js';
import {unmountStorefront} from '../storefront/catalog.js';

export function restoreSession(){
  const redirectResult=handleRedirect();
  if (session?.recovery) {state.page='login';requestRender();}
  else if (session)
    run(async () => {
      try {
        await refresh();
        const route=routePage();state.page = linkedProduct?'store':state.role==='admin'&&['admin','account','chat','store'].includes(route)?route:state.role==='buyer'&&['store','account','cart','wishlist','chat'].includes(route)?route:state.role==='admin'?'admin':'store';
        requestRender();
      } catch (e) {
        if(!session){resetLocal();state.page='login';requestRender();toast('Session expired. Please sign in.');}
        else{unmountStorefront();app.innerHTML='<div class="panel"><h2>Connection unavailable</h2><p>Your sign-in is saved. Retry when connected.</p><button data-session-retry>Retry</button></div>';app.querySelector('[data-session-retry]').onclick=restoreSession;}
      }
    });
  else
    run(async () => {
      try {
        state.data.products = await rpc('lab_public_catalog', {});
        requestRender();
        if(redirectResult==='error')toast('Email link expired or invalid. Please request a new one.');
      } catch (e) {
        unmountStorefront();
        app.innerHTML =
          '<div class="panel"><h2>Store unavailable</h2><p>Check your connection and refresh.</p><button data-nav="store">Retry</button></div>';
        throw e;
      }
    });
}
