# V6.4 Tooscut study (P241)

**Read 2026-11-26, once, for V6.4 (D-555; TS §53.4).** The study folder is Tooscut (Elastic License 2.0), outside the repository. This file holds ideas in our own words and no code: nothing from it enters a source file, and no source file names the folder (the gate's check 10).

**Tooscut has no transcript, no AI and no clip-selection logic.** It is a timeline editor: a render engine, an audio engine, a compositor, an export pipeline. The Director's selection (which sentences make a short, S-1 to S-10, S-6b, the rules list) is Offcut's alone. What transfers is mechanics: asking a decoder before doing work, decoding from a little before a point, overlap arithmetic on intervals, releasing what a replaced source held, one acknowledged job at a time, a downscaled poster, streaming an export into a file the person chose.

Each section: the file and the functions read; the problem it solves; the idea; the edge cases its tests cover (where it has tests); the V6.4 prompt that uses it; adopted or not, and how ours differs.

---

## `render-engine/docs/DESIGN.md`: "Audio Source Modes", "Fallback Path", "Key Design Decisions" (Setup, P243, P265)

- **Problem.** Decoding the audio of any file the browser can play, with bounded memory, and writing a long export without holding it in memory.
- **Idea.** Audio is decoded in windows (about 30 s kept per source, rendered 10 s at a time, sent in 1 s chunks), with a fallback to the browser's whole-file audio decode when the demuxing library cannot read the file. Exports are written straight into a writable file stream the person picked, as fragmented MP4, so no large rewrite happens at the end; encoder and packet queues are capped (4 frames, 8 packets) so the render waits instead of growing.
- **Tests.** None named in these sections.
- **V6.4.** Setup notes it; P243 uses "Fallback Path" (the browser's own decode as an independent reference for TE-33); P265 uses "Key Design Decisions" (the folder delivery, D-590).
- **Adopted?** *The fallback as a reference*: adopted for measurement only. TE-33 compares our WebCodecs decode against an independent decode (the AAC twin, and ffmpeg), never as a product path: Offcut's decode stays exact-on-time through its own demuxer (D-563), and `audio-decode.ts` is frozen. *Streaming to a chosen file*: adopted in spirit for D-590. Ours writes each **finished** export (already one file in `exports/`, D-40) into the chosen folder, then the next export starts; we do not stream the muxer into the folder, because the export path, its checks and the one-export rule stay as they are. *Windowed audio*: not adopted; Offcut decodes regions and parts into its own PCM stores (§43, §44), which already bound memory per short.
- **Measured (P243).** As a reference for Opus in MP4 the browser's whole-file decode is wrong in Chrome 158: `decodeAudioData` trims the pre-skip twice (312 samples early); for AAC it agrees with our decode exactly. Kept out of the product, now also for that reason.

## `render-engine/src/audio-engine.ts`: `registerAudioSource` (P242, P244)

- **Problem.** Registering a source for playback without failing later on a track nobody can decode.
- **Idea.** Open the file, take the primary audio track, and **ask the track whether it can decode** before any work; a track that cannot is skipped with a warning. The sample rate and channel count come **from the track**, not from an assumption; a source with no known duration is skipped.
- **Tests.** None for this function.
- **V6.4.** P242 (the probe reads Opus's rate and channels from `dOps`, the rate fixed at 48 kHz) and P244 (D-567: the route asks the browser's `AudioDecoder.isConfigSupported` before accepting Opus).
- **Adopted?** Adopted, differently: Offcut refuses at the route with a stated reason (`REJECT_AUDIO_CODEC`) instead of skipping silently, and the question is asked once at import, not per playback. Opus's output rate is 48 kHz by the codec's definition, so our probe states 48,000 and reads only the channels from `dOps`; `dOps`' "input sample rate" is informational and never used as the decode rate.

## `audio-engine/src/source.rs`: `update_buffer` (P243)

- **Problem.** Placing decoded PCM chunks on a time axis when the decoder's timestamps and a running sample count can disagree slightly.
- **Idea.** A chunk that starts inside or just after the last stored segment **extends it in place**, skipping the overlapping samples; anything else becomes a new segment, segments fully inside it are dropped, neighbours merged, the oldest evicted over budget. In effect it **trusts the sample count for contiguous chunks and the decoder's timestamp only at a discontinuity**, so floating-point drift between computed end times and reported timestamps never opens a gap.
- **Tests.** Mono to stereo, interpolation, out-of-bounds silence; windowed: insert then sample, clear, miss counter, eviction by distance from the last read, merging adjacent segments, an overlapping chunk replacing, sequential extension.
- **V6.4.** P243 (TE-33): the question is whether Chromium's decoder drops Opus's pre-skip itself, and whether our placement should come from the decoder's timestamps or from counting samples from the edit list.
- **Adopted?** The question is adopted, the answer is measured: TE-33 records, for the whole file, a region at 30 s and a part file, the decoder's first output timestamp and frame count against the AAC twin, and D-563/D-566 follow the measurement. Offcut keeps integer sample positions (no floating-point times), so the drift Tooscut guards against does not arise; the eviction scheme is not adopted.
- **Measured (P243).** Counting samples from the container's time is right: with no description Chrome's decoder trims nothing and our placement matches the AAC twin within 24 samples; with an `OpusHead` it trims 312 samples at every `configure`, which a placement trusting the decoder's first timestamp would partly hide (the whole-file first timestamp moved to 0, the region's did not).

## `render-engine/src/video-frame-loader.ts`: `MediaBunnyAdapter.fromSource`, `VideoFrameLoaderManager.disposeLoader`, `disposeAll` (P244, P257, P262)

- **Problem.** Refusing a file that cannot be decoded before any work; releasing everything a source held when it is replaced or closed.
- **Idea.** Opening a source fails at once if there is no video track or the video track cannot be decoded; an audio track that cannot be decoded is tolerated (the asset has no audio sink). Disposing a loader releases it and forgets it; disposing all also clears the pending loads.
- **Tests.** Loading from a blob, an invalid blob throws, use after disposal throws, the manager caches by asset id, separate loaders per asset, disposing one loader.
- **Edge noticed.** Disposing one loader does not forget its pending load, so a load in flight can bring a disposed asset back. Offcut's version must cancel or ignore an in-flight read for a short that was closed or a source that was replaced.
- **V6.4.** P244 (refuse before work, D-567), P257 (what replacing a long source must release: its shorts' part files, posters, the queue: D-581), P262 (what closing a short releases: the render session and the audio worker's state, D-585).
- **Adopted?** Refusing before work: adopted, with Offcut's difference that an undecodable **audio** track is a refusal, not a silent "no audio" (a short with no sound is not a product). Disposal: adopted as a checklist idea (name every resource a source or short holds, release each), with the in-flight case above handled explicitly.
- **Re-read (P262), `disposeLoader`.** Disposing one asset's loader releases it and forgets it from the cache; `disposeAll` also forgets the loads in flight. **Adopted as the checklist of "Back to all shorts" and of opening a short over another:** the preview paused, the render session closed (its part-file readers and decoded frames with it), the audio worker told to release, the clip store emptied; a short being opened while its run is still processing is cancelled first (`cancelJob("pipeline")`), which is Offcut's answer to the edge noticed above (a load in flight bringing a disposed asset back).

## `workers/audio-render.worker.ts`: `SOURCE_PADDING`, `getNeededSourceRegions` and its merge, the loop after `waitForAck` (P245, P259, P260)

- **Problem.** Decoding just the source audio a timeline window needs; streaming rendered audio to the main thread without flooding it.
- **Idea.** For each clip overlapping a window, the source range it needs is computed through its in-point and speed, **padded by 0.1 s on both sides** and clamped to the source; ranges of the same source are merged into **one covering range** (the smallest start, the largest end). Rendered audio goes out in 1 s chunks, and the worker **waits for an acknowledgement before the next chunk**; cancellation is a flag checked between steps.
- **Tests.** None for this worker.
- **Edges noticed.** The merge takes the hull, so two distant clips of one source decode everything between them. The rendering engine is freed only on success, not on an error path. A cancel that arrives while a chunk awaits its acknowledgement depends on the acknowledgement arriving.
- **V6.4.** P245 (decoding a region from before its start, so Opus's pre-roll is decoded and discarded: the roll group says 80 ms, 4 packets), P259 (which parts several shorts share, so a part file is copied once), P260 (the queue: one short prepared, finished, then the next).
- **Adopted?** *Decoding from before a point*: adopted; ours is the codec's pre-roll (from the `roll` group or 80 ms), in samples, not a fixed 0.1 s, and the extra samples are discarded exactly. *The merge*: adopted for **overlapping or touching** parts only; distant parts stay separate (no hull), so no unneeded audio is copied. *One job acknowledged before the next*: adopted for the preparing queue (F-5 A: pause after the current short), with the release of the session and audio worker in a `finally`, unlike Tooscut's success-only free.
- **Re-read (P259).** Within one short, `planPartFiles` merges overlapping or touching spans into one part file (the merge, without the hull across gaps). **Across shorts the merge is not adopted** (TS §44.8): two shorts that share source time each copy it into their own `clips/<id>/parts/`, so deleting a short, or removing one of its parts, never touches another; the extra room is counted by the disk check (D-593). The "V6.4" line above ("a part file is copied once") holds within a short only.
- **Read (P260), the loop after `waitForAck`.** One chunk rendered, posted, and the next only once the page acknowledges it; a cancel rejects the wait. **Adopted as the queue's shape:** `prepare-shorts.ts` prepares one short, lets go of its session and audio, then takes the next; the boundary is where a pause (F-5 A) or a cancel is read. Ours differs: the acknowledgement is the short's own end (ready, failed or rejected), not a message from the page; a cancel aborts the short being prepared through the clip pipeline's job (`cancelJob("pipeline")`), and the row goes back to "copied".

## `render-engine/src/clip-operations.ts`: `findOverlappingClips`, `canPlaceClip`, `isClipsSorted`, `linkClips`; `render-engine/tests/clip-operations.test.ts` "overlap" cases (P247, P249, P264)

- **Problem.** Interval arithmetic on a timeline: which clips overlap, whether one can be placed, whether a list is ordered; linking two clips.
- **Idea.** Overlap is strict (`a` starts before `b` ends and `b` starts before `a` ends), so **touching is not overlapping**; overlaps are checked per track, with pairs that are cross-transition partners allowed; placing a clip skips itself and an explicitly excluded clip (an update); sortedness is a single pass that allows equal starts; linking sets each clip's partner.
- **Tests.** Overlap on the same track found; different tracks ignored; **touching clips not overlapping**; allowed partner overlap; an illegal overlap still reported beside an allowed one; placement with none, illegal, other track, partner, and the excluded clip (an update).
- **Edges noticed.** Linking does not clear a previous partner's link, so an old partner can keep pointing at a clip that has moved on. Sortedness allows equal starts.
- **V6.4.** P247 and P249 (S-5, no two parts of a short overlap; S-6, shorts that overlap in time; the strict-versus-touching rule), P264 (naming exactly what a part removal changes: the removal is an edit on the short, and nothing else is touched).
- **Adopted?** *Strict overlap, touching allowed*: adopted for S-5 and S-6, in integer milliseconds on `TimeMs`, with a test for touching parts. *Sortedness*: not needed as a helper; S-5 checks a short's parts pairwise after ordering them by source time, and S-6 compares each short with the shorts already kept in plan order (S-9). *Linking*: not adopted (Offcut has no linked clips); the lesson taken for P264 is that an edit names everything it changes, so a removal touches `part_removals` only and undo restores it exactly.

## `audio-engine/src/transition.rs`: the centred window; `audio-engine/src/effects/noise_gate.rs`: `process` (P248)

- **Problem.** Where a crossfade sits around a cut; when a level counts as sound.
- **Idea.** A crossfade is **centred on the cut point** (half its length before, half after). The gate follows the peak level in dB with an envelope that rises fast (0.1 ms) and falls slowly (10 ms), opens above a threshold, and smooths its own gain with separate attack and release times.
- **Tests.** The transition's range, the outgoing and incoming progress, a time outside the transition.
- **V6.4.** P248 (part edges by the sound, D-571): an edge snaps to a quiet point near a sentence boundary, judged over a window, not at one sample.
- **Adopted?** *A centred window*: adopted for the search around a boundary (look a symmetric distance either side, then choose the quietest heard edge); Offcut's join crossfade stays its own 60 ms (`CUT_XFADE`). *Level over a window with asymmetric smoothing*: not adopted as code; Offcut already has the whole-source `SilenceProfile` and `heard.rs`' heard edges, which are the measure D-571 uses.

## `workers/compositor-api.ts`, `workers/waveform-api.ts`: how a worker API is typed (P254); `workers/compositor.worker.ts` and `compositor-api.ts`: `captureThumbnail` (P261)

- **Problem.** Typing the main thread's calls to a worker; making a small poster from a rendered frame.
- **Idea.** The worker exports an object of functions; the main thread's type is derived from that object's type, wrapped by a messaging library; a worker is created lazily once and reused. There is **no version** in the API: both sides are built together. A thumbnail renders the frame to pixels, draws them on a full-size offscreen canvas, draws that scaled onto a thumbnail-size offscreen canvas, and encodes JPEG at quality 0.7.
- **Tests.** None for these files.
- **Edges noticed.** The thumbnail is scaled to the requested size with no aspect check; the not-ready case throws.
- **V6.4.** P254 (the WASM entries and generated types for the Director: D-602), P261 (posters: D-586).
- **Adopted?** *Types derived from one definition*: adopted as Offcut already does it (Rust types generated to TypeScript, `pnpm gen:types`), so the WASM entries and their types cannot drift; no messaging library is added. *The poster*: adopted in outline: draw the short's first frame at its own aspect onto Offcut's own `OffscreenCanvas` (as `styleThumbnails` does), then encode a small image; ours keeps the 9:16 aspect explicitly and never stretches.
- **Read (P261), `captureThumbnail` in both files.** The worker renders a frame to pixels, puts them on a full-size 2D canvas, scales it down on a second canvas and encodes JPEG at 0.7; the API refuses when not ready. **Adopted:** render, scale and encode in the worker, so only a small JPEG crosses to the page. Ours differs: the program frame is drawn **at the poster's size directly** (the session renders onto a 360 px canvas in the preview's shape: no full-size read-back, no aspect drift), then through one 2D canvas to JPEG at **0.8** (D-586); our time is the first spoken word + 0.5 s, our frame carries the captions and hook title. No scene → a `WorkerFailure`, as Tooscut throws when not ready.

## `render-engine/tests/transition-videos.test.ts`: the fixture approach (P268)

- **Problem.** Testing rendered video without recorded media.
- **Idea.** Fixtures are **made in the test**: flat colour textures with a baked label, rendered into short videos; one snapshot per case at its midpoint, and a video written per case for a person to look at.
- **V6.4.** P268 (`long-to-shorts.spec.ts`).
- **Adopted?** Adopted as Offcut's standing rule already says (no new recordings, fixtures derived by `gen_fixtures.sh`); the spec checks facts (durations, part counts, one export per short, the open-equality) rather than pixel snapshots.

## `render-engine/tests/video-frame-loader.test.ts`: the "performance" cases (P269)

- **Problem.** Stating how fast a stage is without making a timing a flaky assertion.
- **Idea.** Warm up once, time each operation, report the average and the maximum, and assert only a generous bound (or only that the measure is positive): the number is **informational**.
- **V6.4.** P269 (TE-34: stage timings on a real long video, per stage, busy time stated apart).
- **Adopted?** Adopted: P269 states each stage's time (and per minute of source), the Groq "busy" pauses apart, as facts in the entry and the CP 4 package; no timing becomes a test assertion.
