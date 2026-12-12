#!/usr/bin/env bash
# Checkpoint push: save a run's work to GitHub after each pipeline stage, so a run
# that stops (usage limit, lost machine) can carry on from the last finished stage.
#
# Checkpoints are pushed BEFORE Security has checked the code, so this runs a quick
# safety scan first. Anything suspicious and it does NOT push: the work stays local
# and the Security agent deals with it at its stage. This scan is a safety net, not a
# replacement for the Security agent.
#
# Usage: checkpoint-push.sh <worktree> <branch> [<main-checkout>]
#   <main-checkout> is where private/pii-watchlist.txt lives (default: the repo the
#   worktree belongs to). Exit 0 = pushed or nothing to push, 2 = held back, 1 = error.
#
#   checkpoint-push.sh --dry-run <worktree> <branch> [<main-checkout>]
#     Same scans on the same diff (against the local origin/main), then stops: no fetch,
#     no push. Exit 0 = would push, 2 = would be held back.
#   checkpoint-push.sh --scan-only  < text
#     Runs only the pattern scans on text from stdin (no git at all). Exit 0 = clean,
#     2 = held back. Used by test-checkpoint-scan.sh, the one-command test of the scans.
set -euo pipefail
# shellcheck source=checkpoint-scan.sh
source "$(dirname "${BASH_SOURCE[0]}")/checkpoint-scan.sh"

mode=push
case "${1:-}" in
  --dry-run) mode=dry; shift ;;
  --scan-only) mode=scan; shift ;;
esac

problems=()

add_scan_problems() {
  # Service role key, JWTs, private keys, long digit runs (migration timestamps skipped).
  # The patterns live in checkpoint-scan.sh so test-checkpoint-scan.sh tests the same ones.
  local scan p
  # A scan that breaks (sed or grep failing) stops here with exit 1: never treated as clean.
  if ! scan="$(checkpoint_scan_text <<<"$1")"; then
    echo "checkpoint: ERROR, the safety scan itself failed, so nothing was pushed."
    exit 1
  fi
  while IFS= read -r p; do
    if [ -n "$p" ]; then problems+=("$p"); fi
  done <<<"$scan"
}

report_held_back() {
  if [ "${#problems[@]}" -gt 0 ]; then
    # Never print the matched values themselves.
    echo "checkpoint: HELD BACK, not pushed. Reasons: $(IFS='; '; echo "${problems[*]}")"
    echo "checkpoint: leave this for the Security agent; do not push until Security passes."
    exit 2
  fi
}

if [ "$mode" = scan ]; then
  add_scan_problems "$(cat)"
  report_held_back
  echo "checkpoint: scan clean (scan only, nothing pushed)"
  exit 0
fi

wt="${1:?worktree path}"
branch="${2:?branch name}"
main="${3:-$(git -C "$wt" rev-parse --path-format=absolute --git-common-dir | sed 's#/\.git$##')}"
cd "$wt"

if [ "$mode" = push ]; then
  git fetch -q origin main
fi
base="$(git merge-base HEAD origin/main)"
if [ "$mode" = push ] && git ls-remote --exit-code -q origin "refs/heads/$branch" >/dev/null 2>&1; then
  git fetch -q origin "$branch"
  [ "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)" ] && { echo "checkpoint: nothing new to push"; exit 0; }
fi

# Files that must never be pushed.
bad_files="$(git diff --name-only --diff-filter=AM "$base" HEAD |
  grep -E '(^|/)\.env($|\.)|(^|/)private/|\.statement\.csv$|\.(pdf|ofx|qfx)$' |
  grep -v -E '(^|/)\.env\.example$' || true)"
[ -n "$bad_files" ] && problems+=("forbidden file type in diff")

# Added lines only, excluding lockfiles (their hashes look like random digits).
added="$(git diff -U0 "$base" HEAD -- . ':(exclude)**/package-lock.json' ':(exclude)package-lock.json' |
  grep -E '^\+' | grep -v -E '^\+\+\+ ' || true)"
msgs="$(git log --format='%B' "$base"..HEAD)"
text="$added"$'\n'"$msgs"

add_scan_problems "$text"

watch="$main/private/pii-watchlist.txt"
if [ -f "$watch" ]; then
  while IFS= read -r term || [ -n "$term" ]; do
    term="${term%$'\r'}"
    [ -z "${term// }" ] && continue
    case "$term" in \#*) continue ;; esac
    if grep -q -i -F -- "$term" <<<"$text"; then problems+=("watchlist term"); break; fi
  done <"$watch"
fi

report_held_back

if [ "$mode" = dry ]; then
  echo "checkpoint: dry run, scans clean; would push $(git rev-parse --short HEAD) to $branch (nothing pushed)"
  exit 0
fi

git push -q -u origin "HEAD:refs/heads/$branch"
echo "checkpoint: pushed $(git rev-parse --short HEAD) to $branch"
