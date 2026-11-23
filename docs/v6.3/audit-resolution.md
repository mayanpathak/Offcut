# V6.3 plan audit: resolution (2026-11-18)

Each finding of the V6.3 plan audit, checked against the code at `c61c79d` and the specs, and how the revised plan (`v6.3implementation.md`, `coding-promptsv6.3.md`) resolves it. "Plan" = `v6.3implementation.md`; "CP" = `coding-promptsv6.3.md`. **Status:** *Resolved* (fixed in the documents), *Founder* (the plan carries a recommendation; the prompt that needs the answer stops until it is given).

## Blockers

| # | Finding | Checked against the code | Resolution | Files | Verification | Status |
|---|---|---|---|---|---|---|
| B1 | Rules cuts break `flags-identity.spec.ts` | **Confirmed, and wider:** case 2 (the flags' defaults) also breaks, because it compares audio packets and the cut clip is shorter. **The audit's fix does not hold:** the cache key hashes the stored plan and the edit (`start-export.ts` `keyOf`), so restoring every cut still changes the key | F-10 (D-534) with option A recommended: `startAsV5()` also turns cuts off (case 1 unchanged); case 2 runs without cuts (one line); new case 3 proves "restore all" gives V5's audio and frames. DC-22. P235 runs the two-build suite (`build:e2e` **and** `build:e2e:flags`, `e2e:media:flags`), never one build | Plan §14.3, §2.7, §18.1; CP P235, P238, SAB 10; TS §41.1 note | P235 adds case 2's line (with `cuts` in the flags build) and runs the two-build suite green; P238 adds case 3 (re-check R-opt) | Resolved (F-10 A) |
| B2 | D-518 contradicts "without a plan, nothing is cut" | **Confirmed** in TS §36, INV-5's header, §39.1, PS principle 7, §9.2.1, and also in PS's rule-only row, a PS acceptance line, TS §41.1's two-path paragraph and BP §2 (nine passages, not five) | DC-21 added to TS §41.2; all nine passages rewritten 2026-11-18 with "Was" notes; the SAB says D-518 is not a stop | TS, PS, BP; plan §2.2, §21.1; CP SAB 5 | `grep -n "nothing is cut\|cuts nothing\|plan is off"` leaves only history and corrected text | Resolved |
| B3 | CP 2 at P229 shows cuts built in P230 | Confirmed | CP 2 split: **CP 2a** (P233) shows only the stitched short; **CP 2b** (P236) the cut clips, after the flag and the pipeline (P235) and restore (P236). **P235 edits `build:e2e:flags`.** Every prompt has a "Depends on" line naming only earlier prompts | Plan §5, §18.2, D-524; CP P233, P235, P236 | §5's Depends-on column | Resolved |

## Contract gaps

| # | Finding | Checked | Resolution | Files | Status |
|---|---|---|---|---|---|
| 1 | Cut restores' storage, `CutKey` | TS §10.6 names the fields; code has none; `CutKey` undefined | D-540 (`CutKey(String)`, keyed by what it removes, string order on both sides); D-541 (`cut_restores`, `filler_cuts`, `skip_serializing_if`, `ts(optional)`, left out by the page when empty, sorted); undo/redo snapshot `EditState` | Plan §2.5; CP P217, P236 | Resolved |
| 2 | `ChangeSummary` cut fields | Missing in code; stored in `RenderCacheRecord.summary` | D-542, serialized only when non-zero; the "What we changed" line (P236) | Plan §2.5, §10; CP P217, P223, P236 | Resolved |
| 3 | Duration missing from `validate`, `from_rules`, `build` | Confirmed; `Transcript` has no duration; `validate`/`from_rules` have 17+ callers incl. the frozen `timemap_identity.rs` | D-544: new `validate_clip(…, duration)`, `from_rules_cuts(…, duration)`, `BuildInput.duration`; old functions unchanged; duration = `ClipInfo.duration` | Plan §2.5, §6, §8; CP P218, P219, P221 | Resolved |
| 4 | `SilenceProfile` computed nowhere on the web | Confirmed (Rust only; `NOT_GENERATED`) | D-545: from `out48`, audio-worker entry (P229), not stored, recomputed from `out48.f32` on restore, not in the key (the map is) | Plan §2.5, §12.2, §12.6; CP P229, P234, P235 | Resolved |
| 5 | `concat_parts` carries no handles | Confirmed (TS §44.5) | D-546: `PartPcm { pcm48, head, body, tail }`; `prepare-short.ts` owns the handle lengths | Plan §2.6, §11.2; CP P226, P233 | Resolved |
| 6 | `Assembly::Deserialize` cannot re-run `OutsideSource` | Confirmed | D-536: `Assembly` stores and serializes `source_duration` | Plan §2.4, §6; CP P215 | Resolved |
| 7 | `OpfsPath` does not exist | Confirmed | D-538: defined in `assembly.rs`, shape-checked; the web builds paths (`paths.clipPart`) | Plan §2.4, §6; CP P215, P233 | Resolved |
| 8 | `ValidCut`, `ValidPlan::cuts` | Confirmed absent | D-543, in `validate_cuts.rs` | Plan §2.5, §6; CP P218 | Resolved |
| 9 | `SourcePos` collision | Confirmed: `web/src/wasm/load-render.ts:67` | D-537: `AssemblyPos` | Plan §2.4, §6; TS §44 note; CP P215 | Resolved |
| 10 | Muxer cannot write what D-512 promised | Confirmed: `stsd_video` writes `avc1` only, `tkhd` identity matrix, no `hvc1`/`colr`/`pasp` | D-512 rewritten: copy each track's `stsd` verbatim; new `tkhd_with_matrix` (existing `tkhd` untouched); tables rebuilt incl. `ctts`, `elst`; other codecs refused. §3 corrected | Plan §2.6, §3, §11.3; CP P214, P227 | Resolved |
| 11 | `PlanRequest` is `deny_unknown_fields` | Confirmed | F-8 option A: `cuts` with `serde(default, skip_serializing_if)`, `ts(optional)`, sent only with the flag; `offcut-api-types` declared; four server tests and a client byte-identity test | Plan §7.5, §2.7; CP P220 | Resolved (F-8 A) |
| 12 | V-7 ambiguities | Confirmed | §7.2: eight ordered steps; density before share; `Words` validated after and never dropping a `Gap`; Lead/Trail make no join and are not "previous"; `NoQuietJoin`/`TooShort` returned by `build` as `unplaced`, not listed | Plan §7.1, §7.2, §8; CP P218, P221 | Resolved |
| 13 | `ShortSpec`, `short_clip_info` | Confirmed: `ShortSpec` is V6.4's; `route.rs` has a private `source_info` | `prepare-short.ts` takes an `Assembly` + `SourceInfo` + reader + master transcript; D-539 `short_clip_info`, `source_info` made `pub` | Plan §2.4, §12.5; CP P216, P233 | Resolved |

## Tests

| Finding | Checked | Resolution | Status |
|---|---|---|---|
| Equal-power level test on tones is wrong | Correct: equal power holds power only for uncorrelated signals | §9 and §11.2: independent noise each side, ±1.0 dB on 10 ms windows; an in-phase bound of +3.1 dB; a click bound; CP P222, P226 | Resolved |
| P217 changes three tests, not one | Confirmed (`tests/validate.rs` ~393 and ~578, `validate.rs` inline ~735) | D-544: `validate` keeps its behaviour, so the three pass **unchanged**; P218 names all three and says why | Resolved |
| `plan_from_rules.rs::no_event_gives_a_valid_empty_plan` | Confirmed it would break if `from_rules` changed | `from_rules` unchanged; rules cuts in `from_rules_cuts`; P219 says so | Resolved |
| `validate_rules_plans.rs` can fail on share too | Correct | The producer applies V-7 steps 2, 5 and 6; `rules_cuts.rs` proves zero drops over the 31 files; the frozen file stays as is | Resolved |

## Fixtures and media

| Finding | Checked | Resolution | Status |
|---|---|---|---|
| CP 1 lacks audio | Confirmed: `w*` are text; the speech fixtures come from `testclips/speech_scriptA_landscape_720p.mp4`, `a01`'s recording | CP 1 = the pause fixture and the reference clip only (§16.2, P222) | Resolved |
| No B-frame source in remux tests | `ok_bframes.mp4` has `-bf 2` | In P227's tests (`ctts`, edit list); real phone footage read locally in P228 | Resolved |
| No 4K long-GOP fixture | Only `rej_4k.mp4` | F-9 widened: `speech_20s_long_pause_4k.mp4` (and `speech_60s_markers.mp4`), derived in P214 | Resolved (F-9 yes) |
| Preview stalls at cuts too | Correct | D-514: `#next` at every program join; TE-22 and `preview-sync.spec.ts` gain a cut case | Resolved |

## Sequencing and size

| Finding | Resolution | Status |
|---|---|---|
| P221 (scene) too large | Split: P223 (DC-5, captions, items, summary), P224 (jump cuts, `join_points`, `cuts_api.rs`) | Resolved |
| P229 too large | Split: P233 (`prepare-short`, part files, dev driver), P234 (record, cache key, restore, readers) | Resolved |
| P230 too large | Split: P235 (flag, pipeline, silence, rules gating), P236 (restore, fillers, undo, summary line) | Resolved |
| `run-pipeline.ts` 605 lines; `validate.rs` 494 non-test | D-533: P232 splits the pipeline (pure move) first; V-7 in `validate_cuts.rs`; cut WASM code in `cuts_api.rs` | Resolved |
| P226 effort | WASM entries now P229, **High** | Resolved |
| `?dev=assembly` | D-548: the `DEV_HOOKS` gate, a `makeShort` dev hook | Resolved |
| Also corrected (not in the audit): `TimeMap` has no public constructor | `TimeMap::from_segments`, called only by `build` (grep test), P221 | Resolved |
| Also corrected: the speed plan's end-card argument | `build` takes no end card in V6.3 (V6.6b) | Resolved |

## V6.4 foundation

| Finding | Resolution | Status |
|---|---|---|
| `ShortSpec` / `short_clip_info` | Contract gap 13 | Resolved |
| `remux_range` through the read-in-place reader | D-549: the WASM entry takes `JsByteReader`; tests use a one-read-at-a-time `RandomAccess` | Resolved |
| `clips` row fields | D-547: `ClipRecord.short = { sourceKey, sourceInfo, assembly, partFiles }`; `sourceHashPrefix` the source's | Resolved |
| IndexedDB upgrade only on the short path | Better: **no structure upgrade at all** (records are schemaless inside `{ schemaVersion: 1, value }`); the clip path stays at version 1 | Resolved |

## Product risk raised by the audit

| Finding | Resolution | Status |
|---|---|---|
| AI users may get fewer cuts than rules users | F-11, backfill recommended (D-535, §7.4, P219) | Resolved (F-11 yes) |

## Re-check of the revision (2026-11-18)

A second pass found 3 medium and 6 small problems, and suggested one optional change. Each was checked against the code and patched.

| # | Severity | Finding | Checked | Resolution | Files | Verification |
|---|---|---|---|---|---|---|
| R1 | Medium | Filler cuts would fail to place: "no snap point inside a word" excludes points inside the removed filler too | Real | D-511 and §8 step 2: a point is allowed if inside no **kept** word and at least `CUT_XFADE/2` from one; points inside removed words allowed (up to d/2 of the filler's edge may remain, faded) | Plan D-511, §8; CP P221 | `timemap_build.rs`: a filler touching both neighbours, no pause, is placed |
| R2 | Medium | P232's `processPrepared(pcm48 \| out48)` was not a pure move | Real: `runChain` starts at step 3, steps 9-10 check it, step 11 takes `out48` back | `processPrepared` = steps 11-14, chain already settled; `prepare-short.ts` runs `runChain` and steps 9-10's checks itself | Plan D-550, §12.4, §12.5; CP P232, P233 | P232: every existing test unchanged |
| R3 | Medium | F-11's backfill would vanish on restore or reload | Real: `choose-plan.ts:142` and `regenerate-plan.ts:71` store only the model plan; `build_time_map` re-validates the stored plan | `backfill_rules_cuts(model: EditPlan, rules: &EditPlan) -> EditPlan`, applied before `plansRepo.put` | Plan §6, §7.4, §12.7; CP P219, P235 | P219: merged plan round-trips; P235: a reload gives the same map |
| R4 | Small | The render worker never learns about a short | Real: `openSession(p: { clipId; clipInfo })` | `openSession` gains optional `short: { assembly, partFiles }`; absent = identity | Plan §12.2, §12.3; CP P229, P233 | P229: existing session tests unchanged |
| R5 | Small | P220 used `FEATURES.cuts` before P235 creates it | Real | P220: `planRequestOf(…, o = { cuts: false })`; P235 passes `FEATURES.cuts` | Plan §7.5; CP P220, P235 | `request-plan.test.ts` both ways |
| R6 | Small | P217 would break `scene_api.rs` | Real: `scene_of` builds `EditState` field by field (~line 315) | P217 reads it, threads both fields through `SceneInputValue.edit` and every struct literal | Plan D-541; CP P217 | `cargo build --workspace` in P217's acceptance |
| R7 | Small | CP 1 cannot read AAC in Rust | Real: no crate decodes AAC or reads WAV | P222 extracts 48 kHz mono f32 with ffmpeg first, then runs the chain | Plan §18.2; CP P222 | — |
| R8 | Small | Restore test too strict | Real: later joins re-snap by up to a frame | Assert the same applied keys and every join on the grid, not spans | Plan §8; CP P221 | — |
| R9 | Small | §14.3 and §12.7 disagreed on what `startAsV5()` turns off | Real | Both say: the whole cuts path off (no request field, no `build_time_map`, identity map) | Plan §12.7, §14.3 | — |
| R-opt | Optional | Case 2 red between P235 and P238 | Harmless (no push between), taken anyway | Case 2's line moves to P235, in the commit that puts `cuts` in the flags build; case 3 stays in P238 | Plan §2.7, §14.3, §20; CP SAB, P235, P238 | P235: `flags-identity` green on the two-build suite |

## Remaining decisions

- **Answered by the founder, 2026-11-18:** F-8 **A** (prompt v3 only through the request field), F-9 **yes** (two derived fixtures), F-10 **A** (`startAsV5()` turns cuts off; case 2's line in P235; case 3 in P238), F-11 **yes** (backfill merged before storing). Recorded in the plan's §2.2 and §18.1.
- **Requires founder input:** none.
- **Blocked by missing information:** none.

## Readiness

**READY.** Every blocker, contract gap, test problem, fixture gap, sequencing problem, V6.4 gap and re-check item is resolved in the documents, and F-8 to F-11 were answered on 2026-11-18. Items the plan leaves to P214 to confirm from the code are listed there and stop the build only if they contradict a decision.
