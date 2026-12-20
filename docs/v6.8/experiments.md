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

**Result.** Pending.

---

## TE-61 — What does the stand-in cost? (P386 first reading, P413 final)

**Question.** What do a second file and a second decoder cost in the export and in the preview?

**Method.** A 60 s short with 0 and with 4 B-rolls, 1080p and 4K, one of them over a cut. P386: a rough stand-in with hard-coded B-rolls, one run each. P413: the product, five runs each, the middle one read, the two arms taking turns. Read: export seconds, late frames in a play, the number of decoders alive at once, the frame counter at the end.

**Pass line.** Plan §7's second column; at most three decoders; the counter at 0.

**Fallback (U).** A copy of at most 1080p is stored when a clip is taken in (plan §7).

**Result.** Pending.

---

## TE-59 — Is there room for B-roll? (P388)

**Question.** The test shorts are already full of cards. How many places does §8 leave?

**Method.** The real rules (`layers/place.rs`), run as a test over the 11 recorded plans: every word range of 3 to 12 words inside one sentence is offered as an AI B-roll; the greedy best set is counted. Also counted: which rule refused the most.

**Pass line.** At least 2 places of 1.2 s or more in 7 of the 11 shorts.

**Fallback (U).** Fewer than 2 places on more than 4 shorts: prompt 4b asks for B-roll **instead of** a card on those words, and CP 1 shows it (plan §8).

**Result.** Pending.

---

## TE-26 — Is Pixabay allowed and good enough for a search by hand? (Setup part 1; P401 part 2)

**Part 1 (Setup).** The founder opens Pixabay's API page and its terms in their own browser and pastes the text into the session, because the site refuses automated reading; the agent does not try to get around that. Three questions, kept apart: may a person's search go through our server; may thumbnails be shown; may an app choose and download by itself. The answer's fields are compared with plan §6.5. The key is tried with one search from a script that reads it by name and prints only the status and the number of hits.

**Part 2 (P401, P402).** Ten searches a person would type (five things, five places or activities). Judged on the thumbnails and lengths: is there a clip one would use? One thumbnail and one video are fetched by the page under our own security header.

**Pass line.** The first two questions are "allowed"; 7 of 10 searches give a usable clip; both fetches work.

**Fallback.** Not allowed: no stock tab and no suggestions, and the AI's part (P404 to P408) moves to the release after Pixabay's answer (Y-1); the rest goes on; the founder is told first in the report **(U)**. Allowed but poor (under 7): built, `stock_broll` recommended off, the founder decides at CP 1 **(U)**. The text not pasted: the stock tab is built against the fake and stays off, "terms owed" **(U)**.

**Result, part 1 (Setup, 2026-12-20).** **Terms owed:** the text was not pasted, so the three questions (a person's search through our server, showing thumbnails, an automatic download) have no answer yet. Asked again at B3's pre-flight; until then the stock tab is planned against the fake and `stock_broll` stays off.

The key works: one search ("city at night", three results) answered 200, with 15,474 found and 500 within reach. The limit named by the answer is 100 requests in 60 seconds. Every field plan §6.5 needs is there: `id`, `duration` (whole seconds, so `duration_ms` is that times 1,000), and for each of four sizes (`large`, `medium`, `small`, `tiny`) `width`, `height`, `size` in bytes, `url` and `thumbnail`. Every address is on `cdn.pixabay.com`. Three fields the plan does not name may be of use to P401: `isLowQuality`, `isAiGenerated` and `isGRated`.

**Part 2.** Pending (P401, P402).

---

## TE-62 — Does prompt 4b leave the plan as good, and pick and suggest well? (P408)

**Question.** With `stock_broll` on, everyone's AI plan carries the longer prompt. Do the cards stay as good, and are the picks sensible?

**Method.** All 11 shorts through the local API with the real provider, with and without `broll` (22 calls). Six of them have 8 labelled clips, two of which fit; all have `stock`. Compared: parsed at the first try; the number of kept items by kind, against the model's own spread (V6.7's two recorded rounds in `$KIT/te50/`); each B-roll row judged against its words; tokens in and out; seconds.

**Pass line.** Every answer parses the first time; the count of other items within the model's own spread, less the B-rolls; sensible picks and searches on 8 of 11 shorts; never a label that does not fit.

**Fallback (U).** One change of the paragraph and 11 more calls. Still worse: the page does not send `broll` in this release, every plan is today's, the rest ships.

**Result.** Pending.

---

## TE-63 — Is B-roll wanted as drawn? (P411, the founder at CP 1)

**Method.** Four finished shorts, each with and without B-roll, blind. "Which would you post?"

**Pass line.** "With" on 3 of 4. **Fallback:** fewer picks, or the AI's placement off by default, as the founder says.

**Result.** Pending.

---

## TE-64 — Does the join zoom look right, and cost nothing? (P409, P411)

**Method.** Three stitched shorts, each with the zoom of plan §9 and a softer one (1.10 in place of 1.18, blur 0.5). Export time per frame inside the zoom against the opening reveal's frames.

**Pass line.** No frame slower than the reveal's slowest; the founder's pick. **Fallback:** the bare cut stays.

**Result.** Pending.

---

## TE-14 — Peak memory, read again (P413)

**Method.** As V6.7 read it: the tab's peak during an export of a 60 s short from a 4K source, flags off, and with 4 B-rolls.

**Pass line.** Under 1.5 GB, and at most 250 MB more than with the flags off. **Fallback:** plan §7's 1080p copy.

**Result.** Pending.
