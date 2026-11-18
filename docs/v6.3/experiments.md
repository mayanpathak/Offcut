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

**P220's five calls (2026-11-19, `d1`).** `deepseek-flash`, thinking off, `json_object`, temperature 0.2, through the server's own adapter and `parse_plan` with prompt v3 (`system_prompt_v3`, `user_message`, `output_schema_v3`), zero prosody (written transcripts). Five calls, no re-ask, no timeout: every plan parsed on the first answer (items skipped 0). Cost at `.env`'s prices: 13,040 micro-USD (about $0.013) for the five. The model proposed no `words` and no `keep_gap` cut (the written transcripts hold no filler or false start); two of five proposed no cut at all, where the rules give a lead and a trail; on `a01` it took `gap:72` (1.1 s, under the rules' 1.2 s) and left the 1.3 s lead the rules cut. Item drops (validation of the items, unchanged from V6.2): `a01` 1 of 10, `w01` 2 of 8, `w02`-`w04` 1 each. Annotated transcripts (model and rules side by side): `~/v6.3-review/cp1/model/`.

## TE-22 — Preview across a join (P239)

On `speech/speech_20s_long_pause_4k.mp4` (3840×2160, a keyframe every 4 s) and the 720p reference: one **cut** join (the rules' shortened 5 s pause) and one **stitch** join (a dev `Assembly` of three parts). Join stalls (frames later than the late-frame budget at a join) and the worst late frame. Pass: no stall above the budget at 720p; 4K recorded, not gating.

| Date | Device | Clip | Join | Stalls | Worst late frame (ms) | Notes |
|---|---|---|---|---|---|---|

## TE-17 — Part copies (P239)

`remux_range` from the read-in-place reader into OPFS: copy time and bytes per minute of part, at 720p and 4K (budget TS §53.3).

| Date | Device | Source | Part length (s) | Copy time (ms) | Bytes | Bytes per minute |
|---|---|---|---|---|---|---|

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
