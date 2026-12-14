# V6.7 experiments (TE-50 to TE-55)

Made by Setup from plan §16 (`docs/v6.7/v6.7implementation.md`). Each section gives the question, the method, the pass line, what happens if it fails, and the result. The prompt that runs an experiment writes its result here, in the same commit as its changelog entry.

## The reference: CP 0 (the mixing experiment, heard 2026-12-13)

- Sync: 0 ms off on all 9 wipes.
- Words: heard the same with music, at most one word apart a short.
- Loudness: −14 LUFS.
- Peaks: −0.9 dB or lower. CP 0's mixes rose 0.2 to 0.5 dB above their originals (`work/verify.json`).
- Seams: 4 of 5 within 10 ms of the beat. The fifth (`upbeat-drive`, −232 ms) has a jump of exactly 16 bars; that track's hits move between the beat and the off-beat.
- The founder: "fine … just a little bit of more loud" (F-9). V6.7's music is 3 dB louder than CP 0.

CP 0's scripts and readings are copied into `$KIT/cp0/` (outside the repo).

## TE-50: Do the rules and the AI pick a fitting track, and does prompt 4m leave the edit plan as good?

- **Method.** The 11 shorts of CP 0 and batch 2. The rules (P346) and the AI through prompt 4m (P348, about 13 real calls) are compared with CP 0's hand picks. In the same calls, each 4m plan is compared with the recorded prompt-4 plan of the same short (CP 0's five in `$KIT/cp0/round2/plans/`; batch 2's in the experiment's `replay/` and `runs/`). Measured: `validate`'s kept count, the kinds, first-try parse, answer time.
- **Passes when.**
  - The rules give the same mood on at least 7 of 11.
  - The AI gives valid ids on 11 of 11, and the same mood on at least 9 of 11 (or the founder prefers the AI's pick at CP 1).
  - The plan keeps within ±1 item of prompt 4's, with no new parse failure.
- **If it fails.** Tune the bands (rules) or the paragraph (AI) once each. Then (U): keep the rules' mood first in the prompt, and report.
- **Result.** Pending (P346, P348).

## TE-51: Can the product tell a music bed from a quiet room?

- **Method.** `bed_of` on:
  - `two-80lpa` (a bed: `Music`);
  - the `tar-*` film shorts (their own sound: `Music` by F-6, confirmed in B4's pre-flight, since CP 0 played them with music);
  - the `us-*`, `mov-*` and `hk-*` sources (`Quiet`).
- **Passes when.** Every labelled source is classified right.
- **If it fails.** The fallback agreed in B4's pre-flight. Recommended: a high-precision threshold that catches `two-80lpa` and may miss other beds. The other option: every source reads `Quiet`, so music is always added. Without that answer it is a stop (S), since it touches F-6.
- **Result.** Pending (P350).

## TE-52: Does the product sound like CP 0, 3 dB louder?

- **Method.** The product's mix of CP 0's five shorts: offline in P337, through the export in P345.
- **Passes when.**
  - Music under the voice: each short's CP 0 reading plus 3.0 dB, ±1.0. The measure is `verify.py`'s `music_minus_voice_under_speech_db` on `mix_program_stems`' buses (D-736).
  - Every wipe's whoosh peaks on its cover frame (±1 frame).
  - Loudness: within ±0.2 LU of the same short exported without sound (the mix itself ±0.1, plan §8).
  - Sample peak ≤ −1.5 dBFS, and true peak ≤ −0.9 dBTP (CP 0's worst, heard as fine).
  - Words heard with music equal those without, ±1 a short.
- **If it fails.** A difference is a bug of the port, fixed until it passes. Still failing at the prompt's end: (S).
- **Result, offline (P337, 2026-12-15): pass, 5 of 5.** The product's `mix_program` on each short's as-made voice (the two channels' mean, as CP 0 read it), its library take (`library/tracks/*.m4a`, measured timing) and CP 0's kept cues from the pack (`crates/offcut-dsp/tests/cp0_mix.rs`, feature `stems`, `#[ignore]`). Measured by `$KIT/te52/te52.py`, which applies `verify.py`'s formulas.

  | Short | Music under the voice (dB) | CP 0 + 3 | Mix / voice LUFS | Sample peak | True peak | Whoosh peak − cover | Fit |
  |---|---|---|---|---|---|---|---|
  | 1-sleep-podcast | −16.66 | −16.5 | −14.35 / −14.32 | −1.50 | −1.41 | 0, 0 ms | one jump |
  | 2-alcohol-rem | −16.66 | −16.6 | −14.53 / −14.50 | −1.50 | −1.46 | 0, 0, 0 ms | one jump |
  | 3-battle-war | −16.97 | −17.1 | −14.35 / −14.33 | −1.50 | −1.41 | (no wipe) | one jump |
  | 4-marriage | −14.13 | −14.6 | −14.11 / −14.09 | −1.50 | −1.43 | 0, 0 ms | one jump |
  | 5-youtube-views | −16.36 | −16.6 | −14.02 / −14.01 | −1.50 | −1.43 | 0, 0 ms | one jump |

  - Two bugs were found on the way, and fixed in P337. First, the harness's `ffmpeg -ac 1` folded the export's two equal channels 3 dB hot; it now decodes two channels and takes their mean. Second, one pass of the loudness match left `4-marriage` 0.23 LU under its voice: the limiter holding the voice's own −1.5 dBFS peaks took loudness back. The match now reads again after the limiter and corrects, at most 3 passes, until within 0.05 LU.
  - The whoosh is read as CP 0 defines a sound's peak: the start of the loudest 5 ms frame.
  - "Words heard with music" and the export's loudness against the same short without sound are P345's, through the export.

## TE-53: Are the bars where the manifest says?

- **Method.** Each track is decoded by `decodeAudioData` in the browser: a scratch page saves the decoded PCM, and `te53_fit.rs` fits it. Measured: decoder delay, `decoded_samples`, precise bpm (CP 0's `tempo.py` fit), first downbeat, natural end. Fits at 3, 8, 20, 45, 90, 95 and 120 s, and which fallback step each used. P329 writes the kit side: first guesses in `$KIT/library/timing-guess.json`.
- **Passes when.** Every jump is a whole number of bars at the fitted bpm (|Dp − k·bar| ≤ 10 ms) on all 11 tracks. Beat phase at the seam is reported only (CP 0's `upbeat-drive` read −232 ms with an exact 16-bar jump).
- **If it fails.** Swapping in the track's other take is (U). Leaving a track out of version 1 is (S).
- **Result.** Pending (P329 kit side, P341).

## TE-54: What does the mix cost?

- **Method.** `mixProgram` on 30, 60 and 90 s shorts on D1 (P345).
- **Passes when.** A 60 s short mixes in at most 250 ms (G-9's share).
- **If it fails.** G-9's two changes.
- **Result.** Pending (P345).

## TE-55: Your own file

- **Method.** Files derived by the kit from library takes with ffmpeg (plan §1A; none committed, no new recording):
  - mp3, m4a, wav, ogg and flac files of 3 minutes;
  - a 15-minute mp3;
  - a mono file, a 6-channel file and a 44.1 kHz file.

  Measured on D1 (P352): decode and import time, peak memory, channel mapping.
- **Passes when.** Each imports in under 3 s, and no tab goes above 1.5 GB.
- **If it fails.** Lower `OWN_MAX_MIN` (U).
- **Result.** Pending (P352).
