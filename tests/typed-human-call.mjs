import assert from 'node:assert/strict';
import {parseCallRow} from '../web/modules/voice/human-call.js';
const id=crypto.randomUUID(),now=new Date().toISOString();
const base={id,direction:'buyer',phase:'ringing',mine:null,incoming:true,ring_until:now,server_now:now,outcome:null,offer:null,answer:null,privateField:'not projected'};
const row=parseCallRow(base);assert.equal(row.mine,false);assert(!Object.hasOwn(row,'privateField'));assert.equal(row.incoming,true);
assert.equal(parseCallRow(null),null);
for(const patch of [{id:'bad'},{direction:'owner'},{phase:'connected'},{ring_until:'bad'},{mine:'true'},{incoming:1},{offer:{type:'answer',sdp:'bad'}},{answer:{type:'answer',sdp:'x'.repeat(200001)}}])assert.throws(()=>parseCallRow({...base,...patch}),/Invalid call/);
assert.deepEqual(parseCallRow({...base,phase:'human',mine:true,offer:{type:'offer',sdp:'v=0',other:1}}).offer,{type:'offer',sdp:'v=0'});
console.log('PASS typed call row/SDP parsing, explicit role and phase, private fields not projected');
