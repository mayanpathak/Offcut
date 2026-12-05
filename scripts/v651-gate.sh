#!/usr/bin/env bash
# The V6.5 gate (docs/v6.5/v6.5implementation.md D-617, §2.8; the SAB's gate in
# coding-promptsv6.5.md). From v64-gate.sh. Run from the repository root before
# every commit: `bash scripts/v65-gate.sh`. Prints "gate: ok", or one line per
# failed check and exits 1. It never prints a secret: a key is read from .env
# by name into a variable and only searched for.

set -u

BASE=a2ed54b
fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# 1. The branch.
branch=$(git branch --show-current)
[ "$branch" = "v6.5.1-build" ] || fail "branch is '$branch', not v6.5.1-build"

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
#    in a frozen folder. V6.4's frozen list, V6.4's proofs, and V6.5's own
#    (the landing's spec, the fixed crop's tests, placement, the model
#    download's proofs, the two snapshot tests). The files of the five frozen
#    folders are listed here too, though 5d covers their folders whole.
FROZEN=(
  fixtures/labeled fixtures/cloud
  crates/offcut-dsp/tests/program_identity.rs crates/offcut-dsp/tests/duration_preserved.rs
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
  crates/offcut-mp4/tests/route_opus.rs crates/offcut-mp4/tests/remux_opus.rs
  web/tests-e2e/opus-audio.spec.ts
  crates/offcut-plan/tests/shorts.rs crates/offcut-plan/tests/shorts_rules.rs
  crates/offcut-plan/tests/part_edges.rs crates/offcut-plan/tests/timemap_removals.rs
  crates/offcut-plan/tests/shorts_prompt_snapshot.rs
  web/tests-e2e/long-to-shorts.spec.ts web/tests-e2e/long-shorts-resume.spec.ts
  web/tests-e2e/route-long.spec.ts web/tests-e2e/long-resume.spec.ts
  web/tests-e2e/landing.spec.ts
  crates/offcut-scene/tests/framing.rs crates/offcut-scene/tests/placement.rs
  crates/offcut-scene/tests/display_list_snapshots.rs
  web/tests-e2e/model-download.spec.ts web/src/models/download.test.ts
)
for path in "${FROZEN[@]}"; do
  # fixtures/cloud is not in the base (V6.4's list carried it): it stays in
  # the list so that no file can appear there.
  [ "$path" = "fixtures/cloud" ] && continue
  git cat-file -e "$BASE:$path" 2>/dev/null || fail "the gate's frozen list names a path the base does not have: $path"
done
for path in $(git diff --name-only "$BASE" -- "${FROZEN[@]}"); do
  fail "frozen file changed: $path"
done
for path in $(git ls-files --others --exclude-standard -- "${FROZEN[@]}"); do
  fail "new file in a frozen path: $path"
done

# 5b. offcut-scene's framing.rs: its inline tests (from `#[cfg(test)]` on) are
#     frozen; the file above them gains only new functions (D-633: crop_rect
#     is not changed; the additive check in 7 holds the lines above).
tests_now=$(sed -n '/^#\[cfg(test)\]/,$p' crates/offcut-scene/src/framing.rs)
tests_base=$(git show "$BASE:crates/offcut-scene/src/framing.rs" | sed -n '/^#\[cfg(test)\]/,$p')
[ "$tests_now" = "$tests_base" ] || fail "framing.rs' inline tests changed (frozen, §2.8)"
unset tests_now tests_base

# 5c. F-17 row 5 (the founder's AQ-1): catalog_complete.rs changes only in P282
#     (one arm of points() gains DrawCmd::Backdrop). Frozen until a P282
#     commit exists, or while P282 is the work in progress (V65_PROMPT=282 in
#     that gate run).
if ! git log --oneline "$BASE"..HEAD | grep -qE 'V6\.5 P282'; then
  case "${V65_PROMPT:-}" in
    282) ;;
    *) git diff --quiet "$BASE" -- crates/offcut-scene/tests/catalog_complete.rs \
      || fail "catalog_complete.rs changed before P282 (F-17 row 5); in P282 run the gate as V65_PROMPT=282 bash scripts/v65-gate.sh" ;;
  esac
fi

# 5c2. The founder's S2-A1 (2026-12-04; D-638, option A): timemap_identity.rs,
#      on V6.4's frozen list, may differ from the base by one added line and
#      nothing else: its match on DrawCmd names the new variant (P282).
git cat-file -e "$BASE:crates/offcut-scene/tests/timemap_identity.rs" 2>/dev/null || fail "the base has no timemap_identity.rs"
tm_diff=$(git diff -U0 "$BASE" -- crates/offcut-scene/tests/timemap_identity.rs | grep -E '^[-+]' | grep -vE '^(\+\+\+|---) ' || true)
if [ -n "$tm_diff" ]; then
  [ "$tm_diff" = "+            | DrawCmd::Backdrop { .. }" ] || fail "timemap_identity.rs differs from the base by more than S2-A1's one arm"
