#!/usr/bin/env bash
# Push a local production env file (default infra/.env.prod, git-ignored) to the GitHub environment used by the deploy
# workflow: sensitive names become secrets, the others variables (docs/github-secrets-config.md).
#   make github-env                      # push what is new or changed
#   DRY_RUN=1 make github-env            # show what would be pushed, change nothing
#   FORCE=1 make github-env              # resend every secret even if unchanged
#   ENV_FILE=path GH_ENV=production make github-env
# Idempotent: a variable is compared with GitHub (value read back) and skipped when equal, updated when different.
# A secret cannot be read back, so its sha256 is kept in .data/github-env-hashes (mode 600, git-ignored): unchanged →
# skipped, changed or new → sent. Empty values are skipped (the workflow falls back to the .env.example default).
# Never deletes anything on GitHub. Values are never printed. Needs gh 2.31+ (variables) and `gh auth login` with repo admin rights.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/infra/.env.prod}"
GH_ENV="${GH_ENV:-production}"
DRY_RUN="${DRY_RUN:-0}"
FORCE="${FORCE:-0}"
EXAMPLE="$ROOT/infra/.env.example"
STATE_DIR="$ROOT/.data"
STATE_FILE="$STATE_DIR/github-env-hashes-$GH_ENV"
# Names stored as secrets: keys, passwords, tokens, the Google client id, and every DEPLOY_* access value.
SECRET_RE='(SECRET|PASSWORD|TOKEN|ACCESS_KEY|API_KEY)|^AUTH_GOOGLE_ID$|^DEPLOY_'

command -v gh >/dev/null || { echo "✗ gh (GitHub CLI) is not installed"; exit 1; }
gh variable --help >/dev/null 2>&1 || { echo "✗ gh is too old (no 'gh variable'): update it, 2.31+"; exit 1; }
[[ -f "$ENV_FILE" ]] || { echo "✗ $ENV_FILE not found"; exit 1; }
[[ "$DRY_RUN" == "1" ]] || gh auth status >/dev/null 2>&1 || { echo "✗ not logged in: run gh auth login"; exit 1; }

# Names the workflow understands: every variable of .env.example plus DEPLOY_*.
declare -A known=()
while IFS= read -r n; do known[$n]=1; done < <(grep -oE '^[A-Z_][A-Z0-9_]*=' "$EXAMPLE" | tr -d '=')

# Parse the file (never sourced): NAME=value, optional quotes, trailing " # comment" removed.
declare -A vals=()
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
  [[ "$line" =~ ^[[:space:]]*(export[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
  key="${BASH_REMATCH[2]}" value="${BASH_REMATCH[3]}"
  value="${value%$'\r'}"
  if [[ "$value" =~ ^\"(.*)\"[[:space:]]*(#.*)?$ || "$value" =~ ^\'(.*)\'[[:space:]]*(#.*)?$ ]]; then
    value="${BASH_REMATCH[1]}"
  else
    value="${value%%[[:space:]]#*}"
    value="${value%"${value##*[![:space:]]}"}"
  fi
  vals[$key]="$value"
done <"$ENV_FILE"

declare -A gh_vars=() gh_secrets=() hashes=()
if [[ "$DRY_RUN" != "1" ]]; then
  # Create the environment when missing (idempotent), then read what is already there.
  gh api -X PUT "repos/{owner}/{repo}/environments/$GH_ENV" >/dev/null
  while IFS=$'\t' read -r n v; do [[ -n "$n" ]] && gh_vars[$n]="$v"; done < <(
    gh variable list --env "$GH_ENV" --json name,value --jq '.[] | [.name, .value] | @tsv')
  while IFS= read -r n; do [[ -n "$n" ]] && gh_secrets[$n]=1; done < <(
    gh secret list --env "$GH_ENV" --json name --jq '.[].name')
fi
if [[ -f "$STATE_FILE" ]]; then
  while read -r n h; do hashes[$n]="$h"; done <"$STATE_FILE"
fi

sha() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }
created=0 updated=0 unchanged=0 skipped=0
declare -A new_hashes=()

for name in $(printf '%s\n' "${!vals[@]}" | sort); do
  value="${vals[$name]}"
  if [[ -z "${known[$name]:-}" && "$name" != DEPLOY_* ]]; then
    echo "? $name: not in infra/.env.example (typo?), skipped"; skipped=$((skipped + 1)); continue
  fi
  if [[ -z "$value" ]]; then echo "- $name: empty, skipped (default applies)"; skipped=$((skipped + 1)); continue; fi
  if [[ "$value" == *$'\n'* ]]; then echo "✗ $name: multi-line value, skipped"; skipped=$((skipped + 1)); continue; fi

  if [[ "$name" =~ $SECRET_RE ]]; then
    h="$(sha "$name=$value")"
    if [[ "$FORCE" != "1" && "${hashes[$name]:-}" == "$h" && -n "${gh_secrets[$name]:-}" ]] ||
       [[ "$DRY_RUN" == "1" && "$FORCE" != "1" && "${hashes[$name]:-}" == "$h" ]]; then
      echo "= secret   $name: unchanged"; unchanged=$((unchanged + 1)); new_hashes[$name]="$h"; continue
    fi
    verb=created; [[ -n "${gh_secrets[$name]:-}" || -n "${hashes[$name]:-}" ]] && verb=updated
    echo "+ secret   $name: $verb"
    if [[ "$DRY_RUN" != "1" ]]; then printf '%s' "$value" | gh secret set "$name" --env "$GH_ENV" >/dev/null; new_hashes[$name]="$h"; fi
    [[ "$verb" == created ]] && created=$((created + 1)) || updated=$((updated + 1))
  else
    if [[ -n "${gh_vars[$name]+x}" && "${gh_vars[$name]}" == "$value" ]]; then
      echo "= variable $name: unchanged"; unchanged=$((unchanged + 1)); continue
    fi
    if [[ -n "${gh_vars[$name]+x}" ]]; then
      echo "+ variable $name: updated"; updated=$((updated + 1))
      [[ "$DRY_RUN" == "1" ]] || gh variable set "$name" --env "$GH_ENV" --body "$value" >/dev/null
    else
      echo "+ variable $name: created"; created=$((created + 1))
      [[ "$DRY_RUN" == "1" ]] || gh variable set "$name" --env "$GH_ENV" --body "$value" >/dev/null
    fi
  fi
done

if [[ "$DRY_RUN" != "1" ]]; then
  # Keep the hashes of secrets this run did not touch (names absent from the file), add the new ones.
  for n in "${!hashes[@]}"; do [[ -n "${new_hashes[$n]:-}" ]] || new_hashes[$n]="${hashes[$n]}"; done
  mkdir -p "$STATE_DIR"; umask 077
  for n in "${!new_hashes[@]}"; do echo "$n ${new_hashes[$n]}"; done | sort >"$STATE_FILE"
fi
echo "github-env ($GH_ENV)$([[ "$DRY_RUN" == 1 ]] && echo ' DRY RUN'): $created created, $updated updated, $unchanged unchanged, $skipped skipped"
