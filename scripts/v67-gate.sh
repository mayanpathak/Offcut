#!/usr/bin/env bash
# The V6.7 gate (docs/v6.7/v6.7implementation.md D-722, D-770; the SAB's gate
# in coding-promptsv6.7.md). From v66b-gate.sh, with its locks rewritten for
# V6.7's own new files and check 6 reading docs/v6.7/goldens-changed.md. Run
# from the repository root before every commit: `bash scripts/v67-gate.sh`.
# Prints "gate: ok", or one line per failed check and exits 1. It never prints
# a secret: a key is read from .env by name into a variable and only searched
# for.

set -u

BASE=f254865
# V6.5.1's base: its goldens, snapshots and tests never change (D-770).
V651=d4db530
GOLDENS_CHANGED=docs/v6.7/goldens-changed.md

fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# A removed line is allowed only by a pattern here. Each entry:
# "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
# A prompt that must remove a line of an additive file (check 7), of a locked
# file that may gain lines only (5d) or of an existing test (6) adds its
# pattern here, with the D-number that allows it, in the same commit (D-759's
# six for the export's right plane). Empty at the start of V6.7.
ALLOW=(
  # P330, D-769: the `DEFAULTS` expectation of features.test.ts is one line, so the new member
  # `music: false` changes it ("… finished_look: false });" → "… finished_look: false, music: false });").
  'web/src/config/features.test.ts|^    expect\(DEFAULTS\)\.toEqual\(\{ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: false, opus_audio: false, director: false, vision: false, finished_look: false \}\);$'  # D-769
  # P344, D-759: the parameter lines of writeExport (:112) and exportClip (:208), textually identical,
  # each gain `right?: Float32Array` (the stereo program's right channel). One entry for each.
  'web/src/workers/render/export-job.ts|^  p: \{ exportId: ExportId; entitlementToken: string; prog48: Float32Array \},$'  # D-759 (writeExport)
  'web/src/workers/render/export-job.ts|^  p: \{ exportId: ExportId; entitlementToken: string; prog48: Float32Array \},$'  # D-759 (exportClip)
  # P344b, D-759: renderAndDeliver's four statements: the entry's choice, its arguments, its transfer
  # list (the stereo program's channels) and the cache write's condition (no cache for a fallback, D-760).
  'web/src/usecases/start-export.ts|^  const exportOn = faster \? pool\.render\.exportClip720 : pool\.render\.exportClip;$'  # D-759 (the entry's choice)
  'web/src/usecases/start-export.ts|^    \{ exportId, entitlementToken, prog48 \},$'  # D-759 (its arguments)
  'web/src/usecases/start-export.ts|^      transfer: \[prog48\.buffer\],$'  # D-759 (its transfer list)
  'web/src/usecases/start-export.ts|^  if \(key !== null\) \{$'  # D-759 (the cache write's condition)
  # P350, D-763: runChain's parameter gains `keepSource?` (with `music` on the source is kept for its bed).
  'web/src/workers/protocol.ts|^  runChain\(p: \{ pcm48: Float32Array; level\?: boolean \}\): Promise<\{ loudness: Lufs \}>;$'  # D-763
)

# additive_only <file> <what the failure line calls it>: the file may differ
# from the base by added lines only, apart from the lines ALLOW names.
additive_only() {
  local file=$1 what=$2 line removed allowed entry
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
    [ "$allowed" -eq 1 ] || fail "removed line not allowed in $file ($what): $removed"
  done < <(git diff -U0 "$BASE" -- "$file" | grep -E '^-[^-]|^-$')
}

# 1. The branch.
branch=$(git branch --show-current)
[ "$branch" = "v6.7-build" ] || fail "branch is '$branch', not v6.7-build"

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

