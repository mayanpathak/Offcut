#!/usr/bin/env bash
# V6.9's gate (docs/v6.9/v6.9implementation.md D-904, section 15.2; the SAB's
# gate in docs/v6.9/coding-promptsv6.9.md). From v68-gate.sh: three lists,
# frozen, additive and closed (checks 5 to 7).
# Run from the repository root before every commit: `bash scripts/v69-gate.sh`.
# Prints "gate: ok", or one line per failed check and exits 1. It never prints
# a secret: a key is read from .env by name into a variable and only searched
# for.

set -u

# V6.8's closing entry (plan section 1A, row 1), the commit v6.9-build starts
# from: every file that exists there is frozen, additive or closed.
BASE=389cdac

fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# A removed line of an additive file is allowed only by a pattern here. Each entry:
# "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
# A prompt that must remove a line adds its pattern here, with the D- or
# DC-number that allows it, in the same commit. Plan section 15.2's second
# table names every one that is known. Empty at the start of the release.
ALLOW=(
  # P418, the mechanical class (plan 15.2): the one literal that lists every flag gains the new one
  'web/src/config/features.test.ts|^    expect\(DEFAULTS\)\.toEqual\(\{ cloud_transcribe: true, .* layers: false, stock_broll: false \}\);$'  # D-922
  # P422, the mechanical class (plan 15.2): the generated type's closing line, after which `ai_meter` is added
  'web/src/gen/api.ts|^link_source\?: boolean, \};$'  # D-911
  # P431, shorts_prompt.rs (plan 15.2's row, section 11): six items become visible to the crate; no text changes
  'crates/offcut-plan/src/shorts_prompt.rs|^const PREAMBLE: &str = "\\$'  # section 11
  'crates/offcut-plan/src/shorts_prompt.rs|^const STYLES: &str = "\\$'  # section 11
  'crates/offcut-plan/src/shorts_prompt.rs|^const ROLES: &str = "\\$'  # section 11
  'crates/offcut-plan/src/shorts_prompt.rs|^fn rules\(\) -> Vec<String> \{$'  # section 11
  'crates/offcut-plan/src/shorts_prompt.rs|^fn clock\(ms: u32\) -> String \{$'  # section 11
  'crates/offcut-plan/src/shorts_prompt.rs|^fn seconds\(ms: u32\) -> String \{$'  # section 11
  # P430, the mechanical class (plan 15.2): the generated ShortsRequest's one line, which gains `wish?`
  'web/src/gen/domain.ts|^export type ShortsRequest = \{ duration: DurMs, sentences: Array<ShortsSentence>, want: number, \};$'  # D-920
  # P428, the mechanical class: the error codes' count test, 19 become 20 with audio_quota, and the generated union
  'crates/offcut-api-types/src/errors.rs|^    const CODES: \[&str; 19\] = \[$'  # D-921
  'crates/offcut-api-types/src/errors.rs|^            ApiErrorCode::Internal => 18,$'  # D-921
  'crates/offcut-api-types/src/errors.rs|^    fn api_error_code_has_19_snake_case_members\(\) \{$'  # D-921
  'web/src/gen/api.ts|^export type ApiErrorCode = .*"shorts_quota" \| "internal";$'  # D-921
  # P427, the mechanical class: the count of the types that cross the API gains AiLine and AiUsageResponse
  'crates/offcut-api-types/src/lib.rs|^        assert_eq!\(names\.len\(\), 70\);$'  # D-919
  # P426, /plan: the comparison and the "remaining" number by the switch (plan 15.2's row for route.rs)
  'server/src/plan/route.rs|^    if !quota::allows\(tier, used\) \{$'  # D-915
  'server/src/plan/route.rs|^        plans_remaining: quota::remaining\(tier, used\),$'  # D-915
  # P425, the two helpers gain the person, and `charge` becomes `charge_for` (plan 15.2's rows for both routes)
  'server/src/plan/shorts_route.rs|^        let output = call\(&state, &mut calls, month, deadline, sentences, request\)\.await\?;$'  # D-918
  'server/src/plan/shorts_route.rs|^            state\.plan\.cap\.charge\(&state\.db, month, usage\)\.await\?;$'  # D-918
  'server/src/plan/route.rs|^        let first = call\(&state, &mut calls, month, deadline, ask\(&note\)\)\.await;$'  # D-918
  'server/src/plan/route.rs|^                call\(&state, &mut calls, month, deadline, ask\(&note\)\)\.await\?$'  # D-918
  'server/src/plan/route.rs|^            state\.plan\.cap\.charge\(&state\.db, month, usage\)\.await\?;$'  # D-918
  # P424, /shorts: the video's grant decides only with the meter off, so its test follows the meter's in one chain
  'server/src/plan/shorts_route.rs|^    if !shorts_quota::allows\(tier, standing\) \{$'  # D-912
  # P429, transcribe-source.ts:20: the reason type gains the hours of video
  'web/src/usecases/transcribe-source.ts|^export type CloudPauseReason = "unavailable" \| "busy" \| "signed_out" \| "offline";$'  # D-917
  # P423, migration_rollback.rs:49-83 (not mechanical): the step back forgets versions 2 and 3, the made-up later version becomes 4
  'server/tests/migration_rollback.rs|^    assert_eq!\(versions\(&app\)\.await, \[1, 2\]\);$'  # DC-71
  'server/tests/migration_rollback.rs|^    // .+14\.4.s step: forget version 2, keep its tables\. V6\.1 then boots\.$'  # DC-71
  'server/tests/migration_rollback.rs|^    sqlx::query\("DELETE FROM _sqlx_migrations WHERE version = 2"\)$'  # DC-71
  'server/tests/migration_rollback.rs|^    // Forward again: 0002 runs a second time over its own tables\.$'  # DC-71
  'server/tests/migration_rollback.rs|^         VALUES \(3, .a later release., TRUE, .*$'  # DC-71
  'server/tests/migration_rollback.rs|^    assert_eq!\(versions\(&app\)\.await, \[1, 2, 3\]\);$'  # DC-71
  # P421, the stutter fix (plan 15.2's stutter row): the three calls of the source take lateUs, and every call site hands it on
  'web/src/workers/render/video-source.ts|^  frameAt\(t: TimeMs\): VideoFrame \| null \{$'  # D-908
  'web/src/workers/render/video-source.ts|^    const tUs = this\.#locate\(t\);$'  # D-908
  'web/src/workers/render/video-source.ts|^  async frameAtBlocking\(t: TimeMs\): Promise<VideoFrame> \{$'  # D-908
  'web/src/workers/render/video-source.ts|^      const tUs = this\.#locate\(t\);$'  # D-908
  'web/src/workers/render/video-source.ts|^  prefetch\(from: TimeMs\): void \{$'  # D-908
  'web/src/workers/render/video-source.ts|^      this\.#ask\(this\.#locate\(from\), PREVIEW_QUEUE\);$'  # D-908
  'web/src/workers/render/video-source.ts|^  #locate\(t: TimeMs\): number \{$'  # D-908
  'web/src/workers/render/video-source.ts|^      return position\.at \* 1000;$'  # D-908
  'web/src/workers/render/export-loop.ts|^      const frame = await timed\(clock, "decode", \(\) => a\.source\.frameAtBlocking\(recorded\(pos\)\)\);$'  # D-908
  'web/src/workers/render/preview-loop.ts|^      const decoded = source\.frameAt\(recorded\(pos\)\);$'  # D-908
  'web/src/workers/render/preview-job.ts|^    state\.source\.prefetch\(recorded\(pos\)\);$'  # D-908
  'web/src/workers/render/preview-job.ts|^  const frame = await state\.source\.frameAtBlocking\(recorded\(pos\)\);$'  # D-908
  'web/src/workers/render/preview-job.ts|^    state\.source\.prefetch\(recorded\(stoppedAt\)\);$'  # D-908
  'web/src/workers/render/with-assets.ts|^      frameAtBlocking: async \(at: TimeMs\) => \{$'  # D-908
  'web/src/workers/render/with-assets.ts|^        const frame = await source\.frameAtBlocking\(at\);$'  # D-908
  'web/vite.config.ts|^const RENDERER_FILES = \["src/wasm/pkg/render/offcut_render_bg\.wasm", "src/workers/render/export-loop\.ts", "src/workers/render/encoders\.ts"\];$'  # D-908
  # P421, the frames' class, by the founder's answer at P420's stop (D-954): the three expectations of "the export
  # on part files" that held the stutter's own frames, their comment, and the helper only they used
  'web/src/workers/render/export-loop.test.ts|^/\*\* The frame a file holds at time `atMs` inside it: the latest sample at or before\. \*/$'  # D-954
  'web/src/workers/render/export-loop.test.ts|^const frameOfFileAt = \(atMs: number\) => Math\.floor\(\(atMs \* 1000\) / FILE_FRAME_US\) \* FILE_FRAME_US;$'  # D-954
  'web/src/workers/render/export-loop.test.ts|^      return \{ file: Number\(at\.path\), us: frameOfFileAt\(at\.at\) \};$'  # D-954
  'web/src/workers/render/export-loop.test.ts|^      return \{ file: 0, us: frameOfFileAt\(t < 1_000 \? t : t \+ 3_000\) \};$'  # D-954
  'web/src/workers/render/export-loop.test.ts|^    // Every held frame is the frame shown at 999 ms \(the sample at 966,657 µs\), one object, drawn again\.$'  # D-954
  'web/src/workers/render/export-loop.test.ts|^    expect\(heldFrame\?\.timestamp\)\.toBe\(frameOfFileAt\(999\)\);$'  # D-954
  # P438 (D-923): the one rule of the wait in its two places, and the transcript screen's own button and line.
  'web/src/usecases/run-source-pipeline.ts|^    if \(!signal\.aborted && store\(\)\.status === "transcribed" && directs\(record\)\) \{$'  # D-923
  'web/src/usecases/continue-source.ts|^  if \(FEATURES\.director && \(newest\.stage !== "transcribed" \|\| directs\(newest\)\)\) \{$'  # D-923
  'web/src/ui/components/SourceTranscript.tsx|^  const offered = FEATURES\.director && transcribed;$'  # D-923
  # P440 (D-912): the ask id handed on: `requestShorts` gains a last, optional parameter, and `asked` gives it.
  'web/src/net/api-client.ts|^export function requestShorts\(body: ShortsRequest, source: string, signal: AbortSignal\): Promise<HttpResult<ShortsResponse>> \{$'  # D-912
  'web/src/usecases/request-shorts.ts|^    const sent = await Promise\.race\(\[requestShorts\(body, source, signal\), timedOut\]\);$'  # D-912
  # P440 (D-930, D-939; plan §6.4): the first request's branches: a wish goes to `askShorts` and to the asked check.
  'web/src/usecases/direct-source.ts|^    choice = await shortsFor\($'  # D-930
  'web/src/usecases/direct-source.ts|^  let check = await checked\(input, choice\.plan\);$'  # D-939
  # P441 (D-939): with the control on, a ready list with no short is the list page, not the empty screen.
  'web/src/ui/pages/LongPage.tsx|^    content = shortRows\.length === 0 \? <NoShorts /> : <ShortsPage appPath=\{appPath\} />;$'  # D-939
  # P444 (D-938): Open and "Start over" are held back also while a later batch asks or copies.
  'web/src/ui/pages/ShortsPage.tsx|^  const busy = exporting !== null && exporting\.phase !== "confirm" && exporting\.phase !== "done";$'  # D-938
  # P444 (D-929, DC-64): the file note chooses its words: with the control on, "Keep the original video if you want more shorts later."
  'web/src/ui/pages/ShortsPage.tsx|^          \{messages\.long\.stage\.copyingNote\}$'  # D-929
  # P444 (D-955): "Preparing the rest when you go back to all shorts." is not said while a later batch has paused the queue.
  'web/src/ui/pages/ShortsPage.tsx|^      \{lines\.paused \? <p className=\{long\.hint\}>\{shortsCopy\.paused\}</p> : null\}$'  # D-955
  # P447 (D-932): a row marked `picked` is the person's pick, not the rules': "Picked by you" in the why line, no "Picked without AI".
  'web/src/ui/components/ShortCard.tsx|^    rules: row\.spec\.source\.kind === "rules",$'  # D-932
  # P447 (D-932): the Regenerate button reads "Improve with AI" on a picked short whose stored plan is still the rules' marker.
  'web/src/ui/components/LatePlan.tsx|^          \{copy\.regenerate\}$'  # D-932
  # P447 (D-932): the same label, on the button a build without the finished look draws.
  'web/src/ui/components/PlanItemList.tsx|^        \{copy\.regenerate\}$'  # D-932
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
[ "$branch" = "v6.9-build" ] || fail "branch is '$branch', not v6.9-build"

# 2. No temporary zz- or zz_ file, tracked or not.
zz=$(git status --porcelain --untracked-files=all | grep -cE '(^|/| )zz[-_]')
[ "$zz" -eq 0 ] || fail "$zz zz-/zz_ file(s) in the tree"

# 3. No key in any tracked or untracked (not ignored) file: by pattern, and by
#    the exact values of the keys in .env, read by name and never printed. A
#    value under 20 characters is a local placeholder, not a key.
git grep -qE 'AIza[0-9A-Za-z_-]{35}' && fail "a Google API key pattern is in the tree"
git grep -qE 'gsk_[A-Za-z0-9]{20}' && fail "a Groq key pattern is in the tree"
git grep -qE '(^|[^A-Za-z0-9])sk-[0-9a-f]{32}' && fail "a DeepSeek key pattern is in the tree"
for name in PLAN_API_KEY TRANSCRIBE_API_KEY PIXABAY_API_KEY; do
  value=$(grep "^$name=" .env 2>/dev/null | head -n 1 | cut -d= -f2-)
  if [ "${#value}" -ge 20 ] && git grep -qF --untracked -e "$value" -- . ':!.env' ':!.env.deploy'; then
    fail "the value of $name appears in a file"
  fi
done
unset value

# 4. The keyed e2e build's variable is not left in the environment.
[ -z "${VITE_ENTITLEMENT_TEST_PUBLIC_KEY:-}" ] || fail "VITE_ENTITLEMENT_TEST_PUBLIC_KEY is set: unset it before committing"

# 5. The additive list (plan section 15.2, first table, file by file, in its
#    order): the existing files this release may add lines to. The last group
#    is the files only the second table or the mechanical class names: their
#    named lines change, each by its ALLOW row.
ADDITIVE=(
  # Types
  crates/offcut-types/src/lib.rs crates/offcut-types/src/shorts.rs
  crates/offcut-api-types/src/lib.rs crates/offcut-api-types/src/errors.rs
  crates/offcut-api-types/src/transcribe.rs crates/offcut-api-types/src/shorts.rs
  # Plan, wasm
  crates/offcut-plan/src/lib.rs crates/offcut-plan/src/shorts.rs
  crates/offcut-plan/src/shorts_request.rs crates/offcut-plan/src/shorts_prompt.rs
  crates/offcut-wasm-render/src/lib.rs
  # Server (server/.sqlx/ takes new files only: a changed one is closed, check 6)
  server/src/main.rs server/src/router.rs server/src/rate_limit.rs server/src/error.rs
  server/src/db/mod.rs server/src/account/export.rs server/src/plan/mod.rs
  server/src/plan/route.rs server/src/plan/shorts_route.rs server/src/plan/shorts_parse.rs
  server/src/plan/spend.rs server/src/transcribe/route.rs render.yaml
  # Worker
  web/src/workers/render.worker.ts web/src/workers/protocol.ts web/src/wasm/load-render.ts
  web/src/workers/render/video-source.ts web/src/workers/render/export-loop.ts
  web/src/workers/render/preview-loop.ts web/src/workers/render/preview-job.ts
  web/src/workers/render/with-assets.ts
  # Page, data
  web/src/config/features.ts web/src/state/shorts-store.ts web/src/persistence/schema.ts
  web/src/persistence/shorts-repo.ts web/src/net/api-client.ts web/src/net/http.ts
  # Page, steps
  web/src/usecases/direct-source.ts web/src/usecases/request-shorts.ts
  web/src/usecases/request-plan.ts web/src/usecases/run-source-pipeline.ts
  web/src/usecases/continue-source.ts web/src/usecases/transcribe-source.ts
  web/src/usecases/import-source.ts
  # P451 (D-956; the founder at CP 1): a file plan 15.2 does not name gains added lines only: the queue's timing
  # event is not made for a short picked by hand
  web/src/usecases/prepare-shorts.ts
  # Page, screens
  web/src/ui/pages/LongPage.tsx web/src/ui/pages/ShortsPage.tsx web/src/ui/pages/AccountPage.tsx
  web/src/ui/pages/LegalPage.tsx web/src/ui/components/SourceGate.tsx
  web/src/ui/components/SourceTranscript.tsx web/src/ui/components/SourceProgress.tsx
  web/src/ui/components/LinkBox.tsx web/src/ui/components/ShortCard.tsx
  web/src/ui/components/ExportShortsBar.tsx web/src/ui/components/PlanItemList.tsx
  web/src/ui/components/LatePlan.tsx web/src/ui/components/WhatLeavesTable.tsx
  web/src/ui/styles/panel.module.css
  # Build, tests' helpers
  package.json web/playwright.config.ts web/vite.config.ts .gitignore web/eslint.layers.js
  web/src/gen/api.ts web/src/gen/domain.ts web/tests-e2e/helpers/fake-api.ts
  # Only the second table or the mechanical class names these: the flag list;
  # the fourth literal that builds a ShortsRequest; the seed rows and match
  # arms for the two new tables; the marker words; migration_rollback.rs:49-83
  web/src/config/features.test.ts server/tests/common/shorts.rs
  web/src/workers/render/export-loop.test.ts
  server/tests/account_export.rs server/tests/account_delete.rs
  server/tests/log_redaction.rs server/tests/migration_rollback.rs
)
is_additive() {
  local file
  for file in "${ADDITIVE[@]}"; do
    [ "$file" = "$1" ] && return 0
  done
  return 1
}
for file in "${ADDITIVE[@]}"; do
  git cat-file -e "$BASE:$file" 2>/dev/null || fail "the gate's additive list names a path the base does not have: $file"
  if [ -e "$file" ]; then
    additive_only "$file" "additive, plan 15.2"
  else
    fail "a file of the additive list was deleted: $file"
  fi
done

# 6. Frozen and closed (plan 15.2): no other file that exists at the base may
#    differ, staged or not.
#    - Frozen: every golden, snapshot, fixture, spec and test.
#    - Closed: every other file under crates/, server/, web/src/,
#      web/tests-e2e/, scripts/ and .github/, and the dependency files (the
#      release adds no dependency: plan section 3).
is_frozen() {
  case "$1" in
    fixtures/* | */tests/* | web/tests-e2e/* | *.snap | *.test.ts | *.test.tsx | *.spec.ts) return 0 ;;
    *) return 1 ;;
  esac
}
is_closed() {
  case "$1" in
    crates/* | server/* | web/src/* | web/tests-e2e/* | scripts/* | .github/*) return 0 ;;
    Cargo.toml | Cargo.lock | deny.toml | pnpm-lock.yaml | web/package.json) return 0 ;;
    *) return 1 ;;
  esac
}
while IFS=$'\t' read -r status path; do
  [ -z "$path" ] && continue
  is_additive "$path" && continue
  if is_frozen "$path"; then
    fail "frozen file changed ($status): $path"
  elif is_closed "$path"; then
    fail "closed file changed ($status): $path"
  fi
done < <(git -c core.quotePath=false diff --no-renames --name-status --diff-filter=DMT "$BASE")

# 7. The nine closed crates (plan 15.2; the SAB, point 3) gain no file either:
#    offcut-scene is closed in this release. One open crate gains files only
#    where the plan puts them: offcut-plan's three new sources, tests and
#    snapshots.
CLOSED_CRATES=(
  crates/offcut-render crates/offcut-scene crates/offcut-dsp crates/offcut-mp4
  crates/offcut-detect crates/offcut-text crates/offcut-entitlement crates/offcut-vision
  crates/offcut-wasm-core
)
new_files() {
  git diff --no-renames --name-only --diff-filter=A "$BASE" -- "$@"
  git ls-files --others --exclude-standard -- "$@"
}
while IFS= read -r path; do
  [ -z "$path" ] || fail "new file in a closed crate: $path"
done < <(new_files "${CLOSED_CRATES[@]}")
while IFS= read -r path; do
  case "$path" in
    "" | crates/offcut-plan/src/shorts_asked.rs | crates/offcut-plan/src/shorts_pick.rs) ;;
    crates/offcut-plan/src/shorts_prompt_wish.rs | crates/offcut-plan/tests/* | crates/offcut-plan/*.snap) ;;
    *) fail "new file outside the places of plan 15.2: $path" ;;
  esac
done < <(new_files crates/offcut-plan)

# 7b. No .onnx file, tracked or untracked, outside the face model's folder
#     (V6.5 D-617, D-626, F-9).
for path in $(git ls-files --cached --others --exclude-standard -- '*.onnx' | grep -v '^web/public/models/face-v1/'); do
  fail "an .onnx file outside web/public/models/face-v1/: $path"
done

# 8. Nothing private is tracked or staged, and the session runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (V6.4 D-596) and
#    no path under it is tracked or staged; the vision, look and sound builds'
#    folders are ignored too (V6.5 D-624, V6.6b D-659, V6.7 D-727), and so are
#    the link build's (DC-42), the layers build's (V6.8 D-844) and the
#    control build's (V6.9 D-922).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|dist-sound|dist-link|dist-layers|dist-control|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
#    The V6.9 runner under any other name, by its first line (whole: the
#    prompts file quotes its beginning).
runner_text=$(git grep -lF --untracked -e '# V6.9 batch runner (Offcut) — read this' -- . ':!scripts/v69-gate.sh' || true)
[ -z "$runner_text" ] || fail "the session runner's text is in the repo: $runner_text"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
git check-ignore -q web/dist-sound/x || fail "web/dist-sound/ is not git-ignored (D-727)"
git check-ignore -q web/dist-link/x || fail "web/dist-link/ is not git-ignored (DC-42)"
git check-ignore -q web/dist-layers/x || fail "web/dist-layers/ is not git-ignored (D-844)"
git check-ignore -q web/dist-control/x || fail "web/dist-control/ is not git-ignored (D-922)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' ':!scripts/v67-gate.sh' ':!scripts/link-gate.sh' ':!scripts/v68-gate.sh' ':!scripts/v69-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' -e '^scripts/v67-gate.sh$' -e '^scripts/link-gate.sh$' -e '^scripts/v68-gate.sh$' -e '^scripts/v69-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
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
