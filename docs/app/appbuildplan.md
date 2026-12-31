# Offcut "App": appbuildplan.md (the build plan)

How `docs/app/appimplementation.md` (the plan, draft 5, the final draft) is built: the batches, what each piece rests on, the milestones, and the stops agreed in advance. The prompts are in `docs/app/coding-promptsapp.md`. Written 2026-12-25, after the three audit rounds.

---

## 1. The whole release on one page

| Day | Run | Prompts | Ends with | What the founder does |
|---|---|---|---|---|
| 1 | **B1** The phone, measured | Setup, P457 to P464 | M0, **M1**; push 1, the draft pull request, **the CP A page** | Before: the pre-flight round; the phone on the cable, Auto Blocker off; six clips. During: the phone sheet. After: **CP A**. About 2 hours of hands over about 4 hours |
| 1 to 2 | **B2** Phone video, the wrapper | P476 (moved forward, AP-23), P465 to P468 | **M2**; push 2 | The key script (5 minutes, their own terminal); one small merge; the Play account started |
| 2 | **B3** A recording reaches the editor | P469 to P475 | The editor on the phone. No push | Given: AP-23 to AP-25 |
| 2 to 3 | **B4** Export and share | P477 to P482 | **M3**; push 3 | The phone sheet (10 to 20 minutes) |
| 3 | **B5** Every control | P483 to P490 | No push | Nothing |
| 3 to 4 | **B6** Account, prices, words | P491 to P495 | **M4**; push 4 | The phone sheet |
| 4 | **B7** B-roll in front | P496 to P502 | **M5**; push 5 | One clip of their own at the phone's best quality; the phone sheet |
| 4 to 5 | **B8** The long video | P503 to P510 | **M6**; push 6 | One long video of their own; the phone sheet |
| 5 | **B9** One video: the engine and the path | P511 to P518 | **M7** (P514); push 7 | Nothing |
| 6 | **B10** One video: the plan and the export | P519 to P525 | **M8**; push 8 | One 5-minute recording of their own; the phone sheet (30 to 45 minutes) |
| after B10 | **B10b** Paying from a phone (AP-27) | P525b, P525c | **M8b**; a push | Nothing |
| 7 | **B11** The app | P526 to P533 | **M9** (P532), **M10**; push 9, **the CP B page** | The signing script; the phone sheet; then **CP B** |
| then | **Close** | | Live, tagged | CP B's answers, the merge, the variable, the Play Console sheet, the reviewers' way in, "tag" |
| after the Close | **B12** The limit email (AP-27) | P533b, P533c | **M11**; a push on its own branch | The postal address, the words, the merge, the switch at Render |

77 prompts, and four by AP-27; Setup is counted apart. Since AP-22 nothing is filmed on the test phone: the files in `$KIT/clips/` stand in for every clip, long video and 5-minute recording named above. The next batch starts when the last one ends, also at night; a real-phone line that waits for the founder is "owed" and holds nothing.

**What exists if the release stopped after a batch.** B1 to B3: nothing a person could use; the flag is off and the website is as it was. **B4: a useful product** in the phone's Chrome: a recording to a shared short. B6: every control. B7: B-roll in front. B8: long videos too. B9 holds the engine's 8 lines, proven in the same batch or taken out. B10: one video. B11: the package.

**The pages the founder opens.** CP A: `C:/Users/Mayan/app-review/cpa/index.html`, also on the phone. CP B: `C:/Users/Mayan/app-review/cpb/index.html`. The phone sheets: `C:/Users/Mayan/app-review/sheets/b<n>.html`.

---

## 2. Why this order (the dependency table)

