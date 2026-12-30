# AGENTS

## CI budget policy (2026-12-30) — batch, Travis first, Actions last

GitHub Actions free quota was exhausted in Dec 2026 ($18/$18 included usage, $0 budget so nothing billed; Qu'ikn alone ~$16.33 of $18.70 gross, 1,000+ runs). Cause: many small pushes/PR updates from several AIs, each triggering 3-4 separate workflows, merge-to-main rerunning the same tree, and Windows runners billing at a multiplier. It was frequency x fan-out x Windows, not one big job.

Rules for every AI/human working here:
- BATCH changes: accumulate a coherent set locally, push once. No push-per-tiny-fix, no PR update per comment. Aim: one PR push per work session unless a fix is urgent.
- Travis CI is the primary per-push/PR pipeline (Linux tests + security where configured, auto-cancel on). Wait for Travis before pushing again.
- GitHub Actions is reserved for what Travis cannot do: Windows/WPF tests (Qu'ikn), Pages deploy, weekly scheduled security scans (Semgrep/Snyk), and manual dispatch. Do not add new Actions workflows for Linux checks Travis can run.
- Keep concurrency cancel-in-progress, paths-ignore for docs/Markdown, ubuntu-slim for Linux jobs, and timeout-minutes on every job.
- Do not rerun failed/quota-blocked Actions jobs repeatedly, do not raise the $0 budget, and do not merge-then-push follow-ups that retrigger everything — amend/batch into the open PR.
- Docs-only changes should not run CI at all.

- Security scanning: OSV-Scanner + Trivy on Travis (`scripts/security-deps.sh`, gate HIGH/CRITICAL), Semgrep+Gitleaks in `scripts/security.sh`, Dependabot weekly. Snyk weekly-schedule/manual only (free-tier private-test limit); do not re-add Snyk PR checks.
