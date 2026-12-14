# V6.6b's stored records

Four records exactly as V6.6b's own build left them in a browser's database
(IndexedDB `offcut`), for v6.7implementation §15.3 and D-771: later code must
read each and write it back as it was. They are frozen: a release never edits
them. A later release that changes what is stored adds its own folder beside
this one (as this one sits beside `v651/`).

| File | Store | What it is |
|---|---|---|
| `clip-record.json` | `clips` | The record of a clip made on the clip page |
| `clip-edit.json` | `edits` | That clip's edit (`EditState`): the recommended Enhance and a look (`reveal` on) |
| `clip-plan.json` | `plans` | That clip's plan: a model's, `plan.catalog` 4, with cuts; the record's own `catalog` is the build's `CATALOG_VERSION`, 2 |
| `short-record.json` | `clips` | The record of one short of a long video (its `short` member: source, assembly, part files) |

## How they were made (V6.7 P331b, 2026-12-14)

- **Build:** the keyed look build (`build:e2e:look`, `dist-look`) of tag `v6.6b`
  (`a4f1184`), the one the speed base of V6.7 was measured on, served on port
  4176.
- **The clip:** `speech/speech_60s_portrait.mp4` (script a01) dropped on the
  clip page, signed in, the fake API answering the catalog-4 `POST /plan` with
  `fixtures/plans/look-a01.json` (`LOOK_PLAN_ANSWER`).
- **The short:** `long_12min.mp4` through the long path with the fake
  transcription and the fake Director's six shorts (`helpers/shorts.ts`); the
  first short, read once every short was ready and framed. Opening the short
  left the three records of its clip unchanged.
- **Read:** each record as the store holds it, written with
  `JSON.stringify(record, null, 2)` and a last newline. Nothing was edited.

No real API was called. The records hold no media, no file name and no word of
a transcript: the only text is the fake answers' own (a hook, a caption, a
title), which the repository already holds. The one path, a part file's, is
made of the run's ids.

## What holds them

- `crates/offcut-types/tests/stored_compat.rs`: each reads into the code's
  types (an unknown member is refused) and writes back with the same members in
  the same order and the same values; the edit's `sound` is none and is never
  written; the plan's own `music` member (a `MusicCue`, older than V6.7) is
  `null`, and the record has no `music` member (DC-35's is written only with
  the flag `music` on).

The ids and the times in the files are that run's own.
