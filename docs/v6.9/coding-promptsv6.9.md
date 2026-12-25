# Offcut V6.9 — coding-promptsv6.9.md (Setup, Prompts 418–456, Close)

Source documents: `docs/v6.9/v6.9implementation.md` (the plan, draft 5, the final draft: **§n**; decisions **D-900 to D-951**, D-954 to D-979 free; the founder's answers **AB-1 to AB-31**; declared changes **DC-61 to DC-72**; open questions **O-1 to O-6**) and `docs/v6.9/v6.9buildplan.md` (the build plan, **BPn**: batches **B1 to B6**, milestones **M0 to M7**, the stops agreed in advance). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (Entry 461 is Setup's). Written 2026-12-24 against the code at `v6.8-build` = `389cdac`. Every file and line the prompts name was opened by the three audit rounds (`reports/v6.9-audit-1.md` to `-3.md`, outside the repo).

**How to use.** The founder types `Run B1` to `Run B6`, then `Run Close`; `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the V6.9 runner, outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch, in its first ten minutes:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed; ask them **all at once, as clickable options** (the recommended one first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order **without stopping**.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5.2; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Tests are lean, and run once (plan §14).** Per prompt: the new tests, and the existing tests of each existing file changed, by test file; the type check and the linter of the touched package. The browser specs of this release run where a prompt says. **Not run:** anything "to be sure"; a suite whose inputs did not change since it last passed; a rebuild of a `dist*` whose code is unchanged; the base's browser suites, except in P421 and P455. A check that fails is fixed, never skipped; no test is weakened.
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
KIT=/c/Users/Mayan/v6.9-review/kit           # durable: handoff.md, session-answers.md, inventory.md, base/, te67/, te69/, te70/, te72/, trial-rows/, trial-pick/, harness/, stack/, logs/
BASE=$(cat $KIT/base.txt)                    # written by Setup: the commit v6.9-build starts from (389cdac)
git branch --show-current                    # v6.9-build, always
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad (throwaway); **anything a later batch needs goes in `$KIT`**. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r`; ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext`; never edit a script while it runs; before a Rust build check C: has at least 10 GB free.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; code by `grep -n` for the symbol then a ranged read. Never read the specs, the plan, the changelog or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file and §6 every new name.
3. **The line numbers in the plan and in these prompts are the base's** (`389cdac`). After an earlier prompt added lines to a file they have moved: find the place by the symbol or the text the plan names, never by the number alone.
4. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
5. **Precedence.** The founder's requirements (plan §1.6) and AB-1 to AB-31, then D-900 to D-979, bind, also where they refine TS, PS or BP. Otherwise TS wins over the plan, and PS over both.

**During implementation**

1. Only this prompt's scope. **Requirement 7: a prompt that finds itself building something the plan does not name leaves it out.** A new file under `crates/`, `server/`, `web/`, `scripts/` or `fixtures/` needs its TS §5 row in the same commit.
2. **New behaviour goes into new files.** An existing file changes only if plan §15.2 lists it, by added lines. A removed or changed line needs its `ALLOW` pattern citing its D- or DC-number, in the same commit; plan §15.2's second table names them all. Any other needs a D-number (D-954 on) in the plan and the entry first (BP4).
3. **Closed crates** (no line, no new file): `offcut-render`, `offcut-scene`, `offcut-dsp`, `offcut-mp4`, `offcut-detect`, `offcut-text`, `offcut-entitlement`, `offcut-vision`, `offcut-wasm-core`. **Frozen:** every golden, snapshot, fixture, spec and test at `$BASE`, beyond the named classes of plan §15.2 (the mechanical class; `migration_rollback.rs:49-83`). **The editor is closed too:** no line of `review-update.ts`, `clip-store.ts`, `scene_api.rs`, `pipeline-steps.ts` or the time map. `import-link.ts` is not touched.
4. **With the flag off, nothing of the control is fetched, computed, written or offered.** `FEATURES` is read at run time, so the bundler removes nothing by itself: **an old file reaches a new use case or store only by `await import()` inside `if (FEATURES.shorts_control)`, and a new component only by `lazy()`** (as `run-source-pipeline.ts:374` and `LongPage.tsx:38-42` do today). The one exception is `copy/meter.ts`, loaded with the flag off on purpose. The two fixes have no flag.
5. **With the meter off, the server is today's:** the ask header is not read, the new route is not registered, no log line names the meter, and nothing is written to the two new tables. An on-state test never reads the variable: its first line is `meter::install(true)`, in its own test binary.
6. **A failure of this release falls back to today's behaviour (plan §15.5).** The meter's reads and writes of a person's row are best effort: an error is logged by its kind and never fails a request. A wish the AI cannot answer ends on the empty ready list, never on `failed`, never with invented shorts.
7. No source file over 700 lines above its test module; plan §1A lists the ones with almost no room. Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. `cargo fmt` before every commit that touches Rust. After a change under `web/tests-e2e`: `pnpm exec tsc --noEmit -p tests-e2e/tsconfig.json` in `web/`.
8. User-facing text only in `copy/control.ts` and `copy/meter.ts`, taken from plan §12. **No use case imports `copy`:** use cases return numbers and reasons, and the components word them. Every tuned number is a named constant in the file the plan names (`meter.rs`, `wish.rs`, `shorts_asked.rs`, `shorts_pick.rs`). A temporary file is `zz-…`/`zz_…` and is deleted, or kept in `$KIT`, before the gate.
9. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.local`, `.env.deploy`, a token or a key; never `cat` those files; never source `.env.deploy`. A provider's key is read by name inside the kit's server process only, never echoed, and only where the pre-flight's answer allows it (BP4).
10. **Privacy (plan §15.4).** The typed wish (the topic, the free text) is in no log line, no server store and no analytics body. The ask id is in no log line. No real video's link, ID, title or words in the repo; the founder's three videos and their topics stay in `C:/Users/Mayan/v6.9-review/videos/`.
11. **Real calls only where a prompt says** (requirement 9; plan §16): DeepSeek in P432 (at most $0.24), P443 ($0.35) and P448 ($0.07); DeepInfra's transcription in P432 and P443 (at most $0.09 together, about 7 hours). **$0.75 in all.** The local ledger (`$KIT/stack/ledger.sh`) is read before and after each experiment, and the entry lists the calls with the running total. At a budget, or without credit: that experiment stops, recorded answers, "real calls owed".
12. **After any new database query** (P423 to P427, P429): migrate the local database, then `cd server && cargo sqlx prepare -- --all-targets`, then `SQLX_OFFLINE=true cargo check -p offcut-api --all-targets`; the new files of `server/.sqlx/` are committed with the prompt. CI compiles without a database.
13. **No new dependency,** in Rust, in the page or in the tests (plan §3). **Ask before installing anything.**
14. The study folder (`sh2clips/old_project_study_editor/`) is not needed by any prompt and is never named outside `docs/`. `offcut-helper-yt/` and its kit are never edited.
15. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`, anything from `$KIT`, or a video. Long runs detached, logs in `$KIT/logs/`, read from a tail; no foreground command over 10 minutes. Independent parts run side by side, as long as the machine is not what is being measured. Stop only programs the session started, by their process id. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
16. **Builds:** `dist-control` only through `$KIT/harness/build-keyed-control.sh`; a keyed build's variable is unset afterwards (the gate checks). The flag-off build is made by the one command P418 writes into `$KIT/handoff.md`. `pnpm build` (production) only in P452 and P455.
17. **Branch.** Commit on `v6.9-build` only; push only where the prompt says, after `cargo deny check`. Never push `main`, force-push, merge, tag, or change Render, Vercel, GitHub variables or provider settings. Before a push, read `gh repo view --json visibility`: on PUBLIC push; on PRIVATE leave the push to the founder's public window and say so (BP4).

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision in the plan. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then point 3's tests; then `bash scripts/v69-gate.sh > $SCRATCH/gate.txt; echo $?` (the exit code read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. Add an entry of **about 25 lines** to V6 CL in the same commit: what changed, differences from the plan, the DC lines, every `ALLOW` pattern added and its number, real calls with the totals, the tests run with their counts, the milestone's lines where the prompt ends one, "Batch: B<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Commit `V6.9 P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>`.

---

# Batch B1 — The two fixes

## Setup — The branch, the gate, the kit. **Milestone M0**

**Effort: Medium.** **Depends on:** B1's pre-flight.

**Objective.** `v6.9-build` holds these documents; the gate is one script; the kit exists and says what it really holds; the kit's account can make real calls with the meter on.

**Read first.** Plan §1A (the table), D-900, D-904, §15.2 whole, §3; V6 CL's last entry (460); `scripts/v68-gate.sh` (it is the model: read it once, whole); `C:/Users/Mayan/v6.8-review/kit/stack/` by `ls`, then its real-call script and `ledger.sh`, `signin.sh`; `server/tests/common/plan.rs` `make_creator` (how a paying person is seeded).

**Do.**

1. Check the tree: on `v6.8-build` at `389cdac`, only `docs/v6.9/` untracked. `git fetch`; `git switch -c v6.9-build` from `389cdac`.
2. `mkdir -p $KIT/{logs,base,te67,te69,te70,te72,trial-rows,trial-pick,tools,stack,harness}`; write `389cdac` to `$KIT/base.txt`; create `handoff.md` and `session-answers.md` (the pre-flight's answers first). Copy from `C:/Users/Mayan/v6.8-review/kit/`: `harness/` (scripts only), the scripts of `stack/` (no log, no pid file), `tools/gitleaks/`, `replay/` whole, `te50/` (the 11 test shorts' inputs and recorded plans), and the two scripts of `base/` (`compare-lists.py`, `make-shorts.py`), not its results. Check that `te50/inputs.json` holds 11.
3. **`$KIT/inventory.md`: what the kit really holds** (plan §1A row 3). Each long video by a neutral name, its length, and whether its file is on this computer (the labelled ones are in `corpus/long/`); each master transcript; each replay folder with its recorded `/shorts` and `/plan` request bodies and answers, and their sizes. Then, in three lines: which serve P432's 10, 45 and 90 minute requests, and what is missing. No title, link or words of a real video.
4. `$KIT/stack/api-meter.sh`, from V6.8's real-call script: its own log under `$KIT/stack/`, `GIT_SHA=v6.9-kit`, the prices as the kit holds them (0.28 and 0.42), **`AI_METER_ENABLED=true` and `LINK_SOURCE_ENABLED=true` exported by the script itself** (the kit's scripts do not read `.env`), and a local `AI_MONTHLY_CAP_USD` of this month's local ledger plus $0.80. The plan key and the transcription provider's three values (its key, its address, its model's name) are read by name inside the process **only when the pre-flight's answer allows it**; else placeholders. Not started here.
5. **The kit's account is made a Creator in the local database** (port 9000), as `make_creator` does it; the statement kept as `$KIT/stack/make-creator.sh`. TE-69 and TE-70 run with the meter on and pass Free's 3 requests and 5 hours.
6. `scripts/v69-gate.sh` from `v68-gate.sh`: `BASE=389cdac`; branch `v6.9-build`; `ALLOW` empty; **additive** = plan §15.2's first table, file by file, and after it the files that only its second table or the mechanical class names; **closed crates** = SAB 3's nine (`offcut-scene` is closed now: its exception goes); new files in `offcut-plan` only `src/shorts_asked.rs`, `src/shorts_pick.rs`, `src/shorts_prompt_wish.rs`, tests and snapshots; `dist-control` in its private lists and its ignore check; its own name in the study check's exemptions; the runner's first line is `# V6.9 batch runner (Offcut)`. Each list proven once by a scratch change that makes it fail, then undone.
7. `.gitignore` gains `web/dist-control/`.
8. Spec notes, no content moved: TS §45, §49, §52 and PS §12 each get under their heading: "Where `docs/v6.9/v6.9implementation.md` refines this section, the plan binds until P456 copies it back."
9. The floor, without a local run: the counts of the last full CI run on `main`, copied into the entry. `cargo sqlx --version`. `cargo deny check`.
10. V6 CL **Entry 461:** V6.9 opened; the base; the requirements; what is in and out (the chat editing cut, AB-31); DC-61 to DC-72 named; the gate's lists; the inventory's three lines. Commit `V6.9 setup: the documents, the gate, the kit`. No push.

