import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {createHash,randomUUID} from 'node:crypto';
import pg from '../packages/db/node_modules/pg/lib/index.js';
const owner=new pg.Client({connectionString:process.env.MP_OWNER_URL});
const app=new pg.Client({connectionString:process.env.MP_APP_URL});
await owner.connect();await app.connect();
const base='http://127.0.0.1:3003/v1',sellerOrigin='http://127.0.0.1:3001',adminOrigin='http://127.0.0.1:3002';
const pw=process.env.MP_FIXTURE_PASSWORD;assert(pw?.length>16);
const sha=x=>createHash('sha256').update(x).digest('hex');
const id=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
async function req(route,{method='POST',body,headers={}}={}){return new Promise((resolve,reject)=>{const raw=body===undefined?undefined:JSON.stringify(body);const rq=http.request(base+route,{method,headers:{...(raw===undefined?{}:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(raw)}),...headers}},r=>{let out='';r.on('data',c=>out+=c);r.on('end',()=>{try{resolve({status:r.statusCode,body:JSON.parse(out),cookies:r.headers['set-cookie']||[],cors:r.headers['access-control-allow-origin']||null})}catch(e){reject(e)}})});rq.on('error',reject);if(raw!==undefined)rq.write(raw);rq.end()})}
function expect(r,s,code){assert.equal(r.status,s,JSON.stringify({status:r.status,error:r.body.error?.code}));if(code)assert.equal(r.body.error.code,code);assert.equal(r.cors,null);return r}
function nativeLogin(email,password=pw,audience='CUSTOMER'){return req('/auth/login',{body:{email,password,audience,clientType:'MOBILE'}})}
function webLogin(email,audience,origin){return req('/auth/login',{body:{email,password:pw,audience,clientType:'WEB'},headers:{Origin:origin}})}
function bearer(token){return {Authorization:'Bearer '+token}}
function webHeaders(r,audience,origin){return {'x-marketpro-audience':audience,Cookie:r.cookies.map(x=>x.split(';')[0]).join('; '),...(origin?{Origin:origin}:{})}}
async function mail(email,purpose){const dir=process.env.MP_DEV_MAIL_DIR;const all=await fs.readdir(dir);const found=[];for(const f of all){const v=JSON.parse(await fs.readFile(path.join(dir,f),'utf8'));if(v.email===email&&v.purpose===purpose)found.push(v)}return found}
const fixtureEmail='register-'+randomUUID()+'@example.invalid';
try{
 const reg={email:fixtureEmail,password:pw,name:'Synthetic registration',locale:'bn',consent:true};
 expect(await req('/auth/register',{body:{...reg,role:'ADMIN'}}),400,'INVALID_INPUT');
 expect(await req('/auth/register',{body:{...reg,email:'real@example.com'}}),422,'SYNTHETIC_EMAIL_ONLY');
 expect(await req('/auth/register',{body:reg,headers:{Origin:'https://bad.invalid'}}),403,'CSRF_ORIGIN_DENIED');
 expect(await req('/auth/register',{body:reg}),202);expect(await req('/auth/register',{body:reg}),202);
 assert.equal((await mail(fixtureEmail,'VERIFY')).length,1);
 expect(await nativeLogin(fixtureEmail),401,'LOGIN_DENIED');
 const verification=(await mail(fixtureEmail,'VERIFY'))[0].token;const challengeTTL=await owner.query('select extract(epoch from ("expiresAt"-clock_timestamp()))::int ttl from "AuthChallenge" where "tokenHash"=$1',[sha(verification)]);assert(challengeTTL.rows[0].ttl>3500&&challengeTTL.rows[0].ttl<=3600,'server verification TTL');
 expect(await req('/auth/verify',{body:{token:verification}}),200);
 expect(await req('/auth/verify',{body:{token:verification}}),400,'TOKEN_INVALID');
 let signed=expect(await nativeLogin(fixtureEmail),200);assert.equal(signed.body.user.verified,true);assert.equal(signed.body.profile.locale,'bn');assert(!JSON.stringify(signed.body).includes('passwordHash'));assert.equal(signed.cookies.length,0);
 const token=signed.body.accessToken,refresh=signed.body.refreshToken;
 assert(/^[A-Za-z0-9_-]{43}$/.test(token));const s=await owner.query('select "accessHash","refreshHash",extract(epoch from ("accessExpiresAt"-clock_timestamp()))::int ttl from "Session" where "accessHash"=$1',[sha(token)]);assert.equal(s.rows[0].refreshHash,sha(refresh));assert.notEqual(s.rows[0].accessHash,token);assert(s.rows[0].ttl>880&&s.rows[0].ttl<=900,'server access TTL');
 expect(await req('/me',{method:'GET',headers:bearer(token)}),200);
 expect(await req('/me',{method:'GET',headers:{...bearer(token),Origin:'http://127.0.0.1:8081'}}),403,'NATIVE_CONTEXT_DENIED');
 const rotated=expect(await req('/auth/refresh',{body:{audience:'CUSTOMER',clientType:'MOBILE',refreshToken:refresh}}),200);
 expect(await req('/me',{method:'GET',headers:bearer(token)}),401,'SESSION_EXPIRED');
 expect(await req('/me',{method:'GET',headers:bearer(rotated.body.accessToken)}),200);
 expect(await req('/auth/refresh',{body:{audience:'CUSTOMER',clientType:'MOBILE',refreshToken:refresh}}),401,'SESSION_EXPIRED');
 expect(await req('/me',{method:'GET',headers:bearer(rotated.body.accessToken)}),401,'SESSION_EXPIRED');
 console.log('PASS strict registration, duplicate/no extra mail, one-use verify, hashed tokens, native bearer and refresh replay revocation');
 signed=expect(await nativeLogin(fixtureEmail),200);
 expect(await req('/auth/recovery',{body:{email:fixtureEmail}}),202);expect(await req('/auth/recovery',{body:{email:'unknown@example.invalid'}}),202);
 const recovery=(await mail(fixtureEmail,'RECOVER'))[0].token;const nextpw='new-'+randomUUID();
 expect(await req('/auth/reset',{body:{token:recovery,password:nextpw}}),200);
 expect(await req('/auth/reset',{body:{token:recovery,password:nextpw}}),400,'TOKEN_INVALID');
 expect(await req('/me',{method:'GET',headers:bearer(signed.body.accessToken)}),401,'SESSION_EXPIRED');
 expect(await nativeLogin(fixtureEmail,pw),401,'LOGIN_DENIED');signed=expect(await nativeLogin(fixtureEmail,nextpw),200);
 const expire=await owner.query('update "Session" set "accessExpiresAt"=clock_timestamp()-interval \'1 second\' where "accessHash"=$1 returning ("accessExpiresAt"<clock_timestamp()) as expired',[sha(signed.body.accessToken)]);assert.equal(expire.rowCount,1);assert.equal(expire.rows[0].expired,true);
 expect(await req('/me',{method:'GET',headers:bearer(signed.body.accessToken)}),401,'SESSION_EXPIRED');
 expect(await req('/auth/logout',{body:{audience:'CUSTOMER',clientType:'MOBILE',refreshToken:signed.body.refreshToken}}),200);
 expect(await req('/auth/refresh',{body:{audience:'CUSTOMER',clientType:'MOBILE',refreshToken:signed.body.refreshToken}}),401,'SESSION_EXPIRED');
 expect(await req('/auth/resend',{body:{email:'unverified@example.invalid'}}),202);const expiredVerify=(await mail('unverified@example.invalid','VERIFY'))[0].token;await owner.query(`update "AuthChallenge" set "expiresAt"=clock_timestamp()-interval '1 second' where "tokenHash"=$1`,[sha(expiredVerify)]);expect(await req('/auth/verify',{body:{token:expiredVerify}}),400,'TOKEN_INVALID');
 console.log('PASS recovery one-use, password reset invalidates sessions, server TTL, expired access/challenge, logout revoke and retry');
 const bad=await req('/auth/login',{body:{email:'operator@example.invalid',password:pw,audience:'ADMIN',clientType:'MOBILE'}});expect(bad,403,'NATIVE_CONTEXT_DENIED');
 expect(await webLogin('buyer1@example.invalid','ADMIN',adminOrigin),403,'ROLE_DENIED');
 expect(await webLogin('seller1@example.invalid','SELLER','https://bad.invalid'),403,'CSRF_ORIGIN_DENIED');
 const a=expect(await webLogin('seller1@example.invalid','SELLER',sellerOrigin),200),b=expect(await webLogin('seller2@example.invalid','SELLER',sellerOrigin),200);
 assert.equal(a.cookies.length,2);assert(a.cookies.every(c=>c.includes('HttpOnly')&&c.includes('SameSite=Strict')));assert(!('accessToken' in a.body));assert(!('refreshToken' in a.body));
 const ah=webHeaders(a,'SELLER'),bh=webHeaders(b,'SELLER');
 const own=expect(await req('/sellers/'+id(20)+'/access',{method:'GET',headers:ah}),200);assert.equal(own.body.products.length,1);assert(own.body.products[0].title.includes('seller1'));
 expect(await req('/sellers/'+id(21)+'/access',{method:'GET',headers:ah}),404,'SCOPE_UNAVAILABLE');
 const other=expect(await req('/sellers/'+id(21)+'/access',{method:'GET',headers:bh}),200);assert(other.body.products[0].title.includes('seller2'));
 const pending=expect(await webLogin('pending@example.invalid','SELLER',sellerOrigin),200);const p=expect(await req('/sellers/'+id(22)+'/access',{method:'GET',headers:webHeaders(pending,'SELLER')}),200);assert(!p.body.approved);assert.equal(p.body.products.length,0);
 await owner.query('update "Seller" set "status"=\'SUSPENDED\' where id=$1',[id(20)]);const susp=expect(await req('/sellers/'+id(20)+'/access',{method:'GET',headers:ah}),200);assert.equal(susp.body.approved,false);assert.equal(susp.body.products.length,0);await owner.query('update "Seller" set "status"=\'APPROVED\' where id=$1',[id(20)]);
 expect(await req('/auth/refresh',{body:{audience:'SELLER',clientType:'WEB'},headers:ah}),403,'CSRF_ORIGIN_DENIED');
 expect(await req('/auth/logout',{body:{audience:'SELLER',clientType:'WEB'},headers:{...ah,Origin:'https://bad.invalid'}}),403,'CSRF_ORIGIN_DENIED');
 const operator=expect(await webLogin('operator@example.invalid','ADMIN',adminOrigin),200),restricted=expect(await webLogin('restricted@example.invalid','ADMIN',adminOrigin),200);
 expect(await req('/admin/access',{method:'GET',headers:webHeaders(operator,'ADMIN')}),200);
 expect(await req('/admin/access',{method:'GET',headers:webHeaders(restricted,'ADMIN')}),403,'ADMIN_PERMISSION_REQUIRED');
 expect(await req('/admin/access',{method:'GET',headers:webHeaders(a,'SELLER')}),403,'ADMIN_PERMISSION_REQUIRED');
 expect(await req('/admin/access',{method:'GET',headers:webHeaders(a,'ADMIN')}),401,'SESSION_REQUIRED');
 const ws=expect(await req('/auth/refresh',{body:{audience:'SELLER',clientType:'WEB'},headers:webHeaders(b,'SELLER',sellerOrigin)}),200);
 assert.equal(ws.cookies.length,2);expect(await req('/me',{method:'GET',headers:bh}),401,'SESSION_EXPIRED');
 expect(await req('/auth/logout',{body:{audience:'SELLER',clientType:'WEB'},headers:webHeaders(ws,'SELLER',sellerOrigin)}),200);
 const audits=await owner.query('select action,result from "AuditLog"');assert(audits.rows.some(x=>x.action==='SCOPE_DENIED'&&x.result==='DENIED'));assert(audits.rows.some(x=>x.action==='PERMISSION_DENIED'));assert(audits.rows.some(x=>x.action==='PASSWORD_RESET'));
 console.log('PASS separate web cookie context, CSRF, approved/pending/suspended seller scope, cross-seller denied, admin scoped permission, rotation/logout and audit');
 // Actual PostgreSQL separately tests runtime non-owner table privileges and RLS.
 assert.equal((await app.query('select count(*)::int n from "Product"')).rows[0].n,0);
 await app.query('BEGIN');await app.query("select set_config('marketpro.seller_id',$1,true)",[id(20)]);let scope=await app.query('select "sellerId" from "Product"');assert.deepEqual(scope.rows,[{sellerId:id(20)}]);await app.query('COMMIT');
 assert.equal((await app.query('select count(*)::int n from "Product"')).rows[0].n,0);
 await assert.rejects(()=>app.query('insert into "Admin" (id,"userId",active,"createdAt") values ($1,$2,true,now())',[randomUUID(),id(1)]));
 const variant=await owner.query('select "priceMinor" from "ProductVariant" where id=$1',[id(40)]);assert.equal(variant.rows[0].priceMinor,'12345');
 await assert.rejects(()=>owner.query('update "Inventory" set reserved=6 where "variantId"=$1',[id(40)]));
 await assert.rejects(()=>owner.query('insert into "ProductVariant" (id,"productId","sellerId",sku,label,"currencyCode","priceMinor","updatedAt") values ($1,$2,$3,\'INVALID\',\'cross tenant\',\'BDT\',1,now())',[randomUUID(),id(30),id(21)]));
 console.log('PASS actual PostgreSQL RLS scope released after transaction, runtime no role grant, composite foreign tenant rejection, Decimal exact and stock check');
 const acct1=randomUUID(),acct2=randomUUID(),j=randomUUID(),j2=randomUUID(),wallet=(await owner.query('select id from "SellerWalletAccount" where "sellerId"=$1',[id(20)])).rows[0].id;
 await owner.query('insert into "LedgerAccount" (id,"walletId",code,kind,"currencyCode") values ($1,$2,$3,\'PAYABLE\',\'BDT\'),($4,null,$5,\'CLEARING\',\'BDT\')',[acct1,wallet,'test-'+acct1,acct2,'test-'+acct2]);
 const amount='90071992547409931234';await owner.query('BEGIN');await owner.query('insert into "JournalTransaction"(id,kind,reference,"idempotencyKey","currencyCode")values($1,\'FIXTURE\',\'synthetic\',$2,\'BDT\')',[j,j]);
 await owner.query('insert into "LedgerEntry"(id,"journalId","accountId","currencyCode","debitMinor","creditMinor")values($1,$2,$3,\'BDT\',$4,0),($5,$2,$6,\'BDT\',0,$4)',[randomUUID(),j,acct2,amount,randomUUID(),acct1]);await owner.query('COMMIT');
 const sum=await owner.query('select sum("debitMinor"-"creditMinor") as balance from "LedgerEntry" where "journalId"=$1',[j]);assert.equal(sum.rows[0].balance,'0');
 await assert.rejects(()=>owner.query('update "LedgerEntry" set "debitMinor"=0 where "journalId"=$1',[j]));
 await assert.rejects(()=>owner.query('insert into "LedgerEntry"(id,"journalId","accountId","currencyCode","debitMinor","creditMinor")values($1,$2,$3,\'BDT\',1,0)',[randomUUID(),j,acct1]));
 await owner.query('BEGIN');await owner.query('insert into "JournalTransaction"(id,kind,reference,"idempotencyKey","currencyCode")values($1,\'FIXTURE\',\'synthetic\',$2,\'BDT\')',[j2,j2]);
 await owner.query('insert into "LedgerEntry"(id,"journalId","accountId","currencyCode","debitMinor","creditMinor")values($1,$2,$3,\'BDT\',1,0)',[randomUUID(),j2,acct1]);await assert.rejects(()=>owner.query('COMMIT'));await owner.query('ROLLBACK');
 assert.equal((await owner.query('select count(*)::int n from "JournalTransaction" where id=$1',[j2])).rows[0].n,0);
 console.log('PASS decimal exact large balanced journal, immutable rows, no late insertion, unbalanced rollback');
 const k='unknown-'+randomUUID()+'@example.invalid';for(let i=0;i<4;i++)expect(await req('/auth/resend',{body:{email:k}}),202);expect(await req('/auth/resend',{body:{email:k}}),429,'RATE_LIMITED');
 const oversized='x'.repeat(9000);expect(await req('/auth/login',{body:{email:oversized}}),413,'BODY_TOO_LARGE');
 console.log('PASS bounded request and persistent atomic rate bucket');
 console.log('PASS actual local API/PostgreSQL foundation; no external calls or real business records.');
}finally{await owner.end();await app.end()}
