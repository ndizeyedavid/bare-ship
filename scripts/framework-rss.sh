#!/usr/bin/env bash
set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
LIB=$HERE/baseline/lib
FIXTURES=$HERE/baseline/fixtures
WORK=${BARE_SHIP_HOME:-$HOME/.bare_ship}/baseline
NODE_VERSION=${NODE_VERSION:-v24.23.0}
PORT=39130
ROW='%-22s %10s %8s %8s %10s %9s'
export NPM_CONFIG_UPDATE_NOTIFIER=false

source "$LIB/report.sh"
source "$LIB/node.sh"
source "$LIB/rss.sh"

cleanup() {
  jobs -p | xargs -r kill 2>/dev/null || true
  rm -rf "${WORK:?}/frameworks"
}

now_ms() {
  date +%s%3N
}

wait_for_http() {
  local attempt
  for attempt in $(seq 1 200); do
    curl -fs -o /dev/null "http://127.0.0.1:$PORT/" && return 0
    sleep 0.05
  done
  return 1
}

hammer() {
  local count=$1 i
  for i in $(seq 1 "$count"); do
    curl -fs -o /dev/null "http://127.0.0.1:$PORT/" || true
  done
}

measure_framework() {
  local name=$1 dir pid started boot_ms idle_rss idle_pss
  [[ $name =~ ^[a-z0-9-]+$ ]] || return 1
  dir=$WORK/frameworks/$name
  mkdir -p "$WORK/frameworks"
  cp -r "$FIXTURES/$name" "$dir"
  (cd "$dir" && npm ci --omit=dev --no-audit --no-fund --loglevel=error >/dev/null 2>&1)

  started=$(now_ms)
  (cd "$dir" && PORT=$PORT NODE_ENV=production exec node server.js) &
  pid=$!
  if ! wait_for_http; then
    table_row "$ROW" "$name" "no answer" "-" "-" "-" "-"
    stop_pid "$pid"
    return 0
  fi
  boot_ms=$(($(now_ms) - started))

  sleep 5
  idle_rss=$(proc_rss_kb "$pid")
  idle_pss=$(proc_pss_kb "$pid")
  hammer 500
  sleep 2
  table_row "$ROW" "$name" "${boot_ms} ms" "$(kb_to_mib "$idle_rss")" "$(kb_to_mib "${idle_pss:-0}")" \
    "$(kb_to_mib "$(proc_rss_kb "$pid")")" "$(du -sm "$dir/node_modules" 2>/dev/null | cut -f1 || echo 0) MB"
  stop_pid "$pid"
}

main() {
  mkdir -p "$WORK"
  report_open "$WORK/frameworks-$(date -u +%Y%m%dT%H%M%SZ).txt"
  trap cleanup EXIT
  node_ensure "$NODE_VERSION" "$WORK/node" 0

  say "# bare-ship framework idle memory (MiB), node $(node -v)"
  table_row "$ROW" "app" "boot" "rss" "pss" "rss@500req" "deps"
  for name in hello-node fastify-app nest-fastify-app; do
    measure_framework "$name"
  done
  say ""
  say "boot: process start to first HTTP answer. rss/pss: 5 s after the first answer."
  say "rss@500req: after 500 sequential requests. deps: production node_modules on disk."
  say "results saved to $REPORT_FILE"
}

main
