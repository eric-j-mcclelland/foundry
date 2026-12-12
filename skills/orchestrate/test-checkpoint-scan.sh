#!/usr/bin/env bash
# One-command test of the checkpoint push's safety scans (PRD A-55, run log AC-39 to AC-41):
#
#   <foundry>/skills/orchestrate/test-checkpoint-scan.sh
#
# Feeds sample text to `checkpoint-push.sh --scan-only`, the real script and patterns, which
# never touches git or GitHub. Prints one line per case and exits non-zero if any case fails. Also checks that a
# failing sed or grep makes the scan error out (exit 1) instead of passing.
#
# Test numbers are obviously fake (the 4111... test card, repeated or counting digits) and
# are assembled at run time, so this file has no long digit runs, keys or tokens of its own
# for the checkpoint scan to trip over.
set -uo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
script="$here/checkpoint-push.sh"
fails=0

rep() { local s=""; for ((i = 0; i < $1; i++)); do s+="$2"; done; printf '%s' "$s"; }  # rep 3 7 -> 777

ts="2026""1206""120000"            # a 14-digit migration timestamp (20 + 12 digits)
card="4$(rep 15 1)"                # a 4 then fifteen 1s: the standard fake Visa test card
ok_text="Nothing to see here, 12 digits only: $(rep 12 9)"

# expect <name> <exit code> <reason substring or "-"> <text> [<value that must not be printed>]
expect() {
  local name="$1" want_code="$2" want_reason="$3" text="$4" secret="${5:-}"
  local out code
  out="$("$script" --scan-only <<<"$text" 2>&1)"; code=$?
  local why=""
  [ "$code" = "$want_code" ] || why="exit $code, wanted $want_code"
  if [ "$want_reason" = "-" ]; then
    grep -q "HELD BACK" <<<"$out" && why="${why:+$why; }held back but shouldn't be"
  else
    grep -q -F -- "$want_reason" <<<"$out" || why="${why:+$why; }reason \"$want_reason\" not given"
  fi
  if [ -n "$secret" ] && grep -q -F -- "$secret" <<<"$out"; then
    why="${why:+$why; }printed the matched value"
  fi
  if [ -z "$why" ]; then echo "ok    $name"; else echo "FAIL  $name ($why)"; fails=$((fails + 1)); fi
}

echo "Skipped: migration timestamps (AC-39)"
expect "file name ${ts}_create_tables.sql"   0 - "supabase/migrations/${ts}_create_tables.sql"
expect "single-quoted version '${ts}'"        0 - "insert into schema_migrations values ('${ts}');"
expect "double-quoted version \"${ts}\""      0 - "\"version\": \"${ts}\","
expect "two timestamps on one line"           0 - "${ts}_a.sql and '2027""0101""000000'"
expect "bare timestamp followed by a space"   0 - "Rename migration to ${ts} to avoid a clash"
expect "bare timestamp at end of line"        0 - "version ${ts}"
expect "two timestamps one space apart"       0 - "${ts} ${ts}"
expect "clean text, 12-digit number"          0 - "$ok_text"

echo "Still held back: long digit runs (AC-40)"
reason="long digit run"
expect "16-digit fake card number"                   2 "$reason" "card $card on file" "$card"
expect "13-digit run"                                2 "$reason" "ref $(rep 13 1) end" "$(rep 13 1)"
expect "19-digit run"                                2 "$reason" "ref $(rep 19 9) end" "$(rep 19 9)"
expect "15 digits starting 20, then _"               2 "$reason" "${ts}5_create.sql" "${ts}5"
expect "14 digits not starting 20, then _"           2 "$reason" "1234567""8901234_create.sql" "1234567""8901234"
expect "14 digits starting 20, not a real date"     2 "$reason" "ref 2026""1399""120000 end" "2026""1399""120000"
expect "timestamp and fake card on one line"         2 "$reason" "${ts}_a.sql $card" "$card"
expect "timestamp glued to digits before it"         2 "$reason" "9${ts}_a.sql" "9${ts}"

echo "Other scans unchanged (AC-41)"
expect "service role key name"   2 "possible service role key" "key = SUPABASE""_SERVICE""_ROLE""_KEY"
expect "JWT-like token"          2 "token-like string (JWT)"   "eyJ$(rep 24 a).$(rep 24 b).sig"
expect "private key header"      2 "private key"               "-----BEGIN ""RSA PRIVATE KEY-----"

echo "A broken scan tool is an error, never \"clean\" (exit 1)"
# Stand-in sed or grep that fails, put first on PATH for the script only.
stubs="$(mktemp -d)"
trap 'rm -rf "$stubs"' EXIT
broken() {  # broken <tool> <exit code> <name>
  local tool="$1" code="$2" name="$3" dir="$stubs/$1" out rc
  mkdir -p "$dir"
  printf '#!/bin/sh\nexit %s\n' "$code" >"$dir/$tool"
  chmod +x "$dir/$tool"
  out="$(PATH="$dir:$PATH" "$script" --scan-only <<<"card $card" 2>&1)"; rc=$?
  if [ "$rc" = 1 ] && grep -q "scan itself failed" <<<"$out" && ! grep -q "scan clean" <<<"$out" &&
     ! grep -q -F -- "$card" <<<"$out"; then
    echo "ok    $name"
  else
    echo "FAIL  $name (exit $rc, wanted 1 with \"scan itself failed\")"; fails=$((fails + 1))
  fi
}
broken sed 1 "sed fails while skipping timestamps"
broken grep 2 "grep fails with an error"

echo
if [ "$fails" -gt 0 ]; then echo "test-checkpoint-scan: $fails case(s) FAILED"; exit 1; fi
echo "test-checkpoint-scan: all cases passed (nothing pushed, GitHub not touched)"
