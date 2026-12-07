#!/usr/bin/env bash
# The V6.6b gate (docs/v6.6b/v6.6bimplementation.md D-653, §2.9; the SAB's gate
# in coding-promptsv6.6b.md). From v651-gate.sh. Run from the repository root
# before every commit: `bash scripts/v66b-gate.sh`. Prints "gate: ok", or one
# line per failed check and exits 1. It never prints a secret: a key is read
# from .env by name into a variable and only searched for.

set -u

BASE=d4db530
# The kit is outside the repository (D-649). P290 writes mechanical.md there:
# the list of existing files that P292 widens with the new member names (F-3).
KIT=${V66B_KIT:-/c/Users/Mayan/v6.6b-review/kit}
MECHANICAL="$KIT/mechanical.md"
# The SHA-256 of mechanical.md, set by the prompt that first edits a file it
# names (P292), so that the list cannot change unseen afterwards. Set in P292;
# a prompt that must change the list sets the new value in the same commit.
MECHANICAL_SHA256="78be16507f01fcba2da4b6ff0941ad0318eee640657a8e5e0ede0e0dc6a450d8"

fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# A removed line is allowed only by a pattern here. Each entry:
# "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
# A prompt that must remove a line of an additive file (check 7), of a
# names-only file (5d) or of a file of the mechanical list (5f) adds its
# pattern here, with the D-number, DC or F-number that allows it, in the same
# commit. Empty at the start of V6.6b.
ALLOW=(
  # P291, D-673: the pipeline's one `setScene` hands the worker the edit as this build draws it
  # (`edit` became `edit: drawnEdit(edit)`). The file is on the mechanical list for its `switch`.
  'web/src/usecases/pipeline-steps.ts|^    await pool\.render\.setScene\(\{ transcript, plan, edit, timeMap, profile: "preview", \.\.\.\(cuts && \{ appliedCuts: applied \}\), \.\.\.\(frame !== undefined && \{ frame \}\) \}\),$'  # D-673
  # P292, F-3: the count of `EventParams`' arms in the generated TypeScript grew from 9 to 20
  # with the eleven kinds (a count literal of the mechanical class; mechanical.md lists it).
  'crates/offcut-types/src/events.rs|^        assert_eq!\(ts\.matches\(r#""kind": "#\)\.count\(\), 9, "\{ts\}"\);$'  # F-3
  # P299, D-667: NumberReveal's count-up is shared with NumberMoment, not copied: its body is now
  # `count_up_over(value, easing, ms)` and `count_up` calls it with `COUNT_UP_MS`, so this one
  # line reads `ms`. What NumberReveal draws is unchanged (its tests, snapshots and goldens).
  'crates/offcut-scene/src/events/number_reveal.rs|^    let frames = \(COUNT_UP_MS \* OUTPUT_FPS\)\.div_ceil\(1_000\);$'  # D-667
  # P305, F-3 and the founder's answer B3-Q4: the end of the fonts' list in V6.5.1's own test.
  # Keys 5 to 8 exist now (D-677), so "no key 5" reads "no key 9"; nothing else of the test moved.
  'crates/offcut-scene/src/fonts.rs|^        assert!\(fonts\.get\(FontKey\(5\)\)\.is_none\(\)\);$'  # F-3
  # P306, D-675: `build_scene`'s one chunking call became the `Lines` arm of `match style.paging`
  # (the same expression, token for token); `Words { max }` calls `paging::chunk_words`.
  'crates/offcut-scene/src/lib.rs|^    let mut chunks = captions::chunk_at_joins\(&words, sentences, look, block, \(&punches, &joins\)\)\?;$'  # D-675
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

# The mechanical list (F-3, §2.9): every repository path mechanical.md names.
# Read once; empty while the file does not exist (before P290).
MECH=()
if [ -f "$MECHANICAL" ]; then
  while IFS= read -r path; do
    [ -n "$path" ] && MECH+=("$path")
  done < <(tr -d '\015' < "$MECHANICAL" | grep -oE '(crates|server|web|scripts)/[A-Za-z0-9_./-]+\.(rs|tsx|ts|mjs)' | sort -u)
  if [ -n "$MECHANICAL_SHA256" ]; then
    sha_now=$(sha256sum "$MECHANICAL" | cut -d' ' -f1)
    [ "$sha_now" = "$MECHANICAL_SHA256" ] || fail "mechanical.md is not the list the gate pins (its SHA-256 changed)"
    unset sha_now
  fi
elif [ -n "$MECHANICAL_SHA256" ]; then
  fail "the gate pins mechanical.md but $MECHANICAL does not exist"
fi
in_mech() {
  local m
  for m in "${MECH[@]+"${MECH[@]}"}"; do
    [ "$m" = "$1" ] && return 0
  done
  return 1
}

# 1. The branch.
branch=$(git branch --show-current)
[ "$branch" = "v6.6b-build" ] || fail "branch is '$branch', not v6.6b-build"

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

# 5. Frozen (§2.9): no change against the base, staged or not, and no new file
#    in a frozen folder. V6.5.1's list, timemap_identity.rs (its one-off
#    allowance is part of the base now), and V6.5's own proofs: the four
#    vision specs, framed, staged, staged_parity, face_zones, layered, stage.
#    A frozen file that mechanical.md names is not exempt from anything but
#    this check's "no change at all": check 5f holds it to added lines only
#    (F-3: the new member names, nothing else).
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
)
for path in "${FROZEN[@]}"; do
  # fixtures/cloud is not in the base (V6.4's list carried it): it stays in
  # the list so that no file can appear there.
  [ "$path" = "fixtures/cloud" ] && continue
  git cat-file -e "$BASE:$path" 2>/dev/null || fail "the gate's frozen list names a path the base does not have: $path"
