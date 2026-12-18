# Offcut V6.7 "Sound" — coding-promptsv6.7.md (Setup, Prompts 329–366 with 331b and 344b, Close)

Source documents: `docs/v6.7/v6.7implementation.md` (the plan: **§n**; decisions **D-717 to D-772**, D-773 to D-779 free; the founder's answers **F-1 to F-12**; declared changes **DC-34 to DC-40**; experiments **TE-50 to TE-55**; the gate's lines **G-7 to G-12**) and `docs/v6.7/v6.7buildplan.md` (the build plan: phases 0 to 11, milestones **M0 to M11**, batches **B1 to B7**; 40 prompts with P331b and P344b). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (from Entry 321). Written 2026-12-14 after reading the code at `v6.6b-build` = `f254865`.

**How to use (D-718: seven batch runs).** The founder types `Run B1`, later `Run B2` … `Run B7`, then `Run Close`; `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the V6.7 runner, outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed (each "Stop and ask", the review page, real calls and their cost, the push, a tool to install, anything left to judgement); ask them **all at once** with AskUserQuestion (recommendation first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order. Plan §18.1 lists the questions already known: B1 the takes, the upload, the release's cap on real calls; B4 film clips, TE-51's fallback; B6 F7's yes, the live report's open questions; B7 the broad runs' cut.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Tests are lean (the founder's requirement 3; plan §14).** Per prompt, **once**: the new tests, and the existing tests of each file changed (`cargo test -p <crate> --test <file>`, or the crate when several of its files changed; Vitest of the touched folder; the linter). One browser spec per batch that builds page code, in the batch's last prompt (B2 has none; B7 runs the broad runs). **Not run:** anything "to be sure"; a suite whose inputs did not change since it last passed; a rebuild of a `dist*` whose code is unchanged; per-kind browser cases. A failure not obviously the prompt's is first run at the previous commit. A check that fails is fixed, never skipped; no test is weakened. The broad runs are P366's, once.
4. **Milestones (D-719).** A prompt marked **"Milestone M<n>"** ends by running that milestone's list from the build plan §3 and writing each line's result into its entry. **A red line is a stop (S): the next phase does not start.**
5. **Stops.** Every "Stop and ask" is marked **(U)** or **(S)**. **(U), decided unattended:** reversible, inside the plan, touching none of the always-(S) list: take the stated default, mark the entry "Decided unattended (reversible)", list it in the batch report. **(S), stops the chain:** commit what is proven at a clean point, stop, and put the question first in the batch report, objective, recommendation first. **Always (S), whatever a prompt says:** a golden, snapshot or frozen test of the base changing beyond the plan's lists (D-769, D-770; for part T, `goldens-changed.md`); a new dependency, runtime, host or paid service; a change to what the product promises (privacy included); a request without `music` answered differently by one byte; a line of the speed gate failing after its two named changes (plan §7); a red milestone; a test that cannot be made green inside the prompt; a disagreement the plan does not settle. **If the founder is at the keyboard,** ask with AskUserQuestion and go on with the answer.
6. **A batch starts** only if the one before has its last commit, its milestone ticked and, after B5, CP 1 answered. A prompt too large stops at a clean point, commits what is proven, and the rest is `P<nn>b` (or the next free letter) in the same batch.
7. **Batch report:** any (S) question first; a table of prompts (commit, tests, result); each milestone's lines; the gate's numbers where measured, one line per metric (`v6.6b`, off, on, pass or fail); decisions taken (pre-answered and unattended); "real call owed"; what is open; the review page and its exact questions; what the founder must do before the next batch; the CI minutes of the batch's push (D-721).

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change, the tests to run, and **the one thing most likely to break**. Then read the previous prompt's five lines in `$KIT/handoff.md`.

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
BASE=f254865
KIT=/c/Users/Mayan/v6.7-review/kit          # durable: handoff.md, session-answers.md, base.md, harness, cp0/, library/, logs
LAB=/c/Users/Mayan/Desktop/sh2clips/offcut-lab
CP0=/c/Users/Mayan/v6.7-music-experiment     # CP 0 (read only; its scripts are copied into $KIT/cp0/)
LIB="/c/Users/Mayan/Desktop/sh2clips/v6.7 music"   # the generated library (read only; never staged)
git branch --show-current     # v6.7-build, always
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad (throwaway); **anything a later batch needs goes in `$KIT`**. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r` (strip with `tr -d '\015'`); ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext`; never edit a script while it runs; before a Rust build check C: has at least 10 GB free.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; TS by its § heading then the range; code by `grep -n` for the symbol then a ranged read. Never read `technicalspec.md`, `product.md`, `buildplan.md`, the plan, the changelog or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file and §6 every new name.
3. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
4. **Precedence.** The founder's five requirements and F-1 to F-12, then D-717 to D-779, bind, also where they refine TS, PS or BP. Otherwise TS wins over the plan and PS over both.
5. **TS §41 binds.** See "Stops" above.

**During implementation**

1. Only this prompt's scope. A new file under `crates/`, `server/`, `web/`, `scripts/`, `fixtures/`, `verify/` or `.github/` needs its TS §5 row in the same commit.
2. **New behaviour comes through new entries; old entries stay as they are (plan §15).** Not edited, ever: `assemble`, `assemble_cuts`, `assemble_held`, `limit`, `validate`, `validate_clip`, `build_scene`, `build_scene_framed`, `timemap::build`, `system_prompt*` and `output_schema*` of prompts 2, 3 and 4, `texts_by_catalog`, `swapAudio`, `attach`, anything of the Director. An additive file (D-770) gains lines and loses none.
3. **Frozen (D-770):** every golden, snapshot and test of the base, except (a) a V6.6b golden, look spec or test (a file added after `d4db530`) that a part-T prompt lists in `docs/v6.7/goldens-changed.md` with its reason, in the commit that changes it, and (b) D-769's mechanical class: the existing literals it names gain the new member and nothing else, quoted before and after in the entry. V6.5.1's goldens and tests (those at `d4db530`) never change; the gate's `FROZEN` list; the locked folders. A line of an additive file is removed only through an `ALLOW` pattern that cites its D-number (D-759's six), in the same commit.
4. **`music` defaults off, needs `finished_look`, and has its own build** (D-726, D-727): `pnpm build:e2e:sound` into `web/dist-sound/`, port 4178, the `media-sound` project. **With the flag off nothing of this release is fetched, computed, written or offered** (no `Sound`, no signals, no `bed_of`, no `PlanRecord.music`, no `soundBed`, no `speechSignals`, no structure 5). Part T is not behind it (D-765).
5. **The voice is never changed.** The mix is a new stage after `assemble*` (D-735); the mono path (no sound, or both switches off, or no flag) is today's byte for byte, the right plane absent (D-757, D-759). Part T's F8a start is the one declared exception (DC-39).
6. **A render never fails because of this release (D-772):** a missing track, a failed decode, mix or cue list gives the voice alone, said in the summary, and is not cached. The fit always returns (D-738).
7. No source file over 700 lines above its test module (D-724; `offcut-scene/src/lib.rs` takes one `mod` line only). Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. Run `cargo fmt` before every commit.
8. User-facing text only in `copy/` (V6.7's in `copy/sound.ts`). Every tuned value is a named constant in the file D-725 names, listed in plan §8 to §10. A temporary file is `zz-…`/`zz_…` and is deleted (or kept in `$KIT`) before the gate.
9. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.deploy`, a token or a link; never `cat` either file; never source `.env.deploy`; never query the production database. The R2 credentials are the founder's (D-731).
10. **Privacy (PS §17).** No frame, image, pixel, sound or file name in any request. The only request-body change in V6.7 is `PlanRequest.music` (`library` and `loudness_range_lu`). Your own music file never leaves the computer, and its name is never stored. The library is fetched only after processing (D-754).
11. **Real calls only where a prompt says** (P329's replays, P348, P354, P365), through the local API, within the release's cap (B1's pre-flight), each listed with the ledger before and after. **The build never stops for DeepSeek:** at the cap or without credit, the replay, the rules or the fake, marked "real call owed".
12. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`, the library's audio files, anything from `$KIT`, `$CP0` or `$LIB`. Long runs detached, logs in `$KIT/logs/`, read from a tail; no foreground command over 10 minutes. Trim test output to result lines. Append to the changelog with the Edit tool. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
13. **Builds for the media suites:** `pnpm build:e2e`, `build:e2e:flags`, `build:e2e:vision`, `build:e2e:look`, `build:e2e:sound`; never `pnpm build`. A keyed build needs `VITE_ENTITLEMENT_TEST_PUBLIC_KEY` = the first token of `ci.yml`'s `E2E_TEST_PUBLIC_KEY` line; unset it afterwards (the gate checks).
14. **Branch.** Commit on `v6.7-build` only; push only where the prompt says, after `cargo deny check`; never push to `main`, force-push, merge, delete a branch or tag, or change Render, Vercel, GitHub variables, Groq, DeepSeek or R2 settings. Ask before installing anything.

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision in the plan. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then the tests of point 3 of "How to use"; then `bash scripts/v67-gate.sh > $SCRATCH/gate.txt; echo $?` (the exit code read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. Add an entry of **about 30 lines** to V6 CL in the same commit: what changed, differences from the plan, DECLARED CHANGE / DC lines, every golden changed and its line in `goldens-changed.md`, every real call with its cost, every new golden and snapshot by name, the tests run with their counts, the milestone's lines where the prompt ends one, "Batch: B<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Tick the prompt in plan §5's Ticks line. Commit `V6.7 P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>` (D-717).

---

# Who does what

| When | Founder | Agent |
|---|---|---|
| Done 2026-12-12 to 14 | F-1 to F-12; CP 0 heard | Recorded in plan §2.2 |
| `Run B1` | Answers the pre-flight round (the takes; the upload; the cap on real calls); uploads the library if they chose to | Setup, P329 to P333 with P331b, M0, M1, push 1 |
| `Run B2` | Nothing before it | P334 to P339, M2, M3, push 2 |
| `Run B3` | Nothing before it | P340 to P345 with P344b, M4, M5, push 3 |
| `Run B4` | Answers the pre-flight round (film clips; TE-51's fallback) | P346 to P350, M6, M7, push 4 |
| `Run B5` | Nothing before it | P351 to P354, M8, M9, push 5, CP 1's page |
| After B5 | **CP 1** (`C:/Users/Mayan/v6.7-review/cp1/index.html`) | — |
| `Run B6` | Answers the pre-flight round (F7's yes; the live report's open questions) | CP 1's changes (`P354a…`), P355 to P362, M10, push 6 |
| `Run B7` | Answers the pre-flight round (the broad runs' cut) | P363 to P366, M11, push 7, CP 2's page |
| After B7 | **CP 2** (`…/final/index.html`); marks the PR ready and merges | — |
| `Run Close` | After `main` is green: `music` joins `OFFCUT_FEATURES_ON`; says "tag" | CP 2's changes, the `main` run, the live checks, the tag at the founder's word, the closing entry |
| Any push | One re-run if known issue 11 strikes (D-522) | Reads the CI at the next batch's start; reports its minutes |

---

# Batch B1 — Foundation (phases 0 and 1)

## Setup prompt — The documents, the gate, the kit, the floor, the draft PR

**Effort: Medium.** **Depends on:** F-1 to F-12. The first prompt of B1.

**Objective.** `v6.7-build` holds the V6.7 documents; the gate is one script with D-770's frozen, additive and locked lists; the kit exists; a draft PR lets CI run.

**Read first.** Plan §1A, §2.1, §2.12, §15.1; V6 CL Entry 320; `scripts/v66b-gate.sh` (by its numbered check headings, then each check's range).

**Do.**

1. Check plan §1A: `git branch --show-current` is `v6.6b-build` at `f254865` with only `docs/v6.7/` untracked; `origin/main` is `a4f1184`; tag `v6.6b` exists. Create `v6.7-build` from `f254865` (`git switch -c v6.7-build`).
2. `mkdir -p $KIT/logs $KIT/cp0 $KIT/tools`; create `$KIT/handoff.md` and `$KIT/session-answers.md` (the pre-flight's answers go in first); copy V6.6b's harness (`C:/Users/Mayan/v6.6b-review/kit/harness/`) to `$KIT/harness/`; copy plan §1A item 2's experiment scripts from `$CP0` to `$KIT/cp0/` (with `work/verify.json`, `work/` cue lists, `replay/` and `runs/`), never edited in place; copy CP 0's five round-2 shorts from `C:/Users/Mayan/v6.6b-review/kit/runs/qt12-six-a/` (`plans/`, `shorts.json`, `short-*-asmade.mp4`) to `$KIT/cp0/round2/`; copy the gitleaks binary to `$KIT/tools/gitleaks/`.
3. `docs/v6.7/experiments.md` from plan §16 (one section per experiment: question, method, pass line, result "pending"; CP 0's numbers as the reference).
4. `docs/v6.7/goldens-changed.md`: a header naming D-770 and DC-39, and an empty table (golden, prompt, reason).
5. **Spec notes (no content moved yet):** TS §47 and §47.1 get, under their headings, "Where `docs/v6.7/v6.7implementation.md` refines this section, the plan binds until P366 copies it back."; BP §8A.7 gets the same line.
6. `.gitignore` gains `web/dist-sound/` (DECLARED CHANGE); `git check-ignore -q web/dist-sound/x` succeeds.
7. `scripts/v67-gate.sh` from `v66b-gate.sh` (D-722, D-770): `BASE=f254865`; branch `v6.7-build`; `FROZEN` = V6.6b's list plus `crates/offcut-dsp/tests/program_identity.rs`, `tests/program_held.rs`, the whole of `crates/offcut-dsp/src/limiter.rs`, and V6.6b's `@v4`, `@v4-cuts` snapshots; **the locks rewritten:** `offcut-dsp`: an existing `src/` file other than `lib.rs` and `program.rs` may not change, `lib.rs`, `program.rs` and `Cargo.toml` (the `stems` feature, no dependency) lines added only, a new `src/` file only by name (`mix_config.rs`, `mix.rs`, `stereo_limit.rs`, `music_fit.rs`, `sound_place.rs`, `bed.rs`, `lra.rs`), new test files allowed; `server/`: `src/plan/route.rs`, `src/plan/mod.rs` and `tests/common/plan.rs` lines added only, `src/plan/parse.rs` as V6.6b allowed, one new source file `src/plan/music.rs`, new test files allowed; the Director, entitlement and detect locks unchanged; **check 6 reads `docs/v6.7/goldens-changed.md`:** a changed or deleted golden or snapshot of the base fails unless listed there, and always fails if it existed at `d4db530`; the `ADDITIVE` list gains plan D-770's files; `ALLOW` emptied; `web/dist-sound` in the "nothing private" and ignore checks; the runner check kept (the V6.7 runner is outside the repo); check 10's two exemptions (the `git grep` pathspec and the untracked-file pattern) gain `scripts/v67-gate.sh`; the `MECHANICAL` check and its `MECHANICAL_SHA256` removed, and D-769's files added to `ADDITIVE` instead.
8. The floor (lean): the Vitest count, run once locally. `cargo test --workspace` and `pnpm e2e` are not run here: their floor is the counts of this prompt's CI run (read in P329 and written into its entry), never below Entry 284's, the last entry with full counts (Entry 320 ran none).
9. `cargo deny check`; record the result.
10. Check that `sh2clips/CLAUDE.md` is the V6.7 runner and that `git status` does not show it.
11. V6 CL **Entry 321:** V6.7 opened; the base; the founder's five requirements; F-1 to F-12; what is in and out (plan §1.2, §1.3); DC-34 to DC-40 named; the gate and its rewritten locks; the floor; `cargo deny`.
12. Commit `V6.7 setup: the V6.7 documents, the gate, the floor`; push `origin v6.7-build`; `gh pr create --draft --base main --title "V6.7: Sound"` with the build plan's §1 table as the body, ending with the attribution line.

**Stop and ask.** The Vitest floor is red, or below Entry 284's count: **(S)**. `cargo deny check` reports an advisory on the base: **(U)** if a patch-level bump of that one crate clears it and its tests stay green (its own commit `V6.7 setup b: <crate> <version>`); otherwise **(S)**.

**Acceptance.**

- [ ] `git show --stat HEAD` lists `docs/`, `.gitignore` and `scripts/v67-gate.sh` only.
- [ ] `gate: ok`; each rewritten lock and check 6's allow-list proven once by a scratch change that makes it fail (then undone).
- [ ] Draft PR open; `$KIT` exists with the harness and `cp0/`; the runner is outside the repo.

---

## Prompt 329 — Read before building; the base build and arm; the replays. **Milestone M0**

**Effort: High.** **Depends on:** Setup; B1's pre-flight (the release's cap on real calls). No product code.

**Objective.** Every claim the plan marks "read in P329" is confirmed or corrected; the `v6.6b` code is built as the base; the base arm of the speed gate is measured; the founder's sources have recorded answers to replay; TE-53's kit side is ready.

**Read first.** Plan §2.5, §2.7, §2.8, §2.10, §3, §7, §13 (its preamble), §15.6, §16 (TE-53); the build plan's M0.

**Do.**

1. **Where the sound is when the plan is asked for (D-746, D-763):** trace the clip path and the long path (shorts) from the decoded source to the `/plan` request: where `pcm48` (before the voice chain) and `out48` exist, in which worker, and for how long; whether long-path shorts ask `/plan` through `choosePlan`. Write `$KIT/sound-path.md` (at most 20 lines): where `loudness_range` and `bed_of` will be called on each path, and what each costs to keep alive.
2. **The export (D-759):** `export-loop.ts` (`attempt()`, the audio feed), `export-job.ts` (`writeExport`, `exportClip`, `exportClip720`), `render.worker.ts`, `start-export.ts` (`keyOf`, `renderAndDeliver`), the export store's stages and its panel (`git grep -n` for an existing stage's name). Write in `$KIT/export.md` the exact lines the optional `right` plane adds, the six one-line statements D-759 lists for `ALLOW` (confirm each by its text, not only its number), and confirm the mono path stays byte for byte when `right` is absent.
3. **The live swap (D-758):** `control-preview.ts` (`player`, `swapAudio`, the play and pause paths), `review-update.ts`'s `swapAudio` call. Write `swapBufferLive`'s outline in `$KIT/preview.md` (about 25 lines), with how it reads the current position.
4. **The records:** the clip record's type (where `soundBed` and `speechSignals` go), `PlanRecord` and `plansRepo`, `db.ts`'s openers for structures 3 and 4, `choose-plan.ts`'s write condition, `scene_api.rs`'s `EditInput` and its one `EditState` literal, and D-769's mechanical literals (`features.test.ts`, `server/tests/common/plan.rs:84`, `route.rs:394`, the two `summary.rs` files).
5. **The server (D-750, D-751):** `route.rs` (`texts_by_catalog`, the parse and its retry, where `PlanResponse` is built), `parse.rs`, `deepseek.rs`, `plan/mod.rs`, `error.rs`'s `json_rejection`, their tests. Confirm the one call site for `music::texts_for` and that a request without `music` cannot reach it.
6. **The e2e asset path:** how the e2e builds reach `net/asset-fetch.ts`'s host (the models' path), so P340 can serve the library the same way.
7. **The base build (plan §7):** C: has at least 10 GB free. `git worktree add $KIT/base-v66b v6.6b`; in it, with `CARGO_TARGET_DIR=$KIT/base-v66b-target`, `pnpm install --frozen-lockfile` and `pnpm build:e2e:look`, keyed (SAB 13); served with `vite preview --port 4176 --strictPort` from its `dist-look/`. Nothing of it is staged; the Close deletes both folders.
8. **The base arm:** **tell the founder the time first** (one plain estimate) and what the machine is doing; then, detached, logs in `$KIT/logs/`: the harness for G-7, G-8, G-11 and G-12 on three sources (the network replayed), against port 4176; the render and core wasm modules' sizes. Write `$KIT/base.md`. G-9 and G-10 have no `v6.6b` arm.
9. **The replays (plan §13):** through the local API with the real provider, within the cap, the ledger before and after: one run per founder source (`OFFCUT_AV1_LONG` and `two-80lpa`) on the base build, the long path to shorts, about 2 Director calls and 13 plan calls; the answers saved to `$KIT/replay/<source>/` in CP 0's format (`latency.json`, `plans/`, `shorts-response.json`). Write `$KIT/replay/cases.md`: each named live case of plan §13 (`0016-5`, `0016-6`, `0028`, `0026`, `0030`, `0005`, roadmap shorts 5 and 6) mapped to the replayed short that shows the same finding, with its timestamp, or "not reproduced" (reported). At the cap or without credit: the case is "real call owed" and part T measures it on the nearest short of CP 0's round 2.
10. **TE-53's kit side:** for each of the 11 picked tracks (B1's pre-flight answer, or D-729's measured picks), CP 0's `tempo.py` fit and ffmpeg's first guesses for the first downbeat and the natural end, into `$KIT/library/timing-guess.json`.
11. The entry: each reading in two lines; the base arm's numbers; the replays and their cost; each disagreement with the plan, as an "As read (P329)" note under its decision. Check Setup's CI run: its counts are the floor (plan §14); write them into this entry, and compare them with Entry 284's.

**Stop and ask.** A reading contradicts D-735, D-759, D-758 or D-750: **(S)**, with the options measured. Setup's CI counts below Entry 284's: **(S)**. A named live case not reproduced: **(U)**, reported, measured on the nearest short. Any other disagreement that is reversible and inside the plan: **(U)**, recorded.

**Acceptance.**

- [ ] `$KIT/sound-path.md`, `export.md`, `preview.md`, `base.md`, `replay/`, `replay/cases.md`, `library/timing-guess.json` exist; `git status` shows only the plan, `experiments.md` and the changelog changed.
- [ ] M0's five lines are in the entry, each green or with its question.

---

## Prompt 330 — The flag `music`, the sound build, `media-sound`

**Effort: Medium.** **Depends on:** P329.

**Objective.** `music` exists, defaults off and needs `finished_look`; `dist-sound` builds and is served on port 4178 to `media-sound`.

**Read first.** Plan D-726, D-727; `web/src/config/features.ts` and its test (where `director` needs `cuts`); root `package.json` (the `build:e2e*` lines); `web/playwright.config.ts` (the `media-look` project and its server).

**Do.**

1. `features.ts`: `music`, default off; a build with `music` and without `finished_look` throws "music needs finished_look", beside the `director` rule. Its tests: the new rule, both ways (new cases). D-769's mechanical class: `features.test.ts`'s `DEFAULTS` expectation (line 9) and every full flag object after it gain `music: false` and nothing else, each quoted before and after.
2. Root `package.json`: `build:e2e:sound` = `build:e2e:look`'s line with `music` added to its flag list and `--outDir dist-sound`; `e2e:media:sound`. The existing `build:e2e*` lines unchanged (the gate).
3. `playwright.config.ts`: the `media-sound` project (`testMatch: "sound-*.spec.ts"`) and its server on port 4178, started only where `dist-sound/index.html` exists, as `media-look` is.
4. `pnpm build:e2e:sound` once; check the built flags object holds `music` (list every flags object in the bundle and read the built one, not the first).

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `dist-sound` builds; its built flags are `build:e2e:look`'s plus `music`; the other build lines unchanged.
- [ ] The features Vitest green; `gate: ok`.

---

## Prompt 331 — Every new type at once; `EditState.sound`; the request and the answer

**Effort: High.** **Depends on:** P330.

**Objective.** Every type of plan §6 exists, is generated into the page, and is left out of every record while at identity; existing tests change only by D-769's mechanical class.

**Read first.** Plan §6, D-748, D-769, DC-35; `crates/offcut-types/src/edit.rs` (`EditState`, its `Default`, its pinned-JSON test), `look.rs` (the pattern), `crates/offcut-api-types/src/plan.rs` (`PlanRequest`, `PlanResponse`), `crates/offcut-wasm-render/src/scene_api.rs` (`EditInput`, the literal at the `set_scene` path), the type generator's list (`git grep -n "domain.ts"`).

**Do.**

1. `offcut-types/src/sound.rs`: `Sound` (`none()`, `is_none()`, `defaults(effects, music)`), `TrackRef`, `MusicTrackId` (checked `[a-z0-9-]{1,32}` on read), `OwnTrackId` (16 lower-case hex), `SoundBed`, `SpeechSignals` (`loudness_range_lu: Option<f32>`, skipped when `None`), `MusicAnswer` (1 to 3 distinct ids), `SuggestedBy`, `MusicSuggestion`, `CueSound`, `Align`, `SoundCue`. Every field skipped while at identity also carries `#[ts(optional, as = "Option<…>")]`, as `edit.rs` does. Its TS §5 row; its generated TypeScript.
2. `EditState.sound` with `#[serde(default = "Sound::none", skip_serializing_if = "Sound::is_none")]` and `#[ts(optional, as = "Option<Sound>")]`; `Default` gives `Sound::none()`.
3. `scene_api.rs`: `EditInput` gains `sound` with a serde default; the `EditState` literal gains `sound: input.edit.sound` (D-769; an additive file).
4. `offcut-api-types/src/plan.rs`: `MusicAsk { library, loudness_range_lu }`; `PlanRequest.music` and `PlanResponse.music`, each `#[serde(default, skip_serializing_if = "Option::is_none")]` and `#[ts(optional, …)]` (lines added only). D-769's mechanical class: the full `PlanRequest` literals at `server/tests/common/plan.rs:84` and `route.rs`'s test `body()` (line 394) gain `music: None,` and nothing else; `cargo check --workspace --all-targets` lists any other literal, each widened the same way, quoted, and added to D-769's list in the plan.
5. Tests: `Sound::none()` is left out of the JSON and a record without the field reads none; `MusicTrackId` refuses a bad id; a `PlanRequest` without `music` serializes byte for byte as before (against a request captured from the base's types); `PlanResponse` likewise; `edit.rs`' pinned-JSON test passes unchanged; a Vitest that `planRequestOf`'s output has no `music` key.

**Stop and ask.** The pinned JSON of `EditState`, or any existing test, would change: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-types`, `-p offcut-api-types`, `-p offcut-wasm-render --lib`; the generated types' check; green; every changed existing test is in D-769's list and changed by added lines only; `gate: ok`.

---

## Prompt 331b — The stored fixtures of V6.6b; `stored_compat`

**Effort: Medium.** **Depends on:** P331; P329's `v6.6b` build on port 4176.

**Objective.** Records written by the live build are kept as fixtures, and the new types read and write them back byte for byte.

**Read first.** Plan D-771, §15.3; V6.6b's `fixtures/stored/v651/` and its `stored_compat` test (the pattern; `git grep -n "stored_compat"`).

**Do.**

1. Through the `v6.6b` build on port 4176 (a scratch Playwright script in `$KIT`, never a spec): make one clip with a look, a catalog-4 plan, and a short from a long source; dump from IndexedDB the edit, the plan record, the clip record and the short's record, exactly as stored. Write them to `fixtures/stored/v66b/` (no source media, no file name; check each file for anything private first).
2. `stored_compat` gains the four records: each reads into today's types and writes back byte for byte (new cases; the V6.5.1 cases unchanged).

**Stop and ask.** A record does not round-trip byte for byte: **(S)** (a new field is not left out at identity).

**Acceptance.**

- [ ] `fixtures/stored/v66b/` holds four records; `stored_compat` green; `gate: ok`.

---

## Prompt 332 — The library: files, manifests, the host

**Effort: High.** **Depends on:** P331b; B1's pre-flight (the takes; who uploads).

**Objective.** Library version 1 (11 tracks, 1 pack of 8 sounds) exists as files on the asset host and as two manifests whose ids are equal.

**Read first.** Plan §2.4 (D-729 to D-734), §10; `$LIB/library.json`, `$LIB/report/rate-bgm.json`, `$LIB/report/measure-sfx.json`, `$LIB/sfx-level/`, `$LIB/ledger.jsonl` (by `grep`); `scripts/upload-assets.sh` (`content_type()` and the folder forms); `crates/offcut-wasm-render/src/lib.rs` (how a module is declared).

**Do.**

1. `$KIT/tools/make-library.py` (outside the repo): from `$LIB`, the picked takes: each track to AAC-LC `.m4a`, 192 kbps, stereo, 48 kHz; the 8 sounds into `sfx-v1.wav` (16-bit stereo 48 kHz, lead silence cut, peak −1 dBFS, 250 ms between); writes `$KIT/library/` and each file's bytes and sha256, each sound's offset, length, peak offset and body loudness, each track's first timing guesses (P329) and `body_lufs` after D-737's EQ on two channels.
2. `web/src/config/sound/library-v1.json`: the files, timing (`first_downbeat_s`, `natural_end_s`, `lead_samples`, `decoded_samples`; first guesses, replaced in P341), levels, and `origin` per D-732 (tracks: model, date, song id; sounds: date, prompt, bytes, "request id not recorded") with the `licence` note naming F-10. `web/src/sound/library.ts`: its types and reads.
3. `crates/offcut-plan/src/music_library.rs`: `MUSIC_LIBRARY = 1`, `LibraryTrack` rows (id, energy, label, the brief shortened to at most 120 characters), `library(version)`.
4. `offcut-wasm-render/src/sound_api.rs`: `music_library_ids()`; `RenderWorkerApi.musicLibraryIds` in `web/src/workers/protocol-sound.ts`; the Vitest that holds the two lists of ids equal.
5. `upload-assets.sh`: the folder form `sound/<id>`; `m4a) audio/mp4` and `wav) audio/wav` (lines added only).
6. **The upload:** if the founder chose to upload, give them the exact command (`scripts/upload-assets.sh sound/lib-v1 <files>`) and wait (B1 waits here, as the pre-flight said); if the founder set the four variables in the shell, run it. Then check each file on the host: status, content type and sha256 (one GET each).

**Stop and ask.** The library is not on the host at the end of the prompt: **(S)** (B3 needs it; B2 does not, and may run first at the founder's word). A take picked by measurement fails D-729's measure: its other take **(U)**; a take the founder picked: **(S)**.

**Acceptance.**

- [ ] The ids are equal across the two manifests (Vitest); `cargo test -p offcut-plan --lib`; every file on the host answers its sha256 and type; nothing of `$LIB` or `$KIT/library/` staged; `gate: ok`.

---

## Prompt 333 — `sound-identity.spec.ts`; push 1. **Milestone M1**

**Effort: High.** **Depends on:** P332.

**Objective.** With the flag on and nothing used, nothing has changed.

**Read first.** Plan §15.2, §15.3, DC-35; V6.6b's `look-identity.spec.ts` (its helpers: the packets, the frames, the key).

**Do.**

1. `pnpm build:e2e:look` and `pnpm build:e2e:sound` from this commit.
2. `web/tests-e2e/sound-identity.spec.ts`: a clip is made on `dist-look`; its records are moved to `dist-sound` (the spec's helper); opened there with `Sound::none()`, it exports the same audio packets, the same frames (sampled as `look-identity` samples them) and the same cache key; after the export, its records on `dist-sound` are byte for byte those `dist-look` wrote (no `sound`, no `PlanRecord.music`, no `soundBed`, no `speechSignals`). The stored fixtures of P331b open on `dist-sound`.
3. Run **M1**'s list. `cargo deny check`; push 1.

**Stop and ask.** Any line of M1 is red: **(S)**.

**Acceptance.**

- [ ] `sound-identity.spec.ts` green on D1; M1's six lines green; push 1 done.

---

# Batch B2 — The mixer and the cues (phases 2 and 3)

No browser spec of its own (plan §14): Rust and the workers only.

## Prompt 334 — The mix: duck, EQ, sum, loudness, the stereo limiter

**Effort: High.** **Depends on:** M1.

**Objective.** `mix_program` makes CP 0's mix from the voice program, in exactly its length, deterministically.

**Read first.** Plan D-735 to D-737, D-740 to D-742, §8; `$KIT/cp0/mix.py` (`speech_mask_from`, `duck_gain`, `music_eq`, the loudness scaling); `crates/offcut-dsp/src/lib.rs`, `highpass.rs` (the biquad pattern), `limiter.rs` (read only), `config.rs` (`LIMIT_CEILING_DBFS`), the `ebur128` calls (`git grep -n "Mode::I" crates/offcut-dsp`).

**Do.**

1. `mix_config.rs`: every mixer constant of §8 (`MUSIC_PAUSE_LU` −7, `MUSIC_DUCK_DB` −9, the speech threshold, the duck's times, the EQ, the fades, `MIX_VERSION` 1), `MixConfig` with them as its default.
2. `mix.rs`: the speech mask from the voice envelope (10 ms frames, p95 − 22 dB, 250 ms bridged); the duck gain (100 ms ahead, 60 ms attack, 400 ms release, −9 dB); the music EQ (60 Hz high-pass, −3 dB at 2.5 kHz, Q 1); the music placed at `MUSIC_PAUSE_LU` from the voice's loudness by its `body_lufs`; the sounds' sum slot (P336 fills it); the sum scaled so its two-channel integrated loudness equals the voice program's; `StereoProgram`. `mix_program_stems` behind `#[cfg(any(test, feature = "stems"))]` (the feature added to `offcut-dsp`'s `Cargo.toml`, no new dependency).
3. `stereo_limit.rs`: `limit_stereo`, stereo-linked look-ahead at `LIMIT_CEILING_DBFS`; the mono `limit` untouched.
4. Tests (`crates/offcut-dsp/tests/mix.rs`): the identity (`None`, `&[]` gives left = right = voice); the duck's depth and timing on a synthetic voice; no pumping across a 200 ms gap; the EQ's response at 40 Hz, 1 kHz and 2.5 kHz; loudness equal to the voice ±0.1 LU; peaks under the ceiling; the same inputs twice give the same samples; lengths equal.

**Stop and ask.** The duck or the EQ cannot match `mix.py` within 0.5 dB on the synthetic tests: **(U)** one more change, recorded; still off: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-dsp --test mix` and the crate's existing tests green; `program_identity.rs`, `program_held.rs`, `limiter.rs` unchanged; `gate: ok`.

---

## Prompt 335 — The fit: whole bars, the four fallbacks, your own file by time

**Effort: High.** **Depends on:** P334.

**Objective.** Every track fits every short: its own ending on the last sample, and the music never stops before the short.

**Read first.** Plan D-738, D-739, §8 (the fit's constants, `MAX_BAR_JUMPS`, the own-file constants); `$KIT/cp0/mix.py` (`arrange`, `onset_env`).

**Do.**

1. `music_fit.rs`: `fit_library(track, timing, length, speech_mask)`: one whole-bar jump (fine-tuned ±40 ms in 10 ms steps) between 35% and 65% of the short, under speech, at the best onset match; the start under one bar into the intro; the 120 ms equal-power seam; the 30 ms fade-in; the 300 ms end fade. **D-738's fallbacks, in order:** (1) `JUMP_WINDOW_WIDE` without the speech condition; (2) a short shorter than the track: no jump, the start at the bar nearest `natural_end − length`; (3) a longer short: up to `MAX_BAR_JUMPS` jumps back, each under speech where it can be; (4) the time loop of an own file (2 s cross-fades, 1.5 s fade-out). Returns which step was used.
2. `fit_own(pcm, length)`: the lead below −50 dBFS cut; trimmed to end on the last sample with a 1.5 s fade-out; shorter than the short: loops with 2 s equal-power cross-fades.
3. Tests (`tests/music_fit.rs`): click tracks at 80, 124 and 128 bpm: the seam within 1 ms of a bar line; the ending on the last sample; skip and repeat; each fallback at 3 s, 8 s, a short with silence in its middle, and 95 s, 120 s and 200 s on the shortest `natural_end` (58 s): the music's last sample is the program's and no silent tail; your own file's fade and loop.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `cargo test -p offcut-dsp --test music_fit` green, every length; `gate: ok`.

---

## Prompt 336 — Placing the sounds

**Effort: Medium.** **Depends on:** P335.

**Objective.** Each cue's sound sits on its time, by its peak or its onset, at its level against the voice, and is not ducked.

**Read first.** Plan D-740, §9 (the levels and alignments); `$KIT/cp0/cues.py` (placement and levels).

**Do.**

1. `sound_place.rs`: `PlacedSound` into the sum after the ducking: aligned by peak (`at − peak_offset`) or onset; level `rel_db` from the voice's loudness, measured against the sound's `body_lufs` (the part within 20 dB of its peak); a sound that would start before 0 or end after the program is shifted or trimmed with a 5 ms fade, never dropped silently (the count of trimmed sounds is returned).
2. `mix_program` sums them (the slot P334 left).
3. Tests (`tests/sound_place.rs`): alignment by peak and by onset to the sample; level by body loudness ±0.2 dB; a sound at the program's edge.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `cargo test -p offcut-dsp --test sound_place` and `--test mix` green; `gate: ok`.

---

## Prompt 337 — The audio worker's `mixProgram`; TE-52 offline. **Milestone M2**

**Effort: High.** **Depends on:** P336.

**Objective.** The page can ask for the mix, and the product's mixer meets CP 0's numbers, 3 dB up.

**Read first.** Plan D-736, §16 (TE-52), §6 (`mixProgram`); `crates/offcut-wasm-core/src/lib.rs` (how an entry is exported), `web/src/workers/audio.worker.ts` (`Handlers<AudioWorkerApi>`, 161 lines: the new entries are registered there); `$KIT/cp0/verify.py` and `work/verify.json`.

**Do.**

1. `offcut-wasm-core/src/sound_api.rs`: `mix_program` (planes in, planes out, no copy beyond one per plane) and `mix_version()` (`MIX_VERSION`); `AudioWorkerApi.mixProgram` and `mixVersion` in `protocol-sound.ts`; their registration in `audio.worker.ts`.
2. **TE-52 offline:** `crates/offcut-dsp/tests/cp0_mix.rs`, starting `#![cfg(feature = "stems")]` (so the workspace and `clippy --all-targets` build without the feature), `#[ignore]`, reading `OFFCUT_CP0_DIR` (CP 0's five voice programs from `$KIT/cp0/round2/`'s as-made exports, the tracks, and the cue lists in `$KIT/cp0/work/`): writes each mix and its stems to `$KIT/te52/` (run with `cargo test -p offcut-dsp --features stems --test cp0_mix -- --ignored`). Then `verify.py`'s measure on each: music under the voice = its CP 0 reading + 3.0 dB ±1.0; loudness = the voice's ±0.1 LU; sample peak ≤ −1.5 dBFS; true peak ≤ −0.9 dBTP (CP 0's worst, heard as fine). The table into `experiments.md`.
3. Run **M2**'s list.

**Stop and ask.** TE-52 fails: a bug of the port, fixed in this prompt; still failing: **(S)**.

**Acceptance.**

- [ ] The wasm builds; `cargo clippy -p offcut-dsp --all-targets` clean without the feature; the worker's Vitest for the new entries green; TE-52's table green; M2's four lines green; `gate: ok`.

---

## Prompt 338 — The cues from the scene; thinning

**Effort: High.** **Depends on:** M2.

**Objective.** `Scene::sound_cues()` lists one cue for each drawn item, at its drawn time, thinned as CP 0 thinned.

**Read first.** Plan D-743, D-744, §9; `$KIT/cp0/cues.py` (the table and `thin`); `crates/offcut-scene/src/lib.rs` (`Scene`; 697 counted lines: one `mod` line only), `events/mod.rs`, `card.rs` (`enters()`), and for each kind of §9 the predicate its drawing uses to decide "drawn" (`git grep -n` per kind; a wipe under the hook, a refused moment, a card that does not fit).

**Do.**

1. `offcut-scene/src/sound_cues.rs`: the cue table of §9 as constants; `Scene::sound_cues(&self)`: one cue per drawn item at its drawn time (a wipe at its cover centre, the moment where the dim starts, a list row at its mark, an emoji at its entry, the opening at the reveal's start + 150 ms), decided by the same predicate the drawing uses (called, not copied); thinning by priority then the earlier one: `CUE_MIN_GAP_MS` 1,200 against every other cue, `SAME_SOUND_GAP_MS` 4,000 (a ding 8,000), `LIST_GAP_MS` 450 among a list's own cues, a list's rows exempt from the same-sound gap, its card not.
2. `lib.rs` gains `mod sound_cues;` only.
3. Tests (`tests/sound_cues.rs`): per kind, drawn gives one cue at its time, not drawn or switched off gives none; each gap and the priorities; a list of 6 rows.

**Stop and ask.** A kind's "drawn" decision is not reachable from the scene without editing a frozen entry: **(U)**, the fallback agreed in the build plan §4: that kind has no cue in version 1, reported first in the batch report.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test sound_cues` and the crate's existing tests green; `lib.rs` within 700 counted lines; `gate: ok`.

---

## Prompt 339 — The render worker's `soundCues`; CP 0's plans; push 2. **Milestone M3**

**Effort: Medium.** **Depends on:** P338.

**Objective.** The page can ask for the cues, and CP 0's five plans give CP 0's kept cues.

**Read first.** Plan D-745; `offcut-wasm-render/src/sound_api.rs` (P332's), `web/src/workers/render.worker.ts` (one import and one registration); `$KIT/cp0/work/` (the kept cues and CP 0's measured wipe frames).

**Do.**

1. `sound_cues()` in `offcut-wasm-render/src/sound_api.rs`, numbers only (time, sound, alignment, level, priority); `RenderWorkerApi.soundCues` in `protocol-sound.ts`.
2. A test in `offcut-scene/tests/sound_cues.rs`: CP 0's five plans (their stored plans, transcripts and maps in `$KIT/cp0/round2/`, copied into a fixture only if they hold nothing private; otherwise the test reads `OFFCUT_CP0_DIR` and is `#[ignore]`d, run here once) built into the real scene give CP 0's kept cues; each wipe at the frame CP 0 measured (±1 frame).
3. Run **M3**'s list. `cargo deny check`; push 2.

**Stop and ask.** A kept cue differs from CP 0's: a bug, fixed here; CP 0's own cue was off by its picture reading (CP 0 found wipes by eye): recorded, the scene's time wins **(U)**.

**Acceptance.**

- [ ] The test green; M3's four lines green; push 2 done.

---

# Batch B3 — Heard and exported (phases 4 and 5)

## Prompt 340 — The download: fetch after processing, verify, cache

**Effort: Medium.** **Depends on:** M3; the library on the host (P332).

**Objective.** A track or the pack is fetched once, checked, and kept; a failure never fails a render.

**Read first.** Plan D-754; `web/src/net/asset-fetch.ts` (the host and the models' fetch), the OPFS helpers the models use (`git grep -n "getDirectory" web/src`); `$KIT/sound-path.md` and P329's reading of the e2e asset path.

**Do.**

1. `web/src/sound/sound-store.ts`: `trackFile(id, signal)` and `packFile(signal)`: from OPFS `sound/lib-v1/` if present and its sha256 matches; else one GET of `sound/lib-v1/<file>` (no query), bytes and sha256 checked, kept in OPFS. An `AbortSignal` cancels the fetch. A failure or offline gives `{ unavailable }`, never a throw. **It refuses to fetch while processing runs** (it reads the pipeline's state; a call during processing waits for its end).
2. The e2e builds serve the library as they serve the models (P329's reading); no spec here.
3. Vitest: a cached file is not fetched again; a bad sha256 is refused and the file deleted; offline gives unavailable; cancel aborts; no fetch during processing.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The Vitest file green; `gate: ok`.

---

## Prompt 341 — One decoder; TE-53 in the browser. **Milestone M4**

**Effort: High.** **Depends on:** P340.

**Objective.** Every track and the pack decode to stereo 48 kHz, and their bars are where the manifest says, as the product decodes them.

**Read first.** Plan D-730, D-733, D-755, §16 (TE-53); `library-v1.json`; `$KIT/library/timing-guess.json`; `$KIT/cp0/tempo.py`.

**Do.**

1. `web/src/sound/decode.ts`: `OfflineAudioContext(2, …, 48000).decodeAudioData`; one channel mapped to the same left and right, two kept, more than two down-mixed with the ITU coefficients; the pack's index (each sound's offset and length from the manifest); the `decoded_samples` check (a difference within one frame shifts `first_downbeat_s` and `natural_end_s`; beyond, the track is marked "fit by time").
2. **TE-53:** `pnpm build:e2e:sound` once (P337's core module and `decode.ts` are new since P333); a scratch page in `$KIT` on `dist-sound`'s origin decodes each track and the pack, and saves each decoded track's PCM to `$KIT/te53/`; for each track: the decoder's delay, `decoded_samples`, the precise bpm (`tempo.py` on the decoded PCM), the first downbeat and the natural end as decoded; then `crates/offcut-dsp/tests/te53_fit.rs` (`#[ignore]`, reading `OFFCUT_TE53_DIR`) fits each at 3, 8, 20, 45, 90, 95 and 120 s, recording each jump's error against whole bars and the fallback step used. The numbers into `library-v1.json` (replacing P332's guesses) and `experiments.md`.
3. Vitest: the channel mapping (1, 2 and 6 channels); the pack's index; the `decoded_samples` shift.
4. Run **M4**'s list.

**Stop and ask.** A track cannot be fitted (a jump off whole bars by more than 10 ms): its other take **(U)** if the take was picked by measurement, **(S)** if the founder picked it; leaving a track out of version 1: **(S)**.

**Acceptance.**

- [ ] TE-53 recorded for all 11 tracks; the Vitest files green; M4's three lines green; `gate: ok`.

---

## Prompt 342 — `soundProgramOn`; `effectiveSound`; the development hook

**Effort: High.** **Depends on:** M4.

**Objective.** The page makes a clip's stereo program from its voice, its `Sound`, its track and its cues; without sound it takes today's path untouched.

**Read first.** Plan D-756, D-757, D-753; `web/src/usecases/voice-program.ts` (`readProgram`, `programOn`), `look-defaults.ts` (`effectiveLook`, `drawnEdit`: the pattern), the clip store's `setScene` path.

**Do.**

1. `web/src/usecases/sound-defaults.ts`: `SOUND_NONE`; `effectiveSound(flags, stored)` (none without the flag, whatever is stored), used in `sound-program.ts` and in `start-export.ts`'s added key lines only (the scene never reads the sound, so `setScene`'s calls are not touched).
2. `web/src/usecases/sound-program.ts`: `soundProgramOn(clipId, …)`: the identity path (`Sound` none, both switches off, or no flag) returns `undefined` and nothing is asked of any worker; otherwise the voice program exactly as today, the track (`sound-store` + `decode`, held in memory for the open clip), the cues (`soundCues`, unless effects are off), the pack, and `mixProgram`. A failure at any stage returns `{ fallback }` with its reason.
3. The development hook `setSound(sound)` (dev and e2e builds only, beside the existing development mirror): sets an explicit `Sound` with `TrackRef::Library` until B4 brings the defaults and the suggestion.
4. Vitest: the identity path asks nothing; `effectiveSound` without the flag; a failed decode gives the fallback; the hook absent from a production build.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The Vitest files green; `gate: ok`.

---

## Prompt 343 — The preview: the live swap

**Effort: High.** **Depends on:** P342.

**Objective.** A short opens on the voice as today, and the stereo mix swaps in when ready, also while playing, under a short ramp.

**Read first.** Plan D-758, G-8, G-9; `$KIT/preview.md`; `web/src/usecases/control-preview.ts` (484 lines; `player`, `swapAudio`, play and pause); `review-update.ts` (its `swapAudio` call).

**Do.**

1. `control-preview.ts` gains one exported function, `swapBufferLive(buffer)` (lines added only, about 25): playing, it stops the node and starts the new buffer at the current position under a 25 ms ramp; paused, it sets the buffer for the next play. Nothing existing changes.
2. `web/src/usecases/control-preview-sound.ts`: `attachStereo(clipId)` (after the preview opens: `soundProgramOn`, a two-channel `AudioBuffer`, `swapBufferLive`) and `swapStereo` (a change of track or switch re-mixes and swaps). The preview never waits for either. With the identity path nothing is called. `review-update.ts` gains one call after its `swapAudio(prog48)` (the voice switch): `swapStereo`, so the preview does not fall back to mono (lines added only).
3. Vitest (with the existing preview test doubles): the swap while playing keeps the position within 10 ms and ramps; paused, the next play uses the new buffer; the identity path never calls `swapBufferLive`.

**Stop and ask.** The swap clicks or stalls (heard in P345's check on `dist-sound`, the first build with it): one measured change (the ramp's length) **(U)**; then **(S)**.

**Acceptance.**

- [ ] The Vitest files green; `control-preview.ts` changed by added lines only (the gate); `gate: ok`.

---

## Prompt 344 — The export's worker side: the right plane

**Effort: High.** **Depends on:** P343.

**Objective.** The render worker can write a stereo program; every existing path writes exactly what it writes today.

**Read first.** Plan D-759; `$KIT/export.md`; `export-loop.ts` (492 lines), `export-job.ts` (230), `render.worker.ts` (one import and registrations); the gate's `ALLOW` mechanism (`scripts/v67-gate.sh`, its check 7).

**Do.**

1. `export-loop.ts` and `export-job.ts` (lines added only, but for D-759's two `ALLOW` lines): `ExportArgs.right?`; after the existing copy loop, `if (a.right !== undefined) planes.set(a.right.subarray(start, start + count), count);`; the parameter lines of `writeExport` (`:112`) and `exportClip` (`:208`) gain `right?: Float32Array`, each added to `ALLOW` with "D-759" in the same commit; `right` passed through.
2. `web/src/workers/render/export-job-sound.ts`: `exportClipSound` and `exportClipSound720`, thin wrappers giving `right`; the worker's import and two registrations; their `RenderWorkerApi` entries in `protocol-sound.ts`.
3. Tests: the export loop's Vitest gains a case: with `right` absent, the fed planes equal today's, sample for sample; with `right`, the second plane is `right`.

**Stop and ask.** The mono path's planes change with `right` absent: **(S)**.

**Acceptance.**

- [ ] The Vitest files green; only the two `ALLOW` lines removed from the additive files (the gate); `gate: ok`.

---

## Prompt 344b — The export's page side: the cache key, the wait, the summary

**Effort: High.** **Depends on:** P344.

**Objective.** A short with sound exports its stereo mix; a fallback is never cached; the summary names the music.

**Read first.** Plan D-759, D-760, D-769, D-772, §12 (the export's words); `$KIT/export.md`; `start-export.ts` (677 lines: `keyOf`, `renderAndDeliver`; lines added only, but for D-759's four `ALLOW` lines), `render-cache-repo.ts` (`cacheKey`), the export store's stages and its panel, `offcut-types/src/summary.rs` (`ChangeSummary`) and `offcut-scene/src/summary.rs`, `start-export.test.ts`.

**Do.**

1. `web/src/usecases/export-sound.ts`: before rendering, the new stage "Getting the music…" while the track is fetched, at most `MUSIC_WAIT_S` (20), cancel passed through; the mix (`soundProgramOn`); the left plane replaces the voice and the right is passed; on any fallback the voice alone, the summary's fallback set, **and no cache write**.
2. `start-export.ts`: one import and one call; in `renderAndDeliver`, the entry's choice (`:361`), its arguments (`:363`), its transfer list (`:365`) and the cache write's condition (`:394`) change to pass `right` and skip a fallback's cache write, each added to `ALLOW` with "D-759"; after `musicId: null,`, the line `...(soundKey !== null && { musicId: soundKey }),`, with `soundVersion` (`mixVersion()` and the pack's sha8) present only when the sound is not none (`effectiveSound`); `render-cache-repo.ts`'s input type gains the optional field (lines added only). `musicId` = `lib1:<id>:<sha8>` or `own:<sha16>`.
3. The export store's stage and its panel's line (lines added only; the words in `copy/sound.ts`).
4. `ChangeSummary` (`summary.rs`, lines added only): `music_label`, `effects_count`, `sound_fallback`, each `#[serde(default, skip_serializing_if = …)]` and `#[ts(optional, …)]`; D-769's mechanical class: the two test literals in `offcut-types/src/summary.rs` and the literal in `offcut-scene/src/summary.rs` gain the three fields as `None` and nothing else, quoted; regenerated types; filled in `export-sound.ts` from the worker's answer.
5. Tests: `start-export.test.ts` gains cases (the key with a track, effects only, none; the old cases unchanged); `export-sound`'s Vitest: the wait times out to the voice alone, cancel aborts, a fallback is not cached; `summary.rs`'s none is left out. `pnpm build:e2e:sound` once (P345 reuses it); one manual export on `dist-sound` (the track set through `setSound`) passes `verify_mp4.py`'s 11 checks, check 7 included.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The Vitest and Rust tests green; the manual export verified; only the four `ALLOW` lines removed from `start-export.ts`; `gate: ok`.

---

## Prompt 345 — `sound-export.spec.ts`; the first speed reading; push 3. **Milestone M5**

**Effort: High.** **Depends on:** P344b.

**Objective.** The sound works in the browser, as heard and as measured.

**Read first.** Plan §7 (G-8 to G-10 and their named changes), §16 (TE-52's export half, TE-54), D-754; `sound-identity.spec.ts` (its helpers).

**Do.**

1. `dist-sound` as P344b built it (only spec code changed since). The live swap heard once by hand (P343's check): no click, no stall.
2. `web/tests-e2e/sound-export.spec.ts` on `dist-sound`: one short, the track set through `setSound` with an explicit `TrackRef::Library`: the preview plays the voice first and then stereo; the export passes the verifier (check 7 on stereo loudness); its summary names the music and the effects count; with both switches off the export's audio packets equal the mono path's; every request recorded: the only new one is a query-free GET of `sound/lib-v1/…`, after processing.
3. **TE-52's export half:** CP 0's five shorts exported with sound: every wipe's whoosh peak on its cover frame (±1 frame); loudness the same short's without sound ±0.2 LU; true peak ≤ −0.9 dBTP; words heard with and without music (`words_out.py`, `words_mix.py`) equal, ±1 a short.
4. **TE-54 and the first speed reading** (tell the founder the time first): `mixProgram` on 30, 60 and 90 s shorts; G-8, G-9 and G-10 in two arms (`music` off on `dist-look`, on on `dist-sound`) with the base's G-8 from `$KIT/base.md`. A failing line: its two named changes (plan §7), measured.
5. Run **M5**'s list. `cargo deny check`; push 3.

**Stop and ask.** A G line fails after its two changes: **(S)**. TE-52 fails: a bug, fixed here; still failing: **(S)**.

**Acceptance.**

- [ ] `sound-export.spec.ts` green on D1; TE-52 and TE-54 recorded; M5's five lines green; push 3 done.

---

# Batch B4 — The choice of track (phases 6 and 7)

## Prompt 346 — The speech signals, the rules, the loudness range

**Effort: High.** **Depends on:** M5.

**Objective.** The product measures the delivery, and the rules pick a mood and a track without the AI.

**Read first.** Plan D-746, D-747, §8 (the signals' constants and the mood bands); `$KIT/sound-path.md`; `PlanWord` (`offcut-api-types/src/plan.rs`), the page's transcript and prosody types; `crates/offcut-plan/src/lib.rs`.

**Do.**

1. `crates/offcut-dsp/src/lra.rs`: `loudness_range(pcm48) -> Option<f32>` (`ebur128` LRA; `None` under 3 s).
2. `crates/offcut-plan/src/signals.rs`: `SignalWord`; `speech_signals(words, duration, loudness_range_lu)` (pace in words a minute of speaking time, pause share over 300 ms gaps, emphasis and pitch shares at 1.5, the loudness range clamped to 0 to 40); `mood_by_rules` (§8's bands); `rules_track(mood, clip)` (a stable hash of the clip id over that mood's tracks in library order); `music_of(answer, signals, clip)` (the AI's known ids, unknown and duplicates dropped, at most 3, else the rules' track); the words for each band ("fast", "few"…) as constants.
3. Workers: `loudnessRange` (`offcut-wasm-core/src/sound_api.rs`, registered in `audio.worker.ts`), `speechSignals` and `musicOf` (`offcut-wasm-render/src/sound_api.rs`); their entries in `protocol-sound.ts`.
4. Tests: `speech_signals` on fixed words, with and without a loudness range; the bands' edges; `rules_track` stable for one id and spread over ten; `music_of`'s fallbacks.
5. **TE-50's rules part:** the 11 shorts (CP 0's five in `$KIT/cp0/round2/`, batch 2's six from `$KIT/cp0/batch2.json`, `replay/`, `runs/`): their signals, with the loudness range from each as-made audio, into `$KIT/te50/signals.json`; the rules' mood against the CP 0 picks; the table into `experiments.md`. One tuning of the bands if under 7 of 11 **(U)**.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `cargo test -p offcut-plan --lib` and `-p offcut-dsp --lib lra` (its inline tests) green; the workers' Vitest green; TE-50's rules part recorded; `gate: ok`.

---

## Prompt 347 — Prompt 4m; its five snapshots

**Effort: Medium.** **Depends on:** P346.

**Objective.** Prompt 4m is prompt 4 plus one paragraph, the library table and the signals block; prompt 4 does not move.

**Read first.** Plan D-749, §11; prompt 4's file (`git grep -n "fn system_prompt_v4"`) and its snapshot test; `music_library.rs`.

**Do.**

1. `crates/offcut-plan/src/prompt_music.rs`: `system_prompt_v4m(cuts)` = `system_prompt_v4(cuts)` (called) + §11's paragraph + the library table generated from `music_library.rs`; `output_schema_v4m(cuts)` = prompt 4's schema with `music: { energy, tracks }` (`tracks` 1 to 3 unique ids of the library's enum); `signals_block(&SpeechSignals)` with the rules' mood ("loudness range: not measured" when `None`).
2. `crates/offcut-plan/tests/catalog_music_snapshot.rs`: `@v4m`, `@v4m-cuts` (each prompt and schema) and `user_message@v4m`: five files. Prompt 4's snapshots unchanged.

**Stop and ask.** Prompt 4's text or schema changes by a byte: **(S)**.

**Acceptance.**

- [ ] The five snapshots written and green; every existing snapshot unchanged (the gate); `gate: ok`.

---

## Prompt 348 — The server: the music answer in the same call

**Effort: High.** **Depends on:** P347; the release's cap (B1's pre-flight).

**Objective.** `/plan` answers a music request with prompt 4m in one call; a request without `music` is answered byte for byte as today; a bad music answer costs nothing.

**Read first.** Plan D-750, D-746, §15.4, §17; `server/src/plan/route.rs` (the request's checks, `texts_by_catalog`, the parse and its retry, where `PlanResponse` is built; lines added only), `parse.rs`, `deepseek.rs`, `plan/mod.rs`, the route tests.

**Do.**

1. `server/src/plan/music.rs`: `texts_for(catalog, cuts, music, before)` (prompt 4m and the user message with `signals_block`, the signals computed by `speech_signals` from the request's words and `loudness_range_lu`); the music parse: takes `music` out of the answer, sets `music: null`, and returns the rest to today's parse; lenient: a missing, null or malformed object gives `None` and never a retry note, a second call or `PlanInvalid`; unknown and duplicate ids dropped, at most 3, empty gives `None`.
2. `route.rs` (lines added only): `music` accepted only with `catalog: 4` and `library == MUSIC_LIBRARY`, else the 409 `PlanCatalog`; one call to `music::texts_for` when `music` is present; `PlanResponse.music` set where the response is built. `plan/mod.rs`: `mod music;`.
3. Route tests (new): a request without `music` byte for byte as today (catalog 2 and 4, with and without cuts) against captured answers; a music request gets prompt 4m; a wrong library gets a 409; a good plan with a garbage `music` gives 200, the same plan, `music: None` and exactly one provider call.
4. **TE-50's AI part** (real calls, within the release's cap; the ledger before and after): prompt 4m on the 11 shorts (their stored transcripts and `$KIT/te50/signals.json`): valid ids, the mood against the CP 0 picks; each 4m plan against the recorded prompt-4 plan of the same short (`$KIT/cp0/round2/plans/`; batch 2's in `$KIT/cp0/replay/`, `runs/`): kept count, kinds, first-try parse, answer time; the prompt's size against prompt 4's. One paragraph change if it fails **(U)**. At the cap or without credit: the replay or the fake, each "real call owed".

**Stop and ask.** A request without `music` differs by one byte: **(S)**. Prompt 4m makes the edit plan worse after one paragraph change: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-api --test <the plan route's test files>` green (Postgres on 9000); TE-50's AI part recorded with its costs; `gate: ok`.

---

## Prompt 349 — The client: the request, the record, the defaults. **Milestone M6**

**Effort: High.** **Depends on:** P348.

**Objective.** With `music` on, every plan request carries `MusicAsk`; the suggestion is the default; the signals are kept whatever the plan's outcome; both switches start on and are remembered.

**Read first.** Plan D-748, D-751, D-753, F-2; `web/src/usecases/request-plan.ts`, `choose-plan.ts` (the write condition), `plansRepo`, the clip record's repo, the prefs repo (how `look-defaults.ts` remembers), the fake API's plan answer.

**Do.**

1. The request: with `music` on and catalog 4, `music: { library: MUSIC_LIBRARY, loudness_range_lu }` (`loudnessRange` on the audio P329 named); on a 409, or a 400 to a request that carried `music` (an API without V6.7 refuses the unknown field), once more without `music`, then today's catalog fallback.
2. `PlanRecord.music?: MusicAnswer`, written only where a record is written today. The clip record's `speechSignals?` (through `speechSignals`), written with `music` on whatever the outcome; a clip made before V6.7 computes them on first need from its stored transcript and voice program, or takes the rules' "steady" hashed by clip id.
3. `sound-defaults.ts`: a new clip's `Sound` from the remembered switches (both on by default, F-2); the suggestion from `musicOf`. "Back to recommended" turns both on.
4. The fake API answers a music track for a music request.
5. Vitest: the request with and without the flag; the 409 and 400 downgrades; no plan record where none is written today; the signals on the clip record when signed out and on a timeout; the defaults and their memory; a pre-V6.7 clip.
6. Run **M6**'s list (its browser line is M7's).

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The Vitest files green; M6's four lines green; `gate: ok`.

---

## Prompt 350 — Sources with their own music; `sound-plan.spec.ts`; push 4. **Milestone M7**

**Effort: High.** **Depends on:** M6; B4's pre-flight (film clips; TE-51's fallback).

**Objective.** A source that already has music gets none, and the choice of track works end to end in the browser.

**Read first.** Plan D-763, D-764, §8 (the bed detector's constants), §16 (TE-51); `$KIT/sound-path.md`; the clip record's repo.

**Do.**

1. `crates/offcut-dsp/src/bed.rs`: `bed_of(pcm48, words)`: gaps between words of at least 200 ms, their level against speech and their tonality (`BED_NEAR_DB`, `BED_SHARE`, `BED_FLATNESS`); `SoundBed`.
2. `bedOf` in `offcut-wasm-core/src/sound_api.rs`, `protocol-sound.ts` and `audio.worker.ts`; called, **only with `music` on**, on both paths where P329 found the source sound (one import and one call in the pipeline's file at most); the clip record's `soundBed`, left out while unknown; a clip made before V6.7 reads `Quiet`.
3. A clip read as `Music` starts with `Sound.music` off (the default of P349 reads it).
4. **TE-51:** `bed_of` on `two-80lpa` (`Music`), the `tar-*` shorts (as B4's pre-flight decided), the `us-*`, `mov-*`, `hk-*` sources (`Quiet`); thresholds tuned once **(U)**; if a source is still wrong, the pre-flight's fallback, reported.
5. `web/tests-e2e/sound-plan.spec.ts` on `dist-sound` (rebuilt once): the plan request carries `music`; the fake answers a track; the clip's suggestion and the export's `musicId` use it (read through the development hook); a `Music` clip's music is off.
6. Run **M7**'s list. `cargo deny check`; push 4.

**Stop and ask.** TE-51 fails and the pre-flight gave no fallback: **(S)** (it touches F-6).

**Acceptance.**

- [ ] `cargo test -p offcut-dsp --test bed` green; TE-51 recorded; `sound-plan.spec.ts` green on D1; M7's four lines green; push 4 done.

---

# Batch B5 — The panel and your own file (phases 8 and 9)

## Prompt 351 — The Music and Sound effects rows. **Milestone M8**

**Effort: High.** **Depends on:** M7.

**Objective.** The person sees the sound, changes it in one click, and each change is one undo step.

**Read first.** Plan §12, D-764, F-2; `web/src/ui/components/EnhancePanel.tsx` (lines added only) and its test; the edit store's undo; an existing `copy/` file and its test (the pattern).

**Do.**

1. `web/src/copy/sound.ts`: every word of §12; a Vitest holds every §12 string in it and no literal in `SoundRows.tsx` (`check-copy-codes.mjs` covers only error codes).
2. `web/src/ui/components/SoundRows.tsx`: **Music** (switch; the track's label and "suggested"; **Change**), the list grouped Calm, Steady, Upbeat with the suggestions first and "Your own music file…" last (the import arrives in P352: the item is there, disabled, until then); **Sound effects** (switch). The states: getting the music, could not be downloaded, already has music, your track is gone. Each change sets `Sound` through the edit store (one undo step) and calls `swapStereo`; the switches are remembered.
3. `EnhancePanel.tsx` renders `SoundRows` only with `music` on (one import, one line).
4. "What we changed": the summary's music lines in the export's summary view (`copy/sound.ts`).
5. Vitest: each switch and a track change is one undo step; the switches remembered; the states' words; the panel without the flag unchanged (its existing test passes as is).

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The Vitest files green, the copy test included; M8's three lines green; `gate: ok`.

---

## Prompt 352 — Importing your own file

**Effort: High.** **Depends on:** M8.

**Objective.** A person's own music file is decoded once, kept on the computer, and never named.

**Read first.** Plan D-761, D-762, §8 (the own-file constants), §16 (TE-55); `web/src/persistence/db.ts` (the openers of structures 3 and 4; lines added only), a structure-4 repo (the pattern); `decode.ts`.

**Do.**

1. `web/src/usecases/import-music.ts`: `OWN_MAX_MB` 40, `OWN_MAX_MIN` 15 (read from an `<audio>` element's metadata before decoding), `OWN_MIN_S` 5, `OWN_KEEP_S` 180; decoded once (`decode.ts`); the first 180 s kept as stereo float PCM in OPFS `music/<id>/pcm48s.f32` (`id` = 16 hex of its SHA-256); its body loudness after the EQ over the whole kept PCM. Before the write, the room is checked (`navigator.storage.estimate`, as the export's room check does): too little gives §12's "not enough space" words. Each refusal with its words from §12.
2. `db.ts`: the structure-5 opener beside 3 and 4 (lines added only). `web/src/persistence/music-tracks-repo.ts`: `musicTracks` (id, duration, loudness, date added; **never the file name**), its only caller.
3. **TE-55** (the kit derives the files, §1A): mp3, m4a, wav, ogg, flac of 3 minutes, a 15-minute mp3, a mono, a 6-channel and a 44.1 kHz file: import time, peak memory, channel mapping, on D1, into `experiments.md`. Lower `OWN_MAX_MIN` if needed **(U)**.
4. Vitest: each limit; the stored row has no name; a build without the flag never opens structure 5 (the migration test); the OPFS file's id.

**Stop and ask.** A tab goes above 1.5 GB at the limits: lower `OWN_MAX_MIN` **(U)**; still above: **(S)**.

**Acceptance.**

- [ ] The Vitest files green; TE-55 recorded; `db.ts` changed by added lines only; `gate: ok`.

---

## Prompt 353 — Your own file in the mix, the list and the privacy case

**Effort: Medium.** **Depends on:** P352.

**Objective.** Your own file plays and exports as a library track does, can go missing safely, and is removed with your data.

**Read first.** Plan D-739, D-753, D-762, §12; `sound-program.ts`, `SoundRows.tsx`, the clear-data and delete-account paths (`git grep -n "clearData\|deleteAccount" web/src`).

**Do.**

1. `soundProgramOn` reads a `TrackRef::Own` from OPFS and fits it by time (`fit_own`); `musicId` `own:<sha16>`.
2. The list's "Your own music file…" opens the import; own tracks listed "Your track 1 (2:31)".
3. A missing own track (data cleared, another profile, OPFS evicted): the suggestion is used; the row and the summary say "Your track is no longer on this computer".
4. Clearing data and deleting the account remove `music/` and `musicTracks`.
5. The privacy case is written into `sound-panel.spec.ts` (P354): every request during an import and an export with the file recorded; none carries the file's bytes or name.
6. Vitest: the own track in the mix; the missing track; clearing removes it.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The Vitest files green; `gate: ok`.

---

## Prompt 354 — `sound-panel.spec.ts`; CP 1; push 5. **Milestone M9**

**Effort: High.** **Depends on:** P353; real calls within the release's cap.

**Objective.** The panel and your own file work in the browser; the founder hears the product.

**Read first.** Plan §18.2 (CP 1), D-720; the runner's checkpoint rules; `sound-export.spec.ts` (its helpers).

**Do.**

1. `pnpm build:e2e:sound` (once).
2. `web/tests-e2e/sound-panel.spec.ts` on `dist-sound`: the two switches and a track change (each one undo step); the switches remembered across a reload; an own file (a kit-derived mp3) imported and exported, its summary "Your music added"; the privacy case (P353); a clip read as `Music` shows its row's words.
3. **CP 1** (`C:/Users/Mayan/v6.7-review/cp1/index.html`), everything from `dist-sound` and the real product: 8 shorts with music and sounds (CP 0's five, their plans replayed from `$KIT/cp0/round2/` through the fake API and the AI's choice of track through real prompt-4m calls, a `two-80lpa` short with no music added, a short with an end card, a short with your own file). Facts first: TE-50's table, TE-52's, TE-53's summary, G-8 to G-10. Then at most 10 questions per plan §18.2, each with the recommended answer: the AI's track against the rules' (blind A/B on 2 shorts); the music level after F-9 (yes/no at a timestamp); each cue mapped by analogy (`ListReveal`, `StepTracker`, `Timeline`, `Checklist`) at its timestamp where a short has one; the end card's whoosh; your own file's fade; the source with its own music. The blind key in `$KIT/cp1-key.json`. At the cap: the rules' track, "real call owed".
4. Run **M9**'s list. `cargo deny check`; push 5. The batch report with CP 1's exact questions. The entry ends "CP 1 answer pending".

**Stop and ask.** An export fails a verifier check: **(S)**.

**Acceptance.**

- [ ] `sound-panel.spec.ts` green on D1; CP 1's page opens and plays; M9's four lines green; push 5 done.

---

# Batch B6 — Part T: the 14 December findings (phase 10)

**Every prompt of this batch** reads plan §13's row and the report's finding (`sh2clips/v6.7-findings-2026-12-14.md`, its §1 by `grep -n` for the finding, and its contact sheet in `v6.7-findings-2026-12-14-sheets/`); fixes it **by a new entry chosen only for clips with a look** (D-765), never by editing an old entry; measures before and after with the lab (`$LAB`) on the founder's sources (the AV1 roadmap `OFFCUT_AV1_LONG`, `two-80lpa`), their Director and plan answers replayed from P329's `$KIT/replay/<source>/` through the fake API so the same shorts are made before and after, each named case found through `$KIT/replay/cases.md`, and checks the frames; is its own commit (a revert point); lists every V6.6b golden, look spec or test it changes in `docs/v6.7/goldens-changed.md` with its reason, in the same commit; adds its case to `web/tests-e2e/look-findings.spec.ts` (the spec, and the look suite whole, run once, in P362). **Stop and ask, every prompt of B6:** the fix needs the Director's frozen code, a V6.5.1 golden, or a new model or runtime: that finding **(S)**, reported; the others go on.

## Prompt 354a… — CP 1's changes

Only if CP 1's answer names a change: record the answers in plan §18.2 and V6 CL; each change is its own prompt (`P354a`, `P354b`…), with its tests and the gate, before P355. A change to a §8 or §9 value is its one-line constant and the test that pins it.

---

## Prompt 355 — F1: "Export all" waits for each short's framing

**Effort: High.** **Depends on:** CP 1 answered.

**Objective.** No short of "Export all" goes out letterboxed.

**Read first.** Plan §13 (P355); `web/src/usecases/frame-clip.ts` (668 lines: `readWholeForExport`, the `opened` mode; one import and one call at most), `export-shorts.ts` (`runBatch`).

**Do.** A new entry beside them: an export of a short with no stored framing path reads its framing first, as for a `partial` path; "Export all" waits until each short's framing is stored. Its Vitest. The founder's case measured: drop the roadmap file and press Export all at once; every short framed (face height p50 at least 0.3).

**Acceptance.**

- [ ] The Vitest green; the case measured before and after; `gate: ok`.

---

## Prompt 356 — F2: a shot with faces is never framed on none

**Effort: High.** **Depends on:** P355.

**Objective.** A two-person wide shot is never framed on the empty wall.

**Read first.** Plan §13 (P356); `build_path_look` and the QT6/QT7 rules (`git grep -n "build_path_look"`), `shape_frame.rs` (its refusal).

**Do.** A new entry for look clips: in a shot whose source frames have faces, the crop never holds none; it takes the larger or nearer face, or the whole frame on blur under QT7's rule for two similar faces; a shape frame never opens on a crop without a face. Its Rust tests. `two-80lpa`'s short `0028`: a face in at least 90% of samples (was 0%).

**Acceptance.**

- [ ] The tests green; `0028` measured; V6.5.1 goldens unchanged; `gate: ok`.

---

## Prompt 357 — F5: no highlight pill on a word not yet shown

**Effort: Medium.** **Depends on:** P356.

**Objective.** The highlight pill is never drawn empty.

**Read first.** Plan §13 (P357); the preset's reveal in `captions_draw.rs` or `kinetic.rs` (`git grep -n` for the pill).

**Do.** A new entry for look clips: the pill drawn only on a word already shown; it moves with the word's reveal, never ahead. Its Rust tests. Roadmap short 6 at 5.4 s: no zero-width pill.

**Acceptance.**

- [ ] The tests green; the case measured; every V6.5.1 golden unchanged; `gate: ok`.

---

## Prompt 358 — F8a: no black or textless open; speech within 150 ms

**Effort: High.** **Depends on:** P357.

**Objective.** A short does not open on black or on a textless source card, and its first word starts within 150 ms.

**Read first.** Plan §13 (P358), D-765, DC-39; the short's assembly start under the look (`git grep -n` for where a short's start is set from its parts).

**Do.** A new entry for look shorts: the start moves to the first frame with a face or speech; the first word starts within 150 ms of the start. **This changes those shorts' audio as well as their picture (DC-39):** the entry names the shorts it moved. Its tests. `0016-5`: no black frames at the start; `0030`: speech by 0.15 s. F8's two Director cases (`0016-2`, `0026`'s second line) are reported only (D-767).

**Stop and ask.** It needs the Director's frozen code: **(S)** (the batch's rule).

**Acceptance.**

- [ ] The tests green; both cases measured; `gate: ok`.

---

## Prompt 359 — F8b: the hook title always there, clear of the eyes, readable

**Effort: High.** **Depends on:** P358.

**Objective.** Every short with a look shows a readable hook title that never covers the eyes.

**Read first.** Plan §13 (P359); `hook_title.rs`, its placement, D-503's hook.

**Do.** New entries for look clips: every short shows a hook title; it stays clear of the eyes after the opening zoom; on a light frame it gets a dark panel. Its tests. `0005`: `text_covers_eyes` 0 s; `0016-6`: title contrast at least 4.5:1.

**Acceptance.**

- [ ] The tests green; both cases measured; `gate: ok`.

---

## Prompt 360 — F6: Silk readable

**Effort: Medium.** **Depends on:** P359.

**Objective.** Silk reads at a glance.

**Read first.** Plan §13 (P360); `stack.rs` (`STACK_MIN_SCALE`), `kinetic.rs` (Silk is V6.6b's own).

**Do.** A floor on a small word's size (`STACK_MIN_SCALE` up), a heavier weight, the trail on the newest word only. `STACK_MIN_SCALE` is V6.6b's own and Silk is drawn only with `finished_look`, so it is raised in place as a declared change (D-765, DC-39); `tests/stack.rs`'s assertions on it, and Silk's goldens and look specs that change, are each listed in `goldens-changed.md`. Roadmap short 5: the smallest word at least 28 px at 720p; no ghost under the next word.

**Acceptance.**

- [ ] The tests green; the case measured; `gate: ok`.

---

## Prompt 361 — F3: the source's own subtitles covered by the caption panel

**Effort: High.** **Depends on:** P360.

**Objective.** Captions are never shown twice over the source's burnt-in subtitles.

**Read first.** Plan §13 (P361), F-7; the vision pass's entry (`git grep -n` for the vision pass of V6.5), the caption placement.

**Do.** A new measure beside the vision pass: text burnt into the source's lower band (edge density over the shot, measured once per clip); the caption block moves over it on the opaque caption panel, so it covers it (a new entry for look clips). Its tests. The three PhonePe shorts: no source subtitle visible; `outside_safe_zone` hits from source text 0. G-7's time recorded (the measure runs in preparation).

**Stop and ask.** It needs a new model or runtime: **(S)** (the batch's rule).

**Acceptance.**

- [ ] The tests green; the three shorts measured; `gate: ok`.

---

## Prompt 362 — F7 (with the founder's yes); `look-findings.spec.ts`; push 6. **Milestone M10**

**Effort: High.** **Depends on:** P361; B6's pre-flight (F7's yes).

**Objective.** "4000 rupees" reads "₹4,000" (if the founder said yes); every fix of part T is proven in the browser.

**Read first.** Plan §13 (P362), D-42 (by `grep`); `crates/offcut-text/src/normalize.rs` (D-42's rule); the cases P355 to P361 added to `look-findings.spec.ts`.

**Do.**

1. **Only with the founder's yes:** a new entry for look clips in `normalize.rs`: a three-digit word right after a number word in the same sentence continues that number, as a comma group does; never a money amount of 0 made from "000". Its tests; every V3 normalization test unchanged. `0026` at 3.1 s: "₹4,000". Without the yes: reported only.
2. `pnpm build:e2e:look` (once); `web/tests-e2e/look-findings.spec.ts` on `dist-look` (`e2e:media:look`'s project): one case per fix built; then `e2e:media:look` whole on the same build (B6 changed code under V6.6b's look specs; `look-identity`'s stored-record check included). Tell the founder the time first; detached.
3. Run **M10**'s list. `cargo deny check`; push 6.

**Stop and ask.** None beyond the batch's rule and the SAB.

**Acceptance.**

- [ ] `e2e:media:look` green on D1, `look-findings` included; M10's five lines green; push 6 done.

---

# Batch B7 — Proof and safety (phase 11)

## Prompt 363 — The speed gate, three arms

**Effort: High.** **Depends on:** M10.

**Objective.** Speed does not get worse (the founder's requirement 5).

**Read first.** Plan §7 (whole); `$KIT/base.md`; the harness.

**Do.** Tell the founder the time first. `pnpm build:e2e:sound` (once: B6 changed code since P354; `dist-look` is P362's, unchanged); the `v6.6b` build on port 4176 from P329. All six lines of §7 in three arms (`v6.6b`, `music` off on `dist-look`, `music` on on `dist-sound`), each run alternated as the harness does, detached, logs in `$KIT/logs/`. A failing line gets its two named changes (plan §7), each measured, each its own commit. The table into V6 CL and `experiments.md`.

**Stop and ask.** A line fails after its two changes: **(S)**.

**Acceptance.**

- [ ] §7's six lines pass in three arms, or the stop is reported; `gate: ok`.

---

## Prompt 364 — The safety audit

**Effort: High.** **Depends on:** P363.

**Objective.** Plan §15, line by line, as a table of proofs.

**Read first.** Plan §15 (whole); the gate's lists; `sound-identity.spec.ts`.

**Do.**

1. **15.1:** the gate's frozen and golden checks (`gate: ok`); `goldens-changed.md` lists only V6.6b goldens, each with its prompt.
2. **15.2** (first rebuild only the builds P363's commits changed): `program_identity.rs`, `program_held.rs`, `limiter.rs` unchanged; `mix_program`'s identity test; `sound-identity.spec.ts` on today's `dist-look` and `dist-sound`; **against the `v6.6b` build on port 4176:** a clip without a look and a look short whose start F8a did not move export the same audio packets as on `dist-look`; F8a's moved shorts listed (DC-39).
3. **15.3:** `stored_compat` green; the stored fixtures open on `dist-sound`.
4. **15.4:** P348's byte-for-byte case green; the new case comparing prompts 2, 3 and 4 with their snapshots.
5. **15.5: the property tests, written here and kept:** `crates/offcut-scene/tests/sound_lists.rs`: 200 seeded plans over the labelled clips, each built, `sound_cues` never gives a cue outside the program; `crates/offcut-dsp/tests/mix_lengths.rs`: `mix_program` over 200 seeded lengths and cue lists, with the shortest track, always returns the voice's length (`offcut-scene` does not depend on `offcut-dsp`).
6. **15.6:** the roll-back: records written by `dist-sound` (a `Sound`, a plan record with `music`, `soundBed`, `speechSignals`) open on `dist-look`: the clip plays and exports its voice as V6.6b did. The same records on the `v6.6b` build: record what happens (its readers ignore unknown fields, **read**).
7. The table in V6 CL: one row per line of §15, its proof, its result.

**Stop and ask.** Any row is red: **(S)** before CP 2.

**Acceptance.**

- [ ] The table is in the entry, every row green; `sound_lists.rs` and `mix_lengths.rs` green.

---

## Prompt 365 — The CP 2 page

**Effort: Medium.** **Depends on:** P364 green; real calls within the release's cap.

**Objective.** One page from which the founder decides the merge.

**Read first.** Plan §18.2 (CP 2); the runner's checkpoint rules; CP 1's answers.

**Do.** `C:/Users/Mayan/v6.7-review/final/index.html`: facts first (§7's table; §15's table in plain words; what CP 1 changed; each part-T finding's measure before and after); part T's before and after at each finding's timestamp (the `v6.6b` build against this one, the same replayed shorts from `$KIT/replay/`); 6 whole shorts exported by `dist-sound` from the real product with everything on (about 10 real calls; at the cap the rules' track, "real call owed"); at most 10 questions: each finding fixed (yes/no at its timestamp), two blind pairs (the same short from the `v6.6b` build and from this one: "which would you post?"), "merge?". Recommended answers beside each; any blind key in `$KIT/cp2-key.json`. The entry ends "CP 2 answer pending".

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The page opens and plays; nothing on it comes from a build that is not the product's.

---

## Prompt 366 — Copy-back, the broad runs, `cargo deny`, the PR; push 7. **Milestone M11**

**Effort: High.** **Depends on:** P365; B7's pre-flight (the broad runs' cut).

**Objective.** The specs say what was built; everything is green once; the PR is ready for the founder.

**Read first.** Plan §20, §19, §14 ("Run once"); the build plan's M11.

**Do.**

1. **Copy-back (plan §20):** TS, PS and BP, section by section, as built; DC-34 to DC-40 into TS §41.2; every "As read" note folded in; Setup's notes under TS §47, §47.1 and BP §8A.7 replaced by the text. `docs/v6.7/experiments.md` holds every result.
2. **The broad runs, once each, detached, logs in `$KIT/logs/`,** as plan §14's "Run once" lists them and B7's pre-flight cut them: `cargo test --workspace` (with `.env`), full Vitest, `pnpm e2e`; `e2e:media:sound` except `sound-identity` (run in P364); `e2e:media:look` not again (run whole in P362; again only if code under it changed after); `flags-identity` on `dist` and `dist-flags`; `enhance-panel` on `dist-flags`; the listed specs of `media` (with `image-parity`: the render wasm changed), `media-flags` and `media-vision`. The builds each needs, once. Counts against the floor (Setup's CI run, never below Entry 284's) for the runs kept.
3. `cargo deny check`; the gate; run **M11**'s list.
4. Push 7. The PR's body gets the build plan's §1 table with its ticks and the exit checklist; it stays a draft until the founder's CP 2 answer. The batch report: what the founder does next (CP 2, mark ready, merge), the Close's steps, and every run not run, listed.

**Stop and ask.** A run is red and the cause is not this release's last prompts: check it at the base first; a failure that is at the base too is recorded, never hidden; a failure of this release is fixed here. A count below the floor for a run kept: **(S)**.

**Acceptance.**

- [ ] Every run green; M11's four lines green; push 7 done; plan §19's list ticked but its last line.

---

# Close — CP 2's answer, the merge, the variable, the live checks, the tag

**The founder types `Run Close`** after answering CP 2.

1. Record CP 2's answers in plan §18.2 and V6 CL. A change it names is `P365a…`, with its tests and the gate; then one more push and its CI, read before the next step. `cargo deny check` before asking for the merge.
2. **The founder** marks the PR ready and merges. Read the `main` run (changes, ci, e2e-media, deploy-api, deploy-web) to green; one re-run for known issue 11.
3. **Only then** `music` joins the GitHub variable `OFFCUT_FEATURES_ON` (the founder's; the agent's only at the founder's word for that one change); `deploy-web` is re-run and read.
4. **Live checks:** `/api/v1/healthz` names the merge commit; the live bundle's two flags objects are both listed and the built one has `music:!0`; `check-headers.mjs`; on the live site, signed in (in the founder's own browser): a long video made into shorts plays with music and sounds; the Music row shows the suggestion and a track change is heard; one export downloads and passes `verify_mp4.py`; one own file imports and exports; a tab opened before the deploy still gets its plan without `music`.
5. **If anything is wrong live:** the flag off first (remove `music` from the variable, re-run `deploy-web`), then diagnose. Never an older build (plan §15.6). Part T's roll-back is a revert of its commit.
6. The base worktree `$KIT/base-v66b` and its target folder removed (`git worktree remove`). The tag `v6.7` on the merge commit at the founder's word; the closing entry on `v6.7-build` (it reaches `main` with the next merge); memory updated.
