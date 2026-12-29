#!/usr/bin/env bash
# Decides whether a check in .github/workflows/$WORKFLOW can be skipped.
# Prints "true" only when that is certain. Anything unexpected prints "false".
set -euo pipefail

decide() {
  local event="${EVENT:-}" base="" head parents

  [ "$(git rev-parse HEAD)" = "${SHA:-}" ] || return 1
  read -r -a parents <<< "$(git rev-list --parents -n 1 HEAD)"

  case "$event" in
    pull_request)
      # The checkout is GitHub's merge of the pull request into main.
      [ "${#parents[@]}" -eq 3 ] || return 1
      [ "${parents[2]}" = "${PR_HEAD:-}" ] || return 1
      [ "${parents[1]}" = "${PR_BASE:-}" ] || return 1
      base="${parents[1]}"
      ;;
    push)
      [ "${REF:-}" = "refs/heads/main" ] || return 1
      [ "${FORCED:-}" = "false" ] || return 1
      [ "${#parents[@]}" -ge 2 ] || return 1
      # Only a push that added exactly this one commit.
      [ "${parents[1]}" = "${BEFORE:-}" ] || return 1
      base="${parents[1]}"
      ;;
    *)
      return 1
      ;;
  esac

  if notes_only "$base"; then
    echo "Only Markdown notes changed." >&2
    return 0
  fi

  [ "$event" = "push" ] && [ "${#parents[@]}" -eq 3 ] || return 1
  head="${parents[2]}"
  [ "$(git rev-parse 'HEAD^{tree}')" = "$(git rev-parse "$head^{tree}")" ] || return 1
  already_passed "$base" "$head" || return 1
  echo "This merge has the same files as pull request commit $head, which passed $JOB." >&2
}

# Markdown directly in the root, in docs/ or in .github/. No check reads Markdown.
notes_only() {
  local raw meta path old new count=0
  raw="$(mktemp)"
  git diff --raw -z --no-renames --no-abbrev "$1" HEAD > "$raw" || { rm -f "$raw"; return 1; }
  while IFS= read -r -d '' meta && IFS= read -r -d '' path; do
    read -r old new _ <<< "${meta#:}"
    case "$old" in 000000|100644) ;; *) rm -f "$raw"; return 1 ;; esac
    case "$new" in 000000|100644) ;; *) rm -f "$raw"; return 1 ;; esac
    [[ "$path" =~ ^(docs/|\.github/)?[A-Za-z0-9_.-]+\.md$ ]] || { rm -f "$raw"; return 1; }
    count=$((count + 1))
  done < "$raw"
  rm -f "$raw"
  [ "$count" -gt 0 ]
}

already_passed() {
  local base="$1" head="$2" repo="$GITHUB_REPOSITORY" json run

  # The pull request commit must already contain main, so its run used these same files.
  json="$(gh api "repos/$repo/compare/$base...$head?per_page=1")" || return 1
  jq -e --arg base "$base" '.status == "ahead" and .merge_base_commit.sha == $base' <<< "$json" > /dev/null || return 1

  json="$(gh api "repos/$repo/commits/$SHA/pulls")" || return 1
  jq -e --arg sha "$SHA" --arg head "$head" --arg repo "$repo" '
    any(.[]; .merged_at != null and .merge_commit_sha == $sha and .head.sha == $head
      and .base.ref == "main" and .head.repo.full_name == $repo)' <<< "$json" > /dev/null || return 1

  json="$(gh api "repos/$repo/actions/workflows/$WORKFLOW/runs?head_sha=$head&event=pull_request&per_page=100")" || return 1
  run="$(jq -er --arg head "$head" --arg repo "$repo" --arg path ".github/workflows/$WORKFLOW" '
    [.workflow_runs[] | select(.head_sha == $head and .event == "pull_request"
      and .path == $path and .head_repository.full_name == $repo)]
    | sort_by(.run_number) | last
    | select(.status == "completed" and .conclusion == "success") | .id' <<< "$json")" || return 1

  json="$(gh api "repos/$repo/actions/runs/$run/jobs?filter=latest&per_page=100")" || return 1
  jq -e --arg job "$JOB" --arg step "$CHECK_STEP" '
    any(.jobs[]; .name == $job and .conclusion == "success"
      and any(.steps[]; .name == $step and .conclusion == "success"))' <<< "$json" > /dev/null || return 1
}

if decide; then echo true; else echo false; fi
