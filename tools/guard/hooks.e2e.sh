#!/usr/bin/env bash
# End-to-end test of the git hooks: plants fake leaks in a throwaway clone and
# checks that commits/pushes are blocked. Uses a temporary site dir with a fake
# denylist; never touches the real one. Fake values are assembled at runtime so
# this file passes the guard itself.
#
#   tools/guard/hooks.e2e.sh
set -uo pipefail
ROOT=$(git -C "$(dirname "$0")" rev-parse --show-toplevel)
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
fails=0

git clone -q "$ROOT" "$T/repo"
git init -q --bare "$T/remote.git"
mkdir "$T/site"
cd "$T/repo" || exit 1
ln -s "$ROOT/node_modules" node_modules
git remote set-url origin "$T/remote.git"
git config user.name e2e
git config user.email e2e@example.com

secret=$(printf 'Fake%sSecret%s' Test 42)
hash=$(printf %s "$secret" | shasum -a 256 | cut -d' ' -f1)
cat > "$T/site/denylist.yaml" <<EOF
patterns:
  - { id: fake-domain, regex: 'zzlab\.zz' }
secret_hashes:
  - { id: fake-pw, sha256: $hash }
EOF
node tools/setup.ts "$T/site" >/dev/null

expect_commit() { # expect_commit blocked|allowed <label> <content>
  printf '%s\n' "$3" > probe.txt
  git add probe.txt
  if git commit -qm probe >/dev/null 2>"$T/err"; then got=allowed; git reset -q --soft HEAD~1; else got=blocked; fi
  git reset -q probe.txt
  if [ "$got" = "$1" ]; then echo "ok    commit $1: $2"; else echo "FAIL  commit expected $1, got $got: $2"; fails=$((fails+1)); fi
}

expect_commit blocked "private IPv4"                       "host $(printf '10.%s.3.4' 2)"
expect_commit blocked "private-TLD hostname"               "ssh $(printf '%s.%s.%s' pve home lan)"
expect_commit blocked "denylist pattern despite guard:allow" "pve.zzlab.zz # guard:allow"
expect_commit blocked "hashed secret"                      "password: $secret"
expect_commit blocked "gitleaks: GitHub token pattern"     "token = \"$(printf 'gh%s_' p)A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8\""
expect_commit allowed "inline allow on a synthetic finding" "doc $(printf '10.%s.0.0' 9)/8 # guard:allow example"
expect_commit allowed "clean text"                         "nothing to see"

expect_file() { # expect_file blocked|allowed <path>
  mkdir -p "$(dirname "$2")"; echo "x: 1" > "$2"; git add "$2"
  if git commit -qm probe >/dev/null 2>"$T/err"; then got=allowed; git reset -q --soft HEAD~1; else got=blocked; fi
  git reset -q "$2"; rm -f "$2"
  if [ "$got" = "$1" ]; then echo "ok    file $1: $2"; else echo "FAIL  file expected $1, got $got: $2"; fails=$((fails+1)); fi
}
expect_file blocked "provisioning/x/Pulumi.dev.yaml"
expect_file allowed "provisioning/x/Pulumi.yaml"
expect_file blocked "ai-platform/.env"
expect_file allowed "ai-platform/.env.example"
expect_file blocked "site.yaml"

mv "$T/site/denylist.yaml" "$T/site/d.bak"
expect_commit blocked "missing denylist (fail closed)"     "nothing to see"
mv "$T/site/d.bak" "$T/site/denylist.yaml"

# Push: a leak only in a commit message (committed with --no-verify) must be stopped.
git commit -q --no-verify --allow-empty -m "message leaks $(printf '192.168.%s.5' 9)"
if git push -q origin main 2>"$T/err"; then echo "FAIL  push allowed a leak in a commit message"; fails=$((fails+1));
else echo "ok    push blocked: leak in a commit message"; fi
git reset -q --hard HEAD~1
if git push -q origin main 2>"$T/err"; then echo "ok    push allowed: clean history";
else echo "FAIL  clean push blocked"; cat "$T/err"; fails=$((fails+1)); fi

# Push: a leak already on ANOTHER remote is not "already published" for this one.
git init -q --bare "$T/other.git"
git remote add other "$T/other.git"
git commit -q --no-verify --allow-empty -m "message leaks $(printf '192.168.%s.6' 9)"
git push -q --no-verify other main 2>/dev/null
if git push -q origin main 2>"$T/err"; then echo "FAIL  push allowed a leak known only from another remote"; fails=$((fails+1));
else echo "ok    push blocked: leak known only from another remote"; fi
git reset -q --hard HEAD~1
git push -q --no-verify --force other main 2>/dev/null

# History: the same content under a second, forbidden path must be caught,
# even though the content (one blob) was first seen under a harmless path.
git checkout -q -b alias
echo "x: 1" > harmless.yaml
git add harmless.yaml && git commit -q --no-verify -m "harmless"
cp harmless.yaml site.yaml
git add site.yaml && git commit -q --no-verify -m "same blob, forbidden path"
if node tools/guard/cli.ts --history >/dev/null 2>"$T/err"; then echo "FAIL  history missed a forbidden path sharing a blob"; fails=$((fails+1));
elif grep -q 'site.yaml' "$T/err"; then echo "ok    history: forbidden path found for a shared blob";
else echo "FAIL  history failed for another reason"; cat "$T/err"; fails=$((fails+1)); fi
git checkout -q main && git branch -q -D alias

if [ "$fails" -ne 0 ]; then echo "e2e: $fails failure(s)"; exit 1; fi
echo "e2e: all passed"