# 5. Frozen (D-770): no change against the base, staged or not, and no new file
#    in a frozen folder. V6.6b's list, plus V6.6b's own snapshots (@v4,
#    @v4-cuts), program_held.rs and the whole of offcut-dsp's limiter.rs (its
#    tests are inline). program_identity.rs was already on V6.6b's list.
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
  crates/offcut-scene/tests/timemap_identity.rs
  web/tests-e2e/vision-framing.spec.ts web/tests-e2e/vision-layouts.spec.ts
  web/tests-e2e/vision-long.spec.ts web/tests-e2e/vision-privacy.spec.ts
  crates/offcut-scene/tests/framed.rs crates/offcut-scene/tests/staged.rs
  crates/offcut-scene/tests/staged_parity.rs crates/offcut-scene/tests/face_zones.rs
  crates/offcut-render/tests/layered.rs crates/offcut-render/tests/stage.rs
  crates/offcut-dsp/tests/program_held.rs crates/offcut-dsp/src/limiter.rs
  crates/offcut-plan/tests/snapshots/catalog_look_snapshot__output_schema@v4.snap
  crates/offcut-plan/tests/snapshots/catalog_look_snapshot__output_schema@v4-cuts.snap
  crates/offcut-plan/tests/snapshots/catalog_look_snapshot__system_prompt@v4.snap
  crates/offcut-plan/tests/snapshots/catalog_look_snapshot__system_prompt@v4-cuts.snap
)
for path in "${FROZEN[@]}"; do
  # fixtures/cloud is not in the base (V6.4's list carried it): it stays in
  # the list so that no file can appear there.
  [ "$path" = "fixtures/cloud" ] && continue
  git cat-file -e "$BASE:$path" 2>/dev/null || fail "the gate's frozen list names a path the base does not have: $path"
done
for path in $(git diff --no-renames --name-only "$BASE" -- "${FROZEN[@]}"); do
  fail "frozen file changed: $path"
done
for path in $(git ls-files --others --exclude-standard -- "${FROZEN[@]}"); do
  fail "new file in a frozen path: $path"
done

# 5d. Locked (D-770). The gate refuses any difference from the base in:
#     - crates/offcut-entitlement, whole;
#     - the Director's files: shorts.rs, shorts_prompt.rs, shorts_request.rs
#       and server/src/plan/shorts_*.rs (the last through the server's rule);
#       shorts_rules.rs may gain lines only;
#     - server/: only src/plan/route.rs, src/plan/mod.rs and
#       tests/common/plan.rs (lines added only: check 7) and src/plan/parse.rs
#       (as V6.6b) may change; the one new source file is src/plan/music.rs,
#       and other new files are test files in server/tests/;
#     - crates/offcut-dsp: an existing src/ file other than lib.rs and
#       program.rs may not change (limiter.rs is frozen whole: check 5);
#       lib.rs, program.rs and Cargo.toml (the `stems` feature, no
#       dependency) gain lines only (check 7); a new src/ file only by name
#       (mix_config, mix, stereo_limit, music_fit, sound_place, bed, lra);
#       new test files in its tests/;
#     - crates/offcut-detect: no new file; a file may gain lines only.
for path in $(git diff --no-renames --name-only "$BASE" -- crates/offcut-entitlement); do
  fail "offcut-entitlement changed (locked, D-770): $path"
done
for path in $(git ls-files --others --exclude-standard -- crates/offcut-entitlement); do
  fail "new file under offcut-entitlement (locked, D-770): $path"
done

DIRECTOR=(crates/offcut-plan/src/shorts.rs crates/offcut-plan/src/shorts_prompt.rs crates/offcut-plan/src/shorts_request.rs)
for path in "${DIRECTOR[@]}" crates/offcut-plan/src/shorts_rules.rs; do
  git cat-file -e "$BASE:$path" 2>/dev/null || fail "the gate names a Director file the base does not have: $path"
done
for path in $(git diff --no-renames --name-only "$BASE" -- "${DIRECTOR[@]}"); do
  fail "a Director file changed (locked, D-770): $path"
done
additive_only crates/offcut-plan/src/shorts_rules.rs "the Director's rules: arms only, D-770"

