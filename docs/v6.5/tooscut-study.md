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
