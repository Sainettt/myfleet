#!/usr/bin/env bash
# Deploys one commit of `main` on the thesis server. Run by GitHub Actions over
# SSH, or by hand:  infra/scripts/deploy.sh [commit]
#
# The deploy key may run only this script (`command=` in authorized_keys), so
# the commit arrives in SSH_ORIGINAL_COMMAND.
set -euo pipefail

# In a function: bash reads it whole before the checkout replaces this file.
main() {
  cd "$(dirname "$(readlink -f "$0")")/../.."

  exec 9>/tmp/myfleet-deploy.lock
  flock -w 900 9 || { echo 'another deploy is still running' >&2; exit 1; }

  git fetch --quiet origin main
  local sha="${SSH_ORIGINAL_COMMAND:-${1:-}}"
  sha="${sha:-$(git rev-parse origin/main)}"
  [[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo 'expected a full commit hash' >&2; exit 1; }
  git merge-base --is-ancestor "$sha" origin/main || { echo "$sha is not on main" >&2; exit 1; }
  [ -f infra/.env ] || { echo 'infra/.env is missing, see infra/README.md' >&2; exit 1; }

  echo "deploying $sha"
  git checkout --quiet --detach "$sha"
  # Builds first; the old containers serve until the new images are ready.
  docker compose -f infra/docker-compose.yml build
  docker compose -f infra/docker-compose.yml up -d --wait --wait-timeout 180 api web mailhog
  curl -fsS --max-time 10 http://127.0.0.1:3101/ready >/dev/null
  docker image prune -f >/dev/null
  echo "done: $sha"
  exit
}

main "$@"
