# V6.6b experiments

Plan §16's rows (`docs/v6.6b/v6.6bimplementation.md`), filled in by the prompts named. Readings on this machine are labelled **D1** (`BENCH_DEVICE=d1`). A reading states its build (debug or release, native or WASM in the browser), the commit it was taken at, and how many runs it is the middle of. A result is one of: **pending**, **pass**, **fail**, **recorded** (an experiment with no pass line), **not run** (with the reason). Each prompt adds its readings under "Readings beside the rows (P<nn>, D1, date)" at the end of this file; the section of the experiment gets the result and one line.

The gate's lines G-1 to G-6 are plan §7's. The constants a review page tunes (D-657) are listed at the end.

---

## TE-28 — The four fonts: licence, coverage, size

- **Prompt:** P305.
- **Question:** Can the four display fonts ship: is each one's licence usable, does each cover every character the captions draw, and are they small enough together?
- **Method:** Read each font's licence. Render the caption corpus' words, digits and punctuation in each font and look for a missing glyph. Measure the Latin subsets' sizes.
- **Pass line:** Every font is OFL or Apache-2.0; no missing glyph; at most 400 kB for the four together.
- **Result (P305, 2026-12-07): PASS.** The first candidate of each class was taken; no second candidate was needed.

| Class | Font | Licence | Source file (google/fonts at `4662aa00aa3cbe69de11428b65ead922c2ab9683`) | Source bytes | Subset bytes | Missing, of the characters drawn |
|---|---|---|---|---|---|---|
| Heavy geometric sans | Montserrat, pinned at weight 900 | OFL 1.1, no reserved name | `ofl/montserrat/Montserrat[wght].ttf` | 744,936 | **35,392** | 0 |
| Condensed display | Anton Regular | OFL 1.1, no reserved name | `ofl/anton/Anton-Regular.ttf` | 170,812 | **20,136** | 0 |
| Comic display | Bangers Regular | OFL 1.1, no reserved name | `ofl/bangers/Bangers-Regular.ttf` | 93,148 | **32,500** | 0 |
| Italic serif | Playfair Display Italic, weight axis kept | OFL 1.1, **reserves the name "Playfair Display"** | `ofl/playfairdisplay/PlayfairDisplay-Italic[wght].ttf` | 278,688 | **67,588** | 0 |
| Script (added in P311e for the Silk style, D-704) | Great Vibes Regular | OFL 1.1, no reserved name | `ofl/greatvibes/GreatVibes-Regular.ttf` | 457,588 | **52,128** | 0 |

**Together 155,616 bytes** (39% of the line of 400,000). SHA-256 of each source and each subset is in `crates/offcut-scene/assets/fonts/LICENSES.md`.

**The characters drawn.** The 14 corpus transcripts (`corpus/long/*/master.json`): 65,211 words, each read as written, in capitals and in small letters: 72 distinct characters, **none outside Basic Latin and Latin-1**. The scene's own text adds the em dash and the opening double quote (the quote card's mark). Each subset holds Basic Latin, Latin-1 and 15 typographic marks a transcript may carry (dashes, curly and low quotes, bullet, ellipsis, angle quotes, euro, trade mark, minus): 206 characters asked. Three are absent from a font itself: the soft hyphen in Montserrat and Bangers (never drawn) and the micro sign in Playfair Display Italic (set in the fallback face, as with Inter).

**How "no missing glyph" was read.** Twice. From each file's character map (the script), and by shaping: `fonts.rs`' new test sets every one of those characters, one at a time, in each of the four faces and asserts that the glyph comes from the face's own file and is not the missing-glyph box (4 faces x 204 characters), and that an emoji falls back to the emoji face.

**The licence point that needed work.** Playfair Display declares a Reserved Font Name. A subset is a modified version under the licence, and a modified version may not carry a reserved name, so the subset's family is named "Offcut Serif" in its name table; the copyright notice and the licence travel with it. The other three declare none and keep their names.

**The script face (P311e, D1, 2026-12-08; plan D-704).** Two candidates, both from `google/fonts` at the same commit, both OFL 1.1 with no reserved name in the licence file or in the font's own copyright notice, both covering every character drawn. D-704's line: hairlines of at least 1.5 px on a 1080 x 1920 frame at the key word's size (96 px). **How it was read:** ten key words set as Silk sets them (a capital, then lower case) at 960 px, the thickness of the stroke through every ink pixel taken as the shortest of the four runs through it (across, down, the two diagonals), divided by ten; the figures count length of stroke, not area.

| Candidate | Subset bytes | The thin strokes' peak | 10% of the stroke length is thinner than | 25% thinner than | Share of the stroke length under 1.5 px | Line (1.5 px) |
|---|---|---|---|---|---|---|
| Pinyon Script Regular (the first choice, the closest to the reference) | 56,932 | 1.15 px | 1.13 px | 1.30 px | 36% | **fails** |
| Great Vibes Regular | 52,128 | 1.65 px | 1.70 px | 2.30 px | 4% | **passes** |

**Great Vibes is the script face** (key 9). With it the five display files are **207,744 bytes** together (52% of the line of 400,000). Key 10 is Inter at weight 400 on the variable file that is already embedded: no bytes. The tool and its record: `te28-script.py`, `te28-script.json` and a sample picture of each face, with the release's review kit.

**The founder chose Great Vibes (K1-Q2, 2026-12-08).** **The render module, read after P311e (one release build, D1):** 9,902,103 bytes (gzip 5,872,526, brotli 5,230,981). Beside it: P308's 8,303,136 (gzip 4,321,204, brotli 3,683,023), read before the big emoji's pictures went in; P309's measuring build with those pictures, 9,838,510 (gzip 5,863,346, brotli 5,199,088); the module P311 built, 9,845,308. So the script face and the two keys cost **+56,795 bytes** over P311's module (the file itself is 52,128; the rest is code and the `serde_json` bump of P311b), about +32 kB compressed against P309's reading. G-6's first-load time is read again in P311i.

**The render module (G-6), read after P305:** 8,284,711 bytes (brotli 3,678,648): +147,454 over the end of B2, +389,676 (+4.9%) over V6.5.1. Its first-load time is read in P309 and P311.

