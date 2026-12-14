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
