# V6.3 experiments and readings (v6.3implementation §16)

Each reading is dated and names its device (`d1` is the founder's machine). Rows are filled by the prompt named; an empty row has not been read yet.

## TE-32 — Rules and model cuts (P220, P239)

What the rules plan (`from_rules_cuts`) and the model (prompt v3, Flash, thinking off) propose and what V-7 keeps, per transcript: cuts proposed by kind, kept, dropped by reason, seconds removed, share of the clip. Pass: every plan parses; share at most 40%; CP 1 agrees.

| Date | Transcript | Producer | Proposed (lead/trail/gap/keep_gap/words) | Kept | Dropped by reason | Removed (s) | Share | Tokens in/out | Status |
|---|---|---|---|---|---|---|---|---|---|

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