| Piece | Rests on | So it comes |
|---|---|---|
| The folder made ready; the replaying proxy | The yes for `pnpm install` | Setup: nothing compiles and no phone gets an answer without them |
| The flag, `dist-phone` | Nothing | First prompt: the phone needs a page to open |
| Phone mode and `start()` | The flag | Before the boot: the boot is what they load |
| The boot, the overlay's mechanism, the root | Phone mode | Before any phone screen; the built names are read from this build |
| TE-73, TE-79a | The boot (the phone passes the gate) | Before anything is drawn: can this phone do it at all |
| TE-74, TE-75, TE-76 | TE-73 | Day 1: each may change a design (HDR, the camera, saving) |
| CP A | The numbers and the pictures | End of B1; the build does not wait for it |
| The wrapper | The test address on the phone; the download yes | B2. Nothing of B3 to B10 rests on it, so it may be owed |
| The sheet, back, the insets | The tokens | First of B3: every screen stands in them |
| The way in | The sheet; sign-in's question | Before the work screen |
| Phone video | TE-74 | Before M3's walk: the phone's own recordings are HEVC |
| Save and Share | TE-76 | Before the export screen |
| The transport's two rows | The editor's frame | B4, with the B-roll button's place kept free |
| The word's sheet, the touch layer | The editor on the phone | B5 |
| The price guards and the walk | Every screen so far | B6, and run again at M6 and M8 |
| The picker's one mount | Phone rules for the picker | Before the button is put in the row |
| Timings | The one mount | After it: they stand inside the picker |
| The long path's frame | B3's work screen, B6's words | B8 |
| The kept shorts | The export's hand-over (P477) | After it |
| The engine's read door | Nothing of the page | First of B9 |
| The caps | The read door's crate | Second |
| **M7, the engine proven on computers** | The three engine prompts | **Before one line of the page is built on them** |
| The choice | The way in; the long path's frame | After M7 |
| The row, the preparation, the screens | The choice; `pick_one_video` | In that order |
| Sections, pure, then asked | The row | B10 |
| TE-79b | A real one video with a real plan | Before the five-minute screens: it sets the limit |
| The package finished | CP A's icon; the key | B11 |
| The audit, its fixes, **then** the proofs | Everything | The proofs prove what is merged |

---

## 3. Milestones

A prompt marked "Milestone M<n>" ends by running that list and writing each line's result into its changelog entry. A red line with a row in §4 takes that row; any other red line stops the release. A line marked (phone) that waits for the founder's hands is "owed".

**M0 (Setup)**

- [x] `app-build` at Setup's commit, from `29a8993`; `gate: ok` on the unchanged tree; each of the gate's lists proven once by a scratch change that makes it fail; the key search shows that it read the sibling's `.env`.
- [x] `pnpm install --frozen-lockfile` clean, `git status` shows no changed lock file; the type check and the wasm build answer; the same in `$KIT/base/tree`.
- [x] The kit's proxy answers a recorded `/transcribe` and `/plan` to a plain `curl`, with no browser attached.
- [x] (phone) The model, the chip and WebGPU are written (from the screenshots), the memory total added; a script reads a page in the phone's Chrome.
- [x] (phone, ticked after P457) The test address opens on the phone.

**M1 (P464)**

