import {openGeminiTextTest,closeGeminiTextTest,handleGeminiTextSubmit} from './gemini-text-test.js';
import {calls} from '../voice/calling.js';
import {closeVoiceDemo} from '../voice/voice-demo.js';
import {startChatOrder} from './chat-order.js';
import {paintInbox,unmountInbox,decodeThreads,decodeHistory,decodeSend,decodeCalls,mergeMessages,draftPresentation} from './typed/inbox-react.js';
import {state} from '../core/state.js';
import {session,currentAccess,accountGeneration} from '../core/account-session.js';
import {rpc} from '../core/api.js';
import {app,requestRender,run,toast} from '../core/ui.js';

import {createMarketChat} from './chat-runtime.js';
export const {stopChat,activateChat,mountChat,handleChatClick,handleChatInput,handleChatSubmit}=createMarketChat({openGeminiTextTest,closeGeminiTextTest,handleGeminiTextSubmit,calls,closeVoiceDemo,startChatOrder,paintInbox,unmountInbox,decodeThreads,decodeHistory,decodeSend,decodeCalls,mergeMessages,draftPresentation,state,session:()=>session,generation:()=>accountGeneration,currentAccess,rpc,app,requestRender,run,toast});
