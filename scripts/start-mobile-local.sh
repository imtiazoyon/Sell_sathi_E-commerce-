#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."; bash scripts/guard-local-source.sh
node --input-type=module - <<'JS'
const r=await fetch('http://127.0.0.1:3003/v1/health',{signal:AbortSignal.timeout(3000)});const v=await r.json();if(r.status!==200||v.status!=='ready'||v.mode!=='local-development')throw Error('Start private native preview first.');
JS
cd apps/customer-mobile
export EXPO_PUBLIC_MARKETPRO_API_BASE=http://127.0.0.1:3003/v1
export EXPO_NO_TELEMETRY=1 CI=1
exec node node_modules/expo/bin/cli start --localhost --port 8081
