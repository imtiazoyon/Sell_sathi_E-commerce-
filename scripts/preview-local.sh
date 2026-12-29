#!/usr/bin/env bash
# Local synthetic preview only, fresh DB every run, no production configuration.
set -euo pipefail
cd "$(dirname "$0")/.."; bash scripts/guard-local-source.sh; ROOT="$PWD"
test "$(id -u)" != 0 || { echo 'Normal user required.' >&2; exit 1; }
case "${1:-}" in ''|--smoke|--demo-payment|--native|--native-demo-payment) ;; *) echo 'Usage: preview-local.sh [--smoke|--demo-payment|--native|--native-demo-payment]' >&2; exit 2;; esac
MODE="${1:-}"
if test -z "${PG_BIN:-}"; then if command -v pg_config >/dev/null; then PG_BIN=$(pg_config --bindir); else PG_BIN="$ROOT/.local-pg/root/usr/lib/postgresql/17/bin"; fi; fi
if test -z "${PG_SHARE:-}"; then if test -d "$ROOT/.local-pg/root/usr/share/postgresql/17" && [[ "$PG_BIN" == "$ROOT/.local-pg/"* ]]; then PG_SHARE="$ROOT/.local-pg/root/usr/share/postgresql/17"; elif command -v pg_config >/dev/null; then PG_SHARE=$(pg_config --sharedir); fi; fi
test -x "$PG_BIN/initdb" && test -x "$PG_BIN/pg_ctl" && "$PG_BIN/postgres" --version | grep -q " 17\." || { echo 'Install PostgreSQL 17 server/client locally; set PG_BIN and PG_SHARE.' >&2; exit 1; }
for required in apps/api/.next/BUILD_ID apps/admin-web/.next/BUILD_ID apps/seller-web/.next/BUILD_ID apps/customer-mobile/dist/index.html; do test -f "$required" || { echo 'Run scripts/prepare-local.sh first.' >&2; exit 1; }; done
# Check all fixed app ports before starting; never displace user's services.
node --input-type=module - <<'JS'
import net from 'node:net';for(const port of [3001,3002,3003,8081])await new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',()=>reject(Error('Local port '+port+' already in use; do not stop unrelated service')));s.listen(port,'127.0.0.1',()=>s.close(resolve))});
JS
umask 077
RUN=$(mktemp -d "${TMPDIR:-/tmp}/marketpro-preview-XXXXXXXX"); chmod 700 "$RUN"; mkdir -m700 "$RUN/.local-mail"
PIDS=()
cleanup(){ local status=$?; trap - EXIT INT TERM; for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || true; done; for pid in "${PIDS[@]}"; do wait "$pid" 2>/dev/null || true; done; "$PG_BIN/pg_ctl" -D "$RUN/data" -m fast -w stop >/dev/null 2>&1 || true; if "$PG_BIN/pg_ctl" -D "$RUN/data" status >/dev/null 2>&1; then echo 'FAIL local preview PostgreSQL still running; investigate private path' >&2; return 1; fi; case "$RUN" in */marketpro-preview-????????) rm -rf -- "$RUN";; *) echo 'Unsafe cleanup path; retained' >&2; return 1;; esac; echo 'PASS preview stopped; ephemeral synthetic data and runtime credentials removed'; return "$status"; }
trap cleanup EXIT; trap 'exit 130' INT; trap 'exit 143' TERM
owner=$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')
app=$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')
fixture=$(node -e 'console.log(require("crypto").randomBytes(24).toString("hex"))')
printf '%s\n' "$owner" > "$RUN/owner-pw"
port=$(node -e 'console.log(50000+require("crypto").randomInt(10000))')
export MP_MODE=development MP_FIXTURE_PASSWORD="$fixture" MP_DEV_MAIL_DIR="$RUN/.local-mail"
export MP_CUSTOMER_ORIGIN=http://127.0.0.1:8081 MP_SELLER_ORIGIN=http://127.0.0.1:3001 MP_ADMIN_ORIGIN=http://127.0.0.1:3002
export MP_LOCAL_PAYMENTS=false MP_LOCAL_LOGS=true MP_LOCAL_API_PROXY=true NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 DO_NOT_TRACK=1
unset MP_LOCAL_WEBHOOK_SECRET
if test "$MODE" = --demo-payment || test "$MODE" = --native-demo-payment; then export MP_LOCAL_PAYMENTS=true MP_LOCAL_WEBHOOK_SECRET="$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')"; fi
export MP_BOOTSTRAP_URL="postgresql://marketpro_dev_owner:$owner@127.0.0.1:$port/postgres"
export MP_OWNER_URL="postgresql://marketpro_dev_owner:$owner@127.0.0.1:$port/marketpro_dev"
export MP_APP_URL="postgresql://marketpro_dev_app:$app@127.0.0.1:$port/marketpro_dev" MP_APP_PASSWORD="$app"
args=(); if test -n "${PG_SHARE:-}"; then args+=(-L "$PG_SHARE"); fi
"$PG_BIN/initdb" -D "$RUN/data" "${args[@]}" -U marketpro_dev_owner --pwfile="$RUN/owner-pw" --auth-host=scram-sha-256 --auth-local=scram-sha-256 --no-locale --encoding=UTF8 > "$RUN/init.log"
cat > "$RUN/data/pg_hba.conf" <<'HBA'
local all all reject
host all all 127.0.0.1/32 scram-sha-256
host all all 0.0.0.0/0 reject
host all all ::/0 reject
HBA
"$PG_BIN/pg_ctl" -D "$RUN/data" -l "$RUN/postgres.log" -o "-h 127.0.0.1 -k '' -p $port -c password_encryption=scram-sha-256 -c timezone=UTC" -w start
node --input-type=module - <<'JS'
import pg from './packages/db/node_modules/pg/lib/index.js';const p=new pg.Client({connectionString:process.env.MP_BOOTSTRAP_URL});await p.connect();try{const pw=process.env.MP_APP_PASSWORD;if(!/^[a-f0-9]{64}$/.test(pw))throw Error('bad random fixture');await p.query("CREATE ROLE marketpro_dev_app LOGIN PASSWORD '"+pw+"' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION");await p.query('CREATE DATABASE marketpro_dev OWNER marketpro_dev_owner')}finally{await p.end()}
JS
unset owner app MP_BOOTSTRAP_URL MP_APP_PASSWORD; rm "$RUN/owner-pw"
export DATABASE_URL="$MP_OWNER_URL"
(cd packages/db; node node_modules/prisma/build/index.js migrate deploy; node grant-dev.mjs; node --import tsx seed.ts; node --import tsx seed-preview.ts)
export DATABASE_URL="$MP_APP_URL"
# Owner connection is never inherited by running API/shell processes.
unset MP_OWNER_URL MP_APP_URL
(cd apps/api; exec env -u MP_FIXTURE_PASSWORD node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3003) > "$RUN/api.log" 2>&1 & PIDS+=($!)
(cd apps/seller-web; exec env -u DATABASE_URL -u MP_FIXTURE_PASSWORD -u MP_LOCAL_WEBHOOK_SECRET node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3001) > "$RUN/seller.log" 2>&1 & PIDS+=($!)
(cd apps/admin-web; exec env -u DATABASE_URL -u MP_FIXTURE_PASSWORD -u MP_LOCAL_WEBHOOK_SECRET node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3002) > "$RUN/admin.log" 2>&1 & PIDS+=($!)
env -u DATABASE_URL -u MP_FIXTURE_PASSWORD -u MP_LOCAL_WEBHOOK_SECRET node scripts/customer-preview.mjs > "$RUN/customer.log" 2>&1 & PIDS+=($!)
node scripts/preview-smoke.mjs
# Check redacted API log without printing any private credential.
if grep -Fq "$fixture" "$RUN/api.log" "$RUN/seller.log" "$RUN/admin.log" "$RUN/customer.log"; then echo "FAIL fixture credential reached service log" >&2; exit 1; fi
echo "PASS local service logs exclude generated fixture password."
# The generated fictional credentials are stored only in a private temporary file.
printf 'Synthetic accounts only\nCustomer: buyer1@example.invalid\nSeller: seller1@example.invalid\nOperator: operator@example.invalid\nShared random fixture password: %s\n' "$fixture" >"$RUN/credentials.txt"
unset fixture MP_FIXTURE_PASSWORD DATABASE_URL MP_LOCAL_WEBHOOK_SECRET
if test "$MODE" = --native || test "$MODE" = --native-demo-payment; then
 # Native Metro needs 8081; release only our already smoke-tested customer web server.
 kill "${PIDS[3]}"; wait "${PIDS[3]}" || true; unset 'PIDS[3]'; echo "Customer: native development build; port 8081 reserved for localhost Metro."
else echo "Customer: http://127.0.0.1:8081"; fi
echo "Seller: http://127.0.0.1:3001 | Admin: http://127.0.0.1:3002"
echo "Private temporary test credentials: $RUN/credentials.txt"
echo "Payment simulator: $MP_LOCAL_PAYMENTS; no real payments or external services."
if test "$MODE" = --smoke; then echo 'PASS preview smoke; automatic shutdown'; exit 0; fi
echo 'Press Ctrl+C to stop preview-managed local services and erase this disposable fixture DB. Stop any separately started Metro terminal as well.'
while true; do for pid in "${PIDS[@]}"; do if ! kill -0 "$pid" 2>/dev/null; then echo 'A preview service stopped; shutting down safely.' >&2; exit 1; fi; done; sleep 2; done
