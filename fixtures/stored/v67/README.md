# V6.7's stored records

Six records exactly as V6.7's own code left them in a browser's database
(IndexedDB `offcut`), for v6.8implementation §15.3: later code must read each
and write it back as it was. They are frozen: a release never edits them. A
later release that changes what is stored adds its own folder beside this one
(as this one sits beside `v66b/`).

| File | Store | What it is |
|---|---|---|
| `clip-record.json` | `clips` | The record of a clip made on the clip page, with V6.7's speech signals and bed |
| `clip-edit-untouched.json` | `edits` | That clip's edit as it was saved when the clip was ready: the recommended Enhance, the look, the sound with no track |
| `clip-edit.json` | `edits` | The same edit after the person changed two words and chose a track: a look, a sound and word edits |
| `clip-plan.json` | `plans` | That clip's plan: a model's, `plan.catalog` 4, with cuts, and beside it the music answer (`music`, DC-35); the record's own `catalog` is the build's `CATALOG_VERSION`, 2 |
| `short-record.json` | `clips` | The record of one short of a long video (its `short` member: source, assembly of two parts, part files) |
| `source-record.json` | `sources` | The record of that long video, its shorts ready |

## How they were made (V6.8 Setup, 2026-12-20)

- **Build:** the keyed link build (`build:e2e:link`, `dist-link`) of `08cade4`,
  the commit V6.8 starts from: V6.7's and the Link release's code, and the
  reload fix, which stores nothing. Served on port 4179.
- **The clip:** `speech/speech_60s_portrait.mp4` dropped on the clip page,
  signed in, the fake API answering the catalog-4 `POST /plan` with
  `fixtures/plans/look-a01.json` and a music answer of two tracks. Then words 2
  and 9 changed in the editor (to "Zorblax" and "Quintessa"), and the track set
  through the development hook `setSound`.
- **The short and its source:** `long_12min.mp4` through the long path with the
  fake transcription and the fake Director's six shorts (`helpers/shorts.ts`);
  the first short, read once every short was ready and framed. Opening the
  short left its record unchanged.
- **Read:** each record as the store holds it, written with
  `JSON.stringify(record, null, 2)` and a last newline. Nothing was edited.

No real API was called. The records hold no media, no file name and no word of
a transcript: the only text is the fake answers' own (a hook, a caption) and
the two made-up words, which the repository already holds. The one path, a
part file's, is made of the run's ids.

## What holds them

- `crates/offcut-types/tests/stored_v67.rs` (V6.8 P387): each reads into the
  code's types and writes back with the same members, in the same order, with
  the same values; none has a member of V6.8's.

The ids and the times in the files are that run's own.
