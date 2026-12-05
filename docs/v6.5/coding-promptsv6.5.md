# Offcut V6.5 "Framing" — coding-promptsv6.5.md (Prompts 272–289)

Source document: `docs/v6.5/v6.5implementation.md` (written **§n**; decisions **D-n**, D-612 to D-647; founder answers **F-n**, F-1 to F-22, and the audit's **AQ-1, AQ-2**; checkpoints **CP 1, CP 2**; declared changes **DC-25, DC-26, DC-27**, DC-8, DC-9, DC-17 revised). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (from Entry 190). **Tooscut** is `../old_project_study_editor/`, read under TS §53.4. Written 2026-12-03 after reading the code at `v6.5-build` = `a2ed54b`; audited the same day (`sh2clips/reports/v6.5-docs-audit.md`; resolutions in `docs/v6.5/audit-resolution.md`).

**How to use (D-613: two long sessions on `claude-fable-5-2`).** The founder types `Run S1`, later `Run S2` (plan §5.1), or `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the V6.5 runner, outside the repo, never staged) runs the session:
1. **Pre-flight, once per session:** read only the SAB and the session's prompt blocks; list every point where the founder could be needed (each "Stop and ask", the checkpoint, real calls and their cost, pushes, anything left to judgement); ask them **all at once** with AskUserQuestion (recommendation first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Tests:** per prompt, the new tests and those of each file touched (and the callers of anything moved); a failure not obviously the prompt's is first run at the previous commit. **Once at the session's end** (P280, P289): the runs those prompts name. **Test lean (the founder's F-22, 2026-12-03: "don't test anything unnecessarily").** Kept, because they are what proves nothing broke: the gate before every commit; per prompt, **once**, the new tests and the existing tests of the files changed (`cargo test -p <crate>`, Vitest of the touched folders, the linter); the browser runs that are the only proof of new browser code (P273's `landing-long.spec.ts`, P275's worker cases, P276's `frameClip` cases, P279's `vision-framing.spec.ts`); the speed gate's measurements (P272, P280: the founder's go/no-go, not tests); the one broad run at the session's end. **Not run:** Setup's local `cargo test --workspace` and `pnpm e2e` (the floor is Entry 189's counts and the CI run of Setup's push); P278's own Playwright cases apart from P279's run (they run once, there); any suite whose inputs did not change since it last passed; any run "to be sure"; a rebuild of `dist*` when the code under test is unchanged. A check that fails is fixed, never skipped; no test is weakened. Runs a prompt's acceptance names are never skipped. Never end a session red.
4. **Stops.** Every "Stop and ask" below is marked **(U)** or **(S)**. **(U), decided unattended:** the question is reversible, inside the plan, and touches no protected test, no golden, no dependency and no promise: take the stated default, mark the entry **"Decided unattended (reversible)"**, and list it in the session report. **(S), stops the chain:** commit what is proven at a clean point, stop, and put the question first in the session report. Always (S), whatever a prompt says: a protected proof or existing test changing beyond plan §2.8 (F-17's list and its mechanical class); a golden or snapshot that exists at the base changing; a new dependency, runtime or paid service beyond F-9; a change to what the product promises (privacy included); the speed gate failing (D-621, D-622); a test that cannot be made green inside the prompt.
5. **A session starts** only if the previous prompt has its commit and ticked acceptance. A prompt too large stops at a clean point, commits what is proven, and the rest becomes `P<nn>b` in the same session.
6. **Session report:** any (S) question first; a table of prompts (commit, tests, result); decisions taken (pre-answered and unattended); what is open; the checkpoint's page and its exact questions; what the founder must do before the next session.

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change (§2.8), the tests to run, and **the one thing most likely to break**. Then read the previous prompt's five lines in `$KIT/handoff.md`.

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
BASE=a2ed54b
TOOSCUT=../old_project_study_editor
KIT=/c/Users/Mayan/v6.5-review/kit          # durable: handoff.md, session-answers.md, drivers, logs
LAB=/c/Users/Mayan/Desktop/sh2clips/offcut-lab
git branch --show-current     # v6.5-build, always
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad (throwaway); **anything a later session needs goes in `$KIT`**. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r` (strip with `tr -d '\015'`); ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext` (it crashes ffmpeg on D1); never edit a script while it runs; before a Rust build check C: has at least 10 GB free (else clear `target/debug/incremental`, then `target/debug/deps`).

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; TS by its § heading then the range; code by `grep -n` for the symbol then a ranged read. Never read `technicalspec.md`, `product.md`, `buildplan.md`, the plan, the changelog or a source file over 400 lines whole.
2. **Read Tooscut as the prompt's Tooscut line says: those files, those functions, nothing else.** For each idea: adopted (how ours differs) or not adopted (why). **TS §53.4 binds:** learn the idea, write Offcut's version in Offcut's types with Offcut's tests; no copying or line-by-line translation; no path to the folder in any source file. `docs/v6.5/tooscut-study.md` (from P272) holds what earlier prompts read.
3. Search before creating (`git grep -n "<name>"`). Plan §6 lists every new name and its home.
4. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
5. **Precedence.** The founder's three requirements and F-1 to F-22, then a decision D-612 to D-647, bind, also where they refine TS, PS or BP (§21 lists each; TS §46 carries the note). Otherwise TS wins over the plan and PS over both. A disagreement these do not settle, or a missing signature: stop and ask ((U) if reversible and inside the plan, else (S)).
6. **TS §41 binds.** See "Stops" above.

**During implementation**

1. Only this prompt's scope. A new file under `crates/`, `server/`, `web/`, `scripts/`, `fixtures/`, `verify/` or `.github/` needs its TS §5 row in the same commit (`git grep` TS §5 first).
2. **Frozen (plan §2.8):** every existing golden and snapshot; V6.4's frozen list and proofs; `landing.spec.ts`; `tests/framing.rs`, `tests/placement.rs`; **everything under `server/`, `crates/offcut-plan/`, `crates/offcut-detect/`, `crates/offcut-dsp/`, `crates/offcut-entitlement/`** (the gate refuses any difference); `build:e2e:flags`' flag list. **New code never names `to_source` or `SourceMedia` outside the four readers of TS §44.3.**
3. **`vision` defaults off and has its own build** (D-624): `pnpm build:e2e:vision` into `web/dist-vision/`, the `media-vision` project. With the flag off nothing of vision loads or runs.
4. **New behaviour comes through new entries; old entries stay as they are** (D-633): `build_scene` is not changed, `crop_rect` is not changed, `video_of` is not changed.
5. **Declared changes are exactly §2.8's.** Write **DECLARED CHANGE** in the entry for each, and **DC-25 / DC-26 / DC-27 / DC-8 / DC-9** where they apply. An existing test changed under F-17 is quoted before and after.
6. No source file over 700 lines above its test module (D-619). Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. No new dependency beyond F-9. Run `cargo fmt` before every commit.
7. User-facing text only in `copy/`. A temporary file is `zz-…`/`zz_…` and is deleted (or kept in `$KIT`) before the gate.
8. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.deploy`, a token or a link; never `cat` either file; never source `.env.deploy`; never query the production database.
9. **Privacy (INV-28, D-631).** No frame, image or pixel in any request. The pass adds no request but same-origin GETs of the model and the runtime's files. No request body changes in V6.5.
10. **Real calls only where a prompt says** (P272, P280, P288), within F-7's $2, each listed in the entry with the ledger before and after. **The build never stops for DeepSeek (F-21):** at the cap, or when the credits run out (the provider refuses for balance), real calls end and the work goes on with the replay, the product's own no-AI path or the fake API; every replaced call is recorded as "real call owed" for a later real-API pass. Groq on its free tier: at most 3 long videos an hour and 3 hours of audio a day; a "busy" pause is continued and recorded, never a failure. The videos, transcripts and recordings live in `corpus/long/` and `$KIT`, and are never staged.
11. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`. Long runs detached, read from a log tail; no foreground command over 10 minutes. **Trim test output** to result lines. Append to the changelog with the Edit tool. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
12. **Builds for the media suites:** `pnpm build:e2e` (`dist/`), `pnpm build:e2e:flags` (`dist-flags/`), `pnpm build:e2e:vision` (`dist-vision/`); never `pnpm build`. A keyed build needs `VITE_ENTITLEMENT_TEST_PUBLIC_KEY` = the first token of `ci.yml`'s `E2E_TEST_PUBLIC_KEY` line; unset it afterwards (the gate checks).
13. **Branch.** Commit on `v6.5-build` only; push only where the prompt says, after `cargo deny check`; never push to `main`, force-push, merge, delete a branch or tag, or change Render, Vercel, GitHub variables, Groq or DeepSeek settings.

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then every test of the touched crates and folders; then `bash scripts/v65-gate.sh > $SCRATCH/gate.txt; echo $?` (read the exit code on its own line, never through a pipe or in a chain with `git commit`) prints `gate: ok`. Counts never fall below the previous entry's. Add an entry of **about 30 lines** to V6 CL in the same commit: what changed, differences from the plan, DECLARED CHANGE / DC lines, a Tooscut paragraph (where the prompt names Tooscut), every real call with its cost, every new golden and snapshot by name, counts (Rust, Vitest, `pnpm e2e`, media cases run), "Session: S<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Tick the prompt's row in plan §5. Commit with the trailer `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

---

# Who does what

| When | Founder | Agent |
|---|---|---|
| Done 2026-12-03 | F-1 to F-22; the audit's AQ-1 and AQ-2 | Recorded in plan §2.2 |
| Done 2026-12-03 | Gave two videos (F-8): a two-person interview and a speaker who moves. No screen recording without a face was given | Copied to `corpus/long/two-80lpa/` and `corpus/long/mov-RFxIm7fcB7c/` |
| `Run S1` | Answers the pre-flight round | Setup, P272 to P280, push 1, the session report |
| After S1 | **CP 1** (`C:/Users/Mayan/v6.5-review/cp1/index.html`, at most 12 questions) | — |
| `Run S2` | Answers the pre-flight round | CP 1's changes, P281 to P289, push 2, the session report |
| After S2 | **CP 2** (`…/cp2/index.html`); marks the PR ready and merges | — |
| Close | After `main` is green: adds `vision` to the GitHub variable `OFFCUT_FEATURES_ON`; says "tag" | The `main` run, live checks, the tag at the founder's word, the closing entry |
| Any push | One re-run if known issue 11 strikes (D-522) | Reads the CI |

---

# Prompts

## Setup prompt — The documents, the gate, the floor, `cargo deny`, the draft PR

**Effort: Medium.** **Depends on:** F-1 to F-22 (answered 2026-12-03). The first prompt of S1.

**Objective.** `v6.5-build` holds the V6.5 documents; the gate is one script and proves that the server and the Director cannot change; the floor is read; the kit exists; a draft PR lets CI run.

**Read first.** Plan §1A, §2.1, §2.2, §2.3, §2.8; `docs/v6.5/audit-resolution.md`; V6 CL Entry 189; `scripts/v64-gate.sh` (whole: 169 lines).

**Do.**

1. Check `git branch --show-current` is `v6.5-build` at `a2ed54b` with only `docs/v6.5/` untracked; `origin/main` is `6ff46d5`.
2. `mkdir -p $KIT`; create `$KIT/handoff.md` and `$KIT/session-answers.md` (the pre-flight's answers go in first).
3. **Spec notes:** TS §46 gets, under its heading, "Where `docs/v6.5/v6.5implementation.md` refines this section, the plan binds until P289 copies it back"; BP §8A.5 gets one line under its heading pointing to plan §1 and D-620 (its speed lines and its speaker work are superseded; nothing is deleted yet).
4. `.gitignore` gains `web/dist-vision/` (DECLARED CHANGE); `git check-ignore -q web/dist-vision/x` succeeds; `git check-ignore -q corpus/long/probe` still succeeds.
5. `scripts/v65-gate.sh` from `v64-gate.sh` (D-617): `BASE=a2ed54b`; branch `v6.5-build`; the FROZEN list of plan §2.8; **check 5d:** `git diff --name-only "$BASE" -- server crates/offcut-plan crates/offcut-detect crates/offcut-dsp crates/offcut-entitlement` (staged, unstaged and untracked) must be empty, and `crates/offcut-api-types` may differ only in `src/lib.rs`' test module (plan §2.8 row 4); **check 5e:** no tracked or untracked `.onnx` outside `web/public/models/face-v1/`; the ADDITIVE and ALLOW lists emptied of V6.4's entries (the DC-24 block removed with them) and seeded with plan §2.8's declared changes; **check 5c:** `crates/offcut-scene/tests/catalog_complete.rs` is frozen until a P282 commit exists or while `V65_PROMPT=282` (F-17 row 5: one arm of `points()`), as V6.4's check 5c guarded DC-24; the `corpus/long/` checks kept; `web/dist-vision` in the "nothing private staged" check. Its TS §5 row. Run it: `gate: ok`.
6. The floor (F-22): the Vitest count, run once locally. `cargo test --workspace` and `pnpm e2e` are not run here: their floor is the counts Entry 189 (or the last entry that states them) records and the CI run of this prompt's push, read when it finishes (about 40 minutes later, at the next prompt boundary).
7. `cargo deny check` (if the tool is missing: the pre-flight's answer decides whether to `cargo install cargo-deny --locked` at the version `ci.yml` pins). Record the result.
8. Check that `sh2clips/CLAUDE.md` is the V6.5 runner (it names `v6.5-build`, `v65-gate.sh`, S1 and S2, `$KIT`), that V6.4's runner is at `sh2clips/archive/CLAUDE-v6.4-batch-runner.md`, and that `git status` shows neither.
9. V6 CL **Entry 190:** V6.5 opened; the base; the founder's three requirements; F-1 to F-22 as answered; scope A and what moved out (§1.2); the audit and its resolution; DC-25 to DC-27 named; `.gitignore`; the gate and its two new checks; the floor; `cargo deny`.
10. Commit `V6.5 setup: the V6.5 documents, the gate, the floor`; `cargo deny check` clean, then push `origin v6.5-build`; `gh pr create --draft --base main --title "V6.5: Framing"` with plan §5's table as the body, ending with the attribution line. This push's CI run is the floor's; it is read at P280.

**Stop and ask.** The floor is red or below Entry 189's counts: **(S)**. `cargo deny check` reports an advisory on the base: **(U)** if a patch-level bump of that one crate clears it and every test stays green (do it as its own commit `V6.5 setup b: <crate> <version>`); otherwise **(S)**.

**Acceptance.**

- [ ] `git show --stat HEAD` lists `docs/`, `.gitignore` and `scripts/v65-gate.sh` only.
- [ ] `gate: ok`; the two new checks proven once each by a scratch change that makes them fail (then undone); floor counts and `cargo deny` recorded.
- [ ] Draft PR open; `$KIT` exists; the runner is outside the repo.

---

## Prompt 272 — Read before building; the feasibility gate (TE-23, TE-37); the study

**Effort: High.** **Depends on:** Setup; the founder's two videos (F-8).

**Objective.** Before any product code: the readings the plan marks "(P272 confirms)" are made; a face detector is chosen with its licence; and it is **measured on D1 whether the pass hides inside the product's waits** (plan §7). **No product file changes in this prompt.**

**Read first.** Plan §7, §8, D-620 to D-631, D-638, D-643, §16; TS §46.1-§46.2 (as background; the plan binds). Code, ranged: `web/src/usecases/pipeline-steps.ts` `processPrepared`; `prepare-short.ts` `regionsOf`, `fromParts`; `prepare-shorts.ts` (whole, 176); `run-source-pipeline.ts` (whole, 385); `workers/pool.ts` (the rows, `whenFree`); `workers/rpc-worker.ts` (one job at a time, "Busy"); `workers/media.worker.ts` (its handlers and how a file's samples are read); `workers/asr/whisper-runtime.ts` (the runtime's configuration); `workers/render/frame-decoder.ts` (the decoder's configuration); `web/vite.config.ts` (the `/ort/` copy); the eslint rule `ASR_RUNTIME_PACKAGES`; `models/download.ts` (the digest); `persistence/opfs.ts` (`paths`, and every caller that removes a clip's folder); `crates/offcut-render/src/composite.rs` (whole, 325); `crates/offcut-scene/src/display_list.rs` (`DrawCmd`); `git grep -n "DrawCmd::\|VideoSlot::" -- crates`; the scene cache's key; `web/playwright.config.ts`; `.github/workflows/ci.yml` (the flags of CI's flags build); `$HOME/v6.4-review/qt1-kit/zz-qt1.spec.ts` (its header and replay mode). **Tooscut:** `render-engine/src/video-frame-loader.ts` `getImageBitmap`, `getImageBitmaps`, `getVideoFrame`, `getRgbaData`; `render-engine/tests/video-frame-loader.test.ts` "performance" cases.

**Do.**

1. **Readings.** Write each as "As read (P272)" under its decision in the plan: whether a direct import of `onnxruntime-web` can use the copied `ort-wasm-simd-threaded.asyncify` files (D-627); how a file's sync samples and their byte offsets can be had in a worker (§8); **whether a `getFile()` read of a part file succeeds while another worker holds a synchronous access handle on it** (D-628; a `zz-` check in Chrome, since the render session holds such handles: `openPartFile`); every path that removes a clip's folder (D-643); what the scene cache's key holds (D-640); a confirmation of the audit's reading that a `DrawCmd::Backdrop` variant changes no existing snapshot and breaks only `catalog_complete.rs`' `points()` (D-638, F-17 row 5); **every existing test V6.5 would touch beyond plan §2.8's table** (into `$KIT/handoff.md` under "F-17 found"; each marked mechanical or not, with the prompt that meets it).
2. `docs/v6.5/tooscut-study.md` (prose, no code): what Tooscut does to take single frames, adopted or not, and why.
3. **The founder's two videos:** `ffprobe` each; make their `master.json` through the local real stack, signed in as V6.4's local Creator test user (two long transcriptions on Groq's free tier); add their rows to `corpus/long/INDEX.md`. Copy V6.4's `qt1-kit` into `$KIT` (never into the repo).
4. **Candidates.** Download YuNet (OpenCV Zoo) and one BlazeFace-class ONNX export into `$KIT/models/`; record each URL, SHA-256, size, and the licence text read from its repository and model card.
5. **TE-23.** Draw 10 frames from each of the 14 videos at fixed times into `$KIT/te23/`; read them (contact sheets of 12) and label each: large face, small face in a window, two or more faces, no face. In a temporary `zz-` page and worker on a keyed test build (outside every product path), run each candidate at 320 and 640 px on the long side (and 640 tiled 2 × 2 if the window faces need it): recall, false finds, eye and mouth points, milliseconds per frame (1 thread, and the isolated thread count), **the runtime's start: the 27 MB file's first fetch, and its compile on a warm cache (paid on every page load)**, the worker's memory. Also on `fixtures`' reference clip.
6. **Recordings for the replay.** One run of each gate source (`us-f1NNmiz547U`, `hk-QcuoOgv2LI0`, `us-v-U35n9L3h4`) on `dist-flags` with `/transcribe` replayed from `master.json` and real `/shorts` and `/plan`: record every request body, answer and latency into `$KIT/replay/<id>/`. Extend the driver to hold each replayed answer for its recorded latency.
7. **TE-37.** With the replay, on `dist-flags`: three runs per source without load (M1 the first short ready, M1b `preparing_shorts` reached, M2 `shorts_ready`, and the noise). Then three with the scratch worker doing the pass's work at the product's moments (plan §7): it warms at Start, and for each short entering `preparing` it reads that short's own part files from OPFS with `getFile()`, the keyframes' bytes first, then decodes and detects; with the keyframe sampler, then with refinement. Record M1, M1b, M2, each stage's time, the pass's time per short against that short's `/plan` wait, and the share of shorts whose path would be in time (M6). Decide the worker (D-628): repeat one source with the pass run as media-worker jobs, and record any "Busy".
8. **Decide.** Fill `docs/v6.5/experiments.md` TE-23 and TE-37 with the numbers and "Pass" or "Fail"; write "As measured (P272)" under D-625, D-628, D-630 (the detector, the input size, the worker, `KEY_STEP_MS`, whether refinement fits, `VISION_BUDGET_MS`); `docs/v6.5/face-model.md` (the chosen file, origin, SHA-256, licence).
9. Delete every `zz-` file; the kit keeps the harness. Its entry.

**Stop and ask.**
- **The gate fails (plan §7's stop line): (S), in a fixed form.** Commit the measurements (`V6.5 P272: the feasibility gate (failed)`); **run P273**; then stop the session. The report's first item gives the founder the measured options: (a) text off the face only, from keyframes, if that alone measured inside the line; (b) framing only as a background upgrade after the list, if that measured inside the line; (c) leave V6.5 with the button only. No vision code before the answer.
- No screen recording without a face is in `corpus/long/` (the founder gave `two-80lpa`, a two-person interview, and `mov-RFxIm7fcB7c`): **(U)**: go on; Fit with no face rests on the derived fixture `vision/screen_only.mp4` and on face-less stretches inside the 14 (for example `us-CZ5WyfbXtH4`'s screen section); say so on CP 2. `two-80lpa` is the real material for "more than one person shows the whole frame".
- A candidate's licence is unclear or not permissive: **(U)**: drop that candidate. Both: **(S)**.
- Neither candidate reaches the recall line only on the small window faces: **(U)**: record it; those shots fall to Fit by D-636 (the whole frame); TE-23 passes if every other group does.
- Groq answers "busy": continue; record the pause.
- A reading contradicts the plan (for example a clip's folder is not removed on one path): **(U)** if a smaller, reversible design inside the plan exists (write it as "As read"); otherwise **(S)**.

**Acceptance.**

- [ ] TE-23 and TE-37 recorded with numbers, the noise stated, pass or fail stated.
- [ ] Every "(P272 confirms)" in the plan has its "As read (P272)" note; "F-17 found" is in the handoff.
- [ ] `git show --stat HEAD` lists `docs/` only; no `zz` file; `gate: ok`.
- [ ] Commit `V6.5 P272: the feasibility gate (TE-23, TE-37)`.

---

## Prompt 273 — The header button "Long → Shorts"

**Effort: Medium.** **Depends on:** Setup. Independent of vision: it runs whether P272 passed or failed.

**Objective.** With `long_video` on, the landing's top bar has an animated link to `/app/long` that costs nothing at load and fits a phone; with it off, the page is exactly today's.

**Read first.** Plan D-645, D-646, §13; `web/src/ui/landing/TopBar.tsx` (whole); `web/src/ui/pages/LandingPage.tsx` (where `TopBar` is used); `web/src/ui/styles/landing.module.css` (the top bar block and its `@media (max-width: 719px)` rules, the tokens at the top); `web/src/ui/landing/parts.tsx` (`CtaLink`); `web/src/copy/landing.ts` (`nav`, `cta`, `soon`); `web/src/routes.tsx` (`ROUTES.long`); `web/tests-e2e/landing.spec.ts` cases L-1, L-2, L-3, L-5, L-10, L-11 and the two V6.2 top-bar cases; `web/playwright.config.ts`.

**Do.**

1. **Before any change:** `pnpm build:e2e:flags`; on `dist-flags`, the landing's LCP time over 5 loads (a `PerformanceObserver` in a `zz-` script) and its layout-shift total over the first 3 s; keep the medians in `$KIT/p273-before.txt`.
2. `copy/landing.ts`: `nav.long` = "Long → Shorts", `nav.longHint` = "Make shorts from a long video"; remove the item "One long video, many shorts" from `soon.later.items` (F-20), and the constants `SHORTS_FROM_LONG_MIN` and `SHORTS_FROM_LONG_MAX` if nothing else reads them (`git grep` first; `check-external-facts.mjs` too).
3. `TopBar` gains `longPath?: string`; `LandingPage` passes `ROUTES.long` only when `FEATURES.long_video`. With it: a `Link` (`data-testid="landing-long"`, `title` = the hint) between the section links and the account link, holding a spark icon (inline SVG, `aria-hidden`) and the label in a `span`.
4. CSS (`landing.module.css`): the pill, 36 px high, its final size from the first paint; the sweep as a conic gradient (`--brand` to the caption yellow) on a pseudo-element behind the pill's dark inside, turned by `transform: rotate` alone, 4 s a turn, `will-change: transform`; hover moves the arrow 2 px; `@media (prefers-reduced-motion: reduce)`: `animation: none`. Below 720 px: the label visually hidden (still the accessible name), the pill 36 × 36, `.topBarInner`'s gap 8 px.
5. `web/tests-e2e/landing-long.spec.ts`, added to `FLAG_SUITES` in `playwright.config.ts` (DECLARED CHANGE; no project matches it otherwise), **every case tagged `@no-gpu`** so CI's `e2e:media:flags --grep @no-gpu` runs it on its flags build (a production build with `long_video`: `ci.yml`), using no development hook: the link is in the banner with its name and `href="/app/long"`; at 1920, 1280, 390 and 360 px the page does not scroll sideways and no two children of the bar overlap (bounding boxes); at 390 the pill is 36 × 36 (± 1) and its accessible name is the label; with reduced motion `document.getAnimations().length` is 0 after 1 s; without it the pill's animation runs and animates `transform` only; the bar's height is 64 px with and without the button (no shift); a signed-out click lands on `/app/long`; axe finds no serious or critical violation; on the flags-off build, reached by its own URL as `flags-identity.spec.ts` reaches both builds, the test id is absent.
6. **After:** build again; LCP and layout shift as in step 1.

**Stop and ask.**
- A case of `landing.spec.ts` (or `screens.spec.ts`) would have to change: **(S)**.
- At 360 px the bar cannot hold the pill without overlap: **(U)**: hide the pill below 375 px, record it, and show it on CP 1.
- LCP's median grows by more than 5% and more than 50 ms, or the layout shift grows: **(U)**: remove `will-change` and the pseudo-element's blur if any, measure again; still over: **(S)**.

**Acceptance.**

- [ ] `landing-long.spec.ts` green on `dist-flags`; `pnpm e2e` green with `landing.spec.ts` unchanged (`git diff --stat $BASE -- web/tests-e2e/landing.spec.ts` empty).
- [ ] LCP and layout shift before and after in the entry; within the line.
- [ ] Vitest of `copy/` and `ui/landing/` green. Commit `V6.5 P273: the header's Long → Shorts button`.

---

## Prompt 274 — The types and the pure core: `FramePath`, `offcut-vision`, the fixtures

**Effort: High.** **Depends on:** P272 passed.

**Objective.** The path's type cannot hold a wrong value; shots and tracking are pure Rust with table tests; the derived fixtures exist; the workers can call the core.

**Read first.** Plan §6, §9, D-632, D-634, D-635, §16.2; TS §46.3, §46.4; `crates/offcut-types/src/lib.rs` (the `declared` list and the count tests: `grep -n "visit::<\|== [0-9]"`), `units.rs` (`TimeMs`), `media.rs` (`ClipInfo`); `scripts/check-file-tree.mjs` (`ALLOWED_CRATE_DEPS`); TS §7; `crates/offcut-wasm-core/src/lib.rs` (how an entry is exported); `scripts/gen-types.sh`; `fixtures/gen_fixtures.sh` (steps 2 and 6), `fixtures/manifest-v64.json`. No Tooscut.

**Do.**

1. `offcut-types`: `vision.rs` and `frame_path.rs` exactly as plan §6 (the limits in `vision.rs`); `from_stored` refuses unsorted keys, more than `MAX_FRAME_KEYS`, any `cx`, rectangle or zone value outside 0-1 or not finite, a Split rectangle with no area; `cx_at` eases between two keys of one shot and holds up to a key whose `cut` is set; `tests/frame_path.rs`. The `visit` lines; **an existing count literal that grows is F-17's mechanical class: quote it before and after.**
2. `crates/offcut-vision` (depends on `offcut-types` only): `shots.rs` (`shots_of`: D-634), `tracking.rs` (`build_path`: D-635; until P281 a shot with exactly one sure face is Single, every other shot is Centre, `cx` 0.5); the one-euro filter and the ease reuse `offcut-scene`'s `easing` only if the dependency graph allows it, else their own small functions here. `ALLOWED_CRATE_DEPS` and TS §7: `offcut-vision` → `offcut-types`; `offcut-wasm-core` → `offcut-vision` (DECLARED CHANGE).
3. `tests/shots.rs`, `tests/tracking.rs`: plan §9's tables that do not need P281 (still, walking, cut, lost, join, 601 keys, determinism, portrait).
4. `offcut-wasm-core/src/vision_api.rs`: `build_frame_path(samples, joins, clip) → keys`; `pnpm gen:types`; `check-gen-clean` passes.
5. `fixtures/manifest-v65.json` and the seven recipes of plan §16.2 in `gen_fixtures.sh` (additive; no `drawtext`); `pnpm fixtures` makes them; each probed as the manifest says.
6. TS §5 rows. Its entry.

**Stop and ask.**
- A test that would change is not a count or name-list literal: **(S)**.
- The one-euro constants or `SHOT_DIFF` cannot be fixed without real samples: **(U)**: the values of TS §46.4 and a first `SHOT_DIFF` from the fixtures, marked assumption (TE-39 fixes them in P280).
- A recipe cannot be made without `drawtext`: **(U)**: a simpler picture that still proves the row's point; say so in the manifest.

**Acceptance.**

- [ ] `cargo test -p offcut-types -p offcut-vision -p offcut-wasm-core` green; the workspace builds; `check-file-tree` passes.
- [ ] `pnpm gen:types` leaves the tree clean after the commit; `pnpm fixtures` green; the seven fixtures listed with their sizes.
- [ ] Commit `V6.5 P274: FramePath and offcut-vision (shots, tracking)`.

---

## Prompt 275 — The `vision` flag and build; the model in the build; the runtime and the worker

**Effort: High.** **Depends on:** P274; P272's measured choices.

**Objective.** On the vision build a worker holds a checked face model and answers a detection, off the main thread; on every other build nothing of it exists.

**Read first.** Plan D-624 to D-629, DC-25 to DC-27, §2.3; P272's "As measured" notes; `web/src/config/features.ts` and its test; root `package.json` (`build:e2e:flags`, `e2e:media:flags`); `web/playwright.config.ts` (the `media-flags` project, `FLAGS_BUILT`, the servers); `workers/pool.ts`, `rpc-worker.ts` (`serveWorker`), `protocol.ts` (`WorkerKind`, an API type); the eslint configuration (`ASR_RUNTIME_PACKAGES`, the workers' boundaries); `workers/asr/whisper-runtime.ts` (`configure`, `ORT_BUILD`); `scripts/check-file-tree.mjs` (what it says of a file under `web/public/`). No Tooscut.

**Do.**

1. `features.ts`: `vision` (default false; its comment). **`features.test.ts`' all-flags literals gain `vision: false` (F-17 row 1; quote before and after).**
2. Root `package.json`: `build:e2e:vision` (the flags build's list plus `vision`, `--outDir dist-vision`) and `e2e:media:vision`; `playwright.config.ts`: the `media-vision` project (`vision-*.spec.ts`, port 4175, set up as `media-flags` is, its server started only where `dist-vision/index.html` exists). **`build:e2e:flags` is not touched. No vision spec is tagged `@no-gpu`** (CI's flags build has no development hooks).
3. The model: the file P272 chose into `web/public/models/face-v1/` with `LICENSE.txt`; `web/src/config/models/face.json`; `workers/vision/face-model.ts` (a same-origin fetch, Web Crypto's SHA-256 against the manifest, refused on any difference: INV-20); its test (one changed byte is refused). TS §5 rows for both files; if `check-file-tree.mjs` refuses the extension, the smallest allowance for that one folder (DECLARED CHANGE). `vercel.json` is not touched.
4. `web/package.json`: `onnxruntime-web` at the lockfile's version (DC-27); the eslint rule allows `workers/vision/vision-runtime.ts` and no other new file. `vision-runtime.ts`: one session, CPU only, pointed at the copied `/ort/<version>/ort-wasm-simd-threaded.asyncify` files, the proxy off, threads as P272 measured.
5. The worker per D-628 as measured: **(a)** `workers/vision.worker.ts` and the pool's fifth row, made only when `FEATURES.vision` and ended after 60 s idle (DC-25; a test that pins the worker list is F-17's mechanical class, quoted); or **(b)** new handlers of the media worker. Its first members: `warm()` (the model fetched and checked, the session made; it reports whether anything had to be fetched) and a development-only `detect(picture)` for the spec.
6. `web/tests-e2e/vision-framing.spec.ts`, begun (through a development hook): `warm()` succeeds and a detection on a frame of `vision/face_static.mp4` finds one face with eye and mouth points; on a frame of `vision/screen_only.mp4`, none; with the model's bytes changed by the hook, `warm()` reports failure and nothing is detected.
7. Vitest: `face-model.test.ts`; a test that with `FEATURES.vision` false the pool makes no vision worker and nothing fetches the model or the runtime.
8. DC-25 (if taken), DC-26 and DC-27 as rows in TS §41.2; INV-12's text (DC-26). Its entry.

**Stop and ask.**
- `pnpm-lock.yaml` would change beyond the importer's line for `onnxruntime-web` (a new version or a new package): **(S)**.
- The page's CSP or headers would have to change for the runtime to load: **(S)**.
- The direct import cannot use the copied `asyncify` files: **(U)**: copy the build it needs in `vite.config.ts`' existing copy step (DECLARED CHANGE), the same version, and record the added bytes.
- D-628 was measured as (b) but "Busy" appears in the spec: **(U)**: take (a) (DC-25, approved by F-18), record it.

**Acceptance.**

- [ ] `pnpm build:e2e:vision` builds; `pnpm e2e:media:vision --grep "warm|finds|changed"` green on D1.
- [ ] Vitest of `config/` and `workers/` green; `pnpm lint` green, and a scratch import of `onnxruntime-web` in another file is refused (quoted, then removed).
- [ ] On `dist/` (the default build), the network log of `/app` holds no request under `/models/face-v1/` or `/ort/` at load (quoted).
- [ ] Commit `V6.5 P275: the vision flag, the face model, the runtime and the worker`.

---

## Prompt 276 — The sampler: a clip's files to face samples and a path

**Effort: High.** **Depends on:** P275.

**Objective.** `frameClip` turns a clip's files into face samples and a `FramePath` inside its budget, holding no file that another worker needs.

**Read first.** Plan D-630, §8, §6 (`VisionWorkerApi`); P272's "As measured" notes (the input size, `KEY_STEP_MS`, `VISION_BUDGET_MS`, whether refinement fits) and its reading of how a file's sync samples are had; `workers/render/frame-decoder.ts` (the decoder's configuration); `workers/media.worker.ts` `partAudio` (how it opens a part file: `getFile()`); `workers/media/import.ts` `openPartFile` (the exclusive handle the render worker takes); `usecases/prepare-short.ts` `regionsOf`. **Tooscut:** `render-engine/src/video-frame-loader.ts` `getImageBitmaps` (batches; what is released after each).

**Do.**

1. `workers/vision/sample-frames.ts`: per file, the sync samples inside the clip's regions, at most one per `KEY_STEP_MS`. **Files are opened with `getFile()` only, never an access handle, and the bytes of every keyframe to be decoded are read first, before anything else** (so the render session's exclusive handles never meet the pass). Then one `VideoDecoder`, configured as the render worker's is (H.264 with its `avcC`; another codec or a rotation gives the outcome `none`); each keyframe decoded alone, drawn to an `OffscreenCanvas` at the analysis size, read back, the `VideoFrame` closed at once; the detector; `still` and `edges` on the same small picture. Then, inside `budgetMs`, the refinement of D-630 (its stretches read with `getFile()` as they are needed; a read that fails ends the refinement, never the pass).
2. Times are the clip's recording time through the regions. `frameClip` ends with `build_frame_path` from the core and returns the keys, the outcome (`ok`, `partial` when the budget ended the refinement, `none`), the time and the sample count (plan §6).
3. The development hook frames a given file or a short's parts and returns that answer: the specs' way in.
4. `sample-frames.test.ts` (fake decoders and files): which samples are chosen; the budget stops the refinement and the answer is `partial`; times through two regions of one file and through two files; a decoder that fails gives `none`; every frame is closed.
5. `vision-framing.spec.ts` gains: `frameClip` on `vision/face_static.mp4` gives one key and the outcome `ok`; on `vision/face_cut.mp4`, two keys, the second with `cut`; while a second worker holds an access handle on the same file, `frameClip` still succeeds; a second `frameClip` while one runs is queued or refused cleanly.
6. TS §5 rows. Its entry.

**Stop and ask.**
- A `getFile()` read fails while another worker holds the file's access handle (P272's reading was wrong): **(U)**: the media worker reads the keyframes' bytes in one short job and hands them over; record it under D-628.
- The keyframe pass alone takes longer than `VISION_BUDGET_MS` on the gate's sources: **(U)**: raise `KEY_STEP_MS` to 2,000 and record; still over: **(S)** (the gate's premise failed).

**Acceptance.**

- [ ] Vitest of `workers/` green; `pnpm e2e:media:vision --grep "frameClip"` green on D1; the pass's time on each fixture in the entry.
- [ ] Commit `V6.5 P276: the sampler (frameClip)`.

---

## Prompt 277 — The framed scene: `build_scene_framed`

**Effort: High.** **Depends on:** P274.

**Objective.** A scene built with a path moves only `Video.src`; a scene built without one is byte for byte today's (DC-9).

**Read first.** Plan D-632, D-633, D-640, §10; TS §46.5; `crates/offcut-scene/src/lib.rs` (`build_scene`, `video_track`: ranged), `video.rs` (whole, 379), `framing.rs` (whole), `camera.rs`; `tests/display_list_snapshots.rs` (how its cases are listed), `tests/framing.rs`, `tests/scene_cache.rs`; the render WASM's `set_scene` binding; `web/src/workers/render.worker.ts` `setScene`; `workers/render/preview-job.ts` and `export-job.ts` (where each builds the scene). **Tooscut:** `compositor/src/compositor.rs` `render_media_layer` and its crop uniform.

**Do.**

1. `framing.rs`: a new function for the crop at a recording time from a path, the clip and the person's offset (the offset shifts the centre by the share of the free width it names, then clamps). **`crop_rect` and its tests are not touched.**
2. `video::Track`: an optional path beside the fixed crop; `src_at(t)` reads the crop through the time map's recording time when a path is present, then applies the drift and the punches as today.
3. `build_scene_framed(input, frame)`; `build_scene(input)` becomes a call to it with `FramePath::none()`. `SceneInput` unchanged.
4. The render WASM: `set_scene` takes an optional list of keys (absent or invalid: none, through `from_stored`); `protocol.ts` `setScene`'s `frame?`; the render worker gives the same keys to the preview's and the export's scene. The scene cache's key gains the path's hash only when it is not none.
5. `crates/offcut-scene/tests/framed.rs`: for every case of `display_list_snapshots.rs`, `build_scene_framed(none)` equals `build_scene`; a path changes no command but `Video.src`; a still path gives one `src`; a moving one eases; a `cut` key jumps between two frames; with a cut time map (a removed pause) the crop follows recording time; the offset shifts and clamps; a portrait clip ignores `cx`.
6. TS §5 row. Its entry.

**Stop and ask.**
- Any existing snapshot or golden differs: **(S)**.
- An existing test must be edited to compile (a `SceneInput` literal, an exhaustive match): **(S)** unless it is in P272's "F-17 found" list as mechanical and approved in the pre-flight.

**Acceptance.**

- [ ] `cargo test -p offcut-scene -p offcut-render -p offcut-wasm-render` green; `git status --short crates fixtures` shows no modified snapshot or golden.
- [ ] Vitest of `workers/render*` green.
- [ ] Commit `V6.5 P277: the framed scene (DC-9)`.

---

## Prompt 278 — The pass in the pipelines: `frame-clip.ts`, storage, late paths

**Effort: High.** **Depends on:** P276, P277.

**Objective.** Every clip the pipeline prepares gets its path while it waits for its plan, and no job waits for one.

**Read first.** Plan D-641, D-643, D-644 (the queue's part), §11; `web/src/usecases/pipeline-steps.ts` `processPrepared` (ranged: from its start to `setScene`), `choose-plan.ts` (its signature and options), `prepare-short.ts` (`regionsOf`, `fromParts`, `PreparedOptions`), `run-pipeline.ts` (where it calls `processPrepared`), `run-source-pipeline.ts` (`runSourcePipeline`'s start), `open-short.ts` (whole), `start-export.ts` (where the export's scene is set), `cancel-job.ts`, `persistence/opfs.ts` (`paths`); the tests of each (their fakes). No Tooscut.

**Do.**

1. `persistence/frame-store.ts`: `clips/<clipId>/frame.json` (`{ v: 1, keys, outcome, found }`), written to a temporary name then moved; a read that fails or does not parse is `undefined`. Its test.
2. `usecases/frame-clip.ts`: `startFraming(clipId, media, signal)` (plan §6): the files and regions (a short's parts through `regionsOf`; a clip's one source file), `frameClip` with `VISION_BUDGET_MS`, the abort, the store. **`cancel-job.ts`' `WORKERS` map gains the vision worker in the pipeline's scope** (DECLARED CHANGE; only where the worker exists), so a cancel stops the pass too. With `FEATURES.vision` false it returns a `Framing` that is already done with `undefined` and touches nothing.
3. `processPrepared`: call `startFraming` first; at the plan's validation read `ready()`; give `setScene` the keys if they are there. Afterwards `whenDone` stores a late path and, per D-641, applies it at once only when the clip is on screen, not exporting, and unedited; a background short's late path marks its poster stale (a field of the short's row that P286 reads; added as an optional member, no structure version).
4. `open-short.ts` and the clip's restore read `frame.json` and give it to `setScene`; the export uses the same keys.
5. Warm the worker when a long job starts and when a clip is accepted (one call each), per P272's measured moment.
6. A development hook `visionOff()` (a `sessionStorage` key read where `startFraming` and the `frame.json` reads are, development builds only), as DC-24's `directorOff()`.
7. Tests: `frame-clip.test.ts` (in time; late; cancelled; the worker failing; the flag off: in every case the job's outcome and its other records equal the run without vision); the existing tests of `pipeline-steps`, `prepare-short`, `prepare-shorts`, `run-pipeline`, `run-source-pipeline`, `open-short`, `start-export` **unchanged and green**.
8. `vision-framing.spec.ts` gains: a clip on `/app` gets `frame.json` and its preview's `Video.src` is centred on the face (the hook reads it); a reload keeps it; Start over removes it.
9. Its entry.

**Stop and ask.**
- An existing use-case test must change with the flag off: **(S)**.
- `pipeline-steps.ts` would pass 700 lines: **(U)**: the new code lives in `frame-clip.ts`; `pipeline-steps.ts` keeps the call and the race only.

**Acceptance.**

- [ ] Vitest of `usecases/` and `persistence/` green, counts up by the new tests only.
- [ ] The three new cases (`frame.json`, the reload, Start over) are written here and run once, with P279's run (F-22).
- [ ] Commit `V6.5 P278: the pass beside the plan (frame-clip)`.

---

## Prompt 279 — `vision-framing.spec.ts` on the vision build

**Effort: High.** **Depends on:** P278.

**Objective.** The framing is proven in the browser the product runs in, on derived fixtures, and vision off is proven to be V6.4.

**Read first.** Plan §9 (TE-39's lines), §14, D-624; `web/tests-e2e/flags-identity.spec.ts` (how it compares records and exports: its helpers), `helpers/fixtures.ts`, `helpers/ssim.ts`, `helpers/long-windows.ts`, `long-to-shorts.spec.ts` (how the fake API drives a long job). **Tooscut:** `render-engine/tests/transition-videos.test.ts` (the fixture approach).

**Do.** `web/tests-e2e/helpers/vision.ts` and the rest of `vision-framing.spec.ts`:

1. `face_static.mp4`: one key; the crop is the same for every frame read (5 times across the clip); it is centred on the face within 10% of the crop's width.
2. `face_moving.mp4`: at 8 times across the move the crop's centre is within 15% of the crop's width of the recipe's known centre; between two neighbouring reads it never moves against the face's direction.
3. `face_cut.mp4`: the crop one frame before the cut and one frame after differ by the jump; no frame between holds a middle value.
4. `two_faces.mp4`, `screen_only.mp4`, `footage.mp4`: until P287, the crop is the centre crop (`cx` 0.5), not either face.
5. **Export equals preview:** for `face_moving.mp4`, three exported frames match the preview's frames at the same program times (SSIM at least 0.95 on the crop).
6. **Identity:** one clip (`speech_60s_landscape.mp4`) through `dist-flags` and through `dist-vision` with `visionOff()`: the same stored transcript, edit state and render-cache key, and the same export by `flags-identity.spec.ts`' measure.
7. Dragging the crop shifts a Single path and clamps; the next frame read shows it.
8. A cancel during the pass leaves no `frame.json` and no worker job; a failed model check gives today's crop and a ready clip.
9. **The long path:** `long_12min.mp4` with the fake API on the vision build: every short reaches ready; each has `frame.json` or the outcome `none`; the queue's order and the list's contents equal the flags build's run.

**Stop and ask.**
- Case 2 or 3 fails by the tracking's constants: **(U)**: tune `DEAD_ZONE`, the filter and `MIN_PAN` inside TS §46.4's meaning, at most 3 rounds, each recorded; still failing: **(S)**.
- Case 6 fails: **(S)** (vision off is not V6.4).

**Acceptance.**

- [ ] `pnpm build:e2e && pnpm build:e2e:flags && pnpm build:e2e:vision`, then `pnpm e2e:media:vision` green on D1 (cases counted in the entry).
- [ ] `pnpm e2e:media:flags --grep "flags-identity"` green, the spec unchanged.
- [ ] Commit `V6.5 P279: vision-framing.spec.ts`. Its entry.

---

## Prompt 280 — TE-38: the gate on the product; TE-39; checkpoint 1; push 1

**Effort: High.** **Depends on:** P279; real calls inside F-7.

**Objective.** The founder's speed gate is measured on the real product; the framing is ready for the founder's eye; S1 ends green and pushed.

**Read first.** Plan D-620, D-622, §7, §18.2 (CP 1), D-615; `docs/v6.5/experiments.md` TE-37; `$KIT`'s driver and `replay/`; V6.4's `qt4-kit/make_pack3.py` and `gen_review.py` (how a blind page is made). No Tooscut.

**Do.**

1. Read Setup's CI run (`gh run list --branch v6.5-build`); a failure is handled first (known issue 11: one re-run).
2. **TE-38.** With the replay: off (`dist-flags`), on (`dist-vision`), alternated, 3 runs each, on the 3 gate sources: M1 (the first short ready), M1b (`preparing_shorts` reached; recorded), M2 (`shorts_ready`); then M3 (5 opens each build), M4 (3 exports of the same short each build), M5 (`speech_60s_landscape.mp4` on `/app`, 3 runs each build, its `/transcribe` and its `/plan` replayed at recorded latencies from one recording run), **M6 (on `dist-vision`: the share of shorts that have their path when marked ready, at least 80%; and every short framed within 5 s after `shorts_ready`)**. The table, the noise, each median, pass or fail per D-620, and the pass's time per short. One cold-cache run, apart (D-623).
3. **Real network:** one run of each gate source on `dist-vision` through the local real stack, as V6.4's local Creator test user (3 transcriptions; continue any "busy" pause): every stage's time beside TE-34's.
4. **TE-39 (tracking).** The numbers of P279's cases 1 and 2 as percentages of frames; on the real moving-speaker video and `tar-auBiZ41TBRQ`, the lab's face position against the crop on 3 shorts each.
5. **CP 1 package** (`C:/Users/Mayan/v6.5-review/cp1/index.html`): the facts first (TE-38's table in one line per metric, M6's share, the count of late paths; TE-39); six blind pairs (the same short exported from `dist-flags` and `dist-vision`, sides shuffled, the key in `$KIT/cp1-key.json`: two from the moving-speaker video, one from `tar-auBiZ41TBRQ`, three from other face videos); the button's captures at 1280, 390 and 360 px (a short screen recording moving, a still with reduced motion). **Eleven questions:** 6 × "which would you post?"; 2 × "did the crop move while the speaker stayed still?" at the two timestamps where the lab saw the most crop movement; 3 on the button (its name and look at 1280 px; the phone's icon pill; the sweep). Each with the recommended answer.
6. **The session's end:** `cargo test --workspace`; full Vitest; `pnpm e2e`; `pnpm e2e:media:vision`; `pnpm e2e:media:flags --grep "flags-identity"`; `cargo deny check`; the gate.
7. Its entry (TE-38, TE-39, the real calls and their cost, CP 1's questions, "CP 1 answer pending"); tick plan §5; commit; **push 1**.

**Stop and ask.**
- TE-38 fails a line: at most two changes (the budget, the sampler's density, the warm-up's moment), each measured again; still failing: **(S)**, with the numbers and the options of D-621.
- TE-39's tracking line is not met after 3 rounds: **(U)**: ship the calmer setting (a wider dead zone), state the numbers first on CP 1.
- The real moving-speaker video is missing: **(U)**: TE-39 on the fixtures only; say so on CP 1.
- The day's real transcriptions would pass 3 hours of audio (P272's two and these three are about 2.4 h): **(U)**: run fewer real-network sources today, record which, and the rest first in S2.
- Spend would pass $2, or DeepSeek's credits run out: **(U), the founder's F-21:** no further real DeepSeek call is made; the session goes on with the replay where a recording exists and with the product's own no-AI path (the rules list, the rules plan) or the fake API where none does; each replaced call is listed in the entry and the session report as **"real call owed"**.

**Acceptance.**

- [ ] TE-38 and TE-39 in `experiments.md` with numbers and results; the gate's pass stated per metric, M6 included.
- [ ] CP 1 page opens locally, at most 12 questions, key sealed.
- [ ] Every run of step 6 green; counts not below Entry 190's floor; `cargo deny check` clean.
- [ ] Commit `V6.5 P280: the speed gate on the product (TE-38); CP 1 (answer pending)`; pushed.

---

## Prompt 281 — Shot kinds and the layout decision

**Effort: High.** **Depends on:** P274; CP 1 answered (its changes run first as `P280a…`).

**Objective.** Each shot gets Single, Split, Fit or Centre by rule, and every doubt shows the whole frame (F-5).

**Read first.** Plan D-636, D-637 (the rectangles only), §9; `crates/offcut-vision/src/shots.rs`, `tracking.rs`; TE-23's scores in `experiments.md`. No Tooscut.

**Do.**

1. Through the development hook, dump the samples of 5 shorts from each of the 14 videos into `$KIT/samples/` (numbers only; never staged).
2. `offcut-vision/src/layout.rs`: `decide` (D-636) and the Split rectangles (the median window over the shot, grown 8%, clamped; `top` the whole frame); **a group of two or more faces that fits inside one crop (its span at most `GROUP_FIT` = 70% of the crop's width, through the whole shot) is Single, centred on the group (the founder's AQ-2); any wider group is Fit**; `build_path` gives Fit and Split keys; `MIN_LAYOUT_MS`; a portrait clip is never Fit or Split.
3. Fix `SURE_SHARE`, `WINDOW_MAX`, `SCREEN_STILL`, `SCREEN_EDGES` and the sure score against the dumps with a `zz_` native test that reads them from `$KIT` (not committed): **no screen shot may come out Centre.**
4. `tests/layout.rs`: plan §9's remaining tables (two faces far apart: Fit; a tight pair: Single on the group; a pair that fits in some samples only: Fit; a face in 60% of samples; a small still face on a screen-like frame: Split; **two faces inside one small window on a screen-like frame: Split, not Fit** (`hk-JVhiHjqQNwc`); a screen with no face; footage; a 1 s shot; portrait; the count of faces changing inside a shot; a window that moves).
5. TE-39's kinds: read about 60 shots (frames from the dumps' times) and name each; compare. Into `experiments.md`. Its entry.

**Stop and ask.**
- Under 90% after 3 rounds: **(U)**: move the thresholds toward Fit until no screen shot is Centre; record what footage then shows whole.
- A real screen shot still comes out Centre: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-vision` green; the tables listed.
- [ ] TE-39's kinds recorded: at least 90%, no screen as Centre.
- [ ] Commit `V6.5 P281: shot kinds; doubt shows the whole frame`.

---

## Prompt 282 — The renderer's second path (DC-8)

**Effort: High.** **Depends on:** P272's reading (the fill's form).

**Objective.** A list with a fill and one or two `Video { Main }` commands from one frame draws; every list that drew before takes the old code, byte for byte.

**Read first.** Plan D-638, DC-8 (TS §41.2's row); `crates/offcut-render/src/composite.rs` (whole), `video_pass.rs` (the pipeline's creation and its draw), `gpu.rs` (the frame's upload), `lib.rs` (`render`'s signature); `crates/offcut-render/tests/golden_frames.rs` (how a golden is made and compared); `crates/offcut-scene/src/display_list.rs`. **Tooscut:** `compositor/src/compositor.rs` `render_layers`, `render_to_view`.

**Do.**

1. The fill in the display list: a new variant `DrawCmd::Backdrop { src, blur }` (the audit's reading, confirmed by P272: every existing JSON snapshot stays as it is). Non-test matches gain an arm. **One existing test changes (F-17 row 5, the founder's AQ-1): `crates/offcut-scene/tests/catalog_complete.rs`' `points()` gains `| DrawCmd::Backdrop { .. }` in its last arm; quote the arm before and after; nothing else in that file is touched** (run the gate with `V65_PROMPT=282`). This prompt draws the fill as the theme's `panel` colour; the blur comes in P283.
2. `composite.rs`: `video_of` and the code it leads to are not changed. A list it refuses is tried against V6.5's shapes (a fill first, then one or two `Video { Main }`, each opaque, unmasked, `src` a part of the frame, `dst` inside the canvas, not overlapping each other); it draws the fill, each video with its own `src` and `dst`, then the overlay. The layered code lives in a new file if `composite.rs` would pass 500 lines.
3. `crates/offcut-render/tests/layered.rs`: every existing golden's list still takes the simple path (asserted by the path taken, and its bytes by the existing golden tests); new goldens `fit_plain.png` (one video over the fill) and `split_plain.png` (two videos); a list of three videos, an overlapping pair, or a fill that is not first is `Unsupported`.
4. TS §5 rows; DC-8's row gains "built in V6.5 (P282)". Its entry.

**Stop and ask.**
- An existing golden's bytes change, or an existing test other than row 5's one arm must be edited: **(S)**.
- The variant changes an existing snapshot after all: **(S)**, with what changed.

**Acceptance.**

- [ ] `cargo test -p offcut-render -p offcut-scene` green; `git status --short fixtures/golden crates` shows only new files among goldens and snapshots.
- [ ] Commit `V6.5 P282: the renderer's second path (DC-8)`.

---

## Prompt 283 — `blur.rs` and the blurred Backdrop

**Effort: High.** **Depends on:** P282.

**Objective.** The fill is a soft, dimmed copy of the frame, made in one cheap pass, with a plain fallback.

**Read first.** Plan D-639; TS §47.4, the paragraph "The blur" (`grep -n "The blur\." docs/technicalspec.md`, then that range); `crates/offcut-render/src/video_pass.rs` (texture and pipeline creation), `shaders/`; `layered.rs`. **Tooscut:** `compositor/src/compositor.rs`, the effect passes inside `render_to_view`; TS §53.4's line on its blur.

**Do.**

1. `offcut-render/src/blur.rs`: the frame's 9:16 centre crop drawn at a quarter of the canvas, a dual-filter blur of two or three levels, drawn up to the canvas, dimmed by `BACKDROP_DIM`. Shaders in `shaders/`.
2. The Backdrop with `blur` set uses it; if the pass cannot be made (a limit, a failed pipeline) it is the plain colour, and the list still draws.
3. Goldens `fit_blur.png`, `split_blur.png`; a test that the blurred fill has no hard edge (the largest step between neighbouring pixels along three lines is under a bound) and that its mean is dimmed; the plain fallback's test.
4. **Its cost:** an export of a Fit short and of a Single short of the same length on D1 (the hook's frame rate): the Fit export is at least 0.9 × as fast. In the entry.
5. TS §5 rows. Its entry.

**Stop and ask.**
- The Fit export is slower than 0.9 ×: **(U)**: two levels, then a smaller target; still slower: the plain fill ships and the blur is recorded as open; state it first in the session report.
- The pass needs a wgpu feature or a crate the workspace does not have: **(S)**.
- An existing golden changes: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-render` green; the new goldens named; no existing golden modified.
- [ ] The cost reading recorded.
- [ ] Commit `V6.5 P283: blur.rs and the blurred Backdrop`.

---

## Prompt 284 — The scene for Fit and Split

**Effort: High.** **Depends on:** P281, P283.

**Objective.** A Fit or Split key becomes a fill and one or two videos on the stage, with the text in the free bands.

**Read first.** Plan D-637, D-640, §10; `crates/offcut-scene/src/lib.rs` (`build_scene_framed`, where the caption block and the hook are set), `video.rs` (`cmd`), `placement.rs` (whole), `safe_area.rs` (`zone`), `events/hook_title.rs` (its layout call), `hit.rs` (the drag). **Tooscut:** `render-engine/tests/visual-layers.test.ts`.

**Do.**

1. `offcut-scene/src/frame_layout.rs`: from a layout and the clip's shape, the `dst` rectangles and the text bands of D-637, pure; `tests/frame_layout.rs` for 16:9, 4:3, 2:1 and 1:1 (every rectangle inside the canvas, none overlapping, the caption band inside the safe area, the speaker's box at most `MAX_UPSCALE`).
2. The scene: at a time whose layout is Fit or Split, the list is the Backdrop, then the video or videos; the camera's drift and the punches do not apply in those stretches; a layout changes only at a `cut` key.
3. Text in those stretches, while the person's caption placement is the default: Fit: captions at the bottom placement, the hook title and the event zone in the band above the picture; Split: the caption block at placement 0.665, the hook title in that block while it shows, event visuals not drawn. A moved placement is kept.
4. The horizontal drag does nothing in Fit and Split; hit-testing uses the block of the frame on screen.
5. New display-list snapshots (new files only) for one Fit and one Split frame; goldens through the renderer for 16:9 and 2:1.
6. TS §5 rows. Its entry.

**Stop and ask.**
- An existing snapshot or golden moves: **(S)**.
- A band is too small for the hook title's lockup on 4:3 or 1:1: **(U)**: the title keeps today's place over the picture's top for those shapes; record it for CP 2.

**Acceptance.**

- [ ] `cargo test -p offcut-scene -p offcut-render` green; new snapshots and goldens named; none modified.
- [ ] Commit `V6.5 P284: the stage for Fit and Split`.

---

## Prompt 285 — Text off the face (QD-7)

**Effort: High.** **Depends on:** P277, P284.

**Objective.** No caption, overlay or hook title covers the speaker's eyes or mouth, and a clip without zones is drawn exactly as before.

**Read first.** Plan D-642, §12; BP §8A.5 "Text off the face"; `crates/offcut-scene/src/captions.rs` and `captions_draw.rs` (only where the block is read: `grep -n "caption_block\|block_at\|event_zone"`), `layout.rs`, `placement.rs`, `events/hook_title.rs`, `lockup.rs`; `crates/offcut-types/src/edit.rs` (the caption placement and its default); V6 CL Entry 129 (`grep -n "^## Entry 129"`, then its range: the drill clips and the lab's commands); `$LAB`'s `screen.py` usage. No Tooscut.

**Do.**

1. `offcut-scene/src/face_zones.rs`: the eyes and mouth bands of §12 on the canvas for each stretch between two cuts (through the crop and the stretch's largest zoom); `tests/face_zones.rs`.
2. Captions: a block per stretch (with none, or no zones, one stretch and today's block); the placement of D-642, only at the default placement. The event zone's choice. The hook title above the eyes band.
3. Tables: a close face (0.55 of the height): captions clear the mouth; overlays clear the eyes; a small face: nothing moves; a face that fills the frame: the clip's own placement, counted; a moved placement: kept; no zones: every existing snapshot equal.
4. **TE-40:** the V6.3 drill clips through `dist-vision`, exported; `$LAB`'s `text_covers_eyes` and `text_covers_mouth`; the counts before (the flags build) and after. Into `experiments.md`.
5. If `captions.rs` or `captions_draw.rs` would pass 700 lines above its tests, the new code goes in `face_zones.rs`. Its entry.

**Stop and ask.**
- TE-40 is not 0 and 0 after 3 rounds: **(U)**: ship the best, list each remaining frame with its timestamp, and CP 2 asks at those timestamps.
- The drill clips cannot be found from Entry 129: **(U)**: TE-40 on CP 4's five exports' sources and the reference clip; say so.
- An existing snapshot or golden moves: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-scene` green; no existing snapshot modified; `tests/placement.rs` unchanged.
- [ ] TE-40 recorded with before and after.
- [ ] Commit `V6.5 P285: text off the face (QD-7)`.

---

## Prompt 286 — Posters after framing; existing shorts; the first-run note

**Effort: Medium.** **Depends on:** P278, P284.

**Objective.** Every card's poster shows the framed short, old shorts catch up quietly, and the first run says what it is fetching.

**Read first.** Plan D-644, D-647, D-623; `web/src/usecases/short-poster.ts` (whole), `prepare-shorts.ts` (whole), `run-source-pipeline.ts` (`prepare`, `resumeShorts`), `open-short.ts` (how it pauses the queue), the long page's stage line and the clip page's processing card, `copy/long.ts`, `copy/messages.ts`. No Tooscut.

**Do.**

1. `posterAtMs`: with a path that has `found` times, the first found time within 3 s after the first word's start + 500 ms (through the time map); otherwise today's time. Its tests keep today's cases and add the new ones.
2. A stale poster (P278's mark) is redrawn by the queue when the short is next idle.
3. `usecases/frame-existing.ts`: after `shorts_ready`, and when a ready list is opened, each ready short without `frame.json` is framed one at a time through the vision worker and its part files, then its poster redrawn; it never runs while the queue runs or a short is open, and stops at a cancel. Its test.
4. The note (D-647): `long.vision.firstRun` under the stage line while `warm()` reports a first fetch in progress; on the clip page's card too; gone when it ends. A test with a slow fake fetch.
5. Its entry.

**Stop and ask.**
- The note's wording or place: **(U)**: the plan's; CP 2 shows it.
- An existing test of `short-poster` or `prepare-shorts` must change: **(S)**.

**Acceptance.**

- [ ] Vitest of `usecases/` green; `pnpm e2e:media:vision --grep "poster"` (a new case in `vision-framing.spec.ts`: the poster's picture equals the framed first frame's crop, SSIM at least 0.9) green.
- [ ] Commit `V6.5 P286: posters after framing; existing shorts upgraded`.

---

## Prompt 287 — `vision-layouts`, `vision-long`, `vision-privacy`

**Effort: High.** **Depends on:** P284 to P286.

**Objective.** The layouts, the long path with vision, and the privacy promise are proven in the browser.

**Read first.** Plan D-631, §14; `vision-framing.spec.ts` and `helpers/vision.ts`; `long-to-shorts.spec.ts` and `long-shorts-resume.spec.ts` (their helpers); `landing.spec.ts`' request-recording case ("every request of a session…"). No Tooscut.

**Do.**

1. `vision-layouts.spec.ts`: `screen_window.mp4` is Split and its bottom rectangle is the recipe's window within 5%; `screen_only.mp4` and `two_faces.mp4` are Fit; `footage.mp4` is Centre; in an exported frame of each, the picture regions match the scaled source (SSIM at least 0.9) and the caption's pixels lie inside its band; the blurred fill is present (not the plain colour) on D1; a clip mixing a face shot and a screen shot changes layout exactly at the cut.
2. Update `vision-framing.spec.ts`' case 4 to the layouts now built.
3. `vision-long.spec.ts`: `long_12min.mp4` and a long fixture cut from `screen_window.mp4` (a recipe added to `manifest-v65.json` if needed), the fake API: every short ready and framed; a reload mid-preparing resumes and frames; a short seeded without `frame.json` is upgraded and its poster changes; opening a short pauses the upgrade.
4. `vision-privacy.spec.ts` (D-631): one long job and one clip on `dist-vision`, every request of the page and its workers recorded: hosts as the flags build's; no body with an image content type or an image's magic bytes; no body larger than the same request's on `dist-flags`; **`/shorts` and `/plan` bodies byte-equal to `dist-flags`' for the same input**; the only new requests are same-origin GETs under `/models/face-v1/` and `/ort/`.
5. axe on the long page with the note showing: no serious or critical violation. Its entry.

**Stop and ask.**
- A request body differs between the builds: **(S)** (a privacy promise).
- The blurred fill is the plain colour on D1: **(S)** (P283's fallback is hiding a failure).

**Acceptance.**

- [ ] `pnpm e2e:media:vision` green on D1, cases counted; `pnpm e2e:media:flags --grep "long-to-shorts|long-shorts-resume"` green, both specs unchanged.
- [ ] Commit `V6.5 P287: the layouts, the long path and the privacy proof`.

---

## Prompt 288 — The real product; TE-38 again, TE-40, TE-41; checkpoint 2

**Effort: High.** **Depends on:** P287; real calls inside F-7.

**Objective.** The whole of V6.5 is measured and shown on real videos; the founder can decide the merge from one page.

**Read first.** Plan D-620, D-622, §18.2 (CP 2), §12 (TE-40), §16.1; `experiments.md` TE-38; `$KIT`'s driver, `replay/`, `cp1-key.json` (its shape). No Tooscut.

**Do.**

1. **TE-38 again** exactly as P280 step 2 (the layouts and the blur now in): the table and each metric's pass.
2. **The 14 videos** through `dist-vision` with the replay (a recording run where a video has none: real `/shorts` and `/plan`, inside F-7). Then one real-network run of each gate source.
3. Export, per video, the seeded sample of shorts V6.4's QT runs used (at least one per video, every short of the screen sources); keep every poster.
4. **TE-40** on 10 exported shorts with a face (the lab). **TE-39's kinds** confirmed on the exports' shots.
5. **CP 2 package** (`C:/Users/Mayan/v6.5-review/cp2/index.html`): facts first (TE-38's lines with M6, TE-40's counts, the kinds, **the shorts whose layout the agent judges wrong: n of N**, **event visuals hidden during Split shots: n**); then **twelve questions**: "postable?" on 6 screen-source shorts (TE-41: pass at 80% yes); two blind pairs, Split against Fit on the same short; two "is any text over the eyes or the mouth?" at exact timestamps; one sheet of ten posters with "how many of these ten are good posters?" (pass at 8); one on the first-run note's words (a capture). Each with the recommended answer; the pairs' key in `$KIT/cp2-key.json`.
6. Its entry ("CP 2 answer pending"); tick; commit.

**Stop and ask.**
- TE-38 fails: two changes, then **(S)** (D-622).
- A real run pauses "busy": continue, record.
- Spend would pass $2, or DeepSeek's credits run out: **(U), the founder's F-21:** no further real DeepSeek call is made; the session goes on with the replay where a recording exists and with the product's own no-AI path (the rules list, the rules plan) or the fake API where none does; each replaced call is listed in the entry and the session report as **"real call owed"**.

**Acceptance.**

- [ ] TE-38, TE-39, TE-40 final in `experiments.md`; CP 2 page opens, at most 12 questions.
- [ ] Commit `V6.5 P288: the real product (TE-38, TE-40); CP 2 (answer pending)`.

---

## Prompt 289 — Copy-back, the full runs, `cargo deny`, PR ready; push 2

**Effort: High.** **Depends on:** all.

**Objective.** The specs say what was built; every suite is green on its build; the PR waits only for CP 2 and the founder.

**Read first.** Plan §20, §21, §22; every entry from 190. No Tooscut.

**Do.**

1. Copy-back per §21 (each changed promise keeps a "Was" note); TS §5 complete; TS §53.4 (ideas adopted); TS §46's binding note removed.
2. Full runs: `cargo test --workspace` (with `.env`); full Vitest; `pnpm e2e`; `pnpm build:e2e && pnpm e2e:media`; `pnpm build:e2e:flags && pnpm e2e:media:flags`; `pnpm build:e2e:vision && pnpm e2e:media:vision`; counts against Entry 190's floor.
3. `cargo deny check`; the gate; plan §20 ticked as far as it goes.
4. The PR's body rewritten (what V6.5 is, the gate's numbers, the flag, the close's order of §15); it stays a draft until CP 2. **Push 2**; read the CI (one re-run for known issue 11).
5. Its entry.

**Stop and ask.**
- A suite is red and the cause is not this session's: **(U)** only for the two known flakes (`model-download.spec.ts:129`, issue 11), one re-run each, recorded; anything else: **(S)**.

**Acceptance.**

- [ ] All suites green; counts not below the floor; `cargo deny check` clean.
- [ ] Commit `V6.5 P289: copy-back and full runs`; push 2's CI read and green.

---

# Close — CP 2's answer, the merge, the variable, live checks, the tag

**Effort: Medium.** **Depends on:** P289; CP 2 answered; the founder's "merge". A short day session.

1. CP 2's answer is recorded in the plan (§18.2) and the changelog; a change it names runs as `P288a…` with its tests and the gate, pushed.
2. `cargo deny check` once more; then the founder marks the PR ready and merges (or tells the agent to). Watch the `main` run (`ci`, `e2e-media`, `deploy-api`, `deploy-web`); one re-run if known issue 11 strikes.
3. **Only when the `main` run is green:** the founder adds `vision` to the GitHub repository variable `OFFCUT_FEATURES_ON` (it then holds `long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision`) and re-runs the web deploy. **Never before:** a build that names a flag the code does not define fails.
4. Live checks: `/api/v1/healthz`'s version; the live bundle's flags, read correctly: **list every match of the flags object and read the built one (the object spread from the defaults), never the first match**; `vision:!0` there; `check-headers`; the deploy smoke; the landing's button present and leading to `/app/long`.
5. At the founder's word: the annotated tag `v6.5` ("V6.5: Framing"), pushed.
6. The closing entry: the merge, the run, the variable, the checks, the tag, what stays open (plan §22).
