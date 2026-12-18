# V6.7: goldens, snapshots and V6.6b tests that part T changes

The allow-list of the gate's check 6 (`scripts/v67-gate.sh`; plan D-770, DC-39).

**The rule.**
- A part-T prompt (P355 to P362) adds a row here for each V6.6b golden, look spec or test it changes, in the same commit as the change, with its reason.
- A V6.6b file is one added after `d4db530`.
- A golden, snapshot or test that already existed at `d4db530` (V6.5.1's) is never listed and never changes: the gate fails on it even if a row names it.
- A changed or deleted golden, snapshot or V6.6b test that is not listed here fails the gate.
- Part T's F8a start is the one declared change to the voice (DC-39).

**Format.** One row per file. The gate reads the first column: a repository path in backticks.

| Golden, snapshot or test | Prompt | Reason |
|---|---|---|
| `crates/offcut-scene/tests/staged_look.rs` | P356 | F2 (DC-39): a shape frame opens only on a crop that holds a face (`on_a_face`). The test's Single keys (`shots`) now carry a face's zone, as the vision pass makes a Single shot, so its cases keep their meaning; a case added: a Single crop with no face draws and counts no shape frame. No assertion removed. |
| `crates/offcut-scene/tests/stack.rs` | P360 | F6 (DC-39): `STACK_MIN_SCALE` raised in place to 0.78 (was 0.611). `a_page_too_tall_is_drawn_smaller_then_split`: its "a little too low" block is 250 lp (was 220), so the page still fits above the new least scale; the split and the single lines are as before. `a_page_s_boxes_are_inside_the_block…`: a full page of four lines is now split in two in the caption block (was one page drawn at 0.66); each page is checked as the one page was. The Silk draw test in `src/slide.rs` (inline) reads each line's new stroke of its own fill where it read none. No other assertion changed. |
| `crates/offcut-scene/tests/snapshots/presets__silk_keyword.snap` | P360 | F6 (DC-39): Silk's two lines at that instant each gain the stroke of their own fill (`SILK_BODY_STROKE`, the heavier letters); nothing else in the list changed. |
| `web/tests-e2e/look-captions.spec.ts` | P362b (P360's) | F6 (DC-39): "Silk builds its page a line a word": Silk's lines at words 36 to 43 are 1, 2, 1, 2, 1, 2, 3, 1 (were 1, 2, 3, 4, 1, 2, 3, 1). The page of words 36 to 39 had four lines, drawn at 0.66; with `STACK_MIN_SCALE` 0.78 it is split in two (P360's `stack.rs` row). Seen in the look suite's first run on `dist-look` (P362b). No other assertion of the spec changed. |
