#!/usr/bin/env bash
# Release the books app: ./tools/release.sh 2.1.0
# Run from the `develop` branch with everything committed. It sets the version everywhere, writes the changelog
# date, tags the release and moves `main` (the live code) to it. It does NOT deploy: deploying is a separate step.
set -euo pipefail
V="${1:-}"
[[ "$V" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Usage: $0 MAJOR.MINOR.PATCH (example 2.1.0)"; exit 1; }
cd "$(dirname "$0")/.."
[[ "$(git rev-parse --abbrev-ref HEAD)" == "develop" ]] || { echo "Switch to the develop branch first."; exit 1; }
[[ -z "$(git status --porcelain)" ]] || { echo "Commit or stash your changes first."; exit 1; }
git rev-parse "v$V" >/dev/null 2>&1 && { echo "Version $V already released."; exit 1; }
CUR="$(sed -n "s/.*A.VERSION = '\([0-9.]*\)'.*/\1/p" ui.js)"
[[ "$(printf '%s\n%s\n' "$CUR" "$V" | sort -V | tail -1)" == "$V" && "$CUR" != "$V" ]] || { echo "New version $V must be higher than current $CUR."; exit 1; }
grep -q '^## Unreleased' CHANGELOG.md || { echo "CHANGELOG.md has no '## Unreleased' section."; exit 1; }
BODY="$(awk '/^## Unreleased/{f=1;next} /^## /{f=0} f' CHANGELOG.md | grep -v '^\s*$' | grep -v '(nothing yet)' || true)"
[[ -n "$BODY" ]] || { echo "Nothing is written under '## Unreleased' in CHANGELOG.md. Add what changed first."; exit 1; }
sed -i '/(nothing yet)/d' CHANGELOG.md
DAY="$(TZ=Asia/Kolkata date +%Y-%m-%d)"
for f in engine.js ui.js forms.js stage4.js store.js cloud.js security.js; do node --check "$f"; done
sed -i "s/A.VERSION = '[0-9.]*'; *A.RELEASED = '[0-9-]*'/A.VERSION = '$V'; A.RELEASED = '$DAY'/" ui.js
grep -q "A.VERSION = '$V'" ui.js || { echo "Could not set version in ui.js"; exit 1; }
sed -i "s/sahara-books-[A-Za-z0-9.]*'/sahara-books-$V'/" sw.js
sed -i "s/^## Unreleased/## Unreleased\n\n(nothing yet)\n\n## $V ($DAY)/" CHANGELOG.md
git add -A
git commit -m "Release $V"
git tag -a "v$V" -m "Version $V"
git checkout main
git merge --ff-only develop
git checkout develop
echo "Version $V is ready: tagged v$V and main now equals develop."
echo "Next: git push origin develop main   (then deploy the new main commit to production)"
echo "Optional: git push origin v$V   (tags may be blocked on some setups)"
