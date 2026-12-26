# Offcut V6.10 — experiments.md

Three experiments and one speed line, each with its question, method, material, cost, pass line and the fallback agreed in advance (`v6.10buildplan.md` §4). **The pass lines were written before any run, on 2026-12-26.** The prompt that runs one writes the result here. **None makes a real AI call.** TE-83 went with the creator memory (`creator-memory-later.md`).

`$KIT` is `C:/Users/Mayan/v6.10-review/kit/`. "Short 1" to "short 11" are the 11 recorded test shorts, "clip 1" to "clip 3" the three test clips (`$KIT/base/`). No real video's link, ID, title or words are written here, nor the founder's colours or logo.

---

## TE-81 — Is the logo on every frame it should be on? (P543)

**Question.** Is a kit's logo drawn on every frame where the plan says it stands, and on no other, in every drawing path, in the first export and in a second one of the same page?

**Material.** On `web/dist-brand/`, with the made-up kit (a wide logo of one flat strong colour that occurs nowhere else in the sources, so that it can be found by its colour):

| # | Path | Case |
|---|---|---|
| 1 | Plain talking shot | clip 1 |
| 2 | Zooms, the blur-zoom at the start, a wipe **with no caption on screen**, a big emoji after it | a short of the eleven that has them (P543 names it) |
| 3 | Shape frame (its mask is the frame that empties the picture store) | the same, or one with a plan made for it |
| 4 | Two people, split | a short with two faces, or clip 2 with a made framing |
| 5 | A picture shown whole, with cards | clip 2 (wide) |
| 6 | A face that moves the captions | clip 2 or the closest |
| 7 | The end card and its held frame | a short with one |
| 8 | A B-roll over the speaker, full and in part | clip 1 with a test clip as B-roll |
| 9 | Captions at the top | clip 1, style Clean |
| 10 | 720p, "Faster" | clip 1 |

