#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
: "${PG_BIN:=$ROOT/.local-pg/root/usr/lib/postgresql/17/bin}"
: "${PG_SHARE:=$ROOT/.local-pg/root/usr/share/postgresql/17}"
test -x "$PG_BIN/postgres"
umask 077; mkdir -p .local-pg qa
RUN=$(mktemp -d "$ROOT/.local-pg/run-XXXXXX")
chmod 700 "$RUN"
mkdir -m700 "$RUN/.local-mail"
OWNER_PASS=$(openssl rand -hex 32); APP_PASS=$(openssl rand -hex 32)
printf '%s\n' "$OWNER_PASS" > "$RUN/owner-pw"
export MP_LOCAL_PAYMENTS=true MP_LOCAL_WEBHOOK_SECRET="$(openssl rand -hex 32)"
export CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 DO_NOT_TRACK=1
export MP_MODE=development MP_FIXTURE_PASSWORD="$(openssl rand -hex 24)" MP_DEV_MAIL_DIR="$RUN/.local-mail"
PORT=$(python -c 'import secrets;print(50000+secrets.randbelow(10000))')
export MP_OWNER_URL="postgresql://marketpro_dev_owner:$OWNER_PASS@127.0.0.1:$PORT/marketpro_dev"
export MP_APP_URL="postgresql://marketpro_dev_app:$APP_PASS@127.0.0.1:$PORT/marketpro_dev"
export MP_BOOTSTRAP_URL="postgresql://marketpro_dev_owner:$OWNER_PASS@127.0.0.1:$PORT/postgres"
export MP_APP_PASSWORD="$APP_PASS"
cleanup(){ if test -n "${API_PID:-}"; then kill "$API_PID" 2>/dev/null || true; wait "$API_PID" 2>/dev/null || true; fi; if test -n "${SELLER_PID:-}"; then kill "$SELLER_PID" 2>/dev/null || true; wait "$SELLER_PID" 2>/dev/null || true; fi; if test -n "${ADMIN_PID:-}"; then kill "$ADMIN_PID" 2>/dev/null || true; wait "$ADMIN_PID" 2>/dev/null || true; fi; "$PG_BIN/pg_ctl" -D "$RUN/data" -m fast -w stop >/dev/null 2>&1 || true; rm -f "$RUN/owner-pw"; if "$PG_BIN/pg_ctl" -D "$RUN/data" status >/dev/null 2>&1; then echo "FAIL PostgreSQL process still running"; return 1; fi; echo "PASS local PostgreSQL/API test processes stopped"; }
trap cleanup EXIT
"$PG_BIN/initdb" -D "$RUN/data" -L "$PG_SHARE" -U marketpro_dev_owner --pwfile="$RUN/owner-pw" --auth-host=scram-sha-256 --auth-local=scram-sha-256 --no-locale --encoding=UTF8 > "$RUN/init.log"
cat > "$RUN/data/pg_hba.conf" <<'HBA'
local all all reject
host all all 127.0.0.1/32 scram-sha-256
host all all 0.0.0.0/0 reject
host all all ::/0 reject
HBA
"$PG_BIN/pg_ctl" -D "$RUN/data" -l "$RUN/postgres.log" -o "-h 127.0.0.1 -k '' -p $PORT -c password_encryption=scram-sha-256 -c timezone=UTC" -w start
node --input-type=module - <<'JS'
import pg from './packages/db/node_modules/pg/lib/index.js';const p=new pg.Client({connectionString:process.env.MP_BOOTSTRAP_URL});await p.connect();try{const pw=process.env.MP_APP_PASSWORD;if(!/^[a-f0-9]{64}$/.test(pw))throw Error('bad random fixture');await p.query("CREATE ROLE marketpro_dev_app LOGIN PASSWORD '"+pw+"' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION");await p.query('CREATE DATABASE marketpro_dev OWNER marketpro_dev_owner')}finally{await p.end()}
JS
unset OWNER_PASS APP_PASS MP_APP_PASSWORD MP_BOOTSTRAP_URL
export DATABASE_URL="$MP_OWNER_URL"
(cd packages/db; node node_modules/prisma/build/index.js migrate deploy; node grant-dev.mjs; node --import tsx seed.ts)
export DATABASE_URL="$MP_APP_URL" NEXT_TELEMETRY_DISABLED=1 MP_LOCAL_API_PROXY=true
(cd apps/api; exec node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3003) > "$RUN/api.log" 2>&1 & API_PID=$!
node --input-type=module - <<'JS'
for(let i=0;i<60;i++){try{const r=await fetch('http://127.0.0.1:3003/v1/me');if(r.status===401)break}catch{}if(i===59)throw Error('API not ready');await new Promise(r=>setTimeout(r,500))}
JS
node tests/phase3-api.mjs
(cd apps/seller-web; exec node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3001) > "$RUN/seller.log" 2>&1 & SELLER_PID=$!
(cd apps/admin-web; exec node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3002) > "$RUN/admin.log" 2>&1 & ADMIN_PID=$!
node --input-type=module - <<'JS'
for(const port of [3001,3002]){for(let i=0;i<40;i++){try{if((await fetch('http://127.0.0.1:'+port+'/login')).ok)break}catch{}if(i===39)throw Error('Web app not ready');await new Promise(r=>setTimeout(r,500))}}
JS
if test "${MP_PHASE10_BROWSER_FOCUSED:-false}" != true; then node tests/phase3-web.mjs; fi
if test "${MP_RUN_PHASE4:-false}" = true; then
 node tests/phase4-api.mjs
 if test "${MP_PHASE10_BROWSER_FOCUSED:-false}" != true; then node tests/phase4-web.mjs; fi
fi
if test "${MP_RUN_PHASE5:-false}" = true; then
 node tests/phase5-api.mjs
 if test "${MP_PHASE10_BROWSER_FOCUSED:-false}" != true; then node tests/phase5-web.mjs; fi
fi
if test "${MP_RUN_PHASE6:-false}" = true; then
 node tests/phase6-api.mjs
 if test "${MP_PHASE10_BROWSER_FOCUSED:-false}" != true; then node tests/phase6-web.mjs; fi
fi
if test "${MP_RUN_PHASE7:-false}" = true; then
 node tests/phase7-api.mjs
 node tests/phase7-web.mjs
fi
if test "${MP_RUN_PHASE8:-false}" = true; then
 node tests/phase8-api.mjs
 node tests/phase8-web.mjs
fi
if test "${MP_RUN_PHASE9:-false}" = true; then
 node tests/phase9-api.mjs
 if test "${MP_PHASE10_BROWSER_FOCUSED:-false}" != true; then node tests/phase9-web.mjs; fi
fi
if test "${MP_RUN_PHASE10:-false}" = true; then
 node tests/phase10-api.mjs
 node tests/phase10-web.mjs
fi

if test "${MP_RUN_PHASE11:-false}" = true; then
 node tests/phase11-api.mjs
 node tests/phase11-web.mjs
fi

if test "${MP_RUN_PHASE12:-false}" = true; then
 MP_PG_BIN="$PG_BIN" node tests/phase12-backup.mjs
fi
