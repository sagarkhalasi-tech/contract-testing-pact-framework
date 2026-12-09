#!/usr/bin/env bash
# Breaking change demo: shows how can-i-deploy blocks an unsafe provider change.
# Needs a running Pact Broker (docker compose up -d). See docs/breaking-change-scenario.md
#
# The script exits 0 only when can-i-deploy BLOCKS the breaking version (that is the success case).
set -euo pipefail

cd "$(dirname "$0")/.."
BROKER=scripts/pact-broker.sh
export PACT_BROKER_BASE_URL="${PACT_BROKER_BASE_URL:-http://localhost:9292}"

# Fixed demo versions, so the story is easy to read in the broker UI.
CONSUMER_V="demo-bff-1.0.0"
PROVIDER_GOOD_V="demo-products-api-1.0.0"
PROVIDER_BAD_V="demo-products-api-2.0.0-rename-price"

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

$BROKER wait

step "1. Consumer tests create the pacts"
rm -rf pacts
npm run --silent test:contract:consumer

step "2. Publish the pacts (web-bff ${CONSUMER_V}, branch main)"
APP_VERSION="$CONSUMER_V" APP_BRANCH=main $BROKER publish

step "3. Good providers verify the pacts (all pass)"
APP_VERSION="$PROVIDER_GOOD_V" APP_BRANCH=main $BROKER verify

step "4. Production today: web-bff and the good providers are deployed"
APP_VERSION="$CONSUMER_V" $BROKER record-deployment web-bff production
APP_VERSION="$PROVIDER_GOOD_V" $BROKER record-deployment products-api production
APP_VERSION="$PROVIDER_GOOD_V" $BROKER record-deployment orders-api production

step "5. A developer renames 'price' to 'priceInCents' in products-api (BREAKING_CHANGE=true)"
if BREAKING_CHANGE=true APP_VERSION="$PROVIDER_BAD_V" APP_BRANCH=feature/rename-price \
  $BROKER verify >/tmp/breaking-verify.log 2>&1; then
  echo "ERROR: provider verification should have failed for the breaking change" >&2
  exit 1
fi
echo "Provider verification FAILED as expected. The failed result is now stored in the broker."
grep -E "price|Mismatch|missing" /tmp/breaking-verify.log | head -5 || true

step "6. can-i-deploy must say NO for the breaking version"
if APP_VERSION="$PROVIDER_BAD_V" $BROKER can-i-deploy products-api production; then
  echo "ERROR: can-i-deploy allowed a breaking change" >&2
  exit 1
fi
echo
echo "can-i-deploy BLOCKED ${PROVIDER_BAD_V}. The breaking change never reaches production."

step "7. The good version is still allowed"
APP_VERSION="$PROVIDER_GOOD_V" $BROKER can-i-deploy products-api production
