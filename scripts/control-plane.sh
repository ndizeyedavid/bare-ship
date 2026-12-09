#!/usr/bin/env bash
set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SELF=$HERE/$(basename "${BASH_SOURCE[0]}")
SERVER=$HERE/../apps/server
STATE=${BARE_SHIP_HOME:-$HOME/.bare_ship}
ENV_FILE=$STATE/control-plane.env
LOG=$STATE/control-plane.log
WATCHDOG_PID=$STATE/watchdog.pid
RESTART_DELAY=2
HOOK_MARK="# bare-ship: start the control plane on login"

usage() {
  cat <<USAGE
usage: control-plane.sh <start|stop|restart|status|install-login-hook>
  start               start the control plane under a watchdog that restarts it if it dies
  stop                stop the watchdog and the control plane (apps keep running)
  install-login-hook  add a line to ~/.bashrc that runs "start" on every login
Settings (BARE_SHIP_DOMAIN, BARE_SHIP_WEBHOOK_SECRET, ...) are read from $ENV_FILE
USAGE
}

use_bundled_node() {
  local bundled=$STATE/baseline/node/bin
  [[ -x $bundled/node ]] && PATH=$bundled:$PATH
  export PATH
}

watchdog_pid() {
  local pid
  pid=$(cat "$WATCHDOG_PID" 2>/dev/null || true)
  [[ $pid =~ ^[0-9]+$ ]] || return 1
  grep -qa "control-plane.sh" "/proc/$pid/cmdline" 2>/dev/null || return 1
  printf '%s' "$pid"
}

# a very small init system that knows exactly one service
watch() {
  local child=0
  trap '[[ $child -gt 0 ]] && kill -TERM "$child" 2>/dev/null; exit 0' TERM INT
  echo $$ >"$WATCHDOG_PID"
  cd "$SERVER"
  while :; do
    node dist/main.js >>"$LOG" 2>&1 &
    child=$!
    wait "$child" || true
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) control plane exited, restarting in ${RESTART_DELAY}s" >>"$LOG"
    sleep "$RESTART_DELAY"
  done
}

start() {
  if watchdog_pid >/dev/null; then
    echo "already running (watchdog $(watchdog_pid))"
    return 0
  fi
  [[ -r $ENV_FILE ]] || { echo "missing $ENV_FILE" >&2; return 1; }
  [[ -f $SERVER/dist/main.js ]] || { echo "missing $SERVER/dist/main.js, build the server first" >&2; return 1; }
  mkdir -p "$STATE"
  setsid nohup "$SELF" watch >/dev/null 2>&1 </dev/null &
  sleep 1
  echo "started (watchdog $(watchdog_pid || echo unknown))"
}

stop() {
  local pid
  if ! pid=$(watchdog_pid); then
    echo "not running"
    return 0
  fi
  kill -TERM "$pid"
  rm -f "${WATCHDOG_PID:?}"
  echo "stopped"
}

status() {
  if watchdog_pid >/dev/null; then
    echo "running (watchdog $(watchdog_pid))"
  else
    echo "not running"
    return 1
  fi
}

install_login_hook() {
  local rc=$HOME/.bashrc
  if grep -qF "$HOOK_MARK" "$rc" 2>/dev/null; then
    echo "login hook already in $rc"
    return 0
  fi
  printf '\n%s\n[ -x "%s" ] && "%s" start >/dev/null 2>&1\n' "$HOOK_MARK" "$SELF" "$SELF" >>"$rc"
  echo "login hook added to $rc"
}

use_bundled_node
if [[ -r $ENV_FILE ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

case ${1:-} in
  start) start ;;
  stop) stop ;;
  restart) stop; sleep 1; start ;;
  status) status ;;
  watch) watch ;;
  install-login-hook) install_login_hook ;;
  *) usage >&2; exit 2 ;;
esac