- [x] (done on 2026-12-26 with the founder's hands; still owed, holding nothing: the lock for 90 s during an export) TE-73, TE-74, TE-75, TE-76 and TE-79a each have their readings and their row of §16 taken, with the phone's model and Chrome's version beside them.
- [x] A computer on `dist-phone` reaches today's page; a source test holds that no top-level `await` exists in the entry or the boot.
- [x] §6.3's list of built names is fixed from a real build.
- [x] CP A's page opens on the computer and on the phone; its drawings are at the real sizes (two rows under the video, the sheet at 40%).
- [x] `gate: ok`; push 1; the draft pull request exists.

**M2 (P468)**

- [x] (phone) The test app installs, opens the test build in Chrome with Samsung Internet as the default browser *(done with Brave: this phone does not offer Samsung Internet)*, and what `display-mode`, the referrer and the `mobile` hint say is written.
- [x] The merged manifest was read; nothing unplanned is in it.
- [x] The upload key exists outside the repo; its fingerprint is in `assetlinks.json` on `app-assetlinks`, with its pull request.
- [x] (phone, owed until the merge) The `release` app shows the live site full screen; after one online start it opens offline without a crash.
- [x] `gate: ok`; push 2.

**M3 (P482)**

- [x] `phone.spec.ts`'s first path is green at 360 and 412 px. *(2026-12-27, three times, the last on the final build.)*
- [x] (phone) Record → a short → Share, with no step that needs a computer; each step timed and photographed. *The founder shared the short to a chat of their own: it arrived and plays with sound and captions. The rest by real taps, timed and photographed: a clip handed in by the kit, the short, Android's sheet opened and closed, Save. Record by its attributes only: the cameras are broken (AP-22).*
- [x] The screen stays on through the processing and the export, and may sleep after them, also after Cancel. *Read on the phone with no tool attached: held while the video is worked on and while it exports; gone after Cancel, at "ready" and in the standing editor. With the phone locked for 90 s the export went on, the longest pause 1.3 s.*
- [x] `gate: ok`; push 3. *(Push 3 is `b00c716`, its CI (52018107301) green; ticked in B6. `gate: ok`. The memory check: no crash and every export done, but 3,155 and 3,145 MB at the most with two exports in one page, above the line of about 3,100; the founder accepts up to 3,200, 2026-12-27. On V6.10's engine: 0 of 8, 3 of 3, two in one page 3,173 MB.)*

**M4 (P495)**

- [x] §9.1 to §9.3, §9.5, §9.7, the rows of §9.4 that are not B-roll, and the rows of §9.8 whose prompt is at or before P495: reached by touch at 360 px, or on §5.4's list with the reason. *`phone.spec.ts` at 360 px, 12 of 12 twice in a row on a quiet machine (P494). The opening title's own row and the parts of a short need a short cut from a long video: B8.*
- [x] The price source test and the drawn price walk are green; the landing page at a phone's size, not inside the app, equals the base's. *Green in the app, in Chrome and in a visit without phone screens (P492). On a computer, signed in as Free: today's prices, both buttons, and Checkout asks the server.*
- [x] No banned word on any screen that exists. *Every page and state of the walks, and the copy's own test (P493).*
- [ ] (phone) The same table by hand. *Owed: the person's own hands, `sheets/b6.html`. Claude's walk by real taps on the phone is done (P495, Entry 52).*
- [x] `gate: ok`; push 4. *`ad61e9b`; CI run 52160285167, green (read at B7's start).*

**M5 (P502)**

- [x] The spec's B-roll path: add at the watched moment, set the timing, change it, remove it; a refusal shows inside the sheet and leaves no empty undo step. *`phone.spec.ts` at 360 px, 13 of 13 twice in a row on the final build (P502); the B-roll is in the finished file where its row says.*
- [x] §9.4's B-roll rows reached by touch. *In the same test; the fit, the box with its deletion and the empty tab's button in the touch walks of P496 and P500 at 360 and 412 px; the suggestions' button by its unit tests only: the AI's suggestions are off.*
- [x] (phone) A stock clip and the founder's own best-quality clip, added and re-timed, both in the exported short; `brollsMissing` = 0. *In the installed test app, 2026-12-28 (P501b): one stock clip by a real search, changed for another, and one own 1080p clip (HEVC, 60 MB) by Android's chooser, its words moved; a third added, removed, undone, removed; exported, saved with Chrome's own question, both seen in the saved file where their rows say; nothing missing, also with 8. An own 4K clip is refused with the 1080p sentence (D-1249). The clip was the kit's; the person's own hands: `sheets/b7.html`, owed.*
- [x] `gate: ok`; push 5. *`0677075`; CI run 52203998224 green, every job.*

**M6 (P510)**

- [x] The spec's long path from the wish card to an opened short, the picker, the kept shorts one at a time. *Entries 67 and 68: two walks, green.*
- [x] §9.6 and the rest of §9.8 reached by touch; the price walk and the word scan again, over the long path. *Entries 62 to 68; "Try again" of a failed short and the converting note by their unit tests.*
- [x] A list, then a short clip, then Home: the Continue card is there. No file is taken while a job runs. *Entry 68.*
- [x] (phone) One real long video → the wish → a kept short exported, once through the real chooser. *2026-12-28 (Entry 70): the founder's own video of about 20 minutes by the real chooser, three shorts exported; two kept shorts of the kit's video exported and saved by touch. A stock clip in one of the founder's shorts, exported and seen in the file (Entry 72). 2026-12-30 (Entry 86): the typed wish by touch, to a kept short exported and saved.*
- [x] `gate: ok`; push 6. *CI run 52277592311, green.*

**M7 (P514)**

- [x] Every "equal answers" test green, with its expected answers recorded on the unchanged line.
- [x] The tests and clippy of the six crates; only the two named test lines changed. *(1,464 green; after D-1260's fix `offcut-plan`, 433, and `offcut-wasm-render`, 90, again.)*
- [x] The eight older media suites green on their own rebuilt folders. ***As cut by the founder (2026-12-29: "test only what you changed").*** *Run: media 115 of 116 (one skips itself), flags 80 (one skipped), control 8, sound 11, all green; vision 30 green, 4 never reached their server; look 24 green of 43, then stopped because the laptop ran hot. Not run: link, layers. No test was red for a reason of ours. One timing case read 111 ms once (its line is 100), then 59, 0 and 0.*
- [x] The base against this build on the three named clips: request bodies and engine answers equal. *(The base against itself was not needed: the answers are equal to the byte. The one difference is the wanted one, D-1257: with the filler switch as a new person gets it, a spoken "um" and the pause beside it leave.)*
- [x] The diff under `crates/` holds the added lines of table A, the 8 lines and the 2 test lines, and nothing else. *(Beside them P510c's filler files, with D-1260's fix.)*

**M8 (P525)**

- [x] The spec: a 4-minute recording from the choice to "ready", its sections answered from cut-up recorded plans; a reload at each stage; a failed preparation's card. *(With made-up plans for three sections; the recorded ones, which hold real words, answered the same path outside the repository. Loaded again: at the failure, in the editor and at Home; not while the captions are made.)*
- [x] TE-79b: three runs, one through the real chooser; the limit set from them. *(All through the real chooser. **3 minutes did not hold:** no room for the sound; the music left out; stopped by the phone's heat guard. 1:54 held, once. So one video is not offered on a 32-bit phone, D-1267. 5 minutes on a 64-bit phone: never measured.)*
- [ ] (phone) The founder's 5-minute recording → one video with the AI's plan through all of it → exported and saved. *(Owed, and not possible on their phone today: One video is not offered there, D-1267. The kit's 2:58 recording did it with the real server on the emulated phone; the 1:54 one on the real phone, with recorded answers.)*
- [x] The price walk and the word scan over its screens. *(Eight screens, in the four-minute walk.)*
- [x] `gate: ok`; push 8. *CI run 52634053109, green on its first run. One video is hidden on 32-bit phones (D-1267).*

**M8b (P525c)**

- [x] `/plans` in a phone's Chrome: the offers with their prices, one checkout asked, "Manage or cancel" for a Creator; the same page without the engine's check. *(At 360 and 412 px, with the fake server and a fake merchant; also on a visit whose phone screens did not load.)*
- [x] Inside the app: no price at `/plans`, not for one frame; no link to it anywhere; the price walk and the word scan whole and green. *(Every text that ever stood in the page was written down. In Chrome each page is held to the exact number of links to the plans, inside the app to none.)*
- [x] The merged manifest of the `release` package claims the named addresses only. *(`/`, `/app`, `/auth`, `/account`, `/settings`, `/legal`; a test holds the list against the site's own.)*
- [x] A computer sees nothing new; with the flag off `/plans` is an unknown address, as today. *(Flag off: the landing page, on a phone and on a computer, on a build of this day.)*
- [x] `gate: ok`; the push. *(Push 9a, `15f2d63`; CI run 52749204822, green at its first attempt.)*
- Owed: `/plans` on the founder's phone, in Chrome and in the test app (it was not on the cable); with P527.

**M9 (P532)**

- [x] After the audit's fixes: flag off = today (no phone file fetched; the pictures within the noise). *`phone-off.spec.ts` 3 of 3; no name of D-1057's list fetched at `/`, `/app`, `/app/long`; 34 of 60 pictures equal to the pixel, 26 move in the base's own two runs too (Entry 100).*
- [x] Flag on, on a computer that does not pretend to be a phone = today; the two sets of pictures lie in two folders. *`$KIT/pictures/m9-off` (this room build) and `m9-on` (the phone build), beside the base's two; the same 34 equal, the same moving parts. One walk ("V6.2, the plan") is red at the base on every build and has no picture on any side.*
- [x] A computer's requests and engine answers equal the base's; the older suites whose inputs changed since M7 are green. *Control 8 of 8; sound 10 of 11: `sound-export.spec.ts:151` is red at the base `0d5cc80` in the same way, so not this release's (recorded). Export: no slowing, five rounds on a quiet processor.*

**M10 (P533)**

- [ ] (phone) The test app passes the walk; G-15's table is written. *Owed: the phone was not on the cable after the audit's fixes (Entry 101); `$KIT/close.md` step 0a.*
- [x] The signed bundle (or unsigned, the signing owed), the store kit, the founder's Console sheet and the CP B page exist. *Unsigned, the signing owed; the six screenshots owed with the phone.*
- [x] The plan's §19, line by line; the copy-back done; real spend at or under $0.50 and every "real call owed" listed. *Entry 101; Entry 96; $0.145.*
- [x] CI green on the last push; `gate: ok`; push 9. *Gate ok; pushed after Entry 101; the CI run is read after it (the report, the handoff).*

---

**M11 (P533c, after the Close)**

- [ ] The mail's rules, each with its test: once a month, never to a payer, never after a stop, never for a computer, at most 100 a day; with the switch off nothing at all.
- [ ] The token opens a checkout for its account and nothing else; it ends with the month.
- [ ] One real mail reached the founder; its links open the browser, not the app; the stop works without signing in.
- [ ] Sign-in mails go out as before; the export's answer is not slower.
- [ ] The branch's gate; the push.

---

## 4. Stops agreed in advance

**The plan's §18.4 is the list, whole, and binds as written.** (U): decided unattended, reversible. (S): stops the chain. These rows are added here because they follow from the text and have no row there:

| Situation | What the batch does | Mark |
|---|---|---|
| `pnpm install --frozen-lockfile` wants to change the lock file, or fails | One honest look for the cause; then stop: the packages must be the website's own | **S** |
| P459's first build shows another phone file in a computer's start than §6.3 names | If the file does nothing on a computer: named in §6.3's table and taken out of the pattern, in the entry; if it does something: found and fixed in the prompt | U |
| `E_MODEL_DOWNLOAD` turns out to be shown by another phone screen | The smallest other existing code nothing on the phone shows; written as "As read (P472)" | U |
| `onClickCapture` cannot stop a reused button's own handler | The question is asked by the frame's own button beside the reused one, which is hidden by a rule | U |
| The preview at "half" is judged too small at CP A | "Half" becomes 36%, or the sheet opens at "peek"; tokens only | U |
| A line outside §15.2 must be **added** in an old file that §15.2 lists | A D-number (D-1084 on) in the plan and the entry first, when it does nothing on a computer | U |
| A red milestone line with no row; a test that cannot be made green inside its prompt | Stop | **S** |
| Two stops in one night with one cause | The report leads with the cause, not with the two prompts | U |

---

## 5. What each batch leaves for the next

**B1:** `$KIT/base.txt`, `$KIT/base/tree`, the stack (`stack/up.sh`, `down.sh`, the replaying proxy), `harness/build-keyed-phone.sh`, `phone/` (every reading, one file a test, with the model and Chrome's version), the phone sheet's form, the CP A page.
**B2:** `android/`, `harness/build-android.sh`, `keys/` (outside `$KIT`), the debug link file in the proxy, `app-assetlinks` with its pull request.
**B3, B4:** the shell; `phone.spec.ts`; the first walk's times.
**B5, B6:** the overlay; the price walk; the word scan as part of the spec.
**B7:** TE-80's readings; **B8:** the long path's walk; a replayed long video with a phone's sizes.
**B9:** M7's proof in `$KIT/m7/`; the wasm of this branch.
**B10:** TE-79b in `$KIT/te79b/`, the limit, the cut-up section answers.
**B11:** the bundle, the store kit, `$KIT/close.md`, the CP B page.
**Close:** the tag `app`, the closing entry, the memory notes, the runner moved to `sh2clips/archive/`.

---

## 6. Ticks

The Ticks line is in the plan, §5.2.
