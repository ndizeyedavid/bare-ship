#!/usr/bin/env bash
set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
LIB=$HERE/baseline/lib
FIXTURES=$HERE/baseline/fixtures
WORK=${BARE_SHIP_HOME:-$HOME/.bare_ship}/baseline
NODE_VERSION=${NODE_VERSION:-v24.23.0}
export NPM_CONFIG_UPDATE_NOTIFIER=false

FETCH_NODE=0
SKIP_BUILDS=0
KEEP=0

usage() {
  cat <<USAGE
usage: baseline.sh [--fetch-node] [--skip-builds] [--keep]
  --fetch-node   download Node $NODE_VERSION into $WORK/node if node is missing
  --skip-builds  only measure idle memory
  --keep         keep build directories and the temporary pm2 install
USAGE
}

for arg in "$@"; do
  case $arg in
    --fetch-node) FETCH_NODE=1 ;;
    --skip-builds) SKIP_BUILDS=1 ;;
    --keep) KEEP=1 ;;
    -h | --help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done

source "$LIB/report.sh"
source "$LIB/cgroup.sh"
source "$LIB/node.sh"
source "$LIB/rss.sh"
source "$LIB/build.sh"

cleanup() {
  jobs -p | xargs -r kill 2>/dev/null || true
  [[ $KEEP == 1 ]] || rm -rf "${WORK:?}/builds" "${WORK:?}/pm2"
}

report_host() {
  section "Host"
  kv "date" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  kv "kernel" "$(uname -r)"
  kv "os" "$(. /etc/os-release && printf '%s' "$PRETTY_NAME")"
  kv "pid 1" "$(tr '\0' ' ' </proc/1/cmdline)"
  kv "cpus" "$(nproc)"
  kv "node" "$(node -v) ($(command -v node))"
  kv "npm" "$(npm -v)"
  kv "cgroup" "$CG_VERSION ${CG_DIR:-}"
  [[ $CG_VERSION == none ]] && return 0
  kv "memory limit" "$(cg_limit)"
  kv "memory usage now" "$(mib "$(cg_usage)") MiB"
  kv "lifetime watermark" "$(mib "$(cg_watermark)") MiB"
  kv "swap accounted" "$(cg_swap_accounted)"
  kv "oom kills so far" "$(cg_oom_kills)"
}

main() {
  mkdir -p "$WORK"
  report_open "$WORK/results-$(date -u +%Y%m%dT%H%M%SZ).txt"
  trap cleanup EXIT

  cg_detect || true
  node_ensure "$NODE_VERSION" "$WORK/node" "$FETCH_NODE"

  say "# bare-ship baseline"
  report_host
  measure_idle_rss "$WORK" "$FIXTURES"
  [[ $SKIP_BUILDS == 1 ]] || measure_builds "$WORK" "$FIXTURES"

  say ""
  say "results saved to $REPORT_FILE"
}

main
