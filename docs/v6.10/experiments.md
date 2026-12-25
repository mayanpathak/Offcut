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
| | | | | |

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

| Style | Lowest, bright frame | Lowest, dark frame | With which kit | Pass |
|---|---|---|---|---|
| | | | | |

---

## TE-84 — What does looking for the logo's place cost? (P540 in Rust, P543 in the browser)

**Question.** Reading the drawing list every 250 ms to find where the logo must step aside: how much longer does it take to set a scene?

**Material.** The 11 test shorts, the longest of the three clips, and a made scene of 180 s; the 11 style cards of one short.

**Method.** P540: `place` alone, in a release build, five runs, the middle one: it says early whether the idea is affordable. P543: the time of a `set_scene` in the browser, with a logo and with the same kit without one, five runs an arm taking turns, the middle one. **The browser's reading is the one that counts.**

**Pass line.** A short of 60 s: at most **30 ms** more. The 11 style cards together: at most **100 ms** more.

**If it fails:** the step becomes 500 ms and the reading is taken again; then the worst case is reported (U).

| Case | Length | Samples | Rust, ms | Browser: with, without, ms |
|---|---|---|---|---|
| A made short with the progress bar, one in each of the 11 styles | 22.6 to 71.2 s | 91 to 286 | 0.45 to 1.22 | P543 |
| A made short, the longest clip's length | 75.4 s | 303 | 1.04 | P543 |
| A made scene | 199.0 s | 400 | 1.46 | P543 |
| The 11 style cards of a 60 s short | one instant each | 11 | 0.008 | P543 |

**P540, `d1`, 2026-12-26:** about a thirtieth of the line; `LOGO_STEP_MS` stays 250. The shorts here are made ones, because a release test has no plan of the test shorts; the real ones are read in the browser (P543).

---

## G-16 — The speed line (P540, P543, P545, P552; whole in P561)

The lines are in plan §13. This computer (`d1`), five runs an arm taking turns, each export in a fresh page (a second export of the same edit is a file handed back, not an encode), the middle one read, the machine otherwise idle. The base is the build kept in `$KIT/base/dist-base/` (P535).

| Line | Base | With the flag off | With a kit | Holds |
|---|---|---|---|---|
| Export, the flag off, and with a kit without a logo (1%) | | | | |
| Export with a logo (2%), also on a short with long gaps between captions | | | | |
| A scene set, the flag off (noise) | | | | |
| A scene set with a brand font, 60 s (40 ms) | | | | |
| A scene set with a logo, 60 s (30 ms) | | | | |
| A colour to the new picture in the paused preview (500 ms) | | | | |
| The 11 style cards with a logo (100 ms) | | | | |
| 14 posters drawn again: the time, and how long a new video is answered "busy" | | | | |
| The page's start with a long video waiting (50 ms) | | | | |
| The render module, compressed (20 kB) | | | | |
