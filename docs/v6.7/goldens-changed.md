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
