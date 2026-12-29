import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(process.env.PLAYWRIGHT_REFERENCE||path.resolve('tests/browser-tools/package.json'));
const {chromium}=require('playwright'),pkg=require('@sparticuz/chromium'),bundle=pkg.default||pkg;
const browser=await chromium.launch({executablePath:await bundle.executablePath(),args:bundle.args.filter(x=>!(/disable-web-security|allow-running-insecure-content|disable-site-isolation-trials|IsolateOrigins|site-per-process/.test(x))),headless:true});
const context=await browser.newContext({viewport:{width:390,height:844}});
const page=await context.newPage();const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',async r=>{if(r.request().url().startsWith('http://127.0.0.1:'))await r.continue();else{external.push(r.request().url());await r.abort()}});
async function signIn(port,who){await page.goto('http://127.0.0.1:'+port+'/login',{waitUntil:'networkidle'});await page.getByText('Sign in with an authorized synthetic test account.',{exact:true}).waitFor();await page.getByLabel('Sample email').fill(who+'@example.invalid');await page.getByLabel('Sample password').fill(process.env.MP_FIXTURE_PASSWORD);const loginResponse=page.waitForResponse(r=>r.url().includes('/marketpro-api/v1/auth/login'));await page.getByRole('button',{name:'Sign in to local test'}).click();const lr=await loginResponse;const lb=await lr.json().catch(()=>({error:{code:'NON_JSON'}}));if(lr.status()!==200)console.log('Browser local auth failure',lr.status(),lb.error?.code,'origin',(await lr.request().allHeaders())['origin'],'site',(await lr.request().allHeaders())['sec-fetch-site']);assert.equal(lr.status(),200,lb.error?.code);await page.getByText('Verified local synthetic session',{exact:true}).waitFor({timeout:15000});}
try{
 await signIn(3001,'seller1');await page.getByRole('button',{name:/Synthetic seller1 · APPROVED · check scope/}).click();await page.getByText(/Own seller access verified/).waitFor();
 const cookies=await context.cookies();assert(cookies.some(c=>c.name==='mp_seller_access'&&c.httpOnly&&c.sameSite==='Strict'));assert(!cookies.some(c=>c.name==='mp_admin_access'));
 await page.reload({waitUntil:'networkidle'});await page.getByText('Verified local synthetic session',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/token|password/i.test(k)).length),0);
 await signIn(3002,'operator');await page.getByRole('button',{name:'Check overview permission'}).click();await page.getByText('Operator overview permission verified.').waitFor();assert((await context.cookies()).some(c=>c.name==='mp_admin_access'&&c.httpOnly));const cross=await context.request.get('http://127.0.0.1:3001/marketpro-api/v1/me',{headers:{'x-marketpro-audience':'ADMIN'}});assert.equal(cross.status(),403);
 await page.getByRole('button',{name:'Sign out'}).click();await page.getByText('Signed out of local test session.').waitFor();
 await page.goto('http://127.0.0.1:3001/login',{waitUntil:'networkidle'});await page.getByText('Verified local synthetic session',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Sign out'}).click();await page.getByText('Signed out of local test session.').waitFor();
 assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log('PASS actual Next browser local proxy sign-in/reload, own seller and operator scope, separate HttpOnly cookies, log out isolated audiences, no external requests or JS errors');
}finally{await browser.close()}
