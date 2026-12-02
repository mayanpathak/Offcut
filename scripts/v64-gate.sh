#!/usr/bin/env bash
# The V6.4 gate (docs/v6.4/v6.4implementation.md D-558, D-596, §2.8; the SAB's
# gate in coding-promptsv6.4.md). From v63-gate.sh. Run from the repository
# root before every commit: `bash scripts/v64-gate.sh`. Prints "gate: ok", or
# one line per failed check and exits 1. It never prints a secret: a key is
# read from .env by name into a variable and only searched for.

set -u

BASE=144bee6
fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# 1. The branch.
branch=$(git branch --show-current)
[ "$branch" = "v6.4-build" ] || fail "branch is '$branch', not v6.4-build"

# 2. No temporary zz- or zz_ file, tracked or not.
zz=$(git status --porcelain --untracked-files=all | grep -cE '(^|/| )zz[-_]')
[ "$zz" -eq 0 ] || fail "$zz zz-/zz_ file(s) in the tree"

# 3. No key in any tracked or untracked (not ignored) file: by pattern, and by
#    the exact values of the keys in .env, read by name and never printed. A
#    value under 20 characters is a local placeholder, not a key.
git grep -qE 'AIza[0-9A-Za-z_-]{35}' && fail "a Google API key pattern is in the tree"
git grep -qE 'gsk_[A-Za-z0-9]{20}' && fail "a Groq key pattern is in the tree"
git grep -qE '(^|[^A-Za-z0-9])sk-[0-9a-f]{32}' && fail "a DeepSeek key pattern is in the tree"
for name in PLAN_API_KEY TRANSCRIBE_API_KEY; do
  value=$(grep "^$name=" .env 2>/dev/null | head -n 1 | cut -d= -f2-)
  if [ "${#value}" -ge 20 ] && git grep -qF --untracked -e "$value" -- . ':!.env' ':!.env.deploy'; then
    fail "the value of $name appears in a file"
  fi
done
unset value

# 4. The keyed e2e build's variable is not left in the environment.
[ -z "${VITE_ENTITLEMENT_TEST_PUBLIC_KEY:-}" ] || fail "VITE_ENTITLEMENT_TEST_PUBLIC_KEY is set: unset it before committing"

# 5. Frozen (§2.8): no change against the base, staged or not, and no new file
#    in a frozen folder. validate_probe is frozen with its file (it is the
#    file's only function); validate.rs' inline tests are checked in 5b.
FROZEN=(
  fixtures/labeled fixtures/cloud
  crates/offcut-dsp/tests/program_identity.rs crates/offcut-dsp/tests/duration_preserved.rs
  crates/offcut-scene/tests/timemap_identity.rs
  crates/offcut-plan/tests/timemap_build.rs crates/offcut-plan/tests/heard_cuts.rs
  crates/offcut-plan/tests/validate_rules_plans.rs crates/offcut-plan/tests/plan_from_rules.rs
  crates/offcut-plan/tests/validate.rs
  crates/offcut-types/tests/assembly.rs crates/offcut-types/tests/assembly_readers.rs
  crates/offcut-mp4/tests/probe_rejections.rs crates/offcut-mp4/tests/route_probe.rs
  crates/offcut-mp4/tests/demux_fixtures.rs crates/offcut-mp4/src/validate.rs
  web/tests-e2e/timeline-preserved.spec.ts web/tests-e2e/flags-identity.spec.ts
  web/tests-e2e/stitched.spec.ts web/tests-e2e/cuts_applied.spec.ts
  web/tests-e2e/rejections.spec.ts
  web/tests-e2e/export-creator.spec.ts web/tests-e2e/export-free.spec.ts
  web/src/workers/media/audio-decode.ts
)
for path in $(git diff --name-only "$BASE" -- "${FROZEN[@]}"); do
  fail "frozen file changed: $path"
done
for path in $(git ls-files --others --exclude-standard -- "${FROZEN[@]}"); do
  fail "new file in a frozen path: $path"
done

# 5b. offcut-plan's validate.rs: its inline tests (from `#[cfg(test)]` on) are
#     frozen; the file above them changes by one pub(crate) only (D-560).
tests_now=$(sed -n '/^#\[cfg(test)\]/,$p' crates/offcut-plan/src/validate.rs)
tests_base=$(git show "$BASE:crates/offcut-plan/src/validate.rs" | sed -n '/^#\[cfg(test)\]/,$p')
[ "$tests_now" = "$tests_base" ] || fail "validate.rs' inline tests changed (frozen, §2.8)"
unset tests_now tests_base

# 5c. DC-24: route-long.spec.ts and long-resume.spec.ts change only in P267
#     (one directorOff() line each). Frozen until a P267 commit exists, or
#     while P267 is the work in progress (V64_PROMPT=267 in that gate run).
if ! git log --oneline "$BASE"..HEAD | grep -qE 'V6\.4 P267'; then
  case "${V64_PROMPT:-}" in
    267) ;;
    *) git diff --quiet "$BASE" -- web/tests-e2e/route-long.spec.ts web/tests-e2e/long-resume.spec.ts \
      || fail "route-long.spec.ts or long-resume.spec.ts changed before P267 (DC-24); in P267 run the gate as V64_PROMPT=267 bash scripts/v64-gate.sh" ;;
  esac
fi

