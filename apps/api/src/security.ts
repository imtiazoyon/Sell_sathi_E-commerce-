import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {mkdir,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {runtimeDb} from '@marketpro/db';
import type {Audience,ClientType} from '@marketpro/contracts';
export class ApiError extends Error{constructor(public status:number,public code:string,message='Request unavailable'){super(message)}}
export const fail=(status:number,code:string,message?:string):never=>{throw new ApiError(status,code,message)};
export const digest=(s:string)=>createHash('sha256').update(s,'utf8').digest('hex');
export const opaque=()=>randomBytes(32).toString('base64url');
const params={N:32768,r:8,p:1,maxmem:64*1024*1024};
const derive=(pass:string,salt:Buffer)=>new Promise<Buffer>((resolve,reject)=>scrypt(pass,salt,32,params,(e,k)=>e?reject(e):resolve(k)));
export async function hashPassword(pass:string){const salt=randomBytes(16);return 'scrypt$v1$'+salt.toString('hex')+'$'+(await derive(pass,salt)).toString('hex')}
export async function checkPassword(pass:string,encoded?:string){
 const m=/^scrypt\$v1\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(encoded||'');
 const salt=m?Buffer.from(m[1],'hex'):Buffer.alloc(16),expected=m?Buffer.from(m[2],'hex'):Buffer.alloc(32);
 const actual=await derive(pass,salt);return !!m&&timingSafeEqual(actual,expected)
}
const auds=['CUSTOMER','SELLER','ADMIN'];
export function config(){
 if(process.env.MP_MODE!=='development')fail(503,'DEVELOPMENT_ONLY','MarketPro foundation is disabled outside its local development mode');
 let db:URL;try{db=new URL(process.env.DATABASE_URL||'')}catch{return fail(503,'CONFIGURATION_REQUIRED')}
 if(db.hostname!=='127.0.0.1'||db.pathname!=='/marketpro_dev'||db.protocol!=='postgresql:')fail(503,'LOCAL_DB_ONLY');
 const origins={CUSTOMER:process.env.MP_CUSTOMER_ORIGIN||'http://127.0.0.1:8081',SELLER:process.env.MP_SELLER_ORIGIN||'http://127.0.0.1:3001',ADMIN:process.env.MP_ADMIN_ORIGIN||'http://127.0.0.1:3002'};
 for(const origin of Object.values(origins)){let u:URL;try{u=new URL(origin)}catch{return fail(503,'CONFIGURATION_REQUIRED')}if(u.hostname!=='127.0.0.1'||u.origin!==origin)fail(503,'LOCAL_ORIGIN_ONLY')}
 return {origins};
}
export function context(req:Request,audience:Audience,client:ClientType,mutation=true){
 const {origins}=config(), origin=req.headers.get('origin'), browser=req.headers.has('sec-fetch-site')||req.headers.has('sec-fetch-mode')||req.headers.has('sec-fetch-dest')||req.headers.has('sec-fetch-user');
 if(client==='MOBILE'){
  // Native bearer route, not browser SPA fallback. No cookies or browser context.
  if(origin||browser||req.headers.has('cookie')||audience!=='CUSTOMER')fail(403,'NATIVE_CONTEXT_DENIED');
 }else{
  if(req.headers.has('authorization'))fail(403,'WEB_BEARER_DENIED');
  if((mutation||origin)&&origin!==origins[audience])fail(403,'CSRF_ORIGIN_DENIED');
  if(req.headers.get('sec-fetch-site')==='cross-site')fail(403,'CSRF_CONTEXT_DENIED');
 }
}
export function publicContext(req:Request){const {origins}=config(), origin=req.headers.get('origin');
 if(origin&&!Object.values(origins).includes(origin))fail(403,'CSRF_ORIGIN_DENIED');
 if(!origin&&(req.headers.has('sec-fetch-site')||req.headers.has('sec-fetch-mode')))fail(403,'BROWSER_ORIGIN_REQUIRED');
}
export const cookieName=(a:Audience,kind:'access'|'refresh')=>'mp_'+a.toLowerCase()+'_'+kind;
export function cookie(req:Request,name:string){const matches=(req.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));if(matches.length!==1)return undefined;const value=matches[0].slice(name.length+1);return /^[A-Za-z0-9_-]{43}$/.test(value)?value:undefined}
export function authCookies(a:Audience,access:string,refresh:string,ttl=7*86400){return [`${cookieName(a,'access')}=${access}; Path=/; HttpOnly; SameSite=Strict; Max-Age=900`,`${cookieName(a,'refresh')}=${refresh}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.max(0,Math.floor(ttl))}`]}
export const clearCookies=(a:Audience)=>authCookies(a,'','',0).map(x=>x.replace(/Max-Age=\d+/,'Max-Age=0'));
export function infer(req:Request):{audience:Audience;client:ClientType;access?:string}{
 const bearer=req.headers.get('authorization');
 if(bearer){const m=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(bearer);if(!m)fail(401,'SESSION_REQUIRED');context(req,'CUSTOMER','MOBILE',req.method!=='GET');return {audience:'CUSTOMER',client:'MOBILE',access:m![1]}}
 const a=req.headers.get('x-marketpro-audience')?.toUpperCase();if(!a||!auds.includes(a))fail(401,'SESSION_REQUIRED');
 const audience=a as Audience;context(req,audience,'WEB',req.method!=='GET');return {audience,client:'WEB',access:cookie(req,cookieName(audience,'access'))}
}
export async function readJSON(req:Request){
 if((req.headers.get('content-type')||'').split(';')[0]!=='application/json')fail(415,'JSON_REQUIRED');
 if(Number(req.headers.get('content-length')||0)>8192)fail(413,'BODY_TOO_LARGE');
 const reader=req.body?.getReader();if(!reader)fail(400,'INVALID_JSON');
 const chunks:Uint8Array[]=[];let n=0;while(true){const out=await reader!.read();if(out.done)break;n+=out.value.byteLength;if(n>8192){await reader!.cancel();fail(413,'BODY_TOO_LARGE')}chunks.push(out.value)}
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return fail(400,'INVALID_JSON')}
}
export async function rate(op:string,subject:string,limit=12,seconds=300){
 const db=runtimeDb(),key=digest(op+'\0'+subject);
 const rows=await db.$queryRaw<{count:number}[]>`INSERT INTO "RateBucket" ("key","windowStart","count") VALUES (${key},now(),1) ON CONFLICT ("key") DO UPDATE SET "windowStart"=CASE WHEN "RateBucket"."windowStart"<=now()-make_interval(secs=>${seconds}) THEN now() ELSE "RateBucket"."windowStart" END,"count"=CASE WHEN "RateBucket"."windowStart"<=now()-make_interval(secs=>${seconds}) THEN 1 ELSE "RateBucket"."count"+1 END RETURNING "count"`;
 if(rows[0].count>limit)fail(429,'RATE_LIMITED','Try again later');
}
export async function devMail(email:string,purpose:string,rawToken:string){
 config();if(!email.endsWith('@example.invalid'))fail(422,'SYNTHETIC_EMAIL_ONLY','Use example.invalid test email');
 const dir=process.env.MP_DEV_MAIL_DIR;if(!dir||!path.isAbsolute(dir)||path.basename(dir)!=='.local-mail')fail(503,'DEV_MAIL_SINK_REQUIRED');
 await mkdir(dir!,{recursive:true,mode:0o700});const st=await stat(dir!);if(!st.isDirectory()||(st.mode&0o077)!==0)fail(503,'DEV_MAIL_SINK_PERMISSION');
 await writeFile(path.join(dir!,opaque()+'.json'),JSON.stringify({email,purpose,token:rawToken}),{flag:'wx',mode:0o600});
}
