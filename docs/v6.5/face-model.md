# V6.5: the face detector's file

Plan D-625 and D-626; the founder's F-9 ("whichever candidate passes TE-23 with a permissive licence is approved"). Chosen by TE-23 in P272 (2026-12-03, D1, Chrome 158). P275 puts the file in the build with its `LICENSE.txt` and writes `web/src/config/models/face.json` from this record; INV-20's check uses the SHA-256 below.

## The chosen file

| | |
|---|---|
| Model | **YuNet** ("a light-weight, fast and accurate face detection model", Shiqi Yu and others; the paper "YuNet: A tiny millisecond-level face detector") |
| File | `face_detection_yunet_2026may.onnx` |
| Origin | OpenCV Zoo, `https://github.com/opencv/opencv_zoo`, folder `models/face_detection_yunet/`, at commit `48b10fa505aeb51fbd127fc60a5c660040e823b7` (the repository's head on 2026-12-03). Download: `https://github.com/opencv/opencv_zoo/raw/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet/face_detection_yunet_2026may.onnx` |
| Bytes | 229,738 |
| SHA-256 | `ebafce4e3c118d6554634be5c27ab333b4c047a9a8c3faf1d7cf93101c22f0f0` |
| Licence of the model | **MIT.** The folder's own `LICENSE` reads: "MIT License / Copyright (c) 2020 Shiqi Yu <shiqi.yu@gmail.com> / Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software…". That text goes into the build as `LICENSE.txt` beside the file |
| Licence of the repository | Apache License 2.0 (the repository's root `LICENSE`) |
| Input | One picture, `float32`, shape `[1, 3, height, width]`, blue-green-red order, values 0 to 255, height and width multiples of 32. **Offcut's size: 640 on the long side** (640 × 384 for a 16:9 frame, the frame scaled into the top-left and the rest black) |
| Output | Twelve tensors (`cls_8/16/32`, `obj_8/16/32`, `bbox_8/16/32`, `kps_8/16/32`): per cell of the three grids a score, a box and **five points: right eye, left eye, nose tip, right and left mouth corner**. Decoding is the caller's (score = √(cls × obj); box and points relative to the cell, times the stride), then overlapping boxes are thinned (overlap limit 0.3) |
| Runs on | ONNX Runtime's WebAssembly backend (CPU), one thread, in the vision worker |

The model card's notes that matter here, quoted: "`face_detection_yunet_2026may.onnx` is the default model with **dynamic input shape** (symbolic `height` and `width` dims)… It is re-exported from `face_detection_yunet_2023mar.onnx` with static H/W dims replaced by symbolic dims"; "This model can detect **faces of pixels between around 10x10 to 300x300** due to the training scheme". At 640 on the long side that is a face from about 3% to about 83% of a 16:9 frame's height; a face that fills more of the frame than that may be missed, and such a shot then keeps today's centre crop.

## Why this one (TE-23, in short; the numbers are in `experiments.md`)

- On 140 frames from the 14 test videos (121 with a face, 14 without, 5 set apart as ambiguous): **a face found in 120 of 121 face frames (99.2%)**, every face in a small window over a screen (27 of 27 frames), every two-person frame, **no find on the 14 frames without a face**; 29 ms a frame on one thread (18 ms on two).
- The same weights with the fixed 640 × 640 input (`face_detection_yunet_2023mar.onnx`, SHA-256 `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4`, 232,589 bytes) gave the same finds at 49 ms a frame: not chosen, because it computes 40% of its picture on black padding.
- 480 on the long side also passes (120 of 121, 16 ms) but scores the walking speaker's wide shots 0.70 to 0.80 where 640 scores 0.83 or more: kept as the fallback if the speed gate on the product (TE-38) needs the time.

## The candidate not chosen

**BlazeFace, short range** (MediaPipe's detector; an ONNX export by Unity Technologies): `blaze_face_short_range.onnx` from `https://huggingface.co/unity/inference-engine-blaze-face` at revision `6b3dcfdd87c36a157477329821bab552eddc8f79`, 418,465 bytes, SHA-256 `587fa34c93de9a523e691669d2405671d67faad86e595e9a63c6d3db401f18f4`; the model card states `license: apache-2.0`. Its input is fixed at 128 × 128, so a whole 16:9 frame leaves a small face a few pixels high: a face found in 65% of the face frames whole, 83% with three square tiles, 93% with eleven tiles (at 49 ms, the cost of YuNet at 640 × 640), and never both faces of a small two-person window. It does not reach TE-23's 95%. Its licence was clear; it was dropped on recall alone. It is in the kit, not in the repository.

## What P281 must know (seen in TE-23's pictures)

The detector also finds **faces that are not the speaker**: photographs on a television behind a speaker (`tar-auBiZ41TBRQ`: seven small faces beside the one large one), a skull drawing on a web page (`hk-JVhiHjqQNwc`), and computer-made faces in film footage. "Two or more faces: the whole frame" (F-5, D-636) must therefore compare sizes (a face a fraction of the largest one's height is not a second speaker) before it gives up a Single shot.
