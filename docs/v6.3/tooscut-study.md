# Tooscut study for V6.3 (P214, 2026-11-18)

What V6.3 learns from `old_project_study_editor/` (Tooscut, Elastic License 2.0, outside this repository), read once in P214 so later prompts start from it. **TS §53.4 binds:** ideas only, in our own words; no code, struct, constant or test of Tooscut is copied or translated, and names below only say where an idea was read. Each later prompt still reads its named routines itself and records adopt or not in its entry; this note is the map.

**Tooscut's model in one paragraph.** A timeline of clips on tracks. A clip has a timeline start, a duration and an in-point into its source; clips on one track never overlap except the two halves of a cross-transition; clips are kept sorted by start so a binary search finds what is visible at a time; a video clip and its audio clip can be linked so an edit moves both. Export decodes per source in time order and renders frames in workers; audio is decoded in windows into a bounded per-source PCM buffer and mixed in WASM. **Ours differs at the root:** a short is one virtual clip (TS §44); its parts play in any order on one continuous clock, the `Assembly` alone knows where each moment sits in the source, and everything downstream sees an ordinary clip.

---

## Setup — `render-engine/docs/DESIGN.md`: Clip System, Cross Transitions, Export Pipeline

- **Problem.** How a timeline of clips maps to sources, how two clips blend at a boundary, how export streams frames and audio to disk.
- **Ideas.** In-point plus timeline start plus duration is the whole mapping. A cross-transition is a pair of ids and a duration centred on the boundary, during which both are visible. Export streams encoded output with a bounded encoder queue and closes each bitmap as soon as it is uploaded.
- **For us.** The mapping idea is what `Assembly::to_source` is, without tracks; the centred blend is D-510; the export pipeline is ours already (V5).

## P213 — `workers/frame-renderer.worker.ts`: profile data and its reset

- **Problem.** Telling the caller what a worker spent its time on.
- **Idea.** Counters summed per batch, pulled by the caller and reset at each pull; nothing returned when there is nothing to report.
- **For us.** Not adopted for the card (a store the use-case pushes to); the "absent when nothing to report" shape is what `planning` follows. The summed-stage idea returns in P231 (D-515).

## P215 — `clip-operations.ts`: split, trims, overlap, placement, sorted order; their tests; DESIGN "Clip Structure", "Sorted Clips Invariant", "No Overlapping Clips on Same Track"

- **Problem.** Keeping a list of time spans valid through every edit.
- **Ideas.** A split at a time inside a clip makes two clips whose in-points continue each other; a split at the very start or end is refused. A trim shifts the in-point by the same amount as the start, and a trim that would leave zero or negative length is refused. Two spans overlap only if each starts before the other ends: **touching is not overlapping**, and the tests pin that edge. Validity is checked by a pairwise scan; order is kept by sorting after every edit.
- **Edge cases their tests cover.** Split exactly at start or end (refused); trims to zero (refused); touching neighbours (allowed); overlap excused only for a cross-transition pair.
- **For us.** Adopted: the touching edge and refusal of empty spans (D-532, `from_parts`). Not adopted: sorting (our parts are in play order, out of source order by design) and validating on each edit (an `Assembly` is checked once, at construction and on read, D-536).

## P216 — `audio-render.worker.ts`: needed source regions; `video-frame-loader.ts`: the loader manager

- **Problem.** Which part of which source a stretch of the timeline needs; one reader per file.
- **Ideas.** For a window of timeline time, each clip overlapping it gives a source range (in-point plus the offset into the clip, times speed), widened by a small padding and clamped to the source; ranges of the same source merge into one. Readers are cached by asset id and disposed explicitly.
- **For us.** Adopted as `plan_part_files`: widen each part by the handle, clamp to the source, merge what touches or overlaps, one file per merged span. The loader cache waits for P230 (one session per part file).

## P217 — `clip-operations.ts`: link and unlink; DESIGN "Linked Clips"

- **Problem.** An edit must name what it changes so related things change together.
- **Idea.** Links are mutual ids; unlinking clears both sides.
- **For us.** Not adopted: we name a cut by **what it removes** (`CutKey`, D-540), not by an id, so a restore survives a regenerated plan that proposes the same cut.

## P218 — the trim guards and their tests

- **Problem.** A trim must never leave less than nothing.
- **Idea.** Refuse the edit and return the list unchanged.
- **For us.** Adopted as V-7's keep minimums; but a plan item is all or nothing, so we **drop** the cut with a reason instead of clamping it.

## P219 — `audio-engine/src/effects/noise_gate.rs`: the gate and its smoothing

