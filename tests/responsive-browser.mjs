import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(process.env.PLAYWRIGHT_REFERENCE||path.join(root,'tests/browser-tools/package.json'));
const {chromium}=require('playwright'), chromePkg=require('@sparticuz/chromium'), bundled=chromePkg.default||chromePkg;
const dist=path.join(root,'apps/customer-mobile/dist');
const shot=path.join(root,'qa/screenshots');fs.mkdirSync(shot,{recursive:true});
const out=fs.openSync(path.join(root,'qa/next-runtime.log'),'w');
const mime={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.ttf':'font/ttf','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{let p;try{p=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{return res.writeHead(400).end()}let f=path.resolve(dist,'.'+p);if(!f.startsWith(dist+path.sep)&&f!==dist)return res.writeHead(403).end();if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(dist,'index.html');res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);});
const env={...process.env,NEXT_TELEMETRY_DISABLED:'1'};
const servers=[['seller',3001],['admin',3002]].map(([role,port])=>spawn('node',[path.join(root,'apps/'+role+'-web/node_modules/next/dist/bin/next'),'start','-H','127.0.0.1','-p',String(port)],{cwd:path.join(root,'apps/'+role+'-web'),env,stdio:['ignore',out,out]}));
await new Promise(r=>server.listen(8081,'127.0.0.1',r));
let browser;
const wait=async url=>{for(let i=0;i<40;i++){try{if((await fetch(url)).ok)return;}catch{}await new Promise(r=>setTimeout(r,500))}throw Error('Server not ready '+url)};
const viewport=async(page,w,h)=>{await page.setViewportSize({width:w,height:h});await page.waitForTimeout(300);const m=await page.evaluate(()=>({view:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth}));assert(m.doc<=w+1&&m.body<=w+1,`overflow ${JSON.stringify({w,h,m})}`);};
const errors=[];const external=[];
try{
 await Promise.all([wait('http://127.0.0.1:3001'),wait('http://127.0.0.1:3002'),wait('http://127.0.0.1:8081')]);
 const executable=await bundled.executablePath();
 browser=await chromium.launch({executablePath:executable,args:bundled.args||['--no-sandbox'],headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=route.request().url();if(url.startsWith('http://127.0.0.1:')||url.startsWith('data:')||url.startsWith('blob:'))await route.continue();else{external.push(url);await route.abort()}});
 const visible=async(t)=>{await page.getByText(t,{exact:true}).first().waitFor({state:'visible',timeout:15000})};
 const open=async(url)=>{const r=await page.goto(url,{waitUntil:'networkidle',timeout:30000});assert(r&&r.ok(),url);};
 const customer='http://127.0.0.1:8081';
 await open(customer);await visible('Elevate every day.');await page.locator('img').first().waitFor();
 for(const [w,h] of [[360,800],[375,812],[390,844],[393,873],[412,915],[430,932]]){await viewport(page,w,h);let img=await page.locator('img').first().evaluate(e=>({w:e.naturalWidth,h:e.naturalHeight}));assert(img.w>0&&img.h>0,'image loaded');const hero=await page.locator('img').first().boundingBox();assert(hero&&hero.width>0&&hero.height<230&&Math.abs(hero.width/hero.height-.75)<.06,'hero visual 3:4 ratio');await page.screenshot({path:path.join(shot,`customer-home-${w}.png`)});console.log('PASS Expo web home frame',w,h);}
 await viewport(page,390,844);
 const aCard=await page.getByRole('button',{name:'Studio Carry Bag',exact:true}).boundingBox(),bCard=await page.getByRole('button',{name:'Essential Timepiece',exact:true}).boundingBox();assert(aCard&&bCard&&Math.abs(aCard.y-bCard.y)<2&&bCard.x>aCard.x+aCard.width,'two cards same row');const gridImage=await page.locator('img').nth(1).boundingBox();assert(gridImage&&Math.abs(gridImage.width/gridImage.height-1)<.05,'square product image');const cartTarget=await page.getByRole('button',{name:/Cart, 0 preview items/i}).boundingBox();assert(cartTarget&&cartTarget.width>=44&&cartTarget.height>=44,'44px cart touch target');
 console.log('PASS two-column grid and measured square product/hero and touch targets');
 let cart=page.getByRole('button',{name:/Cart, 0 preview items/i});await cart.waitFor();
 await page.getByRole('button',{name:'Studio Carry Bag',exact:true}).click();await visible('Variant preview');await page.locator('img:visible').first().waitFor();const detail=await page.locator('img:visible').first().boundingBox();assert(detail&&Math.abs(detail.width/detail.height-1)<.04,'detail visual 1:1 image ratio');await page.screenshot({path:path.join(shot,'customer-detail-390.png')});
 await page.getByRole('button',{name:'Olive',exact:true}).click();await page.getByRole('button',{name:'Add to preview cart',exact:true}).click();await visible('Preview basket');await visible('Illustrative subtotal');await page.screenshot({path:path.join(shot,'customer-cart-390.png')});await page.getByRole('button',{name:'View checkout mockup',exact:true}).click();await visible('Confirm order · unavailable');assert(await page.getByRole('button',{name:'Confirm order · unavailable'}).isDisabled());
 await open(customer+'/discover');await visible('Find your next favorite.');await page.getByLabel('Search products, stores').fill('not-a-product-xyz');await visible('Nothing here yet');await page.getByLabel('Search products, stores').fill('bag');await visible('Studio Carry Bag');await page.screenshot({path:path.join(shot,'customer-discover-390.png')});
 await open(customer+'/discover?state=loading');await visible('Loading preview…');await open(customer+'/discover?state=error');await visible('Preview temporarily unavailable');await page.getByRole('button',{name:'Retry preview',exact:true}).click();await visible('Studio Carry Bag');
 await open(customer);await page.getByRole('button',{name:'Language: বাংলা'}).click();await visible('সুন্দর প্রতিদিন।');await viewport(page,360,800);await page.screenshot({path:path.join(shot,'customer-bengali-360.png')});console.log('PASS native-component web interactions: local variant, sample cart, checkout disabled, filter/no result/loading/error/retry and Bangla');
 for(const [role,port] of [['seller',3001],['admin',3002]]){const url='http://127.0.0.1:'+port;await open(url);await visible('Prototype only');for(const [w,h] of [[360,800],[768,1024],[1024,768],[1440,900]]){await viewport(page,w,h);await page.screenshot({path:path.join(shot,`${role}-${w}.png`)});console.log('PASS Next',role,w,h);}await page.keyboard.press('Tab');assert(await page.evaluate(()=>document.activeElement?.tagName==='A'));await page.keyboard.press('Enter');await page.waitForTimeout(200);assert(await page.evaluate(()=>document.activeElement?.id==='main-content'||location.hash==='#main-content'));await viewport(page,390,844);await page.locator('summary').click();await page.getByRole('navigation',{name:role+' navigation'}).last().getByRole('link',{name:role==='seller'?'Products':'Moderation',exact:true}).click();await visible('Catalog preview');assert(await page.getByRole('button',{name:'Create · unavailable'}).isDisabled());await viewport(page,390,844);await page.screenshot({path:path.join(shot,`${role}-products-390.png`)});await open(url+(role==='seller'?'/onboarding':'/settings'));if(role==='seller'){await visible('Local test service is unavailable. No production account is connected.');assert(await page.getByRole('link',{name:'Create seller test account'}).count()>0);}else{await visible('Form layout');assert(await page.locator('input[readonly]').count()>0);}await viewport(page,360,800);console.log('PASS Next',role,'keyboard skip navigation, module routes, readonly and disabled mutation controls');}
 assert.deepEqual(external,[],'no external calls');assert.deepEqual(errors,[],'no JS runtime errors');console.log('PASS no external browser requests or page errors. Expo web and Next local only, not Android/iOS runtime.');
}finally{if(browser)await browser.close();server.close();for(const p of servers)p.kill('SIGTERM');fs.closeSync(out);}
