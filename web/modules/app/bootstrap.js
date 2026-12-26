import {session,handleRedirect,logoutAccount} from '../core/account-session.js';
import {state} from '../core/state.js';
import {app,run,requestRender,toast} from '../core/ui.js';
import {resetLocal} from '../customer/auth.js';
import {rpc,refresh} from '../core/api.js';
import {linkedProduct} from './router.js';

export function restoreSession(){
  const redirectResult=handleRedirect();
  if (session?.recovery) {state.page='login';requestRender();}
  else if (session)
    run(async () => {
      try {
        await refresh();
        state.page = linkedProduct ? 'store' : state.role === 'admin' ? 'admin' : 'store';
        requestRender();
      } catch (e) {
        await logoutAccount();resetLocal();state.page='login';requestRender();
        toast('Could not restore session. Please log in or retry when connected.');
      }
    });
  else
    run(async () => {
      try {
        state.data.products = await rpc('lab_public_catalog', {});
        requestRender();
        if(redirectResult==='error')toast('Email link expired or invalid. Please request a new one.');
      } catch (e) {
        app.innerHTML =
          '<div class="panel"><h2>Store unavailable</h2><p>Check your connection and refresh.</p><button data-nav="store">Retry</button></div>';
        throw e;
      }
    });
}
