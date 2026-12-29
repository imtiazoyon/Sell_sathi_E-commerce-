import {session,currentAccess} from '../core/account-session.js';
import {state} from '../core/state.js';
import {modal,showModal,closeModal} from '../core/ui.js';

// This optional fixed-fixture test intentionally does NOT use chat send,
// message history, customer data, call routing, or order APIs.
const ENDPOINT='https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/gemini-text-pilot-market';
const VIEW='gemini-text-test';
const allowed=new Set(['product','suggestion','followup']);
let generation=0,controller=null;
const scope=()=>session&&!session.recovery&&state.page==='chat'&&state.data.email?state.role+':'+state.data.email:null;
export function closeGeminiTextTest(){
 generation++;controller?.abort();controller=null;
 if(modal.open&&modal.dataset.view===VIEW)closeModal(true);
}
export function openGeminiTextTest(){
 const active=scope();if(!active)return;
 closeGeminiTextTest();
 showModal('<section class="panel"><h2>Gemini Text · নমুনা পরীক্ষা</h2><p>Flash-Lite text model-এর test। এই test-এ কোনো বাস্তব message, order, phone বা account তথ্য Google-এ যায় না। কেবল নির্ধারিত নমুনা ব্যবহার হবে।</p><form class="form vertical" data-form="gemini-text-test"><label>Test scenario <select name="scenario"><option value="product">পণ্যের দাম ও স্টক</option><option value="suggestion">Product suggestion</option><option value="followup">আগের প্রসঙ্গ ধরে উত্তর</option></select></label><label><input type="checkbox" name="consent" value="yes" required> আমার বয়স ১৮+ এবং নমুনা তথ্য Google-এ পাঠাতে সম্মত।</label><button class="primary" type="submit">Gemini test করুন</button></form><p role="status" aria-live="polite" data-gemini-test-result>এখনো test হয়নি।</p></section>',VIEW);
}
export function handleGeminiTextSubmit(form,data){
 if(form.dataset.form!==VIEW)return false;
 const key=scope(),version=generation;
 if(!key||modal.dataset.view!==VIEW||!modal.open||controller)return true;
 const scenario=String(data.get('scenario')||'');
 if(!allowed.has(scenario)||data.get('consent')!=='yes')return true;
 const result=modal.querySelector('[data-gemini-test-result]'),button=form.querySelector('button[type=submit]');
 if(!result||!button)return true;
 const signal=new AbortController();controller=signal;button.disabled=true;result.textContent='Gemini উত্তর তৈরি করছে…';
 const valid=()=>scope()===key&&generation===version&&modal.open&&modal.dataset.view===VIEW&&!!result.isConnected;
 const timer=setTimeout(()=>signal.abort(),32000);
 void (async()=>{
  try{
   const token=await currentAccess();if(!valid()||signal.signal.aborted)return;
   const response=await fetch(ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({scenario,consent:'adult-synthetic-google-v1'}),cache:'no-store',signal:signal.signal});
   const j=await response.json().catch(()=>null);if(!valid())return;
   if(!response.ok||j?.synthetic!==true||j.model!=='gemini-3.5-flash-lite'||typeof j.reply!=='string')throw Error(j?.error||'Test unavailable');
   result.textContent=j.reply.slice(0,1800)+' | '+(j.elapsedMs/1000).toFixed(1)+' সেকেন্ড · '+j.calls+' model request';
  }catch(e){if(valid())result.textContent='Test ব্যর্থ: '+String(e.message||'আবার চেষ্টা করুন।').slice(0,200);}
  finally{clearTimeout(timer);if(controller===signal)controller=null;if(valid())button.disabled=false;}
 })();
 return true;
}
modal.addEventListener('close',()=>{if(modal.dataset.view===VIEW){generation++;controller?.abort();controller=null;}});
