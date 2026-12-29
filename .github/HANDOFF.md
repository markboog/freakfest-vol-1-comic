# FreakFest Vol. 1 comic: handoff

Last updated: 2026-12-29

This repository holds the published, encrypted comic. GitHub Pages serves it from the root of `main` at https://markboog.github.io/freakfest-vol-1-comic/.

- `index.html` is the loader. It decrypts `data/book.bin` with the key in the link's `#` fragment.
- `data/*.bin` are the encrypted book and pages.
- `.nojekyll` makes GitHub Pages serve the files as they are.

Keep the `.github/` folder when republishing. It holds the checks and these notes. Never commit the comic's key or its full link.

## Checks and services

| Service | Status | Dashboard |
| --- | --- | --- |
| GitHub Actions | `verify`, `gitleaks` and `semgrep` run on pull requests and pushes to `main`. GitHub's own `pages build and deployment` publishes the site. | [Actions](https://github.com/markboog/freakfest-vol-1-comic/actions) |
| Travis CI | Not used. This is a static site with no build, so there is no `.travis.yml`. The repository is enabled in Travis CI and has no builds. | [Travis CI](https://app.travis-ci.com/github/markboog/freakfest-vol-1-comic) |
| CodeScene | No analysis seen on GitHub and no CodeScene configuration here. No code-health score is available. | [CodeScene](https://codescene.io/) |
| Codecov | Not used. The only code is the loader inside `index.html`, and there is no coverage report to upload. | [Codecov](https://app.codecov.io/gh/markboog/freakfest-vol-1-comic) |

### GitHub Actions

- `.github/workflows/ci.yml`: `verify` runs `.github/scripts/site.test.mjs` once. It checks that the site files exist and look encrypted, then runs the loader against a synthetic book with a throwaway key. Run it locally with `node --test .github/scripts/site.test.mjs`.
- `.github/workflows/gitleaks.yml`: scans every change for secrets, including Markdown.
- `.github/workflows/semgrep.yml`: scans `index.html`, its inline JavaScript and `.github/` with Semgrep CE 1.190.0.
- All three run on `ubuntu-slim` and cancel an older run for the same branch or pull request.
- `.github/scripts/ci-gate.sh` skips the `verify` and `semgrep` checks for Markdown-only changes and for a merge into `main` whose files already passed that check on the pull request. Anything unclear runs the check. If a check step is renamed, update `CHECK_STEP` in its workflow.
- Snyk is not set up. There are no packages to scan.
- Automatic dependency submission is not running, and there are no manifests for it.

## JetBrains

The JetBrains student pack runs through 2027-02-17. Rider, DataGrip and WebStorm are installed via Toolbox. Signing in to Toolbox activates the license.
