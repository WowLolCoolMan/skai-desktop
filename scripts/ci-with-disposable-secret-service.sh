#!/usr/bin/env bash
set -euo pipefail

if (($# == 0)); then
  echo "Usage: ci-with-disposable-secret-service.sh command [args…]" >&2
  exit 2
fi

command=($(command -v dbus-run-session))
if [[ -z "${command[0]}" ]]; then
  echo "dbus-run-session is required for the disposable Secret Service fixture." >&2
  exit 2
fi

dbus-run-session -- bash -euo pipefail -c '
  scratch="$(mktemp -d)"
  cleanup() {
    if [[ -n "${probe:-}" ]]; then secret-tool clear application skaidesktop-ci-fixture account "$probe" >/dev/null 2>&1 || true; fi
    rm -rf "$scratch"
  }
  trap cleanup EXIT
  export HOME="$scratch/home"
  export XDG_CONFIG_HOME="$HOME/.config"
  export XDG_DATA_HOME="$HOME/.local/share"
  export XDG_RUNTIME_DIR="$scratch/runtime"
  mkdir -p "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_RUNTIME_DIR"
  chmod 700 "$XDG_RUNTIME_DIR"
  eval "$(printf "\n" | gnome-keyring-daemon --unlock --components=secrets)"
  probe="skai-ci-$(cat /proc/sys/kernel/random/uuid)"
  printf "disposable fixture probe\n" | secret-tool store --label="Skai CI disposable fixture" application skaidesktop-ci-fixture account "$probe"
  test "$(secret-tool lookup application skaidesktop-ci-fixture account "$probe")" = "disposable fixture probe"
  secret-tool clear application skaidesktop-ci-fixture account "$probe"
  if secret-tool lookup application skaidesktop account github-user-token >/dev/null 2>"$scratch/lookup.err"; then
    echo "Unexpected GitHub credential in the disposable keyring." >&2
    exit 1
  else
    status=$?
    if [[ "$status" -ne 1 || -s "$scratch/lookup.err" ]]; then cat "$scratch/lookup.err" >&2; echo "The disposable Secret Service lookup failed rather than returning empty." >&2; exit 1; fi
  fi
  "$@"
' bash "$@"