fi
[ -z "$(git ls-files --others --exclude-standard -- crates/offcut-scene/tests/timemap_identity.rs)" ] || fail "timemap_identity.rs is untracked"
unset tm_diff

# 5d. Scope A's guarantee (D-617): the server and the Director cannot change.
#     No file under these folders differs from the base (staged, unstaged or
#     untracked). offcut-api-types may differ only in src/lib.rs, and there
#     only inside its test module (§2.8, F-17 row 4).
LOCKED=(server crates/offcut-plan crates/offcut-detect crates/offcut-dsp crates/offcut-entitlement)
for path in $(git diff --name-only "$BASE" -- "${LOCKED[@]}"); do
  fail "the server or the Director changed (D-617): $path"
done
for path in $(git ls-files --others --exclude-standard -- "${LOCKED[@]}"); do
  fail "new file under the server or the Director (D-617): $path"
done
for path in $(git diff --name-only "$BASE" -- crates/offcut-api-types); do
  [ "$path" = "crates/offcut-api-types/src/lib.rs" ] || fail "offcut-api-types changed outside src/lib.rs (D-617): $path"
done
for path in $(git ls-files --others --exclude-standard -- crates/offcut-api-types); do
  fail "new file under offcut-api-types (D-617): $path"
done
code_now=$(sed '/^#\[cfg(test)\]/,$d' crates/offcut-api-types/src/lib.rs)
code_base=$(git show "$BASE:crates/offcut-api-types/src/lib.rs" | sed '/^#\[cfg(test)\]/,$d')
[ "$code_now" = "$code_base" ] || fail "offcut-api-types' src/lib.rs changed above its test module (D-617)"
unset code_now code_base

# 5e. No .onnx file, tracked or untracked, outside the face model's folder
#     (D-617, D-626, F-9).
for path in $(git ls-files --cached --others --exclude-standard -- '*.onnx' | grep -v '^web/public/models/face-v1/'); do
  fail "an .onnx file outside web/public/models/face-v1/: $path"
done

# 6. No golden or snapshot that exists at the base is modified or deleted.
for path in $(git diff --name-only --diff-filter=D "$BASE" -- '*.snap' '*.png' fixtures/golden); do
  fail "golden or snapshot of the base deleted: $path"
done
for path in $(git diff --name-only --diff-filter=M "$BASE" -- '*.snap' '*.png' fixtures/golden); do
  fail "golden or snapshot of the base changed: $path"
done

# 7. The additive check: a file in ADDITIVE may lose a line only if ALLOW has a
#    pattern for it. A prompt that must remove a line adds the pattern here,
#    with the D-number, DC or F-17 row that allows it, in the same commit.
#    package.json is here so that build:e2e:flags' line cannot change (D-624).
ADDITIVE=(
  crates/offcut-types/src/plan.rs crates/offcut-types/src/edit.rs crates/offcut-types/src/summary.rs
  crates/offcut-types/src/units.rs crates/offcut-types/src/limits.rs crates/offcut-types/src/timemap.rs
  crates/offcut-types/src/media.rs crates/offcut-types/src/lib.rs
  crates/offcut-scene/src/framing.rs crates/offcut-scene/src/display_list.rs
  crates/offcut-mp4/src/mux_boxes.rs crates/offcut-mp4/src/route.rs
  crates/offcut-wasm-render/src/session.rs crates/offcut-wasm-render/src/scene_api.rs
  crates/offcut-wasm-core/src/audio_api.rs crates/offcut-wasm-core/src/source_api.rs
  web/src/workers/protocol.ts web/src/net/api-client.ts
  web/src/persistence/db.ts web/src/persistence/schema.ts web/src/persistence/opfs.ts
  web/src/config/features.ts
  package.json .gitignore
)
# Each entry: "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
ALLOW=(
  "crates/offcut-types/src/lib.rs|^        assert_eq!\(names\.len\(\), 83\);$"  # F-17 row 2 (P274, the mechanical class): 83 grows by V6.5's exported types
  "web/src/workers/protocol.ts|^export type WorkerKind = \"media\" \| \"asr\" \| \"audio\" \| \"render\";$"  # DC-25 (P275, F-18): the worker kinds gain "vision", the fifth worker
)
for file in "${ADDITIVE[@]}"; do
  git cat-file -e "$BASE:$file" 2>/dev/null || fail "the gate's additive list names a path the base does not have: $file"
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

# 8. Nothing private is tracked or staged, and the session runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (V6.4 D-596) and
#    no path under it is tracked or staged; the vision build's folder is
#    ignored too (D-624).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (D-624)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
[ -z "$study_new" ] || fail "the study folder is named in a new file outside docs/: $study_new"

if [ "$fails" -eq 0 ]; then
  echo "gate: ok"
  exit 0
fi
echo "gate: $fails failure(s)"
exit 1
