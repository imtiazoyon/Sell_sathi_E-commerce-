import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('../',import.meta.url));
execFileSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'-p',path.join(root,'tsconfig.migration.json')],{cwd:root,stdio:'inherit'});
for(const name of ['idle-guard','protocol']){
 const generated=path.join(root,'.typed-build','voice',name+'.js');
 const target=path.join(root,'web/modules/voice',name+'.js');
 if(process.argv.includes('--check')){
  if(!readFileSync(generated).equals(readFileSync(target)))throw Error('Generated module differs: '+name);
 } else {mkdirSync(path.dirname(target),{recursive:true});copyFileSync(generated,target);}
}

for(const name of ['catalog','inbox','checkout','account','seller','engagement','analytics','seller-tools'])await build({absWorkingDir:root,entryPoints:['src/ui/'+name+'.tsx'],bundle:true,format:'esm',platform:'browser',target:'es2022',jsx:'automatic',minify:true,legalComments:'inline',define:{'process.env.NODE_ENV':'"production"'},outfile:'.typed-build/'+name+'-react.js'});
await build({absWorkingDir:root,entryPoints:['src/catalog/shopping.ts'],bundle:true,format:'esm',platform:'browser',target:'es2022',outfile:'.typed-build/shopping-model.js'});
for(const [from,to] of [['.typed-build/shopping-model.js','web/modules/storefront/shopping-model.js'],['.typed-build/catalog/model.js','web/modules/storefront/catalog-model.js'],['.typed-build/core/auth-storage.js','web/modules/core/auth-storage.js'],['.typed-build/core/http-json.js','web/modules/core/http-json.js'],['.typed-build/catalog-react.js','web/modules/storefront/typed/catalog-react.js'],['.typed-build/inbox-react.js','web/modules/inbox/typed/inbox-react.js'],['.typed-build/checkout-react.js','web/modules/customer/typed/checkout-react.js'],['.typed-build/account-react.js','web/modules/customer/typed/account-react.js'],['.typed-build/seller-react.js','web/modules/seller/typed/seller-react.js'],['.typed-build/engagement-react.js','web/modules/storefront/typed/engagement-react.js'],['.typed-build/analytics-react.js','web/modules/seller/typed/analytics-react.js'],['.typed-build/seller/analytics.js','web/modules/seller/typed/analytics-model.js'],['.typed-build/seller-tools-react.js','web/modules/seller/typed/seller-tools-react.js']]){
 const generated=path.join(root,from),target=path.join(root,to);
 if(process.argv.includes('--check')){if(!readFileSync(generated).equals(readFileSync(target)))throw Error('Generated module differs: '+to);}
 else{mkdirSync(path.dirname(target),{recursive:true});copyFileSync(generated,target);}
}
