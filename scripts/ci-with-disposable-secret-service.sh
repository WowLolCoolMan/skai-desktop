#!/usr/bin/env bash
set -euo pipefail

if (($# == 0)); then
  echo "Usage: ci-with-disposable-secret-service.sh command [args…]" >&2
  exit 2
fi

if [[ -z "${DISPLAY:-}" ]]; then
  echo "A disposable X display is required. Run with xvfb-run -a." >&2
  exit 2
fi

missing=0
for tool in dbus-run-session gnome-keyring-daemon secret-tool; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing '$tool' for the disposable Secret Service fixture (install dbus-daemon, gnome-keyring, and libsecret-tools)." >&2
    missing=1
  fi
done
if ((missing)); then exit 2; fi

dbus-run-session -- bash -euo pipefail -c '
  scratch="$(mktemp -d)"
  cleanup() {
    status=$?
    trap - EXIT
    if [[ -n "${probe:-}" ]]; then secret-tool clear application skaidesktop-ci-fixture account "$probe" >/dev/null 2>&1 || true; fi
    rm -rf "$scratch"
    if [[ ! -e "$scratch" ]]; then
      echo "Disposable Secret Service fixture cleaned up."
    else
      echo "Disposable Secret Service fixture cleanup failed: $scratch" >&2
      status=1
    fi
    exit "$status"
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
