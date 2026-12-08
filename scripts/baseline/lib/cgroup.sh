#!/usr/bin/env bash

CG_VERSION=none
CG_DIR=
CG_USAGE_FILE=
CG_WATERMARK_FILE=
CG_LIMIT_FILE=
CG_ANON_KEY=

cg_pick_dir() {
  local mount=$1 rel=$2 probe=$3
  if [[ -n $rel && -r $mount$rel/$probe ]]; then
    printf '%s' "$mount$rel"
  elif [[ -r $mount/$probe ]]; then
    printf '%s' "$mount"
  fi
}

cg_detect() {
  local rel
  rel=$(awk -F: '$1 == "0" { print $3 }' /proc/self/cgroup)
  CG_DIR=$(cg_pick_dir /sys/fs/cgroup "$rel" memory.current)
  if [[ -n $CG_DIR ]]; then
    CG_VERSION=v2
    CG_USAGE_FILE=$CG_DIR/memory.current
    CG_WATERMARK_FILE=$CG_DIR/memory.peak
    CG_LIMIT_FILE=$CG_DIR/memory.max
    CG_ANON_KEY=anon
    return 0
  fi

  rel=$(awk -F: '$2 ~ /(^|,)memory(,|$)/ { print $3 }' /proc/self/cgroup)
  CG_DIR=$(cg_pick_dir /sys/fs/cgroup/memory "$rel" memory.usage_in_bytes)
  if [[ -n $CG_DIR ]]; then
    CG_VERSION=v1
    CG_USAGE_FILE=$CG_DIR/memory.usage_in_bytes
    CG_WATERMARK_FILE=$CG_DIR/memory.max_usage_in_bytes
    CG_LIMIT_FILE=$CG_DIR/memory.limit_in_bytes
    CG_ANON_KEY=total_rss
    return 0
  fi
  return 1
}

cg_read() {
  local value=0
  [[ -r $1 ]] && read -r value <"$1"
  [[ $value =~ ^[0-9]+$ ]] || value=0
  printf '%s' "$value"
}

cg_usage() { cg_read "$CG_USAGE_FILE"; }
cg_watermark() { cg_read "$CG_WATERMARK_FILE"; }

cg_limit() {
  local raw
  read -r raw <"$CG_LIMIT_FILE"
  printf '%s' "$raw"
}

cg_stat() {
  local want=$1 key value
  while read -r key value; do
    if [[ $key == "$want" ]]; then
      printf '%s' "$value"
      return 0
    fi
  done <"$CG_DIR/memory.stat"
  printf '0'
}

cg_anon() { cg_stat "$CG_ANON_KEY"; }

cg_oom_kills() {
  local file=$CG_DIR/memory.events
  [[ $CG_VERSION == v1 ]] && file=$CG_DIR/memory.oom_control
  awk '$1 == "oom_kill" { n = $2 } END { print n + 0 }' "$file" 2>/dev/null || printf '0'
}

cg_limit_hits() {
  if [[ $CG_VERSION == v1 ]]; then
    cg_read "$CG_DIR/memory.failcnt"
  else
    awk '$1 == "max" { n = $2 } END { print n + 0 }' "$CG_DIR/memory.events" 2>/dev/null || printf '0'
  fi
}

cg_swap_accounted() {
  if [[ -e $CG_DIR/memory.swap.max || -e $CG_DIR/memory.memsw.limit_in_bytes ]]; then
    printf 'yes'
  else
    printf 'no'
  fi
}

# stares at two numbers ten times a second so you don't have to
cg_sample_peaks() {
  local out=$1 usage anon peak_usage=0 peak_anon=0
  while :; do
    usage=$(cg_usage)
    anon=$(cg_anon)
    ((usage > peak_usage)) && peak_usage=$usage
    ((anon > peak_anon)) && peak_anon=$anon
    printf '%s %s\n' "$peak_usage" "$peak_anon" >"$out.tmp"
    mv -f "$out.tmp" "$out"
    sleep 0.1
  done
}
