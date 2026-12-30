import assert from 'node:assert/strict';
import {registerMarketEvents} from '../web/modules/core/events-runtime.js';
class Node{constructor(d={}){this.dataset=d;this.isConnected=true;this.disabled=false}closest(){return this}}
class Form extends Node{}
globalThis.Element=globalThis.HTMLElement=globalThis.HTMLButtonElement=Node;globalThis.HTMLFormElement=Form;
const listeners={};globalThis.document={addEventListener:(event,handler)=>{(listeners[event]??=[]).push(handler)}};
globalThis.FormData=class{constructor(form){this.form=form}};
const seen=[],state={role:'buyer',busy:false},session={recovery:false};const p=new Proxy({state,session:()=>session,nav:x=>seen.push(['nav',x]),openVoiceDemo:()=>seen.push('voice'),handleAuthSubmit:()=>true,handleCheckoutSubmit:()=>{seen.push('checkout');return true},handleAuthClick:()=>seen.push('logout')},{get:(o,k)=>o[k]??(()=>false)});
registerMarketEvents(p);const click=(d,opts={})=>{const button=new Node(d);Object.assign(button,opts);listeners.click[0]({target:button})};
click({nav:'chat'});assert.deepEqual(seen,[['nav','chat']]);click({voiceDemoOpen:''},{disabled:true});click({nav:'store'},{isConnected:false});assert.equal(seen.length,1);
session.recovery=true;click({nav:'store'});assert.equal(seen.length,1);click({logout:''});assert.equal(seen.at(-1),'logout');
listeners.submit[0]({target:new Form({form:'delivery-checkout'}),preventDefault(){}});assert(!seen.includes('checkout'));session.recovery=false;listeners.submit[0]({target:new Form({form:'delivery-checkout'}),preventDefault(){}});assert(seen.includes('checkout'));
console.log('PASS typed Market event runtime: valid/detached controls, recovery navigation and checkout guard');
