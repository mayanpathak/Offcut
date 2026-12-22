# Offcut V6.8 — experiments.md

Eight experiments, each with its question, method, pass line and the fallback agreed in advance (`v6.8buildplan.md` §4). The prompt that runs one writes the result here. Real calls stay within the caps (plan W-9; the SAB, point 10); each is listed in the prompt's changelog entry.

`$KIT` is `C:/Users/Mayan/v6.8-review/kit/`. "Short 1" to "short 11" are the 11 recorded test shorts of V6.7 (`$KIT/te50/`). No real video's link, ID, title or words are written here.

---

## TE-60 — Does today's renderer draw another file's frame correctly? (P386)

**Question.** B-roll rests on one idea: hand today's `render_frame` a frame of another file. Is the picture right, for every kind of file a person may add?

**The files** (made with ffmpeg from the test clips, into `$KIT/te60/`): H.264 1280x720; H.264 3840x2160; HEVC 1920x1080; H.264 with no sound track; a phone clip stored turned by 90°; a transparent PNG; a 12,000 px JPEG; a tall picture (1080x3000).

**Method.** A scratch spec and a scratch call in the render worker (`zz-` files, deleted before the gate). Each file's first, middle and last frame is drawn on a 1080x1920 canvas through a list whose only picture is the video's rectangle. ffmpeg makes the same picture. Compared: the mean difference per channel, the four edges, the orientation. The two difficult pictures are drawn raw, to see the fault, then redrawn as D-857 says.

**Pass line.** Mean difference under 3 of 255, as for a clip today; the turned clip upright; no new error on the graphics device; the two difficult pictures right after D-857.

**Fallback.** Only pictures fail: a picture becomes a short silent video when it is taken in **(U)**. Videos fail: the design is wrong **(S)**.

**Result (P386, 2026-12-20, `d1`). Passes for every kind of video and, after D-857, for every picture.** The mean difference per channel between the drawn 1080x1920 picture and ffmpeg's, of 255:

| File | First | Middle | Last | Upright | Browser says |
|---|---|---|---|---|---|
| H.264 1280x720 | 0.12 | 1.27 | 1.26 | yes | hardware, software |
| H.264 3840x2160 | 1.01 | 0.95 | 0.95 | yes | hardware, software |
| HEVC 1920x1080 | 0.75 | 0.73 | 0.74 | yes | **hardware only** |
| H.264, no sound track | 0.75 | 0.76 | 0.78 | yes | hardware, software |
| Phone clip stored turned by 90 degrees | 1.00 | 1.01 | 1.00 | yes | hardware, software |
| Transparent PNG, redrawn (D-857) | 0.02 | | | yes | |
| 12,000 px JPEG, redrawn (D-857) | 0.83 | | | yes | |
| Tall picture, 1080x3000 | 0.00 | | | yes | |

- **Edges:** the outer 8 px of each side differ by 0.5 to 2.1, but for the 720p file's right edge (3.9 to 5.0). There ffmpeg cuts at a whole pixel and the renderer at 437.5, and the picture is enlarged 2.7 times: half a pixel, not a fault.
- The four coloured corner boxes are in their places in all 18 pictures. No error or warning in the page's console.
- **Raw, the transparent PNG** is drawn on black instead of white (mean 126).
- **Raw, the 12,000 px picture ends the graphics device:** the call fails as `E_GPU_LOST`, and the worker with it. It is not a drawing that can be caught and answered with the speaker.

---

## TE-61 — What does the stand-in cost? (P386 first reading, P413 final)

**Question.** What do a second file and a second decoder cost in the export and in the preview?

**Method.** A 60 s short with 0 and with 4 B-rolls, 1080p and 4K, one of them over a cut. P386: a rough stand-in with hard-coded B-rolls, one run each. P413: the product, five runs each, the middle one read, the two arms taking turns. Read: export seconds, late frames in a play, the number of decoders alive at once, the frame counter at the end.

**Pass line.** Plan §7's second column; at most three decoders; the counter at 0.

**Fallback (U).** A copy of at most 1080p is stored when a clip is taken in (plan §7).

