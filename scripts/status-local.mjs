// Read-only local health probe: no auth, tokens, customer data or external requests.
const checks=[['API','http://127.0.0.1:3003/v1/health'],['seller','http://127.0.0.1:3001/login'],['admin','http://127.0.0.1:3002/login'],['customer web / Metro','http://127.0.0.1:8081/']];
let failed=false;
for(const [name,url] of checks){try{const start=performance.now(),r=await fetch(url,{signal:AbortSignal.timeout(3000)});if(name==='API'&&r.ok){const v=await r.json();if(v.status!=='ready'||v.mode!=='local-development')throw Error('not local preview')}console.log(name,r.status,Math.round(performance.now()-start)+'ms');if(!r.ok)failed=true;}catch{console.log(name,'unavailable');failed=true}}
process.exitCode=failed?1:0;
