import {session,currentAccess,accountGeneration} from '../core/account-session.js';
import {state} from '../core/state.js';
import {modal,showModal,closeModal} from '../core/ui.js';

import {createGeminiTextTest} from './gemini-text-test-runtime.js';
export const {closeGeminiTextTest,openGeminiTextTest,handleGeminiTextSubmit}=createGeminiTextTest({state,session:()=>session,generation:()=>accountGeneration,currentAccess,modal,showModal,closeModal});
