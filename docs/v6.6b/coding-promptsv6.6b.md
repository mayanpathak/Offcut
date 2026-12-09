# Offcut V6.6b "Graphics" — coding-promptsv6.6b.md (Setup, Prompts 290–328, Close)

Source documents: `docs/v6.6b/v6.6bimplementation.md` (the plan: **§n**; decisions **D-648 to D-693**; the founder's answers **F-1 to F-9**; declared changes **DC-28 to DC-33**; experiments **TE-28, TE-42 to TE-46**; the gate's lines **G-1 to G-6**) and `docs/v6.6b/v6.6bbuildplan.md` (the build plan: phases 0 to 10, milestones **M0 to M10**, batches **B1 to B5**). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (from Entry 224). Written 2026-12-06 after reading the code at `v6.6b-build` = `d4db530`.

**How to use (D-649: five batch runs on `claude-fable-5-2`).** The founder types `Run B1`, later `Run B2` … `Run B5`, then `Run Close`; `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the V6.6b runner, outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed (each "Stop and ask", the review page, real calls and their cost, the push, a tool to install, anything left to judgement); ask them **all at once** with AskUserQuestion (recommendation first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Tests are lean (the founder's requirement 3; plan §14).** Per prompt, **once**: the new tests, and the existing tests of each file changed (`cargo test -p <crate> --test <file>` or the crate when several of its files changed; Vitest of the touched folder; the linter). One browser spec per batch, in the batch's last prompt. **Not run:** anything "to be sure"; a suite whose inputs did not change since it last passed; a rebuild of a `dist*` whose code is unchanged; per-kind browser cases. A failure not obviously the prompt's is first run at the previous commit. A check that fails is fixed, never skipped; no test is weakened. The broad runs are P328's, once.
4. **Milestones (D-650).** A prompt marked **"Milestone M<n>"** ends by running that milestone's list from the build plan §3 and writing each line's result into its entry. **A red line is a stop (S): the next phase does not start.**
5. **Stops.** Every "Stop and ask" is marked **(U)** or **(S)**. **(U), decided unattended:** reversible, inside the plan, touching none of the always-(S) list: take the stated default, mark the entry "Decided unattended (reversible)", list it in the batch report. **(S), stops the chain:** commit what is proven at a clean point, stop, and put the question first in the batch report, objective, recommendation first. **Always (S), whatever a prompt says:** a golden, snapshot or frozen test of the base changing beyond the mechanical class (F-3, plan §2.9); a new dependency, runtime, host or paid service; a change to what the product promises (privacy included); a line of the speed gate failing after two measured changes; a red milestone; a test that cannot be made green inside the prompt; a disagreement the plan does not settle. **If the founder is at the keyboard,** ask with AskUserQuestion and go on with the answer.
6. **A batch starts** only if the one before has its last commit, its milestone ticked and its review page (CP 1 after B2, CP 2 after B3) answered. A prompt too large stops at a clean point, commits what is proven, and the rest is `P<nn>b` in the same batch.
7. **Batch report:** any (S) question first; a table of prompts (commit, tests, result); each milestone's lines; the gate's numbers where measured; decisions taken (pre-answered and unattended); "real call owed"; what is open; the review page and its exact questions; what the founder must do before the next batch.

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change, the tests to run, and **the one thing most likely to break**. Then read the previous prompt's five lines in `$KIT/handoff.md`.

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
BASE=d4db530
KIT=/c/Users/Mayan/v6.6b-review/kit         # durable: handoff.md, session-answers.md, mechanical.md, base.md, harness, logs
LAB=/c/Users/Mayan/Desktop/sh2clips/offcut-lab
git branch --show-current     # v6.6b-build, always
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad (throwaway); **anything a later batch needs goes in `$KIT`**. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r` (strip with `tr -d '\015'`); ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext`; never edit a script while it runs; before a Rust build check C: has at least 10 GB free.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; TS by its § heading then the range; code by `grep -n` for the symbol then a ranged read. Never read `technicalspec.md`, `product.md`, `buildplan.md`, the plan, the changelog or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file and §6 every new name.
3. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
4. **Precedence.** The founder's five requirements and F-1 to F-9, then D-648 to D-693, bind, also where they refine TS, PS or BP. Otherwise TS wins over the plan and PS over both.
5. **TS §41 binds.** See "Stops" above.

**During implementation**

1. Only this prompt's scope. A new file under `crates/`, `server/`, `web/`, `scripts/`, `fixtures/`, `verify/` or `.github/` needs its TS §5 row in the same commit.
2. **New behaviour comes through new entries; old entries stay as they are (plan §15.2).** Not edited, ever: `build_scene`, `build_scene_framed`, `video_of`, `validate`, `validate_clip`, `assemble`, `assemble_cuts`, `timemap::build`, `build_with_removals`, `system_prompt`, `output_schema`, their `_v3` forms, `catalog`, `crop_rect`, the rules producer, anything of the Director. A match that must name a new member gains an arm and nothing else.
3. **Frozen (plan §2.9):** every golden and snapshot that exists at the base; the gate's `FROZEN` list; the locked folders. **The mechanical class (F-3)** is the only way an existing test changes: the new member names added to an existing match or list, quoted before and after in the entry.
4. **`finished_look` defaults off and has its own build** (D-658, D-659): `pnpm build:e2e:look` into `web/dist-look/`, the `media-look` project. With the flag off nothing of this release is asked for, offered or drawn.
5. **A kind is added whole:** its catalog-4 row, its params in `validate_look.rs`, its layout and draw, its arm in `staged.rs` and `face_zones.rs`, its row in `staged_look.rs`, its golden, its snapshot, its `catalog_complete.rs` row, its line in the fake's plan: one prompt, one commit (D-662).
6. **A render never fails because of this release (plan §15.5):** what cannot fit is not drawn; no blur pass draws the plain panel; no mask draws no shape frame.
7. No source file over 700 lines above its test module (D-656). Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. Run `cargo fmt` before every commit.
8. User-facing text only in `copy/`. Every tuned value is a named constant listed in plan §16 (D-657). A temporary file is `zz-…`/`zz_…` and is deleted (or kept in `$KIT`) before the gate.
9. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.deploy`, a token or a link; never `cat` either file; never source `.env.deploy`; never query the production database.
10. **Privacy (INV-28, D-692).** No frame, image or pixel in any request. The only change to any request body in V6.6b is the value of `catalog`.
11. **Real calls only where a prompt says** (P304, P311, P325), through the local API, within F-9, each listed with the ledger before and after. **The build never stops for DeepSeek.**
12. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`, anything from `$KIT`. Long runs detached, logs in `$KIT/logs/`, read from a tail; no foreground command over 10 minutes. Trim test output to result lines. Append to the changelog with the Edit tool. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
13. **Builds for the media suites:** `pnpm build:e2e`, `build:e2e:flags`, `build:e2e:vision`, `build:e2e:look`; never `pnpm build`. A keyed build needs `VITE_ENTITLEMENT_TEST_PUBLIC_KEY` = the first token of `ci.yml`'s `E2E_TEST_PUBLIC_KEY` line; unset it afterwards (the gate checks).
14. **Branch.** Commit on `v6.6b-build` only; push only where the prompt says, after `cargo deny check`; never push to `main`, force-push, merge, delete a branch or tag, or change Render, Vercel, GitHub variables, Groq or DeepSeek settings.

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision in the plan. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then the tests of point 3 of "How to use"; then `bash scripts/v66b-gate.sh > $SCRATCH/gate.txt; echo $?` (the exit code read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. Add an entry of **about 30 lines** to V6 CL in the same commit: what changed, differences from the plan, DECLARED CHANGE / DC lines, each existing test changed under F-3 quoted before and after, every real call with its cost, every new golden and snapshot by name, the tests run with their counts, the milestone's lines where the prompt ends one, "Batch: B<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Tick the prompt in plan §5. Commit `V6.6b P<nn>: <title>` with the trailer `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.

---

# Who does what

