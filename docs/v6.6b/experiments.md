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
- **Result:** recorded (P290, D1, 2026-12-06). First short ready in 45.8 to 52.9 s and all shorts in 78.9 to 96.4 s (medians of 3 runs on 3 sources); a short opens in 632 ms; a 48 s short exports in 24.5 s; the render module is 7.90 MB and loads first in 419 ms; a frame's draw is 1.9 ms. The readings are below.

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

**The frost's cost (D-680; P302's step 5): read in P304.** The step asks for the draw stage with and without one `Frost` at 1080 x 1920 on D1. No scene makes a list with a `Frost` before P303 (the cards' glass), and a scratch build is not the product's, so the reading is taken on the batch's one look build in P304: the same short exported with glass on and with glass off, alternated, the draw stage per frame from the product's own record. V6.5 took the blur's cost the same way (P283's step, read in P284: a Fit export gained 0.24 ms a frame in the draw stage). The line is 0.5 ms a frame; over it after two measured changes, glass ships as the solid panel (the founder's answer B2-Q4).
