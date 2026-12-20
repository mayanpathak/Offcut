# Offcut "Link" — linkimplementation.md (the plan)

**A named release, like `design` and `cloud`: not one of V6.8 to V6.11, which keep their numbers.** Founder's decisions of 2026-12-16 and 2026-12-19. Written 2026-12-19 after reading the code at `v6.7-build` = `7a0727b` (V6.7 closed, tag `v6.7` on `534dd00`, `main` = `e5e2a58`) and the helper at `offcut-helper-yt` `build-v0.1` = `0c1616a` (version 0.1.2 public, contract v1 frozen).

Companion documents: `docs/link/linkbuildplan.md` (phases, milestones, batches, the stops agreed in advance), `docs/link/coding-promptslink.md` (Setup, P367 to P384, Close), `docs/link/experiments.md` (TE-56 to TE-58). The record is `docs/v6/v6changelog.md` (**V6 CL**), from Entry 390. `TS`, `PS`, `BP` are the specs. The helper's contract is `sh2clips/offcut-helper-yt/docs/contract-v1.md` (**HC §n**), read only.

Numbers this release owns: decisions **D-780 to D-829** (D-816 to D-829 free for what the build adds); the founder's answers **L-1 to L-10**; declared changes **DC-41 to DC-45**; experiments **TE-56 to TE-58**; prompts **P367 to P384**; milestones **M0 to M4**; batches **B1, B2**, then the **Close**.

---

## 0. Contents

1 Scope · 1A Preconditions and what is still to be read · 2 Decisions · 3 Dependencies and environment · 4 File tree · 5 Build order · 6 Contracts · 7 The link flow, step by step · 8 The captions shortcut in numbers · 9 The 1.5 hours in numbers · 10 Interface and copy · 11 The helper's 30 codes on the page · 12 Tests · 13 Safety: how nothing breaks · 14 Experiments · 15 Risks · 16 Founder questions and the checkpoint · 17 Exit checklist · 18 Copy-back · 19 Hand-over

---

## 1. Scope

### 1.1 What the user gets

On the page "Make shorts from a long video", under the place where a file is dropped today, there is a box: **"Or paste a YouTube link"**. The user pastes a link and presses Start. The video downloads **on the user's own computer**, through the Offcut Helper (a small Windows program installed once), and then goes through exactly the pipeline a dropped file goes through today. The user ends with the same list of finished shorts.

Two things differ from a dropped file, and only these two:

1. **Length.** A video from a link may be up to **1 hour 30 minutes**. A longer video is used for its first 1 hour 30 minutes, and the page says so before Start. A dropped file stays at 45 minutes.
2. **The transcript.** When YouTube already has good English captions for the video, Offcut uses them and does not transcribe the sound in the cloud. Otherwise today's cloud transcription runs, unchanged.

### 1.2 In

- The flag `link_source`, off by default, with its own test build.
- The site's security header allowing the helper's three addresses on this computer.
- The helper client, the link box, its cards (get the helper, open it, allow access, blocked by Windows, update), the download with progress and cancel.
- The video kept in the browser's private storage until the next video, so a reload continues by itself.
- The captions shortcut: the quality test, the words into Offcut's own window store, the fallback.
- The 1.5-hour limit for link sources: the page's routing, the server's two checks behind a server setting, the health answer.
- Analytics by code only; the privacy text; one browser spec; the review page.

### 1.3 Out (decided 2026-12-19; listed so nobody builds it)

