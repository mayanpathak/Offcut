# V6.3 experiments and readings (v6.3implementation §16)

Each reading is dated and names its device (`d1` is the founder's machine). Rows are filled by the prompt named; an empty row has not been read yet.

## TE-32 — Rules and model cuts (P220, P239)

What the rules plan (`from_rules_cuts`) and the model (prompt v3, Flash, thinking off) propose and what V-7 keeps, per transcript: cuts proposed by kind, kept, dropped by reason, seconds removed, share of the clip. Pass: every plan parses; share at most 40%; CP 1 agrees.

| Date | Transcript | Producer | Proposed (lead/trail/gap/keep_gap/words) | Kept | Dropped by reason | Removed (s) | Share | Tokens in/out | Status |
|---|---|---|---|---|---|---|---|---|---|
| 2026-11-19 | `a01` (reference clip, 74.7 s; word times per N1-Q4: 116 from the cloud fixture, 41 from the README's sentence spans) | model | 0/1/5/0/0 | 6 (`gap:43`, `59`, `72`, `117`, `126`, `trail`) | none | 7.8 | 10.5% | 7,898 (1,664 cached) / 723; 6.2 s | pass |
| 2026-11-19 | `a01` | rules | 1/1/4/0/0 | 6 | none | 8.8 | 11.8% | n/a | pass |
| 2026-11-19 | `w01` (29.8 s, synthesized times; §7.3's duration) | model | 1/1/5/0/0 | 6 | `TooClose` 1 | 1.2 | 4.0% | 6,257 (4,736) / 581; 3.7 s | pass |
| 2026-11-19 | `w01` | rules | 1/1/0/0/0 | 2 | none | 0.8 | 2.7% | n/a | pass |
| 2026-11-19 | `w02` (27.0 s) | model | 0/0/0/0/0 | 0 | none | 0 | 0% | 6,062 (4,736) / 459; 3.1 s | pass (no cut proposed) |
| 2026-11-19 | `w02` | rules | 1/1/0/0/0 | 2 | none | 0.8 | 3.0% | n/a | pass |
| 2026-11-19 | `w03` (27.9 s) | model | 1/1/0/0/0 | 2 | none | 0.6 | 2.1% | 6,208 (4,736) / 549; 3.7 s | pass |
| 2026-11-19 | `w03` | rules | 1/1/0/0/0 | 2 | none | 0.8 | 2.9% | n/a | pass |
| 2026-11-19 | `w04` (24.5 s) | model | 0/0/0/0/0 | 0 | none | 0 | 0% | 6,016 (4,736) / 442; 2.9 s | pass (no cut proposed) |
| 2026-11-19 | `w04` | rules | 1/1/0/0/0 | 2 | none | 0.8 | 3.3% | n/a | pass |
| 2026-11-20 | `a01` (reference clip in the real product: 74.7 s, Groq's 155 words, the heard transcript) | model (prompt v3) | 1/1/5/0/0 | 7 (`lead`, `gap:43`, `59`, `117`, `123`, `126`, `trail`), all placed | none | 6.6 | 8.9% | 8,061 (4,736) / 816; 4.8 s | pass |
| 2026-11-20 | `a01` (the same clip, AI plan off) | rules | 1/1/2/0/0 | 4 (`lead`, `gap:43`, `gap:126`, `trail`) | none | 5.1 | 6.9% | n/a | pass |

**P220's five calls (2026-11-19, `d1`).** `deepseek-flash`, thinking off, `json_object`, temperature 0.2, through the server's own adapter and `parse_plan` with prompt v3 (`system_prompt_v3`, `user_message`, `output_schema_v3`), zero prosody (written transcripts). Five calls, no re-ask, no timeout: every plan parsed on the first answer (items skipped 0). Cost at `.env`'s prices: 13,040 micro-USD (about $0.013) for the five. The model proposed no `words` and no `keep_gap` cut (the written transcripts hold no filler or false start); two of five proposed no cut at all, where the rules give a lead and a trail; on `a01` it took `gap:72` (1.1 s, under the rules' 1.2 s) and left the 1.3 s lead the rules cut. Item drops (validation of the items, unchanged from V6.2): `a01` 1 of 10, `w01` 2 of 8, `w02`-`w04` 1 each. Annotated transcripts (model and rules side by side): `~/v6.3-review/cp1/model/`.

**P239's real calls (2026-11-20, `d1`).** The flags build behind a same-origin proxy to the local API (the real `.env` keys, never `.env.deploy`; local database only), signed in as a local test address by a magic link written into the local database. **DeepSeek, 2 calls** (`deepseek-flash`, prompt v3 with `cuts: true`, the reference clip's transcript only): call 1 (the product run) 8,061 input (4,736 cached) / 816 output tokens, 4.8 s in the browser, 12 items, none skipped, 7 cuts; call 2 (the "Planning the edit" capture) 8,061 (7,808 cached) / 747, 11 items. Both parsed on the first answer, no retry. Cost at `.env`'s prices, cached input counted in full: **$0.0067** for the two (cap $0.10). **Groq, 3 calls** (`whisper-large-v3-turbo`, the reference clip only): 1.6 s, 0.8 s, and the capture's; 155 words each. The model took the rules' lead and trail with larger keeps (400 and 600 ms) and three more pauses than the rules (`gap:59`, `117`, `123`, each 0.4-0.6 s removed); the rules' `gap:43` and `gap:126` are the model's too.

## TE-22 — Preview across a join (P239)

On `speech/speech_20s_long_pause_4k.mp4` (3840×2160, a keyframe every 4 s) and the 720p reference: one **cut** join (the rules' shortened 5 s pause) and one **stitch** join (a dev `Assembly` of three parts). Join stalls (frames later than the late-frame budget at a join) and the worst late frame. Pass: no stall above the budget at 720p; 4K recorded, not gating.

| Date | Device | Clip | Join | Stalls | Worst late frame (ms) | Notes |
|---|---|---|---|---|---|---|
| 2026-11-20 | `d1` | reference recording, 720p (70.1 s cut) | cut: the rules' `gap:42` join at 19.4 s | 0 of 94 frames | 16.0 | Whole play: 8 late of 2,133, worst 26.8 ms; 3 s away from any join: 0 of 93, 14.1 ms |
| 2026-11-20 | `d1` | reference recording, 720p (short of 3 parts, 22.6 s) | stitch: joins at 8.0 and 16.0 s | 0 of 92 frames | 10.4 | Parts 40-48, 8-16, 24-31 s (CP 2a's); whole play: 0 late of 678, worst 24.5 ms; away: 0 of 93, 8.5 ms |
| 2026-11-20 | `d1` | `speech_20s_long_pause_4k.mp4` (14.9 s cut) | cut: the shortened 5 s pause, joins at 5.3 and 7.9 s | 0 of 93 frames | 24.5 | Not gating. Whole play: 3 late of 465, worst 30.1 ms; away: 0 of 94, 11.6 ms |
| 2026-11-20 | `d1` | `speech_20s_long_pause_4k.mp4` (short of 3 parts, 11.0 s) | stitch: joins at 4.0 and 8.0 s | 0 of 93 frames | 29.3 | Not gating. Parts 12-16, 2-6, 16-20 s; whole play: 0 late of 328, worst 20.2 ms; away: 0 of 92, 17.3 ms |

**How read (P239).** The flags build (`cuts` on) with the fake API (no paid call), a throwaway driver of the player's own statistics (`data-frames`, `data-late`, `data-max-drift-ms`, D-155). For each case: a 3 s play from 1.5 s before the first join (**Stalls**: frames later than the late-frame budget in that play; **Worst late frame**: its worst drift between frame and sound), the whole program from 0, and a 3 s play at least 3 s from any join for comparison. The table's shape, an average-or-count and a worst per measurement, is the study's frame-loader performance cases' (TE-22's Tooscut line). **Pass at 720p** (no stall above the budget at a join): **pass**. The 720p short could only be read after P227a (Entry 120): before it, a short of the reference recording failed to prepare (`PartFiles`).

## TE-17 — Part copies (P239)

`remux_range` from the read-in-place reader into OPFS: copy time and bytes per minute of part, at 720p and 4K (budget TS §53.3).

| Date | Device | Source | Part length (s) | Copy time (ms) | Bytes | Bytes per minute |
|---|---|---|---|---|---|---|
| 2026-11-20 | `d1` | reference recording, 720p H.264 (read in place) | 17.0 (part 8-16 s with its handle, from the keyframe at 0) | ~122 | 8,275,320 | 29.2 MB |
| 2026-11-20 | `d1` | reference recording, 720p | 10.5 (part 24-31 s, from the keyframe at 21.5 s) | ~41 | 5,003,430 | 28.5 MB |
| 2026-11-20 | `d1` | reference recording, 720p | 12.1 (part 40-48 s, from the keyframe at 36.9 s) | ~71 | 5,831,161 | 28.9 MB |
| 2026-11-20 | `d1` | `speech_20s_long_pause_4k.mp4`, 3840×2160 H.264 | 7.0 (part 2-6 s with its handle, from 0) | ~146 | 7,923,901 | 67.9 MB |
| 2026-11-20 | `d1` | `speech_20s_long_pause_4k.mp4` | 12.0 (parts 12-16 and 16-20 s in one file, from the keyframe at 8 s) | ~143 | 13,707,714 | 68.5 MB |

**How read (P239).** `makeShort` on the flags build; a watcher in the page polled the short's `parts/` folder in OPFS every 10 ms from the call, so a copy time is when that file last grew less when the one before it did (±10 ms; the first includes `shortClipInfo` and `planPartFiles`). A part file holds its part widened by `PART_COPY_HANDLE` (1 s) and back to the keyframe before it, so its length is more than the part's. The whole `makeShort` (copies, decode, join, chain, plan, scene) took 926 ms (720p, 23 s of parts) and 863 ms (4K, 12 s). Recorded, not gating (TS §53.3).

## D-516 — Restore time (P236)

Restoring one cut on a 90 s clip: `buildTimeMap`, `assemble`, `setScene` from memory. Pass: under 100 ms on `d1`.

| Date | Device | Clip | Cuts | Restore (ms), median of 5 | Notes |
|---|---|---|---|---|---|

## Fixtures (P214, 2026-11-18, `d1`)

| Fixture | Read | Value |
|---|---|---|
| `speech/speech_60s_markers.mp4` | keyframes | every 4.000 s (0 to 56) |
| `speech/speech_60s_markers.mp4` | white markers (uniform luma 235) | 5, 15, 25, 35, 45, 55 s |
| `speech/speech_60s_markers.mp4`, `speech/speech_60s_portrait.mp4` | a white frame of the reference recording itself (uniform luma 255) | 4.033 s |
| `speech/speech_20s_long_pause_4k.mp4` | size, frames, keyframes | 3840×2160, 600, every 4.000 s (0 to 16); 22.7 MB |
| `ok_bframes.mp4`, `rej_hevc.mov` | B-frames, boxes | `has_b_frames` 2; `ctts`, `elst`, `stss` |
| `ok_rotated_90.mov` | boxes | `elst`, `stss`; no `ctts` |
| `rej_hdr_hlg.mov` | `colr` | present (HEVC Main 10, HLG): the only fixture with one |
| all of `fixtures/.gen` | regenerated | 32 fixtures in 2 min 24 s; step 8's probe check passed |
