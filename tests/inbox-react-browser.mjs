import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../web/',import.meta.url)),origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev',backend='https://frbikbjrecggtztnohrg.supabase.co';
const a='12345678-1234-4321-8765-123456789abc',b='abcdefab-1234-4321-8765-123456789abc',call='11111111-1111-4111-8111-111111111111';
const at=i=>new Date(Date.UTC(2026,11,30,0,i)).toISOString();
const message=(i,body='Fixture message '+i,sender_role='buyer')=>({id:i,body,sender_role,sent_at:at(i)});
const thread=(id,name)=>({id,buyer_name:name,last_message_at:at(61),preview:'Preview <img src=x>',last_role:'buyer'});
const draft={id:61,items:[{id:42,title:'Fixture product',quantity:1,price:50,variant_family:null,variant_size:null,variant_color:null}],expires_at:'2035-01-01T00:00:00Z',status:'pending'};
const recent=[...Array.from({length:50},(_,j)=>message(j+11)),{...message(61,'<img src=x> https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/?product=42','ai'),order_draft:draft}];
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const role of ['buyer','admin']){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  let polls=0,oldRequests=0,holdOld=null,oldStarted=false;const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===backend&&req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}});
   if(u.origin===backend&&u.pathname.startsWith('/rest/v1/rpc/')){
    const n=u.pathname.split('/').pop(),args=req.postDataJSON(),token=req.headers().authorization;
    let value;
    if(n==='market_chat_list'){polls++;value=token==='Bearer new-fixture'?[]:(role==='buyer'?[thread(a,'Buyer A')]:[thread(a,'Buyer A <img src=x>'),thread(b,'Buyer B')]);}
    else if(n==='market_chat_history'){
     if(token==='Bearer new-fixture')value={thread_id:null,messages:[],has_more:false};
     else if(args.p_thread===b){value={thread_id:b,messages:[message(101,'PRIVATE B')],has_more:false};}
     else if(args.p_before){oldRequests++;value={thread_id:a,messages:Array.from({length:10},(_,j)=>message(j+1)),has_more:false};}
     else {value={thread_id:a,messages:recent,has_more:true};if(holdOld){oldStarted=true;await holdOld.promise}}
    }else if(n==='market_voice_call_records')value=[];
    else if(n==='market_human_call_history')value=token==='Bearer new-fixture'?[]:[{id:call,sent_at:at(62),duration_seconds:45,outcome:'ended',kind:'human',direction:'admin'}];
    else return r.fulfill({status:403,json:{message:'Unexpected fixture RPC'}});
    return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':origin},json:value});
   }
   if(u.origin!==origin)return r.abort();
   const rel=u.pathname==='/'?'index.html':u.pathname.slice(1);
   if(rel==='app.js')return r.fulfill({contentType:'text/javascript',body:`
import {state} from './modules/core/state.js';
import {saveSession} from './modules/core/account-session.js';
import {mountChat,activateChat,stopChat} from './modules/inbox/chat.js';
import {registerRenderer} from './modules/core/ui.js';
import {registerEvents} from './modules/app/events.js';
const credential=token=>({access_token:token,refresh_token:token+'-refresh',expires_at:Date.now()/1000+3600});
saveSession(credential('old-fixture'));state.role='${role}';state.page='chat';state.data.email='same@example.invalid';
document.body.classList.add('chat-active');registerRenderer(()=>{mountChat();activateChat()});mountChat();activateChat();registerEvents();
window.replaceFixtureAccount=()=>{saveSession(credential('new-fixture'));state.role='buyer';mountChat();activateChat()};
window.stopFixture=stopChat;
`});
   try{const f=path.resolve(root,rel);if(!f.startsWith(root))return r.abort();return r.fulfill({body:await fs.readFile(f),contentType:rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.html')?'text/html':'application/octet-stream'});}catch{return r.fulfill({status:404})}
  });
  await page.goto(origin);
  if(role==='admin'){await page.locator('[data-chat-thread="'+a+'"]').click()}
  await page.locator('.chat-product-link').waitFor();
  assert.equal(await page.locator('.chat-product-link').getAttribute('href'),origin+'/?product=42');
  assert.equal(await page.locator('#chat-stream img[src=x],#chat-threads img[src=x]').count(),0);
  assert.match(await page.locator('.chat-text').last().innerText(),/<img src=x>/);
  assert.equal(await page.locator('[data-review-chat-draft]').count(),role==='buyer'?1:0);
  await page.locator('.chat-line.'+(role==='admin'?'outgoing':'incoming')+' .chat-call-record').waitFor();
  // Keep typed draft and same textarea identity across refresh; polling must not steal focus.
  const composer=page.locator('#chat-message');await composer.fill('Unsent private draft');await composer.focus();
  await page.evaluate(()=>{window.originalComposer=document.getElementById('chat-message')});
  const before=polls;await page.waitForFunction(()=>document.querySelector('#chat-status')?.textContent.includes('Updated'));
  for(let i=0;i<40&&polls<=before;i++)await page.waitForTimeout(150);
  assert(polls>before);assert.equal(await composer.inputValue(),'Unsent private draft');
  assert(await page.evaluate(()=>document.activeElement===window.originalComposer&&document.getElementById('chat-message')===window.originalComposer));
  // Pager should insert older history without dragging user down to the newest line.
  await page.locator('#chat-stream').evaluate(el=>el.scrollTop=0);
  const h=await page.locator('#chat-stream').evaluate(el=>el.scrollHeight);
  await page.locator('[data-chat-older]').click();await page.getByText('Fixture message 1',{exact:true}).waitFor();
  const scroll=await page.locator('#chat-stream').evaluate(el=>({height:el.scrollHeight,top:el.scrollTop}));
  assert(oldRequests===1&&scroll.height>h&&Math.abs(scroll.top-(scroll.height-h))<100,'older scroll anchor');
  if(role==='admin'){
   await page.setViewportSize({width:1280,height:844});
   await page.locator('[data-chat-thread="'+b+'"]').click();await page.getByText('PRIVATE B',{exact:true}).waitFor();
   assert.equal(await page.locator('#chat-stream').getByText('Fixture message 1',{exact:true}).count(),0);assert.equal(await composer.inputValue(),'');
   await page.locator('[data-chat-thread="'+a+'"]').click();await page.locator('.chat-product-link').waitFor();assert.equal(await composer.inputValue(),'Unsent private draft');
  }
  // The old response cannot repopulate the Inbox after explicit same-email sign-in.
  let resolve;holdOld={promise:new Promise(r=>resolve=r)};
  await page.locator('[data-chat-refresh]').click();
  for(let i=0;i<40&&!oldStarted;i++)await page.waitForTimeout(100);
  assert(oldStarted);await page.evaluate(()=>window.replaceFixtureAccount());resolve();holdOld=null;
  await page.locator('.chat-welcome').waitFor();await page.waitForTimeout(300);
  assert.equal(await page.locator('#chat-stream .chat-bubble').count(),0);assert.equal(await composer.inputValue(),'');
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
  assert.deepEqual(errors,[]);await page.evaluate(()=>window.stopFixture());assert.equal(await page.locator('.chat-shell').count(),0);await page.close();
 }
 console.log('PASS actual React Inbox: literal text, caller alignment, role-gated draft, poll focus, pagination anchor, thread switch/draft, stale same-email response, unmount, three viewport widths.');
}finally{await browser.close()}