# 6. No golden or snapshot that exists at the base is modified or deleted.
for path in $(git diff --name-only --diff-filter=D "$BASE" -- '*.snap' '*.png'); do
  fail "golden or snapshot of the base deleted: $path"
done
for path in $(git diff --name-only --diff-filter=M "$BASE" -- '*.snap' '*.png'); do
  fail "golden or snapshot of the base changed: $path"
done

# 7. The additive check: a file in ADDITIVE may lose a line only if ALLOW has a
#    pattern for it. A prompt that must remove a line adds the pattern here,
#    with the D-number or DC that allows it, in the same commit.
ADDITIVE=(
  crates/offcut-types/src/plan.rs crates/offcut-types/src/edit.rs crates/offcut-types/src/summary.rs
  crates/offcut-types/src/units.rs crates/offcut-types/src/limits.rs crates/offcut-types/src/timemap.rs
  crates/offcut-types/src/lib.rs
  crates/offcut-plan/src/validate.rs crates/offcut-plan/src/from_rules.rs crates/offcut-plan/src/config.rs
  crates/offcut-plan/src/timemap.rs
  crates/offcut-api-types/src/errors.rs crates/offcut-api-types/src/analytics.rs
  crates/offcut-mp4/src/mux_boxes.rs crates/offcut-mp4/src/route.rs
  crates/offcut-dsp/src/program.rs
  crates/offcut-wasm-render/src/session.rs crates/offcut-wasm-render/src/scene_api.rs
  crates/offcut-wasm-core/src/audio_api.rs crates/offcut-wasm-core/src/source_api.rs
  web/src/workers/protocol.ts web/src/net/api-client.ts
  web/src/persistence/db.ts web/src/persistence/schema.ts web/src/config/features.ts
)
# Each entry: "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
ALLOW=(
  "crates/offcut-mp4/src/route.rs|^    if audio\.codec != AudioCodec::Aac \{$"  # D-562 (P244): rule 8 widened to Opus with both answers
  "web/src/workers/protocol.ts|^  routeFile\(p: \{ file: File; entry: Entry; flags: RouteFlags \}\)"  # D-562 (P244): gains optional accept (a worker reads no flag)
  "web/src/workers/protocol.ts|^  importAndRoute\(p: \{ clipId: ClipId; file: File; flags: RouteFlags \}\)"  # D-562 (P244): gains optional accept
  "crates/offcut-api-types/src/errors.rs|^    const CODES: \[&str; 18\] = \[$"  # D-603 (P252, F-13): 18 -> 19 members, shorts_quota
  "crates/offcut-api-types/src/errors.rs|^            ApiErrorCode::Internal => 17,$"  # D-603 (P252, F-13): internal moves to 18
  "crates/offcut-api-types/src/errors.rs|^    fn api_error_code_has_18_snake_case_members\(\) \{$"  # D-603 (P252, F-13): the test's name, 18 -> 19
  "crates/offcut-types/src/lib.rs|^ +\"export const SOURCE_ERROR_CODES = \[\\\\n  \\\\\"E_SOURCE_READ\\\\\","  # D-603 (P255, P259; F-13 as the founder added it in B4, Q11): the literal gains E_SHORTS_QUOTA, then E_SOURCE_PART_COPY
  "web/src/persistence/schema.ts|^export type SourceStage = \"extracting_audio\" \| \"transcribing\" \| \"transcribed\";$"  # D-582 (P256, DECLARED CHANGE): SourceStage gains directed, parts_copied, shorts_ready
  "web/src/persistence/schema.ts|^  sourceClip: ClipId;$"  # D-583 (P259, the founder's N2 Q3): optional, absent on a short of a long source
  "web/src/workers/protocol.ts|^export type AppliedCut = \{ key: CutKey; kind: \"lead\" \| \"trail\" \| \"gap\" \| \"words\"; removed: Span \};$"  # D-587 (P264, the founder's B6 Q9): the kind gains "part"
  "crates/offcut-api-types/src/analytics.rs|^    const SAMPLES: \[&str; 21\] = \[$"  # D-592 (P266, F-13): 21 -> 25 samples, the Director's four events
  "crates/offcut-api-types/src/analytics.rs|^        assert_eq!\(table\.len\(\), 21\);$"  # D-592 (P266, F-13): 21 -> 28 prop enums
  "crates/offcut-api-types/src/analytics.rs|^    doc\(\"export_done\", \"That an export finished, "  # D-592 (P266, the founder's live yes): the description names from_short
)
for file in "${ADDITIVE[@]}"; do
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    removed=${line#-}
    allowed=0
    for entry in "${ALLOW[@]+"${ALLOW[@]}"}"; do
      if [ "${entry%%|*}" = "$file" ] && printf '%s\n' "$removed" | grep -qE -- "${entry#*|}"; then
        allowed=1
        break
      fi
    done
    [ "$allowed" -eq 1 ] || fail "removed line not allowed in $file: $removed"
  done < <(git diff -U0 "$BASE" -- "$file" | grep -E '^-[^-]')
done

# 8. Nothing private is tracked or staged, and the batch runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (D-596) and no
#    path under it is tracked or staged.
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the batch runner stays outside the repo)"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (D-596)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[34]-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
[ -z "$study_new" ] || fail "the study folder is named in a new file outside docs/: $study_new"

if [ "$fails" -eq 0 ]; then
  echo "gate: ok"
  exit 0
fi
echo "gate: $fails failure(s)"
exit 1
