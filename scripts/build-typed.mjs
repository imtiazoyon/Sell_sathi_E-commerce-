import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
execFileSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'-p',path.join(root,'tsconfig.migration.json')],{cwd:root,stdio:'inherit'});
for(const name of ['idle-guard','protocol']){
 const generated=path.join(root,'.typed-build','voice',name+'.js');
 const target=path.join(root,'web/modules/voice',name+'.js');
 if(process.argv.includes('--check')){
  if(!readFileSync(generated).equals(readFileSync(target)))throw Error('Generated module differs: '+name);
 } else {mkdirSync(path.dirname(target),{recursive:true});copyFileSync(generated,target);}
}
