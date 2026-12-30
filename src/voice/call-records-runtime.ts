export type CallOutcome='ai_ended'|'timeout'|'user_ended'|'disconnected';
export const validCallId=(id:unknown):id is string=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function createCallRecords(BASE:string,KEY:string){
async function recordRPC(name:string,args:{p_call:string;p_outcome?:CallOutcome},access:string,fetcher:typeof fetch=fetch){
 if(!validCallId(args.p_call)||typeof access!=='string'||!access)throw Error('Call record unavailable.');
 const res=await fetcher(BASE+'/rest/v1/rpc/'+name,{method:'POST',keepalive:true,cache:'no-store',headers:{apikey:KEY,Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(args)});
 if(!res.ok)throw Error('Call record unavailable.');return res.json();
}
const recordCallStart=(id:string,access:string,fetcher?:typeof fetch)=>recordRPC('market_voice_call_start',{p_call:id},access,fetcher);
const recordCallEnd=(id:string,access:string,outcome:CallOutcome,fetcher?:typeof fetch)=>recordRPC('market_voice_call_end',{p_call:id,p_outcome:outcome},access,fetcher);
return {recordCallStart,recordCallEnd};
}
export function callOutcome(c:{ending?:boolean}|null,message:string):CallOutcome{
 if(c?.ending&&message==='AI ended the call.')return 'ai_ended';
 if(message==='Five-minute demo limit reached.'||message==='৭ সেকেন্ড নীরব থাকায় AI call শেষ হয়েছে।')return 'timeout';
 if(message==='Call ended.')return 'user_ended';
 return 'disconnected';
}
export function callDuration(seconds:number){
 if(!Number.isInteger(seconds)||seconds<0||seconds>300)return 'Duration unknown';
 return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