**Stop and ask.** The tree is not as step 1 says: **(S)**. `cargo deny` reports an advisory on the base: **(U)** if a patch bump of that one crate clears it, in its own commit; else **(S)**. `sqlx-cli` does not answer: **(S)** (BP4).

**Acceptance.** M0's four lines in the entry.

---

## P418 — The flag and the test build

**Effort: Medium.** **Depends on:** Setup.

**Objective.** `shorts_control` exists, default off; `dist-control` builds and is served on port 4182; the command for a flag-off build is written down.

**Read first.** Plan D-922, §15.1 point 1; `web/src/config/features.ts` and its test (how `layers` needs `music`); `package.json`'s `build:e2e:layers` and `e2e:media:layers` lines; `web/playwright.config.ts` by `grep -n "LAYERS_\|media-layers\|4181\|FLAG_SUITES"`; `$KIT/harness/build-keyed-layers.sh`.

**Do.**

1. `features.ts`: the member with its doc comment. A build with `shorts_control` and without `long_video` or `director` throws. Tests each way. `features.test.ts`' flag list is the mechanical class: quoted before and after in the entry.
2. `package.json`: `build:e2e:control` = the layers line plus `shorts_control`, into `web/dist-control/`; `e2e:media:control`. `playwright.config.ts`: the `media-control` project (`control.spec.ts` only; it leaves `control-off.spec.ts` out), its server on 4182 started only where the build exists.
3. `$KIT/harness/build-keyed-control.sh`, from the layers one. Run it once; read the built flags object in the bundle and list every flag.
4. Write into `$KIT/handoff.md`: the one command that makes a **flag-off** build of this tree, its folder and the port it is served on. P438, P442 and P455 use it.

**Stop and ask.** None beyond BP4.

**Acceptance.** The features test green; the built flags right; the web type check and linter; `gate: ok`.

---

## P419 — The scroll

**Effort: Low.** **Depends on:** Setup. **DECLARED CHANGE DC-62.**

**Objective.** The Visuals tab's page no longer scrolls into empty space.

**Read first.** Plan D-910, §1A "The scroll"; `web/src/ui/styles/panel.module.css` lines 325 to 365.

**Do.**

1. `panel.module.css:331`: `.extra` gains `position: relative`. Its `ALLOW` row, if the line changes and is not only added, cites D-910.
2. On `dist-control`, in a 674 px high window: on every tab of the editor, `document.documentElement.scrollHeight` equals the window's height, read by one scratch spec (`zz-`), run once and deleted. The numbers for each tab, before and after, go into the entry.
3. One look at the Visuals tab by a screenshot before and after: no control moved.

**Stop and ask.** Another hidden label inside the scrolling box shows the same fault: fixed the same way **(U)**, named in the entry.

**Acceptance.** Every tab's height equals the window's; the two screenshots in `$KIT/base/scroll/`; `gate: ok`.

---

## P420 — The stutter, measured (TE-67)

**Effort: High.** **Depends on:** P418. **The prompt that decides whether the fix is kept. Nothing is committed but the readings.**

**Objective.** Known before the fix is written: which source frame is shown at each output frame, today and with D-908, in the preview and in the export; and that no stored expectation pins a source frame.

**Read first.** `experiments.md` TE-67; plan D-908, §9 whole, §15.2's stutter row; `web/src/workers/render/video-source.ts` lines 120 to 190 and 330 to 355; `export-loop.ts` lines 395 to 415; `preview-loop.ts` lines 60 to 80; `preview-job.ts` by `grep -n "frameAt\|frameAtBlocking\|prefetch"`; `with-assets.ts` lines 105 to 120; the verifier's count of single white frames (`git grep -n "white" -- scripts web/tests-e2e | head`).

**Do.**

1. **The sources,** made with ffmpeg from the test clips into `$KIT/te67/`: 24, 25, 29.97, 30 and 60 fps, each with its frame number burnt into the picture as a block pattern (never `drawtext`); a phone's variable-rate clip from the test clips; a clip with one cut in each of the 9 alignments; a short of three parts; three shorts with an end card, whose last parts end in different thirds of a millisecond.
2. **The reader:** a scratch spec and a scratch call (`zz-` files) that record, for every output frame, the source frame's number read from the picture: in a play of the preview, at a paused still, and from the exported file.
3. **Today's reading,** all sources: the table of `experiments.md`.
4. **D-908 tried in the working tree:** `late-us.ts` with `lateOf(pos, t)`; `#locate` returns `position.at * 1000 + lateUs + 500` when it is given; every call site of §15.2's row passes it. The same reading. The export's time, five runs an arm, taking turns, the middle one read.
5. **The search:** every golden, snapshot, fixture and spec in git that could pin which source frame is drawn (`git grep -n` for frame numbers, picture hashes and pixel expectations under `web/tests-e2e`, `fixtures/` and the crates' tests), each opened and judged. The list, with the reason for each "does not pin", goes into the entry.
6. The tried change is saved as a patch in `$KIT/te67/d908.patch` for P421, then the working tree is restored (`git status` clean but for documents). Delete the scratch files; keep copies in `$KIT/te67/scratch/`.

**Stop and ask.** The search finds a stored expectation that pins a source frame: **(S)** (plan §18.4). TE-67 does not pass with D-908: **(U)**, no fix is kept; P421 runs its steps 7 and 8 only.

**Acceptance.** Both readings in `experiments.md`, each line of plan §9 marked pass or fail; `git status` shows documents only; `gate: ok`.

---

## P421 — The stutter, fixed; the baselines; CP 0; push 1. **Milestone M1**

**Effort: High.** **Depends on:** P420. **DECLARED CHANGE DC-61.**

**Objective.** Every preview and export shows the right frame of the speaker; the base for every later comparison is made from this tree; the founder can see before and after.

**Read first.** Plan D-908, D-909, §9 "The cure" and "The export's cache", §15.1 (its first paragraph and the eight lines), §15.2's stutter row, §14.1's row for the two new test files; `$KIT/te67/d908.patch`; `web/vite.config.ts` lines 70 to 90; `$KIT/base/` scripts and V6.8's `base/README.md`.

**Do.**

1. `web/src/workers/render/late-us.ts`: `lateOf(pos, t)`: the frame's own part (0, 333 or 666 µs) for a moving position, the constant 666 for a held one. `video-source.ts`: `frameAt`, `frameAtBlocking` and `prefetch` take `lateUs` as a second, optional argument (`:134`, `:155`, `:181`); `#locate` (`:336-351`) returns today's value when it is not given. **A caller that passes nothing gets today's value:** the B-roll feed is not changed.
2. Every call site takes its number from `lateOf`: `export-loop.ts:410`, `preview-loop.ts:72`, `preview-job.ts:119`, `:124`, `:202`, `:316`, `:368`, `with-assets.ts:112-114`. Each changed line has its `ALLOW` row citing D-908.
3. `vite.config.ts:81`: `video-source.ts` joins the files the export cache's version is made from.
4. **The new tests** (the two existing test files are frozen): `late-us.test.ts` (a moving position, a held one; with the helper, over the offsets 0 to 99 ms, a 30 fps file gives each frame once; a call that passes nothing gets today's value) and `export-loop.hold.test.ts` (a loop driven with a fake source that records its second argument: every frame of a hold asks with 666).
5. Every `dist-*` folder built again through the kit's harness, one after another, detached. Then the three specs that look at single frames (`preview-sync`, `cuts_applied`, `stitched`), then the older look, sound, link and layers suites, once. A failure is first run at `$BASE`; a known flake is re-run once and recorded.
6. TE-67 read again on the built product (not the patch): its table's final column. The export's time against P420's "today".
7. **The baselines of plan §15.1, from this tree,** into `$KIT/base/` with a short `README`: the drawing lists of every tenth frame of the 11 test shorts and 3 clips; two exports (one clip, one stitched short); a `/shorts` and a `/plan` request's body and the prompts; the main bundle's and the render module's compressed sizes; the IndexedDB versions; the flag-off long page's time to its list (five runs, the middle one).
8. **The CP 0 page,** `C:/Users/Mayan/v6.9-review/cp0/index.html`, outside the repo: the same 10 seconds before and after the fix, side by side, with a cut in it, slowed to a quarter speed beside the normal one; the frame counts under each; **one question, the recommended answer first:** "Does the right one look right?" (yes keeps the fix). The page opened once and its players checked.

**Stop and ask.** P420 did not pass: steps 1 to 6 are left out, the CP 0 page shows today's picture and says that no fix was kept and why **(U)**. A single-frame spec is red because the right frame is now shown where the spec expected the wrong one: **(S)** (the frames' class is expected to be empty). The export is slower by more than 1% after one honest look: **(S)**.

**Acceptance.** M1's lines (BP3), each in the entry. `cargo deny check`; push 1 (it carries `389cdac` too); the draft PR to `main`, titled "V6.9: control over your shorts, the limits, two fixes", its body in plain words, "CP 0 answer pending".

---

# Batch B2 — The meter on the server

## P422 — The switch

**Effort: Medium.** **Depends on:** Setup. **DECLARED CHANGE DC-65.**

**Objective.** `AI_METER_ENABLED` exists, read once at boot, off by default; nothing else asks it yet.

**Read first.** Plan D-911, §3's first row, §6.5 the first three lines of `meter.rs`; `server/src/link_limits.rs` whole (the model: `enabled`, `install`, `enabled_from` at `:78-84`); `server/tests/link_limits_on.rs` (how an on-state test has its own binary); `main.rs` where the link switch is read; the health handler and `HealthResponse`; `render.yaml` by `grep -n "LINK_SOURCE_ENABLED"`.

**Do.**

1. `server/src/plan/meter.rs`: `enabled()`, `install(on)` (only the first call in a process counts), `enabled_from(value) -> Result<bool, ConfigError>`: a value that is neither `true` nor `false` stops the boot. `plan/mod.rs` gains the module line.
2. `main.rs`: read once at boot, beside the link switch. `render.yaml` names the variable without a value.
3. `healthz` gains `ai_meter: true` only while it is on; left out while off, so today's bytes stay. The generated type's closing line is the mechanical class.
4. `server/tests/meter_on.rs`, its own test binary, every test's first line `meter::install(true)`: `healthz` says `ai_meter`. An existing health test proves the off state unedited; if none does, one test in a new `meter_off.rs`.

**Stop and ask.** None beyond BP4.

**Acceptance.** `cargo test -p offcut-api --test meter_on`, the health tests, clippy for the crate; `pnpm gen:types` clean; `gate: ok`.

---

## P423 — The third migration

**Effort: High.** **Depends on:** P422. **DECLARED CHANGE DC-71.**

**Objective.** The two tables exist, with their readers and writers, the account's export and deletion; CI can compile them without a database.

**Read first.** Plan §6.5's SQL (to be copied exactly), D-912, D-918, DC-71, §3's paragraph on new queries, §6.5's last paragraph (the export); `server/migrations/` (the two files); `server/src/db/ai_usage.rs` whole (the model for a month's row; the month at `:30`); `db/mod.rs`; `account/export.rs` by `grep -n "ai_usage"`; `server/tests/account_export.rs` lines 120 to 140 and 245 to 260; `account_delete.rs` by its seed rows; `migration_rollback.rs` lines 40 to 90.

**Do.**

