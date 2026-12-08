#!/usr/bin/env bash

NODE_DIST=https://nodejs.org/dist

node_arch() {
  case $(uname -m) in
    x86_64) printf 'x64' ;;
    aarch64) printf 'arm64' ;;
    *) return 1 ;;
  esac
}

node_fetch() {
  local version=$1 dest=$2 arch tarball
  [[ $version =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "bad node version: $version" >&2; return 1; }
  arch=$(node_arch) || { echo "unsupported arch: $(uname -m)" >&2; return 1; }
  tarball=node-$version-linux-$arch.tar.xz

  mkdir -p "$dest"
  curl -fsSL -o "$dest/$tarball" "$NODE_DIST/$version/$tarball"
  curl -fsSL -o "$dest/SHASUMS256.txt" "$NODE_DIST/$version/SHASUMS256.txt"
  (cd "$dest" && grep " $tarball\$" SHASUMS256.txt | sha256sum -c - >/dev/null)
  tar -xJf "$dest/$tarball" -C "$dest" --strip-components=1
  rm -f "${dest:?}/${tarball:?}" "${dest:?}/SHASUMS256.txt"
}

node_ensure() {
  local version=$1 dest=$2 allow_fetch=$3
  if [[ -x $dest/bin/node ]]; then
    PATH=$dest/bin:$PATH
  elif ! command -v node >/dev/null; then
    if [[ $allow_fetch != 1 ]]; then
      echo "node not found. Install it, or rerun with --fetch-node to download $version into $dest" >&2
      return 1
    fi
    node_fetch "$version" "$dest"
    PATH=$dest/bin:$PATH
  fi
  export PATH
  command -v npm >/dev/null || { echo "npm not found next to node" >&2; return 1; }
}
