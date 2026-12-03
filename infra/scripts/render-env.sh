#!/usr/bin/env bash
# Render the production infra/.env from GitHub secrets and variables (used by .github/workflows/deploy.yml).
# Usage: SECRETS_JSON='<toJSON(secrets)>' VARS_JSON='<toJSON(vars)>' infra/scripts/render-env.sh <output-file>
# For every variable listed in infra/.env.example: the secret of that name, else the variable of that name, else the
# default of .env.example. Other secrets (DEPLOY_*) are ignored. Values are never printed, only names and their source.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
EXAMPLE="$ROOT/infra/.env.example"
OUT="${1:?usage: render-env.sh <output-file>}"
secrets="${SECRETS_JSON:-{\}}"
vars="${VARS_JSON:-{\}}"

umask 077
tmp="$(mktemp "$OUT.XXXXXX")"
trap 'rm -f "$tmp"' EXIT
from_secret=() from_var=() from_default=()

while IFS= read -r line; do
  name="${line%%=*}" default="${line#*=}"
  if jq -e --arg n "$name" 'has($n) and (.[$n] | length > 0)' <<<"$secrets" >/dev/null; then
    value="$(jq -r --arg n "$name" '.[$n]' <<<"$secrets")" from_secret+=("$name")
  elif jq -e --arg n "$name" 'has($n) and (.[$n] | length > 0)' <<<"$vars" >/dev/null; then
    value="$(jq -r --arg n "$name" '.[$n]' <<<"$vars")" from_var+=("$name")
  else
    value="$default" from_default+=("$name")
  fi
  if [[ "$value" == *$'\n'* ]]; then echo "✗ $name contains a newline: not supported in a .env file" >&2; exit 1; fi
  printf '%s=%s\n' "$name" "$value" >>"$tmp"
done < <(grep -E '^[A-Z_][A-Z0-9_]*=' "$EXAMPLE")

mv "$tmp" "$OUT"
trap - EXIT
echo "render-env: ${#from_secret[@]} from secrets, ${#from_var[@]} from variables, ${#from_default[@]} defaults → $OUT"
echo "render-env: secrets: ${from_secret[*]:-none}"
echo "render-env: variables: ${from_var[*]:-none}"
