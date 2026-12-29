#!/usr/bin/env bash
# V6.11's gate (docs/v6.11/v6.11implementation.md section 15.2; the SAB's gate
# in docs/v6.11/coding-promptsv6.11.md). From v610-gate.sh: three lists, frozen,
# additive and closed (checks 5 to 7), and the cutter's folder (check 7c).
# Run from the repository root before every commit: `bash scripts/v611-gate.sh`.
# Prints "gate: ok", or one line per failed check and exits 1. It never prints
# a secret: a key is read from .env by name into a variable and only searched
# for.

set -u

# V6.10's closing entry with `main` taken in (Setup, step 1), the commit
# v6.11-build starts from: every file that exists there is frozen, additive or
# closed.
BASE=e95c6d2294d11f4f22098f9e648928cd3dd85bb2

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
  # P565, DC-94: the one literal that lists every flag gains the two new ones
  'web/src/config/features.test.ts|^    expect\(DEFAULTS\)\.toEqual\(\{ cloud_transcribe: true, .* brand_kit: false \}\);$'  # D-1160
  # P567, DC-92: a title rules added to a model's plan: one function finds its id, for the row, the switch and the carry
  'web/src/state/short-hook.ts|^function isRules\(plan: EditPlan\): boolean \{$'  # D-1168
  'web/src/state/short-hook.ts|^function hookIn\(plan: EditPlan\): string \| null \{$'  # D-1168
  'web/src/usecases/toggle-rules-hook.ts|^import \{ addsRulesHook \} from "\.\./state/short-hook";$'  # D-1168
  'web/src/usecases/toggle-rules-hook.ts|^  if \(plan === undefined \|\| kept === undefined \|\| !addsRulesHook\(plan, kept, look\) \|\| !\("extras" in plan\) \|\| plan\.extras\.hook === null\) \{$'  # D-1168
  'web/src/usecases/toggle-rules-hook.ts|^  const id = rulesHookId\(kept\);$'  # D-1168
  'web/src/usecases/toggle-rules-hook.ts|^  return \{ id, hook: plan\.extras\.hook, on: edit\.event_overrides\[id\] \?\? true \};$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^import \{ addsRulesHook \} from "\.\./state/short-hook";$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^import \{ rulesHookId \} from "\.\./workers/render/rules-hook-id";$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^/\*\* The visuals of `before` that `edit` switches; the title the scene adds to a rules. plan is one, though no plan holds it\. \*/$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^  if \(addsRulesHook\(before, kept, true\)\) \{$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^    const id = rulesHookId\(kept\);$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^    if \(has\(id\) && !before\.items\.some\(\(item\) => item\.id === id\)\) \{$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^      items\.push\(\{ id, kind: "hook_title", anchors: undefined \}\);$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^    \}$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^  return items;$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^ \* title or an end card by its kind alone\. Every other switch is dropped\.$'  # D-1168
  'web/src/usecases/carry-overrides.ts|^  const pairs = switchedIn\(edit, before, kept\)$'  # D-1168
  # P568: the linter leaves the cutter's own code alone
  'web/eslint.config.js|^  globalIgnores\(\["dist/", "src/gen/", "src/wasm/pkg/", "playwright-report/", "test-results/"\]\),$'  # D-1180
  # P569: the one file of the bake that fetches, the tool from our own address
  'web/eslint.layers.js|^/\*\* P402 \(D-864, DC-49\): the one file that asks Pixabay.s file host\. \*/$'  # D-1181
  'web/eslint.layers.js|^export const LINK_FETCH_FILES = \[\.\.\.FETCH_FILES_BEFORE, "src/net/stock\.ts"\];$'  # D-1181
  # P578: what a session opens (plan 15.2, "Lines that change"); with the flags off each does what the old line did
  'web/src/workers/protocol.ts|^  openSession\(p: \{ clipId: ClipId; clipInfo: ClipInfo; short\?: ShortMedia \}\): Promise<void>;$'  # D-1174
  'web/src/workers/render.worker.ts|^async function openSession\(p: \{ clipId: ClipId; clipInfo: ClipInfo; short\?: ShortMedia \}\): Promise<void> \{$'  # D-1174
  'web/src/workers/render.worker.ts|^    const framed = p\.frame === undefined \|\| p\.frame\.length === 0 \? \{\} : \{ frame: p\.frame \};$'  # D-1174
  'web/src/workers/render.worker.ts|^    const textTop = LOOK_ON && openClip !== undefined \? await readTop\(openClip\) : undefined;$'  # D-1174
  'web/src/workers/render.worker.ts|^    const kept = atCatalog\(\{ transcript: p\.transcript, plan: p\.plan, edit: p\.edit, timeMap: p\.timeMap, \.\.\.applied, \.\.\.framed, \.\.\.text \}\);$'  # D-1174
  'web/src/usecases/pipeline-steps.ts|^  answered\(await pool\.render\.openSession\(\{ clipId, clipInfo, \.\.\.\(p\.short !== undefined && \{ short: p\.short \}\) \}\), run\.stage, signal\);$'  # D-1174
  'web/src/usecases/control-preview.ts|^    answered\(await whenReleased\(\(\) => pool\.render\.openSession\(\{ clipId, clipInfo, \.\.\.media \}\)\)\);$'  # D-1174
  # P578b: the export knows the new background (plan 15.2, "Lines that change"); nothing on: the same answers and the same key
  'web/src/workers/protocol.ts|^export type ExportedBrolls = \{ brollsMissing\?: number; logoMissing\?: true \};$'  # D-1177
  'web/src/usecases/export-brolls.ts|^/\*\* Whether every B-roll of the export is in its file, and the logo; when not, it is said\. \*/$'  # D-1177
  'web/src/usecases/export-brolls.ts|^export function brollsWhole\(\{ brollsMissing = 0, logoMissing \}: ExportedBrolls & \{ opfsPath: string \}\): boolean \{$'  # D-1177
  'web/src/usecases/export-brolls.ts|^  return brollsMissing === 0 && logoMissing !== true;$'  # D-1177
  'web/src/persistence/render-cache-repo.ts|^  if \(inputs\.profileKind !== "free" \|\| !\("brand" in inputs\.edit\)\) \{$'  # D-1176
  'web/src/persistence/render-cache-repo.ts|^  const edit: EditState & \{ brand\?: unknown \} = \{ \.\.\.inputs\.edit \};$'  # D-1176
  'web/vite.config.ts|^const RENDERER_FILES = \["src/wasm/pkg/render/offcut_render_bg\.wasm", "src/workers/render/export-loop\.ts", "src/workers/render/encoders\.ts", "src/workers/render/video-source\.ts"\];$'  # D-1176
  'web/src/ui/components/ExportButton.tsx|^        \{\.\.\.\(disabled \? \{ disabledReason: blockerText\(blocker\) \} : \{\}\)\}$'  # D-1179
  'web/src/ui/components/ExportButton.tsx|^      \{FEATURES\.finished_look \? <FasterExport clipId=\{clipId\} disabled=\{disabled\} \{\.\.\.\(disabled \? \{ disabledReason: blockerText\(blocker\) \} : \{\}\)\} /> : null\}$'  # D-1179
  'web/src/ui/components/CropOffsetControl.tsx|^        disabled=\{locked\}$'  # D-1208
  # P590: a click on Export first opens what the plan calls for; a batch's says that it is one
  'web/src/usecases/after-brand.ts|^/\*\* `run`, once the brand.s last change is drawn, or after two seconds at the most\. \*/$'  # D-1177
  'web/src/usecases/after-brand.ts|^export function afterBrand\(run: \(\) => void\): void \{$'  # D-1177
  'web/src/ui/components/ExportShortsBar.tsx|^ +afterBrand\(\(\) => void (confirmExport\(\)|beginExport\(\)|beginExport\(undefined, true\)|retryFailed\(\))\);$'  # D-1177
  'web/src/copy/messages.ts|^    availableAfterExport: "Available when the export finishes",$'  # DC-95
  # P599: the shadow's strength is read from the track: exactly the old number when the title is not behind
  'crates/offcut-scene/src/events/hook_title.rs|^        opacity: HOOK_SHADOW_OPACITY,$'  # D-1200
  # P600: the scene's brand and its title are read through the title's door; without a grid each does what the old line did
  'crates/offcut-wasm-render/src/scene_api.rs|^        let brand = crate::brand_api::given\(&input, &mut self\.logo\);$'  # D-1200
  'crates/offcut-wasm-render/src/scene_api.rs|^        let scene = scene\.with_hook_panel\(look\);$'  # D-1200
  # P600c: what the two loops, the paused picture and the style cards are given (plan 15.2, "Lines that change"); without a title behind each is the old one
  'web/src/workers/render/export-job.ts|^    (session: given\.session|source: given\.source),$'  # D-1202
  'web/src/workers/render/preview-job.ts|^    given\.(session|source),$'  # D-1202
  'web/src/workers/render/preview-job.ts|^  awaitBroll\(w, drawPaused\(state\.session, w\.feed, frame, position\)\);$'  # D-1202
  'web/src/workers/render/preview-job.ts|^      state\.session\.set_scene\(\{ \.\.\.scene, edit: \{ \.\.\.scene\.edit, style, \.\.\.look \}, profile, \.\.\.stillAt\(scene\.edit, t\) \}\);$'  # D-1203
  # P605, DC-93: the one item on the way becomes two, each after its flag; their tests
  'web/src/copy/landing.ts|^// brand.s lines follow its flag, so they change with the switch \(V6\.10, D-1146\)\.$'  # DC-93
  'web/src/copy/landing.ts|^    soon: "Coming soon",$'  # DC-93
  'web/src/copy/landing.ts|^    soon: eyebrow\(50, "Coming soon"\),$'  # DC-93
  'web/src/copy/landing.ts|^    heading: "Where Offcut is going\.",$'  # DC-93
  'web/src/copy/landing.ts|^      items: \[$'  # DC-93
  'web/src/copy/landing.ts|^        \{$'  # DC-93
  'web/src/copy/landing.ts|^          title: "Text behind you, new backgrounds",$'  # DC-93
  'web/src/copy/landing.ts|^          line: "Text behind the speaker and background changes, released only if they meet our quality bar\.",$'  # DC-93
  'web/src/copy/landing.ts|^        \},$'  # DC-93
  'web/src/copy/landing.ts|^      \],$'  # DC-93
  'web/src/copy/landing.ts|^    footnote: "In development\. What ships, and when, may change\.",$'  # DC-93
  'web/src/copy/landing.ts|^    everything: FEATURES\.brand_kit \? "Every feature above, your brand in the preview" : "Every feature above",$'  # DC-93
  'web/src/copy/landing.ts|^    features: \["Unlimited exports", "1080p, no watermark", \.\.\.\(FEATURES\.brand_kit \? \["Your logo, colours and font"\] : \[\]\)\],$'  # DC-93
  'web/src/copy/landing.test.ts|^// brand.s flag off and on\. The numbers in them are the product.s own limits\.$'  # DC-93
  'web/src/copy/landing.test.ts|^const m = vi\.hoisted\(\(\) => \(\{ brand_kit: false \}\)\);$'  # DC-93
  'web/src/copy/landing.test.ts|^  return \{ \.\.\.real, FEATURES: \{ \.\.\.real\.FEATURES, get brand_kit\(\) \{ return m\.brand_kit; \} \} \};$'  # DC-93
  'web/src/copy/landing.test.ts|^const page = async \(brand: boolean\) => \{$'  # DC-93
  'web/src/copy/landing.test.ts|^  m\.brand_kit = brand;$'  # DC-93
  'web/src/copy/landing.test.ts|^    expect\(soon\.later\.items\.map\(\(i\) => i\.title\)\)\.toEqual\(\["Text behind you, new backgrounds"\]\);$'  # DC-93
  'web/src/ui/landing/coming-soon.test.ts|^const m = vi\.hoisted\(\(\) => \(\{ brand_kit: false \}\)\);$'  # DC-93
  'web/src/ui/landing/coming-soon.test.ts|^  return \{ \.\.\.real, FEATURES: \{ \.\.\.real\.FEATURES, get brand_kit\(\) \{ return m\.brand_kit; \} \} \};$'  # DC-93
  'web/src/ui/landing/coming-soon.test.ts|^  \[false, \["Also in Offcut today", "Next", "On the way"\], \["Brand kit", "Text behind you, new backgrounds"\]\],$'  # DC-93
  'web/src/ui/landing/coming-soon.test.ts|^  \[true, \["Also in Offcut today", "On the way"\], \["Text behind you, new backgrounds"\]\],$'  # DC-93
  'web/src/ui/landing/coming-soon.test.ts|^\]\)\("the brand.s flag %s", async \(brand, groups, coming\) => \{$'  # DC-93
  'web/src/ui/landing/coming-soon.test.ts|^  m\.brand_kit = brand;$'  # DC-93
  'web/src/ui/landing/coming-soon.test.ts|^  expect\(\[today\.length, today\.some\(\(card\) => card\.textContent\?\.includes\("Coming soon"\)\)\]\)\.toEqual\(\[7, false\]\);$'  # DC-93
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
[ "$branch" = "v6.11-build" ] || fail "branch is '$branch', not v6.11-build"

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
#    files that only its second table or DC-93 to DC-95 name (their named lines
#    change, each by its ALLOW row), and the existing tests that gain cases.
ADDITIVE=(
  # Rust, B1
  crates/offcut-mp4/src/lib.rs crates/offcut-wasm-core/src/lib.rs
  # Rust, B4
  crates/offcut-render/src/lib.rs crates/offcut-scene/src/events/mod.rs
  crates/offcut-scene/src/events/hook_title.rs
  crates/offcut-wasm-render/src/lib.rs crates/offcut-wasm-render/src/session.rs
  # Worker
  web/src/workers/protocol.ts web/src/workers/render.worker.ts
  web/src/workers/render/export-job.ts web/src/wasm/load-core.ts
  web/src/wasm/load-render.ts
  # Page, data
  web/src/config/features.ts web/src/persistence/schema.ts
  web/src/persistence/opfs.ts web/src/persistence/render-cache-repo.ts
  web/src/state/blockers.ts
  # Page, steps
  web/src/usecases/look-defaults.ts web/src/usecases/pipeline-steps.ts
  web/src/usecases/control-preview.ts web/src/state/source-store.ts
  web/src/usecases/import-source.ts web/src/usecases/toggle-rules-hook.ts
  web/src/usecases/carry-overrides.ts web/src/usecases/after-brand.ts
  web/src/usecases/preview-interact.ts web/src/usecases/export-brolls.ts
  web/src/usecases/delete-account.ts web/src/usecases/account.test.ts
  # Page, screens
  web/src/ui/components/ProcessingCard.tsx web/src/ui/components/SourceGate.tsx
  web/src/ui/components/StylePanel.tsx web/src/ui/components/PreviewPlayer.tsx
  web/src/ui/components/ExportButton.tsx web/src/ui/layout/TopBar.tsx
  web/src/ui/components/CropOffsetControl.tsx
  web/src/ui/components/ExportShortsBar.tsx
  web/src/ui/components/WhatLeavesTable.tsx web/src/ui/pages/LegalPage.tsx
  web/src/ui/components/PlanItemList.tsx web/src/copy/control.ts
  web/src/copy/landing.ts
  # Build, tests' helpers, hooks
  package.json web/playwright.config.ts web/eslint.layers.js .gitignore
  web/src/gen/api.ts web/src/gen/domain.ts web/tests-e2e/helpers/fake-api.ts
  web/src/ui/dev-hooks.ts web/src/usecases/dev-faults.ts
  # Only the second table or DC-93 to DC-95 names these
  web/src/workers/render/preview-job.ts crates/offcut-wasm-render/src/scene_api.rs
  web/src/state/short-hook.ts web/src/copy/messages.ts web/eslint.config.js
  web/vite.config.ts web/src/config/features.test.ts
  web/src/copy/landing.test.ts web/src/ui/landing/coming-soon.test.ts
  web/tests-e2e/landing.spec.ts
  # Existing tests that gain cases, by name (plan section 12, "added")
  web/src/usecases/toggle-rules-hook.test.ts
  web/src/usecases/carry-overrides.test.ts
  web/src/usecases/regenerate-plan.test.ts
  web/src/persistence/render-cache-key.test.ts
  web/src/workers/render/text-top.test.ts
  web/src/usecases/export-brolls.test.ts
  web/src/usecases/preview-interact.test.ts
  web/src/usecases/export-shorts.test.ts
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
    web/vite.config.ts | web/vercel.json | web/public/*) return 0 ;;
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

# 7. The closed crates (D-1164; the SAB, "During implementation" 3) and the
#    server gain no file. The open crates, the fixtures and the page gain files
#    only where plan section 4 puts them; a unit test stands beside its source
#    (`*.test.ts`), named in plan section 12.
CLOSED_CRATES=(
  crates/offcut-dsp crates/offcut-detect crates/offcut-text
  crates/offcut-entitlement crates/offcut-vision crates/offcut-plan
  crates/offcut-types crates/offcut-api-types server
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
    "") ;;
    crates/offcut-dsp/* | crates/offcut-detect/* | crates/offcut-text/*) ;; # said above
    crates/offcut-entitlement/* | crates/offcut-vision/* | crates/offcut-plan/*) ;;
    crates/offcut-types/* | crates/offcut-api-types/*) ;;
    crates/offcut-mp4/src/picture_part.rs | crates/offcut-mp4/tests/picture_part.rs) ;;
    crates/offcut-wasm-core/src/picture_api.rs) ;;
    crates/offcut-render/src/behind.rs | crates/offcut-render/src/shaders/behind.wgsl) ;;
    crates/offcut-render/tests/behind_golden.rs | fixtures/golden/behind_*.png) ;;
    crates/offcut-scene/src/events/title_behind.rs | crates/offcut-scene/tests/title_behind.rs) ;;
    crates/offcut-wasm-render/src/behind_api.rs) ;;
    *) fail "new file outside the places of plan section 4: $path" ;;
  esac
done < <(new_files crates fixtures)
while IFS= read -r path; do
  case "${path%.test.ts}" in
    "" | web/src/workers/bake/longpipe/*) ;;
    web/src/workers/bake/bake-protocol* | web/src/workers/bake/bake.worker*) ;;
    web/src/workers/bake/cutter* | web/src/workers/bake/fake-cutter*) ;;
    web/src/workers/bake/cut-frames* | web/src/workers/bake/repair*) ;;
    web/src/workers/bake/shift* | web/src/workers/bake/runs* | web/src/workers/bake/read-part*) ;;
    web/src/workers/bake/cut-short* | web/src/workers/bake/look-numbers*) ;;
    web/src/workers/bake/compositor* | web/src/workers/bake/look.wgsl*) ;;
    web/src/workers/bake/compose-short* | web/src/workers/bake/apply-job*) ;;
    web/src/workers/bake/look-job* | web/src/workers/bake/facts* | web/src/workers/bake/place*) ;;
    web/src/workers/bake/empty-room* | web/src/workers/bake/title-cut*) ;;
    web/src/workers/render/baked* | web/src/workers/render/with-matte* | web/src/workers/render/export-job) ;;
    web/src/config/models/cutout.json | web/src/state/background-store*) ;;
    web/src/persistence/room-files* | web/src/persistence/walls-repo*) ;;
    web/src/usecases/drawn-media* | web/src/usecases/opened-as* | web/src/usecases/before-export*) ;;
    web/src/usecases/wall-intake* | web/src/usecases/still-background* | web/src/usecases/apply-background*) ;;
    web/src/usecases/save-empty-room* | web/src/usecases/title-seconds* | web/src/usecases/title-behind*) ;;
    web/src/usecases/poor-recording* | web/src/usecases/one-heavy-thing* | web/src/usecases/after-brand) ;;
    web/src/ui/components/PoorRecording.tsx | web/src/ui/components/poor-recording-line) ;;
    web/src/ui/components/Background[A-Z]*.tsx | web/src/ui/components/background-*) ;;
    web/src/ui/components/EmptyRoom.tsx | web/src/ui/components/TitleBehind.tsx) ;;
    web/src/ui/components/title-behind-switch | web/src/ui/components/cutter-choice) ;;
    web/src/ui/styles/background.module.css | web/src/copy/background* | web/eslint.background.js) ;;
    web/tests-e2e/background.spec.ts | web/tests-e2e/background-off.spec.ts | web/tests-e2e/behind.spec.ts) ;;
    web/public/models/cutout-v1/* | web/public/walls/shelf.jpg | web/public/walls/bright.jpg) ;;
    *) fail "new page file outside the places of plan section 4: $path" ;;
  esac
done < <(new_files web)
# No component test in a form the runner does not take (the SAB 11).
while IFS= read -r path; do
  [ -z "$path" ] || fail "a .test.tsx file never runs: $path"
done < <(new_files web | grep -E '\.test\.tsx$')
# No picture that is new and not named in plan section 4 (C3-13: no face of a
# real person in the repo). The ready walls are P582's.
while IFS= read -r path; do
  case "$path" in
    "" | web/public/walls/shelf.jpg | web/public/walls/bright.jpg | fixtures/golden/behind_*.png) ;;
    *) fail "a new picture or video that plan section 4 does not name: $path" ;;
  esac
done < <(new_files | grep -iE '\.(png|jpe?g|webp|gif|avif|heic|bmp|mp4|mov|webm|mkv|h264)$')

# 7c. The cutter's folder holds exactly plan section 3's two weights files, by
#     hash, and their licence.
for path in $(git ls-files --cached --others --exclude-standard -- web/public/models/cutout-v1); do
  want=
  case "${path##*/}" in
    model_xl.f16.bin) want=4f25cb0c267d8966329ea7882afd42a64856786d5de1a276b67eb20f42043fe4 ;;
    model_large.f16.bin) want=40ad8b9f538cf70b89b09a41f916ab441610c9a92ff4222a27071fa22fe92ae9 ;;
    LICENSE | WEIGHTS_LICENSE) continue ;;
    *) fail "a file that plan section 3 does not name: $path"; continue ;;
  esac
  [ "$(sha256sum "$path" | cut -c1-64)" = "$want" ] || fail "not the weights of plan section 3: $path"
