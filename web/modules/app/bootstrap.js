import {session,accountGeneration,handleRedirect} from '../core/account-session.js';
import {state} from '../core/state.js';
import {app,run,requestRender,toast} from '../core/ui.js';
import {resetLocal} from '../customer/auth.js';
import {rpc,refresh} from '../core/api.js';
import {linkedProduct,routePage} from './router.js';
import {unmountStorefront} from '../storefront/catalog.js';
import {createBootstrap} from '../core/bootstrap-runtime.js';
export const {restoreSession}=createBootstrap({session:()=>session,generation:()=>accountGeneration,handleRedirect,state,app,run,render:()=>requestRender(),toast,resetLocal,rpc,refresh,linkedProduct,routePage,unmountStorefront});
