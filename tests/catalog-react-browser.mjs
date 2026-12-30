// Real browser, fixture-only network; tests React integration through existing event handlers.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const bundled=process.env.COMMERCE_CHROMIUM?null:(await import('@sparticuz/chromium')).default;
const origin='http://127.0.0.1:38151';
const read=path=>fs.readFileSync(new URL('../web/'+path,import.meta.url),'utf8');
const products=Array.from({length:50},(_,i)=>({id:i+1,title:'Fixture item '+(i+1),category:i<25?'stationery':'electronics',description:'Sample',active:true,price:i+1,stock:i===0?0:10,rating:4,discount:i===1?20:0,image:'',variant_family:i===2?'Notebook':'',variant_size:i===2?'A5':'',variant_color:i===2?'Green':''}));
products[3].title='<img src=x onerror="window.injected=1">';
products[4].image='https://untrusted.invalid/track.webp';
products.push({...products[0],id:'1" onclick="window.injected=1"',stock:10});
const browser=await chromium.launch({headless:true,executablePath:process.env.COMMERCE_CHROMIUM||await bundled.executablePath(),args:[...(bundled?.args?.filter(a=>a!=='--single-process')||['--no-sandbox']),'--no-proxy-server']});
try{
 for(const width of [320,390,1280]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  let external=[],errors=[];
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin){external.push(url.hostname);return route.abort();}
   if(url.pathname.endsWith('/lab_public_catalog'))return route.fulfill({json:products});
   if(url.pathname.endsWith('/market_demo_reviews'))return route.fulfill({json:{count:0}});
   const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
   try{let body=read(file);
    if(file==='modules/config.js')body=body.replace(/export const BASE = '[^']+';/,"export const BASE = '"+origin+"';").replace(/export const KEY = '[^']+';/,"export const KEY = 'fixture';");
    await route.fulfill({body,headers:{'Content-Security-Policy':"default-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:"},contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':'text/html'});
   }catch{await route.fulfill({status:404,body:''});}
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);const main=page.locator('#products + .grid');
  await main.locator('.card').first().waitFor();
  assert.equal(await main.locator('.card').count(),24);
  assert.equal(await page.locator('.flash .card').count(),6);
  assert.equal(await main.locator('[data-add="1"]').isDisabled(),true);
  assert.equal(await main.locator('[data-add="2"]').isDisabled(),true);
  assert.equal(await main.locator('[data-product="4"].title').innerText(),products[3].title);
  assert.equal(await main.locator('img[src*="untrusted"]').count(),0);
  assert.equal(await page.evaluate(()=>window.injected),undefined);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.locator('[data-more]').click();assert.equal(await main.locator('.card').count(),48);
  await page.locator('#sort').selectOption('price-high');
  assert.equal(await main.locator('.imagebtn').first().getAttribute('data-product'),'50');
  await page.locator('#categoryFilter').selectOption('stationery');
  assert.equal(await main.locator('.imagebtn').first().getAttribute('data-product'),'25');
  await page.locator('[data-clear]').click();
  await page.locator('#search').fill('Green');
  await page.locator('#searchForm button').click();
  assert.equal(await main.locator('.card').count(),1);
  assert.equal(await main.locator('.imagebtn').first().getAttribute('data-product'),'3');
  await main.locator('.imagebtn').first().click();
  await page.locator('#modal').waitFor();
  assert.equal(await page.locator('[data-related-products] .card').count(),8);
  assert.equal(await page.locator('[data-add-detail]').isDisabled(),true);
  assert.equal(await page.locator('[data-buy-detail]').isDisabled(),true);
  assert.equal(await page.locator('[data-modal-close-slot] [data-close]').count(),1);
  await page.locator('[data-related-products] .imagebtn').first().click();
  assert.equal(await page.locator('[data-related-products] .card').count(),8);
  await page.locator('[data-close]').click();await page.locator('#modal').waitFor({state:'hidden'});
  await page.waitForFunction(()=>!history.state?.marketModal);
  // Legacy history navigation may reset the filter on modal closure.
  await page.locator('#search').fill('not-in-fixture');await page.locator('#searchForm button').click();
  assert.equal(await main.locator('.card').count(),0);await page.getByText('No matching products. Try another search.').waitFor();
  await page.locator('[data-clear]').click();assert.equal(await main.locator('.card').count(),24);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  await context.close();console.log('PASS React storefront',width,'filters, ordering, pagination, modal related cards, escaping, guest restrictions; no external requests');
 }
}finally{await browser.close();}