1. `server/migrations/0003_ai_meter.sql`, as plan §6.5 writes it. **Written once: a later change is a `0004`,** because sqlx refuses a file whose checksum changed after it ran. Migrate the local database.
2. `db/ai_asks.rs` and `db/ai_user_spend.rs`: only the reads and writes P424 to P429 need are added by those prompts; here, the row types, a month's read of each, and the lists the export needs.
3. `account/export.rs`: two lists by month, the requests (from `ai_asks`) and the minutes of video (from `ai_user_spend`). **Not the dollars and not the tokens.** Neither list's name holds the word "hash". Each is left out while empty. Deletion needs no line: both tables cascade.
4. `account_export.rs` and `account_delete.rs`: the seed rows and match arms for the two tables (the mechanical class); a new test each: the counts are exported with no dollars, and both tables are empty after the account is deleted.
5. `migration_rollback.rs:49-83` as DC-71 says: the step back forgets versions 2 and 3; the made-up later version becomes 4; the list `[1, 2, 3, 4]`. Its `ALLOW` rows cite DC-71. This one is **not** mechanical: quote the lines before and after in the entry.
6. SAB 12: `cargo sqlx prepare`, the offline check, the new `.sqlx` files committed.

**Stop and ask.** The local Postgres does not take the migration after one honest look: **(S)**.

**Acceptance.** The three touched test files green; the offline check; clippy; `gate: ok`.

---

## P424 — Requests, counted

