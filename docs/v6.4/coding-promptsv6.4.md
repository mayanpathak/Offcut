# Offcut V6.4 "The Director" (and Opus audio) — coding-promptsv6.4.md (Prompts 241–271)

Source document: `docs/v6.4/v6.4implementation.md` (written **§n**; decisions **D-n**, D-553 to D-603; founder questions **F-n**; the audit's answers **AQ-1 to AQ-6**; checkpoints **CP n**; declared changes **DC-15 (revised to 256 kB)**, **DC-23**, **DC-24**). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (from Entry 134). **Tooscut** is `../old_project_study_editor/`, read under TS §53.4. Written 2026-11-26 after reading the code at `v6.4-build` = `144bee6`; **revised the same day after the audit** (`sh2clips/reports/v6.4-docs-audit.md`; resolutions in `docs/v6.4/audit-resolution.md`).

**How to use (D-554; the founder's F-1, 2026-11-26: batches by V6.3's rules).** The founder types `Run B1`, `Run N1`, … (plan §5.1's table), or `continue` after a pause. `sh2clips/CLAUDE.md` (written in Setup from the archived V6.3 runner, outside the repo, never staged) runs the batch:
1. **Pre-flight, every batch:** read only the SAB and this batch's prompt blocks; list every point where the founder could be needed (each stop-and-ask, checkpoint, real call and its cost, push, anything left to judgement); ask them **all at once** with AskUserQuestion (recommendation first, each option's consequence in one line); write the answers to `$SCRATCH/batch-answers.md`; then run the prompts in order without stopping, except as point 4 says.
2. **Per prompt:** three lines to the founder (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry (with "Batch: <id>; pre-answers used"); tick §5; one commit; three lines (done, tests, next); five lines appended to `$SCRATCH/handoff.md`.
3. **Tests:** per prompt, the new tests and those of each file touched (and the callers of anything moved); a failure not obviously the prompt's is first run at the previous commit. **Once at the batch end:** `cargo test` of the crates touched (the workspace if three or more), full Vitest if `web/` was touched, `pnpm e2e` if the UI or the pipeline was touched, then the gate. Runs a prompt's acceptance names are never skipped. Never end a batch red.
4. **Stops:** a protected proof or existing test changing beyond F-13's list; a new dependency, runtime or paid service; spend beyond F-9; a change to a promise; a test that cannot be made green inside the prompt; a disagreement the plan does not settle. **Day batch:** ask, then continue. **Overnight batch:** a reversible, in-plan choice is taken (the recommended option) and marked "Decided overnight (reversible)"; otherwise commit at a clean point, stop the chain, and put the question first in the morning report. A checkpoint reached overnight is built as a package and committed "CP n answer pending"; changes become `P<nn>a`, run first in the next day batch.
5. **A batch starts** only if the previous batch's last prompt has its commit and ticked acceptance. A prompt too large stops at a clean point, commits what is proven, and the rest becomes `P<nn>b` in the same batch. **There is no cap on the number of prompts:** when in doubt, split. **Model: Opus on every prompt**; the **Effort** line is the reasoning effort.
6. **Batch report** (end of every batch): a table of prompts (commit, tests, result), decisions taken (pre-answered and overnight), anything open, a checkpoint's folder and its exact questions, and the next batch's id with what the founder must do before it.

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change (§2.8), the tests to run, the Tooscut ideas to read and what each could teach here, and **the one thing most likely to break**. Then read the previous prompt's entry.

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1
BASE=144bee6
TOOSCUT=../old_project_study_editor
git branch --show-current     # v6.4-build, always
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad directory. `ffmpeg` and Windows Python take `cygpath -m` paths.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; TS by its § heading then the range; code by `grep -n` for the symbol then a ranged read. Never read `technicalspec.md`, `product.md`, `buildplan.md`, the plan, or a source file over 400 lines whole.
2. **Read Tooscut as the prompt's Tooscut line says: those files, those functions, nothing else.** For each idea: adopted (how ours differs) or not adopted (why). **TS §53.4 binds: learn the idea, write Offcut's version in Offcut's types with Offcut's tests; no copying or line-by-line translation of code, structs, constants or tests; no path to the folder in any source file.** `docs/v6.4/tooscut-study.md` (from P241) holds what earlier prompts read.
3. Search before creating (`git grep -n "<name>"`). The plan's §6 lists every new name and its home.
4. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
5. **Precedence.** A decision D-553 to D-603 (and an AQ answer) binds, also where it refines TS or PS (§21 lists each refinement; TS §45 carries the note). Otherwise TS wins over the plan and PS over both. Disagreement these do not settle, or a missing signature: **stop and list it for the founder with a recommendation.**
6. **TS §41 binds.** A protected proof changing beyond DC-15 (256 kB), DC-23, DC-24; **any existing test changing** other than the exact F-13 list in plan §2.8 (each quoted before and after in the entry); a new runtime, dependency or paid service; any change to what the product promises: **stop and ask with a recommendation.**

**During implementation**

1. Only this prompt's scope. A new file under `crates/`, `server/`, `web/`, `scripts/`, `fixtures/`, `verify/` or `.github/` needs its TS §5 row in the same commit (`git grep` TS §5 first).
2. **Frozen (§2.8):** every existing golden and snapshot; `program_identity.rs`, `timemap_identity.rs`, `timemap_build.rs`, `heard_cuts.rs`, `duration_preserved.rs`, `validate_rules_plans.rs`, `plan_from_rules.rs`, `tests/validate.rs`, `validate.rs`' inline tests, `timeline-preserved.spec.ts`, `flags-identity.spec.ts`, `stitched.spec.ts`, `cuts_applied.spec.ts`, `assembly.rs`, `assembly_readers.rs`, `probe_rejections.rs`, `rejections.spec.ts` (and `REJECT_AUDIO_CODEC`'s words: AQ-1), `route_probe.rs`, `demux_fixtures.rs`, `export-creator.spec.ts`, `export-free.spec.ts`, `audio-decode.ts`, `validate_probe`. **New code never names `to_source` or `SourceMedia` outside the four readers of TS §44.3.**
3. **Flags default off.** `director` and `opus_audio` are off by default; `build:e2e:flags` gains `opus_audio` in P244 and `director` in P267 only. `director` requires `cuts` (D-588).
4. **Declared changes are exactly §2.8's.** Write **DECLARED CHANGE** in the entry for each, and **DC-23** / **DC-24** where they apply.
5. No source file over 700 lines above its test module (D-560). Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing (clippy allows `unwrap` only inside `#[test]` functions; helpers return `Option`/`Result`). TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test. No new dependency. Run `cargo fmt` before every commit.
6. User-facing text only in `copy/` (`copy/shorts.ts`, `copy/long.ts`, `copy/messages.ts`). A temporary file is `zz-…`/`zz_…` and is deleted (or moved out of the tree) before the gate.
7. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.deploy`, a token or a link; never `cat` either file; never source `.env.deploy`; never query the production database.
8. **Real calls only where a prompt says** (P246, P253, P269, P270, the drills), within F-9's spend, each call listed in the entry with its cost; Groq on its **free tier** (AQ-3 revised: the Developer tier cannot be bought for now): test videos of 20-30 minutes (AQ-7), a "busy" pause continued and recorded, at most 3 videos an hour and 3 hours of audio a day per test account (AQ-8). **The labelled set's videos and transcripts live in `corpus/long/` (git-ignored from Setup, D-596) and are never staged** (the gate checks `git check-ignore` and any staged path there). **Sentence text goes to `/shorts` only with the AI switch on** (P-15, D-595).
9. Never stage `testclips/**`, `testclips_private/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`. Long runs detached, read from a log tail; no foreground command over 10 minutes. **Trim test output** to result lines. Append to the changelog with the Edit tool. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
10. **The two-build suite** (`flags-identity.spec.ts` and every `FLAG_SUITES` spec that compares builds) runs as `pnpm build:e2e && pnpm build:e2e:flags`, then `pnpm e2e:media:flags --grep "<spec>"`; never on one build. A local keyed e2e build needs `VITE_ENTITLEMENT_TEST_PUBLIC_KEY` = `ci.yml`'s `E2E_TEST_PUBLIC_KEY`.
11. **Branch.** Commit on `v6.4-build` only; push only where the prompt says; never push to `main`, force-push, merge, delete a branch or tag, or change Render, Vercel, Groq or DeepSeek settings.

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then every test of the touched crates and folders (and callers of anything moved); a failure not obviously yours is run at the previous commit first (`git stash` / run / `git stash pop`) and recorded, never hidden; then `bash scripts/v64-gate.sh > $SCRATCH/gate.txt; echo $?` (read the exit code, never through a pipe) prints `gate: ok`. Counts never fall below the previous entry's. Add an entry of **about 30 lines** to V6 CL in the same commit: what changed, differences from the plan, DECLARED CHANGE / DC lines, **a Tooscut paragraph** (where the prompt names Tooscut), every real call with its cost, every new snapshot by name, counts (Rust, Vitest, `pnpm e2e`, media cases run), what is open, "Found, not fixed". Tick the prompt's row in the plan's §5. Commit with the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Reply with three lines: done (commit), tests (counts), next (what the founder must do, if anything).

---

# Who does what

| When | Founder | Agent |
|---|---|---|
| Done 2026-11-26 | AQ-1 to AQ-6 (the audit's questions) | Recorded in plan §2.2 |
| Done 2026-11-26 | F-1 to F-13 (F-1 batches; F-3 no early merge; the rest as recommended) | Recorded in plan §2.2 |
| Each batch | Answers its pre-flight round; types the next `Run <id>` | Runs the batch; the batch report |
| P241 | (F-7) starts choosing the long videos | Reads, derives fixtures, writes the study |
| P246 | **CP 1:** the tester's file (no early merge: F-3 B) | Package, push 1 |
| Before P253 | Puts 3 videos of **20-30 minutes** in `corpus/long/` (AQ-7); makes the local test account a Creator (or says which account to use). Groq stays on the free tier (AQ-3 revised) | Researches a transcription alternative, report only (AQ-9; any time, outside the prompts) |
| P253 | **CP 2:** the Director on paper | Real transcriptions and calls, package, push 2 |
| P263-P264 | **CP 3:** the list, the card, the parts, the copy | Captures |
| P269 | **CP 4:** the real product on a real long video | Real run, timings, facts, package |
| P270 | Puts ≥ 10 videos with marked moments before it; **CP 5:** blind ratings | Two candidates, the tally, the recommendation |
| QT | Answers the drills' A/B and yes/no questions | Drills, each its own commit |
| Close | Ready, merge, flags later (`opus_audio`, with `REJECT_AUDIO_CODEC`'s words changed in that release: AQ-1; `director` + `cuts` after the alpha and open item 35: AQ-2), tag | Live checks, closing entry |
| Any push | One re-run if known issue 11 strikes (D-522) | Reads the CI |

---

# Prompts

## Setup prompt — The documents, the gate, the floor, CLAUDE.md, the draft PR

**Effort: Medium.** **Depends on:** F-1 to F-13, AQ-1 to AQ-10 (all answered 2026-11-26). Runs as the first prompt of batch B1.

**Objective.** `v6.4-build` holds the V6.4 documents with the founder's answers and the audit's resolution; the labelled set cannot be committed; the gate is one script; the floor is read; `CLAUDE.md` runs the process F-1 chose; a draft PR lets CI run.

**Read first.** Plan §1A, §2.1, §2.2, §2.8, §18.1; `docs/v6.4/audit-resolution.md`; V6 CL Entry 133. **Tooscut:** `render-engine/docs/DESIGN.md` "Audio Source Modes", "Fallback Path", "Key Design Decisions" only (three lines in the entry: Tooscut decodes any audio the browser can and writes exports straight into a file the user chose; what V6.4 takes from each, D-563, D-590).

**Do.**

1. Check `git branch --show-current` is `v6.4-build` at `144bee6` (+ the docs); `origin/main` is `29cc97d`; the tree holds only `docs/v6.4/`.
2. Write the founder's answers into plan §2.2 (and the branches they select in §2.3-§2.8 and the prompts), each with its date.
3. **Spec edits from the founder's answers:** TS §45 gets the note "Where `docs/v6.4/v6.4implementation.md` refines this section, the plan binds until P271 copies it back" (as V6.3 did for §44); **TS §41.2's DC-15 row and TS §45.2/§45.3 read 256 kB (AQ-4), the old figure kept in a "Was" note**; BP §8A.4's size exit line likewise.
4. **`.gitignore` gains `corpus/long/`** (D-596; DECLARED CHANGE); check `git check-ignore -q corpus/long/probe` succeeds.
5. `scripts/v64-gate.sh` from `v63-gate.sh` (D-558): `v6.4-build`; the `corpus/long/` checks (ignored, nothing staged there); the ADDITIVE and ALLOW lists for §2.8's declared changes; `V64_PROMPT` where a prompt changes a protected spec (as `V63_PROMPT`). Its TS §5 row. Run it: `gate: ok`.
6. The floor: `cargo test --workspace` (trimmed), the Vitest count, the `pnpm e2e` count (compare with Entry 133's).
7. **`sh2clips/CLAUDE.md`** (outside the repo; never staged): the V6.4 batch runner was written on 2026-11-26 from the archived V6.3 runner (F-1: batches), because batch B1 itself needs it. Check that it names `v6.4-build`, `v64-gate.sh`, plan §5.1's batches and the founder's answers, and that `git status` does not show it.
8. V6 CL Entry 134: V6.4 opened; the base; the audit and its resolution (`audit-resolution.md`); AQ-1 to AQ-6 and F-1 to F-13 as answered; DC-15's revision, DC-23, DC-24 named; `.gitignore`; the gate; the floor.
9. Commit `V6.4 setup: the V6.4 documents, the gate, the floor`; push `origin v6.4-build`; `gh pr create --draft --base main --title "V6.4: The Director (and Opus audio)"` with §5's table as the body, ending with the attribution line.

**Acceptance.**

- [ ] `git show --stat HEAD` lists docs, `.gitignore` and `scripts/v64-gate.sh` only.
- [ ] `git check-ignore -q corpus/long/probe` succeeds; `gate: ok`; floor counts recorded.
- [ ] Draft PR open; `CLAUDE.md` written outside the repo and not staged.

---

## Prompt 241 — Read before building; the derived fixtures; the study

**Effort: High.** **Depends on:** Setup; F-7.

**Objective.** The plan's remaining "P241 confirms" are answered from the real code (the audit already answered most: plan §6, D-569, D-576, D-586, D-592, the audit-resolution matrix); the Opus fixtures exist; the study and the experiments file are written. No product source changes.

**Read first.** Plan §6 to §12, §16; `docs/v6.4/audit-resolution.md`; TS §43.4, §43.8, §43.9, §44.3, §45 (all), §53.4. **Tooscut:** every file and function of §5's Tooscut column (full paths as §5 gives them), once, into `docs/v6.4/tooscut-study.md`: per file, in our words, the problem, the idea, the edge cases its tests cover, the V6.4 prompt that uses it, adopt or not. **No code.** State at the top that Tooscut has no transcript or selection logic.

**Do.**

1. **Re-check, in one line each,** the audit's readings this release builds on (a reading that no longer holds at `HEAD` is a stop): `detect` and the four planning calls are stateless; `rejections.spec.ts` asserts the static body; `EditState` has no `deny_unknown_fields`; `corpus/long/` is ignored (Setup); the count test's 13 files; `styleThumbnails`' canvas need; `startExport`'s `deliver`, sweep and `confirm_last`; `dismissClip` and `importCancelled`; `timemap::build`'s snapping; `takeLevel` in `processPrepared`.
2. **Open readings**, each written as "As read (P241)" under its decision:
   - `Label`, `PlanSource`, `PartRole`, `SentenceIdx`, `SilenceProfile` serve as plan §6 writes them; `heard.rs`' `heard_words` can run on a whole-source profile and the master's words (D-571);
   - D-603: can `E_SHORTS_QUOTA` and `E_SOURCE_PART_COPY` join `SourceErrorCode` (as `E_SOURCE_READ` did) without changing `ERROR_CODES == 29`, and does `check-copy-codes.mjs` require a `.persistent` variant for them (D-426's precedent)?
   - D-598: every place a clip run sends a clip event or a toast (`pipeline-steps.ts`, `choose-plan.ts`, `prepare-short.ts`), so the `background` option covers them all;
   - D-585: every write and event `processPrepared` makes, so `opened` skips them all;
   - the name and location of V6.3's filler list (S-6b's normalisation, D-597) and of V-4's digit check (`validate.rs`, D-560's one `pub(crate)`).
3. **TE-36 first reading:** a synthetic 45-minute transcript (9,000 words) through `detect` (with a neutral `Prosody`) on D1; the sentence lengths of `long_12min.mp4`'s fake transcript and D-594's 25 s count. Into `experiments.md`.
4. **Derived fixtures** (the standing rule): `gen_fixtures.sh` derives §16.2's into `fixtures/manifest-v64.json` (stamped `v64_manifest_sha256`, probe-checked like the others): `speech/speech_60s_opus.mp4`, **`speech/speech_60s_opus_webm_remux.mp4`** (WebM, then `-c copy` into MP4), `speech/opus_clicks.mp4`, `speech/aac_clicks.mp4`, **`speech/opus_clicks_webm_remux.mp4`** (all 60 s), `long_12min_opus.mp4`, `rej_opus_surround.mp4`. **No MOV fixture** (ffmpeg refuses Opus in MOV: A-14). Generate, read each with `ffprobe` and a box dump (codec, `dOps` present, edit list media time, first `stts` delta, pre-skip), and check that the two `_webm_remux` files reproduce the tester's structure (edit list 336, first delta 1008). Record the facts; also the tester's file's (§1.1; no file is committed).
5. `docs/v6.4/experiments.md` with §16.1's rows (empty except TE-36's first reading).
6. Contradictions with the plan: listed for the founder with a recommendation.

**Stop and ask** if: one of step 1's readings no longer holds; `heard_words` cannot run on a whole-source profile without a change to `heard.rs`' existing behaviour; `detect` takes over 2 s on 45 minutes and cannot run per window; the `_webm_remux` fixtures do not reproduce the tester's structure.

**Acceptance.**

- [ ] Step 1's re-checks and step 2's readings recorded; `tooscut-study.md` covers §5's Tooscut column and holds no code (`git grep -nE "fn |function |=>" docs/v6.4/tooscut-study.md` empty).
- [ ] Only docs, `fixtures/gen_fixtures.sh` and `fixtures/manifest-v64.json` changed; no `zz` file.
- [ ] Commit `V6.4 P241: read before building`.

---

## Prompt 242 — Opus in the probe and the demuxer

**Effort: High.** **Depends on:** P241.

**Objective.** `offcut-mp4` reads Opus correctly (codec string, rate, channels, `dOps`, placement); nothing accepts it yet.

**Read first.** Plan §7.1, D-561, D-563, D-564; `crates/offcut-mp4/src/{probe.rs,boxes.rs,edit_list.rs}` (the named functions), the demuxer's audio entry and `audio_description`; `offcut-wasm-core`'s `audioDescription` binding. **Tooscut:** `render-engine/src/audio-engine.ts` `registerAudioSource` only (expected: the "ask the track if it can decode" idea feeds D-567 in P244; taking the rate from the decoder's track, not the container, matches our 48 kHz rule).

**Do.**

1. `offcut-mp4/src/opus.rs`: parse `dOps` (version 0; output channel count; pre-skip, input sample rate, output gain big-endian; mapping family; a family-1 table read only to refuse it). `OpusConfig { channels, pre_skip, input_rate, gain, family }`. `boxes.rs` reads `dOps` under `Opus` (MP4 only; no `wave` path: D-561) **into a new field of the sample entry, never `config`** (`config` is what `audioDescription()` hands the decoder today: D-563).
2. `probe.rs` `audio_info`: Opus → codec string `"opus"`, `sample_rate = 48_000`, `channels` from `dOps`; an Opus entry with no or malformed `dOps`, family ≠ 0 or channels > 2 → `AudioCodec::Other` (so every route refuses it as today).
3. The demuxer: `audio_description()` for Opus returns `None` (D-563's expectation; P243 may change it); with no edit list, the audio track's first presentation time is `−pre_skip` samples (D-564).
4. `tests/demux_opus.rs` on the derived fixtures: codec string, rate, channels, pre-skip, the first sample's time with an edit list of 312 (`speech_60s_opus.mp4`), **with yt-dlp's structure (edit list 336, first `stts` delta 1008: `speech_60s_opus_webm_remux.mp4`)**, and without an edit list (a copy without `elst` made in the test from the fixture's bytes); `audio_description()` is `None` for Opus and unchanged for AAC; `rej_opus_surround.mp4` → `Other`. Every existing `offcut-mp4` test unchanged.
5. `pnpm gen:types` if any generated type changed (none expected).

**Acceptance.**

- [ ] `cargo test -p offcut-mp4` green; `demux_fixtures.rs`, `probe_rejections.rs`, `route_probe.rs` unchanged and green.
- [ ] Commit `V6.4 P242: Opus in the probe and the demuxer`.

---

## Prompt 243 — TE-33: Opus placement in Chromium (the whole file, a region, a part), measured

**Effort: High.** **Depends on:** P242.

**Objective.** The decoder configuration and the placement rule for Opus are proven in the browser the product runs in, within ±1 ms, **for every way the product decodes**: the whole file, a region, and a part file (each starts a fresh decoder).

**Read first.** Plan §7.2, D-563, D-564, D-566; `web/src/workers/media/audio-decode.ts` (whole: 161 lines), `audio-region.ts`' decoder setup and `decodeAudioRegion`; how a test build exposes the media worker to Playwright (`dev-hooks.ts`). **Tooscut:** `audio-engine/src/source.rs` `update_buffer` (trust the decoder's timestamps or count samples?) and `render-engine/docs/DESIGN.md` "Fallback Path" (expected: `decodeAudioData` adopted as an independent reference in the measurement only, never in the product).

**Do.**

1. Make a part file of each Opus clicks fixture over 20-40 s with ffmpeg (`-ss 20 -to 40 -c copy`, MP4) into the scratchpad (`remux_range` learns Opus only in P245, which repeats this on its own output).
2. A temporary `web/tests-e2e/zz-opus-placement.spec.ts` (and a temporary dev hook if needed, in a `zz` file) on a keyed test build: under (a) no description and (b) an `OpusHead` description built from `dOps`, decode through the product's media worker **(i)** the whole of `opus_clicks.mp4`, `opus_clicks_webm_remux.mp4` and `aac_clicks.mp4` (the `decodeAudio` path), **(ii)** a region of each from 30 s (the `decodeAudioRegion` path), **(iii)** each part file; also `decodeAudioData` on the three whole files; find each click's sample index (peak of |x| within ±10 ms of the expected time).
3. Report per configuration and per decode: the offset of every Opus click against the AAC twin (and, whole files, against `decodeAudioData`); the first output chunk's timestamp. Record the Chromium version.
4. Choose the configuration that meets the pass line (±48 samples) **in all three decodes and both Opus structures**. Write it as "As measured (P243)" under D-563, D-564 and D-566 (whether part files need their edit list or pre-skip adjusted); if it is (b), P244 builds the `OpusHead` description in `opus.rs` and `audio_description()` returns it (no change to `audio-decode.ts`).
5. `experiments.md` TE-33: the table, the version, the decision.
6. Delete the `zz` files and the scratch parts.

**Stop and ask** if: neither configuration meets the pass line in all three decodes (then the placement needs a correction the frozen `audio-decode.ts` cannot hold: recommend a demuxer-side shift and say by how much); the AAC twin and `decodeAudioData` disagree with each other by more than 1 ms (the reference is wrong).

**Acceptance.**

- [ ] TE-33 recorded with numbers; D-563/D-564 "As measured" written.
- [ ] No `zz` file; no product file changed except, if (b), `opus.rs` and the demuxer's description with its test.
- [ ] Commit `V6.4 P243: TE-33, Opus placement measured`.

---

## Prompt 244 — Accepting Opus: the routing entry, the flag, the browser's answer

**Effort: High.** **Depends on:** P243; F-2, F-4, F-13.

**Objective.** With `opus_audio` on, an Opus MP4 routes like AAC on both pages; with it off, everything is as today; **`REJECT_AUDIO_CODEC`'s words do not change (AQ-1).**

**Read first.** Plan D-562, D-567, D-568, §2.3, DC-23; `crates/offcut-mp4/src/route.rs` (rules 1-17), `web/src/workers/media.worker.ts` (`importAndRoute`, `routeFile`, the `VideoDecoder.isConfigSupported` helper), `web/src/config/features.ts` and its test, `web/src/copy/messages.ts` (per F-4 only: `REJECT_CONTAINER`, `REJECT_VIDEO_CODEC`), `web/tests-e2e/rejections.spec.ts` (how it reads the words), root `package.json` `build:e2e:flags`. **Tooscut:** `render-engine/src/video-frame-loader.ts` `MediaBunnyAdapter.fromSource` (refuse what cannot be decoded before any work; expected: matches D-567).

**Do.**

1. `route.rs`: `DecodeAnswers`, `AudioAccept`, `route_probe_with` (rule 8 widened, D-562); `route_probe` calls it with `AudioAccept { opus: false }` and `DecodeAnswers { video: decode_supported, opus: false }`. `tests/route_opus.rs`: Opus accepted only with both `accept.opus` and `answers.opus`; refused with either false; rule 1 (`high_res` off) still refuses Opus; every rule's order unchanged for AAC files; `route_probe.rs` unchanged.
2. The WASM binding for the new entry (additive); `pnpm gen:types`.
3. `features.ts`: `opus_audio` (default false). **`features.test.ts`' all-flags literals gain it (F-13; quote before and after).** Root `package.json`: `build:e2e:flags` gains `opus_audio` (DECLARED CHANGE).
4. Media worker: for an Opus track, `AudioDecoder.isConfigSupported({ codec: "opus", sampleRate: 48000, numberOfChannels, ...(description) })` (D-567); call `route_probe_with` with the answers and `accept.opus = FEATURES.opus_audio`.
5. Copy: **`REJECT_AUDIO_CODEC` unchanged** (AQ-1). Per F-4 (A), one **static** line added to `REJECT_CONTAINER`'s and `REJECT_VIDEO_CODEC`'s action ("Save or export it as MP4 with H.264 video."): safe for `rejections.spec.ts`, which reads `messages` at test time; run it on the two-build suite to prove it.
6. DC-23 in TS §41.2 (a new row, its text from §2.8).

**Acceptance.**

- [ ] `cargo test -p offcut-mp4` and `-p offcut-wasm-core` green; Vitest of `config/`, `workers/`, `copy/` green.
- [ ] `rejections.spec.ts` unchanged and green on both builds; F-13's one test change quoted.
- [ ] Commit `V6.4 P244: Opus accepted behind opus_audio (DC-23)`.

---

## Prompt 245 — Opus beyond import: regions, `pcm16`, part copies

**Effort: High.** **Depends on:** P244.

**Objective.** An Opus source works on the long path (sound extraction, cloud windows) and in part copies, sample-exact, **proven with the browser's real decoder** (Vitest runs in Node with no WebCodecs: A-15).

**Read first.** Plan D-565, D-566 (as measured in P243), §14.3; `web/src/workers/media/audio-region.ts` (`decodeAudioRegion`, `writeWholePcm16`, `partAudio`, its `DecodingDeps`), `crates/offcut-mp4/src/remux.rs` (the audio choice, `AAC_PREROLL`, the edit list), `tests/remux.rs` (how a part is checked). **Tooscut:** `workers/audio-render.worker.ts` `SOURCE_PADDING`, `getNeededSourceRegions` (decode from before a point; expected: matches D-565).

**Do.**

1. `audio-region.ts`: Opus decodes with the same pre-roll and the configuration P243 chose; `OPUS_PREROLL_MS = 80` and a Vitest that `AAC_PREROLL_MS >= OPUS_PREROLL_MS`; the decoder-config choice tested with fakes (Vitest).
2. `remux.rs`: accept `Opus` with `dOps` (D-566, with the edit-list or pre-skip adjustment P243 found necessary, if any); everything else still `RemuxError::Codec`. `tests/remux_opus.rs`: parts of `speech_60s_opus.mp4` **and `speech_60s_opus_webm_remux.mp4`** start on a sync sample, hold every audio sample of the range plus the pre-roll, their edit list places the first kept sample at the part's start, and they pass the clip probe.
3. **`web/tests-e2e/opus-audio.spec.ts` begins here** (in `FLAG_SUITES`; P246 adds the rest), with the real worker on `dist-flags/`: a `remux_range` part of `opus_clicks_webm_remux.mp4` over 20-40 s and a region from 30 s, decoded, against the AAC twin (±48 samples): TE-33's part measurement repeated on `remux_range`'s own output (record it in TE-33); `long_12min_opus.mp4` through `writeWholePcm16`: `pcm16` length exact, level within 1 dB (p95) of the AAC version's.

**Acceptance.**

- [ ] `cargo test -p offcut-mp4` green (`remux.rs` unchanged); the Vitest of `workers/media` green; the spec's cases green on the two-build suite.
- [ ] Commit `V6.4 P245: Opus in regions, pcm16 and part copies`.

---

## Prompt 246 — Opus end to end; checkpoint 1; push 1

**Effort: High.** **Depends on:** P245; F-3, F-9.

**Objective.** The tester's kind of file works in the real product; the founder hears it; push 1.

**Read first.** Plan §7.3, §14.3, §18.2 CP 1; `web/tests-e2e/helpers/fixtures.ts` (`dropClip`), `export-creator.spec.ts` (how the 11 checks are run), `web/playwright.config.ts` `FLAG_SUITES`. No Tooscut.

**Do.**

1. `web/tests-e2e/opus-audio.spec.ts` completed per §14.3: on `dist-flags/`: `speech_60s_opus.mp4` **and `speech_60s_opus_webm_remux.mp4`** → ready → export → the 11 checks; **lip-sync:** each export's audio cross-correlated with the same export made from `speech_60s_portrait.mp4` (AAC twin), offset ≤ 5 ms; `rej_opus_surround.mp4` refused; on `dist/`: `REJECT_AUDIO_CODEC` with today's words. Run the two-build suite for this spec and `rejections.spec.ts`.
2. `pnpm --filter web exec vitest run` (full, push 1); `cargo test -p offcut-mp4 -p offcut-wasm-core`.
3. **CP 1** (D-556 format): on the local real stack (flags build with `opus_audio`, V6.3 B7's recipe), drop the tester's file `C:\Users\Mayan\Downloads\Nomis Solutions Vignette [rXl5yfBDzr4].mp4`, process (real Groq; one call) and export; facts: verifier 11/11; audio offset of the export against `ffmpeg -i <source> -vn -ac 1 -ar 48000` cross-correlated (ms); loudness; then 3 yes/no at timestamps. Package `~/v6.4-review/cp1/`. Put it to the founder; record the answer; a change becomes `P246a`.
4. **Push 1.** Read its CI. **No early merge (F-3 B):** the Opus fix reaches production with V6.4's merge; the founder then adds `opus_audio` to `OFFCUT_FEATURES_ON`, and in that release `REJECT_AUDIO_CODEC`'s words change statically to name Opus (AQ-1).

**Acceptance.**

- [ ] `opus-audio.spec.ts` green on the two-build suite; `rejections.spec.ts` green and unchanged.
- [ ] CP 1's answer in the entry; push 1's CI read.
- [ ] Commit `V6.4 P246: Opus end to end, CP 1`.

---

## Prompt 247 — The Director's types and limits

**Effort: High.** **Depends on:** P241.

**Objective.** The types of TS §45.1 exist as D-569 places them, with `ShortSpec` constructible only by `validate_shorts`.

**Read first.** Plan §6, D-569, D-570, D-597; TS §45.1; `crates/offcut-types/src/{assembly.rs,ids.rs,plan.rs,source.rs,lib.rs}` (the named items; the count test's `declared` visit list); `crates/offcut-plan/tests/ui.rs` and `tests/ui/` (V6.3's trybuild pattern). **Tooscut:** `render-engine/src/clip-operations.ts` `findOverlappingClips`, `canPlaceClip` (re-read: touching is not overlapping; feeds S-5 and S-6's tests).

**Do.**

1. `offcut-types/src/shorts.rs` (D-569): the types of §6, serde (`snake_case`), `TS`; `ShortId` generated as a plain `number` (no brand); `ShortSpec` **`Serialize` only**, with private fields, accessors, and a constructor reachable only from `offcut-plan::shorts` (the pattern V6.3 used for `ValidCut`); `DropShortReason` with `Duplicate`. One `v.visit::<T>()` line per generated type in `lib.rs`' `declared` (a non-test edit; the count stays 83).
2. **The V6.4 limits in `shorts.rs`** (generated as `SHORTS_LIMITS`, so `limit_names.len() == 24` is untouched); `MAX_DIRECTOR_PARTS <= MAX_PARTS_PER_SHORT` and `MAX_SHORT_DURATION == MAX_CLIP_DURATION` held by tests.
3. Tests: `shorts_types.rs` (serde round trips of the drafts and plan; `ShortSpec` serializes; `SentenceRange` refuses empty and reversed on read); a trybuild case that `ShortSpec { … }` does not compile outside (INV-25).
4. `pnpm gen:types`; the count test passes **unchanged** (if any literal would change, stop: D-569 said none should).

**Acceptance.**

- [ ] `cargo test -p offcut-types -p offcut-plan` green; generated types clean (`check-gen-clean.sh`).
- [ ] Commit `V6.4 P247: the Director's types and limits`.

---

## Prompt 248 — Part edges by the sound

**Effort: High.** **Depends on:** P247.

**Objective.** A sentence range becomes a source span whose edges lie in silence, never cutting a word, even when the recogniser's times are off (D-571, §9).

**Read first.** Plan §9, D-571, D-594; TS §44.5 "Part edges"; `crates/offcut-plan/src/heard.rs` (how V6.3 found words' edges by the sound), `crates/offcut-text/src/rebase.rs` (words by their middle). **Tooscut:** `audio-engine/src/transition.rs` (the centred window, re-read); `audio-engine/src/effects/noise_gate.rs` `process` (level over a window; expected: not adopted, our 10 ms RMS windows already exist).

**Do.**

1. `offcut-plan/src/part_edges.rs`: `part_span(range, t, profile)` per §9, on a **whole-source `SilenceProfile`** (V6.3's type) and V6.3's `heard.rs` (`quiet_db`, `heard_words`) reused, not copied; the one tight-gap rule; `PART_LEAD`, `PART_TAIL` from `SHORTS_LIMITS`. No `heard.rs` behaviour changes (its tests stay as they are).
2. If P241 found more than 2% of sentences over 25 s (D-594): the Director-side split view, with its tests; else note "not needed (P241: n%)".
3. `tests/part_edges.rs`: the pause fixture's and the reference clip's sound, with recogniser times shifted by **−100 to +100 ms at starts and −90 to +130 ms at ends** (the audit's measured Groq error, A-7): no span cuts a sounding word; spans inside the gaps; a gap under 60 ms takes its quietest window; touching words take their boundary; the first and last sentence of the source clamp to 0 and the duration; **property: `rebase_transcript` over an assembly of such spans holds exactly the ranges' words.**

**Acceptance.**

- [ ] `cargo test -p offcut-plan -p offcut-text` green; `rebase.rs`' tests unchanged.
- [ ] Commit `V6.4 P248: part edges by the sound`.

---

## Prompt 249 — `validate_shorts`, S-1 to S-10 and S-6b

**Effort: High.** **Depends on:** P248.

**Objective.** The only door to a `ShortSpec`, one tested case per rule, near-duplicates caught (AQ-5).

**Read first.** Plan §8.3, D-575, D-578, D-597; TS §45.5; `crates/offcut-plan/src/validate.rs`' V-4 (the digit check, by `grep -n`; P241 named it), `validate_cuts.rs` (structure of a validator with drop reasons), V6.3's filler list (P241 named it). **Tooscut:** `render-engine/src/clip-operations.ts` `isClipsSorted`; `render-engine/tests/clip-operations.test.ts` the overlap cases.

**Do.**

1. `validate.rs`: the digit check becomes `pub(crate)` (**the one change to that file**, D-560; DECLARED CHANGE; its tests unchanged).
2. `offcut-plan/src/shorts.rs`: `ShortsConfig`, `ShortsRejected`, `validate_shorts` in D-578's order with **S-6b** (D-597: normalised word sets, Jaccard ≥ 0.6 → `Duplicate`); S-7 through the `pub(crate)` check; S-10's top-up through a function argument (the rules list) so P250 plugs in.
3. `tests/shorts.rs`: one case per rule (S-1 … S-10, S-6b) plus: a stitched short (claim at 3 min, proof at 8 min) kept; a hook moved first kept; parts touching kept; overlap refused; the same passage said twice at different minutes → the later dropped as `Duplicate`; a label with an unspoken number replaced; 11 shorts → 10; properties (proptest): every kept short's parts are whole sentences, inside the gaps, within the durations, pairwise share ≤ 20% of time and < 60% of words.
4. TS §5 rows.

**Acceptance.**

- [ ] `cargo test -p offcut-plan` green; `validate.rs`' tests unchanged (only its one visibility line changed).
- [ ] Commit `V6.4 P249: validate_shorts`.

---

## Prompt 250 — `shorts_from_rules`

**Effort: High.** **Depends on:** P249.

**Objective.** The offline list: deterministic, honest, never empty when speech exists.

**Read first.** Plan §8.4, D-576; TS §45.6; `crates/offcut-plan/src/from_rules.rs` (style), `offcut-detect`'s entry (by `grep -n`). No Tooscut (none relevant).

**Do.**

1. `offcut-plan/src/shorts_rules.rs` per D-576; wire it as S-10's top-up.
2. `tests/shorts_rules.rs`: `long_12min.mp4`'s fake transcript (P241's JSON; nine identical loops) gives ≤ 5 shorts, **no two sharing ≥ 60% of their words** (S-6b: distinct passages only); a synthetic transcript with planted lists and numbers picks those; ties break by earlier start; the same input twice gives the same plan; every short passes `validate_shorts`.
3. TE-36: time on a synthetic 45-minute transcript (D1); into `experiments.md`.

**Acceptance.**

- [ ] `cargo test -p offcut-plan` green; TE-36 under 2 s or the per-window fallback built.
- [ ] Commit `V6.4 P250: shorts_from_rules`.

---

## Prompt 251 — The request builder (Rust), the prompt, the schema, the size proof

**Effort: High.** **Depends on:** P249.

**Objective.** What the client sends and what the model is asked, built in one place (Rust, D-602) and fixed by snapshots and a size proof at 256 kB (AQ-4).

**Read first.** Plan §8.1, §8.2, D-572 to D-574, D-602; TS §45.2, §45.4; `crates/offcut-plan/src/prompt.rs` (V6.2's system prompt, user message, output schema, by `grep -n`), `tests/catalog_snapshot.rs` (snapshot pattern), `crates/offcut-api-types/src/plan.rs`. No Tooscut.

**Do.**

1. `offcut-api-types/src/shorts.rs` (D-573): the request, response and allowance types, `deny_unknown_fields`; round-trip tests.
2. **`offcut-plan/src/shorts_request.rs`** (D-602): `shorts_request_of(master, profile)` and `sentence_energy(master, profile)` (D-572); tests on a fixture transcript (sentence text, times, pauses, energy z-scores).
3. `offcut-plan/src/shorts_prompt.rs` (feature `prompt`): `SHORTS_PROMPT_VERSION = 1`, the system prompt (§8.2's rules), the user message, the output schema; `tests/shorts_prompt_snapshot.rs` with `@v1` snapshots (new files only; `INSTA_UPDATE` never `always` on another file).
4. **The size proof** (`tests/shorts_request.rs`, D-574): the route's maximum (2,000 sentences, 11,250 English-length words) and the 1,000-sentence 9-character case both serialize under 256 kB; the bytes per sentence printed.
5. The parser of the model's text belongs to the server (P252; A-39), not here.

**Acceptance.**

- [ ] `cargo test -p offcut-plan -p offcut-api-types` green; snapshots new only; the size proof green.
- [ ] Commit `V6.4 P251: the shorts request, prompt and schema`.

---

## Prompt 252 — `POST /shorts`, the allowance, quotas, grants, the parser

**Effort: High.** **Depends on:** P251; F-13.

**Objective.** The route of D-579, D-580 and D-599, everything that can refuse running before the provider.

**Read first.** Plan §10, D-579, D-580, D-599, D-603; TS §45.3, §52; `server/src/plan/{route.rs,quota.rs,spend.rs,parse.rs,provider.rs}` (by function), `server/src/transcribe/route.rs` (the `X-Offcut-Window` header pattern), `server/src/rate_limit.rs` (`RouteGroup`), `server/src/router.rs`, `server/migrations/0002_ai_usage.sql`, `crates/offcut-api-types/src/errors.rs`, `server/tests/{no_media_routes.rs,log_redaction.rs,ai_quota.rs}`. No Tooscut.

**Do.**

1. `server/src/plan/shorts_route.rs`, `shorts_quota.rs` (Free 1, Creator soft 200 / hard 600; **D-599's keyed grant**, written by a conditional insert inside the quota check's transaction; success only), `shorts_parse.rs` (shorts that fail to parse are skipped and counted; zero parsed is `E_PLAN_INVALID`), the allowance route; the header `X-Offcut-Source`; two new `RouteGroup`s; the 256 kB body limit; the deadline and retry; the log line (counts only).
2. `ApiErrorCode` gains `shorts_quota` (D-603): `errors.rs`' `api_error_code_has_18_snake_case_members` 18 → 19 (F-13; quote before and after).
3. `no_media_routes.rs`: DC-15's exception at 256 kB and `READ_BODY` listing `/shorts/allowance` (F-13; quote before and after); `log_redaction.rs` gains the `/shorts` case.
4. `server/tests/shorts_route.rs` and `ai_quota.rs` (extended) per §10.2, with a fake provider; the spend cap refuses; a replayed hash with another duration is counted; two concurrent last requests: one passes.
5. `cargo test -p offcut-server` (with `.env` loaded) — the touched files' tests, then the crate; `cargo test -p offcut-api-types`.

**Acceptance.**

- [ ] Server and api-types tests green; `no_media_routes.rs` and `errors.rs` changed only as F-13 lists.
- [ ] Commit `V6.4 P252: POST /shorts and its quota`.

---

## Prompt 253 — Real calls; checkpoint 2 (the Director on paper); push 2

**Effort: High.** **Depends on:** P252; F-7 (3 videos of 20-30 minutes in `corpus/long/`, AQ-7), F-9; Groq's free tier (AQ-3 revised); a Creator test account on the local stack (a Free account gets one long video a month, so videos 2 and 3 would be refused: A-16).

**Objective.** The prompt meets real long transcripts, through the same request builder the product uses; the founder judges the picks as a viewer; push 2.

**Read first.** Plan §8, §18.2 CP 2, D-556, D-579 (the Vercel check), D-602; V6.3's P220 and P239 entries (real calls; the local real stack). No Tooscut.

**Do.**

1. Transcribe the founder's 3 videos through the product's real path (local stack with the flags build, real Groq on its free tier, a Creator test account; one video at a time; a "busy" pause continued with Continue and its length recorded); read each master transcript out of IndexedDB with the e2e helper `readIndexedDb` (or a `zz_` page script) into `corpus/long/<id>/master.json` (git-ignored, D-596). List each call and its cost.
2. A native `zz_` driver (a Rust example or test, deleted after): 16 kHz mono of each video by ffmpeg → the whole-source `SilenceProfile` → `shorts_request_of` (P251; the same bytes the product will send) → **two** DeepSeek calls each (variance), through the real route (`POST /shorts` on the local API) → `validate_shorts` and `shorts_from_rules`. List each call, tokens, cost.
3. **D-579's check:** Vercel's documented time limit for an external rewrite, and the time of one real `/shorts` call through a local proxy; record both. If the limit is below 75 s, **stop and ask** (the alternatives touch CSP and CORS).
4. **CP 2** (D-556 format) in `~/v6.4-review/cp2/README.md`: per video, each proposed short as text with start-end times, parts, duration, title, reason, and a link that plays the source from its first part; the facts (drops by rule, S-6b duplicates; overlaps; durations); one yes/no per short: "Would you post this moment?" with the recommended answer and why. Put it to the founder; record; prompt changes become `P253a` (with the snapshot change named).
5. Delete the `zz_` driver; `cargo test --workspace` (with `.env`). **Push 2.**

**Acceptance.**

- [ ] Every call listed with its cost; spend within F-9.
- [ ] CP 2's answer in the entry; push 2's CI read.
- [ ] Commit `V6.4 P253: real Director calls, CP 2`.

---

## Prompt 254 — WASM entries and generated types

**Effort: High.** **Depends on:** P249-P251.

**Objective.** The client can call every Director function it needs, typed.

**Read first.** Plan §6 (the web members), D-571, D-572, D-585, D-602; `crates/offcut-wasm-render/src/cuts_api.rs` (V6.3's entry pattern), `web/src/workers/protocol.ts` (additive members), `web/src/workers/media/audio-region.ts` (reading `pcm16` windows), `web/src/workers/audio.worker.ts` (`takeLevel`, how the chain's output is held). **Tooscut:** `workers/compositor-api.ts`, `workers/waveform-api.ts` (how a worker API is typed; expected: ours already is).

**Do.**

1. Render (`shorts_api.rs`): `shortsRequestOf`, `validateShorts`, `shortsFromRules` (all stateless); media: `sourceSilence({ sourceId })` (the whole-source profile, read from `sources/<id>/pcm16.f32` in windows, never whole; about 1 MB out); audio: `adoptVoice({ out48, lvl48? })` (holds them as the chain's output, so `measureProsody` and `takeLevel` give them back as after a chain).
2. Protocol members (DECLARED CHANGE), `pnpm gen:types`.
3. Worker tests with the real WASM where Node can run it (V6.3 B5's `fetch` stub): the three render entries on fixture data; `sourceSilence`'s windowing logic with fakes; `adoptVoice` then `takeLevel` gives `lvl48` back.

**Acceptance.**

- [ ] `cargo test` of the touched crates; Vitest of `workers/` green.
- [ ] Commit `V6.4 P254: the Director's worker entries`.

---

## Prompt 255 — `request-shorts.ts`, the AI switch, the fake

**Effort: High.** **Depends on:** P254, P252.

**Objective.** The client asks for shorts only with the AI switch on (P-15), and always ends with a list.

**Read first.** Plan D-574, D-579, D-580, D-595, D-599, D-603, §11.1's failure kinds; `web/src/usecases/request-plan.ts` (V6.2's request, timeouts, fallbacks), `web/src/usecases/choose-plan.ts` (`reasonNotToAsk`: the switch check to reuse), `web/src/net/api-client.ts` (by function), `web/src/copy/long.ts` and `check-copy-codes.mjs`, `web/tests-e2e/helpers/fake-api.ts` (`plan` option). No Tooscut.

**Do.**

1. `usecases/request-shorts.ts`: **first the AI switch** (D-595, the same check `/plan` uses): off, `ai_plan` off or signed out → outcome `off`, no request, the rules list; else the WASM `shortsRequestOf` (P254; no TypeScript builder: D-602); `prefixHashOf(sourceHashPrefix)`; allowance read; `POST /shorts` with `X-Offcut-Source`, 75 s; outcomes `model | rules(reason)` with reasons `off | unavailable | quota | invalid | timeout | offline | signed_out | too_large` (`too_large`: the built body over 256 kB, never sent). (No analytics yet: P266 adds every V6.4 event at once.)
2. **`E_SHORTS_QUOTA`** (D-603) in the client's error list as P241 decided, with its copy in `copy/long.ts`; `check-copy-codes.mjs` green; if `ERROR_CODES == 29` changes, F-13 (quote before and after).
3. `fake-api.ts`: a `shorts` option (answer, status, delay, and a record of whether any request arrived) and the allowance; additive.
4. Tests: every outcome ends with a plan; **with the switch off no request is made**; the header; the allowance mapping; `too_large`.

**Acceptance.**

- [ ] Vitest of `usecases/` green.
- [ ] Commit `V6.4 P255: request-shorts`.

---

## Prompt 256 — The `shorts` store (structure 4), `shorts-store.ts`

**Effort: High.** **Depends on:** P254.

**Objective.** The list survives a reload; no one's database upgrades with `director` off.

**Read first.** Plan §11.2, D-582; `web/src/persistence/{db.ts,schema.ts,sources-repo.ts,plans-repo.ts}` (the structure-version pattern), `state/source-store.ts`. No Tooscut.

**Do.**

1. `schema.ts`: `SHORTS_STRUCTURE_VERSION = 4`, `SHORT_STORES`, `ShortRow`; upgrade 4 in `UPGRADES`; `SourceStage` gains `directed`, `parts_copied`, `shorts_ready`.
2. `db.ts`: `openShortsDb()` as `openPlansDb()`; `shorts-repo.ts` (put, list by source, update state, remove by source).
3. `state/shorts-store.ts` (zustand): rows, the queue's state, the open short.
4. Tests: upgrade from 1, 2, 3; `VersionError` opens as is; the clip path still opens at 1 (`flags-identity.spec.ts` unchanged).

**Acceptance.**

- [ ] Vitest of `persistence/`, `state/` green.
- [ ] Commit `V6.4 P256: the shorts store`.

---

## Prompt 257 — The source's shorts survive: the sweep, Start over, a cancelled import

**Effort: High.** **Depends on:** P256; F-11.

**Objective.** No clip action deletes the current source's shorts (F-11 A; all three paths of D-581, independent of the flag); a new long video replaces them only after a confirm.

**Read first.** Plan §11.3, D-581; `web/src/usecases/import-clip.ts` (`dismissClip`, `importCancelled`, steps 2-4), `usecases/import-source.ts` (`dropSource`), `persistence/{clips-repo,transcript-repo,edits-repo,plans-repo,render-cache-repo}.ts` (`clear` and per-key removal), `persistence/opfs.ts` (`paths`, `remove`); every caller of `dismissClip` (`git grep`). **Tooscut:** `render-engine/src/video-frame-loader.ts` `disposeLoader`, `disposeAll` (what replacing a source releases; expected: the open short's session is closed first).

**Do.**

1. Step 4's sweep per D-581 (per-clip removal; keep the source's shorts by `short.sourceKey`, whatever the flag).
2. `dismissClip()` on a short: close its session, back to the list, **its folder kept**; on a clip: today's behaviour.
3. `importCancelled()`: remove only its own clip's record and folder (no `clipsRepo.clear()`).
4. `dropSource`: with shorts present, ask first (copy `shorts.replace`), then remove the old source, its rows, its shorts' clips and files.
5. `cancelSource` removes the source's shorts too (D-415's "nothing of it is left").
6. Tests for each path, with shorts and **without (the same calls as today: a test spies them)**.

**Acceptance.**

- [ ] Vitest of `usecases/` green; `import-clip`'s existing tests unchanged; `cancel.spec.ts` green (`pnpm e2e --grep cancel`).
- [ ] Commit `V6.4 P257: the source's shorts survive clip actions`.

---

## Prompt 258 — The `director` flag; source machine states; the directing stage

**Effort: High.** **Depends on:** P255-P257.

**Objective.** After `transcribed`, with `director` on and a job started at the gate, the job chooses the shorts and stores them; every failure ends with a list; an old transcribed source never directs by itself.

**Read first.** Plan §11.1, §2.3, D-582, D-588, D-600; TS §43.8; `config/features.ts` (+ test), `state/machines/source-machine.ts` (+ test), `usecases/run-source-pipeline.ts` (+ test), `usecases/continue-source.ts`, `ui/pages/LongPage.tsx` (the transcript screen). No Tooscut.

**Do.**

0. `features.ts`: the `director` flag (default false; DECLARED CHANGE) and the rule that a build with `director` on and `cuts` off stops, as an unknown name does (D-588); `features.test.ts`' all-flags literals gain `director` (F-13; quote before and after); a test for the rule.
1. The machine: `directing`, `copying_parts`, `preparing_shorts`, `shorts_ready`, their `pause`/`fail`/`cancel`/`restore_*` events (DECLARED CHANGE); tests for every new transition and every refused one.
2. `usecases/direct-source.ts`: `sourceSilence` (the whole-source profile) → `request-shorts` (D-595's switch inside) → `validateShorts` (top-up) → rows "queued" → stage `directed`. `run-source-pipeline.ts` calls it after `transcribed` **only for a job started at the gate** with `FEATURES.director` (D-600); without the flag, the job ends at `transcribed` exactly as today (test).
3. **D-600:** a source a reload finds at `transcribed` stays there; its transcript screen gains "Make shorts from it" (`long.makeShorts`), which shows the gate's allowance line (P266 wires the line; here the button and the path) and then directs.
4. Tests: `direct-source.test.ts` (each `request-shorts` outcome ends with ≥ 1 row or `shorts.empty`; a reload in `directing` resumes without the file); **`run-source-pipeline.test.ts` gains the failure-kind cases** (each ends in a usable list: BP §8A.4's exit line) and the D-600 cases.

**Acceptance.**

- [ ] Vitest of `state/`, `usecases/`, `config/` green; V6.1's source tests unchanged.
- [ ] Commit `V6.4 P258: the directing stage`.

---

## Prompt 259 — Copying the parts; the disk check; asking for the file

**Effort: High.** **Depends on:** P258.

**Objective.** Every short's parts are copied while the file is in hand; after a reload the same file is asked for; the disk is checked first.

**Read first.** Plan D-583, D-593, D-601, D-603; `usecases/prepare-short.ts` (`copyParts`), `usecases/import-source.ts` (the gate's disk check, the same-file check), `workers/media` `remuxRange`, `planPartFiles`. **Tooscut:** `workers/audio-render.worker.ts` `getNeededSourceRegions`' merge (re-read: shorts that share source time still copy separately, TS §44.8).

**Do.**

1. `usecases/copy-short-parts.ts`: `copyShortParts(spec, file, clipId)` taken out of `prepare-short.ts` **without its clip-store calls** (A-21; `prepareShort` keeps them around its own call, so `prepareShort`, `makeShort` and their tests are unchanged in behaviour); writes `ClipRecord.short` with `sourceKey = sourceId`.
2. The copying stage: the disk check (D-593: from `planPartFiles`' spans × bytes per ms, plus the per-short audio and the posters) → each short in order → row "copied"; a failed copy is **`E_SOURCE_PART_COPY`** on that short only (D-603; copy in `copy/long.ts`; `check-copy-codes.mjs` green); `awaiting_file` after a reload; a different file refused (V6.1's copy); **"Continue with the shorts already kept"** (D-601) drops the uncopied rows and goes on.
3. `stitched.spec.ts` must stay green (run it on the flags build: `pnpm build:e2e:flags`, `pnpm e2e:media:flags --grep stitched`).
4. Tests: order, no clip-store call during copying, the disk amount, a failed copy, resume after reload with and without the file, D-601.

**Acceptance.**

- [ ] Vitest of `usecases/` green; `stitched.spec.ts` green; `assembly_readers.rs` green.
- [ ] Commit `V6.4 P259: copying the parts`.

---

## Prompt 260 — Preparing shorts one at a time, quietly; pause and resume

**Effort: High.** **Depends on:** P259; F-5.

**Objective.** Each copied short becomes ready in list order, one at a time, without the file, sending no clip events and no toasts; a failure stays on its card.

**Read first.** Plan D-583, D-584, D-588, D-598; `usecases/prepare-short.ts` (`fromParts`, `restartShort`, `runShort`), `usecases/pipeline-steps.ts` (`processPrepared`, its events), `usecases/choose-plan.ts` (`planFellBack` and its toasts), `state/clip-store.ts` (who listens to `ready`). **Tooscut:** `workers/audio-render.worker.ts` the loop after `waitForAck` (one job, acknowledged, then the next; expected: adopted as the queue's shape).

**Do.**

1. `prepareCopied(clipId)` (D-583): the master from `masterTranscripts` when `sourceKey` is a `SourceId`. **`cutsOn()` is not changed** (D-588: the build rule of P258 already makes it true).
2. **D-598:** a `background` run option threaded through `processPrepared` and `choose-plan.ts` (default: today's behaviour): no toasts, no `pipeline_done`/`stage_timing`/`plan_result`; DECLARED CHANGE; a test proves a clip's run sends exactly today's events.
3. `usecases/prepare-shorts.ts`: the queue (one at a time; background runs; close the session and release audio between shorts; row states; Retry per failed short; pause at a boundary per F-5 A (2026-11-26: after the current short; "Back to all shorts" resumes); resume); stage `shorts_ready` when none is queued.
4. Tests: order; a failure in the third short leaves the others ready; pause mid-queue waits for the current one; a reload resumes from the first not ready; no toast and no clip event from a queued short.

**Acceptance.**

- [ ] Vitest of `usecases/` green; `prepare-short.test.ts` and `run-pipeline.test.ts` unchanged.
- [ ] Commit `V6.4 P260: preparing shorts`.

---

## Prompt 261 — Posters

**Effort: Medium.** **Depends on:** P260.

**Objective.** Each ready short has a small poster, drawn as the export draws.

**Read first.** Plan D-586; `web/src/workers/render/preview-job.ts` `styleThumbnails` (the pattern to follow); `persistence/opfs.ts` (`sources/<id>/thumbs/`). **Tooscut:** `workers/compositor.worker.ts` `captureThumbnail`; `workers/compositor-api.ts` `captureThumbnail` (render, scale in the worker, JPEG; expected: adopted, our frame and our size).

**Do.**

1. `drawPoster({ atMs, width })` in the render worker, following `styleThumbnails`' drawing **with its own `OffscreenCanvas`** (no preview canvas exists during background preparation) and no restore step, then `convertToBlob({ type: "image/jpeg", quality: 0.8 })`; `usecases/short-poster.ts` writes it before the session closes; row `posterPath`.
2. Vitest for the path, the size and the call order (WebGPU drawing is proven in P268's spec, where posters must be present: A-15).

**Acceptance.**

- [ ] Vitest green.
- [ ] Commit `V6.4 P261: posters`.

---

## Prompt 262 — `open-short.ts`; Back to all shorts; push 3

**Effort: High.** **Depends on:** P260, P261.

**Objective.** A prepared short opens in the editor without redoing its work, and closing it releases everything.

**Read first.** Plan D-585, §12; `usecases/pipeline-steps.ts` (`processPrepared`: its first step, `takeLevel`, its writes and events), `persistence/{opfs,transcript-repo,edits-repo,plans-repo}.ts` (`lvl48.f32`), `usecases/choose-plan.ts` (the stored-plan path and the switch). **Tooscut:** `render-engine/src/video-frame-loader.ts` `disposeLoader` (re-read: what closing releases).

**Do.**

1. `processPrepared` gains the **`opened: true`** option (D-585; DECLARED CHANGE): no writes (`out48`, `prog48`, transcript, edit) and no clip events; default: today's behaviour (a test proves a clip's run unchanged).
2. `usecases/open-short.ts` per D-585: `adoptVoice({ out48, lvl48? })` from the stored files, then `processPrepared(…, { opened: true })` with the stored edit and plan (the stored plan under `choose-plan.ts`' switch rule); "Back to all shorts" (close session, release audio, resume the queue).
3. Vitest (`open-short.test.ts`): the calls made, in order; `lvl48` given back by `takeLevel`; no plan request and no chain call; nothing written; no clip event. **The real equality** (plan, `TimeMap`, `prog48` hash before and after opening) is P268's spec, with real workers (A-8, A-15).
4. `cargo test --workspace` (with `.env`), full Vitest. **Push 3.**

**Acceptance.**

- [ ] `open-short.test.ts` green; full Vitest and workspace green.
- [ ] Commit `V6.4 P262: open a short`; push 3's CI read.

---

## Prompt 263 — The shorts page and card; checkpoint 3 (list and copy)

**Effort: Medium.** **Depends on:** P262.

**Objective.** The list a person sees (§1.3 steps 3-5), in the product's style.

**Read first.** Plan §1.3, §13; `ui/pages/LongPage.tsx`, `ui/components/{SourceProgress,SourceTranscript}.tsx`, `ui/styles/long.module.css`, `copy/long.ts`. No Tooscut.

**Do.**

1. `copy/shorts.ts` (§13's drafts); stage lines in `copy/long.ts`.
2. `ShortsPage.tsx` (or a section of `LongPage` by state), `ShortCard.tsx` (+ CSS module): poster, title, length, parts, reason, "Picked without AI", Keep/Delete/Restore/Open, preparing and failed states; the stage progress lines; **"Keep this tab open" until preparing ends** (PS L3; A-35), and, from the end of copying, the separate note "the original file is no longer needed"; "Continue with the shorts already kept" (D-601) and "Make shorts from it" (D-600) where they apply.
3. Tests (component), axe on the page at 0 violations.
4. **CP 3** (D-556's format, A-37): captures at 1280×800 and 390×844; **one yes/no per string** ("Keep 'Choosing shorts'?") with the recommended answer, or an A/B where two wordings compete; put to the founder; changes become `P263a`.

**Acceptance.**

- [ ] Vitest of `ui/` green; axe 0.
- [ ] CP 3's answer (list part) in the entry.
- [ ] Commit `V6.4 P263: the shorts page, CP 3`.

---

## Prompt 264 — The parts list; removing a part as an edit

**Effort: High.** **Depends on:** P263; F-10.

**Objective.** A short's parts can be removed and restored instantly, with captions, cuts and undo intact.

**Read first.** Plan D-587; `crates/offcut-types/src/edit.rs` (`EditState`, how `cut_restores` was added), `crates/offcut-wasm-render/src/cuts_api.rs` (`build_time_map`), `crates/offcut-plan/src/timemap.rs` (`build`, `BuildInput`, the grid snapping, `snap_word`, `NoQuietJoin`), V6 CL's P239a entry (why `Words` cuts went unplaced), `usecases/edit-cuts.ts`, `ui/components/{CutsSection,CutsList}.tsx`. **Tooscut:** `render-engine/src/clip-operations.ts` `linkClips` (re-read: naming what an edit changes; expected: we name a part by its index in the short's fixed assembly).

**Do.**

1. `EditState.part_removals` (D-587; DECLARED CHANGE), threaded through `scene_api.rs`' edit input with `serde(default)`; left out when empty (a V5 edit and a V6.3 edit hash unchanged: test).
2. **`timemap::build_with_removals(input, removed)`** (new; `build`, `BuildInput` and their tests untouched): each removal's two edges snapped inside that join's silence on the 30 fps grid, **searching toward the removed part** (points inside the removed part's words allowed, as `snap_word` allows them in a removed filler), the kept side keeping its clearance. New `tests/timemap_removals.rs`: **every part of every fixture short is removable and none ends `NoQuietJoin`**; restoring gives back the map without the removal; `timemap_identity.rs`, `timemap_build.rs`, `heard_cuts.rs` unchanged.
3. `build_time_map`'s WASM input gains an optional `removedParts` that calls `build_with_removals` (additive).
4. `usecases/edit-parts.ts` (`removePart`, `restorePart`, at least one kept) through `review-update.ts`; undo/redo.
5. `PartsList.tsx` in `CutsSection` for shorts only; "What we changed" counts removed parts.
6. CP 3 continued: captures of the parts list; one yes/no per string; the founder's answer.

**Acceptance.**

- [ ] `cargo test -p offcut-types -p offcut-plan -p offcut-wasm-render`, Vitest green; frozen tests unchanged (no `BuildInput` literal changed).
- [ ] Commit `V6.4 P264: the parts list`.

---

## Prompt 265 — Export kept shorts; the folder or a click per short

**Effort: High.** **Depends on:** P262; F-6; AQ-6.

**Objective.** The kept shorts export one after another, counted with one confirm, delivered without Chrome's multiple-download prompt, with one export on disk at a time.

**Read first.** Plan D-589, D-590; `usecases/start-export.ts` (`startExport`, `renderAndDeliver`, `deliver` at about line 208, the sweep at about 318, the `confirm_last` gate and `lastConfirmed`), `state/export-store.ts`, `copy/messages.ts` (export lines). **Tooscut:** `render-engine/docs/DESIGN.md` "Key Design Decisions" (streaming to a `FileSystemWritableFileStream`) and "Backpressure management" (expected: the folder write adopted; our export already streams to OPFS).

**Do.**

1. **`start-export.ts` gains a `deliver` option** (D-590; DECLARED CHANGE; a few lines, the file stays under 700): `download` (today's anchor, the default), or a function given the finished `File`; `usecases/export-delivery.ts` holds the two batch deliveries: save into a folder, or wait for a click. `export-creator.spec.ts` and `export-free.spec.ts` unchanged.
2. `platform/save-folder.ts`: `chooseFolder()` (`showDirectoryPicker`, mode `readwrite`), `saveInto(folder, name, file)`; feature-detected.
3. `usecases/export-shorts.ts` per D-589: one confirm for a Free batch (`shorts.export.confirmFree`), passed to every export as `lastConfirmed`; open → export → deliver → close; **with no folder, the batch pauses after each export on one "Download short n of m" button (AQ-6), and only after the click does the next export start**; skip on failure; summary.
4. Tests: order; the Free confirm shown once and no `confirm_last` stall; the Free stop at 0; a failure skipped; the folder path; the click-per-short pause (the next export waits for the click); one export on disk at a time. (`export_done.from_short` comes with P266's analytics.)

**Acceptance.**

- [ ] Vitest green; `export-creator.spec.ts`, `export-free.spec.ts` unchanged and green (`pnpm e2e:media --grep export`).
- [ ] Commit `V6.4 P265: export kept shorts`.

---

## Prompt 266 — The gate's allowance line; out of grant; analytics

**Effort: Medium.** **Depends on:** P255, P258; F-12, F-13.

**Objective.** The limit is stated before the work; a Free user out of long videos chooses; the E-13 events exist.

**Read first.** Plan D-591, D-592, D-595, D-598, D-600; `ui/components/SourceGate.tsx`, `usecases/import-source.ts` (the gate), `crates/offcut-api-types/src/analytics.rs` (`table.len() == 21`, `SAMPLES`), `server/src/analytics/` (allowlist). No Tooscut.

**Do.**

1. The gate's line (D-591): the allowance, "already counted", or F-12 A (2026-11-26: "Upgrade" or "Pick shorts without AI"); **with the AI switch off, `shorts.gate.switchOff`** (D-595); the same line before "Make shorts from it" (D-600); the rules path when chosen ("Picked without AI" on every card).
2. Events `long_source_accepted`, `source_stage_timing` (new stages, including the queue's `preparing_shorts` per short, D-598), `director_result` (outcome including `off`; `dropped_by_reason` including `duplicate`), `short_action`, and `export_done.from_short` (from `export-shorts.ts`); server allowlist additive; `analytics.rs`' `table.len()` and `SAMPLES` grow (F-13; quote before and after).
3. Tests (gate states; events' shapes; no free text in any property).

**Acceptance.**

- [ ] Vitest, `cargo test -p offcut-api-types` and the server's analytics tests green.
- [ ] Commit `V6.4 P266: the gate's allowance and the analytics`.

---

## Prompt 267 — Resume at every stage; `director` in the flags build; DC-24

**Effort: High.** **Depends on:** P258-P266; F-13.

**Objective.** A reload at any stage continues correctly; the flags build runs the Director; the two long specs stay as proofs of V6.1's path.

**Read first.** Plan §2.3, DC-24; `web/tests-e2e/{route-long,long-resume}.spec.ts`, `helpers/long-windows.ts`, `usecases/dev-faults.ts` (`startWithoutCuts`), root `package.json`. No Tooscut.

**Do.**

1. Dev hook `directorOff()` (dev builds only): it writes a **`sessionStorage`** key that the source job reads when it reaches `transcribed`, so the next jobs end there **even across the `page.reload()` calls `long-resume.spec.ts` makes mid-job** (A-12; an in-memory store would be lost). A test reloads mid-job and checks it still holds.
2. `build:e2e:flags` gains `director` (DECLARED CHANGE); `route-long.spec.ts` and `long-resume.spec.ts` gain their one line each (DC-24; quote before and after); DC-24 in TS §41.2.
3. `web/tests-e2e/long-shorts-resume.spec.ts`: a reload in `directing`, `copying_parts` (asks for the file; another file refused), `preparing_shorts`, and with the list shown.
4. Run the two-build suite for `route-long`, `long-resume`, `long-shorts-resume`, `flags-identity`.

**Acceptance.**

- [ ] The four specs green on the two-build suite; DC-24's lines quoted.
- [ ] Commit `V6.4 P267: resume at every stage, director in the flags build`.

---

## Prompt 268 — `long-to-shorts.spec.ts` and the Opus long case; push 4

**Effort: High.** **Depends on:** P267.

**Objective.** The Director's whole path proven end to end on the fixture, API up and down.

**Read first.** Plan §14.3; `helpers/{long-windows,fake-api,cuts}.ts`, `stitched.spec.ts` (how exports are checked against a duration). **Tooscut:** `tests/transition-videos.test.ts` (fixture approach, re-read).

**Do.**

1. `helpers/shorts.ts` (the fake `/shorts` answer for `long_12min.mp4`: 6 shorts of distinct passages, two stitched across loops).
2. `long-to-shorts.spec.ts` per §14.3 (in `FLAG_SUITES`; kept short for the test-time budget, A-44): the main case exports **2** kept shorts (11 checks each), **proves posters present** (A-15) and **opening equality** (plan, `TimeMap`, `prog48` hash: D-585, A-8), removes a part and exports at the shorter duration, shows the Free count line, and reloads without the file to open a short; separate cases **stopping at the list**: `/shorts` down → the rules list, marked; **AI switch off → no `/shorts` request reaches the fake** (D-595); `long_12min_opus.mp4`.
3. Full Vitest; `pnpm e2e`; the media-flags runs of the long specs. **Push 4.**

**Acceptance.**

- [ ] `long-to-shorts.spec.ts` green; every FLAG_SUITES long spec green.
- [ ] Commit `V6.4 P268: long-to-shorts`; push 4's CI read.

---

## Prompt 269 — The real product on a real long video; checkpoint 4

**Effort: High.** **Depends on:** P268; F-7, F-9.

**Objective.** The founder uses the real product on a real long video; timings and quality facts are measured.

**Read first.** Plan §16.1 (TE-34, TE-35, TE-17), §18.2 CP 4, D-556; V6.3's P239 entry (the local real stack). The `video-review` skill and `offcut-lab` (`splices.py`, `analyze.py`). **Tooscut:** `tests/video-frame-loader.test.ts` "performance" cases (how timings are stated).

**Do.**

1. Local real stack, flags build (`director`, `cuts`, `opus_audio`), Groq on its free tier (AQ-3 revised; record the tier, and the time paused "busy" apart from working time, with TE-34; state every stage also per minute of source), one of the founder's videos (20-30 min, AQ-7): run to the list; stage timings (TE-34); part copies (TE-17); open three shorts; export five (one into a chosen folder, one batch with no folder: the click per short).
2. TE-35: `splices.py` and listening at every part edge and join of the exports; caption sync; loudness per part.
3. **CP 4** in `~/v6.4-review/cp4/README.md`: facts first; then one yes/no per short at timestamps and "which would you post first?" with recommendations. Record; changes become `P269a`.
4. Every real call listed with its cost.

**Acceptance.**

- [ ] TE-34, TE-35, TE-17 recorded; CP 4's answer in the entry.
- [ ] Commit `V6.4 P269: the real product, CP 4`.

---

## Prompt 270 — TE-19 on the labelled set; checkpoint 5

**Effort: High.** **Depends on:** P269; F-7 (≥ 10 videos of 20-30 minutes with marked moments: AQ-7, AQ-8), F-8, F-9. **Runs over two days** (about 250 minutes of audio is over a test account's 3 hours a day and Groq's free hour), at most 3 videos an hour, reusing P253's transcripts; commit at a clean point after day 1 if needed (`P270` then `P270b`).

**Objective.** The Director's quality is measured against the founder's own judgement; the model and prompt are chosen.

**Read first.** Plan §16.1 TE-19, §18.2 CP 5; TS §53.1 TE-19; PS E-13. No Tooscut.

**Do.**

1. For each video: master transcript (real path; reuse P253's where present), the request, the two candidates (F-8), `validate_shorts`; also the overlap of each short with the founder's marked moments (a fact, not the verdict).
2. **CP 5** (blind; **the founder rates moments, not renders**, A-38: a landscape source's render is centre-cropped until V6.5): per short, its text, its times and a link that plays the source from its first part; per video, the two candidates' lists unlabelled as A/B; one yes/no "postable?" per short; then the tally per candidate; the recommendation. Record; the chosen model in the server's configuration default only if the founder says so (configuration is the founder's: the agent changes no deployed setting); prompt changes become `P270a` with their snapshots.
3. `experiments.md` TE-19: the table, the pass line, the decision.

**Acceptance.**

- [ ] TE-19 recorded; the founder's decision in the entry; spend within F-9.
- [ ] Commit `V6.4 P270: TE-19, CP 5`.

---

## Prompt 271 — Copy-back, the full runs, PR ready; push 5

**Effort: High.** **Depends on:** all.

**Objective.** The specs say what was built; every suite is green; the PR is ready for the drills and the founder.

**Read first.** Plan §20, §21; every entry from 134. No Tooscut.

**Do.**

1. Copy-back per §21 (each changed promise keeps a "Was" note); TS §5 rows; TS §53.4 (Tooscut ideas adopted in V6.4); TS §45's note removed.
2. Full runs: `cargo test --workspace` (with `.env`), full Vitest, `pnpm e2e`, `pnpm e2e:media` (keyed `build:e2e`), `pnpm e2e:media:flags`; counts against Entry 133's.
3. Plan §20 ticked as far as it goes. **Push 5**; read the CI; the PR stays draft until the drills close (the founder marks it ready).

**Acceptance.**

- [ ] All suites green; counts not below Entry 133's.
- [ ] Commit `V6.4 P271: copy-back and full runs`; push 5's CI read.

---

# Quality drills (plan §19) — after P271, before the merge

**Effort: High each.** One drill per session, each `V6.4 QT<n>: <title>` with its entry. **Each drill takes its material, metric and pass line from plan §19's table** (no drill runs without them). For each drill: measure (offcut-lab and the `video-review` skill), change one thing, A/B, ask the founder only viewer questions (D-556), commit what is better; **at most 3 iterations**, then, if the pass line is still not met, a written proposal and a stop on that drill. A drill that passes on its first measurement is recorded and closed with no change. Autonomy as V6.3's drills: small and medium obvious fixes without asking; a promise change, a big refactor, an existing-test change beyond the plan, or spend beyond F-9: a proposal and a stop on that thread. Order: part edges → endings → hooks → stitches → lengths → duplicates → titles (with the card title vs the hook title, A-29) → captions at joins → fillers (V6.3 QD-5) → posters → rules list → Opus. The drills end with a verification entry (as Entry 130) listing each drill's measurement against its pass line.

**After QT-1 (F-16, plan §19.1): QT1 to QT6 run first**, as prompts (below), in batches QT-2, QT-3 and N4. Each holds one decision of §19.1 and its pass line, and each is its own commit `V6.4 QT<n>: <title>`, with its entry. The remaining drills of §19's table follow QT6 in their order. For every QT prompt: the material is QT-1's 12 videos (`corpus/long/`, the stored transcripts) and its kit (`~/v6.4-review/qt1-kit/`: the replay driver, `resegment.py`, `join_check.py`, `make_pack.py`, `gen_review.py`; outside the repo, never staged). Spend is inside F-9's $3, with the pre-flight setting each batch's cap. The existing tests that may change are **only** those §19.1 names for that decision, each quoted before and after.

---

## Prompt QT1 — Sentences split near the middle; Groq's missing punctuation

**Effort: High.** **Depends on:** P271, F-16.

**Objective.** No transcript falls apart into one-word sentences, and the reason Groq drops punctuation on some videos is known (D-604, D-605).

**Read first.** Plan §19.1 D-604, D-605; `crates/offcut-text/src/sentences.rs` (`segment_sentences`, `split_long`, their tests); how the cloud path builds Groq's request (`git grep -n "prompt\|response_format" -- crates/offcut-api`); QT-1's `resegment.py`.

**Do.**

1. Establish whether sentences are stored with a transcript or derived on read (`git grep -n "segment_sentences("`). **If they are stored, stop and ask**: the change would reach stored transcripts.
2. `split_long` per D-604: a ≥ 250 ms gap first; then a word ending in `,` `;` or `:` nearest the middle; then the middle; no piece under 8 words. New unit tests cover the touching-times case (all gaps 0), the comma case and the 8-word floor. `split_long`'s existing tests change only as needed, each quoted.
3. Measure on the 12 videos' stored words: one-word sentences per video, before and after. The product's sentences must equal `resegment.py` (updated to the rule) on 4 videos.
4. D-605: transcribe hk-0v1 and hk-Qcuo again (free tier; AQ-3's limits), once with today's request and once with the fixed punctuated `prompt`; check us-f1N as the control. The pre-flight asks whether to ship it if D-605's three conditions hold. Ship or record as answered.

**Stop and ask.** A golden or any test outside D-604/D-605's list moves; sentences are stored; Groq's terms or behaviour make the `prompt` field send anything but Offcut's fixed sentence.

**Acceptance.**

- [ ] One-word sentences ≤ 1% on each of the 12 videos (before/after table in the entry); the 4-video equality.
- [ ] D-605 measured (sentence ends per 100 words, word drift, language), and shipped or recorded.
- [ ] `cargo test -p offcut-text` and the tests of every crate that calls `segment_sentences`; gate ok; commit `V6.4 QT1: sentences split near the middle`.

---

## Prompt QT2 — `/plan` sees the speaker's pauses

**Effort: High.** **Depends on:** QT1.

**Objective.** A short's pause removal works on Groq's touching word times (D-606).

**Read first.** Plan §19.1 D-606; `web/src/usecases/pipeline-steps.ts` around `heardTranscript`; where a short's `/plan` request is built (`git grep -n "requestPlan\|/plan" -- web/src/usecases`).

**Do.**

1. The short's `/plan` request takes the heard word times (the same `heardTranscript` output the cuts path uses), computed once per short and reused. Same fields; a Vitest case proves the request carries the heard times, with no recogniser times.
2. Measure: the 12 videos' shorts with real `/plan` calls (about $0.25). Count shorts with ≥ 3 pause cuts and a one-segment map, and the share removed, before (QT-1) and after.

**Stop and ask.** The heard times would need a new request field or a server change.

**Acceptance.**

- [ ] 0 shorts with ≥ 3 pause cuts and a one-segment map; the 17's median share in 2-4%.
- [ ] Tests of the changed modules; gate ok; commit `V6.4 QT2: /plan sees the speaker's pauses`.

---

## Prompt QT3 — The "Export kept shorts" stall

**Effort: High.** **Depends on:** P271. **Before the merge.**

**Objective.** Batch export into a folder never stalls, and exporting again after a reload works (D-607).

**Read first.** Plan §19.1 D-607; `web/src/usecases/export-shorts.ts` (`runBatch`), `open-short.ts`, `start-export.ts`; QT-1's `qt1/evidence/stall-driver.log` and `stall-card3-1.png`.

**Do.**

1. Reproduce with QT-1's replay driver (no spend), with breadcrumbs at each await in `runBatch`. Find the await that never settles and the 3-second failure after a reload.
2. Fix the cause. A timeout that only hides it is not a fix. A Vitest case with fakes reproduces the cause and passes. Keep any breadcrumb that stays as a development-only log.
3. 5 runs in a row of all 8 shorts on us-f1N into a folder; the editor's own Export once.

**Stop and ask.** The cause lies in the render session or the worker protocol in a way that changes a stored format or a frozen file (§2.8).

**Acceptance.**

- [ ] 5/5 runs: 8 exported, 0 stalled, 0 failed; a re-export after a reload exports.
- [ ] The cause stated in the entry; the Vitest case; `pnpm e2e:media` for the export specs (keyed build); gate ok; commit `V6.4 QT3: the batch export stall`.

---

## Prompt QT4 — Endings that finish the thought; about 45 s; the last part's tail

**Effort: High.** **Depends on:** QT1.

**Objective.** A hooked viewer gets the end of the thought; shorts run about 45 s (the founder, F-16; D-608).

**Read first.** Plan §19.1 D-608, D-571, D-575, D-578; `crates/offcut-plan/src/shorts_prompt.rs` (`AIM_SECONDS`, rule 2) and its snapshot test; `validate_shorts` and `part_edges` (`git grep -n "fn part_edges\|fn validate_shorts"`); `PART_TAIL` in `offcut-types/src/shorts.rs`.

**Do.**

1. (a) The finish-the-thought extension inside `validate_shorts`, after D-571's spans and before S-6. It extends by whole sentences up to a statement end, within `FINISH_MAX` = 75 s, `MAX_SHORT_DURATION` and S-6. Unit tests: a trailing connective, a missing full stop, a trailing question answered by the next sentence, the cap reached (short kept as it was), and a collision with another short.
2. (b) `AIM_SECONDS` to (40, 60) and the "finish the thought" wording; the snapshot to `@v2`, quoted.
3. (c) `LAST_PART_TAIL` = 250 ms on the last part only, bounded by the next word's sound. `part_edges`' tail tests change only as needed, each quoted.
4. Measure on the 12 videos (real Director calls with the server's own request; replay for the rest): the length distribution, unfinished endings, and the tail P50/P10 against QT-1. Put tar-CPDU's "hero" short and us-f1N's "washout" short into blind pairs. At most 3 iterations (D-608).

**Stop and ask.** The extension needs the speaker's identity to be right (that is V6.5's speaker turns); a golden moves.

**Acceptance.**

- [ ] Median 40-55 s, none under 15 or over 90; tail P50 ≥ 0.24 s, ≤ 3/30 under 0.18 s; the two pairs judged.
- [ ] Tests of `offcut-plan`, `offcut-types` and the callers; gate ok; commit `V6.4 QT4: endings that finish the thought`.

---

## Prompt QT5 — A leading connective trimmed at the hook (T1); push 6

**Effort: High.** **Depends on:** QT1, QT4.

**Objective.** "And/But/So/Because/Also" no longer open a short where the sound allows a clean start, and no hook gets worse (D-609).

**Read first.** Plan §19.1 D-609, D-571; QT-1's gap report §7 (T1, and why its render failed: the word-cut path); the spans code from QT4.

**Do.**

1. The trim: the first part's span starts after the closed-list word when D-571's heard edge is clean (the word's sound ends before the next word begins). Captions and the hook title start at the next word. Unit tests: a trimmed opener, an untrimmable one (touching sound), and a word outside the list.
2. Render the 17 openings (QT-1's list) and build blind pairs against the baseline (2 fresh judges). Revert on D-609's line.
3. Batch end: the runner's §4 runs; **push 6**; read the CI.

**Stop and ask.** The trim would need the word-cut path (fillers on, V-7) rather than the span.

**Acceptance.**

- [ ] The pairs' verdicts in the entry; T1 kept or reverted per D-609.
- [ ] The batch-end runs green; push 6's CI read; commit `V6.4 QT5: a leading connective trimmed at the hook`.

---

## Prompt QT6 — Round 2: the 12 videos again, measured (overnight N4)

**Effort: High.** **Depends on:** QT5.

**Objective.** The founder judges finished shorts with QT1-QT5 in, against QT-1's baseline (D-610).

**Read first.** Plan §19.1 D-610; QT-1's kit and `gen_review.py`; D-556 (the founder's checkpoint format: facts first, then only viewer questions, each with a recommended answer).

**Do.**

1. The 12 videos through the real product (real Director and `/plan` calls, about $0.50; Groq only if QT1 shipped D-605). Export every short.
2. Measure with QT-1's tools: one-word sentences, one-segment maps, lengths, tails, unfinished endings, part edges and joins.
3. Build `~/v6.4-review/qt2/review/round2.html`: endings 20; joins by ear (QT-1's 14 plus the new edges); blind pairs, baseline against round 2 (≥ 10); the facts first. Commit the entry, "round 2 answer pending".

**Acceptance.**

- [ ] Every short rendered and on the page; the measurements against each pass line in the entry.
- [ ] Commit `V6.4 QT6: round 2 (answer pending)`.

---

# Close — merge, live checks, tag

**Effort: Medium.** **Depends on:** the drills; the founder's "merge".

1. The founder marks the PR ready and merges (or tells the agent to). Watch the `main` run (`ci`, `e2e-media`, `deploy-api`, `deploy-web`); one re-run if known issue 11 strikes.
2. Live checks: `/api/v1/healthz` version; the live bundle's flags object (`director:!1`; `opus_audio` as the founder set it; match `,director:` exactly); `check-headers`; the deploy smoke.
3. At the founder's word: annotated tag `v6.4` ("V6.4: The Director (and Opus audio)"), pushed.
4. Closing entry: the merge, the run, the checks, the tag, what stays open (`opus_audio` on in production with `REJECT_AUDIO_CODEC`'s words changed in that release, AQ-1; `director` + `cuts` on in production after the alpha and open item 35, AQ-2, with no transcription-tier condition, AQ-10; open items 24, 27; AQ-9's alternative-provider report).
