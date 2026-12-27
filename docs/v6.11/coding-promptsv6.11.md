# Offcut V6.11 — coding-promptsv6.11.md (Setup, Prompts 565–605 with 578b and 600b, Close)

Source documents: `docs/v6.11/v6.11implementation.md` (the plan, draft 5, the final draft: **§n**; decisions **D-1160 to D-1217**, D-1218 to D-1229 free; the founder's answers **AC-22 to AC-43**; declared changes **DC-91 to DC-95**; invariants **INV-34, INV-35**), `docs/v6.11/v6.11buildplan.md` (the build plan, **BPn**: batches **B1 to B4**, milestones **M0 to M5**, the stops agreed in advance) and `docs/v6.11/experiments.md` (**TE-85 to TE-97**, G-17). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (Entry 538 is Setup's). Written 2026-12-27 against the code at `v6.10-build` = `7df6a9b`. The files and symbols the prompts name were opened by the planner or by the four audit rounds (`reports/v6.11-audit-1.md` to `-4.md`, outside the repo; their prompt numbers are an earlier draft's).

**How to use.** The founder types `Run B1` to `Run B4`, then `Run Close`; `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the V6.11 runner, outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch, in its first ten minutes:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed; ask them **all at once, as clickable options** (the recommended one first, each option's consequence in one line, no code names); write the answers to `$KIT/session-answers.md`; then run the prompts in order **without stopping**.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5.2; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Testing: only what is being written, once.** The new tests; the existing tests of each existing file changed, by test file; the type check and the linter of the touched package; clippy of each crate touched. The browser specs run where a prompt says. The older media suites run once, in P604. CI is the broad run.
4. **Milestones.** A prompt marked **"Milestone M<n>"** ends by running that milestone's list (BP3) and writing each line's result into its entry. A red line with a row in BP4 takes that row; any other red line is a stop (S).
5. **Stops.** Every "Stop and ask" is **(U)**, decided unattended (take the stated default, mark the entry "Decided unattended (reversible)", list it in the report) or **(S)**, stops the chain (commit what is proven at a clean point, stop, put the question first in the report). BP4 settles the known ones. **If the founder is at the keyboard,** ask and go on with the answer.
6. **A batch starts** only if the one before has its last commit and its milestone ticked, and its checkpoint, where it has one, is answered. A prompt too large stops at a clean point, commits what is proven, and the rest is `P<nn>b` in the same batch; it counts towards the 54 (AC-42).

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change, the tests to run, and **the one thing most likely to break**. Then read the previous prompt's five lines in `$KIT/handoff.md`.

Short forms, as in the plan: S = `crates/offcut-scene/src`, R = `crates/offcut-render/src`, WR = `crates/offcut-wasm-render/src`, UC = `web/src/usecases`, C = `web/src/ui/components`, BK = `web/src/workers/bake`. **px** = pixels of the 1080 × 1920 short, unless it says "of the recording". **Cutout, matte, bake:** plan, "How to read it".

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a      # load it; never print it
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
KIT=/c/Users/Mayan/v6.11-review/kit          # durable: handoff.md, session-answers.md, inventory.md, map.md, base/, look-ref/, te87/ … te97/, g17/, harness/, stack/, tools/, logs/
T3=/c/Users/Mayan/v6.11-review/test3         # the eight strangers' clips, their cutouts, the scripts clean.py and look.py: read only
BASE=$(cat $KIT/base.txt)                    # written by Setup: the commit v6.11-build starts from, after the merge
git branch --show-current                    # v6.11-build, always
```

`$SCRATCH` is the session's scratchpad (throwaway); **anything a later batch needs goes in `$KIT`**. `$KIT` already holds the planner's `map.md`, `handoff.md` and `session-answers.md`: add to them, never overwrite. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r`; ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext`; ffmpeg writes PNG, not JPEG, from a grey full-range file; never edit a script while it runs; before a Rust build check C: has at least 10 GB free.

**The Android app is built on this computer at the same time,** in `sh2clips/offcut-app/`. Never edit, run, commit or stop anything there. Its servers hold ports **8080, 4183, 4184, 4187, 4188 and sometimes 4190**: never stop them, never test against them. **V6.11's own local API listens on 8091,** the proxy on 4180. **Before a browser test, compare the served `index.html` with the build's by hash:** V6.10 once measured the app's page for 14 minutes, because the test tool took the server that was already on the port. Before a measurement look whether the computer is busy (`tasklist`), and wait, or say so in the entry.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, the named places of every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; code by `grep -n` for the symbol then a ranged read. Never read the specs, the plan, the changelog or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file and §6 every new name: **use those names, letter for letter.**
3. **Prompts name places by symbol.** A line number in the plan is the base's: find the place by the symbol or the text.
4. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
5. **Precedence.** The founder's requirements (plan §1.4) and AC-22 to AC-43, then D-1160 to D-1229, bind, also where they refine TS, PS or BP. Otherwise TS wins over the plan, and PS over both.

**During implementation**

1. Only this prompt's scope. **What the plan does not name is left out** (requirement 7). A new file under `crates/`, `server/`, `web/`, `scripts/` or `fixtures/` needs its TS §5 row in the same commit.
2. **New behaviour goes into new files.** An existing file changes only if plan §15.2 lists it, by added lines. A removed or changed line needs its `ALLOW` pattern citing its D- or DC-number, in the same commit; plan §15.2's second table names them all. Any other needs a D-number (D-1218 on) in the plan and the entry first (BP4).
3. **Closed** (D-1164; no line, no new file): `offcut-dsp`, `offcut-detect`, `offcut-text`, `offcut-entitlement`, `offcut-vision`, `offcut-plan`, `offcut-types`, `offcut-api-types`, `server/`. **Open for one new file and one line in B1:** `offcut-mp4`, `offcut-wasm-core`. **Open in B4 only, for plan §15.2's lines:** `offcut-scene`, `offcut-render`, `offcut-wasm-render`. **Frozen:** every golden, snapshot, fixture, spec and test at `$BASE`, beyond the classes plan §15.2 names. **Never touched:** `start-export.ts`, `media.worker.ts`, `cancel-job.ts`, `frame-clip.ts`, `clip-store.ts`, `convert.ts`, the time map.
4. **With the flags off, nothing of this release is fetched, computed, written or offered,** but DC-91 to DC-95. `FEATURES` is read at run time, so the bundler removes nothing by itself: **an old file reaches a new use case or store only by `await import()` behind its flag, and a new component only by `lazy()`.** The two exceptions are `state/background-store.ts` and `usecases/opened-as.ts` (plan §15.1), which import nothing of this release but types. One old file reaches ours without a flag: `delete-account.ts`, by `await import()`, so that a deleted account leaves no wall and no cut-out (plan §15.3). **A lazy file that does not load must leave today's behaviour:** every such `import()` has its `catch`.
5. **The original recording is never written, moved or deleted (INV-35).** Every file of this release lies in `clips/<clipId>/room/` or `walls/`. A test that needs a damaged or missing file damages a copy, or a file of `room/`.
6. **No baked picture and no title behind a person in a Free export (INV-34).** The worker decides it from the verified token; the page's two layers before it only keep a person from meeting the refusal.
7. **A failure of this release falls back to today's behaviour (plan §15.4).** Nothing of it may fail an export, a short's opening or the start of the page when a background is absent, gone or damaged.
8. **Every graphics device and every `VideoFrame` is let go on every ending,** a throw and a cancel too. An undestroyed device made later requests hang on this computer (A-18); an unclosed frame stops the decoder.
9. No source file over 700 lines above its test module (`node scripts/check-file-tree.mjs`); plan §1A lists the ones with almost no room. Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style (the copied library is the one exception, D-1180). No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. `cargo fmt` before every commit that touches Rust. After a change under `web/tests-e2e`: `pnpm exec tsc --noEmit -p tests-e2e/tsconfig.json` in `web/`.
10. **Words a person reads** come from plan §9, §10 and §14 and stand in `copy/background.ts`, `copy/control.ts`, `copy/messages.ts` or `copy/landing.ts`. **No use case imports `copy`** at its top: a use case answers with a reason, the component words it. Never "real", "looks 100% real" or their kin about a new room. Every tuned number is a named constant in the file the plan names. A temporary file is `zz-…`/`zz_…` and is deleted, or kept in `$KIT`, before the gate.
11. **A component's test** is a `*.test.ts` file whose first line is `// @vitest-environment jsdom`, without JSX: the runner takes no `.tsx`. **The real model runs only on this computer:** every test of the steps around it uses `fake-cutter.ts` or injected codecs.
12. **Imports.** A use case that calls another needs its row in `web/eslint.background.js` (made in P565), and so does a `persistence` file that takes a type from `state`; each prompt adds its own rows there. `eslint.config.js` is full.
13. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.local`, `.env.deploy`, a token or a key; never `cat` those files; never source `.env.deploy`. No prompt needs the AI's key.
14. **Privacy.** No picture, face or video leaves the computer, for any service or test. No new analytics event and no new member of one (D-1166). **No face of a real person in the repo, stock or not;** no real video's link, ID, title or words either: test clips, frames and recordings stay in `v6.11-review/`. Pictures drawn for tests are made figures; a comparison with a real clip runs from `$KIT`, never from the repo (C3-13).
15. **No real AI call and no spend** in any prompt: recorded answers and the fake API only.
16. **No new dependency,** in Rust, in the page or in the tests (plan §3), and no download. **Ask before installing anything.**
17. `offcut-app/`, `offcut-helper-yt/`, `C:/Users/Mayan/app-review/` and the older kits are never edited: what is needed is copied. The study folder is never named outside `docs/`.
18. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`, anything from `v6.11-review/` but what plan §3 names, or a video. Long runs detached, logs in `$KIT/logs/`, read from a tail; no foreground command over 10 minutes; at most four Python renders at once (memory). Stop only programs the session started, by their process id. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
19. **Builds.** `web/dist-room/` (both flags on, port 4186) and `web/dist-brand/` (**the flags off:** the flags that are live today, port 4185) only through `$KIT/harness/build-keyed.sh`; a keyed build's variable is unset afterwards (the gate checks). Built again only when page or wasm code changed since. `pnpm build` (production) only in P569 (once, for the fake cutter's marker), P594, P596 and P604.
20. **Types.** `offcut-types` is closed, so no type crosses anew. After a change of a wasm crate's public functions: `pnpm build:wasm`, and `web/src/gen/*.ts` in the same commit if they changed.
21. **Branch.** Commit on `v6.11-build` only; push only where the prompt says, after `cargo deny check`. Never push `main`, force-push, merge, tag, or change Render, Vercel, GitHub variables or provider settings. Before a push, read `gh repo view --json visibility`: on PUBLIC push; on PRIVATE leave the push to the founder's public window and say so (BP4).

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision in the plan. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then the tests of "How to use" point 3; then `bash scripts/v611-gate.sh > $SCRATCH/gate.txt; echo $?` (the exit code read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. Add an entry of **about 25 lines** to V6 CL in the same commit: what changed, differences from the plan, the DC lines, every `ALLOW` pattern added and its number, the tests run with their counts, the milestone's lines where the prompt ends one, "Batch: B<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Commit `V6.11 P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>`. The commit's title is the prompt's title.

**In each block below,** "New files" and "Changes" name every file of the prompt but these, which any prompt may touch: `docs/v6/v6changelog.md`, `docs/technicalspec.md` (§5's rows), the plan's ticks and "As read" notes, `docs/v6.11/experiments.md` (results), `scripts/v611-gate.sh` (its `ALLOW` rows), `web/eslint.background.js` (its rows) and `web/src/gen/*.ts`. A test file named in plan §12 stands beside its source and belongs to the prompt that plan §12 names.

---

# Batch B1 — The bake works on real videos

## Setup — The branch, the documents, the gate, the kit. **Milestone M0**

**Effort: Medium.** **Depends on:** B1's pre-flight.

**Objective.** `v6.11-build` holds these documents; the gate is one script; the kit exists and says what it really holds.

**Read first.** Plan §1A (the table), §3, §15.2 whole; V6 CL's last entry (537); `scripts/v610-gate.sh` (the model: read it once, whole); `C:/Users/Mayan/v6.10-review/kit/` by `ls`, then its `base/README.md`, `harness/build-keyed.sh`, `harness/base-lists.sh`, `harness/p535-base.sh`, `stack/make-creator.sh`, and what `grep -n "4190\|index.html" harness/*.sh harness/*.mjs` finds about comparing the served page.

**New files.** `scripts/v611-gate.sh`; the four documents of `docs/v6.11/` (they are there, untracked). **Changes.** `.gitignore`.

**Do.**

1. Check the tree: on `v6.10-build` at `7df6a9b`, only `docs/v6.11/` untracked. `git fetch`; read what `git diff --stat 7df6a9b...origin/main` names (**three dots:** with two it names V6.10's own files too; planned: `main` = `b328309`, two files of the Android app). `git switch -c v6.11-build` from `7df6a9b`; `git merge --no-ff origin/main` with the message `V6.11: main taken in`. A conflict, or a file of product code in that merge that plan §1A does not know: stop **(S)**.
2. `mkdir -p $KIT/{logs,base,look-ref,tools,stack,harness,g17}` and `$KIT/te87` to `te97`; the merge's hash to `$KIT/base.txt`. `handoff.md` gains a heading "The build"; `session-answers.md` gains the pre-flight's answers under a heading of its own. Make the empty folders `C:/Users/Mayan/v6.11-review/{rooms,mine,cp1,cp2,cp3}`.
3. Copy from `C:/Users/Mayan/v6.10-review/kit/` (read only): `harness/` (scripts only), the scripts of `stack/` (no log, no pid file, no file with a key), `tools/gitleaks/`, `base/compare-lists.py`, `base/make-shorts.py`, `base/shorts/`. In every copied script the kit's path becomes this one: `grep -rnE "v6\.[0-9]+b?-review" $KIT/harness $KIT/stack | grep -v "v6\.11-review"` is empty afterwards (some still name V6.7's kit; 4B-8). **The API's port becomes 8091** in `stack/api-local.sh`, `stack/proxy.mjs`, `stack/stack.sh` and wherever `grep -rn 8080 $KIT/stack $KIT/harness` finds it; after a start, the commit that `/healthz` names is this branch's, else something else answered. Keep V6.10's refusal of a server that the test did not start. `build-keyed.sh` learns to take a flag list and a folder of `$KIT` (P604 builds each flag alone; 4B-23).
4. **`$KIT/inventory.md`:** the 14 recordings of `corpus/long/` with their numbers L01 to L14 as `INDEX.md` has them: size, length, codec, frame rate (constant or not), turn, full range or not, whether there is a stored plan; the 11 test shorts: which are of one part and which of several, which shot kinds they hold, whether a title stands in their first two seconds; the 8 clips and `clip 9` of `$T3`; the fixtures that are turned, HEVC, 60 frames, uneven, with B-frames (`fixtures/manifest*.json`). **What of plan §15.5's materials is missing is said here,** with how it will be derived. No title, link or words. **Made now, outside the repo:**
   - `$KIT/strangers/`: the eight clips of `$T3` copied as they are (`-map 0:v:0 -c:v copy`: some carry data tracks) with a speech track from `testclips/` laid under each; they have no voice of their own (4E-1). P579, TE-87 (c) and TE-90 use these. A second one of clip 6 cropped so that the picture slides by a known, small amount (P575).
   - `$KIT/people/`: from clip 6 (or 2) the kinds that the repo's fixtures have only without a person: marked as turned, HEVC, with B-frames, with dropped frames, at 60 and at 50 frames (4E-3). P571, TE-87 (a), TE-90 and M1 use these; the fixtures stay for the tests in the repo.
5. **The kit's account is a Creator in the local database** (port 9000): `make-creator.sh` run once and checked; and the way back to Free tried once.
6. `.gitignore` gains `web/dist-room/`.
7. `scripts/v611-gate.sh` from `v610-gate.sh`: `BASE` from `$KIT/base.txt`'s hash, written into the script; branch `v6.11-build`; `ALLOW` empty; **additive** = plan §15.2's first table, file by file, and after it the files that only its second table or DC-94 names, and the existing tests that gain cases; **closed** = SAB 3's list; **new files in the open crates only** at the places of plan §4; new page files only at the places of plan §4. New: `web/public/models/cutout-v1/` may hold exactly plan §3's files, by hash; no picture under `web/`, `fixtures/` or `crates/` that is new and not named in plan §4; the new build folder in its private list and its ignore checks; its own name in the study check's exemptions; the runner found by a whole line that is `# V6.11 batch runner (Offcut)`. Each list proven once by a scratch change that makes it fail, then undone.
8. Spec notes, no content moved: TS §51 and PS §9.5 each get under their heading: "Where `docs/v6.11/v6.11implementation.md` refines this section, the plan binds until P605 copies it back."
9. The floor, without a local run: the counts of the last full CI run on `main`, copied into the entry. `cargo deny check`.
10. V6 CL **Entry 538:** V6.11 opened; the base; the requirements; what is in and out; DC-91 to DC-95, INV-34, INV-35 named; the gate's lists; what the inventory lacks. Commit `V6.11 setup: the documents, the gate, the kit`. No push.

**Stop and ask.** The tree is not as step 1 says: **(S)**. `cargo deny` reports an advisory on the base: BP4. The kit of V6.10 lacks something step 3 names: **(U)**, said in the inventory.

**Acceptance.** M0's four lines in the entry.

---

## P565 — The two flags, the test build, the words' file

**Effort: Low.** **Depends on:** Setup. **DECLARED CHANGE DC-94** (the flag list).

**Objective.** `new_background` and `words_behind` exist, off; `web/dist-room/` builds with both on and is served on port 4186; the words of plan §10 stand in one file.

**Read first.** Plan D-1160, §3's last paragraph, §10 whole; `web/src/config/features.ts` and its test (how `brand_kit` needs `finished_look`); `package.json`'s `build:e2e:brand` and `e2e:media:brand`; `web/playwright.config.ts` by `grep -n "BRAND_\|media-brand\|4185\|FLAG_SUITES"`; `web/eslint.brand.js` and `web/eslint.layers.js` (how the one spreads the other's rows); `web/src/copy/brand.ts` (the form).

**New files.** `web/src/copy/background.ts`, `web/eslint.background.js`. **Changes.** `web/src/config/features.ts`, `web/src/config/features.test.ts`, `package.json`, `web/playwright.config.ts`, `web/eslint.layers.js`.

**Do.**

1. `features.ts`: two members, default false, each with its doc comment. A build with either and without `finished_look` throws, with the flag's name in the message. Neither needs the other.
2. `features.test.ts`: the list of every flag gains two (`ALLOW` cites D-1160); each alone with `finished_look`; each without it throws.
3. `package.json`: `build:e2e:room` = the brand line plus `new_background,words_behind`, into `dist-room`; `e2e:media:room`. `playwright.config.ts`: the project `media-room` (`background.spec.ts` and `behind.spec.ts`, which do not exist yet; 4186, `dist-room`) and the project `media-room-off` (`background-off.spec.ts`; 4185, `dist-brand`), their servers started only where the build exists and **never a server that is already there** (`reuseExistingServer: false` for 4186; for 4185, which the brand's project shares, a check of the served `index.html`); the three names kept out of every other project.
4. `copy/background.ts`: every sentence of plan §9.1, §10.1 to §10.6 and §14, word for word, as constants or small functions (minutes, megabytes, per cent). First line: a comment that the words are drafts until CP 2. Nothing imports it yet.
5. `bash $KIT/harness/build-keyed.sh <repo> build:e2e:room p565`, detached. Read the built flags in the bundle and list every flag in the entry. Into `$KIT/handoff.md`: the build commands, which folder means what, the ports.

**Stop and ask.** None beyond BP4.

**Acceptance.** The features test green; the built flags right; the web type check and linter; `gate: ok`.

---

## P566 — The line for a very poor recording

**Effort: Low.** **Depends on:** Setup. **DECLARED CHANGE DC-91.**

**Objective.** A person who brings in a very poor recording reads one quiet line while it starts; nobody else does; nobody is stopped.

**Read first.** Plan D-1167, §10.7; `$KIT/map.md` on `ProcessingCard`, `SourceGate`; `UC/import-source.ts` where `info` is set; `web/src/state/source-store.ts`: `EMPTY`; `C/ProcessingCard.tsx`; `C/SourceGate.tsx` around "Start"; `web/src/persistence/schema.ts`: `ClipRecord.sourceBytes`; `web/src/copy/control.ts` (its form).

**New files.** `web/src/usecases/poor-recording.ts`, `web/src/ui/components/PoorRecording.tsx`. **Changes.** `web/src/usecases/import-source.ts`, `web/src/state/source-store.ts`, `web/src/ui/components/ProcessingCard.tsx`, `web/src/ui/components/SourceGate.tsx`, `web/src/copy/control.ts`.

**Do.**

1. `poor-recording.ts`: `isPoor({ width, height, bytes, durationMs, fps? })`, pure, with D-1167's three named constants; the short side is the smaller of width and height as shown. An unknown size or a length of 0: not poor. `poorDrop(clipId)` reads the record's `sourceBytes`; a clip that is a short of a long video answers false without reading (its bytes are its parts').
2. The numbers of the 14 recordings of `$KIT/inventory.md` as a table in the test: width, height, bytes, length, nothing else (no name). None is poor; 640 × 360 is; 854 × 480 at 0.03 is; 854 × 480 at 0.08 is not; 1920 × 1080 at 0.01 is not; a frame rate that is unknown counts as 30.
3. `PoorRecording.tsx`: one line in the quiet style that the card already has. In `ProcessingCard` under what is there; in `SourceGate` above "Start".
4. Looked at once in a browser on the flags-off build: a poor dropped file, a poor long file, a good one.

**Stop and ask.** A number must move: BP4 **(U)**.

**Acceptance.** Both test files of plan §12; `import-source`'s and the two components' existing tests; type check, linter; `gate: ok`.

---

## P567 — A title added by rules can be switched off; the baselines

**Effort: High.** **Depends on:** P566. **DECLARED CHANGE DC-92.**

**Objective.** Every short that shows an opening title has its row in the list, and "Regenerate" keeps it switched off; every later comparison has its base, made from this tree.

**Read first.** Plan D-1168, §15.1; `UC/toggle-rules-hook.ts` whole; `UC/carry-overrides.ts` whole; their tests; `web/src/state/short-hook.ts` whole (`isRules`, `hookIn`); `crates/offcut-plan/src/validate.rs` by `grep -n "HookTitle"` (what is added, and its id; read only: the crate is closed); `$KIT/harness/p535-base.sh` and V6.10's `base/README.md` (what a base holds).

**New files.** None. **Changes.** `web/src/usecases/toggle-rules-hook.ts`, `web/src/usecases/carry-overrides.ts`, `web/src/state/short-hook.ts` (two exports) and their tests.

**Do.**

1. **First the tests, on today's code; they must fail:** a model's plan with a hook text and no title item, whose `kept` names the added id: a row; switched off; Regenerate; still off, both when the new plan has a title of its own and when it has none. A plan whose own title was dropped, with the added one kept: a row for that one. A plan with a kept title of its own: one row, as today. A rules' plan: as today.
2. `rulesHookRow`: D-1168's condition. **The switch (`toggleRulesHook`) writes the id that the row found, by the same function;** `switchedIn` of `carry-overrides.ts`: the row known on both sides, and the added title a pair of its own in `carried()` (4C-5). The changed lines' `ALLOW` rows cite D-1168.
3. In a browser on the flags-off build: a recorded plan of that kind; the row; off; the title is gone in the picture; "Regenerate"; still gone.
4. **The baselines of plan §15.1, from this tree.** `dist-brand` built (the flags that are live today) and copied to `$KIT/base/dist-base/`. Then, by `p535-base.sh` made this release's: the drawing lists of every tenth frame of the 11 test shorts and 3 clips; two exports (a clip, one stitched short), each made twice, so that the base's own difference between two runs is known; the export key of a fixed clip; the body of a `/plan` and a `/shorts` request; the prompt snapshots with their hashes; the sizes of the main bundle and the render module, raw and compressed; the IndexedDB versions and the folder names in the browser's storage; the time of an export, of a short's opening, of the page's start. A `README.md` beside them, with how line 3 of plan §15.1 is read. The Android app's work is looked for before the timed ones. **Too large:** steps 1 to 3 are this prompt, the baselines (4 and 5) `P567b`.
5. **This tree against V6.10's own product** (`C:/Users/Mayan/v6.10-review/kit/`: its base's lists, bodies and snapshots): nothing differs but what DC-91 and DC-92 name. A difference is explained before going on.

**Stop and ask.** Step 1's tests do not fail: read why; the row exists already in another way: **(U)**, said in the entry.

**Acceptance.** The tests' red and green output; the baselines with their README; type check, linter; `gate: ok`.

---

## P568 — The cutter's code taken in

**Effort: High.** **Depends on:** P565.

**Objective.** The part of Longpipe that this release needs stands in the repo, compiles, is left alone by our linter, and draws the cutout the speed test drew.

**Read first.** Plan D-1180, §3; `C:/Users/Mayan/v6.11-review/library-source/web-bg-removal/src/longpipe/` (commit `89de663`; **the tree `longpipe/` beside it is another version, not to be used**): `model/backends/webgpu/index.ts`, `model/render_op.ts`, `model/backend.ts` (their exports and imports first), `model/tier_model.ts`, `model/tier_config.ts`, `model/networks/optical_flow_net.ts`, `utils/loadWeights.ts`, `utils/fp16.ts`; **`web-bg-removal/src/model/longpipe_inference.ts` whole (the file that joins them, and where the copy starts)** and `registry.ts` beside it (read only); `C:/Users/Mayan/v6.11-review/speed-test/` (the page that ran it: how it makes the backend, feeds a frame, reads the output); `web/eslint.config.js` by `grep -n globalIgnores`; `web/tsconfig.json`; `web/src/workers/asr` for how a `?raw` or a model file is imported.

**New files.** `web/src/workers/bake/longpipe/**` with `LICENSE` and `ORIGIN.md` (inside `workers/`, where our layer rule allows the import). **Changes.** `web/eslint.config.js` (one entry).

**Do.**

1. `$KIT/harness/take-longpipe.mjs`: starts from `longpipe_inference.ts` without its WebGL import (D-1180; 4C-1), follows the imports, copies only what is reached (about 130 files, half of them shaders), and does D-1180's mechanical changes, among them **`type` on every import that is only a type** (4B-6): the script asks the TypeScript compiler, not a pattern. Run twice: the same files.
2. The hand-made changes of D-1180, each with a comment `OFFCUT:` that says what and why. Nothing else is touched: no tidying.
3. `ORIGIN.md`: the source, the commit, the files taken, what the script does step by step, the list of marked changes, the weights' hashes and licence, **and that the maker does not publish what the model was trained on**. `LICENSE` with its "Copyright" lines.
4. No foreign address is left: `git grep -nE --untracked "https?://" web/src/workers/bake/longpipe` names only licence or comment lines.
5. A scratch page on this computer (outside the repo, served from `$SCRATCH`) runs the copy with the weights of the speed test on one frame of clip 6 and one of clip 2 (sides swapped): the cutout equals the one of the speed test's code on the same frame within 1 of 255 everywhere; **and so do ten frames in a row with the flicker control on** (one frame alone would not show that it is missing).
6. **It builds:** a scratch entry that imports the copy goes through Vite under `web/tsconfig.json` (`verbatimModuleSyntax`) and runs step 5; the entry is deleted afterwards. In the product's own build nothing of the folder is there yet (nobody imports it).

**Stop and ask.** It does not compile or lint inside this prompt: BP4 **(U)**, one bundled file.

**Acceptance.** Step 5's numbers for both frames; the web type check and linter; `check-file-tree.mjs`; `gate: ok`.

---

## P569 — The weights, the worker, the messages: one real frame, or a plain reason

**Effort: High.** **Depends on:** P568.

**Objective.** A worker of our own loads the tool, checks it, and cuts one real frame; whatever goes wrong ends as one of plan §6.1's reasons, and nothing stays held.

**Read first.** Plan D-1181, D-1182, §6.1 whole, §1A ("Security headers", "The cutter"); `web/src/config/models/face.json` and who reads it (length, hash); `web/src/workers/asset-protocol.ts` and `asset.worker.ts` (`takeAsset`: one job, a worker ended after it); `web/vercel.json` and `ui/dev-server` settings by `grep -n "models/"`; `web/eslint.layers.js`: `LINK_FETCH_FILES`.

**New files.** `web/public/models/cutout-v1/` (two weights files, the licence), `web/src/config/models/cutout.json`, `BK/bake-protocol.ts`, `BK/bake.worker.ts`, `BK/cutter.ts`, `BK/fake-cutter.ts`. **Changes.** `web/eslint.layers.js` (one member of the list), `web/src/ui/dev-hooks.ts`, `web/src/usecases/dev-faults.ts`.

**Do.**

1. The two weights files from `v6.11-review/speed-test/weights/longpipe/`, checked against plan §3's lengths and hashes **before** they are added.
2. `cutter.ts`: fetches (with progress), checks length and SHA-256, asks for a graphics device, widens the weights where there is no half precision, builds the model of the asked size, gives `cut(frame, turned) → canvas` and `reset()`, `close()`. After the download the first cut has 20 s. A refused device, a lost one, a bad hash, a failed fetch, a time over: §6.1's reasons, never a throw that leaves the worker.
3. `bake-protocol.ts`: the types of §6.1, letter for letter, and §6.4's `CutFiles`, `Grid` and `TitleRecord`, **without those that §6.1 marks for P597**; the tool's address, length, hash and `fake` come in the ask (a worker may not import `config`; 4B-11); `runBake` and `openLook` with an injectable worker. A job that is not built yet answers `failed`. `bake.worker.ts`: takes one ask, runs it, answers, lets go of everything.
4. `fake-cutter.ts`: an ellipse that follows a drawn figure, the same interface; chosen only by the development hook, in test builds only (the production bundle holds none of it: checked by its marker sentence in one `pnpm build`).
5. In a browser on `dist-room`: the real model on one frame, both sizes, wide and tall; the headers of the real host's rules in force (the preview server's `vercel.json` rules, as the older suites use them); a second run needs no download; the network list shows two requests to our own address and nothing else.
6. Each failure made to happen: offline, one byte changed, no graphics chip, the device destroyed in the middle.

**If it grows too large:** steps 1 to 3 and 5 are this prompt; steps 4 and 6 are `P569b`.

**Stop and ask.** No picture from the real model in our worker: BP4 **(S)**.

**Acceptance.** `cutter.test.ts`; step 5's and 6's results; type check, linter; `gate: ok`.

---

## P570 — Rust: a part file of pictures only; full range told

**Effort: Medium.** **Depends on:** Setup.

**Objective.** The page can write a video file chunk by chunk, with each picture's own time and length, without holding it all in memory; and can ask whether a recording is full range.

**Read first.** Plan §1A ("Reading", "Writing does"), D-1172, §4's three rows; `crates/offcut-mp4/src/convert_part.rs` and the file writer beneath it (`git grep -n "fn write_moov\|stsz\|ctts" crates/offcut-mp4/src`); `crates/offcut-mp4/src/sps.rs`: `full_range`; `crates/offcut-wasm-core/src/source_api.rs` (its form); one test of `crates/offcut-mp4/tests/` that reads back what it wrote.

**New files.** `crates/offcut-mp4/src/picture_part.rs`, `crates/offcut-mp4/tests/picture_part.rs`, `crates/offcut-wasm-core/src/picture_api.rs`. **Changes.** one `mod` line each in the two `lib.rs`; `web/src/wasm/load-core.ts`.

**Do.**

1. `picture_part.rs`: a writer that is told the size, the `avcC`, the colour (matrix, range) and gets each sample with its pts, dts, duration and whether it is a key; it hands back bytes to write as it goes and the head at `finish`. No sound track, no rotation. The file is readable only after `finish`.
2. The reader beside it that §1A asks for: `fullRange(avcc)`.
3. The page's handle, in the way `source_api.rs` does it: bytes in, bytes out, no file access in Rust. That file's sink and reader types are private to it: `picture_api.rs` has its own small ones, on purpose; `source_api.rs` does not change.
4. Tests of plan §12's row, all of them, with pictures made by nothing but bytes (no encoder in the test).
5. A file of 300 real chunks written by the worker's encoder in a browser once: plays in Chrome and in ffprobe with the same count, times and lengths.

**Stop and ask.** It cannot be done without changing an existing line of `offcut-mp4`: **(S)**.

**Acceptance.** The new test file and `offcut-mp4`'s own; clippy of both crates; `gate: ok`.

---

## P571 — A stretch of video through the cutter

**Effort: High.** **Depends on:** P569, P570.

**Objective.** Any recording that Offcut reads today comes out of the cutter upright, in order of time, each frame once with its own time, at most 30 a second, with never more than a few frames held.

**Read first.** Plan D-1171, D-1172, D-1184, §1A's first four facts, §6.1's bullets; `web/src/workers/media/convert.ts`: `convertSpan` (the queue, the cancel); `web/src/workers/render/frame-decoder.ts`: its constructor, how it sets the decoder up again for full range (D-70), how it turns a frame; `crates/offcut-wasm-core/src/source_api.rs`: `video_sample_table`, `readVideoSample`, `videoDescription`, `hevcDescription`.

**New files.** `BK/read-part.ts`, `BK/cut-frames.ts`.

**Do.**

1. `read-part.ts`: frames in display order from a `File`; B-frames; full range set up as the render worker does it; turned recordings stood up; D-1172's rule (`due = max(due, t − 1/30) + 1/30`, 4 ms early counts), each frame with its own time and the distance to the next one taken. **An even recording between 31 and 59 frames goes by D-1211;** one pure function, `framesTaken(table)`, answers for every frame taken its own time and the time to be written, and everything after it asks this one. A frame not taken is closed at once.
2. `cut-frames.ts`: its own queue between the decoder and the model: at most 3 decoded frames wait; the chip at most two frames behind; the camera's cuts and a part's start reset the cutter; cancel within one frame; a lost device ends it with `gpu_lost`; 30 s without a frame ends it with `failed` (D-1213).
3. Tests of plan §12's row, with injected codecs and the fake cutter. The table of rates (24, 25, 30, 48, 50, 60, 23.976, uneven, 24 that becomes 60) with the counts of D-1172 and D-1211.
4. On this computer with the real model: `$KIT/people/`'s turned one, the HEVC one, the one with B-frames, the one with dropped frames, the one with 50 frames (the repo's fixtures show no person): a picture of the tenth frame of each looked at: upright, the person cut out.

**Stop and ask.** A kind of recording that Offcut opens today cannot be read here: named, and refused in the panel with "The background could not be made" **(U)**; if it is plain H.264: **(S)**.

**Too large:** step 2 and its tests are `P571b`.

**Acceptance.** Both tests; step 4's pictures in `$KIT/te87/`; type check, linter; `gate: ok`.

---

## P572 — The clean-up, the camera's shift, the packing

**Effort: High.** **Depends on:** Setup.

**Objective.** The clean-up that the founder saw, as pure functions that run frame by frame with a look ahead; the camera's shift and jumps; grey planes packed and unpacked safely.

**Read first.** Plan D-1186, D-1187, §7.2 whole, §6.3; `$T3/clean.py` whole (the reference); `C:/Users/Mayan/v6.11-review/test-code/hand4.py` whole (the wall's movement: `look.py` has none; its two inputs lie in `$KIT/hand/`, whose paths a copy in `$KIT/tools/` gets).

**New files.** `BK/repair.ts`, `BK/shift.ts`, `BK/runs.ts`.

**Do.**

1. `repair.ts`: §7.2's five steps on small planes; it is fed one plane and one small picture at a time and gives them back in blocks of 60, each once the 60 after it are there (§7.2, step 2's scheme); at the end it gives the rest. It holds at most 120 small planes.
2. `shift.ts`: the shift against the part's first small picture, to a fraction, smoothed; the wide search for the facts; the jump.
3. `runs.ts`: §6.3's file, both kinds; every damaged input is `null`.
4. The tests of plan §12's row, first those that show the two faults the script once had: a hand that sweeps over a wall must leave no trail; the see-through laptop must close. In the repo with drawn figures only.
5. `$KIT/tools/clean-60.py`: the copy of `clean.py` that TE-87 describes (the same blocks, planes of 480; it writes into `$KIT`, `$T3` is read only). **TE-89's first half:** the planes of clips 2, 4, 5 and 6 against its; the time a frame. Clip 5's sweep looked at frame by frame.

**Stop and ask.** A trail behind the hand: BP4, `experiments.md` **(S)**. The time only: **(U)**.

**Acceptance.** The three tests; TE-89's rows; type check, linter; `gate: ok`.

---

## P573 — The cut of a whole short

**Effort: High.** **Depends on:** P570, P571, P572.

**Objective.** "Apply"'s first step: every part of a short becomes a grey video and its repair planes, in order, with one count for all; a cancel leaves no file.

**Read first.** Plan D-1169, D-1170, D-1171, D-1184, §6.1's bullets, §6.2, §6.3, §6.4's `CutFiles`; `web/src/workers/media/convert.ts`: `chooseEncoder`, `encoderConfigs` (used as they are, not changed); `web/src/workers/media/import.ts`: `openPartFile`; `web/src/persistence/opfs.ts` and `web/src/workers/render/opfs-sink.ts` (how a worker writes a file).

**New files.** `BK/cut-short.ts`. **Changes.** `web/src/persistence/opfs.ts` (the paths of `room/`), `BK/bake.worker.ts`, `BK/bake-protocol.ts` (the job "cut"), `web/src/usecases/dev-faults.ts`, `web/src/ui/dev-hooks.ts` (`cutRoom`).

**Do.**

1. `cut-short.ts`: for each part: `cut-frames` → the matte's encoder (the canvas of the tool, our own rate and level) → `picture_part` → a file; beside it the small planes through `repair` → `.fix`; the shift list. The matte's size: the recording's shape, long side at most 1920, even sides.
2. The parts' exclusive handles are held from the first step to the last, by the function that `Apply` will use too (D-1170); here behind the development hook `cutRoom` (plan §15.2), which runs the job "cut".
3. Progress: frames done over all frames, over all parts. Cancel, a throw, a full disk **before the last part is whole:** what was written in this run is deleted. Once all are whole the job hands the `CutFiles` over (D-1209).
4. `cut-short.test.ts`: plan §12's row, with fakes.
5. **TE-87 (a)** on clips 2, 6, 9 and the turned one of `$KIT/people/`; **TE-88's** first half (the matte's rate).
6. The time a frame, cut alone, against §1.3's 118 to 135 ms.

**Stop and ask.** TE-87 (a): BP4 **(U)**, but a file one frame off: **(S)**.

**Acceptance.** The test; both experiments' rows; type check, linter; `gate: ok`.

---

## P574 — The compositor: the wall and the place

**Effort: High.** **Depends on:** P569.

**Objective.** On the graphics chip: a wall, filled to the frame, and the person cut out of the recording standing at a given place, in linear light.

**Read first.** Plan D-1185, §7.3's rows 1, 2, 4, 5, 6, §6.1's `Place` and `WallAsk`, §7.4; `$T3/look.py` whole (the reference); how a WebGPU pass is written in this repo's TypeScript, if anywhere (`git grep -ln "createRenderPipeline" web/src`), else in the copied library.

**New files.** `BK/look-numbers.ts`, `BK/compositor.ts`, `BK/look.wgsl.ts`. **Changes.** `web/src/ui/dev-hooks.ts`.

**Do.**

1. `look-numbers.ts`: §7.1's and §7.3's constants by name; pure functions: where a pixel of the short lies in the recording for a `Place`; the wall's fill; the new wall's own light from its area; the wall's gain and tint (used in P575 and P576). Tested as pure functions.
2. `compositor.ts` with the shaders: the wall prepared once (cubic, blur 4); a frame: the recording's picture, the matte, the two repair planes each scaled up by itself (§6.3), the place; the output on a canvas of the baked size: **its width, height and scale are named constants, and every function takes them as an argument** (D-1214). The person scaled up with a cubic filter, down with an average.
3. The walls until P582: `C:/Users/Mayan/v6.11-review/studio-test2/wall-warm.png` (the shelf) and `wall-bright.png`. `$KIT/look-ref/`: `look.py` run once with its other steps switched off, on a drawn figure and on one frame of clips 2, 6 and 9 (at most four renders at once), and once whole for P575.
4. A page test on this computer, **from `$KIT/harness/`, not from the repo** (the project `media-room` takes only its two specs; 4B-15): the drawn figure against the reference: within 2 of 255 on flat areas, half a pixel at edges. P595 keeps the figure as a case of `background.spec.ts`.

**Stop and ask.** None beyond BP4.

**Acceptance.** `look-numbers.test.ts`; step 4's numbers; type check, linter; `gate: ok`.

---

## P575 — The compositor: edge, light, shadow, grain

**Effort: High.** **Depends on:** P574.

**Objective.** The approved look, whole, at a cost a frame that the wait can bear.

**Read first.** Plan §7.3 (the rest), §7.4, D-1185, D-1187; `$T3/look.py`'s functions for each step; `experiments.md` TE-89, TE-91.

**New files.** None. **Changes.** P574's three files.

**Do.**

1. Each step of §7.3 in its order, each compared alone with `look.py`'s output of that step, **with the same old light, floor and tint handed to both** (TE-87 b), then all: the edge's colour and gate, the person's lift, the wall's brightness and tint, the lamps, the shadow, the light wrap, the grain. **The wall's movement against `hand4.py`'s rule** (`$KIT/hand/`), and on the sliding copy of clip 6: the wall goes the same way as the room did, by 0.8 of it, within 1 px (4A-15). Wide blurs at a quarter or an eighth.
2. **TE-91** on clips 1 to 8 with both walls: the lightness, and each picture looked at; clips 3 and 4 by hand and by rule kept for CP 1.
3. **TE-89's second half:** the cost of each pass.
4. All of it lets go of its textures at `close()`: a hundred frames and ten walls, and the memory is where it was.

**Stop and ask.** TE-89, TE-91: BP4 **(U)**.

**Acceptance.** The comparison's table, step by step; both experiments' rows; `gate: ok`.

---

## P576 — The baked parts of a whole short; another wall without the model

**Effort: High.** **Depends on:** P573, P575.

**Objective.** One ask to the worker: a short, a wall, a place in; baked part files out, with the same covers, starts and frame times; asked again with another wall it does not touch the model.

**Read first.** Plan D-1169 to D-1172, D-1188, §6.1's `apply` ask and result, §6.2, §7.3's rows on the old wall's light; `web/src/workers/render/export-job.ts` by `grep -n "new VideoFrame\|colorSpace"` (how an export hands its canvas to the encoder).

**New files.** `BK/compose-short.ts`, `BK/apply-job.ts`. **Changes.** `BK/bake.worker.ts`, `BK/bake-protocol.ts` (the job is taken), `web/src/ui/dev-hooks.ts`, `web/src/usecases/dev-faults.ts`.

**Do.**

1. `compose-short.ts`: decodes a part and its matte side by side, matched **by the frame's own time**, never by count, with at most 3 decoded pictures of each waiting (D-1213); draws; encodes at 30 frames a second or fewer, 16 Mb/s, level 4.0, a key every 2 s; writes through `picture_part` with the time that `framesTaken` gives. **The pictures for the encoder come from the graphics canvas,** as an export's do: frames from plain memory came out of the hardware encoder with their colours moved by 20 of 255 (**measured**). The old wall's light, measured as §7.3 says over six frames, unless it was handed in.
2. `apply-job.ts`: cut if there is no `cut` in the ask, **tell the page that the cut is whole (`{ type: "cut" }`) and wait until it has written it down,** then compose; the handles held over both; one progress with its stage; the answer names **paths**, sizes and the codec's text, no times and no `clipInfo` (the page makes those: §6.5); the sizes of the files read back; on every failure what it wrote is gone, but for a cut that was whole (D-1209).
3. `compose-short.test.ts`: plan §12's row: no model for a second wall; the times of both files; 60 → 30; 50 → 30; `ok_vfr.mp4`; the codec's text equals the file's own `avcC`; the cut told first. The colour chart needs a real encoder: a page test from `$KIT/harness/`, within 2 of 255.
4. **TE-87 (b)** and **TE-88's** second half as far as the baked part itself (nothing can open one before P578, so the product's export of each rate is P579's; 16 Mb/s until then). The job is started by a hook that runs "apply" alone. The parts of a stitched short: the same number of parts, each as long as its original to the frame. **TE-89's third part:** the whole step at 1088 × 1920 and at 1080 × 1904; D-1214 says which stays, and the constants are set here.

**If it grows too large:** TE-88's second half and TE-89's third part are `P576b`.

**Stop and ask.** One frame off, or a drift: BP4 **(S)**.

**Acceptance.** The test; the experiments' rows; the time a frame of the compose step; `gate: ok`.

---

## P577 — The record, the room on the disk, the clean-up of files

**Effort: Medium.** **Depends on:** P576.

**Objective.** What a bake made is known to the short only when it is whole; whatever is not known is swept, and only by the tab that may; a full disk is said before the wait.

**Read first.** Plan D-1178, §6.2, §6.4 whole, §15.3; `web/src/persistence/clips-repo.ts` (how a record is read and written in one transaction); `web/src/persistence/schema.ts`: `ClipRecord`; `web/src/persistence/brand-repo.ts` (a guard, field by field); `git grep -n "navigator.locks\|storage.estimate" web/src`.

**New files.** `web/src/persistence/room-files.ts`, `web/src/state/background-store.ts` (types and the bake's state), `web/src/workers/render/baked.ts` (`bakedClipInfo`, `bakedParts`, `wholePart`: the record needs them, and only `workers/` may make a value of a unit type). **Changes.** `web/src/persistence/schema.ts`, `web/src/persistence/opfs.ts`, `web/src/ui/dev-hooks.ts`, `web/src/usecases/dev-faults.ts`.

**Do.**

1. `room-files.ts`: the paths; `readRoom` with a guard field by field (what does not read is no record); `changeRoom` in one transaction; `sweepRoom(clipId)` under the lock `offcut-room-<clipId>` taken at once or not at all, **and only when the record was really read and its `room` is absent or passes the guard** (4H-9); a cut without a background, and the rule of at most one unused cut (D-1209); `roomNeeded(durationMs, …)`; the marker `room/running` written, removed, found; `partTimes`.
2. `room-files.test.ts`: plan §12's row; also: a record of a later version (`v: 2`) is no record and its files are **not** swept.
3. The record of V6.10 reads as it is; an older page (`$KIT/base/dist-base/`) opens a clip whose record has `room` and shows the original.
4. "Start over", deleting a source, removing a clip: `room/` goes with the folder. Tried in the browser once each.
5. **The development hook `bakeRoom({ clipId, wall, place, cutter, fake? })`** (plan §15.2; test builds only): it runs `runBake`, writes the cut when it is told and the record at the end, and leaves the opening again to P578. B1 has no other way to a bake; P577 to P579 and the unit runs of B2 use this one and invent no second.

**Stop and ask.** The older page cannot open it: **(S)**.

**Acceptance.** The test; steps 3 and 4; `clips-repo`'s own tests; type check, linter; `gate: ok`.

---

## P578 — A baked short opens

**Effort: High.** **Depends on:** P577.

**Objective.** The preview and the posters work on the baked files, with captions under the mouth where it now is, through two doors; a file that is gone opens the original; **a short without a background opens exactly as today, whatever of ours fails.**

**Read first.** Plan D-1170 (its last part), D-1174, D-1175, §6.5 whole, §15.2's rows with P578; those places in the code, by symbol; `web/src/workers/render.worker.ts`: `openSession`, `closeSession`, `closeParts`; `crates/offcut-types/src/` by `grep -n "fn key_is_valid"`; `S/face_zones.rs` and `S/mouth_first.rs` (read only: how keys become places).

**New files.** `web/src/usecases/drawn-media.ts`, `web/src/usecases/opened-as.ts`. **Changes.** `web/src/workers/render/baked.ts`, `web/src/workers/protocol.ts`, `web/src/workers/render.worker.ts`, `web/src/usecases/pipeline-steps.ts`, `web/src/usecases/control-preview.ts`, `web/src/state/background-store.ts`, `web/src/workers/render/export-job.ts` (the two members of `Session`), `web/src/ui/dev-hooks.ts`.

**Do.**

1. `baked.ts` gains `bakedKeys` and `drawnIn` (`crop_offset` 0; **the same object when nothing is baked**), pure. They stand here because only `workers/` may make a value of a unit type.
2. `drawn-media.ts`: §6.5's rule on the record and the files' sizes; the plan's part comes in P578b (until then the hook decides). It sets the store at every opening, for an own room too: the background's id **whenever one is on, drawn or not**, with `owed` (D-1176); an id that failed once in this tab opens the original (D-1212): put there by the second try of step 4 and by `E_DECODE_VIDEO` of the preview while a baked file is open.
3. `opened-as.ts`: `openedAs`, the doors' only way to it, with its `catch`. First its test: an import that is refused; the short opens, and the store is empty.
4. The two doors, each with its second try: without `baked`, with `owed: "gone"`; **never after `NoModificationAllowedError`.**
5. The render worker: the baked media taken at the top of `openSession`; the originals' handles held beside them and let go in `closeSession` and on every failed opening; the three changed lines of `setScene`.
6. The tests of plan §12's row that are this prompt's, first the one that joins both halves: `baked.test.ts` loads the real render module as `render.worker.test.ts` does, gives it what `bakedKeys` really makes, and reads `frame_list`: captions and number cards off the face at the strongest zoom. **No Rust test:** the scene crate is closed, and keys made by hand would not see a fault of `bakedKeys` (4B-1).
7. In the browser, by `bakeRoom`: a long video's short of one part and one of several; a dropped clip (does it open as one part? plan §1A says "not run": **this is where it is run**); play, seek, pause; the picture in the list; the style cards; captions looked at in three places. **Two tabs: the second cannot open a short that the first shows with its new room.**
8. With nothing baked: the lists of three test shorts equal the base's.

**If it grows too large:** steps 1 to 5 are this prompt, 6 to 8 `P578c`, done **before** P578b (the letter b is taken by a planned prompt).

**Stop and ask.** A dropped clip does not open as one part: the smallest way inside plan §15.2 **(U)**; none: **(S)**. An original part changed: **(S)**.

**Acceptance.** The tests; step 7's and 8's results; the existing tests of `render.worker`, `pipeline-steps`, `control-preview`; type check, linter; `gate: ok`.

---

## P578b — The export's key; never on Free

**Effort: High.** **Depends on:** P578.

**Objective.** The saved copy knows the room; no Free export holds a baked picture; no Creator gets their own room without a word.

**Read first.** Plan D-1176, D-1177 whole, §6.6, §15.2's rows with P578b; `UC/export-brolls.ts` whole (the model: what a file lacks is said, counted in a batch, and not kept); `web/src/workers/render/export-job.ts`: `writeExport`, `exportProfile`; `UC/look-defaults.ts`: `drawnEdit`; `web/src/persistence/render-cache-repo.ts`: `withoutFreeBrand`; `crates/offcut-entitlement/src/profile.rs` (read only: the crate is closed); `web/vite.config.ts`: `RENDERER_FILES`.

**New files.** `web/src/workers/render/export-job.test.ts`. **Changes.** `web/src/workers/protocol.ts`, `web/src/workers/render/export-job.ts`, `web/src/usecases/look-defaults.ts`, `web/src/usecases/export-brolls.ts`, `web/src/persistence/render-cache-repo.ts`, `web/src/state/background-store.ts`, `web/src/usecases/drawn-media.ts`, `web/src/ui/dev-hooks.ts`, `web/src/usecases/dev-faults.ts`, `web/vite.config.ts`.

**Do.**

1. **First the tests that would be silent faults:** two walls, two keys; **an export of the own room saved, then a new background whose file is deleted, Export: the saved copy is not handed over** (4H-1). Then: Free, one key; nothing on, the same object and the same key bytes as the base's but for the renderer's version.
2. `backgroundedEdit` (its `background` half) in `drawnEdit`; `withoutFreeBrand`; `RENDERER_FILES` gains `baked.ts`.
3. `drawnMedia`: what "Creator" means (the token's plan, and now before **both** its ends, `exp` and `period_end`); renewed when it has run out: 2 s by hand, as long as it takes in a running batch; else `owed: "plan"`.
4. The worker's three answers of D-1177 (3) (`BackgroundOnFree`, `BackgroundOwed`, `roomMissing`), after the token is verified and before a frame is drawn. `brollsWhole` says or counts `roomMissing`; the file is not kept. **Both refusals in `export-job.test.ts`, which this prompt makes (none exists today; 4B-4): no frame is drawn before them.**
5. The hook `setPlan`: Creator, Free, run out, past `period_end` with `exp` in the future.
6. In the browser: Free and Creator, opened and exported; the files looked at (the run-out token and the paid time that is over are P590's, step 5; here the tests hold them). A batch of two, one with its baked file deleted: the count is said.

**Stop and ask.** A Free file with the new room after one honest look: BP4 **(S)**.

**Acceptance.** The tests; step 6's files; `render-cache-key`'s and `export-brolls`' own tests; type check, linter; `gate: ok`.

---

## P579 — Real exports; the CP 1 page. **Milestone M1**; push 1

**Effort: High.** **Depends on:** P578b.

**Objective.** The founder can judge the look on real videos that the product itself baked and exported.

**Read first.** BP3's M1; plan §18.2 (CP 1), §7.1's last two paragraphs, §15.5's rows on turned, HEVC, 60 frames; `$KIT/harness/cp1-v610.sh` (the page's form), `cp1-check.cjs` (it opens the page and plays every player); `experiments.md` TE-87 (c).

**New files.** None in the repo. **Changes.** Only what a finding needs, inside plan §15.2, with its test.

**Do.**

1. M1's list, line by line, by the product's own export on `dist-room`. **Sound and picture by a script over the whole length** (4E-10): the same short exported twice, own room and baked at today's framing; the sound equal sample by sample; the person in each frame nearer to the own-room frame of the same number than to its neighbours, across every stitch. The first word and the last also looked at. **TE-88 ends here:** the product's export from each rate, and the rate is settled.
2. The CP 1 page, `C:/Users/Mayan/v6.11-review/cp1/index.html`: the approved clip beside the product's; clips 4, 6, 8 and 1 of the strangers (from `$KIT/strangers/`, **with the line: "The voice in these is not theirs. Their lips do not match it."**), **6 and 8 with their new, larger size** and a line that says so; clips 3 and 4 with the light set by hand and by rule, as "A or B"; two of the founder's own recordings that are on this computer; captions on, a title in one, a number card in one; both walls. **Clips 2, 4 and 6 also with "Faster", beside "Best edges"** (TE-87 c), with the question whether it is good enough to be offered. Places set by hand. Then facts: the wait measured here for each, the file's size, what the experiments gave. **At most 9 questions,** each a yes or no at an exact time or "A or B", the recommended answer first. No code name on the page.
3. Every player on it is played by the script; every sentence read once for promises.
4. `cargo deny check`; the visibility; push 1; the draft PR `V6.11` with a body in plain words: what a person will get, what is off, what is owed.
5. The report to the founder (the runner's §8), with the exact words for CP 1 and what is owed before `Run B2`.

**Stop and ask.** M1's red lines by BP4.

**Acceptance.** M1's lines in the entry; the page's check; `gate: ok`; the push, or "waits for the public window".

---

# Batch B2 — A person can do it

**Starts only with CP 1's answers** (plan D-1161). A number they change is built first, as `P579b`. Push 1's CI run is read first.

## P580 — The facts and the automatic place, from cutouts

**Effort: High.** **Depends on:** P573; CP 1.

**Objective.** From a few cutouts and the stored face: where the person stands in the new room, and what is wrong with the video. Pure, and right on the clips the founder judged.

**Read first.** Plan D-1175, D-1188, D-1190, §7.1 whole, §7.5 whole, §6.1 (`Place`, `Fact`, `LookAsk`'s comments); `experiments.md` TE-90; `crates/offcut-types/src/` by `grep -n "struct FrameKey"` and its TypeScript in `web/src/gen/`; `web/src/workers/render/text-top.ts` (`readTop`'s number).

**New files.** `BK/facts.ts`, `BK/place.ts`.

**Do.**

1. `facts.ts`: §7.5's table, each limit a named constant; two people by columns that lie less than half over each other.
2. `place.ts`: §7.1's table, row by row: `foot` (own captions, the desk), the size from the keys, `cx`, the case without a face.
3. `facts.test.ts`, `place.test.ts` (plan §12): each limit from both sides, with drawn planes; clip 5's shapes as numbers (patches' boxes, no picture); the rule "1,126" for a nodding head.
4. **TE-90** with the cutouts of P573 and `$T3/seg/`: the whole table. The two-people, cut-off-head and moving-camera clips are derived as `experiments.md` says, outside the repo; clips 6 and 8 joined for "another camera" (4E-15).

**Stop and ask.** TE-90 fails: BP4 **(U)**.

**Acceptance.** Both tests; TE-90's table; `gate: ok`.

---

## P581 — The look job: six samples, the still, the light, the time

**Effort: High.** **Depends on:** P576, P580.

**Objective.** Beside the paused preview, within seconds: one still picture of the person in the new room, the place, the light, the facts and an honest time; then new stills for a new wall or place without the model.

**Read first.** Plan D-1173's last bullet (the jobs beside a paused preview), D-1182, D-1184, D-1188, §6.1 (`openLook`, `Look`), §1.3 (what the still has not had); the look half of `BK/bake-protocol.ts`.

**New files.** `BK/look-job.ts`. **Changes.** `BK/bake.worker.ts`, `BK/bake-protocol.ts`.

**Do.**

1. The keys come with their part and their time in its file (§6.1). Six samples of four frames spread over the short's own seconds; the reset before each; the model's device let go after the last; the drawing's device stays. The still: the sample whose face is nearest the middle values, never one with closed facts against it.
2. With a stored cut: samples from the matte and its repair planes, no model, `cutMs` 0.
3. `again(wall, place)`: at most one drawing waits; `close()` lets go of everything; an abort at any point too.
4. The times as D-1182 has them; `frames` counted as D-1172 takes them.
5. `look-job.test.ts`; in the browser: the preview plays again after `close()`; the original's session was never closed; the network list.

**Stop and ask.** None beyond BP4.

**Acceptance.** The test; the first still's and a slider step's time (G-17's two lines, first reading); `gate: ok`.

---

## P582 — The walls: a person's own, the two ready ones

**Effort: Medium.** **Depends on:** P574.

**Objective.** A person's picture becomes a wall of the right size and stays for other shorts; the two ready walls are there.

**Read first.** Plan D-1192, D-1193, §6.2 (`walls/`), §6.9 (`takeWall` and its kin), §9.2, §15.3; `UC/` by `git grep -ln "createImageBitmap" web/src/usecases` (how the brand's logo or a B-roll picture is read, turned and made smaller); `web/src/usecases/delete-account.ts`.

**New files.** `web/src/usecases/wall-intake.ts`, `web/src/persistence/walls-repo.ts`, `web/public/walls/shelf.jpg`, `web/public/walls/bright.jpg`. **Changes.** `web/src/usecases/delete-account.ts`, `web/src/usecases/account.test.ts` (cases added), `web/src/persistence/opfs.ts`, `web/eslint.layers.js` (`LINK_FETCH_FILES`: `wall-intake.ts` fetches the two ready walls).

**Do.**

1. The two walls from the founder's own pictures `C:/Users/Mayan/v6.11-review/studio-test2/wall-warm.png` (→ `shelf.jpg`) and `wall-bright.png` (→ `bright.jpg`), 1632 × 2880 at most, quality 88: **looked at first: no person, no text, no logo in them.** Their sizes in the entry.
2. `takeWall`: D-1192, each refusal with its reason; a picture as it is turned; a wide one is kept wide and filled when drawn; the hash is of what is stored.
3. `walls-repo.ts`: newest first by the files' dates; six stay, and one that a stored background of any clip uses is never pushed out; `removeWall` does not touch a baked short. A component may not read `persistence`: `wall-intake.ts` hands `listWalls`, `openWall` and `removeWall` on (4B-12).
4. The account's deletion removes `walls/` and every clip's `room/` with its member in the record, whatever the flags say (plan §15.3); the videos stay, as today.
5. Tests of plan §12.

**Stop and ask.** None beyond BP4.

**Acceptance.** Both tests; `account.test.ts` with its new cases; `gate: ok`.

---

## P583 — The empty room

**Effort: Medium.** **Depends on:** P581.

**Objective.** A picture of the person's own empty room, taken out of the video, can be saved; the text for ChatGPT is right.

**Read first.** Plan D-1194, D-1195, §9.1, §10.4; `experiments.md` TE-92; `C:/Users/Mayan/v6.11-review/rooms/` by `ls` (did the founder try it?); how the page saves a file today (`git grep -n "showSaveFilePicker\|\.download" web/src/usecases`).

**New files.** `BK/empty-room.ts`, `web/src/usecases/save-empty-room.ts`. **Changes.** `BK/bake.worker.ts`, `BK/bake-protocol.ts`, `web/src/copy/background.ts`.

**Do.**

1. `empty-room.ts`: 24 pictures, each cut out alone or from the stored cut; the middle value where the pixel was surely room; a soft fill from the sides where it never was; a PNG in the recording's own shape.
2. `save-empty-room.ts`: the download, in the way the page saves files today; closed by the same events as the still. Its component is P584's.
3. **TE-92's result,** if the photos are there: the agent looks at each picture against its pass line and writes the table. A change of the text: once.
4. Looked at once: the empty room of clips 4 and 6.

**Stop and ask.** No photos yet: BP4 **(U)**, said in the batch's report.

**Acceptance.** `empty-room.test.ts`; the pictures in `$KIT/te92/`; `gate: ok`.

---

## P584 — The panel: the walls, the still, three sliders

**Effort: High.** **Depends on:** P581 to P583.

**Objective.** In the Style tab a person picks a wall, sees themselves in it, and moves themselves with three sliders.

**Read first.** Plan D-1189, D-1194, D-1206, §10.1 (to "Button"), §10.4, §6.9 (`showStill`, `moveStill`, `closeStill`), D-1173's list of what closes these jobs; `C/StylePanel.tsx` (where the brand's section stands, how it is lazy); `C/BrandPanel.tsx` or its kin for the form of a section; the slider that exists (`git grep -ln 'type="range"' web/src/ui`).

**New files.** `web/src/ui/components/BackgroundPanel.tsx`, `web/src/ui/components/BackgroundWalls.tsx`, `web/src/ui/components/EmptyRoom.tsx`, `web/src/usecases/still-background.ts`, `web/src/ui/styles/background.module.css`. **Changes.** `web/src/ui/components/StylePanel.tsx`, `web/src/state/background-store.ts` (the panel's state).

**Do.**

1. The section, lazy, only with the flag; its first state asks for nothing over the network but the two small walls when it is opened.
2. "Show me" says 15 MB before it loads; then "Getting ready…" while the face path is read whole, by the three calls of D-1215 (called, not changed); the tool's progress; "Cutting you out…"; the still.
3. The sliders act on the still: at most one drawing waits; the keys work; each has its name for a screen reader; the place they start from is the automatic one, and "Back to automatic" (§10.1) is a double click or a small button beside them, whichever the product's other sliders have.
4. Every event of D-1173's list closes the job; coming back shows the last still without the model. **A slider moved then starts the job again, with "Cutting you out…"** (4A-10).
5. `EmptyRoom.tsx` (§10.4): the three steps, both buttons, the honest line. "Copied" for two seconds; a clipboard that refuses shows the text selected. The refused pictures' sentences and "Remove" (§10.1).
6. "Apply" is there and does nothing yet (disabled, no words that promise).
7. `background-panel.test.ts`: every state so far.
8. Looked at in the browser at 1440 and 1024 px, light and dark if the editor has both.

**Stop and ask.** None beyond BP4.

**Acceptance.** The test; the existing test of `StylePanel`; pictures of each state in `$KIT/cp2-shots/`; `gate: ok`.

---

## P585 — Nothing else at the same time

**Effort: High.** **Depends on:** P577, P578b.

**Objective.** The frame that "Apply" will stand in, built and tested before it: while a background is made, and while the short is opened again after it, nothing can change the short, no second heavy thing can start, no second tab can harm it, every way out ends it cleanly, and the lock goes in every ending.

**Read first.** Plan D-1170 (the handles), D-1173 whole, D-1178 (the sweep, the marker), D-1179 and "Leaving", §6.9 (`swapSession`, `heldWhile`, `endBake`), §15.2's rows with P585; `UC/control-preview.ts`: `reload`, `reloadPreview`, `lockForExport`, `unlockAfterExport`, `closeSession`, `whenFree`, `detach`; `web/src/state/blockers.ts` whole; `UC/review-update.ts`: `settled`; where "Start over" and "Back to all shorts" are asked; `git grep -n "wakeLock" web/src`.

**New files.** `web/src/usecases/one-heavy-thing.ts`. **Changes.** `web/src/usecases/control-preview.ts`, `web/src/state/blockers.ts`, `web/src/ui/components/ExportButton.tsx`, `web/src/ui/layout/TopBar.tsx`, `web/src/copy/messages.ts` (one line, DC-95), `web/src/usecases/drawn-media.ts`, `web/src/ui/components/PreviewPlayer.tsx` (one line in its cleanup), `web/src/state/background-store.ts` (`stopBake`), `web/src/ui/dev-hooks.ts`, `web/src/usecases/dev-faults.ts` (from here on `bakeRoom` runs inside `heldWhile`, which opens the short again; a hook that holds a part's lock).

**Do.**

1. `swapSession`: waits for a running reload, then does its own; the lock on until the new session has its scene; off in **every** ending, a failure too (`reload` catches its own and returns); the clip's id compared after every wait; its answer is one of §6.9's `Opened`, and `heldWhile` hands it on. `reload`'s lines act only for it: its existing tests (`control-preview-reload`, `-reads`, `-sound`, `-swap`) green, unedited. `reloadPreview` answers at once while a bake runs; **`attach` waits until it is over** (both `attach` and `reload` begin with a detach, which ends the lock; 4H-7). `settled()` first; "failed" when the clip is not `ready`.
2. `heldWhile` in D-1173's order: `settled()`, `brandSettled`; `ready` and no failure showing, else `"busy"`; the tab's lock; the face-finding pass stopped; the lock, set again after any detach until the end; **`settled()` once more** (4H-6); the session closed; storage asked for (D-1217); the marker; the screen awake; the question on closing the tab only while it runs; the per cent in the tab's title (`showProgressInTitle`, D-1216); the work; all of it back; `swapSession`. `endBake`, which `stopBake()` calls from the player's cleanup: **not from `detach`** (4B-21). `drawnMedia` first waits for an ended bake's worker.
3. The conditions of `blockers.ts`, both ways (a B-roll's intake is `broll-store`'s `waiting`, a long source in work is `SOURCE_WORKING`), with the codes that exist and the bake's own words shown first.
4. DC-95: the one changed line; every test that names the old sentence is found first and gets its `ALLOW` row.
5. `one-heavy-thing.test.ts`, and in the browser with `bakeRoom({ fake: true })` run inside `heldWhile`: during the bake **and during the reopening after it:** the undo key, a style, a word edit, a brand change from another tab, an AI plan that arrives, Export, a dropped file, the queue. Nothing happens, nothing is lost. An edit made just before is there afterwards. The reopening made to fail: the card, "Reload preview" works, nothing stays locked.
6. Two tabs: the second opens the same short (it cannot, as today); imports a video (plan §15.4's row); sweeps nothing. Back, then Forward; Back, then another short at once; Back, then the same short at once; the page reloaded; the lock of a part held by the hook when the bake ends (plan §15.4's row; 4E-14).

**If it grows too large:** steps 3 and 4 are this prompt, with `swapSession`; `heldWhile` and the tabs are `P585b`.

**Stop and ask.** `reload` cannot hold the lock by added lines: **(S)**.

**Acceptance.** The tests; steps 5 and 6 with a result each; `blockers`' and `control-preview`'s own tests; `gate: ok`.

---

## P586 — "Apply": the time, the run, cancel

**Effort: High.** **Depends on:** P584, P585.

**Objective.** One click makes the background: the still with the time and "Cancel" lies over the player, and the short comes back in its new room, or exactly as it was.

**Read first.** Plan D-1173, D-1178, D-1182, §6.9 (`applyBackground`, `ApplyEnd`), §10.1 ("Before Apply", "Running", "Done"), §10.6; `web/src/ui/layout/Stage.tsx`; `C/PreviewPlayer.tsx` (what it draws while locked).

**New files.** `web/src/usecases/apply-background.ts`, `web/src/ui/components/BackgroundRun.tsx`. **Changes.** `web/src/ui/components/PreviewPlayer.tsx`, `web/src/ui/components/BackgroundPanel.tsx`, `web/src/state/background-store.ts`.

**Do.**

1. `applyBackground`, inside `heldWhile`: the room on the disk asked for first; the still's job closed; `runBake`, **whose finished cut is written into the record at once** (D-1209); the face pass stopped again at the first frame (4C-7); `partFiles` and `clipInfo` made by `bakedParts` and `bakedClipInfo`; the record; after the swap, what the new one replaced deleted, the other cutter's cut too; every ending of `ApplyEnd` with the room it had.
2. `BackgroundRun`: over the player whatever tab is open; the time from D-1182's numbers, then from what was really done, rounded up to a minute, never growing smaller and bigger in turns; "Cancel" answers within 5 s.
3. `apply-background.test.ts` with the fake cutter: done; cancelled in each stage; each failure; the record gone; `"busy"` with its sentence; `"held_elsewhere"` with its own, and nothing of the old room deleted then. **Cancelled in the drawing: the cut is there, the next "Apply" runs no model and says the short time, also after a reload; "Delete the cut-out" removes it; a full disk keeps none; a second cutter's finished cut removes the unused one.**
4. In the browser with the real model, once: a real short; the edits made before are there; undo still goes back over them.

**Stop and ask.** None beyond BP4.

**Acceptance.** The tests; step 4's result; `gate: ok`.

---

## P587 — "Use my own room", another wall, the framing controls

**Effort: Medium.** **Depends on:** P586.

**Objective.** The old room is one click away and so is the new one; another wall costs only the drawing; the old framing controls do not work unseen.

**Read first.** Plan D-1176, D-1208, §6.9 (`ownRoom`, `newRoomAgain`), §10.1 ("Done", "Own room again"), §10.3's last row; `C/CropOffsetControl.tsx`; `UC/preview-interact.ts` where a drag moves the crop.

**New files.** `web/src/ui/components/BackgroundDone.tsx`. **Changes.** `web/src/usecases/apply-background.ts`, `web/src/ui/components/BackgroundPanel.tsx`, `web/src/ui/components/CropOffsetControl.tsx`, `web/src/usecases/preview-interact.ts`.

**Do.**

1. `ownRoom`, `newRoomAgain`: the record's `on`, then `swapSession`; no bake, no wait beyond the opening.
2. "Change it": the panel with the last wall and place; "Apply" again uses the stored cut and says the short time; the matte gone: the cut runs again, and the time said is the long one.
3. A drag on the picture and the crop control do nothing with a new room, with the sentence. With the own room: as today.
4. Tests of plan §12's row for this prompt, `preview-interact.test.ts` with its added cases.
5. `deleteBackground`: the own room first, **and only after `swapSession` says "open"** what `background`, `cuts` and `titles.background` name; `titles.own` stays (4H-4); its size beside the button; the still works again after it. A wall that was removed: the panel asks for a picture (§10.1).
6. An export after each: own, new, another wall, own: four files, each with the right room.

**Stop and ask.** None beyond BP4.

**Acceptance.** The tests; step 6's four files looked at; `gate: ok`.

---

## P588 — Refused and warned

**Effort: Medium.** **Depends on:** P580, P584.

**Objective.** A video that cannot work is refused with its reason before any wait; one that may look weak is warned about, and the person decides.

**Read first.** Plan D-1190, D-1191, §7.5, §10.2 whole.

**New files.** `web/src/ui/components/BackgroundNotes.tsx`. **Changes.** `web/src/ui/components/BackgroundPanel.tsx`, `web/src/usecases/still-background.ts`, `web/src/state/background-store.ts`.

**Do.**

1. A short with a `Split` key, or that shows a screen, is refused before the tool is loaded. The other refusals come with the first still, which is then not shown as if it could be applied.
2. Warnings beside the still, most important first, at most two shown at once, the rest under "More".
3. The same facts do not load the tool twice; another short asks anew. **Captions that the person had moved by hand** (the edit's caption place is not the default): the line of §10.2; it comes from the page's edit, not from the worker.
4. `background-notes.test.ts`: every row of §10.2, word for word against `copy/background.ts`.
5. In the browser with the real model: the clips of TE-90 made for this; one word of the reason for each.

**Stop and ask.** None beyond BP4.

**Acceptance.** The test; step 5's table; `gate: ok`.

---

## P589 — Two cutters; slow and weak computers. **Milestone M2**; push 2

**Effort: Medium.** **Depends on:** P586.

**Objective.** The person chooses between the best edges and the faster way, with a true time beside each; a computer that is too slow is told kindly.

**Read first.** Plan D-1181 to D-1183, §10.1's row "Cutter", §10.2's rows on slow and no chip; BP3's M2.

**New files.** None. **Changes.** `web/src/ui/components/BackgroundPanel.tsx`, `web/src/usecases/still-background.ts`, `web/src/usecases/apply-background.ts`.

**Do.**

1. The two choices with their times; "Best edges" first; a choice changed: the other tool is loaded only when a still or "Apply" needs it, its size said.
2. A stored cut of the chosen cutter: only the drawing's time. After "Apply" only the used cutter's cut is kept; a cut that no background uses follows D-1209. What CP 1 said about "Faster" (TE-87 c) is built here.
3. The first picture alone over 20 s: its own sentence (§10.2). D-1183's four cases in `cutter-choice.test.ts`; "no half precision" forced once in the browser.
4. **M2's list,** by hand on `dist-room`, on three real shorts.
5. `cargo deny check`; the visibility; push 2; the report.

**Stop and ask.** M2's red lines by BP4.

**Acceptance.** The test; M2's lines in the entry; `gate: ok`.

---

# Batch B3 — The background, whole and safe

Push 2's CI run is read first. The founder's ten recordings are asked for in the pre-flight: they are needed at P596.

## P590 — Free and Creator; a plan that ends or begins; the lines beside Export

**Effort: High.** **Depends on:** P578b, P586.

**Objective.** Whatever happened to the plan, to the last edit or to the server since the short was opened, a click on Export gives the room that the plan calls for, or says why not.

**Read first.** Plan D-1177 whole, D-1207, §6.9 (`beforeExport`), §10.3, §15.4's rows on plans and on the slow server; `UC/after-brand.ts` whole; `UC/start-export.ts`: `passGate`, `renewToken` (read only: how it renews, and that it waits without a limit); `web/src/persistence/entitlement-repo.ts`; `git grep -n afterBrand web/src` (all eight callers).

**New files.** `web/src/usecases/before-export.ts`, `web/src/ui/components/BackgroundExportNote.tsx`. **Changes.** `web/src/usecases/after-brand.ts`, `web/src/ui/components/ExportButton.tsx`, `web/src/ui/components/ExportShortsBar.tsx`, `web/src/ui/components/BackgroundPanel.tsx`.

**Do.**

1. `beforeExport`: one shared promise. `settled()` and `brandSettled`; the token read again, renewed if it has run out by either end, waited for as long as `startExport` would; if what is open is not what the plan calls for, `swapSession` and the wait for the new canvas; `"no"` when that failed, when another clip is open, or after 20 s: nothing is exported. **A background that is already known to be gone is answered "go", without another opening** (4A-2); **a last export that failed with `E_DECODE_VIDEO` while a baked file was open puts its id among the broken ones first** (D-1212). The four callers in `ExportShortsBar.tsx` say `"list"` and get `run` as today. With no background and no title behind, and with no short open: `"go"` at once, and a click on Export asks nothing new of the network.
2. The folder question of a batch still opens with a server that takes 10 s: tried in the browser.
3. The lines beside Export, the batch's count too. On Free "Apply" is the sentence and the button to the plans.
4. `before-export.test.ts`, `after-brand.test.ts` (new: with the flags off it does what it did), `background-export-note.test.ts`, `export-job.test.ts` with its added cases (plan §12).
5. In the browser, by `setPlan`: Creator bakes; the plan ends; Export: the own room, by looking at the file; Creator again; Export: the new room; the paid time over with `exp` in the future; a run-out token and a slow server; Export right after an edit; each of the worker's refusals forced once: "failed", "Try again" works; a baked file damaged inside: the export fails, "Try again" gives the own room with its sentence; the browser's Back to the list with the short still mounted, then a batch. **INV-34 tried by hand.**

**Stop and ask.** A Free file with the new room: BP4 **(S)**.

**Acceptance.** The tests; step 5's files; `gate: ok`.

---

## P591 — The batch, the pictures in the list, 720p, dropped clips, shorts made earlier

**Effort: Medium.** **Depends on:** P587, P590.

**Objective.** Everything around one short knows its room: the list's picture, a batch over several, the faster export, a dropped video, and shorts that were made before this release.

**Read first.** Plan §15.5's rows on posters, 720p, dropped clips; `web/src/persistence/shorts-repo.ts`: `markPosterStale`; `UC/export-shorts.ts` (each short's own opening); `UC/one-heavy-thing.ts`.

**New files.** None. **Changes.** `web/src/usecases/apply-background.ts`; what a finding needs, inside plan §15.2.

**Do.**

1. After "Apply", "Use my own room" and back: the list's picture is marked old and drawn again, with the room the plan calls for.
2. A batch of four: one with a background, one with its own room, one whose file was damaged, one with a B-roll. Four files, the right rooms; the third with its own room, **and the list says so**.
3. "Faster: 720p" of a baked short; then the full size; then 720p again: three right files.
4. A dropped video: bake, export, reload: gone as today; the sentence was there before "Apply".
5. A short made by V6.10 (from `$KIT/base/`'s stored state): bakes and exports.
6. The added cases of `export-shorts.test.ts`.

**Stop and ask.** None beyond BP4.

**Acceptance.** Each step's result; the tests; `gate: ok`.

---

## P592 — With everything else in the editor

**Effort: High.** **Depends on:** P591.

**Objective.** Every row of plan §15.5, column "Answer for the background", happened once in the product.

**Read first.** Plan §15.5; `$KIT/inventory.md` (which clip holds what).

**New files.** None. **Changes.** What a finding needs, inside plan §15.2, with its test.

**Do.** Row by row, in the order of the table, on `dist-room`: prepared, made, played over the critical second, exported where the row is about a file, looked at. Side by side where rows do not need the same thing. Among them, looked at with care: the strongest zoom with a stack of four words; a number card in the title's seconds; the end card's held frame; a caption that was dragged before the bake; words trimmed away and restored after it, at a stitch; "Improve with AI" by a recorded answer; the style cards; a recording with its own captions. A fault is fixed with a test that failed before.

**Stop and ask.** A row that cannot be made right inside plan §15.2: not offered for that kind of short, with a sentence **(U)**; if it would hit ordinary shorts: **(S)**.

**Acceptance.** The table with a result a row; `gate: ok`.

---

## P593 — Every failure made to happen; the privacy words

**Effort: High.** **Depends on:** P592.

**Objective.** Every row of plan §15.4 that is the background's happened once and ended as the row says; the page says what stays on the computer.

**Read first.** Plan §15.4, §14, §10.6; `C/WhatLeavesTable.tsx`; `web/src/ui/pages/LegalPage.tsx` by `grep -n "brand"`; `UC/dev-faults.ts`.

**New files.** `web/src/ui/components/BackgroundLegal.tsx`. **Changes.** `web/src/ui/components/WhatLeavesTable.tsx`, `web/src/ui/pages/LegalPage.tsx`, `web/src/usecases/dev-faults.ts`, `web/src/copy/background.ts`.

**Do.**

1. The rows: for each, the prompt that proved it, named; those never seen in a browser made to happen now: the tool blocked and damaged, the chip lost in each stage, a decoder that never answers (30 s), the disk full before and during, a baked file cut short, one of the right size but damaged inside ("Reload preview" opens the original), the matte gone, a reload in each stage (after the cut: it is kept), a second tab, a part held by another tab when the bake ends, the record cleared, an old tab with the old page.
2. After each: the original's bytes are the same (their hash before and after). **INV-35.**
3. The privacy rows of plan §14, lazy, only with the flag; the privacy page's sentence.
4. The network list of one whole bake read line by line: nothing of the video leaves.

**Stop and ask.** An original changed: BP4 **(S)**.

**If it grows too large:** steps 3 and 4 are `P593b`.

**Acceptance.** The table; the hashes; the network list; `gate: ok`.

---

## P594 — Speed and memory

**Effort: High.** **Depends on:** P593.

**Objective.** G-17's table for the background and TE-93, measured, not guessed.

**Read first.** Plan §13; `experiments.md` TE-93; `$KIT/harness/` by `grep -ln "export" *p561* *p452*` (how V6.10 timed exports).

**New files.** None. **Changes.** What a finding needs, inside plan §15.2.

**Do.**

1. The founder is told what runs and how long, as measured on the first run. The computer idle (SAB).
2. G-17's lines of the background, five runs an arm, taking turns; the sizes from `pnpm build`.
3. TE-93: a 60 s and a 90 s short, wide and tall, both cutters; the hidden tab; on battery, if the founder can unplug it, else "not run".
4. The time shown against the real one, at 10% and at 50%.
5. The hidden tab passed: "You can use other tabs." joins the running words; else it stays out (C3-7).
6. One honest look at whatever misses its line; then the numbers stand as they are.

**Stop and ask.** BP4's rows on G-17, on six times the length, on memory.

**Acceptance.** Both tables in the entry and in `experiments.md`; `gate: ok`.

---

## P595 — The audit of this half, the browser specs

**Effort: High.** **Depends on:** P594.

**Objective.** A reader who has seen none of the build finds what the builder could not; the background's behaviour is held by a spec.

**Read first.** Plan §15.2, §15.4, §15.7, INV-34, INV-35; the audit's own findings, each at its code; `web/tests-e2e/brand.spec.ts` (the form).

**New files.** `web/tests-e2e/background.spec.ts`, `web/tests-e2e/background-off.spec.ts`. **Changes.** `web/tests-e2e/helpers/fake-api.ts`; what a real finding needs, inside plan §15.2.

**Do.**

1. The two specs (plan §12; projects `media-room` and `media-room-off`), with the fake cutter; the drawn figure only, no face. Among the cases: the figure and the colour chart of P574 and P576, and **a Free export of a baked short: the own room** (4E-8).
2. One fresh agent reads `git diff $BASE` against plan §6, §15.2 and §15.4 and reports faults by severity with file and line; it is told nothing of what the builder thinks. **First:** can a Free export carry a baked picture; can an original be written; can an edit be lost around the lock; is a device or a frame ever kept; what an old file reaches with the flags off.
3. Each finding is checked in the code before it is believed. What is real is fixed, each with a test that fails without the fix; "small" ones may be left, listed.
4. Then `background.spec.ts` whole, once, on a new `dist-room`.

**Stop and ask.** A finding that breaks a decision of the founder: **(S)**.

**Acceptance.** Every finding has its ending; none open above "small"; the spec's count; `gate: ok`.

---

## P596 — The flag off is today's product; the CP 2 page. **Milestone M3**; push 3

**Effort: High.** **Depends on:** P595, no commit that changes code after it; the founder's ten recordings.

**Objective.** With `new_background` off the product is today's plus DC-91 to DC-95, proven on the commit after the last fix; the founder has one page to say yes or no.

**Read first.** Plan §15.1, §18.2 (CP 2), D-1162; `experiments.md` TE-96; `$KIT/base/README.md`; `$KIT/harness/` by `ls | grep "p563\|p455\|cp2"`; BP3's M3.

**New files.** None in the repo. **Changes.** None, unless a line is not equal.

**Do.**

1. `dist-brand` and `dist-room` built again from this commit, then `pnpm build` and `check-hosts`. Plan §15.1's eight lines for `new_background`, each against `$KIT/base/`; `background-off.spec.ts` on `dist-brand` and on the base's own build.
2. Line 3 of plan §15.1 is read as it says there: the base's own build exported three times again on this day.
3. **TE-96:** the ten recordings, each made into a short, baked by the automatic place on this computer and exported by the product. One the agent finds weak is baked a second time with the sliders moved, and the page shows both and says so.
4. Three stills of the title behind the head, on three of the ten, by the test script `v6.11-review/test3/text.js` and its kin, **not by product code**.
5. **TE-95's page,** `v6.11-review/te95/index.html`: three of the ten with their new room, three shorts that Offcut makes from three `corpus/long/` recordings filmed in a real tidy room, mixed, without a word about backgrounds; the one question, and where the founder writes the answers. On this computer only.
6. The CP 2 page: the ten, each "Would you post this?"; pictures of the panel in every state with every word; the refusals; the lines beside Export; the privacy row in full; the three title stills; the measured waits, and from which wait on a way is not offered (ten times the length, D-1183: the founder has not been asked). Below: the exact steps to try the panel themselves on the test build on this computer (started by the agent, on 4186). At most 12 questions besides the ten.
7. The pages' check; M3's list; `cargo deny check`; the visibility; push 3; the report. **Then the batch stops: B4 is not begun, not prepared, not planned further.**

**Stop and ask.** The recordings are not there; under 8 of 10; a line of §15.1 not equal: BP4 **(S)**.

**Acceptance.** The eight lines; TE-96's table; M3's lines; the page's check; `gate: ok`.

---

# Batch B4 — The title behind the head, and the end

**Starts only with the founder's yes at CP 2** (D-1162; the title is P597 to P603 and can be dropped without the rest, D-1163). Their changes are built first, as `P596b`: the words exactly as approved, numbers inside plan §7. Push 3's CI run is read first. **If the founder wants the background live before the title,** P604 and P605 run for `new_background` alone, then the Close; the title's batch follows on the same branch.

## P597 — The title's cutouts

**Effort: High.** **Depends on:** CP 2; P573, P576.

**Objective.** For the seconds in which a short shows its title: a small packed file of cutouts, each with its frame's time in its own file, and a coarse grid for the scene; from the model, or from the stored matte without it.

**Read first.** Plan D-1197 to D-1199, D-1204, D-1210, D-1211, §6.1 (`TitleAsk`, `TitleFrom`, `TitleMade`, `PartSpan`), §6.3 (`title.bin`), §6.4 (`TitleRecord`, `Grid`); `BK/runs.ts`, `BK/apply-job.ts`.

**New files.** `BK/title-cut.ts`, `web/src/usecases/title-seconds.ts`. **Changes.** The types of §6.1 marked for this prompt; `BK/bake.worker.ts`, `BK/bake-protocol.ts`, `BK/apply-job.ts`, `web/src/persistence/room-files.ts`, `web/src/usecases/dev-faults.ts` (`bakeRoom` hands the title over too).

**Do.**

1. `title-seconds.ts`, **on the page, which has the cut map:** the spans (the parts' seconds shown while the title is on screen, plus D-1199's margins; two parts give two) and the eight moments, each `{ part, timeUs, atMs }` (D-1210).
2. The own room: the cutter on every frame, also of a 60-frame recording, with the clean-up; upright; long side 1280, 16 levels; packed. A baked room: from the matte and its repair planes, through the place, in the baked picture's geometry, no model, **with the baked file's times** (`framesTaken`).
3. The grid at the 8 moments that came; each keeps its `atMs` untouched.
4. Over 24 MB: `{ none: "too_big" }`, the title in front.
5. "Apply" makes it as its last step when its ask has `title` (the page gives it from P601 on; until then the hook does); a failure of this step does not fail the bake.
6. `title-cut.test.ts`, `title-seconds.test.ts`: plan §12's row; the sizes of clips 2, 6 and 9.

**Stop and ask.** None beyond BP4.

**Acceptance.** The test; the sizes and the seconds it takes; `gate: ok`.

---

## P598 — The renderer: letters hidden by a cutout

**Effort: High.** **Depends on:** CP 2.

**Objective.** One extra pass hides the text layer where a cutout says "person", inside a box; with nothing to hide the picture is the one it was, to the byte; and nothing drawn after it is touched.

**Read first.** Plan D-1196, §6.7 (`R/behind.rs`), §15.2's rows for `R/lib.rs`; `R/lib.rs`: `on`, `draw`, `draw_frosted`; `Compositor::set_overlay`, `placement_bytes`; `crates/offcut-render/tests/common/` and `mask.rs`.

**New files.** `R/behind.rs`, `R/shaders/behind.wgsl`, `crates/offcut-render/tests/behind_golden.rs`, `fixtures/golden/behind_*.png` (three). **Changes.** `crates/offcut-render/src/lib.rs`.

**Do.**

1. **First the test that nothing changes:** all golden tests of the crate green with the new member in place and nothing to hide.
2. The pass: **all four channels** of the overlay times (1 − cutout) (its colours are already multiplied by its alpha; alpha alone would leave a glow; 4C-8), inside `within`; the cutout mapped through the list's first `Video` command for an upright picture; made once, checked, a refusal by the device is an answer and no panic.
3. `hide_next(None)` gives the compositor its own overlay back.
4. The tests of plan §12's row, all; the three pictures made from **drawn** figures, looked at.

**Stop and ask.** An old golden changes: BP4 **(S)**. `R/lib.rs` over 700: BP4.

**Acceptance.** The new tests; every golden unchanged; the pass's time a frame; clippy; `gate: ok`.

---

## P599 — The scene: where the title stands

**Effort: High.** **Depends on:** CP 2.

**Objective.** From the grid: the place where the title is partly hidden and still readable, or the reason why it stays in front; with no grid the scene is today's.

**Read first.** Plan D-1200, D-1201, §8 whole, §6.7 (`S/`), §15.2's rows for `S/events/`; `S/events/hook_title.rs` whole; `S/poster_title.rs`: `with_hook_panel`; `S/video.rs`: `src_at`; `crates/offcut-types/src/timemap.rs`: `to_out`; `S/display_list.rs`: `DrawCmd` (all read only).

**New files.** `S/events/title_behind.rs`, `crates/offcut-scene/tests/title_behind.rs`. **Changes.** `S/events/mod.rs`, `S/events/hook_title.rs`.

**Do.**

1. `Grid::new` checks its lengths and its hex itself and makes a `TimeMs` of each `atMs`; a bad one is an error, never a panic.
2. The search of §8, in its order; each number a named constant; each moment through `to_out`, a trimmed one left out; no place over anything else that the text layer draws before the title ends, by the boxes of `frame_at` (§8).
3. `title_behind`, `behind_at`, the four reasons; the track's `moved` and `shadow` (exactly `HOOK_SHADOW_OPACITY` when it is not behind); the word's number of a piece.
4. The tests of plan §12's row, among them: a cut before the title moves the moments with it; every moment trimmed: `OtherSeconds`; without a grid the lists of every existing title test are the same.
5. **TE-94's first half:** w1 to w6 of TE-86, their cutouts as grids.

**Stop and ask.** TE-94: BP4 **(U)**.

**Acceptance.** The new tests; `hook_title`'s and the snapshot tests, unedited; TE-94's rows; clippy; `gate: ok`.

---

## P600 — The worker: preview, pause, export

**Effort: High.** **Depends on:** P597, P598, P599.

**Objective.** Preview, pause and export draw the title behind the person, each frame with its own cutout; anything wrong puts it in front for good, not for a frame, and a file made so is not kept.

**Read first.** Plan D-1202, D-1203, §6.7 (`WR/`), §6.8 whole, §15.2's B4 rows; `web/src/workers/render/with-assets.ts` whole (the model); `web/src/workers/render/preview-job.ts`, `export-job.ts` by the lines §15.2 names; `WR/session.rs`: `needs_fill`, `ready_fill` (both return early for a frosted scene: the new lines stand **before** that), `open`; `WR/brand_api.rs`: `given`; `WR/scene_api.rs`: the two lines.

**New files.** `WR/behind_api.rs`, `web/src/workers/render/with-matte.ts`. **Changes.** `WR/lib.rs`, `WR/session.rs`, `WR/scene_api.rs`, `web/src/workers/protocol.ts`, `web/src/workers/render.worker.ts`, `web/src/workers/render/export-job.ts`, `web/src/workers/render/preview-job.ts`, `web/src/wasm/load-render.ts`, `web/src/usecases/export-brolls.ts`, `web/vite.config.ts` (`RENDERER_FILES` gains `with-matte.ts`).

**Do.**

1. The Rust door: `given` (Free, a poster, unreadable: none), `titled` (it gets this scene's `text_top` and keeps the reason), `render_behind`, `behind_ready`; `scene_api.rs` ends at 700 after `cargo fmt`.
2. `with-matte.ts` as §6.8 has it (`giveCutouts`, `withMatte`): by file and time; packed in memory, one frame unpacked.
3. `covered` (against `DrawnBehind.spans`), `dropBehind`; `writeExport` reads the cutouts once more; `titleInFront` in **every** case where the title was asked for behind and drawn in front, a file that did not read among them.
4. The tests of plan §12's row, all of them; the one on "the list equals that of a scene without it" compares whole lists.
5. In the browser: play over the title and past it; a pause in it; a seek into it from the end; a stitch inside it; an export beside its preview, five frames compared; a turned recording; **a short with the frosted opening;** the pass refused by the development hook.
6. **Nothing behind:** the lists of the test shorts are the base's, and a frame costs what it did.
7. **TE-94's middle part** (4E-7): on three shorts the title drawn with and without its cutout, the changed letter pixels counted, against the share that the rule computed.

**If it grows too large:** the Rust door and its tests are this prompt; the loops, `covered`, `dropBehind` and the export are `P600c`, done **before** P600b.

**Stop and ask.** `scene_api.rs` cannot stay at 700: BP4 **(S)**.

**Acceptance.** The tests; step 5's results; clippy of the three crates; `gate: ok`.

---

## P600b — The worker: the still for Free, the reason why it is in front

**Effort: Medium.** **Depends on:** P600.

**Objective.** The page can ask for one still picture with the title behind, and for the reason when it stands in front; nothing else changes on the canvas.

**Read first.** Plan D-1203, §6.8's last two points, §10.5 (which reasons have words); `web/src/workers/render/preview-job.ts`: `styleThumbnails` (how the scene is given back).

**New files.** None. **Changes.** `web/src/workers/protocol.ts`, `web/src/workers/render.worker.ts`, `web/src/workers/render/with-matte.ts`, `web/src/ui/dev-hooks.ts`.

**Do.**

1. `titleStill`: its own small canvas; the scene, its profile and its cutouts given back after it, also after a throw; the frame on screen is the same before and after, compared as pixels.
2. `titleState`: each of §6.8's eight answers, each made to happen once.
3. Pictures in the list and style cards never have it (D-1203): looked at with the title on.

**Stop and ask.** None beyond BP4.

**Acceptance.** `with-matte.test.ts` with these cases; step 1's comparison; `gate: ok`.

---

## P601 — The page: by itself, by hand, Free, the key

**Effort: High.** **Depends on:** P600b.

**Objective.** With a new background the title stands behind the person by itself; on the own room one switch does it; the page says why when it cannot; Free sees one still.

**Read first.** Plan D-1204, D-1205, D-1207, §10.5, §6.9 (`setTitleBehind`), D-1177 (its half for the title); `C/PlanItemList.tsx` (the title's row, DC-92's too); `UC/apply-background.ts`, `UC/before-export.ts`.

**New files.** `web/src/usecases/title-behind.ts`, `web/src/ui/components/TitleBehind.tsx`. **Changes.** `web/src/state/background-store.ts` (`behind`), `web/src/ui/components/PlanItemList.tsx`, `web/src/ui/components/BackgroundPanel.tsx`, `web/src/ui/components/BackgroundExportNote.tsx`, `web/src/usecases/drawn-media.ts`, `web/src/usecases/before-export.ts`, `web/src/usecases/apply-background.ts`, `web/src/copy/background.ts`.

**Do.**

1. `setTitleBehind`: the cutouts made when they are missing, beside the paused preview for the own room, from the matte for a new one, **under the tab's lock** (4H-10); the cutter and the size said first as D-1204 has it; `applyBackground` gives `title` from here on, when `titles.background` is absent or its `on` is true; one that was switched off stays off with another wall (4A-11). A finished background without a title record shows its switch off (D-1204); the record (`titles.own` and `titles.background`, each only with its own room open, D-1203); the store; then the scene again by `update`, as a brand change does. The wait is said as measured (§10.5), never as a fixed number.
2. The switch in both places, one state; every sentence of §10.5 by `titleState`, "too long" and "Try again" by the kept `none` (§6.6).
3. "Put it behind again" when the start of the short was changed.
4. Free: "See it", the still by `titleStill`, the sentence; the key without `behind`.
5. `title-behind.test.ts`, `title-behind-switch.test.ts`.
6. In the browser: "Delete the new background" with a title on the own room: that title is still there; by itself after a bake; off; on; a new title text; the start trimmed; own room, new room and back; an export of each; **a Free export after it: the title in front.**

**If it grows too large:** steps 3 and 4 are `P601b`.

**Stop and ask.** None beyond BP4.

**Acceptance.** The tests; step 6's results; `gate: ok`.

---

## P602 — The title with everything else; its failures

**Effort: Medium.** **Depends on:** P601.

**Objective.** The title's column of plan §15.5 and its rows of §15.4 happened once.

**Read first.** Plan §15.5's third column, §15.4's title rows, §8.

**New files.** None. **Changes.** What a finding needs, inside plan §15.2, with its test.

**Do.** As P592 and P593, for the title. With care: a number card said in the first two seconds; a split or a picture "shown whole" at the start; the blur-zoom opening over the title; each brand font and each style; "Regenerate" with the switch on; a batch; 720p; the list's picture and the style cards (in front); a long title of three lines; a title in capitals with a tall accent.

**Stop and ask.** As P592.

**Acceptance.** The table; `gate: ok`.

---

## P603 — Speed, the browser spec; the CP 3 page. **Milestone M4**

**Effort: High.** **Depends on:** P602.

**Objective.** The title's lines of G-17; its spec; ten titles for the founder.

**Read first.** Plan §13, §18.2 (CP 3); `experiments.md` TE-94, TE-97; BP3's M4.

**New files.** `web/tests-e2e/behind.spec.ts`. **Changes.** What a finding needs, inside plan §15.2.

**Do.**

1. The spec (plan §12) on a new `dist-room`, with the fake cutter.
2. G-17's title lines; the render module's growth.
3. TE-94's second half on the ten recordings: every title that is behind is read from a still by a **fresh agent that gets only the pictures** (the builder knows the words; 4E-7).
4. The CP 3 page: ten titles **that stand behind**, five with a new background, five with the own room, and beside them the ones that the rule left in front, with their number; the first half second of each once slowly; the title's words; at most 6 questions besides the ten.
5. M4's list. The page's check. **Then stop for CP 3's answer** if the founder is not there: P604 is the last audit and the last proof, and what CP 3 changes comes before both.

**Stop and ask.** CP 3's rows of BP4.

**Acceptance.** The spec's count; the tables; M4's lines; `gate: ok`.

---

## P604 — The audit before the merge; both flags off are today's product

**Effort: High.** **Depends on:** P603; CP 3's answer, whose changes are built first as `P603b`.

**Objective.** What the builder could not see is found and cured; then, on that commit, both flags off are today's product plus DC-91 to DC-95.

**Read first.** Plan §15.1, §15.2, §15.4, §15.7; the findings, each at its code; `$KIT/base/README.md`.

**New files.** None. **Changes.** What a real finding needs, inside plan §15.2.

**Do.**

1. A fresh agent reads the whole of `git diff $BASE`, as in P595; **first** the title's half: can a Free export carry a title behind; can a frame get another frame's cutout; can a hidden frame leave something behind for the next; what the three Rust crates do with nothing to hide. Each finding checked, cured with a test, or listed.
2. Every test of `offcut-mp4`, `offcut-scene`, `offcut-render` and `offcut-wasm-render` once; `background.spec.ts` and `behind.spec.ts` once, on a new `dist-room`.
3. **Then, from the commit after the last fix,** every `dist-*` folder built again, one after another, detached; `pnpm build`, `check-hosts`. Plan §15.1's eight lines for both flags against `$KIT/base/` (line 3 as it says there); also each flag alone: with one on, nothing of the other is there (`build-keyed.sh` takes the flag list as an argument since Setup's copy; the two folders are deleted afterwards).
4. The look, sound, link, layers, control and brand suites once, detached, one after another. A failure is first run at `$BASE`; a known flake is re-run once and recorded.

**Stop and ask.** A line is not equal: found and cured here, and that line again; cannot be: **(S)**.

**Acceptance.** Every finding's ending; the eight lines; the suites' counts; `gate: ok`.

---

## P605 — The landing page, the copy-back, the sheets. **Milestone M5**; push 4

**Effort: Medium.** **Depends on:** P604; CP 3. **DECLARED CHANGE DC-93.**

**Objective.** The landing page says what is live and nothing else; the specs say what was built; the founder has one sheet for the Close.

**Read first.** Plan §10.8, §19, §20, §21; `web/src/copy/landing.ts` and its test by `grep -n "Text behind\|soon\|features"`; `C:/Users/Mayan/v6.10-review/kit/close.md` (the form, and where the flags really are).

**New files.** None in the repo. **Changes.** `web/src/copy/landing.ts`, its tests, `docs/technicalspec.md`, `docs/product.md`, `docs/buildplan.md`, the plan.

**Do.**

1. DC-93: two items, each following its flag; the price list; tests with the flags off, each on alone, both on. The page looked at once at 390 and 1440 px. This is the only code of the prompt; `landing.spec.ts` green; line 1 and 2 of plan §15.1 read again.
2. Plan §20, each row, and what its `grep` finds besides; the notes that Setup left are removed. Plan §21's list for the Android app (D-1165) read against the real diff and corrected.
3. `$KIT/close.md`: the Close step by step; the exact values the founder sets and where; what each live check does; the roll-back, fastest first (plan §15.6); where TE-95's page lies; and one tip for the founder's own computer, not for the product: `chrome://flags/#force-high-performance-gpu` lets Chrome use its second, stronger graphics chip (**measured** in round 4: 2.7 times faster), and how to undo it.
4. The plan's exit checklist (§19). `cargo deny check`; the visibility; push 4; its CI run read when it ends; the PR's body in plain words.

**Stop and ask.** None beyond BP4.

**Acceptance.** M5's lines in the entry; `gate: ok`.

---

# Close — The merge, the switches, the live checks, the tag

**Effort: Medium.** **Depends on:** B4 (or P604 and P605 for the first flag alone); CP 2 and CP 3 answered; the founder at the keyboard. **The merge, the switches and the tag are the founder's: the agent gives the exact steps and reads the results.**

1. Push 4's run is green. The founder marks the PR ready and merges. `main`'s run read (the API is deployed before the page). Live with both flags off: `/healthz` names the merge commit; the built flags read. **Live check 0, in the founder's own Chrome:** an old short opens and exports; a title that rules added can be switched off; a poor recording has its line; the landing page.
2. **TE-95:** five strangers, by the founder, with P596's page. It is not skipped (AC-32). The founder reads the answers and decides.
3. **`new_background`:** the founder adds it to `OFFCUT_FEATURES_ON` (the GitHub variable) and re-runs `deploy-web`. **Live check 1:** the tool loads from our own address; a still; "Apply" on a real short; the export; "Use my own room"; the list's picture; a second wall; signed out: the still and the sentence; the network list of a bake.
4. **`words_behind`,** at least a day later or at the founder's word: the same way. **Live check 2:** a title by itself behind; the switch on an own room; an export of each; a Free export: in front.
5. Anything wrong live: that flag off first (plan §15.6); the finding recorded; the fix as its own prompt.
6. At the founder's word: the annotated tag `v6.11` on the merge commit, pushed. The closing entry: what shipped, the Close step by step, what is known, roll-back, "Not run" with reasons. `BP` §8A.11's row "As built". The hand-over to the Android app (plan §21) told to the founder in three lines. The memory notes. The runner to `sh2clips/archive/CLAUDE-v6.11-batch-runner.md`. **The feature freeze is next.**
