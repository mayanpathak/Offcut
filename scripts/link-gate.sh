#!/usr/bin/env bash
# The Link release's gate (docs/link/linkimplementation.md D-815, section 13.2;
# the SAB's gate in docs/link/coding-promptslink.md). From v67-gate.sh, with its
# locks replaced by three lists: frozen, additive and closed (checks 5 to 7).
# Run from the repository root before every commit: `bash scripts/link-gate.sh`.
# Prints "gate: ok", or one line per failed check and exits 1. It never prints
# a secret: a key is read from .env by name into a variable and only searched
# for.

set -u

# V6.7's closing commit: every file that exists there is frozen, additive or closed.
BASE=7a0727b

fails=0
fail() {
  echo "FAIL: $*"
  fails=$((fails + 1))
}

cd "$(git rev-parse --show-toplevel)" || exit 2

# A removed line of an additive file is allowed only by a pattern here. Each entry:
# "<file>|<extended regex matched against the removed line, without its leading ->"  # D-n
# A prompt that must remove a line adds its pattern here, with the D-number that
# allows it, in the same commit. Empty at the start of the release.
ALLOW=(
  # P368, D-782: the `DEFAULTS` expectation of features.test.ts is one line, so the new member
  # `link_source: false` changes it ("… music: false });" → "… music: false, link_source: false });").
  'web/src/config/features.test.ts|^    expect\(DEFAULTS\)\.toEqual\(\{ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: false, opus_audio: false, director: false, vision: false, finished_look: false, music: false \}\);$'  # D-782
  # P369, DC-41: the CSP's one line gains the helper's three addresses in connect-src, and check-hosts.mjs's
  # rule for the CSP (its heading line, its comparison, its message) and its last line name them.
  'scripts/check-hosts.mjs|^//   - the hosts in the CSP of web/vercel\.json are not exactly the asset host;$'  # DC-41
  'scripts/check-hosts.mjs|^if \(cspHosts\.length !== 1 \|\| cspHosts\[0\] !== assetOrigin\) \{$'  # DC-41
  'scripts/check-hosts.mjs|^      `but VITE_ASSET_BASE_URL is on \$\{assetOrigin\}\. They must be the same one host\.`,$'  # DC-41
  'scripts/check-hosts.mjs|^console\.log\(`check-hosts: ok\. \$\{files\.length\} files in web/dist; the only host is \$\{assetOrigin\}, the same as in the CSP\.`\);$'  # DC-41
  'web/vercel.json|^      \{ "key": "Content-Security-Policy",      "value": "default-src '\''none'\''; script-src '\''self'\'' '\''wasm-unsafe-eval'\''; worker-src '\''self'\''; style-src '\''self'\''; font-src '\''self'\''; img-src '\''self'\'' data: blob:; media-src '\''self'\'' blob: https://pub-f3fc62bf02b24aa59053b79f34d13f56\.r2\.dev; connect-src '\''self'\'' https://pub-f3fc62bf02b24aa59053b79f34d13f56\.r2\.dev; base-uri '\''none'\''; form-action '\''none'\''; frame-ancestors '\''none'\''" \},$'  # DC-41
  # P370, D-784 (As read (P370)): eslint.config.js is at the line limit, so its two lines that name the
  # files that call `fetch` each gain the link's on the same line: the import, and the end of FETCH_FILES.
  'web/eslint.config.js|^import \{ soundPolicies \} from "\./eslint\.sound\.js"; // V6\.7 \(As read \(P342\)\): the sound use-cases'\'' edges$'  # D-784
  'web/eslint.config.js|^  "src/wasm/load-render\.ts",$'  # D-784
  # P379, D-810: dropSource gains its optional second parameter, and the link's route goes before the two
  # that a dropped file has ("if (…)" → "} else if (…)").
  'web/src/usecases/import-source.ts|^export async function dropSource\(file: File\): Promise<DropOutcome> \{$'  # D-810
  'web/src/usecases/import-source.ts|^    if \(FEATURES\.finished_look\) \{$'  # D-810
  # P380, D-812: the three comparisons read the limit from `link_limits`, and the two imports lose its names.
  'server/src/plan/shorts_route.rs|^use offcut_types::\{DurMs, MAX_SOURCE_DURATION, PlanSource, SHORTS_BODY_LIMIT\};$'  # D-812
  'server/src/plan/shorts_route.rs|^    if duration == 0 \|\| duration > MAX_SOURCE_DURATION\.get\(\) \{$'  # D-812
  'server/src/plan/shorts_route.rs|^    if body\.duration\.get\(\) == 0 \|\| body\.duration > MAX_SOURCE_DURATION \{$'  # D-812
  'server/src/transcribe/route.rs|^use offcut_types::\{MAX_CLIP_DURATION, MAX_SOURCE_WINDOWS\};$'  # D-812
  'server/src/transcribe/route.rs|^    if index < total && total <= MAX_SOURCE_WINDOWS \{$'  # D-812
  'web/src/gen/api.ts|^cloud_transcribe: boolean, \};$'  # D-812: generated; the closing brace moves after the new field
  # P382, DC-45 (the founder's B2-Q1): one more event and its five enums, so four counts; and the generated
  # union of events, which is one line.
  'crates/offcut-api-types/src/lib.rs|^        assert_eq!\(names\.len\(\), 61\);$'  # DC-45
  'crates/offcut-api-types/src/lib.rs|^        assert_eq!\(docs\.lines\(\)\.count\(\), 25\);$'  # DC-45: the same test's count of events
  'crates/offcut-api-types/src/analytics.rs|^    const SAMPLES: \[&str; 25\] = \[$'  # DC-45
  'server/tests/analytics_allowlist.rs|^    assert_eq!\(stored\.len\(\), 25\);$'  # DC-45
  'server/tests/analytics_allowlist.rs|^    assert_eq!\(bodies\.len\(\), 27\);$'  # DC-45: the same added case, counted once more
  'web/src/gen/api.ts|^from_short\?: boolean \| null, \} \} \| .*"short_action", "props": \{ action: ShortActionKind, style: ShortStyle, parts_bucket: PartsBucket, \} \};$'  # DC-45: generated
  # P384a, D-828 (the checkpoint's Q8): the person's bucket is chosen by the setting.
  'server/src/transcribe/route.rs|^        RouteGroup::TranscribeWindowUser$'  # D-828
  # P384b, D-827 (the founder's B2-Q3): the header's hosts are compared one by one, no longer counted.
  'web/tests-e2e/landing.spec.ts|^  expect\(allowed\.size\)\.toBe\(2\);$'  # D-827
  'web/tests-e2e/landing.spec.ts|^  expect\(assetHosts\)\.toHaveLength\(1\);$'  # D-827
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
[ "$branch" = "link-build" ] || fail "branch is '$branch', not link-build"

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

# 5. The additive list (plan section 4, second table): the existing files this
#    release may add lines to. package.json is here so that the existing
#    build:e2e* lines cannot change. The two test files are D-815's two named
#    classes: the flag literals of features.test.ts (P368) and one added case in
#    analytics_allowlist.rs (P382).
ADDITIVE=(
  web/src/config/features.ts web/src/config/features.test.ts
  package.json web/playwright.config.ts .gitignore
  web/vercel.json scripts/check-hosts.mjs
  web/src/ui/pages/LongPage.tsx
  web/src/usecases/import-source.ts web/src/usecases/run-source-pipeline.ts
  web/src/workers/media.worker.ts web/src/workers/protocol.ts
  crates/offcut-types/src/source.rs crates/offcut-types/src/lib.rs
  crates/offcut-mp4/src/lib.rs crates/offcut-wasm-core/src/source_api.rs
  server/src/transcribe/route.rs server/src/plan/shorts_route.rs
  server/src/router.rs server/src/main.rs server/src/lib.rs
  crates/offcut-api-types/src/transcribe.rs crates/offcut-api-types/src/analytics.rs
  server/tests/analytics_allowlist.rs
  web/src/copy/messages.ts
  # As read (P379): the two generated files, which CI compares with what `pnpm gen:types` makes of the Rust above.
  web/src/gen/domain.ts web/src/gen/api.ts
  # As read (P370): the lint's lists of who may call `fetch` and who may import whom.
  web/eslint.config.js web/eslint.sound.js
  # The founder's answer of 2026-12-19 (B2-Q1, DC-45): the two files that list every event and its enums gain
  # `link_import`'s lines, and nothing else.
  server/src/analytics/mod.rs crates/offcut-api-types/src/lib.rs
  # The founder's answer of 2026-12-19 (B2-Q3, D-827): two cases of this spec counted the hosts of the security
  # header, which gains the helper's three (DC-41, L-9).
  web/tests-e2e/landing.spec.ts
  # The founder's checkpoint answer Q8 (D-828): one more group, for the windows of a server that takes links.
  server/src/rate_limit.rs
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
    additive_only "$file" "additive, D-815"
  else
    fail "a file of the additive list was deleted: $file"
  fi
done

# 6. Frozen and closed (D-815): no other file that exists at the base may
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

# 7. The crates this release has no business in gain no file either (D-815).
CLOSED_CRATES=(
  crates/offcut-dsp crates/offcut-scene crates/offcut-plan
  crates/offcut-detect crates/offcut-text crates/offcut-entitlement
)
while IFS= read -r path; do
  [ -z "$path" ] || fail "new file in a closed crate: $path"
done < <(git diff --no-renames --name-only --diff-filter=A "$BASE" -- "${CLOSED_CRATES[@]}"
  git ls-files --others --exclude-standard -- "${CLOSED_CRATES[@]}")

# 7b. No .onnx file, tracked or untracked, outside the face model's folder
#     (V6.5 D-617, D-626, F-9).
for path in $(git ls-files --cached --others --exclude-standard -- '*.onnx' | grep -v '^web/public/models/face-v1/'); do
  fail "an .onnx file outside web/public/models/face-v1/: $path"
done

# 8. Nothing private is tracked or staged, and the session runner never enters
#    the repo. The labelled set (corpus/long/) is git-ignored (V6.4 D-596) and
#    no path under it is tracked or staged; the vision, look and sound builds'
#    folders are ignored too (V6.5 D-624, V6.6b D-659, V6.7 D-727), and so is
#    the link build's (DC-42).
private=$(git ls-files --cached | grep -E '(^|/)\.env|testclips|\.gen-local|dist-flags|dist-vision|dist-look|dist-sound|dist-link|^fixtures/\.gen' || true)
[ -z "$private" ] || fail "a private file is tracked: $private"
runner=$(git ls-files --cached | grep -iE '(^|/)CLAUDE\.md$' || true)
[ -z "$runner" ] || fail "a CLAUDE.md is tracked: $runner (the session runner stays outside the repo)"
#    The Link runner under any other name, by its first line.
runner_text=$(git grep -lF --untracked -e '# Link batch runner (Offcut)' -- . ':!scripts/link-gate.sh' || true)
[ -z "$runner_text" ] || fail "the session runner's text is in the repo: $runner_text"
git check-ignore -q corpus/long/probe || fail "corpus/long/ is not git-ignored (V6.4 D-596)"
git check-ignore -q web/dist-vision/x || fail "web/dist-vision/ is not git-ignored (V6.5 D-624)"
git check-ignore -q web/dist-look/x || fail "web/dist-look/ is not git-ignored (D-659)"
git check-ignore -q web/dist-sound/x || fail "web/dist-sound/ is not git-ignored (D-727)"
git check-ignore -q web/dist-link/x || fail "web/dist-link/ is not git-ignored (DC-42)"
long=$(git ls-files --cached -- corpus/long || true)
[ -z "$long" ] || fail "a path under corpus/long/ is tracked or staged: $long"

# 9. Every source file is in TS §5, and within the line limit.
node scripts/check-file-tree.mjs > /dev/null 2>&1 || fail "check-file-tree.mjs: $(node scripts/check-file-tree.mjs 2>&1 | tail -n 1)"

# 10. TS §53.4: the study folder is never named outside docs/ (V6.4 D-558).
study=$(git grep -ilE 'tooscut|old_project_study_editor' -- . ':!docs' ':!scripts/v63-gate.sh' ':!scripts/v64-gate.sh' ':!scripts/v65-gate.sh' ':!scripts/v651-gate.sh' ':!scripts/v66b-gate.sh' ':!scripts/v67-gate.sh' ':!scripts/link-gate.sh' || true)
[ -z "$study" ] || fail "the study folder is named outside docs/: $study"
study_new=$(git ls-files --others --exclude-standard | grep -v -e '^docs/' -e '^scripts/v6[345]-gate.sh$' -e '^scripts/v651-gate.sh$' -e '^scripts/v66b-gate.sh$' -e '^scripts/v67-gate.sh$' -e '^scripts/link-gate.sh$' | xargs -r grep -ilE 'tooscut|old_project_study_editor' 2>/dev/null || true)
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