done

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
#    control build's (V6.9 D-922), the brand build's (V6.10 D-1100) and the
#    room build's (V6.11 D-1160).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|dist-sound|dist-link|dist-layers|dist-control|dist-brand|dist-room|v6\.11-review|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
#    The V6.11 runner under any other name, by its first line, whole: the
#    prompts file and this gate quote its words inside longer lines.
runner_text=$(git grep -lE --untracked -e '^# V6\.11 batch runner \(Offcut\)[[:space:]]*$' -- . || true)
[ -z "$runner_text" ] || fail "the session runner's text is in the repo: $runner_text"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
git check-ignore -q web/dist-sound/x || fail "web/dist-sound/ is not git-ignored (D-727)"
git check-ignore -q web/dist-link/x || fail "web/dist-link/ is not git-ignored (DC-42)"
git check-ignore -q web/dist-layers/x || fail "web/dist-layers/ is not git-ignored (D-844)"
git check-ignore -q web/dist-control/x || fail "web/dist-control/ is not git-ignored (D-922)"
git check-ignore -q web/dist-brand/x || fail "web/dist-brand/ is not git-ignored (D-1100)"
git check-ignore -q web/dist-room/x || fail "web/dist-room/ is not git-ignored (D-1160)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' ':!scripts/v67-gate.sh' ':!scripts/link-gate.sh' ':!scripts/v68-gate.sh' ':!scripts/v69-gate.sh' ':!scripts/v610-gate.sh' ':!scripts/v611-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' -e '^scripts/v67-gate.sh$' -e '^scripts/link-gate.sh$' -e '^scripts/v68-gate.sh$' -e '^scripts/v69-gate.sh$' -e '^scripts/v610-gate.sh$' -e '^scripts/v611-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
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
