#!/usr/bin/env bash
# The Android app's gate (docs/app/appimplementation.md sections 15.2 and 15.7;
# the SAB's gate in docs/app/coding-promptsapp.md). From v69-gate.sh: the same
# three lists, frozen, additive and closed (checks 5 to 7), for this release.
# Run from the repository root before every commit: `bash scripts/app-gate.sh`.
# Prints "gate: ok", or one line per failed check and exits 1. It never prints
# a secret: a key is read by name from the sibling folder's .env (this folder
# has none) into a variable and only searched for.

set -u

# main with V6.11.1 (#45, #46), merged into app-build at B10b's start (before it f464686, V6.11);
# app-build itself was made from 29a8993. Every file that exists there is
# frozen, additive or closed.
BASE=0d5cc80

fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# A removed line of an additive file is allowed only by a pattern here. Each entry:
# "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
# A prompt that must change a line adds its pattern here, with the D-number
# that allows it, in the same commit. Plan section 15.2's table B names every
# one that is known. Empty at the start of the release.
ALLOW=(
  # P458: the gate lets an Android phone past its first check, and past no other (plan 15.2, table B)
  'web/src/platform/capability.ts|^    notMobile: start\(\(\) => probe\.mobileHint\(\) !== true\),$'  # D-988, D-1028
  # P460: a phone whose encoder takes no upright Full HD is let in and exports at 720p (the founder, 2026-12-25)
  'web/src/platform/capability.ts|^    h264Encode: start\(\(\) => probe\.h264Encode\(\)\),$'  # D-1084
  'web/src/usecases/start-export.ts|^  const faster = FEATURES\.finished_look === true && options\.faster === true;$'  # D-1084
  # P460: the engines on a 32-bit phone, and the face detector's smaller runtime on every phone (the founder, 2026-12-26)
  'web/src/wasm/load-core.ts|^  compiled \?\?= WebAssembly\.compileStreaming\(fetch\(coreWasmUrl\)\)\.catch\(\(error: unknown\) => \{$'  # D-1085
  'web/src/wasm/load-render.ts|^  compiled \?\?= WebAssembly\.compileStreaming\(fetch\(renderWasmUrl\)\)\.catch\(\(error: unknown\) => \{$'  # D-1085
  'web/src/workers/vision/vision-runtime.ts|^  const base = `\$\{origin\}/ort/\$\{ort\.env\.versions\.web\}/\$\{ORT_BUILD\}`;$'  # D-1085
  # P476: a phone's own HEVC and HDR recordings are taken; HDR is made normal colour as it is decoded (the founder, 2026-12-26)
  'web/src/usecases/import-clip.ts|^ +flags: \{ long_video: FEATURES\.long_video, high_res: true, hdr_ok: false \},$'  # D-1039
  'web/src/usecases/import-source.ts|^  return \{ long_video: FEATURES\.long_video, high_res: FEATURES\.high_res, hdr_ok: false \};$'  # D-1039
  'web/src/workers/media.worker.ts|^      if \(d\.probe\(byteSize\(handle\)\)\.video\?\.codec === "hevc"\) \{$'  # D-1039
  'web/src/workers/asset.worker.ts|^    if \(HDR_TRANSFERS\.includes\(String\(frame\.colorSpace\.transfer\)\)\) \{$'  # D-1040
  'web/src/workers/asset.worker.ts|^  if \(detail\.is_hdr\) \{$'  # D-1040
  'web/src/workers/asset.worker.ts|^    return await drawn\(frame, fitted\(width, height, THUMB_PX\), THUMB_QUALITY, rotation\);$'  # D-1086
  'web/src/workers/pool.ts|^const BUSY_WAIT_MS = 2000;$'  # D-1086
  # P510c: filler words out by default, on every device (the founder, 2026-12-28)
  'crates/offcut-wasm-render/src/cuts_api.rs|^        cuts: plan\.cuts\(\),$'  # D-1257
  'web/src/usecases/edit-cuts.ts|^export function setFillerCuts\(on: boolean\): Promise<void> \{$'  # D-1257
  'web/src/usecases/edit-cuts.ts|^    return Promise\.resolve\(\);$'  # D-1257
  'web/src/usecases/edit-cuts.ts|^  return update\(\(edit\) => withFillers\(edit, on\), "scene", null\);$'  # D-1257
  'web/src/ui/pages/SettingsPage.tsx|^          void Promise\.all\(\[resetEnhance\(\), resetLook\(\), resetSound\(\)\]\)\.then\(\(\) => \{$'  # D-1257
  # P510e: two old tests of the filler switch, which D-1257 turned on for a new clip
  'web/tests-e2e/cuts-list.spec.ts|^// drops\), undone by Undo; the filler switch is off and turns on\. Axe finds$'  # D-1258
  'web/tests-e2e/cuts-list.spec.ts|^  // The filler switch: off by default, on when pressed\.$'  # D-1258
  'web/tests-e2e/cuts-list.spec.ts|^  await expect\(fillers\)\.toHaveAttribute\("aria-checked", "false"\);$'  # D-1258
  'web/tests-e2e/cuts-list.spec.ts|^  await fillers\.click\(\);$'  # D-1258
  'web/tests-e2e/cuts_applied.spec.ts|^  // A `Words` cut applies only with the filler switch on \(§8, off by default\)\.$'  # D-1258
  'web/tests-e2e/cuts_applied.spec.ts|^  expect\(\(await appliedOf\(page\)\)\.map\(\(c\) => c\.kind\)\)\.not\.toContain\("words"\);$'  # D-1258
  'web/tests-e2e/cuts_applied.spec.ts|^  await page\.getByRole\("switch", \{ name: messages\.cuts\.fillers \}\)\.click\(\);$'  # D-1258
  'web/tests-e2e/cuts_applied.spec.ts|^  await expect\.poll\(async \(\) => \(await appliedOf\(page\)\)\.map\(\(c\) => c\.kind\), \{ timeout: 30_000 \}\)\.toContain\("words"\);$'  # D-1258
  # P511: the read door opens to one video of 5 minutes (engine line 1, and its test line)
  'crates/offcut-types/src/assembly.rs|^        Assembly::from_parts\(parts, source_duration\)\.map_err\(D::Error::custom\)$'  # D-1017
  'crates/offcut-types/tests/assembly.rs|^            r#"\{"source_duration":600000,"parts":\[\{"src":\{"start":0,"end":90001\},"role":"body"\}\]\}"#,$'  # D-1017
  # P512: the caps and the B-roll count by length (engine lines 2 to 8, and the second test line)
  'crates/offcut-plan/src/validate.rs|^    let mut kept = limit\(checked, cfg, &mut dropped\);$'  # D-1017
  'crates/offcut-plan/src/validate.rs|^    kept = punch_rule\(kept, &mut dropped\);$'  # D-1017
  'crates/offcut-plan/src/validate.rs|^                if so_far >= limits\.max_per_clip \{$'  # D-1017
  'crates/offcut-plan/src/validate.rs|^fn punch_rule\(items: Vec<ValidItem>, dropped: &mut Vec<Dropped>\) -> Vec<ValidItem> \{$'  # D-1017
  'crates/offcut-plan/src/validate.rs|^        if punches\.len\(\) >= MAX_PUNCH \{$'  # D-1017
  'crates/offcut-plan/src/validate.rs|^        let kept = punch_rule\(items, &mut dropped\);$'  # D-1017
  'crates/offcut-scene/src/layers/place.rs|^        let full = placed\.len\(\) >= config::MOST_IN_ALL$'  # D-1017
  'crates/offcut-scene/src/layers/place.rs|^    if standing\.len\(\) >= config::MOST_IN_ALL \{$'  # D-1017
  # P516: one video has its own step in place of the Director's; a computer calls the same function with the same arguments
  'web/src/usecases/run-source-pipeline.ts|^  const outcome = await directSource\(record, master, signal\);$'  # D-1041, D-1071
  'web/src/usecases/sound-program.ts|^  mixProgram: \(p\) => whenFree\(\(\) => pool\.audio\.mixProgram\(p\)\),$'  # D-1270
  # P457: the one literal that lists every flag gains the new one (plan 15.2, table B)
  'web/src/config/features.test.ts|^    expect\(DEFAULTS\)\.toEqual\(\{ cloud_transcribe: true, .* stock_broll: false, shorts_control: false, brand_kit: false, new_background: false, words_behind: false \}\);$'  # D-986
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
[ "$branch" = "app-build" ] || fail "branch is '$branch', not app-build"

# 2. No temporary zz- or zz_ file, tracked or not.
zz=$(git status --porcelain --untracked-files=all | grep -cE '(^|/| )zz[-_]')
[ "$zz" -eq 0 ] || fail "$zz zz-/zz_ file(s) in the tree"

# 3. No key in any tracked or untracked (not ignored) file: by pattern, and by
#    the exact values of the keys in the sibling offcut/.env, read by name and
#    never printed. The gate fails if that file cannot be read. A value under
#    20 characters is a local placeholder, not a key.
KEYS_FROM=../offcut/.env
git grep -qE 'AIza[0-9A-Za-z_-]{35}' && fail "a Google API key pattern is in the tree"
git grep -qE 'gsk_[A-Za-z0-9]{20}' && fail "a Groq key pattern is in the tree"
git grep -qE '(^|[^A-Za-z0-9])sk-[0-9a-f]{32}' && fail "a DeepSeek key pattern is in the tree"
[ -r "$KEYS_FROM" ] || fail "$KEYS_FROM cannot be read: the keys' values were not searched for"
names_read=0
for name in PLAN_API_KEY TRANSCRIBE_API_KEY PIXABAY_API_KEY; do
  value=$(grep "^$name=" "$KEYS_FROM" 2>/dev/null | head -n 1 | cut -d= -f2- | tr -d '\r')
  [ -n "$value" ] && names_read=$((names_read + 1))
  if [ "${#value}" -ge 20 ] && git grep -qF --untracked -e "$value" -- . ':!.env' ':!.env.deploy'; then
    fail "the value of $name appears in a file"
  fi
done
unset value
[ "$names_read" -gt 0 ] || fail "$KEYS_FROM holds none of the three names: the keys' values were not searched for"
# No signing key and no built app, tracked or untracked.
signing=$(git ls-files --cached --others --exclude-standard -- '*.jks' '*.keystore' '*.apk' '*.aab')
[ -z "$signing" ] || fail "a signing key or a built app is in the tree: $signing"

# 4. The keyed e2e build's variable is not left in the environment.
[ -z "${VITE_ENTITLEMENT_TEST_PUBLIC_KEY:-}" ] || fail "VITE_ENTITLEMENT_TEST_PUBLIC_KEY is set: unset it before committing"

# 5. The additive list (plan section 15.2, table A in its order, then the files
#    only table B names): the existing files this release may add lines to.
ADDITIVE=(
  # Build, tests' projects
  web/src/config/features.ts package.json web/playwright.config.ts web/eslint.layers.js .gitignore
  web/src/config/features.test.ts
  # The start, the pages
  web/src/main.tsx web/src/App.tsx web/src/ui/dev-hooks.ts web/src/ui/pages/EditorPage.tsx
  web/src/ui/pages/LongPage.tsx web/src/ui/pages/AccountPage.tsx web/src/ui/pages/UnsupportedPage.tsx
  web/src/ui/pages/SettingsPage.tsx web/src/ui/pages/LegalPage.tsx web/src/ui/pages/AuthCallbackPage.tsx
  web/src/ui/pages/ShortsPage.tsx web/src/ui/landing/Pricing.tsx
  # Components
  web/src/ui/components/UpgradePrompt.tsx web/src/ui/components/AllowanceLine.tsx
  web/src/ui/components/SignInDialog.tsx web/src/ui/components/ExportShortsBar.tsx
  web/src/ui/components/PreviewGestures.tsx web/src/ui/components/PreviewPlayer.tsx
  web/src/ui/components/TranscriptPicker.tsx web/src/ui/components/WishCard.tsx
  web/src/ui/primitives/Tooltip.tsx web/src/ui/components/BrollPicker.tsx web/src/ui/components/BrollRows.tsx
  web/src/ui/components/StylePanel.tsx web/src/ui/components/PlanItemList.tsx # P518c (D-1262)
  # Use cases, platform
  web/src/usecases/start-checkout.ts web/src/usecases/open-billing-portal.ts web/src/usecases/start-export.ts
  web/src/usecases/export-delivery.ts web/src/platform/save-folder.ts web/src/usecases/run-pipeline.ts
  web/src/usecases/run-source-pipeline.ts web/src/usecases/request-plan-tries.ts
  # Worker
  web/src/wasm/load-render.ts web/src/workers/render.worker.ts web/src/workers/protocol.ts
  # Styles: appended blocks only
  web/src/ui/styles/primitives.module.css web/src/ui/styles/panel.module.css web/src/ui/styles/controls.module.css
  web/src/ui/styles/components.module.css web/src/ui/styles/preview.module.css web/src/ui/styles/long.module.css
  web/src/ui/styles/shorts.module.css web/src/ui/styles/picker.module.css web/src/ui/styles/control.module.css
  web/src/ui/styles/broll.module.css web/src/ui/styles/cuts.module.css web/src/ui/styles/pages.module.css
  web/src/ui/styles/editor.module.css web/src/ui/styles/brand.module.css
  # Engine
  crates/offcut-types/src/lib.rs crates/offcut-plan/src/lib.rs crates/offcut-wasm-render/src/lib.rs
  crates/offcut-types/src/assembly.rs crates/offcut-plan/src/validate.rs crates/offcut-scene/src/layers/config.rs
  # Only table B names these
  web/src/wasm/load-core.ts web/src/workers/vision/vision-runtime.ts web/vite.config.ts
  web/src/platform/capability.ts web/src/usecases/import-clip.ts web/src/usecases/import-source.ts
  web/src/workers/media.worker.ts web/src/workers/asset.worker.ts crates/offcut-scene/src/layers/place.rs
  web/src/workers/render/frame-decoder.ts web/src/workers/pool.ts web/src/usecases/cancel-job.ts
  crates/offcut-types/tests/assembly.rs
  # The preview's own files, for phones only (the founder, 2026-12-27; D-1099)
  web/src/workers/render/preview-job.ts web/src/workers/render/video-source.ts
  # The preview's B-rolls, for phones only (the founder, 2026-12-28; D-1251)
  web/src/workers/render/asset-feed.ts
  # The icons' licence line (D-1088)
  web/LICENSES.md
  # Filler words out by default, on every device (the founder, 2026-12-28; D-1257)
  crates/offcut-wasm-render/src/cuts_api.rs web/src/usecases/edit-cuts.ts web/src/usecases/start-short.ts
  web/src/persistence/prefs-repo.ts web/src/persistence/schema.ts
  # P518b: two old unit tests whose stand-in for the settings gains the filler switch (D-1258)
  web/src/usecases/pipeline-cuts.test.ts web/src/usecases/pipeline-cuts-level.test.ts
  # P525d: the sound's parts, handed over as a 32-bit phone needs them (the founder, 2026-12-31; D-1270)
  web/src/usecases/sound-program.ts
  # P531 (D-1274, the audit): a lock that arrives after it was let go, on a phone
  web/src/platform/wake-lock.ts
  # P525b: one row for /plans, only where `phone` is on (D-1235)
  web/src/routes.tsx
  # The two old tests that expected the filler switch off (D-1258)
  web/tests-e2e/cuts-list.spec.ts web/tests-e2e/cuts_applied.spec.ts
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
#    - Closed: every other file under crates/, server/, web/, scripts/ and
#      .github/, and the dependency files (the
#      release adds no dependency: plan section 3).
is_frozen() {
  case "$1" in
    fixtures/* | */tests/* | web/tests-e2e/* | *.snap | *.test.ts | *.test.tsx | *.spec.ts) return 0 ;;
    *) return 1 ;;
  esac
}
is_closed() {
  case "$1" in
    crates/* | server/* | web/* | scripts/* | .github/* | render.yaml) return 0 ;;
    Cargo.toml | Cargo.lock | deny.toml | clippy.toml | rust-toolchain.toml | pnpm-lock.yaml | pnpm-workspace.yaml) return 0 ;;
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

# 7. No new file under server/, and in crates/ only the three of plan section 4.
new_files() {
  git diff --no-renames --name-only --diff-filter=A "$BASE" -- "$@"
  git ls-files --others --exclude-standard -- "$@"
}
while IFS= read -r path; do
  case "$path" in
    "" | crates/offcut-types/src/one_video.rs | crates/offcut-plan/src/one_video.rs) ;;
    crates/offcut-wasm-render/src/one_video_api.rs) ;;
    crates/offcut-plan/src/fillers.rs | crates/offcut-plan/tests/fillers.rs) ;; # D-1257 (the founder, 2026-12-28)
    *) fail "new file under crates/ or server/ outside plan section 4: $path" ;;
  esac
done < <(new_files crates server)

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
#    control build's (V6.9 D-922) and the phone build's (App D-1007).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|dist-sound|dist-link|dist-layers|dist-control|dist-room|dist-phone|local\.properties|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
#    The app's runner, by its first line, whole.
runner_text=$(git grep -lE --untracked -e '^# App batch runner \(Offcut\).?$' -- . ':!scripts/app-gate.sh' || true)
[ -z "$runner_text" ] || fail "the session runner's text is in the repo: $runner_text"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
git check-ignore -q web/dist-sound/x || fail "web/dist-sound/ is not git-ignored (D-727)"
git check-ignore -q web/dist-link/x || fail "web/dist-link/ is not git-ignored (DC-42)"
git check-ignore -q web/dist-layers/x || fail "web/dist-layers/ is not git-ignored (D-844)"
git check-ignore -q web/dist-control/x || fail "web/dist-control/ is not git-ignored (D-922)"
git check-ignore -q web/dist-room/x || fail "web/dist-room/ is not git-ignored (V6.11 D-1160)"
git check-ignore -q web/dist-phone/x || fail "web/dist-phone/ is not git-ignored (App D-1007)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' ':!scripts/v67-gate.sh' ':!scripts/link-gate.sh' ':!scripts/v68-gate.sh' ':!scripts/v69-gate.sh' ':!scripts/v610-gate.sh' ':!scripts/v611-gate.sh' ':!scripts/app-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' -e '^scripts/v67-gate.sh$' -e '^scripts/link-gate.sh$' -e '^scripts/v68-gate.sh$' -e '^scripts/v69-gate.sh$' -e '^scripts/v610-gate.sh$' -e '^scripts/v611-gate.sh$' -e '^scripts/app-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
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
