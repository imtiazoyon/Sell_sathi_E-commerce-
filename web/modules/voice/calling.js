import {installHumanCalls} from './human-call.js';
import {state} from '../core/state.js';
import {session} from '../core/account-session.js';
import {rpc} from '../core/api.js';
import {openVoiceDemo} from './voice-demo.js';
export const calls=installHumanCalls({rpc:(n,args)=>rpc(n,args,true),identity:()=>session&&!session.recovery&&['buyer','admin'].includes(state.role)&&state.data.email?state.role+':'+state.data.email:null,aiFallback:async route=>{
 if(state.page!=='chat'){route.stream.getTracks().forEach(t=>t.stop());await route.context?.close().catch(()=>{});route.done();throw Error('Return to the Inbox.');}
 await openVoiceDemo(route);
},onHistory:()=>window.dispatchEvent(new CustomEvent('salessathi-voice-recorded'))});
