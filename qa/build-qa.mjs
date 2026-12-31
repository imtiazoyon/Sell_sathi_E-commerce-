// Shared-data QA candidate only. No provider secret copied. Source remains unchanged.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const mode=process.argv[2];
if(!['controller','market'].includes(mode))throw Error('Choose controller or market');
execFileSync(process.execPath,['scripts/build-typed.mjs'],{stdio:'inherit'});
await fs.rm('qa-web',{recursive:true,force:true});
await fs.cp('web','qa-web',{recursive:true});
const origins=[
 ['https://sell-sathi.imtiazahmedoyon.workers.dev','https://salessathi-controller-qa.imtiazahmedoyon.workers.dev'],
 ['https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev','https://salessathi-market-qa.imtiazahmedoyon.workers.dev']
];
const warn='<div role="status" style="background:#871a19;color:white;padding:.55rem;text-align:center;font-weight:bold">PRIVATE QA · SHARED TEST DATABASE · Use only designated demo accounts/products. Changes may appear on the live site. Gemini text and voice disabled here; old live scheduler may still process messages written to the shared test database.</div>';
async function rewrite(dir){
 for(const ent of await fs.readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,ent.name);
  if(ent.isDirectory()){await rewrite(file);continue;}
  if(!/\.(html|js|css|txt|svg|json)$/.test(ent.name))continue;
  let str=await fs.readFile(file,'utf8');
  for(const [source,target] of origins)str=str.replaceAll(source,target);
  // Replace hostname-only links (not Supabase public API endpoints).
  for(const [source,target] of origins)str=str.replaceAll(source.slice(8),target.slice(8));
  if(ent.name.endsWith('.html')){
   str=str.replace('</head>','<meta name="salessathi-provider-mode" content="disabled"></head>');
   str=str.replace(/<body([^>]*)>/i,'<body$1>'+warn);
   if(!str.includes('name="robots"'))str=str.replace('</head>','<meta name="robots" content="noindex,nofollow"></head>');
  }
  await fs.writeFile(file,str);
 }
}
await rewrite('qa-web');
await fs.writeFile('qa-web/robots.txt','User-agent: *\nDisallow: /\n');
console.log('QA assets built: direct scoped Supabase RPCs unchanged; production Worker origins replaced; preview AI routes disabled.');
