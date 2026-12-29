# Offcut V6.11 — experiments.md

Thirteen experiments and one speed line (G-17, plan §13), each with its question, method, material, cost, pass line and the fallback agreed in advance (`v6.11buildplan.md` §4). TE-85 and TE-86 ran before the plan and have their results. **For all others the pass lines were written before any run, on 2026-12-27.** The prompt that runs one writes the result here. **None makes an AI call. None costs money.**

`$KIT` is `C:/Users/Mayan/v6.11-review/kit/`. `$T3` is `C:/Users/Mayan/v6.11-review/test3/`: "clip 1" to "clip 8" are its eight strangers (free stock videos, never in the repo), numbered as in the table of TE-85; "clip 9" is the founder's own small recording. `$KIT/strangers/` has the eight with a voice laid under them (they have none of their own); `$KIT/people/` has clip 6 or 2 as every kind of file that the repo's fixtures have only without a person (both made by Setup). No person's name, link or words are written here.

---

## TE-85 — The background on people who are not the founder. **Done, 2026-12-27: passed**

**Question.** Does the look that the founder liked on themselves hold on strangers?

**Method.** Eight free stock clips; the first 8 seconds of each; the best cutter (Longpipe XL) in Chrome on this computer; the look of plan §7.3 as a script (`$T3/look.py`), **and on clips 2 and 5 alone the clean-up of §7.2** (`$T3/clean.py`; corrected by round 4: the text said that all eight had it. The product cleans every clip, so on six of them CP 1 shows something the founder has not judged yet); one of two walls; captions drawn on. The founder watched them on a page and chose "post" or "not".

**Pass line.** At least 6 of 8 postable. Three or more fail: stop, no plan.

| Clip | Case | Postable (the founder) | Seen by the planner |
|---|---|---|---|
| 1 | Tall, close, large curly hair, fast movement | Yes | |
| 2 | Tall, long hair, sitting back with a laptop, a table and a plant | Yes | A loose leaf and a see-through laptop until the clean-up; a trace of green for a moment |
| 3 | Tall, a dark room, headphones, paper in hand | Yes | Needs the floor of the wall's brightness |
| 4 | Wide, a sofa and red curtains, a raised hand | Yes | The tint had to be limited |
| 5 | Wide, small and far back at a desk, fast hands | **No** | A little pale; a faint halo at a fast hand |
| 6 | Wide, a plain dark wall, a hand at the chin | Yes | |
| 7 | Wide, outside, strong sun from behind, glasses | Yes | The planner would have said no: the light does not fit a room |
| 8 | Wide, from the side, long straight hair, a tablet | Yes | |

**7 of 8.** What it changed: the person is bigger than in the first approval, so that captions stand on the neck and chest (AC-23); the floor of the brightness; the limited tint; the clean-up with its look ahead and its condition; the cut above a desk.

## TE-86 — The first look at words behind the head. **Done, 2026-12-27: "Yes, on most"**

**Question.** Is it good at all, and for which shots?

