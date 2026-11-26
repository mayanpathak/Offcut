# V6.4 experiments

Plan §16.1's rows, filled in by the prompts named. Readings on this machine are labelled **D1** (`BENCH_DEVICE=d1`). A reading states its build (debug or release, native or WASM in the browser) and what it does not cover.

| # | What | Prompt | Pass line | Reading | Result |
|---|---|---|---|---|---|
| TE-33 | Opus placement in Chromium: description or none; edit list vs pre-skip; **the whole file, a region from 30 s, and a part file**, on ffmpeg's direct MP4 and yt-dlp's WebM-to-MP4 structure | P243 (P245 repeats the part on `remux_range`'s output) | Every click within ±1 ms of the AAC twin; whole files also of `decodeAudioData` | — | — |
| TE-36 | `detect` and `shorts_from_rules` over a 45-minute transcript (synthetic 9,000 words) on D1 | P241 (`detect`), P250 (`shorts_from_rules`) | Under 2 s each | **`detect`, first reading (P241, D1, 2026-11-26):** native, **debug** build, `cargo test`; 9,000 words (the reference clip's 129 recognised words repeated, one word every 300 ms over 45:00), normalised into 1,187 sentences in 20 ms; a neutral `Prosody` (every `energy_z` and `pitch_z` 0.0, as `offcut-detect`'s tests use); `DetectorConfig::default()`; five runs: **88, 88, 98, 133, 87 ms**, 210 events. Not covered: release WASM in the render worker (P250 measures `shorts_from_rules` and repeats `detect` there) | `detect`: pass (about 15 times under the line in a debug build; no per-window fallback needed) |
| TE-34 | Time to the list and per stage on a real **20-30-minute** video (AQ-7), D1, **on Groq's free tier**: the time spent paused "busy" recorded apart from the transcription's working time, every stage also per minute of source | P269 | PS §20.2A scaled to the video's length: the Director about 1.5 min, parts 1 min, 8 shorts 8 min (no vision in V6.4) | — | — |
| TE-35 | Part edges: clipped syllables at part edges and joins on real shorts (offcut-lab `splices.py`, listening at each) | P269, QT | 0 clipped words in at least 40 part edges | — | — |
| TE-17 (shorts) | Part copies for 8-10 shorts of a real source: time, bytes | P269 | Recorded (TS §53.3) | — | — |
| TE-19 | Director quality: the labelled set through two candidates (F-8) | P270 | ≥ 60% of the chosen model's shorts rated postable by the founder (yes/no) | — | — |

## Readings beside the rows (P241)

- **D-594, sentence lengths of `long_12min.mp4`'s fake transcript** (`web/tests-e2e/helpers/long-windows.ts`: nine loops of the reference clip's cloud answer without Groq's invented "Thank you."): 127 words and 16 sentences a loop (split at `.` `?` `!`), 144 sentences in all; lengths 0.98 to **5.38 s**; **0 of 144 over 25 s** (`MAX_SENTENCE_MS`). The founder's first videos (F-7) are read in N1 (P253) before P248's split decision is final.
- **D-571, `heard_words` on a whole-source profile** (native, debug): a synthetic 45:00 profile (270,000 windows of 10 ms) and 9,000 words. With pauses of 60 ms between words (under `HEARD_PAUSE_MIN_MS` = 150 ms) no edge moves and it takes 24 ms; with pauses of 150 ms every word's edges move to the voice (9,000 of 9,000) in **1,264 ms**. It runs on a whole-source profile with no change to `heard.rs`. P248 states its time in the release WASM build; if it is over 1 s there, P248 runs it per part window (a call per part, not a change to `heard.rs`).
