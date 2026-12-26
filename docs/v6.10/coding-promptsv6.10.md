# Offcut V6.10 — coding-promptsv6.10.md (Setup, Prompts 534–564, Close)

Source documents: `docs/v6.10/v6.10implementation.md` (the plan, draft 5, the final draft: **§n**; decisions **D-1100 to D-1152**, of which D-1133 to D-1145 and D-1149 to D-1151 left with the memory, D-1153 to D-1159 free; the founder's answers **AC-1 to AC-21**; declared changes **DC-86 to DC-90**), `docs/v6.10/v6.10buildplan.md` (the build plan, **BPn**: batches **B1 to B3**, milestones **M0 to M4**, the stops agreed in advance) and `docs/v6.10/experiments.md` (**TE-81, TE-82, TE-84**, G-16). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (Entry 504 is Setup's). Written 2026-12-26 against the code at `v6.9-build` = `ad777c0`. The files and symbols the prompts name were opened by the planner or by the three audit rounds (`reports/v6.10-audit-1.md` to `-3.md`, outside the repo; their prompt numbers are an earlier draft's). **The creator memory is not in this release** (AC-21, D-1152): `creator-memory-later.md` is read by no prompt.

**How to use.** The founder types `Run B1` to `Run B3`, then `Run Close`; `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the V6.10 runner, outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch, in its first ten minutes:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed; ask them **all at once, as clickable options** (the recommended one first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order **without stopping**.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5.2; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Testing: only what is being written, once.** The new tests; the existing tests of each existing file changed, by test file; the type check and the linter of the touched package; clippy of each crate touched. The browser specs run where a prompt says. The older media suites run once, in P563. CI is the broad run.
4. **Milestones.** A prompt marked **"Milestone M<n>"** ends by running that milestone's list (BP3) and writing each line's result into its entry. A red line with a row in BP4 takes that row; any other red line is a stop (S) (D-1102).
5. **Stops.** Every "Stop and ask" is **(U)**, decided unattended (take the stated default, mark the entry "Decided unattended (reversible)", list it in the report) or **(S)**, stops the chain (commit what is proven at a clean point, stop, put the question first in the report). BP4 settles the known ones. **If the founder is at the keyboard,** ask and go on with the answer.
6. **A batch starts** only if the one before has its last commit and its milestone ticked. A prompt too large stops at a clean point, commits what is proven, and the rest is `P<nn>b` in the same batch.

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change, the tests to run, and **the one thing most likely to break**. Then read the previous prompt's five lines in `$KIT/handoff.md`.

Short forms, as in the plan: S = `crates/offcut-scene/src`, R = `crates/offcut-render/src`, W = `crates/offcut-wasm-render/src`, UC = `web/src/usecases`, C = `web/src/ui/components`. **lp** = logical pixels on 1080 × 1920.

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
KIT=/c/Users/Mayan/v6.10-review/kit          # durable: handoff.md, session-answers.md, inventory.md, base/, te81/, te82/, te84/, g16/, brand-made/, harness/, stack/, logs/
BASE=$(cat $KIT/base.txt)                    # written by Setup: the commit v6.10-build starts from (ad777c0)
git branch --show-current                    # v6.10-build, always
```

`$SCRATCH` is the session's scratchpad (throwaway); **anything a later batch needs goes in `$KIT`**. `$KIT` already holds the planner's `map*.md` and `session-answers.md`: add to them, never overwrite. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r`; ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext`; never edit a script while it runs; before a Rust build check C: has at least 10 GB free. **Another session may be building the Android app in `sh2clips/offcut-app/` on this computer:** never touch it; before a measurement look whether it is busy (`tasklist`), and wait or say so.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, the named places of every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; code by `grep -n` for the symbol then a ranged read. Never read the specs, the plan, the changelog or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file and §6 every new name: **use those names, letter for letter.**
3. **Prompts name places by symbol.** A line number in the plan is the base's (`ad777c0`): find the place by the symbol or the text.
4. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
5. **Precedence.** The founder's requirements (plan §1.4) and AC-1 to AC-21, then D-1100 to D-1159, bind, also where they refine TS, PS or BP. Otherwise TS wins over the plan, and PS over both.

**During implementation**

1. Only this prompt's scope. **What the plan does not name is left out** (requirement 7). A new file under `crates/`, `server/`, `web/`, `scripts/` or `fixtures/` needs its TS §5 row in the same commit.
2. **New behaviour goes into new files.** An existing file changes only if plan §15.2 lists it, by added lines. A removed or changed line needs its `ALLOW` pattern citing its D- or DC-number, in the same commit; plan §15.2's second table names them all. Any other needs a D-number (D-1153 on) in the plan and the entry first (BP4).
3. **Closed crates** (D-1103; no line, no new file): `offcut-dsp`, `offcut-mp4`, `offcut-detect`, `offcut-text`, `offcut-entitlement`, `offcut-vision`, `offcut-wasm-core`. **Not touched by any prompt either:** `server/`, `offcut-plan`, `offcut-api-types`. **Open for plan §15.2's lines only:** `offcut-scene`, `offcut-render`. **Frozen:** every golden, snapshot, fixture, spec and test at `$BASE`, beyond the classes plan §15.2 names. **Never touched:** `start-export.ts`, `messages.ts`, `eslint.config.js`, `media.worker.ts`, `frame-clip.ts`, `clip-store.ts`, the time map.
4. **With the flag off, nothing of this release is fetched, computed, written or offered,** but DC-86 to DC-89. `FEATURES` is read at run time, so the bundler removes nothing by itself: **an old file reaches a new use case or store only by `await import()` inside `if (FEATURES.brand_kit)`, and a new component only by `lazy()`.** The one exception is `state/brand-store.ts` (plan §6.1).
5. **The kit never reaches a Free export,** and only Rust decides that (D-1116). **Nothing is built or prepared for the creator memory** (D-1152).
6. **A failure of this release falls back to today's behaviour (plan §15.4).** A logo that cannot be read, a kit that cannot be drawn never fail a short, an export or the start of the page.
7. No source file over 700 lines above its test module (`node scripts/check-file-tree.mjs`); plan §1A lists the ones with almost no room. Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. `cargo fmt` before every commit that touches Rust. After a change under `web/tests-e2e`: `pnpm exec tsc --noEmit -p tests-e2e/tsconfig.json` in `web/`.
8. **Words a person reads** come from plan §10 and §14 and stand in `copy/brand.ts`, `copy/control.ts` or `copy/landing.ts`. **No use case imports `copy`** at its top: a use case answers with a reason, the component words it (the one message of `export-brolls.ts` is loaded with `await import()`). Every tuned number is a named constant in the file the plan names. A temporary file is `zz-…`/`zz_…` and is deleted, or kept in `$KIT`, before the gate.
9. **A component's test** is a `*.test.ts` file whose first line is `// @vitest-environment jsdom`, without JSX, as `C/asset-box.test.ts` is: the runner takes no `.tsx`. **A field that is read while a person types is tested by typing letter by letter,** never by filling it in one go.
10. **Imports.** A use case that calls another needs its row in `web/eslint.brand.js` (made in P544), and so does a `persistence` file that takes a type from `state`; each prompt adds its own rows there. `eslint.config.js` is full.
11. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.local`, `.env.deploy`, a token or a key; never `cat` those files; never source `.env.deploy`. No prompt needs the AI's key.
12. **Privacy.** No new analytics event and no new member of one (D-1105). No real video's link, ID, title or words in the repo; nothing of the founder's logo, colours or shorts either: they stay in `C:/Users/Mayan/v6.10-review/`.
13. **No real AI call** in any prompt: recorded answers and the fake API only.
14. **No new dependency,** in Rust, in the page or in the tests (plan §3). **Ask before installing anything.**
15. The study folder (`sh2clips/old_project_study_editor/`) is not needed by any prompt and is never named outside `docs/`. `offcut-app/`, `offcut-helper-yt/` and the older kits are never edited: what is needed is copied.
16. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`, anything from `$KIT`, or a video. Long runs detached, logs in `$KIT/logs/`, read from a tail; no foreground command over 10 minutes. Stop only programs the session started, by their process id. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
17. **Builds.** `web/dist-brand/` (the flag on) and `web/dist-control/` (**the flag off:** the flags V6.9 shipped) only through `$KIT/harness/build-keyed.sh`; a keyed build's variable is unset afterwards (the gate checks). Built again only when page or wasm code changed since. `pnpm build` (production) only in P561 and P563.
18. **Types.** After a change of a Rust type that crosses to the page: `bash scripts/gen-types.sh`, and `web/src/gen/*.ts` in the same commit.
19. **Branch.** Commit on `v6.10-build` only; push only where the prompt says, after `cargo deny check`. Never push `main`, force-push, merge, tag, or change Render, Vercel, GitHub variables or provider settings. Before a push, read `gh repo view --json visibility`: on PUBLIC push; on PRIVATE leave the push to the founder's public window and say so (BP4).

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision in the plan. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then the tests of "How to use" point 3; then `bash scripts/v610-gate.sh > $SCRATCH/gate.txt; echo $?` (the exit code read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. Add an entry of **about 25 lines** to V6 CL in the same commit: what changed, differences from the plan, the DC lines, every `ALLOW` pattern added and its number, the tests run with their counts, the milestone's lines where the prompt ends one, "Batch: B<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Commit `V6.10 P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>`. The commit's title is the prompt's title.

**In each block below,** "New files" and "Changes" name every file of the prompt but these, which any prompt may touch: `docs/v6/v6changelog.md`, `docs/technicalspec.md` (§5's rows), the plan's ticks and "As read" notes, `scripts/v610-gate.sh` (its `ALLOW` rows), `web/eslint.brand.js` (its rows) and `web/src/gen/*.ts`.

---

# Batch B1 — The drawing, proven

## Setup — The branch, the gate, the kit. **Milestone M0**

**Effort: Medium.** **Depends on:** B1's pre-flight.

**Objective.** `v6.10-build` holds these documents; the gate is one script; the kit exists and says what it really holds.

**Read first.** Plan §1A (the table), §3, §15.2 whole; V6 CL's last entry (503); `scripts/v69-gate.sh` (the model: read it once, whole); `C:/Users/Mayan/v6.9-review/kit/` by `ls`, then its `base/README.md`, `harness/build-keyed-control.sh`, `harness/base-lists.sh`, `harness/zz-run-spec.sh`, `stack/api-meter.sh` (its comments), `stack/make-creator.sh`.

**New files.** `scripts/v610-gate.sh`; the five documents of `docs/v6.10/` (they are there, untracked). **Changes.** `.gitignore`.

**Do.**

1. Check the tree: on `v6.9-build` at `ad777c0`, only `docs/v6.10/` untracked. `git fetch`; `origin/main` is `806cd72`, and `git diff --stat origin/main ad777c0` names documents only. `git switch -c v6.10-build` from `ad777c0`.
2. `mkdir -p $KIT/{logs,base,te81,te82,te84,g16,brand-made,tools,stack,harness}`; write `ad777c0` to `$KIT/base.txt`. `handoff.md` gains a heading "The build"; `session-answers.md` gains the pre-flight's answers under a heading of its own.
3. Copy from `C:/Users/Mayan/v6.9-review/kit/` (read only): `harness/` (scripts only), the scripts of `stack/` (no log, no pid file, **not** `keys-allowed.txt`), `tools/gitleaks/`, `te50/`, `base/compare-lists.py`, `base/make-shorts.py`, `base/shorts/`. In every copied script the kit's path becomes this one: `grep -rl "v6.9-review" $KIT/harness $KIT/stack` is empty afterwards. `build-keyed-control.sh` becomes `build-keyed.sh` (same arguments).
4. **`$KIT/inventory.md`:** the labelled videos of `corpus/long/` with their numbers L01 to L14 as `corpus/long/INDEX.md` has them; for each: which request body it has (`request.json`, `request-page.json`, none), whether `labels.json` is there, its length; the 11 test shorts, and for each the kinds of visual its recorded plan holds, its framing (one person, two, wide) and whether it has an end card (TE-81 needs this). No title, link or words.
5. **The kit's account is a Creator in the local database** (port 9000): `make-creator.sh` run once and checked.
6. `.gitignore` gains `web/dist-brand/`.
7. `scripts/v610-gate.sh` from `v69-gate.sh`: `BASE=ad777c0`; branch `v6.10-build`; `ALLOW` empty; **additive** = plan §15.2's first table, file by file, and after it the files that only its second table or DC-90 names, and the existing tests that gain cases; **closed crates** = SAB 3's seven. **New files in the open crates only** at the places of plan §4: `offcut-scene/src/brand/`, `offcut-scene/tests/brand_*.rs`; `offcut-render/tests/{picture_store,brand_golden,brand_words}.rs`; `offcut-wasm-render/src/brand_api.rs`; `fixtures/brand/`, `fixtures/golden/brand_*.png`. The new build folder in its private list and its ignore checks; its own name in the study check's exemptions; the runner found by a whole line that is `# V6.10 batch runner (Offcut)`. Each list proven once by a scratch change that makes it fail, then undone.
8. Spec notes, no content moved: TS §50 and PS §9.5 each get under their heading: "Where `docs/v6.10/v6.10implementation.md` refines this section, the plan binds until P564 copies it back."
9. The floor, without a local run: the counts of the last full CI run on `main`, copied into the entry. `cargo deny check`.
10. V6 CL **Entry 504:** V6.10 opened; the base; the requirements; what is in and out (the queue of videos cut; the creator memory after launch; no editing by words, AB-31); DC-86 to DC-90 named; the gate's lists; what the inventory lacks. Commit `V6.10 setup: the documents, the gate, the kit`. No push.

**Stop and ask.** The tree is not as step 1 says: **(S)**. `cargo deny` reports an advisory on the base: BP4. The kit of V6.9 lacks something step 3 names: **(U)**, said in the inventory.

**Acceptance.** M0's four lines in the entry.

---

## P534 — The flag and the test build

**Effort: Low.** **Depends on:** Setup. **DECLARED CHANGE DC-90** (the flag list).

**Objective.** `brand_kit` exists, off; `web/dist-brand/` builds with it on and is served on port 4185.

**Read first.** Plan D-1100, §3; `web/src/config/features.ts` and its test (how `layers` needs `music`, how an unknown name throws); `package.json`'s `build:e2e:control` and `e2e:media:control`; `web/playwright.config.ts` by `grep -n "CONTROL_\|media-control\|4182\|FLAG_SUITES"`.

**New files.** None. **Changes.** `web/src/config/features.ts`, `web/src/config/features.test.ts`, `package.json`, `web/playwright.config.ts`.

**Do.**

1. `features.ts`: the member, default false, with its doc comment. A build with it and without `finished_look` throws, with the flag's name in the message.
2. `features.test.ts`: the list of every flag gains one (its line's `ALLOW` row cites D-1100); with `finished_look` it is taken; without it the build throws.
3. `package.json`: `build:e2e:brand` = the control line plus `brand_kit`, into `dist-brand`; `e2e:media:brand`. `playwright.config.ts`: the project `media-brand` (`brand.spec.ts`, which does not exist yet), its server on 4185 started only where the build exists; `brand-off.spec.ts` joins `FLAG_SUITES` beside `control-off.spec.ts`, with one comment line.
4. `bash $KIT/harness/build-keyed.sh <repo> build:e2e:brand p534`, detached. Read the built flags object in the bundle and list every flag in the entry. `dist-control` is **not** built: the folder that is there is V6.9's own build, and P553 needs it once as it is: copy it to `$KIT/base/dist-v69/`.
5. Into `$KIT/handoff.md`: the two build commands, which folder means what, the two ports.

**Stop and ask.** None beyond BP4.

**Acceptance.** The features test green; the built flags right; the web type check and linter; `gate: ok`.

---

## P535 — The picture store, cured; the baselines

**Effort: High.** **Depends on:** Setup. **DECLARED CHANGE DC-86.**

**Objective.** A picture never vanishes after a frame that has no text and no picture; every later comparison has its base, made from this tree.

**Read first.** Plan D-1106, §1A ("The renderer's picture store"), §6.3 (`forget_uploads` only), §15.1; `$KIT/map-drawing.md` rows A1, A2; `R/vello_backend.rs`: `Overlay`, `render`, `render_mask`, `set_images`; `crates/offcut-render/tests/common/` and `mask.rs` (how a test gets a device and reads a frame back); in the cargo registry `vello-0.11.0/src/lib.rs` by `grep -n "mark_override_image_dirty\|override_image"`; `C:/Users/Mayan/v6.9-review/kit/base/README.md` (what a base holds).

**New files.** `crates/offcut-render/tests/picture_store.rs`. **Changes.** `crates/offcut-render/src/vello_backend.rs`.

**Do.**

1. **First the test, on today's code.** On **one** renderer: a list with a picture; a list with shapes only; the first list again: the third frame equals the first, pixel for pixel. The same with a mask (`render_mask`) in the middle. Both twice over, so that a second loss is seen. Run it: **it must fail.** The output goes into the entry.
2. The cure: `Overlay::forget_uploads` marks every held picture dirty; called after a render whose encoded scene has no patch: in `render` by `self.scene.encoding().resources.patches.is_empty()`, in `render_mask` by its own local scene's. The last expression of each becomes a `let`, then the call, then the result (the `ALLOW` rows cite D-1106). A comment says why, in two lines.
3. The test passes. All golden tests of `offcut-render` (`golden_frames`, `frost`, `image_draw`, `layered`, `mask`, `look_lists`): green, no picture changed.
4. **The baselines of plan §15.1, from this tree.** `dist-control` built (the flag off) and copied to `$KIT/base/dist-base/`. Then, as V6.9's `base/README.md` describes, into `$KIT/base/`: the drawing lists of every tenth frame of the 11 test shorts and 3 clips; two exports (clip 1, one stitched short), each made twice, so that the base's own difference between two runs is known; the body of a `/plan` and a `/shorts` request; the 32 snapshots of the prompts with their hashes; the sizes of the main bundle and the render module, raw and compressed; the IndexedDB versions, the folder names in the browser's storage; the time of the page's start with a long video waiting, and of the long page to its list. A `README.md` beside them.
5. The lists of this base against `C:/Users/Mayan/v6.9-review/kit/base/layers/`: equal (the cure changes no list). A difference is explained before going on.

**Stop and ask.** The test does not fail in step 1: BP4's row **(U)**. A golden changes: **(S)**.

**Acceptance.** The test's red and green output; every golden green and unchanged; the baselines with their README; clippy of `offcut-render`; `gate: ok`.

---

## P536 — The colours: the rule and the theme

**Effort: Medium.** **Depends on:** Setup.

**Objective.** One rule in TypeScript turns a chosen colour into the drawn one; the scene makes a theme from two colours; both sides read the same fixture; every style stays readable.

**Read first.** Plan D-1111, D-1112, §6.2 (`theme`, `hex`), §7.1, §7.2; `S/theme.rs`: `Theme`, `default_for`, `Rgba::opaque`; `S/styles.rs` by `grep -n "pop"`; `crates/offcut-scene/tests/styles_use_theme.rs`; `S/lib.rs` lines 1 to 45.

**New files.** `web/src/usecases/brand-colors.ts`, `web/src/usecases/brand-colors.test.ts`, `fixtures/brand/colors.json`, `crates/offcut-scene/src/brand/mod.rs`, `crates/offcut-scene/tests/brand_theme.rs`. **Changes.** `crates/offcut-scene/src/lib.rs` (one line, `pub mod brand;`: 700).

**Do.**

1. `brand-colors.ts`, pure, no import: `drawnColor(hex)` → `{ hex, why: "exact" | "lifted" | "neutral" }` by §7.1's four steps; `closeToWhite(hex)`; `isHex(text)` for six digits, `threeToSix(text)`. Constants: `BRAND_MIN_CONTRAST = 5.5`, `NEUTRAL_CHROMA = 0.03`, `NEAR_WHITE = 1.25`, `PANEL = "#101014"`. OKLCH by the published matrices, in this file.
2. `fixtures/brand/colors.json`: at least §7.1's 14 inputs, the 8 of TE-82 and today's accents, each with its drawn colour and `why`. Made from the function, then compared with §7.1's table: within 1 in each channel.
3. `S/brand/mod.rs`: `hex`, `theme(style, main, second)`: `accent` = main, `accent_alt` = second or main; without a main `Theme::default_for(style)`, equal; a second alone changes nothing. No bare `Rgba {` in the folder (`styles_use_theme.rs` searches for it).
4. `brand-colors.test.ts`: every row of the fixture; monotone: a lifted colour keeps its hue within 2 degrees; upper case, lower case, three digits, rubbish.
5. `brand_theme.rs`: reads the fixture's drawn colours; 11 styles × 12 colours on built scenes with a caption of every state (spoken, key word, highlighted number) and with cards: every text command reads at 4.5 : 1 or more on what is drawn under it, where that is a flat colour (a pill, a panel, an outline); the second colour is on key words only (change it: no other command moves); no kit: the theme and the lists are equal to today's.

**Stop and ask.** A style cannot reach 4.5 : 1 with a colour at 5.5 : 1: report which command, and raise `BRAND_MIN_CONTRAST` by the smallest half step that passes, at most to 6.5 **(U)**.

**Acceptance.** Both test files; the older scene tests that read a theme (`styles_use_theme`, `display_list_snapshots`); clippy; `gate: ok`.

---

## P537 — The font, the letters it lacks, the titles too wide for it

**Effort: High.** **Depends on:** P536.

**Objective.** A brand font replaces two faces and nothing else; no letter and no visual is lost because of it.

**Read first.** Plan D-1113, D-1114 (what `covers` is for), §6.2, §7.3, §1.3; `S/fonts.rs`: `FontSet`, `same_faces`, `build_embedded`, the test `latin()`; `S/lockup.rs` by `grep -n "LOCKUP_"`; `S/events/hook_title.rs` by `grep -n "Ok(None)"`; `S/lib.rs`: `build_scene`, the struct `Scene` (where `tracks` and `emojis` are); `crates/offcut-render/tests/look_lists.rs` and `crates/offcut-scene/tests/sound_lists.rs` by `grep -n "seed\|label("` (the 200 seeded plans).

**New files.** `crates/offcut-scene/tests/brand_font.rs`. **Changes.** `crates/offcut-scene/src/fonts.rs` (one function), `crates/offcut-scene/src/brand/mod.rs` (P536's file).

**Do.**

1. `fonts.rs`: `with_face`, as §6.2 has it; a missing key changes nothing.
2. `brand/mod.rs`: `BrandFont` (four values), `fonts(font)`: keys 1 and 4 replaced, `None` is `FontSet::embedded()`; `covers(text)`: §7.3's list, each character asked with its upper case too; `build(input)`: one build when the faces are the embedded ones (`same_faces`), else two, and Offcut's own is the answer when the first failed or has fewer tracks of **any one** kind, or fewer emojis.
3. `brand_font.rs`: per style, which commands change face (§7.2's column "Brand font", also that Tech, the quote card, the text moment and list items do not); each covered character and its upper case shaped in each of the four faces with no missing glyph; ₹, ł, Cyrillic, Devanagari not covered, U+00AD and U+00FF and U+00B5 neither; made-up hooks whose accent is "COMMUNICATION", "ENTREPRENEURS" and "RESPONSIBILITY", long card values and headings; the 200 seeded plans: in each font no visual of any kind is lost; no font: the same `FontSet`, and `build` calls `build_scene` once (counted by the shape cache or by time, whichever the code allows; say which).
4. **How often a font gives way:** of the 200 seeded plans, for each font, the number that keep Offcut's. Into the entry and `$KIT/handoff.md`: CP 1 shows it.

**Stop and ask.** More than a quarter give way in a font: BP4 **(U)**.

**Acceptance.** The new test file; `fonts.rs`' own tests; clippy; `gate: ok`.

---

## P538 — The door in Rust: the kit read, never on Free

**Effort: High.** **Depends on:** P536, P537.

**Objective.** A scene whose edit carries a kit is drawn with it, never for a Free export; the edit's record can say "without my brand".

**Read first.** Plan D-1110, D-1114, D-1115, D-1116, D-1125, §6.1 whole, §6.6 (the Rust block), §15.2's four rows of `scene_api.rs`, §15.3; `W/scene_api.rs`: line 13, `EditInput`, `SceneInputValue`, `scene_of`, `set_scene`, and how `LookGiven` is read; `crates/offcut-types/src/edit.rs` around `join_zoom`; `crates/offcut-types/src/` by `grep -n "enum EventParams"`.

**New files.** `crates/offcut-wasm-render/src/brand_api.rs`. **Changes.** `crates/offcut-wasm-render/src/lib.rs`, `crates/offcut-wasm-render/src/scene_api.rs`, `crates/offcut-types/src/edit.rs`.

**Do.**

1. `edit.rs`: `brand_off`, as §6.6 writes it. Its tests: left out when false; an edit of V6.9 reads and is written back the same bytes. `gen-types.sh`.
2. `brand_api.rs`: `Kit` (without the logo; P541 adds it), `given`, `dress`, `texts_of`, as §6.1. `given` reads `edit.brand` and `profile.kind` only; a damaged kit, no kit or `Free` is `None`. `dress`: colours through `hex`; the font only when `covers` holds for every text of `texts_of`. `texts_of`: a `match` over **every** `EventParams`, no wildcard; the words, the word edits, the numbers written out, the valid plan's strings, its hook.
3. `scene_api.rs`: exactly §6.1's lines; the file ends at **700** counted lines (`check-file-tree.mjs`). Each changed line's `ALLOW` row cites the number §15.2 gives.
4. Tests in `brand_api.rs`, native: Free drops it, Creator and Preview keep it; a damaged kit, a wrong hex, a second colour alone; a letter outside in: a spoken word, a word typed over, the hook only, a card's label, "50 thousand rupees", and "dollars" typed over with "rupees" in an AI plan: no brand font, the colours stay.
5. **The older page:** a stored edit with `brand_off` opened once in `$KIT/base/dist-base/` (a scratch spec, deleted): the short opens and draws as without it.

**Stop and ask.** The older page cannot open it: **(S)**. `scene_api.rs` cannot stay at 700: **(S)**.

**Acceptance.** The new tests; the tests of `scene_api.rs` and `edit.rs`; clippy of the three crates; `gate: ok`.

---

## P539 — The door in the page: one place adds the kit

**Effort: Medium.** **Depends on:** P534, P538.

**Objective.** Whatever kit the page's store holds is in every scene and in every export's key, by one line; on Free it is not in the key; a development hook can set a kit without a screen.

**Read first.** Plan D-1122, D-1123, D-1132, §6.1 (the TypeScript block and its bullets), §15.1 point 4; `UC/look-defaults.ts`: `drawnEdit`; `web/src/persistence/render-cache-repo.ts`: `CacheInputs`, `cacheKey`; `UC/dev-faults.ts`: `setGlass`; `web/src/ui/dev-hooks.ts` around `frameList`; `UC/control-preview-reload.test.ts` (it pins a call's exact keys).

**New files.** `web/src/state/brand-store.ts`, `web/src/state/brand-store.test.ts`. **Changes.** `web/src/usecases/look-defaults.ts` (one line), `web/src/persistence/render-cache-repo.ts`, `web/src/usecases/dev-faults.ts`, `web/src/ui/dev-hooks.ts`, `web/src/persistence/render-cache-key.test.ts` (cases added).

**Do.**

1. `brand-store.ts` as §6.1: the types, `useBrandStore` (everything empty at the start), `posterKey`, `brandedEdit`. With nothing to add or take it returns **the same object**. `brand_off`: no kit. `second` only with `main`.
2. `drawnEdit`: `edit = brandedEdit(edit);` first. What it returned before, it still returns, the same object where it did.
3. `cacheKey`: when `profileKind` is `free`, the edit goes into the key without `brand`. `start-export.ts` is not touched.
4. The hook `__offcutDev.brand(drawn)`: sets `drawn` in the store and sets the open clip's scene again in the way `setGlass` does. Only in builds that have the hooks.
5. Tests: the same object with nothing to do; `brand_off` stripped, also with no kit; two kits on Free give one key, on Creator two; with no kit the key of a fixed clip is the base's bytes.
6. `dist-brand` built; by hand through the hook on clip 1: a colour and a font appear in the preview, and `frameList` holds them. A screenshot into `$KIT/te82/first/`.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new and added tests; `look-defaults.test.ts` and `control-preview-reload.test.ts` unedited and green; type check, linter; `gate: ok`.

---

## P540 — Where the logo stands, and when it steps aside (TE-84, in Rust)

**Effort: High.** **Depends on:** P536.

**Objective.** From a built scene: the logo's rectangle and the spans it is on screen, by looking at what is drawn, for every kind of frame.

**Read first.** Plan D-1117 to D-1120, §6.2 (`logo.rs`), §7.4 and §7.5 whole, `experiments.md` TE-84; `S/zone_panel.rs`: `extent`; `S/layers/broll.rs`: `pictures_at`; `S/end_hold.rs` whole; `S/events/transition.rs`: `wipes`; `S/lib.rs`: `frame_at`, `caption_block`; `S/staged.rs` by `grep -n "watermark\|scale"`.

**New files.** `crates/offcut-scene/src/brand/logo.rs`, `crates/offcut-scene/tests/brand_logo.rs`, `fixtures/brand/logo-wide.png`, `fixtures/brand/logo-square.png`. **Changes.** `crates/offcut-scene/src/layers/broll.rs` (one word), `crates/offcut-scene/src/brand/mod.rs` (`pub mod logo;`).

**Do.**

1. The two made-up logos, 8-bit RGBA with a transparent background, one flat strong colour that is in no style and in no test clip (say which): 260 × 80 and 96 × 96. Made by a script with Python's standard library, kept in `$KIT/tools/`.
2. `logo.rs`: `LOGO_KEY`, `Corner`, `Placed`, `place`, `Placed::at`, by §7.4 and §7.5: the constants `LOGO_BOX`, `LOGO_STEP_MS = 250`, `LOGO_FADE_MS = 200`, `LOGO_GAP = 12`, `LOGO_MIN_SHOWN_MS = 1500`, 400 samples at most. Everything compared in output pixels. With `still`, one instant only, no fade.
3. `brand_logo.rs`: one case for **each row of §7.4's second table**, on built scenes, and: a wipe growing, holding and leaving, at 540 and at 1080 wide; the end hold with and without a card in the box; a split with its cover; a text moment's dim; the progress bar, which does not hide the logo, at 360, 540, 720 and 1080 wide; a gap shorter than 1.5 s is closed; captions at the top: bottom left for the whole short; a program of 180 s takes at most 400 samples.
4. TE-84's first reading (Rust, release): the table's column. Over the line already here: `LOGO_STEP_MS = 500` **(U)**.

**Stop and ask.** A frame's own picture cannot be told from a card by §7.5's rules: the rule that is missing is added with a D-number **(U)**; never a list of card kinds.

**Acceptance.** The new test file; `layers_*` tests of the scene; clippy; `gate: ok`.

---

## P541 — The logo, held and drawn in Rust; six pictures

**Effort: High.** **Depends on:** P535, P538, P540.

**Objective.** A session that holds a logo's file draws it last on every frame of every path; no other picture call can drop it; a broken file never fails a frame.

**Read first.** Plan D-1117, D-1121, D-1127, §6.1 (`LogoGiven`, `HeldLogo`, the session's two functions), §6.3, §12's row P541; `W/session.rs`: the struct, `open`, `render_frame`; `W/layers_api.rs`: `keep_layers`, `render_broll`; `W/look_api.rs`: `frame_list`; `R/vello_backend.rs`: `set_images`, the image arm of `render`; `R/lib.rs`: `Renderer::set_images`; `crates/offcut-render/tests/golden_frames.rs` (how a golden is read and written).

**New files.** `crates/offcut-render/tests/brand_golden.rs`, `fixtures/golden/brand_*.png` (six). **Changes.** `crates/offcut-render/src/vello_backend.rs`, `crates/offcut-render/src/lib.rs`, `crates/offcut-wasm-render/src/brand_api.rs` (P538's file), `crates/offcut-wasm-render/src/session.rs`, `crates/offcut-wasm-render/src/layers_api.rs`, `crates/offcut-wasm-render/src/look_api.rs`.

**Do.**

1. `vello_backend.rs`: `own`, `set_own_image`, looked up after `images`; `forget_uploads` marks `own` too. `R/lib.rs`: `Renderer::set_own_image`.
2. `brand_api.rs`: `LogoGiven`, `Kit.logo`, `HeldLogo` with `place`, `over`, `hand`; `set_logo`, `logo_missing`. `given` sets the held logo's `wanted` and `still` at **every** scene, so that a kit taken away takes its logo along.
3. `session.rs`: the member and its line in `open`; in `render_frame` `hand` before the list, `over` after it. `layers_api.rs`: the same two in `render_broll`; `place` last in `keep_layers`. `look_api.rs`: `frame_list` through `over`.
4. Tests: the logo stays through `set_images` (all three callers); a new file replaces the old; a PNG that cannot be decoded draws none, answers no error, and `logo_missing()` is true; on Free it is false and nothing is drawn; a kit set earlier survives a later `set_scene`; a poster has none; `picture_store.rs`' three frames again with the logo.
5. **Six pictures** (§12's row), written with `OFFCUT_GOLDEN_UPDATE=1` **and only** `--test brand_golden`. Each is opened and looked at once. The other 66 are unchanged (`git status`).

**Stop and ask.** A golden of today changes: **(S)**.

**Acceptance.** The new tests; the golden tests of `offcut-render`; the tests of the three wasm files; clippy; `gate: ok`.

---

## P542 — The logo's file to the worker; the export's answer

**Effort: Medium.** **Depends on:** P539, P541.

**Objective.** The worker reads the kit's logo from the device and hands it to the session before the scene, for the preview, the style cards and the export; an export says when it had to do without.

**Read first.** Plan D-1119 (the style card), D-1127, §6.4 whole; `web/src/persistence/opfs.ts` by `grep -n "export function\|assets"` (how a path is made and read); `web/src/workers/render.worker.ts`: `setScene`, `readTop`, `closeSession`; `web/src/workers/render/export-job.ts`: `writeExport`; `web/src/workers/render/preview-job.ts`: `styleThumbnails`; `web/src/workers/protocol.ts`: `ExportedBrolls`; `web/src/wasm/load-render.ts`: `SceneInput`.

**New files.** `web/src/workers/render/brand-logo.ts`, `web/src/workers/render/brand-logo.test.ts`. **Changes.** `web/src/persistence/opfs.ts` (one path), `web/src/workers/render.worker.ts`, `web/src/workers/render/export-job.ts`, `web/src/workers/render/preview-job.ts` (one line), `web/src/workers/protocol.ts` (one line), `web/src/wasm/load-render.ts`, `web/src/usecases/dev-faults.ts`, `web/src/ui/dev-hooks.ts`.

**Do.**

1. `opfs.ts`: `brandLogoPath(sha16)` = `brand/<sha16>.png`.
2. `brand-logo.ts`: `giveLogo`, `missingLogo`, `forgetLogo`, exactly as §6.4: it never throws; a success is remembered only after `set_logo` returned, for this session; a failed file is tried again next time; the bytes stay in the worker.
3. `render.worker.ts`: `giveLogo` before the preview's `set_scene`, `forgetLogo` in `closeSession`. `export-job.ts`: `giveLogo` before the export's own `set_scene`, `...missingLogo(session)` in the answer, read after the last frame. `preview-job.ts`: `stillAt` in `styleThumbnails`' scene, only when the kit has a logo.
4. The hook takes a logo: `__offcutDev.brandLogo(file)` writes it to the device as it is and answers its `sha16` and size.
5. Tests with a fake session: read once for two scenes; a failure tried again; a session closed during the read is not remembered for the next; two sessions, one read; the export's answer in both cases.
6. `dist-brand` built; by hand: the logo in the preview, in the style cards, in one export.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new tests; the tests of `export-job.ts` and `preview-job.ts` that exist; type check, linter; `gate: ok`.

---

## P543 — Real exports, once and twice; the CP 1 page; push 1. **Milestone M1**

**Effort: High.** **Depends on:** P542.

**Objective.** TE-81, TE-82 and TE-84 have their readings on the product's own exports; the founder can judge the look on one page.

**Read first.** `experiments.md` TE-81, TE-82, TE-84; plan D-1101, §7.4, §18.2's CP 1 row; `$KIT/inventory.md`; `$KIT/harness/zz-base-lists.spec.ts` and `zz-p450-picks.spec.ts` by their first 60 lines (how a real short is made and exported by the product); `$KIT/harness/p450-cp1-page.py` (the page's form).

**New files.** None in the repo. **Changes.** Only what a finding needs, inside plan §15.2.

**Do.**

1. **The kits.** The founder's from `C:/Users/Mayan/v6.10-review/brand/`: `logo.png` made ready by a scratch copy of plan D-1126's rule (trimmed, at most 260 × 96), its colours through `drawnColor`, its font. Without them the made-up kit in `$KIT/brand-made/`.
2. **TE-81:** its ten cases, two exports each, read by a script kept in `$KIT/te81/`; the Free pair; the table. A second export in the same page with an unchanged edit is a file handed back, not an encode: change the corner between the two.
3. **TE-82:** its 220 pictures through the hook, the table, the contact sheet looked at.
4. **TE-84:** the browser's reading.
5. **Nothing without a kit:** `base-lists.sh` on `dist-brand` with no kit set, against `$KIT/base/`: every list equal.
6. **The CP 1 page,** `C:/Users/Mayan/v6.10-review/cp1/index.html`, outside the repo, from the product's own build. Facts first: the three experiments, how often a font gives way, the share of each short without a logo, what is made up. Then plan §18.2's nine questions, clickable, the recommended answer first, each at an exact time of a file or as "A or B". A wide, a square and a tall logo. **Three finished shorts,** the founder's own if they are there. The page opened once and its players checked.
7. `cargo deny check`; the repository's visibility; push 1 (it carries `ad777c0` too); the draft PR to `main`, titled "V6.10: your brand on every short", its body in plain words, "CP 1 answer pending".

**Stop and ask.** TE-81 fails: BP4, one honest look, then **(S)**. TE-82, TE-84, no material: BP4 **(U)**.

**Acceptance.** M1's lines (BP3), each in the entry; the three tables filled; `gate: ok`.

---

# Batch B2 — The kit a person sets

**First step of the batch, when CP 1 is answered:** each change it asks for, small, as `P543b`: a constant (`LOGO_BOX`, a place, `BRAND_MIN_CONTRAST`) with its test and its pictures. The answers go into plan §18.2 and the entry first. Not answered: the batch goes on (BP4).

## P544 — The kit kept on the device, by account

**Effort: Medium.** **Depends on:** P539.

**Objective.** A kit is stored for the signed-in account, read before the first short of a page, hidden at sign-out, and there again at sign-in.

**Read first.** Plan D-1124, D-1131 (first two sentences), D-1148, §6.6, §6.7 (`deviceAccount`); `web/src/persistence/prefs-repo.ts` (the pattern of a `meta` value); `web/src/persistence/schema.ts`: `META_KEYS`; `web/src/persistence/entitlement-repo.ts`; `web/src/state/auth-store.ts` (where `claims` are); `UC/start-app.ts`: `run`; `web/eslint.layers.js` and `web/eslint.control.js` (how a release's rows are handed on).

**New files.** `web/src/persistence/brand-repo.ts`, `web/src/persistence/brand-repo.test.ts`, `web/src/usecases/device-account.ts`, `web/src/usecases/device-account.test.ts`, `web/src/usecases/brand-account.ts`, `web/src/usecases/brand-account.test.ts`, `web/eslint.brand.js`. **Changes.** `web/src/persistence/schema.ts` (`META_KEYS.brandKit`), `web/src/usecases/start-app.ts`, `web/eslint.layers.js` (one import, one spread).

**Do.**

1. `brand-repo.ts`: `readKit(sub)`, `writeKit(sub, kit)`, `removeKit(sub)`, `allLogos()`: the record `{ v: 1, kits }`, read again just before each write. What is not that shape is no kit. No new IndexedDB version.
2. `device-account.ts`: `deviceAccount()` as §6.7: the stored token's `sub`, read without the network and without trusting it for anything but which record to show; the kit into the store (`sub` and `kit` only: P545 makes the function that draws it, and sets `drawn` and `applied` here). At most 2 s (`DEVICE_ACCOUNT_MS`), then none; one promise a page; never rejects.
3. `brand-account.ts`: follows `claims.sub` after the first moment: another account: its own kit or none; signed out: none. **An empty first moment is not a sign-out.**
4. `start-app.ts`: with the flag on, `await deviceAccount()` right before `restoreSource()`, by `await import()`; then `brand-account.ts` started.
5. `eslint.brand.js` with this prompt's rows.

**Stop and ask.** None beyond BP4.

**Acceptance.** Tests: by account; damaged; two accounts; sign-out hides; the first empty moment; the 2 s limit with a store that never answers; with the flag off `deviceAccount` is never imported. The tests of `start-app.ts` that exist; type check, linter; `gate: ok`.

---

## P545 — A change of the kit reaches the open short

**Effort: High.** **Depends on:** P544. **The prompt that could break today's product: a change on a clip nobody has open would stop the queue.**

**Objective.** `applyBrand` moves the drawn kit at the right moment and never on a short that is not open; a kit that cannot be drawn goes back; an export always has the kit of its press.

**Read first.** Plan D-1123, D-1147, D-1129 (its last three sentences), **§6.5 steps 1 to 4, whole**, §15.4's three rows of P545; `UC/review-update.ts`: `update`, `undoFailedChange`, `settled` and the queue's body from `clip.status !== "ready"` on; `UC/open-short.ts`: `letGoOfClip`, `backToShorts`; `UC/export-shorts.ts`: `runBatch`, `ExportBatch`; `UC/prepare-shorts.ts`: `loop`, `letGo`, `shortsRunning`; `UC/run-source-pipeline.ts`: `resumeShorts`; `web/src/state/preview-store.ts` by `grep -n "locked"`.

**New files.** `web/src/usecases/apply-brand.ts`, `web/src/usecases/apply-brand.test.ts`. **Changes.** `web/src/usecases/dev-faults.ts` and `web/src/ui/dev-hooks.ts` (the hook of P539); P544's `device-account.ts` and `brand-account.ts`.

**Do.**

1. `drawnOf(kit)`: pure: §7.1's colours, members left out when they change nothing, `null` when nothing is left.
2. `applyBrand(how)`: §6.5 steps 1 to 4, in that order. The waits: `MOVING_MS = 300`, `LEFT_MS = 200`, and while a pointer is pressed the change waits for its release (one listener on the window, made here). Busy is looked at again **inside the stores' own notifications**, never by a timer.
3. The endings in the order §6.5 gives: "returned without doing anything" → step 2; "closed meanwhile" is asked **before** "failed"; "failed" only when the clip's `failure` is another object than before; then `undoFailedChange()`, `notDrawn`, and `kit` with its record back to `applied` only if they still hold the kit that failed, for the same account.
4. `brandSettled()`: starts what still waits, resolves when the change of the open clip has ended, at most 2 s (`SETTLE_MS`), never waits for a short of the background.
5. `__offcutDev.brand` now takes a `BrandKit`, puts it into the store and calls `applyBrand("left")`. The account's kit (P544) is now drawn: `device-account.ts` sets `drawn` and `applied` directly (no clip is at work yet); `brand-account.ts` calls `applyBrand()`.
6. Tests with fake stores, one for each sentence of §12's row P545. **The two that matter most:** the queue prepares three shorts while the kit changes three times: every short ends `ready`, `drawn` moves only between two; "Export kept shorts" pressed while the queue prepares: every file has the new kit.
7. In the browser, on `dist-brand`, once, by a scratch spec: a list of six shorts being prepared, the kit changed three times through the hook: six cards ready, none failed. The time from a change to the new picture (G-16).

**Stop and ask.** The queue or the editor needs a line plan §15.2 does not name: **(S)**.

**Acceptance.** The new tests; `review-update`'s, `prepare-shorts`' and `export-shorts`' tests unedited and green; the browser's reading; type check, linter; `gate: ok`.

---

## P546 — One change by a person: saved, undone, "Use my brand"

**Effort: Medium.** **Depends on:** P545.

**Objective.** One function takes every change of the form; one switch leaves the brand off a short.

**Read first.** Plan D-1125, §6.5 (the `set-brand.ts` block); `UC/set-look.ts` whole (the model of a switch on the edit); `UC/apply-brand.ts`.

**New files.** `web/src/usecases/set-brand.ts`, `web/src/usecases/set-brand.test.ts`. **Changes.** None in old files.

**Do.**

1. `setBrand(change, how)`: the store at once, `applyBrand(how)` beside it, then the record read again and written, through one queue, for the account of the moment of the call. The four answers of `BrandSaved`. A write that fails puts `kit` back only if it is still the one this call wrote, then `applyBrand`. `clearBrand()`: the same with an empty kit. A new call clears `notDrawn`.
2. `setUseMyBrand(on)`: `brand_off: true`, or the member left out; through `update(…, "scene", null)`, a normal step of the history.
3. Tests: the four answers; no room; a failed write puts the form back, but not over a newer choice; two quick changes end with the second; another tab's newer record keeps the members this call did not touch; "Use my brand" off, undone, redone, and two shorts of which one is off.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new tests; `review-update`'s tests; type check, linter; `gate: ok`.

---

## P547 — A logo file taken in

**Effort: Medium.** **Depends on:** P542, P546.

**Objective.** A picture from the person's computer becomes a small stored PNG that the renderer can always read, or a clear refusal.

**Read first.** Plan D-1126, §7.4 (the box), §10.1's logo rows, §15.4's rows 2 and 3; `web/src/persistence/opfs.ts` by `grep -n "export async function"` (writing a file, the room error); `R/vello_backend.rs`: `decode` (what it takes: 8-bit RGBA).

**New files.** `web/src/usecases/brand-logo-intake.ts`, `web/src/usecases/brand-logo-intake.test.ts`, `web/src/copy/brand.ts`. **Changes.** None in old files.

**Do.**

1. `takeLogo(file)` → `{ logo: StoredLogo, opaque: boolean }` or a reason: `"not_a_picture" | "too_large" | "svg" | "no_room"`. By the file's first bytes, not its name: PNG, JPEG, WebP. Over 5 MB (`LOGO_MAX_BYTES`) and SVG are refused before anything is decoded. Decoded by the browser; the empty edges trimmed (alpha under 8); scaled to fit 200 × 72 (D-1153), never enlarged; written as an RGBA PNG; `sha16` = the first 16 characters of its SHA-256. A picture that is empty after trimming: `"not_a_picture"`.
2. The new file is written before the kit names it. The old file stays (P551 sweeps).
3. `copy/brand.ts`: every word of §10.1, §10.2, §10.3 and §14's first row, in groups; the `#` too.
4. Tests with made pictures: each refusal; the trim; the scale of a wide, a square and a tall one; the smallest (1 × 1). The browser's drawing is faked where Node has none, and **once by hand in Chrome:** a JPEG and a PNG without transparency give a file that `decode` takes (the export of clip 1 shows the logo). If not: BP4's row.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new tests; the reading by hand in the entry; type check, linter; `gate: ok`.

---

## P548 — The form: colours, font, "Use my brand"

**Effort: High.** **Depends on:** P546.

**Objective.** In the Style tab a person sets two colours and a font, sees the exact colour and the drawn one, and switches the brand off for one short; no press on an export button is lost.

**Read first.** Plan D-1128 (its last two sentences), D-1129, §10.1, §10.2 and the paragraph after §10.1's table; `C/StylePanel.tsx` whole; `web/src/ui/primitives/SegmentedControl.tsx`, `Switch.tsx`; `C/ExportButton.tsx`, `C/FasterExport.tsx`, `C/ErrorPanel.tsx` and `C/ExportShortsBar.tsx` by `grep -n "startExport\|beginExport\|confirmExport\|retryFailed\|onClick"`; the editor's shortcuts by `git grep -n "ArrowLeft" web/src/ui`; `C/asset-box.test.ts` (the form of a component's test).

**New files.** `web/src/ui/components/BrandForm.tsx`, `web/src/ui/components/BrandColorField.tsx`, `web/src/ui/components/BrandSwitch.tsx`, `web/src/ui/components/brand-form.test.ts`, `web/src/ui/styles/brand.module.css`, `web/src/ui/assets/brand/*.png` (five), `crates/offcut-render/tests/brand_words.rs`. **Changes.** `web/src/ui/components/StylePanel.tsx`, `web/src/ui/components/ExportButton.tsx`, `web/src/ui/components/FasterExport.tsx`, `web/src/ui/components/ErrorPanel.tsx`, `web/src/ui/components/ExportShortsBar.tsx`.

**Do.**

1. `brand_words.rs`, `#[ignore]`: draws "Modern", "Heavy", "Narrow", "Comic", "Slanted", each in its own face, white on transparent, at twice the size shown; run once, the five files committed (each under 6 kB).
2. `BrandColorField.tsx`: the picker, the `#` and six digits, "Remove", the two squares with their line (§10.1). **While typing, only six valid characters change anything;** three count when the field is left; a wrong field is told when it is left. Picker and typing are `"moving"`, leaving is `"left"`.
3. `BrandForm.tsx`: the heading with "Creator", the colours, the font; the states "not read yet", "Not saved", "Not drawn"; disabled while an export or a batch runs. The logo's place is left for P549. `BrandSwitch.tsx`: only with a kit that draws something.
4. `StylePanel.tsx`: both, `lazy()` behind `FEATURES.brand_kit`, under "Highlight numbers" (the switch above the form); the list `shown` gains the drawn kit and `brand_off`, so that the style cards are drawn again.
5. **Every press that exports waits:** the four components, only with the flag: `await brandSettled()` before what the press did before.
6. Tests: typed letter by letter (no change before six, one at six, none lost; a correction in the middle; pasted); a press on Export right after a change arrives, also when the button is held for 600 ms, and on "Faster: 720p" and "Try again"; every state; the switch is not in the form.
7. `dist-brand` built; once by hand and by a screenshot at 360 px and at the panel's width; the arrow keys and the space bar in the picker move nothing in the editor.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new test; `style-cards.test.ts` and `export-shorts-bar.test.ts` unedited and green; type check, linter; `gate: ok`.

---

## P549 — The form: the logo, its corner, "Remove", signed out; a logo that is gone

**Effort: High.** **Depends on:** P547, P548.

**Objective.** The rest of the form; and an export that had to do without the logo says so, once, and is not kept.

**Read first.** Plan D-1127, D-1130, §10.1's rows from "Logo" on, §10.3's second paragraph, §6.4's last paragraph; `UC/export-brolls.ts` whole; `C/BrollNotes.tsx` whole (the model of a line on the list); `web/src/ui/pages/ShortsPage.tsx` by `grep -n "BrollNotes"`; `C/SignInDialog.tsx` by `grep -n "export"`.

**New files.** `web/src/ui/components/BrandLogoField.tsx`, `web/src/ui/components/BrandNotes.tsx`, `web/src/ui/components/brand-logo-field.test.ts`. **Changes.** `web/src/usecases/export-brolls.ts`, `web/src/ui/pages/ShortsPage.tsx`, `web/src/usecases/export-brolls.test.ts` (cases added), P548's `BrandForm.tsx`.

**Do.**

1. `BrandLogoField.tsx`: "Choose a picture", reading, the logo on a dark and on a light square, "Change", "Remove", the corner, "Show the logo", every refusal, "no transparent background".
2. `BrandForm.tsx`: the logo's field; "Remove my brand", asked once, the focus then on the heading; signed out: the one sentence with today's sign-in button and nothing else.
3. `export-brolls.ts`: `brollsWhole` answers false also for `logoMissing`, so that the file is not cached; in the editor the sentence once (its words by `await import("../copy/brand")` inside the flag); in a batch `brand-store.logosLost` counts, and `BrandNotes.tsx` on the list says it, with a link to Settings. The count goes back to 0 when a batch starts.
4. Tests: each state; the missing logo once, in the editor and in a batch, not cached; a missing B-roll and a missing logo in one file: both said.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new test and the added cases; type check, linter; `gate: ok`.

---

## P550 — The form in Settings; the Free line; what leaves the device

**Effort: Medium.** **Depends on:** P549.

**Objective.** The same form in Settings; a Free person reads beside Export that the brand is Creator's; the privacy table says the truth about the kit.

**Read first.** Plan D-1129, §10.3's first paragraph, §14 (the first row of the table's words, and "The privacy page"); `web/src/ui/pages/SettingsPage.tsx` whole; `C/WhatLeavesTable.tsx` whole and `C/ControlLegal.tsx` (the model of a lazy row); `web/src/ui/pages/LegalPage.tsx` by `grep -n "ControlLegal\|lazy"`; `C/MeterLine.tsx` (where a line under Export stands); `web/src/state/blockers.ts`: `effectiveNow`.

**New files.** `web/src/ui/components/BrandExportNote.tsx`, `web/src/ui/components/BrandLegal.tsx`, `web/src/ui/components/brand-export-note.test.ts`, `web/src/ui/components/brand-legal.test.ts`. **Changes.** `web/src/ui/pages/SettingsPage.tsx`, `web/src/ui/components/WhatLeavesTable.tsx`, `web/src/ui/pages/LegalPage.tsx`, `web/src/ui/components/ExportButton.tsx`, `web/src/ui/components/ExportShortsBar.tsx`.

**Do.**

1. `SettingsPage.tsx`: `BrandForm`, lazy, behind the flag; no "Use my brand" there. No sideways scroll at 390 px.
2. `BrandExportNote.tsx`: on Free, with a kit that is drawn on this short: the sentence, under the counter in the editor and in the export bar of the list. Never signed out, never on Creator, never without a kit or with `brand_off`.
3. `BrandLegal.tsx`: the kit's row, in "What leaves your device" and in the privacy page's own words, both lazy behind the flag.
4. Tests: §12's row P550. A plan that runs out while the page is open: the line appears.

**Stop and ask.** None beyond BP4. The words are drafts until CP 2.

**Acceptance.** The two new tests; `control-legal.test.ts` and `export-shorts-bar.test.ts` unedited and green; type check, linter; `gate: ok`.

---

## P551 — Whose kit it is: sign-out, deletion, a second tab, offline

**Effort: Medium.** **Depends on:** P546, P547.

**Objective.** A kit never shows to another person, goes with its account, and two tabs do not fight over it.

**Read first.** Plan D-1130, D-1131, §15.4's rows of P551; `UC/delete-account.ts` whole; `UC/sign-out.ts` whole; `UC/account.test.ts` by `grep -n "it("`; `UC/brand-account.ts`; how own music is removed: `git grep -n "removeOwnMusic" web/src`.

**New files.** None. **Changes.** `web/src/usecases/delete-account.ts`, `web/src/usecases/account.test.ts` (cases added); P544's `brand-account.ts`, `brand-repo.ts`, `device-account.ts` and their tests.

**Do.**

1. `delete-account.ts`: the account's `sub` read **before** the token is cleared; the kit's record and its logo file removed, **whatever the flag says**, best effort, as own music is. A file that another account's kit names stays.
2. `brand-account.ts`: when the tab is looked at again (`visibilitychange`), the record is read again and `applyBrand` called if it differs.
3. `device-account.ts`: after its read, and only in this first moment of the page, every file in `brand/` that no kit names is removed, unless it is younger than an hour (another tab may be taking a logo in at this moment).
4. Offline: a good token: the kit is drawn, set and exported; an old one: the kit is there, the export asks to sign in as today. Both tested with the network off.
5. Tests: §12's row P551 (cases in `account.test.ts` and `brand-account.test.ts`), and a second tab that removes a logo while this one exports a batch: the batch keeps it (the worker holds the bytes).

**Stop and ask.** None beyond BP4.

**Acceptance.** The added cases; the tests of `sign-out.ts`; type check, linter; `gate: ok`.

---

## P552 — Shorts made earlier: their pictures

**Effort: High.** **Depends on:** P545.

**Objective.** After a change of the kit the pictures in the list are drawn again, quietly, once each, never in the way of a person's work.

**Read first.** Plan D-1128, **§6.5 step 5 whole**, §6.6 (`posterBrand`), §15.3's fourth line; `UC/frame-existing.ts` whole; `UC/redraw-poster.ts` whole; `UC/short-poster.ts`: `drawShortPoster`; `web/src/persistence/shorts-repo.ts`: `ShortRowChange`, `markPosterStale`, `posterRedrawn`; `web/src/persistence/schema.ts`: `ShortRow`; `UC/prepare-shorts.ts`: where the poster's answer is written, `whileResting`.

**New files.** `web/src/usecases/brand-posters.ts`, `web/src/usecases/brand-posters.test.ts`. **Changes.** `web/src/usecases/frame-existing.ts`, `web/src/usecases/redraw-poster.ts`, `web/src/usecases/short-poster.ts`, `web/src/persistence/shorts-repo.ts`, `web/src/persistence/schema.ts`, `web/src/state/shorts-store.ts`, `web/src/usecases/redraw-poster.test.ts` (cases added), P545's `apply-brand.ts` (step 5).

**Do.**

1. `schema.ts`, `shorts-store.ts`: `posterBrand?: string`. `short-poster.ts`: `drawShortPoster` answers `posterBrand` beside `posterPath`, read at the moment the scene is set, only with `brand_kit`. `shorts-repo.ts`: `ShortRowChange` and `posterRedrawn` take it.
2. `redraw-poster.ts`: `stalePosters` also names a ready row whose `posterBrand` (absent reads as `""`) is not today's `posterKey`, only with the flag; `redrawPoster` writes the new one.
3. `frame-existing.ts`: `framingDone()`; `quiet()` also asks, with the flag, that the source is still the one shown.
4. `brand-posters.ts`, called as `applyBrand`'s step 5: exactly §6.5's text: the list rests; a pass under way ends first; all of it asked again; `finishFraming` with this file's own signal; one pass however many changes wait. Never `upgradeShorts`.
5. Tests: §12's row P552, each sentence.
6. In the browser, once: a restored list of 14 cards, no short opened, a colour changed in Settings: every picture changes; the time, and how long a new video dropped meanwhile is answered "busy" (G-16).

**Stop and ask.** None beyond BP4.

**Acceptance.** The new and added tests; `frame-existing`'s, `prepare-shorts`' and `shorts-repo`'s tests unedited and green; the reading; type check, linter; `gate: ok`.

---

## P553 — The browser spec

**Effort: High.** **Depends on:** P549 to P552.

**Objective.** The kit from end to end, as a person uses it; and with the flag off nothing of it is there.

**Read first.** Plan §12's row P553, §15.1 point 8, §15.4 (every row that names P553); `web/tests-e2e/control-off.spec.ts` whole (the model); `web/tests-e2e/control.spec.ts` by `grep -n "test("` and its first 80 lines; `web/tests-e2e/helpers/shorts.ts`, `fake-api.ts` by `grep -n "export"`.

**New files.** `web/tests-e2e/brand.spec.ts`, `web/tests-e2e/brand-off.spec.ts`. **Changes.** `web/tests-e2e/helpers/fake-api.ts` (if a Free or Creator account is missing there).

**Do.**

1. `brand.spec.ts`, on `dist-brand`, about eight paths: (a) signed in, a colour **typed letter by letter**, a font, a logo by the file box (a JPEG once), the corner; the preview's list holds them; the export's frame shows the logo and the colour; (b) "Use my brand" off, undo, on; (c) a list of six being prepared while the colour changes twice, then "Export kept shorts": no card failed, every file has the last colour; (d) back to the list and after a reload: the pictures have the colour, and a second reload draws none again; (e) the same colour change right before a press on "Export"; (f) sign-out: no kit; another account: none; back: there; (g) the logo's file taken away behind the page's back: the export is made, the sentence is said, the next export tries again; (h) Free: the line beside Export, and the file has no kit. Then the form at 360 px and by keyboard only.
2. `brand-off.spec.ts`: no form, no switch, no line, no row in the legal table, no record, no folder `brand/`, no `brand` in any scene's input. **Run on V6.9's own build** (`$KIT/base/dist-v69/`) through `$KIT/harness/zz-run-spec.sh`' way, then on today's `dist-control`.
3. Its times written down: P562 runs it again.

**Stop and ask.** A path shows today's product changed with the flag off: **(S)**.

**Acceptance.** Both specs green, their counts in the entry; `gate: ok`.

---

## P554 — The CP 2 page; push 2. **Milestone M2**

**Effort: Low.** **Depends on:** P553.

**Objective.** The founder can judge the form, the privacy words and the landing page's words on one page.

**Read first.** Plan §18.2's CP 2 row, §18.3, §10.1 to §10.3, §10.6, §14; `$KIT/harness/p450-cp1-page.py`.

**New files.** None in the repo. **Changes.** None.

**Do.**

1. **The CP 2 page,** `C:/Users/Mayan/v6.10-review/cp2/index.html`: pictures of the form and of Settings, from `dist-brand`; the address of the running local build and how to start it; **the two privacy rows in full; the landing page's words in full** (§10.6, with what is taken away), with the question whether "Memory" stays under "Coming soon"; O-4. At most 10 questions, clickable, the recommended answer first. The page opened once and looked at.
2. M2's list. `cargo deny check`; the visibility; push 2; push 1's CI run read; the draft PR's body: "CP 2 answer pending".

**Stop and ask.** None beyond BP4.

**Acceptance.** M2's lines (BP3), each in the entry; `gate: ok`.

---

# Batch B3 — The old faults, the landing page, the proof

**First step of the batch, when CP 1 was answered during B2:** its changes, as `P543b` (B2's first lines say how). **CP 2's answers are needed at P559,** not before: without them the prompts up to there run, then the batch stops.

## P555 — A new plan keeps the right switches

**Effort: High.** **Depends on:** P534. One of the four old faults; behind `brand_kit` (D-1109).

**Objective.** After Regenerate, a late plan or "Use the AI plan", a visual that was switched off is off only if it is still the same visual; Undo and Redo hold to that too.

**Read first.** Plan D-1109 whole, §6.7 (`carried`, `carryInto` and the paragraph under the block), §15.2's row of `putPlan`; `UC/review-update.ts`: `takesAPlan`, `sceneBefore`, `putPlan`; `UC/plan-broll.ts`: `swapAiBroll`, `putBack`, `rewriteHistory` (the precedent); `web/src/state/history.ts` by `grep -n "rewrite"`; `UC/toggle-rules-hook.ts` (the hook row's id); `web/src/state/clip-store.ts`: `listedItems`, `restoreEdit`; the tests `UC/regenerate-plan*.test.ts`, `UC/regenerate-broll.test.ts` by `grep -n "it("`.

**New files.** `web/src/usecases/carry-overrides.ts`, `web/src/usecases/carry-overrides.test.ts`. **Changes.** `web/src/usecases/review-update.ts`, `web/src/usecases/regenerate-plan.test.ts` and `web/src/usecases/regenerate-broll.test.ts` (cases added).

**Do.**

1. **First the test on today's code:** item 5 switched off, a new plan whose item 5 is another kind: it comes up off. Its output into the entry.
2. `carried(edit, before, after, kept)`, pure: D-1109's four rules. Every switch is the person's.
3. `carryInto(after)`: §6.7's paragraph, in its order: the clip's own test and id first; the edit read after `swapAiBroll`; saved by that id, then `restoreEdit`, only while the store still holds that clip; what it answers, `null` included.
4. `putPlan`: `carryInto` behind `FEATURES.brand_kit`, by `await import()`; `edit` is then the carried one everywhere below; the ways back in §6.7's order (the carry's first, then the B-roll's, then the scene before in the `catch`, also without a swap); at success `rewrite` always. With the flag off not one step differs.
5. Tests: §12's row P555, each phrase one case.

**Stop and ask.** `putPlan` cannot be changed by §15.2's lines alone: **(S)**.

**Acceptance.** The red and the green output; the new and added tests; every test of `review-update`, `plan-broll` and `regenerate-plan` green; type check, linter; `gate: ok`.

---

## P556 — Hand-picked shorts are not counted

**Effort: Low.** **Depends on:** Setup. **DECLARED CHANGE DC-87.**

**Objective.** A short the person picked by hand sends no `short_action`, as the privacy page says; the page says what is counted.

**Read first.** Plan D-1107, §14 (the third bullet); the five places by `grep -n "short_action"` in `UC/prepare-shorts.ts`, `UC/export-shorts.ts`, `UC/open-short.ts`, `UC/edit-parts.ts`; `web/src/copy/control.ts` by `grep -n "Never"`; `C/control-legal.test.ts`.

**New files.** `web/src/usecases/short-action-picked.test.ts`. **Changes.** `web/src/usecases/prepare-shorts.ts`, `web/src/usecases/export-shorts.ts`, `web/src/usecases/open-short.ts`, `web/src/usecases/edit-parts.ts`, `web/src/copy/control.ts` (one row's words), `web/src/ui/components/control-legal.test.ts` (that row's words).

**Do.**

1. The test first: five places, a picked row and another one; red for the picked ones.
2. `row.picked !== true` in each of the five conditions; no flag.
3. The privacy row's new words (§14), a draft until CP 2; its `ALLOW` rows cite D-1107.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new test; the tests of the four files; `gate: ok`.

---

## P557 — A reload while more shorts are being chosen says so

**Effort: Medium.** **Depends on:** Setup. **DECLARED CHANGE DC-88** (first half). Inside `shorts_control`, not behind this release's flags.

**Objective.** After a reload in the middle of "Ask for more shorts" the form is open with the wish as it was, and one sentence says what happened; nothing is asked twice.

**Read first.** Plan D-1108's first bullet, §6.6 (`offcut.asking`), §10.5; `UC/ask-more.ts`: `setPhase`, `finish`, `laterBatch`, `askMore`; `web/src/state/more-store.ts` whole; `web/src/state/wish-store.ts`: `askIdFor`, `keep`; `C/MoreCard.tsx` lines 89 to 175; the test `more-restore.test.ts` (`git ls-files | grep more-restore`).

**New files.** `web/src/usecases/cut-ask.ts`, `web/src/usecases/cut-ask.test.ts`. **Changes.** `web/src/usecases/ask-more.ts`, `web/src/ui/components/MoreCard.tsx`, `web/src/copy/control.ts` (two sentences), `more-restore.test.ts` (cases added).

**Do.**

1. **First by hand** on `dist-control`: "Ask for more", a reload while it asks: the list stands there and says nothing. Written down.
2. `cut-ask.ts`: `markAsking(sourceId)`, `unmarkAsking()`, `cutAsk(sourceId)` (read **once in a page's life**, and only while no batch has begun on this page). `sessionStorage`; a storage that throws is no mark.
3. `ask-more.ts`: the mark when the phase becomes `asking`, before the request, after the wish's entry was made (so that its id is stored); it goes right after `putAfterHighest`, and in `finish()` for every end without rows.
4. `MoreCard.tsx`: with the mark, and no `queued` row: the form open with the kept wish, §10.5's sentence above it, the second one only while requests are counted. The mark goes when the form is sent or closed.
5. Tests: the mark's whole life; a return from Settings during a running batch reads nothing; the sentence with and without the meter; the same id at the second press.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new and added tests; `more-card.test.ts` and the tests of `ask-more.ts` unedited and green; by hand once more: the reload, the sentence, "Make shorts", one request in the network log with the first one's id; `gate: ok`.

---

## P558 — A reload while the first shorts are being chosen

**Effort: Medium.** **Depends on:** Setup. **DECLARED CHANGE DC-88** (second half).

**Objective.** A first request that a reload cut off waits for the session before it decides that the person is signed out.

**Read first.** Plan D-1108's second bullet, §1A "The reload"; `UC/continue-source.ts`: `restoreDirected`; `UC/start-app.ts`: the order of `restoreSession()` and `restoreSource()`; `UC/request-plan.ts`: `reasonNotToAsk`; `web/src/state/auth-store.ts`: `status`; `UC/restore-session.ts`: `restoreSession`; `UC/run-source-pipeline.test.ts`, its first 60 lines (how the stores and the workers are faked).

**New files.** `web/src/usecases/continue-source.test.ts`. **Changes.** `web/src/usecases/continue-source.ts`.

**Do.**

1. **Make it happen first:** on `dist-control`, a scratch spec whose fake answers the session's refresh after 8 s, a reload while the first shorts are being chosen: does the list become the rules'? Red: go on. It never happens in three tries of different delays: BP4's row, and the prompt ends with that entry.
2. The cure: in `restoreDirected`, stage `transcribed`, after `send("restore_directing")`: with a token on the device (from `entitlement-repo`), wait until `auth-store.status` is no longer `unknown`, at most 100 s (`SESSION_WAIT_MS`); then go on only if the status is still `directing` and the source is the same. No token: no wait.
3. Tests: §12's row P558, and a refresh that ends "signed out": the job goes on as today.

**Stop and ask.** The fault cannot be made to happen: BP4 **(U)**.

**Acceptance.** The spec's red and green output (the spec kept in `$KIT/harness/`); the new test; `run-source-pipeline.test.ts` and `wish-wait.test.ts` unedited and green; `gate: ok`.

---

## P559 — CP 2's changes

**Effort: by the answers.** **Depends on:** CP 2's answers, written into the plan (§18.2, §18.3) and the entry first. CP 1's too, if they came late.

**Objective.** What the founder decided on the two pages is in the product, word for word.

**Read first.** `$KIT/session-answers.md`; plan §10, §14, §18.3.

**New files.** None. **Changes.** `web/src/copy/brand.ts`, `web/src/copy/control.ts` and what an answer names, inside plan §15.2.

**Do.** Each change named, small, with its test. The privacy words exactly as approved; the Free line kept or left out (O-4). All words of `copy/brand.ts` read once as a whole, aloud: plain, short, no promise the product does not keep. What would open a closed file or add a screen: named for later, with the reason **(U)**.

**Stop and ask.** CP 2 is not answered: **(S)**, after P558.

**Acceptance.** Each answer has its line "done", "kept" or "later"; the touched tests; `dist-brand` built again; `gate: ok`.

---

## P560 — The landing page says what is live

**Effort: Medium.** **Depends on:** CP 2's answer on its words. **DECLARED CHANGE DC-89.**

**Objective.** Nothing that is live stands under "Coming soon", nothing that was cut is promised, no line is untrue; the brand's line follows its flag.

**Read first.** Plan D-1146, §10.6 whole; `web/src/copy/landing.ts` whole (246 lines); `web/src/ui/landing/ComingSoon.tsx`; `web/src/net/asset-fetch.ts`: `LANDING_CLIPS`; the sections that draw the three untrue lines (`git grep -n "Three styles\|Nothing is cut\|The same take\|Your own track" web/src`); `web/tests-e2e/landing.spec.ts` by `grep -n "CLIP_SLOTS\|soon"`.

**New files.** `web/src/copy/landing.test.ts` if there is none. **Changes.** `web/src/copy/landing.ts`, `web/src/ui/landing/ComingSoon.tsx`, `web/src/net/asset-fetch.ts`, `web/src/ui/styles/landing-cards.module.css`, `web/tests-e2e/landing.spec.ts`.

**Do.**

1. The words as the founder approved them. "Also in Offcut today" under or beside "Coming soon", one line each, the numbers from the code's own limits (`MAX_SOURCE_DURATION`, `MAX_LINK_SOURCE_DURATION`), read once and named in a comment.
2. The brand's line follows the flag, in "Coming soon", in the live list, in Creator's features and in Free's line. "Memory" as CP 2 decided. A group with nothing left in it is not drawn.
3. The section's old clip is left out; `CLIP_SLOTS` 7 → 6 (its `ALLOW` row cites D-1146).
4. Tests: the flag off, the flag on. The page looked at once at 390 and 1440 px, light and dark if it has both.

**Stop and ask.** None beyond BP4.

**Acceptance.** The tests; `landing.spec.ts` and `landing-long.spec.ts` green; type check, linter; `gate: ok`.

---

## P561 — Speed, and every failure made to happen

**Effort: High.** **Depends on:** P559.

**Objective.** G-16's table is whole; every row of plan §15.4 has happened once.

**Read first.** Plan §13, §15.4; `experiments.md` G-16; `$KIT/harness/p452-export.sh`, `p452-long.sh`, `p452-table.py`.

**New files.** None. **Changes.** Only what a finding needs, inside plan §15.2, with its test.

**Do.**

1. The founder is told what runs and how long, as measured on the first run. The machine idle: no other build (SAB).
2. **G-16:** each line, five runs an arm taking turns, each export in a fresh page. Sizes from `pnpm build`.
3. **§15.4 row by row:** the prompt that proved it, named; the rows never seen in a browser (the disk full, the record damaged by hand, a second tab during a batch, sleep during the pictures, a plan that runs out between preview and export, a tab left open with the old page) made to happen now on `dist-brand` with the fake API.
4. What is found is fixed with a test.

**Stop and ask.** G-16's first or third line: **(S)** after one honest look. Any other: **(U)**.

**Acceptance.** Both tables in the entry and in `experiments.md`; `gate: ok`.

---

## P562 — The audit before the merge

**Effort: High.** **Depends on:** P561.

**Objective.** A reader who has seen none of the build finds what the builder could not.

**Read first.** Plan §15.2, §15.4, §15.6; the audit's own findings, each at its code.

**New files.** None. **Changes.** What a real finding needs, inside plan §15.2.

**Do.** One fresh agent reads `git diff $BASE` against plan §15.2, §15.4 and §6, and reports faults by severity with file and line; it is told nothing of what the builder thinks. **First:** every place an old file reaches new code (SAB 4); `apply-brand.ts` with the queue and the batch; `putPlan`'s ways back; the picture store's cure; whether a Free export can carry a kit; the deletion of an account. Each finding is checked in the code before it is believed. What is real is fixed, each with a test that fails without the fix; "small" ones may be left, listed. Then `media-brand` whole, once, on a new `dist-brand`; every test of `offcut-scene`, `offcut-render` and `offcut-wasm-render` once.

**Stop and ask.** A finding that breaks a decision of the founder: **(S)**.

**Acceptance.** Every finding has its ending; none open above "small"; the suites' counts; `gate: ok`.

---

## P563 — The flag off is today's product. **Milestone M3**

**Effort: High.** **Depends on:** P562, and no commit that changes code after it.

**Objective.** The eight lines of plan §15.1, on the commit after the last fix.

**Read first.** Plan §15.1; `$KIT/base/README.md`; `$KIT/harness/p455-builds.sh`, `p455-lines.sh`, `p455-exports.py`, `p455-framediff.sh`, `p455-suites.sh`, `flagoff-markers.py` (their first 15 lines).

**New files.** None in the repo. **Changes.** None, unless a line is not equal.

**Do.**

1. Every `dist-*` folder built again from this commit, one after another, detached, then `pnpm build` and `check-hosts`.
2. The eight lines, each against `$KIT/base/`: (1) the marker sentences; (2) the lists; (3) the two exports, frame by frame and sample by sample, up to the base's own difference; (4) the export key; (5) the two bodies and the 32 snapshots; (6) the databases' versions and folders; (7) the 66 pictures; (8) `brand-off.spec.ts` on `dist-control`.
3. Then, detached and one after another, once: the look, sound, link, layers and control suites. A failure is first run at `$BASE`; a known flake is re-run once and recorded.

**Stop and ask.** A line is not equal: found and fixed here, and that line again; cannot be: **(S)**.

**Acceptance.** The eight lines and the suites' counts in the entry; M3's lines; `gate: ok`.

---

## P564 — Copy-back, the sheets, the report; push 3. **Milestone M4**

**Effort: Medium.** **Depends on:** P563. No code.

**Objective.** The specs say what was built; the founder has one sheet for the Close.

**Read first.** Plan §19, §20, §21; `C:/Users/Mayan/v6.9-review/kit/close.md` (the form, and where the flags really are: the GitHub variable `OFFCUT_FEATURES_ON` and a re-run of `deploy-web`).

**New files.** None in the repo. **Changes.** `docs/technicalspec.md`, `docs/product.md`, `docs/buildplan.md`, the plan.

**Do.** Plan §20, each row; the notes Setup left are removed. The queue of videos is marked cut and the creator memory "after launch" (the founder, 2026-12-26) wherever §20 names them. Plan §21's list for the Android app read against the real diff and corrected. `$KIT/close.md`: the Close step by step; the exact values the founder sets and where; what each live check does; what the page must already say before the switch (the approved privacy words); the roll-back, fastest first (plan §15.5). The plan's exit checklist (§19). `cargo deny check`; the visibility; push 3; its CI run read when it ends; the PR's body in plain words: what a person gets, what is off, what is owed.

**Stop and ask.** None beyond BP4.

**Acceptance.** M4's lines in the entry; `gate: ok`.

---

# Close — The merge, the switch, the live check, the tag

**Effort: Medium.** **Depends on:** B3; CP 1 and CP 2 answered; the founder at the keyboard. **The merge, the switch and the tag are the founder's: the agent gives the exact steps and reads the results.**

1. Push 3's run is green. The founder marks the PR ready and merges. `main`'s run read (the API is deployed before the page). Live with the flag off: `/healthz` names the merge commit; the built flags read. **Live check 0, in the founder's own Chrome:** the landing page's lists; one export of an old short; a big emoji after a wipe is there; "Ask for more", a reload while it asks: the sentence.
2. **`brand_kit`:** the founder adds it to `OFFCUT_FEATURES_ON` (the GitHub variable) and re-runs `deploy-web`. **Live check 1:** a colour typed, a font, their logo; a short looked at; an export; the list's pictures; "Use my brand" off for one short; Settings; sign out and in; an emoji switched off, then "Regenerate": it is off only where it is the same emoji.
3. Anything wrong live: the flag off first (plan §15.5); the finding recorded; the fix as its own prompt.
4. At the founder's word: the annotated tag `v6.10` on the merge commit, pushed. The closing entry: what shipped, the Close step by step, what is known, roll-back, "Not run" with reasons. `BP` §8A.10's row "As built". The hand-over to the Android app (D-1104, plan §21) told to the founder in three lines. The memory notes. The runner to `sh2clips/archive/CLAUDE-v6.10-batch-runner.md`.
