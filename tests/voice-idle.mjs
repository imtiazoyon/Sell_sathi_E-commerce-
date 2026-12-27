import assert from 'node:assert/strict';
import {createIdleGuard,SILENCE_MS,HOLD_MS,RESPONSE_GRACE_MS,speechEnergy} from '../web/modules/voice/idle-guard.js';
import {readProviderMessage} from '../web/modules/voice/protocol.js';
import {callOutcome} from '../web/modules/voice/call-records.js';
const silent=new Float32Array(640),background=new Float32Array(640).fill(.003),voice=new Float32Array(640).fill(.04);
assert(!speechEnergy(silent));assert(!speechEnergy(background));assert(speechEnergy(voice));
let g=createIdleGuard();assert(!g.expired(99999));g.ready(0);g.frame(background,6000);assert(!g.expired(6999));assert(g.expired(SILENCE_MS));
g=createIdleGuard();g.ready(0);g.frame(voice,6000);g.frame(voice,6040);assert(!g.expired(7000));assert(!g.expired(15000));g.provider(16000);assert(!g.expired(23000));g.turnComplete(24000);assert(!g.expired(31000,{playing:true}));assert(!g.expired(32000));assert(!g.expired(38999));assert(g.expired(39000));
g=createIdleGuard();g.ready(0);assert(!g.hold(200));g.frame(voice,1000);g.frame(voice,1040);assert(g.hold(2000));assert(!g.hold(3000));g.turnComplete(3000);assert(!g.expired(10000));assert(!g.expired(2000+HOLD_MS-1));assert(!g.expired(2000+HOLD_MS));assert(g.expired(2000+HOLD_MS+SILENCE_MS));
g=createIdleGuard();g.ready(0);g.frame(voice,1000);g.frame(voice,1040);assert(g.hold(2000));g.frame(voice,5000);g.frame(voice,5040);assert(g.hold(6000));assert(!g.expired(20000)); // Fresh explicit request may hold again, still bounded.
g=createIdleGuard();g.ready(0);assert(!g.expired(10000,{toolBusy:true}));assert(!g.expired(15000));assert(g.expired(22000)); // Do not time out an in-flight tool.
g=createIdleGuard();g.ready(0);g.provider(1000);assert(!g.expired(10000));assert(!g.expired(1000+RESPONSE_GRACE_MS));assert(g.expired(1000+RESPONSE_GRACE_MS+7000)); // Stalled provider is bounded.
const wait={toolCall:{functionCalls:[{id:'wait-1',name:'wait_demo_call',args:{}}]}};
assert(readProviderMessage(wait,false,false).unsupportedTool);
assert.deepEqual(readProviderMessage(wait,false,true).waitRequest,{id:'wait-1',name:'wait_demo_call'});
assert(readProviderMessage({toolCall:{functionCalls:[{id:'x',name:'wait_demo_call',args:{seconds:999}}]}},true,true).unsupportedTool);
assert.equal(callOutcome({},'৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে।'),'timeout');
console.log('PASS 7s caller silence, noise threshold, speech/response/playback/tool protection, explicit bounded wait, fresh speech, no unsupported tool, timeout outcome.');