server_new() {
  case "$1" in
    server/src/plan/music.rs) ;;
    # TP1 (D-776, the founder's answer of 2026-12-18): the other provider's recorded answer.
    server/tests/fixtures/deepinfra/speech_60s_portrait.opus32.json) ;;
    server/tests/*/*) fail "new file under server/ other than src/plan/music.rs or a test file in server/tests/ (locked, D-770): $1" ;;
    server/tests/*.rs) ;;
    *) fail "new file under server/ other than src/plan/music.rs or a test file in server/tests/ (locked, D-770): $1" ;;
  esac
}
while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  case "$status" in
    A) server_new "$path" ;;
    M)
      case "$path" in
        server/src/plan/route.rs | server/src/plan/mod.rs | server/tests/common/plan.rs) ;; # added lines only: check 7
        server/src/plan/parse.rs) ;;
        # TP1 (D-776, the founder's answer of 2026-12-18): the transcription model's
        # name as a setting. These four files and no other; unset, V6.6b's request.
        server/src/config.rs | server/src/main.rs | server/src/transcribe/groq.rs | server/tests/groq_adapter.rs) ;;
        *) fail "the server changed outside plan/route.rs, plan/mod.rs, plan/parse.rs and tests/common/plan.rs (locked, D-770): $path" ;;
      esac ;;
    *) fail "a server file was deleted or changed its type (locked, D-770): $path" ;;
  esac
done < <(git diff --no-renames --name-status "$BASE" -- server)
for path in $(git ls-files --others --exclude-standard -- server); do
  server_new "$path"
done

dsp_new() {
  case "$1" in
    crates/offcut-dsp/src/mix_config.rs | crates/offcut-dsp/src/mix.rs | crates/offcut-dsp/src/stereo_limit.rs) ;;
    crates/offcut-dsp/src/music_fit.rs | crates/offcut-dsp/src/sound_place.rs | crates/offcut-dsp/src/bed.rs) ;;
    crates/offcut-dsp/src/lra.rs) ;;
    crates/offcut-dsp/tests/*/*) fail "new file under offcut-dsp that is neither a named src/ file nor a test file in its tests/ (locked, D-770): $1" ;;
    crates/offcut-dsp/tests/*.rs) ;;
    *) fail "new file under offcut-dsp that is neither a named src/ file nor a test file in its tests/ (locked, D-770): $1" ;;
  esac
}
while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  case "$status" in
    A) dsp_new "$path" ;;
    M)
      case "$path" in
        crates/offcut-dsp/src/program.rs | crates/offcut-dsp/src/lib.rs | crates/offcut-dsp/Cargo.toml) ;; # added lines only: check 7
        *) fail "offcut-dsp changed outside src/lib.rs, src/program.rs and Cargo.toml (locked, D-770): $path" ;;
      esac ;;
    *) fail "an offcut-dsp file was deleted or changed its type (locked, D-770): $path" ;;
  esac
done < <(git diff --no-renames --name-status "$BASE" -- crates/offcut-dsp)
for path in $(git ls-files --others --exclude-standard -- crates/offcut-dsp); do
  dsp_new "$path"
done

while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  case "$status" in
    M) additive_only "$path" "offcut-detect: arms only, D-770" ;;
    *) fail "an offcut-detect file was added, deleted or changed its type (locked, D-770): $path" ;;
  esac
done < <(git diff --no-renames --name-status "$BASE" -- crates/offcut-detect)
for path in $(git ls-files --others --exclude-standard -- crates/offcut-detect); do
  fail "new file under offcut-detect (locked, D-770): $path"
done

# 5e. No .onnx file, tracked or untracked, outside the face model's folder
#     (V6.5 D-617, D-626, F-9).
for path in $(git ls-files --cached --others --exclude-standard -- '*.onnx' | grep -v '^web/public/models/face-v1/'); do
  fail "an .onnx file outside web/public/models/face-v1/: $path"
done

# 6. Goldens, snapshots and tests of the base (D-770, DC-39). The allow-list is
#    docs/v6.7/goldens-changed.md: a part-T prompt lists there, with its
#    reason, a V6.6b golden, snapshot, look spec or test (a file added after
#    d4db530) in the commit that changes it.
#    - A golden or snapshot of the base, changed or deleted: fails unless
#      listed, and always fails if it existed at d4db530 (V6.5.1's).
#    - A test of the base (tests/, tests-e2e/, *.test.ts(x), *.spec.ts):
#      deleted, as a golden; changed, added lines only (new cases, and D-769's
#      mechanical class) unless it is a V6.6b test listed there; one that
#      existed at d4db530 gains lines only, whatever the list says.
LISTED=()
if [ -f "$GOLDENS_CHANGED" ]; then
  while IFS= read -r path; do
    [ -n "$path" ] && LISTED+=("$path")
  done < <(tr -d '\015' < "$GOLDENS_CHANGED" | grep -E '^\| *`' | sed -E 's/^\| *`([^`]+)`.*/\1/')
else
  fail "the allow-list $GOLDENS_CHANGED does not exist"