- **Problem.** Deciding when audio is "quiet" without chattering on short dips.
- **Idea.** A level envelope with a very fast rise and a slower fall, compared with a threshold; the gain then moves toward open or closed with its own attack and release, as exponential time constants.
- **For us.** The "a dip must last to count" idea is adopted as the rules' 1.2 s minimum gap, read from word times; level gating is not adopted (we cut on words, never on level; TS §36).

## P221 — `render-engine/tests/frame-rate.test.ts`; `src/types.ts`: frame/second conversions and presets

- **Problem.** Exact frame timing without drift.
- **Ideas.** Rates as rational numbers; seconds from frames by multiplying by the denominator over the numerator; frames from seconds rounded to the nearest. Tests: integer rates exact; drop-frame rates approximate; large counts (one hour); frames to seconds and back is the identity for every preset; seconds to frames and back is within half a frame.
- **For us.** The round-trip and large-count tests are adopted as test ideas (ours: 50 cuts, every join on the grid, zero drift). Rational presets are not adopted: our output is fixed at 30 fps.

## P222 — `audio-engine/src/transition.rs`; `mixer.rs`: cross-transition gain; `types/src/transition.rs`

- **Problem.** Blending two sounds at a boundary.
- **Ideas.** The window is centred on the cut point, half the duration each side; progress through the window is linear, then eased; the outgoing gain is one minus the eased progress, the incoming gain the eased progress; outside the window the gain is one. Tests: the range, outgoing and incoming progress, and "not in transition".
- **For us.** The centred window is adopted (D-510). The **linear** gain is not: on uncorrelated speech it dips about 3 dB in the middle, so we use equal power. Two clips that both exist on the timeline are not our case: our extra half-window of audio is removed audio of the same recording (or a part's handle).

## P223 — `frame-builder.ts`: visibility, its binary search, visible clips

- **Problem.** Which clip a given time belongs to.
- **Idea.** A clip is visible on a half-open interval, from its start inclusive to its end exclusive; a binary search finds the first clip not yet ended, then a forward scan stops at the first that starts later.
- **For us.** The half-open rule is adopted for "which side of a join a frame shows" (a frame at the join belongs to what follows). The search is not needed (`TimeMap` and `Assembly` already map times).

## P224 — `frame-builder.ts`: visible clips with transitions; `types/src/transition.rs`: transition effect

- **Problem.** Drawing both sides during a blend; a visual change driven by progress.
- **Ideas.** During a cross-transition both participants are included even if only one is "visible"; each effect (fade, slide, zoom, …) is a pure mapping from progress to opacity, offset or scale.
- **For us.** Noted: our jump-cut punch-in is a scale that alternates at each join (D-552), decided by the map alone. Transitions are V6.8's.

## P225 — `clip-operations.ts`: split with linked, sorting

- **Problem.** Keeping linked things consistent across a split.
- **Idea.** Split both, then re-link the matching halves.
- **For us.** The "both or neither" idea is adopted as: a word and its number move together when the transcript is rebased, and a number spoken across a join is never joined. Sorting is not adopted.

## P226 — `audio-engine/src/source.rs`: windowed buffer; `audio-render.worker.ts`: covered ranges; `audio-engine.ts`: range subtraction

- **Problem.** Decoding each region once and stitching decoded chunks without gaps or doubles.
- **Ideas.** Decoded PCM is held as segments by start time; a chunk that starts inside or just after the last segment extends it, skipping the samples that overlap; segments within two samples of each other merge; lookup is a binary search; when over budget, the segment furthest from the last read is evicted. The worker records the **actual** decoded chunk times (not the requested range) in a list of covered ranges, merged on overlap or touch, and skips a region already covered; a subtraction gives the gaps still to decode.
- **For us.** Adopted for P233 (D-513): covered ranges recorded from what was really decoded (the decoder starts before the request, at a sync sample and the AAC pre-roll), merged, and skipped. The overlap-skip idea informs `concat_parts`' exact lengths. Eviction is not adopted (a short is decoded once, offline).

## P227 — `video-frame-loader.ts`: rotation mismatch, sample to bitmap; DESIGN "Export Pipeline"

- **Problem.** Frames that come out unrotated on some browsers and codecs.
- **Ideas.** Compare a decoded bitmap's size with the element's display size to detect it; draw samples through a canvas that applies rotation. Export writes fragmented MP4 so nothing is rewritten at the end.
- **For us.** Confirms what D-512 guards: a part file must keep the track's matrix (and colour), or every later reader sees the wrong orientation. Tooscut has no remux; ours copies the source's own sample description and writes `moov` first (the part is read in place, and its sizes are known before copying).

## P228 — `audio-render.worker.ts`: source padding and region merge; `source.rs`: overlap skip; `mixer.rs`: sample-rate update

- **Problem.** Enough audio around a range to decode it cleanly; a source whose real rate differs from its header.
- **Ideas.** A fixed padding around each source region; overlapping chunks trimmed on arrival; a source's rate can be corrected after the first decode.
- **For us.** Padding adopted as `AAC_PREROLL` before the copied audio range. The rate correction is noted for P233: check the decoded rate against the part's declared rate (HE-AAC doubles it, TS §53.4's earlier row).

