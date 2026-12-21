#!/usr/bin/env bash
# V6.8's gate (docs/v6.8/v6.8implementation.md D-834, section 15.2; the SAB's
# gate in docs/v6.8/coding-promptsv6.8.md). From link-gate.sh: three lists,
# frozen, additive and closed (checks 5 to 7).
# Run from the repository root before every commit: `bash scripts/v68-gate.sh`.
# Prints "gate: ok", or one line per failed check and exits 1. It never prints
# a secret: a key is read from .env by name into a variable and only searched
# for.

set -u

# The reload fix (plan section 1A, row 3), the commit v6.8-build starts from:
# every file that exists there is frozen, additive or closed.
BASE=08cade4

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
  # P385, the mechanical class (plan 2.10): the one literal that lists every flag gains the two new ones
  'web/src/config/features.test.ts|^    expect\(DEFAULTS\)\.toEqual\(\{ cloud_transcribe: true, .* music: false, link_source: false \}\);$'  # D-840, D-841
  # P387, plan 6.3: scene_api.rs has no line free, so highlighted() moved, unchanged, to layers_api.rs
  'crates/offcut-wasm-render/src/scene_api.rs|^    #\[serde\(default = "highlighted"\)\]$'  # D-845
  'crates/offcut-wasm-render/src/scene_api.rs|^/// `EditState`.s default for `highlight_numbers`, read from its one home\.$'  # D-845
  'crates/offcut-wasm-render/src/scene_api.rs|^fn highlighted\(\) -> bool \{$'  # D-845
  'crates/offcut-wasm-render/src/scene_api.rs|^    EditState::default\(\)\.highlight_numbers$'  # D-845
  'crates/offcut-wasm-render/src/scene_api.rs|^\}?$'  # D-845: that function's closing brace and the blank line after it
  # P387, generated: the closing brace of EditState follows its last member, which is no longer `sound`
  'web/src/gen/domain.ts|^sound\?: Sound, \};$'  # D-845, DC-46
  # P391, plan 6.4: the table given to serveWorker is the counted one
  'web/src/workers/render.worker.ts|^serveWorker\(handlers, \{$'  # D-838
  # P392, plan 6.4: the loops' two type lines each, from the class to the members used; what is given to runExport
  'web/src/workers/render/export-loop.ts|^  session: RenderSession;$'  # D-838
  'web/src/workers/render/export-loop.ts|^  source: VideoSource;$'  # D-838
  'web/src/workers/render/preview-loop.ts|^  session: RenderSession,$'  # D-838
  'web/src/workers/render/preview-loop.ts|^  source: VideoSource,$'  # D-838
  'web/src/workers/render/export-job.ts|^    session,$'  # D-838
  'web/src/workers/render/export-job.ts|^    source: state\.source,$'  # D-838
  # P393, plan 6.4 and 6.3: what is given to runPreview; the paused draw's one call; brollRoom beside a play
  'web/src/workers/render/preview-job.ts|^    state\.session,$'  # D-838
  'web/src/workers/render/preview-job.ts|^    state\.source,$'  # D-838
  'web/src/workers/render/preview-job.ts|^  state\.session\.render_frame\(frame, position\);$'  # D-838
  'web/src/workers/render.worker.ts|^  duringPreview: \["previewClock", "previewPause", "previewSeek", "hitTest"\],$'  # D-838
  # P396, plan 4 and 15.2: line 5's two imports become one, from eslint.layers.js
  'web/eslint.config.js|^import \{ LINK_FETCH_FILES \} from "\./eslint\.link\.js"; import \{ soundPolicies \} from "\./eslint\.sound\.js"; //.*$'  # plan 15.2's row
  # P399, plan 6.4 and 15.2: an export that showed the speaker instead of a B-roll is not kept
  'web/src/usecases/start-export.ts|^  if \(key !== null && !sound\.fallback\) \{$'  # D-861
  # P402, DC-49: the security header's one line; the host check's comparison, message and result; the two lines of
  # landing.spec.ts that list the header's hosts
  'web/vercel.json|^      \{ "key": "Content-Security-Policy",      "value": "default-src '\''none'\''; script-src '\''self'\'' '\''wasm-unsafe-eval'\''; worker-src '\''self'\''; style-src '\''self'\''; font-src '\''self'\''; img-src '\''self'\'' data: blob:; media-src '\''self'\'' blob: https://pub-f3fc62bf02b24aa59053b79f34d13f56\.r2\.dev; connect-src '\''self'\'' https://pub-f3fc62bf02b24aa59053b79f34d13f56\.r2\.dev http://127\.0\.0\.1:38917 http://127\.0\.0\.1:41873 http://127\.0\.0\.1:46391; base-uri '\''none'\''; form-action '\''none'\''; frame-ancestors '\''none'\''" \},$'  # DC-49
  'scripts/check-hosts.mjs|^//     \(docs/link D-784, DC-41\);$'  # DC-49
  'scripts/check-hosts.mjs|^const allowedHosts = \[assetOrigin, \.\.\.HELPER_ORIGINS\];$'  # DC-49
  'scripts/check-hosts.mjs|^      `but it must name exactly \$\{allowedHosts\.join\(", "\)\} \(VITE_ASSET_BASE_URL'\''s host and the Offcut Helper'\''s addresses\)\.`,$'  # DC-49
  'scripts/check-hosts.mjs|^console\.log\(`check-hosts: ok\. \$\{files\.length\} files in web/dist; the only host is \$\{assetOrigin\}, the same as in the CSP, which also names the Offcut Helper'\''s \$\{HELPER_ORIGINS\.length\} addresses on this computer\.`\);$'  # DC-49
  'web/tests-e2e/landing.spec.ts|^  expect\(\[\.\.\.allowed\]\.slice\(2\)\)\.toEqual\(\[\.\.\.HELPER_ORIGINS\]\);$'  # DC-49
  'web/tests-e2e/landing.spec.ts|^  expect\(assetHosts\.slice\(1\)\)\.toEqual\(\[\.\.\.HELPER_ORIGINS\]\); // DC-41: the helper, on the person'\''s own computer$'  # DC-49
  # P403b, CI-1 (the founder, 2026-12-21): the smoke test also searches the scripts the first one imports statically
  'web/tests-e2e/landing.spec.ts|^    const source = await \(await fetch\(scriptUrl\)\)\.text\(\);$'  # CI-1
  'web/tests-e2e/landing.spec.ts|^    const path = /\\/assets\\/\[\\w-\]\+\\\.wasm/\.exec\(source\)\?\.\[0\];$'  # CI-1
  # P404, the mechanical class (plan 2.10): the generated closing braces of PlanRequest and PlanResponse
  # follow their last member, which is no longer `music`; the count of the API's declared types
  'web/src/gen/api.ts|^music\?: MusicAsk, \};$'  # DC-48
  'web/src/gen/api.ts|^music\?: MusicAnswer, \};$'  # DC-48
  'crates/offcut-api-types/src/lib.rs|^        assert_eq!\(names\.len\(\), 66\);$'  # DC-48
  # P405, plan 15.2: the first answer may be replaced by the ask without `broll`; the step down to catalog 2
  # drops `broll`; the pipeline's edit takes the AI's B-rolls after the plan is chosen
  'web/src/usecases/request-plan-tries.ts|^      const asked = await Promise\.race\(\[requestPlanLook\(body, signal, left\), timedOut\]\);$'  # D-872
  'web/src/usecases/request-plan-tries.ts|^      const sent = refusedTheLook\(first, body\) \? await Promise\.race\(\[requestPlan\(\{ \.\.\.body, catalog: CATALOG_VERSION \}, signal\), timedOut\]\) : first;$'  # D-872
  'web/src/usecases/pipeline-steps.ts|^  const edit = speech\?\.edit \?\? p\.edit;$'  # plan 6.6
  # P406, plan 15.2: replacePlan and putPlan take the AI's B-rolls; regenerate's two calls; editedByPerson
  'web/src/usecases/review-update.ts|^export function replacePlan\(plan: EditPlan\): Promise<boolean> \{$'  # D-877
  'web/src/usecases/review-update.ts|^  const run = inFlight\.then\(\(\) => putPlan\(plan\)\);$'  # D-877
  'web/src/usecases/review-update.ts|^async function putPlan\(plan: EditPlan\): Promise<boolean> \{$'  # D-877
  'web/src/usecases/regenerate-plan.ts|^    if \(!\(await replacePlan\(model\)\)\) \{$'  # D-877
  'web/src/usecases/regenerate-plan.ts|^  if \(!\(await replacePlan\(late\.plan\)\)\) \{$'  # D-877
  'web/src/usecases/regenerate-plan.ts|^  return Object\.keys\(edit\.word_edits\)\.length > 0 \|\| Object\.keys\(edit\.event_overrides\)\.length > 0 \|\| \(edit\.cut_restores\?\.length \?\? 0\) > 0;$'  # D-877
  # P406, D-883: the late plan's three type lines and its value carry the AI's B-rolls
  'web/src/state/late-plan-store.ts|^  offered\?: \{ plan: EditPlan; extras: PlanExtras; music\?: MusicAnswer \};$'  # D-883
  'web/src/usecases/regenerate-plan.ts|^async function swapIn\(clipId: ClipId, late: \{ plan: EditPlan; extras: PlanExtras; music\?: MusicAnswer \}, requestedAt: number\): Promise<boolean> \{$'  # D-883
  'web/src/usecases/regenerate-plan.ts|^  late: \{ plan: EditPlan; extras: PlanExtras; music\?: MusicAnswer \},$'  # D-883
  'web/src/usecases/regenerate-plan.ts|^  const late = checked === undefined \? undefined : \{ \.\.\.checked, \.\.\.musicKept\(choice\) \};$'  # D-883
  # P410, plan 6.2: the body of sound_cues asks the layers
  'crates/offcut-wasm-render/src/sound_api.rs|^        to_js\(&cues_of\(self\.scene\.as_ref\(\)\)\)$'  # DC-59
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
[ "$branch" = "v6.8-build" ] || fail "branch is '$branch', not v6.8-build"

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

# 5. The additive list (plan section 15.2, first table, in its order): the
#    existing files this release may add lines to. The last group is the files
#    the second table and the mechanical class (section 2.10) name and the first
#    does not; the two frame loops are not in it: P391 opens them for their two
#    type lines each, and it did in P392.
ADDITIVE=(
  # Types
  crates/offcut-types/src/lib.rs crates/offcut-types/src/edit.rs
  crates/offcut-api-types/src/plan.rs crates/offcut-api-types/src/lib.rs
  # Plan, scene (offcut-scene: one `mod` line)
  crates/offcut-plan/src/lib.rs crates/offcut-scene/src/lib.rs
  # Wasm
  crates/offcut-wasm-render/src/lib.rs crates/offcut-wasm-render/src/session.rs
  crates/offcut-wasm-render/src/scene_api.rs crates/offcut-wasm-render/src/sound_api.rs
  # Server
  server/src/lib.rs server/src/main.rs server/src/router.rs server/src/rate_limit.rs
  server/src/plan/mod.rs server/src/plan/route.rs render.yaml
  # Worker
  web/src/workers/render.worker.ts web/src/workers/render/export-job.ts
  web/src/workers/render/preview-job.ts web/src/workers/protocol.ts web/src/wasm/load-render.ts
  web/src/workers/render/preview-loop.ts web/src/workers/render/export-loop.ts
  # Page, data
  web/src/config/features.ts web/src/state/clip-store.ts web/src/state/history.ts
  web/src/state/late-plan-store.ts web/src/persistence/schema.ts web/src/persistence/db.ts
  web/src/persistence/opfs.ts web/src/net/api-client.ts
  # Page, steps
  web/src/usecases/look-defaults.ts web/src/usecases/start-short.ts web/src/usecases/pipeline-steps.ts
  web/src/usecases/request-plan.ts web/src/usecases/request-plan-tries.ts
  web/src/usecases/regenerate-plan.ts web/src/usecases/review-update.ts
  web/src/usecases/start-export.ts web/src/usecases/delete-account.ts web/src/usecases/dev-faults.ts
  # Page, screens
  web/src/ui/dev-hooks.ts web/src/ui/pages/LongPage.tsx web/src/ui/pages/AccountPage.tsx
  web/src/ui/pages/LegalPage.tsx web/src/ui/pages/ShortsPage.tsx web/src/ui/components/CaptionEditor.tsx
  web/src/ui/components/CaptionWordControls.tsx web/src/ui/components/PlanItemList.tsx
  web/src/ui/components/PreviewGestures.tsx web/src/ui/components/WhatLeavesTable.tsx
  # Build
  package.json web/playwright.config.ts .gitignore web/vercel.json scripts/check-hosts.mjs
  web/eslint.config.js web/src/gen/api.ts web/src/gen/domain.ts bench/device-bench.ts
  # The second table and the mechanical class: files whose named lines change, each by its ALLOW row
  web/src/config/features.test.ts web/tests-e2e/landing.spec.ts server/tests/common/plan.rs
  # AA-2 (plan 18.1, P412): the old walk names the stock search route, by one added line
  server/tests/no_media_routes.rs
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

# 7. The eight closed crates (plan 15.2; the SAB, point 3) gain no file either,
#    and two open ones gain files only where the plan puts them: offcut-scene
#    under src/layers/ and tests/, offcut-plan prompt_broll.rs, tests and
#    snapshots.
CLOSED_CRATES=(
  crates/offcut-render crates/offcut-dsp crates/offcut-mp4 crates/offcut-detect
  crates/offcut-text crates/offcut-entitlement crates/offcut-vision crates/offcut-wasm-core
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
    "" | crates/offcut-scene/src/layers/* | crates/offcut-scene/tests/*) ;;
    crates/offcut-plan/src/prompt_broll.rs | crates/offcut-plan/tests/* | crates/offcut-plan/*.snap) ;;
    *) fail "new file outside the places of plan 15.2: $path" ;;
  esac
done < <(new_files crates/offcut-scene crates/offcut-plan)

# 7b. No .onnx file, tracked or untracked, outside the face model's folder
#     (V6.5 D-617, D-626, F-9).
for path in $(git ls-files --cached --others --exclude-standard -- '*.onnx' | grep -v '^web/public/models/face-v1/'); do
  fail "an .onnx file outside web/public/models/face-v1/: $path"
done

# 8. Nothing private is tracked or staged, and the session runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (V6.4 D-596) and
#    no path under it is tracked or staged; the vision, look and sound builds'
#    folders are ignored too (V6.5 D-624, V6.6b D-659, V6.7 D-727), and so are
#    the link build's (DC-42) and the layers build's (V6.8 D-844).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|dist-sound|dist-link|dist-layers|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
#    The V6.8 runner under any other name, by its first line (whole: the
#    prompts file quotes its beginning).
runner_text=$(git grep -lF --untracked -e '# V6.8 batch runner (Offcut) — read this' -- . ':!scripts/v68-gate.sh' || true)
[ -z "$runner_text" ] || fail "the session runner's text is in the repo: $runner_text"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
git check-ignore -q web/dist-sound/x || fail "web/dist-sound/ is not git-ignored (D-727)"
git check-ignore -q web/dist-link/x || fail "web/dist-link/ is not git-ignored (DC-42)"
git check-ignore -q web/dist-layers/x || fail "web/dist-layers/ is not git-ignored (D-844)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' ':!scripts/v67-gate.sh' ':!scripts/link-gate.sh' ':!scripts/v68-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' -e '^scripts/v67-gate.sh$' -e '^scripts/link-gate.sh$' -e '^scripts/v68-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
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
