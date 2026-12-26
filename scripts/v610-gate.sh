#!/usr/bin/env bash
# V6.10's gate (docs/v6.10/v6.10implementation.md section 15.2; the SAB's gate
# in docs/v6.10/coding-promptsv6.10.md). From v69-gate.sh: three lists, frozen,
# additive and closed (checks 5 to 7).
# Run from the repository root before every commit: `bash scripts/v610-gate.sh`.
# Prints "gate: ok", or one line per failed check and exits 1. It never prints
# a secret: a key is read from .env by name into a variable and only searched
# for.

set -u

# V6.9's closing entry (plan section 1A, row 1), the commit v6.10-build starts
# from: every file that exists there is frozen, additive or closed.
BASE=ad777c0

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
  # P534, the mechanical class (DC-90): the one literal that lists every flag gains the new one
  'web/src/config/features.test.ts|^    expect\(DEFAULTS\)\.toEqual\(\{ cloud_transcribe: true, .* shorts_control: false \}\);$'  # D-1100
  # P535: the last expressions of `render` and `render_mask` are kept in a `let` before the cure's call
  'crates/offcut-render/src/vello_backend.rs|^        self\.renderer$'  # D-1106
  'crates/offcut-render/src/vello_backend.rs|^            \.map_err\(\|_\| RenderError::Overlay\)$'  # D-1106
  # P538: generated: `brand_off` follows the member that was the last
  'web/src/gen/domain.ts|^join_zoom\?: boolean, \};$'  # D-1125
  # P538: the scene's theme and faces come from `dress`, and `brand::build` builds it (plan 15.2)
  'crates/offcut-wasm-render/src/scene_api.rs|^use offcut_render::scene::\{FontSet, Hit, Rect, Rgba, Scene, SceneInput, Theme, build_scene\};$'  # D-1115
  'crates/offcut-wasm-render/src/scene_api.rs|^    let theme = Theme::default_for\(edit\.style\);$'  # D-1112
  'crates/offcut-wasm-render/src/scene_api.rs|^    let fonts = FontSet::embedded\(\);$'  # D-1113
  'crates/offcut-wasm-render/src/scene_api.rs|^    let scene = build_scene\(SceneInput \{$'  # D-1113
  'crates/offcut-wasm-render/src/scene_api.rs|^        let input: SceneInputValue = from_js\(input, "SceneInput"\)\?;$'  # D-1115
  'crates/offcut-wasm-render/src/scene_api.rs|^        let input = SceneInputValue \{ looked, \.\.input \};$'  # D-1115
  # P540: the logo's module asks how many commands are the speaker's picture (one word)
  'crates/offcut-scene/src/layers/broll.rs|^    fn pictures_at\(&self, t: OutMs\) -> usize \{$'  # D-1119
  # P541: a picture is looked up among the person's own too; the listed frame goes through the logo's `over` (plan 15.2)
  'crates/offcut-render/src/vello_backend.rs|^                    let data = self\.images\.get\(image\)\.ok_or\(RenderError::Unsupported\)\?;$'  # D-1117
  'crates/offcut-wasm-render/src/look_api.rs|^            \.and_then\(\|scene\| to_plain\(&scene\.frame_at\(OutMs::new\(t_out_ms\)\)\)\.ok\(\)\)$'  # D-1117
  # P542: an export's answer may say the logo is missing; a style card's scene names its instant (plan 15.2)
  'web/src/workers/protocol.ts|^export type ExportedBrolls = \{ brollsMissing\?: number \};$'  # D-1127
  'web/src/workers/render/preview-job.ts|^      state\.session\.set_scene\(\{ \.\.\.scene, edit: \{ \.\.\.scene\.edit, style, \.\.\.look \}, profile \}\);$'  # D-1119
  # P543b, checkpoint 1: a marked word, its mark and a number ask for the brand's second colour (plan 15.2)
  'crates/offcut-scene/src/captions_draw.rs|^                (fill: theme\.color\(role\)|quiet: theme\.color\(quiet\)),$'  # D-1154
  'crates/offcut-scene/src/captions_draw.rs|^            color: theme\.color\(Role::Accent\),$'  # D-1154
  'crates/offcut-scene/src/slide.rs|^        let fill = theme\.color\(fill_role\(style, false, key, word\.number, emphasis\.numbers\)\);$'  # D-1155
  # P548: a press that exports waits for the brand's last change; the style cards are drawn again with the kit (plan 15.2)
  'web/src/ui/components/ErrorPanel.tsx|^                  void startExport\(clipId\);$'  # D-1129
  'web/src/ui/components/ExportButton.tsx|^            void (startExport|confirmLastExport)\(clipId\);$'  # D-1129
  'web/src/ui/components/FasterExport.tsx|^          void startExport\(clipId, \{ faster: true \}\);$'  # D-1129
  'web/src/ui/components/ExportShortsBar.tsx|^ +void (confirmExport|beginExport|retryFailed)\((undefined, true)?\);$'  # D-1129
  'web/src/ui/components/StylePanel.tsx|^import \{ useEffect, useRef \} from "react";$'  # D-1129
  'web/src/ui/components/StylePanel.tsx|^  const \{ word_edits, event_overrides, caption_position, crop_offset, highlight_numbers \} = edit;$'  # D-1128
  'web/src/ui/components/StylePanel.tsx|^  const shown = JSON\.stringify\(\[position, word_edits, .* highlight_numbers\]\);$'  # D-1128
  # P549: `brollsWhole` answers for the logo too (plan 15.2)
  'web/src/usecases/export-brolls.ts|^/\*\* Whether every B-roll of the export is in its file; when not, it is said\. \*/$'  # D-1127
  'web/src/usecases/export-brolls.ts|^export function brollsWhole\(\{ brollsMissing = 0 \}: ExportedBrolls & \{ opfsPath: string \}\): boolean \{$'  # D-1127
  'web/src/usecases/export-brolls.ts|^  return brollsMissing === 0;$'  # D-1127
  # P550, the mechanical class (DC-90): two files take `lazy` and `Suspense` from an import they have
  'web/src/ui/components/ExportButton.tsx|^import \{ useEffect \} from "react";$'  # DC-90
  'web/src/ui/pages/SettingsPage.tsx|^import \{ useState \} from "react";$'  # DC-90
  # P552: a poster's brand beside its path, and a poster of another brand is one to draw again (plan 15.2)
  'web/src/persistence/shorts-repo.ts|^export type ShortRowChange = Partial<Pick<ShortRow, .* \| "posterPath" \| "failure">>;$'  # D-1128
  'web/src/persistence/shorts-repo.ts|^export function posterRedrawn\(id: SourceId, shortId: ShortId, posterPath: string\): Promise<boolean> \{$'  # D-1128
  'web/src/persistence/shorts-repo.ts|^    const next: ShortRow = \{ \.\.\.stored\.value, posterPath \};$'  # D-1128
  'web/src/usecases/short-poster.ts|^export async function drawShortPoster\(row: ListedShort\): Promise<\{ posterPath\?: string \}> \{$'  # D-1128
  'web/src/usecases/short-poster.ts|^  return \{ posterPath: path \};$'  # D-1128
  'web/src/usecases/redraw-poster.ts|^/\*\* The shorts of `sourceId` whose poster was drawn before their path came, by short\. .*\*/$'  # D-1128
  'web/src/usecases/redraw-poster.ts|^  return new Set\(rows\.filter\(\(row\) => row\.posterStale === true && .*$'  # D-1128
  'web/src/usecases/redraw-poster.ts|^      posterPath = \(await drawShortPoster\(row\)\)\.posterPath;$'  # D-1128
  'web/src/usecases/redraw-poster.ts|^  await shortsRepo\.posterRedrawn\(row\.sourceId, row\.shortId, posterPath\)\.catch\(\(\) => undefined\);$'  # D-1128
  'web/src/usecases/redraw-poster.ts|^    useShortsStore\.getState\(\)\.putRow\(\{ \.\.\.now, posterPath, posterDrawn: Date\.now\(\) \}\);$'  # D-1128
  # P556: a short picked by hand sends no `short_action`, and the privacy row says what is counted (plan 15.2, DC-87)
  'web/src/usecases/prepare-shorts.ts|^    if \(change\.(kept|deleted) === true\) \{$'  # D-1107
  'web/src/usecases/export-shorts.ts|^      if \(row !== undefined\) \{$'  # D-1107
  'web/src/usecases/open-short.ts|^  if \(outcome === "opened" && row !== undefined\) \{$'  # D-1107
  'web/src/usecases/edit-parts.ts|^  if \(row !== undefined\) \{$'  # D-1107
  'web/src/copy/control.ts|^    \{ data: "A search in the transcript; .* by the rules", leaves: "Never\." \},$'  # D-1107
  'web/src/ui/components/control-legal.test.ts|^    expect\(controlLegal\.rows\[3\]\.leaves\)\.toBe\("Never\."\);$'  # D-1107
  # P559: that section's words changed (P556), so its date does
  'web/src/copy/control.ts|^  updated: "Last updated 25 December 2026\.",$'  # D-1107
  # P557: closing the form also takes the mark of a request a reload cut off
  'web/src/ui/components/MoreCard.tsx|^            <Button variant="secondary" onClick=\{\(\) => setForm\(false\)\} data-testid="more-close">$'  # D-1108
  # P560: the landing page says what is live (DC-89): lines that were no longer true, what is live out of "Coming soon", what was cut, the section's clip
  'web/src/copy/landing.ts|^// (said plainly, and what comes after V6 carries|The long path.s planned limits)'  # D-1146
  'web/src/copy/landing.ts|^(import type \{ LIMITS \} from .*|const LONG_VIDEO_MINUTES = 20;)$'  # D-1146
  'web/src/copy/landing.ts|(The same take, the same length: only|Three styles: Clean, Bold and Mono\.|A cleaner voice, same length|Nothing is cut, so your timing|in the three styles: Clean)'  # D-1146
  'web/src/copy/landing.ts|^(    (next|later): \{|      title: \"(Next|On the way)\",|      items: \[|      \],|    \},)$'  # D-1146
  'web/src/copy/landing.ts|^          (title: \"Brand kit and memory\"|line: (.Up to |\"Emphasis, emoji, a hook title|\"Cards for quotes|\"Your logo, colours and fonts on every))'  # D-1146
  'web/src/copy/landing.ts|^        \{ title: \"(Music|B-roll and layouts|Edit by asking)\", line: '  # D-1146
  'web/src/copy/landing.ts|^    (comingSoon: \"The features that are coming|everything: \"Every feature above\",|features: \[\"Unlimited exports\", \"1080p, no watermark\"\],)'  # D-1146
  'web/src/ui/landing/ComingSoon.tsx|^// (Section 9: what is coming|feature, each with the chip|two first, then the rest)'  # D-1146
  'web/src/ui/landing/ComingSoon.tsx|^import .*(LANDING_CLIPS|comingSoonPoster|sections|LoopVideo)'  # D-1146
  'web/src/ui/landing/ComingSoon.tsx|^ +(\{LANDING_CLIPS\.comingSoon === undefined|<div className=\{sections\.wideFrame\}>|<LoopVideo clip=\{LANDING_CLIPS\.comingSoon\}|</div>|\)\})'  # D-1146
  'web/src/ui/landing/ComingSoon.tsx|^ +(\{\[soon\.next, soon\.later\]\.map|<ul className=\{groupIndex === 0 )'  # D-1146
  'web/src/net/asset-fetch.ts|^(export type LandingSlot = |  comingSoon: \{ path: )'  # D-1146
  'web/src/ui/styles/landing-cards.module.css|^/\* Ten cards in three columns: '  # D-1146
  'web/tests-e2e/landing.spec.ts|^const CLIP_SLOTS = 7;$'  # D-1146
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
[ "$branch" = "v6.10-build" ] || fail "branch is '$branch', not v6.10-build"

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
#    order): the existing files this release may add lines to. After it the
#    files that only its second table or DC-90 names (their named lines change,
#    each by its ALLOW row), and the existing tests that gain cases.
ADDITIVE=(
  # Scene, render, wasm, types
  crates/offcut-scene/src/lib.rs crates/offcut-scene/src/fonts.rs
  crates/offcut-render/src/lib.rs crates/offcut-render/src/vello_backend.rs
  crates/offcut-wasm-render/src/lib.rs crates/offcut-wasm-render/src/scene_api.rs
  crates/offcut-wasm-render/src/session.rs crates/offcut-wasm-render/src/layers_api.rs
  crates/offcut-types/src/edit.rs
  # Worker
  web/src/workers/render.worker.ts web/src/workers/render/export-job.ts
  web/src/wasm/load-render.ts
  # Page, data
  web/src/config/features.ts web/src/persistence/schema.ts web/src/persistence/opfs.ts
  web/src/persistence/render-cache-repo.ts web/src/state/shorts-store.ts
  # Page, steps
  web/src/usecases/look-defaults.ts web/src/usecases/start-app.ts
  web/src/usecases/delete-account.ts web/src/usecases/short-poster.ts
  web/src/usecases/redraw-poster.ts web/src/usecases/frame-existing.ts
  web/src/usecases/review-update.ts web/src/usecases/edit-parts.ts
  web/src/usecases/ask-more.ts web/src/usecases/continue-source.ts
  # Page, screens
  web/src/ui/components/StylePanel.tsx web/src/ui/pages/SettingsPage.tsx
  web/src/ui/components/ExportButton.tsx web/src/ui/components/ExportShortsBar.tsx
  web/src/ui/pages/ShortsPage.tsx web/src/ui/components/WhatLeavesTable.tsx
  web/src/ui/pages/LegalPage.tsx web/src/ui/components/MoreCard.tsx
  web/src/ui/styles/landing-cards.module.css web/src/copy/control.ts
  # Build, tests' helpers, hooks
  package.json web/playwright.config.ts .gitignore web/eslint.layers.js
  web/src/gen/api.ts web/src/gen/domain.ts web/src/ui/dev-hooks.ts
  web/src/usecases/dev-faults.ts web/tests-e2e/helpers/fake-api.ts
  # Existing tests that gain cases, by name
  web/src/usecases/account.test.ts web/src/usecases/export-brolls.test.ts
  web/src/usecases/more-restore.test.ts web/src/usecases/regenerate-plan.test.ts
  web/src/usecases/regenerate-plan-late.test.ts web/src/usecases/regenerate-plan-music.test.ts
  web/src/usecases/regenerate-broll.test.ts web/src/persistence/render-cache-key.test.ts
  web/src/usecases/redraw-poster.test.ts
  # Only the second table or DC-90 names these
  crates/offcut-scene/src/layers/broll.rs crates/offcut-wasm-render/src/look_api.rs
  web/src/workers/render/preview-job.ts web/src/workers/protocol.ts
  web/src/usecases/export-brolls.ts web/src/persistence/shorts-repo.ts
  web/src/ui/components/FasterExport.tsx web/src/ui/components/ErrorPanel.tsx
  web/src/ui/components/control-legal.test.ts web/tests-e2e/landing.spec.ts
  web/src/usecases/prepare-shorts.ts web/src/usecases/export-shorts.ts
  web/src/usecases/open-short.ts web/src/copy/landing.ts
  web/src/ui/landing/ComingSoon.tsx web/src/net/asset-fetch.ts
  web/src/config/features.test.ts
  # Checkpoint 1 opened these (D-1154, D-1155)
  crates/offcut-scene/src/theme.rs crates/offcut-scene/src/captions_draw.rs
  crates/offcut-scene/src/slide.rs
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
    Cargo.toml | Cargo.lock | deny.toml | pnpm-lock.yaml | web/package.json | web/eslint.config.js) return 0 ;;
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

