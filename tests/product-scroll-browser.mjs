// Actual storefront with external requests intercepted; no production data or writes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const origin='http://127.0.0.1:38149';
const read=path=>fs.readFileSync(new URL('../web/'+path,import.meta.url),'utf8');
const products=Array.from({length:50},(_,i)=>({id:i+1,title:'Synthetic product '+(i+1),category:'test',description:'Sample product description. '.repeat(80),active:true,price:i+1,stock:10,rating:4,discount:0,image:''}));
const browser=await chromium.launch({headless:true,executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args?.filter(a=>a!=='--single-process')||['--no-sandbox']),'--no-proxy-server']});
try{
 for(const width of [320,390,1280]){
  const context=await browser.newContext({viewport:{width,height:width===1280?800:740},isMobile:width!==1280,hasTouch:width!==1280});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin){await route.abort();return;}
   if(url.pathname.endsWith('/lab_public_catalog'))return route.fulfill({json:products});
   if(url.pathname.endsWith('/market_demo_reviews'))return route.fulfill({json:{count:0}});
   const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
   try{let body=read(file);
    if(file==='modules/config.js')body=body.replace(/export const BASE = '[^']+';/,"export const BASE = '"+origin+"';");
    await route.fulfill({body,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html'});
   }catch{await route.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();await page.goto(origin);
  const card=page.locator('#products ~ .grid button[data-product]').nth(8);
  await card.waitFor();await card.scrollIntoViewIfNeeded();
  const scrollY=()=>page.evaluate(()=>window.scrollY);
  const original=await scrollY();assert(original>100,'catalog is scrolled');
  await card.click();
  const modal=page.locator('#modal');await modal.waitFor();
  await page.getByText('No verified demo ratings yet.').waitFor();
  assert.equal(await scrollY(),original,'opening preserves catalog scroll');
  assert.equal(await page.locator('.product-tabs button').count(),4);
  assert(await page.locator('.product-actions').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight+1),'sticky actions visible');
  if(process.env.PRODUCT_UI_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.PRODUCT_UI_SCREENSHOTS+'/product-overview.png'});
  for(const tab of ['ratings','details','recommendations','overview']){
   await page.locator('[data-detail-section="'+tab+'"]').click();
   await page.waitForFunction(t=>document.querySelector('[data-detail-section="'+t+'"]').getAttribute('aria-current')==='true',tab,{timeout:4000});
   await page.waitForTimeout(200);
   assert.equal(await page.locator('[data-detail-section="'+tab+'"]').getAttribute('aria-current'),'true','active tab '+tab);
   assert.equal(await scrollY(),original,'tab never moves catalog');
  }
  const box=await modal.boundingBox();const x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.wheel(0,300);
  await page.waitForTimeout(250);
  assert(await modal.evaluate(e=>e.scrollTop)>0,'detail itself scrolls');
  await modal.evaluate(e=>e.scrollTop=e.scrollHeight);
  for(let i=0;i<3;i++){await page.mouse.wheel(0,1200);await page.waitForTimeout(120);}
  assert.equal(await scrollY(),original,'bottom wheel must not scroll catalog');
  await modal.evaluate(e=>e.scrollTop=0);
  for(let i=0;i<3;i++){await page.mouse.wheel(0,-1200);await page.waitForTimeout(120);}
  assert.equal(await scrollY(),original,'top wheel must not scroll catalog');
  if(width!==1280){
   const cdp=await context.newCDPSession(page);
   for(const direction of [-1,1]){
    await modal.evaluate((e,d)=>e.scrollTop=d<0?e.scrollHeight:0,direction);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+direction*i*25}]});await page.waitForTimeout(25);}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(250);
    assert.equal(await scrollY(),original,'boundary swipe must not scroll catalog');
   }
  }
  // Backdrop wheel, then normal close; catalog must retain its position and scroll again.
  await page.mouse.move(1,1);await page.mouse.wheel(0,1200);await page.waitForTimeout(250);
  assert.equal(await scrollY(),original,'backdrop cannot scroll catalog');
  await page.locator('[data-close]').click();await modal.waitFor({state:'hidden'});
  assert.equal(await scrollY(),original,'closing preserves catalog scroll');
  await page.mouse.move(width/2,600);await page.mouse.wheel(0,350);await page.waitForTimeout(300);
  assert(await scrollY()>original,'catalog scroll restored');
  await card.scrollIntoViewIfNeeded();await card.click();await modal.waitFor();
  await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
  assert.notEqual(await page.evaluate(()=>getComputedStyle(document.documentElement).overflowY),'hidden','Escape unlocks catalog');
  await page.waitForFunction(()=>!history.state?.marketModal);await card.click();await modal.waitFor();await page.goBack();await modal.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>location.hash),'#page=store');
  await context.close();console.log('PASS',width,'detail scroll isolation and close');
 }
}finally{await browser.close();}
