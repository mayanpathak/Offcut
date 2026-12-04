# V6.5 experiments

Plan §16.1's rows, filled in by the prompts named. Readings on this machine are labelled **D1** (`BENCH_DEVICE=d1`). A reading states its build (debug or release, native or WASM in the browser), the browser's version, and what it does not cover. **The baseline is V6.4's TE-34** (`docs/v6.4/experiments.md`; D1, 2026-11-28, `us-f1NNmiz547U`, 29:48): audio 12.4 s, transcription 32.4 s, the Director 6.2 s, part copies 2.1 s, 10 shorts prepared in 50.4 s, list ready with all prepared at 103.6 s (3.48 s per minute of source); a short opens in 0.5 s; an export takes 20-44 s. It is measured again here before it is compared with anything.

| # | What | Prompt | Method | Pass line | Stop line | Reading | Result |
|---|---|---|---|---|---|---|---|
| TE-23 | The face detector: accuracy, speed, licence (plan D-625, §8) | P272 | About 140 frames, 10 from each of the 14 videos at fixed times, read and labelled by the agent into four groups (one large face; a small face in a window; two or more faces; no face). YuNet and one BlazeFace-class ONNX export, each at 320 and 640 px on the long side (640 tiled 2 × 2 if the window faces need it), on ONNX Runtime's WebAssembly backend in a worker: recall on frames with a face, false finds on frames without, whether eye and mouth points are given, ms per frame (1 thread and the isolated thread count), the runtime's cold and warm start, the worker's memory. Licence: the repository's and the model card's text read and quoted; the file's URL and SHA-256 | Recall ≥ 95% (a miss only on small window faces is recorded and falls to Fit by D-636); false finds ≤ 2%; eye and mouth points; MIT, Apache-2.0 or BSD; ≤ 5 MB | No candidate passes: plan D-621 (the founder's F-3) | **P272, D1, 2026-12-03.** YuNet (OpenCV Zoo, `face_detection_yunet_2026may.onnx`, MIT, 229,738 bytes) at 640 px on the long side: a face found in **120 of 121 face frames (99.2%)**, in all 27 frames with a face in a window, **0 finds on 14 no-face frames**, five points (eyes, nose, mouth corners), 29 ms a frame on one thread. BlazeFace short range (Apache-2.0): 65% whole, at best 93% with eleven tiles. Details below | **Pass** (YuNet, 640 px) |
| TE-37 | Does the pass hide inside the waits the product already has (plan D-621, §7) | P272 | `dist-flags` with the network replayed at recorded latencies (`/transcribe` from `master.json`, `/shorts` and `/plan` from one recording run per source). 3 runs per source without load: M1 (Start to the first short ready), M1b (Start to `preparing_shorts`), M2 (Start to all shorts prepared), the noise. 3 runs with a scratch worker doing the pass's work at the product's moments (warm at Start: the runtime's 27 MB file compiled; per short: read its own part files with `getFile()`, the keyframes' bytes first, while the product holds them; decode, scale, detect), keyframes only; 3 more with refinement. Per stage: one keyframe's decode, the scale and read-back, one detection, the pass's total per short against that short's `/plan` wait, the share of shorts whose path is in time. One source repeated with the pass as media-worker jobs ("Busy" counted). Sources: `us-f1NNmiz547U`, `hk-QcuoOgv2LI0`, `us-v-U35n9L3h4` | M1 and M2 with the keyframe pass: median ≤ the unloaded median × 1.05, or + the noise when that is larger, on all 3 sources; M6: ≥ 80% of shorts would have their path when ready, and every short within 5 s after `shorts_ready`; the pass reads the files the product holds | Over the line on any source: plan D-621 (commit, build the button, stop, ask) | **P272, D1, 2026-12-03.** Keyframe pass against no load, medians of 3: `us-f1NNmiz547U` M1 54.66 s against 54.14 (line 56.85), M2 97.03 against 97.07 (line 101.92); `hk-QcuoOgv2LI0` M1 47.37 against 46.48 (line 49.00), M2 79.61 against 79.45 (line 83.43); `us-v-U35n9L3h4` M1 44.12 against 43.87 (line 49.45), M2 79.96 against 80.41 (line 86.97). **M6: 75 of 75 shorts had their path before they were ready** (the pass takes 0.7 to 1.5 s of a 4.4 to 9.1 s wait); 0 read failures on files the product held. With refinement inside 3.5 s: 27 of 27 in time. Details below | **Pass** |
| TE-38 | The speed gate on the product (plan D-620, D-622) | P280 (S1's code), P288 (with the layouts and the blur) | `dist-flags` (vision off) and `dist-vision` (on), alternated, 3 runs each, the same replay, the browser restarted between runs, the runtime's files warm. M1 (the first short ready), M1b (`preparing_shorts`, recorded), M2 (`shorts_ready`) on the 3 sources; M3 opening a short (5 opens per build); M4 an export (3 of the same short per build); M5 a 60 s clip on `/app`, drop to ready (`speech_60s_landscape.mp4`, its `/transcribe` and `/plan` replayed); M6 on `dist-vision`: each short's path time against its ready time. Apart and not gating: one cold-cache run; one real-network run per source on `dist-vision`, every stage beside TE-34's | M1, M2, M5: median on ≤ median off × 1.05, or off + noise when larger (noise: the largest difference between two of the three off runs). M3: ≤ +0.2 s. M4: the on median inside the off runs' range or within 1 s of it. **M6: ≥ 80% of shorts have their path when marked ready, and every short is framed within 5 s after `shorts_ready`** | Two changes inside the prompt, each measured; still over: a stop (S) | Not yet run | **P280 (S1's code), D1, 2026-12-03: pass on every line (M1, M1b, M2, M3, M4, M5, M6); the readings are below.** |
| TE-39 | Tracking and shot kinds (plan §9) | P280 (tracking), P281 and P288 (kinds) | Tracking: `vision/face_moving.mp4` (the face's centre known from the recipe) and `vision/face_static.mp4`, frames read through the development hook; the real moving-speaker video and `tar-auBiZ41TBRQ`, the lab's face position against the crop on 3 shorts each. Kinds: about 60 shots from the 14 videos named by the agent from their frames, against `decide` | Tracking: the crop's centre within 15% of the crop's width of the face in ≥ 95% of frames; the crop still in ≥ 90% of the static clip's frames. Kinds: ≥ 90% agree, **and no screen shot comes out Centre** | Tracking: 3 rounds, then the calmer setting ships and CP 1 says so (U). Kinds: thresholds move toward Fit (U); a screen still Centre is a stop (S) | Not yet run | **P280, D1, 2026-12-03 (tracking): the line is met on both fixtures (100% and 100%); real videos, and a fault at camera cuts, are below. P280a, 2026-12-04: the fault is fixed (the podcast's short: 85% to 100% inside the line, no slide). The kinds, P281, 2026-12-04: 258 of 274 named shots agree (94.2%), every screen shot Split or Fit; again in P288. P288, 2026-12-04, by eye on the 47 exported shorts: 84 of 93 layout stretches right (90%); 2 short stretches of a screen recording and 1 tweet come out Centre (below; not changed, shown at CP 2).** |
| TE-40 | Text off the face (plan D-642, §12; QD-7) | P285, P288 | The V6.3 drill clips (V6 CL Entry 129) and 10 CP 2 shorts with a face, exported from `dist-vision`; offcut-lab's `text_covers_eyes` and `text_covers_mouth`; the same clips from `dist-flags` as the "before" | 0 and 0; any frame over is listed with its timestamp and reason | 3 rounds, then the best ships and CP 2 asks at the listed timestamps (U) | Run (P285); again in P288 | **P285, D1, 2026-12-04, the five drill clips: not 0 and 0. The mouth is under a text 29 times (83 before), the eyes 8 times (8 before); the last of six measurements ships, the times are listed below and CP 2 asks at them (U). P288, 2026-12-04, 12 exported shorts with a face: 7 with 0 and 0; on a framed face the eyes 6 times and the mouth 3 times, 7 of the 9 the hook title (which does not move); CP 2 asks at the two longest.** |
| TE-41 | Screen sources: the founder's "postable?" (V6.4 D-611) | P288 (CP 2) | Six shorts from the screen sources (`hk-0v1MKQDr7d8`, `hk-QcuoOgv2LI0`, `hk-JVhiHjqQNwc`; no screen recording without a face was supplied), as built, each a yes/no | ≥ 80% yes (QT-1: 15 of 78 shorts unpostable, all from these sources) | The founder's answer; a change is `P288a` | Asked at CP 2 (P288) | **P288, 2026-12-04: six shorts on the page, two of each source, chosen by a fixed seed. The agent's own read: 5 of 6 postable (83%); the sixth shows a tweet too small to read. The founder's answers are the result.** |
| TE-27 | Following the speaker (BP §8A.5, v1.5) | — | — | — | — | **Not run: the founder's F-5 (2026-12-03).** With more than one person in the frame the whole frame is shown; no speaker detection is built | Closed |

## Readings beside the rows

(Each prompt adds its readings here under its own heading, as V6.4's file does: "Readings beside the rows (P272, S1, D1, date)".)

## Readings beside the rows (P272, S1, D1, 2026-12-03)

**Where and how.** D1, Chrome 158 (headless, the `chrome` channel), the keyed flags build (`dist-flags`, built 2026-12-02 from the base's code; nothing newer in the tree) served by `vite preview` with the product's own headers (the page is cross-origin isolated). A scratch page, worker and drivers, kept in the kit (`$KIT/harness/`) and never in the repository: **no product file changed**. The detectors ran on ONNX Runtime Web 1.31.0-dev.20260914 (WebAssembly, CPU), imported directly and pointed at the copied `/ort/<version>/ort-wasm-simd-threaded.asyncify` files. Not covered: a phone, Safari, Firefox, a machine with fewer cores (D1 has 12 logical cores), a real download of the runtime's 27 MB file (the server is local).

### TE-23

**The set.** 140 frames: 10 from each of the 14 videos at 5%, 15%, … 95% of its length, read by the agent from 12 contact sheets and labelled: one face, full frame (79); one small face, a wide stage shot (6, all from `mov-RFxIm7fcB7c`); a face in a window over a screen or a slide (22: `hk-0v1MKQDr7d8` 10, `hk-QcuoOgv2LI0` 10, two others); two faces in a small window (5, `hk-JVhiHjqQNwc`); two or more faces, full frame (9); no face (14); ambiguous and set apart (5: a drawn face, two posters, a crowd, a profile beside a back). A face frame counts as found when the detector gives at least the expected number of faces at a score of 0.6 or more (1, or 2 for the two-face groups); a no-face frame counts as a false find when it gives any. Twelve hard frames were then looked at with the boxes drawn: every box sat on a face.

| Detector and input | Runs per frame | Face frames found | Window faces (27) | Stage, small (6) | Two or more (9) | False finds (14) | ms per frame, 1 thread |
|---|---|---|---|---|---|---|---|
| **YuNet 2026may, 640 long side (640 × 384)** | 1 | **120 / 121 (99.2%)** | 27 | 5 | 9 | **0** | **29.2** (17.9 on 2 threads) |
| YuNet 2026may, 512 | 1 | 120 / 121 | 27 | 5 | 9 | 0 | 17.2 |
| YuNet 2026may, 480 (480 × 288) | 1 | 120 / 121 | 27 | 5 | 9 | 0 | 16.0 |
| YuNet 2026may, 320 | 1 | 114 / 121 (94.2%) | 22 | 4 | 9 | 0 | 7.2 |
| YuNet 2023mar (fixed 640 × 640), frame at 640 | 1 | 120 / 121 | 27 | 5 | 9 | 0 | 48.5 (27.3 on 2, 20.3 on 4) |
| YuNet 2023mar, frame at 320 inside 640 × 640 | 1 | 113 / 121 (93.4%) | 21 | 4 | 9 | 0 | 48.8 |
| YuNet 2023mar, 640, tiled 2 × 2 | 4 | 121 / 121 | 27 | 6 | 9 | 2 | 206.5 |
| BlazeFace short range (128 × 128), whole frame | 1 | 79 / 121 (65.3%) | 7 | 0 | 6 | 0 | 4.3 |
| BlazeFace, 3 square tiles | 3 | 100 / 121 (82.6%) | 11 | 2 | 8 | 0 | 13.1 |
| BlazeFace, 11 tiles | 11 | 112 / 121 (92.6%) | 22 | 3 | 8 | 0 | 48.8 |

- **The one miss of the chosen setting** is the widest stage shot (`mov-RFxIm7fcB7c` at 15%: the speaker is about 1% of the frame's height). At a stricter score of 0.8 it still finds 120 of 121; the 480 input drops to 118 (the stage shots score 0.70 to 0.80 there, 0.83 or more at 640). **640 is chosen for that margin** (F-5: a single moving speaker must be followed); 480 is the fallback if TE-38 needs the time.
- **Small window faces are found** at 640 (in `hk-QcuoOgv2LI0` the window's face is 125 to 155 px high in a 1080-line frame, 42 to 52 px at the analysis size), so D-636's Split has its input; the (U) default "window faces fall to Fit" is not needed.
- **Points:** five per face (right eye, left eye, nose tip, right and left mouth corner): the eyes and mouth that D-642 needs.
- **Scale and read-back:** 1.5 ms from a decoded picture; 12 to 15 ms from a 1080-line `VideoFrame` (measured in TE-37: the frame is on the graphics processor and is read back).
- **The runtime's start, in the worker:** the first session (the 27 MB file compiled, and the model) 713 ms on a first page load and 720 to 758 ms on a reload with the files in the cache; a second session on a started runtime 45 to 48 ms; so **the start is about 0.7 s on every page load**, cached or not (the fetch itself is local here, so a real first download is not in these figures: D-623). The first detection after it: 150 to 220 ms. In the product's page, warmed at Start while the audio is extracted: 0.66 to 0.80 s.
- **The worker's memory** with the runtime and the model loaded: 32.4 MB (`measureUserAgentSpecificMemory`).
- **The reference clip** (`fixtures`' source, three frames): one face each, scores 0.93 to 0.94.
- **Licence:** YuNet's folder `LICENSE` is MIT (quoted in `face-model.md`); the repository is Apache-2.0. BlazeFace's export states Apache-2.0. Both clear.
- **Seen, for P281:** the detector also finds photographs on a television behind a speaker (seven small faces beside the large one in two frames of `tar-auBiZ41TBRQ`), a skull drawing on a web page, and computer-made faces. With the fixed-input file it once took a microphone for a face at 0.63; the chosen file did not.

### TE-37

**The product under test** was the real long path from Start to `shorts_ready`, signed in as the local Creator test user, the AI switch on. **The network was replayed:** each `/transcribe` window answered from the source's `master.json` after 830 ms (the median of 35 real answers the local API logged the same day); `/shorts` and every `/plan` answered from one recording run per source made with the real API that morning (bodies matched byte for byte in every run; latencies as recorded: `/shorts` 3.7 to 5.9 s, `/plan` 2.3 to 4.8 s). Each run is a fresh browser with nothing cached, so **the detector's start is paid in every loaded run** (stricter than the gate asks). Times are stamped in the page from its own states (`shorts-page`'s status, each card's state) by an observer that runs in every arm alike. **The scratch worker** warmed at the Start click and, for each short entering `preparing`, read that short's own part files from OPFS with `getFile()`, the keyframes' bytes first, decoded each keyframe alone in its own `VideoDecoder`, scaled, read back and detected.

**The speed lines (D-620): the keyframe pass against no load, seconds, three runs each, alternated.** The pass here used the heavier fixed-input file (49 ms a detection), so the chosen file is lighter than what was measured.

| Source | Arm | M1, first short ready | M1b, `preparing_shorts` | M2, `shorts_ready` |
|---|---|---|---|---|
| `us-f1NNmiz547U` (9 shorts) | no load | 52.14, 54.72, 54.14: **54.14** | 45.11 | 95.17, 97.70, 97.07: **97.07** |
| | keyframe pass | 52.37, 54.82, 54.66: **54.66** | 45.74 | 94.78, 97.23, 97.03: **97.03** |
| | the line (noise 2.57 and 2.53) | 56.85: **pass** | | 101.92: **pass** |
| `hk-QcuoOgv2LI0` (7 shorts) | no load | 44.92, 46.48, 47.44: **46.48** | 39.16 | 77.56, 79.45, 80.47: **79.45** |
| | keyframe pass | 47.37, 48.30, 44.44: **47.37** | 40.40 | 79.61, 80.72, 76.24: **79.61** |
| | the line (noise 2.52 and 2.91) | 49.00: **pass** | | 83.43: **pass** |
| `us-v-U35n9L3h4` (9 shorts) | no load | 48.87, 43.30, 43.87: **43.87** | 37.86 | 86.32, 79.76, 80.41: **80.41** |
| | keyframe pass | 47.49, 44.12, 44.10: **44.12** | 38.17 | 84.36, 79.96, 79.92: **79.96** |
| | the line (noise 5.58 and 6.56) | 49.45: **pass** | | 86.97: **pass** |

On all three the keyframe pass is also inside the plain 5% line (56.85, 48.80 and 46.06 for M1; 101.92, 83.42 and 84.43 for M2). The difference between the arms (at most +0.9 s on M1, +0.2 s on M2) is smaller than the difference between two runs of the same arm.

**M6 (the path in time).** Keyframe pass: **75 of 75 shorts** had the pass finished before the short was marked ready, and all were done long before `shorts_ready`. The pass began within 10 ms of `preparing` and took 0.7 to 1.5 s (medians 0.91, 1.07 and 1.06 s per source); the short then waits another 3 to 8 s (from `preparing` to ready: 4.4 to 9.1 s, of which the `/plan` answer is 2.3 to 4.8 s). In practice the keyframe pass is over before the plan has even been asked for.

**The pass's stages (per short, medians, the fixed-input file, one thread, beside the working product).** 9 to 18 sync samples per short (the sources' sync samples are about 5 s apart, so `KEY_STEP_MS` = 1,000 thins nothing): opening the files and reading their tables 13 ms; reading the keyframes' bytes 17 ms; **decoding a keyframe alone 9 ms** (1920 × 1080); **scale and read-back 13 ms**; **detection 51 ms**. Read failures on files the product held: **0** in 75 passes (and 0 in the 102 refinement passes).

**Refinement (D-630).** A stretch between two keyframes is about 5 s of video (about 150 frames, about 28 samples at 5 a second). With the chosen file it costs **about 1.45 s**: 0.5 s to decode it forward with its samples scaled and read back on the way (15 ms each), and 0.9 s for their detections (33 ms each, beside the working product).
- With a budget of 4 s that was checked only before each stretch, and the fixed-input file: the pass took 5.1 to 5.7 s (median), up to 6.7 s; only **16 of 75 shorts** were in time, 72 of 75 within 5 s after `shorts_ready`. M1 and M2 still passed on all three sources (the product was not slowed: for example `us-v-U35n9L3h4` M1 43.93 against 43.87, M2 80.15 against 80.41), but M6 would fail: **this budget is too long**.
- **With the chosen file, a budget of 3.5 s, and a stretch begun only if one like the last would still end inside it** (`us-f1NNmiz547U`, three runs against three no-load runs): the pass took 3.5 s (median; 3.8 s at most) and refined two stretches of each short (about 10 s of its video); **27 of 27 shorts in time**, the smallest margin before ready 0.9 s, the median 1.6 s; M1 51.13 against 50.31 (line 52.83), M2 92.64 against 92.34 (line 96.96): **pass**.

**The worker (D-628).** Not run inside the product's media worker: that needs product code, which this prompt may not write. Measured instead from the product's own worker jobs, recorded passively in every run: while a short is prepared the product makes **two media-worker calls per short** (`partAudio`, `rebaseTranscript`), and **every one of them (18 of 18, or 14 of 14, in every loaded run) arrives inside the pass's first second**. As media-worker jobs the pass would be running then, the worker would refuse the product's call with "Busy" (`rpc-worker.ts:227`), and no `pool.media` call waits and tries again (`whenFree` wraps render-worker calls only): **the short's preparation would fail**. With the pass in its own worker: 0 "Busy" in 36 runs (21 of them with the pass). So the pass gets its own worker (DC-25).

**Runs set aside, by one rule for every arm** (a run whose audio extraction, which ends before any short exists, takes more than 1.3 × its source's median is repeated): 2 of 41. `hk-QcuoOgv2LI0`'s first keyframe run and first refinement run (08:42 to 08:47) had an extraction of 25.8 s and 24.5 s against 8.7 to 9.7 s in that source's other nine runs; every transcription window took 2 s instead of 1 s and the detector's own start 2.0 to 2.4 s instead of 0.7 s; the slowdown ended in the middle of the second run. The whole machine was slow for about four minutes; both were repeated (the values above). Their folders are kept (`runs/te37-disturbed/`). Separately, **the first source's three refinement runs of the first batch are invalid by the harness' own fault**: the scratch worker held decoded frames while it waited for the decoder, which then stops; fixed (each frame is scaled and closed inside the decoder's callback, a note P276 needs) and run again.

**Result: pass.** Decided from it (plan, "As measured (P272)"): the detector and its input (YuNet 2026may at 640), one thread, its own worker, `KEY_STEP_MS` 1,000, refinement of what fits, `VISION_BUDGET_MS` 3,000.

## Readings beside the rows (P280, S1, D1, 2026-12-03)

Chrome 158 on D1; `dist-flags` and `dist-vision` as built from commit `f918836` (keyed, `--mode test`); the product's own code throughout (no scratch worker: the vision build does its own pass). One origin (the kit's proxy on 4180) serves either build, one run after another; the local API signs the Creator test user in. Each run is a fresh browser profile, so the vision build fetches its runtime file (27 MB, from this machine) and compiles it in every run: the numbers below include that.

### TE-38: the gate on the product (D-620, D-622): **PASS on every line**

**Method.** As TE-37: `/transcribe` answered from each source's `master.json` (each window held 830 ms), `/shorts` and every `/plan` from P272's recordings after their recorded latencies; times from the page's own states, stamped by an observer injected in every run alike. Off (`dist-flags`) and on (`dist-vision`) alternated, three runs each per source, nothing else running. Line for M1, M1b, M2 and M5: the on median at most the off median × 1.05, or + the off runs' spread where that is larger.

| Source | Metric | Off (s) | Off median | On (s) | On median | Line | Difference | |
|---|---|---|---|---|---|---|---|---|
| `us-f1NNmiz547U` | M1 first short ready | 53.39, 51.50, 50.31 | 51.50 | 52.44, 55.45, 50.73 | 52.44 | 54.58 | +0.95 s (1.8%) | pass |
| | M1b `preparing_shorts` | 44.45, 42.98, 42.00 | 42.98 | 43.73, 46.25, 42.45 | 43.73 | 45.43 | +0.75 s (1.7%) | pass |
| | M2 `shorts_ready` | 96.60, 93.99, 92.22 | 93.99 | 94.91, 97.63, 92.93 | 94.91 | 98.69 | +0.92 s (1.0%) | pass |
| `hk-QcuoOgv2LI0` | M1 | 44.09, 43.71, 43.65 | 43.71 | 44.34, 44.04, 44.02 | 44.04 | 45.90 | +0.33 s (0.7%) | pass |
| | M1b | 37.33, 37.02, 36.92 | 37.02 | 37.62, 37.44, 37.41 | 37.44 | 38.87 | +0.42 s (1.1%) | pass |
| | M2 | 75.62, 75.18, 75.73 | 75.62 | 76.03, 75.63, 76.11 | 76.03 | 79.40 | +0.41 s (0.5%) | pass |
| `us-v-U35n9L3h4` | M1 | 43.27, 42.82, 42.93 | 42.93 | 43.95, 43.60, 44.41 | 43.95 | 45.08 | +1.02 s (2.4%) | pass |
| | M1b | 37.19, 36.72, 36.90 | 36.90 | 37.96, 37.61, 38.28 | 37.96 | 38.74 | +1.06 s (2.9%) | pass |
| | M2 | 79.92, 79.35, 79.15 | 79.35 | 80.36, 80.32, 80.72 | 80.36 | 83.32 | +1.01 s (1.3%) | pass |

The on build is slower by 0.3 to 1.0 s on every metric: a real cost, inside the line. Most of it is there before any short is prepared (M1b moves as much as M1): the warm-up at the job's start, with its 27 MB compile.

- **M3, opening a short** (five opens, after `us-v-U35n9L3h4`'s third run on each build; the click on Open to the editor with its preview and an enabled Play): off 497, 931, 298, 305, 453 ms (median 453); on 498, 899, 341, 388, 502 (median 498). **+45 ms; the line is +200 ms: pass.** An opened short reads its stored path and runs no pass.
- **M6, the work is not done late** (the vision build's nine runs, 75 shorts): **74 of 75 shorts (98.7%) had their path when they were marked ready (the line is 80%), and 75 of 75 within 5 s after `shorts_ready`: pass.** 4 of the 75 paths came after their short's scene was set (stored as late, the poster marked). The pass took 2,368 ms at the median and 3,475 ms at the most (the budget is 3,000 ms; the model's session is asked for before each pass). **73 of the 75 passes ended `partial`:** these sources have a keyframe about every 5 s, so one stretch is followed finely inside the budget and the rest of the path comes from one sample every 5 s. A short's path is never finished later in S1 (P286's quiet upgrade is where that belongs).
- **M4, an export** (the first short of `us-v-U35n9L3h4`, 1,451 frames, the export cache emptied before each; the click on Export to the file). **The first read was 29 ms over the line**: three exports on each build, the off three then the on three: off 22,119, 21,846, 21,871 ms; on 23,148, 23,348, 21,996 (the line is the off range + 1 s: 23,119; a trial run of the vision build before the batch had given 23,175, 22,526, 22,582). Three exports whose spread is 0.27 s do not show an export's real spread, so it was measured again, **alternated, four exports a run, two runs a build, with the export's own stage times**: off 22,980, 21,846, 22,141, 22,487, 22,144, 22,963, 23,639, 23,040 (median 22,725); on 21,834, 21,824, 21,687, 23,527, 24,370, 21,866, 22,677, 22,052 (median 21,959). The stages are the same on both builds: drawing 2.3 to 2.9 s, encoding 17.0 to 19.1 s, decoding 0.7 to 0.8 s, sound 0.9 to 1.4 s. **Every export counted: off (11) median 22,144 ms, range 21,846 to 23,639; on (14) median 22,554 ms, inside the off range: pass.** No change was made to the product for it. The four extra runs' own M1 and M2: off 43.26 and 79.90, 43.15 and 79.54; on 43.50 and 80.06, 46.77 and 83.35 (one slow run, slow from before its first short).
- **M5, a 60 s clip on `/app`** (`speech_60s_landscape.mp4`; one recording run with the real `/transcribe`, 1.38 s, and `/plan`, 3.03 s; then replayed, alternated, three runs each; the drop to the editor with an enabled Play): off 8.07, 7.59, 8.17 s (median 8.07, spread 0.58); on 8.07, 8.11, 8.19 (median 8.11); line 8.65. **+0.04 s (0.4%): pass.** On the vision build the clip's path was whole (15 keys) and in its scene a few seconds after ready.
- **The cold cache (D-623).** Not a separate run: every run above starts from an empty profile, so the runtime's file is fetched and compiled in each. What cannot be read on this machine is the first fetch over a real network (27 MB once, then cached for a year).
- **The real network, with vision on (recorded, not gating; one run a source on `dist-vision` through the local real stack: Groq's free tier for the transcription, the real Director and plans).** Beside TE-34 (`us-f1NNmiz547U` on V6.4: audio 12.4 s, transcription 32.4 s, the Director 6.2 s, part copies 2.1 s, 10 shorts in 50.4 s, 5.0 s each; the list at 103.6 s):

| Source | Start to the parts' copies (audio, transcription, Director) | Copies | Shorts prepared | List ready | Paused "busy" | Framed when ready |
|---|---|---|---|---|---|---|
| `us-f1NNmiz547U` (29.8 min) | 135.0 s, of which one pause | 0.9 s | 6 in 20.1 s (3.4 s each) | 156.0 s | once, shown at 129 s, continued after 60 s | 6 of 6 (2 late) |
| `hk-QcuoOgv2LI0` (29.5 min) | 40.8 s | 0.7 s | 7 in 29.5 s (4.2 s each) | 71.0 s | none | 7 of 7 (2 late) |
| `us-v-U35n9L3h4` (28.3 min) | 40.3 s | 0.9 s | 8 in 29.1 s (3.6 s each) | 70.3 s | none | 6 of 8 (3 late) |

  Without its pause the first source's list is ready in about 96 s (TE-34: 103.6 s for ten shorts; six here). A short is prepared in 3.4 to 4.2 s with today's plan latencies (5.0 s in TE-34 and in the replay), which leaves the pass less room: **19 of 21 shorts (90%) had their path when ready** on the real network, against 98.7% in the replay; still above the line.

### TE-38 again, on the whole of V6.5 (P288, D1, 2026-12-04): **PASS on every line, after one change. The change: V6.5 had made every clip about 1.3 s slower with `vision` off or on, and the gate could not see it**

**What was found.** The first batch of the day (the method above, on P287's builds) passed every line: on against off at most +0.97 s (1.9%). M5 passed by 0.04 s only, so it was looked at: its reading came from the driver's own poll, which steps by up to a second (the readings fell in two groups half a second apart on both builds). With the ready moment stamped in the page, at the animation frame Play is enabled: off 8.95, 8.94, 8.95, 9.05 s; on 9.13, 9.02, 9.14, 9.04 (+0.14 s, 1.5%: pass). **But S1 had read 7.6 to 8.2 s for the same clip.** So V6.4's own code (`a2ed54b`) was built beside it and run alternately, four runs each: **V6.4 7.71, 7.78, 7.67, 7.87 s (median 7.75); V6.5 with `vision` off 8.94, 9.01, 9.10, 9.22 (median 9.06): +1.31 s (17%), on both V6.5 builds, so D-620's off-against-on comparison passed with it.** The page's own stage times were the same on the two (the pipeline's total 7,095 and 6,955 ms): the time was lost after the pipeline, before the first frame.

**The cause** (P283's): `Renderer::new` made the blurred fill's three pipelines with every renderer and awaited the device's answer (`Blur::checked`), whether or not any shot would ever draw a fill. **The change (one of D-622's two):** the pipelines are made the first time a scene has a shot shown whole or split (`Renderer::ready_blur`; `RenderSession::attach_canvas` awaits it for such a scene, and the render worker after a scene set on a canvas already attached, for a path that comes late). A clip with no such shot, and every clip with `vision` off, makes its renderer as V6.4 did.

**After the change** (the same clip, alternated, four runs each, the exact stamp): **V6.4 7.68, 7.80, 7.82, 7.72 s (median 7.76); `vision` off 7.77, 7.82, 7.71, 7.87 (7.80: +0.04 s on V6.4); `vision` on 8.06, 7.96, 8.01, 7.90 (7.99).** On the long path V6.4's build against `vision` off (`us-v-U35n9L3h4`, alternated, three runs each): first short 44.81, 47.29, 46.76 s against 45.32, 46.21, 49.45; all shorts 81.83, 84.60, 83.85 against 82.24, 83.08, 86.34: level, inside the runs' spread. (Today's machine is 2% to 8% slower than on 2026-12-03 in the stages before any short is prepared, on every build, V6.4's included; times are compared inside one session only.)

**The gate on the changed builds** (three runs each, alternated, the network replayed):

| Source | Metric | Off (s) | Off median | On (s) | On median | Line | Difference | |
|---|---|---|---|---|---|---|---|---|
| `us-f1NNmiz547U` | M1 first short ready | 55.10, 52.73, 53.10 | 53.10 | 53.73, 53.49, 53.51 | 53.51 | 55.75 | +0.41 s (0.8%) | pass |
| | M1b `preparing_shorts` | 46.29, 44.08, 44.57 | 44.57 | 44.91, 44.56, 44.83 | 44.83 | 46.80 | +0.26 s (0.6%) | pass |
| | M2 `shorts_ready` | 97.75, 95.44, 95.88 | 95.88 | 96.14, 96.33, 96.23 | 96.23 | 100.67 | +0.35 s (0.4%) | pass |
| `hk-QcuoOgv2LI0` | M1 | 46.92, 46.63, 46.50 | 46.63 | 47.59, 46.49, 47.37 | 47.37 | 48.96 | +0.74 s (1.6%) | pass |
| | M1b | 40.01, 39.62, 39.30 | 39.62 | 40.50, 39.45, 40.31 | 40.31 | 41.60 | +0.69 s (1.7%) | pass |
| | M2 | 79.87, 79.58, 79.03 | 79.58 | 80.17, 79.34, 80.05 | 80.05 | 83.56 | +0.47 s (0.6%) | pass |
| `us-v-U35n9L3h4` | M1 | 46.39, 46.81, 47.30 | 46.81 | 47.28, 46.57, 48.30 | 47.28 | 49.15 | +0.47 s (1.0%) | pass |
| | M1b | 40.04, 40.48, 40.77 | 40.48 | 40.92, 40.24, 41.67 | 40.92 | 42.51 | +0.44 s (1.1%) | pass |
| | M2 | 83.48, 84.47, 84.76 | 84.47 | 85.14, 83.82, 85.74 | 85.14 | 88.70 | +0.67 s (0.8%) | pass |

- **M3, opening a short** (five opens after `us-v-U35n9L3h4`'s third run on each build): off 512, 925, 321, 402, 928 ms (median 512); on 603, 923, 324, 417, 922 (median 603). **+91 ms; the line is +200 ms: pass.** An open now first stops a poster being drawn again (P286); it shows as nothing against the opens' own spread.
- **M4, an export** (the same short, three exports a build): off 24,438, 23,641, 23,777 ms; on 24,056, 23,822, 24,366 (median 24,056, inside the off range): pass.
- **M5, a 60 s clip** (the exact stamp, four runs): off 7.80 s, on 7.99 s; the line is 8.18 (off × 1.05). **+0.19 s (2.4%): pass.** V6.4's build: 7.76 s.
- **M6** (the nine runs of the vision build, 75 shorts): **71 of 75 (94.7%) had their path when they were marked ready (the line is 80%), 75 of 75 within 5 s after `shorts_ready`: pass.** The pass took 2,384 ms at the median and 3,660 ms at the most.
- **Disturbed runs, repeated.** Three runs in a row of `hk-QcuoOgv2LI0` (12:37 to 12:42, off, on, off) were slow in every stage on both builds, the stages before any short included (all shorts at 98.3, 94.0 and 104.1 s against 79 to 80): the machine, not the product. The source's six runs were made again and are the table's; the first six are kept (`runs/te38c-disturbed`).
- **What the gate now also compares.** D-620's lines compare `vision` on with `vision` off, and both carried the fault. **V6.4's own build beside the two is the comparison that found it;** it is in the kit (`harness/te38-base.sh`, `m5p-base.sh`) and P289 runs M5 that way once more on the final builds.
- **P289, M5 on the final builds (2026-12-04, rebuilt at 15:28), the three alternated, three rounds, replayed:** V6.4's build 7.87, 7.83, 7.78 s (median **7.83**); `vision` off 7.68, 7.74, 7.75 (median **7.74**); `vision` on 8.03, 7.83, 7.97 (median **7.97**). The line is 8.13 (off × 1.05): **+0.23 s (3.0%), pass.** `vision` off is level with V6.4 (0.09 s under it, inside the runs' spread). The temporary checkout of V6.4 was then removed (`git worktree remove`); the comparison is made again from `a2ed54b` with `harness/m5p-base.sh` whenever it is wanted.

### TE-39: tracking (plan §9): **the line is met on the fixtures; on real videos the crop is on the face far more often than the centre crop, with one fault at camera cuts**

**On the fixtures (the product's own pass, `vision-framing.spec.ts`, P279; D1).** `face_static.mp4`: one key; the strip is the same at five times across the clip (under half a pixel): **the crop is still in 100% of frames** (the line is 90%), and within 10% of the crop's width of the face. `face_moving.mp4` (a keyframe every 5 s; the finishing pass makes the path whole, 40 keys): read every half second against the recipe, with the speaker's own place inside the picture read by the detector alone: **38 of 38 reads (100%) within 15% of the crop's width; the worst 14.2%** (the line is 95% of frames). Natively, on the recipe sampled five times a second, every one of 600 frames is inside (the worst 12.2%; `offcut-vision/tests/follow_line.rs`). `DEAD_ZONE` is 20% (P279's round 1; 30% gave 90.3%).

**On real videos (P280).** The long job run on `dist-vision` and on `dist-flags` from the same answers; the shorts whose path is furthest from the centre crop exported on both (13 shorts, 26 exports). The detector alone reads each export twice a second. A sample counts when it holds exactly one sure face; the short's picture is the crop, so the measure is the face's distance from the picture's middle, in shares of its width.

| Short | Length | Keys | Framed: inside 15% | Framed: median off | Centre crop: inside 15% | Centre crop: median off |
|---|---|---|---|---|---|---|
| `mov-RFxIm7fcB7c` #0 (a speaker walking a stage) | 41 s | 12 | 78 of 79 (99%) | 4.2% | 0 of 77 (0%) | 35.6% |
| `mov-RFxIm7fcB7c` #2 | 37 s | 10 | 73 of 73 (100%) | 4.4% | 1 of 72 (1%) | 29.7% |
| `mov-RFxIm7fcB7c` #6 | 32 s | 16 | 57 of 60 (95%) | 7.2% | 33 of 60 (55%) | 13.7% |
| `us-f1NNmiz547U` #2 (a two-camera podcast) | 61 s | 19 | 95 of 112 (85%) | 4.6% | 0 of 120 (0%) | 26.2% |
| `us-f1NNmiz547U` #7 | 49 s | 8 | 87 of 92 (95%) | 2.8% | 17 of 96 (18%) | 23.0% |
| `us-v-U35n9L3h4` #2 (a podcast) | 42 s | 11 | 63 of 72 (88%) | 2.0% | 36 of 72 (50%) | 15.0% |
| `us-v-U35n9L3h4` #4 | 67 s | 11 | 117 of 135 (87%) | 5.4% | 49 of 135 (36%) | 17.6% |
| `tar-auBiZ41TBRQ` #1 (photos and clips) | 32 s | 12 | 9 of 9 | 0.9% | 7 of 9 | 0.9% |

`tar-auBiZ41TBRQ` is not a tracking test: 56 to 84 of its samples hold several faces (photos), and its three shorts give 4, 9 and 5 samples with one face (#0: every key at the middle, the same picture on both builds; #3: 3 of 5 against 2 of 4). `hk-QcuoOgv2LI0` (a screen with a webcam window): the crop goes to the window (keys at 0.84 of the width; 98% of samples "inside", on the webcam's face, and the screen is lost): the layouts of P281 to P287 are what this video needs, and it is not judged here.

**The fault the reading found (seen in the frames, not only in the numbers).** On the two-camera podcast, when the camera cuts to the other speaker the crop does not always jump with the cut. In `us-f1NNmiz547U` #7 at about 14 to 17 s it stays where the first speaker was, so the second is half out of the picture for about 3 s, then slides; in #2 it slides across about 5 s (36.0 to 41.3 s, 352 px of 1,920) and once across 1.5 s (4.3 to 5.8 s, 317 px). In those seconds the centre crop is the better picture. **Cause:** these sources have a keyframe about every 5 s, so inside the 3 s budget one stretch of about 5 s is sampled finely and the rest of the short is sampled once every 5 s (73 of 75 passes of TE-38 ended `partial`); between two sparse samples the path eases from one place to the other across the whole gap, and the two cameras' pictures are alike enough that the histogram sees no shot change (D-634; P276's note). Inside the finely sampled stretch the face's jump is followed as a move (a 400 ms pan made longer by the filter), not taken as a cut. **Not changed in P280** (the gate was measured on this code, and the plan's place for it is the checkpoint): CP 1's questions 7 and 8 show the founder both moments, and the session report proposes, as `P280a`: finish a partial path in the background once the list is ready (P286's quiet upgrade, widened), and take a face that moves faster than a person can as a shot change.

**The fault fixed (P280a, D1, 2026-12-04; the founder's "Yes, Yes" to CP 1's questions 7 and 8).** Two rules. (1) `face_jump` (`offcut-vision/src/shots.rs`): between two samples that each hold exactly one sure face, a centre that moves more than `JUMP_MIN` = 12% of the width, faster than `JUMP_SPEED` = 0.75 of the width a second, with no face left where the old one was and none already where the new one is, is a shot boundary; the pass then reads every frame between those two samples, so the cut key is on the new camera's first frame. (2) A path that ended `partial` is read again without the 3 s budget (half the clip's length, 20 s to 120 s): the short on screen, an opened short, and every ready short of the list, in the background, once the list is ready (`frame-existing.ts`); the file is marked `finished`. The same shorts on the real product, the network replayed (no paid call), the exports read by the detector as above:

| Short | Before: cut keys, slides | After: cut keys, slides | Before: inside 15% | After: inside 15% | After: median off, worst |
|---|---|---|---|---|---|
| `us-f1NNmiz547U` #2 (CP 1's questions 7 and 8) | 2, **4 slides** (4.25-5.75 s, 8.5-10.0 s, 30.5-35.5 s, 36.0-41.25 s) | 10, **none** (8 jumps of the crop, each on a cut) | 95 of 112 (85%) | **119 of 119 (100%)** | 3.1%, 13.1% |
| `us-f1NNmiz547U` #7 | 2, the second speaker half out for about 3 s | 3, none (jumps at 13.0 and 14.0 s) | 87 of 92 (95%) | 96 of 97 (99%) | 2.7%, 23.8% (one sample, at 20.75 s) |
| `mov-RFxIm7fcB7c` #0 (the walking speaker) | 3, none | 3, none (**no cut invented**) | 78 of 79 (99%) | 77 of 77 (100%) | 4.4%, 13.8% |
| `mov-RFxIm7fcB7c` #6 | 2, none | 2, none | 57 of 60 (95%) | 59 of 61 (97%) | 6.9%, 33.2% (1.75 s and 11.75 s) |

**The finishing run** (after `shorts_ready`, so outside M1, M2 and M6): the podcast's 9 ready shorts, all `partial` after the first pass, were all `ok` after **119.7 s** (4 to 10 keys each before, 11 to 41 after); the walking speaker's 7 `partial` shorts after **46.6 s**. It runs one short at a time and gives way to an opened short, an export, a new run and a hidden list; TE-38's M3 and M4 are measured again with it in P288. **A side effect found and fixed in the same prompt:** read five times a second, 19 s of the walking speaker's short #6 held a second sure face in 1 sample of 100 (at 14.1 s; scores 0.92 and 0.75), and the interim rule "any sample with more than one sure face keeps the centre crop" dropped the whole shot to the centre; the rule now counts samples (one sure face in at least `SURE_SHARE` of them), and the shot is followed again (20 keys). P281's `decide` must hold to the same: one stray find is not "the number of faces changing".

**Moves per minute on a seated speaker.** `speech_60s_landscape.mp4` (M5): 15 keys in 60 s, about 7 moves a minute at `DEAD_ZONE` 20%. The founder's pre-flight answer (S1-A6) chose the calmer setting where a choice is needed; whether 7 a minute is calm enough is theirs to see in the pairs.

### TE-39: the kinds (plan §9; P281, D1, 2026-12-04): **94% of 274 named shots agree; no screen shot is Centre**

**What was read.** 70 ranges of the 14 videos (5 each: the recorded shorts where an answer exists, even 45 s ranges for `hk-JVhiHjqQNwc`, `two-80lpa` and `us-CZ5WyfbXtH4`) and the 7 `vision/` fixtures, each through the product's own clip path on the vision build with the fake API (no network, no paid call), dumped with the development hook `visionDump` into `$KIT/samples/` (numbers only, never staged). 344 shots; the 299 of at least 1.5 s were each looked at on a contact sheet (the frame at the shot's middle, with its numbers) and named Single, Split, Fit or Centre; 25 pieces of B-roll a viewer would take either way (a small figure far off, a hand, an eye) were left out of the score.

**The plan's measures did not separate a screen from a camera, so two were changed first.** "Unchanged within 8 luma levels" reads 0.92 on a calm talking head and 0.97 on a screen; edge density reads 0.08 to 0.17 on screens and 0.10 to 0.30 on studios. **Exactly unchanged** (a cell within 1 level, `STILL_LUMA` 2, each sample against the one before it in time) reads 0.93 to 0.99 on the screen recordings and at most 0.88 on a camera with a person in front of it (the calmest listener of a podcast 0.95, with a large face). Two more measures carry the rest: **the face's height** (a face in a speaker's window is 6% to 22% of the frame's height, a person in front of the camera 28% or more) and **whether a face is exactly where it was** (in a picture that does not change the detector gives the same box within 0.0003 to 0.001 of the frame; a living face strays 0.003 to 0.05).

**A second kind of cut was found in the same numbers.** A sample whose exact stillness is at least 0.30 below both its neighbours' is a picture that changed all at once: `us-v-U35n9L3h4`'s first range held 12 camera cuts between two framings alike in brightness that neither the histogram nor P280a's face jump saw, and the dark stage's cuts from wide to medium likewise. It is a shot boundary now (`shots::changed_at_once`), and the pass reads the exact frame of it as it does for a face jump.

| Named | Shots | Decided the same | Decided otherwise |
|---|---|---|---|
| Single (one person, or a pair that fits one crop) | 181 | 173 | 8 Fit |
| Split (a screen and its speaker's window) | 17 | 17 | none |
| Fit (a screen, a slide, a card; people too far apart; a stage seen whole) | 46 | 46 | none |
| Centre (footage with nobody; a photo held on screen) | 30 | 22 | 7 Fit, 1 Single |
| **All** | **274** | **258 (94.2%)** | 16 |

**Every screen shot is Split or Fit.** `hk-0v1MKQDr7d8`: 7 Split (slides with the speaker's window), 2 Single (the speaker full frame). `hk-QcuoOgv2LI0`: 5 Split. `hk-JVhiHjqQNwc`: 4 Split (two people in one small window), 5 Fit (the two side by side full frame, 3; the screen while it shows other faces as well, 2). `us-CZ5WyfbXtH4`'s four text cards and `us-gvgZfrIBT4s`'s 22 s chart: Fit. The fixtures as their recipes say: three faces Single, `two_faces` Fit, `screen_window` Split, `screen_only` Fit, `footage` Centre.

**The 16 that differ, all toward the whole frame but one.** Eight speaker shots shown whole: the face is sure in under 80% of the samples (a microphone or a hand in front of it, or a second face found behind the speaker: `us-EF3R5tkxrwo` four times, at 79%, 76%, 61% and 55%; `us-cc5C8hRblBY`'s 21 s walk at 78%; the stage speaker's `mov-RFxIm7fcB7c` range 2 at 66%; a dark film close-up; a commentator beside a television that shows faces). That is F-5's doubt as written. Seven Centre shots shown whole: a photo of several people held on screen and zoomed (3), a frozen film still with nobody in it (3: a still picture with no face cannot be told from a slide, and no slide may be Centre), an empty room on a tripod (the lower stillness line for pictures with no face, below). One photo of a person, zoomed, was followed as a person (1 sample).

**Limits, as measured.** A photo that is zoomed or panned cannot be told from footage (a rigid-motion test did not separate them): one face in it is followed, several show it whole; the founder's S2-A2 (a photo keeps the centre crop) holds for a photo that is held still with a large face (4 of 4 such shots: Centre). A screen that shows moving video with no face is not "still" and keeps the centre crop (none in the 14 videos). A speaker who does not move at all on a wide, still stage is read as a window (Split). The line at 80% is the plan's; three of the eight speaker shots shown whole are within 4 points of it.

**Rounds.** Three sets of rules were run over the same dumps: the plan's as written (calm talking heads and stage shots came out Split or Fit: seen on the sheets, not scored); exact stillness, the two screen tiers and the face's height; then the dominant face, the frozen picture, the half-hidden speaker and the lower line for a picture with no face (the score above). The last round moved two screens out of Centre (a two-line text card on black, edges 0.013; the chart, stillness 0.76).

### The blur's cost (D-639; P283's step 4, read in P284, D1, 2026-12-04): **PASS, a Fit export is as fast as a centre-crop one**

**How.** The vision build (`dist-vision`, the product's own, rebuilt at P284), one clip: `vision/screen_only.mp4` (1280 x 720, 19.5 s, 584 frames at 1080 x 1920, the Creator profile). With the pass on, its one shot is Fit: every frame is the blurred fill, the whole frame over it, and the texts. With the pass off (the development switch `visionOff`), the same clip is the centre crop, drawn by V4's path. Three rounds, the two arms alternated, two exports in each, the export cache emptied before each export; each timed from the click on Export to the file (`$KIT/runs/cost284/a`).

| | Exports (ms) | Median | Draw stage (median) | Encode stage (median) |
|---|---|---|---|---|
| Fit (the blurred fill) | 9,828, 9,619, 11,122, 9,596, 9,958, 9,722 | **9,775** | 1,270 ms | 7,415 ms |
| Single (the centre crop) | 9,692, 9,813, 9,871, 10,621, 9,454, 9,829 | **9,821** | 1,130 ms | 7,541 ms |

**Fit is 1.005 times as fast as Single (the line: at least 0.9).** The draw stage is 140 ms longer over 584 frames, 0.24 ms a frame (the blur's seven small passes and the second draw of the frame); the encoder is a little faster on the Fit picture (a still fill around a smaller picture: 3.0 MB against 5.3 MB), which makes up for it. No fallback was needed: three levels from a quarter of the canvas stay, and the fill ships blurred.

**Limit.** One clip, one machine. A Split frame draws the frame twice and the fill once: the same passes plus one draw; not timed apart.

### TE-40: text off the face (plan D-642, §12; P285, D1, 2026-12-04): **not 0 and 0. On the five drill clips the mouth is under a text 29 times instead of 83, the eyes 8 times as before; the last of six measurements ships and CP 2 asks at the listed times**

**How.** The five V6.3 drill clips (`offcut-lab/drills/renders/`: baseline, pauses, fillers, face, loudness; 1280 x 720 webcam recordings of 45 to 67 s, one speaker whose face is 0.4 to 0.7 of the frame's height and who leans in and out) through the vision build (`dist-vision`, the product's own, rebuilt for each round): local transcription, the rules plan (no AI call, so no hook title in these exports), the Creator profile, each short exported. **Before:** the same build with the pass off (the development switch `visionOff`; P279's identity test holds that build equal to the flags build when the pass is off). **After:** the pass on. Each export is measured by the lab (`scripts/analyze.py`): `text_covers_eyes` and `text_covers_mouth` count the runs of frames, read 5 a second, in which a caption's or an overlay's box covers more than 15% of the lab's own eyes or mouth zone (MediaPipe on the exported frames; the eyes 0.09 of the face's height each way, the mouth 0.08). Files: `$KIT/runs/te40/` (`r1` holds the before exports; `r6/table.txt` every remaining run).

| Clip (eyes / mouth) | Before | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 | Round 6 (ships) |
|---|---|---|---|---|---|---|---|
| baseline | 4 / 17 | 1 / 5 | 8 / 9 | 5 / 30 | 3 / 28 | 4 / 33 | 1 / 18 |
| pauses | 0 / 18 | 0 / 17 | 0 / 6 | 3 / 2 | 2 / 4 | 0 / 3 | 3 / 2 |
| fillers | 2 / 12 | 1 / 11 | 1 / 2 | 2 / 3 | 2 / 3 | 4 / 4 | 2 / 7 |
| face | 2 / 19 | 2 / 15 | 3 / 8 | 1 / 3 | 1 / 3 | 1 / 2 | 1 / 2 |
| loudness | 0 / 17 | 1 / 2 | 2 / 3 | 1 / 0 | 1 / 0 | 1 / 0 | 1 / 0 |
| **All five** | **8 / 83** | 5 / 50 | 14 / 28 | 12 / 38 | 9 / 38 | 10 / 42 | **8 / 29** |

**The rounds.**

1. **The plan's rule, a block for each place the face has** (the nearest placement that clears both bands; the event zone's three places). 5 / 50. Found: a key held the face's zone only where the crop had moved sideways, so a zone was 30 to 53 s old; in `face` the mouth was 0.17 of the height under where its key said. Captions were kept off a face that had moved away.
2. **The tracker keys the zone when the face moves up or down** (`ZONE_STEP` 0.03 of the height, eyes or mouth, at most one a second: 9 to 21 keys a clip, 3 to 13 before), and the captions keep their block across a move while it is clear. 14 / 28. Found: "the nearest placement that clears both bands" is very often between the eyes and the mouth, across the nose; there the head's next move puts the caption on the eyes (baseline: 8), and it reads as a bar across the face.
3. **A caption is above the eyes (40 lp of room) or stays at the clip's own place, never between the two**; the event zone is judged against the captions' lines, not their block, and has a fourth place, the bottom of the safe area. 12 / 38: the captions sit steadily on the forehead. Found: a stretch began half way back to a key that could be 10 s old, so in baseline the captions moved 5 s before the face did (eyes at 48 s); and baseline's list ("3 MISTAKES", on screen 20 s) went from the eye line to the bottom left, where the lab counts it over the mouth 17 times.
4. **The tracker also keys where the face still was at the sample before it moved**, so a stretch starts when the face moved. 9 / 38.
5. **Fewer keys, from the eyes alone.** `vision-framing.spec.ts` showed round 4's keys on a face that does not move (13 keys on the still-face fixture: a mouth that speaks and a box that stirs moved the zone by 0.03). The key is now made by the eyes only, at `ZONE_STEP` 0.05, and a key's mouth and height are the median of the last five readings. 10 / 42, within the measurement's own variation from round 4 (7 to 21 keys a clip).
6. **A move is one seen in two samples running**, in the same direction (the still-face fixture still had a key from a single reading at its last sample). 5 to 20 keys a clip. **8 / 29: this ships.** `vision-framing.spec.ts`: 20 passed.

Rounds 4 to 6 are measurements of one fix each, found by the round before or by the framing suite (decided unattended; the prompt's three rounds were spent at round 3).

**What remains in round 6, and why.**

| Clip | At (s, in the short) | What | Why |
|---|---|---|---|
| baseline | 7.4 to 27 | mouth x 15: the list "3 MISTAKES" at the bottom left | A face that fills the crop leaves no place clear of both bands for a 320 lp visual while the captions are above the eyes; the rule takes the place with the least over the eyes. Before, the list sat on the eye line, where the lab did not count its small text |
| baseline | 35.4 to 38.8; 42.0 | mouth x 3 and eyes 0.2 s at 37.2 (the from-to "9 seconds, 21 seconds"); mouth 3.0 s (the number "120,000 views") | The eyes are at 0.34 to 0.37 of the height: no caption fits above them (the caption track starts at 390 lp), so the clip's own placement stays, counted, and the visual has no place clear of both bands |
| face | 10.6 to 13.0 | eyes 0.4 s (the number "1,000"); mouth 0.4 s and 1.6 s (captions) | The speaker sits back between two samples; the key follows at the second sample |
| fillers | 21.0; 41.6 | eyes 0.6 s (the number "$1,568"); eyes 2.4 s (captions above the eyes as the head rises) | The head moves and the move is keyed two samples later (round 6's price); at 41.6 the rise is slow and under `ZONE_STEP` for 2 s |
| fillers | 10.6, 14.8, 21.0, 23.0, 35.0, 38.2, 45.6 | mouth 0.2 to 1.2 s, and 3.2 s at 38.2 (captions) | The head dips between two keys; at 38.2 the dip stays under `ZONE_STEP` |
| loudness | 2.4 | eyes 0.6 s (a caption) | The head moves between two samples |
| pauses | 3.4, 4.0, 42.0; 6.0, 12.4 | eyes 0.2 s each (the number "2 years ago", a caption); mouth 0.4 s, 1.6 s | 3.4 and 4.0 are the number in today's zone, which had the least over the eyes; the others are head moves between samples |

**Limits.** These clips are the hard case: a face that fills the 9:16 crop and never keeps still. A talking head of an ordinary size has its mouth above the default captions and nothing moves (`a_small_face_moves_nothing`). One machine, one export an arm a round; the lab counts runs, so one long visual counts many times. Rounds 2 to 6 measured the after arm only (the before arm does not depend on the change). Whether a caption on the forehead is better to look at than one on the mouth is the founder's to judge: CP 2 shows it. P288 measures again on 10 of CP 2's shorts.

### P288: the real product on the 14 videos (D1, 2026-12-04): **109 shorts, every one with a path; 8 of 47 exported shorts hold a stretch judged wrong; 47 event visuals are not drawn in Split shots; text is over a framed face 9 times in 12 shorts, 7 of them the hook title**

**How.** Each of the 14 videos through `dist-vision` (the product's build, after the blur's change above), the long job from the stored transcript (`master.json`), with the kit's driver (`harness/cp2-batch.sh`, `zz-cp2.spec.ts`). Five videos had a recording and were replayed; **nine were recording runs: the real `/shorts` and one real `/plan` a short** (DeepSeek, inside F-7). After the list is ready the driver waits until no path is owed and no poster is out of date (33 to 160 s), then writes every poster, every stored path and every stored plan, and exports: every short of the three screen sources and of `two-80lpa`, and two shorts of each other video (a seeded pick, 20261129). A short of a screen source with a Split shot is exported a second time with its stored path's Split keys made Fit (the blind pairs' other arm; the path is put back).

| Video | Network | Shorts | Exported | Time as Single / Fit / Split (%) | Paths ok / partial / none | Zone visuals in a Split stretch | Settled after (s) |
|---|---|---|---|---|---|---|---|
| `hk-0v1MKQDr7d8` | recorded | 8 | 8 + 8 as Fit | 13 / 0 / 87 | 8 / 0 / 0 | 23 of 26 | 103.4 |
| `hk-JVhiHjqQNwc` | recorded | 6 | 6 + 4 as Fit | 2 / 61 / 38 | 6 / 0 / 0 | 4 of 14 | 94.5 |
| `hk-QcuoOgv2LI0` | replay | 7 | 7 + 7 as Fit | 1 / 0 / 99 | 7 / 0 / 0 | 19 of 19 | 97.2 |
| `mov-RFxIm7fcB7c` | replay | 8 | 2 | 79 / 17 / 4 | 8 / 0 / 0 | 1 of 21 | 60.6 |
| `tar-3ZA5J0Ohz2o` | recorded | 10 | 2 | 83 / 17 / 0 | 9 / 1 / 0 | 0 of 15 | 135.1 |
| `tar-CPDUw2ZZkT0` | recorded | 8 | 2 | 82 / 16 / 3 | 8 / 0 / 0 | 0 of 13 | 110.2 |
| `tar-auBiZ41TBRQ` | replay | 8 | 2 | 79 / 21 / 0 | 8 / 0 / 0 | 0 of 12 | 33.9 |
| `two-80lpa` | recorded | 6 | 6 | 87 / 13 / 0 | 6 / 0 / 0 | 0 of 25 | 32.2 |
| `us-CZ5WyfbXtH4` | recorded | 7 | 2 | 44 / 56 / 0 | 7 / 0 / 0 | 0 of 21 | 89.4 |
| `us-EF3R5tkxrwo` | recorded | 8 | 2 | 67 / 31 / 2 | 7 / 1 / 0 | 0 of 16 | 126.7 |
| `us-cc5C8hRblBY` | recorded | 7 | 2 | 61 / 39 / 0 | 7 / 0 / 0 | 0 of 21 | 83.8 |
| `us-f1NNmiz547U` | replay | 9 | 2 | 100 / 0 / 0 | 9 / 0 / 0 | 0 of 19 | 159.6 |
| `us-gvgZfrIBT4s` | recorded | 8 | 2 | 73 / 27 / 0 | 7 / 1 / 0 | 0 of 16 | 90.4 |
| `us-v-U35n9L3h4` | replay | 9 | 2 | 97 / 3 / 0 | 9 / 0 / 0 | 0 of 27 | 83.5 |
| **All 14** | | **109** | **47 + 19 as Fit** | **61.8 / 17.9 / 20.3** | **106 / 3 / 0** | **47 of 265** | |

- **Every short has a path** (none `none`), 109 posters drawn, none left out of date. The three partial paths are shorts of many shots (39, 18 and 8 keys) whose finishing pass ended at its budget.
- **Event visuals hidden during Split shots (D-637, S2-A4): 47 of the 265 the plans asked for** (numbers 16, icons 14, emoji 8, lists 7, from-to 2), 46 of them in the three screen sources (46 of 59 there). The plans' items across the 109 shorts: 108 hook titles, 515 punch-ins, 271 emphases, 87 numbers, 83 emoji, 73 icons, 13 lists, 9 from-to.

**TE-39's kinds on the exports.** Each of the 47 exported shorts was read on a contact sheet of eight frames (`harness/cp2-sheets.sh`), with a closer look where a layout seemed off, against its stored path. The 47 hold 93 layout stretches (same-kind neighbours joined): 42 Single, 28 Fit, 23 Split. **84 are right by eye (90%; the line is 90%); 9 are not, in 8 shorts:**

| Short | Stretch | Shown as | What it is | Why |
|---|---|---|---|---|
| `tar-CPDUw2ZZkT0` #0 | 8.8 s | Split | A film scene: one figure, seen wide | A small face that holds its place in a still, detailed picture reads as a screen with its speaker's window; the Split runs on over the cut to the speaker |
| `us-EF3R5tkxrwo` #3 | the first 5.2 s | Split | The speaker, seen wide in a room of bookshelves | The same |
| `hk-QcuoOgv2LI0` #0 | 3.9 s | Centre | The board, zoomed in by the source, no camera box in view | No face, and the picture moves (the zoom), so it is not still enough to be a screen: **a screen shot comes out Centre** |
| `hk-0v1MKQDr7d8` #6 | the first 1.8 s | Single (the next shot's crop) | A title slide | The shot has no key of its own (the first key is the speaker's, at 1.8 s), so it takes that key's crop: **a slide is cropped** |
| `us-v-U35n9L3h4` #2 | the first 6.6 s | Centre | A tweet, shown as a still | No face; a white page with few edges is under `SCREEN_TEXT`, and the short's first shot has too few samples to be called still |
| `tar-auBiZ41TBRQ` #3 | about 3 s | Centre | Two title cards | Moving cards (the source animates them), no face: footage by the rule |
| `tar-CPDUw2ZZkT0` #0 and #3 | 5.6 s; about 4 s and 2 s | Centre | A title card; three book covers | The same (S2-A2's centre crop for photos, here on pictures of words) |
| `two-80lpa` #5 | the first 4.0 s | Single | One person above a wide question card | The face is followed; the card is wider than the crop |

**TE-39's second line, "no screen shot comes out Centre", is not met on these exports: two short stretches of the screen sources and one tweet.** P281 read 274 named shots and found none; these are shots of one or two samples, or stills the source moves, where the pass's two measures (how still the picture is, how full of edges) cannot tell a page from footage. **Not changed in P288 (decided unattended, reversible):** the pre-approved fallback for a screen shot still Centre is "force that kind to Fit", and the only rule that would do it here (any shot without a face shown whole) would also shrink every cutaway of the other videos, which the centre crop serves. CP 2's page states the eight shorts in its facts; a change is `P288a` at the founder's word.

Also seen, not layout faults: in `hk-0v1MKQDr7d8`'s Split shots the speaker's window is widened to its place and takes in a strip of the slide beside the camera (stray letters at the box's edge); in `hk-0v1MKQDr7d8` #7 the screen is a tweet whose words are too small to read at a phone's size.

**TE-40 on the exports.** The lab (`offcut-lab/scripts/analyze.py`, `text_covers_eyes`, `text_covers_mouth`) on 12 exported shorts with a face, from seven videos (`harness/te40-cp2.sh`):

| Short | Eyes | Mouth | Where |
|---|---|---|---|
| `us-f1NNmiz547U` #2 | 2 | 0 | The hook title, 0.0 to 1.8 s (1.6 s in all) |
| `us-f1NNmiz547U` #8 | 1 | 0 | A caption, 33.4 s, 0.2 s |
| `us-v-U35n9L3h4` #2, #8 | 0 | 0 | |
| `mov-RFxIm7fcB7c` #0 | 0 | 0 | |
| `mov-RFxIm7fcB7c` #3 | 2 | 2 | The hook title, 0.4 to 1.4 s, the speaker turned away |
| `two-80lpa` #1, #2 | 0 | 0 | |
| `tar-3ZA5J0Ohz2o` #1 | 1 (+4) | 1 (+4) | The hook title at 1.8 s (0.2 s); a caption at 4.0 s for 1.2 s, where the source itself cuts to a close-up whose face is 0.94 of the frame's height (no place is clear). The four in brackets: a Fit shot, see below |
| `tar-3ZA5J0Ohz2o` #7 | 0 | 0 | |
| `us-CZ5WyfbXtH4` #0 | 0 | 0 | |
| `us-EF3R5tkxrwo` #0 | 0 (+7) | 0 (+8) | All in Fit shots, see below |
| **12 shorts** | **6 (+11)** | **3 (+12)** | |

- **7 of 12 shorts read 0 and 0. On a framed face: the eyes 6 times, the mouth 3 times; 7 of the 9 are the hook title in a short's first two seconds** (D-642 as built: the hook title never moves; a stretch where it is over the eyes is counted). **The line (0 and 0) is not met.** CP 2 asks at the two longest: `us-f1NNmiz547U` #2 at 0:01 and `mov-RFxIm7fcB7c` #3 at 0:01.
- **The readings in brackets are not text over a face.** They fall in Fit shots (a cutaway shown whole). Five were looked at as frames: the captions are under the picture, over its blurred copy, and no face is under them; the lab's detector reads a face in the enlarged, blurred copy or in the film still.
- Seen on the sheets and not counted by the lab: in `two-80lpa` a number visual sits at the chin's height on a close-up (#1, #2).

**TE-41.** Six shorts of the screen sources are on CP 2's page as built, two of each source, picked by a fixed seed (20261204; `harness/cp2-pick.py`): `hk-0v1MKQDr7d8` #0, #7; `hk-JVhiHjqQNwc` #0, #2; `hk-QcuoOgv2LI0` #1, #6. The agent's own read, given as each question's recommended answer: 5 yes, 1 no (#7 of the first: the tweet). The founder's answers are the result (the line is 80% yes).

**The posters.** Ten posters of ten videos, by the same seed, are one sheet on the page. The agent's read: 7 good of 10 (the line is 8): in two the hook title is over the speaker's face or eyes (`mov-RFxIm7fcB7c` #6, `us-f1NNmiz547U` #2), in one it is close (`us-CZ5WyfbXtH4` #4).

**The real network again, with vision on (recorded, not gating; one run a source on `dist-vision`, Groq's free tier, the real Director and plans):**

| Source | Start to the Director's answer | Shorts prepared | List ready | Paused "busy" | Framed when ready |
|---|---|---|---|---|---|
| `us-f1NNmiz547U` | 118.6 s (no pause shown; the transcription itself was slow) | 8 in 52.0 s (6.5 s each) | 174.0 s | none shown | 2 of 8; the other 6 within 0.1 to 1.0 s |
| `hk-QcuoOgv2LI0` | 128.4 s, of which one pause | 8 in 40.3 s (5.0 s each) | 169.7 s | once, shown at 60 s, continued after 60.1 s | 7 of 8; the other 0.1 s after |
| `us-v-U35n9L3h4` | 59.7 s | 9 in 51.0 s (5.7 s each) | 112.1 s | none | 6 of 9; the other 3 within 0.3 to 0.7 s |

  Plans answered in 2.7 to 2.9 s at the median. **15 of 25 shorts (60%) had their path at the moment they were marked ready, 25 of 25 within 1.0 s after it** (P280's real runs: 19 of 21; the replayed gate: 71 of 75, 94.7%). The pass ends within a second of the short on either side; on the real network today it more often ended just after. D-620's line is measured on the replayed network and holds; this reading is beside it, and is in CP 2's facts.

**Spend (F-7).** Nine recording runs: 1,268,590 to 1,523,678 micro-USD ($0.255). Three real-network runs: to 1,621,138 ($0.097). P288 in all $0.353 (planned $0.40); the ledger stands at 1,621,138 of the 3,021,791 cap. **No real call owed.**