done
for path in $(git diff --no-renames --name-only "$BASE" -- "${FROZEN[@]}"); do
  in_mech "$path" && continue
  fail "frozen file changed: $path"
done
for path in $(git ls-files --others --exclude-standard -- "${FROZEN[@]}"); do
  fail "new file in a frozen path: $path"
done

# 5d. Locked (§2.9). The gate refuses any difference from the base in:
#     - crates/offcut-entitlement, whole;
#     - the Director's files: shorts.rs, shorts_prompt.rs, shorts_request.rs
#       and server/src/plan/shorts_*.rs (the last through the server's rule);
#       shorts_rules.rs may gain lines only (P292's arms);
#     - server/: only src/plan/route.rs and src/plan/parse.rs may change
#       (P294), and the only new files are test files in server/tests/;
#     - crates/offcut-dsp: only src/program.rs and src/lib.rs may change, by
#       added lines only (P314; a re-export), and the only new files are test
#       files in its tests/;
#     - crates/offcut-detect: no new file; a file may gain lines only (P292).
for path in $(git diff --no-renames --name-only "$BASE" -- crates/offcut-entitlement); do
  fail "offcut-entitlement changed (locked, §2.9): $path"
done
for path in $(git ls-files --others --exclude-standard -- crates/offcut-entitlement); do
  fail "new file under offcut-entitlement (locked, §2.9): $path"
done

DIRECTOR=(crates/offcut-plan/src/shorts.rs crates/offcut-plan/src/shorts_prompt.rs crates/offcut-plan/src/shorts_request.rs)
for path in "${DIRECTOR[@]}" crates/offcut-plan/src/shorts_rules.rs; do
  git cat-file -e "$BASE:$path" 2>/dev/null || fail "the gate names a Director file the base does not have: $path"
done
for path in $(git diff --no-renames --name-only "$BASE" -- "${DIRECTOR[@]}"); do
  fail "a Director file changed (locked, §2.9): $path"
done
additive_only crates/offcut-plan/src/shorts_rules.rs "the Director's rules: arms only, §2.9"

