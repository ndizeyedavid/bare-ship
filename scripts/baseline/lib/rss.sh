#!/usr/bin/env bash

RSS_ROW='%-26s %6s %12s %8s'

proc_rss_kb() {
  awk '$1 == "VmRSS:" { print $2 }' "/proc/$1/status" 2>/dev/null || true
}

proc_pss_kb() {
  awk '$1 == "Pss:" { print $2 }' "/proc/$1/smaps_rollup" 2>/dev/null || true
}

rss_row_for_pids() {
  local label=$1 pid rss pss count=0 total_rss=0 total_pss=0
  shift
  for pid in "$@"; do
    rss=$(proc_rss_kb "$pid")
    [[ -n $rss ]] || continue
    pss=$(proc_pss_kb "$pid")
    count=$((count + 1))
    total_rss=$((total_rss + rss))
    total_pss=$((total_pss + ${pss:-$rss}))
  done
  if ((count == 0)); then
    table_row "$RSS_ROW" "$label" 0 "not running" "-"
  else
    table_row "$RSS_ROW" "$label" "$count" "$(kb_to_mib "$total_rss")" "$(kb_to_mib "$total_pss")"
  fi
}

stop_pid() {
  kill "$1" 2>/dev/null || true
  wait "$1" 2>/dev/null || true
}

measure_node_idle() {
  local pid
  node -e 'setInterval(() => {}, 1 << 30)' &
  pid=$!
  sleep 3
  rss_row_for_pids "node idle" "$pid"
  stop_pid "$pid"
}

measure_node_http() {
  local fixture=$1 pid
  PORT=39123 node "$fixture/server.js" &
  pid=$!
  sleep 3
  rss_row_for_pids "node hello http server" "$pid"
  stop_pid "$pid"
}

measure_nginx() {
  local pids
  mapfile -t pids < <(pgrep -x nginx || true)
  rss_row_for_pids "nginx (master + workers)" "${pids[@]}"
}

measure_pm2() {
  local dir=$1 fixture=$2 pm2 daemon app
  export PM2_HOME=$dir/home
  mkdir -p "$dir/install"
  if ! npm install --prefix "$dir/install" --no-audit --no-fund --loglevel=error pm2 >/dev/null 2>&1; then
    table_row "$RSS_ROW" "pm2 daemon idle" 0 "install failed" "-"
    return 0
  fi
  pm2=$dir/install/node_modules/.bin/pm2

  "$pm2" ping >/dev/null 2>&1 || true
  sleep 5
  daemon=$(cat "$PM2_HOME/pm2.pid" 2>/dev/null || true)
  rss_row_for_pids "pm2 daemon idle" $daemon

  PORT=39124 "$pm2" start "$fixture/server.js" --name baseline-hello >/dev/null 2>&1 || true
  sleep 5
  app=$(cat "$PM2_HOME"/pids/baseline-hello-*.pid 2>/dev/null || true)
  rss_row_for_pids "pm2 daemon with 1 app" $daemon
  rss_row_for_pids "app under pm2" $app

  "$pm2" kill >/dev/null 2>&1 || true
  unset PM2_HOME
}

measure_idle_rss() {
  local work=$1 fixtures=$2
  section "Idle memory (MiB)"
  table_row "$RSS_ROW" "process" "procs" "rss" "pss"
  measure_node_idle
  measure_node_http "$fixtures/hello-node"
  measure_nginx
  measure_pm2 "$work/pm2" "$fixtures/hello-node"
}
