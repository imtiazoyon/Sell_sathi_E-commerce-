#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."; bash scripts/guard-local-source.sh
test "$(id -u)" != 0 || { echo 'Run as your normal local user, not root.' >&2; exit 1; }
test "$(pnpm --version)" = 11.25.0 || { echo 'Install pnpm 11.25.0 first.' >&2; exit 1; }
node -e 'if(Number(process.versions.node.split(".")[0])<24)process.exit(1)'
export CI=1 NEXT_TELEMETRY_DISABLED=1 EXPO_NO_TELEMETRY=1 CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 DO_NOT_TRACK=1
# Do not inherit a running development or live database/provider configuration.
unset DATABASE_URL MP_MODE MP_LOCAL_PAYMENTS MP_LOCAL_WEBHOOK_SECRET MP_OWNER_URL MP_APP_URL MP_BOOTSTRAP_URL
pnpm install --frozen-lockfile --ignore-scripts
(cd packages/db; DATABASE_URL=postgresql://marketpro_dev_owner@127.0.0.1:55439/marketpro_dev node node_modules/prisma/build/index.js generate)
for a in api seller-web admin-web; do (cd apps/$a; node node_modules/next/dist/bin/next build); done
(cd apps/customer-mobile; node node_modules/expo/bin/cli export --platform web)
echo 'PASS local builds prepared. Run scripts/preview-local.sh.'
