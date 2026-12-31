import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../web/',import.meta.url));
const liveOrigin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const qaOrigin='https://salessathi-market-qa.imtiazahmedoyon.workers.dev';
const endpoint='https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/customer';
const backend='https://frbikbjrecggtztnohrg.supabase.co';
const thread='12345678-1234-4321-8765-123456789abc';
const now=new Date().toISOString();
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
 for(const mode of ['gemini','quota','private-qa','marker','private-quota']) {
  const origin=mode.startsWith('private-')?qaOrigin:liveOrigin;
  const qa=mode.startsWith('private-')||mode==='marker';
  const page=await browser.newPage({viewport:{width:mode==='gemini'?1280:390,height:844}});
  let requests=0,sends=0,unexpected=0,privateRequests=0,historyReads=0;const messages=[],errors=[],events=[];
  page.on('pageerror',e=>errors.push(e.message));
  const question='Synthetic product 42 price only.';
  const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===origin&&u.pathname==='/api/qa/gemini-chat'){
    privateRequests++;events.push('private');
    assert(qa);assert.equal(req.method(),'POST');assert.equal(req.headers()['x-qa-session'],'market.fixture.token');
    assert.deepEqual(req.postDataJSON(),{message:question,consent:'adult-public-qa-v1'});assert.equal(sends,0);assert.equal(historyReads,0);
    if(mode==='private-quota')return route.fulfill({status:429,json:{error:'Limit reached'}});
    return route.fulfill({status:200,json:{reply:'<img src=x> Synthetic Gemini reply',model:'gemini-3.5-flash-lite'}});
   }
   if(req.url()===endpoint){
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    requests++;events.push('gemini');
    assert.equal(req.method(),'POST');assert.equal(req.headers().authorization,'Bearer market.fixture.token');assert.deepEqual(req.postDataJSON(),{threadId:thread,messageId:41});
    assert.equal(sends,1);
    if(mode==='quota')return route.fulfill({status:429,headers:cors,json:{}});
    messages.push({id:42,body:'<img src=x> Synthetic Gemini reply',sent_at:now,sender_role:'ai'});
    return route.fulfill({status:200,headers:cors,json:{saved:true}});
   }
   if(u.origin===backend&&req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   if(u.origin===backend&&u.pathname.startsWith('/rest/v1/rpc/')){
    const name=u.pathname.split('/').pop(),args=req.postDataJSON();
    let value;
    if(name==='market_chat_list')value=[{id:thread,buyer_name:'Synthetic buyer',last_message_at:now,preview:null,last_role:null,human_until:null,ai_wait_until:null}];
    else if(name==='market_chat_history'){historyReads++;value={thread_id:thread,messages,has_more:false};}
    else if(name==='market_chat_send'){
     sends++;events.push('persist');assert.equal(args.p_text,question);assert.equal(args.p_thread,thread);assert.match(args.p_key,/^[0-9a-f-]{36}$/);
     const m={id:41,body:question,sent_at:now,sender_role:'buyer'};messages.push(m);value={...m,thread_id:thread};
    }else if(name==='market_voice_call_records'||name==='market_human_call_history')value=[];
    else if(name==='market_human_call_poll')value=null;
    else{unexpected++;return route.fulfill({status:403,headers:cors,json:{message:'Unexpected fixture RPC'}});}
    return route.fulfill({status:200,headers:cors,json:value});
   }
   if(u.origin!==origin){unexpected++;return route.abort();}
   const rel=u.pathname==='/'?'index.html':u.pathname.slice(1);
   if(rel==='app.js')return route.fulfill({contentType:'text/javascript',body:`
import {state} from './modules/core/state.js';
import {saveSession} from './modules/core/account-session.js';
import {mountChat,activateChat} from './modules/inbox/chat.js';
import {registerRenderer} from './modules/core/ui.js';
import {registerEvents} from './modules/app/events.js';
import {calls} from './modules/voice/calling.js';
saveSession({access_token:'market.fixture.token',refresh_token:'mock-refresh',expires_at:Date.now()/1000+3600});
state.role='buyer';state.page='chat';state.data.email='fixture@example.invalid';
document.body.classList.add('chat-active');
registerRenderer(()=>{mountChat();activateChat()});mountChat();activateChat();registerEvents();calls.listen();
`});
   try {
    const f=path.resolve(root,rel);if(!f.startsWith(root))return route.abort();
    let body=await fs.readFile(f);if(rel==='index.html'&&mode==='marker')body=String(body).replace('</head>','<meta name="salessathi-provider-mode" content="private"></head>');
    return route.fulfill({body,contentType:rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':rel.endsWith('.html')?'text/html':'application/octet-stream'});
   } catch{return route.fulfill({status:404});}
  });
  try {
   await page.goto(origin);await page.waitForFunction(()=>!!document.querySelector('#chat-status'));
   assert.equal(await page.getByRole('button',{name:'Gemini Text Test'}).count(),0);
   assert.equal(await page.locator('[data-gemini-text-test]').count(),0);
   if(qa){
    assert.equal(await page.locator('[data-chat-consent]').count(),1);
    assert.equal(await page.getByRole('button',{name:'Send message'}).isEnabled(),false);
    await page.locator('[data-chat-consent]').click();
    await page.getByRole('textbox',{name:'Message'}).fill(question);await page.getByRole('button',{name:'Send message'}).click();
    await page.locator('#chat-stream').getByText(question,{exact:true}).waitFor();
    await page.locator('body[aria-busy=true]').waitFor({state:'hidden'});
    if(mode==='private-quota')await page.getByText('Limit reached',{exact:true}).waitFor();
    else await page.locator('#chat-stream').getByText('<img src=x> Synthetic Gemini reply',{exact:true}).waitFor();
    assert.equal(await page.locator('[data-chat-consent]').count(),0);
    assert.equal(await page.locator('#chat-stream img[src=x]').count(),0);
    assert.equal(sends,0);assert.equal(requests,0);assert.equal(privateRequests,1);assert.equal(historyReads,0);
    await page.locator('[data-chat-mode=human]').click();
    await page.waitForFunction(()=>document.querySelector('#chat-status')?.textContent.includes('Support'));
    assert.equal(await page.locator('#chat-stream').getByText(question,{exact:true}).count(),0);
    assert.match(await page.locator('.chat-safety').innerText(),/shared seller Inbox/);
   }else{
    await page.waitForFunction(()=>document.querySelector('#chat-status')?.textContent.includes('Updated'));
    assert.match(await page.locator('.chat-safety').innerText(),/AI may respond/);
   }
   // Human calling stays available; provider-specific fallback UI does not appear in QA.
   await page.getByRole('button',{name:'Voice call'}).click();
   const call=page.locator('dialog.ss-human-call');await call.waitFor();
   assert.equal(await call.locator('[data-human-consent]').isVisible(),!qa);
   await call.locator('[data-human-end]').click();
   await call.waitFor({state:'hidden'});
   if(qa)page.once('dialog',d=>d.accept());
   await page.getByRole('textbox',{name:'Message'}).fill(question);await page.getByRole('button',{name:'Send message'}).click();
   await page.locator('#chat-stream').getByText(question,{exact:true}).waitFor();
   await page.locator('body[aria-busy=true]').waitFor({state:'hidden'});
   if(mode==='gemini'){
    await page.locator('#chat-stream').getByText('<img src=x> Synthetic Gemini reply',{exact:true}).waitFor();
    assert.equal(await page.locator('#chat-stream img[src=x]').count(),0);
   }
   if(mode==='quota')await page.getByText('Gemini unavailable. Your message is still in the Inbox for human support.',{exact:true}).waitFor();

   assert.equal(sends,1);assert.equal(requests,qa?0:1);
   assert.deepEqual(events,qa?['private','persist']:['persist','gemini']);assert.deepEqual(errors,[]);assert.equal(unexpected,0);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await page.close()}
 }
 console.log('PASS normal Inbox persisted message -> only Gemini Controller route, quota preserves human support, no pilot UI, private assistant uses only same-origin route and no shared RPC before explicit Support, human calls and consent unchanged.');
}finally{await browser.close()}
