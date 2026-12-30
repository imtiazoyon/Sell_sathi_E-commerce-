import assert from 'node:assert/strict';
import {encodePcm,decodePcm,audioFrame,voiceSocketURL,readProviderMessage,MODEL,MAX_CALL_MS} from '../web/modules/voice/protocol.js';
assert.equal(MODEL,'models/gemini-live-1');assert.equal(MAX_CALL_MS,300000);
const input=new Float32Array([-1,-.5,0,.5,1]);const data=encodePcm(input);
assert.deepEqual([...Buffer.from(data,'base64')],[0,128,0,192,0,0,0,64,255,127]);
const samples=decodePcm(data);for(let i=0;i<input.length;i++)assert(Math.abs(samples[i]-input[i])<=1/32768);
assert.equal(audioFrame(input,16000).realtimeInput.audio.mimeType,'audio/pcm;rate=16000');
assert.equal(audioFrame(input,48000).realtimeInput.audio.mimeType,'audio/pcm;rate=48000');
assert.throws(()=>audioFrame(input,1));
assert.throws(()=>decodePcm('AA=='));
assert.throws(()=>voiceSocketURL('long-lived-key'));
assert(voiceSocketURL('auth_tokens/test-fixture-key-12345').includes('BidiGenerateContentConstrained?access_token=auth_tokens%2F'));
assert(readProviderMessage({setupComplete:{}}).ready);
const event=readProviderMessage({serverContent:{interrupted:true,modelTurn:{parts:[{text:'not displayed'},{inlineData:{mimeType:'audio/pcm;rate=24000',data}},{inlineData:{mimeType:'video/mp4',data}}]}}});
assert(event.interrupted);assert.equal(event.audio.length,1);
assert.equal(readProviderMessage({server_content:{model_turn:{parts:[{inline_data:{mime_type:'audio/pcm; rate=24000',data}},{inline_data:{mime_type:'audio/pcm;rate=16000',data}}]}}}).audio.length,1);
assert(readProviderMessage({goAway:{}}).goAway);assert(readProviderMessage({error:{}}).error);
console.log('PASS voice protocol PCM signed endian, proper media rates, token-only constrained WebSocket, audio filtering and interruption.');

// Execute the actual AudioWorklet source with a synthetic 48 kHz and 44.1 kHz
// stream. Assert exact 16 kHz packet rate, including non-integer device ratios.
import fs from 'node:fs';
import vm from 'node:vm';
const worklet=fs.readFileSync(new URL('../web/modules/voice/capture-worklet.js',import.meta.url),'utf8');
for(const rate of [48000,44100,16000]){
 let Processor,frames=[];
 vm.runInNewContext(worklet,{sampleRate:rate,Float32Array,Math,AudioWorkletProcessor:class{constructor(){this.port={postMessage:frame=>frames.push(new Float32Array(frame))};}},registerProcessor:(_,p)=>Processor=p});
 const x=new Processor();
 for(let n=0;n<rate;n+=128){const packet=new Float32Array(Math.min(128,rate-n)).fill(.25);assert(x.process([[packet]],[]));}
 assert.equal(frames.length,25);assert(frames.every(frame=>frame.length===640&&frame.every(x=>Math.abs(x-.25)<1e-6)));
}
console.log('PASS capture worklet 48k/44.1k/16k to 16 kHz 40 ms packets.');

const tool=readProviderMessage({toolCall:{functionCalls:[{id:'end-42',name:'end_demo_call',args:{}}]}});assert.deepEqual(tool.endRequest,{id:'end-42',name:'end_demo_call'});
assert(!readProviderMessage({serverContent:{turnComplete:true}}).endRequest);
assert(readProviderMessage({toolCall:{functionCalls:[{id:'x',name:'delete_order',args:{}}]}}).unsupportedTool);
assert(readProviderMessage({toolCall:{functionCalls:[{id:'x',name:'end_demo_call',args:{other:'anything'}}]}}).unsupportedTool);
assert(readProviderMessage({toolCall:{functionCalls:[{id:'x',name:'end_demo_call'},{id:'y',name:'end_demo_call'}]}}).unsupportedTool);
console.log('PASS only the exact current-call hangup function is accepted.');

const lookup=(id,args)=>({id,name:'find_market_products',args});
const a=lookup('a',{query:'phone',mode:'suggest',maxPrice:20000}),b=lookup('b',{query:'42',mode:'search'});
const message=(...calls)=>({toolCall:{functionCalls:calls}});
assert(readProviderMessage(message(a),false,false,true).sharedRequest);
assert(readProviderMessage(message(a),false,false,false).unsupportedTool);
assert.equal(readProviderMessage(message(a,b),false,false,true).catalogRequests.length,2);
assert(readProviderMessage(message(a,a),false,false,true).unsupportedTool);
assert(readProviderMessage(message(lookup('bad',{query:'phone',mode:'suggest',maxPrice:-5})),false,false,true).unsupportedTool);
assert(readProviderMessage(message(a,{id:'z',name:'remember_public_context',args:{productIds:[42],topic:'product'}}),false,false,true).unsupportedTool);
console.log('PASS catalog-only and bounded comparison lookup batches, optional memory separate.');
