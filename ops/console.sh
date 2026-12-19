#!/usr/bin/env bash
# Serial console to the SRX or EX.
#   ops/console.sh srx|ex
# SRX: Silicon Labs CP210x driver (brew install --cask silicon-labs-vcp-driver).
# EX2300-C-12P: its mini-USB port enumerates but does not pass console traffic;
# use the RJ-45 CON port with a Prolific cable (brew install --cask prolific-pl2303).
set -euo pipefail
# shellcheck source=ops/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
case "${1:-}" in
  srx) exec screen "$LAB_SRX_TTY" "$LAB_SRX_BAUD" ;;
  ex)  exec screen "$LAB_EX_TTY" "$LAB_EX_BAUD" ;;
  *) echo "usage: ops/console.sh srx|ex" >&2; exit 2 ;;
esac
