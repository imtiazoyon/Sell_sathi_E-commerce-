import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';

const modules=new URL('../web/modules/',import.meta.url);
const read=(file)=>readFileSync(new URL(file,modules),'utf8');
for(const file of readdirSync(modules).filter(x=>x.endsWith('.js')&&!['config.js','main.js'].includes(x))){
  const source=read(file);
  assert.match(source,/^\/\/ Compatibility entrypoint/);
  for(const [,target] of source.matchAll(/from ['"](.+?)['"]/g)){
    assert(existsSync(new URL(target,new URL(file,modules))),file+' -> '+target);
  }
}
const legacy=await import('../web/modules/state.js');
const canonical=await import('../web/modules/core/state.js');
assert.strictEqual(legacy.state,canonical.state,'Legacy and canonical state must be the same instance');
const style=new URL('../web/style.css',import.meta.url);
const layers=[...readFileSync(style,'utf8').matchAll(/@import\s+url\(["'](.+?)["']\)/g)].map(x=>x[1]);
assert.equal(layers.length,11);
for(const file of layers) assert(existsSync(new URL(file,style)),file);
assert.equal(new Set(layers).size,layers.length);
const shell=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
assert.match(shell,/style\.css\?v=maintainable-r1/);
assert.match(shell,/app\.js\?v=maintainable-r1/);
console.log('PASS module compatibility singleton, asset paths and entrypoint versions');