**First reading (P386, 2026-12-20, `d1`, one run per arm; P413 decides).** A recorded short of 55.1 s. Four B-rolls, 300 frames in all, one over a cut and one over the stitch; in the 4K arms two came from the same file.

| Speaker | B-roll | Export, first run | Export, quiet repeat | Decoders, export / play | Late frames in a play | B-roll frames missed in a play |
|---|---|---|---|---|---|---|
| 1080p | none | 26.9 s | 26.3 s | 1 / 2 | 4 of 1680 | |
| 1080p | four, 1080p | 27.4 s (+1.6%) | | 2 / 3 | 2 of 1654 | 0 |
| 1080p | four, 4K | 30.7 s (+14.2%) | 29.4 s (+11.5%) | 2 / 3 | 2 of 1652 | **2 in a row** |
| 4K | none | 29.8 s | 29.9 s | 1 / 2 | 2 of 1669 | |
| 4K | four, 4K | **34.7 s (+16.5%)** | 31.5 s (+5.4%) | 2 / 3 | 2 of 1653 | **2 in a row** |

- **The counter was 0 after every export and every play.** No error; every B-roll frame was drawn in every export.
- **The 15% line:** the first run of 4K on 4K is over it. Other work (ffmpeg) ran on the computer during part of the first run, so four of the five arms were run again with nothing beside them: both are inside. One run says little here: the same arm read 34.7 and 31.5 s. The 1080p copy is therefore **not** added to P396 on this reading; P413's five runs decide, and plan 7's step stays ready.
- **The two missed frames** stand at 14466 and 14500 ms, where a B-roll starts in a file that was already open: the rough stand-in fetched ahead only for a file it had to open. The speaker shows for 67 ms. It is a rule for P391 and P392, not a limit: an open file is fetched ahead to the next B-roll's start too.
- **Opening a file** takes 0.7 to 0.9 s the first time and 0.04 to 0.17 s after that.
- The preview never fell back to its smaller size.

**Final reading (P413, 2026-12-21, `d1`): inside plan §7 in both columns; G-13 is the third arm's export.** Method: the kit's spec `zz-p413.spec.ts` (never in the repo) on three keyed builds: the base's code (`web/dist-link` built at `08cade4`, kept as `$KIT/b5/dist-base`), this code with the production flags (`layers` off, `dist-link` at `19020fc`), and this code with `layers` (`dist-layers` at `19020fc`). Each run: a 4K speaker (3840 × 2160, 30 fps) cut by the product's `makeShort` to the stitched short 8-tar-dharma (55.1 s, two joins), its recorded words and plan; in the third arm the founder's three clips (1080 × 1920) and one of them again as four B-rolls, the first over a cut inside a moment; then the first frame of the short opened, the short reopened by "Reload preview" after its render worker stopped, one play of the whole short, one export, the peak memory sampled every 2 s as the device bench does (`measureUserAgentSpecificMemory`). Five rounds, the three arms taking turns, the order turned each round, the machine otherwise idle (`$KIT/harness/p413-arms.sh`, `p413-table.py`; runs in `$KIT/b5/p413`). The 1080p copy is not needed.

| Measure (middle of five) | The base's code | This code, flags off | This code, four B-rolls | Column 1: off against the base (§7) | Column 2: four against off (§7) |
|---|---|---|---|---|---|
| Export of the short | 30.72 s | 31.41 s | 31.87 s | +2.2% (within 3%) | +1.5% (at most 15%) |
| First frame, the short opened | 3,035 ms | 2,820 ms | 2,915 ms | −7.1%, sooner | +95 ms (at most 300) |
| First frame, the short reopened by "Reload preview" with its B-rolls | 1,965 ms | 1,970 ms | 1,930 ms | +0.3% | −40 ms |
| Late frames of the speaker in one play | 2 of 1,670 | 3 of 1,672 | 2 of 1,671 | the same (see below) | 0.12% (at most 1%) |
| Peak memory (TE-14) | 152.4 MB | 161.4 MB | 152.8 MB | the same (see below) | under 1.5 GB; −8.6 MB |
| Start download, compressed (reported) | 267.4 kB in 1 file | 282.1 kB in 12 files | the same | +14.7 kB (assumption 4 kB) | the new code in its own files |
| Render module, compressed (reported) | 5,956.8 kB | 5,982.2 kB | the same | +25.4 kB (under 40 kB) | |