while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  case "$status" in
    A)
      case "$path" in
        server/tests/*/*) fail "new file under server/ that is not a test file in server/tests/ (locked, §2.9): $path" ;;
        server/tests/*.rs) ;;
        *) fail "new file under server/ that is not a test file in server/tests/ (locked, §2.9): $path" ;;
      esac ;;
    M)
      case "$path" in
        server/src/plan/route.rs | server/src/plan/parse.rs) ;;
        *) fail "the server changed outside plan/route.rs and plan/parse.rs (locked, §2.9): $path" ;;
      esac ;;
    *) fail "a server file was deleted or changed its type (locked, §2.9): $path" ;;
  esac
done < <(git diff --no-renames --name-status "$BASE" -- server)
for path in $(git ls-files --others --exclude-standard -- server); do
  case "$path" in
    server/tests/*/*) fail "new file under server/ that is not a test file in server/tests/ (locked, §2.9): $path" ;;
    server/tests/*.rs) ;;
    *) fail "new file under server/ that is not a test file in server/tests/ (locked, §2.9): $path" ;;
  esac
done

while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  case "$status" in
    A)
      case "$path" in
        crates/offcut-dsp/tests/*/*) fail "new file under offcut-dsp that is not a test file in its tests/ (locked, §2.9): $path" ;;
        crates/offcut-dsp/tests/*.rs) ;;
        *) fail "new file under offcut-dsp that is not a test file in its tests/ (locked, §2.9): $path" ;;
      esac ;;
    M)
      case "$path" in
        crates/offcut-dsp/src/program.rs | crates/offcut-dsp/src/lib.rs) additive_only "$path" "offcut-dsp: added lines only, §2.9" ;;
        *) fail "offcut-dsp changed outside src/program.rs and src/lib.rs (locked, §2.9): $path" ;;
      esac ;;
    *) fail "an offcut-dsp file was deleted or changed its type (locked, §2.9): $path" ;;
  esac
done < <(git diff --no-renames --name-status "$BASE" -- crates/offcut-dsp)
for path in $(git ls-files --others --exclude-standard -- crates/offcut-dsp); do
  case "$path" in
    crates/offcut-dsp/tests/*/*) fail "new file under offcut-dsp that is not a test file in its tests/ (locked, §2.9): $path" ;;
    crates/offcut-dsp/tests/*.rs) ;;
    *) fail "new file under offcut-dsp that is not a test file in its tests/ (locked, §2.9): $path" ;;
  esac
done

while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  case "$status" in
    M) additive_only "$path" "offcut-detect: arms only, §2.9" ;;
    *) fail "an offcut-detect file was added, deleted or changed its type (locked, §2.9): $path" ;;
  esac
done < <(git diff --no-renames --name-status "$BASE" -- crates/offcut-detect)
for path in $(git ls-files --others --exclude-standard -- crates/offcut-detect); do
  fail "new file under offcut-detect (locked, §2.9): $path"
done

# 5e. No .onnx file, tracked or untracked, outside the face model's folder
#     (V6.5 D-617, D-626, F-9).
for path in $(git ls-files --cached --others --exclude-standard -- '*.onnx' | grep -v '^web/public/models/face-v1/'); do
  fail "an .onnx file outside web/public/models/face-v1/: $path"
done

# 5f. The mechanical class (F-3, §2.9): each file mechanical.md names exists
#     at the base and may differ from it by added lines only (the new member
#     names in an existing match or list). A count literal that grows is a
#     changed line: its pattern goes in ALLOW, with F-3 named, in P292.
for path in "${MECH[@]+"${MECH[@]}"}"; do
  if ! git cat-file -e "$BASE:$path" 2>/dev/null; then
    fail "mechanical.md names a path the base does not have: $path"
    continue
  fi
  [ -e "$path" ] || fail "a file of the mechanical list was deleted: $path"
  additive_only "$path" "the mechanical class: names only, F-3"
done

# 6. No golden or snapshot that exists at the base is modified or deleted.
for path in $(git diff --no-renames --name-only --diff-filter=D "$BASE" -- '*.snap' '*.png' fixtures/golden); do
  fail "golden or snapshot of the base deleted: $path"
done
for path in $(git diff --no-renames --name-only --diff-filter=M "$BASE" -- '*.snap' '*.png' fixtures/golden); do
  fail "golden or snapshot of the base changed: $path"
done

# 7. The additive check: a file in ADDITIVE may lose a line only if ALLOW has a
#    pattern for it. package.json is here so that the lines of build:e2e,
#    build:e2e:flags and build:e2e:vision cannot change (D-659).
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
)
for file in "${ADDITIVE[@]}"; do
  git cat-file -e "$BASE:$file" 2>/dev/null || fail "the gate's additive list names a path the base does not have: $file"
  [ -e "$file" ] || fail "a file of the additive list was deleted: $file"
  additive_only "$file" "additive, §2.9"
done

# 8. Nothing private is tracked or staged, and the session runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (V6.4 D-596) and
#    no path under it is tracked or staged; the vision build's and the look
#    build's folders are ignored too (V6.5 D-624, D-659).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
[ -z "$study_new" ] || fail "the study folder is named in a new file outside docs/: $study_new"

if [ "$fails" -eq 0 ]; then
  echo "gate: ok"
  exit 0
fi
echo "gate: $fails failure(s)"
exit 1