fi
listed() {
  local l
  for l in "${LISTED[@]+"${LISTED[@]}"}"; do
    [ "$l" = "$1" ] && return 0
  done
  return 1
}
is_golden() {
  case "$1" in
    *.snap | *.png | fixtures/golden/*) return 0 ;;
    *) return 1 ;;
  esac
}
is_test() {
  case "$1" in
    */tests/* | tests/* | */tests-e2e/* | *.test.ts | *.test.tsx | *.spec.ts) return 0 ;;
    *) return 1 ;;
  esac
}
while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  if is_golden "$path"; then
    if git cat-file -e "$V651:$path" 2>/dev/null; then
      fail "a golden or snapshot of V6.5.1 (at $V651) changed or was deleted ($status): $path"
    elif ! listed "$path"; then
      fail "a golden or snapshot of the base changed or was deleted ($status) and is not in $GOLDENS_CHANGED: $path"
    fi
  elif is_test "$path"; then
    case "$status" in
      D)
        if git cat-file -e "$V651:$path" 2>/dev/null; then
          fail "a test of V6.5.1 (at $V651) was deleted: $path"
        elif ! listed "$path"; then
          fail "a test of the base was deleted and is not in $GOLDENS_CHANGED: $path"
        fi ;;
      M)
        if git cat-file -e "$V651:$path" 2>/dev/null || ! listed "$path"; then
          additive_only "$path" "a test of the base: added lines only unless a V6.6b test listed in $GOLDENS_CHANGED, D-770"
        fi ;;
      *) fail "a test of the base changed its type ($status): $path" ;;
    esac
  fi
done < <(git diff --no-renames --name-status --diff-filter=DMT "$BASE")

# 7. The additive check: a file in ADDITIVE may lose a line only if ALLOW has a
#    pattern for it. package.json is here so that the existing build:e2e*
#    lines cannot change (D-727). V6.6b's list, plus D-770's files and D-769's
#    mechanical class (the new member added, nothing else).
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
  crates/offcut-plan/src/catalog.rs crates/offcut-plan/src/prompt.rs
  crates/offcut-plan/src/validate.rs crates/offcut-plan/src/timemap.rs
  crates/offcut-scene/src/styles.rs crates/offcut-scene/src/motion.rs
  crates/offcut-scene/src/fonts.rs crates/offcut-scene/src/images.rs
  crates/offcut-render/src/composite.rs crates/offcut-render/src/layered.rs
  crates/offcut-render/src/blur.rs crates/offcut-render/src/video_pass.rs
  crates/offcut-dsp/src/program.rs
  # V6.7 (D-770)
  crates/offcut-api-types/src/plan.rs scripts/upload-assets.sh
  server/src/plan/route.rs server/src/plan/mod.rs
  web/src/usecases/control-preview.ts web/src/usecases/start-export.ts
  web/src/workers/render/export-loop.ts web/src/workers/render/export-job.ts
  web/src/usecases/review-update.ts
  web/src/state/export-store.ts web/src/ui/components/ExportProgress.tsx
  web/src/persistence/render-cache-repo.ts web/src/ui/components/EnhancePanel.tsx
  crates/offcut-dsp/src/lib.rs crates/offcut-dsp/Cargo.toml
  crates/offcut-scene/src/lib.rs
  # D-769's mechanical class
  web/src/config/features.test.ts server/tests/common/plan.rs
  crates/offcut-scene/src/summary.rs
)
for file in "${ADDITIVE[@]}"; do
  git cat-file -e "$BASE:$file" 2>/dev/null || fail "the gate's additive list names a path the base does not have: $file"
  [ -e "$file" ] || fail "a file of the additive list was deleted: $file"
  additive_only "$file" "additive, D-770"
done

# 8. Nothing private is tracked or staged, and the session runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (V6.4 D-596) and
#    no path under it is tracked or staged; the vision, look and sound builds'
#    folders are ignored too (V6.5 D-624, V6.6b D-659, D-727).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|dist-sound|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
git check-ignore -q web/dist-sound/x || fail "web/dist-sound/ is not git-ignored (D-727)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' ':!scripts/v67-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' -e '^scripts/v67-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
[ -z "$study_new" ] || fail "the study folder is named in a new file outside docs/: $study_new"

# 11. The Rust code is formatted (the SAB's "cargo fmt before every commit";
#     CI's `cargo fmt --check` stopped push 3's run, P345a).
cargo fmt --all --check > /dev/null 2>&1 || fail "cargo fmt --all --check: run cargo fmt ($(cargo fmt --all --check 2>&1 | grep -m1 '^Diff in'))"

if [ "$fails" -eq 0 ]; then
  echo "gate: ok"
  exit 0
fi
echo "gate: $fails failure(s)"
exit 1
