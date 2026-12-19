# Sourced by the git hooks: make sure a Node >= 24 is on PATH (type stripping).
node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }
if [ "$(node_major)" -lt 24 ] && [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
  # shellcheck disable=SC1091  # external file, not part of this repo
  . "${NVM_DIR:-$HOME/.nvm}/nvm.sh" >/dev/null 2>&1
  nvm use --silent >/dev/null 2>&1 || true
fi
if [ "$(node_major)" -lt 24 ]; then
  echo "hook: Node >= 24 required (see .nvmrc); refusing" >&2
  exit 2
fi
command -v gitleaks >/dev/null || { echo "hook: gitleaks not installed; refusing" >&2; exit 2; }