- **The two flags-off lines "the same".** Peak memory and the speaker's late frames read a little above the base (161.4 against 152.4 MB; 3 against 2 frames). One honest look: the third arm runs everything the second runs and more, on the same build of this code, and reads the base's figures (152.8 MB, 2 frames); the spread inside each arm is wider than the difference (the base 138.7 to 153.0 MB and 2 to 4 frames; flags off 138.3 to 168.8 MB and 2 to 4). The readings arrive when the browser collects garbage. Nothing of the release runs with the flags off, so the difference is the measure's own spread, not a cost.
- **The start download** grew by 14.7 kB compressed, against the 4 kB assumed (reported, never a stop: the build plan §4). Since P397 and P398, parts that load later share `workers/pool` and its neighbours with the start, so the build splits the start into 12 files instead of one; and old files reach some new files (`export-brolls.ts`, `use-broll-report.ts`, `edit-broll.ts`, `own-assets.ts`, `broll-store.ts`, `copy/broll.ts`) by static imports whose calls wait for `FEATURES.layers`, as the SAB allows. Nothing of them runs, fetches or stores with the flags off; the first frame came sooner.
- **B-roll frames in a play** (the patched scratch build of B2, `zzpatch.py`, B2's play of four on this code): of the 348 B-roll frames asked for, none was missing and none was a frame behind, so no late frame at any B-roll's start; at most 3 decoders lived; the counter was 0 at the end of the play; no failure.
- Four B-rolls cost 0.4 s of decoding in the export (2.07 against 1.72 s) and no drawing time.

---

## TE-59 — Is there room for B-roll? (P388)

**Question.** The test shorts are already full of cards. How many places does §8 leave?

**Method.** The real rules (`layers/place.rs`), run as a test over the 11 recorded plans: every word range of 3 to 12 words inside one sentence is offered as an AI B-roll; the greedy best set is counted. Also counted: which rule refused the most.

**Pass line.** At least 2 places of 1.2 s or more in 7 of the 11 shorts.

**Fallback (U).** Fewer than 2 places on more than 4 shorts: prompt 4b asks for B-roll **instead of** a card on those words, and CP 1 shows it (plan §8).

**Result (P388, 2026-12-20). Passes: all 11 shorts have room for at least 2, and every one for as many as the AI may place** (one for every 12 s, at most 4).

| Short | Length | Items on it | Ranges offered | With a place | Could stand together | The AI may place | Refused, by rule |
|---|---|---|---|---|---|---|---|
| 1 | 86.5 s | 28 | 1752 | 1383 | 12 | 4 | on screen 317, too short 36, too early 15, a join 1 |
| 2 | 37.7 s | 17 | 856 | 745 | 5 | 3 | on screen 86, too early 15, too short 10 |
| 3 | 40.9 s | 12 | 856 | 696 | 5 | 3 | on screen 113, too short 28, too early 18, a join 1 |
| 4 | 26.8 s | 11 | 525 | 354 | 3 | 2 | on screen 143, too early 15, a join 10, too short 3 |
| 5 | 49.9 s | 18 | 919 | 697 | 5 | 4 | on screen 169, too short 21, a join 17, too early 15 |
| 6 | 40.8 s | 16 | 921 | 789 | 6 | 3 | on screen 94, too early 28, too short 6, a join 4 |
| 7 | 29.8 s | 19 | 526 | 403 | 3 | 2 | on screen 83, too short 21, too early 15, a join 4 |
| 8 | 55.1 s | 19 | 1224 | 1186 | 8 | 4 | too short 28, on screen 9, too early 1 |
| 9 | 73.1 s | 21 | 2046 | 1708 | 10 | 4 | on screen 256, too short 36, a join 25, too early 21 |
| 10 | 52.8 s | 16 | 1187 | 957 | 7 | 4 | on screen 203, too short 25, a join 2 |
| 11 | 64.9 s | 22 | 1825 | 1545 | 9 | 4 | on screen 186, too short 55, too early 36, a join 3 |

- **Of 12,637 ranges, 10,463 (83%) have a place.** What is on screen refuses most (1,659), then too short (269), the opening (179) and a join (67).
- "Could stand together" is the greedy set that always takes the next to end, so its B-rolls are short (1.2 to 1.6 s). It counts places; it is not how a short should look.
- The scenes are the real ones: the recorded plans, validated as the worker validates them, on the time map the product made for each short (`$KIT/base`), with its joins, look and framing.
- The count is `crates/offcut-scene/tests/layers_room.rs`, run by name; the numbers are in `$KIT/te59.json`. No word of a short is in either.
- So prompt 4b needs no rule "instead of a card" (BP4 is not used).

---

## TE-26 — Is Pixabay allowed and good enough for a search by hand? (Setup part 1; P401 part 2)

**Part 1 (Setup).** The founder opens Pixabay's API page and its terms in their own browser and pastes the text into the session, because the site refuses automated reading; the agent does not try to get around that. Three questions, kept apart: may a person's search go through our server; may thumbnails be shown; may an app choose and download by itself. The answer's fields are compared with plan §6.5. The key is tried with one search from a script that reads it by name and prints only the status and the number of hits.

**Part 2 (P401, P402).** Ten searches a person would type (five things, five places or activities). Judged on the thumbnails and lengths: is there a clip one would use? One thumbnail and one video are fetched by the page under our own security header.

**Pass line.** The first two questions are "allowed"; 7 of 10 searches give a usable clip; both fetches work.

**Fallback.** Not allowed: no stock tab and no suggestions, and the AI's part (P404 to P408) moves to the release after Pixabay's answer (Y-1); the rest goes on; the founder is told first in the report **(U)**. Allowed but poor (under 7): built, `stock_broll` recommended off, the founder decides at CP 1 **(U)**. The text not pasted: the stock tab is built against the fake and stays off, "terms owed" **(U)**.

**Result, part 1 (Setup, 2026-12-20).** **Terms owed:** the text was not pasted, so the three questions (a person's search through our server, showing thumbnails, an automatic download) have no answer yet. Asked again at B3's pre-flight; until then the stock tab is planned against the fake and `stock_broll` stays off.

The key works: one search ("city at night", three results) answered 200, with 15,474 found and 500 within reach. The limit named by the answer is 100 requests in 60 seconds. Every field plan §6.5 needs is there: `id`, `duration` (whole seconds, so `duration_ms` is that times 1,000), and for each of four sizes (`large`, `medium`, `small`, `tiny`) `width`, `height`, `size` in bytes, `url` and `thumbnail`. Every address is on `cdn.pixabay.com`. Three fields the plan does not name may be of use to P401: `isLowQuality`, `isAiGenerated` and `isGRated`.

**Result, part 1, again (the terms read on 2026-12-20 in the founder's own browser, after Setup).** No longer owed. May a person's search go through our server: **yes**; the API is for requests made by people, at most 100 in 60 s for a key, and every request must be kept for 24 hours, so our cache is an obligation. May thumbnails be shown: **yes**, while the results are shown, with Pixabay named beside them; never their address as a lasting one. May an app choose and download by itself: **no**, not without their written permission, so X-1 stays: the person chooses each clip. Our reading of their pages, not a lawyer's and not Pixabay's word. **Part 1 passes.**

**Result, part 2 (P401, 2026-12-21).** Ten searches through the local API with the real key, each once; the first six results of each looked at as small pictures.

| Search | Came back | Usable among the first six | Seconds each | MB each | Answer |
|---|---|---|---|---|---|
| coffee | 12 | 6 | 6 to 36 | 2.9 to 12.7 | 652 ms |
| laptop typing | 12 | 6 | 5 to 21 | 1.3 to 13.6 | 559 ms |
| counting money | 12 | 6 | 7 to 23 | 3.6 to 15.0 | 644 ms |
| running shoes | 12 | 3 | 7 to 50 | 4.5 to 35.9 | 503 ms |
| phone in hand | 12 | 5 | 8 to 29 | 2.6 to 11.1 | 387 ms |
| city at night | 12 | 2 | 10 to 59 | 5.0 to 31.5 | 536 ms |
| gym workout | 12 | 6 | 5 to 25 | 3.9 to 14.8 | 433 ms |
| beach sunset | 12 | 6 | 20 to 60 | 9.4 to 28.3 | 441 ms |
| office meeting | 12 | 4 | 6 to 44 | 2.2 to 20.9 | 381 ms |
| cooking in kitchen | 12 | 3 | 7 to 38 | 2.4 to 24.3 | 415 ms |

**10 of 10 give a clip one would use** (the line: 7). 109 of the 120 files have 1080 px on their short side; the others are smaller, as their 1080p version is over 40 MB or is not quite 1080. Only 2 of the 120 stand upright, so in a short nearly every stock clip is cropped at its sides or shown whole.

**Found: the guard in front of Pixabay** (plan §6.5, "As read"). Five of the 15 calls were refused with 429 and `Retry-After: 10`, 0.1 to 12 s after the call before, while the API's own count said 99 and 98 of 100 left.

**Both fetches work (P402, 2026-12-21).** One small picture (22,401 bytes, 0.5 s) and one video (1,274,968 bytes, exactly the size told before, 1.8 s), by `net/stock.ts` itself in the isolated page under our own security header. No referrer and no cookie went with them. The video is a plain MP4, its index first, **not a fragmented one**, H.264 High, 1920x1080, 29.97 pictures a second: `offcut-mp4` reads such a file. **TE-26 passes.**

---

## TE-62 — Does prompt 4b leave the plan as good, and pick and suggest well? (P408)

**Question.** With `stock_broll` on, everyone's AI plan carries the longer prompt. Do the cards stay as good, and are the picks sensible?

**Method.** All 11 shorts through the local API with the real provider, with and without `broll` (22 calls). Six of them have 8 labelled clips, two of which fit; all have `stock`. Compared: parsed at the first try; the number of kept items by kind, against the model's own spread (V6.7's two recorded rounds in `$KIT/te50/`); each B-roll row judged against its words; tokens in and out; seconds.

**Pass line.** Every answer parses the first time; the count of other items within the model's own spread, less the B-rolls; sensible picks and searches on 8 of 11 shorts; never a label that does not fit.

**Fallback (U).** One change of the paragraph and 11 more calls. Still worse: the page does not send `broll` in this release, every plan is today's, the rest ships.

**Result (P408, 2026-12-21). Fails twice on one line, so the fallback holds: in this release the page does not send `broll` (`web/src/usecases/broll-ask.ts`), every plan is today's, and the rest of B-roll ships.** 33 real calls through the local API (DeepSeek, the server's own prompt), $0.158 by the local ledger.

| | Round 1 (prompt 4b as planned, §11) | Round 2 (the paragraph changed once) |
|---|---|---|
| Parsed at the first try | 11 of 11 (and 11 of 11 without `broll`) | 11 of 11 |
| Other items inside the model's own spread, less the B-rolls | 9 of 11 (one short 1 below, one 1 above) | 8 of 11 (the other three above it: more cards, none fewer) |
| Shorts with sensible picks or searches | 6 of 11 (four got nothing; one ignored two fitting clips) | 9 of 11 |
| A label that does not fit | 1 ("city at night" over a sentence about websites) | 1 (the same clip, the same short, other words) |
| Fitting clips used | every pick but that one; some clip twice in a short (the page and the scene drop the second) | the same |
| Tokens in, out (median) | 13,834 and 1,688 (without `broll`: 13,412 and 1,898) | 13,881 and 1,751 |
| Seconds (median) | 4.1 (without: 4.5) | 4.3 |

The paragraph costs about 230 tokens with stock alone and 420 with 8 labelled clips. The change of round 2 (in `prompt_broll.rs`, its snapshots re-made): a label must name what the words are about, one that shares a mood, a time of day or one word never fits; each clip at most once; never the hook's sentence; and the empty list only when the words name nothing one could show. It brought the four empty shorts to three with searches and one with a fitting clip, but not the wrong label. Some picks still fall in the first sentence, where the scene refuses them. Each pick, judged against its words, is in `$KIT/te62/` (`show.py`, `compare.py`, the answers of both rounds), with no video's words in this repository. **Turning it on** is one line, `ASK_BROLL` (the founder's word at CP 1).

---

## TE-63 — Is B-roll wanted as drawn? (P411, the founder at CP 1)

**Method.** Four finished shorts, each with and without B-roll, blind. "Which would you post?"

**Pass line.** "With" on 3 of 4. **Fallback:** fewer picks, or the AI's placement off by default, as the founder says.

**Result.** Pending.

---

## TE-64 — Does the join zoom look right, and cost nothing? (P409, P411)

**Method.** Three stitched shorts, each with the zoom of plan §9 and a softer one (1.10 in place of 1.18, blur 0.5). Export time per frame inside the zoom against the opening reveal's frames.

**Pass line.** No frame slower than the reveal's slowest; the founder's pick. **Fallback:** the bare cut stays.

**Result (P409, 2026-12-21; the pick at CP 1).** **The times, as written: missed on all three shorts. The zoom itself costs nothing measurable. The fallback holds until CP 1:** new shorts start without the zoom (`web/src/usecases/join-zoom-on.ts`, one constant); everything of it is built and tested.

Method as run, on d1, the kit's scripts (`zz-te64.spec.ts`, `te64d.py`): five of the kit's stitched shorts (a real talk each, four moments, its recorded plan), made on the layers build with each exported frame's draw and capture timed (a kit-only patch, never committed). Each short four times with the zoom and twice made without it on the same build. A frame's cost is the lowest of its runs. The zoom's frames are where the two exports differ (under 35 dB); outside them they agree to 46.5 dB or more. Two of the five shorts zoom at no join (a wipe, the hook or a card within 200 ms of each); in all, 5 of 15 joins zoom, as plan §9 keeps them clear. The three that zoom:

| Short (frames) | Joins zoomed | Reveal's slowest / median, ms | Zoom's slowest / median, ms | The same frames without the zoom, slowest / median | Added per zoom frame, median | Draw of the whole export, with / without |
|---|---|---|---|---|---|---|
| A (1,499) | 2 | 1.68 / 0.80 | 2.88 / 1.61 | 2.92 / 1.48 | −0.16 | 2,772 / 2,886 ms |
| B (2,597) | 2 | 1.46 / 1.04 | 2.10 / 1.26 | 2.38 / 1.45 | −0.13 | 4,848 / 4,998 ms |
| C (1,227) | 1 | 1.57 / 0.80 | 1.95 / 1.15 | 2.14 / 1.58 | −0.14 | 2,312 / 2,454 ms |

The reveal's frames sit under the hook, without captions; a join's frames carry captions, and are slower than the reveal's with or without the zoom. Every short's slowest frames are ordinary ones (3.2 to 3.3 ms). Seen by eye on the exports (the kit's sheets): the picture grows to the cut, the next moment opens under the frost and settles back; captions and cards stay sharp. CP 1 asks whether to turn it on, and which strength.

**Ending (CP 1, 2026-12-21).** Rejected blind at CP 1: "Neither: the plain cut is better" at all three joins, against both strengths. The plain cut stays; the zoom and its cue were removed in P412 (plan D-884).

---

## TE-14 — Peak memory, read again (P413)

**Method.** As V6.7 read it: the tab's peak during an export of a 60 s short from a 4K source, flags off, and with 4 B-rolls.

**Pass line.** Under 1.5 GB, and at most 250 MB more than with the flags off. **Fallback:** plan §7's 1080p copy.

**Result (P413, 2026-12-21, `d1`).** **Inside.** With four B-rolls the peak was 152.8 MB against 161.4 MB with the flags off and 152.4 MB at the base: far under 1.5 GB, and not more. No tab crashed in 15 runs and 2 trials. The figures and the method are TE-61's final reading, below it in the same runs.
