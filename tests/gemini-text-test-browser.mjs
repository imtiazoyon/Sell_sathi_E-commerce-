import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=fileURLToPath(new URL('../web/',import.meta.url));
const origin='https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev';
const endpoint='https://sell-sathi.imtiazahmedoyon.workers.dev/api/agent/gemini-text-pilot-market';
const browser=await chromium.launch({executablePath:process.env.COMMERCE_CHROMIUM||'/tmp/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  let requests=0,other=0;
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(req.url()===endpoint){
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}});
    requests++;
    assert.equal(req.method(),'POST');assert.equal(req.headers().authorization,'Bearer market.fixture.token');assert.deepEqual(req.postDataJSON(),{scenario:'suggestion',consent:'adult-synthetic-google-v1'});
    return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':origin},json:{synthetic:true,model:'gemini-3.5-flash-lite',reply:'<img src=x> নমুনা খাতা ১২০ টাকা',elapsedMs:1250,calls:2}});
   }
   if(url.origin!==origin){other++;return route.abort()}
   const rel=url.pathname==='/'?'index.html':url.pathname.slice(1);
   if(rel==='app.js'){
    return route.fulfill({contentType:'text/javascript',body:`
import {state} from './modules/core/state.js';
import {saveSession} from './modules/core/account-session.js';
import {chatView} from './modules/inbox/chat.js';
import {registerEvents} from './modules/app/events.js';
saveSession({access_token:'market.fixture.token',refresh_token:'mock-refresh',expires_at:Date.now()/1000+3600});
state.role='buyer';state.page='chat';state.data.email='fixture@example.invalid';
document.getElementById('app').innerHTML=chatView();registerEvents();
`});
   }
   try{
    const full=path.resolve(root,rel);if(!full.startsWith(root))return route.abort();
    const bytes=await fs.readFile(full);
    const ext=path.extname(full);
    return route.fulfill({body:bytes,contentType:ext==='.html'?'text/html; charset=utf-8':ext==='.js'?'text/javascript':ext==='.css'?'text/css':'application/octet-stream'});
   }catch{return route.fulfill({status:404})}
  });
  await page.goto(origin);
  const open=page.getByRole('button',{name:'Gemini Text Test'});await open.waitFor();await open.click();
  const dialog=page.locator('#modal');assert(await dialog.isVisible());
  const submit=dialog.getByRole('button',{name:'Gemini test করুন'});
  await submit.click();assert.equal(requests,0);
  await dialog.locator('select[name=scenario]').selectOption('suggestion');
  await dialog.locator('input[name=consent]').check();await submit.click();
  await dialog.getByText('<img src=x> নমুনা খাতা ১২০ টাকা',{exact:false}).waitFor();
  assert.equal(requests,1);assert.equal(await dialog.locator('img').count(),0);
  assert.equal(other,0);
  await dialog.getByRole('button',{name:'Close'}).click();assert(!(await dialog.isVisible()));
  assert(await page.getByRole('textbox',{name:'Message'}).isVisible());
  assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1)));
  await page.close();
 }
 console.log('PASS Market Inbox preview at 390px and 1280px: modal, adult consent, fixed scenario, only pilot route, literal output, dismiss and normal chat unaffected.');
}finally{await browser.close();}