**Effort: High.** **Depends on:** P423. **DECLARED CHANGE DC-63** (the requests' part).

**Objective.** With the meter on, one answered `/shorts` call is one counted request, under the id the page sends; with it off, `/shorts` is today's.

**Read first.** Plan D-912 to D-915, §6.5 (`meter.rs`'s block; "`/shorts` with the meter on", all seven points), §7.1, §15.2's row for `shorts_route.rs`; `server/src/plan/shorts_route.rs` lines 170 to 260 and 330 to 345; `plan/shorts_quota.rs` whole (`grant()`: the transaction and the lock `count_ask` copies); `server/tests/ai_quota.rs` lines 77 to 155; `server/tests/common/shorts.rs`; `server/tests/transcribe_window_log.rs` (how a log subscriber is installed in its own binary).

**Do.**

1. `meter.rs`: `REQUESTS`, `ASK_SHORTS_MAX`; `Asks`, `AskSeen`, `Allowed`, `asks`, `allows_ask`; `Counted`, `count_ask` (one transaction, the person's row locked, **`what` compared again under the lock**); `used = Σ max(1, calls − 1)`.
2. **The id.** `x-offcut-ask`: 64 lower-case hex characters, anything else 400; no header: a random id made by the server. **With the meter off the header is not read.**
3. **What was asked.** `what` = SHA-256 of the user's id, the source header and the body as the server writes it again (`serde_json::to_vec(&body)`).
4. `shorts_route.rs`, each by the switch (`:178-186`, `:241-248`, `:249-256`, `:336-341`; `ALLOW` rows citing D-911, D-912): before the AI, `asks` in place of the video's grant: `Quota` answers `shorts_quota`, `Reused` answers 400. After the answer: the list cut to its first `ASK_SHORTS_MAX` shorts (the half without a wish; P431 adds `want`), then `count_ask`. `Counted::Refused` withholds the answer as `quota_race` does today; `Gone` ends as today's grant does; an error is logged by its kind and the answer is sent. `x-offcut-source` is still read and checked.
5. `/shorts/allowance` with the meter on answers `{ long_videos_remaining: null, this_source_granted: false }`; `ShortsResponse.long_videos_remaining` is `null`.
6. `meter_on.rs`: a new id counts 1; the same id with the same request 0; a third time 1; the same id with another request is 400, also when only one sentence differs; no id always counts; a malformed id is 400; the 4th (Free) and the 101st (paid) refused; an answer of 25 shorts brings 10; the allowance is `null`.
7. `server/tests/meter_log.rs`, its own binary: the ask id is in no log line, also when `count_ask` is made to fail.
8. SAB 12.

**Stop and ask.** A test of `ai_quota.rs` or `shorts_route.rs` would have to change: **(S)**: the meter off must be today's.

**Acceptance.** `meter_on`, `meter_log`, and unedited `ai_quota`, `shorts_route`; the offline check; clippy; `gate: ok`.

---

## P425 — The ledger per person

**Effort: High.** **Depends on:** P424.

**Objective.** With the meter on, every provider call leaves a deposit first, then its real cost, in the person's row; a refused call gives the deposit back; none of it can fail a request.

**Read first.** Plan D-918, D-951, §6.5 (`spend.rs`'s three methods; the paragraphs "`deposit_for`", "`charge_for`", "`refund_for`", and the one after them), §15.2's rows for `shorts_route.rs` and `route.rs`; `server/src/plan/spend.rs` whole (`charge`, the prices at `:39-44`); `shorts_route.rs` lines 205 to 305; `route.rs` lines 265 to 280 and 365 to 410; `plan/deepseek.rs` lines 20 to 40 (the two output caps; a frozen test pins them); `plan/provider.rs` `PlanProviderError`.

**Do.**

1. `meter.rs`: `OUT_CAP_TOKENS (8_000, 32_000)`, held again here with a comment naming `deepseek.rs:28` and `:36`; `DEPOSIT_BYTES_PER_TOKEN_X10 = 29`; one pure function that gives a call's deposit in micro-USD from the bytes of the system text, the schema as compact JSON and the user text, the output cap and the two prices.
2. `spend.rs`: `deposit_for` (meter on only; best effort; it adds the call's worst cost to the person's `micro_usd` and 1 to `calls`; **returns what it wrote,** 0 when the write failed or the meter is off), `refund_for` (the person's row only, never the global ledger), `charge_for` (the global ledger exactly as `charge`, an error there still ends the request as today; then, with the meter on, the person's tokens and the cost less the deposit, best effort). `charge` keeps its signature and its tests.
3. The two helpers gain the user (`shorts_route.rs:211`, `:262-269`; `route.rs:273`, `:277`, `:369-375`). `deposit_for` before each provider call (`shorts_route.rs` before `:272`, `route.rs` before `:378`), so a retry leaves its own. `charge` becomes `charge_for` at the four call sites (`shorts_route.rs:289`, `:294`; `route.rs:395`, `:400`). `refund_for` is one added line in the `PlanProviderError::Unavailable` arm of each helper (`shorts_route.rs:298-301`, `route.rs:404-407`). `ALLOW` rows cite D-918.
4. `db/ai_user_spend.rs`: the three statements.
5. `meter_on.rs`: a call's row holds its tokens and its cost; a timed-out call keeps its deposit; a refused call (`Unavailable`) leaves none; a deposit whose write failed takes nothing away later; **a failed write** (a trigger on `ai_user_spend` that raises, in that test's own database) **does not fail the request.** `meter_off.rs`: after a `/shorts` and a `/plan` call, no row is in the two new tables.
6. SAB 12.

**Stop and ask.** The helper cannot hand the deposit on without a changed line outside §15.2's rows: a D-number first **(U)** when it is one line; else **(S)**.

**Acceptance.** `meter_on`, `meter_off`, the unedited tests of `spend.rs`, `ai_cap`, `plan_route`, `shorts_route`; the offline check; clippy; `gate: ok`.

---

## P426 — The styling line and the money stop

**Effort: Medium.** **Depends on:** P425. **DECLARED CHANGE DC-63** (the styling line and the stop).

**Objective.** With the meter on, `/plan` is allowed while `plans < base + included`, and a person past the money stop gets their quota code on both routes.

**Read first.** Plan D-915, D-951, §6.5 ("`/plan` with the meter on"; "`styling.used`"), §7.1; `route.rs` lines 205 to 220 and 310 to 325; `plan/quota.rs` whole (its comment at `:5-7` on the unlocked read).

**Do.**

1. `meter.rs`: `STYLING_BASE (40, 300)`, `allows_styling(plan, plans, included)`, `included(pool, user, month)` (the month's sum of `shorts`, its own read), `SPEND_STOP_MICRO_USD (1_500_000, 20_000_000)`, `under_stop(plan, micro_usd)`, and one function that says whether the stop is on for a person, for P427's `stopped`.
2. `route.rs:212-217`: the comparison by the switch; `:316-323`: `plans_remaining` is `null` with the meter on. `ALLOW` rows cite D-915.
3. `under_stop` on both routes, before the AI: over it, `/shorts` answers `shorts_quota` and `/plan` its own quota code. **A read of the person's row that fails is logged and the call is allowed.**
4. `meter_on.rs`: the styling line with and without included shorts (a request's own shorts never eat the base); the 41st and the 301st beyond them refused; the stop on each route; a failed read (a column renamed in that test's own database) allows the call.
5. SAB 12.

**Acceptance.** `meter_on`, unedited `plan_route` and `ai_quota`; the offline check; clippy; `gate: ok`.

---

## P427 — The counters' route

**Effort: Medium.** **Depends on:** P426.

**Objective.** `GET /api/v1/ai/usage` gives the two lines and `stopped`, and exists only while the meter is on.

**Read first.** Plan D-919, §6.5 (`AiUsageResponse`; "The new route"; "`styling.used`"); `server/src/router.rs` lines 100 to 125; `rate_limit.rs` by its groups' list; `offcut-api-types/src/lib.rs` lines 215 to 280 (the generated names' lists and counts: the mechanical class); a small signed-in GET handler as the model (the allowance's, `shorts_route.rs:336-341`).

**Do.**

1. `crates/offcut-api-types/src/meter.rs`: `AiLine { used, limit }`, `AiUsageResponse { requests, styling, stopped }`. It does **not** refuse unknown members. `pnpm gen:types`; the lists and counts in `lib.rs`.
2. `server/src/plan/meter_route.rs`: sign-in needed; `requests.used` from `asks`; `styling.used = min(base, max(0, plans − included))`; `stopped`. Rate group `AiUsage`, 60 a minute per person.
3. `router.rs`: added lines after the chain ends (`:118`): `let api = if meter::enabled() { api.route(…) } else { api };`. No line of the chain changes.
4. `meter_on.rs`: sign-in needed; the two lines; styling never shows a request's own shorts; `stopped` true past the stop; the rate group. `meter_off.rs`: the path answers 404 with and without a bearer.
5. SAB 12. TS §22.1 and §5 rows.

**Acceptance.** `meter_on`, `meter_off`, unedited `rate_limit`, `no_media_routes`; the web type check (the generated type); the offline check; `gate: ok`.

---

## P428 — The new error code

**Effort: Low.** **Depends on:** P422. **DECLARED CHANGE DC-66.** No behaviour: nothing answers the code yet.

**Objective.** `audio_quota` exists on both sides; 19 codes become 20.

**Read first.** Plan D-921, §15.2's mechanical class; `crates/offcut-api-types/src/errors.rs` (the enum and its count test); `server/src/error.rs` (the code's status); `web/src/net/http.ts` lines 95 to 125; `scripts/check-copy-codes.mjs`; how V6.8 or Link added its last code (`git log --oneline -3 -- crates/offcut-api-types/src/errors.rs`, then that commit's file list).

**Do.** The whole mechanical class in one commit: the enum's member, its status 429 in `error.rs`, the count test, the generated union, `http.ts:99-120`, and whatever `check-copy-codes.mjs` asks for. The page's words for it come in P429; until then the code maps to today's generic failure. Every changed line quoted before and after in the entry.

**Stop and ask.** `check-copy-codes.mjs` needs the words in a frozen or closed file (`messages.ts` has 699 lines): the words go to the new `copy/meter.ts` here, and P429 finishes them **(U)**.

**Acceptance.** `cargo test -p offcut-api-types`; `node scripts/check-copy-codes.mjs`; the web type check and unit tests of `net/`; `gate: ok`.

---

## P429 — The hours of video; push 2. **Milestone M2**

**Effort: High.** **Depends on:** P428, P426. **DECLARED CHANGE DC-63** (the hours).

**Objective.** With the meter on, a long video that does not fit in the month's hours is refused before any sound is read, and the page shows why, also with the flag off.

**Read first.** Plan D-917, §6.5 "Transcription (D-917), with the meter on" (all six points), §12 "The hours of video", §15.2's row for `transcribe-source.ts`; `server/src/transcribe/route.rs` lines 92 to 188; `offcut-types/src/source.rs` lines 20 to 30 (the window's lengths); where a person's plan is worked out (`git grep -n "fn plan_now"`); `web/src/usecases/transcribe-source.ts` lines 15 to 25 and 115 to 135; `run-source-pipeline.ts` lines 70 to 80 and 145 to 160; `LongPage.tsx` lines 215 to 245; the existing failure card's component.

**Do.**

1. `meter.rs`: `AUDIO_HOURS (5, 50)`, `AUDIO_GRACE_MS`. `transcribe/route.rs`, added lines, meter on only: a window `0/<total>` is checked before any sound is read (the month's `audio_ms` plus `total × 80 s` must fit, else `audio_quota`); any window is refused once the month is over the line plus the grace; after a window is transcribed its video time is added (80 s; the last window its own length); a single clip adds its own length and is never refused. **Two reads and one add, all best effort.**
2. `transcribe-source.ts`: the reason type gains `"audio_quota"` (`:20`); `classify` (`:118-132`) learns the code and hands it on, not retried. `ALLOW` rows cite D-917.
3. `run-source-pipeline.ts`: `fail("AUDIO_QUOTA")` as the **first statement inside** the `if ("paused" in result)` block at `:153`. Added lines only.
4. `LongPage.tsx`: the card before `:227`, with "Start over" only. Its words in the new `web/src/copy/meter.ts` (plan §12; no number in them). `source-store.ts`, `copy/long.ts` and the Continue button of `SourceProgress.tsx` are not touched: it is a failure, not a pause.
5. New test files, each with its own fake (the existing ones are frozen): `transcribe-source.quota.test.ts` (handed on, not retried), `run-source-pipeline.quota.test.ts` (the source ends as the failure `AUDIO_QUOTA`, not a pause).
6. `meter_on.rs`: a first window refused when the video does not fit; a later window of a video that passed is not; the backstop; a single clip counted and not refused; a database error transcribes the window.
7. SAB 12.

**Stop and ask.** The line does not compile where step 3 puts it: BP4 **(U)**. A test of `transcribe_route.rs` would have to change: **(S)**.

**Acceptance.** M2's lines (BP3), each in the entry: this prompt's tests, then **every server test once** (`cargo test -p offcut-api`), with the list of test files edited since `$BASE` and the class each belongs to. `cargo deny check`; push 2; push 1's CI run read.

---

# Batch B3 — The wish on the wire, its rules, and what it costs

## P430 — The wish on the wire: the types

**Effort: Medium.** **Depends on:** Setup.

**Objective.** A `/shorts` request can carry a wish; without one, every byte is today's.

**Read first.** Plan §6.1 whole, D-920, §1A's point on `deny_unknown_fields`, §15.2's mechanical class; `crates/offcut-api-types/src/plan.rs` lines 41 to 56 (how `music` and `broll` are left out while empty); `offcut-types/src/shorts.rs` by `grep -n "pub struct ShortsRequest" -A 12`; `offcut-types/src/lib.rs` by `grep -n "visit\|pub mod\|pub use"` (680 lines: count first); the four literals plan §6.1 names.

**Do.**

1. `crates/offcut-types/src/wish.rs` as plan §6.1 writes it: the five constants, `WishKind`, `WishLength` with its four wire names written out, `ShortsWish` (`deny_unknown_fields`; `topic`, `text` and `length` left out when absent, `have` when empty). One function that checks a wish (lengths, control characters, `About` inside 15 to 90, `have` at most 60) and one that writes the limits for the generated types.
2. `ShortsRequest` gains `wish: Option<ShortsWish>`, left out when absent. The four literals gain `wish: None`: `offcut-plan/src/shorts_request.rs:51-55`, the inline test of `offcut-api-types/src/shorts.rs:61-80`, the inline test of `server/src/plan/shorts_route.rs:354-373`, `server/tests/common/shorts.rs:29-37` (the mechanical class).
3. `offcut-types/src/lib.rs`: the module, its re-export, the `visit` lines and one call for the limits. `pnpm gen:types`.
4. Tests in `wish.rs`: a request without a wish is today's bytes (the expected string is written out in the test from a small made-up request, as the base's code writes it; never a real video's words); each limit refuses once; a round trip; the four wire names.

**Stop and ask.** `lib.rs` would pass 700 lines: the limits' call moves into `wish.rs`'s own registration **(U)**.

**Acceptance.** `cargo test -p offcut-types -p offcut-api-types -p offcut-plan` (the touched tests by name); `vision-privacy.spec.ts` is not run here (no page code changed); the web type check; `gate: ok`.

---

## P431 — The wish on the wire: the server

**Effort: High.** **Depends on:** P430, P424.

**Objective.** The server accepts a wish, sends the Director the variant `@w1`, takes an empty list as an answer, and holds a request's shorts to the number asked.

**Read first.** Plan D-920, D-915, §11 whole, §6.5 ("After the answer"); `crates/offcut-plan/src/shorts_prompt.rs` whole (the six items at `:26`, `:41`, `:47`, `:53`, `:91`, `:97`; `rules()` and its 12 rules; the schema at `:133-135`); the existing snapshot test of the Director's prompt; `server/src/plan/shorts_parse.rs` lines 120 to 140; `shorts_route.rs` lines 195 to 220; `server/tests/shorts_route.rs` line 121 and around; `server/tests/log_redaction.rs` by its marker words.

**Do.**

1. `shorts_prompt.rs`: the six items become `pub(crate)`; **no text changes** (the existing snapshot proves it). `ALLOW` rows cite §11.
2. `crates/offcut-plan/src/shorts_prompt_wish.rs`, behind the feature `prompt`: `@w1` built from today's pieces. One fixed system text for every wish: the count rule replaced, the wish's paragraph added, the length rule replaced by today's aim plus "when a `LENGTH` line is present, it replaces the aim", and its own description of the transcript. The rules replaced are found by their place in `rules()` (2nd and 10th); **a unit test fails if today's text at those places changes.** The user message: today's, then `WANT` and one line for each part of the wish that is present, **after the sentences**, the strings as JSON strings.
3. `tests/shorts_wish_snapshot.rs` and its snapshot file for `@w1`, beside the old one, which does not change.
4. `shorts_parse.rs`: `is_empty_list` (true only for one JSON object whose `shorts` is an empty list), with its added tests. The parser keeps every line.
5. `shorts_route.rs`: with a wish, `want` must be 1 to 10 and the wish passes `wish.rs`'s check, else 400; the prompt by the wish (`:200-201`); the empty list asked before the parser (`:216`) and, with a wish, **answered and counted** (AB-9); a list whose shorts all fail to read stays a failure with its retry; a wish of the kind `summary` is refused with 400 until P448. With the meter on the answer is cut to `want`. `ALLOW` rows cite D-920.
6. `server/tests/shorts_wish_route.rs`: a wish reaches the provider as `@w1`; without one, today's two strings; `want` 0 and 11 refused with a wish; an empty list is an answer with a wish and a failure without; a list whose shorts all fail to read is a failure; `summary` is refused. `meter_on.rs`: an answer of 25 shorts with a wish for 3 brings 3. `log_redaction.rs`: marker words of the topic and the text are in no log line (the mechanical class).

**Stop and ask.** The existing snapshot changes by one byte: undo and find why; it must not change **(S)** if it cannot be kept.

**Acceptance.** `cargo test -p offcut-plan --features prompt` (the two snapshot tests), `shorts_wish_route`, `meter_on`, `log_redaction`, unedited `shorts_route`; clippy for both crates; `gate: ok`.

---

## P432 — TE-69: what it costs; the first margin report

**Effort: High.** **Depends on:** P431, P426. **Real calls: at most $0.24 (DeepSeek), and a 10-minute transcript if the kit has none.** No product code, but for one constant if the reading asks for it.

**Objective.** The cost of each kind of call is measured, by the ledger and by the provider's balance; `docs/v6.9/margins.md` exists.

**Read first.** `experiments.md` TE-69; plan §7.2, §7.3, §7.4, §16's TE-69 row, §3's rows for the prices and the switch; `$KIT/inventory.md`; `$KIT/session-answers.md` (the answer on the keys); `$KIT/stack/api-meter.sh`, `ledger.sh`.

**Do.**

1. **Tell the founder what runs and what it can cost** (the report's line; no wait). Start the kit's server through `api-meter.sh`; `healthz` says `ai_meter`. **Print the two prices it holds.** Read the ledger and the provider's balance (with the key the server already has; only the two numbers are printed).
2. **The bodies,** by one script kept in `$KIT/te69/`: a 10, a 45 and a 90 minute `/shorts` request from the recorded bodies of `$KIT/replay` (the 90-minute one is recorded bodies joined, their sentences renumbered and their times moved on; no transcription). A topic request is a recorded body with the `wish` member added. Each is sent with the kit's token and its own ask id.
3. **The calls:** for each length, the default request and one topic request, and 4 stylings from recorded `/plan` bodies; then a second topic request on the same whole video, for the cached tokens. After each call: the answer's usage, the ledger, the running total. **Stop at $0.24 by the ledger.**
4. Bytes ÷ input tokens, printed for one call of each kind. If the lower reading is under 2.9, `DEPOSIT_BYTES_PER_TOKEN_X10` is set at or under it, with its test, in this commit (BP4).
5. The balance again, over at least $0.10 of calls: how high the ledger counts against the provider. Answers saved in `$KIT/te69/` for replay.
6. Haiku 5.5's list price, read from the provider's own page on this day (SAB: nothing personal in the request). Not from memory.
7. **`docs/v6.9/margins.md`, first version,** in plan §7.4's order: the two prices; each call's measured cost with the cached tokens; the four people of §7.3 with measured numbers; what is kept on each way of paying (monthly, yearly, each with an affiliate's share); the Haiku column (arithmetic only); the levers; the two money-stop values that follow; the one query that reads `ai_user_spend` after launch, with the note on a dropped call's deposit. `experiments.md` TE-69 filled.

**Stop and ask.** The keys may not be read (the pre-flight's answer): no real call; the report is written from §7.2's past readings and marked "real calls owed" **(U)**. A 400 on the 90-minute request: a fault of the set-up, fixed here; only 413 or the 2,000-sentence limit is "too large", and that is the result **(U)**. A full request costs more than $0.10, or the person who uses every request more than $10: the entry and the batch report lead with it **(U)**.

**Acceptance.** TE-69's table in `experiments.md`; `margins.md`; the ledger before and after and the total in the entry; the server stopped by its process id; `gate: ok`.

---

## P433 — The rules of a wish

**Effort: High.** **Depends on:** P430.

**Objective.** One file makes a request for a part of the video and validates an answer against a wish; two doors bring both to the page.

**Read first.** Plan D-925, D-926, D-928, §6.2 (the first block and "`validate_asked`, in order", all six steps), §6.3, §8.2; `crates/offcut-plan/src/shorts.rs` lines 41 to 61 (`ShortsConfig`), 140 to 165 (the top-up, the ids), 230 to 245 (the cap); `shorts_request.rs` lines 40 to 60; `crates/offcut-wasm-render/src/shorts_api.rs` whole (how a door takes one object and answers one; `:60,71`, `:100-103`); `web/src/workers/render.worker.ts` by its handlers' table (596 lines); `protocol.ts` by `grep -n "shorts"` (684 lines: count first); `offcut-types/tests/shorts_types.rs` lines 236 to 275.

**Do.**

1. `crates/offcut-plan/src/shorts_asked.rs`: `Asked`, `AskedRequest`, `shorts_request_asked` (today's `shorts_request_of` on the whole master, then the part's sentences kept; `map` leads each back; `duration` stays the whole video's; `have` filled here), `validate_asked` in plan §6.2's six steps, `AskedShorts`, `LeftOut`. The bands of §8.2 as named constants. `lib.rs` gains the module line.
2. `ShortSpec::with_id` in `offcut-types` (one method). **The text `from_validated` stays out of the new file, also out of its comments.**
3. `crates/offcut-wasm-render/src/asked_api.rs`: the doors `shorts_request_asked` and `validate_shorts_asked`, each taking one object and answering one; the second takes the silence profile.
4. The worker: a handler and its row for each in `render.worker.ts`; their types in the new `web/src/workers/protocol-control.ts`; `protocol.ts` gains the import, one method line for each door and one line that re-exports the new types; `wasm/load-render.ts` the calls' types. `pnpm build:wasm`; the render module's compressed growth written down.
5. Tests in `shorts_asked.rs`, each line of plan §14.1's row: the part and `map`, also past a sentence with no word; every step once; the count left out for length holds step 2's drops too; no top-up; a short lengthened inside the length asked is kept, and one that would pass it is kept as it was; each row of §8.2 at both edges; the first `want`; a place already owned; ids from `first_id`.

**Stop and ask.** `validate_shorts` cannot be called with the config of step 2 without a changed line in `shorts.rs`: a D-number first **(U)** when it is one added line; else **(S)**.

**Acceptance.** `cargo test -p offcut-plan --lib shorts_asked`, `cargo test -p offcut-types --test shorts_types`, clippy for the three crates, the web type check; every old test of `shorts.rs` green and unedited; `gate: ok`.

---

## P434 — Trial: rows added to a ready list

**Effort: High.** **Depends on:** P418. **A trial that can stop the release. Nothing is committed but the reading.**

**Objective.** Known before "Ask for more" is built: rows added to a ready list are copied and prepared by the code that exists, under D-938's rules, and no worker is asked twice.

**Read first.** `experiments.md` "Trial: added rows"; plan D-927, D-928, D-938, §1A's fourth and fifth points, §6.4 "Later batches"; `web/src/usecases/copy-short-parts.ts` lines 175 to 190; `run-source-pipeline.ts` lines 280 to 305 (`resumeShorts`) and its `pauseShorts`; `workers/rpc-worker.ts` lines 220 to 230; `continue-source.ts` lines 80 to 95; `ui/dev-hooks.ts` (how a development hook is added).

**Do.**

1. A throwaway hook (`zz-`), on `dist-control`: it adds three rows as `queued` after the highest stored id, then copies and prepares them under D-938's order. **Before its first call to a worker it pauses the queue; it calls one real door (`shortsFromRules`) while the first list is still preparing;** it counts every worker error that says "Busy".
2. The cases, on a kit video with its file in hand: a batch asked for during the first copy; one started while the framing pass runs; a cancel during the copy; a reload in the middle, after which the hook itself calls `resumeShorts()`; the ids and the posters.
3. Read also: how long `pauseShorts()` takes when a short is in hand (three readings), for the card's "it waits" line.
4. The reading into `experiments.md`; the hook's copy and the logs into `$KIT/trial-rows/`; the scratch files deleted.

**Passes when** (plan §5.2): during the first copy the batch does not start; the three rows reach `ready` and none ends `failed`; the hook counts no "Busy"; the old rows are equal before and after; the ids follow the highest stored id; after the reload, copied rows are prepared, and queued rows stay `queued` with nothing copied; a cancel during the copy leaves no row, poster or folder of the batch.

**Stop and ask.** Any line of "Passes when" fails after one honest look for a fault of the hook itself: **(S)** (plan §18.4).

**Acceptance.** The reading in `experiments.md`; `git status` shows documents only; `gate: ok`.

---

## P435 — Trial: a pick placed by the sound

**Effort: High.** **Depends on:** P434. **A trial that can stop the release. Nothing is committed but the reading.** About half an hour of machine time: say so first.

**Objective.** Known before `shorts_pick.rs` is written: a short from the middle of one sentence to the middle of another keeps exactly its words, and starts and ends as cleanly as the rules' own shorts.

**Read first.** `experiments.md` "Trial: a pick"; plan D-931, §1A's point on the rebase and the word times, §6.2's pick block and its first bullet; `crates/offcut-plan/src/part_edges.rs` lines 1 to 10 and 95 to 110, and `last_part_span`'s signature; `crates/offcut-text/src/rebase.rs` lines 35 to 50; the Offcut Lab's clipped-word measure (the `video-review` skill's tool list).

**Do.**

1. A throwaway Rust test (`zz_`) in `offcut-plan`: six spans from the middle of one sentence to the middle of another, on a kit transcript; `last_part_span` called on a copy of the transcript that keeps the whole word list and has one sentence, the picked words; both edges clamped as D-931 says. For each: the words after the rebase against the picked words.
2. Four of the six are put in as rows by P434's hook, prepared and exported, with four of the rules' own shorts from the same video. The Lab reads all eight: clipped words at the 16 edges.
3. The reading into `experiments.md`; the test's copy, the eight exports and the Lab's output into `$KIT/trial-pick/`; the scratch files deleted.

**Passes when** (plan §5.2): 6 of 6 keep exactly the picked words after the rebase, and the Lab counts no more clipped words at the picks' 8 edges than at the 8 edges of the rules' shorts.

**Stop and ask.** It fails: **(S)** (plan §18.4). `last_part_span` cannot be called from a new file without a changed line: **(S)**; `part_edges.rs` is not edited.

**Acceptance.** The reading in `experiments.md`; `git status` shows documents only; `gate: ok`.

---

## P436 — The rules of a pick; push 3. **Milestone M3**

**Effort: High.** **Depends on:** P435, P433.

**Objective.** One function turns picked words into a short's spec, or says why not; a door brings it to the page.

**Read first.** Plan D-931, D-932 (the spec's part), §6.2's pick block and all five bullets under it, §8.4's first row, §14.1's row for `shorts_pick.rs`; `$KIT/trial-pick/` (the trial's test: the working call); `offcut-plan/src/shorts.rs` around `from_validated` (613 lines: count first).

**Do.**

1. `crates/offcut-plan/src/shorts_pick.rs`: `Pick`, `PickRefused`, `pick_short`. In this order: the pick grows by a neighbour whose middle is the same millisecond as the edge word's; **15 to 90 s and 5 words are checked on the word times;** the edges are placed by `last_part_span` on the transcript copy and clamped between the middles of the two words they stand between, the end at most the source's length; a placed span over 90,000 ms is pulled in at both ends until it fits; one under 15,000 ms is set to the word times. `None` from `last_part_span` is `Outside`.
2. `shorts.rs` gains `spec_from_pick` only, the one place that makes the spec (INV-25): one part, the role `body`, the list's default style, `why` empty, the source `Rules`, `ranges` the sentence range that covers the picked words. The title: the typed one (at most 60 characters), or the first words as the rules make them. **The text `from_validated` stays out of the new file.**
3. The door `pick_short` in `asked_api.rs`, with the silence profile; its handler, row and types as P433's. `pnpm build:wasm`; the module's growth.
4. Tests, each line of plan §14.1's row: middle to middle keeps exactly those words after the rebase; touching words; words that overlap by 200 ms; a one-letter word; the source's first word and its last; a word of zero length whose middle is a neighbour's; the end never passes the source's length; a pick of 89.9 s by its words is made and its span is at most 90 s; one of 15.0 s is made and its span is at least 15 s; each refusal once.

**Stop and ask.** `shorts.rs` would pass 700 lines: `spec_from_pick` stays (it must be in that file), and nothing else is added there **(U)**.

**Acceptance.** M3's lines (BP3), each in the entry. `cargo test -p offcut-plan --lib shorts_pick`, `--test` of the snapshot files, `cargo test -p offcut-types --test shorts_types`; clippy; `cargo deny check`; push 3; push 2's CI run read.

---

# Batch B4 — The card, the first request, the counter

## P437 — The free-text line

**Effort: Medium.** **Depends on:** P418.

**Objective.** One pure function reads a typed wish on the device: the count, the length, the part, "summary". What it cannot read is the topic text.

**Read first.** Plan D-924, §8.3 whole, §8.1, §6.4's first block (`WishDraft`, `readWish`); the generated `WishLength` type.

**Do.**

1. `web/src/state/wish-store.ts` begins with its types only (`WishDraft`, `SavedWish`), and `more-store.ts` with `AskNote`, as plan §6.4 writes them; the stores are P438's and P444's.
2. `web/src/usecases/wish-text.ts`: `readWish(text, durationMs)` gives `{ changes, rest, labels }`. English. Every row of §8.3. A count above 10 is 10, and its label says so. "first half", "last 15 minutes", "after 30:00" need the video's length. `rest` is the topic text, sent as written. The two constants of what the card offers live here: **`ASK_SUMMARY = false`** (the summary's rows are read only while it is true) and **`PICK_MYSELF = false`**.
3. `wish-text.test.ts`: each row of §8.3 is a test; a sentence with nothing readable is all topic; two readable parts in one sentence; a time past the video's end.

**Acceptance.** The new test file; the web type check and linter; `gate: ok`.

---

## P438 — The wish's store and the wait

**Effort: High.** **Depends on:** P437.

**Objective.** With the flag on, the page waits in `transcribed` unless the saved draft is "Best moments" and untouched or "Make shorts" was pressed; the draft is kept on the device and never spends a request the person did not ask for.

**Read first.** Plan D-923, D-937, §6.4 "The wait" (all nine points), §15.1 point 1, §15.3; `web/src/state/link-store.ts` (how a setting is kept on the device); `usecases/import-source.ts` lines 150 to 245; `run-source-pipeline.ts` lines 370 to 385; `continue-source.ts` lines 75 to 115; `ui/components/SourceTranscript.tsx` whole; `LinkBox.tsx` where a link fails, is cancelled or is reset; `state/machines/source-machine.ts` lines 105 to 125.

**Do.**

1. `wish-store.ts`: the saved entry per source, in `localStorage` under the source's id; saved at every change; `goesOnByItself(saved | null)`: true when the draft is "best" and untouched, or `asked` is true; **`null` means wait.** A write that fails removes the entry from the device and keeps the draft in memory. A link's waiting draft is in memory only.
2. `import-source.ts`: one variable, set on an added line after `:159`, says that the file in hand came from a link. `startSource()` (`:201-241`) makes the entry, untouched (it takes the waiting draft only when the file came from a link; a dropped file never takes it), and removes every other source's entry. `restoreSource()` fills the store from the device before either of its paths. `import-link.ts` is not touched.
3. The one rule in both places: the job's own step (`run-source-pipeline.ts:381-383`) and the restore after a reload (`continue-source.ts:81-83`). Neither reads the record the job started with. `ALLOW` rows cite D-923.
4. `SourceTranscript.tsx` (`:26`, `:28-32`, `:60-70`): with the flag on, no button and no allowance line of its own. In their place, by `lazy()`, **the card's shell:** `WishCard.tsx` with its title, the waiting line and "Make shorts" (the first words of `copy/control.ts`, `control.module.css`); P439 fills it. "Make shorts" saves `asked: true` and a new ask id; pressed while the video still transcribes it only saves; pressed on the waiting screen it calls `makeShortsFrom()` (`continue-source.ts:103-115`). Any click or key inside the card makes the draft touched.
5. "Start over" on the waiting screen saves the draft as touched and not asked, and keeps the video, as today for a transcribed source. `LinkBox.tsx` clears the waiting draft when the link ends without a source. When the shorts are stored the entry stays, with `asked` false.
6. **Old files reach the new store only by `await import()` inside `if (FEATURES.shorts_control)`** (SAB 4).
7. `wish-store.test.ts`, each line of plan §14.1's row: the draft survives a reload; the entry is made with the source, and a card that shows never writes over it; `goesOnByItself` in its cases, with "no entry: waits" in both places and "Start over, then a restore: waits"; a failed write; a link's waiting draft goes to that link's source, a dropped file never takes it, a failed link clears it; another video removes the old entry; stored shorts leave the entry with `asked` false and its note.
8. Once, by hand: a source left waiting on `dist-control` is opened by the flag-off build of this tree (P418's command) and is directed as today (plan §15.3). The result in the entry.

**Stop and ask.** The rule cannot be read at `run-source-pipeline.ts:381-383` without a second changed line there: a D-number first **(U)**. An untouched card would not start by itself (AB-3): **(S)**.

**Acceptance.** The new test file; the unedited tests of `import-source`, `continue-source`, `run-source-pipeline`; the web type check and linter; `gate: ok`.

---

## P439 — The card

**Effort: High.** **Depends on:** P438.

**Objective.** The card shows while the video is read, transcribed or downloaded, and while the page waits; a person can fill a wish by controls or in one line. **Untouched, the request is today's bytes.**

**Read first.** Plan §1.4, §12 "The wish card", §8.1, §8.2's first column, D-924, AB-3, AB-4; `SourceProgress.tsx`, `SourceGate.tsx` and `LinkBox.tsx` by where the progress of a long video is drawn; `LongPage.tsx` lines 36 to 44 (how a component is loaded by `lazy()`); a small existing form component for the controls' look.

**Do.**

1. `WishCard.tsx`, shown by `lazy()` in the three places and on the waiting screen: way 1 "Best moments" (already chosen; "Starts by itself when the transcript is ready."), way 2 "Tell us what you want" (From, To, How many, How long with its five choices, About), the free-text line, and way 3 only while `PICK_MYSELF` is true. The summary's choice only while `ASK_SUMMARY` is true.
2. The free-text line runs `readWish` as the person types; what was read shows as labels above the button, each with a small ✕; a label removed gives its words back to the topic text. Nothing is sent until "Make shorts".
3. The limits of §8.1 on the card: 1 to 10 shorts, starting at 8; the topic 120 characters, the line 300; a part of at least 60 seconds and at least the length asked, else "Choose a longer part…" and the button disabled.
4. Every word from `copy/control.ts`. Labels, focus order and the keyboard are built in now (P449 proves them): every control reachable by Tab, the ways by arrows, the button by Enter.
5. A unit test beside the card for what it holds back (a part too short, a count out of range, a text too long). On `dist-control`, once: a source with an untouched card sends a `/shorts` body equal, byte for byte, to `$KIT/base/`'s.

**Stop and ask.** The card cannot be shown in one of the three places without a changed line there: a D-number first **(U)**.

**Acceptance.** The new tests; the byte comparison in the entry; the web type check and linter; one screenshot of each state in `$KIT/b4/`; `gate: ok`.

---

## P440 — The first request with a wish

**Effort: High.** **Depends on:** P433, P439, P431.

**Objective.** A filled card becomes one request with a wish and its ask id; "I will pick them myself" and a wish the AI does not answer both end on an empty ready list; with the AI off, signed out or offline, nothing is sent.

**Read first.** Plan D-930, D-939, D-912, §6.4 "The first request (`directSource`)" (the three branches and the five points under them) and "The ask id", §4's paragraph on the import rules, §15.2's rows for `direct-source.ts` and `request-shorts.ts`; `usecases/direct-source.ts` lines 105 to 165; `request-shorts.ts` lines 70 to 145 (`shortsFor`, `asked`, the three exported helpers); `request-plan.ts` lines 195 to 207 (`reasonNotToAsk`); `net/api-client.ts` line 257; `net/http.ts` lines 30 to 36 and 215 to 222; where the page reads `healthz` today (`git grep -n "healthz" -- web/src`); `web/eslint.layers.js`.

**Do.**

1. `web/src/usecases/read-meter.ts` begins with one function: whether `healthz` says the meter is on. (P442 adds the usage read.)
2. `web/src/usecases/ask-shorts.ts`: `askShorts(record, master, draft, askId, signal)`. **First `reasonNotToAsk`:** with a reason nothing is sent. Else: the part's times become whole sentences of the master; the door `shortsRequestAsked`; a body over 256 kB with a wish is `too_large`; its own send through `api-client.ts`, with the source's hash and, **only when the meter is on,** the ask id; its own check of the answer; the door `validateShortsAsked`; it returns the specs and the note's numbers. **It writes no row.**
3. `api-client.ts:257`: `requestShorts` gains a last, optional parameter; `net/http.ts` adds `x-offcut-ask` as `X-Offcut-Source` is added. `request-shorts.ts`, in `asked`: the ask id handed on for a request without a wish. `ALLOW` rows cite D-912.
4. **The ask id's life:** 64 lower-case hex characters, made when "Make shorts" is pressed or when the job goes on by itself; saved with the draft until its shorts are stored; sent again with every retry. Beside it the device keeps a hash of the body it was made for: a retry whose body is not the same makes a new id.
5. `direct-source.ts`, three branches, reaching `ask-shorts.ts` by `await import()` under the flag (`:114`, `:135`, `:136-141`; `ALLOW` rows cite D-930 and D-939). A wish: `askShorts`, then the asked validator; a refused plan does **not** fall back to the rules. "I will pick them myself": no request, no row; `direct`, then `no_shorts`. A wish the AI does not answer: the same end, with the reason; never `failed`, never the rules' list. With no wish every statement runs as today.
6. The card does not offer what cannot work: with such a reason, way 2 is disabled with one line of why, and way 1 gives the rules' list with today's words.
7. `web/eslint.control.js` with the rules needed so far (`ask-shorts.ts` to `request-shorts.ts`' three helpers and to `request-plan.ts`; `direct-source.ts` to `ask-shorts.ts`), given on through `eslint.layers.js`.
8. `ask-shorts.test.ts`, each line of plan §14.1's row: an untouched wish calls `shortsFor` as today; a wish takes the asked path; "pick myself": no request, an empty ready list; a wish the AI does not answer: an empty ready list with the reason; AI switch off, signed out, offline: no request leaves; a retry with the same body sends the same ask id, a changed body a new one.

**Stop and ask.** A fourth statement of `directSource` must change: a D-number first **(U)** when it is one line; else **(S)**.

**Acceptance.** The new test file; the unedited tests of `direct-source` and `request-shorts`; `vision-privacy.spec.ts` once (a request's bytes without a wish); the web type check and linter; `gate: ok`.

---

## P441 — What the list says

**Effort: Medium.** **Depends on:** P440. **DECLARED CHANGE DC-70.**

**Objective.** After a request the list says honestly what came back; an empty ready list is a page a person can go on from; the privacy pages name the typed wish.

**Read first.** Plan §12 "The list of shorts" and "What leaves the device", D-939, §6.4's points on the ready list with no row, §15.4; `LongPage.tsx` lines 125 to 135 and 232 to 245; `ShortsPage.tsx` by where the list's head is drawn; `LegalPage.tsx` and `WhatLeavesTable.tsx` by how V6.8's `BrollLegal.tsx` is loaded; the Settings rows of what is sent.

**Do.**

1. One pure function gives a note's lines from an `AskNote` (fewer found; none, with and without a topic; left out for length; left out as already there; the AI could not be reached; too large; after "I will pick them myself"), with its unit test. The component words them from `control.ts`. The last note is saved with the draft's entry and comes back after a reload.
2. `LongPage.tsx:242`: with the flag on, a ready list with no row shows the list page with its note and its three buttons, not `NoShorts`. **The buttons are drawn and disabled until their prompts:** "Ask for more shorts" and "Best moments without AI" come alive in P444, "Pick a short yourself" in P447. `ALLOW` row cites D-939.
3. "Nothing was used." is not shown yet: P442 shows it, only when the counter did not move.
4. `ControlLegal.tsx` (by `lazy()`, as `BrollLegal.tsx`): the privacy page, the Settings rows and the table of what leaves the device gain §12's four rows, shown only with the flag on. The founder approves the words at CP 1.

**Acceptance.** The note's test; the web type check and linter; a screenshot of each note and of the empty list in `$KIT/b4/`; `gate: ok`.

---

## P442 — The counter and the limits' words

**Effort: High.** **Depends on:** P427, P441. **DECLARED CHANGE DC-64** (the counter's part).

**Objective.** The person always sees how many requests are left; at a limit and at the money stop the page says the right thing; the first path of the browser spec is green; a flag-off build holds nothing of the control.

**Read first.** Plan D-935, AB-17, AB-20, §12 (Counter; "The gate, with the meter on"; "The limit"; "The money stop"; "The AI cannot be asked"), §1.4's last point, §15.1 point 1 and point 8, §15.5's rows that name P442; `SourceGate.tsx` (today's "Free: 1 long video a month" and "already counted" lines); `AccountPage.tsx` by its usage lines; `web/tests-e2e/helpers/fake-api.ts` by its `/shorts` and `healthz` handlers; `broll.spec.ts`' first test as the model for a spec on its own build.

**Do.**

1. `read-meter.ts` gains the usage read (`GET /ai/usage`, only when the meter is on); `state/meter-store.ts`; `MeterLine.tsx`: "97 of 100 requests left this month". On the wish card and (from P444) the "Ask for more" card; both lines on the account page, by `lazy()`. **When the route fails no counter is shown and nothing is blocked.**
2. With the meter on, `SourceGate.tsx`'s two old lines give way to "Free: 3 requests for shorts a month. Creator: 100." With the meter off, today's lines show.
3. The limit reached: §12's words; shorts still come "Picked without AI", as today's page does at 0. `stopped`: "The AI is paused for this account until the 1st…", not that the requests are used. The card's hint "This uses 1 of your requests." only with the meter on and a request left.
4. After a failed request the counter is read again; "Nothing was used." only when it did not move (D-930).
5. `fake-api.ts`, added lines: a `healthz` that says `ai_meter`, a usage route that counts down, a `/shorts` that reads the ask header and a wish.
6. **`web/tests-e2e/control.spec.ts`, its first path:** the card while transcribing; a touched card waits; a reload comes back waiting; one request with a wish; the counter moves by one; an untouched card on a second source starts by itself. Run on `dist-control` (built again through the harness).
7. **The cheap flag-off check:** in a flag-off build (P418's command), no file holds a marker string of `control.ts`; the list of files searched in the entry.

**Stop and ask.** The cheap check finds a marker string: the import that brought it is found and made lazy here; it cannot be: **(S)**.

**Acceptance.** The first path green; the unit tests of the store and the line; the type check of `tests-e2e`; the cheap check's result; `gate: ok`.

---

## P443 — TE-70: does the AI obey?; push 4. **Milestone M4**

**Effort: High.** **Depends on:** P442, P432. **Real calls: at most $0.35 (DeepSeek); transcription of the founder's three videos, inside §16's $0.09 with P432's.** About two hours of machine time, detached: say so first.

**Objective.** Measured on real videos: does the AI keep to a topic and a length; the shorts are exported for the founder to judge at CP 1.

**Read first.** `experiments.md` TE-70; plan §16's TE-70 row, §8.2, §1.5's first point, §18.4's rows for the videos and for TE-70; `$KIT/inventory.md`; `C:/Users/Mayan/v6.9-review/videos/topics.txt` (never copied into the repo); `$KIT/session-answers.md`; the kit's driver for a long video on a test build (`$KIT/harness/`, V6.8's CP scripts).

**Do.**

1. The ledger before. The kit's server through `api-meter.sh`; `dist-control` against it.
2. The founder's three videos go through the long page once each (their transcripts kept in `$KIT/te70/`; the hours counted against §16's line). Without them: the kit's videos only, and the entry and CP 1 say so (BP4).
3. **The requests, through the card, with the AI's styling switched off** (so each short is styled by the rules and no `/plan` call is paid): 13 topic requests (10 where the topic is there, 3 where it is not), 3 shorts asked each; 6 length requests, 3 of them for one short of an exact length on a topic. Each request's body, answer and note saved.
4. **Measured here:** "not there" right in 3 of 3, and never claimed for a topic that is there; of all the shorts the AI returns that are inside the transcript, the share inside §8.2 after the lengthening (a short that step 2 of plan §6.2 drops for its length counts as outside); how many started inside the part asked.
5. The shorts exported into `$KIT/te70/shorts/`, named by request. "On topic" is the founder's mark at CP 1; the agent's own reading of each is written beside it as a reading, not a mark.
6. **One revision, if the length or "not there" line fails:** one change of `@w1`'s text, with its snapshot, in this commit; the second round asks again only what failed, inside the same budget.
7. The ledger after; `experiments.md` TE-70 filled; the server stopped by its process id.

**Stop and ask.** The budget is used: "real calls owed", go on **(U)**. It still fails after the revision: the build goes on; CP 1 leads with it **(U)**.

**Acceptance.** M4's lines (BP3), each in the entry: the `media-control` project whole, once. `cargo deny check`; push 4; push 3's CI run read. The report asks the founder for nothing: CP 1 comes after B5.

---

# Batch B5 — More, by hand, the summary

## P444 — Ask for more: the batch

**Effort: High.** **Depends on:** P440, P434. **DECLARED CHANGE DC-64** (the file note).

**Objective.** On a ready list a person asks again, and new shorts are added under the old ones; no worker is ever asked twice; "Best moments without AI" is a later batch made by the rules.

**Read first.** Plan D-927, D-928, D-929, D-934, D-938, D-939, §6.2 "The rules' batch", §6.4 "Later batches" (all nine points), §12 (the "Ask for more" card; "While something else runs"; "A later batch failed"; "In place of 'no longer needed'"), §15.2's rows for `ShortsPage.tsx`; `$KIT/trial-rows/` (the hook: the working order, and how long the pause took); `persistence/shorts-repo.ts` and `schema.ts` by the row's type; `state/shorts-store.ts` by `exporting` and `open`; `ShortsPage.tsx` lines 65 to 135; `ExportShortsBar.tsx`; `direct-source.ts` lines 155 to 165 (how the first list's rows are written); `prepare-shorts.ts` `pauseShorts`; `source-bed.ts` `sourceBedRead`.

**Do.**

1. `shorts-repo.ts`: `putAfterHighest`, one new function: the highest id read and the rows written **in one transaction**. A row gains two optional marks, `ask` and `picked` (`schema.ts`); no database version changes.
2. `more-store.ts`: `MorePhase`, `MoreFailure`. `web/src/usecases/ask-more.ts`: `askMore(draft)` and `rulesMore()`.
   - **The gate:** a later batch starts only when the first list's copy has ended (the status is `preparing_shorts` or `shorts_ready`), no short is open, no export runs and no clip is importing or updating. It answers with the reason, and the buttons are disabled with one line of why. A queue that is preparing is allowed.
   - **The order:** the queue is paused before the batch's first call to a worker. `rulesMore`: pause, everything, resume. `askMore`: pause, build the request, resume while the AI answers, pause again before validating and copying. Then the rows by `putAfterHighest`; the file in hand (the same visit, its size the record's); `copySourceShorts`; `sourceBedRead`; `resumeShorts()`, **also after a copy that failed.**
   - `have` is the list's places, at most 60, the newest first. A later batch keeps its ask id in the draft's entry.
   - **The rules' batch:** today's rules door, then `validateShortsAsked` with no wish, no part, the list's `have`, `first_id`, a `map` that leads each index to itself, and `want` 10. Everything left out: "You already have these moments", and no file is asked for.
   - A cancel removes the new rows from the store and the database first, with their posters and clip folders, then stops the media worker.
3. `MoreCard.tsx`: the line to type in first, the same controls under it, the counter, the card's "it waits" line while the queue is paused.
4. `ShortsPage.tsx:73`, `:120-131` and the export bar's own condition: Open, "Export kept shorts" and "Start over" are held back while a later batch asks or copies (`ALLOW` rows cite D-938). `:102-106`: the file note chooses its words (D-929).
5. The empty list's first two buttons come alive. "Best moments without AI" is offered only while the list holds no short the rules chose.
6. `continue-source.ts`: one line, behind the flag: after a reload of a ready list, when a row is `copied` or `preparing`, `resumeShorts()` is called.
7. `eslint.control.js`: `ask-more.ts`' six rules.
8. `ask-more.test.ts`, the lines of plan §14.1's row that need no second file: added rows keep the old ones, and V6.8's stored rows read as they are; ids come from the database, also when it holds rows the page did not know; not started while the first list is being copied, a short is open or an export runs; the queue is paused before the first call to a worker, paused during the copy and started again after a failed one; a cancel removes only the new rows and their files; started while the queue prepares: the short in hand ends first; the rules' batch: its ids follow the list's, what the list has is left out, and a second press adds nothing.

**Stop and ask.** A worker answers "Busy" in any test or run: found and fixed here; it must never happen **(S)** if it cannot be. `ask-more.ts` nears 700 lines: the rules' batch moves to its own new file, with its TS §5 row **(U)**.

**Acceptance.** The new test file; the unedited tests of `shorts-repo`, `shorts-store`, `continue-source`, `copy-short-parts`; the web type check and linter; `gate: ok`.

---

## P445 — Ask for more: the file again

**Effort: High.** **Depends on:** P444.

**Objective.** A later batch gets the original video also after a reload: a link's stored file by itself, a dropped file by asking for it and checking it.

**Read first.** Plan D-929, §1.5's fourth point, §6.4 "Later batches" (the file; the reload), §12 ("The file again"; "A different file"); `run-source-pipeline.ts` lines 40 to 55; `usecases/resume-link.ts` lines 40 to 70 (how a link's stored file is read); the check of size and first bytes that exists for a waiting source (`git grep -n "first bytes\|headBytes\|sameFile" -- web/src/usecases`).

**Do.**

1. `ask-more.ts` reads a link's folder itself and takes the stored file with no question. For a dropped file: the phase `need_file`, the card's words, and its **own copy** of the check of size and first bytes; a different file is refused with its words. The existing functions are not called: they send an event the ready list does not allow.
2. A reload in the middle: rows still `queued` ask for the file; rows `copied` or `preparing` are prepared (P444's line). A cancel while waiting for the file removes only the new rows.
3. `ask-more.test.ts`, the rest of §14.1's row: a reload with queued rows asks for the file; with copied rows it prepares them; a different file is refused; a link's file is taken by itself.

**Acceptance.** The test file; the web type check and linter; on `dist-control`, once by hand: a batch, a reload during the copy, the file given again, three new shorts ready; `gate: ok`.

---

## P446 — The picker

**Effort: High.** **Depends on:** P436.

**Objective.** A person finds a place in the transcript by a word, a click or two typed times, and sees its length before anything is made.

**Read first.** Plan D-933, §8.4 whole, §12 "The picker", §6.2's third bullet under the pick block (the arithmetic on the page), AB-5, AB-24; the generated `Word` and `Transcript` types; how a long list is drawn elsewhere in the page (`git grep -n "content-visibility" -- web/src`).

**Do.**

1. `web/src/usecases/find-words.ts`, pure: `findWords(words, query)` (from 2 characters; letters and digits only, any case; a phrase is words in a row, also over a sentence edge; at most 200 places), `pickLength` (the last word's end less the first word's start) and `wordAt` (a typed time snapped to the nearest word edge).
2. `TranscriptPicker.tsx`, by `lazy()`: rows are sentences, as text, with their times; a click on a sentence opens its words; **one click handler serves the whole list;** rows off screen are skipped by the browser (`content-visibility`); no list library. Click the first word, then the last; or type two times (`m:ss`, `h:mm:ss`). The length shows as they choose. The refusals of §12 by the word times: under 15 s, over 90 s, under 5 words. The title box: at most 60 characters. "Make this short" is drawn and disabled until P447.
3. Keyboard: arrows move by sentence and by word; Enter marks the first and the last word; Tab leaves the list.
4. `find-words.test.ts`: case, punctuation, a phrase over a sentence edge, no match, the 200 limit; a pick's length; a typed time snaps to the nearer edge.
5. A 90-minute transcript, made by joining the kit's masters with a script kept in `$KIT`: the picker's time to open, three readings, and typing in the search box. First reading for G-14.

**Stop and ask.** It opens slower than 500 ms: one honest look (the rows' drawing), then reported **(U)** (BP4).

**Acceptance.** The new test file; the opening times in the entry; the web type check and linter; `gate: ok`.

---

## P447 — The hand-picked short

**Effort: High.** **Depends on:** P446, P444.

**Objective.** "Make this short" makes a short with no request to any server; it is styled by the rules, says "Picked by you", and "Improve with AI" is one click.

**Read first.** Plan D-931, D-932, AB-10, §6.4 "Later batches" (its last four points), §12 (the picker's refusals; "On the card"; "In the editor"), §15.2's rows for `ShortCard.tsx` and `LatePlan.tsx`; `usecases/choose-plan.ts` lines 130 to 145; `regenerate-plan.ts` lines 270 to 295; how a plan record is stored (`git grep -n "putPlan" -- web/src/persistence web/src/usecases | head`); `ui/components/LatePlan.tsx` lines 96 to 128; `PlanItemList.tsx` by its Regenerate label; `ShortCard.tsx` lines 40 to 55.

**Do.**

1. `web/src/usecases/rules-plan.ts`: the marker record of D-932 (a plan record for the clip, `source: "rules"`, an empty plan), written only while the plan store is in use (`ai_plan` on); and one function that says whether a clip's stored plan is still the marker.
2. `web/src/usecases/pick-short.ts`: `pickShort(words, title)`: the gate and the order of a later batch (P444's, reached through `ask-more.ts`); the door `pick_short`; **a refusal of the door is handed back and shown in the picker;** the row written as `queued` with `picked`, by `putAfterHighest`; the marker record; then the file, the copy and the queue as every later batch. A cancel removes the marker record too. **No request leaves the device.**
3. `ShortCard.tsx:49`: a row marked `picked` shows "Picked by you" in the `why` line. `LatePlan.tsx:123` and `PlanItemList.tsx`'s own label: "Improve with AI" when the open row is `picked` and the clip's stored plan is still the marker (asked through `rules-plan.ts`, reached by `await import()`); when either is not known, today's label. It is today's `regeneratePlan`, counted on the styling line; not offered while the AI plan is off. `ALLOW` rows cite D-932.
4. The title's rule on the page: a number the speaker does not say cannot be in it, and the picker says so before "Make this short".
5. **`PICK_MYSELF` becomes true;** the card's way 3 and the empty list's third button come alive. `eslint.control.js`: `pick-short.ts`' three rules.
6. `pick-short.test.ts`, `rules-plan.test.ts`: no request leaves; with the marker record nothing is asked (prepared with the AI plan on, prepared with it off, opened after it was turned on); "Improve with AI" asks once; a refusal of the door is shown in the picker; a cancel removes the marker record too.

**Stop and ask.** A line of `pipeline-steps.ts` or `choose-plan.ts` would have to change: **(S)** (the marker exists so that none does).

**Acceptance.** The two new test files; the unedited tests of `choose-plan` and `regenerate-plan`; the web type check and linter; on `dist-control`, once by hand: a pick from the middle of a sentence, prepared, opened (no `/plan` request in the network log), "Improve with AI" pressed (one request); `gate: ok`.

---

## P448 — The summary short, and TE-72

**Effort: High.** **Depends on:** P440. **Real calls: at most $0.07.** The summary may stay off (AB-2): nothing else waits for it.

**Objective.** A wish of the kind `summary` gives one short that tells the whole video; five are exported for the founder to judge.

**Read first.** `experiments.md` TE-72; plan D-936, AB-2, §11 "The summary (`@w1s`)", §6.2 step 2 (a summary's 6 parts), §8.3's summary row, §16's TE-72 row; `shorts_prompt_wish.rs` and its snapshot test (P431's, P443's revision if one was made); `shorts_prompt.rs` lines 125 to 140 (the schema).

**Do.**

1. `shorts_prompt_wish.rs`: the variant `@w1s`: the count rule replaced by the summary's text; "up to 4 runs" (3rd of 12) replaced; **its own schema** (6 parts); its snapshot beside the others. The unit test now guards three places of `rules()`.
2. The server: a wish of the kind `summary` is accepted (P431's 400 goes; its case in `shorts_wish_route.rs` becomes "is answered as `@w1s`"); `want` is 1.
3. `shorts_asked.rs`: a summary's config: `max_parts` 6, 45 to 90 s; its tests.
4. The page: the card's choice and §8.3's row, both only while `ASK_SUMMARY` is true. **The constant stays false in the commit.**
5. **TE-72:** `dist-control` built once with the constant true in the working tree; five summaries from five videos (the kit's and the founder's), with the AI's styling off, exported into `$KIT/te72/`; the ledger before and after; then the constant restored. `experiments.md` TE-72 filled with what is measured (parts, length, inside 45 to 90 s); "would post" is the founder's at CP 1.

**Stop and ask.** The budget is used: "real calls owed" **(U)**. No summary comes back as one short inside the band after one change of the text: `ASK_SUMMARY` stays false, said at CP 1 **(U)**.

**Acceptance.** The snapshot tests; `shorts_wish_route`; `shorts_asked`'s tests; `git diff` shows `ASK_SUMMARY = false`; the five files; `gate: ok`.

---

## P449 — The control, from end to end

**Effort: High.** **Depends on:** P447, P445.

**Objective.** The whole of the control is proven in the browser, on a narrow screen and by keyboard; with the flag off none of it exists.

**Read first.** Plan §14.1's rows for `control.spec.ts` and `control-off.spec.ts`, §14.3, §15.1 points 6 and 7; `control.spec.ts` as P442 left it; `web/playwright.config.ts` lines 60 to 80 (`FLAG_SUITES`); V6.8's `layers-off.spec.ts` as the model.

**Do.**

1. `control.spec.ts` gains: "Ask for more" adds rows under the old ones and keeps them; a reload during a later batch comes back to the same place; a hand-picked short is made with **no request to the server** (the fake counts every request); both survive a reload; the limit reached: the words, and the rules and the picker still work; the money stop's words; the empty ready list and its three buttons.
2. The same paths' main steps at 360 px wide, and the card and the picker by keyboard only.
3. `control-off.spec.ts`: flag off: no new request, no new row on any page, no new database version. Its name joins `FLAG_SUITES` (an added line).
4. `dist-control` built again; the `media-control` project whole, once; `control-off.spec.ts` once on the flags build.

**Acceptance.** Both specs green, with their counts; the type check of `tests-e2e`; `gate: ok`.

---

## P450 — The CP 1 page; push 5. **Milestone M5**

**Effort: High.** **Depends on:** P449, P443, P448.

**Objective.** The founder can judge the control, the summary, the margins and the privacy words on one page, by clicking.

**Read first.** Plan D-903, §18.2's CP 1 row, §18.3 (O-1 to O-6), §7.3's levers, §12 "What leaves the device"; V6.8's page builder (`$KIT/harness/cp1-v68-page.py` and its config); `docs/v6.9/margins.md`; `$KIT/te70/`, `$KIT/te72/`, `$KIT/trial-pick/`.

**Do.**

1. **Six hand-picked shorts,** made through the picker on `dist-control` from the middle of one sentence to the middle of another, exported, each with the Lab's clipped-word measure at its two edges.
2. `C:/Users/Mayan/v6.9-review/cp/index.html`, outside the repo, from the product's own build. **The measured facts first:** TE-67 and CP 0's answer; TE-69's table for every way of paying (monthly, yearly, each with an affiliate's share), and what leads if BP4 says so; TE-70's length and "not there" numbers; the two trials; what is owed.
3. **Then at most 10 questions, clickable, the recommended answer first:** each topic short: is it about the topic (yes or no at its file); each hand-picked short: does it start and end cleanly (with O-3, the least length); each summary: would you post it; is the card clear (its screenshots, and the running app's address); is the picker usable; keep 100 requests, or pull a lever of §7.3 (with O-2, the price cards); the free plan's numbers (O-1, O-4); should an untouched card on Free wait for a click (O-5); the money stop's two values (O-6); the wish's privacy words, in full (approve or change).
4. The key (which file is which request) sealed in `$KIT/cp-key.json`. The page opened once and its players checked. The PR's body says "Checkpoint answer pending".

**Acceptance.** M5's lines (BP3), each in the entry. `cargo deny check`; push 5; push 4's CI run read.

---

# Batch B6 — Right, fast, proven

## P451 — What the founder named at CP 1

**Effort: by the answers.** **Depends on:** CP 1's answers, written into the plan (§18.2, §18.3) and the entry first.

**Do.** Each change named, small, with its test, by the smallest code that does it. A limit the founder changed is one constant in `meter.rs` with its test and its row in `margins.md`. **`ASK_SUMMARY` becomes true only on the founder's "would post" for at least 3 of 5;** else it stays false and that is written. O-1 to O-6: each answered value in its constant or its words. The privacy words as approved. CP 0's answer, if it was still open. `copy/control.ts` and `copy/meter.ts` read once as a whole, aloud: plain, short, no promise the product does not keep. A change that would open the editor or add a screen: not here; named for later, with the reason **(U)**.

**Acceptance.** Each answer has its line "done", "kept" or "later"; the touched tests; `dist-control` built again if page code changed; `gate: ok`.

---

## P452 — Speed and size

**Effort: Medium.** **Depends on:** P451. Nothing committed but the readings, unless a reading asks for a fix.

**Do.** Five runs an arm, taking turns, the middle one read, the machine otherwise idle (say so to the founder first, with the time it takes as measured on the first run). **G-14:** the export against `$KIT/base/` (within 1%); with the flag off, the long page's time to its list against the base (within noise); the picker's opening on the 90-minute transcript (within 500 ms on d1) and typing in its search box. **Size** (`pnpm build`): the main bundle's and the render module's compressed growth against the base (the module under 25 kB, plan §15.1's assumption). The table into the entry and `experiments.md`.

**Stop and ask.** The export or the flag-off page is slower after one honest look for the cause: **(S)**. The picker or the module's size is outside: reported **(U)** (BP4).

**Acceptance.** The table; `gate: ok`.

---

## P453 — The last failures

**Effort: Medium.** **Depends on:** P452.

**Do.** The rows of plan §15.5 that name P453, each made to happen once in the browser: the disk has no room for a later batch (the room is checked before the copy: nothing is copied and the room needed is said); a second tab has the same list open (the later save wins, as today), and two tabs each ask for more (no row is written over). Then §15.5's table read through: each row has its proof and where it is.

**Acceptance.** The table with its proofs in the entry; what was found fixed with its test; `gate: ok`.

---

## P454 — The audit before the merge

**Effort: High.** **Depends on:** P453.

**Do.** One fresh agent that has seen none of the build reads `git diff $BASE` against plan §15.2, §15.4 and §15.5, and reports faults by severity with file and line. **First:** the money paths (`count_ask`, the deposit, the refund, the stop, the hours); the wait's rule in both places; the later batch's gate and its pauses; every place an old file reaches new code (SAB 4); the stutter fix's call sites. Each finding is checked in the code before it is believed. What is real is fixed, each with a test that fails without the fix; "small" ones may be left, listed. Then the `media-control` project whole, once, and every server test once.

**Acceptance.** Every finding has its ending; none open above "small"; `gate: ok`.

---

## P455 — Flag off, meter off. **Milestone M6**

**Effort: High.** **Depends on:** P454, and no commit that changes code after it.

**Do.** Plan §15.1's eight lines against `$KIT/base/`: (1) the built files and sizes (`pnpm build`, `check-hosts`), and no marker string of `control.ts` in a flag-off build; (2) the drawing lists; (3) the two exports, frame by frame and sample by sample; (4) the request bodies' and the prompts' bytes; (5) meter off: every server test green and unedited outside the named classes, the 404 with and without a bearer, no row in the new tables; (6) the databases' versions; (7) `control-off.spec.ts`; (8) **meter on, flag off,** against a fake whose `healthz` says `ai_meter`: the long page works and shows no wrong count; a Free person's 4th request ends as a list "Picked without AI"; a video that does not fit in the month's hours shows its card with "Start over"; the account page makes no new request. Then, detached and one after another, once: the look, sound, link and layers suites. A failure is first run at `$BASE`; a known flake is re-run once and recorded.

**Stop and ask.** Any of the eight lines is not equal: found and fixed here, and the line again; cannot be: **(S)**.

**Acceptance.** The eight lines and the suites' counts in the entry; M6's lines; `gate: ok`.

---

## P456 — Copy-back, the sheets, the report; push 6. **Milestone M7**

**Effort: Medium.** **Depends on:** P455. No code. **DECLARED CHANGE DC-72.**

**Do.** Plan §20, each row (TS §49 marked as not built; TS §52's quotas and PS §12's plan table rewritten as built); the notes Setup left are removed. `docs/v6.9/margins.md` final: the measured numbers and the founder's decision on the limits. `$KIT/close.md`: the Close step by step; **the two prices production must hold** (`PLAN_PRICE_*`), because the stop, the deposit and the per-person ledger use them; **how to size `AI_MONTHLY_CAP_USD`** (the people who pay × the paid stop is the safe value; the typical cost × the people is the expected one); the exact values the founder sets and where, in their order (the merge, everything dark; then the meter and the flag in one sitting, the server first); what each live check does; the roll-back, fastest first (plan §15.6). The plan's exit checklist (§19). The spend's total against $0.75 and every "real call owed". `cargo deny check`; push 6; its CI run read when it ends; the PR's body in plain words: what a person gets, what is off, what is owed.

**Acceptance.** M7's lines in the entry.

---

# Close — The merge, the meter and the flag, the live check, the tag

**Effort: Medium.** **Depends on:** B6; CP 0 answered; the founder at the keyboard.

1. Push 6's run is green. The founder marks the PR ready and merges. `main`'s run read; live with everything dark: `/healthz` names the merge commit and has no `ai_meter`; the header checked; the built flags read. **Live check 0, in their own Chrome:** the Visuals tab does not scroll into empty space; one export plays smoothly; an old short is unchanged.
2. **In one sitting.** The founder checks the two `PLAN_PRICE_*` values and the cap on Render against the sheet, sets `AI_METER_ENABLED=true` there, and waits until `/healthz` says `ai_meter: true`. Then they add `shorts_control` to `OFFCUT_FEATURES_ON` on Vercel and re-run `deploy-web`. **The server is live before the page.**
3. **Live check 1, in their own Chrome:** the card on a long video, and the counter; a wish with a topic and a length; "Ask for more shorts"; a short picked by hand (no request in the network log), then "Improve with AI"; a reload in the middle of a later batch; the two lines on the account page; the privacy page's new rows. The local ledger is not involved: the founder reads their own account's export for the counts.
4. Anything wrong live: `shorts_control` off first, then the meter (plan §15.6); the finding recorded; the fix as its own prompt.
5. At the founder's word: the annotated tag `v6.9` on the merge commit, pushed. The closing entry: what shipped, the Close step by step, what is known, roll-back, "Not run" with reasons. `BP` §8A.9's row "As built". The memory notes. The runner to `sh2clips/archive/CLAUDE-v6.9-batch-runner.md`.
