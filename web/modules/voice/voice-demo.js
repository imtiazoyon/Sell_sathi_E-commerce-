import {state} from '../core/state.js';
import {currentAccess,session,accountGeneration} from '../core/account-session.js';
import {recordCallStart,recordCallEnd} from './call-records.js';
import {createVoiceDemo} from './voice-demo-runtime.js';
export const {openVoiceDemo,closeVoiceDemo}=createVoiceDemo({state:()=>state,session:()=>session,accountGeneration:()=>accountGeneration,currentAccess,recordCallStart,recordCallEnd});
