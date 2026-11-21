#!/usr/bin/env bash
# The V6.3 gate (docs/v6.3/v6.3implementation.md D-527, §2.7; the SAB's gate
# in coding-promptsv6.3.md). Run from the repository root before every commit:
# `bash scripts/v63-gate.sh`. Prints "gate: ok", or one line per failed check
# and exits 1. It never prints a secret: a key is read from .env by name into a
# variable and only searched for.

set -u

BASE=c61c79d
fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# 1. The branch.
branch=$(git branch --show-current)
[ "$branch" = "v6.3-build" ] || fail "branch is '$branch', not v6.3-build"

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

# 5. Frozen paths (§2.7): no change against the base, staged or not, and no
#    new file in them. The identity proofs and the files V6.3 never touches.
FROZEN=(
  fixtures/labeled fixtures/cloud verify web/src/models server/migrations
  web/src/workers/asr web/src/usecases/transcribe-cloud.ts web/src/usecases/transcribe-source.ts
  web/src/usecases/run-source-pipeline.ts web/src/usecases/import-source.ts
  web/src/persistence/sources-repo.ts
  crates/offcut-dsp/tests/program_identity.rs crates/offcut-dsp/tests/duration_preserved.rs
  crates/offcut-scene/tests/timemap_identity.rs
  crates/offcut-plan/tests/validate_rules_plans.rs crates/offcut-plan/tests/plan_from_rules.rs
  crates/offcut-plan/tests/validate.rs
  web/tests-e2e/timeline-preserved.spec.ts
)
for path in $(git diff --name-only "$BASE" -- "${FROZEN[@]}"); do
  fail "frozen file changed: $path"
done
for path in $(git ls-files --others --exclude-standard -- "${FROZEN[@]}"); do
  fail "new file in a frozen path: $path"
done
# flags-identity.spec.ts changes only in P235 and P238 (F-10 A, DC-22): it is
# frozen until a P235 commit exists, or while P235 is the work in progress
# (V63_PROMPT=235 or 238 in the environment of that prompt's gate run).
if ! git log --oneline "$BASE"..HEAD | grep -qE 'V6\.3 P235'; then
  case "${V63_PROMPT:-}" in
    235 | 238) ;;
    *) git diff --quiet "$BASE" -- web/tests-e2e/flags-identity.spec.ts || fail "flags-identity.spec.ts changed before P235 (F-10, DC-22); in P235 or P238 run the gate as V63_PROMPT=235 (or 238) bash scripts/v63-gate.sh" ;;
  esac
fi

# 6. No golden or snapshot that exists at the base is modified or deleted.
#    Named exception (quality drills QD-1, the founder's gate answer of
#    2026-11-21, V6 CL Entry 126): the 11 files that lock the hook title's
#    position, which moved to the top of the frame. Modified only, never deleted.
GOLDEN_ALLOW=(
  fixtures/golden/hook_short.png fixtures/golden/hook_long.png
  crates/offcut-scene/tests/snapshots/display_list_snapshots__all_kinds_glow_hook.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_bold_enter.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_bold_rest.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_clean_enter.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_clean_rest.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_glow_enter.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_glow_rest.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_tech_enter.snap
  crates/offcut-scene/tests/snapshots/display_list_snapshots__hook_tech_rest.snap
)
for path in $(git diff --name-only --diff-filter=D "$BASE" -- '*.snap' '*.png'); do
  fail "golden or snapshot of the base deleted: $path"
done
for path in $(git diff --name-only --diff-filter=M "$BASE" -- '*.snap' '*.png'); do
  allowed=0
  for ok in "${GOLDEN_ALLOW[@]}"; do [ "$path" = "$ok" ] && allowed=1; done
  [ "$allowed" -eq 1 ] || fail "golden or snapshot of the base changed: $path"
done

# 7. The additive check: a file in ADDITIVE may lose a line only if ALLOW has a
#    pattern for it. A prompt that must remove a line adds the pattern here,
#    with the D-number or re-check item that allows it, in the same commit.
#    (validate.rs' inline tests stay unchanged: D-544.)
ADDITIVE=(
  crates/offcut-types/src/plan.rs crates/offcut-types/src/edit.rs crates/offcut-types/src/summary.rs
  crates/offcut-types/src/units.rs crates/offcut-types/src/limits.rs crates/offcut-types/src/timemap.rs
  crates/offcut-plan/src/validate.rs crates/offcut-plan/src/from_rules.rs crates/offcut-plan/src/config.rs
  crates/offcut-mp4/src/mux_boxes.rs crates/offcut-mp4/src/route.rs
  crates/offcut-dsp/src/program.rs
  crates/offcut-wasm-render/src/session.rs crates/offcut-wasm-render/src/scene_api.rs
  crates/offcut-wasm-core/src/audio_api.rs crates/offcut-wasm-core/src/source_api.rs
  web/src/workers/protocol.ts web/src/net/api-client.ts
  web/src/persistence/db.ts web/src/persistence/schema.ts web/src/config/features.ts
)
# Each entry: "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
ALLOW=(
  'crates/offcut-mp4/src/route.rs|^fn source_info\(p: &ProbeInfo, detail: &VideoDetail\) -> Option<SourceInfo> \{$'  # D-539: made pub (P216)
  'crates/offcut-wasm-render/src/scene_api.rs|^    // V4 cuts nothing and holds nothing \(D-164\)\.$'  # DC-5 (P223, B3-Q14)
  'crates/offcut-wasm-render/src/scene_api.rs|^    if !input\.time_map\.is_identity\(\) \{$'  # DC-5 (P223, B3-Q14)
  'crates/offcut-wasm-render/src/scene_api.rs|^        return Err\("TimeMapNotIdentity"\);$'  # DC-5 (P223, B3-Q14)
  'crates/offcut-wasm-render/src/scene_api.rs|^        assert_eq!\(refused\(input\(\|v\| v\["timeMap"\] = cut\)\), "TimeMapNotIdentity"\);$'  # DC-5 (P223, B3-Q14)
  'web/src/workers/protocol.ts|^  openSession\(p: \{ clipId: ClipId; clipInfo: ClipInfo \}\): Promise<void>;$'  # §12.2: openSession gains `short?` (P229b, DECLARED CHANGE)
  'crates/offcut-types/src/timemap.rs|^pub const CUT_XFADE: DurMs = DurMs::new\(20\);$'  # CP2b-5: 60 ms (P236a)
  'crates/offcut-plan/src/from_rules.rs|^const RULES_GAP_KEEP_MS: u32 = 400;$'  # CP2b-6: 600 ms (P236a)
  'crates/offcut-plan/src/config.rs|^            lead_keep_min: DurMs::new\(250\),$'  # QD-2: 100 ms for the AI plan (quality drills QT3)
  'crates/offcut-plan/src/config.rs|^            trail_keep_min: DurMs::new\(400\),$'  # QD-3: 200 ms for the AI plan (quality drills QT4)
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

# 8. Nothing private is tracked, and the batch runner never enters the repo.
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the batch runner stays outside the repo)"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (D-527).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v63-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
[ -z "$study_new" ] || fail "the study folder is named in a new file outside docs/: $study_new"

if [ "$fails" -eq 0 ]; then
  echo "gate: ok"
  exit 0
fi
echo "gate: $fails failure(s)"
exit 1
