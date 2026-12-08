#!/usr/bin/env bash

BUILD_ROW='%-18s %4s %6s %7s %7s %9s %-8s %4s %10s'
PHASE_TIMEOUT=${PHASE_TIMEOUT:-1200}

run_phase() {
  local label=$1 dir=$2 logs samples sampler started seconds status=0
  shift 2
  logs=$(dirname "$dir")
  samples=$logs/$label.samples

  local usage_before watermark_before ooms_before hits_before
  usage_before=$(cg_usage)
  watermark_before=$(cg_watermark)
  ooms_before=$(cg_oom_kills)
  hits_before=$(cg_limit_hits)

  printf '0 0\n' >"$samples"
  cg_sample_peaks "$samples" &
  sampler=$!
  started=$(date +%s)
  (cd "$dir" && timeout "$PHASE_TIMEOUT" "$@") >"$logs/$label.log" 2>&1 || status=$?
  seconds=$(($(date +%s) - started))
  kill "$sampler" 2>/dev/null || true
  wait "$sampler" 2>/dev/null || true

  local peak_usage=0 peak_anon=0 source=sampled watermark_after
  read -r peak_usage peak_anon <"$samples" || true
  watermark_after=$(cg_watermark)
  if ((watermark_after > watermark_before)); then
    peak_usage=$watermark_after
    source=exact
  fi

  table_row "$BUILD_ROW" "$label" "$status" "${seconds}s" \
    "$(mib "$usage_before")" "$(mib "$peak_usage")" "$(mib "$peak_anon")" "$source" \
    "$(($(cg_oom_kills) - ooms_before))" "$(($(cg_limit_hits) - hits_before))"
  return "$status"
}

measure_build() {
  local name=$1 fixtures=$2 builds=$3 dir
  [[ $name =~ ^[a-z0-9-]+$ ]] || return 1
  dir=${builds:?}/$name
  rm -rf "${builds:?}/${name:?}"
  mkdir -p "$builds"
  cp -r "$fixtures/$name" "$dir"

  run_phase "$name.ci" "$dir" npm ci --cache "$dir/.npm-cache" --no-audit --no-fund || return 0
  run_phase "$name.build" "$dir" npm run build || true
}

measure_builds() {
  local work=$1 fixtures=$2 name
  section "Build memory (MiB, whole container)"
  if [[ $CG_VERSION == none ]]; then
    say "no memory cgroup found, skipping"
    return 0
  fi
  table_row "$BUILD_ROW" "phase" "exit" "time" "start" "peak" "anon-peak" "peak-src" "ooms" "limit-hits"
  for name in hello-node vite-app next-app; do
    measure_build "$name" "$fixtures" "$work/builds"
  done
  say ""
  say "start: container usage when the phase began (mostly page cache left by earlier phases)."
  say "peak: container usage high-water mark, page cache included."
  say "anon-peak: unreclaimable part, max of 100 ms polls."
  say "peak-src exact: the cgroup lifetime watermark moved during the phase. sampled: max of 100 ms polls."
  say "limit-hits: times an allocation hit the memory limit and forced reclaim."
}
