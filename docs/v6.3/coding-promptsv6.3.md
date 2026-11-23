# Offcut V6.3 "Cuts and the Assembly" — coding-promptsv6.3.md (Prompts 213–240)

Source document: `docs/v6.3/v6.3implementation.md` (written **§n**; decisions **D-n**, D-509 to D-552; founder questions **F-n**; checkpoints **CP n**). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (from Entry 84). **Tooscut** is `../old_project_study_editor/`, read under TS §53.4. Written 2026-11-18 after reading the code at `c61c79d`; revised the same day after the plan audit (`docs/v6.3/audit-resolution.md`).

**How to use (the founder's decision of 2026-11-18; D-520).** Paste the SAB, then one prompt, **into a fresh session each time** (`/clear`). Run **Setup, then 213 to 240, in order, one at a time.** A prompt starts only after the one before has its commit and every acceptance box ticked. A prompt whose scope proves too large stops at a clean point, commits what is proven, and the rest becomes `P<nn>b`. A checkpoint waits for the founder. **F-8 to F-11 were answered on 2026-11-18 (F-8 A, F-9 yes, F-10 A, F-11 yes)**: each prompt follows that branch. **Model: Opus on every prompt**; the **Effort** line is the reasoning effort.

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change (§2.7), the tests to run before and after, the Tooscut ideas to read and what each could teach here, and the one thing most likely to break. Run the tests of the area **before** changing anything and note their result.

---

# Standard Agent Block (SAB) — prepend to every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1
BASE=c61c79d
TOOSCUT=../old_project_study_editor
git branch --show-current     # v6.3-build, always (Setup creates it)
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad directory.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read only the cited § and D-numbers (Grep them); never read `technicalspec.md`, `buildplan.md`, `product.md` or the plan whole.**
2. **Read Tooscut as the prompt's Tooscut line says: those files, those functions, nothing else.** For each idea: adopted (how ours differs) or not adopted (why). **TS §53.4 binds: learn the idea, write Offcut's version in Offcut's types with Offcut's tests; no copying or line-by-line translation of code, structs, constants or tests; no path to the folder in any source file.** `docs/v6.3/tooscut-study.md` (from P214) holds what earlier prompts read.
3. Search before creating (`git grep -n "<name>"`). The plan's §6 lists every new name and its owner file.
4. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
5. **Precedence.** A decision D-509 to D-552 binds, also where it refines TS or PS (the plan's §21 lists each refinement; TS §44 carries the note). Otherwise TS wins over the plan and PS over both. Disagreement these do not settle, or a missing signature: **stop and list it for the founder.** D-518 (rules cuts) is a declared product change (DC-21) already written into TS and PS: it is not a stop.
6. **TS §41 binds.** A protected proof changing beyond DC-5, DC-6, DC-20, DC-21 and DC-22; **any existing test changing** (D-544 means none should; `flags-identity.spec.ts` changes only in P235 and P238, as F-10 decided); a new runtime, dependency or paid service; any change to what the product promises beyond DC-21: **stop and ask with a recommendation.**

**During implementation**

1. Only this prompt's scope. A new file under `crates/`, `server/`, `web/`, `scripts/`, `fixtures/`, `verify/` or `.github/` needs its TS §5 row in the same commit (`git grep` TS §5 first).
2. **Frozen (§2.7):** every existing golden and snapshot; `program_identity.rs`, `timemap_identity.rs`, `duration_preserved.rs`, `validate_rules_plans.rs`, `plan_from_rules.rs`, `tests/validate.rs`, `validate.rs`' inline tests, `timeline-preserved.spec.ts`; `flags-identity.spec.ts` except in P235 and P238 (F-10, DC-22).
3. **Flags default off.** `cuts` is off by default; only `build:e2e:flags` turns it on (from P235).
4. **Reopened contracts and declared changes are exactly §2.7's.** Write **REOPENED CONTRACT** or **DECLARED CHANGE** in the entry for each.
5. No source file over 700 lines above its test module (D-533). Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test. No new dependency.
6. User-facing text only in `copy/` (`copy/cuts.ts`; the plan's in `copy/plan.ts`). A temporary file is `zz-…`/`zz_…` and is deleted before the gate.
7. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.deploy`, a token or a link; never `cat` either file; never source `.env.deploy`; never query the production database.
8. **DeepSeek** only in P220 (five calls) and P239 (about five), only on `a01`, `w01`-`w14` and the reference clip's transcript (never `a02`), each call listed in the entry.
9. Never stage `testclips/**`, `testclips_private/**`, `fixtures/.gen*/**`, `corpus/**`, `web/test-results/**`, `web/dist*/**`, `.env*`. Long runs detached, read from a log tail; no foreground command over 10 minutes. **Trim test output** to result lines. Append to the changelog with the Edit tool.
10. **The two-build suite** (`flags-identity.spec.ts` and every `FLAG_SUITES` spec that compares builds) runs as `pnpm build:e2e && pnpm build:e2e:flags`, then `pnpm e2e:media:flags --grep "<spec>"`; never on one build.
11. **Branch.** Commit on `v6.3-build` only; push only where the prompt says; never push to `main`, force-push, delete a branch or tag, or change Render, Vercel or DeepSeek settings.

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then every test of the touched crates and folders; then `bash scripts/v63-gate.sh` (prints `gate: ok`). Counts never fall below the previous entry's. Add an entry of **about 30 lines** to V6 CL in the same commit: what changed, differences from the plan, REOPENED CONTRACT and DECLARED CHANGE lines, **a Tooscut paragraph**, every real DeepSeek call, every new snapshot by name, counts (Rust, Vitest, `pnpm e2e`, media cases run), what is open, "Found, not fixed". Tick the prompt's row in the plan's §5. Commit with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Reply with files changed, commands and results, deviations, and what the founder must do next.

---

# Who does what

| When | Founder | Agent |
|---|---|---|
| Answered 2026-11-18 | F-8 **A**, F-9 **yes**, F-10 **A**, F-11 **yes** | Follows the A/yes branch of every prompt; the B/no branches do not apply |
| P222 | **CP 1:** listen at every cut; the constants | WAVs, annotated transcripts |
| P233 | **CP 2a:** the stitched short | MP4, join times, timings |
| P236 | **CP 2b:** cut clips; a restore | MP4s, cut list, D-516 time |
| P237 | **CP 3:** the cuts list and copy | Captures |
| P239 | **CP 4:** the real product | Real runs, captures, readings |
| P240 | Ready; merge; tag; later `cuts` on in production | Runs, push 5, live checks, closing entry |
| Any push | One re-run if known issue 11 strikes (D-522) | Reads the CI; adds the retry at once if it struck |

---

# Prompts

## Setup prompt — The branch, the documents, the gate, the floor

**Effort: Medium.** **Depends on:** nothing.

**Objective.** `v6.3-build` holds the V6.3 documents and the 2026-11-18 spec edits; the gate is one script; the floor is read; a draft PR lets CI run.

**Read first.** §1A, §2.1, §2.2, §18.1, §21.1; V6 CL Entry 82. **Tooscut:** `render-engine/docs/DESIGN.md` "Clip System", "Cross Transitions", "Export Pipeline" only (three lines in the entry: Tooscut's clip model and why ours differs: a short is one virtual clip, not clips on tracks).

**Do.**

1. Check `origin/main` is `c61c79d`; the working tree holds only `docs/v6.3/` and the spec edits of §21.1 (`docs/technicalspec.md`, `docs/product.md`, `docs/buildplan.md`). `git switch -c v6.3-build origin/main`, carrying them.
2. Check `v6.3plan.md`'s superseded banner is there.
3. `scripts/v63-gate.sh` from `v62-gate.sh` (D-527) with its TS §5 row; run it: `gate: ok`.
4. The floor: `cargo test --workspace` (trimmed), the Vitest count, the `pnpm e2e` count.
5. V6 CL Entry 84: V6.3 opened; the speed plan superseded (D-520); the audit and its resolution (`audit-resolution.md`); F-1 to F-11 as they stand; **DC-21 recorded (the product change of D-518) with the passages rewritten**; D-521, D-522, D-529; the floor.
6. Commit `V6.3 setup: the V6.3 documents, the gate, the floor`; push `origin v6.3-build`; `gh pr create --draft --base main --title "V6.3: Cuts and the Assembly"` with §5's table as the body.

**Acceptance.**

- [ ] `git show --stat HEAD` lists docs and `scripts/v63-gate.sh` only.
- [ ] `gate: ok`; counts recorded.
- [ ] Draft PR open; its body ends with the attribution line.

---

## Prompt 213 — "Planning the edit" shown (known issue 8)

**Effort: Medium.** **Depends on:** Setup.

**Objective.** While a plan request is out, the processing card shows "Planning the edit"; without one, the card is exactly V6.2's.

**Read first.** §12.1, D-521; V6 CL known issue 8 (Grep); `web/src/ui/components/ProcessingCard.tsx` and its test; `web/src/usecases/run-pipeline.ts` steps 11b and 12b (`startPlan`, `choosePlan`); `web/src/state/clip-store.ts` (`feed`, `pushFeed`); `web/src/copy/plan.ts`. **Tooscut:** `workers/frame-renderer.worker.ts`, `RenderProfileData`, `getAndResetProfile` only (expected: not adopted; our feed already carries stages).

**Do.**

1. Feed lines `planning_edit` (when `startPlan` sends) and `planned_edit` (when it resolves: answer, fallback, cancel, error). No new `PipelineStage`.
2. `ProcessingCard`: `plan` between `captions` and `visuals`, rendered only when the feed holds `planning_edit`; label `planCopy.processing`; remove its "not shown yet" comment.
3. Tests: `stepStates` table (every existing input gives its existing four results; running; done; fallback done); `run-pipeline.test.ts` (both lines in order on answer, fallback, cancel).
4. V6 CL: known issue 8 closed (the founder sees it on the real API at CP 4).

**Acceptance.**

- [ ] `pnpm --filter web exec vitest run src/ui/components src/usecases` green; counts up.
- [ ] Commit `V6.3 P213: Planning the edit shown`.

---

## Prompt 214 — Read before building; the derived fixtures

**Effort: High.** **Depends on:** Setup; **F-9's answer**.

**Objective.** Every "P214 confirms" of the plan is read from the real code, fixtures and Tooscut (D-526); F-9's fixtures exist. No product source changes.

**Read first.** §6 to §12, §16; TS §44 (Grep `## 44.`), §40.1, §40.4's V-7 row, §40.6, §53.4. **Tooscut:** every file and function of §5's Tooscut column, once, into `docs/v6.3/tooscut-study.md`: per file, in our words, the problem, the idea, the edge cases its tests cover, the V6.3 prompt that uses it, adopt or not. **No code.**

**Do.**

1. Repo reads, each answered as "As read (P214)" in the plan where it changes a line:
   - every name of §6 is free (`git grep`), including `AssemblyPos`, `OpfsPath`, `CutKey`, `ValidCut`, `validate_clip`, `from_rules_cuts`, `from_segments`, `short_clip_info`;
   - `EditState` and `ChangeSummary` have no `deny_unknown_fields` (§15's rollback);
   - the labelled set's JSON: is there a clip duration (§7.3 assumes the last word's end + 1,000 ms)?
   - `offcut-mp4`: `boxes::descend` and `read_stsd` can return the raw `stsd` box's offset and length; `tables::read_ctts`, `read_elst` give what §11.3 rebuilds from; `MuxSink` can take writes at any offset;
   - `ok_bframes.mp4` has `ctts` and an edit list (`probe` or a `zz_` test); `rej_hevc.mov` has AAC; their GOPs;
   - `source_api.rs`' `JsByteReader` can be built over an OPFS file's `Blob`;
   - `restore-session.ts` and `start-export.ts`' `keyOf` read exactly what §12.6 says;
   - `run-pipeline.ts`: the step boundaries P232 moves.
2. **F-9 (if yes):** `gen_fixtures.sh` derives `speech/speech_60s_markers.mp4` and `speech/speech_20s_long_pause_4k.mp4` (§16.2); manifest rows; generate and probe both. If no: record it; P227, P238, P239 use their fallbacks.
3. `docs/v6.3/experiments.md` with §16.1's rows (empty).
4. Contradictions with the plan: listed for the founder with a recommendation.

**Stop and ask** if: `stsd` cannot be located as raw bytes; `EditState` or `ChangeSummary` has `deny_unknown_fields`; `JsByteReader` cannot read an OPFS file.

**Acceptance.**

- [ ] Every "P214 confirms" answered; `tooscut-study.md` covers §5's Tooscut column and holds no code (`git grep -nE "fn |function |=>" docs/v6.3/tooscut-study.md` empty).
- [ ] Only docs, `fixtures/gen_fixtures.sh` and `fixtures/manifest.json` changed; no `zz` file.
- [ ] Commit `V6.3 P214: read before building`.

---

## Prompt 215 — `SourceMs`, `Assembly`, `AssemblyPos`, `OpfsPath`

**Effort: High.** **Depends on:** P214.

**Objective.** A short is a validated list of source parts in play order, with its source's duration; the identity case is provably V5.

**Read first.** §2.4 (D-532, D-536, D-537, D-538), §6; TS §44.1, §44.2; `offcut-types/src/{units,timemap,limits,lib}.rs`. **Tooscut:** `render-engine/src/clip-operations.ts`: `splitClip`, `trimClipLeft`, `trimClipRight`, `findOverlappingClips`, `canPlaceClip`, `isClipsSorted`; `tests/clip-operations.test.ts`: those functions' cases ("does not consider touching clips as overlapping"); `DESIGN.md` "Clip Structure", "Sorted Clips Invariant", "No Overlapping Clips on Same Track". Expected: the touching-is-not-overlapping edge adopted; sorted order not adopted (our parts may be out of order).

**Do.**

1. `SourceMs` in `units.rs` (same derives and serde as `TimeMs`; no `From`; a compile-fail case where the crate keeps them).
2. `assembly.rs` [ONLY]: `SourceSpan`, `Part`, `PartRole`, `Assembly` (D-536: `source_duration` and `parts`, serialized both; `Deserialize` through a shadow and `from_parts`), `AssemblyPos`, `AssemblyError`, `OpfsPath` (D-538). Limits in `limits.rs`.
3. `tests/assembly.rs`: every refusal, `OutsideSource` also **on read**; touching parts allowed; out-of-order parts; round trip; `to_recording(to_source(t).at) == Some(t)` over a sweep of a three-part out-of-order assembly; **INV-26: `whole(d)` equals the identity for every t in 0..=d by 1 ms**; `joins()` ascending; `OpfsPath` accepts `clips/abc/parts/0.mp4` and refuses `/x`, `a//b`, `../x`, `a/./b`, `a b`.
4. `pnpm gen:types`; `check-gen-clean.sh`.

**Acceptance.**

- [ ] `cargo test -p offcut-types` green; nothing existing changed.
- [ ] Commit `V6.3 P215: SourceMs and the Assembly`.

---

## Prompt 216 — `SourceMedia`, `PartFile`, the grouping, `short_clip_info`

**Effort: High.** **Depends on:** P215.

**Objective.** A source time maps to a file and a time inside it; parts sharing media share a file; a short has a `ClipInfo`.

**Read first.** §6, §11.3 (grouping), D-539; TS §44.8, §10.8; `offcut-mp4/src/route.rs` (`source_info`, `route_probe`). **Tooscut:** `workers/audio-render.worker.ts` `getNeededSourceRegions`; `video-frame-loader.ts` `VideoFrameLoaderManager` (`getExistingLoader`, `disposeLoader`). Expected: per-source region merging adopted for the grouping; the loader cache not adopted here.

**Do.**

1. `PartFile`, `SourceMedia` (`whole`, `from_files` with its checks, `file_at`), `plan_part_files`, `PART_COPY_HANDLE`.
2. `route.rs`: `source_info` made `pub` (DECLARED CHANGE, additive); `short_clip_info` per D-539.
3. `tests/source_media.rs`: `whole` is the identity; `file_at` at every boundary; the grouping (overlap shares, far apart doesn't, clamping at 0 and at the end, touching merges); `from_files` refuses a file that misses a part's handled range. `short_clip_info` tests in `offcut-mp4` (duration from the assembly, the rest from the source).
4. `pnpm gen:types`.

**Acceptance.**

- [ ] `cargo test -p offcut-types -p offcut-mp4` green; existing route tests unchanged.
- [ ] Commit `V6.3 P216: SourceMedia, part files, short_clip_info`.

---

## Prompt 217 — `CutKey`, the `EditState` fields, the `ChangeSummary` fields

**Effort: High.** **Depends on:** P214.

**Objective.** A cut has a stable name; an edit can restore cuts and switch fillers on; a summary can report cuts; **a V5 edit and summary serialize, hash and read exactly as today.**

**Read first.** D-540, D-541, D-542; TS §10.6; `offcut-types/src/{plan,edit,summary}.rs` (`EditState.enhance` as the pattern: D-485); **`crates/offcut-wasm-render/src/scene_api.rs` (`SceneInputValue` and `scene_of`, which builds an `EditState` field by field around line 315)**; every other place that builds an `EditState` or `ChangeSummary` with a struct literal (`git grep -n "EditState {\|ChangeSummary {" crates`); `web/src/persistence/render-cache-repo.ts` (`canonicalJson`). **Tooscut:** `clip-operations.ts` `linkClips`, `unlinkClip`; `DESIGN.md` "Linked Clips" (how an edit names the thing it changes). Expected: naming by id not adopted; we name a cut by what it removes (D-540), so it survives a re-plan.

**Do.**

1. `CutKey` in `plan.rs` with `of`, string serde checked on read, `Ord` as strings; `tests/cut_key.rs` (every kind; `KeepGap` none; bad strings refused; sort order).
2. `EditState.cut_restores`, `filler_cuts` per D-541 (`default`, `skip_serializing_if`, `ts(optional)`); `Default` unchanged in output. **Thread both through `scene_api.rs`:** `SceneInputValue.edit` gains them with `serde(default)` and `scene_of` copies them into the `EditState` it builds; every other struct literal found by the grep gains them (empty, `false`), so the workspace compiles and every existing test is unchanged.
3. `ChangeSummary.pauses_shortened`, `time_removed` per D-542.
4. Inline tests: a default `EditState`'s JSON equals today's literal; a record without the fields reads with them empty; a state with one restore round-trips; a default `ChangeSummary`'s JSON equals today's. `pnpm gen:types`; the generated TS fields are optional.

**Acceptance.**

- [ ] `cargo build --workspace` and `cargo test -p offcut-types -p offcut-scene -p offcut-wasm-render -p offcut-render` green; existing tests unchanged; `check-gen-clean.sh` clean.
- [ ] Commit `V6.3 P217: CutKey and the edit and summary fields`.

---

## Prompt 218 — V-7: `validate_clip` and `ValidCut`

**Effort: High.** **Depends on:** P217.

**Objective.** With the clip's duration, validation keeps cuts that obey V-7 and drops the rest with a named reason, deterministically; `validate` without a duration is unchanged.

**Read first.** §7.1, §7.2, D-543, D-544, D-517; TS §40.4's V-7 row; `offcut-plan/src/{validate,config}.rs`; `offcut-types/src/plan.rs` (`DropReason`). **Tooscut:** `clip-operations.ts` `trimClipLeft`, `trimClipRight`; `tests/clip-operations.test.ts` "prevents negative duration", "prevents zero or negative duration". Expected: minimum keeps adopted; Tooscut clamps, we drop.

**Do.**

1. `validate_cuts.rs` (new module, D-533): V-7's eight steps of §7.2; `ValidCut`; `ValidPlan.cuts` and `cuts()`; `validate_clip`. `validate.rs` changes only to share its core with `validate_clip` and hold the `cuts` field; **`validate`'s behaviour is unchanged** (every cut `NotInThisBuild`).
2. `PlanConfig.min_join_gap` and the keep minimums; `DropReason` gains `CutDuplicate`, `CutKeep`, `CutAtKeepGap`, `CutOverItem` at the end (DECLARED CHANGE); `pnpm gen:types`.
3. `tests/validate_cuts.rs`: one case per step and reason; the order case; a `Words` cut never dropping a `Gap`; Lead and Trail exempt from density and not "previous"; `validate` (no duration) still `NotInThisBuild`.
4. **Existing tests that assert cuts are dropped** (`tests/validate.rs` `case_20_not_in_this_build_each_non_item_field` around line 393, `the_non_item_fields_are_dropped_and_the_items_kept` around line 578, and `validate.rs`' inline test around line 735): they call `validate`, so **they pass unchanged**. The entry names all three and says so.

**Acceptance.**

- [ ] `cargo test -p offcut-plan -p offcut-types` green; no existing test file changed (`git diff --stat` shows none under `tests/` but new files).
- [ ] `validate.rs` stays under 700 non-test lines.
- [ ] Commit `V6.3 P218: V-7 and validate_clip`.

---

## Prompt 219 — Rules cuts; the backfill (F-11)

**Effort: High.** **Depends on:** P218; **F-11's answer**.

**Objective.** The rules plan proposes conservative cuts that validation never drops (D-518, DC-21); per F-11, a model plan gains the rules' cuts it left alone.

**Read first.** §7.3, §7.4, D-518, D-535; `offcut-plan/src/from_rules.rs`; `tests/plan_from_rules.rs`, `tests/validate_rules_plans.rs` (frozen: read, never edit). **Tooscut:** `audio-engine/src/effects/noise_gate.rs`: `NoiseGateParams`, `process`, `time_constant`, its two tests. Expected: the hold idea adopted as the 1.2 s minimum read from word times; level gating not adopted.

**Do.**

1. `from_rules_cuts(events, t, duration)`: `from_rules` plus §7.3's cuts, with V-7 steps 2, 5, 6 applied by the producer. `from_rules` unchanged.
2. If F-11 is yes: `backfill_rules_cuts(model: EditPlan, rules: &EditPlan) -> EditPlan` per §7.4: it **returns the model plan with the rules cuts merged into its `cuts`**, to be applied **before the plan is stored** (P235 wires it into `choose-plan.ts` and `regenerate-plan.ts` ahead of `plansRepo.put`), so restores, reloads and the cache key all see the merged cuts. Its WASM entry comes in P229. If no: not built; the entry says so.
3. `tests/rules_cuts.rs`: over the 31 labelled transcripts `validate_clip` drops nothing; the pause fixture's 5 s pause becomes 400 ms; no `Words`; a transcript with gaps every 1.3 s keeps only those 1.5 s apart; a clip near the share limit stays under it. F-11's tests if built (a `KeepGap` vetoes; the model's own cut wins at the same key; the merged plan, serialized and read back, validates with `validate_clip` to the same cuts, so a stored plan reproduces them; density and share over the union, model cuts first).
4. `plan_from_rules.rs::no_event_gives_a_valid_empty_plan` and `validate_rules_plans.rs` unchanged and passing (they call `from_rules`): the entry says so.

**Acceptance.**

- [ ] `cargo test -p offcut-plan` green; frozen files unchanged.
- [ ] Commit `V6.3 P219: rules cuts`.

---

## Prompt 220 — Prompt v3, the request field, five real calls

**Effort: High.** **Depends on:** P218; **F-8's answer**.

**Objective.** The model is asked for cuts only by clients that ask (F-8), and five real calls show its cuts parse and validate.

**Read first.** §7.5, D-519, D-530; `offcut-plan/src/{prompt,catalog}.rs`; `*@v2.snap`; `offcut-api-types/src/plan.rs` (`PlanRequest`, `deny_unknown_fields`); the server's plan route (Grep `PlanRequest` in `server/src`); `web/src/usecases/request-plan.ts` (`planRequestOf`); `docs/v6.2/experiments.md` TE-15 (the call script). **Tooscut:** `DESIGN.md` "Unified Transitions" (how a design versions a contract; expected: not adopted, ours is snapshots).

**Do.**

1. Prompt v3's cut paragraph and the schema's `cuts` items; `cargo insta test --review`: `prompt@v3`, `output_schema@v3` new, read in full; `@v1`, `@v2` unchanged (DC-20).
2. Per F-8 (A): `PlanRequest.cuts` (`serde(default, skip_serializing_if)`, `ts(optional)`; `deny_unknown_fields` kept); the server chooses v3 iff `cuts`; **`planRequestOf(transcript, prosody, duration, o = { cuts: false })`** adds `cuts: true` to the body only when `o.cuts`. Every existing caller passes nothing, so nothing sends the field yet; **P235**, which creates the `cuts` flag, passes `{ cuts: FEATURES.cuts }`. This prompt does not touch `features.ts`. Per F-8 (B): v3 always; no field. DECLARED CHANGE `offcut-api-types`.
3. Tests: `server/tests/plan_cuts_request.rs` (no field → v2, false → v2, true → v3, unknown field → 400); `request-plan.test.ts` (no option or `{ cuts: false }`: no `cuts` key, body byte-identical to V6.2's fixture; `{ cuts: true }`: `cuts: true`).
4. Five real Flash calls (thinking off, `cuts: true`) on `a01`, `w01`-`w04`; `validate_clip` each (duration: the clip's for `a01`, §7.3's rule for `w*`); TE-32 table in `experiments.md` and the entry; annotated transcripts in `~/v6.3-review/cp1/model/`.

**Stop and ask** if a plan fails to parse twice or the share drops all cuts on more than one transcript.

**Acceptance.**

- [ ] `cargo test -p offcut-plan -p offcut-api-types -p offcut-api` green (`.env` loaded); Vitest for `request-plan` green.
- [ ] Every call listed; spend under the cap.
- [ ] Commit `V6.3 P220: prompt v3 and the request field`.

---

## Prompt 221 — `TimeMap::from_segments` and `timemap::build`

**Effort: High.** **Depends on:** P218 (P219 for its property test's input).

**Objective.** Validated cuts become a `TimeMap` with joins on the 30 fps grid at the quietest point, never in a word, with no drift; restores and the filler switch are honoured.

**Read first.** §8, D-511 (allowed points: inside no kept word, at least `CUT_XFADE / 2` from one; inside removed words allowed), D-510 (the `TooShort` rule); TS §40.1; `offcut-types/src/timemap.rs` (the deserializer's checks); `offcut-dsp/src/silence.rs`; `offcut-scene/tests/timemap_identity.rs` (frozen). **Tooscut:** `render-engine/tests/frame-rate.test.ts` (all); `src/types.ts` `framesToSeconds`, `secondsToFrames`, `FRAME_RATE_PRESETS`. Expected: round-trip and large-count tests adopted as ideas; rational presets not adopted (we output 30 fps).

**Do.**

1. `TimeMap::from_segments` (the deserializer's checks, shared; DECLARED CHANGE); `tests/timemap_from_segments.rs`.
2. `offcut-plan/src/timemap.rs` [ONLY]: `BuildInput`, `BuiltMap`, `AppliedCut`, `Unplaced`, `build` per §8; its TS §5 row.
3. `tests/timemap_build.rs`: §8's cases, among them **a filler that touches both neighbours with no pause, `fillers` on, is placed** (join inside the filler, at least `CUT_XFADE / 2` from both kept words), and **the restore case as §8 words it** (same applied keys minus the restored one, every join on the grid; spans not compared, as later joins may re-snap by a frame); and the grep test that `from_segments` is called only there.

**Acceptance.**

- [ ] `cargo test -p offcut-types -p offcut-plan -p offcut-scene` green; `timemap_identity.rs` unchanged.
- [ ] Commit `V6.3 P221: timemap::build`.

---

## Prompt 222 — `assemble` splices; checkpoint 1

**Effort: High.** **Depends on:** P221.

**Objective.** A cut clip's program audio is exactly the map's length, with equal-power splices taken from the removed side; the founder hears it before any video work.

**Read first.** §9, D-510; TS §40.6; `offcut-dsp/src/program.rs`; `tests/program_identity.rs` (frozen). **Tooscut:** `audio-engine/src/transition.rs`: `get_cut_point`, `get_transition_range`, `check_clip`, `get_gain` and its four tests; `mixer.rs` `calculate_cross_transition_gain`; `types/src/transition.rs` `CrossTransition`, `CrossTransitionType`. Expected: the centred window adopted; linear gain not adopted (equal power); two overlapping clips not adopted (our extra is removed audio of one recording).

**Do.**

1. `assemble` on a non-identity map per §9; the identity path untouched.
2. `tests/program_splice.rs` with §9's five tests (**independent noise for level, ±1.0 dB**; the in-phase bound +3.1 dB; clicks; the removed side; length).
3. **CP 1:** no crate decodes AAC (the browser does) and none reads WAV, so first **extract each clip's audio with ffmpeg (on `PATH`) into the scratchpad as raw 48 kHz mono f32** (`ffmpeg -v error -i <clip> -ac 1 -ar 48000 -f f32le "$SCRATCH/<name>.f32"`). A `zz_` example (deleted after) reads those files, runs `offcut-dsp`'s chain on them as the pipeline does (to `out48`), and writes uncut and cut `prog48` WAVs of `speech_20s_long_pause.mp4` and of the reference clip (`testclips/speech_scriptA_landscape_720p.mp4`), with rules cuts (`from_rules_cuts`) and, for the reference clip, P220's model cuts, into `~/v6.3-review/cp1/`, with annotated transcripts (`…saved [CUT gap 1.6 s → 0.4 s] the money…`) and a table. Put it to the founder; wait; record; changes become `P222a`.

**Acceptance.**

- [ ] `cargo test -p offcut-dsp` green; `program_identity.rs`, `duration_preserved.rs` unchanged.
- [ ] The founder's CP 1 answer in the entry.
- [ ] Commit `V6.3 P222: assemble splices, CP 1`.

---

## Prompt 223 — The scene on a cut map: DC-5, captions, items, summary

**Effort: High.** **Depends on:** P221, P217.

**Objective.** The scene draws a cut clip correctly and reports what was cut; every existing snapshot and golden unchanged.

**Read first.** §10 (P223), D-542; TS §40.5, DC-5; `offcut-wasm-render/src/{scene_api,session}.rs`; `offcut-scene/src/` (Grep `to_out`, `summary`, `captions`). **Tooscut:** `frame-builder.ts` `isClipVisible`, `findFirstPotentiallyVisible`, `getVisibleClips`. Expected: half-open intervals adopted for "which side of a join a frame shows".

**Do.**

1. `set_scene` per DC-5 (REOPENED CONTRACT); its input's `appliedCuts` (default empty).
2. Captions drop removed words and break pages at joins; items map once; fully removed items not drawn.
3. `summary()` per D-542.
4. `tests/cut_map.rs`; snapshots `cut_map_*`, each read in full.

**Acceptance.**

- [ ] `cargo test -p offcut-scene -p offcut-wasm-render -p offcut-render` green; no existing snapshot or golden changed.
- [ ] Commit `V6.3 P223: the scene on a cut map`.

---

## Prompt 224 — Jump-cut punch-in, `join_points`, `cuts_api.rs`; push 1

**Effort: High.** **Depends on:** P223.

**Objective.** Each join reads as an edit; the render worker can build a map; the Rust core is pushed.

**Read first.** §10 (P224), D-551, D-552; `scene_api.rs`; `offcut-scene/src/` (Grep `PunchIn`, `motion`, `Video`). **Tooscut:** `frame-builder.ts` `getVisibleClipsWithTransitions`; `types/src/transition.rs` `TransitionEffect::calculate`. Expected: scale-by-progress noted; transitions not adopted (V6.8).

**Do.**

1. Jump-cut alternation per D-552 at `TimeMap` joins and `join_points`; `join_points` from `scene_api.rs` (empty for `whole`).
2. `cuts_api.rs` (D-533): `build_time_map` (D-551) and `validate_clip`'s entry; its TS §5 row.
3. Snapshots `join_points_*`; `cuts_api.rs` tests.
4. `cargo test --workspace`. **Push 1** (not waited on; read at P225).

**Acceptance.**

- [ ] Workspace green; no existing snapshot or golden changed; `scene_api.rs` under 700 non-test lines.
- [ ] Commit `V6.3 P224: jump cuts and join points`; push 1 done.

---

## Prompt 225 — `rebase_transcript`

**Effort: High.** **Depends on:** P215.

**Objective.** A short's transcript is the master's words of each part, in play order, on the short's clock, valid in every way.

**Read first.** Push 1's CI (trimmed; D-522). §11.1; TS §44.4; `offcut-text/src/{normalize,sentences,numbers}.rs`; `offcut-types/src/transcript.rs` (its invariant checker). **Tooscut:** `clip-operations.ts` `splitClipWithLinked`, `sortClipsByStartTime`. Expected: "edit both or neither" adopted as words and their numbers moving together; sorting not adopted.

**Do.** `rebase.rs` [ONLY]; `tests/rebase.rs` (out-of-order parts; a number split by a join stays two; every invariant; `whole` equals the master byte for byte).

**Acceptance.**

- [ ] `cargo test -p offcut-text -p offcut-types` green.
- [ ] Commit `V6.3 P225: rebase_transcript`.

---

## Prompt 226 — `concat_parts` with handles

**Effort: High.** **Depends on:** P215.

**Objective.** A short's parts join without clicks at an exact length, the fades taken from each part's handle.

**Read first.** §11.2, D-546, D-510; TS §44.5. **Tooscut:** `source.rs` `update_buffer`, `merge_adjacent_segments`, `find_segment`, `test_windowed_*`; `audio-render.worker.ts` `isRangeCovered`, `addBufferedRange`; `audio-engine.ts` `subtractRanges`. Expected: covered ranges adopted for P233 (D-513); merge tolerance noted.

**Do.** `regions.rs` [ONLY] per D-546; `tests/regions.rs` per §11.2 (noise ±1.0 dB, in-phase +3.1 dB, clicks, single part, zero handle, short handle, length).

**Acceptance.**

- [ ] `cargo test -p offcut-dsp` green; frozen DSP tests unchanged.
- [ ] Commit `V6.3 P226: concat_parts`.

---

## Prompt 227 — `remux_range` for H.264

**Effort: High.** **Depends on:** P216, P214's reads.

**Objective.** A range of an H.264 source, B-frames included, is copied without re-encoding into a small MP4 that our demuxer and probe read as a clip, with the source's orientation and colour.

**Read first.** §11.3, D-512; TS §44.8; `offcut-mp4/src/{demux,mux,mux_boxes,boxes,sample_table,edit_list,colr,probe}.rs` (signatures first). **Tooscut:** `video-frame-loader.ts` `detectRotationMismatch`, `sampleToBitmap`, the `needsRotationFix` comments; `DESIGN.md` "Export Pipeline". Expected: not adopted (no remux in Tooscut; we write `moov` first).

**Do.**

1. `mux_boxes.rs`: `tkhd_with_matrix` (new; `tkhd` untouched, so exports are byte-identical).
2. `remux.rs` [ONLY] for H.264 per §11.3: verbatim `stsd`, rebuilt tables with `ctts` and `elst`, `moov` first, batches, no metadata; `remux_boxes.rs` near 700 lines.
3. `tests/remux.rs`: §11.3's H.264 cases on `ok_bframes.mp4`, `ok_rotated_90.mov`, `speech_60s_markers.mp4` (if F-9 is no: `speech_60s_portrait.mp4`, and the between-keyframes case uses its own GOP), the one-read-at-a-time `RandomAccess`; `colr` byte for byte when present.

**Acceptance.**

- [ ] `cargo test -p offcut-mp4` green; every existing demux, mux and probe test unchanged.
- [ ] Commit `V6.3 P227: remux_range for H.264`.

---

## Prompt 228 — HEVC, AAC pre-roll, shared files, read in place; push 2

**Effort: High.** **Depends on:** P227.

**Objective.** HEVC and the audio track are copied; parts sharing media are written once; the copy runs through the source reader V6.4 will use.

**Read first.** §11.3, D-549; `offcut-mp4/src/hevc.rs`; `offcut-wasm-core/src/source_api.rs` (`ReaderAccess`); P227's `remux.rs`. **Tooscut:** `audio-render.worker.ts` `SOURCE_PADDING`, `getNeededSourceRegions`' merge; `source.rs` `update_buffer`'s overlap skip; `mixer.rs` `update_source_sample_rate`. Expected: padding adopted as `AAC_PREROLL`; the sample-rate check noted for P233.

**Do.**

1. HEVC (`hvc1`/`hev1` through the copied `stsd`); AAC over the range plus `AAC_PREROLL`.
2. Tests: `rej_hevc.mov`'s part demuxes, probes and keeps its codec string; audio length within one AAC frame; two parts of one short through `plan_part_files` into one file.
3. A local reading on the founder's `testclips/WIN_*_Pro.mp4` (never committed): part plays, rotation kept; in the entry only.
4. `cargo test --workspace`. **Push 2.**

**Acceptance.**

- [ ] Workspace green.
- [ ] Commit `V6.3 P228: HEVC, AAC and shared part files`; push 2 done.

---

## Prompt 229 — WASM entries, `silence_profile`, types

**Effort: High.** **Depends on:** P216-P228.

**Objective.** The workers can call everything V6.3 built in Rust, the remux through the read-in-place reader into OPFS.

**Read first.** Push 2's CI. §12.2, D-545, D-549, D-551; `crates/offcut-wasm-core/src/{audio_api,source_api,media_api}.rs`; `web/src/workers/protocol.ts`; `web/src/workers/media/audio-region.ts`. **Tooscut:** `workers/compositor-api.ts`, `workers/waveform-api.ts` (expected: not adopted; one line why).

**Do.**

1. Every entry of §12.2; the remux entry's OPFS `MuxSink` (a `JsMuxSink` over a sync access handle or a writable, as the export already writes; P214's read).
2. Protocol additions (DECLARED CHANGE), among them **`openSession(p: { clipId; clipInfo; short?: { assembly; partFiles } })`** (§12.2): the session keeps the `Assembly` and builds `SourceMedia` once; without `short` it uses `Assembly::whole` and `SourceMedia::whole(paths.clipSource(clipId), …)`, so every existing call is unchanged. The `backfillRulesCuts` entry if F-11 is yes. `pnpm gen:types`.
3. One Vitest per entry through the existing worker harness; the remux entry on a fixture read through `JsByteReader`; `openSession` without `short` behaves exactly as before (the existing session tests unchanged), and with `short` exposes the assembly and part files.

**Acceptance.**

- [ ] `check-gen-clean.sh` clean; WASM build passes; `pnpm --filter web exec vitest run src/workers` green.
- [ ] Commit `V6.3 P229: WASM entries`.

---

## Prompt 230 — `source-position.ts`; a second decoder at every join

**Effort: High.** **Depends on:** P229.

**Objective.** The preview reads every frame through one door (INV-27) and does not stall at a cut or a stitch.

**Read first.** §12.3, D-514, D-515; TS §44.3; `web/src/workers/render/{video-source,frame-decoder,preview-loop}.ts` and tests. **Tooscut:** `video-frame-loader.ts` `readSequentialFrame`, `closeSequentialFrame`, `MediaBunnyAdapter.getImageBitmaps`; `tests/video-frame-loader.test.ts` "iterates over frames in a range", "measures seek performance across video", "measures sequential playback performance". Expected: one forward reader per run adopted; the early start is ours.

**Do.**

1. `source-position.ts` and its test.
2. `video-source.ts`: `#next` per D-514 at every `TimeMap` join and `join_points`; the stall counter.
3. Tests (fake decoder): no gap at a cut join or a stitch join; at most two sessions; two joins 1.5 s apart; forward reads within a run; existing cases unchanged.

**Acceptance.**

- [ ] `pnpm --filter web exec vitest run src/workers/render` green.
- [ ] Commit `V6.3 P230: source-position and the second decoder`.

---

## Prompt 231 — The export loop on part files

**Effort: High.** **Depends on:** P230.

**Objective.** The export reads frames from part files through the same door, with per-stage timings.

**Read first.** §12.3; `export-loop.ts` and tests. **Tooscut:** `frame-renderer.worker.ts` `renderFrames`, `collectProfileData`; `DESIGN.md` "Export Pipeline". Expected: summed stage timings adopted (D-515).

**Do.** Frames via `source-position.ts`; frame index from the part file's own time; timings local only. Tests: join cases; identity unchanged; the privacy test unchanged.

**Acceptance.**

- [ ] `pnpm --filter web exec vitest run src/workers/render` green.
- [ ] Commit `V6.3 P231: the export loop on part files`.

---

## Prompt 232 — The pipeline split (a pure move)

**Effort: High.** **Depends on:** P213.

**Objective.** Steps 11 to 14 become `processPrepared`, callable by the clip path and by a short once the voice chain has settled, with no behaviour change.

**Read first.** D-550, D-533; `web/src/usecases/run-pipeline.ts` (all, 605 lines) and its tests. **Tooscut:** `DESIGN.md` "Architecture Overview": "Stateless Design", "Data Flow" (expected: noted; ours keeps its stores).

**Do.**

1. Move steps **11 to 14** (from `measureProsody`, which takes `out48` back from the audio worker, to "ready") into `pipeline-steps.ts` as `processPrepared(clipId, { transcript, clipInfo }, signal)`, which **expects the chain already settled in the audio worker** (D-550). Steps 1 to 10 stay in `run-pipeline.ts` (`runChain` starts at step 3; steps 9 and 10 check it); the clip path calls `processPrepared` after step 10. No new parameter, no run-the-chain path. TS §5 row.
2. No logic change: every existing test passes **unchanged**, and `pnpm e2e` runs green.

**Acceptance.**

- [ ] `pnpm --filter web exec vitest run` green with no test file changed; `pnpm e2e` green; `run-pipeline.ts` under about 400 lines.
- [ ] Commit `V6.3 P232: the pipeline split`.

---

## Prompt 233 — `prepare-short.ts`, part files, the dev driver; checkpoint 2a

**Effort: High.** **Depends on:** P229-P232.

**Objective.** A fixed `Assembly` over a clip on screen becomes a ready short; the founder watches it.

**Read first.** §12.5, D-546, D-548, D-513; TS §44.5, §44.8; `web/src/persistence/opfs.ts` (`paths`); `web/src/ui/dev-hooks.ts`, `usecases/dev-faults.ts`; `audio-region.ts`. **Tooscut:** `audio-render.worker.ts` the loop after `waitForAck` (`WINDOW_SECONDS`, `MAX_BUFFER_SECONDS`); `source.rs` `evict_if_needed`. Expected: covered ranges adopted (D-513); eviction not adopted.

**Do.**

1. `paths.clipPart(id, n)`; `prepare-short.ts` per §12.5 (input without `ShortSpec`): after `concatParts` and `rebaseTranscript`, it calls `openSession` with `short`, **runs `runChain(pcm48)` on the audio worker itself and the same checks as `run-pipeline.ts`' steps 9 and 10** (too few words on the rebased transcript; the chain's failure), then `processPrepared`. Its test (fake workers: part copies, covered ranges, length, the chain run before `processPrepared`, a chain failure stopping it).
2. The dev hook `makeShort(parts)` (D-548), dev builds only.
3. **CP 2a:** on the keyed `build:e2e:flags`, open the 60 s fixture (or `speech_60s_markers.mp4`), `makeShort` with three parts out of order, export with the existing export path; into `~/v6.3-review/cp2a/` with join times and stage timings. Put it to the founder; record; changes become `P233a`.

**Acceptance.**

- [ ] `pnpm --filter web exec vitest run src/usecases` green.
- [ ] The founder's CP 2a answer in the entry.
- [ ] Commit `V6.3 P233: prepare-short, CP 2a`.

---

## Prompt 234 — The short's record, cache key, restore; `assembly_readers.rs`; push 3

**Effort: High.** **Depends on:** P233.

**Objective.** A short is stored, cached and reopened like a clip, without touching any V5 record or key.

**Read first.** §12.6, D-547; TS §44.7; `web/src/persistence/{schema,clips-repo,render-cache-repo}.ts`; `usecases/{start-export,restore-session}.ts`. **Tooscut:** `video-frame-loader.ts` `VideoFrameLoaderManager.disposeLoader`, `disposeAll`. Expected: release-on-reopen noted.

**Do.**

1. `ClipRecord.short` (D-547; no structure upgrade; `schemaVersion` stays 1).
2. The cache key: `assembly` for a short only; tests (a V5 key byte-identical; a short's key differs by `assembly`).
3. Restore: part files through `SourceMedia`; the silence profile from `out48.f32` (D-545).
4. `assembly_readers.rs` (the four readers).
5. `cargo test --workspace`; `pnpm --filter web exec vitest run`. **Push 3.**

**Acceptance.**

- [ ] Green; a V5 cache key unchanged; the clip path's database stays at structure version 1.
- [ ] Commit `V6.3 P234: the short's record, cache and restore`; push 3 done.

---

## Prompt 235 — Cuts in the pipeline: the flag, `build:e2e:flags`, silence, the rules gating

**Effort: High.** **Depends on:** P219-P224 (P220's `planRequestOf` option), P229, P232; **F-10's answer** (and F-11's, already needed by P219).

**Objective.** With `cuts` on, a clip is cut by its plan; with it off, nothing changes; the two-path proof's dev hooks are ready.

**Read first.** Push 3's CI. §2.3, §12.7, §14.3, D-544, D-545; `web/src/config/features.ts`; root `package.json`; `pipeline-steps.ts`; `usecases/dev-faults.ts` (`startAsV5`); `usecases/{choose-plan,regenerate-plan,request-plan}.ts` (where the model plan is stored and the request built). **Tooscut:** `mixer.rs` `set_timeline`; `audio-engine.ts` `setTimeline`. Expected: state rebuilt whole adopted (D-516).

**Do.**

1. The `cuts` flag (DECLARED CHANGE); **`build:e2e:flags` gains `cuts`** (DECLARED CHANGE).
2. `processPrepared` per §12.7: silence profile, `rulesPlanCuts`, F-11's `backfillRulesCuts` on the model's `EditPlan` **before** `choose-plan.ts` and `regenerate-plan.ts` store it (if F-11 is yes), `validateClip`, `buildTimeMap`, `assemble`, `setScene` with `appliedCuts`, and `planRequestOf(…, { cuts: FEATURES.cuts })` (P220's option). With the flag off, or a clip started as V5 or without cuts, **the whole cuts path is off** (§12.7).
3. Per F-10 (A): `startAsV5()` also turns the whole cuts path off for the next clip; new hooks `startWithoutCuts()` (the same, Enhance's defaults kept) and `restoreAllCuts()`; **`flags-identity.spec.ts` case 2 gains its one line, `{ cutsOff: true }` (DC-22), in this commit**, so no case is ever red; quote it before and after. Per F-10 (B): `restoreAllCuts()` and the spec's changes as decided, in this commit.
4. Tests: flag off: every call as V6.2, program audio byte-identical (`run-pipeline.test.ts`' existing cases unchanged); flag on: a cut map; `startAsV5` and `startWithoutCuts` give no cuts and no `cuts` request field; with F-11, a stored model plan holds the merged cuts and a reload gives the same map.
5. **Run the two-build suite** (SAB 10) on `flags-identity.spec.ts`: cases 1 and 2 pass (with F-10 (A), case 1 unchanged and case 2 with its line). Record the result.

**Acceptance.**

- [ ] Vitest green; `timeline-preserved.spec.ts` green on `build:e2e`.
- [ ] `flags-identity.spec.ts` green on the two-build suite; the result recorded.
- [ ] Commit `V6.3 P235: cuts in the pipeline`.

---

## Prompt 236 — Review: restore, the filler switch, undo/redo, the summary line; checkpoint 2b

**Effort: High.** **Depends on:** P235.

**Objective.** Restoring a cut or switching fillers is instant and undoable; "What we changed" reports cuts; the founder watches cut clips.

**Read first.** §12.8, D-516, D-541; `usecases/{review-update,undo-redo,voice-program,start-export}.ts`; the "What we changed" component (Grep `ChangeSummary` in `web/src/ui`). **Tooscut:** `mixer.rs` `seek`; `audio-engine.ts` `seek`. Expected: noted.

**Do.**

1. `edit-cuts.ts` and its test (sorting; omission when empty or false; a V5 edit unchanged).
2. `review-update.ts`: rebuild per D-516; undo and redo; export duration from `out_duration`; `voice-program.ts` assembles `lvl48` on the cut map too.
3. The summary line from `copy/cuts.ts` (`cuts.summary`) when `time_removed > 0`.
4. The D-516 timing test; the D1 figure.
5. **CP 2b:** `speech_20s_long_pause.mp4` and the reference clip, uncut and cut, one restore timed, in `~/v6.3-review/cp2b/`. Record; changes become `P236a`.

**Acceptance.**

- [ ] `pnpm --filter web exec vitest run src/usecases` green.
- [ ] The founder's CP 2b answer in the entry.
- [ ] Commit `V6.3 P236: restore, fillers, undo, CP 2b`.

---

## Prompt 237 — The cuts list; checkpoint 3

**Effort: Medium.** **Depends on:** P236.

**Objective.** The person sees every applied or restored cut, can keep any, can switch fillers on, and sees the total.

**Read first.** §1.3, §8 step 5, §13; F-3; the review panel's text-extras section (Grep P194's component); PS §9.2.1 (Grep). **Tooscut:** `workers/waveform.worker.ts` `extractWaveform`, `SAMPLES_PER_SECOND` (expected: not adopted under F-3).

**Do.**

1. `CutsList.tsx` (+ CSS module, test) and the rest of `copy/cuts.ts`; behind `cuts`.
2. Component tests; `pnpm lint`; axe on the review page.
3. **CP 3:** captures 1280×800 and 390×844, light and dark, in `~/v6.3-review/cp3/`. Record; changes become `P237a`.

**Acceptance.**

- [ ] Tests, lint, axe green; the founder's CP 3 answer in the entry.
- [ ] Commit `V6.3 P237: the cuts list, CP 3`.

---

## Prompt 238 — Specs; DC-22; push 4

**Effort: High.** **Depends on:** P233-P237.

**Objective.** The cut and stitched paths are proven in a browser, and the two-path proof holds with `cuts` on.

**Read first.** §14.3, TS §44.8's acceptance; `tests-e2e/` (Grep `timeline-preserved.spec.ts`, `preview-sync.spec.ts`, `FLAG_SUITES`); `helpers/fake-api.ts`; `flags-identity.spec.ts`. **Tooscut:** `render-engine/tests/transition-videos.test.ts` (the fixture approach); `src/testing/snapshot-tester.ts` (compare and tolerance only). Expected: known-frame markers adopted for `stitched.spec.ts`.

**Do.**

1. `cuts_applied.spec.ts`: the pause fixture exports at `out_duration` within one frame; verifier checks 3, 5, 8 against it; restore a cut, re-export, longer by its span.
2. `stitched.spec.ts`: `makeShort` with three parts out of order; checks 1-11 at the expected duration; each marker frame from its source time (F-9; without it, durations and captions only); captions continuous across joins.
3. `preview-sync.spec.ts`: a cut join case and a stitch join case. `fake-api.ts`: plan v3 with cuts. `FLAG_SUITES` gains the two new specs.
4. **`flags-identity.spec.ts` per F-10** (DC-22): (A) case 3 added (case 2's line came in P235; case 1 untouched). (B) nothing further unless decided. Quote every changed line before and after; write DC-22 into TS §41.2 (both prompts' changes).
5. Each spec alone with `--max-failures=1`; the two-build suite for `flags-identity`; `timeline-preserved.spec.ts` on `build:e2e`; then `pnpm e2e:media` and `e2e:media:flags` once (detached). **Push 4.**

**Acceptance.**

- [ ] All green (flakes named, with their reruns).
- [ ] Commit `V6.3 P238: the specs, DC-22`; push 4 done.

---

## Prompt 239 — Readings and the real product; checkpoint 4

**Effort: High.** **Depends on:** P238.

**Objective.** The founder sees V6.3 on the real API; the readings are taken.

**Read first.** Push 4's CI. §16.1, §18.2; `docs/v6.3/experiments.md`. **Tooscut:** `tests/video-frame-loader.test.ts` "performance" cases (expected: adopted as the shape of TE-22's table).

**Do.**

1. TE-22 on `speech_20s_long_pause_4k.mp4` (F-9; else 720p only, said so): a cut join and a stitch join; TE-17's part copies at 720p and 4K; TE-32 on the reference clip.
2. The real product: flags-on build, local API, real key, the reference clip, about five calls: plan v3 and its cuts, export, captures of "Planning the edit", the cuts list, a restored cut; `~/v6.3-review/cp4/`.
3. **CP 4:** record the go; changes become `P239a`.

**Acceptance.**

- [ ] Readings with date and device; calls listed; the founder's go in the entry.
- [ ] Commit `V6.3 P239: readings and the real product, CP 4`.

---

## Prompt 240 — Copy-back, the full runs, merge, tag; push 5

**Effort: High.** **Depends on:** all.

**Objective.** The specs say what was built; everything is green; V6.3 merges dark.

**Read first.** §19, §20, §21.2; every V6.3 entry's Tooscut paragraph. **Tooscut:** nothing new.

**Do.**

1. Copy-back per §21.2; TS §53.4 rows; the TS §44 note removed once §44 matches; BP's V6.3 row "as built"; §5 ticked.
2. `cargo test --workspace`; Vitest; `pnpm e2e`; `pnpm e2e:media` and `e2e:media:flags` once.
3. **Push 5, waited on** (D-522 if issue 11).
4. **Then (founder):** ready, merge; the agent watches `main`, checks healthz version, `cuts:!1` in the live bundle, deploy smoke; tag `v6.3`; the closing entry.

**Acceptance.**

- [ ] §20 ticked.
- [ ] Commit `V6.3 P240: copy-back and close`; closing entry after the merge.