# 7. The seven closed crates (D-1103; the SAB, "During implementation" 3) gain
#    no file, and neither do the server, offcut-plan, offcut-api-types and
#    offcut-types, which no prompt gives one. The open crates and the fixtures
#    gain files only where plan section 4 puts them.
CLOSED_CRATES=(
  crates/offcut-dsp crates/offcut-mp4 crates/offcut-detect crates/offcut-text
  crates/offcut-entitlement crates/offcut-vision crates/offcut-wasm-core
  server crates/offcut-plan crates/offcut-api-types crates/offcut-types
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
    "" | crates/offcut-scene/src/brand/* | crates/offcut-scene/tests/brand_*.rs) ;;
    crates/offcut-render/tests/picture_store.rs | crates/offcut-render/tests/brand_golden.rs) ;;
    crates/offcut-render/tests/brand_words.rs | crates/offcut-wasm-render/src/brand_api.rs) ;;
    fixtures/brand/* | fixtures/golden/brand_*.png) ;;
    *) fail "new file outside the places of plan section 4: $path" ;;
  esac
done < <(new_files crates/offcut-scene crates/offcut-render crates/offcut-wasm-render fixtures)

# 7b. No .onnx file, tracked or untracked, outside the face model's folder
#     (V6.5 D-617, D-626, F-9).
for path in $(git ls-files --cached --others --exclude-standard -- '*.onnx' | grep -v '^web/public/models/face-v1/'); do
  fail "an .onnx file outside web/public/models/face-v1/: $path"
done

# 8. Nothing private is tracked or staged, and the session runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (V6.4 D-596) and
#    no path under it is tracked or staged; the vision, look and sound builds'
#    folders are ignored too (V6.5 D-624, V6.6b D-659, V6.7 D-727), and so are
#    the link build's (DC-42), the layers build's (V6.8 D-844), the
#    control build's (V6.9 D-922) and the brand build's (V6.10 D-1100).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|dist-sound|dist-link|dist-layers|dist-control|dist-brand|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
#    The V6.10 runner under any other name, by its first line, whole: the
#    prompts file and this gate quote its words inside longer lines.
runner_text=$(git grep -lE --untracked -e '^# V6\.10 batch runner \(Offcut\)[[:space:]]*$' -- . || true)
[ -z "$runner_text" ] || fail "the session runner's text is in the repo: $runner_text"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
git check-ignore -q web/dist-sound/x || fail "web/dist-sound/ is not git-ignored (D-727)"
git check-ignore -q web/dist-link/x || fail "web/dist-link/ is not git-ignored (DC-42)"
git check-ignore -q web/dist-layers/x || fail "web/dist-layers/ is not git-ignored (D-844)"
git check-ignore -q web/dist-control/x || fail "web/dist-control/ is not git-ignored (D-922)"
git check-ignore -q web/dist-brand/x || fail "web/dist-brand/ is not git-ignored (D-1100)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' ':!scripts/v67-gate.sh' ':!scripts/link-gate.sh' ':!scripts/v68-gate.sh' ':!scripts/v69-gate.sh' ':!scripts/v610-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' -e '^scripts/v67-gate.sh$' -e '^scripts/link-gate.sh$' -e '^scripts/v68-gate.sh$' -e '^scripts/v69-gate.sh$' -e '^scripts/v610-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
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