**The render module (G-6), read after P308 (Milestone M4, the six presets' rows):** 8,303,136 bytes (gzip 4,321,204, brotli 3,683,023): +18,425 over P305, +408,101 (+5.2%) over V6.5.1's 7,895,035. The four fonts are 155,616 bytes together (limit 400 kB).

## TE-42 — The base, in three arms where it applies

- **Prompt:** P290.
- **Question:** How fast is the product today (V6.5.1's build), so that the speed gate has a first arm to compare the flag off and the flag on against?
- **Method:** V6.5's harness (copied to the kit) on a build of tag `v6.5.1`, the network replayed: G-1 to G-3 on three sources; the render module's size and first-load time; `frame_at` and draw time of today's heaviest frame.
- **Pass line:** None: the numbers are recorded (`$KIT/base.md`) and become the first arm of plan §7.
- **Result:** recorded (P290, D1, 2026-12-06). First short ready in 45.8 to 52.9 s and all shorts in 78.9 to 96.4 s (medians of 3 runs on 3 sources); a short opens in 632 ms; a 48 s short exports in 24.5 s; the render module is 7.90 MB and loads first in 419 ms; a frame's draw is 1.9 ms. The readings are below.

## TE-43 — The big emoji's image size

- **Prompt:** P309.
- **Question:** How large must the emoji images be so that a big emoji is sharp, without the download growing past its line?
- **Method:** The largest size a big emoji is drawn at on a 1080-wide canvas; the bundle's file sizes at 256, 320, 384 and 512 px, plain and quantised; G-6.
- **Pass line:** The smallest image size at or above the largest drawn size that keeps G-6.
- **Result:** **256 px, as the upstream draws it, plain (P309, D1, 2026-12-07). G-6 holds: the render module with the 48 big emoji inside loads first in 370 ms and 326 ms (two rounds of seven), against 331 ms for V6.5.1's build in the same session and the line of +300 ms.** The upstream pictures are 256 px, so nothing above 256 holds more than 256 does. The largest drawn size is 275 px in nine styles and 511 px in Solo: P310 keeps a big emoji from being enlarged past its picture's sharpness (its cap), and CP 2 judges it. The tables are below.

### TE-43's readings (P309, D1, 2026-12-07)

**The largest drawn size** (`BIG_EMOJI_CAPS` 4.5 × the capitals' height of each style at its size, on the 1080-wide canvas):

| Style | Size (lp) | Capitals (lp) | Big emoji (px) |
|---|---|---|---|
| Clean | 72 | 52.4 | 236 |
| Bold | 84 | 61.1 | 275 |
| Mono | 56 | 40.9 | 184 |
| Glow | 76 | 55.3 | 249 |
| Punch | 68 | 47.6 | 214 |
| Solo | 132 | 113.4 | **511** |
| Comic | 84 | 60.6 | 273 |
| Editorial | 64 | 46.6 | 210 |
| Neon | 66 | 46.2 | 208 |
| Type | 68 | 49.5 | 223 |

**The 48 files together, in bytes.** 256 px is the upstream's own picture; 320 to 512 are enlargements of it (Lanczos), measured for this table only and never built: they hold no more than the 256 px file does (plan D-679's finding). "Quantised" is 256 colours with dithering. Measured with Pillow 13.0's optimised PNG; the generator's own encoder gives 1,528,094 for 256 px plain, the files that ship.

| Side (px) | Plain | Quantised to 256 colours |
|---|---|---|
| 160 (today's set) | 945,060 | not measured |
| **256** | **1,526,404** | 305,664 |
| 320 | 2,590,099 | 492,727 |
| 384 | 3,387,137 | 626,460 |
| 512 | 4,593,843 | 868,726 |

**The render module and its first load (G-6).** Built once, with the 256 px plain set inside (a measuring build: one line made the set part of the module; the product's own wiring is P310's, and P311 reads G-6 again on the product).

| Build | Render module (bytes) | gzip | brotli | First load, seven fresh contexts (ms) | Median |
|---|---|---|---|---|---|
| V6.5.1 (the base, same session) | 7,895,035 | 4,184,510 | 3,561,947 | 473.1, 335.2, 291.0, 370.4, 305.3, 330.5, 298.7 | **330.5** |
| After P308 (no big emoji) | 8,303,136 | 4,321,204 | 3,683,023 | not read | |
| With the 256 px set, round 1 | 9,838,510 | 5,863,346 | 5,199,088 | 487.0, 407.6, 282.6, 370.0, 423.4, 334.8, 334.3 | **370.0** |
| With the 256 px set, round 2 | 9,838,510 | | | 546.8, 313.5, 308.9, 317.5, 412.5, 506.3, 325.8 | **325.8** |

The line is V6.5.1's recorded 418.6 ms + 300 ms = 718.6 ms: **pass**, by a wide margin (the first load is the fetch from the local preview and the compile; embedded pictures are data, which is fetched and not compiled). **What the line does not show:** the download itself grows by 1.52 MB compressed (brotli 3.68 → 5.20 MB), because a PNG does not compress again. Quantising would bring that to about 0.3 MB at a visible cost on the 3D pictures' gradients; it was not needed for G-6 and is not done. It stays the first change if a later reading of G-6 fails.

## TE-44 — Do real plans use the cards well?

- **Prompt:** P304, again in P325.
- **Question:** When a real model is given prompt 4, does it ask for the cards where they fit, and does the validator keep them?
- **Method:** Prompt 4 on 12 corpus shorts through the local API (real calls, within F-9): the kinds asked for, kept, and dropped by reason. The founder's review page shows the frames. A call that cannot be made (the cap, or no credit) is replaced by the replay, the rules path or the fake API and listed "real call owed".
- **Pass line:** At least 8 of 12 shorts keep a card; no drop reason above 30% of what was asked for; nothing off-transcript.
- **Result:** **PASS (P304, 2026-12-07): 10 of 12 shorts keep a card; the largest drop reason is 18% of the cards asked for; nothing points outside the transcript.** One prompt sentence was added after the first round (the number card was kept 0 times of 3). The tables are under "Readings beside the rows (P304)". Read again in P325.

### TE-44 again (P325, D1, 2026-12-09): the real product, every kind of catalog 4

**Method.** Three long videos (`mov-RFxIm7fcB7c`, a talk on a stage with wide shots; `us-f1NNmiz547U`, a two-camera podcast; `us-v-U35n9L3h4`, a podcast of several speakers), each through the real product on `dist-look` (`$KIT/harness/p325-real.sh`: transcription and the Director replayed, the first four `/plan` requests of each real calls through the local API at catalog 4, the rest answered from V6.5's recordings), read twice: **reading 1** on P324a's build, **reading 2** after P325's three changes (below), the prompt being the server's. Each stored plan is then checked as the page checks it (`zz_te50.rs`: `anchors_mended`, `admit`, `validate_clip`, `quotes_as_edited`, `wipes_kept`, `moments_kept`). The ledger: 1,894,350 before, 1,948,670 after reading 1, 2,003,397 after reading 2: **24 real calls, 109,047 micro-USD ($0.11)**, under B5-Q3's stop (2,294,350). No call was replaced: nothing is owed.

| | Reading 1 | Reading 2 |
|---|---|---|
| Items asked / kept (12 plans) | 132 / 103 | 135 / 102 |
| Cards asked / kept | 17 / 10 | 17 / 11 |
| **Shorts keeping a card (line: 8 of 12)** | **6** (7 asked for one) | **7** (9 asked for one) |
| Largest drop reason, of the cards asked (line: 30%) | `number_unresolved` 4 of 17 (24%) | `number_unresolved` and `zone_taken` 2 of 17 each (12%) |
| Anchored off the transcript (line: none) | 0 | 0 |
| Words of the cards' labels that are said in the short | 52 of 60 | 43 of 49 |
| `shape_frame` asked / kept | **0** / 0 | **7** / 6 (one refused where a punch-in holds the picture) |
| `transition` asked / kept | **0** / 0 | 2 / 2 |
| `end_card` asked / kept | 0 / 0 | 1 / 1 |
| `kinetic_moment` asked / kept | 11 / 5 with the mend as widened (the page, with the first mend: 3 of the 10 shorts it opened) | 6 / 2 |
| A moment's anchors end one word before their sentence does | 6 of 11 | 3 of 6 (3 end where their sentence does) |
| Shorts keeping a card, a shape frame, a text moment or a wipe | 9 | **11** |

**What reading 1 showed, and the three changes.** (1) No plan of 12 asked for a shape frame or a transition: prompt 4 said "for a personal aside" and "only at a real change of topic", which a 30 to 90 s short of one topic never meets. The two sentences now say where the kinds belong (a line of 2 to 6 seconds said straight to the viewer; where the speaker turns to a new point, at most twice, never in the first 3 seconds or within 2 seconds of a card). (2) 6 of 11 moments ended one word before their sentence ("will run out of the will and" without "resources.", shown so in a finished short): the sentence "Its anchors run from that line's first word to its last" was read as naming the last word. It now says the end as every range's is said, and `anchors_mended` (B5-Q4) also extends a moment whose anchors end one word before their sentence's end. (3) The moments that are still dropped in reading 2 are dropped by the rules they were given: two within the short's last 2.5 s (`zone_taken`), one said in under a second and one of 12 words (`anchor_rule`).

**The pass line.** The second and third lines pass in both readings. **The first does not: 6 and 7 of 12 shorts keep a card, against 8** (10 of 12 at P304, when the cards were the only new kinds). In reading 2 three plans ask for no card (conversation without a list, a number or a comparison), and two lose their only card to a rule (a `Versus` whose zone is taken, a `DefinitionCard` too near another visual). With the release's other kinds counted, 11 of 12 shorts keep a card, a shape frame, a text moment or a wipe. No sentence was added to press for cards (a card where the speaker gives no list, number or comparison is a worse short): **named for the founder in the batch report**.

**The finished shorts (reading 2, eight exported as made).** `mov` 0 (a `Versus`, a `DefinitionCard`, the moment "America didn't lose the war"), 1 (a `ListBuilder` on a wide shot shown whole), 2 (a `NumberMoment`, a `Versus`); `us-f1` 0 (86 s: a `ListBuilder`, a `NumberReveal`, a `DefinitionCard`, a `NumberMoment`), 1 (a circle shape frame of 1.3 s), 2 (the moment "old and new things together into a new way"); `us-v` 0 (a rounded shape frame of 6 s), 1 (a `NumberMoment`, a diagonal wipe, a rounded shape frame). Their read is in Entry 281.

---

## TE-45 — The frame budget at the heaviest preset

- **Prompt:** P311.
- **Question:** Does the heaviest caption preset still draw every frame in time?
- **Method:** `frame_at` and draw time per frame on D1, on the heaviest short, with the flag off and on.
- **Pass line:** G-4 and G-5.
- **Result:** **G-4, G-5 and G-6 pass after one measured change (P311, D1, 2026-12-08).** First reading: G-5 passed; G-4 failed, the heaviest short exporting at 0.745 of the flag-off speed (line 0.90). All of the loss was the `Type` preset: each glyph of a `Cascade` word coming in was drawn in two layers with no clip, and a layer with no clip is the whole canvas to the renderer. The change: those layers are clipped to the word's box and what a glyph draws around it (`kinetic.rs`, `layer_clip`); the picture is the same. Second reading: **0.980**. The plan's own two changes (`Cascade` per word; no `Frost` under a `Cascade` chunk) were not needed and are not made.

### TE-45's readings (P311, D1, 2026-12-08)

**The short.** The reference clip (`speech_60s_portrait.mp4`; a program of 59,234 ms, 1,778 frames), opened in the browser by a kit driver, the fake API. **Off:** this code with the look off (`dist-vision`), the fake's catalog-2 plan, Clean. **On:** the look build (`dist-look`), the fake's catalog-4 plan (four cards and the big emoji), the cards on glass, the style `Type`. What the on arm's frames hold, read from the display lists at 30 a second: a `Frost` in 557, a big emoji in 120, at most 31 glyph runs and 75 commands in one frame (off: 10 and 17). The progress bar is not built yet (P312); P325 reads G-4 again with it. Each run: one play of the whole program (the player's own counts), then one export with the render cache emptied (the click to the file, and the stages' times). Three runs an arm, alternated (off, on, on, off, off, on).

**G-4, the export (ms, click to file).**

| Reading | Flag off | Flag on | On, as a share of off's speed | Line 0.90 |
|---|---|---|---|---|
| First (as P310 left it) | 26,763, 26,628, 26,104 (median **26,628**) | 36,481, 35,755, and 35,518 in the driver's check run (median **35,755**) | **0.745** | **fail** |
| Second (the layers clipped) | 26,992, 25,776, 28,037 (median **26,992**) | 27,555, 28,840, 26,621 (median **27,555**) | **0.980** | **pass** |

In the first reading one on-arm run's export was made (62.85 MB) but the driver's read of the stages was refused (the page was on a job of its own); the driver now asks again, and the check run stands in for it. The stages, first reading: encode 20.7 to 21.2 s off against 29.1 to 29.6 s on (the loop waiting for the encoder while the graphics chip is busy); draw 2.8 s against 3.1 to 3.6 s. Second reading: encode 20.4 to 21.5 s against 20.7 to 22.0 s; draw (`frame_at` and the draw's submission) 2.7 to 2.8 s against 3.0 to 3.1 s, which is 1.5 to 1.6 ms a frame off and 1.7 ms on.

**Where the first reading's 9 s went** (one export each of the look build, no play, in this order, the machine warming as it went):

| The same short with | Export (ms) |
|---|---|
| Clean, solid cards, the big emoji | 26,481 |
| `Type`, solid cards | 37,149 |
| Clean, cards on glass | 29,314 |
| Clean, every card and emoji switched off | 26,029 |
| `Type`, cards on glass | 36,315 |
| Punch, Solo, Comic, Editorial, Neon (solid cards) | 29,450, 29,504, 29,403, 29,057, 29,711 |
| Control after those: Clean, Punch, Clean, Solo | 28,978, 29,833, 29,287, 30,607 |

The cards and the big emoji cost nothing that can be read; glass about 1.5 s on this short (18.6 s of it under a `Frost`), with a decode outlier in that run; the five other presets read as Clean does once the machine is as warm (the control). `Type` alone cost 10 s.

**The cause and the change.** `draw_entering` wraps each glyph that is fading in in a layer at its opacity, and its shadow in a second layer inside it; both had `clip: None`, which `vello_backend.rs` draws as a layer over the whole canvas. A word coming in has up to seven glyphs fading at once: up to fourteen whole-canvas layers in a frame. The layers now carry the word's box grown by the outline, the glow, the shadow, the `Rise` and a quarter of the size (`layer_clip`; 352 × 204 lp in the snapshot, 3.5% of the canvas). **The picture:** `golden_frames.rs` draws `Type` frames with a glyph coming in both ways and they differ by at most 1 of 255 in any channel (a whole-canvas layer rounds what is under it; the differing pixels are outside the clip); the golden `preset_type.png` is unchanged (ssim 1.0000).

**G-5, the preview (one play of the whole program; 1,777 frames expected).**

| Reading | Flag off: frames drawn / late / largest drift | Flag on |
|---|---|---|
| First | 1,796 / 3 / 20 ms; 1,794 / 2 / 18 ms; 1,796 / 3 / 25 ms | 1,796 / 3 / 20 ms; 1,796 / 3 / 24 ms; 1,795 / 3 / 30 ms |
| Second | 1,807 / 5 / 32 ms; 1,794 / 2 / 26 ms; 1,794 / 2 / 21 ms | 1,794 / 2 / 23 ms; 1,796 / 3 / 28 ms; 1,794 / 2 / 20 ms |

Never downscaled. **Pass** in both readings: the look on is late no more often than the look off.

**G-6, the render module on the product (the big set wired by P310).**

| Build | Render module (bytes) | gzip | brotli | First load, seven fresh contexts (ms) | Median |
|---|---|---|---|---|---|
| V6.5.1 (the base) | 7,895,035 | 4,184,510 | 3,561,947 | 450.2, 301.9, 277.1, 398.7, 285.8, 276.9, 317.2 | **301.9** |
| V6.5.1 again, last | | | | 409.5, 273.7, 299.5, 381.6, 318.0, 306.9, 280.7 | **306.9** |
| The look build (after the change) | 9,845,308 | 5,866,275 | 5,201,556 | 433.1, 411.4, 268.8, 384.3, 292.4, 479.9, 308.7 | **384.3** |
| The look build again | | | | 415.3, 278.0, 300.4, 294.1, 304.9, 430.2, 309.2 | **304.9** |
| The flag-off build (built before the change) | 9,844,945 | 5,866,119 | 5,200,648 | 482.8, 291.2, 296.0, 310.4, 287.5, 284.4, 313.0 | **296.0** |

The line is V6.5.1's first load + 300 ms: **pass** (+82 ms at most in this session). The download: +1.64 MB compressed over V6.5.1 (brotli 3.56 to 5.20 MB), of which 1.52 MB is the 48 big pictures (TE-43).

## TE-46 — The product, three arms

- **Prompt:** P325.
- **Question:** Is the whole product as fast with this release as without it (the founder's requirement 5)?
- **Method:** Plan §7's six lines, measured in three arms: V6.5.1's build, this build with the flag off, this build with the flag on.
- **Pass line:** All six lines.
- **Result:** **all six pass** (P325, D1, 2026-12-09); the readings follow.

### TE-46's readings (P325, D1, 2026-12-09)

**The arms.** `base`: V6.5.1's own build (`$KIT/base-v651/dist-vision`). `off`: this code, `dist-vision`. `on`: this code, `dist-look` (since P324a a short made from a long video starts with the Enhance settings and the look, so the on arm's shorts have Motion and the reveal). One run first that is not read, then three rounds over three sources, the arms' order turned each round (`$KIT/harness/te46-batch.sh`, 28 runs, the network replayed at the recorded latencies; a catalog-4 `/plan` body is answered by order). The last round's last source ends with five opens and three exports in each arm; one more pair (base, then on) was run for G-2 and G-3, whose first readings were near their lines.

**G-1, Start to the first short and to all shorts (s, three runs, the median in bold).**

| Source | Base | Off | On | Off against base | On against base |
|---|---|---|---|---|---|
| `us-f1NNmiz547U`, first | 50.64, 49.76, 51.65 (**50.64**) | 53.49, 49.75, 49.73 (**49.75**) | 49.62, 50.44, 49.87 (**49.87**) | −1.8% | −1.5% |
| the same, all 9 | 92.12, 91.70, 93.54 (**92.12**) | 95.33, 91.34, 91.38 (**91.38**) | 90.99, 92.13, 92.31 (**92.13**) | −0.8% | 0.0% |
| `hk-QcuoOgv2LI0`, first | 43.91, 44.15, 43.88 (**43.91**) | 43.11, 43.56, 44.05 (**43.56**) | 43.72, 43.83, 44.93 (**43.83**) | −0.8% | −0.2% |
| the same, all 7 | 75.83, 76.15, 75.57 (**75.83**) | 74.74, 75.32, 75.69 (**75.32**) | 75.70, 75.44, 76.81 (**75.70**) | −0.7% | −0.2% |
| `us-v-U35n9L3h4`, first | 43.83, 43.15, 43.31 (**43.31**) | 42.72, 43.86, 43.85 (**43.85**) | 42.89, 43.83, 43.45 (**43.45**) | +1.2% | +0.3% |
| the same, all 9 | 80.07, 79.32, 79.66 (**79.66**) | 78.71, 80.18, 80.35 (**80.18**) | 78.83, 80.27, 79.79 (**79.79**) | +0.7% | +0.2% |

**Pass:** every median within 5% of the base's (the largest +1.2%).

**G-2, opening a short (ms, five opens a run).** First runs: base 486, 919, 308, 387, 458 (median 458); off 499, 911, 352, 291, 533 (499); on 642, 906, 398, 321, 932 (642). The second pair: base 482, 947, 401, 334, 890 (482); on 610, 940, 339, 411, 931 (610). Ten opens each: base **470**, on **626**: **+0.16 s. Pass** (at most +0.2 s); off is +0.04 s on its five. The first short's open is the one that costs more with the look on (610 and 642 against 482 and 486): its scene has more to lay out.

**G-3, the export of a short that uses nothing new (ms, three exports a run, 1,451 frames).** First runs: base 21,524, 22,961, 21,774 (median 21,774); off 22,810, 23,303, 24,157 (23,303); on 22,918, 23,870, 22,577 (22,918). The second pair, the machine 10% slower for both: base 24,251, 25,084, 23,979 (24,251); on 25,023, 24,537, 24,222 (24,537). Six exports each: base **23,470**, on **24,046**: +2.5%, the base's own six spanning 21,524 to 25,084 (15%). **Pass** (within the base's run-to-run noise). The stages of the first runs: drawing 1.59 to 1.97 ms a frame on the base, 1.77 to 1.92 on, 1.80 to 2.01 off; the encoder 16.9 to 17.9 s, 17.7 to 18.9 s, 18.0 to 18.8 s.

**G-4, the export of the heaviest short (TE-47's driver, `k2-speed.sh p325 2`: the reference clip, the fake's plans, one smoke run then two rounds alternated; F-10: a third round only where two disagree on the verdict).** Off (`dist-vision`, the catalog-2 plan, Clean, 1,778 frames): 28,001 and 27,071 ms. On (`dist-look`, the catalog-4 plan without its step tracker, glass, 1,853 frames with the end card's hold; frost on 873 frames, a big emoji on 120, the moment on 64, the shape frame and the wipe of items 23 and 24): 30,767 and 30,785 ms. **Per program frame: 0.948 and 0.916 of off's speed (0.932 on the medians). Pass** (0.90; the founder's B5-Q5 accepts 0.85). By time alone 0.895. Drawing 2,826 to 3,037 ms off, 3,696 to 3,729 ms on; the encoder 21.2 to 21.3 s off, 23.1 s on.

**G-5, the preview of that short (one play a run).** Off: 1,796 frames drawn, 3 and 3 late, the largest drift 18.9 to 24.0 ms. On: 1,871 to 1,872 drawn, 4 and 3 late, the largest drift 24.3 to 28.3 ms; neither downscaled. **Pass** (no more late frames than off beyond noise).

**G-6, the render module and its first load (`g6.sh`, seven loads).** Base: 7,895,035 bytes (gzip 4,184,510, brotli 3,561,947), first load median 296.6 ms. This code, one module for both builds: 10,036,611 bytes (gzip 5,946,570, brotli 5,266,726); first load median 319.4 ms off, 298.9 ms on. **Pass** (at most +0.3 s: +0.02 s).

## TE-47 — Is Silk as fast as the lines need? (added 2026-12-08, plan D-707)

- **Prompt:** P311i.
- **Question:** Does the Silk style, with its stack, its trail, its shadow and its glow, keep the export and the preview inside plan §7's lines?
- **Method:** `$KIT/harness/te45-variants.sh` with the style Silk on the heaviest short on D1: one smoke run, then Silk and Clean alternated, three runs each. Export time, dropped frames in the preview, and the picker's thumbnail time with eleven cards.
- **Pass line:** G-4 (the export at least 0.90 of the flag-off speed) and G-5 (the preview drops no more frames than flag off). The thumbnail time is recorded.
- **If it fails:** two measured changes (the trail's count, then the shadow or the glow); then Silk without its trail; then its card not offered.
- **Result:** **G-4 and G-5 pass at the first reading; no change was made for speed and no fallback was taken (P311i, D1, 2026-12-08).** Silk exports the heaviest short at **1.160** of the flag-off speed (line 0.90), and one play of it draws 2 to 3 frames late against 2 to 5 with the flag off. The picker draws its eleven pictures in 146 to 177 ms. The readings are below; they are of P311hb's code (the stack fitted as a word's box is measured), which is the code committed.

### TE-47's readings (P311i, D1, 2026-12-08)

**The short and the arms.** TE-45's short (the reference clip, a program of 59,234 ms, 1,778 frames; the fake API), driven by `$KIT/harness/te47.sh` (TE-45's driver with the style named by the caller) and `te47-batch.sh`: three arms, three runs each, alternated with the order turned each round (off, Silk, Clean; Silk, Clean, off; Clean, off, Silk). **Off:** this code with the look off (`dist-vision`), the fake's catalog-2 plan, Clean: G-4's and G-5's reference. **Clean:** the look build (`dist-look`), the catalog-4 plan (four cards on glass through the dev hook, the big emoji), Clean. **Silk:** the same with the style Silk. Each run: the picker's pictures, one play of the whole program, one export.

**G-4, the export (ms, click to file).**

| Arm | Three runs | Median | As a share of off's speed | Line 0.90 |
|---|---|---|---|---|
| Off | 26,074, 27,524, 27,014 | **27,014** | | |
| Clean, look on | 27,869, 28,676, 26,952 | **27,869** | **0.969** | **pass** |
| Silk, look on | 23,143, 23,322, 23,296 | **23,296** | **1.160** | **pass** |

The stages: drawing 2,745 to 2,862 ms off, 2,956 to 3,178 ms Clean with the look, **2,355 to 2,417 ms Silk** (1.32 to 1.36 ms a frame); the encoder 20.5 to 20.9 s off, 21.0 to 22.0 s Clean with the look, 18.3 to 18.4 s Silk. Silk's frame holds at most 26 glyph runs and 35 commands (Clean with the look 14 and 31; off 10 and 17), and its captions open no layer. Why Silk is faster than Clean was not measured further; the likely reason is that its thin lines, with no pill behind them, are less to fill and less for the encoder to carry. The files: 62.84 MB off, 62.68 MB Clean with the look, 62.76 MB Silk.

**G-5, the preview (one play of the program, about 1,795 frames drawn).**

| Arm | Frames drawn late, three plays | Largest drift (ms) | Downscaled |
|---|---|---|---|
| Off | 5, 3, 2 | 25.6, 19.7, 27.7 | never |
| Clean, look on | 2, 4, 3 | 18.0, 30.3, 19.2 | never |
| Silk, look on | 3, 2, 3 | 24.9, 31.3, 17.3 | never |

Silk's plays draw no more frames late than the flag-off plays (median 3 against 3; most 3 against 5): **pass**.

**The picker's pictures** (the time to draw every card's picture once, the page paused): four cards with the look off 111, 104, 96 ms; eleven cards with the look on 149, 147, 158 ms in the Clean arm and 147, 146, 177 ms in the Silk arm. Recorded; no line is set for it. In `look-captions.spec.ts` a switch to Silk redraws the preview in 31 to 38 ms over three runs of the spec (the edit budget is 150 ms).

**The first set, on P311h's code (not the code committed; kept for the record).** One smoke run of Silk (no play: export 24,962 ms), then the same nine runs: off 27,248, 26,105, 27,256 (median 27,248); Clean with the look 27,106, 27,618, 27,029 (27,106; 1.005); Silk 23,792, 23,107, 23,221 (23,221; **1.173**); frames late 5, 3, 3 off, 3, 3, 3 Clean, 3, 2, 4 Silk. Then the Silk page's first export showed the big emoji over the speaker's face; P311hb fixed the stack's fit (V6 CL Entry 257), both keyed builds were made again, and the set above was run on them with no new smoke run. The two sets agree: the fix makes a full page 5 to 7 percent smaller and changes no speed.

**The render module** (release, D1, the keyed look build of P311hb's code): 9,927,129 bytes (gzip 5,881,493, brotli 5,238,507), against P311e's 9,902,103 (gzip 5,872,526, brotli 5,230,981) before the stack and the slide: 25,026 bytes more, 7,526 compressed.

## TE-48 — Which blur for a landing word of the text moment? (added 2026-12-08, plan D-709)

- **Prompt:** P321b.
- **Question:** Can a landing word have a real soft blur without a new renderer pass and without losing speed?
- **Method:** One moment's words drawn three ways in `zz_` files (no blur; the alpha trail; `Frost` over the word's box for its entrance frames) in the heaviest short, export speed alternated. Nothing of it ships.
- **Pass line:** `Frost` only if G-4 holds and the dimmed picture under it shows no box edge; otherwise the trail.
- **Result:** **the trail (P321b, D1, 2026-12-09).** All three ways hold G-4 and cost the same within the noise; `Frost` shows a box edge (a blurred rectangle on the dimmed picture before the word is seen, and its sides while the word lands), so the rule picks the trail. The readings are below.

### TE-48's readings (P321b, D1, 2026-12-09)

**The arms.** TE-47's short and driver (`$KIT/harness/te48.sh`, `te48-batch.sh`; `zz-te47.spec.ts`, export only), Clean. **Off:** this code (`beac068`'s, which P321a's documents did not change) with the look off (`dist-vision`, rebuilt for this run), a program of 59,234 ms, 1,778 frames. **The three moment arms:** the look build with the cards on glass, a program of 61,734 ms, 1,853 frames (the end card's hold), and a scratch arm in the scene (`zz_moment.rs`, never committed; three builds `dist-zz0` to `dist-zz2`, deleted after) drawing one moment over 20.0 s to 23.6 s: the scrim at 0.72, eight words of Montserrat 900 landing 400 ms apart on five lines, each landing over 140 ms from 1.30 and 48 lp below. **No blur**; **the trail** (three runs behind the landing word at 0.30, 0.18, 0.08); **Frost** over the landing word's box, its opacity falling as the word lands. One smoke run, then three rounds, the order turned each round.

| Arm | Export, three runs (ms) | Median | Share of off's speed | Per frame (the end card's 75 frames counted) | Line 0.90 |
|---|---|---|---|---|---|
| Off | 36,685, 36,399, 30,278 | **36,399** | | 20.47 ms | |
| No blur | 39,458, 39,522, 93,941 | **39,522** | **0.921** | 0.960 | pass |
| The trail | 38,743, 39,511, 41,115 | **39,511** | **0.921** | 0.960 | pass |
| `Frost` | 38,200, 39,893, 40,077 | **39,893** | **0.912** | 0.951 | pass |

The drawing stage: off 2,431 to 6,744 ms; no blur 6,458 to 8,526; the trail 5,641 to 6,770; `Frost` 5,875 to 6,054 (the encoder takes the rest). One run of no blur took 93,941 ms (its draw 8,526 ms, the rest in the encoder): an outlier of the machine, left out by the median. This session's machine ran slower than TE-47's (off 36,399 against 27,014): the shares, not the times, are the reading. **The box edge** (frames 21.20 s to 21.30 s, the fourth word landing, cropped at full size): `Frost` draws a blurred rectangle on the dimmed picture before the word is visible, and its sides stay visible while the word lands; the trail reads as motion, with no edge. **Decision: the trail** (`MOMENT_TRAIL` 3, alphas 0.30, 0.18, 0.08). G-4 is measured again on the built moment in P321f.

## TE-49 — Do real plans ask for a text moment well? (added 2026-12-08, plan D-709)

- **Prompt:** P321f.
- **Question:** When the model is told of the text moment, how often does it ask for one, and for which words?
- **Method:** At most 12 real `/plan` calls through the local API on the sources P311 used (about $0.05; the ledger before and after; at the cap or without credit the fake, each replaced call listed as "real call owed"): how many plans ask for a moment, whether its words are a whole sentence of 4 to 9 words, where it falls.
- **Pass line:** none. The table is a fact for CP 3.
- **Result:** **a fact for CP 3 (P321f, D1, 2026-12-09): the model asks for a moment in most shorts, and the rules keep few.** Round 1 (P321e's paragraph, 12 real calls): 11 of 12 plans ask for one, 1 is kept and shown. Round 2 (the paragraph changed once, 6 real calls): 4 of 6 ask, 1 is kept and shown. 18 real calls, 79,747 micro-USD (the ledger 1,814,603 before, 1,867,325 after round 1, 1,894,350 after round 2); no real call owed. The readings are below.

### TE-49's readings (P321f, D1, 2026-12-09)

**Method.** The kit's `look-cp.sh` (P304's driver) on the three long videos CP 2 used (`mov-RFxIm7fcB7c`, `us-f1NNmiz547U`, `us-v-U35n9L3h4`): the look build (`dist-look`), transcription and `/shorts` replayed, the first plans of each video real `/plan` calls through the local API built at this commit (catalog 4), no export. Each real plan is checked as the page checks it (a kit test: `validate_clip` at catalog 4, `quotes_as_edited`, `moments_kept`), and the page's own list of kept items is read (the moment's rule in program time included, D-711 as run). "Whole": the anchors are exactly one sentence of the transcript (split after `.`, `!` or `?`). "Where": the first word's time from the short's first word, and its share of the short.

**Round 1 (P321e's paragraph; 4 plans a video).**

| Short | Asked | Words | Whole | Where | Kept | Why dropped |
|---|---|---|---|---|---|---|
| mov 0 (43.7 s) | "America didn't lose the" | 4 | no | 37.2 s (0.86) | no | `ParamsMismatch` (the key, "war.", is the word after the anchors) |
| mov 1 (30.5 s) | "There's no such thing as winning" | 6 | no | 6.9 s (0.23) | no | `AnchorRule` |
| mov 2 (40.9 s) | "Guess which one was running through will and resources?" | 9 | yes | 37.5 s (0.95) | no | `ZoneTaken` (the end's room) |
| mov 3 (29.1 s) | "I have no doubt." | 4 | no (a clause) | 24.9 s (0.87) | no | `ZoneTaken` |
| us-f1 0 (89.3 s) | none | | | | | |
| us-f1 1 (38.4 s) | "Until we've metabolized alcohol and put it out of our" | 10 | no | 32.4 s (0.84) | no | `AnchorRule` (10 words) |
| us-f1 2 (62.4 s) | "old and new things together into a new way." | 9 | no (a clause) | 27.2 s (0.44) | **yes**, and on the page | |
| us-f1 3 (66.8 s) | "leave the brain in a state of more pristine" | 9 | no | 61.3 s (0.92) | no | `ZoneTaken` |
| us-v 0 (50.5 s) | "It's the game, right?" | 4 | yes | 25.3 s (0.51) | no | `AnchorRule` |
| us-v 1 (68.0 s) | "effort and be rewarded for that time and" | 8 | no | 65.3 s (0.96) | no | `ZoneTaken` |
| us-v 2 (43.0 s) | "You could be there." | 4 | yes | 28.7 s (0.68) | no | `AnchorRule` |
| us-v 3 (38.0 s) | "That would require a level of nuance" | 7 | no | 32.0 s (0.84) | no | `ZoneTaken` |

**The one change (D-716).** Prompt 4's paragraph now says the rules the validator holds a moment to: one whole sentence, or one clause of it, of 4 to 9 words that takes at least a second to say; the anchors from its first word to its last; `key` and `also` inside them; never the hook, never in the first 3 seconds or the last 4, never within 2 seconds of a card. The two `@v4` system-prompt snapshots change by that line.

**Round 2 (the new paragraph; 2 plans a video).**

| Short | Asked | Words | Whole | Where | Kept | Why dropped |
|---|---|---|---|---|---|---|
| mov 0 | "America didn't lose the" | 4 | no | 37.2 s (0.86) | no | `ParamsMismatch` (`also` is the word after the anchors) |
| mov 1 | none | | | | | |
| us-f1 0 | "it cleans our" | 3 | no | 49.3 s (0.55) | no | `AnchorRule` (3 words; `also` the word after) |
| us-f1 1 | "if you don't want to miss" | 6 | no | 26.6 s (0.69) | **yes**, and on the page | |
| us-v 0 | none | | | | | |
| us-v 1 | "want to put in time and effort and be" | 9 | no | 63.9 s (0.94) | no | `ParamsMismatch` (the key, "rewarded", is the word after the anchors) |

**What the two rounds show.** 15 moments asked in 18 plans; 2 kept, and the page shows both (the program-time rule refused none of the moments the recording's rule kept). 3 of the 15 are whole sentences. Round 1's largest loss is the end (5 of 11 placed at 0.84 to 0.96 of the short, inside the end card's room); round 2 has no such drop. In 4 of the 15 the key or `also` is the word right after the anchors: the model reads the anchors' end as the line's last word, where the plan's anchors end one word after it, so the line loses its last word. The paragraph keeps the change (it removed the end's drops); the anchors' end is a fact for CP 3, not changed here (the 18 calls are spent).

### K2's speed lines (P321f, D1, 2026-12-09): G-4 and G-5 with a moment

**The short and the arms.** TE-47's driver (`$KIT/harness/te47.sh`, which counts the moment's frames) on the reference clip, the fake API, one smoke run then three rounds alternated (off, on; on, off; off, on). **Off:** this code with the look off (`dist-vision`), the fake's catalog-2 plan, Clean: a program of 59,234 ms, 1,778 frames. **On:** the look build (`dist-look`), the fake's catalog-4 plan without its step tracker (so its moment is kept: with the step tracker, the moment's rule in program time leaves it out), the cards on glass, Clean: a program of 61,734 ms, 1,853 frames (the end card's hold, B4), the moment drawn in 64 frames, a frost in 873, the big emoji in 120. Each run: the picker's pictures, one play, one export. The first smoke run read 0 moment frames (the plan with its step tracker); the batch was stopped and run again as above.

**G-4, the export (ms, click to file).**

| Arm | Three runs | Median | Per program frame | Speed as a share of off's | Line 0.90 |
|---|---|---|---|---|---|
| Off | 26,228, 27,052, 25,986 | **26,228** | 14.75 ms | | |
| On, with the moment | 29,756, 29,741, 29,177 | **29,741** | 16.05 ms | **0.919** | **pass** |

The on short is 2.5 s longer (the end card's hold), so its speed is read per program frame; its time alone is 0.882 of off's. The stages: drawing 2,728 to 2,895 ms off, 3,381 to 3,513 ms on; the encoder 20.6 to 21.2 s off, 22.0 to 23.4 s on. The files: 62.84 MB off, 63.90 to 63.94 MB on. The margin (0.919 against 0.90) is named for P325, which measures the whole product.

**G-5, the preview (one play).** Off: 1,794 to 1,797 frames drawn, 2 to 4 late, the largest drift 17.5 to 28.5 ms. On: 1,869 to 1,870 frames drawn, 2 to 3 late, the largest drift 17.5 to 29.9 ms. **Pass:** no more late frames than off. The picker's pictures: 80 to 114 ms off, 160 to 172 ms on.

---

## Constants tuned at a review page (D-657)

| Review page | Constants |
|---|---|
| CP 1 (after B2) | `CARD_ALPHA`, `GLASS_ALPHA`, the card sizes of plan §8 |
| CP 2 (after B3) | `BIG_EMOJI_CAPS`, the emoji's hold, the six presets' rows and names, the default preset |
| CP 3 (after B5) | `REVEAL_MS`, `REVEAL_ZOOM`, `END_CARD_DUR`, the shapes |
| The Silk page (after K1; added 2026-12-08) | `SILK_MAX_LINES`, `SILK_STEP`, `SILK_LEADING`, `SILK_MAX_HEIGHT`, the row's size, `SILK_IN_MS`, `SILK_SLIDE_LP`, `SILK_TRAIL`, `SILK_OUT_MS`, `SILK_SHIFT_MS`, the script face, the name |
| CP 3 (after B5), for K2 | `MOMENT_DIM`, `MOMENT_FADE_MS`, `MOMENT_MIN_WORDS`, `MOMENT_MAX_WORDS`, `MOMENT_HOLD_MS`, `MOMENT_WIDTH`, `MOMENT_FROM` |

## Fixtures (derived, never recorded)

`fixtures/plans/look-a01.json` (the fake API's catalog-4 plan, P295); `fixtures/stored/v651/` (V6.5.1's stored records, P296, plan §15.3); goldens and snapshots are new files only.

## Readings beside the rows

(Each prompt adds its readings here under its own heading: "Readings beside the rows (P<nn>, D1, date)".)

## Readings beside the rows (P290, D1, 2026-12-06)

**TE-42, the base.** Build: the keyed vision build of the code of tag `v6.5.1` (`342bdae`), made from the working tree at `44f482e` after a check that every build input equals the tag's, and written outside the repository (`$KIT/base-v651/dist-vision`, kept for P311 and P325). Chrome 158 headless, one browser a run, the network replayed from V6.5's recordings, nothing else running. WASM, release.

| Line | Reading (V6.5.1's build) |
|---|---|
| G-1, `us-f1NNmiz547U` (9 shorts) | first short 63.40, 52.03, 52.94 s (median **52.94**, spread 11.37); all shorts 107.44, 95.61, 96.44 s (median **96.44**, spread 11.83) |
| G-1, `hk-QcuoOgv2LI0` (7 shorts) | first short 45.97, 44.33, 45.79 s (median **45.79**, spread 1.63); all shorts 79.27, 77.17, 78.88 s (median **78.88**, spread 2.10) |
| G-1, `us-v-U35n9L3h4` (9 shorts) | first short 45.70, 51.56, 49.66 s (median **49.66**, spread 5.86); all shorts 82.47, 89.34, 87.70 s (median **87.70**, spread 6.87) |
| G-2, opening a short | 632, 928, 389, 340, 924 ms (median **632 ms**) |
| G-3, exporting a short (1,451 frames) | 27,889, 24,501, 24,518 ms (median **24,518 ms**, spread 3,388) |
| G-6, the render module | **7,895,035 bytes** (gzip 4,184,510; brotli 3,561,947); first load 461.9, 310.3, 418.6, 372.5, 480.5, 444.1, 305.6 ms (median **418.6 ms**) |
| `frame_at`, native release | 0.001 to 0.002 ms a frame on the six labeled scenes; the heaviest (every kind, Glow) **0.0025 ms** |
| Draw, in the product | 2.491, 1.921, 1.909 ms a frame over the three exports (the scene's `frame_at` included) |

The first run of the batch was about 11 s slower than its repeats (a cold start) and the first export 3.4 s slower than the next two; the medians leave both out. The existing tools record means, not the single slowest frame. First load is the time a fresh browser context takes to fetch the module from the local preview with nothing cached and compile it.

## Readings beside the rows (P302, D1, 2026-12-07)

**The frost's golden (TE-30's method).** `fixtures/golden/frost_rounded.png` is written on D1's software adapter (Microsoft Basic Render Driver, DX12), and D1 reads it back at SSIM 1.0000. The line is 0.98, as every golden's. CI draws on lavapipe: its reading against this golden is taken from push 2's run (the test prints `ssim frost_rounded = ...`) and written here at the start of B3, with what was done if it is under the line.

**Read at the start of B3 (2026-12-07; push 2's CI run 47737104421, job `ci`, llvmpipe LLVM 22.1.2 on Vulkan).** `list_builder_glass` = **0.9997** (the `golden_frames` step prints each reading; the 35 goldens of that step read 0.9997 to 1.0000). `frost_rounded` **passed** (`test frost_rounded ... ok` in `tests/frost.rs`), so it is at or above the line of 0.98; its number is not in the log, because that test file runs without the output shown and only `golden_frames` is run with it. Nothing was under the line, so nothing was done.

**The frost's cost (D-680; P302's step 5): read in P304.** The step asks for the draw stage with and without one `Frost` at 1080 x 1920 on D1. No scene makes a list with a `Frost` before P303 (the cards' glass), and a scratch build is not the product's, so the reading is taken on the batch's one look build in P304: the same short exported with glass on and with glass off, alternated, the draw stage per frame from the product's own record. V6.5 took the blur's cost the same way (P283's step, read in P284: a Fit export gained 0.24 ms a frame in the draw stage). The line is 0.5 ms a frame; over it after two measured changes, glass ships as the solid panel (the founder's answer B2-Q4).

## Readings beside the rows (P304, D1, 2026-12-07)

**The frost's cost (D-680; P302's step 5; M3's second line).** The look build (`dist-look`, the product's own, rebuilt once in P304), the reference clip (`speech/speech_60s_portrait.mp4`, 59.2 s, 1,778 frames at 1080 x 1920, the Creator profile) with the fake's catalog-4 plan (`fixtures/plans/look-a01.json`: a list, a number, a quote and a comparison). The same clip exported with the look's glass on and off (the development hook `setGlass`), alternated, the order swapped each round, the export cache emptied before each: 9 exports an arm (two sets, 3 and 6 rounds). The draw stage is the product's own record (`exportStages`). With the glass on, 557 of the 1,778 frames hold a card and each of them starts with a `Frost` (counted from the display lists, one read a frame); the other 1,221 frames are the same lists in both arms.

| | Draw stage, 9 exports (ms) | Median | Export, click to file (median) |
|---|---|---|---|
| Glass on | 3,570 3,659 3,695 3,788 3,794 3,967 3,994 4,397 4,563 | 3,794 | 33,509 ms |
| Glass off | 3,370 3,415 3,440 3,514 3,543 3,632 3,658 3,706 4,274 | 3,543 | 33,706 ms |

**By V6.5's method (the difference of the two medians, P284), a frame with a card on glass costs 0.45 ms more in the draw stage (251 ms over 557 frames); the line is 0.5 ms.** It is at the line, not clear of it: the median of the nine pairs' own differences is 289 ms (0.52 ms a frame), their mean 319 ms (0.57 ms), and one pair alone ranges from -0.24 to +1.59 ms a frame, more than the gap being read. Over the whole export the draw stage gains 0.14 ms a frame (2.13 against 1.99 ms), and the export itself is not slower (33.5 s against 33.7 s, medians). V6.5 read the same blur chain at 0.24 ms a frame on a Fit frame (P284); a glass frame adds the frost's own draw and the border's path. No change was made to the renderer: by the plan's method the reading is not over the line, so P302's fallback (glass ships as the solid panel, B2-Q4) is not taken. The three numbers are on CP 1's page beside the blind pair, and the speed gate of P328 measures the look build as a whole. Raw: `$KIT/runs/frost-cost/a` and `b` (`result.json`).

**TE-44 (P304): prompt 4 on 12 corpus shorts, real calls.** Four of the corpus's long videos (`hk-QcuoOgv2LI0`, `mov-RFxIm7fcB7c`, `us-f1NNmiz547U`, `us-v-U35n9L3h4`) through the product itself: the look build behind the local proxy, the local API with the real provider. Transcription is the stored master transcript and `/shorts` is V6.5's recorded answer (no new transcription, the same shorts as V6.5's runs); for the first three shorts of each video the product's own `POST /plan` (catalog 4) goes to the real API, 12 calls a round. Each stored plan (the model's items, the rules' cuts merged in) is then checked as the page checks it (`validate_clip` at catalog 4 on the short's stored transcript, a scratch test deleted after), which gives the reasons; the number of cards in each short's visuals list agrees with it in all 24 shorts.

| | Round 1: the prompt as built (P297 to P301) | Round 2: with the sentence below |
|---|---|---|
| Shorts that keep a card (line: 8 of 12) | 9 | **10** |
| Cards asked for, kept | 15, 11 | 22, 15 |
| List: asked, kept | 5, 5 | 5, 3 |
| Number: asked, kept | 3, **0** | 10, **5** |
| Quote: asked, kept | 3, 2 | 1, 1 |
| Versus: asked, kept | 4, 4 | 6, 6 |
| Card drops by reason | the number not read 2, the anchor rule 2 | the number not read 4, the zone taken 1, the params 1, the anchor rule 1 |
| The largest reason, of the cards asked (line: 30%) | 13% | **18%** |
| The largest reason, of every item asked | 5% (8 of 147) | 8% (10 of 131) |
| Items pointing outside the transcript | 0 | **0** |
| Words of the cards' labels that the speaker says | 69 of 69 | 96 of 98 ("Cycles" for "cycle", "lands") |
| Ledger (micro-USD) | 1,621,138 to 1,669,993 (48,855) | 1,669,993 to 1,717,445 (47,452) |

**What round 1 showed, and the one change (P304's step 3).** The number card was asked for 3 times and kept 0 times: once the model pointed at "hundred" in "a hundred" (the general rule tells it to start on the number; the reader wants both words), once at a range ("seven and a half, eight hours"), once at the right three words but with anchors of seven words (the row allows six). One sentence was added to `number_moment`'s row in `catalog_look.rs` (catalog 4 only; catalog 2's prompt is byte for byte as it was, `catalog_snapshot` 5 of 5): "Point value at the words that say the number, and anchor the item to those same words and no others: one number with its unit, never a range ('seven or eight hours') and never two numbers." Snapshots changed with it: `catalog_look_snapshot__system_prompt@v4` and `@v4-cuts` (both made in this release). In round 2 the number card is kept 5 times of 10; the 5 drops are 4 numbers the reader cannot read from the words pointed at and 1 anchor rule. "The number not read" is also the largest reason for the older number kinds (`number_reveal`, `from_to`) in both rounds: it is how this model points at numbers, not a card's fault, and it is left as it is. The model is not the same twice (round 2 asks for more number cards and fewer quotes with the same transcripts), so the two rounds differ by more than the sentence; the pass line holds in both. One prompt change of the two allowed was used.

**Cost:** 24 real calls, 96,307 micro-USD ($0.096) in all; the ledger stands at 1,717,445 of the cap of 3,621,138 (F-9, B2-Q1). No call was replaced: "real call owed" is empty. Raw: `$KIT/runs/te44` and `te44b` (`plans/`, `shorts.json`, `opened.json`, `te44.json`).

## Readings beside the rows (P322, D1, 2026-12-09)

**The mask (D-683).** On D1's software adapter (`tests/mask.rs`): the mask's texture is drawn **once over ten frames of one path**, not for an unmasked frame between them, not for the same path made again or for a video that moved under it, and once more for each other path (3 renders over the test's 16 masked frames: a path, another, the first again). Under a circle of 232 px in a square of 464 px on the 540 x 960 canvas, every pixel further than 1.5 px inside the circle is the unmasked list's and every pixel further than 1.5 px outside it is the fill's, byte for byte, with the fill plain and with it blurred; more than 500 pixels of the ring between are neither (the edge is soft). A list without a mask is the same bytes before the pass is made, after it, and after a masked frame (V4's list, V6.5's with a plain and a blurred fill, a frosted one). The golden `fixtures/golden/mask_circle.png` is written on this adapter (Microsoft Basic Render Driver, DX12) and read back at SSIM 1.0000; CI's lavapipe reading is taken from push 5's run.

**The draw stage with a mask on D1 (the 1 ms line of D-683; kept up to 2 ms by the founder's B5-Q5): owed to P324's M9**, on the batch's look build, as the frost's was read in P304: no scene makes a masked list before P323.
