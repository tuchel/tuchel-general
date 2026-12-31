#!/usr/bin/env bash
# Builds every published project, several at a time, and prints each log when its build ends.
# Names pick some of them: build-sites.sh spcx bernried. SKIP_REITWEG=true leaves Reitweg 25 out (its built copy is cached).
set -euo pipefail
cd "$(dirname "$0")/../.."

app() { cd "$1"; npm ci --prefer-offline --no-audit --no-fund; npm run build; }

build() {
  case "$1" in
    tax) app projects/2026-07-metro-budget-tax/web ;;
    star-mind) app projects/2026-07-star-mind/game ;;
    whale) app projects/2026-07-san-juan-whale-map/web ;;
    storytime) app projects/2026-08-apl-storytime/web ;;
    gyms) app projects/2026-08-austin-luxury-gyms/web ;;
    drone) app projects/2026-09-drone-guide/web ;;
    daycare-search) app daycare-search ;;
    bernried) app projects/2026-12-bernried-wildlife/web ;;
    munich) app projects/2026-12-munich-map/web ;;
    spcx)
      # The portal imports the shared chart kit, whose types come from its own devDependencies.
      (cd shared/charts && npm ci --prefer-offline --no-audit --no-fund)
      app projects/2026-10-spcx-portal/web ;;
    constellation-zero)
      cd projects/2026-11-constellation-zero
      npm ci --prefer-offline --no-audit --no-fund
      npm test
      npm run build ;;
    reitweg-25)
      cd projects/2026-09-reitweg-25
      npm run install:ci
      mkdir -p tmp
      npx tsc --noEmit & types=$!
      node scripts/check-house-sun.mjs
      npm run build:pages
      wait "$types" ;;
    *) echo "No such site: $1" >&2; exit 2 ;;
  esac
}

if [ "${1:-}" = --one ]; then
  build "$2"
  exit
fi

# The slowest build comes first, so that the short ones fill in around it.
sites=(reitweg-25 bernried spcx constellation-zero tax whale drone star-mind storytime gyms daycare-search munich)
if [ "${SKIP_REITWEG:-}" = true ]; then sites=("${sites[@]:1}"); fi
if [ $# -gt 0 ]; then sites=("$@"); fi

export LOGS="$(mktemp -d)" SELF="$PWD/.github/scripts/build-sites.sh"
printf '%s\n' "${sites[@]}" | xargs -P 4 -I{} bash -c '
  from=$SECONDS; code=0
  bash "$SELF" --one "$1" > "$LOGS/$1" 2>&1 || code=$?
  { echo "::group::$([ $code = 0 ] && echo built || echo FAILED) $1 in $((SECONDS-from)) s"; cat "$LOGS/$1"; echo "::endgroup::"; } > "$LOGS/$1.out"
  cat "$LOGS/$1.out"
  if [ $code != 0 ]; then echo "::error::$1 failed to build"; exit 1; fi
' _ {}
