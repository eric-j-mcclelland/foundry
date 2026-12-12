#!/usr/bin/env bash
# Pattern scans shared by checkpoint-push.sh and its test (test-checkpoint-scan.sh), so the
# test exercises the real patterns, not a copy. Source this file, then:
#
#   checkpoint_scan_text <<<"$text"
#
# prints one problem category per line (never the matched value) and nothing if clean.

# Migration timestamps (Supabase file names and versions, e.g. 20261206120000_name.sql,
# '20261206120000', or the bare version in a commit message): exactly 14 digits that read as
# a real date and time, YYYYMMDDHHMMSS starting with 20 (month 01-12, day 01-31, hour 00-23,
# minutes and seconds 00-59), with no digit right before or after. They're dates, not card or
# account numbers, so they're blanked out before the long-digit scan. Anything else 13 to 19
# digits long still counts (PRD A-55; bare timestamps allowed by Eric, 2026-12-12). Run twice
# so two timestamps one character apart are both masked.
checkpoint_mask_migration_timestamps() {
  local re='(^|[^0-9])20[0-9]{2}(0[1-9]|1[0-2])(0[1-9]|[12][0-9]|3[01])([01][0-9]|2[0-3])[0-5][0-9][0-5][0-9]([^0-9]|$)'
  sed -E -e "s/$re/\\1MIGRATION_TIMESTAMP\\5/g" -e "s/$re/\\1MIGRATION_TIMESTAMP\\5/g"
}

# _checkpoint_check <reason> <grep options and pattern...>  (text on stdin)
# Prints <reason> on a match. grep exits 1 for "no match" but 2 when it breaks; a broken
# scan must never read as clean, so anything other than 0 or 1 is an error (return 1).
_checkpoint_check() {
  local reason="$1" rc=0
  shift
  grep -q "$@" || rc=$?
  case "$rc" in
    0) echo "$reason" ;;
    1) ;;
    *) echo "checkpoint scan: grep failed (exit $rc)" >&2; return 1 ;;
  esac
}

# Returns non-zero if any scan tool fails, so callers treat a broken scan as an error,
# never as "clean". (Command substitutions don't inherit set -e, so this is checked by hand.)
checkpoint_scan_text() {
  local text masked
  text="$(cat)" || return 1
  # Pattern split into adjacent quoted pieces ('a''b' is 'ab' to bash) so this file's own
  # line doesn't trip the scan when it's part of a diff.
  _checkpoint_check "possible service role key" -i -E 'service''_role|SUPABASE''_SERVICE' <<<"$text" || return 1
  _checkpoint_check "token-like string (JWT)" -E 'eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}' <<<"$text" || return 1
  _checkpoint_check "private key" -E -- '-----BEGIN [A-Z ]*PRIVATE KEY-----' <<<"$text" || return 1
  # No pipe into grep -q here: with pipefail, an early grep exit could hide a match.
  masked="$(checkpoint_mask_migration_timestamps <<<"$text")" || {
    echo "checkpoint scan: sed failed while skipping migration timestamps" >&2
    return 1
  }
  _checkpoint_check "long digit run (card or account number?)" -E '(^|[^0-9])[0-9]{13,19}([^0-9]|$)' <<<"$masked" || return 1
}
