# V6.5: what was read in Tooscut, and what Offcut took from it

Plan D-614 and TS §53.4: Tooscut (`../old_project_study_editor/`) is read for ideas only, in the prompts that name it, those files and functions and nothing else. This file records each reading in prose. No code is copied or translated, and the folder is named in no source file. Each prompt that reads Tooscut adds its section here.

## P272: how single frames are taken from a file

**Read:** `render-engine/src/video-frame-loader.ts`: `getImageBitmap`, `getImageBitmaps`, `getVideoFrame`, `getRgbaData`; `render-engine/tests/video-frame-loader.test.ts`: the two "performance" cases.

**What Tooscut does.**

- **One frame at a time, by time.** `getImageBitmap` asks a media library for the sample shown at a time, draws it onto a new canvas of the video's full size (the library's draw applies a rotation), closes the sample, and makes a bitmap of the canvas. Finding the sample is the library's work: it seeks to the keyframe before the time and decodes forward to it.
- **Several frames in one call.** `getImageBitmaps` first checks that the times asked for only go forward. If they do, it opens one forward reader over the whole stretch and walks it once, closing each frame as the reader passes it, and keeps the drawn form of a frame when two times fall on it. If the times jump backward, it falls back to one request per time. Its comment gives the reason: decoding forward once is much faster than seeking again and again. A `finally` closes the frame in hand and ends the reader on every path out.
- **A frame for the GPU.** `getVideoFrame` gives the decoder's own frame in its export mode (no canvas), and a frame made from a bitmap in its preview mode.
- **Pixels.** `getRgbaData` draws the bitmap onto a second full-size canvas and reads all of it back.
- **The performance cases** time 30 forward reads and 8 random seeks and print the average and the worst. They assert only a generous limit; the numbers are there to be read.

**Adopted, and how Offcut's differs.**

- **Decode a stretch forward once; never seek per sample.** Offcut's refinement (plan D-630) decodes the stretch between two keyframes in one run and takes its 5 samples a second from that run. It differs in that the stretch is chosen from Offcut's own sample table, and frames that are not samples are closed inside the decoder's output callback, before anything else happens.
- **Close every frame as soon as it has been used, on every path.** In Offcut the frame is closed straight after it is drawn onto the analysis canvas; the detector works on the small copy.
- **Time both shapes and print them.** TE-23 and TE-37 record a keyframe decoded alone and a stretch decoded forward as separate figures, as readings rather than tight assertions.

**Not adopted, and why.**

- **Looking a frame up by time through a library.** Offcut's keyframe pass takes sync samples straight from the file's sample table: a sync sample decodes alone, so nothing is decoded forward to reach it. That is what makes the pass cheap enough to hide in the plan's wait (TE-37: about 9 ms to decode a 1080-line keyframe alone; the detector is the larger cost). No media library is added (F-9 allows none).
- **A full-size canvas and a bitmap for every frame.** The pass draws the decoder's frame once, scaled, onto one reused 640 × 384 canvas and reads back only that (measured: 12 to 15 ms from a 1080-line decoder frame), instead of a full-size draw, a bitmap and a full-size read-back.
- **Rotation by drawing.** A rotated source gets no path in V6.5 (plan §1.2), so the pass never turns a frame.
- **A bitmap as the unit handed on.** Nothing leaves the worker but numbers: the face samples and then the path's keys.

## P276: batches, and what is released after each

**Read again:** `render-engine/src/video-frame-loader.ts` `getImageBitmaps`.

**What it does.** One forward reader over the whole batch; the frame in hand is closed as soon as the reader moves past it; a frame that two requested times fall on is drawn once and kept only while it is the frame in hand; a `finally` closes the last frame and ends the reader on every way out, a thrown error included.

**Adopted.** The sampler's refinement is one forward decode of a stretch, with its samples taken on the way, and the decoder is closed in a `finally` on every way out. **Where Offcut goes further, because it had to:** Tooscut holds one frame at a time *outside* the decoder's callback; Offcut's sampler holds none. TE-37's scratch worker kept the wanted frames until the decoder had flushed and the decoder stopped (a hardware decoder gives out only a few frames at a time), so in `sample-frames.ts` every frame is scaled, read back and closed inside the output callback, and only small copies outlive it. `sample-frames.test.ts` counts that every frame made is closed, also when the scaling throws.

**Not adopted.** Falling back to one request per time when the times jump backward: the sampler never asks out of order (keyframes in time order, then whole stretches).

## P277: the crop of a media layer

**Read again:** `compositor/src/compositor.rs` `render_media_layer`, and `uniforms.rs` `with_crop`.

**What it does.** A layer carries an optional crop as four insets (top, right, bottom, left), each a share of the picture. The crop is a per-draw uniform: it is given to the shader with the layer's matrix, its effects and its texture size, for that one draw. Nothing about the texture, the pipeline or the layer list changes when the crop changes, so a crop that moves every frame costs four numbers per frame.

**Adopted (the idea).** The crop is a value of the frame, not of the clip: Offcut's `Video` command already carries its `src` rectangle per frame (V6.2's drift and punch-in move it), so a path only has to give `src_at(t)` another rectangle. Nothing the renderer holds is made again when the path moves the crop, and the frame decoded is the same frame. The path is read per frame at the recording's time, never baked into a list of rectangles.

**Not adopted.** Insets as shares on four sides: Offcut's crop is one rectangle in source display pixels, worked out in one place (`framing.rs`), and a 9:16 strip has one free number (its centre), so the path stores that number alone. A crop applied in the shader after the layer's transform: Offcut's `src` is resolved before the draw, on the processor, so the same list drives the preview, the export and the tests' snapshots.

## P279: fixtures a test can be measured against

**Read again:** `render-engine/tests/transition-videos.test.ts`.

**What it does.** Every clip the suite needs is made by the suite: two flat scenes (a colour and a line of text baked into one picture), a fixed size, rate and length, and the transition between named frames. Because the recipe is in the test, the expected picture at any frame is known without looking at one: the midpoint frame is the one that is pinned.

**Adopted (the idea).** The vision fixtures are recipes, not recordings: the reference picture scaled and placed at a position that is a function of time (`fixtures/manifest-v65.json`: 64 px a second to the right for 8 s, back for 8 s; left third then right third with a cut at 10 s). `vision-framing.spec.ts` computes where the face is at a time from that recipe and compares the crop with it, so "within 15% of the crop's width" is arithmetic. **Where Offcut had to add to it:** the picture inside the recipe is a real person, who sways (the face's centre moves between 0.496 and 0.564 of the reference's width over 20 s). The recipe gives the picture's place; the face's place inside the picture is read, time by time, from the still fixture by the detector alone, before any path exists.

**Not adopted.** A pinned picture of one frame as the proof: a path is a function of time, and the spec reads it at many times instead (every half second of the walk; every sixtieth of a second around the cut). Rendering the fixtures inside the test run: Offcut's are made once by `gen_fixtures.sh` and probe-checked, as every fixture since V3.
