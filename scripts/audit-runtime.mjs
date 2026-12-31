import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url));
const manifest=JSON.parse(readFileSync(path.join(root,'docs/runtime-language-audit.json'),'utf8'));
const walk=(dir)=>readdirSync(dir).flatMap(name=>{const child=path.join(dir,name);return statSync(child).isDirectory()?walk(child):[child]});
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const typed=walk(path.join(root,'src')).filter(p=>/\.(ts|tsx|mts)$/.test(p));
assert.equal(typed.length,manifest.typedSourceCount,'Review newly added or removed typed source files');
const emitted=new Set(walk(path.join(root,'.typed-build')).filter(p=>/\.(js|mjs)$/.test(p)).map(hash));
const tracked=execFileSync('git',['ls-files'],{cwd:root,encoding:'utf8'}).split('\n').filter(n=>/^(web\/|worker\/|supabase\/functions\/)/.test(n)&&/\.(js|mjs)$/.test(n));
const groups=['emitted','compatibilityAdapters','staticAssets','historicalNonProduction'];
const registered=groups.flatMap(group=>manifest[group]);
assert.equal(new Set(registered).size,registered.length,'Duplicate classified runtime path');
assert.deepEqual([...tracked].sort(),[...registered].sort(),'Unclassified handwritten or generated runtime: review before merge');
for(const n of manifest.emitted)assert(emitted.has(hash(path.join(root,n))),`Generated runtime differs from strict build: ${n}`);
for(const n of manifest.historicalNonProduction){
  for(const f of ['web/index.html','web/live.html']) {
    const html=path.join(root,f);if(!statSync(html,{throwIfNoEntry:false}))continue;
    const contents=readFileSync(html,'utf8');
    assert(!contents.includes('./'+path.basename(n)),`Historical runtime unexpectedly linked: ${n}`);
  }
}
console.log(`Runtime audit: ${typed.length} typed sources, ${manifest.emitted.length} tracked emitted runtime files, ${manifest.compatibilityAdapters.length} compatibility adapters/re-exports, ${manifest.staticAssets.length} static assets, ${manifest.historicalNonProduction.length} historical demos.`);