**Method.** For each case: export; then, in the same page, change the corner and export again. For each frame of each file, the expected state comes from the development hook `frameList(t)` (the logo is the list's last command, with its place and its opacity). The file's frame is decoded with ffmpeg, the logo's box is cut out, and the share of its pixels in the logo's colour is compared with the share the expected opacity gives.

**Pass line (all):**

1. Every frame with an expected opacity of 1 shows the logo (at least 90% of the share it has in the paused preview at the same instant).
2. Every frame with an expected opacity of 0 shows none (under 2%).
3. Frames inside a fade are between the two and move one way only.
4. The same in the second export, in the other corner.
5. A Free export of case 1 with the kit set equals one without a kit, frame by frame, up to the base's own difference between two runs.

**Reported beside it:** for each case and each of the 11 shorts, the share of frames without a logo, and why (title, card, captions, text moment).

**If it fails:** (S), after one honest look for the cause.

| Case | Frames | Wrong, first export | Wrong, second export | Share without a logo |
|---|---|---|---|---|
| 1, 2 (the wipe), 3 and 7: clip 1, with a shape frame, a circle wipe with frames that hold no caption, the end card and its held frame | 1,853 | 0 | 0 | 3.3% (the title) |
| 2: `2-alcohol-rem`: zooms, the opening's soft picture, big emoji | 1,131 | 0 | 0 | 5.4% (the title) |
| 3: `7-tar-ravan`: a shape frame, three transitions | 894 | 0 | 0 | 6.8% (the title) |
| 4: `screen_window`: a screen above, its speaker below | 584 | 0 | 0 | 10.4% (the title of a 19 s clip) |
| 5: clip 2, shown whole, with cards | 1,853 | 0 | 0 | **50.4%** (the title, and five cards above the picture's middle) |
| 5, once more: `two_faces`, shown whole, with cards | 584 | 0 | 0 | 54.1% (the title and two cards) |
| 6: `face_moving`: the captions go to the top for the face | 584 | 0 | 0 | 10.4% (the title) |
| 8: clip 1 with one B-roll over the whole frame and one shown whole | 1,853 | 0 | 0 | 3.3% |
| 9: clip 1, Clean, captions at the top, the square logo (it goes to the bottom left in both corners, D-1118) | 1,853 | 0 | 0 | 3.3% |
| 10: clip 1 at 720p, "Faster" | 1,853 | 0 | 0 | 3.3% |
| Free, clip 1: with the kit against without | 1,853 | equal | | 100% (Free exports without the brand) |

**P543, `d1`, 2026-12-26: passes.** 20 exports, 26,084 frames, none wrong. Where the list has the whole logo, the least any frame shows is 100% of the logo's own pixels in its colour (the paused preview: 90 to 100%); where it has none, the most is 0.0%. Every fade goes one way, in every file. Read by `$KIT/te81/read.py`. No short with a wipe and no caption beside it was found among the eleven; clip 1 has one, so the case is read there. Two people split were not at hand; the split read is a screen and its speaker, the same drawing path.

**The Free pair:** two exports without a kit differ in 822 of 1,853 frames, the lowest 45.4 dB; one with the kit differs from one without in 915, the lowest 45.4 dB; in the logo's corner alone, and on the captions alone, the same (at least 44.0 and 43.1 dB in every pair). The encoder's own noise, no logo and no colour.

**The share without a logo on the eleven shorts,** with the wide logo, top left: 5.3, 5.4, 9.9, 7.6, 4.1, 9.9, 6.8, 3.7, 2.8, 8.1 and 3.1%. All eleven lose the first 2.0 s to the title; four of them 2.0 to 2.5 s more to a text moment. No card and no caption moved it. **On a wide video shown whole it is about half:** the cards stand in the free band above the picture, where the logo is.

---

## TE-82 — Are words readable with hard colours? (P543)

**Question.** With colours that are hard to read, are the coloured words of all 11 caption styles readable on real pictures?

**Material.** Two frames of real shorts: a bright one and a dark one, each with a coloured word on screen in every style (P543 names them). Eight main colours: black, dark blue `#0A1F5C`, red `#FF0000`, dark red `#800000`, dark green `#006400`, purple `#4B0082`, a pale cream `#FFF8E7`, yellow `#FFFF00`. For the second colour: dark blue with yellow, and yellow with dark blue.

**Method.** 11 styles × 10 kits × 2 frames, drawn by the product. For each coloured word: its colour from the drawing list; the ring of pixels around its letters (4 to 12 px at 1080 wide, the outline, panel or glow included) from the picture; the contrast of the two (WCAG's formula) with the ring's median.

**Pass line.**

1. In the styles with an outline, a panel or a pill (Clean, Bold, Tech, Punch, Comic, Editorial, Type): at least **4.5 : 1** on both frames.
2. In the four with a glow or nothing (Glow, Solo, Neon, Silk): at least **3 : 1**, or at least what the style's own colour gets on the same frame.
3. No word is invisible to the eye in a contact sheet of all 220 pictures, looked at once.

**If it fails:** the number 5.5 of plan §7.1 becomes 6.5 once, the fixture and the pictures are made again, and CP 1 shows it (U).

**P543, `d1`, 2026-12-26: line 1 and line 2 fail on the bright frame, line 3 holds; the number was raised once, to 6.5 (U).** The bright frame is `7-tar-ravan` near 12.5 s (words over a chin and a white shirt), the dark one `3-battle-war` near 12.5 s; a style with no coloured word at that instant is read at its nearest one. "The style's own" is the same word without a kit. "At the letter" is the same reading 1.5 to 5 px from the letters, where the outline is.

| Style | Bright: at 5.5 | Bright: at 6.5 | At the letter, 6.5 | The style's own | Dark: at 6.5 | With which kit | Pass at 6.5 |
|---|---|---|---|---|---|---|---|
| Clean | 5.47 | 6.46 | 6.36 | 13.35 | 6.46 | red | yes |
| Bold | 2.52 | 3.01 | 6.22 | 6.40 | 7.11 | dark green | dark only; the outline reads |
| Mono (Tech) | 4.71 | 5.56 | 5.34 | 9.10 | 6.69 | purple | yes |
| Punch | 1.68 | 2.05 | 6.00 | 4.65 | 7.15 | dark green | dark only; the outline reads |
| Comic | 3.45 | 4.14 | 7.10 | 9.27 | 7.17 | dark green | dark only; the outline reads |
| Editorial | 1.20 | 1.41 | 2.67 | 3.20 | 7.16 | red | dark only |
| Type | 1.71 | 2.04 | 4.27 | 4.30 | 7.16 | dark green | dark only |
| Glow | 1.10 | 1.25 | 1.13 | 2.08 | 4.73 | purple | dark only |
| Neon | 1.08 | 1.19 | 1.14 | 2.02 | 3.86 | purple | dark only |
| Silk | 1.53 | 1.68 | 1.44 | 3.26 | 6.70 | dark red | dark only |
| Solo | 5.47 | 6.46 | 6.05 | 13.35 | 6.46 | red | yes |

**What it says.** Raising the number helps everywhere, and changes no line's verdict: a ring of 4 to 12 px is mostly the video beyond a thin outline, and a mid-tone skin gives under 4.5 with every colour that is not nearly yellow or white. The styles' own colours miss the same line there in Editorial, Type, Glow, Neon and Silk. **By eye** (all 220 pictures at both numbers, looked at once): no word is invisible; the hardest are a dark red or a purple in Glow, Neon and Silk over skin. CP 1 shows the two numbers and the exact colour side by side, and its answer decides the number that stays.

**The second colour.** Read on the way: only a word the plan marks as `keyword_pop`, and Silk's script word, take it. None of the eleven recorded plans of the AI has a `keyword_pop` (they mark words as `emphasis`, 3 to 11 a short, which takes the main colour). So outside Silk a person's second colour is seldom or never seen. Asked at CP 1; nothing changed.

---

## TE-84 — What does looking for the logo's place cost? (P540 in Rust, P543 in the browser)

**Question.** Reading the drawing list every 250 ms to find where the logo must step aside: how much longer does it take to set a scene?

**Material.** The 11 test shorts, the longest of the three clips, and a made scene of 180 s; the 11 style cards of one short.

**Method.** P540: `place` alone, in a release build, five runs, the middle one: it says early whether the idea is affordable. P543: the time of a `set_scene` in the browser, with a logo and with the same kit without one, five runs an arm taking turns, the middle one. **The browser's reading is the one that counts.**

**Pass line.** A short of 60 s: at most **30 ms** more. The 11 style cards together: at most **100 ms** more.

**If it fails:** the step becomes 500 ms and the reading is taken again; then the worst case is reported (U).

| Case | Length | Samples | Rust, ms | Browser: with, without, ms |
|---|---|---|---|---|
| A made short with the progress bar, one in each of the 11 styles | 22.6 to 71.2 s | 91 to 286 | 0.45 to 1.22 | not read there |
| A made short, the longest clip's length | 75.4 s | 303 | 1.04 | not read there |
| A made scene | 199.0 s | 400 | 1.46 | not read: a clip is at most 90 s on the page |
| The 11 test shorts, the shortest to the longest | 26.8 to 86.5 s | 108 to 347 | | 3.8 to 9.1 with, 2.5 to 6.5 without: 0.6 to 3.9 more |
| Clip 2, shown whole, with cards | 61.7 s | 247 | | 6.1 with, 4.1 without: 2.0 more |
| The 11 style cards of a 60 s short | one instant each | 11 | 0.008 | with the scene's own call: 53.4 with, 48.3 without (64.9 s short); 60.7 and 63.1 (86.5 s short) |

**P540, `d1`, 2026-12-26:** about a thirtieth of the line; `LOGO_STEP_MS` stays 250. The shorts here are made ones, because a release test has no plan of the test shorts; the real ones are read in the browser (P543).

**P543, `d1`, 2026-12-26: passes.** Timed inside the render worker, around the module's own `set_scene`, on `dist-brand`, a page a short, five runs an arm taking turns after one thrown away, the middle one. The most is 3.9 ms (a 64.9 s short) against the line of 30; the cards 5.1 and -2.4 ms against 100, inside the runs' own spread. `LOGO_STEP_MS` stays 250.

---

## G-16 — The speed line (P540, P543, P545, P552; whole in P561)

The lines are in plan §13. This computer (`d1`), five runs an arm taking turns, each export in a fresh page (a second export of the same edit is a file handed back, not an encode), the middle one read, the machine otherwise idle. The base is the build kept in `$KIT/base/dist-base/` (P535).

| Line | Base | With the flag off | With a kit | Holds |
|---|---|---|---|---|
| Export, the flag off, and with a kit without a logo (1%): a 25 s short | 13.8 s | 13.7 s, -1.1% | 13.3 s, -3.8% | Yes |
| The same: a 60 s clip | 29.8 s | 29.3 s, -1.7% | 29.6 s, -0.7% | Yes |
| Export with a logo (2%): the short, the clip | 13.8 s, 29.8 s | | 13.5 s, -1.9%; 30.0 s, +0.8% | Yes |
| The same on a short with long gaps between captions | 22.7 s | | without a logo 22.4 s, -1.3%; **with one 26.3 s, +16.1%** (the quickest runs: +9.9%) | **No**: 3.6 s more for a minute of video |
| A scene set, the flag off (noise), 40 readings, the pages opened both ways round | 28.3 and 31.8 ms | 28.2 and 29.6 ms | | Yes |
| A scene set with a brand font, 60 s (40 ms) | | | 13.0 ms; 3.7 with colours only: 9.3 more | Yes |
| A scene set with a logo, 60 s (30 ms) | | | 6.4 ms: 2.7 more; font and logo 8.3 more (P543: 0.6 to 3.9) | Yes |
| A colour to the new picture in the paused preview (500 ms) | | | 330 ms after the last movement at most, 16 to 27 of them the picture (P545) | Yes |
| The 11 style cards with a logo (100 ms) | | | inside the runs' spread, 5.1 and -2.4 ms (P543) | Yes |
| 14 posters drawn again: the time, and how long a new video is answered "busy" | | | 3.1 and 3.5 s; never: a clip dropped meanwhile is taken after 0.2 s (P552) | Reported |
| The page's start with a long video waiting (50 ms), 30 readings | 518 ms | 531 ms | 526 ms: 8 more | Yes |
| The render module, compressed (20 kB) | 5,998,371 B | the same file | 6,009,783 B: 11.4 kB more | Yes |

**P561, `d1`, 2026-12-26, evening.** Before each export the run waited until the processor was at 12% or less, for the other sessions on this computer; during the exports it was at 25 to 74%, mostly this run's own work. One reading in a set of five was now and then disturbed (24 to 31 s where the others were 22); the middle one is not. A first try the same evening, beside another session's tests, was thrown away. The first ten readings of the scene said 26.5 against 31.9 ms, inside their own spread of 22 to 50; the 40 above settle it.

**The line that does not hold** is the logo on a video that is mostly silence. Today's export does not draw at all on a frame with nothing over the video; a logo is over every frame, so none is left out. In that video captions stood on 5 of 40 places looked at, the logo on 40. It cannot be won back without keeping the drawn layer from one frame to the next, which is a change of the renderer that no person would see. On videos with captions a logo costs nothing measurable.

### Every row of plan §15.4 made to happen (P561)

In Chrome on `dist-brand`, with the fake API and made-up logos; the other rows were proven by the prompts the plan names.

| Row | How | What the page did |
|---|---|---|
| The disk is full | The browser's room for the page set to 1 byte, then another logo and another colour | "There is no room on this device to keep the logo."; the old logo and its file stay; the colour, a few bytes, was kept. With room again both are kept |
| The record is damaged | Written by hand in eight ways: a text, a number, no kits, a list, wrong members, a logo's name that is a path, a later version, nothing at all | The form is empty each time, no error, and a new colour is kept. Only a row that is `null` itself, which nothing writes, cannot be written over: the form says so |
| A second tab changes the kit during a batch | Six files under way, another colour set in Settings of a second tab | The batch went on; all six files have the first colour and none of the second; looked at again, the list took the new one |
| The computer sleeps while the pictures are drawn | The test browser's processes stopped for 20 s | Three of six before it, one at its edge, two after it; all six right |
| The plan runs out between the preview and the export | Free on the server, the device's token past its time | The file is Free's: 720 × 1280, watermark, no colour and no logo in it; the line beside Export appears |
| A tab left open with the old page | The old build's files replaced while a short was open in it, the brand set in a new tab | The old tab went on editing and exported as before; the next load is the new page, with the brand |