## P229 — `workers/compositor-api.ts`, `workers/waveform-api.ts`

- **Problem.** A typed surface over a worker.
- **Idea.** A lazily created worker wrapped by an RPC proxy; heavy buffers transferred, not copied.
- **For us.** Not adopted: ours is `protocol.ts` with its own RPC; we already transfer PCM.

## P230 — `video-frame-loader.ts`: sequential frames, batched bitmaps; its tests on seek and sequential access

- **Problem.** Fast frames for a run of times.
- **Ideas.** When requested times ascend, one forward iterator serves them all, advancing past frames that end before the next request and reusing the current frame for repeated requests; any backward step falls back to single random-access reads. Tests measure sequential access against random seeks (seeks are far slower) with generous limits, informational.
- **For us.** One forward reader per run is adopted (D-514). Starting the next part's reader two seconds early is ours: Tooscut resets at the request.

## P231 — `frame-renderer.worker.ts`: render frames, profile collection; DESIGN "Export Pipeline"

- **Problem.** Throughput and where time goes in export.
- **Ideas.** Group requests per source in ascending time, decode each group with one iterator, then upload and render each frame, summing decode, upload, render and frame-wrap times; close each bitmap right after upload.
- **For us.** Summed per-stage timings adopted (D-515), local only. Grouping per source becomes "per part file".

## P232 — DESIGN "Architecture Overview": stateless design, data flow

- **Problem.** Keeping each stage independent.
- **Idea.** Each frame is a pure product of the timeline state, so stages can run anywhere.
- **For us.** Noted: `processPrepared` is the same idea at the pipeline level (a pure move of steps 11 to 14); our stores stay.

## P233 — `audio-render.worker.ts`: the windowed render loop; `source.rs`: eviction

- **Problem.** Rendering long audio in bounded memory.
- **Ideas.** Walk the output in fixed windows; for each, compute needed regions, skip covered ones, decode the rest into the bounded buffer, render the window; acknowledge chunk by chunk so the consumer sets the pace; cancel between chunks.
- **For us.** Covered ranges adopted (D-513); windows and eviction not adopted (a short's parts are decoded once into `pcm48`).

## P234 — `video-frame-loader.ts`: manager disposal

- **Problem.** Releasing readers when a project is reopened or closed.
- **Idea.** Dispose one reader by id, or all at once, clearing pending loads too.
- **For us.** Noted for a short's re-run: the session releases its part-file sessions before reopening them.

## P235 — `mixer.rs`: set timeline; `audio-engine.ts`: set timeline

- **Problem.** Applying an edit without re-decoding.
- **Idea.** The whole timeline state is replaced on each edit; sources stay loaded; per-clip state that depends on the old timeline is cleared.
- **For us.** Adopted as D-516: a restore rebuilds the map and the program audio from what is in memory, with no decode and no new plan.

## P236 — `mixer.rs`: seek; `audio-engine.ts`: seek

- **Problem.** Jumping without stale state.
- **Idea.** A seek resets per-clip processing state and re-prefetches the windowed sources around the new time.
- **For us.** Noted: after a restore the preview seeks to the same program time mapped through the new map.

## P237 — `workers/waveform.worker.ts`: waveform extraction

- **Problem.** A cheap picture of loudness.
- **Idea.** About thirty RMS values a second, from decoded samples, stopping once enough bars exist.
- **For us.** Expected not adopted under F-3 (rows of text, no play-across); a waveform beside a cut is a later idea.

## P238 — `tests/transition-videos.test.ts`; `src/testing/snapshot-tester.ts`: comparison and tolerance

- **Problem.** Proving a visual change happens on the right frames.
- **Ideas.** Two flat-coloured scenes and a transition over known frame ranges, so each frame's expected look is known; a pixel comparison counts pixels whose largest channel difference passes a threshold and scores the average difference, with a diff image.
- **For us.** Known frame ranges adopted for `stitched.spec.ts`' white marker frames (F-9's fixture). Pixel tolerance is compared with our verifier and goldens, not adopted.

## P239 — `tests/video-frame-loader.test.ts`: performance cases

- **Problem.** Taking a timing reading honestly.
- **Idea.** Warm up once, time each access, report average and maximum, keep the assertion generous and the reading informational.
- **For us.** Adopted as the shape of TE-22's table (average and worst, `d1`).
