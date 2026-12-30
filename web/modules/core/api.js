import {BASE,KEY} from '../config.js';
import {state} from './state.js';
import {session,accountGeneration,currentAccess} from './account-session.js';
import {toast,requestRender} from './ui.js';
import {createMarketApi} from './api-runtime.js';
export const {rpc,refresh,mutate,doAction}=createMarketApi({base:BASE,key:KEY,state:()=>state,session:()=>session,generation:()=>accountGeneration,currentAccess,requestKey:()=>crypto.randomUUID(),toast,render:()=>requestRender()});