**Method.** Six short videos (`w1` to `w6`) made by script: a title in heavy letters behind the person (Anton, up to 330 px; the product's are Inter 800 and smaller, so the shares below do not carry over by themselves; round 4), on the own room and on a new wall. For each, the share of the letters' area that is hidden, middle and highest over the title's time.

| Case | Hidden, middle | Hidden, most | |
|---|---|---|---|
| w1 | 32% | 37% | Very good |
| w2 | 22% | 23% | Good |
| w3 | 16% | 16% | Good |
| w4 (a close face) | 94% | 97% | Not readable: the example of what must stay in front |
| w5 | 26% | 28% | Good; white letters on a light wall are weak |
| w6 | 27% | 31% | Good |

What it gave: the rule of plan §8 (aim 22%, never over 35%).

---

## TE-87 — Is the product's cutout the approved one? (P573, P576)

**Question.** Does the product's own cut and drawing give what the founder approved?

**Material.** Clip 2 (tall), clip 6 (wide), clip 9, and the turned one of `$KIT/people/`; the reference cutouts of the first three (`clean.py` is run first on 6 and 9, which have none yet, as the method says) in `$T3/seg/` and `$T3/out/`.

**Method.** (a) P573: the product's matte plus repair, frame by frame, against the reference cutout: the mean difference, and the share of pixels that differ by more than 0.2. The reference is made again by a copy of `clean.py` that holds as the product does (blocks of 60, plan §7.2) and, for clip 9, on planes of 480 (its own quarter would be 320); the copy writes into `$KIT`. (b) P576: the product's baked frame against `look.py`'s frame with the same place, wall, **and the same old light, floor and tint handed to both**; the product's picture brought to the short's 1080 × 1920: PSNR over the person, over the wall, and in a band of 20 px at the edge.

(c) P579: clips 2, 4 and 6 cut again with "Faster". Nobody has judged it on strangers. No pass line in numbers: the founder looks at both beside each other at CP 1. Two or three of them "not postable" with "Faster": the founder decides whether it is offered with a stronger sentence or only where the best one is too slow.

**Pass line.** (a) mean ≤ 0.01; share ≤ 0.5% in the middle frame and ≤ 1.5% in the worst; no frame shifted by one (the best match of each frame is its own time). (b) in the middle frame's value (a picture one frame late gives 30 to 31 dB on these clips, **measured**, so 34 catches it): ≥ 34 dB person, ≥ 32 dB wall (its grain is random: compared without grain), ≥ 28 dB edge; and (a)'s time match. **The time match alone decides about a shifted frame, in both, and it is (S)** (plan BP4): the shares pass a file that is one frame late (**measured**, clip 6).

**If it fails.** One honest look for the cause (usual ones: range of the grey video, one frame off, colour matrix). Still failing: the frames beside each other go to CP 1, which decides.

| Clip | (a) mean | (a) share, middle / worst | Time shift | (b) person / wall / edge |
|---|---|---|---|---|
| 2 (tall, 192 pictures) | 0.0007 | 0.002% / 0.814% | none: 192 of 192 at their own time | 41.7 / 44.0 / 33.4 dB |
| 6 (wide, 200) | 0.0001 | 0.000% / 0.068% | none: 200 of 200 | 39.7 / 46.2 / 41.7 |
| 9 (full range, 120) | 0.0006 | 0.001% / 0.062% | none: 120 of 120 | 43.1 / 42.6 / 36.7 |
| The turned one (240) | against the same video stored upright | | none: own time 0.029, one picture off 0.143 (line error at the edge) | |

**(a), P573, 2026-12-27: passes** (matte at 4 Mb/s; at 2 and 8 Mb/s too, see TE-88). The time match is read on the matte alone. With the repair planes on it, 7 pictures of clip 2 fit a neighbour better: a patch is closed a picture sooner or later than in the reference; nothing is shifted. The turned one has no reference of its own: its file starts 24 pictures earlier than clip 2, so it was compared with the same video stored upright; the two differ only in a leaf, the laptop and the table.

**(c), P579, 2026-12-28: on the CP 1 page, for the founder.** What was seen, looking at both: clips 4 and 6 nearly the same; on clip 2 "Faster" is the cleaner one. There "Best edges" leaves a leaf over the head in the first second, and holes in the laptop from 1.0 to 1.7 s: the cutter is not sure of the laptop for two seconds, and the repair takes the larger of its two sides only in the first 24 pictures (plan §7.2, step 3). The approved test began 24 pictures later in this recording, so nobody had seen it. The number is the plan's and was not changed: CP 1 asks whether B2 may try a longer start.

**(b), P576, 2026-12-27: passes.** The finished parts of `composeShort` in Chrome, 16 Mb/s, decoded by ffmpeg, against `look.py`, pictures 20, 50, 80 and 110, without grain and with the camera's shift off (the script has none). The script filled its wall to 1080 pixels and the plan to 1088 (§7.3), so our wall is 0.7% larger; for the numbers the script was given the same filling (with its own: wall 32.9, 37.8 and 31.3, only because leaves and lamp lie up to 4 px apart). The lowest edge, 22 dB in clip 2, is a patch closed one picture later, as in (a). **Time match:** each finished picture against the recording's own, the one before and the one after, on the person alone, all 512 pictures: its own fits best wherever the person moves noticeably; 17 pictures with next to no movement cannot tell. The times of the files are the recordings' to 0.001 ms.

## TE-88 — The bitrates (P573, P576, P579)

**Question.** How small may the grey file and the baked part be?

**Method.** Clips 2, 6 and 9, everything compared with the frames before they were encoded: the matte at 2, 4 and 8 Mb/s; the baked part at 10, 12, 16 and 20 Mb/s. For each baked rate the part itself is compared in P576, and in P579, when a baked short can be opened, the product's own export is made and compared with the export of a baked part at 40 Mb/s (made at level 5.1).

**Pass line.** The smallest matte rate with (a) of TE-87 still passing. The smallest part rate whose export is within 0.5 dB (PSNR, middle, both against the unencoded frames) of the 40 Mb/s one. The entry says for each whether the hardware encoder took it. The first half uses the cutouts of TE-87 (a): nothing is cut twice.

**If none passes.** 8 and 20 Mb/s, and the room asked for in plan §6.2 grows with them.

| Rate | Clip 2 | Clip 6 | Clip 9 | MB a minute |
|---|---|---|---|---|
| Matte, 2 Mb/s | 52.2 dB (worst 46.5) | 62.3 | 58.1 | 10.4 / 4.6 / 3.2 |
| Matte, 4 Mb/s | 55.9 (52.0) | 62.7 | 60.3 | 19.7 / 5.6 / 4.5 |
| Matte, 8 Mb/s | 56.4 (54.3) | 62.7 | 61.6 | 25.4 / 5.5 / 5.1 |

**First half, P573, 2026-12-27.** PSNR of the matte against the cutout before it was encoded, middle picture; sizes at 25 pictures a second. The hardware encoder took all of them (`avc1.640028`). TE-87 (a) passes at all three, so **2 Mb/s is taken** (by area, for 1920 × 1080). The repair planes add about 10 MB a minute.

**Second half, the part itself, P576, 2026-12-27.** PSNR against the pictures before the encoder, grain on, middle and worst of six; 1088 × 1920, which the browser encodes in software on this computer:

| Baked part | Clip 2 | Clip 6 | Clip 9 | MB a minute |
|---|---|---|---|---|
| 10 Mb/s | 42.1 (41.9) | 42.2 (41.5) | 41.2 (40.9) | 75 |
| 12 | 42.7 (42.3) | 42.6 (41.8) | 41.8 (41.1) | 90 |
| 16 | 43.5 (42.9) | 43.0 (42.1) | 42.7 (42.1) | 119 |
| 20 | 44.1 (43.5) | 43.1 (42.3) | 43.3 (42.7) | 148 |
| 40 (level 5.1) | 45.0 (44.3) | 44.0 (42.7) | 44.9 (43.4) | 213 to 291 |

The pass line is about the export of each, which P579 makes; 16 Mb/s until then. The file's own codec text is `avc1.640C28`, not the `avc1.640028` that was asked for: the answer names the file's.

**Second half, the product's own export, P579, 2026-12-28: 16 Mb/s stays.** The finished files of each rate were put into an open clip one after the other and exported by the product (Chrome, Intel chip). The product zooms slowly and cuts pauses, so each unencoded picture was found in the export and lined up, with the same numbers for all rates; 10 of the 18 pictures are in the export and can be lined up. PSNR, middle value, rows without captions:

| Baked part | Clip 2 (2 pictures) | Clip 6 (4) | Clip 9 (4) |
|---|---|---|---|
| 10 Mb/s | 40.4 | 42.4 | 40.8 |
| 12 | 40.5 | 42.7 | 40.9 |
| **16** | **41.3** | **42.9** | **41.3** |
| 20 | 41.5 | 43.0 | 41.4 |
| 40 | 41.6 | 43.3 | 41.4 |

16 is the smallest within 0.5 dB of 40 on all three; 12 misses it on each. The exported files are of the same size at every rate.

## TE-89 — The clean-up and the passes: right, at what cost, and at which size? (P572, P575, P576)

**Question.** Does the product's clean-up do what the approved script does, and what does each step cost a frame?

**Method.** The clean-up on the small planes of clips 2, 4, 5 and 6 against those of the copy of `clean.py` of TE-87; time a frame of: the clean-up, the drawing passes, both encoders, one decoder, on this computer's Intel chip, 300 frames, middle of five.

**Pass line.** The planes differ in at most 1% of the pixels in the worst frame; clip 5's fast hand leaves no trail (looked at, frame by frame, over the sweep). Clean-up ≤ 4 ms, passes ≤ 15 ms, all of the compose step ≤ 50 ms a frame.

**Third part (P576; D-1214).** The whole compose step, 300 frames each of clips 1 and 2, taking turns, five times: at 1088 × 1920 (here the encoder runs in software) and at 1080 × 1904 (hardware). Read: ms a frame, busy processor cores, PSNR of the finished 1080 × 1920 picture against the unencoded one. Before the plan, the encoder alone (**measured** 2026-12-27, 16 Mb/s, 300 frames): 17.1 and 16.3 against 9.8 and 10.3 ms; 5.3 and 5.6 against 3.0 and 4.5 cores; 40.6 and 43.2 against 43.1 and 43.1 dB. **1904 is taken if it saves at least 5 ms a frame of the whole step, or at least 1.5 cores, and loses no more than 0.3 dB; else 1088.**

**If it fails.** The time: the wide blurs at a smaller size, then the wrap left out, then reported with its number (U). The trail: (S).

| Step | ms a frame |
|---|---|
| The clean-up (P572, d1, Node) | 7.5 to 8.7: over the line of 4 (U) |
| The camera's shift and the jump (P572, d1, Node) | 6.5 to 7.4 |
| The whole cut of a short: cut, clean-up, shift, encoder, both files (P573, d1, Chrome) | 146 to 153 on the quiet computer, taking turns with the cutter alone (113 to 128); 150 to 165 busy; 135 at best. The plan expected 118 to 135 |
| The drawing passes (P575, d1, the chip's own clock, middle of 60) | 7.2 for a wide 1080 clip, 13.0 for a tall one (line 15): the join 3.3 / 4.7, the person cut 0.9 / 2.6, the room near the edge 0.8 / 2.0, the small cutouts and their blurs 1.7 / 2.9, the clean-up's plane 0.5 / 0.7 |
| The whole compose step, 1088 × 1920 (P576, d1, Chrome, the browser's software encoder) | 31.8 (clip 1, 263 pictures) and 38.9 (clip 2, 240), 31 to 71 over the turns, on a busy computer; line 50 |
| The whole compose step, 1080 × 1904 (the hardware encoder) | 24.6 and 33.4 |
| The same at 1080 × 1904, tall | 16.2 in its one run: the size saves nothing in the drawing |

**First half, P572, 2026-12-27.** Planes against `clean-60.py`, worst frame: clip 2 0.593%, clip 4 0.815%, clip 5 0.996%, clip 6 0.336%; loose patches the same everywhere. Clip 5's sweep, frame by frame: no solid trail, once the cutter's afterglow is left out (D-1218); before it a patch of wall stayed for about five frames, as in the approved script (then 0.235, 0.037, 0.282 and 0.117%). **Passes.**

**Third part, P576, 2026-12-27: 1088 × 1920 stays.** Taking turns, three for clip 1 and four and a half for clip 2, while another session worked on the computer:

| | Clip 1: 1088 / 1080 | Clip 2: 1088 / 1080 |
|---|---|---|
| ms a picture, middle | 31.8 / 24.6 | 38.9 / 33.4 |
| Busy processor cores, middle | 3.2 / 1.5 | 2.0 / 1.4 |
| The short's 1080 × 1920 picture against the drawn one, middle (worst) | 42.2 (40.2) / **43.2** (40.9) dB | 43.4 (43.1) / **41.9** (41.4) |

The smaller size saves the 5 ms, but loses 1.5 dB on clip 2, where 0.3 is allowed: the short has to be scaled up again from it. On clip 1 it gains 1.0. The time is not exact (busy computer); the loss decides, and it does not depend on that.

## TE-90 — Does Offcut find the person's place, and does it say the right thing about a video? (P580, P581)

**Question.** Is the automatic place as good as the one set by hand? Do the facts refuse and warn where they must, and nowhere else?

**Material.** Clips 1 to 9; the turned and the HEVC one of `$KIT/people/`; two clips of two people, one of a cut-off head and one with a moving camera, made from what is in `corpus/` or derived (cropped, shifted) from clips 1 to 9; clips 6 and 8 joined into one short, for "another camera".

The places set by hand in TE-85 (pixels of the short per pixel of the recording): clip 1 1.0 · clip 2 1.3 · clip 3 1.0 · clip 4 1.12 · clip 5 1.9 · clip 6 1.25 · clip 7 1.25 · clip 8 1.2 · clip 9 2.2.

**Expected facts.**

| Clip | Expected |
|---|---|
| 1, 2, 3, 4, 6, 7, 8 | Nothing refused; at most the "table" line on 2 |
| 5 | "Far from the camera" or "table"; not refused |
| 9 | Nothing refused; "low quality" allowed |
| two people | Refused |
| cut-off head | Refused |
| moving camera | Warned |
| clips 6 and 8 joined | Warned: another camera |

**Pass line.** On clips 1 to 4 and 6 to 9: captions under the mouth in every sampled frame, the largest zoom and a stack of four words included; on the wide ones the hair's top at row 150 or lower; the size between 0.9 and 1.45 times the hand's (clips 6, 7 and 8 grow on purpose, plan §7.1). Clip 5: not refused, captions on no eyes. The turned and the HEVC one: today's framing. The facts as in the table.

**If it fails.** A number of plan §7.1 or §7.5 is moved once, and all clips run again. Still failing: the clip is named at CP 2, where the sliders are judged too.

| Clip | Size, hand | Size, found | Lowest mouth, row | Captions clear | Facts |
|---|---|---|---|---|---|
| 1 | 1.0 | 1.00 (× 1.00) | 1,025 | yes | none |
| 2 | 1.3 | 1.25 (× 0.96) | 840 | yes | table |
| 3 | 1.0 | 1.00 (× 1.00) | 712 | yes | none (the hand-held camera moves by over 6%: not told, see below) |
| 4 | 1.12 | 1.11 (× 0.99) | 1,103 | yes | none |
| 5 | 1.9 | 2.00 (× 1.05) | 1,395 | above the eyes | far, table |
| 6 | 1.25 | 1.71 (× 1.37) | 1,119 | the deepest nod's lips end at 1,178, the stack's first row | none |
| 7 | 1.25 | 1.60 (× 1.28) | 1,075 | yes | moving camera (true: up to 12%) |
| 8 | 1.2 | 1.41 (× 1.17) | 1,091 | yes | moving camera (true: about 4%) |
| 9, the approved | 2.2 | 2.22 (× 1.01) | 1,419 | on the hair, as today: CP 1's question 1 (D-1223) | none |
| 11, the founder's second | 2.2 | 2.31 (× 1.05) | 1,627 | on the hair, the same | none |
| head cut off (6, cropped) | | | | | refused |
| two people (5 beside a smaller 5) | | | | | refused |
| two people whose shoulders touch (6 twice) | | | | | **not found** |
| moving camera (4 and 8, sliding) | | | | | warned, both |
| 6 and 8 joined | | | | | warned: another camera |

**Result (P580, measured with this repo's code on six samples of each clip): passed, except that clip 9's captions stand on the hair, which the founder chose at CP 1.** One number was moved (825 px for a close face, D-1223) and one condition added (a movement counts when it is sure): before it, clips 1 and 6 were told of a movement that a bare or a blurred wall only seemed to make. The wide clips' hair is at row 196 or lower. **Not found:** clip 3's true movement, and two people who touch in the cutout. The turned and the HEVC recording, and the samples from the product's own cutter: P581.

**P581, the same through the product's own job** (real model "Best edges", real files, a browser on this computer): clips 1 to 9 gave the same places and the same facts as the table. The turned recording: 1.25, table (its desk is cut, so it is enlarged as the plan says). The HEVC one: 1.78, today's size, nothing told.
**P588, what the panel says** (the product, the real "Best edges", a browser on this computer; the clips derived from clips 4, 5, 6 and 8):

| Clip | The panel | Tool loaded |
|---|---|---|
| a page of text | screen, as soon as the panel opens | no |
| the same with the speaker in a small window | screen, as soon as the panel opens | no |
| the speaker 8 s, then the page of text 6 s | screen, after 4.5 s of reading | no |
| an empty sofa, moving | nobody | yes |
| head cut off (6, cropped) | head | yes |
| two people (5 beside a smaller 5) | two people | yes |
| sliding (4) | still; moving camera | yes |
| 6 and 8 joined | still; another camera | yes |
| 640 x 360 at 250 kbit | still; low quality | yes |
| 1, 3, 4, 6 | still; nothing | yes |
| 2 | still; table | yes |
| 5 | still; table, far | yes |
| 7, 8 | still; moving camera | yes |
**P589, the time that is said and the time it takes** (`d1`, one run each, **measured**; other work ran in the first and third row's still):

| Clip, cutter | Said before | Took | Milliseconds a picture, cut: still x factor, whole run |
|---|---|---|---|
| 4, 8.6 s, best | about 1 minute | 50.6 s | 164 (factor 1.2 then), 189 |
| 4, 8.6 s, faster | about 1 minute | 30.3 s | 66 (factor 1.2 then), 99 |
| 4 four times over, 34 s, best | about 5 minutes; after 12 s 3 | 171 s | 293, 174 |
| the same, faster, guessed | about 2 minutes | 106 s | no still, 96 |
| 1, tall, 11 s, faster, then best | about 1 minute each | 30.6 s, 45.6 s | 176, 144 (best); 85 (faster) |
| a short of 15.6 s of two places, faster | about 1 minute | 50.4 s | |
| a short of 22 s of two places, best | about 2 minutes | 107.4 s | |

Another wall on a kept cut: 11.0 to 12.8 s for shorts of 16 to 22 s.

| Read on this computer (`d1`), one run | |
|---|---|
| The first still, tool already loaded | "Best edges" 3.9 to 7.8 s on eleven recordings (line: 8 s); "Faster" 3.1 and 6.1 s; with a stored cut 1.2 to 3.0 s |
| A slider's step | 11 to 47 ms, mostly 15 (line: 150 ms) |
| Another wall | 95 to 146 ms |
| A frame: cut | 112 to 143 ms ("Best edges"), 58 to 61 ms ("Faster") |
| A frame: drawing alone, no reading and no encoding | 13 to 28 ms |

## TE-91 — Light and tint by rule (P575)

**Question.** Do plan §7.3's rules (floor 0.40; the tint by the old wall's colourfulness) give what was set by hand?

**Material.** Clips 1 to 8 on both ready walls. Set by hand in TE-85: floor 0.25 (clips 1, 2, 3), 0.60 (4), 0.40 (5, 6, 7), 0.30 (8); tint 0.2 (4), 0.4 (6), 0.3 (7), 0.6 (8), 0.8 elsewhere.

**Known before the run (computed by round 4 from the clips):** clip 3 comes out lighter by 9 to 10 of 100 than by hand, clip 4 darker by 9 and redder on the bright wall, clip 2 lighter by 4, the others within 1.2.

**Pass line.** On clips 1, 2 and 5 to 8 the wall's middle lightness is within 5 of 100 of the hand-set picture's, and no wall is tinted visibly pink, green or blue (looked at). **Clips 3 and 4 have no pass line: the founder sees hand and rule side by side at CP 1, as "A or B".**

**If it fails.** The floor or the falling tint is moved once; then the frames go to CP 1 beside the hand-set ones.

| Clip | Lightness, hand (shelf / bright) | Lightness, rule | Seen |
|---|---|---|---|
| 1 | 77.2 / 72.9 | 75.8 / 71.7 | As by hand |
| 2 | 73.0 / 68.2 | 72.3 / 67.7 | As by hand |
| 3 | 39.5 / 42.4 | 48.6 / 51.9 | Lighter, as computed: CP 1, "A or B" |
| 4 | 59.0 / 62.8 | 50.1 / 53.1 | Darker and redder, as computed: CP 1, "A or B" |
| 5 | 48.1 / 52.4 | 48.1 / 52.4 | The same |
| 6 | 49.0 / 52.7 | 49.0 / 52.8 | The bright wall a little more yellow |
| 7 | 49.0 / 52.5 | 49.0 / 52.5 | First visibly green; not any more with D-1219 |
| 8 | 68.9 / 68.5 | 68.7 / 68.6 | A little less warm |

**P575, 2026-12-27: passes** on clips 1, 2 and 5 to 8 (at most 1.4 of 100 apart; the line is 5), after the tint was moved once (D-1219). One frame of each clip; the old light over two frames (P576 takes six). Pictures: `$KIT/look-ref/ours-91/`, by hand `ref-91/`.

**CP 1 and P579b, 2026-12-28.** The founder chose the rule for clip 3 and the hand-set one for clip 4. The rule now gives clip 4 what was set by hand (58.9 and 62.7 against 59.0 and 62.8; D-1221). The other clips, measured again: at most 1.2 of 100 apart.

## TE-92 — The text for ChatGPT, in five rooms (the founder, during B1)

**Question.** Does the text of plan §9.1 give a usable wall from a photo of a room?

**Method.** Five photos of real, empty rooms (not the founder's usual spot only), each taken from where the camera would stand. Each goes into ChatGPT with the text, at most two tries. The pictures go to `C:/Users/Mayan/v6.11-review/rooms/` as `room1-photo`, `room1-try1`, `room1-try2` and so on.

**Pass line.** At least 4 of 5 give a usable wall within two tries: tall, no person, no text, the lower middle empty, **seen from about the same height and angle as the photo**.

**If it fails.** The agent changes the text once from what went wrong; the founder tries the failed rooms again. Still under 4: the founder decides at CP 2 (recommended: the text stays, with "You may need two or three tries."; the other way: only the ready walls and "Your picture", without the text).

**Beside it, once P583 exists:** two rooms saved by "Save my empty room" instead of a photo. The page promises nothing about their smudges unless both come out clean.

| Room | Try 1 | Try 2 | Usable |
|---|---|---|---|
| | | | |

**Not run (P583, 2026-12-28).** No photo of a room was there. The text of plan §9.1 ships untested unless the founder tries it before the flag goes on; the build plan's row for this (U). The agent did not put pictures into ChatGPT itself: nothing of a video or a room is sent anywhere by a test.

**"Save my empty room", looked at (P583, real model).** Clip 4 (a sofa, curtains; the person hardly moves): the room is sharp up to about 50 px beside the person, and a soft brown smudge stands where they sat. Clip 6 (a dark plain wall): clean, the outline is just seen. Clips 2 and the turned one: made. 8 to 14 s each; from a stored cut 7.6 s. **So the page may promise nothing about smudges,** as plan §10.4 has it.

## TE-93 — Long runs: time, memory, a hidden tab, battery (P594)

**Question.** Does a long short go through, and is the time that the page shows true?

**Method.** A 60 s and a 90 s short, wide and tall, both cutters, plugged in; then the 60 s one with the tab hidden, and once on battery. Every 5 s: the memory of the browser's processes, the time shown, the frames done. Nothing else runs (the Android app's build looked for first).

**Pass line.** Plan §13's lines. Memory does not grow after the first 20 s by more than 10%. A hidden tab ends with the same number of frames at the same times (not the same bytes: two bakes never give those). A tab that holds a lock is spared by Chrome's energy saver (**source says**, January 2025); this run shows whether it holds here. On battery it ends.

**If it fails.** The hidden tab: "You can use other tabs." leaves the page. Time: "Faster" is preselected where the best cutter needs over 6 times the length (U), and the founder reads the numbers at CP 2. Memory growing: (S).

**Measured (P594, 2026-12-28; plugged in).** Cut and compose in times the length.

| Run | Cut | Compose | Whole, times the length | Highest memory of the page | Time shown, against the real one |
|---|---|---|---|---|---|
| Tall, 60 s, best | 4.41 | 0.62 | 5.07 (305 s) | 2.4 GB (+98 MB) | at 10%: 5 min for 4.6; at 50%: 3 for 2.5 |
| Wide, 60 s, best | 4.51 | 0.62 | 5.16 (310 s) | 2.4 GB (+113 MB) | 5 for 4.7; 3 for 2.5 |
| Tall, 60 s, faster | 2.08 | 0.48 | 2.58 (155 s) | 1.8 GB (+271 MB) | 3 for 2.3; 2 for 1.3 |
| Wide, 60 s, faster | 2.18 | 0.52 | 2.73 (164 s) | 1.8 GB (+229 MB) | 3 for 2.4; 2 for 1.3 |
| Tall, 89 s, best | 3.97 | 0.63 | 4.62 (412 s) | 1.9 GB (+156 MB) | 6 for 6.3; 4 for 3.6 |
| Wide, 89 s, faster | 1.99 | 0.38 | 2.39 (213 s) | 2.0 GB (+287 MB) | 4 for 3.2; 3 for 1.7 |
| Wide, 60 s, faster, the tab hidden from second 5 on | not read one by one | | 4.14 (249 s), beside other test runs, so not a time to compare | not read | the tab's title counted up to the end |

In brackets: what the bake added to the page's memory. **Not run:** the wide one of 89 s with the best cutter, the tall one of 89 s with "Faster" (the founder asked for a shorter batch); on battery (the computer was plugged in).

**G-17, the background's lines.**

| Line | Limit | Measured |
|---|---|---|
| Export, both flags off, against the base | within 1% | 60 s clip **+0.39%** (31.18 and 31.30 s); stitched short **+0.16%** (14.15 and 14.17 s); the middle of three, in turns |
| Export of a baked short, against its own room | within 5% | +3.3% (14.00 and 14.46 s), the middle of three |
| Opening a short with a background | at most 300 ms more | none (1731 and 1729 ms), five each |
| The cut, best, 60 s | at most 4.5 times | tall 4.41; **wide 4.51** |
| The compose step | at most 1.5 times | 0.38 to 0.64 |
| Best, whole; "Faster", whole | 6; 4 times | 4.62 to 5.16; 2.39 to 2.73 |
| "Apply" again with a stored cut | the compose step and 5 s | the compose step and 2.7 s (14.2 and 18.5 s in all) |
| The first still, tool loaded | at most 8 s | 7.9 s on one clip, **10.7 s on the other** |
| A slider's step to the new still | at most 150 ms | 49 and 57 ms |
| Memory of a 90 s bake | at most 1.5 GB, not growing with the length | **1.9 and 2.0 GB**, of which 1.7 to 1.8 were there before the bake; not more than at 60 s |
| The shown time after 10% | within 25% | **"Faster": 25 to 30% too much**; best: within 10% |
| The first page, flags on, panel never opened | no new request; at most 10 ms more | 5 ms more (499 and 504). **Four small files were asked for** (the line beside Export with its words and styles): it now waits for a clip (`ExportButton.tsx`) |
| The render module | at most 20 kB larger, compressed | none: the same file, byte for byte (6,004,943). The core grew by 7.7 kB; with both flags off the main file grew by 6.3 kB |

**G-17, the title's lines (P603), 2026-12-29.** Measured on `d1`, the middle of three, possibly beside runs of another session.

| Line | Limit | Measured |
|---|---|---|
| The title on its own room, tool loaded, 30 frames a second | at most 15 s | 10.0 s (9.97, 10.01, 12.64) |
| The same, 60 frames a second | at most 25 s | **28.1 s (two readings: 28.11, 28.12): missed**; asked at CP 3 |
| A frame with the title behind | at most 2 ms more | +1.38 ms to draw; +0.63 ms from the click to the file |
| The render module | at most 20 kB larger, compressed | +17.6 kB (6,009,783 to 6,027,414) |
The first line again on the final code (P604), both flags off, a stitched short, the order turned each time: the middle of six pairs is 13.57 s against 13.76 s of the base's own build (-1.4%): **holds**. (Eight pairs before it, on a computer that changed its own speed by 30% on the way, say nothing at 1%: 13.4 to 18.6 s against 13.8 to 18.9 s.)

## TE-94 — The title's place by rule (P599, P603)

**Question.** Does the rule of plan §8 find a good place, and leave the title in front where it must?

**Material.** The six cases of TE-86; the founder's ten recordings.

**Pass line.** w4 stays in front; w1, w2, w3, w5, w6 are behind with 6 to 35% hidden and no word over 60%; **the share that the rule computed is within 5 points of the letters really hidden** (P600: the title drawn with and without its cutout, the changed letter pixels counted; the 6 to 35% above are the rule's own limits and prove nothing alone); every title that is behind is read correctly from a still picture by a fresh agent that gets only the pictures.

**If it fails.** The limits are moved once towards "in front". Then CP 3 shows the case.

**First half (P599), 2026-12-29: passed.** The product's rule on the six cutouts of TE-86 as grids of the finished picture, three titles of different length (Inter 800, as the product sets them); the shares counted by 400 points in each run, not by the rule's own sums. No word over 60% (the rule's limit).

| Case | 6 words | 4 words | 8 words, 3 lines |
|---|---|---|---|
| w1 | behind, 20 / 22% | behind, 19 / 20% | behind, 19 / 20% |
| w2 | behind, 20 / 22% | behind, 22 / 25% | behind, 21 / 23% |
| w3 | behind, 21 / 21% | behind, 20 / 20% | behind, 20 / 20% |
| w4, the close face | **in front** | **in front** | **in front** |
| w5 | behind, 19 / 25% | behind, 23 / 30% | behind, 21 / 27% |
| w6 | behind, 10 / 15% | behind, 21 / 26% | behind, 16 / 21% |

(Hidden: the middle of 8 moments / the most at one of them. All at the largest size, 1.1.) The ten recordings and the fresh reader: P603.

**Middle part (P600c), 2026-12-29: passed.** The title drawn by the renderer with and without its cutout at three moments of each case that stands behind, the letters' pixels counted. **The rule's share is at most 3.0 points from the real one in all 26 readings** (the line is 5), and mostly above it.

| | w1 | w2 | w3 | w5 | w6 |
|---|---|---|---|---|---|
| 6 words: rule / pixels, % | 19 / 19, 21 / 21, 19 / 19 | 21 / 20, 20 / 19, 17 / 16 | 20 / 20, 21 / 21, 21 / 21 | 23 / 21, 26 / 24, 12 / 11 | 9 / 7, 14 / 14, 6 / 5 |
| 4 words: rule / pixels, % | 20 / 18, 21 / 18, 20 / 17 | 24 / 21, 24 / 23, 21 / 19 | 19 / 17, 20 / 19, 20 / 18 | 28 / 26, 31 / 28, 15 / 14 | not run (the run was ended at its time limit) |

(At 0.4, 1.1 and 1.6 seconds.)

**Second half (P603), 2026-12-29: passed after the limits were moved once.** A fresh AI reader got only the pictures (one still of each title behind, on the founder's recordings) and wrote down what it read. No person has done this yet; the founder does at CP 3.

| Round | Limits | Read whole |
|---|---|---|
| 1 | No word over 60% hidden | 5 of 8: a word or the number was lost in three |
| 2 (another fresh reader) | No word over 40%, a word with a digit at most 10%, and a dark edge of 0.12 em round the letters (D-1227) | **12 of 12** |

How often the title goes behind, on 10 cutouts and 30 usual titles each: 298 of 300 before, **264 of 300** now.

The founder's 13 recordings, one title each:

| Room | Behind | In front, and why |
|---|---|---|
| Their own | 4 | 6: the picture is shown whole at the start, as in today's product; 3: too much would be hidden |
| A new one | 7 | 3: too much would be hidden; 3: no background at all (the hair touches the top edge) |

## TE-95 — Does a stranger notice? (the founder, before `new_background` goes on; never skipped, AC-32)

**Question.** Do people who do not know Offcut find anything strange?

**Method.** Five people. Six shorts each, mixed: three of the founder's from TE-96 with a new background, three filmed in a real tidy room (shorts that Offcut made from three of the `corpus/long/` recordings; shown on this computer only). P596 makes the page, `v6.11-review/te95/index.html`. One question after each: "Did anything look strange?" Nothing about backgrounds is said before.

**Pass line.** For each of the three changed shorts, at most 1 of 5 names the background, the edge or the light.

**If it fails.** The founder reads what was said and decides whether the switch goes on. The words on the page never claim that it looks real, whatever the result.

| Short | Who named something | What they said |
|---|---|---|
| | | |

**2026-12-28 (P596): the page is ready, no stranger was asked yet.**

## TE-96 — 8 of 10, the background (CP 2)

**Question.** Would the founder post them?

**Material.** The founder's ten recordings (plan §18.2), each through the finished product by the automatic place, with at most the three sliders moved.

**Pass line.** 8 of 10 (AC-32).

**If it fails.** (S). The page names what failed on each, and what could be done for it at what cost.

| # | Case | Postable (the agent's reading; the founder's stands on the CP 2 page) | What was wrong |
|---|---|---|---|
| 1 | Green shirt, white room | no | captions on the mouth |
| 2 | Very bright room | no | captions on the mouth |
| 3 | Striped shirt | yes | captions on the hair, as at CP 1 |
| 4 | Holding the earphone cable | yes | the thin cable stays; captions on the hair |
| 5 | Sitting low | yes | captions on the hair |
| 6 | The cable again, more movement | yes | captions on the hair; "Best edges" on a free computer (made with "Faster" before) |
| 7 | A dark, blurry recording | yes | at 0:05 a hand comes in loose from the side, as in the recording itself |
| 8 | Leaning to the camera | no | captions on the mouth |
| 9 | Close, blurry, quick movement | no | captions on the mouth |
| 10 | The cable, a third time | yes | captions on the hair |

**Read 2026-12-28 (P596): 6 of 10, under the line; the founder has not judged yet.** Old recordings of the founder's stand in for the ten of plan §18.2 (the founder's word): not covered are standing, further from the camera, an evening lamp, a headset, a phone recording, 30 to 60 s. Three more were refused, rightly: the head is cut off at the top.

**The founder, 2026-12-28:** 1 to 7 yes; 8, 9 and 10 not answered; on 3 and 4 "the captions should be at the bottom"; on the smaller versions of 1 and 2 "move it up a little". Shown that the room under the chin belongs to the apps' own text, they chose "just above your head" (D-1226). **Made again with it (P596b):** videos 1, 2, 3, 4, 5, 8 and 9, Best edges, no slider moved, looked at in frames over the whole length. On all seven the captions and the number cards stand on the wall above the hair and the face is free. One weak spot: in the last 3 to 4 seconds of video 8 the person leans in, the hair ends in a straight line and a caption stands on it. Video 10 was not made again. The founder judges on `cp2/fix/index.html` (before and after); no verdict yet.

**What failed, one cause for all four.** The older rule that finds the face (V5, a closed crate) is not sure of a close, restless webcam face and stores none. So the person gets the middle size, and the captions stay at their usual place, which is the mouth. By hand it is good today: smallest size, captions on "Middle" (made for all four and shown beside). **What could be done:** find the head in the cut-out itself, which is there anyway, and give the captions their place from it: one or two prompts, no closed file touched. Not built: it is not in the plan, and it is the founder's to say.

## TE-97 — 8 of 10, the title behind the head (CP 3)

**Question, material.** Ten titles **that stand behind the person**, five with a new background and five with the own room, from the same ten recordings (more than one short of a recording is allowed). Those that the rule left in front are shown beside them and counted apart: they are today's product and prove nothing.

**Pass line.** 8 of the 10 that stand behind (AC-32). Fewer than 10 can be found: 80% of those there are, at least 6, and CP 3 says so. How often the rule leaves a title in front is told as a number.

**If it fails.** The flag `words_behind` stays off; the background goes live alone (D-1160).

**CP 3, 2026-12-29: 10 of 10 (the line is 8).** "Postable" is the founder's answer. Also yes: the dark edge, the limits of D-1227, the first half second, every sentence, the wait (28 s at 60 frames a second included), and that the title may go live after the background.

| # | Room | Behind or in front | Postable | What the builder saw |
|---|---|---|---|---|
| T1 | New | Behind | yes | Nothing |
| T2 | New | Behind | yes | Two letters mostly hidden; hazy hair (a very bright wall) |
| T3 | New | Behind | yes | The middle of one word hidden |
| T4 | New | Behind | yes | Nothing |
| T5 | New | Behind | yes | Little is hidden: a small effect |
| T6 | Own | Behind | yes | White letters on a white wall: only the edge carries them |
| T7 | Own | Behind | yes | The same wall |
| T8 | Own | Behind | yes | The end of one word and the start of the next hidden |
| T9 | Own | Behind | yes | Nothing |
| T10 | Own | Behind | yes | The middle of one word hidden; the number is whole |

Beside them on the page: five that the rule left in front (two with a new background, three on the own room).