| When | Founder | Agent |
|---|---|---|
| Done 2026-12-06 | F-1 to F-8 | Recorded in plan §2.2 |
| `Run B1` | Answers the pre-flight round | Setup, P290 to P296, M0, M1, push 1, the batch report |
| `Run B2` | Answers the pre-flight round (F-9's cap) | P297 to P304, M2, M3, push 2, CP 1's page |
| After B2 | **CP 1** (`C:/Users/Mayan/v6.6b-review/cp1/index.html`) | — |
| `Run B3` | Answers the pre-flight round | CP 1's changes, P305 to P311, M4, M5, push 3, CP 2's page |
| After B3 | **CP 2** (`…/cp2/index.html`) | — |
| `Run B4` | Answers the pre-flight round | CP 2's changes, P312 to P321, M6 to M8, push 4 |
| `Run B5` | Answers the pre-flight round | P322 to P328, M9, M10, push 5, CP 3's page |
| After B5 | **CP 3** (`…/final/index.html`); marks the PR ready and merges | — |
| `Run Close` | After `main` is green: `finished_look` joins `OFFCUT_FEATURES_ON`; says "tag" | CP 3's changes, the `main` run, the live checks, the tag at the founder's word, the closing entry |
| Any push | One re-run if known issue 11 strikes (D-522) | Reads the CI at the next batch's start |
| `Run K1` (added 2026-12-08; after B3, before B4) | Nothing before it: CP 2's file and the K brief are the answers. After it: the Silk page (it does not block B4) | P311c, P311a, P311d to P311i, MK1, the Silk page, push 3b |
| `Run K2` (added 2026-12-08; after B4, before B5) | Nothing before it | P321a to P321f, MK2, push 4b |

---

# Batch B1 — Foundation (phases 0 and 1)

## Setup prompt — The documents, the gate, the kit, the floor, the draft PR

**Effort: Medium.** **Depends on:** F-1 to F-8. The first prompt of B1.

**Objective.** `v6.6b-build` holds the V6.6b documents; the gate is one script with this release's frozen, locked and additive lists; the kit exists; a draft PR lets CI run.

**Read first.** Plan §1A, §2.1, §2.3, §2.9; V6 CL Entry 223; `scripts/v651-gate.sh` (whole: about 220 lines).

**Do.**

1. Check `git branch --show-current` is `v6.6b-build` at `d4db530` with only `docs/v6.6b/` untracked; `origin/main` is `342bdae`; tag `v6.5.1` is on it.
2. `mkdir -p $KIT/logs`; create `$KIT/handoff.md` and `$KIT/session-answers.md` (the pre-flight's answers go in first); copy V6.5's harness folder (`C:/Users/Mayan/v6.5-review/kit/harness/`) to `$KIT/harness/`.
3. `docs/v6.6b/experiments.md` from plan §16 (one section per experiment: question, method, pass line, result "pending").
4. **Spec notes (no content moved yet):** TS §47 gets, under its heading, "Where `docs/v6.6b/v6.6bimplementation.md` refines this section, the plan binds until P328 copies it back. V6.6a is skipped (the founder, 2026-12-06)."; BP §8A.6 gets one line under its heading: "Order (the founder, 2026-12-06): V6.6a is skipped; V6.6b, then V6.7. The opening reveal is V6.6b's."
5. `.gitignore` gains `web/dist-look/` (DECLARED CHANGE); `git check-ignore -q web/dist-look/x` succeeds.
6. `scripts/v66b-gate.sh` from `v651-gate.sh` (D-653): `BASE=d4db530`; branch `v6.6b-build`; the `FROZEN` list of the old gate plus plan §2.9's additions (V6.5's vision specs and proofs); the base-relative checks 5b, 5c and 5c2 removed (their one-off allowances are part of the base now); **check 5d rewritten as plan §2.9's "Locked"**: `crates/offcut-entitlement` and the Director's files may not differ from the base; `server/` may differ only in `server/src/plan/route.rs`, `server/src/plan/parse.rs` and their test files; `crates/offcut-dsp` only in `src/program.rs`, `src/lib.rs` (a re-export) and new test files; **a new check 5f:** each file named in `$KIT/mechanical.md` (when that file exists) may differ from the base by added lines only; check 6 (no golden or snapshot of the base modified or deleted) kept; the `ADDITIVE` list kept, with `crates/offcut-plan/src/catalog.rs`, `prompt.rs`, `validate.rs`, `timemap.rs`, `crates/offcut-scene/src/styles.rs`, `motion.rs`, `fonts.rs`, `images.rs`, `crates/offcut-render/src/composite.rs`, `layered.rs`, `blur.rs`, `video_pass.rs` and `crates/offcut-dsp/src/program.rs` added; `ALLOW` emptied (a prompt that must remove a line of an additive file adds its pattern there, with the D-number that allows it, in the same commit); `web/dist-look` in the "nothing private" and ignore checks; the runner check kept.
7. The floor (lean): the Vitest count, run once locally. `cargo test --workspace` and `pnpm e2e` are not run here: their floor is Entry 223's (or the last entry that states them) and the CI run of this prompt's push.
8. `cargo deny check`; record the result.
9. Check that `sh2clips/CLAUDE.md` is the V6.6b runner and that `git status` does not show it.
10. V6 CL **Entry 224:** V6.6b opened; the base; the founder's five requirements; F-1 to F-8; what is in and out (plan §1.2, §1.3); DC-28 to DC-33 named; the gate and its new checks; the floor; `cargo deny`.
11. Commit `V6.6b setup: the V6.6b documents, the gate, the floor`; `cargo deny check` clean, then push `origin v6.6b-build`; `gh pr create --draft --base main --title "V6.6b: Graphics"` with the build plan's §1 table as the body, ending with the attribution line.

**Stop and ask.** The floor is red or below Entry 223's counts: **(S)**. `cargo deny check` reports an advisory on the base: **(U)** if a patch-level bump of that one crate clears it and its tests stay green (its own commit `V6.6b setup b: <crate> <version>`); otherwise **(S)**.

**Acceptance.**

- [ ] `git show --stat HEAD` lists `docs/`, `.gitignore` and `scripts/v66b-gate.sh` only.
- [ ] `gate: ok`; checks 5d and 5f each proven once by a scratch change that makes them fail (then undone).
- [ ] Draft PR open; `$KIT` exists with the harness; the runner is outside the repo.

---

## Prompt 290 — Read before building; the base (TE-42). **Milestone M0**

**Effort: High.** **Depends on:** Setup. No product code.

**Objective.** Every claim the plan marks "read in P290" is confirmed or corrected; the list of matches P292 must widen exists; the base is measured.

**Read first.** Plan §2.4 to §2.8, §7, §15; the build plan's M0.

**Do.**

1. **The mechanical list (F-3).** In a scratch worktree (never the branch), add one dummy member to each of `EventKind`, `EventParams`, `ItemParams`, `EmojiPlace`, `StyleId` and `DrawCmd` and run `cargo check --workspace --all-targets`; collect every error site. Write `$KIT/mechanical.md`: file, line, the match or literal, whether the file is a test, whether it is frozen. Delete the worktree. Do the same for TypeScript by reading every `switch` and `satisfies Record<…>` over the generated `EventKind`, `StyleId` and `EmojiPlace` (`git grep -n "hook_title" -- web/src`).
2. **The catalog and the prompt:** read `catalog.rs`' tests, `prompt.rs` (the row writers, `finished_short_text`, how `_v3` composes), `validate.rs` and `validate_params.rs` (where V-1, V-2, V-6 and V-9 read the catalog, and their line counts). Confirm D-663 and D-664 can be built without editing `catalog()`, `system_prompt()` or `validate()`; write the exact seam for each.
3. **The server:** `server/src/plan/route.rs`, `parse.rs` and their tests. Confirm D-690's two branches and that the existing tests need no edit.
4. **The hold (D-689):** `web/src/workers/render/export-loop.ts`, `preview-loop.ts`, `video-source.ts`, `source-position.ts`; `crates/offcut-wasm-render/src/scene_api.rs` (`program_length_agrees`), `cuts_api.rs`; where the map and the program are built and rebuilt on a restored cut. Write, in `$KIT/hold.md`, how a held frame would be drawn in the export and the preview with the loops as they are, in at most 15 lines, or why not.
5. **The renderer:** `layered.rs` (`layers_of`, `path_of`), `blur.rs`, `video_pass.rs`, `shaders/video.wgsl`. Write the seam for D-680's third shape and D-683's mask in `$KIT/render.md`, with the passes each adds.
6. **The page:** the Style tab's cards and the Enhance panel (`git grep -n "enhanceDefault"`), `PlanItemList.tsx`, `request-plan.ts`, the fake API the e2e builds use (find it; record how it picks a plan), `scripts/gen-image-bundle.mjs` (what it needs to run, its source pin).
7. **What V6.5.1's build does with a stored plan or edit that names a member it does not know** (plan §15.6): read the path from the clip store to `set_scene`; record it.
8. **TE-42:** build tag `v6.5.1` into a scratch `dist` outside the repo; run the harness for G-1 to G-3 on three sources (replayed network); record the render module's size and first-load time, and `frame_at` plus draw time of today's heaviest frame. Write `$KIT/base.md` and the experiment's result.
9. Entry 225: each reading in two lines; the mechanical list's count by crate; TE-42's numbers; each disagreement with the plan, as an "As read (P290)" note under its decision.

**Stop and ask.** A reading contradicts D-683, D-686, D-689 or D-690: **(S)**, with the options measured. Any other disagreement that is reversible and inside the plan: **(U)**, recorded.

**Acceptance.**

- [ ] `$KIT/mechanical.md`, `hold.md`, `render.md`, `base.md` exist; `git status` shows only the plan, `experiments.md` and the changelog changed.
- [ ] M0's four lines are in the entry, each green or with its question.

---

## Prompt 291 — The flag, the look build, `Look`

**Effort: Medium.** **Depends on:** P290.

**Objective.** `finished_look` exists and defaults off; `dist-look` builds; `Look` is in `EditState` and stores nothing while it is none.

**Read first.** Plan D-658, D-659, D-673, DC-29; `web/src/config/features.ts` and its test; `package.json` lines 12 to 22; `web/playwright.config.ts` (the `media-vision` project); `crates/offcut-types/src/enhance.rs` (whole) and `edit.rs` (`EditState` and its pinned-JSON test).

**Do.**

1. `features.ts`: `finished_look`, default off, no dependency on another flag. Its test's all-flags literals gain the member (F-3, quoted).
2. Root `package.json`: `build:e2e:look` (the vision build's list plus `finished_look`, `--outDir dist-look`) and `e2e:media:look`. `playwright.config.ts`: the `media-look` project (`look-*.spec.ts`) and its server on a fourth port, as `media-vision` is.
3. `offcut-types/src/look.rs`: `Look`, `none()`, `is_none()`, `defaults(progress_bar)`; its `visit` line; its TS §5 row. `EditState.look` with `#[serde(default = "Look::none", skip_serializing_if = "Look::is_none")]`.
4. `scene_api.rs` (`scene_of`'s `EditState` literal) and the page's edit type pass `look` through; without the flag the page never sets it and the worker passes `Look::none()` whatever is stored (one function, `effectiveLook(flags, stored)`, in `web/src/usecases/look-defaults.ts`, with its Vitest).
5. Tests: `look.rs` (none is left out of the JSON; a record without the field reads none; `defaults` sets reveal and glass); `edit.rs`' pinned-JSON test passes unchanged.

**Stop and ask.** The pinned JSON of `EditState` changes: **(S)**.

**Acceptance.**

- [ ] `pnpm build:e2e:look` builds; `build:e2e`, `build:e2e:flags`, `build:e2e:vision` lines unchanged (the gate).
- [ ] `cargo test -p offcut-types`, the features and look-defaults Vitest files: green; `gate: ok`.

---

## Prompt 292 — Every new type at once; the mechanical widening; the names in the page

**Effort: High.** **Depends on:** P291, `$KIT/mechanical.md`.

**Objective.** All eleven kinds, `EmojiPlace::Big`, `DrawCmd::Frost`, `ShapeId`, `TransitionId` and `NumberForm` exist and are inert; every existing match names them; nothing draws differently.

**Read first.** Plan D-661, D-662, §2.9 (the mechanical class), §6; `$KIT/mechanical.md`; `offcut-types/src/events.rs`, `params.rs`, `plan.rs` (`ItemParams`), `assets.rs` (how a closed set is declared); `offcut-detect/src/event_id.rs`.

**Do.**

1. `offcut-types`: `shapes.rs` (`ShapeId`, `TransitionId`, `NumberForm`); `EventKind` codes 9 to 19 in D-661's order; the `ItemParams` and `EventParams` arms of plan §6; `EmojiPlace::Big`. `event_id.rs` gives each kind its code.
2. `offcut-scene/src/display_list.rs`: `DrawCmd::Frost`; `scale` and `shift` treat its `rect` and `radius` as `FillRect`'s.
3. **Inert everywhere (D-662):** `events::layout` answers `Ok(None)` for the eleven; `events::draw` cannot receive them (no track member yet); `validate` drops each as `NotInThisBuild` because catalog 2 has no row; `emoji::place` treats `Big` as not placed; `vello_backend.rs` and `video_of` treat a `Frost` as the old path treats an unknown overlay command it does not draw: **`video_of` is not edited if `$KIT/mechanical.md` shows its match already ends in a refusal for non-overlay commands; otherwise it gains the one arm that refuses a `Frost`, as it refuses a `Backdrop`.**
4. **The mechanical widening:** edit exactly the sites of `$KIT/mechanical.md`: each match gains the new names in the arm that already holds `HookTitle` (or `Backdrop`, or `Under`), each name list or count literal grows by the members. Quote each test's change before and after in the entry (grouped by file). Add each file to nothing else: the gate's check 5f now pins them.
5. The page: `pnpm gen:types`; each kind's name (`copy/plan.ts`, plan §13's drafts), icon (`PlanItemList.tsx`, `ProcessingFeed.tsx`), display line (the kind's name and its first label) and count (`pipeline-steps.ts`) for the eleven kinds; `ChangeSummary`'s scene-side count gains the card kinds (`summary.rs`).
6. Tests (new, small): `offcut-types`: each new wire arm reads and writes its snake-case JSON; the codes 0 to 8 did not move. Run the crates whose files changed, once each: `offcut-types`, `offcut-detect`, `offcut-plan`, `offcut-scene`, `offcut-render` (test compile and run), the touched Vitest folders.

**Stop and ask.** A site outside `$KIT/mechanical.md` stops compiling: add it to the list and widen it if it is names only **(U)**; if making it compile needs more than names: **(S)**. Any existing golden, snapshot or assertion changes: **(S)**.

**Acceptance.**

- [ ] Every existing test passes with only names added; the entry quotes each.
- [ ] No display list of any existing test changed (`display_list_snapshots.rs`, `golden_frames.rs` green, files unchanged by the gate).
- [ ] `gate: ok` with check 5f active.

---

## Prompt 293 — Catalog 4 beside catalog 2; the validator by catalog; prompt 4

**Effort: High.** **Depends on:** P292.

**Objective.** `catalog_look()` exists (today: catalog 2's nine rows and nothing else, with `emoji`'s `place` unchanged until P310); a plan is validated against the catalog its config names; prompt 4 is generated and snapshotted.

**Read first.** Plan D-663 to D-667, DC-28; P290's seams for this prompt in Entry 225; `catalog.rs` (rows and tests), `prompt.rs` 92 to 210 and 320 to 450, `validate.rs` (V-1, V-2, V-6, V-9), `config.rs`.

**Do.**

1. `catalog_look.rs`: `CATALOG_LOOK = 4`; `catalog_look()` built from `catalog()`'s rows (a `const` array that copies them by reference, so a change to catalog 2 cannot hide) followed by the new rows (none yet); `spec_at(catalog, kind)`.
2. `config.rs`: `PlanConfig::for_catalog(v)`; `default()` is `for_catalog(CATALOG_VERSION)` and equal to today's value (a test compares field by field). `PlanConfig` carries its catalog.
3. `validate.rs` / `validate_look.rs`: V-1 for a stored plan reads `plan.catalog <= CATALOG_LOOK`; V-2 reads the config's catalog; V-9's visual kinds and V-6's zones read the row of the config's catalog. **`validate`'s and `validate_clip`'s signatures do not change** (the config is their argument already). The new params' checks live in `validate_look.rs`, called from the existing param dispatch by one arm per kind (arms only).
4. `prompt_look.rs`: `system_prompt_v4(cuts)`, `output_schema_v4(cuts)` from `catalog_look()` with the existing row writers (made `pub(crate)` if they are private: visibility only); D-665's additions to the finished-short text, each sentence written only when its kind has a row (so the prompt never names a kind that cannot be drawn).
5. Tests: `catalog_look_snapshot.rs` (four snapshots: `system_prompt@v4`, `output_schema@v4`, each with and without cuts); `validate_look.rs` (a catalog-2 plan validates identically under both configs; a plan stamped 4 is accepted; an unknown kind at catalog 2 is dropped `NotInThisBuild`). `catalog_snapshot.rs` and its eight files unchanged.

**Stop and ask.** `validate` or `system_prompt` cannot stay unedited: **(S)** with the seam that would be needed.

**Acceptance.**

- [ ] `cargo test -p offcut-plan`: green; the `@v1` to `@v3` snapshot files unchanged (the gate).
- [ ] With no new row yet, prompt 4 without cuts differs from prompt 2 only in the catalog number it states (the test asserts it).

---

## Prompt 294 — The server: `/plan` answers catalog 2 and catalog 4

**Effort: Medium.** **Depends on:** P293.

**Objective.** A catalog-2 request is answered exactly as before; a catalog-4 request gets prompt 4 and a plan stamped 4.

**Read first.** Plan D-690, D-692, §15.4; `server/src/plan/route.rs` 150 to 215 and 330 to 340; `parse.rs` 120 to 135; the route's tests.

**Do.**

1. `route.rs` step 3: accept `CATALOG_VERSION` or `CATALOG_LOOK`; anything else is `PlanCatalog` as today. Step 6: catalog 4 takes `system_prompt_v4(body.cuts)` and `output_schema_v4(body.cuts)`; catalog 2 takes the lines that are there, untouched.
2. `parse.rs`: the plan is stamped with the request's catalog (a parameter; the existing call passes `CATALOG_VERSION`, so its tests do not change).
3. Tests (two new cases in a new test file beside the route's): catalog 4 is answered with a plan stamped 4 by the fake provider; **for a catalog-2 request the system text and the schema handed to the provider equal the `@v2` (and, with cuts, `@v3`) snapshot files byte for byte**. The route's existing cases pass unedited.

**Stop and ask.** An existing server test must change, or the catalog-2 bytes differ: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-server` (Postgres on 9000): the plan route's files green; `git diff --stat $BASE -- server` shows `route.rs`, `parse.rs` and the new test file only.
- [ ] `gate: ok` (check 5d).

---

## Prompt 295 — The client: which catalog is asked; the downgrade; the fake's plan

**Effort: Medium.** **Depends on:** P294.

**Objective.** A build with the flag asks for and validates against catalog 4; a build without it is unchanged; the e2e fake answers catalog 4 from a fixture.

**Read first.** Plan D-691, D-693; `web/src/usecases/request-plan.ts` (whole); `scene_api.rs` 310 to 460 and `cuts_api.rs` 120 to 140; the fake API (as P290 recorded it).

**Do.**

1. `request-plan.ts`: `catalog` is `CATALOG_LOOK` with the flag, else `CATALOG_VERSION`; on `plan_catalog` for a catalog-4 request, one more request at catalog 2; a second refusal is today's fallback `"catalog"`.
2. The worker: `validate_plan`'s, `set_scene`'s and the cuts path's inputs gain an optional `catalog` (absent: 2); they call `PlanConfig::for_catalog`. `scene_api.rs` and `cuts_api.rs` gain lines only.
3. `fixtures/plans/look-a01.json`: a catalog-4 plan for one labeled clip's transcript, today with catalog 2's kinds only; the fake answers it to a catalog-4 request and its existing answer to a catalog-2 request.
4. Tests: Vitest for `request-plan.ts` (the catalog by flag; the downgrade once, never twice; no downgrade for another error); the worker's Rust tests for the optional input (absent equals 2).

**Stop and ask.** The request body gains or loses a field: **(S)**.

**Acceptance.**

- [ ] The Vitest file and `cargo test -p offcut-wasm-render`: green. With the flag off the request body is byte for byte today's (a Vitest case pins it).

---

## Prompt 296 — The identity proof; stored data; push 1. **Milestone M1**

**Effort: High.** **Depends on:** P291 to P295.

**Objective.** With the flag on and nothing of this release used, the product is V6.5.1; V6.5.1's stored records read and write back unchanged.

**Read first.** Plan §15.1, §15.3; `web/tests-e2e/flags-identity.spec.ts` (how it compares records, cache key, audio and frames; it is frozen: copy its method, not its file); the build plan's M1.

**Do.**

1. `fixtures/stored/v651/`: through the development hook on `dist-vision`, capture the `EditState` JSON, the stored plan, the clip record and one short's record of a reference clip (file names say what each is; no media, no transcript text beyond what the labeled fixture already holds).
2. `offcut-types/tests/stored_compat.rs`: each record deserializes and serializes back to the same bytes; the edit's `look` is none; the plan is catalog 2.
3. `web/tests-e2e/look-identity.spec.ts` (project `media-look`): case 1, a reference clip on `dist-look` with the fake's catalog-2 plan forced (the development hook `startAsCatalog2()`, added in `dev-hooks.ts` under `DEV_HOOKS`) exports the same records, cache key, audio packets and frames as the same clip on `dist-vision`; case 2, the stored records open on `dist-look` and the first frame's display list equals `dist-vision`'s.
4. Build `dist-vision` and `dist-look` once (keyed); run `look-identity.spec.ts` once.
5. Run M1's list; write each line into the entry.
6. `cargo deny check`, then push `origin v6.6b-build` (push 1). The batch report.

**Stop and ask.** Any difference in case 1: **(S)** (never loosen the comparison).

**Acceptance.**

- [ ] `look-identity.spec.ts` green on D1; `stored_compat` green.
- [ ] M1's six lines green in the entry; push 1 done; the batch report written.

---

# Batch B2 — Cards (phases 2 and 3)

**Before P297:** read push 1's CI run; one re-run of a failed job if it is known issue 11 (recorded); any other red is fixed first, as `P296a`.

## Prompt 297 — The card frame

**Effort: High.** **Depends on:** M1.

**Objective.** One frame every card is drawn in: panel, title, entrance, exit, sizes that fit; the two table-driven test files begin.

**Read first.** Plan D-669 to D-672, §8; `offcut-scene/src/zone_panel.rs` (whole), `events/list_reveal.rs` (layout, the hold and fade), `events/mod.rs` (`Text`, `text`, `after`, `about_centre`), `lockup.rs` (the size ladder), `placement.rs` (`event_zone`), `theme.rs` (the roles), `staged.rs` 150 to 260.

**Do.**

1. `card.rs`: `Frame { rect, title: Option<Text>, enters, leaves, glass: bool }`; `frame(zone, body_height, title, span, hold_ms, look) -> Option<Frame>` (none when the body cannot fit the zone); `draw_frame(&Frame, t, out)`: the panel (`theme.panel` at `CARD_ALPHA`), the title, inside a `PushLayer` whose opacity and scale follow the entrance (0.94 → 1.0, fade, 160 ms, `easing::OUT`) and the exit (fade 200 ms); `fit(text, ladder, width)`, the size ladder; the constants `CARD_RADIUS`, `CARD_PAD`, `CARD_ALPHA`, `CARD_IN_MS`, `CARD_OUT_MS`. No `Frost` yet (`glass` is carried and unused until P303).
2. `tests/cards.rs`: a table of cases `(kind, params, expect)` and three checks every row runs: every command lies inside the event zone at the longest allowed text; nothing is drawn before the span or after the hold and fade; the entrance ends at full size and opacity. Today's rows: the bare frame.
3. `tests/staged_look.rs`: a table `(kind, stage)` over a Fit stage, a Split stage and a face-moved Single frame, asserting the place each track gets (`Fitted`, `Backed` or `Kept`) and that its commands lie inside that place. Today's rows: none (the table and its checker; a first row comes with P298).
4. One snapshot of the bare frame at entrance, hold and exit.

**Stop and ask.** The event zone is too small for a six-row list at the smallest size of the ladder at the default placement: **(U)** the card may grow past the zone's top inside the safe area by at most 160 lp, recorded; if it still cannot fit: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test cards --test staged_look`: green. No existing snapshot changed.

---

## Prompt 298 — `ListBuilder`

**Effort: High.** **Depends on:** P297.

**Objective.** The first whole kind (SAB "During" point 5): a list that builds as it is spoken.

**Read first.** Plan §8's row, D-666, D-670; `events/list_reveal.rs` (marks, the item times); `validate_params.rs` (`ListReveal`'s arm: header, points, marks); `tests/catalog_complete.rs` (what a row must give); `face_zones.rs` (where a kind is placed).

**Do.**

1. `catalog_look.rs`: the `list_builder` row (anchors 2 to 400 words; `header` optional, 24 chars; `items` 2 to 6 points, 32 chars; model only; zone `event`; 2 a clip; 8 s). Prompt 4's sentence for it.
2. `validate_look.rs`: its params to `EventParams::ListBuilder` (points inside the anchors, labels by V-4, `marks` from each `at`), with `ListReveal`'s helpers called, not copied.
3. `events/list_builder.rs`: `Track`, `layout`, `draw` per plan §8; its `EventTrack` member and arms in `events::layout`, `draw`, `kind`; its arm in `staged.rs` (the same as `ListReveal`'s) and `face_zones.rs`; `summary.rs` counts it.
4. Tests: rows in `cards.rs` and `staged_look.rs`; `validate_look.rs` cases (kept; one point: dropped; a label with a digit the transcript lacks: dropped; a third list in a clip: dropped `OverLimit`); its `catalog_complete.rs` row; one snapshot at three instants; one golden (`fixtures/golden/list_builder.png`); the regenerated `@v4` snapshots.
5. `fixtures/plans/look-a01.json` gains one `list_builder`.

**Stop and ask.** `catalog_complete.rs` needs more than the kind's row and its name in the kinds list: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-plan --test validate_look --test catalog_look_snapshot`; `cargo test -p offcut-scene --test cards --test staged_look --test catalog_complete`; `cargo test -p offcut-render --test golden_frames`: green. The list takes the renderer's old path.

---

## Prompt 299 — `NumberMoment`

**Effort: Medium.** **Depends on:** P298 (its pattern).

**Objective.** A number that counts up on a card, or fills a bar when it is a percentage.

**Read first.** Plan §8's row, D-667, D-668; `events/number_reveal.rs` (the count-up, the fit, the unit); `offcut-types/src/transcript.rs` (`Quantity`, `Unit`).

**Do.** As P298's five steps, for `number_moment`: the row (1 to 6 words; `value` a `QuantityRef`; `form` `count` or `bar`; `label` optional; 4 a clip; 2 s); V-5 resolves the value; `form: Bar` with a quantity that is not a percentage from 0 to 100 is drawn as `Count`, the item kept; `events/number_moment.rs` reuses `number_reveal`'s formatting through a shared function (moved to `pub(crate)`, not copied). Tests: two `cards.rs` rows (count, bar), one `staged_look.rs` row, validator cases (kept; a value that does not parse: dropped; `bar` on dollars: kept, drawn as count), the `catalog_complete.rs` row, one snapshot, two goldens.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The same three test commands as P298: green.

---

## Prompt 300 — `QuoteCard`

**Effort: Medium.** **Depends on:** P298.

**Objective.** A quotable line on a card, in the speaker's own words.

**Read first.** Plan §8's row, D-667, D-671; `captions.rs` 89 to 132 (`words`: the effective transcript words after edits); `validate.rs` (how a `WordRange` inside one sentence is checked for a `Push`).

**Do.** As P298's five steps, for `quote_card`: the row (`quote`: 3 to 16 words inside one sentence; model only; 2 a clip; 6 s); the resolved text is the effective words of the range joined by spaces, with the sentence's closing punctuation removed; a quote whose words the person hid entirely is dropped; `events/quote_card.rs`: the mark, up to four lines in the theme's display font in italic (the italic serif from P305; a named constant chooses the font role, so P305 changes one line). Captions keep running (D-671). Tests: `cards.rs`, `staged_look.rs`, validator cases (kept; across two sentences: dropped; 2 words: dropped), the `catalog_complete.rs` row, a snapshot, a golden.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The three test commands: green. The card's text equals the transcript's words in a test with a word edit.

---

## Prompt 301 — `Versus`. **Milestone M2**

**Effort: Medium.** **Depends on:** P298.

**Objective.** Two sides compared, with their numbers when both were spoken.

**Read first.** Plan §8's row, D-667; `events/from_to.rs` (two values, bars in proportion, the second value's mark).

**Do.** As P298's five steps, for `versus`: the row (3 to 40 words; `left`, `right` labels of 36 chars; `left_value`, `right_value` optional `QuantityRef`s; 2 a clip; 6 s); both values or neither (one alone: the values are left out, the item kept); the right panel enters at the mark of the right value's first word, else at the span's middle; bars in proportion to the larger. Tests as P300's. Then run **M2**'s list and write each line into the entry.

**Stop and ask.** A line of M2 is red: **(S)**.

**Acceptance.**

- [ ] The three test commands: green; M2's five lines green in the entry.

---

## Prompt 302 — The renderer: `Frost`

**Effort: High.** **Depends on:** M2; `$KIT/render.md`.

**Objective.** A list of one video, any `Frost`s and the overlay draws on the second path; every other list draws as before.

**Read first.** Plan D-680, DC-30, §10; `layered.rs` (whole), `blur.rs` (whole), `composite.rs` 1 to 80 and its `draw_layered`, `shaders/blur.wgsl`; `lib.rs` (`ready_blur`).

**Do.**

1. `layered.rs`: `layers_of` reads the third shape (one `Video { Main }` first, opaque, unmasked, inside the canvas; then overlay commands among which any number of `Frost`); `path_of` answers `Layered` for it. A list with no `Frost` and no `Backdrop` is still refused here and taken by `video_of`.
2. `frost.rs` and `shaders/frost.wgsl`: the blur pyramid of the video as drawn (its `src` to its `dst`), then one draw per `Frost`: a quad over `rect`, the rounded-box test in the fragment shader, `opacity` and `dim` as uniforms. One pyramid a frame however many `Frost`s. Without the blur pass: `plain` at `opacity` (a `Frost` whose `plain` is fully transparent draws nothing).
3. `Renderer::ready_blur` is asked for by a scene that can emit a `Frost` (the session already calls it for a staged scene; one more condition), never with the renderer.
4. `tests/frost.rs`: opacity 0 equals the frame without the `Frost` (SSIM 1.0); a whole-canvas `Frost` at opacity 1 equals the blur of the frame within tolerance; no blur pass draws `plain`; one golden of a rounded `Frost` on D1, with CI's floor recorded by TE-30's method. `tests/layered.rs` and `stage.rs` pass unedited.
5. Measure the draw stage with and without one `Frost` at 1080 × 1920 on D1; record it.

**Stop and ask.** More than 0.5 ms a frame after two changes: **(U)** glass ships as the solid panel (`Look.glass` defaults off; P303 keeps the code path and its tests), recorded for CP 1. `layered.rs`' existing shapes or tests must change: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-render --test frost --test layered --test stage --test golden_frames`: green; every existing golden unchanged.

---

## Prompt 303 — Glass on the cards

**Effort: Medium.** **Depends on:** P302, P297.

**Objective.** A card on a Single frame sits on the blurred picture behind it.

**Read first.** Plan D-669, D-681; `card.rs`; `staged.rs` (`compose`, `Place::Backed`).

**Do.**

1. `card.rs`: with `look.glass`, on a Single frame, `draw_frame` emits a `Frost { rect, radius: CARD_RADIUS, opacity: the card's, dim: GLASS_DIM, plain: the solid panel's colour }`, then the panel at `GLASS_ALPHA` with a 2 lp border in `theme.text` at 25%. On a staged frame, or with `glass` off, the solid panel of P297.
2. The scene knows `look` from `input.edit.look`; `build_scene`'s signature does not change.
3. Tests: `cards.rs` gains "with glass the first command of a card is a `Frost` on a Single frame and never on a staged one"; one golden of a glass `ListBuilder`. With `Look::none()` every snapshot of P297 to P301 is unchanged.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test cards --test staged_look`; `cargo test -p offcut-render --test golden_frames`: green.

---

## Prompt 304 — `look-cards.spec.ts`; real plans (TE-44); CP 1; push 2. **Milestone M3**

**Effort: High.** **Depends on:** P303; F-9's cap from the pre-flight.

**Objective.** The four cards work in the browser; real plans use them; the founder has a page.

**Read first.** Plan §16 (TE-44), §18.2 (CP 1); `look-identity.spec.ts` (its helpers); the runner's checkpoint rules.

**Do.**

1. `web/tests-e2e/look-cards.spec.ts` on `dist-look` (rebuilt once): with the fake's plan, the review list names the four kinds; the preview's display list at each kind's time holds its card (read through the development mirror); a kind switched off is gone and back on undo; one export passes the verifier's 11 checks.
2. **TE-44:** through the local API with the real provider, prompt 4 on 12 corpus shorts (their stored transcripts; no new transcription): record per short the kinds asked for, kept and dropped by reason, and the ledger before and after. If the cap or the credit ends: the fake's plan for the rest, each "real call owed".
3. Fix what TE-44 shows inside the plan (a prompt sentence, a limit of D-666): each change with its snapshot and one line in the entry.
4. **CP 1** (`C:/Users/Mayan/v6.6b-review/cp1/index.html`): facts first (TE-44's table; the draw time of glass); then at most 10 questions per plan §18.2, each with the recommended answer; clips exported by `dist-look`; the blind pair's key in `$KIT/cp1-key.json`.
5. Run **M3**'s list. `cargo deny check`; push 2. The batch report with CP 1's exact questions.

**Stop and ask.** TE-44's pass line fails after two prompt changes: **(U)** go on, shown as a fact on CP 1. An export fails a verifier check: **(S)**.

**Acceptance.**

- [ ] `look-cards.spec.ts` green on D1; TE-44 recorded; CP 1's page opens and plays; M3's four lines green; push 2 done; "CP 1 answer pending" in the entry.

---

# Batch B3 — Captions (phases 4 and 5)

**Before P305:** read push 2's CI; record CP 1's answers in plan §18.2 and V6 CL; a change it names is `P304a…`, run first with its tests and the gate.

## Prompt 305 — The four fonts (TE-28)

**Effort: Medium.** **Depends on:** CP 1 answered.

**Objective.** Four display fonts are in the registry, licensed, subset and small.

**Read first.** Plan D-677; TS §53.1's TE-28 row; `fonts.rs` (whole: `build_embedded`, the keys), `theme.rs` (`FontRole`), `assets/fonts/LICENSES.md`.

**Do.**

1. **TE-28:** for each class (heavy geometric sans, condensed display, comic display, italic serif) take the first candidate whose licence is OFL or Apache-2.0 from its upstream repository at a pinned commit (candidates in order: Montserrat Black, Anton, Bangers, Playfair Display Italic; then Poppins Black, Bebas Neue, Luckiest Guy, Instrument Serif Italic). Subset to Basic Latin, Latin-1 and the punctuation the caption corpus uses; render the corpus' words, digits and punctuation and count missing glyphs. Record licence, commit, SHA-256 and size.
2. `assets/fonts/`: the four subset files; `LICENSES.md` gains each; `fonts.rs`: keys 5 to 8 appended in `build_embedded` (keys 0 to 4 and their order untouched); `FontRole` gains `Heavy`, `Condensed`, `Comic`, `Serif` with their `Theme` fields (`Theme::default_for` sets them; the four existing styles read none).
3. `quote_card.rs`' font constant becomes `Serif`; its golden and snapshot are regenerated (they are this release's own).
4. Tests: `fonts.rs`' existing tests pass unedited; a new case: keys 0 to 4 are the faces they were, 5 to 8 shape "Aa0?" with no missing glyph. Record the render module's size (G-6).

**Stop and ask.** No candidate of a class has a clean licence: **(S)**. The four exceed 400 kB: **(U)** a tighter subset (Basic Latin and Latin-1 only), recorded.

**Acceptance.**

- [ ] `cargo test -p offcut-scene` (the font tests and `cards`); every existing golden and snapshot unchanged; TE-28 recorded.

---

## Prompt 306 — Word pages

**Effort: High.** **Depends on:** P305.

**Objective.** A style can show one word, or up to three, at a time; the four styles there are do not move.

**Read first.** Plan D-675, DC-32; `captions.rs` 200 to 300 (`search`, `chunk`, `chunk_at_joins`) and 399 to 470 (`lines`); `readability.rs` (`hold_for_reading`); `tests/line_breaks.rs`.

**Do.**

1. `styles.rs`: `Paging { Lines, Words { max: u8 } }`; `StyleSpec.paging`, `Lines` in the four rows.
2. `paging.rs`: `chunk_words(words, sentences, look, block, (punches, joins), max) -> Vec<Chunk>`: pages of at most `max` words that break at a sentence end, after punctuation, at a pause of at least `PAGE_PAUSE_MS` (250), and at every join; a punch word stays alone; each page is one line, fitted by the size ladder down to 70% of the style's size, then split.
3. `lib.rs` (`build_scene`'s one call): `match style.paging { Lines => the call that is there, Words { max } => paging::chunk_words(…) }`. The `Lines` arm is the existing expression, moved by no token.
4. `tests/paging.rs`: one word a page; three words a page; breaks at each of the four boundaries; `hold_for_reading`'s floor holds; a punch word is alone; no page crosses a join.

**Stop and ask.** `display_list_snapshots.rs` or `line_breaks.rs` fails: the `Lines` path moved: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test paging --test line_breaks --test display_list_snapshots`: green, snapshot files unchanged.

---

## Prompt 307 — Kinetic rows

**Effort: High.** **Depends on:** P306.

**Objective.** Three new ways a caption comes in, one of them glyph by glyph.

**Read first.** Plan D-676; `motion.rs` (whole), `captions_draw.rs` 95 to 130 and 202 to 300 (`word_scale`, `lay_out`, `glyph_run`), `easing.rs`.

**Do.**

1. `motion.rs`: `MotionPreset::{Slam, Rise, Cascade}`; `CaptionMotion.stagger_ms` (0 in the four rows of `styles.rs`); `enter_at`'s three existing arms untouched, the new arms call `kinetic.rs`.
2. `kinetic.rs`: `slam(since_ms)`, `rise(since_ms)` (opacity, scale, dy), and for `Cascade` the per-glyph offsets: `glyph_enter(index, since_ms, stagger_ms)`.
3. `captions_draw.rs`: a word of a `Cascade` style is emitted as one `GlyphRun` per glyph, each with its transform and opacity (through `PushLayer` only when opacity is below 1); every other style's emission is the code that is there. If the file would pass 700 lines above its tests, the new emission lives in `kinetic.rs`.
4. Tests in `kinetic.rs`: each curve at 0, its middle and its end; at and after its end a `Cascade` word's glyph positions equal the same word drawn whole. `styles.rs`' test `no_style_moves_glyph_by_glyph` still passes for the four.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `cargo test -p offcut-scene` (lib tests and `display_list_snapshots`): green, snapshot files unchanged.

---

## Prompt 308 — The six presets and the picker. **Milestone M4**

**Effort: High.** **Depends on:** P305 to P307.

**Objective.** Ten styles; the six new ones are offered only on a build with the flag.

**Read first.** Plan D-678, §9, §13; `styles.rs` 140 to 250; `offcut-types/src/edit.rs` 16 to 30; `tests/styles_use_theme.rs`; the Style tab's cards (as P290 recorded).

**Do.**

1. `StyleId` gains `Punch`, `Solo`, `Comic`, `Editorial`, `Neon`, `Type` (appended; the default stays Clean). The matches P290 listed for `StyleId` gain their arms (F-3, quoted).
2. `styles.rs`: the six rows of D-678 (font role, size, case, paging, glow, motion); `Theme::default_for` for each. Editorial's mixed pair: a word with an `Emphasis` or `KeywordPop` is shaped in `Serif`.
3. The page: the six cards in the Style tab only with the flag (`web/src/copy/look.ts` holds the names); a stored clip with a new style draws with it on any build.
4. Tests: `tests/presets.rs`: one snapshot per preset at one instant of a fixed chunk; six goldens; `styles_use_theme.rs` covers the rows as it does today's. A Vitest case: the picker lists four styles without the flag and ten with it.
5. Run **M4**'s list.

**Stop and ask.** Editorial's pair needs more than a font choice per word run: **(U)** Editorial ships with no pair, recorded for CP 2.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test presets --test styles_use_theme --test display_list_snapshots`; `cargo test -p offcut-render --test golden_frames`; the picker's Vitest: green. M4's four lines green.

---

## Prompt 309 — Bigger emoji images (TE-43)

**Effort: Medium.** **Depends on:** M4.

**Objective.** A second, larger image of each of the 48 emoji, from the same pinned source.

**Read first.** Plan D-679 (1), G-6; `images.rs` (whole), `scripts/gen-image-bundle.mjs`, `assets/images/manifest.json` (its shape), `tests/image_bundle.rs`.

**Do.**

1. **TE-43:** the largest drawn size (`BIG_EMOJI_CAPS` × the largest cap height among the ten styles, on the 1080 canvas); file sizes of the 48 at 256, 320, 384 and 512 px, plain and quantised to 256 colours; the render module's size and first-load time with each. Choose the smallest size at or above the largest drawn size that keeps G-6; record the table.
2. `gen-image-bundle.mjs` gains a size argument and an output folder; it writes `assets/images/emoji_big/` and its entries in the manifest (source, SHA-256, licence), leaving the 160 px entries byte for byte.
3. `images.rs`: `BIG_BASE` and `ImageKey::of_big_emoji`; the big set embedded beside the others; `EMOJI_BIG_PX`.
4. `image_bundle.rs`: its existing cases pass unedited; a new case holds the big set equal to its manifest.

**Stop and ask.** G-6 fails at every size after quantising: **(S)** with the table (the choice between a smaller emoji and a slower first load is the founder's).

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test image_bundle`: green; the 160 px files unchanged (the gate); TE-43 recorded.

---

## Prompt 310 — `EmojiPlace::Big`

**Effort: High.** **Depends on:** P309.

**Objective.** A model's emoji is large, beside the speaker, clear of the face, and stays for its sentence.

**Read first.** Plan D-679 (2), (3), D-666; `events/emoji.rs` (whole), `events/icon_pop.rs` (an event-zone image and its attach), `face_zones.rs` (the event zone's choice of side), `lib.rs` 200 to 235 (how emoji are placed by their chunk).

**Do.**

1. `catalog_look.rs`: catalog 4's `emoji` row offers `beside`, `under`, `big` (catalog 2's row is not touched); prompt 4 prefers `big`. A big emoji claims the `event` zone (V-6) and counts for V-9.
2. `events/big_emoji.rs`: `layout(emoji, word, sentence_end, zone, cap)`: a square of `BIG_EMOJI_CAPS` × the cap height in the event zone, from its word's start to its sentence's end clamped to `[BIG_MIN_MS, BIG_MAX_MS]` (1,500, 4,000), never before `hook_until`; `draw`: `image_pop` in, a bob of ±`BIG_BOB_LP` over `BIG_BOB_MS`, a 150 ms scale-and-fade out. Its own `EventTrack` member (`BigEmoji`), so `staged.rs` and `face_zones.rs` place it as they place an icon.
3. `build_scene`'s emoji branch: `Big` makes this track; `Under` and `Beside` take the code that is there.
4. Tests: `tests/cards.rs` rows (inside the zone; its times; never under the hook); a `staged_look.rs` row; validator cases (kept; with a card in the same 2.5 s: the later one dropped `Density`); a snapshot at three instants; a golden; the fake's plan gains one.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test cards --test staged_look --test emoji_icon`; `cargo test -p offcut-plan --test validate_look --test catalog_look_snapshot`: green; `emoji_icon.rs` unedited beyond P292's names.

---

## Prompt 311 — `look-captions.spec.ts`; the frame budget (TE-45); CP 2; push 3. **Milestone M5**

**Effort: High.** **Depends on:** P310.

**Objective.** Presets and big emoji work in the browser; the heaviest short keeps its speed; the founder has a page.

**Read first.** Plan §7 (G-4 to G-6), §16 (TE-45), §18.2 (CP 2); `enhance-panel.spec.ts` (how a switch's redraw time is read).

**Do.**

1. `web/tests-e2e/look-captions.spec.ts` on `dist-look` (rebuilt once): the picker shows ten styles; choosing each new one redraws within the 150 ms edit budget and is one undo step; `Solo` shows one word at a time; a big emoji is on screen from its word to its sentence's end; one export with `Type` and a big emoji passes the verifier's 11 checks.
2. **TE-45:** the heaviest short (a glass card, `Type`, a big emoji) on D1, flag off and on, alternated, three runs: export speed (G-4), dropped preview frames (G-5), the render module's first load (G-6). Two measured changes at most if a line fails (first: `Cascade` per word; second: no `Frost` while a `Cascade` chunk is on screen).
3. Real plans on 6 corpus shorts for the emoji (ledger recorded; the fake when the cap or the credit ends).
4. **CP 2** (`…/cp2/index.html`): facts first (TE-43's and TE-45's tables); at most 10 questions per plan §18.2; the blind pairs' key in `$KIT/cp2-key.json`.
5. Run **M5**'s list. `cargo deny check`; push 3. The batch report.

**Stop and ask.** A line of G-4 to G-6 still fails after two changes: **(S)**.

**Acceptance.**

- [ ] `look-captions.spec.ts` green on D1; TE-45 recorded; CP 2's page built; M5's four lines green; push 3 done; "CP 2 answer pending".

---

# Batch K1 — The Silk caption style (added 2026-12-08; after B3, before B4)

**The founder's addition (plan §1.5, D-700 to D-708).** No pre-flight questions: the founder's answers are CP 2's file and the K brief (`sh2clips/v6.6b-kinetic-prompt.md`, outside the repo, never staged). K1 does what "Before P312" below asks (push 3's CI read, CP 2's answers recorded, the change they name run first), so B4 starts at P312 once P311i is committed. Run order: P311c, P311a, P311d, P311e, P311f, P311g, P311h, P311i.

**Rules of this batch, on top of the SAB.** (1) **A fence around every prompt:** its "May touch" list; before its commit `git status --short` and `git diff --stat` are compared with the list, and a file outside it is reverted or justified in one line of the entry. (2) Everything new sits behind `finished_look`; no new flag. (3) A new enum member is appended; a `match` gains an arm and nothing else; the ten existing rows of `styles.rs` keep their bytes. (4) **No real AI call.** (5) After any change under `web/tests-e2e/`, both `tsc` commands run: the page's, and `-p tests-e2e/tsconfig.json`. (6) Fade and ghost with the fill colour's alpha, never with a layer that has no clip (TE-45).

## Prompt 311c — The tests' type check (the red line of push 3's CI)

**Effort: Low.** **Depends on:** P311b.

**Objective.** CI's `tsc` over the tests is green again, so B3's code can have its CI media run.

**May touch.** `web/tests-e2e/look-captions.spec.ts`; plan (tick); V6 CL.

**Read first.** Push 3's CI run `47919593975` (job `ci`, step "tsc, the tests and the tool configuration"); the spec's two reads `solo ?? STYLES[0]` and `type ?? STYLES[0]`.

**Do.**

1. Replace the two reads with one small helper that finds a style by its id and throws a plain `Error` naming it when it is missing. No `!`, no cast.

**Stop and ask.** None.

**Acceptance.**

- [ ] `pnpm --filter web exec tsc --noEmit` and `pnpm --filter web exec tsc --noEmit -p tests-e2e/tsconfig.json`: clean. `eslint` clean on the file. The spec is not run (its behaviour did not change; P311i runs it on a fresh build). The entry says plainly that push 3's CI was red and why. Gate ok.

---

## Prompt 311a — CP 2's answers; a big emoji ends when the picture cuts

**Effort: Medium.** **Depends on:** P310, CP 2's answers.

**Objective.** CP 2 is on record, and its one change is built: a big emoji never stays over a picture that has cut away.

**May touch.** `crates/offcut-scene/src/events/big_emoji.rs`; `crates/offcut-scene/tests/cards.rs` (new tests only); `lib.rs` only if the cut times do not already reach the emoji (then: added lines, or an arm, nothing else); plan §18.2 and a dated "As decided (CP 2)" note under the emoji's decision; V6 CL.

**Read first.** `C:/Users/Mayan/Downloads/cp2-answers.json`, then `$KIT/cp2-key.json`; plan D-679 and "As built (P310)"; `big_emoji.rs` (`place`, `settle`, `draw`); how the scene knows where the picture cuts (the time map's joins, a short's join points, the frame path's keys marked `cut`), by reading, not guessing.

**Do.**

1. Record CP 2's table in plan §18.2 and in the entry.
2. When a cut of the picture falls inside a big emoji's stay, the stay ends at that cut, its fade-out finished by the cut. An emoji whose stay would then be under 0.8 s (`BIG_CUT_MIN_MS`) is not drawn. Nothing else about its size, place or length changes.

**Stop and ask.** None. If the cuts cannot reach the emoji without editing a frozen entry: **(S)** with the recommended option "leave the stay as built"; K1 goes on.

**Acceptance.**

- [ ] New unit tests: a cut inside the stay ends it at the cut; no cut leaves the stay as it was; under 0.8 s is not drawn. `cards__big_emoji.snap` and `fixtures/golden/big_emoji.png` unchanged (that scene has no cut). `cargo test -p offcut-scene --test cards`, `--test staged_look`, the lib tests of `big_emoji`. Gate ok.

**As built (P311a).** A cut of the picture is a change of shot (a frame-path key marked `cut`); the cuts reach the scene in `Scene::with_frame_path`, not in `settle`; a join inside one shot does not end the emoji (decided unattended, reversible). Plan §16, "As decided (CP 2)".

---

## Prompt 311d — The plan gains the two additions (documents only)

**Effort: Medium.** **Depends on:** P311a.

**Objective.** Every later prompt of K1 and K2 finds its decisions, files, names, constants and experiments in the plan, as every prompt before it did.

**May touch.** `docs/v6.6b/v6.6bimplementation.md`, `v6.6bbuildplan.md`, `coding-promptsv6.6b.md`, `experiments.md`; V6 CL.

**Read first.** The K brief, whole; the highest D-number in use (`git grep -o "D-[67][0-9][0-9]"`); plan §1, §4, §5, §6, §16, §18.2 by range; the build plan's §1 to §5; one prompt block of this file for the house form.

**Do.** Append, never rewrite.

1. The plan: a dated note in §1; decisions from D-700; the new files in §4; a row each for K1 and K2 in §5's table and K1's prompts in the tick line (K2's listed when K2 starts); the new names in §6; the constants and TE-47, TE-48, TE-49 in §16; the Silk page in §18.2.
2. The build plan: K1 after B3 and K2 between B4 and B5, with what each step stands on, their milestones MK1 and MK2, their stops and what they leave.
3. This file: this section.
4. `experiments.md`: TE-47, TE-48, TE-49, result pending.

**Stop and ask.** None.

**Acceptance.**

- [ ] No code file changed (`git diff --stat` shows `docs/` only). Gate ok.

---

## Prompt 311e — The script face and the light weight

**Effort: Medium.** **Depends on:** P305.

**Objective.** The font set holds a script face and Inter at 400; nothing reads them yet, and no face that exists moves.

**May touch.** `crates/offcut-scene/assets/fonts/<Script>-Latin.ttf` (new), `assets/fonts/LICENSES.md`, `src/fonts.rs`, `src/theme.rs`; `scripts/v66b-gate.sh` (one `ALLOW` line, B3-Q4); `docs/technicalspec.md` §5; `experiments.md` (TE-28's table gains the face); plan; V6 CL.

**Read first.** Plan D-704; "As built (P305)" in plan §16; `fonts.rs` (the keys, `FontSet::embedded`, the test line that says the next key is empty); `theme.rs` (`FontRole`, `Theme::font`); `LICENSES.md`; `$KIT/tools/te28-fonts.py` and `te28-chars.py`; the gate's `ALLOW` array.

**Do.**

1. Pinyon Script from `google/fonts` at commit `4662aa00`, subset as P305's four (Basic Latin, Latin-1, the 15 typographic marks); its licence text in `LICENSES.md`; renamed in the subset if its licence reserves its name. Hairlines under 1.5 px on a 1080 x 1920 frame at the key word's size, or a licence that is not clean at that commit: Great Vibes.
2. `fonts.rs`: `FontSet::SCRIPT` (key 9) and `FontSet::LIGHT` (key 10: Inter at 400, the variable file, no new bytes), appended. `theme.rs`: `FontRole::Script` and `FontRole::Light`.
3. The V6.5.1 test line moves to the next free key (B3-Q4): one `ALLOW` line that names F-3 and B3-Q4, quoted before and after in the entry.
4. A new test: keys 0 to 8 are the faces they were.

**Stop and ask.** No clean licence for either face: **(S)**. Fallback agreed in advance: Silk ships with the key word in the italic serif that exists (`SERIF`), recorded for the Silk page.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --lib fonts`; the whole `offcut-scene` test crate once with `INSTA_UPDATE=no` (fonts feed every snapshot: none may change); `golden_frames` (49 unchanged).
- [ ] The render module's size recorded (the wasm built once: bytes, gzip, brotli, beside P308's). Gate ok.

---

## Prompt 311f — Stack pages

**Effort: High.** **Depends on:** P306, P311e.

**Objective.** A style can show one word a line, stacked and built up as the words are spoken; no style of today moves.

**May touch.** `src/styles.rs` (the variant `Paging::Stack` and nothing else), new `src/stack.rs` (a child module, its `#[path]` line in its parent as `paging.rs` has), `src/lib.rs` (one arm in `match style.paging`; a removed line needs an `ALLOW` line naming the decision), new `tests/stack.rs`; TS §5; plan; V6 CL.

**Read first.** Plan D-702, D-703; `styles.rs` (`Paging`, `StyleSpec`); `paging.rs` whole (`chunk_words`, `ends_a_page`, the fit and the halving); how `captions.rs` and `layout.rs` bound a chunk (Solo at 132 lp is the tallest page that exists); `lib.rs` at `match style.paging`; `tests/paging.rs` (the helper `Said`).

**Do.**

1. `Paging::Stack { max }`, appended.
2. `stack.rs`: which words make a page (a page ends where a word page ends, after `max` words, and after a key word); each line's size (`SILK_STEP`), leading (`SILK_LEADING`) and place at a time `t`; the upward move over `SILK_SHIFT_MS` with the bottom edge fixed; a long word scaled to the caption's width; a page too tall scaled to `PAGE_MIN_SCALE` at most, then split (`SILK_MAX_HEIGHT` where today's bound is by width only).
3. `lib.rs`: the one arm.
4. No row uses it yet: the tests build a style as `StyleSpec { paging: Paging::Stack { max: 4 }, ..spec(StyleId::Bold) }`.

**Stop and ask.** `display_list_snapshots.rs`, `line_breaks.rs` or `tests/paging.rs` fails: an existing path moved: **(S)**.

**Acceptance.**

- [ ] `tests/stack.rs`: a page ends after a key word; after four words; at a pause and at sentence punctuation; a long word is scaled to fit; a page too tall scales, then splits; the bottom edge does not move as lines land; an edited or cut word is skipped as word pages skip it.
- [ ] `display_list_snapshots.rs` (12) and `line_breaks.rs` (2) unchanged; `tests/paging.rs` (11) green. Gate ok.

---

## Prompt 311g — The slide entrance and its trail

**Effort: High.** **Depends on:** P307, P311f.

**Objective.** A line of a stack slides in, leaves a short trail and the stack fades out, all without a layer.

**May touch.** `src/motion.rs` (the variant `Slide`, appended), `src/kinetic.rs`, or a new child module beside it if `kinetic.rs` would pass 700 lines above its tests, `src/captions_draw.rs` (added lines only, as P307's three), tests in those modules; TS §5 if a file is new; plan; V6 CL.

**Read first.** Plan D-706; `motion.rs` (`MotionPreset`, `CaptionMotion`); `kinetic.rs` (`entered`, `draw_entering`, `layer_clip`, the `SLAM_*` and `RISE_*` constants); `captions_draw.rs` (`draw_marked`); `DrawCmd::GlyphRun` (`fill`, `transform`); TE-45's result in `experiments.md`.

**Do.**

1. `MotionPreset::Slide`, appended; every `match` on `MotionPreset` gains its arm (no wildcard).
2. The entrance (`SILK_IN_MS`, `SILK_SLIDE_LP`, ease-out, alternating sides, the key word from below, alpha 0 to 1), the trail (`SILK_TRAIL` runs at 0.30, 0.18, 0.08, during the entrance only) and the exit (`SILK_OUT_MS`), drawn with the fill's alpha and the run's transform.

**Stop and ask.** One of the six presets' snapshots would change: **(S)**.

**Acceptance.**

- [ ] Unit tests: at the entrance's start, middle and end the word's place and alpha are what the constants say; the trail has `SILK_TRAIL` runs during the entrance and none after; **a stack page's list holds no `PushLayer` with `clip: None`**.
- [ ] The six presets' snapshots unchanged. Gate ok.

---

## Prompt 311h — Silk: the row, the theme, the picker. **Milestone MK1**

**Effort: High.** **Depends on:** P308, P311e, P311f, P311g.

**Objective.** Silk is the eleventh style: stored, drawn, and offered in the picker with the flag on.

**May touch.** `crates/offcut-types/src/edit.rs` (the member, appended), `crates/offcut-api-types/src/analytics.rs` (its name, as P308), `src/styles.rs` (the row and its own tests' lists), `src/theme.rs`, `src/pair.rs` (only what the key word's case and face need), `tests/presets.rs`, new `tests/snapshots/presets__silk_keyword.snap`, `crates/offcut-render/tests/golden_frames.rs`, new `fixtures/golden/preset_silk.png`; `web/src/copy/look.ts`, `copy/messages.ts`, `gen/domain.ts` (regenerated), `ui/components/style-cards.ts` and its test, `usecases/style-thumbnails.ts`, `StylePicker.tsx` only if eleven cards need the grid changed; every match that names a style, from `$KIT/mechanical.md` (the mechanical class: the new name added, quoted before and after); TS (§19.4's style table gains the row); plan ("As built (P311h)"); V6 CL.

**Read first.** Plan D-701 to D-706; "As built (P308)"; `styles.rs` (the rows of Neon and Editorial, `keyword_font`); `theme.rs` (their themes); `pair.rs` (`set_keywords`); `tests/presets.rs`; `golden_frames.rs` (the `preset_*` cases); `style-cards.ts`, `copy/look.ts`, `style-thumbnails.ts`; `$KIT/mechanical.md`.

**Do.**

1. `StyleId::Silk`, appended after `Type`; `git grep -n "Type\b"` over `crates/` and `web/src/` finds every list of styles, and each gains `Silk`.
2. The eleventh row with D-702 to D-706's values; its theme (white lines, the warm yellow accent, the soft dark shadow, the key word's glow).
3. Its card in the picker, with the flag on only.

**Stop and ask.** An existing test would change beyond the new name: **(S)** (the runner's).

**Acceptance.**

- [ ] The snapshot and the golden are new and named in the entry; the six presets' snapshots, the 49 goldens and the four old styles' frames unchanged.
- [ ] `cargo test -p offcut-scene` whole, once (a new member reaches every match); `-p offcut-types --lib edit`; `-p offcut-api-types analytics`; `golden_frames`; Vitest on `copy`, `ui/components`, `usecases`; clippy, fmt, both `tsc`, eslint. Gate ok.
- [ ] **Milestone MK1**, four lines, each written into the entry: (1) with the flag off the picker shows four styles and no request, stored value or frame differs (the identity tests that exist); (2) Silk draws a page as D-702 to D-706 say (snapshot and golden); (3) the ten other styles' frames are unchanged; (4) no file outside the lists was touched from P311c to P311h (`git diff --stat 5f2f7cc`).

---

## Prompt 311i — The browser check, Silk's speed (TE-47), the Silk page, push 3b

**Effort: High.** **Depends on:** P311h.

**Objective.** Silk is proven in the browser and inside the speed lines, the founder has a page to judge it on, and B3's and K1's code has its CI run.

**May touch.** `web/tests-e2e/look-captions.spec.ts` (one added test; existing tests only where they count the cards: ten becomes eleven, quoted), `experiments.md` (TE-47), TS §5 if needed, plan (§18.2, "Silk page, answer pending"), V6 CL. Kit files as needed.

**Read first.** Plan D-707, D-708; TE-45's readings (how the arms were built and alternated); `look-captions.spec.ts`; `$KIT/harness/build-keyed.sh`, `te45-variants.sh`, `cp2-config.py`, `make-look-cp2.mjs`, `look-cp2.sh`, `cp2-check.cjs`.

**Do, in this order.**

1. Tell the founder the time estimate. Rebuild `dist-look` with `$KIT/harness/build-keyed.sh` (and `dist-vision` the same way: the flag-off arm must be this code).
2. The added browser test: choose Silk, read the frame's list at the middle of four words of one page, assert one more line each time and the key word in the script face. Run `look-captions.spec.ts` whole and `look-identity.spec.ts` on D1.
3. **TE-47:** `te45-variants.sh` with `ZZ_STYLE=silk`: one smoke run, then Silk and Clean alternated, three runs each: export time (G-4), dropped frames in the preview (G-5), the picker's thumbnail time with eleven cards. A failing line: two measured changes (the trail's count, then the shadow or the glow), then the fallback.
4. The Silk page at `C:/Users/Mayan/v6.6b-review/silk/index.html`, from the product's own `dist-look`, no real AI call, the short CP 2 used: facts first (TE-47's numbers, the module's size change), then at most five objective questions, each with the recommended answer; the blind pair's key sealed in `$KIT/silk-key.json`.
5. `cargo deny check`, then gitleaks on `5f2f7cc..HEAD`, then **one push** of `v6.6b-build` ("push 3b"). Never `main`, never force.

**Stop and ask.** None. **Fallbacks agreed in advance:** G-4 or G-5 still failing after two measured changes: Silk ships **without the trail**; still failing: Silk's card is not offered in the picker (the row and its tests stay) and the batch report says so first. A line is never weakened.

**Acceptance.**

- [ ] The specs green on the fresh build; TE-47's table in `experiments.md`; the page opens and its clips play; the push done; gate ok.
- [ ] Push 3b's CI read if the session is still alive when it ends; otherwise the handoff says "push 3b's CI: read at B4's start".

---

# Batch B4 — The reveal, the furniture, more cards (phases 6, 7 and 8)

**Before P312:** read push 3's CI; record CP 2's answers in plan §18.2 and V6 CL; a change it names is `P311a…`, run first.

## Prompt 312 — The opening reveal

**Effort: High.** **Depends on:** CP 2 answered; P302 (`Frost`); P291 (`Look`).

**Objective.** A short opens with a blur-zoom into its first frame, and from `REVEAL_MS` on nothing differs.

**Read first.** Plan D-674, D-682; TS §47.4's "The opening reveal"; `video.rs` (`Track::cmd`, `scale_at`, `zoomed`), `lib.rs` 405 to 440 (`frame_at`), `staged.rs` (`staged_frame`), `events/hook_title.rs` (the lockup's entrance time).

**Do.**

1. `reveal.rs`: `REVEAL_MS` (400), `REVEAL_ZOOM` (1.15); `at(t) -> Option<(zoom, frost_opacity)>` for `t < REVEAL_MS` on `easing::OUT`, none after; `apply(list, t, canvas)`: multiplies the first `Video`'s zoom (through `video::zoomed`, about the crop's centre, never past the frame) and, on a list with one video, appends a whole-canvas `Frost` right after the video (`plain` transparent: no blur pass, no veil).
2. `Scene::frame_at` gains one call at its end, taken only when `look.reveal && enhance.motion && t < REVEAL_MS`; a staged first frame gets the zoom only (D-681).
3. Tests (`tests/reveal.rs`): at `t >= REVEAL_MS` the list equals the list of the same scene built with `reveal` off, value for value, for a Single, a Fit and a Split scene; at 0 the zoom is `REVEAL_ZOOM` and the `Frost` is opaque; Motion off draws none; `duration()` and `source_at` are unchanged. Three goldens (0, 200, 400 ms).

**Stop and ask.** The poster or the first frame's hit regions change: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test reveal`; `cargo test -p offcut-render --test golden_frames`: green.

---

## Prompt 313 — The progress bar. **Milestone M6**

**Effort: Medium.** **Depends on:** P291.

**Objective.** A switch that draws a thin line filling as the short plays; off by default; remembered.

**Read first.** Plan F-2, D-673, §13; `watermark.rs` (a scene-level track drawn over everything); the Enhance panel's switches and `meta.enhanceDefault` (as P290 recorded); `review-update.ts` (one undo step).

**Do.**

1. `progress_bar.rs`: with `look.progress_bar`, a track at the safe area's top edge: a 6 lp line across its width in `theme.text` at 30%, filled from the left in `theme.accent` to `t / duration`; drawn after the items and before the watermark, on every frame shape (through `compose`, shifted by nothing). On a held end (P314 on) it is full.
2. The page: the switch "Progress bar" under the Style tab's cards, only with the flag (`copy/look.ts`); it sets `EditState.look.progress_bar` through `review-update` (one undo step); `look-defaults.ts` remembers it in `meta` (key `lookDefault`) and a new clip starts with it; settings' "Back to recommended" forgets it.
3. Tests: `progress_bar` cases in `tests/cards.rs` (inside the safe area; its fill at 0, the middle, the end; absent when off); the look-defaults Vitest (remembered; forgotten; ignored without the flag); one golden.
4. Run **M6**'s list.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `cargo test -p offcut-scene --test cards`; the Vitest file: green; M6's three lines green.

---

## Prompt 314 — The hold in the map and the program sound

**Effort: High.** **Depends on:** M6; `$KIT/hold.md`.

**Objective.** A map can end in a hold and the program sound of such a map exists; no user path can make one yet.

**Read first.** Plan D-685, D-686, DC-31; `offcut-types/src/timemap.rs` (whole: `from_segments`, the checks), `offcut-plan/src/timemap.rs` (`build`'s result type), `offcut-dsp/src/program.rs` 60 to 110; `tests/timemap_from_segments.rs`.

**Do.**

1. `offcut-plan/src/timemap.rs`: `with_end_hold(map, dur) -> Result<TimeMap, TimeMapError>`: the map's segments followed by `Hold { at: the last source millisecond played, dur }`, through the checked constructor. `END_CARD_DUR` (2,500 ms) in `config.rs`.
2. `offcut-dsp/src/program.rs`: `assemble_held(out48, map, speech, cfg)`: for a map whose only hold is its last segment, `assemble_cuts` over the map without it (or `assemble` when that is the identity), then `dur × 48` zero samples, the last 10 ms before them faded to avoid a click; any other hold is `Unsupported`. `assemble` and `assemble_cuts` are not edited.
3. Tests: `offcut-plan` (the held map's duration is the old one plus `dur`; `to_src` in the hold is `Held(at)`; `joins()` is unchanged); `offcut-dsp/tests/program_held.rs` (the length is `out_duration × 48`; the part before the hold equals `assemble_cuts`' output but its last 10 ms; the hold is silence). `program_identity.rs`, `timemap_build.rs`, `timemap_identity.rs` pass unedited.

**Stop and ask.** `from_segments` refuses a trailing hold, or a frozen test must change: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-plan --test timemap_build`; `cargo test -p offcut-dsp --test program_held --test program_identity`; `cargo test -p offcut-types --test timemap_from_segments`: green; `gate: ok` (`offcut-dsp` differs only by added lines in `program.rs`, its re-export and the new test).

---

## Prompt 315 — The hold in the preview and the export

**Effort: High.** **Depends on:** P314.

**Objective.** The preview and the export show one frame for the hold's length, with the right sound and duration, proven before any plan can ask for one.

**Read first.** Plan D-687, D-689, §11; `$KIT/hold.md`; `export-loop.ts`, `preview-loop.ts` (`recorded`), `video-source.ts`, `scene_api.rs` (`program_length_agrees`), the page's path that rebuilds the map and the program on a restored cut.

**Do.**

1. The worker: when the scene's plan has a shown `EndCard` (none can exist until P316) **or the development hook `holdEnd()` is set** (under `DEV_HOOKS` only), the map is `with_end_hold(…)` and the program `assemble_held(…)`; `program_length_agrees` counts the hold. These are new branches; a map without a hold takes the lines that are there.
2. The export loop: for a `Held` position the last decoded frame is drawn again (the frame is kept open until the hold ends, then closed as today); no decoder seek. The preview: `recorded()` already answers a held position; the scrubber's length is the program's.
3. Tests: `export-loop.test.ts` (a held tail asks for no new sample and closes its frame once); `source-position.test.ts` (a held position). No browser spec here: P321's covers it with the real item.
4. With the hook, export one labeled clip by hand on `dist-look` and read the file with `verify_mp4.py`: frames, the two durations, the last 75 frames' hashes equal. Record the reading.

**Stop and ask.** Holding a frame needs the loop restructured (more than a branch and a kept frame), or the verifier fails a check: **(S)**; the pre-agreed fallback is to leave the end card out (P316 is skipped, `EndCard` stays inert) and go on to P317.

**Acceptance.**

- [ ] The two Vitest files green; the hand export's reading in the entry; `export-creator.spec.ts` and `timeline-preserved.spec.ts` untouched.

---

## Prompt 316 — `EndCard`. **Milestone M7**

**Effort: High.** **Depends on:** P315 (not stopped).

**Objective.** When the speaker asks for something, the short ends on a card over the frozen last frame; its switch removes the card and the 2.5 s.

**Read first.** Plan F-1, D-685, D-687, D-688; `validate.rs` (D-503: how `HookTitle` is anchored clip-wide and limited to one); `events/hook_title.rs`; the review list's switch path for an item.

**Do.** The whole kind (SAB point 5): the `end_card` row (clip-wide; `cta` a label of 32 chars; model only; 1 a clip) and prompt 4's rule (F-1: only when the speaker asks the viewer to do something, in the request's own words); V-4 on the `cta`; `events/end_card.rs`: over `[program end, program end + END_CARD_DUR)`, the held picture dimmed 25% by a full-canvas `FillRect`, a card low in the safe area with the `cta` at up to 64 lp, entering in 160 ms; captions and other items are over; the watermark and the progress bar (full) stay. Switching the item off or on rebuilds the map and the program through the cut path (one undo step). Tests: `cards.rs` rows; validator cases (kept; two: the second dropped; a digit the transcript lacks: dropped); the `catalog_complete.rs` row; a snapshot; a golden; a Vitest for the switch (the duration returns). The fake's plan gains one. Then run **M7**'s list.

**Stop and ask.** A line of M7 is red: **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-plan --test validate_look --test catalog_look_snapshot`; `cargo test -p offcut-scene --test cards --test catalog_complete`; the Vitest: green. M7's lines green (or its fourth line, if P315 stopped).

---

## Prompts 317 to 320 — `DefinitionCard`, `StepTracker`, `Timeline`, `Checklist`

**Effort: Medium each.** **Depends on:** P297; CP 1's answers about cards. **One prompt, one commit, per kind, in this order.**

**Objective (each).** The whole kind (SAB point 5), in the card frame.

**Read first (each).** Its row in plan §8; D-666; `events/list_builder.rs` (points and marks) and `card.rs`; the previous kind's entry.

**Do (each).** The catalog-4 row with D-666's limits; its params in `validate_look.rs`; `events/<kind>.rs` (`Track`, `layout`, `draw`) per plan §8; its arms in `events/mod.rs`, `staged.rs`, `face_zones.rs`, `summary.rs`; rows in `cards.rs` and `staged_look.rs`; three validator cases (kept; too few points or a label over its length: dropped; over the limit a clip: dropped); the `catalog_complete.rs` row; one snapshot at three instants; one golden; one item in the fake's plan; the regenerated `@v4` snapshots.

- **P317 `DefinitionCard`:** `term` 24 chars, `gloss` 72 chars; anchors 2 to 30 words.
- **P318 `StepTracker`:** 2 to 5 steps; the points share `list_builder`'s point machinery.
- **P319 `Timeline`:** 2 to 5 points; vertical; the line grows to each point.
- **P320 `Checklist`:** 2 to 6 items; a tick drawn as a `FillPath` over 120 ms.

**Stop and ask (each).** None beyond the SAB.

**Acceptance (each).**

- [ ] `cargo test -p offcut-plan --test validate_look --test catalog_look_snapshot`; `cargo test -p offcut-scene --test cards --test staged_look --test catalog_complete`; `cargo test -p offcut-render --test golden_frames`: green.

---

## Prompt 321 — `look-furniture.spec.ts`; push 4. **Milestone M8**

**Effort: Medium.** **Depends on:** P320.

**Objective.** The reveal, the progress bar, the end card and the new cards work in the browser.

**Read first.** Plan §11's "What the export must show"; `look-cards.spec.ts` (its helpers); the build plan's M8.

**Do.**

1. `web/tests-e2e/look-furniture.spec.ts` on `dist-look` (rebuilt once): the first frame's list has the `Frost` and the zoom, the frame at `REVEAL_MS` has neither, Motion off has neither at 0; the progress bar's switch draws and removes it and is remembered for the next clip; **the end card:** the export is `ceil((program + 2,500) × 30 / 1000)` frames, passes the verifier's 11 checks, its last 75 frames are one picture; switched off, the export has the short's own frame count; one of P317 to P320's cards shows in the preview.
2. Run **M8**'s list. `cargo deny check`; push 4. The batch report (no review page: F-4).

**Stop and ask.** An export fails a verifier check: **(S)**.

**Acceptance.**

- [ ] `look-furniture.spec.ts` green on D1; M8's lines green; push 4 done.

---

# Batch K2 — The text moment (added 2026-12-08; after B4's P321, before B5)

**The founder's addition (plan §1.5, D-709).** Its start: P321's commit exists, M8 is ticked, push 4 is done and its CI read. Its six prompts (P321a to P321f) are written into this section by its first one, P321a, after it reads B4's `EndCard` (P316) and one of P317 to P320 as built. The build plan's Phase 8A lists their steps and the milestone MK2.

**Written by P321a (2026-12-09).** Decisions D-710 to D-716; contracts in plan §6; constants in plan §16 ("As planned (P321a)"). Pre-flight answer K2-Q1: TE-49 may make up to 12 real `/plan` calls, and up to 6 more after one change of the paragraph. Run order: P321a, P321b, P321c, P321d, P321e, P321f. **The fence for the whole batch** (the K brief §5.4): `offcut-types/src/{events,plan}.rs` and the files `$KIT/mechanical.md` names; `offcut-plan/src/{catalog_look,validate_look,validate_params,config}.rs`, new `validate_moment.rs`, `prompt_look.rs` (the paragraph), `validate.rs` (mechanical arms only); `offcut-plan/tests/{validate_look,catalog_look_snapshot,look_fixture}.rs` and the four `@v4` snapshots; `offcut-scene/src/events/{mod,kinetic_moment}.rs`, `staged.rs`, `face_zones.rs`, `lib.rs` (added lines and arms), `theme.rs`; `offcut-scene/tests/{cards,catalog_complete,staged_look}.rs`, `tests/common/look.rs`, the new snapshot; `offcut-render/tests/golden_frames.rs` and the new golden; `offcut-wasm-render/src/look_api.rs`; `web/src/gen/domain.ts` (regenerated) and the page files the mechanical list names (a kind's name and icon); one browser spec; `fixtures/plans/look-a01.json`; `server/tests/plan_look_route.rs`; the documents. Before each commit `git status --short` and `git diff --stat` are compared with the prompt's list; a file outside it is reverted or justified in one line of the entry.

## Prompt 321a — The text moment's decisions (documents only)

**Effort: Medium.** **Depends on:** P316, P320.

**Objective.** Every later prompt of K2 finds its decisions, files, names, constants and prompt block in the documents.

**May touch.** The plan (§2 D-710 to D-716, §4, §5's ticks, §6, §16), this file (this section), V6 CL.

**Read first.** The K brief §5 (outside the repo); `end_hold.rs`, `lib.rs` at `shown_chunk` and `frame_at`, `staged.rs` at `staged_frame` and `compose`, `face_zones.rs` at `in_zone`, `events/mod.rs` at `track`; `catalog_look.rs` (the `end_card` and `checklist` rows); `validate.rs` at `limit`, `hold_ms`, `is_visual`, `density_rule`; `look_api.rs` (`validate_at`, `valid_on_clip_at`); `validate_look.rs` at `quotes_as_edited`.

**Do.** Write the decisions, the contracts, the constants and these blocks. Adjust the K brief's §5.2 only where the code as built makes a value impossible ("As read (P321a)").

**Stop and ask.** None (documents).

**Acceptance.**

- [ ] `git diff --stat` shows `docs/` only. Gate ok.

## Prompt 321b — TE-48: the landing word's blur, measured (nothing shipped)

**Effort: Medium.** **Depends on:** P321a; P302 (`Frost`), P311g (the trail).

**Objective.** The blur of a landing word is chosen by a measurement, not a guess (D-715).

**May touch.** `zz_`/`zz-` files only (deleted or moved to `$KIT` before the gate); `experiments.md` (TE-48's result); plan (D-715 "As measured"); V6 CL.

**Read first.** D-715; `experiments.md` TE-45 and TE-47 (the method: alternate the arms, a control beside each); `$KIT/harness/te45-variants.sh`, `zz-te45.spec.ts`; `slide.rs` (the trail); `DrawCmd::Frost`.

**Do.**

1. Tell the founder the time estimate. In a scratch build only (a `zz_` arm in the scene, never committed), draw one moment's worth of words (eight words over about 3 s, the scrim at `MOMENT_DIM`) in the heaviest short three ways: no blur; the alpha trail; `Frost` over the landing word's box during its entrance.
2. One smoke run; then the three arms alternated with a flag-off control, three runs each: export time (G-4), and one frame at a landing word's middle of each arm, looked at for a box edge.
3. The table and the choice into TE-48; the `zz_` arm removed; `dist-look` and `web/src/wasm/pkg` left without a measuring build.

**Stop and ask.** None: the rule of D-715 decides.

**Acceptance.**

- [ ] TE-48's table (arm, export ms per run, ratio to flag off) and the choice recorded; `git status` shows no `zz` file and no code change. Gate ok.

## Prompt 321c — The kind, its catalog row, its rule, the paragraph, the fake's plan

**Effort: High.** **Depends on:** P321a; P292 (the mechanical list), P293 (catalog 4), P300 (`quotes_as_edited`'s place).

**Objective.** A plan of catalog 4 can ask for one text moment and the validator keeps it only where it is safe (D-710, D-711, D-716); a plan of catalog 2 is answered byte for byte as before.

**May touch.** `offcut-types/src/{events,plan}.rs` (the members, appended) and every site `$KIT/mechanical.md` lists (the new name added, nothing else; each existing test line quoted before and after); `offcut-plan/src/{catalog_look,validate_look,validate_params,config,prompt_look}.rs`, new `validate_moment.rs` (TS §5 row); `offcut-plan/tests/{validate_look,catalog_look_snapshot,look_fixture}.rs`, the four `@v4` snapshots; `offcut-scene/src/events/mod.rs` (the params' arm, `Ok(None)` until P321e), `offcut-scene/tests/{catalog_complete}.rs`, `tests/common/look.rs`; `offcut-wasm-render/src/look_api.rs`; `web/src/gen/domain.ts` (regenerated) and the page sites of the mechanical list (the kind's name in `copy/`, its icon); `fixtures/plans/look-a01.json`; `server/tests/plan_look_route.rs`; plan; V6 CL.

**Read first.** D-710, D-711, D-716; `$KIT/mechanical.md` and `p292-widen.py`; `git show --stat 0812833` (the checklist's row); `validate_look.rs` at `params` and `quotes_as_edited`; `validate_params.rs` at `in_one_sentence`; `prompt_look.rs`; `look_fixture.rs`; `$KIT/runs/p321-probe2/transcript.json` (the page's transcript).

**Do.**

1. The members, appended; the mechanical widening, compiled crate by crate (`cargo check --workspace --tests`), each site listed in the entry.
2. The row, its limits in `config.rs`, its arm in `validate_look::params` (the shown words from the tokens, the keys, the marks), `validate_moment.rs` (`moments_kept`, D-711's rule, its unit tests), its calls in `look_api.rs` and `tests/common/look.rs`.
3. The paragraph in prompt 4; the four `@v4` snapshots regenerated on purpose and named.
4. The fake's plan gains one moment that holds on both transcripts (a whole sentence of 4 to 9 words, after 3 s, 2.5 s before the end, overlapping no item: the free stretches are in the handoff of P320 and P321).

**Stop and ask.** A catalog-2 test, a catalog-2 snapshot or any frozen test would change beyond the new name: **(S), no fallback**.

**Acceptance.**

**As run (P321c, D-662):** the row, `MOMENT_ZONE`, the paragraph, the four `@v4` snapshots, `LOOK_KINDS`, `plan_look_route.rs` and the fake's plan's item wait for P321e, the prompt that makes the kind drawable; so do the acceptance lines that need the row (the `validate_look.rs` and `catalog_look_snapshot` lines below). P321c proves the rule by `validate_moment.rs`' unit tests.

- [ ] `validate_look.rs` tests: a moment of 4 to 9 words in one sentence is kept; 3 or 10 words, two sentences, a key outside → dropped with its reason; a second one → `OverLimit`; one over a card, a big emoji or an icon, whichever is earlier → the moment dropped and the other kept; one in the first 3 s or the last 2.5 s → dropped; at catalog 2 → `UnknownKind`, and a stored catalog-4 plan read at catalog 2 loses it and nothing else.
- [ ] `catalog_look_snapshot` (the four `@v4` snapshots changed, named; every catalog-2 snapshot unchanged), `look_fixture` (the fake's plan keeps its moment and every item it kept), `catalog_complete`, `plan_look_route` (server, Postgres on 9000), the mechanical sites' crates by test file, `offcut-types` lib, `look_api` lib, both `tsc`, Vitest on `copy`. Gate ok.

## Prompt 321d — The block's layout

**Effort: High.** **Depends on:** P321c.

**Objective.** Each word's line, size, place and colour, and where the lines said so far stand at a time `t` (D-713, D-714).

**May touch.** New `offcut-scene/src/events/kinetic_moment.rs` (layout and its unit tests; TS §5 row), `events/mod.rs` (its `pub mod` line), `theme.rs` only if the ink is not there yet; plan ("As built"); V6 CL.

**Read first.** D-713, D-714; `events/checklist.rs` (the newest track: `Track`, `layout`); `safe_area.rs`; `fonts.rs` (`HEAVY`, measuring a run); `stack.rs` (how a line is measured and scaled).

**Do.** The packing rule, the equal widths, the size cap, the block's fit and centring, each word's start, the lines' places as lines arrive and the shift over `MOMENT_SHIFT_MS`; the frame's span; `holds(track, t)`.

**Stop and ask.** None.

**Acceptance.**

- [ ] Unit tests: a key word and a long word stand alone; lines hold 1 to 3 words; every line's width is `MOMENT_WIDTH` of the canvas unless capped; a block too tall is scaled and stays in the safe area; the full block is centred; lines move up only while a new line enters; the frame is span + hold + fade. Gate ok.

## Prompt 321e — The draw, the scrim, the captions left out; its golden

**Effort: High.** **Depends on:** P321b, P321d.

**Objective.** A moment is drawn over a dimmed speaker, with no caption under it, in every layout (D-712, D-714, D-715).

**May touch.** `events/kinetic_moment.rs` (the draw), `events/mod.rs` (the track's arms), `staged.rs` (`Place::Kept`), `face_zones.rs` (`in_zone` false), `lib.rs` (added lines in `shown_chunk`, and the arm in `track` building if needed); `tests/{cards,staged_look,catalog_complete}.rs`, `tests/common/look.rs`, a new snapshot `cards__kinetic_moment.snap`; `offcut-render/tests/golden_frames.rs` and the new golden `fixtures/golden/kinetic_moment.png`; plan; V6 CL.

**Read first.** D-712, D-714, D-715 and TE-48's choice; `end_hold.rs` and `end_card::dim`; `lib.rs` at `shown_chunk` and `frame_at`; `staged.rs` at `staged_frame`; `cards.rs` (`What`, the rows); `golden_frames.rs` (`look_golden`).

**Do.** The scrim (one `FillRect`, alpha by the fade), the words said so far with their entrance and TE-48's blur, the fade-out; the arms; the captions not drawn inside the frame; a scene whose moment is out of its windows draws no moment and its captions.

**Stop and ask.** The captions cannot be left out without editing a frozen entry → the fallback of D-716 **(U)**; an existing snapshot or golden would change → **(S)**.

**Acceptance.**

**As run (P321e):** with the draw come the row, `MOMENT_ZONE`, the paragraph, the four `@v4` snapshots, `LOOK_KINDS`, the fake's plan's item, `look_fixture`, `plan_look_route.rs` and P321c's `validate_look.rs` acceptance lines (D-662). The fake's plan's moment is a clause's start, "Then I checked my": no whole sentence is free on both transcripts (plan section 16, "As built (P321e)").

- [ ] `cards.rs`: the moment's rows (drawn; its words at their starts; no caption chunk inside its frame and the chunk again after it; **no `PushLayer` with `clip: None`**); `staged_look.rs`: its row in a Split frame covers the canvas; the snapshot and the golden new and named; every other snapshot and the goldens unchanged (`INSTA_UPDATE=no`); `offcut-scene` by test file, `golden_frames`. Gate ok.

## Prompt 321f — The browser, the speed, real plans; push 4b. **Milestone MK2**

**Effort: High.** **Depends on:** P321e.

**Objective.** The moment works in the product's own build, costs no speed that G-4 and G-5 refuse, and real plans are counted (D-716).

**May touch.** New `web/tests-e2e/look-moment.spec.ts` (TS §5 row); `experiments.md` (TE-49 and the speed lines); plan (MK2's ticks, "As measured"); V6 CL. Kit files as needed.

**Read first.** D-709, D-716; `look-furniture.spec.ts` and `look-cards.spec.ts` (the drivers); `$KIT/harness/te45*.sh`; P311's real-call method in its entry (the local API, the ledger).

**Do, in this order.**

1. Tell the founder the time estimate. Rebuild `dist-look` with `$KIT/harness/build-keyed.sh`.
2. `look-moment.spec.ts`: on the fake's plan, at the moment's middle the frame's list holds the scrim and its words and no caption; before and after it the captions are back. Run it with `look-identity.spec.ts` (flag off unchanged) on D1.
3. G-4 and G-5 with a moment in the heaviest short, alternated with flag off (one smoke run first). Failing after two measured changes → D-716's fallback.
4. TE-49: the ledger read; at most 12 real `/plan` calls (then at most 6 after one change of the paragraph); the ledger read again; the table into `experiments.md`.
5. MK2's five lines into the entry; `cargo deny check`; gitleaks on the batch's commits; **one push** of `v6.6b-build` (push 4b).

**Stop and ask.** None beyond the runner's always-(S) list; DeepSeek never stops the build ("real call owed").

**Acceptance.**

- [ ] The spec and `look-identity.spec.ts` green on the fresh build; G-4 and G-5 lines with their numbers; TE-49's table; MK2's lines; the push done. Gate ok.

**As run (P321f, 2026-12-09).** The spec found the moment over a fading card in the program (the cuts shorten the pause after the fake's step tracker): the moment's rule is asked again in program time where the scene's map is known (plan "As run and measured (P321f)"; two lines of `scene_api.rs` outside the list, justified in Entry 275). The spec and the speed run read the fake's plan without its step tracker; the spec's fourth case proves the moment left out with it. TE-49 used its one change of the paragraph (18 calls).

---

# Batch B5 — Shapes, the whole product, safety (phases 9 and 10)

**Before P322:** read push 4's CI.

## Prompt 322 — The renderer: a masked video

**Effort: High.** **Depends on:** M8; `$KIT/render.md`.

**Objective.** The second path draws a video inside a shape over a fill; every unmasked list draws as before.

**Read first.** Plan D-683, DC-33; `layered.rs` and `composite.rs`' `draw_layered` as P302 left them; `video_pass.rs` (the layered variant), `vello_backend.rs` (how a scene is drawn to a texture), `shaders/video.wgsl`.

**Do.**

1. `layered.rs`: a fourth shape: `Backdrop`, then one `Video { Main, mask: Some(path) }`, then the overlay.
2. `mask.rs`: a one-channel texture as large as the target, drawn by Vello from the mask path **only when the path differs from the last one drawn** (compared by value); the layered video draw samples it and multiplies its alpha. `Renderer::has_mask()` is false where the texture or the pipeline cannot be made, and the scene is told (the session's capability answer, beside the blur's).
3. `tests/mask.rs`: a list with `mask: None` takes the path it took before; a circle mask leaves the corners equal to the fill and the centre equal to the video; the mask texture is drawn once over ten frames of one path (a counter in the test build); one golden. Measure the draw stage with a mask on D1.

**Stop and ask.** A second per-frame pass is needed, or the draw stage gains more than 1 ms a frame after two changes: **(S)**, with D-683's fallback (the matte) as the recommended option and its cost (P323 is built on the old path with a plain background; `mask.rs` is not shipped).

**Acceptance.**

- [ ] `cargo test -p offcut-render --test mask --test layered --test stage --test frost --test golden_frames`: green; every earlier golden unchanged.

---

## Prompt 323 — `ShapeFrame`

**Effort: High.** **Depends on:** P322 (or its fallback, decided).

**Objective.** For a stretch, the speaker is framed in a circle or a rounded square over a soft background.

**Read first.** Plan D-684; `video.rs` (`stage_at`, how a stage replaces the single video), `frame_layout.rs` (`Stage`), `staged.rs` (`staged_frame`).

**Do.** The whole kind (SAB point 5): the `shape_frame` row (3 to 60 words inside one shot; `shape` `circle` or `rounded`; model only; 1 a clip; zone `video`, so it never overlaps a `PunchIn`); `events/shape_frame.rs`: over its span on a Single shot with `has_mask()`, the frame's list is `Backdrop { blur }`, the main video with its `dst` a square of 86% of the canvas width centred at 40% of the height and `mask` the shape's path, entering by 200 ms from the full frame and leaving the same way, then the overlay as any frame; on a staged shot, or without a mask, `layout` answers `None` (not drawn, not counted). With D-683's fallback: the old path's video with the matte path over it. Captions, items and the watermark are drawn as on any frame. Tests: `cards.rs` rows (the video's `dst` and the mask lie inside the canvas; the list is one of the renderer's known shapes at every instant of the entrance); `staged_look.rs` (not drawn on a Fit or Split); validator cases; the `catalog_complete.rs` row; a snapshot; a golden; the fake's plan gains one.

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The kind's three test commands and `cargo test -p offcut-render --test mask`: green.

---

## Prompt 324 — `Transition`. **Milestone M9**

**Effort: Medium.** **Depends on:** P323.

**Objective.** A shape sweeps across at a change of topic.

**Read first.** Plan D-684; `events/keyword_pop.rs` (a point-anchored kind); `display_list.rs` (`FillPath`, `PathEl`).

**Do.** The whole kind: the `transition` row (a point; `kind` `circle_wipe` or `diagonal_wipe`; model only; 3 a clip; 8 s; it claims no zone and does not count for V-9, but never within 2.5 s of a card's start); `events/transition.rs`: an accent `FillPath` that grows from the centre (circle) or from the top-left edge (diagonal) to cover the canvas over `WIPE_IN_MS` (180), holds `WIPE_HOLD_MS` (40) centred on the word's start, and leaves the other way over `WIPE_OUT_MS` (180); drawn over everything but the watermark; never before `hook_until`. Tests: `cards.rs` rows (the canvas is covered at the word's start; nothing is drawn 220 ms after; the list takes the old path); validator cases; the `catalog_complete.rs` row; a snapshot at three instants; a golden; the fake's plan gains one. Then run **M9**'s list.

**Stop and ask.** A line of M9 is red: **(S)**.

**Acceptance.**

- [ ] The kind's three test commands: green; M9's four lines green.

---

## Prompt 324a — A short made from a long video starts as a clip does (added 2026-12-09)

**The founder's addition ("Fix in B5", 2026-12-09; found in P313).** It runs after M9 and before P325. **Effort: Low.** **Depends on:** P313, P324.

**Objective.** With `finished_look`, a new short made from a long video starts with the remembered Enhance settings and the look, as a new clip does. With the flag off nothing changes.

**Read first.** `run-pipeline.ts`' step 1a (`startEnhance`, `startLook`); `prepare-short.ts` (`fromParts`, its three entries); `load-prepared.ts` (an opened short); `look-identity.spec.ts`' case 2; plan D-673, D-674, 15.3.

**Do.** A new entry, `web/src/usecases/start-short.ts`: `startShortEdit` sets the short's Enhance settings and look exactly as step 1a sets a clip's, each only where the short's edit has none. `prepare-short.ts` calls it at the top of `fromParts`, inside `if (FEATURES.finished_look)`. Nothing else of the long path changes: an opened short is drawn from its stored edit. `look-identity.spec.ts`' case 2: on `dist-look` the new short's edit is V6.5.1's with exactly the two members it starts with; every other assertion stays. Vitest: the flag off (the empty edit, no memory read), the flag on (recommended, remembered, V5's, a short's own kept, `motion` off, the catalog-2 hook), a short's whole run and a Retry.

**Stop and ask.** An old entry would be edited, or a frozen test of the base would change beyond F-3: **(S)**.

**Acceptance.**

- [ ] The new Vitest file and `prepare-short.test.ts`, `prepare-shorts.test.ts` (unchanged): green; `tsc` (page and `tests-e2e`), the linter: clean.
- [ ] With the flag off a short's run reads no memory and steps 11 to 14 are given the empty edit.
- [ ] `look-identity.spec.ts` is run on the look build in P326, as the plan has it.

---

## Prompt 325 — The real product: three arms (TE-46); real plans; `look-shapes.spec.ts`

**Effort: High.** **Depends on:** M9.

**Objective.** The product with everything on is as fast as V6.5.1 where it must be, and real long videos make good shorts with the new look.

**Read first.** Plan §7, §16 (TE-44, TE-46); `$KIT/base.md`; the harness' two drivers.

**Do.**

1. `web/tests-e2e/look-shapes.spec.ts` on `dist-look` (rebuilt once): a shape frame and a wipe show in the preview at their times; one export with both passes the verifier's 11 checks; **one long video through `/app/long` with the fake API ends with shorts whose plans are catalog 4 and whose posters draw.**
2. **TE-46:** §7's six lines, three arms (V6.5.1's build from `$KIT`, `dist-vision`, `dist-look`), three sources, three runs each, alternated, the network replayed. One table.
3. **Real plans (TE-44 again):** three corpus sources through the real product on `dist-look` with the real provider (stored transcripts; the ledger before and after; the fake when the cap or the credit ends): per short, kinds asked, kept, dropped; then a read of 12 finished shorts with the `video-review` skill's measures (text over faces, safe zones, caption timing): the fix list.
4. Fix what is inside the plan (a limit, a prompt sentence, a size, a placement), each with its test and one line; anything outside it goes to the report.

**Stop and ask.** A line of §7 fails after two measured changes: **(S)**. A fix needs a protected proof to change: **(S)**.

**Acceptance.**

- [ ] `look-shapes.spec.ts` green on D1; TE-46's table passes; the fix list is empty or each open item is named.

---

## Prompt 326 — The safety audit

**Effort: High.** **Depends on:** P325.

**Objective.** Plan §15, line by line, as a table of proofs.

**Read first.** Plan §15 (whole); the gate's lists; `look-identity.spec.ts`.

**Do.**

1. **15.1:** the gate's frozen and golden checks (`gate: ok`); `look-identity.spec.ts` run again on today's `dist-look` and `dist-vision`.
2. **15.2:** `git diff $BASE` for each function the SAB names as never edited: its body is unchanged (a script in `$KIT` prints each function's diff; all empty but added arms).
3. **15.3:** `stored_compat` green; the stored records open on `dist-look`.
4. **15.4:** P294's byte-for-byte case green.
5. **15.5: the property test** (`offcut-scene/tests/look_lists.rs`): 200 seeded catalog-4 plans over the labeled clips (every kind, random anchors within the rules, `Look` and style random), each validated and built; **at 20 sampled times a scene, `offcut_render::path_of` accepts the list.** It is written here and kept.
6. **15.6:** records written by `dist-look` (a catalog-4 plan, a new style, `Look` set) open on `dist-vision`: the short draws, without the new kinds, with its style. Then the same records on V6.5.1's build from `$KIT`: record exactly what happens.
7. The table in V6 CL: one row per line of §15, its proof, its result.

**Stop and ask.** Any row is red: **(S)**. V6.5.1's build fails worse than "opens with the rules plan": not a stop; it is the first line of the report and of the Close's notes (plan §15.6).

**Acceptance.**

- [ ] The table is in the entry, every row green; `look_lists.rs` green.

**F-10 (the founder, 2026-12-09):** no video is rendered here. Steps 1's run of `look-identity.spec.ts` and step 6 are omitted (rows marked so); the spec runs once in P328's look suite.

---

## Prompt 327 — The CP 3 page

**Effort: Medium.** **Depends on:** P326 green.

**Objective.** One page from which the founder decides the merge.

**Read first.** Plan §18.2 (CP 3); the runner's checkpoint rules; CP 1's and CP 2's answers.

**Do.** `C:/Users/Mayan/v6.6b-review/final/index.html`: facts first (TE-46's table; §15's table in plain words; what CP 1 and CP 2 changed); 8 finished shorts exported by `dist-look` from the real product (three sources: a talking head, a two-camera podcast, a screen recording), with everything on; at most 10 questions: the reveal at 300, 400 and 500 ms (blind); the end card (yes or no at its timestamp); the shape frame; the wipe; two "would you post this?"; "merge?". Recommended answers beside each; the key in `$KIT/cp3-key.json`. The entry ends "CP 3 answer pending".

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] The page opens and plays; nothing on it comes from a build that is not the product's.

**F-10 (the founder, 2026-12-09):** the page's finished shorts are the ones P325's real-plan run exported; only what a question needs beyond them is exported here.

---

## Prompt 328 — Copy-back, the broad runs, `cargo deny`, the PR; push 5. **Milestone M10**

**Effort: High.** **Depends on:** P327.

**Objective.** The specs say what was built; everything is green once; the PR is ready for the founder.

**Read first.** Plan §20, §19, §14 ("Run once"); the build plan's M10.

**Do.**

1. **Copy-back (plan §20):** TS, PS and BP, section by section, as built; every "As read" note folded in; the Setup notes under TS §47 and BP §8A.6 replaced by the text. `docs/v6.6b/experiments.md` holds every result.
2. **The broad runs, once each, detached, logs in `$KIT/logs/`:** `cargo test --workspace` (with `.env`), full Vitest, `pnpm e2e`; the four keyed builds; `e2e:media`, `e2e:media:flags`, `e2e:media:vision`, `e2e:media:look`. Counts against Entry 223's.
3. `cargo deny check`; the gate; run **M10**'s list.
4. Push 5. The PR's body gets the build plan's §1 table with its ticks and the exit checklist; it stays a draft until the founder's CP 3 answer. The batch report: what the founder does next (CP 3, mark ready, merge), and the Close's steps.

**Stop and ask.** A run is red and the cause is not this release's last prompts: check it at the base first; a failure that is at the base too is recorded, never hidden; a failure of this release is fixed here. A count below Entry 223's: **(S)**.

**Acceptance.**

- [ ] Every run green; M10's four lines green; push 5 done; plan §19's list ticked but its last line.

**F-10 (the founder, 2026-12-09):** step 2's browser runs are the look suite whole and, of the three older suites, the specs of the plan's §14 note; counts against Entry 223's for the runs kept.

---

# Close — CP 3's answer, the merge, the variable, the live checks, the tag

**The founder types `Run Close`** after answering CP 3.

1. Record CP 3's answers in plan §18.2 and V6 CL. A change it names is `P327a…`, with its tests and the gate; then one more push and its CI, read before the next step. `cargo deny check` before asking for the merge.
2. **The founder** marks the PR ready and merges. Read the `main` run (changes, ci, e2e-media, deploy-api, deploy-web) to green; one re-run for known issue 11.
3. **Only then** `finished_look` joins the GitHub variable `OFFCUT_FEATURES_ON` (the founder's; the agent's only at the founder's word for that one change); `deploy-web` is re-run and read.
4. **Live checks:** `/api/v1/healthz` names the merge commit; the live bundle's two flags objects are both listed and the built one has `finished_look:!0`; `check-headers.mjs`; on the live site, signed in: a clip gets a catalog-4 plan (the review list shows a new kind), a new style is offered and switches, the progress bar's switch works, one export downloads and passes `verify_mp4.py`; a tab opened before the deploy still gets its plan (catalog 2).
5. **If anything is wrong live:** the flag off first (remove the name from the variable, re-run `deploy-web`), then diagnose. Never an older build (plan §15.6).
6. The tag `v6.6b` on the merge commit at the founder's word; the closing entry on `v6.6b-build` (it reaches `main` with the next merge); memory updated.
