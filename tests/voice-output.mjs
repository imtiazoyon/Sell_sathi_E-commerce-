import assert from 'node:assert/strict';
import {outputChoices,speakerCandidate,uniqueCandidate,actualSink,routeAudio} from '../web/modules/voice/audio-output.js';
const list=outputChoices([{kind:'audioinput',deviceId:'mic',label:'Mic'},{kind:'audiooutput',deviceId:'default',label:'Default - Speaker'},{kind:'audiooutput',deviceId:'a',label:'Built-in speaker'},{kind:'audiooutput',deviceId:'h',label:'Bluetooth headset'},{kind:'audiooutput',deviceId:'e',label:'Earpiece'},{kind:'audiooutput',deviceId:'a',label:'duplicate'}]);
assert.equal(list.length,4);assert.equal(uniqueCandidate(list,'earpiece').id,'e');assert.equal(uniqueCandidate(outputChoices([{kind:'audiooutput',deviceId:'communications',label:'Communications (Earpiece)'}]),'earpiece'),null);assert.equal(speakerCandidate(list).id,'a');assert(!speakerCandidate(outputChoices([{kind:'audiooutput',deviceId:'default',label:'Default - speaker'}])));
assert(!speakerCandidate(outputChoices([{kind:'audiooutput',deviceId:'x',label:'Speaker One'},{kind:'audiooutput',deviceId:'y',label:'Speaker Two'}])));
const ctx={sinkId:'',async setSinkId(id){this.sinkId=id}};assert.equal(actualSink(ctx),'');await routeAudio(ctx,'a');assert.equal(actualSink(ctx),'a');await routeAudio(ctx,'');assert.equal(actualSink(ctx),'');
await assert.rejects(()=>routeAudio({},'a'),/unavailable/);await assert.rejects(()=>routeAudio({sinkId:'',setSinkId:async()=>{}},'a'),/not switched/);
await assert.rejects(()=>routeAudio({setSinkId:async()=>{}},'a'),/unavailable/);
console.log('PASS explicit audio output classification, real sink selection, return to default and honest unsupported fallback.');

const {selectLoudspeaker}=await import('../web/modules/voice/audio-output.js');
let chosen='';const fakeSink={sinkId:'',async setSinkId(id){this.sinkId=id;chosen=id;}};const speakerDevices={enumerateDevices:async()=>[{kind:'audiooutput',deviceId:'speaker-1',label:'Built-in speaker'},{kind:'audiooutput',deviceId:'headset-1',label:'Bluetooth headset'}]};
assert.equal(await selectLoudspeaker(fakeSink,()=>true,speakerDevices),true);assert.equal(chosen,'speaker-1');
assert.equal(await selectLoudspeaker(fakeSink,()=>true,{enumerateDevices:async()=>[{kind:'audiooutput',deviceId:'headset-1',label:'Headset'}]}),false);assert.equal(chosen,'speaker-1');
assert.equal(await selectLoudspeaker({},()=>true,speakerDevices),false);assert.equal(await selectLoudspeaker(fakeSink,()=>false,speakerDevices),false);console.log('PASS single loudspeaker selects verified speaker only, unsupported and ended calls do not claim success.');