- A new page ("podcast page"), cards with still frames, 30 moments, tick and rename before the download, "find a moment about …", the allowance counted in hours, a queue of links.
- A part picker. A video over the limit is used from its start.
- Dropped files over 45 minutes. 2.5-hour sources.
- Hindi and Hinglish captions (today's path handles what it handles today).
- Mac, the Microsoft Store version of the helper, any change to the helper itself.
- A switch "transcribe this one instead". The caption editor of each short is the remedy for a wrong word.
- Any change to how a short is planned, cut, framed, captioned, mixed or exported.

### 1.4 The founder's requirements for this release (L-10)

1. **Nothing that works today is compromised.** With `link_source` off the product is V6.7's. Proven in §13.
2. **Slow and safe beats fast.** A prompt too large is split, never rushed.
3. **Test only what is being written**, once: not on the computer and then again "to be sure". CI is the broad run.
4. **Nothing is built before its base** (build plan §2).
5. **A link never makes anything worse:** every failure of the helper, of YouTube or of the captions ends in a plain message, and the drop zone is always there.

---

## 1A. Preconditions and what is still to be read

**Checked on 2026-12-19:**

1. `offcut/` is on `v6.7-build` at `7a0727b`, one commit ahead of `origin/v6.7-build` (the closing Entry 389). `origin/main` is `e5e2a58`. Tag `v6.7` exists. Setup makes `link-build` from `7a0727b`.
2. The helper: 0.1.2 public under `https://pub-f3fc62bf02b24aa59053b79f34d13f56.r2.dev/helper/v1/` (list serial 4); its repo public since 2026-12-19, CI green (run 50382850920). Its release build answers only the origin `https://offcut-one.vercel.app` (HC §2). A debug build exists in the helper's kit (`C:/Users/Mayan/offcut-helper-kit/target/debug/offcut-helper.exe`) and also answers `http://localhost:<any port>`.
3. The live server transcribes with DeepInfra (Entry 388). The local `.env` holds a Groq key on the free tier (30 minutes of audio an hour).

**Read on 2026-12-19, and relied on (file, what was read):**

| Fact | Where |
|---|---|
| Every long video enters through `dropSource(file)`; Start is `startSource()`; the file is held in memory only (`pending`, then `inHand`) | `web/src/usecases/import-source.ts:110`, `:197`; `run-source-pipeline.ts:45` |
| The pipeline's stages: `extract` (sound to `pcm16.f32`) → `transcribe` → `direct` → `copy` → `prepare`; `runSourcePipeline` runs each from the store's status | `web/src/usecases/run-source-pipeline.ts:336` |
| `transcribeSourceWindows` sends only the windows the store does not hold yet, then builds the master from the stored windows | `web/src/usecases/transcribe-source.ts:138` to `:242` |
| A stored window is `{ words: { text, startMs, endMs, confidence }[], lengthMs, modelVersion }`, keyed `[sourceId, k]` | `web/src/persistence/schema.ts:203` |
| `cloudWindowWords` drops words that sit in silence and sets confidence 1; `buildMasterTranscript` merges, places and normalizes | `web/src/workers/asr.worker.ts:113`, `:124` |
| A sentence ends on `.`, `?`, `!`, or on a gap of 700 ms between two words; longer than 40 words, it is split | `crates/offcut-text/src/sentences.rs:20` |
| After a reload a source that still needs its file waits in `awaiting_file`, and `dropSameFile(file)` continues it when size and hash match | `web/src/usecases/continue-source.ts:158` |
| The long page's limit is rule 16 of `route_probe_with`, the last rule before the accept | `crates/offcut-mp4/src/route.rs:246` |
| Limits: `MAX_SOURCE_DURATION` 2,700,000 ms; `MAX_SOURCE_WINDOWS` 35; `CLOUD_WINDOW_S` 90; `CLOUD_OVERLAP_S` 10; `MAX_SOURCE_SAMPLES` 400,000; `MAX_SHORTS_PER_SOURCE` 10; `SHORTS_BODY_LIMIT` 262,144; `SHORTS_MAX_SENTENCES` 2,000 | `offcut-types/src/source.rs`, `shorts.rs`; `offcut-mp4/src/demux.rs:295`; `server/src/plan/shorts_route.rs` |
| The server compares with those constants in three places | `server/src/transcribe/route.rs:84`; `server/src/plan/shorts_route.rs:85`, `:326` |
| The month's long video is counted at `/shorts`, by the source's hash | `server/src/plan/shorts_quota.rs` |
| The transcription budget is already a server setting (`TRANSCRIBE_BUDGET_HOUR_S`, `TRANSCRIBE_BUDGET_DAY_S`; defaults 7,000 and 27,000) | `server/src/config.rs:138` |
| The CSP is one static line in `web/vercel.json`; `check-hosts.mjs` fails unless its only host is the asset host; `img-src` allows `blob:` | `web/vercel.json`; `scripts/check-hosts.mjs:157` |
| The test builds are served with the production headers; `media-sound` and `media-look` run on a development machine only | `web/playwright.config.ts` |
| Analytics events are a Rust enum with a server allow-list and a row in the settings page's list | `crates/offcut-api-types/src/analytics.rs`; `server/tests/analytics_allowlist.rs`; `web/src/copy/messages.ts:489` |
| A flag is a member of `FeatureFlags`; a build throws on an unknown name and on a broken dependency | `web/src/config/features.ts` |

**Still to be read, each by the prompt named (an "As read (P<nn>)" note goes under its decision):**

| To confirm | Prompt | If it is not as assumed |
|---|---|---|
| `mergeWindows` keeps each word once when two windows hold the same words in their overlap | P377 | D-803's plan B |
| The shape of the `setup` entry in the helper's `manifest.json` | P374 | The card reads the setup's name from a constant, checked by a test against the live list |
| `gateAllowance`'s arguments, and whether the allowance can be read before a file exists | P373 | The allowance is read after the hand-over, as today (D-796) |
| Whether Playwright's route handler sees a worker's `fetch` | P376 | The spec starts a small local server on port 38917 instead |
| Where the privacy text and the "What leaves" rows live | P369, P382 | — |
| How a remembered switch is stored (the Music switch) | P372 | Its own `localStorage` key, as D-793 names |
| How the server's state is built at boot and in tests | P380 | D-812's process-wide value is the rule; no `AppState` field |
| `SHORTS_MAX_SENTENCES` and the body size against a 90-minute transcript | P367 (estimate), P381 (real) | D-811's fallback |

---

## 2. Decisions

### 2.1 The founder's answers (L-1 to L-10)

| # | Answer | Date |
|---|---|---|
| L-1 | The first release is: paste a link, get shorts. No new page, no cards, no 30 moments. | 2026-12-19 |
| L-2 | A named release, `link`, added to the build plan; not V6.8. | 2026-12-19 |
| L-3 | A video from a link: up to 1.5 hours first ("just to check"); 2.5 hours later. | 2026-12-19 |
| L-4 | A video over the limit: the agent chooses between "its first 1.5 hours" and a refusal. **Chosen: its first 1.5 hours** (D-794). | 2026-12-19 |
| L-5 | A dropped file stays at 45 minutes. | 2026-12-19 |
| L-6 | YouTube's captions, when present and good, replace the cloud transcription; otherwise today's path. Captions 10 to 15% worse are accepted for the time saved. | 2026-12-19 |
| L-7 | The transcription provider stays DeepInfra. | 2026-12-19 |
| L-8 | Any YouTube link; no "own videos only" box; the founder accepts the risk (helper plan D-6). | 2026-12-16 |
| L-9 | The site's security header may name the helper's three ports (helper plan D-17). A link video may be kept in the browser's storage until the next video (helper plan D-18). | 2026-12-16 |
| L-10 | The five requirements of §1.4. Built as V6.7 was: batches, a night batch of 10 to 15 prompts, questions in the first ten minutes, then unattended. Tests once, never twice. | 2026-12-19 |

### 2.2 The release

- **D-780.** Branch `link-build` from `7a0727b`. Tag `link` on the merge commit, at the founder's word. Commits `Link P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>`. One push per batch. The record is V6 CL, from Entry 390.
- **D-781.** Two batches and a Close: **B1** (Setup, P367 to P376: a pasted link becomes shorts through today's path) and **B2** (P377 to P384: the captions shortcut, the 1.5 hours, the proof, the review page). The runner is `sh2clips/CLAUDE.md`, outside the repo.
- **D-782.** The flag is **`link_source`**, default off. A build with `link_source` and without `long_video`, or without `director`, throws, as `music` without `finished_look` does. Its build is `pnpm build:e2e:link` into `web/dist-link/` (the sound build's flags plus `link_source`), served on **port 4179**, to the Playwright project **`media-link`** (`link-*.spec.ts`), on a development machine only, as `media-sound` is.
- **D-783.** With the flag off **nothing of this release is fetched, computed, written or offered**. All of the page's link code is reached through **dynamic imports** behind `FEATURES.link_source`: its chunk is in every build's output, and is requested only by a build with the flag on, so the app's first load does not grow (§13.4).

### 2.3 The connection to the helper

- **D-784.** `web/src/net/helper-client.ts` is the only module that calls the helper. Its three origins are constants in `web/src/config/helper-hosts.ts`: `http://127.0.0.1:38917`, `:41873`, `:46391`. Every call sets `X-Offcut-Helper: 1`, `cache: "no-store"`, `credentials: "omit"`, `referrerPolicy: "no-referrer"` and `targetAddressSpace: "loopback"` (typed by a local extension of `RequestInit`; no `any`). The first call that fails with a `TypeError` is tried once more (the browser's permission prompt, HC §2).
  - **As read (P370):** the lint (`web/eslint.config.js`) lets only named files call `fetch`, and refuses an import between layers that it does not list; §4's table did not name it. `web/eslint.link.js` (new) holds the link's two `fetch` files and its import edges; `eslint.config.js` (at the 700-line limit) gains them on two existing lines. Both lint files are on the gate's additive list.
- **D-785.** Discovery: `GET /v1/hello` on all three at once, 2 s each; the helper is the answer with `app === "offcut-helper"` and `api === 1`. The page needs version **0.1.2 or newer** (`HELPER_MIN_VERSION`) and the features `captions` and `part`; older: the update card (`POST /v1/update`, then discovery again every 2 s for 120 s).
- **D-786.** Starting: when no port answers, the card "Open Offcut Helper" opens `offcut-helper://start` on the user's click and discovery repeats every second for 60 s (H1b: a person takes 5 to 12 s). Still nothing: the card "Get Offcut Helper".
- **D-787.** The setup file's address is read from the helper's signed list on the asset host (`helper/v1/manifest.json`, its `setup` entry), through `net/asset-fetch.ts`'s host. No version is written into Offcut's code.
- **D-788.** Permission: Chrome and Edge ask once whether the site may reach apps on this device. Where the browser can say the state (`navigator.permissions.query` with the name Chrome uses, read in P371), a refusal shows the "Allow access" card with the steps; where it cannot, the same card follows two failed calls in a row while the helper is known to run.
- **D-789.** "Blocked by Windows" cannot be detected. The "Get Offcut Helper" card carries a line "Windows blocked the setup?" that opens the blocked card: drop the file instead; a version from the Microsoft Store is coming.
- **D-790.** The link box is shown **on Windows only** (`navigator.userAgentData?.platform`, else the user-agent string). On any other system the page is today's. B1's pre-flight may change this.
  - **As answered (B1-Q1, 2026-12-19):** the box shows **everywhere**. On Windows it works. On every other system it is visible but switched off (the input and the button disabled, nothing is sent to the helper's addresses), with the line "Links work on Windows for now" under it. Where this plan or a prompt says the box is absent off Windows, this answer binds instead.

  - **As read (P374):** the box's example address is written without "https://" ("youtube.com/watch?v=…"), so that the host check stays as strict as it is. Everything is in the chunk `assets/LinkBox-*.js`, the only file with the helper's three addresses.

### 2.4 The link flow

- **D-791.** `web/src/state/link-store.ts` holds one state machine: `idle` → `finding` → `absent` | `denied` | `outdated` → `probing` → `details` → `downloading` → `storing` → `handing` → `handed`; `failed` with a code from any state; `cancel` from any state returns to `idle` and, when a job exists, `DELETE`s it. The store holds nothing after a reload.
- **D-792.** `POST /v1/probe` with the pasted text (the helper checks it, HC §5; the page checks only that it is 1 to 2,000 characters). The details card shows the title, the channel, the length and the thumbnail (through a `blob:` address). **These three are held in memory only: never stored, never in a request to Offcut's server, never in analytics, never used as a name** (D-800).
- **D-793.** Quality: 1080p or 720p, as the probe's `heights` allow; **1080p by default**; the choice is remembered (`localStorage`, key `offcut.link.height`). The card shows each size in MB and the free space.
  - **As answered (B1-Q2, 2026-12-19):** both sizes are always shown, each with its note (720p: the faster download; 1080p: the sharper shorts, a bigger download); 1080p is already selected the first time, then the remembered choice.
  - **As read (P371):** the Music switch is remembered in the database's `meta` store, through `persistence/prefs-repo.ts`, which is a closed file. So the height has its own `localStorage` key, as this decision names; the store reads and writes it, and works with its default where the browser keeps nothing.
- **D-794.** **Over the limit** (L-4): the job asks for `part: { start_ms: 0, end_ms: limit − LINK_PART_MARGIN_MS }` with `LINK_PART_MARGIN_MS = 15,000` (a part ends up to about 6 s late, HC §7, and the file must stay under the limit). The details card says: "This video is 2 h 10 min. Offcut uses its first 1 hour 30 minutes." The limit is D-809's.
- **D-795.** Before the download (helper plan A-4): signed in; the API reachable (`settledAvailability`); room: `hello.free_bytes ≥ 2.2 × bytes + neededBytes(duration)` (the helper's own rule plus Offcut's room for the sound, `import-source.ts:65`); the line "This replaces your N shorts from …" when shorts exist (D-581's promise, read from `currentShorts()`). Each failing check is the existing gate's wording.
- **D-796.** The month's allowance is read before the download when P373 finds it can be asked without a file's hash; otherwise it is read at the gate after the hand-over, as today, and the gate's own choices apply.
  - **As read (P373):** `gateAllowance` asks with the hash of the file (`POST /shorts/allowance`, `prefix_hash`), which does not exist before the download: the second branch. `dropSource` already reads the line by itself when its gate is ready. `import-link.ts` hears that answer (16 s at most) before it starts: with the month's long video used up it leaves the gate as it is, with its own choices ("Upgrade", or the shorts without AI); with any other answer, or none, it starts. One request, as today.
- **D-797.** The download: `POST /v1/jobs` (`height`, `accept: ["avc1"]`, `max_duration_ms` = the limit, `part` when over it); progress from `GET …/events` (ndjson, reopened when it breaks); the file fetched by **`web/src/workers/link.worker.ts`** and written **in place** to OPFS `link/video.mp4` through a sync access handle, in pieces of 4 MiB (H1b: never `createWritable`). A broken body resumes with `Range: bytes=<written>-`, up to 3 times. The byte count must equal the job's `bytes`. Then `POST …/received`.
  - **As read (P372):** `rpc-worker.ts` could carry the job, but its cancel is a flag that a job reads between two steps, and here a cancel must end a `fetch` that is waiting. So the worker has its own two messages (`link-protocol.ts`), the fallback P372 names. Its loop is `link-store-loop.ts`, without a browser in it. A body that ends with fewer bytes than the job's `bytes`, or brings more, is `short`.
- **D-798.** One link video at a time. `link/` holds `video.mp4`, `captions.json` and `meta.json` (`{ format: 1, hashPrefix, bytes, madeAt, captions: "kept" | "none" }`: **no link, no ID, no title**). The folder is emptied when a new link download starts, and at the link box's mount when `meta.json`'s hash is not the newest source's.
- **D-799.** The hand-over: the stored file as a `File` → `dropSource(file, "link")` (D-806). `"gated"` with reason `ready` → the page calls `startSource()` itself, since the user already pressed Start and already saw the "replaces" line. Any other gate reason shows the existing gate, unchanged. `"handed_over"` (a video of 90 s or less) navigates to the clip page, as a dropped short file does.
- **D-800.** **What never leaves and is never kept:** the link, the video's ID, its title, its channel and its thumbnail. They exist in the page's memory while the card shows, and in the helper's memory (HC §9).
- **D-801.** After a reload: when the source's status becomes `awaiting_file` and `link/meta.json`'s hash is this source's, the page supplies the stored file through the existing `dropSameFile(file)`. When the stored file is gone (the browser cleared it), the card says: "This video is no longer kept on this computer. Paste the link again."

  - **As read (P375):** the folder is emptied at the mount only when nothing can need it: not while a tab downloads (D-819's lock), not while a video waits at the gate (it is no source yet, so its hash is not the newest source's), not while a clip is being read (a short video that came from a link, D-799), and not when the sources cannot be read. A waiting source gets its file once the workers are free. `dropSameFile` compares the file's size and the same 4 MiB hash that the meta holds, so it needed nothing more.

### 2.5 The captions shortcut

- **D-802.** The captions are asked once, right after the probe, when the helper has the feature `captions` and the probe lists an English track: `GET /v1/probes/{id}/captions?language=en`. Any failure means "no captions"; it is never a failure of the job. They are kept in memory during the download and written to `link/captions.json` with the video.
- **D-803.** **Plan A: YouTube's words are written into Offcut's own window store.** After the sound is extracted and before `transcribe` runs, `usecases/captions-windows.ts` cuts the words into the same windows the cloud path uses (window `k` covers `[80 s × k, 80 s × k + 90 s)`), passes each window through the existing `cloudWindowWords` with that window's sound (the silence guard), and stores each with `sources.putWindow`. `transcribe` then finds no window missing, sends nothing, and builds the master with today's code. **Plan B** (only if P377 finds that `mergeWindows` doubles or loses identical words at a seam): one call to the existing `buildMasterTranscript` with a single window from 0 to the duration, then `sources.putMaster` and the stage set to `transcribed`.
  - **As read (P377): plan A.** The seam test puts the fake transcription's words for the 12-minute fixture (nine loops) and two invented runs (a word on every seam; one word repeated 2,353 times) through `cutWindows`, today's `mergeWindows` and `postProcess`: every word comes out once, in order, at its time. It holds by construction: a word at the middle of an overlap is wholly in both windows, and no fitted word reaches past the next word's start, so the merge's rule against doubled words never meets two real ones. No cure was needed.
- **D-804.** **The judge** (`usecases/judge-captions.ts`, pure). The track is used only when all of these hold; the first that fails is the verdict:

| Verdict | Rule (constants in `usecases/captions-config.ts`; first values, set by TE-56) |
|---|---|
| `none` | no track, or the fetch failed |
| `not_english` | the track's `language`, or the probe's `audio.language`, does not start with `en` (a language YouTube does not name, `null`, leaves it to the track's: P377) |
| `line_timed` | `word_timed` is false (a creator's track timed by line) |
| `sparse` | fewer than `CAPTION_MIN_WORDS_PER_MIN` (40) words a minute over the used length |
| `short_cover` | the words cover less than `CAPTION_MIN_COVER_PERMILLE` (850) of the used length |
| `no_punctuation` | `sentence_ends_per_100_words` below `CAPTION_MIN_SENTENCE_ENDS` (2.0) |
| `guard_dropped` | the silence guard drops more than `CAPTION_MAX_GUARD_DROP_PERMILLE` (60) of the words (D-805) |
| `used` | otherwise |

  - **As read (P367, TE-56):** helper 0.1.2 answers `word_timed: false` for most English automatic tracks (six of eight), because one piece of two words is enough. Every such track is `line_timed` here. `CAPTIONS_SHORTCUT = false` by the fallback of `linkbuildplan.md` §4; the constants measured are in `experiments.md`. Turning the shortcut on needs a helper release that keeps the word times (the helper's own project), or another decision of the founder's.

- **D-805.** Every window is computed in memory first. Only when the verdict is `used` are the windows written. Otherwise nothing is written and today's path runs.
- **D-806.** **The words** (`usecases/captions-words.ts`, pure), before the windows are cut: a word starting at or after the file's length is dropped; every time moves by `CAPTION_SHIFT_MS` (first value 0; TE-56 sets it); a word's end becomes `min(the helper's end, start + max(CAPTION_WORD_MIN_MS, letters × CAPTION_MS_PER_LETTER))` (first values 200 and 75), because the helper's end is the next word's start (HC §6) and Offcut's pause rules need real gaps; text is YouTube's, trimmed, empty words dropped. No word is corrected.
- **D-807.** The label: the windows' `modelVersion` is `youtube:auto`, so the master's `model_version` is too. No code branches on the label (read 2026-12-19: it is stored and copied only).
- **D-808a.** One line on the transcript view, under `link_source` only: "Captions from YouTube. Not transcribed in the cloud." (so the user and the review page can see which path ran).
  - **As read (P378):** with `director` on (which `link_source` needs) a started job goes from the transcript to the Director without drawing the transcript view. The line is therefore drawn by `LinkResume.tsx`, beside the page's content, for as long as the source's transcript is `youtube:auto`: at the transcript, the Director and the list. `SourceTranscript.tsx` is not changed.
- **D-808b.** **What leaves, with captions:** the same sentence texts that today's transcript sends to `/shorts` and `/plan`, in the same fields. **No sound is sent at all** for that video. Nothing new leaves.

### 2.6 The 1.5 hours

- **D-809.** New constants in `offcut-types/src/source.rs`: `MAX_LINK_SOURCE_DURATION = 5,400,000 ms` and `MAX_LINK_SOURCE_WINDOWS = 69` (68 windows for 90 minutes, plus one, as D-411 made 35 from 34). **The page's limit for a link** is `MAX_LINK_SOURCE_DURATION` when `/healthz` says `link_source: true`, and `MAX_SOURCE_DURATION` otherwise. So the page and the server can be switched on in either order.
- **D-810.** The page's routing: a **new** entry `route_probe_link` (`offcut-mp4/src/route_link.rs`): it calls `route_probe_with` with `Entry::Long`; a `Duration` refusal for a file longer than `MAX_SOURCE_DURATION`, not longer than `MAX_LINK_SOURCE_DURATION`, with `flags.long_video` on, becomes `source_info(..)` as `Route::Long`. `route_probe_with` is not edited. A new wasm entry and a new worker handler `routeLinkFile` carry it; `dropSource` gains an optional second parameter `origin?: "link"` that picks it.
  - **As read (P379).** `web/src/wasm/load-core.ts`, which names the core's entries for the workers, is a closed file. The new entry is therefore given by a new file, `wasm/link-core.ts` (the loaded core with its routing entry exchanged), and the worker's steps are in `workers/media/route-link.ts`, which `media.worker.ts` hands its own `openInPlace`, `routeOpened` and `asSourceFailed`: three added lines there, no changed one. The generated `web/src/gen/domain.ts` and `api.ts` follow the Rust types, so they are on the gate's additive list. `dropSource` has two changed lines, not one: the signature, and `if (FEATURES.finished_look)`, which becomes the `else if` after the link's.
- **D-811.** The Director stays one call for 90 minutes, **if TE-57 passes**: the request within `SHORTS_BODY_LIMIT` and `SHORTS_MAX_SENTENCES`, a valid answer in 3 of 3 real calls within `SHORTS_DEADLINE`, and at least one chosen moment starting in each third of the video. **Fallback agreed in advance (U):** the release ships with the longest of 75, 60 and 45 minutes that passes, as the value of `MAX_LINK_SOURCE_DURATION` (and its window count), reported first in the batch report. The Director is not split in this release.
- **D-812.** The server: an optional setting **`LINK_SOURCE_ENABLED`** (unset, empty or `false`: every answer is today's, byte for byte). `server/src/link_limits.rs` holds the two limits, set once at boot; the three comparisons of §1A read it; `/healthz` gains `link_source`, present only when true. The founder sets it on Render at the Close.
- **D-813.** The cloud transcription of a 90-minute video without usable captions is 68 windows, two at a time: at DeepInfra's 6 to 20 s a window, about 3.5 to 11 minutes. The global budget defaults (7,000 s an hour, 27,000 s a day) hold one such video an hour. **No code:** at the Close the founder may raise `TRANSCRIBE_BUDGET_HOUR_S` and `TRANSCRIBE_BUDGET_DAY_S` (recommended 36,000 and 200,000: at most about $0.67 a day at DeepInfra's price).
- **D-814.** Up to 10 shorts a video, as today. `MAX_SOURCE_SAMPLES` (400,000) already holds 90 minutes at 60 fps (324,000) and 48 kHz AAC (253,125): unchanged.

### 2.7 Safety and proof

- **D-815.** The gate is `scripts/link-gate.sh`, from `v67-gate.sh`, with `BASE=7a0727b`, branch `link-build`, and three lists (§13.2): **frozen** (every golden, snapshot, spec and test at the base), **additive** (the existing files this release may add lines to), and **closed** (every other existing file under `crates/`, `server/`, `web/src/`, `web/tests-e2e/`, `scripts/` and `.github/`: no change at all). A removed line of an additive file needs an `ALLOW` pattern citing its D-number.
- **D-816 (P370).** What "no answer" means, from the browser's own word (`navigator.permissions.query`, the names `loopback-network`, then `local-network-access`; H1b). `denied`: `permission`, and no call is made. `granted` or `prompt`: `absent`. No word: `permission` when a `hello` was answered earlier in this session, else `absent` (D-788). So a helper that stopped by itself after ten idle minutes is not called a refusal.
- **D-817 (P370).** While the browser's question can still be open (state `prompt`), `hello` waits 60 s in place of D-785's 2 s: the call hangs until the person clicks (13.6 s in H1b), and giving up after 2 s would show "open the helper" under an open question. A closed port still fails at once.
- **D-818 (P370).** A stream with no line for 45 s is broken and is opened again (the helper sends one every 15 s at least): after the computer slept, a dead connection is not waited for. The five openings are counted without a line in between.
- **D-819 (P373).** One tab at a time has the folder `link/`: the browser's own lock (`navigator.locks`, name `offcut-link-folder`, not waited for) is held from the start of a download to the hand-over. So two tabs never write one file, and a `helper_busy` in the tab that holds the lock can only come from a page that was closed or reloaded in the middle of its download: that job is cancelled and the new one asked again, once. Without this, a reload during a download would leave the person with "busy" until the helper drops the old job by itself (30 minutes after it is ready, HC section 8). With the lock elsewhere, Start says that the helper is busy.
- **D-820 (P373).** The folder is emptied at Start, not at the look-up, and a cancel empties it only when this flow has begun to write it: a person who looks at another link and changes their mind keeps the video that their shorts may still need. A file dropped during a download cancels the download. A stored video waits, before the hand-over, for the workers that a clip or an export has taken.
- **D-821 (P374).** The update card starts the update by itself, once for one pasted link. When the same link needs an update again after it (YouTube changed faster than the helper), the card says that the update did not help and waits for the person: the page never goes round between the update and YouTube by itself.
- **D-822 (P374).** From the helper's list the page takes only the setup file's name, checked against the one form it has, and puts this build's own asset host before it: a list that was tampered with cannot send a person to another site.
- **D-823 (P378).** With the shortcut off, YouTube is not asked for the captions at all (D-802 asks only when they may be used): the answer would be thrown away, and each question counts against YouTube's patience with this computer. `captionsOn()` in `captions-config.ts` says whether they may be used: the constant, or, in a build that is not production's, the tab's session key `offcut.dev.captionsOn` (the pattern of `directorOff`), for the browser spec and for TE-57 and TE-58.
- **D-824 (P378).** `link/meta.json` gains `language`, the sound's language as YouTube names it, which the judge needs after the download; and its `captions` takes the verdict. A verdict that cannot be written there still stands.
- **D-825 (P382).** The event of a link has its own duration buckets (`lt5m`, `lt15m`, `lt30m`, `lte45m`, `lte90m`, `gt90m`): the existing ones end at 45 minutes.
- **D-826 (P382).** The privacy page's section on YouTube links (DC-43) is drawn only with `link_source` on: before that it would speak of a program nobody has.
- **D-827 (P384b, the founder's B2-Q3).** Two cases of `landing.spec.ts` change with DC-41, beside D-815's two classes: they counted the hosts of the security header, and now compare them with the asset host and the helper's three, exactly; the landing page is also checked never to ask one of the three.
- **D-828 (P384a, the checkpoint's Q8).** With `LINK_SOURCE_ENABLED=true` one person may send 210 windows a day, three videos of 90 minutes, through a rate group of its own; without it, V6.1's 120. The 200 an hour of one address stays.
- **D-829.** Free.

### 2.8 Declared changes

| # | Change | Why it cannot hide behind the flag |
|---|---|---|
| DC-41 | The CSP's `connect-src` names `http://127.0.0.1:38917`, `:41873` and `:46391`, for every build | `web/vercel.json` is one static file. The founder's yes: L-9. Without the flag no code calls them |
| DC-42 | `.gitignore` gains `web/dist-link/` | A build folder |
| DC-43 | The privacy text gains one paragraph, and the settings page's "What leaves" list one row, on links and the helper | A promise. The founder approves the wording on the review page before the merge |
| DC-44 | With `LINK_SOURCE_ENABLED=true` the server accepts a `/shorts` body, a `/shorts` allowance question and a transcription window count for up to 90 minutes; `/healthz` carries `link_source: true` | Unset, every answer is today's |
| DC-45 | The analytics enum gains one event, `link_import` (codes and buckets only) | Additive; the server's allow-list test gains its case |

---

## 3. Dependencies and environment

- **No new dependency, runtime, host or paid service.** The helper is called on the user's own computer; its setup file is on the asset host Offcut already uses.
- Tools already on this machine: the helper's kit (`C:/Users/Mayan/offcut-helper-kit/`: the debug helper, a separate yt-dlp, the captions-check set, `route-probe`), the lab tools (`sh2clips/offcut-lab`), Postgres on port 9000.
- The kit of this release, outside the repo: `C:/Users/Mayan/link-review/kit/` (`$KIT`): `handoff.md`, `session-answers.md`, `te56/`, `te57/`, `logs/`, `harness/` (copied from V6.7's kit).
- Real calls, within the caps B1's pre-flight sets: YouTube through the helper's kit (recommended cap 14 details calls, 5 GB); DeepInfra for TE-56's reference (about 2 cents); DeepSeek through the local API in P381 and P384 (recommended cap 20 calls, $0.40).

---

## 4. File tree

**New files** (each gets its TS §5 row in the prompt that creates it):

| File | Prompt | What |
|---|---|---|
| `scripts/link-gate.sh` | Setup | The gate |
| `web/src/config/helper-hosts.ts` | P369 | The three origins, the start link, the minimum version |
| `web/src/net/helper-types.ts` | P370 | The contract's types, written by hand from HC, checked against the copied schema |
| `web/src/net/helper-client.ts` (+ test) | P370 | D-784, D-785 |
| `fixtures/helper-contract-v1/` | P370 | A copy of the helper's `schema.json` and its 18 examples, with the helper commit named; frozen from then on |
| `web/src/net/helper-setup.ts` (+ test) | P374 | D-787: the setup file's address from the helper's signed list |
| `web/src/ui/components/LinkResume.tsx` | P375 | D-801: mounted on the long page whatever it shows |
| `web/tests-e2e/link-off.spec.ts` | P383 | §13.3 line 3, on the flags build |
| `web/src/copy/link.ts` (+ test) | P371 | Every sentence of this release |
| `web/src/state/link-store.ts` (+ test) | P371 | D-791 |
| `web/src/persistence/link-opfs.ts` (+ test) | P372 | The `link/` folder: paths, meta, read, empty |
| `web/src/workers/link.worker.ts`, `web/src/workers/link-protocol.ts` | P372 | D-797 |
| `web/src/usecases/import-link.ts` (+ test) | P373 | D-792 to D-799 |
| `web/src/ui/components/LinkBox.tsx`, `LinkCards.tsx`, `link.css` (as the project names its style files) | P374 | The box and its cards |
| `web/src/usecases/resume-link.ts` (+ test) | P375 | D-801 |
| `web/tests-e2e/helpers/fake-helper.ts` | P376 | A stand-in for the helper that speaks HC from the copied examples |
| `web/tests-e2e/link-source.spec.ts` | P376, P378, P380, P383 | The one browser spec |
| `web/src/usecases/captions-config.ts`, `captions-words.ts`, `judge-captions.ts`, `captions-windows.ts` (+ tests) | P377, P378 | D-803 to D-806 |
| `crates/offcut-mp4/src/route_link.rs`, `crates/offcut-mp4/tests/route_link.rs` | P379 | D-810 |
| `server/src/link_limits.rs`, `server/tests/link_limits.rs`, `server/tests/link_limits_on.rs` | P380 | D-812 |
| `web/tests-e2e/link-privacy.spec.ts` | P382 | §13.5 |

**Existing files that change** (the gate's additive list; nothing else may differ from the base):

| File | Change | Prompt |
|---|---|---|
| `web/src/config/features.ts`, `features.test.ts` | The member, the rule; the literals gain `link_source: false` | P368 |
| root `package.json`, `web/playwright.config.ts`, `.gitignore` | The build line, the project (and, in P383, `link-off.spec.ts` in the flags list), the ignore | Setup, P368, P383 |
| `web/vercel.json`, `scripts/check-hosts.mjs` | DC-41 | P369 |
| `web/src/ui/pages/LongPage.tsx` | Two lazy components: the box under the drop zone, and `LinkResume` | P374, P375 |
| `web/src/usecases/import-source.ts` | `dropSource`'s optional second parameter and the route it picks | P379 |
| `web/src/usecases/run-source-pipeline.ts` | One call before `transcribe`, behind the flag | P378 |
| ~~the transcript view's component~~ (not changed: As read (P378), D-808a) | | |
| `web/src/workers/media.worker.ts`, `protocol.ts` | The handler `routeLinkFile` | P379 |
| `crates/offcut-types/src/source.rs`, `lib.rs` | D-809's constants and their export | P379 |
| `crates/offcut-mp4/src/lib.rs`, `crates/offcut-wasm-core/src/source_api.rs` | One `mod` line; one entry | P379 |
| `server/src/transcribe/route.rs`, `server/src/plan/shorts_route.rs`, `server/src/router.rs`, `server/src/main.rs`, `server/src/lib.rs` (as P380 reads) | D-812's three comparisons, the health field, the boot call | P380 |
| `crates/offcut-api-types/src/transcribe.rs`, `analytics.rs`; `server/tests/analytics_allowlist.rs` | The health field; DC-45 | P380, P382 |
| `web/src/copy/messages.ts`, the privacy text's file | DC-43, DC-45's row | P382 |
| `docs/technicalspec.md`, `docs/product.md`, `docs/buildplan.md` | Notes at Setup; the copy-back at P384 | Setup, P384 |

---

## 5. Build order

**Ticks:** Setup [x] · P367 [x] · P368 [x] · P369 [x] · P370 [x] · P371 [x] · P372 [x] · P373 [x] · P374 [x] · P375 [x] · P376 [x] · P377 [x] · P378 [x] · P379 [x] · P380 [x] · P381 [x] · P382 [x] · P383 [x] · P384 [x] · Close [x] (P384b, P384a; Entry 412)

| Batch | Prompt | Title | Milestone |
|---|---|---|---|
| B1 | Setup | The documents, the gate, the kit, the draft PR | |
| | P367 | TE-56: YouTube's captions against our own transcription | M0 |
| | P368 | The flag `link_source`, the link build, `media-link` | |
| | P369 | The security header (DC-41); the helper's addresses | |
| | P370 | The contract's copy and the helper client | |
| | P371 | The copy, the store, the 30 codes | |
| | P372 | The `link/` folder and the download worker | |
| | P373 | `import-link`: probe, checks, job, hand-over | |
| | P374 | The link box and its cards on the long page | |
| | P375 | After a reload: the stored file continues the job | |
| | P376 | `link-source.spec.ts`; push 1 | **M1** |
| B2 | P377 | The judge and the words | |
| | P378 | The windows from captions; the pipeline's one call | **M2** |
| | P379 | 1.5 hours on the page: the constants, `route_probe_link` | |
| | P380 | 1.5 hours on the server: the setting, the three checks, the health field | |
| | P381 | TE-57 and TE-58: real videos through the real helper | **M3** |
| | P382 | Analytics, the privacy text, `link-privacy.spec.ts` | |
| | P383 | The safety audit: flag off is V6.7's | |
| | P384 | The review page; copy-back; push 2 | **M4** |
| Close | | The checkpoint's answer; the merge; the server setting; the flag; live checks; the tag | |

---

## 6. Contracts

### 6.1 The helper (HC, frozen; the page uses this subset)

`GET /v1/hello` · `POST /v1/update` · `POST /v1/probe` · `GET /v1/probes/{id}/thumbnail` · `GET /v1/probes/{id}/captions?language=en` · `POST /v1/jobs` · `GET /v1/jobs` · `GET /v1/jobs/{id}/events` · `GET /v1/jobs/{id}/files/0` · `POST /v1/jobs/{id}/received` · `DELETE /v1/jobs/{id}`. Not used: stills, `ranges`, `release`.

### 6.2 The page's new names

```ts
// config/helper-hosts.ts
export const HELPER_ORIGINS = ["http://127.0.0.1:38917", "http://127.0.0.1:41873", "http://127.0.0.1:46391"] as const;
export const HELPER_START_LINK = "offcut-helper://start";
export const HELPER_MIN_VERSION = "0.1.2";

// net/helper-client.ts
export type HelperFailure = { code: HelperCode | "permission" | "absent" | "protocol"; action: HelperAction; detail?: Record<string, number> };
export function findHelper(signal: AbortSignal): Promise<{ ok: Helper } | { failed: HelperFailure }>;
export interface Helper {
  readonly origin: string; readonly hello: Hello;
  probe(text: string, signal: AbortSignal): Promise<Result<Probe>>;
  thumbnail(probe: Probe, signal: AbortSignal): Promise<Result<Blob>>;
  captions(probe: Probe, signal: AbortSignal): Promise<Result<CaptionTrack>>;
  startJob(ask: JobAsk, signal: AbortSignal): Promise<Result<JobState>>;
  jobs(signal: AbortSignal): Promise<Result<JobState[]>>;
  events(jobId: string, onState: (s: JobState) => void, signal: AbortSignal): Promise<Result<JobState>>;
  fileUrl(jobId: string): string;
  received(jobId: string): Promise<Result<void>>;
  cancel(jobId: string): Promise<Result<void>>;
  update(): Promise<Result<UpdateState>>;
}

// usecases/import-link.ts
export function pasteLink(text: string): Promise<void>;      // finding → probing → details
export function startLink(height: 1080 | 720): Promise<void>; // checks → downloading → storing → handing
export function cancelLink(): Promise<void>;
export function linkLimitMs(): Promise<number>;               // D-809

// usecases/import-source.ts (changed)
export async function dropSource(file: File, origin?: "link"): Promise<DropOutcome>;

// usecases/captions-windows.ts
export function prefillFromCaptions(record: SourceRecord, signal: AbortSignal): Promise<CaptionVerdict>;
```

### 6.3 Rust and the server

```rust
// offcut-types/src/source.rs
pub const MAX_LINK_SOURCE_DURATION: DurMs = DurMs::new(5_400_000);
pub const MAX_LINK_SOURCE_WINDOWS: u32 = 69;

// offcut-mp4/src/route_link.rs
pub fn route_probe_link(p: &ProbeInfo, detail: &VideoDetail, answers: DecodeAnswers, flags: RouteFlags, accept: AudioAccept) -> Result<Route, RouteReject>;

// server/src/link_limits.rs
pub struct LinkLimits { pub max_duration: DurMs, pub max_windows: u32 }
pub fn limits_for(enabled: bool) -> LinkLimits;   // false: MAX_SOURCE_DURATION, MAX_SOURCE_WINDOWS
pub fn install(enabled: bool);                    // once, at boot
pub fn current() -> LinkLimits;                   // never installed: limits_for(false)
pub fn enabled_from(get: impl Fn(&str) -> Option<String>) -> Result<bool, ConfigError>; // LINK_SOURCE_ENABLED
```

`HealthResponse` gains `#[serde(default, skip_serializing_if = "std::ops::Not::not")] pub link_source: bool`.

### 6.4 Analytics (DC-45)

One event, `link_import`, sent once per link when its flow ends:

| Prop | Values |
|---|---|
| `outcome` | `handed`, `cancelled`, `failed` |
| `code` | on `failed`: the helper's code (§11) or `permission`, `absent`, `protocol`, `storage`; else absent |
| `captions` | D-804's verdict (`used`, `none`, …); `unknown` before the pipeline ran |
| `height` | `p1080`, `p720` |
| `duration_bucket` | the long path's existing buckets |
| `trimmed` | whether D-794 applied |

No link, ID, title, channel, byte count or time.

---

## 7. The link flow, step by step

1. The user pastes text and presses Enter or "Find video". `pasteLink` → `finding`.
2. `findHelper`: found → 3. Not found → card "Open Offcut Helper" / "Get Offcut Helper" (D-786). Refused → "Allow access" (D-788). Too old → "Update" (D-785).
3. `probe` (6 to 10 s) → `details`: title, channel, length, thumbnail, the two sizes, the free space, the trim line when over the limit, the "replaces" line. The captions are asked in the background (D-802).
4. Start → the checks of D-795. A failing check shows its line and stays in `details`.
5. `startJob` → `downloading`: a bar from `bytes_done / bytes_total`, the speed, the time left, Cancel. The tab is held awake with the existing `holdAwake`.
6. `ready` → `storing`: the worker writes `link/video.mp4`; the bar shows the copy. Then `received`, `meta.json` and `captions.json` are written.
7. `handing`: `dropSource(file, "link")`, then D-799. From here the page shows what it shows today for a long video.
8. The pipeline: the sound is extracted; **with `link_source` on, `prefillFromCaptions` runs** (D-803 to D-805); `transcribe` runs (nothing to send when the windows are there); the Director; the parts; the shorts.

**What the user waits for, a 90-minute video at 720p on the founder's line (estimates from H1 and the live checks):** details about 8 s; download about 2 minutes; the copy about 15 s; the sound about 1 to 2 minutes (measured in P381); the captions 0 s against 3.5 to 11 minutes of cloud transcription; the Director about 1 minute; then the shorts as today.

---

## 8. The captions shortcut in numbers

Constants in `web/src/usecases/captions-config.ts`, each set by TE-56 and listed with its measured value in P377's entry:

| Constant | First value | What TE-56 measures to set it |
|---|---|---|
| `CAPTION_MIN_SENTENCE_ENDS` | 2.0 per 100 words | The tracks with and without punctuation (3 of 7 had none on 2026-12-16) |
| `CAPTION_MIN_WORDS_PER_MIN` | 40 | The slowest real talk in the set |
| `CAPTION_MIN_COVER_PERMILLE` | 850 | — |
| `CAPTION_SHIFT_MS` | 0 | The median of (YouTube's start − our start) over matched words, if it is the same sign and within 60 ms across episodes |
| `CAPTION_WORD_MIN_MS`, `CAPTION_MS_PER_LETTER` | 200, 75 | The fit of our words' lengths against their letter counts |
| `CAPTION_MAX_GUARD_DROP_PERMILLE` | 60 | The guard's drop rate on our own transcription of the same sound, plus a margin |
| `CAPTIONS_SHORTCUT` | `true` | `false` only by TE-56's fallback (§14) |

**Windows:** `k` from 0 to `windowCount(duration) − 1`; window `k` holds the words whose start lies in `[80,000 × k, 80,000 × k + 90,000)` ms, with times made relative to the window's start and a word's end clipped to the window's length; `lengthMs` is the window's sound length as `cloudWindowWords` returns it.

**What "10 to 15% worse" means here (L-6), measured in TE-56 and TE-58:** words that differ from our own transcription, by episode (median and worst); the share of caption words shown more than 150 ms off the voice in a finished short (lab tool); cuts that clip a word. The pass lines are in `experiments.md`.

---

## 9. The 1.5 hours in numbers

| Quantity | 45 minutes (today) | 90 minutes |
|---|---|---|
| Sound for transcription, `pcm16.f32` (16 kHz, 4 bytes a sample) | 173 MB | 346 MB |
| Room the gate asks for (`neededBytes`: the sound plus 2 GiB) | 2.32 GB | 2.49 GB |
| Cloud windows | 34 | 68 |
| Video samples at 30 / 60 fps | 81,000 / 162,000 | 162,000 / 324,000 (cap 400,000) |
| Sentences sent to the Director | about 500 to 600 (estimate) | about 1,000 to 1,200 (cap 2,000; measured in P367 and P381) |
| The video kept in `link/`, 720p / 1080p | about 170 MB / 600 MB | about 340 MB / 1.2 GB |

---

## 10. Interface and copy (drafts; `web/src/copy/link.ts`; settled in P371 and approved on the review page)

- The box, under the drop zone: label "Or paste a YouTube link"; placeholder "https://www.youtube.com/watch?v=…"; button "Find video"; under it, small: "The video downloads on your computer, through Offcut Helper. Videos up to 1 hour 30 minutes."
- Details: "{title}" · "{channel}" · "{length}" · "1080p · {MB}" / "720p · {MB}" · "Free space: {GB}" · Start · Cancel.
- Trim: "This video is {length}. Offcut uses its first {limit}."
- Downloading: "Downloading on your computer… {percent}% · {speed} · about {time} left" · Cancel.
- Storing: "Saving the video for Offcut…".
- Card, helper not running: title "Open Offcut Helper"; text "Offcut Helper downloads the video on your computer. Offcut's servers never see the link."; buttons "Open Offcut Helper", "I don't have it yet".
- Card, get it: title "Get Offcut Helper (Windows)"; steps "1. Keep the download when your browser asks. 2. Open it. If Windows shows a blue box, choose More info, then Run anyway. 3. Come back here: the page finds it by itself."; button "Download (about 57 MB)"; link "Windows blocked the setup?".
- Card, blocked: "Some Windows PCs block apps that are not from the Microsoft Store. A Store version is coming. For now, download the video another way and drop the file here."
- Card, allow: "Your browser asked whether this site may reach apps on this device. Choose Allow. If you chose Block: open the site's settings (the icon left of the address) and allow it, then try again."
- Card, update: "Offcut Helper is updating itself. This takes under a minute."
- Transcript line: "Captions from YouTube. Not transcribed in the cloud."
- Stored file gone: "This video is no longer kept on this computer. Paste the link again."

---

## 11. The helper's 30 codes on the page

The page decides by the code alone (HC §3) and shows its own sentence from `copy/link.ts`, never the helper's `message`. By action:

| Action | Codes | The page |
|---|---|---|
| `pick_another` | `link_not_supported`, `playlist`, `private`, `age_restricted`, `members_only`, `unavailable`, `geo_blocked`, `drm`, `live`, `upcoming`, `no_supported_format` | The code's sentence under the box; the box cleared for another link |
| `retry` | `probe_expired`, `helper_busy`, `no_network`, `bot_check`, `rate_limited`, `merge_failed`, `internal` | The sentence and "Try again" (`probe_expired` probes again by itself once) |
| `update_helper` | `extract_failed`, `needs_update`, `helper_outdated` | The update card |
| `free_disk` | `disk_full` | "Free about {needed} on this computer, then try again." |
| `drop_file` | `tool_blocked` | "Something on this computer stopped the helper. Drop the video file instead." |
| `pick_part` | `too_long_pick_part` | Not expected (the page asks for a part itself): treated as `internal` |
| `none` | `bad_request`, `not_found`, `not_supported`, `captions_unavailable`, `stills_unavailable`, `cancelled` | `captions_unavailable` is D-804's `none`; `cancelled` returns to `idle`; the others are `internal` |

Page-only: `absent`, `permission`, `protocol` (an answer the client cannot read), `storage` (the write to `link/` failed).

---

## 12. Tests (lean: requirement 3)

- **Per prompt, once:** the new tests; the existing tests of each existing file changed (by test file); the linter and the type check of the touched package. Nothing "to be sure". No second run of a suite whose inputs did not change.
- **Browser:** one spec, `link-source.spec.ts`, on `dist-link`, grown by four prompts and run **whole once**, in P383. The fake helper is `helpers/fake-helper.ts`; the video it serves is the existing fixture `long_12min.mp4`, and its captions are made from the fake transcription's own words for that fixture.
- **Cases of `link-source.spec.ts`:** (1) flag build: paste → details → download → the list of shorts, under the production headers (P376); (2) the cards: helper absent, permission refused, outdated, a refused video, cancel (P376); (3) a reload after the Director answered: the job continues without a drop (P376); (4) passing captions: no `/transcribe` request at all, the transcript line shown (P378); (5) captions without punctuation: the cloud path runs (P378); (6) a video over the limit: the job asks for a part and the trim line shows; with the server setting off the limit is 45 minutes (P380).
- **`link-off.spec.ts` (P383):** §13.3 line 3, in the flags project.
- **`link-privacy.spec.ts` (P382):** every request the page makes during case 1 is to its own origin, the asset host or one of the three helper addresses; no request body or URL to Offcut's API holds the pasted text, the video's ID, its title or its channel; the analytics body holds `link_import` with enums only.
- **The base's suites:** not run by this release's prompts, with one exception: P383 runs the long path's four existing specs once on the flags build (flag off) as the proof of §13.3. CI runs everything at each push.
- **The floor:** the counts of V6.7's last full CI run (push 9's run 50058254111, in V6 CL Entry 387), copied into Setup's entry without a local run; push 1's run must not be below them.
- **Rust:** `route_link.rs` (new cases, and the property that outside 45 to 90 minutes `route_probe_link` equals `route_probe_with` on every case of the existing `route_probe.rs` table); `link_limits.rs` (unset is today's); `link_limits_on.rs` (its own test binary, the setting on).
- **Real videos:** P367 (captions only, plus ten-minute parts for the reference) and P381 (two whole videos through the real debug helper, the local API and the real provider).

---

## 13. Safety: how nothing breaks

### 13.1 The shape

Today's code is touched in **six** places on the page and **three** on the server, each an added line or an optional parameter:

1. `features.ts`: a member and a rule.
2. `LongPage.tsx`: one lazy component, rendered only with the flag.
3. `import-source.ts`: `dropSource`'s optional second parameter; without it the function is today's.
4. `run-source-pipeline.ts`: one awaited call before `transcribe`, only with the flag, whose every failure is swallowed into "no captions".
5. `media.worker.ts` / `protocol.ts`: a new handler beside `routeConvertFile`.
6. The transcript view: one line, only with the flag and the label.
7. The server's three comparisons read `link_limits::current()`, which without the setting returns the constants they compare with today.

Everything else is new files.

### 13.2 The gate's lists (`scripts/link-gate.sh`, D-815)

- **Frozen:** every golden, snapshot, fixture, spec and test file that exists at `7a0727b`, V6.7's included. The one class that may change: the literals of `features.test.ts` gain `link_source: false` and nothing else (quoted before and after in P368's entry), and `server/tests/analytics_allowlist.rs` gains one case (lines added only).
- **Additive:** §4's second table. Lines added only; a removed line needs its `ALLOW` pattern with the D-number (expected: `dropSource`'s signature line, D-810; the CSP line of `vercel.json`, DC-41; `check-hosts.mjs`'s one rule, DC-41; the three server comparisons, D-812).
- **Closed:** every other file that exists at the base under `crates/`, `server/`, `web/src/`, `web/tests-e2e/`, `scripts/`, `.github/`. Whole crates this release has no business in: `offcut-dsp`, `offcut-scene`, `offcut-plan`, `offcut-detect`, `offcut-text`, `offcut-entitlement`, and the Director's server files other than `shorts_route.rs`'s two lines.
- The V6.7 gate's other checks are kept: the branch, no `zz` file, no key, the keyed build's variable unset, no private folder staged, the 700-line limit, the runner outside the repo.

### 13.3 Flag off is V6.7's

Proven in P383, each line written into its entry:

1. `gate: ok` on the final tree: outside the additive list, no existing file differs from `7a0727b`.
2. On the flags build (`build:e2e:flags`, `link_source` off): the entry chunk and everything it imports statically hold none of `127.0.0.1`, `offcut-helper`, "paste a YouTube link"; the built flags object has `link_source` false (every flags object in the bundle listed, the built one read).
3. `link-off.spec.ts` on that build: the long page loads, the link box is absent, the link chunk is never requested, and no request goes to `127.0.0.1`.
4. The long path's existing specs pass once on that build, by name: `long-to-shorts`, `long-resume`, `long-shorts-resume`, `route-long`.
5. The server without `LINK_SOURCE_ENABLED`: `link_limits.rs` proves the three limits are the old constants and that `/healthz`'s body has no new field; the server's existing tests are unchanged files (the gate) and run in CI.

### 13.4 Speed does not get worse

The flag-off code paths are unchanged, so no three-arm measurement is run. One number is read: **the app shell's gzip size**, which `check-hosts` prints for the production build. The base's is read from the log of `main`'s last run (50304383203); this release's from a production build made once in P383. The line: at most 400 bytes more (the flag's name in the flags object and two dynamic-import calls). The link code is its own chunk.

### 13.5 Privacy

- No frame, image, pixel, sound or file name in any request, as before. **With captions, less leaves than today: no sound at all.**
- The link, the video's ID, its title, its channel and its thumbnail never reach Offcut's server, the analytics or any store (D-800). `link-privacy.spec.ts` proves it on the wire.
- The page talks to the helper only on `127.0.0.1`. The helper answers only Offcut's origin (HC §2).
- The stored video is in the browser's private storage, removed with the next video. The privacy text says so (DC-43).

### 13.6 A job never fails in a new way

- The helper missing, refused, outdated, blocked, or failing: a card, and the drop zone is still there.
- Captions missing, failing, or judged not good: today's transcription.
- An exception inside `prefillFromCaptions`: caught, counted as `none`, today's transcription.
- The stored file gone after a reload: "Paste the link again".
- The server setting off: the page's limit is 45 minutes and everything else works.

### 13.7 Roll-back

- The page: remove `link_source` from `OFFCUT_FEATURES_ON` and re-run `deploy-web`. Never an older build.
- The server: unset `LINK_SOURCE_ENABLED` on Render. No deploy.
- The header (DC-41): it allows three addresses on the user's own computer that nothing calls with the flag off; it stays.
- A helper release gone wrong is the helper's own roll-back (its signed list).

---

## 14. Experiments (`docs/link/experiments.md`)

| # | Question | Prompt | Fallback agreed in advance |
|---|---|---|---|
| TE-56 | How far are YouTube's automatic captions from our own transcription, in words and in time, and which tracks are good enough? | P367 | Fewer than 3 of 8 episodes pass → `CAPTIONS_SHORTCUT = false`: the shortcut is built and tested but off, reported first (U). The judge's marks are set so that only tracks like the passing ones pass |
| TE-57 | Does a real 90-minute video go through the whole pipeline: the sound, the windows, one Director call, the shorts? | P381 | D-811: the longest of 75, 60, 45 minutes that passes (U) |
| TE-58 | Are finished shorts made from YouTube's captions close enough to those made from our transcription (caption timing on the frame, cuts, the first second)? | P381 | A measure outside its line → the constant that governs it is tuned once (U); still outside → `CAPTIONS_SHORTCUT = false`, reported (U) |

---

## 15. Risks

| Risk | Likelihood | What holds it |
|---|---|---|
| YouTube's word times are too loose for cuts and captions | Medium | D-806's word ends, the silence guard, TE-56 and TE-58; the shortcut can ship off |
| The Director is poor or slow at 90 minutes | Medium | TE-57 and D-811's fallback |
| The release helper behaves differently from the debug helper on the live origin (the only place it answers) | Low to medium | H1b and H17 proved the permission, the start link and the fresh machines; the Close deploys dark, then the founder checks with the flag on; roll-back is the flag |
| Chrome changes the loopback permission | Low | `targetAddressSpace` on every call; the permission card; the code path is one module |
| A browser clears the stored video | Low | D-801's message |
| A 1.2 GB write to OPFS is slow or fails on a full disk | Low | The helper's `free_bytes` check before the job; `storage` code and its message |
| YouTube refuses the download (bot check, rate limit) | Medium, outside our reach | The helper's retry; a plain sentence; drop the file |
| The CSP change breaks an existing check | Low | P369 changes the line and its two checks in one commit and runs both |
| DeepInfra's dropped words on the no-captions path | Known (Entry 388) | Unchanged by this release |

---

## 16. Founder questions and the checkpoint

### 16.1 Pre-flight questions already known

**B1 (asked in its first ten minutes):**

1. **Where the box shows:** on Windows only, and on other systems the page is today's (recommended); or shown everywhere with a line "Links work on Windows for now".
2. **The default quality:** 1080p (recommended: a short cut from 720p is visibly softer); or 720p for a faster download.
3. **Real calls, the release's caps:** YouTube up to 14 details calls and 5 GB; DeepInfra up to $0.10; DeepSeek up to 20 calls, $0.40 (recommended); or lower caps, with the replaced runs listed as owed.
4. **The push:** the Offcut repository is public now, so CI costs nothing. Push at the end of B1 (recommended); or hold the push.

**B2:** none known beyond the caps.

**The Close:** the checkpoint's answers; the merge; `LINK_SOURCE_ENABLED=true` and the two budget values on Render; `link_source` in `OFFCUT_FEATURES_ON`; "tag".

### 16.2 The checkpoint (P384, `C:/Users/Mayan/link-review/cp/index.html`)

Measured facts first (TE-56 to TE-58 in one table; the flag-off proof; the app shell's size), then at most 10 objective questions, each with the recommended answer:

1. to 3. Three blind pairs, "which would you post, A or B?": the same moment of the same video, captions from YouTube against our transcription (key sealed in `$KIT/cp-key.json`).
4. At a given timestamp of a captions short: "does the highlighted word match the voice? yes / no".
5. The privacy paragraph (DC-43), shown in full: approve as written, or give the change.
6. The box's and the cards' wording (§10), shown as screenshots: approve, or give the change.
7. If TE-57 fell back below 90 minutes: ship at that length (recommended), or hold.
8. If the shortcut is off by a fallback: ship without it (recommended), or hold.
9. Merge: yes / hold.

The answers are recorded here and in V6 CL; a change they name is `P384a…`, run first at the Close.

**The founder's answers (2026-12-19).** In all three pairs A was our transcription and B YouTube's captions.

| # | Question | Answer |
|---|---|---|
| 1 | Pair 1 | A, for its length and what it tells; "the captions on both the videos look fine" |
| 2 | Pair 2 | Either |
| 3 | Pair 3 | A, for its length; B "ends in mid thought, not because of the captions" |
| 4 | The highlighted word matches the voice | Yes |
| 5 | The privacy section | Approved as written: DC-43's final wording |
| 6 | The words of the box and the cards | Approved as written |
| 7 | The captions shortcut | Ship without it, and plan the helper's new version afterwards |
| 8 | One person's windows a day | Raise to 210 before the merge (P384a, D-828) |
| 9 | Merge | Yes |

---

## 17. Exit checklist

- [x] M0 to M4 green, each line in its entry.
- [x] `gate: ok` at the last commit; §13.3's five lines written.
- [x] TE-56, TE-57 and TE-58 recorded in `experiments.md`, each with its numbers and what was decided.
- [x] The checkpoint answered; the privacy paragraph approved.
- [x] The merge's `main` run green; the site deployed dark.
- [ ] (2026-12-20, Entry 412: the setting and the flag are on and live test 1 passed; **closed at the founder's word with the rest not run**, sleep and wake among them) The server setting on; the flag on; the live checks done in the founder's own Chrome with the released helper: install from the card, the permission prompt, a video under 45 minutes, one over 45 minutes with captions, one without captions, one over 90 minutes, a cancel, a reload in the middle, **sleep and wake in the middle of a download** (owed since the helper's phase 5).
- [x] (2026-12-20: tag `link` on `9fb1eb8`, pushed; Entry 412) Tag `link`; the closing entry; the build plan's table updated.

---

## 18. Copy-back (P384)

- **BP:** §0's table gains the row "Link (a named release, 2026-12)" between V6.7 and V6.8; §8A gains "8A.7b Link" (goal, as built, the limits); V6.8 to V6.11 keep their numbers and order.
- **PS:** §9.4's input table gains the link column (a YouTube link through the helper, Windows, up to 1 h 30 min, the first part of a longer video); §12.9 gains the link box; §17 gains the paragraph on links.
- **TS:** §24.1 (the hosts: the helper's three addresses on this computer, by DC-41); §43.2 (the link limits); a new §43.10 "A source from a link" (this plan's §6, §7, §8); §5's rows are already in.
- The helper's plan and contract are not copied: TS points at `offcut-helper-yt`.

---

## 19. Hand-over

**The order, the founder, 2026-12-20: V6.8 is next; the helper's new version (it passes exact word times, so the captions shortcut can be tried again) comes after V6.8.** What the Close leaves open is in V6 CL Entry 412. The paragraph below was written before the build.

After the Close: the Microsoft Store version of the helper (the cure for PCs that block the setup); the fuller "Link to Shorts" page (cards, moments before the download, 2.5 hours, the hours allowance) when the founder asks for it; then V6.8.
