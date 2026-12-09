#!/usr/bin/env bash
# Small wrapper around the Pact CLI so local runs and CI use the same commands.
#
#   scripts/pact-broker.sh wait                          wait until the broker is ready
#   scripts/pact-broker.sh publish                       publish ./pacts (consumer side)
#   scripts/pact-broker.sh verify                        verify all providers and publish the results
#   scripts/pact-broker.sh can-i-deploy <app> [env]      is this version safe to deploy?
#   scripts/pact-broker.sh record-deployment <app> [env] tell the broker the version is deployed
#
# Settings (all optional):
#   PACT_BROKER_BASE_URL  default http://localhost:9292
#   APP_VERSION           default: current git commit
#   APP_BRANCH            default: current git branch
set -euo pipefail

cd "$(dirname "$0")/.."

export PACT_BROKER_BASE_URL="${PACT_BROKER_BASE_URL:-http://localhost:9292}"
APP_VERSION="${APP_VERSION:-$(git rev-parse HEAD)}"
APP_BRANCH="${APP_BRANCH:-$(git rev-parse --abbrev-ref HEAD)}"
ENVIRONMENT_DEFAULT="production"

pact() { npx --no-install pact broker "$@"; }

command_name="${1:-help}"
shift || true

case "$command_name" in
  wait)
    echo "Waiting for the Pact Broker at ${PACT_BROKER_BASE_URL} ..."
    for _ in $(seq 1 60); do
      if curl -fsS "${PACT_BROKER_BASE_URL}/diagnostic/status/heartbeat" >/dev/null 2>&1; then
        echo "Pact Broker is ready."
        exit 0
      fi
      sleep 2
    done
    echo "Pact Broker did not start in time." >&2
    exit 1
    ;;

  publish)
    echo "Publishing pacts: consumer version ${APP_VERSION}, branch ${APP_BRANCH}"
    pact publish pacts --consumer-app-version "${APP_VERSION}" --branch "${APP_BRANCH}"
    ;;

  verify)
    echo "Verifying providers: provider version ${APP_VERSION}, branch ${APP_BRANCH}"
    PUBLISH_VERIFICATION_RESULT=true \
      PROVIDER_VERSION="${APP_VERSION}" \
      PROVIDER_BRANCH="${APP_BRANCH}" \
      npm run --silent test:contract:provider
    ;;

  can-i-deploy)
    app="${1:?usage: can-i-deploy <app> [environment]}"
    env_name="${2:-$ENVIRONMENT_DEFAULT}"
    echo "can-i-deploy ${app} @ ${APP_VERSION} -> ${env_name}"
    pact can-i-deploy --pacticipant "${app}" --version "${APP_VERSION}" --to-environment "${env_name}"
    ;;

  record-deployment)
    app="${1:?usage: record-deployment <app> [environment]}"
    env_name="${2:-$ENVIRONMENT_DEFAULT}"
    echo "record-deployment ${app} @ ${APP_VERSION} -> ${env_name}"
    pact record-deployment --pacticipant "${app}" --version "${APP_VERSION}" --environment "${env_name}"
    ;;

  *)
    sed -n '2,13p' "$0"
    exit 1
    ;;
esac
