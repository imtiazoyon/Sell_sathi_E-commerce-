import {handleGeminiChat} from './gemini-chat.mjs';
// Private preview assets only. Deliberately no real provider calls, no cron,
// no production secret reuse. Gateway fail-closed until QA_ACCESS_PASSWORD set.
const text=(body,status,extra={})=>new Response(body,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex,nofollow','X-Content-Type-Options':'nosniff',...extra}});
const constantEqual=(a,b)=>{
 const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);let d=x.length^y.length;
 for(let i=0;i<Math.max(x.length,y.length);i++)d|=(x[i]||0)^(y[i]||0);
 return d===0;
};
function authorized(req,password){
 if(typeof password!=='string'||password.length<24)return false;
 const header=req.headers.get('Authorization')||'';
 if(!header.startsWith('Basic '))return false;
 try{return constantEqual(atob(header.slice(6)),'qa:'+password)}catch{return false;}
}
export default {async fetch(req,env){
 const url=new URL(req.url);

 if(!authorized(req,env.QA_ACCESS_PASSWORD)){
  if(typeof env.QA_ACCESS_PASSWORD!=='string'||env.QA_ACCESS_PASSWORD.length<24)return text('Private QA preview not enabled',503);
  return text('Private QA access required',401,{'WWW-Authenticate':'Basic realm="SalesSathi private QA", charset="UTF-8"'});
 }
 if(url.pathname==='/api/qa/gemini-chat')return handleGeminiChat(req,env,'market');
 // All legacy provider, automation and mutation endpoints remain closed.
 if(url.pathname.startsWith('/api/'))return text(JSON.stringify({message:'Provider route unavailable'}),503,{'Content-Type':'application/json'});
 if(!['GET','HEAD'].includes(req.method))return text('Method not allowed',405);
 const headers=new Headers(req.headers);headers.delete('Authorization');
 const r=await env.ASSETS.fetch(new Request(req,{headers}));
 const out=new Headers(r.headers);
 out.set('Cache-Control','no-store');out.set('X-Robots-Tag','noindex,nofollow');out.set('X-Content-Type-Options','nosniff');out.set('Referrer-Policy','no-referrer');
 return new Response(r.body,{status:r.status,headers:out});
}};
