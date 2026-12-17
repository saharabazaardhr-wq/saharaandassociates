# How updates reach the live software

The live link (saharaandassociates.vercel.app) changes **only when a release is deployed**. Pushing code never changes it by itself.

## Branches
- `develop`: all coding happens here. Nothing here is live.
- `main`: always equals the last release. Never code directly on it.
- Tags `v2.0.0`, `v2.1.0`…: one per release (made by the release script on your computer; the commit is also named "Release 2.1.0").

## Version numbers (decide before the release)
- **MAJOR** (3.0.0): big change in how the books work, or a data change that needs care.
- **MINOR** (2.1.0): a new feature or module. Normal weekly release.
- **PATCH** (2.0.1): only bug fixes.

## Daily or weekly work
1. `git checkout develop`, then code and test on your computer (`python3 -m http.server 8765`, open localhost:8765).
2. Note each change in `CHANGELOG.md` under "Unreleased".
3. To try it online without touching live: ask for a **preview deployment** of `develop`. It gets its own link.
   **Careful:** the preview uses the same database as live. Test with a Viewer login, or do not save anything real.
4. Release day: finish, test, then `./tools/release.sh 2.1.0`.
5. `git push origin develop main`, then deploy the new `main` commit to production. The version number inside the app (left menu) and `CHANGELOG.md` are the record of each release; pushing the tag `v2.1.0` is optional.

## Before every release
- [ ] Trial balance still tallies on the sample data.
- [ ] Old invoices, stock and GST report show the same numbers as before.
- [ ] New feature works for Admin, Accountant and Viewer.
- [ ] `CHANGELOG.md` lists every change.

## If a release goes wrong
Re-deploy the previous release commit (find it with `git log --grep "^Release"`). Data is safe: the server keeps an old copy of every change.
