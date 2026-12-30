import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const root=new URL('../web/modules/',import.meta.url),baseline=JSON.parse(readFileSync(new URL('./fixtures/react-bundle-stage19.json',import.meta.url),'utf8'));
const sharedPath='core/typed/market-react.js',shared=await import(new URL(sharedPath,root));
const mapping=['catalog','inbox','checkout','account','seller','engagement','analytics','sellerTools'];
const bundle=readFileSync(new URL(sharedPath,root));let raw=bundle.length,gzip=gzipSync(bundle,{level:9}).length;
assert.deepEqual(Object.keys(shared).sort(),mapping.slice().sort());
for(let i=0;i<baseline.records.length;i++){
 const {p,keys}=baseline.records[i],feature=mapping[i],adapter=await import(new URL(p,root)),b=readFileSync(new URL(p,root));
 assert.deepEqual(Object.keys(adapter).sort(),keys,'Feature export contract '+p);
 assert.deepEqual(Object.keys(shared[feature]).sort(),keys,'Shared namespace '+feature);
 for(const key of keys)assert.strictEqual(adapter[key],shared[feature][key],feature+'.'+key+' singleton export');
 assert(b.length<2048,'Adapter should contain only small imports/exports');raw+=b.length;gzip+=gzipSync(b,{level:9}).length;
}
assert(raw<baseline.raw/2,'Raw bundle reduction');assert(gzip<baseline.gzip/2,'Gzip bundle reduction');
console.log('PASS exact 8 feature export contracts, shared runtime identity, byte budgets: raw '+baseline.raw+' → '+raw+', gzip9 '+baseline.gzip+' → '+gzip+' (sum of independent files).');
