# V6.5.1's stored records

Seven records exactly as V6.5.1's own build left them in a browser's database
(IndexedDB `offcut`), for v6.6bimplementation §15.3: later code must read each
and write it back as it was. They are frozen: a release never edits them. A
later release that changes what is stored adds its own folder beside this one.

| File | Store | What it is |
|---|---|---|
| `clip-record.json` | `clips` | The record of a clip made on the clip page |
| `clip-edit.json` | `edits` | That clip's edit (`EditState`), with the recommended Enhance |
| `clip-plan.json` | `plans` | That clip's plan: a model's, catalog 2 |
| `short-record.json` | `clips` | The record of one short of a long video (its `short` member: source, assembly, part files) |
| `short-edit.json` | `edits` | That short's edit |
| `short-plan.json` | `plans` | That short's plan: the rules', catalog 2 |
| `short-row.json` | `shorts` | That short's row of the shorts list (its `ShortSpec`) |

## How they were made (V6.6b P296, 2026-12-06)

- **Build:** the keyed vision build of tag `v6.5.1` (`342bdae`), the one the
  speed base of V6.6b was measured on.
- **The clip:** `speech/speech_60s_portrait.mp4` (script a01) dropped on the
  clip page, signed in, the fake API answering `POST /plan` with
  `web/tests-e2e/fixtures/plan/speech_60s_portrait.json`.
- **The short:** `long_12min.mp4` through the long path with the fake
  transcription and the fake Director's six shorts (`helpers/shorts.ts`); the
  first short, read once every short was ready and framed. Opening the short
  left the three records of its clip unchanged.
- **Read:** each record as the store holds it, written with
  `JSON.stringify(record, null, 2)` and a last newline. Nothing was edited.

No real API was called. The records hold no media and no word of a transcript:
the only text is the fake answers' own (a hook, a caption, a title), which the
repository already holds.

## What holds them

- `crates/offcut-types/tests/stored_compat.rs`: each reads into the code's
  types (an unknown member is refused) and writes back with the same members in
  the same order and the same values; the edits' `look` is none and is never
  written; the plans are catalog 2.
- `web/tests-e2e/look-identity.spec.ts`: a build with `finished_look` and a
  build without it store these same records (but for a run's ids and times),
  and a short opened from these records draws the same on both.

The ids and the times in the files are that run's own.
