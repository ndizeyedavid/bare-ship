#!/usr/bin/env bash

REPORT_FILE=

report_open() {
  REPORT_FILE=$1
  : >"$REPORT_FILE"
}

say() {
  printf '%s\n' "$*" | tee -a "$REPORT_FILE"
}

section() {
  say ""
  say "## $1"
}

kv() {
  say "$(printf '%-22s %s' "$1" "$2")"
}

mib() {
  awk -v bytes="$1" 'BEGIN { printf "%.1f", bytes / 1048576 }'
}

kb_to_mib() {
  awk -v kb="$1" 'BEGIN { printf "%.1f", kb / 1024 }'
}

table_row() {
  local format=$1
  shift
  # shellcheck disable=SC2059
  say "$(printf "$format" "$@")"
}
