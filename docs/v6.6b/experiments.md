# V6.6b experiments

Plan §16's rows (`docs/v6.6b/v6.6bimplementation.md`), filled in by the prompts named. Readings on this machine are labelled **D1** (`BENCH_DEVICE=d1`). A reading states its build (debug or release, native or WASM in the browser), the commit it was taken at, and how many runs it is the middle of. A result is one of: **pending**, **pass**, **fail**, **recorded** (an experiment with no pass line), **not run** (with the reason). Each prompt adds its readings under "Readings beside the rows (P<nn>, D1, date)" at the end of this file; the section of the experiment gets the result and one line.

The gate's lines G-1 to G-6 are plan §7's. The constants a review page tunes (D-657) are listed at the end.

---

## TE-28 — The four fonts: licence, coverage, size

- **Prompt:** P305.
- **Question:** Can the four display fonts ship: is each one's licence usable, does each cover every character the captions draw, and are they small enough together?
- **Method:** Read each font's licence. Render the caption corpus' words, digits and punctuation in each font and look for a missing glyph. Measure the Latin subsets' sizes.
- **Pass line:** Every font is OFL or Apache-2.0; no missing glyph; at most 400 kB for the four together.
- **Result:** pending.

## TE-42 — The base, in three arms where it applies

- **Prompt:** P290.
- **Question:** How fast is the product today (V6.5.1's build), so that the speed gate has a first arm to compare the flag off and the flag on against?
- **Method:** V6.5's harness (copied to the kit) on a build of tag `v6.5.1`, the network replayed: G-1 to G-3 on three sources; the render module's size and first-load time; `frame_at` and draw time of today's heaviest frame.
- **Pass line:** None: the numbers are recorded (`$KIT/base.md`) and become the first arm of plan §7.
- **Result:** pending.

## TE-43 — The big emoji's image size

- **Prompt:** P309.
- **Question:** How large must the emoji images be so that a big emoji is sharp, without the download growing past its line?
- **Method:** The largest size a big emoji is drawn at on a 1080-wide canvas; the bundle's file sizes at 256, 320, 384 and 512 px, plain and quantised; G-6.
- **Pass line:** The smallest image size at or above the largest drawn size that keeps G-6.
- **Result:** pending.

## TE-44 — Do real plans use the cards well?

- **Prompt:** P304, again in P325.
- **Question:** When a real model is given prompt 4, does it ask for the cards where they fit, and does the validator keep them?
- **Method:** Prompt 4 on 12 corpus shorts through the local API (real calls, within F-9): the kinds asked for, kept, and dropped by reason. The founder's review page shows the frames. A call that cannot be made (the cap, or no credit) is replaced by the replay, the rules path or the fake API and listed "real call owed".
- **Pass line:** At least 8 of 12 shorts keep a card; no drop reason above 30% of what was asked for; nothing off-transcript.
- **Result:** pending.

## TE-45 — The frame budget at the heaviest preset

- **Prompt:** P311.
- **Question:** Does the heaviest caption preset still draw every frame in time?
- **Method:** `frame_at` and draw time per frame on D1, on the heaviest short, with the flag off and on.
- **Pass line:** G-4 and G-5.
- **Result:** pending.

## TE-46 — The product, three arms

- **Prompt:** P325.
- **Question:** Is the whole product as fast with this release as without it (the founder's requirement 5)?
- **Method:** Plan §7's six lines, measured in three arms: V6.5.1's build, this build with the flag off, this build with the flag on.
- **Pass line:** All six lines.
- **Result:** pending.

---

## Constants tuned at a review page (D-657)

| Review page | Constants |
|---|---|
| CP 1 (after B2) | `CARD_ALPHA`, `GLASS_ALPHA`, the card sizes of plan §8 |
| CP 2 (after B3) | `BIG_EMOJI_CAPS`, the emoji's hold, the six presets' rows and names, the default preset |
| CP 3 (after B5) | `REVEAL_MS`, `REVEAL_ZOOM`, `END_CARD_DUR`, the shapes |

## Fixtures (derived, never recorded)

`fixtures/plans/look-a01.json` (the fake API's catalog-4 plan, P295); `fixtures/stored/v651/` (V6.5.1's stored records, P296, plan §15.3); goldens and snapshots are new files only.

## Readings beside the rows

(Each prompt adds its readings here under its own heading: "Readings beside the rows (P<nn>, D1, date)".)
