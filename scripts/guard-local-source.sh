#!/usr/bin/env bash
# Source guard: never even read unrelated .env files. Use a fresh separate project.
set -euo pipefail
cd "$(dirname "$0")/.."
node - <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict');
assert.equal(require('./package.json').name,'marketpro-development');
assert.equal(require('./apps/customer-mobile/app.json').expo.android.package,'com.salessathi.marketpro.dev');
for(const dir of ['.','apps/api','apps/admin-web','apps/seller-web','apps/customer-mobile','packages/db']){
 for(const name of fs.readdirSync(dir))if(name.startsWith('.env')&&name!=='.env.example')throw Error('Unexpected environment file in local source. Extract a new isolated copy; do not reuse or open that file.');
}
JS
