#!/usr/bin/env bash
set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
LIB=$HERE/baseline/lib
FIXTURES=$HERE/baseline/fixtures
WORK=${BARE_SHIP_HOME:-$HOME/.bare_ship}/baseline
NODE_VERSION=${NODE_VERSION:-v24.23.0}
ROW='%-16s %-14s %9s %8s %8s %8s'
export NPM_CONFIG_UPDATE_NOTIFIER=false

source "$LIB/report.sh"
source "$LIB/node.sh"
source "$LIB/rss.sh"

cleanup() {
  jobs -p | xargs -r kill 2>/dev/null || true
  rm -rf "${WORK:?}/databases"
}

now_ms() {
  date +%s%3N
}

wait_for_ready() {
  local log=$1 pid=$2 attempt
  for attempt in $(seq 1 600); do
    grep -q '^ready ' "$log" 2>/dev/null && return 0
    kill -0 "$pid" 2>/dev/null || return 1
    sleep 0.05
  done
  return 1
}

measure_database() {
  local name=$1 dir pid started install_s ready_ms
  [[ $name =~ ^[a-z0-9-]+$ ]] || return 1
  dir=$WORK/databases/$name
  mkdir -p "$WORK/databases"
  cp -r "$FIXTURES/$name" "$dir"

  started=$(date +%s)
  if ! (cd "$dir" && npm ci --omit=dev --no-audit --no-fund --loglevel=error >"$dir/install.log" 2>&1); then
    table_row "$ROW" "$name" "install failed" "-" "-" "-" "-"
    tail -n 3 "$dir/install.log" | while read -r line; do say "    $line"; done
    return 0
  fi
  install_s=$(($(date +%s) - started))

  started=$(now_ms)
  (cd "$dir" && NODE_ENV=production exec node main.js >run.log 2>&1) &
  pid=$!
  if ! wait_for_ready "$dir/run.log" "$pid"; then
    table_row "$ROW" "$name" "did not start" "-" "-" "-" "-"
    tail -n 3 "$dir/run.log" | while read -r line; do say "    $line"; done
    stop_pid "$pid"
    return 0
  fi
  ready_ms=$(($(now_ms) - started))

  sleep 5
  table_row "$ROW" "$name" "ok" "${install_s} s" "${ready_ms} ms" "$(kb_to_mib "$(proc_rss_kb "$pid")")" \
    "$(du -sm "$dir/node_modules" 2>/dev/null | cut -f1 || echo 0) MB"
  stop_pid "$pid"
}

main() {
  mkdir -p "$WORK"
  report_open "$WORK/databases-$(date -u +%Y%m%dT%H%M%SZ).txt"
  trap cleanup EXIT
  node_ensure "$NODE_VERSION" "$WORK/node" 0

  say "# bare-ship sqlite options, node $(node -v)"
  table_row "$ROW" "option" "status" "install" "ready" "rss" "deps"
  for name in sqlite-node sqlite-better sqlite-drizzle sqlite-kysely; do
    measure_database "$name"
  done
  say ""
  say "each fixture creates a table, inserts 1000 rows in a transaction, runs one query, then idles."
  say "install: npm ci --omit=dev. ready: process start to query result. rss: MiB, 5 s after ready."
  say "results saved to $REPORT_FILE"
}

main
