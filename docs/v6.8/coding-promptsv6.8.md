# Offcut V6.8 — coding-promptsv6.8.md (Fix, Setup, Prompts 385–417, Close)

Source documents: `docs/v6.8/v6.8implementation.md` (the plan, draft 5: **§n**; decisions **D-830 to D-880**, D-881 to D-889 free; the founder's answers **W-1 to W-10**, **X-1 to X-9**, **Y-1 to Y-5**, **Z-1** postponed, **AA-1 to AA-3** (2026-12-21); declared changes **DC-46 to DC-60**) and `docs/v6.8/v6.8buildplan.md` (the build plan, **BPn**: batches **B1 to B5**, milestones **M0 to M6**, the stops agreed in advance). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (Entry 413 is the Fix's, 414 is Setup's). Written 2026-12-20 after reading the code at `link-build` = `5f5bbd8`.

**How to use.** The founder types `Run fix`, then `Run B1` to `Run B5`, then `Run Close`; `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the V6.8 runner, outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch, in its first ten minutes:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed; ask them **all at once** (recommendation first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order **without stopping**.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5.2; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Tests are lean, and run once (plan §14).** Per prompt: the new tests, and the existing tests of each existing file changed, by test file; the type check and the linter of the touched package. The browser specs of this release run where a prompt says. **Not run:** anything "to be sure"; a suite whose inputs did not change since it last passed; a rebuild of a `dist*` whose code is unchanged; the base's browser suites, except in P416. A check that fails is fixed, never skipped; no test is weakened.
4. **Milestones.** A prompt marked **"Milestone M<n>"** ends by running that milestone's list (BP3) and writing each line's result into its entry. A red line with a row in BP4 takes that row; any other red line is a stop (S).
5. **Stops.** Every "Stop and ask" is **(U)**, decided unattended (take the stated default, mark the entry "Decided unattended (reversible)", list it in the report) or **(S)**, stops the chain (commit what is proven at a clean point, stop, put the question first in the report). BP4 settles the known ones. **If the founder is at the keyboard,** ask and go on with the answer.
6. **A batch starts** only if the one before has its last commit and its milestone ticked. A prompt too large stops at a clean point, commits what is proven, and the rest is `P<nn>b` in the same batch.

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change, the tests to run, and **the one thing most likely to break**. Then read the previous prompt's five lines in `$KIT/handoff.md`.

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
KIT=/c/Users/Mayan/v6.8-review/kit           # durable: handoff.md, session-answers.md, te50/, te60/, base/, harness/, stack/, logs/
BASE=$(cat $KIT/base.txt)                    # written by Setup: the commit v6.8-build starts from
git branch --show-current                    # v6.8-build, always
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad (throwaway); **anything a later batch needs goes in `$KIT`**. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r`; ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext`; never edit a script while it runs; before a Rust build check C: has at least 10 GB free.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; code by `grep -n` for the symbol then a ranged read. Never read the specs, the plan, the changelog or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file and §6 every new name.
3. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
4. **Precedence.** The founder's requirements (plan §1.6), W, X and Y, then D-830 to D-889, bind, also where they refine TS, PS or BP. Otherwise TS wins over the plan, and PS over both.

**During implementation**

1. Only this prompt's scope. **Requirement 7: a prompt that finds itself building something the plan does not name leaves it out.** A new file under `crates/`, `server/`, `web/`, `scripts/` or `fixtures/` needs its TS §5 row in the same commit.
2. **New behaviour goes into new files.** An existing file changes only if plan §15.2 lists it, by added lines. A removed or changed line needs its `ALLOW` pattern citing its D- or DC-number, in the same commit; plan §15.2's second table names them all. Any other needs a D-number (D-881 on) in the plan and the entry first (BP4).
3. **Closed crates:** `offcut-render`, `offcut-dsp`, `offcut-mp4`, `offcut-detect`, `offcut-text`, `offcut-entitlement`, `offcut-vision`, `offcut-wasm-core`. **Frozen:** every golden, snapshot, fixture, spec and test at `$BASE`, beyond the mechanical class (plan §2.10) and DC-49's lines.
4. **With the flags off nothing of this release is fetched, computed, written or offered.** Its code is reached only through dynamic imports, or calls, behind `FEATURES.layers`. The two frame loops keep every statement.
5. **A render never fails because of this release (plan §15.5).** A missing, late, broken or undrawable B-roll is the speaker. Nothing the feed does may throw.
6. No source file over 700 lines above its test module; plan §15.2 lists the ones with no room. Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. `cargo fmt` before every commit that touches Rust. After a change under `web/tests-e2e`: `pnpm exec tsc --noEmit -p tests-e2e/tsconfig.json` in `web/`.
7. User-facing text only in `copy/broll.ts`, taken from plan §12. Every tuned number is a named constant in the file the plan names. A temporary file is `zz-…`/`zz_…` and is deleted, or kept in `$KIT`, before the gate.
8. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.local`, `.env.deploy`, a token or a key; never `cat` those files; never source `.env.deploy`. A key is read by name into a variable and only used. Pixabay's key is part of its address: never print that address, never put it in an error text.
9. **Privacy (plan §15.4).** No picture, sound or file name of a person's clip in any request. A label only inside the plan request. A search only after Enter or a click on a suggestion, and in no log, no store and no analytics body. No real video's link, ID, title or words in the repo.
10. **Real calls only where a prompt says,** each listed in the entry with the running totals: DeepSeek at most 40 calls and $0.30 for the release (W-9), used in P408; Pixabay at most 30 searches and 1 GB, in Setup, P401, P402 and P411. At a cap or without credit: recorded answers or the fake, and "owed".
11. The study folder (`sh2clips/old_project_study_editor/`) is not needed by any prompt and is never named outside `docs/`. `offcut-helper-yt/` and its kit are never edited.
12. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`, anything from `$KIT`, or a downloaded video. Long runs detached, logs in `$KIT/logs/`, read from a tail; no foreground command over 10 minutes. Independent parts run side by side, as long as the machine is not what is being measured. Stop only programs the session started, by their process id. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
13. **Builds:** `dist-layers` only through `$KIT/harness/build-keyed-layers.sh`; a keyed build's variable is unset afterwards (the gate checks). `pnpm build` (production) only in P402 and P416, for `check-hosts`.
14. **Branch.** Commit on `v6.8-build` only; push only where the prompt says, after `cargo deny check`. Never push `main`, force-push, merge, tag, or change Render, Vercel, GitHub variables or provider settings. **Ask before installing anything.** Before a push, read `gh repo view --json visibility`: on PUBLIC push; on PRIVATE leave the push to the founder's public window and say so (BP4).

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision in the plan. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then point 3's tests; then `bash scripts/v68-gate.sh > $SCRATCH/gate.txt; echo $?` (the exit code read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. Add an entry of **about 25 lines** to V6 CL in the same commit: what changed, differences from the plan, the DC lines, every `ALLOW` pattern added and its number, real calls with the totals, the tests run with their counts, the milestone's lines where the prompt ends one, "Batch: B<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Commit `V6.8 P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>`.

---

# Fix — Today's faults, before V6.8 (its own branch and PR)

## F1 — "Reload preview" opens a short as a short

**Effort: Medium.** **Depends on:** X-7. Base: `5f5bbd8`.

**Objective.** After the graphics device is lost or the render worker crashes, "Reload preview" brings a **short** back with its cuts. A clip comes back as today.

**Read first.** Plan §1A row 3; `web/src/usecases/control-preview.ts` from `async function reload` to `reloadPreview`; `review-update.ts` by `grep -n "appliedOf\|undoFailedChange"` (how a scene is set again with the clip's applied cuts); `usecases/load-prepared.ts` whole (how a stored short's `ShortMedia` is made from its record); `protocol.ts` by `grep -n "ShortMedia"`.

**Do.**

1. `git switch -c reload-fix` from `5f5bbd8`. The link gate does not fit this branch: run its checks by hand (no `zz` file, no key, `check-file-tree.mjs`).
2. **First reproduce it:** a Vitest case in a new file, `usecases/control-preview-reload.test.ts`, with the pool faked as the other control-preview tests do: a short with two parts and one applied cut; after `reloadPreview()` the calls to `openSession` and `setScene` are read. It fails today on both points.
3. `reload()`: the short's media read from the clip's record, as `load-prepared.ts` makes it, and given to `openSession` as `short`; the cuts the clip applied given to `setScene` as `undoFailedChange` gives them. A clip: both absent, the same calls as today (a second case proves it).
4. Once in the browser, through a `zz` spec on the existing `dist-link`, rebuilt: a stitched short (as `stitched.spec.ts` makes one), the development hook's `crash("render")`, "Reload preview": the preview shows a picture and plays over the join. The `zz` spec is deleted.
5. V6 CL Entry 413. Commit `Fix: Reload preview opens a short as a short`.

**Stop and ask.** The fix needs more than `control-preview.ts` and one read of the record: **(U)** if the added file is small and the clip's path stays the same calls; otherwise **(S)**.

**Acceptance.** The two new cases green; `control-preview*.test.ts` green; the browser run seen once; the type check and lint clean.

## F2 — The live policy names DeepSeek (**postponed by the founder, 2026-12-20: not run with the Fix**)

**Effort: Low.** **Do.** In `messages.ts` (699 lines: no line may be added), the policy's "Who handles it" text gains, after the captions' sentence: "When you are signed in and the AI edit plan is on, the words of your transcript and their timings go through our server to DeepSeek, in China, which plans the edit and picks the shorts of a long video. We keep none of them, and you can turn it off in Settings." The date line of the legal pages becomes the day of the commit. The copy tests of `messages.ts` run. Check the sentence against what the code sends (`git grep -n "words\|timings" -- web/src/copy/plan.ts`) and correct the words if they differ. Commit `Fix: the privacy policy names the AI plan's provider`. The founder reads the sentence in the report before merging.

**Then:** `cargo deny check`; push `reload-fix` (visibility: SAB 14); a PR to `main`, not a draft, with three plain lines. **The founder merges.** `cargo deny` reports an advisory: BP4 does not cover it here; report it, push anyway only if CI does not stop on it.

---

# Batch B1 — The design proved; the product unchanged

## Setup — The branch, the gate, the kit, the terms. **Milestone M0**

**Effort: Medium.** **Depends on:** the Fix merged (or, if the founder has not merged yet, its branch's last commit **(U)**); B1's pre-flight.

**Objective.** `v6.8-build` holds these documents; the gate is one script; the kit exists; V6.7's stored records are kept; Pixabay's terms are known.

**Read first.** Plan §1A, §2.1, §15.2; V6 CL's last entry; `scripts/link-gate.sh` (it is the model: read it once, whole); `fixtures/stored/v66b/README.md` (how records were captured).

**Do.**

1. Check the tree: only `docs/v6.8/` untracked. `git fetch`; `git switch -c v6.8-build` from `origin/main` when it holds the Fix, else from `reload-fix`.
2. `mkdir -p $KIT/{logs,te50,te60,te62,base,tools,y2}`; write the starting commit to `$KIT/base.txt`; create `handoff.md` and `session-answers.md` (the pre-flight's answers first). Copy from `C:/Users/Mayan/link-review/kit/`: `harness/`, the scripts of `stack/` (no log, no pid file), `tools/gitleaks/`. Copy from `C:/Users/Mayan/v6.7-review/kit/`: `te50/` (the 11 test shorts' inputs and recorded plans) and `replay/`. Check that `inputs.json` holds 11.
3. `fixtures/stored/v67/` from the product as it is, as `v66b/` was made: an edit with a look, a sound and word edits; an untouched edit; a plan record with its music answer; a clip's, a short's and a long source's record. Made from the fixtures' own videos, never a real one. `README.md` names the commit. TS §5 row.
4. `scripts/v68-gate.sh` from `link-gate.sh`: `BASE` from the commit of step 1 (written into the script); branch `v6.8-build`; `ALLOW` empty; **additive** = plan §15.2's first table, file by file; **closed crates** = SAB 3's eight; new files in `offcut-scene` only under `src/layers/` and `tests/`, in `offcut-plan` only `src/prompt_broll.rs`, tests and snapshots; the key check gains `PIXABAY_API_KEY`; `dist-layers` in its lists; its own exemptions gain its name; the runner's first line is `# V6.8 batch runner (Offcut)`.
5. `.gitignore` gains `web/dist-layers/`.
6. **TE-26 part 1:** the pasted terms read against the three questions; the answers and the sentences they rest on into `experiments.md`. The key tried once (SAB 8, 10): only the status, the number of hits and the names of the answer's fields are printed. Plan §6.5's fields compared with them. **If the terms were not pasted:** "terms owed".
7. Spec notes, no content moved: TS §47.6, §48 and §49, and PS §12.12 and §12.16, each get under their heading: "Where `docs/v6.8/v6.8implementation.md` refines this section, the plan binds until P417 copies it back."
8. The floor, without a local run: the counts of the last full CI run on `main`, copied into the entry. `cargo deny check`.
9. V6 CL **Entry 414:** V6.8 opened; the base; the requirements; what is in and out; DC-46 to DC-60 named; the gate's lists; TE-26 part 1. Commit `V6.8 setup: the documents, the gate, the stored records`. No push.

**Stop and ask.** The tree is not as step 1 says: **(S)**. `cargo deny` reports an advisory on the base: **(U)** if a patch bump of that one crate clears it, in its own commit; else **(S)**. The terms forbid a person's search: BP4 **(U)**.

**Acceptance.** M0's three lines in the entry.

---

## P385 — The two flags and the test build

**Effort: Medium.** **Depends on:** Setup.

**Objective.** `layers` and `stock_broll` exist, default off; `dist-layers` builds and is served on port 4181; the baselines for §15.1 are kept.

**Read first.** Plan D-840 to D-844, §15.1; `web/src/config/features.ts` and its test (where `link_source` needs its two); `package.json`'s `build:e2e:link` line; `playwright.config.ts` by `grep -n "LINK_\|media-link\|4179"`; `$KIT/harness/build-keyed-link.sh`.

**Do.**

1. `features.ts`: both members with their doc comments. A build with `layers` and without `music`, or with `stock_broll` and without `layers`, throws. Tests each way. `features.test.ts`' flag list is the mechanical class: quoted before and after in the entry.
2. `package.json`: `build:e2e:layers` = the link line plus `layers,stock_broll`, into `dist-layers`; `e2e:media:layers`. `playwright.config.ts`: the `media-layers` project (`broll.spec.ts`), its server on 4181 started only where the build exists.
3. `$KIT/harness/build-keyed-layers.sh`. Run it once; read the built flags object in the bundle (list every one; the first may be the defaults).
4. **Baselines, from the base's code** (the page is unchanged until now): the drawing lists of every tenth frame of the 11 test shorts and 3 clips (through the development hook `frameList`), two exports with the flags off, a plan request's body, the main bundle's and the render module's compressed sizes, all in `$KIT/base/` with a short `README`. A short whose video is not on this computer is built from its recorded transcript and plan over a fixture video of the same length; say which.

**Stop and ask.** None beyond BP4.

**Acceptance.** The features test green; the built flags right; `$KIT/base/` holds the four baselines; `gate: ok`.

---

## P386 — The trials: other files through today's renderer (TE-60), and the stand-in (TE-61)

**Effort: High.** **Depends on:** P385. **The prompt that can sink the design. Nothing is committed but the readings.**

**Objective.** Known before any product code: a frame of another file is drawn right, and a stand-in around today's two loops neither leaks nor stalls.

**Read first.** `experiments.md` TE-60, TE-61; plan §6.4 whole; `render/export-loop.ts` by `grep -n "source\.\|session\."`; `render/preview-loop.ts` whole (92 lines); `render/video-source.ts` by its exports and `liveFrames`; `render/preview-job.ts` `drawStill` and `previewPlay`; `render/export-job.ts` from line 120 to its end; `part_api.rs` (what `PartDemuxer` needs).

**Do.**

1. The eight files with ffmpeg into `$KIT/te60/`, and ffmpeg's own picture of three frames of each.
2. A scratch path (`zz-`) that draws a given file's frame through `render_frame` on 1080x1920, and reads the pixels. TE-60's table.
3. A rough stand-in as §6.4 describes: the real session and source, and one open B-roll file; four hard-coded B-rolls, one of them over a cut. An export and a play. Read: the frame counter at the end, decoders alive at once, late frames, seconds with and without.
4. What was learnt that the plan does not say (a member the loops use that §6.4 lacks, a colour or rotation surprise, what `isConfigSupported` answers for HEVC here) goes into the plan as "As read (P386)" notes.
5. Delete the scratch code; keep a copy in `$KIT/te60/scratch/` for P391 and P392 to read.

**Stop and ask.** TE-60 fails for a kind of video: **(S)**. Only for pictures: **(U)**. A statement of a loop would have to change: **(S)**.

**Acceptance.** Both tables in `experiments.md`; `git status` shows documents only; `gate: ok`.

---

## P387 — The type

**Effort: Medium.** **Depends on:** P386.

**Objective.** `EditState` can hold B-rolls, suggestions and the join zoom; with none of them every stored byte is today's.

**Read first.** Plan §6.1, DC-46, D-845, D-853 to D-855, D-880; `crates/offcut-types/src/edit.rs` from line 140 to 200 (how `look` and `sound` are left out) and the tests of those two; `git grep -ln "EditState {" -- crates server`.

**Do.**

1. `broll.rs` as §6.1 writes it. `Broll.id` is checked when read (16 lowercase hex digits). Ranges with start after end are refused when read.
2. `edit.rs`: the three members after `sound`. Every `EditState` literal in tests by the mechanical class; the one in `scene_of` gains `..EditState::default()`. **`scene_api.rs` has no line free,** so the move of `highlighted()` with its comment comes here: `layers_api.rs` starts with it, unchanged, and the attribute names it there (plan §6.3).
3. `pnpm gen:types`.
4. `tests/stored_v67.rs`: each file of `fixtures/stored/v67/` reads, and writes back the same bytes; an edit with all three members reads back equal; the old build's reader is tried once by hand on a new edit (plan §15.3) and the result written in the entry.

**Acceptance.** `cargo test -p offcut-types`; clippy; the web type check; **DECLARED CHANGE DC-46, DC-56**; `gate: ok`.

---

## P388 — Where a B-roll goes; TE-59

**Effort: High.** **Depends on:** P387.

**Objective.** One pure function says where each B-roll stands, or why not. The room on real shorts is counted.

**Read first.** Plan §8 whole, §6.2, D-845, D-848 to D-852; `offcut-scene/src/lib.rs` by `grep -n "pub fn join_points\|pub fn duration\|pub struct Scene"` then the ranges; where an event's time on screen is (`events/` by `grep -rn "pub fn .*span\|start\b.*end" `, `transition.rs`, `kinetic_moment.rs`, `hook_title.rs`, `end_hold.rs`), and the reveal's length in `reveal.rs`.

**Do.**

1. `layers/config.rs`: every number of §8 and §9, named, each with its row in a comment.
2. `layers/place.rs`: the spans of words through the time map; §8's two columns; the order (the person's first, then the AI's by time); `Refusal`. Words that a cut removed: `NotPlayed`.
3. `layers/mod.rs` with `SceneLayers::of`, `none`, `room`, `placed`, `refused`, `at`, `next`. `lib.rs` gains its one `mod` line (698 counted lines: check the limit first).
4. Tests: every refusal once; every row of §8 once; one property test (never two at once, inside the short, same input same output); a short of two sentences gives none and no error.
5. **TE-59** as `experiments.md` says, as a test that prints a table and is run once by name; the table into the file, `$KIT/te59.json` kept.

**Stop and ask.** TE-59 fails: BP4 **(U)**. Something on screen has no public time: an added accessor in a new file of `layers/`, never a change in the event's file; impossible so: **(S)**.

**Acceptance.** `cargo test -p offcut-scene --lib layers`; no old file of the crate changed but the `mod` line; TE-59 filled; `gate: ok`.

---

## P389 — The B-roll's frame

**Effort: High.** **Depends on:** P388.

**Objective.** `broll_list` gives the speaker's own list with only its pictures replaced.

**Read first.** Plan D-846 to D-848, §6.2; `staged.rs` `pictures` and `staged_frame`; `lib.rs` `frame_at`; `video.rs` (how the video's rectangle, crop and slow zoom are commands); how a blurred fill is drawn (`git grep -n "Fill\|fill" -- crates/offcut-scene/src/frame_layout.rs`); `tests/common/`.

**Do.**

1. `layers/broll.rs`: `Cover` (cropped from the centre), `Whole` (the whole picture over its own blur), the drift with Motion on, nothing moving with it off. `SceneLayers::broll_list`: takes `frame_at(t)`, counts its pictures as the scene made them, puts the B-roll's in their place.
2. Default fit by shape (D-846) lives here, so the page never decides it.
3. `tests/layers_goldens.rs`: both fits; drift at start, middle, end; **every command after the pictures equal to the speaker's list, value for value, on a plain, a moved, a whole and a split shot**; a wide, a tall and a square source.

**Stop and ask.** The pictures cannot be told from the rest on one kind of shot: no B-roll on that kind (it is refused, `OverVisual`), reported **(U)**.

**Acceptance.** The goldens looked at by eye (drawn once through the trial's scratch path, a contact sheet in `$KIT`); every old golden green (`cargo test -p offcut-scene`, once); `gate: ok`.

---

## P390 — The door into the render module; push 1. **Milestone M1**

**Effort: High.** **Depends on:** P389.

**Objective.** The worker can set a scene with B-rolls, ask about them and draw one; a scene without them runs today's statements.

**Read first.** Plan §6.3, §15.2's changed lines; `scene_api.rs` lines 40 to 80, `set_scene`, `scene_of`'s end and the switches for the fill and the blur; `session.rs` lines 272 to 430; `sound_api.rs` lines 80 to 100; `web/src/wasm/load-render.ts`; the parts of `offcut-mp4` named in §6.3 by `git grep -n "pub fn probe\|pub fn video_detail" -- crates/offcut-mp4`.

**Do.**

1. Check the count of `scene_api.rs` first: P387 moved `highlighted()` out, and about three lines go in.
2. `layers_api.rs`: the small input struct; `broll_at`, `next_broll`, `broll_room`, `broll_report`, `render_broll`, `describe_asset`. `describe_asset` answers for a file with no sound track, and names HDR.
3. `session.rs`, `scene_api.rs`, `sound_api.rs`: §6.3's few lines. A poster's scene has no layers.
4. `load-render.ts`: the new calls' types. `pnpm build:wasm`; the module's compressed growth is written down.
5. Rust tests in `layers_api.rs`: a B-roll in the page's edit comes out of the report; without one, the cues and the lists are the ones of before.
6. On `dist-layers`, once: 20 frames of two shorts through `frameList`, equal to `$KIT/base/`.

**Stop and ask.** No room in `scene_api.rs`: BP4 **(U)**.

**Acceptance.** M1's lines (BP3), each in the entry. `cargo deny check`; push 1; the draft PR to `main`, titled "V6.8: B-roll, your clips, the join zoom", its body in plain words.

---

# Batch B2 — A B-roll on screen; a clip taken in

## P391 — One B-roll's frames

**Effort: High.** **Depends on:** P390, P386. **One of the three prompts most likely to go wrong: what the proof needs comes first, then the counter's test, then the feed.**

**Objective.** `AssetFeed` gives the right frame of one open file, and the counter of open frames is 0 after every ending.

**Read first.** Push 1's CI run; plan §6.4 whole, D-838, D-876; `$KIT/te60/scratch/`; `render.worker.ts` lines 60 to 130, `closeSession`, and 480 to the end; `video-source.ts`' constructor, `frameAt`, `frameAtBlocking`, `prefetch`, `close`; `persistence/opfs.ts` `paths` and `openPartFile`'s kind of opening; `look-defaults.ts` `drawnEdit`; `dev-hooks.ts` by `grep -n "importMusic\|setSound"`.

**Do, in this order.**

1. `opfs.ts`: the path line `assetSource(id)` = `assets/<id>/source`, the id checked as 16 hex digits.
2. `drawnEdit`, in `look-defaults.ts` itself by added lines before its early return: `broll_ideas` always left out, `broll` and `join_zoom` without the flag; none present: the same object. No new import, so the main bundle gains a few lines only. `drawn-edit-layers.test.ts`.
3. The development hook: `addBroll(file, words, fit?)` stores the file under a new id and puts a B-roll of the person in the open short's edit, through the ordinary edit path (so it is saved, and undo works).
4. The count of running calls (plan §6.4): the table given to `serveWorker` wrapped. Test: adds one, takes it off after an answer, a failure and a cancel; not for the three calls named.
5. **`asset-feed.test.ts`, the counter's cases first:** opened and closed; opened and cancelled before it answered; a frame held while paused, then the session closed; a picture; two B-rolls of one file; rewound; a file that is missing, broken, locked; a decoder that fails in the middle. Expect 0 every time, and `null`, never a throw.
6. `render/asset-feed.ts`. `closeFrames` closes the feed before it reads the counter; `closeSession` closes it first of all.
7. Sharing one file between two tabs is tried once by hand in Chrome and written down (plan §17).

**Stop and ask.** `VideoSource` or `PartDemuxer` would have to change: **(S)**.

**Acceptance.** The new Vitest files and `render.worker.test.ts` green; `gate: ok`.

---

## P392 — The export

**Effort: High.** **Depends on:** P391.

**Objective.** A short with B-rolls exports right; one without gives the loop the very same objects as today.

**Read first.** Plan §6.4 (the table and "Export"), §15.5; `export-job.ts` whole from `exportClip`; `export-loop.ts` by `grep -n "type ExportArgs" -A30` and its calls of `session` and `source`; `export-job-sound.ts` (how the stereo export calls the same function).

**Do.**

1. `render/with-assets.ts`: the stand-in, member by member as the table says. `render_broll` that throws: that B-roll has failed for good, and the real call is made for the same frame.
2. `export-loop.ts` and `preview-loop.ts`: two type lines each, from the class to the members used.
3. `export-job.ts`: before the first frame, each B-roll's file opened and its first frame decoded, one after another; one that fails is taken out whole; the stand-in given only when one is left. The answer says how many were missing or failed (a new optional member of the result, absent for none).
4. `with-assets.test.ts`: each row of the table; **no B-roll → the same objects** (compared by identity); the restart.
5. On `dist-layers` through the hook: one export with the four kinds of B-roll of M2, one of them over a cut. Frames compared with ffmpeg's as TE-60 did; `verify_mp4.py`.

**Acceptance.** Vitest for the two files and the loops' existing tests green; the export's frames right; the counter 0; `gate: ok`.

---

## P393 — The preview

**Effort: High.** **Depends on:** P392. **The second of the three: one step green before the next.**

**Objective.** The preview shows what the export shows, and no B-roll can slow or fail an edit.

**Read first.** Plan §6.4's points on the paused draw, on reopening, on two touching B-rolls; `preview-job.ts` whole (338 lines).

**Do, in this order, each green before the next.**

1. **Play:** `previewPlay` gives `runPreview` the stand-in when the scene has a B-roll. The feed opens ahead, 2 s before.
2. **After a play or a seek:** the feed opened again beside the speaker's `prefetch`.
3. **The still:** `drawStill` draws the B-roll when its frame is there, else the speaker, and asks for the frame.
4. **The late draw,** by §6.4's rule: no call running, no loop, the same position and the same scene; checked and drawn in one step; tried when the frame comes and once when the count returns to 0.
5. `brollRoom` on the `duringPreview` list; the report's call.
6. Tests: each step's cases with the stand-in's fakes; the late draw dropped when a call runs, when the position moved, when the scene changed. Once in the browser through the hook: play over a B-roll, pause in it, jump into one, an edit while paused in one, a style card drawn while paused.

**Stop and ask.** Step 4 cannot be made reliable: left out, BP4 **(U)**.

**Acceptance.** Vitest; the browser run; late frames counted in one 60 s play; `gate: ok`.

---

## P394 — The proof of the picture; the founder's short

**Effort: Medium.** **Depends on:** P393.

**Objective.** Preview and export show the same; every fault of §15.5 that belongs here ends with the speaker.

**Do.**

1. The preview's frames at 12 times against the export's, for the four kinds of B-roll.
2. Made to happen, each once: the file deleted; the file cut short in the middle; a decoder that fails at frame 20; a slow file (a delay in the development faults, `dev-faults.ts`); `render_broll` throwing; the encoder restarting the export; the session closed inside a B-roll and another short played and exported.
3. **The short for Y-2:** the best of the recorded shorts on this computer, with 3 or 4 B-rolls from the folder the founder filled (else the test clips on disk, and say so), placed by the hook on fitting words, exported to `$KIT/y2/`. The report carries its path and one question: "Is this the look you want?"

**Acceptance.** The comparison table and each fault's ending in the entry; what was found fixed here; `gate: ok`.

---

## P395 — Where clips are kept

**Effort: Medium.** **Depends on:** P391.

**Objective.** The box's rows live in a store of their own that nobody without the flag opens.

**Read first.** Plan D-859, DC-50; `persistence/schema.ts` and `db.ts` by `grep -n "5\b\|version\|upgrade"` (how V6.7 added structure 5 opened by its own file); `music-tracks-repo.ts` and its test.

**Do.** Structure 6 with the store `assets`; `assets-repo.ts`: list, get, put, rename, remove (the row first, then the folder), count and bytes; the clean-up once per visit, before the first clip is taken in, leaving alone a folder whose id holds a Web Lock. Tests as `music-tracks-repo.test.ts`: an older database upgrades; without the flag the version asked for is today's; the clean-up spares a locked folder.

**Acceptance.** The persistence tests green; **DECLARED CHANGE DC-50**; `gate: ok`.

---

## P396 — Taking a clip in; push 2. **Milestone M2**

**Effort: High.** **Depends on:** P395, P390.

**Objective.** A file becomes an item of the box, or is refused with a reason, in a worker of its own.

**Read first.** Plan D-856 to D-862, D-879, §6.4's last part, §12's refusals; `link-protocol.ts` and `link.worker.ts` whole; `render/frame-decoder.ts`; `import-music.ts` by its exports (how a file is taken in and refused); `eslint.link.js` (the form of an edge).

**Do.**

1. `workers/asset-protocol.ts`, `workers/asset.worker.ts`: the file written to its folder (its id's Web Lock held), described, asked of the browser, one frame decoded with `FrameDecoder`, its shape compared, the thumbnail (a small JPEG); a picture redrawn (D-857). Ended after its answer; cancelled, what it wrote is removed.
2. `usecases/import-asset.ts`: the limits, the room, the refusals as codes, one at a time with the others waiting, the row written last, lasting storage asked once.
3. `copy/broll.ts` with the refusals' words; `state/broll-store.ts`' part for the box. `eslint.layers.js`, and line 5 of `eslint.config.js` (plan §15.2); if an earlier prompt already needed an edge, it made the file.
4. `import-asset.test.ts`: every limit and refusal; a silent video; a reload and a cancel in the middle leave nothing behind. The worker once in the browser with TE-60's eight files.
5. **Three shorts being prepared while two clips are added** (the fake API): none of the shorts fails, and neither clip is refused.

**Acceptance.** M2's lines (BP3) in the entry; `cargo deny check`; push 2.

---

# Batch B3 — By hand, end to end

## P397 — "Your clips"

**Effort: Medium.** **Depends on:** P396.

**Read first.** Push 2's CI run; plan §1.4, §12, D-856 to D-862; `LongPage.tsx` by the drop zone and the link box; one small existing component and its stylesheet as a model; `messages.ts` only for how a copy file is used.

**Do.** `AssetBox.tsx`: the items with picture and label, "Add clips" (also by dropping on the box, never on the long video's drop zone), the progress and Cancel, the refusals, "Delete" with the count of shorts that use it (read once over the stored edits) and the kept exports of those cleared (D-861). On the long page behind the flag, by a dynamic import; the same component in the picker later. The line about the browser's storage. `broll.module.css`. Reachable and named by keyboard and for a screen reader.

**Acceptance.** A component test as the neighbours have (rows, delete with a count); the page seen once at 360 and 1280 px, pictures in `$KIT`; with the flag off no new node on the page; `gate: ok`.

---

## P398 — "Add B-roll here"

**Effort: High.** **Depends on:** P397, P393.

**Read first.** Plan §1.4, §6.2 `room`, §12, D-845, D-852, D-853; `CaptionWordControls.tsx` whole; `CaptionEditor.tsx` by how a word is selected; `review-update.ts` by its exported way to change an edit; `edit-broll.ts`.

**Do.** The word menu's line, asking `brollRoom` first and saying a refusal before any clip is chosen. `BrollPicker.tsx`: a dialog that keeps the focus; "My clips" with the box; "Where should it start?", the clip itself in a small player with a plain slider; the fit; "Add". A clip that the small player cannot show is still taken (its thumbnail stands there). `edit-broll.ts`: add, change, fit, start, switch, remove, each one ordinary change of the edit. Adding on several selected words, if the editor has such a selection; else the word's sentence part up to 4 s (U).

**Acceptance.** `edit-broll.test.ts` (undo equals before, for each change); added in the browser once, seen in the preview; `gate: ok`.

---

## P399 — The rows; what an export says

**Effort: High.** **Depends on:** P398.

**Read first.** Plan §1.4, §6.4 "Export", §15.5's rows for P399, D-861, D-862; `PlanItemList.tsx`; `start-export.ts` from line 280 to 320 and 395 to 425; `ui-store.ts` `pushToast`; `delete-account.ts`; `own-music.ts`; `AccountPage.tsx` by `signOut`; `PreviewGestures.tsx` by where a drag starts.

**Do.** `BrollRows.tsx` under Visuals: picture, words, label, switch, Change, fit, Remove, and why one is not shown. The export with a missing clip: one line by `pushToast`, its words and decision in a new file so `start-export.ts` gains a call; such an export is not kept (`:411`). Account deletion removes the files whatever the flag, the rows with it. The sign-out line. No dragging of the hidden speaker. A word edit, a cut or a removed moment that takes the words away: the row says so; undo brings it back.

**Acceptance.** Tests for the rows' states, the export's two outcomes, the deletion with the flag on and off; `start-export.test.ts` and `delete`'s tests green; `gate: ok`.

---

## P400 — By hand, from end to end

**Effort: Medium.** **Depends on:** P399.

**Do.** `web/tests-e2e/broll.spec.ts` part 1 on `media-layers`: a clip added; placed on a word; seen in the preview (pixels, or `broll_report()`); switched off and on; undone and redone; a reload; exported, its frames read; the clip deleted, the speaker back, and the kept export gone. The same path once by keyboard only, and once at 360 px wide. What is found is fixed here.

**Acceptance.** Part 1 green, once; the tests-e2e type check; `gate: ok`.

---

## P401 — The search route; TE-26 part 2

**Effort: High.** **Depends on:** Setup's answers. **Terms forbid it: skipped (BP4). Terms owed: built with the fake only.**

**Read first.** Plan §6.5, D-843, D-863, D-866; `server/src/link_limits.rs` whole and its line in `main.rs`; `router.rs` by the `/plan/shorts/allowance` route; `rate_limit.rs` by `grep -n "TranscribeLinkWindowUser"` (how one group was added); how a provider call is made and faked (`plan/provider.rs`, `server/tests/common/`); `render.yaml`'s rows.

**Do.** `server/src/broll.rs`: the key read once at boot, its value in no message; the query rule; Pixabay asked with a time limit; the file chosen (D-866); only `https://cdn.pixabay.com/` addresses passed on; the cache (24 h, 500, under a hash); the pause of 60 s after "too many"; 503 without a key. Two rate groups. `render.yaml` names the key without a value. `broll_search_route.rs`: sign-in, both limits, the cache, a wrong host dropped, no key, Pixabay's own limit, a bad query, **a marker word in no log line**. Then TE-26's ten real searches through the local API.

**Acceptance.** `cargo test -p offcut-api --test broll_search_route` and the touched inline tests; every old server test file unchanged; TE-26 part 2's table; **DECLARED CHANGE DC-52**; `gate: ok`.

---

## P402 — The new host

**Effort: Medium.** **Depends on:** P401, P396.

**Read first.** DC-49, D-864, plan §10; the Link release's same step, V6 CL by `grep -n "DC-41"` (the header, `check-hosts.mjs`, `landing.spec.ts`); `api-client.ts` `authed` and one short caller; `net/asset-fetch.ts` (the form of a bounded download).

**Do.** The header's `connect-src` gains `https://cdn.pixabay.com`; `check-hosts.mjs` knows it, and allows its literal only in this release's own chunk; `landing.spec.ts`' two lines. `api-client.ts`: one function, `searchStock`. `net/stock.ts`: a thumbnail, and the video (plain `GET`, no credentials, no referrer, a redirect refused, the one host only, the bytes counted, over 40 MB stopped, cancelled). `eslint.layers.js`: the file that may fetch. `pnpm build` once for `check-hosts`. One real thumbnail and one real video fetched under the served header.

**Acceptance.** `net/stock.test.ts`; both header checks; a scratch host in the header makes the check fail (undone); **DECLARED CHANGE DC-49** with the line before and after; `gate: ok`.

---

## P403 — The stock tab, and the words; push 3. **Milestone M3**

**Effort: High.** **Depends on:** P402, P398.

**Read first.** Plan §10, §12 (Stock, Settings, Terms, Privacy), DC-60, D-864 to D-867; `WhatLeavesTable.tsx` and `LegalPage.tsx` whole; `copy/privacy-link.ts`.

**Do.**

1. The "Stock" tab behind `stock_broll`: the box with the clicked words, Enter, twelve results with length and "From Pixabay", a choice downloads with progress and Cancel and goes through `import-asset.ts`, then "Where should it start?". §10's four failures. Thumbnails from memory, released when the picker closes.
2. `WhatLeavesTable.tsx`: the clips' names with `layers`; the searches with `stock_broll`. `LegalPage.tsx`: the Terms line and the section, its second paragraph only with `stock_broll`, with the date from `copy/broll.ts`. The words are drafts until CP 1.
3. `broll.spec.ts` part 2 against a fake search and a fake host: a search, a choice, placed, exported; a cut-off download; a 503; **no request to the host before Enter**; the marker word in no analytics body.
4. The `media-layers` project whole, once. `verify_mp4.py` on an export with an own and a stock B-roll.

**Acceptance.** M3's lines in the entry; **DECLARED CHANGE DC-60**; `cargo deny check`; push 3.

---

# Batch B4 — The AI's part, the join zoom, the sounds

**If the terms forbade a person's search, or TE-26 said so: P404 to P408 are skipped and the batch is P409 to P411 (Y-1).**

## P404 — The ask and the answer

**Effort: High.** **Depends on:** P387.

**Read first.** Push 3's CI run; plan §6.6, §11, D-868 to D-871, DC-48, DC-55; `prompt_music.rs` whole and `tests/catalog_music_snapshot.rs` (the model to follow); `server/src/plan/music.rs`; `plan/route.rs` lines 175 to 310; `offcut-api-types/src/plan.rs`.

**Do.** The optional `broll` in `PlanRequest` and `PlanResponse`, left out when absent. `prompt_broll.rs`: the paragraph and the schema member at the very end, over whatever prompt the request already gets. `server/src/plan/broll.rs`: the request's limits (50 clips, labels of 40 characters, else 400), the lenient take-out before the plan is read, a wrong row dropped. `route.rs`: added lines beside music's. Snapshots `@v4b` and `@v4b-cuts`. `broll_plan_route.rs`: a request without `broll` gives the provider today's bytes; every kind of bad row; a `broll` that is nonsense never costs the plan and never a second call. The token count with 50 Hindi labels, in the entry.

**Acceptance.** `cargo test -p offcut-plan`, `-p offcut-api --test broll_plan_route` and the plan route's old tests, unedited; **DECLARED CHANGE DC-48, DC-55**; `gate: ok`.

---

## P405 — The page asks

**Effort: High.** **Depends on:** P404, P398. **The third of the three: a mistake here costs the person the whole AI plan.**

**Read first.** Plan §6.6 whole, D-868, D-871 to D-873; `request-plan-tries.ts` from line 60 to its end; `pipeline-steps.ts` lines 225 to 415 and 460 to 480; `choose-plan.ts` `choosePlan` (it gives back the very `rules` object when the rules are used).

**Do, in this order.**

1. **First the test,** in `plan-broll.test.ts`, against `planForLook` with a fake server: all accepted; only `broll` refused; `broll` and music refused; then the catalog refused too. And: with no labelled clip and `stock_broll` off, the body equals today's, byte for byte.
2. `usecases/plan-broll.ts`: the labelled clips with their aliases; the body's member; the rows of an answer with the aliases replaced, unknown ones dropped; `withAiBroll(edit, rows)`, which replaces every AI row and suggestion and keeps the person's.
3. `planForLook`: the question added, and the two changed lines of plan §15.2. `LookPlanChoice` carries the rows.
4. `pipeline-steps.ts`: right after `choosePlan`, only when the model's plan is the one used, the new edit to the clip store, to `setScene` and to the record.
5. Tests of step 4: a new short; a short in the background; a short prepared again that already holds AI rows; the rules' plan used; a stored plan.

**Acceptance.** `plan-broll.test.ts`, `request-plan*.test.ts`, `choose-plan*.test.ts` green and unedited; `choose-plan.ts` unchanged; `gate: ok`.

---

## P406 — "Regenerate plan" and the late plan

**Effort: High.** **Depends on:** P405.

**Read first.** D-877; `review-update.ts` from `replacePlan` to its end and `undoFailedChange`; `regenerate-plan.ts` lines 70 to 346; `late-plan-store.ts`; `state/history.ts`.

**Do.** `putPlan` as D-877 orders it: the new edit from the clip's edit of that moment, inside the queue; **saved before `setScene`,** only when it differs; a failed save changes nothing on screen; a later failure puts the old edit back in the store and the record and sets the old scene again. `history.ts`: one function that rewrites past and future. The late plan: what waits carries the rows. `editedByPerson`: a B-roll of the person's counts, a suggestion does not.

**Acceptance.** Tests: regenerate swaps and keeps; the same after a reload; a save that fails; a scene that fails after the save; an edit made while the answer was out; an undo afterwards brings no old AI row; the late plan at once and by its button. `regenerate-plan*.test.ts`, `history.test.ts`, `review-update`'s tests green; `gate: ok`.

---

## P407 — The suggestions

**Effort: Medium.** **Depends on:** P405, P403.

**Do.** Below the rows, with `stock_broll`: at most the AI's number less its placed ones, each where its words have no B-roll and `brollRoom` finds room; no answer: not shown, asked again after an export. "Find a clip on Pixabay" opens the picker's Stock tab with the search made. The clip chosen becomes the person's B-roll on those words; undo brings the suggestion back. `broll.spec.ts` part 3 with a recorded answer: the AI's own clip is in the short at once; a suggestion clicked, a clip chosen, exported. Read: plan D-880, §6.3, §12.

**Acceptance.** The rows' test; part 3 green, once; no request to Pixabay before the click; `gate: ok`.

---

## P408 — TE-62: is the plan as good?

**Effort: Medium.** **Depends on:** P405. **Real calls: 22, at most 33.**

**Do.** `experiments.md` TE-62: the runs side by side through the local API, the comparison by a script in `$KIT/te62/`, each pick judged against its words. One change of the paragraph if needed (its snapshots re-made in the same commit, they are this release's own) and 11 more calls. The outcome's constant set. The numbers into the file, the calls with their totals into the entry.

**Stop and ask.** It fails twice: BP4 **(U)**, first in the report.

**Acceptance.** TE-62 filled; `gate: ok`.

---

## P409 — The join zoom

**Effort: High.** **Depends on:** P390.

**Read first.** Plan §9, D-874, DC-54; `reveal.rs` whole; `lib.rs` `join_points`; `start-short.ts` whole; `clip-store.ts` by `setStartSound`.

**Do.** `layers/join_zoom.rs` on the finished list, as the reveal does; none near a B-roll, a wipe, a shape, the hook, the end card, or where a side is whole or split; the two strengths as constants. `SceneLayers::over`. The blur made ready before the first frame. `setStartJoinZoom` in the clip store and its call in `start-short.ts`, for a short only. Goldens before, at 25, 50, 75% and after; without it the list returned is the one given. TE-64's times on three stitched shorts.

**Acceptance.** The goldens seen by eye; `start-short.test.ts`; an old short exported: unchanged; **DECLARED CHANGE DC-54**; `gate: ok`.

---

## P410 — The sounds

**Effort: Medium.** **Depends on:** P409.

**Read first.** Plan §6.2 `cues`; `sound_cues.rs` by `CueRule`, `Candidate`, `thin`; `sound_api.rs` lines 80 to 100; which library sounds exist (`git grep -n "whoosh" -- crates web/src | head`).

**Do.** A soft whoosh at a B-roll's start, of the lowest rank; a join's with a wipe's rank; both thinned with the scene's own. The sound switch and the sound effects' switch silence them as the others. Without either, `sound_cues` is the scene's own. One export listened to by its measured levels (the voice never under them).

**Acceptance.** Rust tests of the cues; `sound-cues`' old tests; **DECLARED CHANGE DC-59**; `gate: ok`.

---

## P411 — CP 1; push 4. **Milestone M4**

**Effort: High.** **Depends on:** P410, P408.

**Read first.** Plan §18.2, §12's privacy row; Link's page builder (`C:/Users/Mayan/link-review/kit/cp/page.py`, `facts.json`).

**Do.** `C:/Users/Mayan/v6.8-review/cp/index.html`, outside the repo, from the product's own build: the facts first (TE-59, TE-60, TE-26, TE-62, TE-64, what fell back), then **at most 10 objective questions, the recommended answer first:** TE-63's four blind pairs; a yes or no for each doubtful B-roll at its second; too many or too few; do the suggestions make sense; TE-64's two strengths; the sounds; the privacy section's words, in full (Y-5, Z-1); TE-59's fallback if used; one clip twice in a short, or once (AA-3: a pair of the same short). The key sealed in `$KIT/cp-key.json`. The page opened once and its players checked. The `media-layers` project whole, once. The PR's body says "Checkpoint answer pending".

**Acceptance.** M4's lines in the entry; `cargo deny check`; push 4.

---

# Batch B5 — Right, fast, proven

## P412 — What the founder named

**Effort: by the answers.** **Depends on:** CP 1's answers, written into the plan (§18.2) and the entry first.

**Do.** Each change named, small, with its test, by the smallest code that does it. Y-2's answer too, if still open. **Two are named already (plan §18.1, 2026-12-21):** AA-1, the pause after a Pixabay refusal as long as its `Retry-After`, at most 60 s, 60 s without one (`server/src/broll.rs`, its test with a paused clock); AA-2, one added line in `server/tests/no_media_routes.rs` naming `/api/v1/broll/search`. The winning join strength stays, the other goes. `copy/broll.ts` read once as a whole, aloud: plain, short, no promise the product does not keep. A change that would open the renderer or add a screen: not here; named for later, with the reason **(U)**.

**Acceptance.** Each answer has its line "done", "kept" or "later"; the touched tests; `gate: ok`.

---

## P413 — Speed and memory

**Effort: Medium.** **Depends on:** P412.

**Do.** Plan §7's table, five runs an arm, taking turns, the middle one read, the machine otherwise idle (say so to the founder first, with the time it takes as measured on the first run). The arms: the base's code, this code with the flags off, this code with four B-rolls. TE-61, TE-14, G-13 in `bench/device-bench.ts`. Outside the second column: the 1080p copy when a clip is taken in, and that arm again.

**Stop and ask.** The flags-off column's times or memory fail after one honest look for the cause: **(S)**.

**Acceptance.** The table in the entry and `experiments.md`; `gate: ok`.

---

## P414 — The last failures

**Effort: Medium.** **Depends on:** P413.

**Do.** The rows of plan §15.5 that name P414, each made to happen once in the browser: a clip open in a second tab; a lost graphics device during a B-roll, then "Reload preview", for a clip and for a short; a full disk while a clip is taken in and while a stock clip is downloaded; the page closed in the middle of an import. Then §15.5's table read through: each row has its proof and where it is.

**Acceptance.** The table with its proofs in the entry; what was found fixed with its test; `gate: ok`.

---

## P415 — The audit before the merge

**Effort: High.** **Depends on:** P414.

**Do.** One fresh agent that has seen none of the build reads `git diff $BASE` against plan §15.2, §15.4 and §15.5, the two loops and `putPlan` first, and reports faults by severity with file and line. Each is checked in the code before it is believed. What is real is fixed, each with a test that fails without the fix; "small" ones may be left, listed. Then the `media-layers` project whole, once.

**Acceptance.** Every finding has its ending; none open above "small"; `gate: ok`.

---

## P416 — Flags off is today's product. **Milestone M5**

**Effort: High.** **Depends on:** P415, and no commit that changes code after it.

**Do.** Plan §15.1's six lines against `$KIT/base/`: the built files and sizes (`pnpm build`, `check-hosts`); the drawing lists; the two exports, frame by frame and sample by sample; the request's bytes; the databases' versions and the private folders; `layers-off.spec.ts`, its name added to `FLAG_SUITES`. Then, detached and one after another, once: the flags build's long specs, the look suite, the sound suite, the link suite. A failure is first run at `$BASE`; a known flake is re-run once and recorded.

**Stop and ask.** Any of the six lines is not equal: found and fixed here, and the line again; cannot be: **(S)**.

**Acceptance.** The six lines and the suites' counts in the entry; M5's lines; `gate: ok`.

---

## P417 — Copy-back, the sheets, push 5. **Milestone M6**

**Effort: Medium.** **Depends on:** P416. No code.

**Do.** Plan §20, each row; the notes Setup left are removed. `$KIT/close.md`: the Close step by step, the exact values the founder sets and where, what each live check does, the roll-back. The plan's exit checklist. `cargo deny check`; push 5; its CI run read when it ends; the PR's body in plain words, what a person gets, what is off, what is owed.

**Acceptance.** M6's lines in the entry.

---

# Close — The merge, the flags, the live checks, the tag

**Effort: Medium.** **Depends on:** B5; the founder at the keyboard.

1. Push 5's run is green. The founder marks the PR ready and merges. `main`'s run read; live with everything off: `/healthz` names the merge commit; the header checked; the built flags read.
2. The founder adds `layers` to `OFFCUT_FEATURES_ON` (it never goes on before the merge is live) and re-runs `deploy-web`. **Live check 1, in their own Chrome:** a clip added and named, placed by hand, exported; a new short with the AI's own pick; a join's zoom; an old short unchanged; "Regenerate plan", then a reload.
3. The founder puts `PIXABAY_API_KEY` on Render. Then `stock_broll` in the variable, and `deploy-web`. **Live check 2:** a search, a clip, an export; a suggestion clicked; the policy and the table in Settings read.
4. Anything wrong live: the flag off (plan §15.6), the finding recorded, the fix as its own prompt.
5. At the founder's word: the annotated tag `v6.8` on the merge commit, pushed. The closing entry: what shipped, the Close step by step, what is known, roll-back, "Not run" with reasons. `BP` §0's row "As built". The memory notes. The runner to `sh2clips/archive/CLAUDE-v6.8-batch-runner.md`.
