// Run-local counters; never persist text, request identifiers, tokens or error details.
const MAX_MS=600000,RECORD_TIMEOUT_MS=2000;
export function usageAttempt(mode,env,record,ctx){
 const t=Date.now();let calls=0,returned=0,done=false;
 return {
  async provider(model,params){calls++;const value=await env.AI.run(model,params);returned++;return value;},
  async finish(outcome,{proposal=false,draft=false}={}){
   if(done)return;done=true;
   if(env.AI_USAGE_ENABLED!=='true'||!(/^[0-9a-f]{64}$/.test(env.CUSTOMER_AI_WRITE_SECRET||'')))return;
   // Count provider invocations (not billed Neurons). A returned payload may still be unusable.
   const payload={p_secret:env.CUSTOMER_AI_WRITE_SECRET,p_mode:mode,p_outcome:outcome,p_calls:calls,p_returned:returned,
    p_elapsed_ms:Math.min(MAX_MS,Math.max(0,Date.now()-t)),p_proposal:!!proposal,p_draft:!!draft};
   const controller=new AbortController();
   let timer;
   const job=Promise.race([
    Promise.resolve().then(()=>record(payload,controller.signal)).catch(()=>{}),
    new Promise(resolve=>timer=setTimeout(()=>{controller.abort();resolve()},RECORD_TIMEOUT_MS))
   ]).finally(()=>clearTimeout(timer));
   // The real Worker may finish telemetry in the background. Tests and scripts await the bounded write.
   if(typeof ctx?.waitUntil==='function'){ctx.waitUntil(job);return;}
   await job;
  }
 };
}
