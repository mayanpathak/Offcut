# Offcut "App": appimplementation.md (the plan)

**Draft 5, the final draft, 2026-12-25. The three audit rounds are done and worked in (§22, §23, §24). Nothing is built.** Draft 2 added what the founder asked for after draft 1: one edited video of up to 5 minutes, the B-roll button in front, and the rule that the website stays as it is. Draft 3 held audit 1's 113 findings and the founder's four answers after it (AP-18 to AP-21). Draft 4 holds audit 2's 96 findings and its 96 stale sentences: every older sentence that a later decision replaced is rewritten where it stands, so the plan reads the same in every place; the engine's changed lines are pinned (8 lines in 3 files); every old file's change has its exact path and line (§15.2); the build is 77 prompts in 11 batches. Draft 5 holds audit 3's 59 findings: no blocker, 23 major, most of them in how the phone's page handles one video, in what day 1 needs before it can start, and in the size of the row under the video.

`TS`, `PS`, `BP` are the specs (`docs/technicalspec.md`, `docs/product.md`, `docs/buildplan.md`). The record of this release is its own file, `docs/app/appchangelog.md` (**App CL**), from Entry 1, so that it never collides with `docs/v6/v6changelog.md` while V6.9 closes and V6.10 starts. Companion documents: `docs/app/appbuildplan.md`, `docs/app/coding-promptsapp.md`, `docs/app/experiments.md`, and the session runner outside the repo.

Numbers this release owns: decisions **D-980 to D-1089** (D-1084 and D-1085 taken in P460, D-1086 and D-1087 in P476, D-1088 and D-1089 at B3's start, D-1090 in B3's phone test, D-1091 to D-1094 in B4, D-1095 to D-1099 in B5; what comes later takes **D-1230 to D-1259**, then **D-1260 to D-1299** (the founder, 2026-12-28: no document of this release or of V6.11 used them): V6.10 has D-1100 to D-1160, and V6.11's plan has D-1160 to D-1229. D-1170 to D-1199, named here before, was never used); the founder's answers **AP-1 to AP-29**; declared changes **DC-73 to DC-85**; experiments **TE-73 to TE-80** (TE-79 has parts a and b); speed line **G-15**; prompts **P457 to P533**; milestones **M0 to M10**; batches **B1 to B11**, then the **Close**. Version 1.1 is not planned here; §13 lists what waits for it.

How to read it:

- **read** means the planner or an auditor opened the code or ran the command on 2026-12-25.
- **mapped** means a read-only search of the code reported it that day, with file and line, and the planner did not open it. The audits open every **mapped** fact a decision rests on.
- **(web)** means a fact about Android, Chrome or Google Play taken from the web that day; §11.5 names the source. Every one that a design rests on is also measured on the phone in B1 or B2.
- **(assumption)** means nobody has measured it yet; a prompt measures it.
- **(U)** means the agent decides it while building and writes it in the changelog.
- **(S)** means the build stops and asks.
- **(AP-n)** names the founder's answer that decided it.

---

## 0. Contents

1 Scope · 1A Preconditions · 2 Decisions · 3 Dependencies and environment · 4 File tree · 5 Build order · 6 Contracts · 7 The phone's look in numbers · 8 Screen by screen · 9 Every control of the website, and where it is on the phone · 10 Phone video: HEVC and HDR · 11 The Android wrapper and the store · 12 Copy (drafts) · 13 What waits for 1.1, and why · 14 Tests · 15 Safety: how nothing breaks · 16 Experiments · 17 Risks · 18 Founder answers, open questions, checkpoints · 19 Exit checklist · 20 Copy-back · 21 Hand-over · 22 Audit 1: what became of each finding · 23 Audit 2: what became of each finding · 24 Audit 3: what became of each finding

---

## 1. Scope

### 1.1 Where we stand

Offcut refuses every phone. The first capability check answers `UNSUPPORTED_MOBILE` when the browser says it is a mobile device, and the page shows "Offcut does not work on phones and tablets yet." (**mapped**: `web/src/platform/capability.ts:265,314`, `web/src/copy/messages.ts:254`). Nothing in the page is made for a phone:

- The editor's layout is a preview beside a 320 px panel. At 360 px of width about 40 px is left for the preview, and what overflows cannot be scrolled to (**mapped**: `ui/styles/editor.module.css:14,23-30`).
- Touching the preview does nothing: a press is ignored unless a mouse hover found something first (**mapped**: `PreviewGestures.tsx:184-191`, the mapper's reading, not run).
- A word's menu, every reason why a button is disabled, and the frame-by-frame step are reached by hover or by keys only.
- A phone's own recordings are mostly refused: HDR by rule (`REJECT_HDR`), and any HEVC clip of 90 seconds or less before HDR is even looked at (**mapped**: `web/src/workers/media.worker.ts:330-335`, `crates/offcut-mp4/src/route.rs:225-227`).
- A finished short is a browser download. There is no share sheet, no record button, no app icon, no Play Store app.

Two things already suit a phone. The panel's contents are built for a 320 px column, which is a phone's width. And the long path is one scrolling column of at most 640 px with checkpoints, a resume after a reload and "choose the same file again" (**mapped**: `LongLayout.tsx`, `continue-source.ts:39-111`).

The founder's goal for this release: **a proper Android app in seven days (AP-17, AP-20), that looks and feels like an app, with everything the website does** (AP-2, AP-3, AP-9).

### 1.2 In this release

1. **The phone is measured first.** On the founder's own phone, by USB: does the engine start, how fast is it, what happens to phone video, what happens when the person leaves the app, does the wrapper open (TE-73 to TE-76 and TE-79a on day 1; TE-77 with the wrapper on day 1 to 2). They end knowing whether any design has to change.
2. **Phones are let in,** behind one flag, `phone`, for Android phones only. Everything else about the gate stays.
3. **A phone shell:** a home screen with **Record** and **Choose a video**, an app bar, sheets that come up from the bottom, the Android back gesture, safe areas, touch-sized controls. New files; the website's desktop layout is not touched.
4. **Record.** One tap opens the phone's own camera; the video comes back into Offcut (AP-4).
5. **A recording becomes a postable short** on the phone: captions, style, pauses cut, music, sound effects, visuals, B-roll, framing, export. Every control of the website's editor, reachable by touch (§9).
6. **B-roll in front (AP-15).** A B-roll button under the video, always visible: stock or the person's own clip, placed at the moment being watched, with a start and an end the person sets and can change later. One person talking gets boring without pictures; this is the release's priority among the controls.
7. **A long video becomes several shorts** on the phone: the wish card with its typed line (AP-5), the list, "Ask for more shorts", the hand picker, export of the kept shorts.
8. **One video, up to 5 minutes (AP-13, AP-14).** A recording of 90 seconds to 5 minutes asks "One video or shorts?". One video is the whole recording as one edit, with the AI's plan made section by section. In the app only.
9. **Phone video is accepted:** HEVC, and HDR by the route TE-74 and the founder's eye choose (AP-3, §10).
10. **Save and share.** A finished short is saved to the phone or sent to Instagram, YouTube, TikTok or WhatsApp through Android's share sheet.
11. **Sign-in only** (AP-1): no price and no buy button anywhere in the app, and none inside the product on any Android phone. Whoever paid on the website signs in and has their plan.
12. **The Android app:** a Play Store package with its own icon and splash that opens the site full screen with no address bar. A test variant is on the founder's phone by USB from day 1; the signed bundle is built on day 7; it is uploaded for testers at the Close (D-1045, D-1064).
13. **The store kit:** listing words, screenshots taken on the phone, the data-safety answers, the steps for the Play Console, written for the founder.

**The website does not break (AP-13: "the website should not break at any cost").** Every one of the thirteen is for the app. A computer, with the flag off or on, gets today's page, sends today's requests and gets today's answers from the engine; §15.1 proves it three ways. Three things do change for the website, and §1.5 says each plainly: the engine's code gains 8 changed lines for every device (DC-83; they are in every build, not behind the flag; its answers for anything up to 90 seconds do not change); one new static file goes live (DC-79); and with the flag on, an Android phone in its ordinary Chrome is let into the product.

### 1.3 Not in this release

| Left out | Why | Where it goes |
|---|---|---|
| The YouTube link box and the helper | AP-6. The helper is a Windows program; the page already hides the link box off Windows (**read**: `usecases/link-page.ts:9`, `linksWorkHere`) | Not planned for the phone |
| Chat editing | AP-5 and V6.9's AB-31: typed words only choose clips | The agent editor, after launch |
| **16:9 output** | AP-13: "16:9 can wait for the next release". The picture's size is fixed at 1080 x 1920 inside the layout engine, in about 20 files; a wide layout has to be designed for all 11 caption styles and every card (**mapped**: `crates/offcut-scene/src/safe_area.rs:10-23`, `styles.rs`) | The release after this one, planned by itself |
| **Heavier effects from the AI** | AP-16: more, inside today's rules; version 1.1. The prompt is on the server, so an app-only wording needs a server change, and the result must be judged on before-and-after shorts | 1.1 |
| **One video longer than 5 minutes** | AP-13: 5 minutes first. Above about 7 minutes the file reader, the file's header and the music fit break (**mapped**: `sample_table.rs:14`, `mux.rs:18`, `music_fit.rs`) | 1.1 or later |
| **B-roll placed by the AI; B-roll at a free time** | The founder switched the first off ("Keep it off", V6.8) and chose word-snapped timings (AP-15); Pixabay does not allow automatic placing without its written word | Not planned |
| **The B-roll button, one video, HDR, sign-in rules on the website** | AP-13: nothing on the website changes | Each could follow later behind its own flag |
| Buying inside the app (Google Play billing), and a "buy on the website" button | AP-1. Google keeps about 15% and it needs server work and a Play merchant account (In version 1 a person pays on the website, in the phone's own browser: `/plans`, AP-27, §6.8c.) | 1.1, if the founder wants it; the programmes are in §11.5 O |
| "Share to Offcut" from the gallery | Needs a web manifest, a service worker and a change to the site's security header (§2, D-1005) | 1.1 |
| A notification when the short is ready | Needs a service worker and Android's notification permission | 1.1 |
| Rendering while the app is in the background | Only a native app with a foreground service can promise it. Version 1 keeps the screen awake and says "Keep Offcut open" | A native shell, if demand shows |
| Our own camera screen, a teleprompter | AP-4: the phone's camera films better than a browser camera | Later, if asked |
| Continuing a single clip after Android closed the app | The clip path has no resume (`start-app.ts:120`, "V7: restoreClip()"). The long path has one and keeps it | 1.1, if TE-75 shows it happens often |
| iPhones, tablets, landscape | One device class in one week. iPhones stay refused as today; tablets get the desktop page as today | Later |
| HDR and short HEVC clips on computers | Not measured there; requirement 1 keeps the computer as it is | 1.1, after one measurement on D1 |
| Prices inside the product in a phone's ordinary Chrome | Version 1 shows no price inside the product (`/app`, the account, the dialogs) on any Android phone, in the app or in Chrome: that is always safe for Google's rule. The landing page keeps its price cards in ordinary Chrome and loses them only inside the app (D-1051) **Changed by AP-27:** one page has prices there, `/plans` (§6.8c); the rest stays without | `/plans` in B10b; anything more in 1.1 |
| On-device transcription on a phone | The speech model is a 215 MB download and needs about 1.46 GB of memory (**mapped**: `docs/technicalspec.md` about 4405-4420) | Not planned |
| Any server change | The app is the production site; the server sees one origin (**mapped**: `server/src/config.rs`, `auth/session.rs:66-77`). One video's plan is asked in sections of ordinary size, so the server sees ordinary requests (D-1018) | None in the release itself. **AP-27:** the limit email is one, after the merge, as its own batch B12 |
| The public Play listing itself | Google's rule, not ours: a personal account made after November 2023 runs a closed test with 12 testers for 14 days first (**web**) | The Close starts the test; the listing follows it |

### 1.4 What a person sees (flag on, on an Android phone)

- **Opening the app:** a splash with the Offcut mark, then the home screen. No address bar, the status bar in the app's own colour.
- **Home:** two large buttons, **Record** and **Choose a video**. Under them, "Continue" if a video is in work, and the month's counter. An account button in the corner.
- **The first time,** before a video is taken: a short sign-in (email, then a link in their mail that opens the app again).
- **Record** opens the phone's camera. After "OK" the video is in Offcut and work starts by itself.
- **A video of up to 90 seconds** goes to the editor: the video on top, five tabs under it (Captions, Style, Visuals, Framing, Cuts), the tab's controls in a sheet that can be pulled up or pushed down. **Export** is in the app bar.
- **Under the video, always:** a **B-roll** button. A tap asks "Stock or My clips", then where it starts and ends, in words of the transcript. It can be changed later from the Visuals tab.
- **A video of 90 seconds to 5 minutes** asks first: **One video** (the whole recording, edited as one) or **Shorts**.
- **A longer video** asks "What do you want from this video?" (the wish card), then shows the list of shorts. Tapping one opens it in the same editor.
- **When a short is exported:** "Your short is ready", with **Share** and **Save to phone**.
- **Everywhere:** the back gesture goes one step back; a sheet closes first. Nothing needs a hover, a right-click or a keyboard.
- **No price, no "upgrade", no checkout.** When a free limit is reached the app says what is used up and when it resets.

### 1.5 Honest expectation

- **It is slower than a computer and it warms the phone.** My estimate from 2026-12-13 for a strong mid-range phone, not measured: a 60-second short exports in about 1 to 2 minutes; a 45-minute video gives its first short after about 8 to 15 minutes. TE-73 and TE-78 replace these with the founder's phone's own numbers.
- **The app must stay open while it works.** If the person switches to another app or locks the screen, Android may pause or close the page (**web**: Chrome freezes a hidden page after one minute; measured in TE-75). The screen is kept awake, and the app says so in plain words. A long video picks up where it stopped; a single clip starts again.
- **Some Samsung phones cannot run it yet.** Chrome blocks the engine's graphics (WebGPU) on Samsung's own Xclipse chips today (**web**, Chromium's source, 2026-12-25). Named models as sold in India: Galaxy S24, S24+, S24 FE, S25 FE, S26, S26+, A55, A56, A57. On those phones the app shows "not supported yet" until Chrome supports the chip. The Play listing can leave those devices out (to verify at the Close). Galaxy phones with Qualcomm or ARM graphics work from Android 12. **The founder's own phone is one of those:** a Galaxy M13 5G with ARM (Mali) graphics, and its Chrome has working WebGPU (read from the founder's screenshots, 2026-12-25; D-1048).
- **The test phone is a low-end phone, and that is useful and risky.** What works on it works on most phones. But its checks at the gate may be tight, its exports will be slow, and the 5-minute video's memory is at real risk on it. TE-73 and TE-79a measure all three on day 1; if five minutes does not hold, AP-20's rule stands and one video moves to 1.1. It probably cannot film HDR itself, so the HDR test clips need another source (§18.3).
- **HDR is converted to normal colour, if it looks right.** A short made from an HDR recording will look a little different from the phone's own player. The founder judges it on real clips (TE-74, CP A). If Chrome's conversion (route A) does not look right, HDR stays refused in version 1, with words that say how to film without it, and moves to 1.1 (AP-7). This matters more than it sounds: the Galaxy S25 family films HDR by default.
- **What you hold on day 7.** On day 7 the app on your phone is the test variant. It works only while the phone is on the cable to this computer. The app that works on its own, the internal testers and the closed test come at the Close. The Close of the app comes after V6.9's Close, because the app needs V6.9's wish card switched on (D-986). The public listing follows Google's 14 days (§1.3, last row).
- **The app is the website in a wrapper.** That is why it fits in a week and why a website deploy updates it without a store upload. It also means the app needs the phone's Chrome: the wrapper always opens Chrome, and a phone where Chrome is missing or switched off gets a small "App Unavailable" message from the wrapper's own library (§11.4).
- **Three things change for the website, and none can be seen on a computer.**
  1. **The engine gains 8 changed lines, in every build.** They are not behind the `phone` flag, and switching the flag off does not take them out. They are written so that the answer is the same for anything up to 90 seconds, and tests hold them there (§15.1). Their roll-back is one revert commit and a deploy, not a switch.
  2. **The engine's version changes with this release,** so an export a computer has already kept is rendered once more the next time it is asked for. That happens with every engine release.
  3. **One new static file goes live,** `/.well-known/assetlinks.json`, by two small merges to `main` that the founder does (one early, one at the Close). Each merge deploys the server and the site, the small early one too.
  And with the flag on: an Android phone in its ordinary Chrome is let into `/app` with the phone's screens and sees no price inside the product. The landing page there stays exactly as today, price cards included; it loses them only inside the app (D-1051).
- **A 5-minute video is heavy for a phone.** Its export is about 9,000 pictures: my estimate, not measured, is 5 to 10 minutes with the app open, and a failure starts it again from the beginning. The file is about 150 MB at 720p and 300 MB at 1080p, too large to share directly, so it is saved and shared from the gallery. The sound alone takes about 3.4 times the memory it takes today. TE-79a estimates all of it on day 1 from a 90-second run; TE-79b measures it on day 6 on the real path (P521), after the engine and the sections are built and before the five-minute editor and export screens (P522 to P524). The limit is lowered if the phone does not hold 5 minutes.
- **One video's plan costs one styling a section,** about four for 5 minutes, of the month's 40 (Free) or 300 (Creator). The app says the number before it starts.
- **The B-roll a person adds snaps to words** (AP-15), is between 0.8 and 8 seconds long, shows over the whole picture and carries no sound of its own, as today (**mapped**: `crates/offcut-scene/src/layers/config.rs:28-61`).
- **Seven days (AP-17, AP-20).** Day 7 ships the full main path: record, B-roll, long video, shorts, captions, music, pauses, transitions, export, share. **One video is the first to move to 1.1:** if M8 is not green at the end of day 6, the choice is hidden (D-1044). If time runs short elsewhere, §5.4's list says what is hidden on the phone until 1.1, in order. Nothing ships half-working.
- **The size:** 77 prompts in 11 batches, in seven days, the computer running day and night where it can. V6.9 was 39 prompts in 6 batches, in about 28 hours of running.
- **What is lost on the phone against the website:** kept shorts are saved one at a time (no folder, no "Save all"; DC-85). The YouTube link and the helper are left out by your word (AP-6).
- **With the app installed, a tap on any Offcut link on that phone opens the app, not Chrome.** A personal Play account may show your legal name on the listing (not confirmed; read in the Console before the listing is filled).
- **Google's reviewers must be able to sign in.** Their written rule asks for sign-in details that work at any time and need no one-time link. Ours is a one-time link, so a small way in for one review account is needed before the public listing, or the review may refuse the app. It is your choice at the Close (§18.3); internal testing does not need it.
- **Your hands.** Day 1 needs about 2 hours of your hands, spread over about 4 hours near the phone: six clips filmed, the phone's settings, the camera tries, the shares, the key, CP A, one small merge, the Play account. Later days need 10 to 20 minutes with the phone (the days with your own clips and the five-minute runs, and day 7, can reach 30 to 60). Every prompt that runs on the real phone needs it on the cable, awake and unlocked (D-1046).

### 1.6 The founder's requirements, which bind every prompt

1. **Nothing that works is compromised; the website does not break at any cost (AP-13).** With the flag off the product is today's, and with the flag on a computer still gets today's page, today's requests and today's answers. All of it is proven (§15.1). What does change for the website is named in §1.5 and kept neutral by tests.
2. **Slow and safe beats fast, inside the seven days.** A prompt that grows too large is split. What does not fit is cut by §5.4's list, never rushed.
3. **Test only what is being written, once** (§14).
4. **Nothing is built before its base** (§5): the phone is measured before screens are drawn; the engine is proven on computers before one video is built on it.
5. **Speed does not get worse on computers, and a failure of something new falls back:** to today's behaviour on a computer, to a clear message on a phone.
6. **Do not doctor the code.** New behaviour goes in new files. An old file gets added lines only; each of the few lines that must change is named in §15.2 first, with its text before and after.
7. **Do not build what brings little.** What this plan does not name is left out.
8. **It must look like a proper app (AP-9).** Every screen is checked at 360 px on the real phone; the founder sees the look on day 1 (CP A) and the whole app on day 7 (CP B).
9. **Real spend is at most $0.50** for the whole release (transcription and AI calls made from the phone while testing), by the kit's ledger; everything else replays saved answers. *(The founder confirms the figure at B1's pre-flight, §18.3.)*

---

## 1A. Preconditions

| # | Condition | State |
|---|---|---|
| 1 | The branch | **read**: `app-build` exists, from `origin/main` = `29a8993`, as a git worktree in `C:/Users/Mayan/Desktop/sh2clips/offcut-app`. The folder `offcut` stays on `v6.9-build` for V6.9's Close. **read**: the new folder is bare: no `node_modules`, no `target/`, no built wasm, no `.env`, no `fixtures/.cache`; Setup makes it ready (D-1076) |
| 2 | V6.9's Close | Begun: its merge is on `main` (`29a8993` is pull request #39's merge). The meter, the flag `shorts_control` (**read**: not in `OFFCUT_FEATURES_ON`), the live checks and the tag are still to come. The build does not wait for it. `phone` needs `shorts_control` (D-986), so the app's Close comes after V6.9's Close |
| 3 | The founder's phone, by USB (AP-8) | **Read from the founder's screenshots, 2026-12-25:** a Samsung Galaxy M13 5G (model SM-M136B), Android 14, One UI 6.1, Chrome 158, ARM Mali graphics; WebGPU works in the page and in workers (D-1048). It has 6 GB of memory (3.5 GB in use when read) and about 41 GB of free storage. **read**: no phone was attached on 2026-12-25 (`adb devices` empty). Needed at B1's start, with "USB debugging" on and Auto Blocker off |
| 4 | Java and the Android SDK | **read**: Java 24 on the path and `JAVA_HOME` empty; Android Studio's own Java 21.0.7 at `C:/Program Files/Android/Android Studio/jbr`; SDK at `%LOCALAPPDATA%/Android/Sdk` with build-tools 35.0.0 and 36.0.0, platform `android-36`, `adb` (not on the path) and the emulator; Gradle 8.13 and the Android Gradle plugin 8.13.0 already in this computer's cache; the wrapper files in an existing local project (`C:/Users/Mayan/AndroidStudioProjects/mynativeapp`). What is left to download: `androidbrowserhelper` 2.8.0 and what it pulls (AndroidX, Guava, Kotlin's libraries), and the Android plugin's own `aapt2` and lint tool. The founder's yes is asked at B1's pre-flight (D-1064) |
| 5 | A Play Console account | None yet (AP-11). Started on day 1 (§18.3): $25, once, and Google verifies the account before any upload. Without it the app still installs on the founder's phone by USB; testers wait |
| 6 | Twelve people for Google's closed test | Owed by the founder before the Close, if the account is a new personal one |
| 7 | Six short videos for TE-74 (back and front camera, HDR on and off, 1080p and the phone's highest quality) | Owed at B1's pre-flight; the list of what to film is in `experiments.md`. This phone probably cannot film 10-bit HDR, so the two HDR clips come from another phone (§18.3) |
| 8 | The kit of V6.9 (`C:/Users/Mayan/v6.9-review/kit/`): the local API (8080), the proxy (4180), the replay folders, the ledger | **mapped** (memory of 2026-12-25). Setup copies what the app uses into `$KIT` = `C:/Users/Mayan/app-review/kit/` |
| 9 | DeepSeek and transcription credit | About $1.55 of DeepSeek credit after V6.9 (the founder's reading, 2026-12-25). The release spends at most $0.50 |

**Read, mapped or found on the web, and used below:**

- **Flags are fixed when the site is built** (**mapped**: `web/vite.config.ts:107`, `config/features.ts`). The live list is the GitHub variable `OFFCUT_FEATURES_ON`; **read** 2026-12-25: `long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision,finished_look,music,link_source,layers,stock_broll`. `cloud_transcribe` is on by default. One build serves every device, so "this is a phone" must be decided while the page runs.
- **The capability check** runs eleven checks side by side and reports the first failure in a fixed order: mobile, WebCodecs, threads (cross-origin isolation), SIMD, storage, memory (at least 4 GB reported), WebGPU adapter, H.264 decode, H.264 encode at 1080x1920, AAC decode, AAC encode (**mapped**: `capability.ts:262-339`). No flag or hook can skip a check today. Tests give it a fake probe.
- **The real GPU device is opened later, with the default limits and no features** (**mapped**: `crates/offcut-render/src/gpu.rs:99-117`). A phone can pass the gate and fail there. TE-73 reads the phone's limits.
- **A clip with no signed-in person, or with "On this device" chosen, takes the on-device speech path and needs the 215 MB model** (**mapped**: `usecases/run-pipeline.ts:127-136`, `chooseMode`). A session still being restored counts as signed out.
- **Frames reach the GPU through one call,** `copy_external_image_to_texture` into an 8-bit sRGB texture, in preview and export alike; "No colour is converted" by Offcut (**mapped**: `crates/offcut-render/src/video_pass.rs:177-207,31`, `shaders/video.wgsl`). So Chrome alone turns an HDR frame into normal colour. The one measurement on record used a synthetic file and another path, and found nearly half of the colour values pushed to zero (**mapped**: `docs/v6.1/experiments.md`, TE-21).
- **HDR is refused in three literal places** (`hdr_ok: false` at `usecases/import-clip.ts:198`, `:214`, `usecases/import-source.ts:64`) and found by one sign only: a `colr` box with transfer 16 or 18 (`crates/offcut-mp4/src/colr.rs:58-64`). The route already takes `hdr_ok` as an argument, so no Rust line needs to change. B-roll has its own refusal (`workers/asset.worker.ts:25,129-131,155-157`).
- **A converter exists** that decodes a video and writes H.264 (`workers/media/convert.ts:164-267`), used for AV1 and VP9 only (`crates/offcut-mp4/src/convert_codec.rs:68-86`).
- **Rotation and variable frame rate are handled** (`crates/offcut-mp4/src/probe.rs:112-161`, `video_pass.rs:123-141`): phones film both.
- **The AAC encoder's start delay is taken as zero,** "the Windows encoder on D1; no other was measured" (`workers/render/encoders.ts:53-60`). A different delay on Android would move the sound against the picture in every export. TE-76 measures it; version 1 does not correct it (D-1011).
- **The wake lock is taken only while a long video is read and transcribed,** through the existing `holdAwake(onLost)` (`platform/wake-lock.ts:22`; `run-source-pipeline.ts:350-358`), and it is let go when that stage settles (`:173`); the later stages hold none. The clip path and every export hold none (**mapped**, and read again in audit 2).
- **Export hands over the file through one optional argument,** `deliver: (file: File) => Promise<void>` (`usecases/start-export.ts:248-254,434-440,527`); today's is a blob address and `<a download>` (`:216-228`). Several shorts use a folder picker where it exists, else one tap per short (`usecases/export-delivery.ts:34-66`).
- **A long video is read in place and lives only in the page's memory; a single clip is copied into the device store in 4 MiB pieces** (`workers/media/file-random-access.ts:24-81`, `workers/media/import.ts:43-69`). "The same file again" compares the size and a hash of the first 4 MiB (`continue-source.ts:173-198`).
- **Sign-in is an emailed link only.** The link is `{APP_ORIGIN}/auth/callback?token=…`, lives 15 minutes, works once, and signs in whichever browser opens it. The asking tab hears of it only inside the same browser (**mapped**: `server/src/auth/mod.rs:35-95`, `AuthCallbackPage.tsx`, `platform/broadcast.ts`). The words say "Open it on this computer, in this browser." (`messages.ts:304`).
- **All paying goes through two functions:** `usecases/start-checkout.ts:18` and `usecases/open-billing-portal.ts:11`. Five files read `PRICES_USD` (**read**, audit 2): `UpgradePrompt.tsx:55-76`, `AllowanceLine.tsx:85-95`, `SignInDialog.tsx:118` (a `<p>` inside `EmailEntry`, also on the sign-in return page), `ui/landing/Pricing.tsx:34`, `:56`, `AccountPage.tsx:212-232`.
- **The production headers** are in `web/vercel.json`: cross-origin isolation, a strict content policy with no `manifest-src`, and `Permissions-Policy: camera=(), microphone=()`. That policy stops a camera inside the page; a file chooser that opens the camera app should be unaffected (**assumption**, tried in TE-75). Any address but `api/`, `assets/`, `ort/` is rewritten to `index.html` unless a real file is there (**mapped**; `robots.txt` and `og.png` already rely on it).
- **`check-file-tree.mjs`** wants a TS §5 row for every new file under `crates/ server/ web/ scripts/ verify/ corpus/ bench/ .github/`, and no source file over 700 lines. `android/` is not a checked root (**mapped**). **`check-hosts.mjs`** fails on any web address in the built page that is not on its list.
- **The import rules:** a component may import `usecases`, `state`, `copy`, `config`, not `platform`; `state` imports nothing but `gen`; a use case may not import `copy` (**mapped**: `web/eslint.config.js`, `eslint.layers.js`).
- **Files with almost no room** (700 lines): `web/eslint.config.js` 700 (**read**), `messages.ts` 699, `start-export.ts` 697 (**read**), `media.worker.ts` 694 (**read**), `workers/protocol.ts` 692 (**read**). No line is added to the first two. `start-export.ts` gains two (699), `media.worker.ts` one (695), `protocol.ts` one (693); §15.2 names each.
- **A video over 90 seconds already works, as a source of shorts.** The long path has no shortest length; it reads the file in place, sends the sound for captions in 90-second windows, keeps checkpoints and resumes (**mapped**: `route.rs`, `transcribe-source.ts`, `captions-windows.ts`, `continue-source.ts`). What does not exist is one edit longer than 90 seconds: a short's parts may add up to `MAX_SHORT_DURATION`, 90,000 ms, checked where a short is put together (**read**: `crates/offcut-types/src/assembly.rs:183-191`, `limits.rs:28`), and the hand pick's longest is the same number (**read**: `crates/offcut-plan/src/shorts_pick.rs:21`).
- **The server's `/plan` refuses a clip longer than 90 seconds and a body over 64 kB** (**read**: `server/src/plan/route.rs:42`, `:115-117`). A plan's items are tied to ranges of words, not to times (**read**: `crates/offcut-types/src/plan.rs:93-101`), and the request carries the words with their times, the sentences and the length (**read**: `crates/offcut-api-types/src/plan.rs:31-57`). So a long transcript can be asked in sections, each an ordinary request, and the answers joined by shifting word places.
- **The plan's caps are for a whole clip, whatever its length:** 8 zooms, 6 emoji, 4 transitions and so on, each a `max_per_clip` in the catalog (**read**: `crates/offcut-plan/src/catalog.rs:91-112`); the validator takes them with a `PlanConfig` that the page's engine fills with its default (**read**: `validate.rs:124-129`, `offcut-wasm-render/src/cuts_api.rs:159`). One visual may start in any 2.5 seconds (**mapped**: `validate.rs:357`).
- **At 5 minutes three things that break later still hold** (**mapped**, the planner's arithmetic): the clip reader's 20,000 samples (48 kHz sound for 426 s, 60 fps pictures for 333 s: `crates/offcut-mp4/src/sample_table.rs:14`); the exported file's header reserve of 256 KiB (`mux.rs:18`; about 104 kB needed at 302.5 s, 177 kB if every frame were reordered; it overflows near 7.5 minutes, so nothing there changes: audit 2); the music's fit, which stretches a 75-second track to about 320 s before it falls back to a plain loop (`crates/offcut-dsp/src/music_fit.rs`).
- **The whole sound of a clip is held in memory, in several buffers at once** (**mapped**: `workers/audio.worker.ts:36-42`): 57.6 MB a buffer at 5 minutes of 48 kHz mono, against 17 MB at 90 s; about 460 to 520 MB while the sound is mixed (counted from the code, not measured: D-1042). TE-79b reads the peak on the phone.
- **B-roll today** (**mapped**): one is tied to a half-open range of words, `BrollAt::Words{start,end}`, the only kind (`crates/offcut-types/src/broll.rs:43-46`); its time follows from the words through the cuts (`crates/offcut-scene/src/layers/place.rs:55-61`). A person adds one only from a word's "⋯" menu, `brollHere(word)`, which takes the word's clause, at least 1.2 s and at most 4 s (`usecases/edit-broll.ts:24-112`). No use case writes a new range afterwards. A person's B-roll may be 0.8 to 8 s, never overlapping, at most 12 in a video (`layers/config.rs:28-61`). The picker is mounted only inside the Captions tab and the B-roll rows (`CaptionEditor.tsx:361-365`, `BrollRows.tsx:121-125`); with no B-roll yet the Visuals tab shows nothing (`BrollRows.tsx:126-132`). Stock is Pixabay through the server: sign-in needed, 20 searches a minute and 200 a day a person; the live check measured about one fresh search every 10 seconds for the whole server (V6 CL Entry 460). The AI's own placing is built and switched off (`usecases/broll-ask.ts:8`).
- **CI's main job deletes the Android SDK** from its machine to free disk space (**mapped**: `ci.yml`, "Free disk space"). The wrapper is built on this computer, not in CI.
- **Sizes:** `web/src/ui` is 13,917 lines of components and 5,757 of styles; a phone downloads about 6.5 MB of engine before the first video (**mapped**).

*(The web facts about Android, Chrome and Google Play are gathered in §11.5 with their sources.)*

---

## 2. Decisions

Every decision reads as it stands today. §2.6 and §2.7 are the records of the two audits: where an audit changed an older decision, the older text was rewritten in place and the record names it.

### 2.1 Process

- **D-980. A named release, `app`.** Branch `app-build`, folder `sh2clips/offcut-app` (a git worktree, so the `offcut` folder is free for V6.9's Close and for V6.10), flag `phone`, gate `scripts/app-gate.sh`, tag `app` at the founder's word, its own changelog `docs/app/appchangelog.md`. The kit is `C:/Users/Mayan/app-review/kit/`, outside the repo.
- **D-981. Eleven batches in seven days (AP-7, AP-17, AP-20, D-1069).** B1 measures the phone, B2 makes the wrapper, B3 and B4 make a recording into a shared short, B5 and B6 give every control and take every price away, B7 puts B-roll in front, B8 does the long video, B9 changes the engine and proves it on computers, B10 makes one video of up to 5 minutes, B11 makes the package, audits and proves the website unchanged. One video is the first thing to move to 1.1 if it slips (D-1044).
- **D-982. The phone is measured before anything is drawn.** TE-73 to TE-76 and TE-79a run in B1, TE-77 in B2, on the founder's phone, before the first phone screen is built in B3. Each has its line and its fallback written before it runs (§16). A result that sinks a design is known on day 1.
- **D-983. No server change. In the engine: added functions, and 8 named changed lines (AP-18).** The app is the production origin, so the server sees nothing new, and one video's plan is asked in ordinary-sized sections (D-1018). The founder allowed a few existing engine lines to change so that one video is continuous; D-1017 names the 8, each is written to answer the same for anything up to 90 seconds, and each has a test that says so. Everything else in Rust is added.
- **D-984. One audit before the merge,** by a fresh agent that reads the code (P530), and three rounds of this plan before the prompts are written (AP-12), each by fresh agents that read the code; §22, §23 and §24 say what became of every finding.

### 2.2 Design: the phone inside the website

- **D-985. The app is a Trusted Web Activity:** a small Android package that opens `https://offcut-one.vercel.app/app` full screen in the phone's Chrome, with no address bar once Android has checked that the site and the package belong together (§11). One website build serves computers, a phone's browser and the app.
- **D-986. One flag, `phone`.** It needs ten others: `high_res` (the route that knows HEVC and 4K), `director`, `long_video`, `cuts`, `finished_look`, `music`, `cloud_transcribe`, `shorts_control` (the wish card and the picker of the long path), `layers` and `stock_broll` (the B-roll button). `cloud_transcribe` defaults on (**assumption**: it can be named as a dependency all the same; if not, the phone's boot checks it and refuses with words). So the Close turns `phone` on only after V6.9's Close turned `shorts_control` on.
- **D-987. "Phone mode" is decided while the page runs, once, before the first picture is drawn** (D-1027, D-1050): the flag is on, the browser says `mobile`, the platform is Android, and this visit carries no "denied" mark. Otherwise nothing of the phone is loaded. So with the flag on: a computer, a tablet and an iPhone behave exactly as today. A computer whose developer tools pretend to be an Android phone counts as a phone; the proofs say "a computer that does not pretend to be a phone".
- **D-988. The gate lets an Android phone through the first check and nothing else.** Memory, WebGPU, the codecs, storage and isolation are checked as today, and a phone that fails one sees today's page with today's reason. `capability.ts:265` is the one line that changes; it reads `phoneAllowed()` (D-1028). A second line (`:26`, the wait of each check) changes only if TE-73 shows a cold phone misses the 2 seconds (§15.2).
- **D-989. The phone shell reuses the panels.** The editor's panel components were made for a 320 px column, so on the phone they sit unchanged inside a bottom sheet. New files give the frame around them (home, app bar, sheet, tab bar, export screen, account). Where a desktop component cannot work by touch, a phone component stands in for it (§9 names each). Touch sizes come from blocks of rules appended to the existing style files, every selector beginning with `:global([data-device="phone"])`, so they do nothing on a computer. About 400 lines of logic that is private to desktop files (`TopBar`, `SidePanel`) are copied into the phone's files; a later desktop change does not reach them (§17).
- **D-990. The site's `index.html` and `vercel.json` do not change.** In phone mode the phone's root sets `data-device="phone"` on `<html>` (`document.documentElement`: the pull-down rule of D-1035 works only there) and rewrites the viewport tag (`viewport-fit=cover, interactive-widget=resizes-content`) from script. Both are on only while the address is not the landing page `/`, so a phone's ordinary Chrome draws the landing page exactly as today (D-1051). The status bar's and navigation bar's colours come from the Android package.
- **D-991. Back is the browser's history.** Home, work, list, editor and export are history entries; states that share an address are entries the phone pushes itself (D-1034). An open sheet adds one entry and closes on back. Back never leaves a running export, and never deletes a clip, without its question.
- **D-992. One way in for both lengths.** Record and Choose a video both hand the file to the long page's intake. The hand-over of a file of 90 seconds or less to the clip editor is done by `phone-intake.ts` itself, because the desktop pages' effects that do it today are skipped by the phone's early return (audit A-14, P471). `dropSource` empties the source store before it knows a file's length, so after a short file was handed on `phone-intake.ts` remembers it, and when that clip has been let go and Home is shown it calls `restoreSource()` once (`continue-source.ts:39`; it does nothing unless the source is `idle`): the Continue card and the finished list are back. Not after "Start over" on a list (D-1075).
- **D-993. Record is a second file input** with `accept="video/*"` and `capture` (no value: Chrome reads it as yes or no, and the camera app opens on the back camera), which opens the phone's camera app and returns the file. The package asks for no camera permission; Chrome asks its own at the first Record. The camera app saves the recording in the gallery by itself. So if Android closes the page while the camera is open, nothing is lost: before Record opens, the page sets one session value, and if the page starts with that value and no file, Home says "Your recording is in your gallery. Tap Choose a video." If TE-75 shows the page is closed more than once in ten tries on the founder's phone, a line under the button also says "or film with your camera and choose the video" **(U)**.
- **D-994. On a phone, sign-in comes before the first video, and captions always use the cloud** (DC-76; confirmed, AP-10). "On this device" is not offered: it would download 215 MB and need more memory than a phone's page gets, and a phone never loads that model, also not after a cloud failure (D-1031). The sound of the video goes to the transcription provider as on the website's cloud choice, and the phone's words say so before the first video.
- **D-995. The emailed link returns to the app.** The `release` package claims the site's addresses, so a tap in the mail opens the app at `/auth/callback`. If it opens Chrome instead, the person is signed in there, and the app (same Chrome, same storage) notices when it comes to the front: in phone mode the "link sent" state tries a session refresh each time the page becomes visible. The phone's words say "Open the link on this phone." The mail link opening the app is proven at the Close, on the live site.
- **D-996. No price, no buy button, no billing portal on a phone (AP-1, DC-77).** Google's rule counts everything reachable inside the app, the website's own pages included (**web**, §11.5 K). So each component that draws a price switches itself off (D-1029 names them and their lines), and a plain line stands in ("You have used this month's 3 free exports. They come back on 1 January."). The phone has its own account screen and sign-in sheet. The two paying functions do nothing, proven by a test each. All of these read `pricesHidden()`: the flag is on and the browser is an Android phone's. It is set once and never withdrawn, so a failed phone screen cannot bring a price back (D-1051). **Inside the app** the landing page is never shown: `/` and any unknown address go to `/app`; and if it ever were shown there, its price cards are off. **In a phone's ordinary Chrome the landing page stays exactly as today, price cards included** (AP-13). One sentence without a link is allowed by Google's own FAQ and is used once, on the account screen (§12.4); the founder approves it at CP B.
- **D-997. Touch replaces hover.** A new touch layer on the preview (drag the captions up and down, drag a wide video sideways, tap a word); a word's sheet above the keyboard that drives the editor's own field (D-1033); a disabled control's reason shown on a tap (D-1032); two buttons for one frame back and forward beside the scrub bar. The shortcuts sheet is not shown.
- **D-998. Phone words are an overlay.** A new file holds every string, and every function that returns one, that is wrong on a phone (the list of §12.5), with its phone wording, keyed like the copy files and type-checked against them. The boot lays it over the copy objects before the first screen is drawn. The mechanism is made in B1 with the boot; each later prompt adds the entries its screens need; one prompt at the end scans every phone screen for the banned words (D-1036, D-1053). `messages.ts` (699 lines) is not touched.
- **D-999. A finished short is kept, then saved or shared (DC-78).** In phone mode the export's private `deliver()` hands the file to the phone (D-1030), and the phone shows "Your short is ready" with **Share** (Android's share sheet, `navigator.share` with the file) and **Save to phone** (a download, which Android puts in Downloads). Sharing needs a fresh tap, so it is never automatic. **Chrome shares at most 50 MiB at once** (**web**, §11.5 G), and a 90-second short at the paid quality is about 90 MB: above the limit **Share** is replaced by the line "Save it, then share it from your gallery." Save always works. Whether a saved short shows in the phone's gallery is measured (TE-76); if it does not, Save uses the "save as" picker where the phone has it **(U)**. Several shorts are saved or shared one at a time (D-1030).
- **D-1000. The screen stays awake during every job on a phone,** through the lock the code already has, `holdAwake(onLost)` of `platform/wake-lock.ts:22` (D-1038): a single clip's processing takes it, the long path keeps it across its later stages, and the phone's export screen holds it. It is released at the end, on a failure and on Cancel. The work screens say "Keep Offcut open until it is done." What Android does when the person leaves anyway is measured (TE-75) and told in the words; nothing more is built in version 1.
- **D-1001. Phone video is accepted by the smallest route that looks right (AP-3, DC-74, DC-75).** *(AP-23, 2026-12-26: HDR is accepted in version 1. Measured on 2026-12-26: neither route below is right as written, because Chrome's own conversion looks washed out; the conversion is ours, D-1086.)* As first written, two routes (D-1039): **A**, let Chrome convert (open the two locks, no new picture code), if the founder says the HDR clips look right at CP A; **C**, HDR stays refused in version 1 with phone words and goes to 1.1. A short HEVC clip in normal colour is accepted on both. Only in phone mode (§10).
- **D-1002. The phone asks Android to keep its data** (`navigator.storage.persist()`) at the first video, so a nearly full phone does not clear a person's shorts.

### 2.2a Design: B-roll in front (AP-15)

- **D-1021. A B-roll button in the transport's row, under the video, in phone mode.** It is there whenever a video is open, in a single clip, a short or one video. A tap opens the picker on two large choices, **Stock** and **My clips**; the search box of Stock starts with the word being said. **The picker has one mount on a phone** (audit D-03): today it is mounted in `CaptionEditor.tsx:361-365` and in `BrollRows.tsx:121-125`; in phone mode `BrollPicker()` returns nothing there (an added line after its hook, `BrollPicker.tsx:256`), and a new export of the same file is mounted once in `PhoneEditor.tsx`. The spot is given through the store's existing `pick(spot)`, with no new prop. The phone's two choices and the step to the timing sheet are phone branches after the hooks in `Sources` and `Start` (added lines, named in §15.2); those phone parts are loaded with `lazy`, so a computer never fetches them (D-1057).
- **D-1022. It is placed at the moment being watched.** `usecases/broll-at-time.ts` pauses, reads `position`, and finds the word through what the editor already exports (`timeMap`, `programAt`, `partAround`): the last word that started, or the first word when the video stands before it. It answers "no word" only on the end card. Then today's `brollHere(word)` offers that word's clause. No closed file changes (audit D, "checked").
- **D-1023. Timings snap to words (AP-15).** "From … to …" are two steppers that move one word at a time, stepping over cut and hidden words and stopping at the first and last word. **A B-roll not yet placed** asks today's `roomFor`. **A placed B-roll is re-timed another way** (audit D-01: `roomFor` counts the B-roll itself as standing in its own way): the new range is written through the exported `update(…, joinsLastStep)` of `review-update.ts` (called, not changed), then `brollReport()` is read; if the row is refused or a neighbour moved, the old range is written back in the same step and the reason shows inside the sheet. One "Done" is one undo step, also when the clip was changed too. The reasons are the code's six (`too_short`, `too_early`, `over_visual`, `at_join`, `too_many`, `not_played`); there is no "too long": above 8 seconds the span is cut, and a one-word range grows to 0.8 seconds. The length shown is the smaller of the room and what the clip still has after its start. After a refusal the one empty step is taken out of the history again (`state/history.ts:24`).
- **D-1024. It can be changed later.** On the phone each B-roll row in the Visuals tab shows its start and end; a tap opens the same sheet. The empty Visuals tab shows the button too, where today it shows nothing.
- **D-1025. What stays as it is:** the AI places no B-roll (the founder's "Keep it off"); a B-roll covers the whole picture, with the speaker's voice under it and no sound of its own; 12 at most in a short or a clip. For one video the count follows D-1019.
- **D-1040. The person's own clips on a phone.** A phone's camera films HEVC, often HDR and often 4K. HEVC in normal colour is already taken; rotation is carried. An HDR clip as B-roll follows phone video's route A only (D-1039): the asset worker has no converter, and it already finds HDR from the decoded frame (`asset.worker.ts:129`). The worker reads phone mode by itself (D-1037), so no message gains a member; the route's constant lives in `workers/media/phone-hevc.ts`, which both sides may import (D-1058). An export whose B-roll could not be decoded finishes with the speaker shown and a toast today (`export-brolls.ts:24-39`): M5 requires `brollsMissing` = 0 on the real phone with the founder's own 4K clip, and if the phone cannot hold it, own clips are limited to 1080p on a phone, with words **(U)**.
- The website's editor gets none of this (AP-13): the button, the timing sheet and the two use cases are loaded only in phone mode.

### 2.2b Design: one video, up to 5 minutes (AP-13, AP-14, AP-18)

Audit 1 showed that the engine refuses anything over 90 seconds at five doors and re-checks the AI's plan against the per-clip caps every time it draws. The founder chose (AP-18): **one continuous video, with a few existing engine lines changed**, each written so that its answer is the same for anything up to 90 seconds, and tested for that. Audit 2 pinned the lines: 8, in 3 files.

- **D-1015. One video is one short that covers the whole recording, made on the long path.** The long path already reads a large file in place, captions it in windows (a 2 to 5 minute file is 2 to 4 windows of 90 seconds; no shortest length), keeps checkpoints and resumes after Android closed the page. With the engine's read door opened (D-1017), the copy, the preparation, the session, the preview, the export and the resume work for it as for any short. V6.9's hand-pick use case is **not** used (it needs a ready list and writes the rules marker, so no AI plan would ever be asked): a new use case writes the one row (D-1041). The single clip's path is not stretched.
- **D-1016. The limit is 5 minutes, in the app only.** A new constant `ONE_VIDEO_MAX` = 300,000 ms. `MAX_CLIP_DURATION` and `MAX_SHORT_DURATION` stay 90,000: they feed the pick's limit, the Director's band and the prompt's text, and a computer's clip, a short from a list and a hand-picked short keep today's limits. On the phone: up to 90 s → the editor, as today; 90 s to 5 min → the choice "One video" or "Shorts"; longer → shorts, as today. The page has its own constant, the same number, which a test holds at or below the Rust one. If TE-79a or TE-79b shows the founder's phone does not hold 5 minutes, the limit is set to what it holds, down to 3 minutes, said at CP B **(U)**. **As read (P513): the page has two constants.** `ONE_VIDEO_MAX_MS` is 300,000; `ONE_VIDEO_MAX_NARROW_MS` is 180,000, for a phone whose Chrome is a 32-bit program (`narrowBrowser()`), whatever its memory: mixing the sound of 5 minutes there would need about 1 GB of addresses in one piece (TE-79a). `canBeOneVideo` (P515) chooses between them. **As read (P521): the second is 0**, one video is not offered there (D-1267).
- **D-1017. The engine: added functions, and exactly 8 changed lines in 3 files (AP-18; pinned by audit 2).**
  - **Added:** `ONE_VIDEO_MAX` in a new file of `offcut-types`; `Assembly::with_limit(parts, source_duration, limit)` inside `assembly.rs` (the fields are private; it is `from_parts`' body, `:162-192`, with `limit.get()` where `:187` reads `MAX_SHORT_DURATION.get()`); in `validate.rs` one parameter line `per: u8,` in `limit`'s signature after `:283`, two helpers `by_speech(t: &Transcript) -> u8` and `by_length(cap: u8, per: u8) -> u8`, and one import of `MAX_CLIP_DURATION`; `most_in_all(until: u32) -> usize` in `layers/config.rs` after `:61`; `pick_one_video` in a new file of `offcut-plan` (the whole recording as one part, from 0 to the source's duration, refused above the limit; the silent start and end are today's `Lead` and `Trail` cuts, which the person can take back, reaching `ShortSpec` through the one file allowed to make it, INV-25); its wasm entry in a new file. One comment line is added after `assembly.rs:300`, which says today that every refusal of `from_parts` runs on read: the new line says the length is the exception.
  - **The 8 changed lines** (base `29a8993`; §15.2 holds the same table with its `ALLOW` rows):

    | # | File:line | Now | Proposed |
    |---|---|---|---|
    | 1 | `crates/offcut-types/src/assembly.rs:306` | `Assembly::from_parts(parts, source_duration).map_err(D::Error::custom)` | `Assembly::with_limit(parts, source_duration, ONE_VIDEO_MAX).map_err(D::Error::custom)` |
    | 2 | `crates/offcut-plan/src/validate.rs:202` | `let mut kept = limit(checked, cfg, &mut dropped);` | `let mut kept = limit(checked, cfg, by_speech(t), &mut dropped);` |
    | 3 | `validate.rs:206` | `kept = punch_rule(kept, &mut dropped);` | `kept = punch_rule(kept, by_speech(t), &mut dropped);` |
    | 4 | `validate.rs:317` | `if so_far >= limits.max_per_clip {` | `if so_far >= by_length(limits.max_per_clip, per) {` |
    | 5 | `validate.rs:492` | `fn punch_rule(items: Vec<ValidItem>, dropped: &mut Vec<Dropped>) -> Vec<ValidItem> {` | `fn punch_rule(items: Vec<ValidItem>, per: u8, dropped: &mut Vec<Dropped>) -> Vec<ValidItem> {` |
    | 6 | `validate.rs:501` | `if punches.len() >= MAX_PUNCH {` | `if punches.len() >= MAX_PUNCH * usize::from(per) {` |
    | 7 | `crates/offcut-scene/src/layers/place.rs:207` | `let full = placed.len() >= config::MOST_IN_ALL` | `let full = placed.len() >= config::most_in_all(screen.until)` |
    | 8 | `place.rs:242` | `if standing.len() >= config::MOST_IN_ALL {` | `if standing.len() >= config::most_in_all(screen.until) {` |

  - **The 2 changed test lines:** `crates/offcut-types/tests/assembly.rs:145` (`"end":90001` → `"end":300001`: the read door's refusal now sits at the new limit) and the inline test at `validate.rs:1165` (`punch_rule(items, &mut dropped)` → `punch_rule(items, 1, &mut dropped)`). No other frozen test changes. The text of the `TooLong` refusal is left as it is (it names 90,000; nobody sees it, and the test at `tests/assembly.rs:146` still asserts it).
  - **Why one place is enough.** Line 1 opens all five doors at once (`plan_part_files`, `short_clip_info`, `use_short`, `removedParts`, and `rebase_transcript` in `offcut-wasm-core`); `from_parts`, the making door, keeps 90 seconds, and so do the pick, the picker and the Director. All six readers of the caps end in one function, `validate()`, so lines 2 to 6 cover them, and **no closed file is touched**: `scene_api.rs`, `cuts_api.rs` and `look_api.rs` get no line.
  - **Where the length is read.** `validate()` has the transcript and no duration. So the caps' factor is `by_speech(t)`: 1 for every transcript whose last word ends at or before 90,000 ms (and for an empty one); above that, (the last word's end − 1) / 75,000 + 1, saturating. So speech up to 150 seconds counts 2, up to 225 counts 3, up to 300 counts 4. Seventy-five and not ninety, because the AI's plan is asked in sections of about 85 seconds: counted this way there are never more sections than units, so the engine always has room for what every section may return (D-1073). That the last word ends inside the clip is kept by three places in the page and the engine (`media.worker.ts:137-138`, `asr/word-timestamps.ts:50-70`, `offcut-text/src/rebase.rs:36-38`), and a clip is at most 90,000 ms (`crates/offcut-mp4/src/validate.rs:43`). The B-roll count reads `screen.until`, the program without the end hold (`layers/screen.rs:50`), **not** `screen.duration`, which includes the end card's 2.5 seconds and would give a computer's 88-second clip with an end card 24 B-rolls.
  - **What is scaled and what is not.** Every cap above 1, and `MAX_PUNCH`. Five kinds have a cap of 1 and stay 1: the hook's title, the end card, the step tracker, the timeline, the checklist (`by_length(1, per)` is 1). Rules that are local in time, or tied to the start or the end, need nothing.
  - **The MP4 index is not changed.** Audit 2 counted it: about 104 kB at 302.5 seconds, 177 kB with every frame reordered, of the 262 kB reserve (`mux.rs:18`). It would overflow near 7.5 minutes. TE-79b still plays the saved file in the gallery and uploads it once.
  - **The bound: at most 10 changed existing engine lines** (the founder was told "about 10"). 8 are named; a ninth or tenth needs the founder's word first, and an eleventh is a stop (§18.4).
  - **The tests.** For each changed line an "equal answers" test: the same inputs at and below 90,000 ms give the same output as the base. The edge is held on both sides: a transcript ending at 90,000 (factor 1) and one at 90,001 (factor 2); a screen whose `until` is 90,000 and one of 90,001. A new test reads 90,001 and 300,000, refuses 300,001, and shows that `from_parts` still refuses 90,001. One more test runs `from_parts` and `with_limit(…, MAX_SHORT_DURATION)` over every refusal case, so the copied body cannot drift. No constant a computer reads changes its value.
  - **The server.** No file under `server/` or `crates/offcut-api-types/` changes. The server is built from `offcut-types` and `offcut-plan`, so its next deploy compiles the changed lines; they are dead code there, because the server never calls `validate`, `validate_clip`, `Assembly` or `ShortSpec`.
  - **The proof comes right after the engine prompts (D-1059):** P514 runs the older media suites on their own builds and compares a computer's requests and engine answers with the base's, before anything is built on the changed lines.
- **D-1018. The AI's plan is asked in sections.** The server refuses a plan request above 90 seconds (`route.rs:115-117`) and is not changed. With L = the last word's end, the transcript is cut into N = `ceil(L / 85 s)` sections (one when L is at most 90 s). The marks are at `i × L / N`. A cut may lie up to `(90,000 − L / N) / 2` ms from its mark (2.5 s at least), so no section is ever above 90,000 ms. The instant of a cut between two words is the mark, held between the earlier word's end and the later word's start. In reach, the sentence end nearest the mark is taken; else the longest pause between two words; else the nearest word boundary; and if none is in reach, the mark itself. The last section runs to the end of the video, but at most 90,000 ms from its start. **Everything a request reads is cut with the words** (D-1072): the voice values (`prosody.per_word`) by the same word range; the sentences renumbered, one that crosses a cut being split there; every word's times held inside 0 and the section's duration. A section without a word is not asked, does not count as failed and costs nothing; "the first section" is the first one with words. The music ask goes with the first section only. Each section is one `/plan` request of today's shape and size, its times counted from its own start. **The branch is one added block in `planForLook` (`request-plan-tries.ts`, after `:160`):** for a duration above 90 seconds it loads `plan-sections.ts`, which asks each section through `planForLook` itself with a cut-down transcript, so every section gets today's three tries, the music downgrade and the queue's pace with no new code, and `planRequestOf` builds each body exactly as it does for a clip with those words. The joined plan comes back as a `LookPlanChoice`, and `choosePlan` checks it, backfills the rules' cuts and writes the record as it does for any clip. Nothing is stored first, and all three callers are covered (`choose-plan.ts:100`, `regenerate-plan.ts:96`, `:302`). **The first section is asked alone.** If it fails, no further request is made and the whole video takes the rules' plan, with the first section's own reason; the asking also stops as soon as more than half have failed. A later section that fails adds nothing (captions only there) and "Regenerate plan" asks again. How many sections failed is written into the phone's own key beside the choice, so the editor can say "The AI did not reach part of this video", also after a reload; a complete plan clears it. When the ask is a "Regenerate plan" and any section fails, the answer is that failure and the old plan stays. **The joined plan is the model's, as a whole** (a plan has one source; a mixed plan is dropped as `WrongProducer`). The join is §6.8b's: ids renumbered in play order; word places shifted; the hook's title and the end card made clip-wide; the seams' cuts dropped; nothing is thinned (D-1073).
- **D-1019. A longer video holds more, by the engine's own rule.** Up to 90 seconds the caps are today's. Above, they are counted per 75 seconds of speech, and the B-roll count per 90 seconds of program (up to 48 B-rolls in 5 minutes). The 2.5-second rule works across the seams with no new code (audit C, "checked"). So there are never more sections than units, and nothing is lost by play order. At a seam, two items of one kind closer than its smallest gap still lose the later one: that is the engine's own rule, and right.
- **D-1020. It counts as one export (AP-19) and one styling a section.** The choice says "Uses about 4 of your 40 stylings this month" (the count is known only after the transcript). Every "Regenerate plan" on one video costs the section count again, and says so. When the styling line is used up, the rules style it, as for any short. A plan the AI could not be reached for is asked again when the video is opened (today's rule for any clip); because the first section is asked alone, that costs at most one styling a try.
- **D-1026. Exporting one video.** Awake (D-1038); the time is said before it starts, from TE-79b's rate; a Creator is offered "Faster: 720p" as today (`FasterExport.tsx:17`; Free already exports at 720p, so nothing is added there); a 5-minute file at 1080p is about 306 MB, so **Share** gives way to "Save it, then share it from your gallery"; room on the phone is checked before the start (D-1042); a failure says "The export stopped. Start it again." and starts from the beginning. Each of these lives in a phone file: `start-export.ts` ends at 699 lines and takes nothing more.
- **D-1041. The flow.** The choice is made before the source's id exists (`import-source.ts:211`), so it is written as "pending" before the source starts, bound to the id when the store shows it, and every other source's key is removed at that moment; the key has its own prefix. **When the choice is "One video", `bindChoice` also calls the wish store's `askWish(sourceId)`** (`wish-store.ts:199`): its entry then says "asked", so the job goes on by itself in this visit and after a reload, and no line of `run-source-pipeline.ts:394-404` or `continue-source.ts` changes. The wish card, drawn by `SourceProgress.tsx:134` and `SourceTranscript.tsx:61`, is not shown for one video: `PhoneLongPage` puts `data-one-video` on its frame and one rule appended to `control.module.css` hides `[data-testid="wish-card"]` under it. One tap in it would stop the job at the transcript for good (D-1070). No old component gets a line. **One branch inside `direct()`** (`run-source-pipeline.ts:193`, one changed line and one added before it: `const one = phoneState().phone ? await oneVideoOutcome(record, master, signal) : "not_one";` and `const outcome = one === "not_one" ? await directSource(record, master, signal) : one;`) covers all four routes into the Director's metered request: after transcription, a reload, "Make shorts from it" and "Try again" after a failure. In phone mode it loads `one-video.ts`; if this source is chosen as one video, that file writes the one row (no rules marker, so the AI plan is asked) and the stage `directed`, as `direct-source.ts:197-207` does, and answers with that file's own outcome type, so today's lines after `:193` go on unchanged (stopped, failed with its code, directed). It checks `signal.aborted` before every write, so "Start over" and Cancel leave nothing behind, and it removes the source's earlier rows first. A refusal of `pick_one_video` is not a failure: the kept choice becomes "shorts" and today's Director goes on (D-1071). So a reload goes on by today's lines (while the file is still being read or copied, the phone asks for the same video again, §8.6; a recording is then chosen from the gallery), "Try again" repeats the row and not the request, and `continue-source.ts` needs no line. **`isOneVideo` reads the kept choice first;** "one row whose assembly is longer than 90 seconds" is only the fallback when the key is gone. For one video the phone opens the editor directly, also after a reload, **once its row is `ready`**. While it is not, the work screen stays. When it is `failed`, the phone shows a card of its own, because the list's card, which shows this today, is never drawn: a failed preparation has "Try again" (today's `retryShortAt`) and "Start over"; a failed copy has "Choose the video again" and "Start over" (D-1074). No list, no "Ask for more", no picker, no "rules chose" note; back goes Home; "Start over" removes the source.
- **D-1042. Memory and room are measured, and guarded.** One mono sound buffer is 192,000 bytes a second: 57.6 MB at 5 minutes, and the page holds many at once (about 460 to 520 MB in the mix, counted from the code, not measured), about 3.4 times today's sound; the rest of Chrome's memory does not grow with the length. TE-79b reads the memory of all of Chrome's processes, not the page's heap. **Chrome reports a phone's memory as 2, 4 or 8** (a phone sold with 6 GB reports 4). The choice is not offered where Chrome reports under 4 **(U)**; the gate already refuses such a phone. Whether phones that report 4 keep the choice is decided from TE-79b's readings on the founder's phone, which probably reports 4, by the founder at CP B. Before the start the phone must have room for the copy, 173 MB of sound files and the export (about 1 to 2.5 GB), else plain words.
- **D-1043. Music at five minutes.** A library track is fitted up to about 250 to 300 seconds and loops plainly after; a person's own track loops after 180 seconds. Version 1 keeps that; the founder hears it at CP B.
- **D-1044. If it slips (AP-20).** If M8 is not green at the end of day 6, the choice is hidden in phone mode and one video ships in 1.1; B11 runs on day 7 as planned. "Not green" is judged on the emulated spec and TE-79b; a real-phone line that only waits for the founder's hands is "owed", not "not green". The changed engine lines were proven in P514 (M7): they stay in the release if M7 is green. If an "equal answers" test or an older suite fails there, that is a stop **(S)**, with "take the lines out in one revert commit" as the recommendation; then one video ships in 1.1.

### 2.3 Design: the Android side

- **D-1003. The package is a small project in `android/`,** in this repo, written by hand (D-1045): a launcher activity from `androidbrowserhelper`, and one small activity of ours. Portrait; on a fold's inner screen or a tablet Android 16 ignores the portrait lock, and the temporary opt-out property is set (D-1064). It targets Android 16 (API 36, which Google requires of new apps since 2026-08-31) and installs from **Android 12** (API 31), the oldest version on which Chrome gives the engine its graphics. That does not keep unsupported phones out of the store: the Play Console's device list can leave out chips by name, and `console-steps.md` has that step (D-1065). No Android permission at all. The signing key lives outside the repo and is never committed. Package name `com.offcut.app` **(the founder confirms at B1's pre-flight: it can never be changed, §18.3)**.
- **D-1004. `/.well-known/assetlinks.json`** is a new static file in `web/public`. It lists the fingerprint of the upload key, which is made on day 1, and, after the Play Console made the app, Google's signing key. The debug key never enters it. It reaches the live site by two small merges that the founder does: one early in the week (the file and its TS §5 row, from the branch `app-assetlinks`), one at the Close (DC-79).
- **D-1005. No web manifest and no service worker in version 1.** A Trusted Web Activity needs neither, and both would change what a computer sees (an "install" button in Chrome, a new line in the security header). "Share to Offcut" and notifications need them and wait for 1.1.
- **D-1006. The app always opens in Chrome.** Chrome is pinned by one manifest line, `android.support.customtabs.trusted.LAUNCHING_BROWSER` = `com.android.chrome` (**web**, the library's README; tried in P466 with Samsung Internet as the default browser). With the pin set the library ignores its fallback setting. **A Chrome that is present but too old** opens the page, and the "not supported" page says to update Chrome (§12.6). **A Chrome that is missing or switched off** opens no page at all: the library shows its own dialog, "App Unavailable: This app is unavailable because Chrome is blocked", with OK, and the app closes. Version 1 accepts that dialog; about fifteen lines in our activity could show our own sentence and a button to Chrome's Play page, and the founder says at CP A whether that is wanted **(1.1 unless asked)**.
- **D-1012. The Play route:** on day 7 the signed bundle is built (P526, by the founder's script); the Close uploads it to **internal testing** (testers by email) and starts the **closed test**; the public listing follows Google's 14 days. Google's reviewers cannot sign in with an emailed link, so the closed test and production need a way in for them (D-1067). The founder does every Play Console step from a sheet (§11.3). The Close of the app comes after V6.9's Close (D-986).

### 2.4 Tests, speed, privacy, money

- **D-1007. Two ways of testing a phone.** An emulated phone in Playwright (a new project `media-phone` on a new test build `dist-phone`, port 4183: touch, a phone's size; the emulated phone already reports "mobile" and "Android", and a development hook forces "inside the app" and hands a test file to the page) for layout and flows; and the real phone over USB, driven through Chrome's remote debugging where a script can drive it (D-1046, D-1066), for what only a phone can answer (§14).
- **D-1008. Speed line G-15** is the founder's phone's own table (TE-73, TE-78, TE-79b, TE-80): time to a ready clip, export speed, the first short of a long video, a 5-minute video from the choice to a saved file, an export with four B-rolls against one with none, the phone's temperature and battery. Version 1 records it; the lines to hold are written into `experiments.md` before B1 runs. Runs made with a file the hook fetched are marked as such: a fetched file is not a picked file (D-1066).
- **D-1009. Privacy.** Nothing new leaves the device. The phone's words replace "computer" in the privacy texts through the overlay. The Play "Data safety" answers are written from the privacy page's own table and from what Google's form counts as collected (§11.3, D-1067).
- **D-1010. No new analytics event.** The capability event already carries the platform "android".
- **D-1011. The AAC delay on Android is measured, not corrected, in version 1 (TE-76).** The delay is the phone's own encoder's and differs between phones, so one number measured on the founder's Galaxy would be wrong on other makes. TE-76 records it with the phone's model and Chrome's version. If it is 10 ms or more, CP B lists it as a known difference and 1.1 corrects it per device. `export-loop.ts` is not changed in version 1.
- **D-1013. The site's address is part of the app.** The package is bound to `offcut-one.vercel.app`. A later move to a custom domain needs a new app version and loses what people stored on their phone under the old address. The founder decides the address before the public listing (§18.3).
- **D-1014. Real spend at most $0.50** (requirement 9), with the ledger read before and after each experiment. It holds the 5-minute recording too: its captions and its four plan sections cost about what four ordinary clips cost, and TE-79b runs it three times. §16 lists every real call.

### 2.5 Declared changes

| DC | What changes for a person | Where |
|---|---|---|
| DC-73 | With `phone` on, an Android phone is let into `/app` and `/app/long` (PS excludes phones at launch) | D-988 |
| DC-74 | In phone mode an HDR video is accepted and shown in normal colour (AP-23; converted by us, D-1086; reverses the founder's decision of 2026-11-09, by AP-3) | D-1001, D-1039 |
| DC-75 | In phone mode an HEVC clip of 90 seconds or less is accepted | D-1001 |
| DC-76 | In phone mode sign-in comes before the first video and "On this device" captions are not offered | D-994 |
| DC-77 | With the flag on, an Android phone shows no price, buy button or billing portal inside the product, in the app or in Chrome. The landing page keeps its prices in a phone's ordinary Chrome and loses them only inside the app. From P525b one page of the website, `/plans`, shows them to a phone outside the app (AP-27) | D-996, D-1051 |
| DC-78 | In phone mode an export is not downloaded by itself: the person taps Save or Share | D-999 |
| DC-79 | The live site serves one new file, `/.well-known/assetlinks.json`, whatever the flags are. It is merged twice: with the upload key early, with Google's key at the Close | D-1004, D-1064 |
| DC-80 | In phone mode a recording of 90 seconds to 5 minutes can become one edited video (PS §9.4 says a clip is at most 90 s) | D-1016 |
| DC-81 | In phone mode a B-roll button is always under the video, and a placed B-roll's start and end can be set and changed (V6.8 left "placing on a time" out) | D-1021 to D-1024 |
| DC-82 | In phone mode one video may hold more visuals and more B-rolls than a 90-second clip | D-1019 |
| DC-83 | The engine, in every build and for every device, not behind the flag: 8 changed lines. It reads an assembly of up to 5 minutes, and above 90 seconds it counts the plan's caps per 75 seconds of speech and the B-roll count per 90 seconds of video. For anything up to 90 seconds its answers are the same as before (AP-18), and tests keep them so. The engine's version changes, so an export a computer has already kept is rendered once more, as with every engine release | D-1017 |
| DC-84 | In phone mode a cloud failure never loads the on-device speech model: the clip ends with words and "Try again" | D-1031 |
| DC-85 | In phone mode kept shorts are saved or shared one at a time; there is no folder choice and no "Save all" | D-1030 |

### 2.6 Decisions of audit 1 (the record; §22 lists every finding)

Each reads as it stands after audit 2. Where audit 2 changed one, the sentence is corrected here and the audit-2 decision is named.

- **D-1027. Phone mode is decided before the first picture is drawn** (audits A-01, B-02, E-14). `main.tsx` does not wait for `startApp`, and the router is built at import. So `main.tsx` gains lines: in a flag-on build it calls `decidePhone()` (synchronous: the flag, the browser's `mobile` hint, the platform "Android", the "denied" mark). Only when that says "phone" it loads the phone's boot and starts the app when the boot has ended; a computer starts at once and never fetches the boot. There is no top-level `await` (D-1050 has the exact lines). `start-app.ts` and `routes.tsx` get no line.
- **D-1028. Phone mode can be withdrawn, but only before the app starts or by a reload.** If the boot fails to load, `denyPhone()` runs before `startApp`, so the gate's line answers as today and the phone sees today's "not supported" page. If a phone screen fails to load later, one error boundary sets a mark in `sessionStorage` and reloads; `decidePhone()` reads the mark and answers "not a phone" (D-1050). So no mounted component ever sees phone mode change. The gate's line reads `phoneAllowed()` from `platform/phone.ts`, which imports nothing from `config` (the layer rule, `eslint.config.js:65`).
- **D-1029. A price is switched off inside the component that draws it** (audits A-03, B-01, B-06, B-07). Every price comes from `PRICES_USD`, read by five files. Four get a guard that reads `pricesHidden()` (D-1051): `UpgradePrompt()` (one line after `UpgradePrompt.tsx:105`), `AllowanceOffers()` (after `AllowanceLine.tsx:60`), the price line of the sign-in form (a `<p>` inside `EmailEntry`, `SignInDialog.tsx:117-119`, which the sign-in return page also shows for a dead link: one line before it and one after), and `Pricing` on the landing page (after `ui/landing/Pricing.tsx:20`; inside the app only). The fifth, `AccountPage.tsx`, is covered by the phone's own account page. `SidePanel.tsx` needs no line: its offer is drawn by `UpgradePrompt()`. The parents keep their lines. **Two tests keep it complete (P492):** a source test fails when a sixth file reads `PRICES_USD` or the price words; and a drawn walk goes through every route, dialog and state in phone mode and fails on "$", "/month", "/year", "Upgrade", "Buy", "Subscribe" or a plan's price (§14.1 has the list).
- **D-1030. The hand-over of a finished file** (audits B-03, B-04, E-02, E-03). Five reused places start an export with no hand-over of their own (`ExportButton.tsx:98`, `:110`, `ErrorPanel.tsx:104`, `FasterExport.tsx:29`, "Download again"), and the default is a private function, `deliver()` at `start-export.ts:217`. That function gains one import and one first line, `if (phoneTakes(file, name)) return;`. The file ends at 699 lines and takes nothing more. **Kept shorts are saved one at a time:** each export deletes the one before (`start-export.ts:355-356`), and the batch never calls `deliver()`. So `canChooseFolder()` (`platform/save-folder.ts:20`) gains one first line that answers "no" on a phone, the batch then waits on each short's own tap (the existing `afterClick`), and `export-delivery.ts` gains an added accessor to the waiting file, private today (`:28`), so the phone can share it (D-1056). There is no folder choice and no "Save all".
- **D-1031. A phone never loads the on-device speech model** (audits B-05, B-14). Today a cloud failure falls back to it and `chooseMode()` needs the session to be known. In phone mode: the way in waits for the session and for the cloud's availability (a cold start begins "unknown"); and `run-pipeline.ts` gains two guards: after `:255` `const mode = chooseMode();`, a "device" answer ends the clip before anything has started; and as the first line inside `:300` `if ("fallback" in cloud) {`, a cloud failure ends the clip. Both throw `new WorkerCallError({ code, stage: "asr", retryable: true, detail: "CloudOnly" })`, the shape `failureOf()` (`pipeline-steps.ts:189`) recognises; a plain failure would show "This is a fault in Offcut". The code is `E_API_RATE_LIMITED` when `cloud.fallback` is "limited", whose words stay as they are, and `E_MODEL_DOWNLOAD` otherwise: a phone never downloads the model, so no other phone screen shows that code, and its words are overlaid with §12.3c's. `E_API_5XX` is not used: the sign-in shows it too. The second guard's first line is `await chain;`, because every path that throws has let the voice chain settle (`run-pipeline.ts:388`). In the events a cloud failure on a phone is therefore `E_MODEL_DOWNLOAD` with the stage `asr` (D-1078). The long path has no device path and needs nothing.
- **D-1032. A disabled control's reason is read by touch** (audit B-08). The reason lives in a hover tooltip inside five primitives. In phone mode `Tooltip.tsx` gains an `onClick` that flips it open, **only when the tapped element is inside `[aria-disabled="true"]`**: the same tooltip names every icon button, and without the condition each tap on undo or play would pin a name on the screen. A disabled control still takes the tap (`Button.tsx:69-70`). `Button`, `IconButton`, `Slider`, `Switch`, `SegmentedControl` get phone rules only.
- **D-1033. A word is edited through the editor's own field, driven by the phone's sheet** (audit B-09; D-1055). The field's logic is private to `CaptionEditor.tsx`. The existing menu opens only from a hover button or the context-menu key, and the field throws the typed text away when it loses focus, so drawing them "as a sheet" by rules cannot work. `PhoneWordSheet.tsx` draws its own buttons around the editor's field: **Done** and **Next word** keep the focus in the field and send it an Enter or a Tab key event, so the editor's own commit runs, with its "Change all" toast; **Hide** empties the field and sends Enter (an empty commit hides the word and gives today's "hidden" message with Undo); **Restore** puts the word as it was heard into the field and sends Enter; **Add B-roll** calls the exported `brollHere`. `CaptionEditor.tsx` gets no line.
- **D-1034. Questions the phone needs that do not exist today** (audit B-10): "Start over?", "Stop the export?" and "Make a new plan?" are phone sheets (one file, `PhoneAsk.tsx`) with their own words (§12.3c). Back asks them; back never deletes a clip without one. States that share an address (work, editor, export) are history entries the phone pushes itself (`use-back.ts`). The three native `<dialog>`s tell React when the browser closes them (`BrollPicker.tsx:224`, `SignInDialog.tsx:172`, `AccountPage.tsx:276`); `use-back` adds no entry for them (Android's back against a native dialog is tried in P469). **Two of the questions belong to a button inside a reused component** (D-1077): the wrapper around the reused panel or list has an `onClickCapture` that finds the button by its `data-testid`, stops the event, opens `PhoneAsk`, and on yes lets one `button.click()` through, so today's own code runs. "Regenerate plan" has its id already (`regenerate-plan`, `LatePlan.tsx:152`); the list's "Start over" gets one attribute line in `ShortsPage.tsx`.
- **D-1035. Pulling down does not reload** (audit B-12): `overscroll-behavior-y: contain` on `<html>` in phone mode. The browser takes it only from the root element.
- **D-1036. The words' overlay takes functions too** (audits A-12, B-13; D-1053). The sentence D-995 replaces and the price lines are functions. Three copies are spread into other objects (`messages.ts:144`, `:220`, `:697`) and are overlaid there as well. **Ten places copy words when their file is imported,** before `decidePhone()` runs, and the overlay cannot reach them (§6.9 lists them): none holds a banned word today, and a unit test fails if an overlay key is ever one of them. The banned list grows by "your browser", "tabs", "press" and "editor window". "download" is **not** banned: "Download my data" and "Look in your Downloads." are right on a phone. The legal page's words change only with the founder's approval at CP B.
- **D-1037. A worker knows it is on a phone by itself** (audits A-16, E-09, E-15). Workers may not import `config` and their messages are sent by frozen files. A worker reads `self.navigator.userAgentData` (mobile and Android); with the flag off no phone reaches a worker at all. No message gains a member. Whether a worker under Playwright's emulated phone reports the phone's values is read in P457; if it does not, the test build forces it through the existing one-way fault message (`workers/rpc-worker.ts:148`).
- **D-1038. Awake is the existing lock, taken again where it is missing** (audits A-13, E-10; D-1054). `holdAwake(onLost): WakeHold` exists at `platform/wake-lock.ts:22` and the long path already uses it. No new file and no new function. Added lines: in `run-pipeline.ts` a single clip takes it in phone mode and lets it go in a new `finally`; in `run-source-pipeline.ts` it is taken again before the later stages in phone mode, because the existing code lets it go at the end of each stage; the phone's export screen holds it. The pause after a lost lock gets phone words.
- **D-1039. Phone video has two routes** (audit E-04). *(AP-23: a third is taken, HDR accepted with a conversion of our own while a frame is decoded, D-1086; the two below are the record.)* The converter knows only AV1 and VP9, decided in closed Rust (`convert_codec.rs:68-86`), so converting at import is not possible in version 1. **A**, Chrome converts (the two locks opened), if the founder says the HDR clips look right at CP A; else **C**, HDR stays refused with phone words and goes to 1.1. HEVC in normal colour is accepted on both, and that part does not wait for the founder's eye. P476 builds route C and the HEVC rule on day 2; the founder's answer then changes one constant. TE-74 runs a short HEVC clip through preview and export, because the lock's stated reason is stale since V6.3, and records what the phone's camera films as found, before any setting is changed.
- **D-1045. The Android project is written by hand** (audits E-05, E-06, E-11, E-18, E-01, A-02; D-1064 has the versions, the files and the keys). Google's generator wants JDK 17 and a web manifest, so it is not used. The project is ordinary files: one launcher activity from `androidbrowserhelper`, and a six-line activity of ours that switches off the library's deliberate crash by overriding `getCustomTabsCallback()`. Chrome is pinned by the manifest's `LAUNCHING_BROWSER` line. **Two variants.** `debug` has its own package, `com.offcut.app.debug`, is signed with this computer's debug key, opens the test build through the kit's proxy over `adb reverse`, and is what B2 to B11 walk through; its link file is served by the kit's proxy, so it should run full screen (tried in P466; an address bar there is acceptable). `release` is `com.offcut.app`, signed with the upload key, and opens the live site. The live site's full screen is proven in P468, as soon as the founder has merged the assetlinks file: the page shown is "not supported yet", full screen. The app on the live site with `phone` on, and the emailed link opening the app, are proven at the Close.
- **D-1046. The real phone is driven by script where it can be, and by the founder's hands where it cannot** (audits E-07, E-08; D-1066 has the limits). M0 proves that this computer attaches to the phone's Chrome over `adb forward`; if it cannot, stop **(S)**. A development hook hands a test file to the page without the phone's chooser. The camera app, the chooser, the share sheet, permission questions and locking the screen need hands: each batch that touches the real phone has a **phone sheet** for the founder, and a real-phone milestone line that waits for it is marked "owed" and never holds the next batch.
- **D-1047. The proofs compare what a person and the server see, not the built files** (audits A-06, E-12, E-24, C-16). Appending phone rules to a style file renames every class in it, and file names carry hashes. The proofs are pictures, requests and engine answers (§15.1), with a base-against-base run first to learn the noise.
- **D-1048. The test phone is a Samsung Galaxy M13 5G (AP-21), and its Chrome has working WebGPU.** Read from the founder's screenshots, 2026-12-25: model SM-M136B, Android 14, One UI 6.1, Chrome 158; `chrome://gpu` says "WebGPU: Hardware accelerated" and "Video Encode: Hardware accelerated"; `webgpureport.org` shows a real adapter (vendor `arm`, architecture `valhall`, a Mali chip, not a fallback), 16384 px textures, and the adapter, the device and an offscreen canvas all open in the page and in workers. So the engine's graphics requirement is met on the test phone. **Risks of this phone, to be measured on day 1, not facts:** it is a low-end phone with 6 GB of memory, of which other apps held 3.5 GB when it was read, so Chrome will probably report 4; the gate's 2-second checks may be tight (TE-73); exports will be slow; the 5-minute video's memory is at real risk (TE-79a decides; AP-20's fallback stands); it probably cannot film 10-bit HDR, so the HDR clips for TE-74 need another source. **Samsung's own Xclipse chips stay blocked in Chrome:** that is now a fact about other people's phones, handled by the "not supported" page and the Play listing (D-1065).
- **D-1049. Small corrections.** `ui/phone/` and the phone's use cases get their import policies in a new `web/eslint.phone.js`, spread into `eslint.layers.js` by two added lines (audit A-07). The gate's base moves when a V6.9 Close fix is merged into `app-build` (A-20). `web/dist-phone/` goes into `.gitignore` and the gate's list (A-15). The phone opens the kit's proxy port, not the preview's (A-19). Chrome freezes a hidden page after 1 minute since Chrome 139, so TE-75 probes at 30 seconds, 90 seconds and 6 minutes (E-16). `capture` has no value and opens the back camera; Chrome asks its own camera permission at the first Record (E-21). Typed times on the phone use the text keyboard, by one added line after each of the four `inputMode="numeric"` lines; the seconds field stays numeric (B-17).

### 2.7 Decisions of audit 2 (the record; §23 lists every finding)

Each is short, because the full text stands where the older sentence stood.

- **D-1050. The boot has no top-level `await`** (2B-01, 2B-02, 2B-19, 2C-17). A top-level `await` on the boot file would never end on a phone: the boot imports from the entry's bundle, and the entry would be waiting for the boot. So `main.tsx:11-17` is wrapped in `function start()` (two added lines; the wrapped lines stay as they are), and the boot is loaded with `.then(…).catch(denyPhone).finally(start)`. `startApp` runs inside `start()`, after the boot, so the gate's line reads the final answer. One error boundary sets a `sessionStorage` mark and reloads. Two rules for every phone line: nothing at a file's top level reads `phoneState()`; a guard may stand before a hook only because the store never changes while a component is mounted. §6.3 has the lines. Rewrites D-1027, D-1028.
- **D-1051. Prices hang on their own answer, `pricesHidden()`, and the landing page keeps its prices outside the app** (2B-09, 2B-10, 2C-02). `pricesHidden()` is "the flag is on and the browser is an Android phone's", set once by `decidePhone()`, never withdrawn. The landing page's `Pricing` reads `landingPricesHidden()`: `pricesHidden()` and inside the app. "Inside the app" is: `display-mode` is `standalone` or `fullscreen`, or `document.referrer` begins `android-app://com.offcut.app`, or a session mark that is set once either was seen (so a Back link to `/` inside the app still goes to `/app`). TE-77 reads what the wrapper really reports for each. Rewrites D-996, D-1029, D-990.
- **D-1052. The phone has one root component** (2B-11, 2C-08). The boot stores it; `App()` returns it when it is set (added lines in `App.tsx`). It draws the boundary, the router and `PhoneChrome`, which reads `router.state` because it stands outside the router's tree. The same boundary is used again inside each page's early return, because the router's own error screen catches a route's failure before an outer boundary sees it. `routes.tsx` stays closed. `SettingsPage.tsx`, `LegalPage.tsx` and `AuthCallbackPage.tsx` have their rows in §15.2.
- **D-1053. The overlay's mechanism is made in B1; its content grows; the scan is its own prompt** (2B-08, 2C-06, 2C-14). P459 makes `phone-overlay.ts` with strings, functions and the three spread copies, and the boot's call. Each prompt adds the entries its screens need. P493 completes it and scans. The ten import-time places are held clean by a unit test. "download" is not banned. Rewrites D-998, D-1036.
- **D-1054. Awake reuses `holdAwake(onLost)`** (2B-05, 2C-07). No new function, no new file. Rewrites D-1000, D-1038, §6.7.
- **D-1055. `PhoneWordSheet` drives the editor's field** (2B-03). Enter and Tab are sent as key events, for Hide and Restore too; `brollHere` is called. No changed line. Rewrites D-997, D-1033, §9.2.
- **D-1056. The hand-over, pinned** (2B-06, 2B-04). `deliver()`: one import, one first line, 699 lines. The batch: one first line in `canChooseFolder()` and an added accessor in `export-delivery.ts`. `ExportShortsBar.tsx` draws nothing in phone mode; `UnsupportedPage.tsx` draws the reason only. Rewrites D-1030, §6.6.
- **D-1057. "A phone file" is a list of built names** (2B-07, 2C-16, 2B-18), as `control-off.spec.ts:19-20` does for the control. Phone parts inside old components are loaded with `lazy`. The few phone files that old files import statically are named, with the old file that imports each (§6.3).
- **D-1058. Workers: the pinned lines, and where the HDR route lives** (2B-13, 2C-22, 2B-20, 2D-18). Changed: `media.worker.ts:333` only; `asset.worker.ts:129`, `:155`. The route's constant lives in `workers/media/phone-hevc.ts`, which both sides may import. `export-loop.ts` is not changed in version 1 (D-1011). The engine's version changes with this release, so a computer's kept export is rendered once more; §1.5 says so. Rewrites D-1011, D-1037, D-1040, §6.8.
- **D-1059. The engine, pinned, and proven at once** (2A's list, 2A-02, 2A-14, 2A-16 to 2A-19, 2C-05, 2C-25). 8 changed lines in 3 files, 2 test lines, a bound of 10, no closed file, no MP4 change; the factor from the last word's end and from `screen.until`. P514 proves it on computers right after P511 to P513, and D-1044 and §18.4 agree: a failing test or suite there is a stop. Rewrites D-1017, D-1044.
- **D-1060. Sections, pinned** (2A-01, 2A-05, 2A-06, 2A-08, 2A-21, 2C-15). One block in `planForLook`; section 1 alone first; the hook's title and the end card clip-wide; `Versus`' two values in the field list; the seams' cuts dropped; the fallback when no sentence ends in reach. Audit 3 replaced the thinning (D-1073) and the rule of the cuts (D-1072). Rewrites D-1018, D-1019, §6.8b.
- **D-1061. The flow, pinned** (2A-03, 2A-04, 2A-12, 2A-13). One branch inside `direct()`; the choice pending until the id exists; `isOneVideo` reads the choice first; the worker's and the protocol's lines listed. Rewrites D-1041.
- **D-1062. Memory: 2, 4 or 8** (2A-07, 2D-09). Not offered under 4 **(U)**; phones that report 4 are the founder's decision at CP B, from TE-79b. Rewrites D-1042.
- **D-1063. Words** (2A-09, 2A-10, 2C-14). "Faster: 720p" stays Creator's button. The phone's B-roll refusal names no number. §12.3c holds the words audit 2 found missing, with ★ where the founder approves.
- **D-1064. The wrapper, pinned** (2D-02 to 2D-06, 2D-15, 2D-16, 2D-20 to 2D-22, 2C-01).
  - **Versions:** Gradle 8.13 and the Android Gradle plugin 8.13.0, both already in this computer's Gradle cache; the four wrapper files copied from the project Android Studio made here (`C:/Users/Mayan/AndroidStudioProjects/mynativeapp`). Gradle itself is not downloaded. The first build fetches two build tools from Google's Maven into this computer's Gradle cache: `aapt2` for 8.13.0 and, for the `release` build, the lint tool.
  - **The build:** the kit's script sets `JAVA_HOME` to Android Studio's `jbr` (Java 21.0.7; `java` on the path is 24, which cannot run this Gradle); `adb` is called by its full path; `local.properties` holds the SDK's path and is git-ignored.
  - **The one download, and the one yes** asked at B1's pre-flight: `androidbrowserhelper` 2.8.0 and what it pulls (AndroidX, Guava, Kotlin's libraries), and the Android plugin's own `aapt2` and lint tool, from Google's Maven and Maven Central. The same question names what else it means: the test app installed on the founder's phone, `adb reverse`, and the phone's stay-awake setting.
  - **Keys:** the upload key is made on day 1 by a script the founder starts in their own terminal; the password is typed there and never seen by the agent. The live assetlinks file carries the upload fingerprint; Google's signing key is added at the Close. `debug` has its own package and its link file comes from the kit's proxy.
  - **Launches:** TE-77's offline launch runs on the `release` build against the live site after the early merge (owed until then). A 404 cannot occur on this site, so that case is dropped. A missing Chrome shows the library's dialog (D-1006).
  - **Also:** portrait is ignored on folds and tablets at API 36; the opt-out property is set. `capture` has no value. Rewrites D-1003, D-1004, D-1006, D-1012, D-1045, §3, §6.10, §6.11, §11.
- **D-1065. Samsung** (2D-01, 2D-10, 2D-14, 2D-17). Chrome blocks WebGPU on Xclipse chips; the models are named in §1.5 and §11.4; those phones see "not supported yet"; the Play listing can leave them out (to verify at the Close). `chrome://flags/#enable-unsafe-webgpu` is a switch for the founder's own tests only, and is not needed on the M13. Galaxy S25 phones film 10-bit HDR by default, so HDR matters (§10, §17). "Choose a video" opens Android's photo picker on Android 13 and later and returns the original file. Samsung's Auto Blocker must be off for USB commands (the founder's step, B1's pre-flight). Rewrites D-1048.
- **D-1066. Driving the phone: what a script can and cannot do** (2D-08, 2D-11). It attaches to a page that is open; it cannot open one with `newPage()` (pages are opened by `adb shell am start`). Playwright switches on focus emulation for an attached page, which changes how a phone's page behaves, so TE-75's leave-and-lock probes run with the script detached: it arms a timer log in the page, disconnects, the founder leaves and returns, the script attaches again and reads the log. File inputs and every native screen are by hand. A file the hook fetched is not a picked file (it lives in Chrome's own store, not in place): G-15's long-video lines and TE-79b each need one run by hand through the real chooser. Chrome's memory is summed over all its processes (`adb shell dumpsys meminfo`). Rewrites D-1046, D-1007.
- **D-1067. Reviewers, and Play's forms** (2D-07, 2D-12). Google's reviewers cannot open our mail. Two ways, the founder's choice at the Close (§18.3, D-1082): a sign-in made only for the reviewer, or a mailbox made only for review, whose address and password go into the Play Console's "App access" form. Not needed for internal testing. The forms' facts (sound counts as collected; the account-deletion address must work without the app and name it) are in §11.3 and in the store-kit prompt.
- **D-1068. What the founder really gets is said plainly** (2C-02, 2C-03, 2C-09). §1.5 and §5.1: day 7 is the `debug` variant on the cable; the working app, the testers and the closed test come at the Close, after V6.9's Close; day 1 needs about 2 hours of the founder's hands, over about 4 near the phone; the engine's 8 lines are in every build and have no switch.
- **D-1069. §5 is rebuilt: 11 batches, 77 prompts, P457 to P533, M0 to M10** (2C-04, 2C-10, 2C-11, 2C-18). The nine two-sitting prompts are split; the wrapper has its own batch; the engine is proven in its own milestone (M7); the audit's fixes come before the proofs (M9); CP B's answers are the first step of the Close; work that had no owner has one. Rewrites D-981.

### 2.8 Decisions of audit 3 (the record; §24 lists every finding)

- **D-1070. One video never meets the wish card** (3B-01, 3A-16). The choice sets the wish as "asked", and the card is hidden by one appended style rule. In D-1041.
- **D-1071. One video's step answers as the Director's does** (3B-05, 3A-13). `directOneVideo` takes the job's signal and returns `direct-source.ts`'s own outcome type, so today's lines handle a stop, a failure and success. One changed line, `run-source-pipeline.ts:193`; on a computer it calls the same function with the same arguments. A refused pick goes on to shorts. In D-1041, §6.8b, §15.2.
- **D-1072. Sections: 85 seconds decides how many, 90,000 ms is the limit** (3B-02, 3B-03, 3B-07, 3B-09, 3B-10). The voice values, the words and the sentences are cut together; a section without words is not asked; missing sections are counted and shown; a file that cannot load gives the rules' plan. In D-1018, §6.8b.
- **D-1073. No thinning: above 90 seconds the caps are counted per 75 seconds of speech** (3B-04, 3B-08). Checked by arithmetic for every length from 90,001 to 300,000 ms: never fewer units than sections. It sits inside an added helper, so the engine's changed lines stay 8, and at or below 90 seconds the factor stays 1. In D-1017, D-1019. **As read (P512): the factor stays 1 up to 112.5 seconds of speech; between 90 and 112.5 there are two sections and one unit (D-1259).**
- **D-1074. A one video that could not be prepared has a card of its own** (3B-06). The list's card, the only place that shows such a failure today, is never drawn for one video. In D-1041, §12.3c.
- **D-1075. The way in is safe** (3A-06, 3A-07, 3A-08). No file is taken while a job runs; a finished list comes back to Home after a short clip was filmed; the choice stands where the gate stands and says when earlier shorts will be replaced. In D-992, §6.5, §8.5a.
- **D-1076. Setup makes the new folder ready, and the kit's proxy replays by itself** (3C-01, 3C-02, 3C-11). Both are part of Setup. The gate reads the key values from the sibling folder.
- **D-1077. Two questions are asked by catching the tap** (3C-05). "Make a new plan?" and the list's "Start over?". One attribute line in `ShortsPage.tsx`. In D-1034.
- **D-1078. The cloud guards, the lock, the boundary, the timing** (3A-01 to 3A-05, 3A-09 to 3A-12). The guards throw the shape the pipeline knows, with a code no other phone screen shows; the lock is taken again only in the states that work, and held for later batches; `PhoneBoundary` is named as a file every computer may fetch; a re-timed B-roll is saved before the picker closes; Hide keeps its Undo; the legal page's words are found by heading; the pictures of the two builds are kept apart.
- **D-1079. Day 1's memory estimate carries on only what grows** (3B-12, 3C-03). Read at 30 and at 90 seconds of clip. It never removes one video unattended: without the founder's answer, TE-79b decides on day 6.
- **D-1080. Two rows under the video** (3C-06). The scrub bar has the full width; the buttons stand below it, B-roll at the right end. The half sheet is 40% of the screen, so the preview is about 300 px tall. CP A draws it at these sizes. In §7, §8.4.
- **D-1081. The wrapper never stops the build** (3C-07, 3C-08). A project that does not build, or an offline start that crashes, is owed and stands first in the report. The one yes for downloads names everything the first build fetches.
- **D-1082. The way in for Google's reviewers is the founder's choice at the Close** (3C-09). Recommended: one small server change after the merge, a fixed sign-in for one review account. Refines D-1067. No file under `server/` changes in this release's own prompts.
- **D-1083. Each milestone checks what exists** (3C-04, 3C-10, 3C-12 to 3C-22, 3B-13, 3B-14). M4, M5, M6 and M8 each walk their own part of §9; the older suites are named; the base is compared with itself before anything is judged; expected answers are recorded before a line is changed; CI runs because there is a pull request.
- **D-1084. A phone that cannot encode upright Full HD exports at 720p** (the founder, 2026-12-25, at P460's stop; §18.4). The Galaxy M13's H.264 encoder takes 1920 x 1080 and 720 x 1280 and refuses 1080 x 1920 at every setting; the website's gate therefore refused the phone. On a phone only, where Full HD is refused, the gate asks once more at 720 x 1280; a yes lets the phone in, and every export of it uses the "Faster: 720p" profile, for Creator too. A phone that takes Full HD keeps it. A computer is asked nothing more and exports as before. Two changed lines beyond the first table B (`capability.ts`, `start-export.ts:539`). On such a phone "Faster: 720p" is not offered (it is what every export is), and the export screen says "720p" plainly (P478, P479). Refines D-1026 and D-1063.
- **D-1085. The engines fit a 32-bit phone** (the founder, 2026-12-26, at P460's second stop; §18.4). The founder's phone runs a 32-bit Android, so its Chrome is 32-bit, and one page has 4 GB of addresses for everything, whatever memory the phone was sold with. As the website is, a 30-second clip took 3.6 GB of them: "Start over" crashed the page every time, and an export could fail in the sound step. Two causes, two cures, both in `wasm/phone-engine.ts`. **(1)** An engine file that names no maximum has 1 GB set aside per worker, and the face detector's runtime asks for 4 GB; on a 32-bit phone each is given a maximum while it is loaded: 384 MB for the sound worker's, 64 MB for every other, against 310 MB and 39 MB seen. **(2)** The face detector's runtime is the build that also holds the graphics part, 27 MB; on every Android phone the same package's processor-only build is loaded, 14 MB, with the same answers byte for byte. **(3), found in B2 (P460c):** Chrome keeps its translation of an engine file that comes from an address, and starts from it at the next visit; for the face detector's runtime that at times set off the optimising of a giant function (its largest has 886,603 bytes), which took over 600 MB and did not end before the page had no addresses left: a 90-second clip crashed the page in about half the tries. On a 32-bit phone the runtime's file is now handed over without its address, as the two engines' files already are by (1), so nothing is kept. **(4), P460c:** the sound engine asks for the largest piece of addresses that is free, up to 384 MB, and is made as soon as `/app` opens (the phone's boot, `soundFirst`), before the work on a video breaks the piece up: without that, an export after a reload failed in the sound step. A computer gets the very same files and calls as before; a 64-bit phone gets only (2). Three changed lines (`load-core.ts`, `load-render.ts`, `vision-runtime.ts`), one added call in the last, and added lines in `vite.config.ts`, which copies the two files where `phone` is on. For B9: what bounds a longer video on such a phone is the mix, which needs about 3 MB for each second (`experiments.md` TE-79a). Refines D-1037 and D-1042.
- **D-1086. HDR is made normal colour by us, while a frame is decoded** (P476, AP-23; for a phone only). Measured on this computer and on the Galaxy M13 with a chart of known colours: Chrome gives an HDR frame to the graphics card with the file's own values, turned to Rec. 709 primaries and pushed once through the sRGB curve, nothing cut off. So `workers/render/phone-hdr.ts` undoes that, then: the file's curve to light (HLG with its gamma at 1,000 nits, or PQ), normal white at 203 nits, Rec. 709 colours, a soft roll-off above 80% of white, a normal video's gamma. It is worked out once as a table of 49 steps a side and looked up. **Where:** the engine copies each decoded frame into a texture of its own by one browser call (`copyExternalImageToTexture`). On a phone the render worker's two browser calls pass by `phone-hdr.ts`: the one that makes the engine's device, so that it is known, and that copy; an HDR frame is drawn into the engine's texture in place of the copy. No Rust line changes, and there is no second device and no second frame (tried first: 20 ms a frame more on the M13, an export 40% longer). **Devices differ:** the M13's video hardware reads HDR with BT.601's matrix and drops the two lowest of its ten bits, this computer does neither. Told apart by measurement, once a worker: one known picture of 303 bytes is decoded and read. Added lines only in `render/frame-decoder.ts`, through which the preview, the export and B-roll all decode: a 10-bit file is announced when it is opened, and the first HDR frame waits until the engine is ready for it, by the restart D-70 already has. A frame in normal colour is copied by the browser's own call with the same arguments; on a computer neither call is touched. Where nothing can be made ready, the frame is shown as Chrome gives it. The asset worker has no engine: for an HDR B-roll on a phone it asks for a device itself, for the small picture (two lines), and ends with it. **And a longer wait** (`workers/pool.ts`, one line): right after Chrome was started the first picture holds the render worker for about 2 s on the M13, as long as a call waited for it, so an Export tapped at once could fail with "Busy". On a phone a call waits up to 8 s; on a computer 2 s as before.
- **D-1087. The phone's video hardware is asked before anything is paid for** (P476; TE-74). `usecases/phone-video.ts`, `phoneRefusal`: `VideoDecoder.isConfigSupported` with `prefer-hardware` and the file's own stored size, on the clip path and the long path, after the file is probed and before the pipeline. 4K it cannot play: "Film in 1080p."; HDR it cannot play: "In your camera's settings, switch HDR off and film again."; HEVC it cannot play: the same with HEVC. H.264 up to Full HD is not asked (the gate did). A question that cannot be asked refuses nothing. Added lines in `import-clip.ts` and `import-source.ts`, which do nothing on a computer (build plan §4).
- **D-1088. The look and the feel of a native app** (AP-24, AP-25; at B3's start). Where they differ, the values below take the place of the first draft's in §7; §7 holds the final ones, so nobody needs the research they came from. *Look:* neutral grey steps in place of thin outlines (page `#0E0E11`, card and editor panel `#18181A`, modal sheet `#232324`, control `#2E2E2F`, track and pill `#39393B`); the main button `#7C3AED` with a white label, one a screen, and violet almost nowhere else (what the website draws in the brand colour as "selected" or "how far" is off-white here); fully round buttons, 56 px for the main ones; Material Symbols Rounded as inline shapes in one file, outline for idle, filled for selected (Apache 2.0, a line in `web/LICENSES.md`; no package, no icon font). *Feel:* a sheet follows the finger and settles by a true spring that keeps the finger's speed, and can be caught while it moves; a press answers in the next frame with a 10% tint from the finger and a tighter corner, 100 ms later inside a scrolling list; nothing shrinks; screens slide 20% of the width and fade, back is the mirror, by `transform` and `opacity` only; never `startViewTransition`, blur, glow, confetti or a wavy bar; no vibration in B3. The preview is laid out once at its largest size and made smaller by `transform` on its wrapper as the sheet rises; the 96 px picture in the sheet's corner is not built. Undo and redo stand in the row under the video. The percent ring of §8.5 is not built: one bar, the true steps, a time only when it is known. All of it under `[data-device="phone"]`; `tokens.css` is not touched.
- **D-1089. Sign-in comes after the choice of the video, and the video is not lost** (AP-25; at B3's start). It corrects D-994 (sign-in first), D-992's order, §6.5's `canTake()` and §8.1's "Signed out". A signed-out person may choose or record. The file is then held, Home shows its first picture, and the sign-in sheet opens over it. "Busy" is asked before the chooser and again before `dropSource`; "signed out" only at the second place. The mail's link loads the page again, so while the sheet waits the phone keeps a copy of the file in the browser's own storage (at most 500 MB and only with room to spare, one at a time, copied in pieces; deleted when it is taken, when another is chosen, when the sheet is closed, and at the next start if it is older than a day). After the sign-in the work starts by itself, once. Without a copy Home says "You're signed in. Choose your video again." **What does not change:** nothing is sent, transcribed or paid for before the sign-in; captions always come from the cloud.
- **D-1090. The video rests while the editor's sheet moves** (B3's phone test). On the 32-bit test phone half of the sheet's frames came 33 ms apart over a playing video, 11 ms over a resting one. So the video stops when the sheet starts to move and plays on by itself from the same place when it stands (`use-rest.ts`, the report's first remedy). A video that was not playing, or that an export has taken, is left alone.
- **D-1091. The phone's preview at 360 x 640: tried, dropped** (the founder's yes, 2026-12-27, held only for a clear gain). On the real phone, in turn, it drew 25.1 to 25.6 pictures a second against 25.1 to 26.3 at 540 x 960 (experiments.md). `preview-job.ts` stays as it was. What limits this phone is not the number of pixels the engine draws.
- **D-1092. An export can be stopped from its first moment on a phone** (P482, found on the real phone). Before the drawing begins, up to 13 s there, Cancel was off and Android's back did nothing. Both ask now; "Stop" is remembered, the screen says "Stopping", and the job is stopped the moment `cancelJob` can stop it. Until the file is being saved; then Cancel is off, as before.
- **D-1093. "Saved" becomes "Save again" after 5 s** (P482). Chrome may ask "Choose where to download" in a window of its own, and tells the page nothing of a cancel, no focus event either. Within the 5 s a second tap makes no second copy.
- **D-1094. The export screen's picture is sharp** (P482). A video standing in its opening blur (the first 500 ms, `REVEAL_MS`) lends the screen its own first picture in place of the canvas.
- **D-1095. On a phone an export can be stopped before its job begins** (the founder's yes, 2026-12-27; replaces the wait of D-1092). `cancelJob("export")` did nothing while the export was "gating", up to 13 s on the test phone. On a phone it now aborts the export's signal there, and asks no worker, because none holds the job yet; `start-export.ts` already read the signal after each step and ends in `idle`. On a computer that moment is as it was: nothing happens. Added lines in `cancel-job.ts`.
- **D-1096. The brand kit on a phone: a row, and a surface from the video down** (P488b, B5; the founder's answer in B5's pre-flight). V6.10's form is about 900 px high at 360 px and stands in the Style tab before voice, motion and music. On a phone the tab has one row, "Your brand", which opens the form over the rows and tabs, with the video in sight, as the word's (P483) and the tracks' (P486) surfaces do; the cross and Android's back close it. The form stays V6.10's own, placed by rules appended to `brand.module.css`. In Settings it stands open. Free sees it on the video, Creator exports it; on Free the bar says so in place of "Saved". No price.
- **D-1097. The phone's messages stand beside the page, over what is at its bottom edge** (P489, B5). An open sheet makes the page unreachable (`inert`), so a live region in the page would be neither tapped nor read out while one is open, and would lie under it. On a phone the one live region is a child of the body, over the sheets. What has its buttons at the bottom edge says so with `data-foot` (a sheet, the word's surface, the last lines of the work and export screens), and a message is lifted over it by `--ph-lift`; measured when a message comes, a word, sheet, keyboard or screen changes, and only while there is a message. Under the app bar at the highest. A tap on a message leaves the focus where it was, so a word that is being typed is not lost. The computer's messages are as they were.
- **D-1098. What says no on a phone says it once, with its button in sight** (P490, B5). A line that only repeats its button is left out ("Choose another video.", and "Show the video again" on a screen that has no video yet). The card of a stopped preview or a failed change drops its sign and puts its last advice under the buttons, so that at 360 x 740 the button that mends it is seen without scrolling. A phone that cannot run Offcut, and the app whose phone screens did not load (D-1056), get a title and the reason; no form, no demo. `PhoneLimitNote.tsx` holds the used-up month's two sentences, for the sheet under Export and as a line on the ready screen after the last free export; the later screens take the same two.
- **D-1099. On a phone a play reads a small copy of the clip** (B5; the founder's yes in B5's pre-flight: the engine's preview files may change for phones only, and a little sharpness may go while it plays). The cause of the stutter: each picture out of the phone's video hardware costs Chrome's graphics process about 28 ms to read, whatever its size (experiments.md). A picture decoded by the processor does not. So `workers/render/phone-copy.ts` writes the clip once as VP8 (540 on the short side; 720 for a clip on its side), in memory, while the render worker has no call to answer; a play reads it, and goes over to the clip itself where the copy ends or if it cannot be played. The paused picture and every export read the clip itself. HDR clips are not copied (only the engine makes them normal), nor anything past 40 MB (about 105 s). A short is copied once it is on the screen. On a computer none is made.
- **D-1230. A visit whose phone screens failed to load shows no price on the account page either** (P491). The boundary marks such a visit and `decidePhone()` then answers "no phone", so today's `AccountPage` is drawn there, with both price buttons and "Manage subscription"; D-1029 counted that file as covered by the phone's own page. It is not returned as `PhoneAccount` on `pricesHidden()`: if that file is what failed, the page would mark and load again for ever. Instead `Plan()` leaves out the offers and the portal's button when `pricesHidden()`, and the line that asks for payment details is not drawn. A test holds this state. Rewrites D-1029's last clause.
- **D-1231. Where back leads from a plain page** (P491): to where the person came from. A page opened directly has nothing of ours behind it (the router counts its entries from the window's first page) and leads to `/app`, never to `/`; for that it takes one entry of `use-back.ts`, so that Android's back does what the bar does. The sign-in's return takes none: its address still holds the token as it opens, and it leaves by itself. There the bar leads to `/app`, and Android's back to where the link was opened. The pages slide as the screens of `/app` do, and one that the phone moved itself does not slide again.
- **D-1232. The landing page's one difference on a phone** (P492; the founder, 2026-12-27). The line under its buttons is the browser check's answer. Phone mode lets a phone past that check, so where a phone reads today "Offcut does not work on phones and tablets yet.", one that can run Offcut reads what a computer reads: "Your browser can do this." The founder keeps it: today's sentence would be untrue beside a button that opens Offcut. Everything else of the page is today's, price cards included; a phone that cannot run Offcut reads its reason there, as `/app` says it. No word of the landing page is laid over (a test), and "Checking your browser…" is hidden in the app by a rule in `pages.module.css`. Adds to D-1051.
- **D-1233. The anonymous event `upgrade_prompt` on a phone** (P492). The closed export files send it there too, when the month's free exports are used up and after a free export, though no offer is drawn. Settings lists every event, and on a phone it says what this one means there; `phone-overlay.ts` finds the event by its name (`phoneEvents`), since the list is made from the server's. So a phone's numbers for "shown" are not offers that were seen; whoever reads them must know it.
- **D-1234. Words in lists are laid over piece by piece** (P493). The overlay refuses lists, and `phoneLegal` was to hold a section's whole body by its heading (§6.9). As read: a whole body would keep yesterday's sentence on a phone when the website's changes, in a text where that matters most. So `phoneLegal` finds the section by its heading and writes only the piece of text that changes, and `phoneLists` does the same for three lists without headings (`settings.rows`, `controlLegal.rows`, `broll.legal.privacy.body`). A piece that is not there is passed over; a test fails then, so a changed sentence of the website is met. Refines D-1036, D-1078.
- **D-1235. A person with only a phone pays on the website, in the phone's own browser, on one page: `/plans`** (AP-27; changes D-996 and D-1051 for this page alone). As read on 2026-12-28, P492 left no way to pay or to cancel on any Android phone: `startCheckout` and `openBillingPortal` answer "unavailable" in ordinary Chrome too, so a person without a computer could never become Creator. The app stays what Google calls consumption-only: it sells nothing, links to nothing that sells, and opens what the account already holds. The contract is §6.8c.
- **D-1236. `/plans` asks nothing of the phone.** It is no phone screen and does not wait for the engine's check: it opens in any browser and on a phone that cannot run Offcut. Inside the app it goes to `/account`, which has no price; on anything that is no Android phone it goes to `/account` too, which has today's offers. `payingOpen()` stands beside `pricesHidden()` in `platform/phone.ts`: true only where prices are hidden, the visit is not inside the app, and `/plans` has asked for it. The two paying functions let a call through only then.
- **D-1237. The package claims the app's own addresses, not the whole site.** Today `android/app/src/release/AndroidManifest.xml` claims every address of the host, so a link to `/plans` in a mail would open the app, where paying is off. The filter names `/`, `/app`, `/auth`, `/account`, `/settings` and `/legal` instead. A list of what is claimed works on every Android version; a list of what is left out does not (§11.5 O). A new page of the site that the app should open needs a line there.
- **D-1238. After paying, both ends are right.** The server sends the person to `/account?checkout=success`. Android may open that in the app or leave it in the browser: the phone's account screen takes `?checkout=` as today's page does (`confirmCheckout`), says "You are on Creator now.", and in the browser adds "Go back to the app." The app reads the account again when it comes back to the front, so Creator is there without a restart.
- **D-1239. The app never offers the mail.** No button "Email me the link", and no sentence that a link was sent: Google forbids flows inside the app that lead to another way of paying, and the mail would then be one of them. The app says one sentence of the kind Google's FAQ gives as an example, without a link: "Go to Offcut's website to upgrade." The mail goes by itself, from the server, because the limit was reached.
- **D-1240. The limit email** (the founder's idea, AP-27). Sent when a Free account uses the month's last free export on an Android phone, at most once a month for each account, and never to a person who pays or has stopped these mails. The phone is known from the request's own `User-Agent`, read there and not kept, so that a person on the website sees and gets nothing new (AP-13). It is treated as advertising, whatever it may count as: a stop link that works with one tap and without signing in, `List-Unsubscribe` and its one-click header, who sends it, and a postal address. It loads no picture and counts no opening. At most 100 a day, so that sign-in mails always go out: Brevo's free plan sends 300 mails a day in all.
- **D-1241. The mail's link needs no sign-in, and can do one thing.** Many Samsung phones open links in Samsung Internet, where nobody is signed in, and the sign-in mail's link would open the app instead. So the link carries a token (32 random bytes; the server keeps its hash, as with sign-in links) that ends with the month and opens a checkout for that account, and nothing else: it reads nothing and signs nobody in. It stands after `#`, so it is in no log and no referrer, and the page takes it out of the address at once.
- **D-1242. The email is its own batch, B12, after the merge.** The release keeps its promise that nothing under `server/` changes. B12 changes the server on its own branch, behind `LIMIT_MAIL_ENABLED` (off), after the app's Close and before Creator goes on sale. The switch is the founder's, at Render.
- **D-1243. India.** Nothing changes in how a checkout is asked for: the merchant picks the currency and shows UPI by the buyer's country. Two things are said or checked. A UPI app shows a limit of ₹15,000 for a subscription, which cannot be lowered: where the phone's time zone is India, `/plans` says so before the checkout. And "Adaptive Currency" must be on in the merchant's dashboard if the merchant's account is not Indian, or UPI is not offered: the founder looks (§18.3).
- **D-1244. A chooser left without a file closes nothing on a phone** (P496). By the HTML standard a file field that is left without a file sends a `cancel` that goes up through the page, and the picker's native dialog closes on `cancel` (`BrollPicker.tsx`, `onCancel`). A person who looked into the gallery and came back lost the picker. `ui/phone/stay-open.ts`, mounted by `PhoneEditor`, stops the field's own `cancel` inside a dialog on its way down; Android's back, the dialog's own, still arrives. The website has the same behaviour (seen in the test without phone screens): reported, not changed. Refines D-1034.
- **D-1245. As read (P497): a tap on "B-roll" has four answers, and the end card's words are a message.** §6.8a gives `brollAtWatch()` two, "opened" and "no_word". `brollHere(word)` gives back one of the six refusals, and `null` in two cases: the picker is open, or nobody can say now. With two answers the button would be silent in all of them. So it answers "opened" only when the store really has a spot, "no_word" on the end card, the refusal, or "busy". No sheet is open yet, so the screen says each as a message, as the word's sheet does. §12.3a calls "Move back into the video." the button's words on the end card: at 360 px its place is 72 px wide, so the button keeps "B-roll" and the sentence is the message. The end card is the hold that ends the time map (D-685). A word of which nothing is played is passed over; `programAt` would put it at the join and it would win. Refines D-1022, §6.8a, §12.3a.
- **D-1246. Where the clip comes from, after the first choice** (P498). The two large choices are the picker's first step only. Once one is tapped, both stay in reach above it as today's segmented control, so one tap leads from Stock to My clips and back; no step back and no second way out is needed, and Android's back closes the picker from any step (D-1034). What was found stays while the picker is open, as on a computer. "Change" on a row still begins on its clip, and a suggestion on Stock with its search. Refines D-1021.
- **D-1247. As read (P499): the second step is a phone's file, and a range has one answer more.** (1) §15.2 puts lines into `Start.done()`. The words' steps, a switched-off "Add", a "Done" that waits and a reason seen without scrolling need more than that at 360 px, so a phone draws `PhoneBrollStart` in place of `Start`, by three added lines, as `Sources` gives way to `PhoneBrollSources`; the clip's loop and both changes are the website's. (2) `shownLength(at, clipLeftMs)` cannot ask a worker, so it reckons with the words' own program time, the 80 ms a B-roll comes early, and the scene's 0.8 and 8 seconds. It is used only for a placed B-roll whose words or clip were changed; a new one shows the room the scene gave, a placed one its report's span. (3) `retimeBroll` answers one of the six reasons, `null`, or `failed`: the write failed, or nobody can say now. Neither may close the picker as if it had worked. (4) After a refusal undo and redo are put back as they were, not one step taken off: the write had emptied redo, and at 50 steps dropped the oldest. If the old range cannot be written back, its step stays, and Undo is the way back. (5) A neighbour that would move or go is answered as `too_many`; one that was refused and now has room may come back. (6) The scene says `too_many` for a full video and for words that have a B-roll already, so the phone's sentence is true for both and names no number: "There is B-roll here already, or this video has all it can hold." Refines D-1023, §6.8a, §12.3a, §15.2.
- **D-1248. As read (P500): the row's sheet acts by itself, and never beside the picker** (D-1024). The row says its times and "Edit"; a row that is off or refused has no times and can be edited too. In the sheet "Done" takes the words (`retimeBroll`), the fit changes at once as today's button does, and "Change clip" and "Remove" first let the sheet go: a sheet makes the page under it untouchable until it is gone, and the picker would open inside that page. Words that were moved and not yet taken go along to the picker, whose "Done" takes both in one step. The empty tab's button is the one under the video, wide, and means the same moment. A row's words are cut after two lines; the sheet and a screen reader have more. The suggestions keep their one button. Refines D-1024, §9.4.
- **D-1249. Measured (P501, TE-80): a phone refuses an own B-roll clip over Full HD that its video hardware does not play, and says 1080p.** Chrome answers "supported" to 4K in general and the first picture then fails, which showed "Offcut can't read this video", untrue advice. A phone is asked for its hardware (TE-74); one whose hardware plays 4K keeps it, and a question that cannot be asked refuses nothing. A computer is not asked. The one sentence for a clip that is too large is §12.3c's, in place of P496's. Also found on the real phone: the download with its Cancel, and a download's failure, stood out of sight above twelve results; on a phone they stand at the bottom of the screen.
- **D-1250. The picker has its own place in the history on a phone** (P502, D-1034). It is a `<dialog>`, and D-1246 took it for granted that Android gives back to an open dialog first. A browser's back did not: the editor closed under the picker, which stayed open over Home. `PhoneEditor` now registers the picker as every sheet of the app is registered. Where Android closes the dialog itself, its place is taken back quietly. A computer is untouched.
- **D-1251. On a phone a play over a B-roll reads a small copy of it too** (P501b; the founder's yes in B7's pre-flight: phones only, only if a clear stutter is measured). Measured (TE-80): 18 to 22 pictures a second over B-roll, pauses up to 261 ms; the same picture perfectly even would change 29.8 times; without B-roll 26 to 27. The cause is D-1099's. `workers/render/phone-broll-copy.ts` has D-1099's `SmallCopy` write only the seconds a B-roll shows and one more, in memory, after the clip's own copy, one B-roll at a time, never during a play, an export or any call of the worker; its file is open only for that. Twelve are kept at most. Until a copy is whole, and wherever it does not reach, the clip itself is read as before. After: 26 to 30 pictures a second, the longest pause 99 ms, also right after "Add"; an export takes as long as before (136 to 143 s) and at most about 130 MB more. The paused picture and every export read the clip itself. On a computer `copyFor` does nothing and no line of the file runs.
- **D-1252. A long page with nothing on it leads to Home, and what was let go of does not come back** (P503). `/app/long` has no place to choose a video on a phone: choosing is Home's. Opened by its address, or after "Cancel" and "Start over", it goes to Home. A finished list a person started over stays on the phone, as on a computer; Home kept an empty place for it and a short clip would have brought it back. Now the long page tells the intake when a person leaves it empty (`longLeft()`), and until the page is loaded again nothing of it comes back.
- **D-1253. On a phone the question stands before the transcript** (P503). The waiting screen shows every sentence of the video, about nine screens for twelve minutes, and "What do you want from this video?" came after them. The page scrolls as a whole there, so the sentences are drawn last.
- **D-1254. A kept short is copied into memory before it is saved** (P507). The next short's export removes the file of the one before it, while Chrome may still be asking where to save, or another app still be reading what was shared. So the finished short is copied first (about 10 to 60 MB), and Save goes on to the next by itself. Where the copy fails the file itself is saved, and the next short waits for "Next short".
- **D-1255. Stopping the kept shorts leaves the website's batch as it is** (P507). `export-shorts.ts` has no way to stop. The phone's stop cancels the short in hand by today's `cancelJob`, and each one after it as it comes, until the batch says it is done. Measured on the emulated phone: under a second for a batch of one that was being made.
- **D-1256. The kept short saved last can be saved again** (P510b). Chrome tells the page nothing of a cancelled "Choose where to download" (D-1093), and the kept shorts go on by themselves. So the copy of D-1254 stays in memory until the next one is saved or the screen closes, behind a quiet "Save short n again": while the next is made, and at the end. One copy, never more.
- **D-1257. Filler words leave a new video by themselves, on every device** (P510c; the founder, 2026-12-28: "make it really cut … don't go overboard"). The switch of D-519 starts on and is remembered like the music's (`filler-default.ts`). While it is on, `with_fillers` (`offcut-plan/src/fillers.rs`) replaces V-7's `Words` cuts by its own choice: the plan's, and the fillers as they are written; `BREATH_MS` 350, V-7's 1.5 s between joins, at most 100 of a clip's 1,000. One that `timemap::build` cannot place is left out and the cuts are chosen again. With the switch off, and for every clip made before, the cuts are the ones of before. **An exception to "a computer sees nothing new", by the founder's word;** the prompt and `server/` do not change.
- **D-1258. Two old browser tests follow the filler switch** (P510e). `cuts-list.spec.ts` and the test "prompt v3" of `cuts_applied.spec.ts` were written when "Remove filler words" started off; D-1257 turned it on for a new clip, and the two were not run then. Now they expect it on. The proof that the switch decides stays, and is one step longer: the words cut is there without a click, leaves when the switch goes off, and is back when it is on again. Nothing else in the two files changes. The next free numbers are D-1259, then **D-1260 to D-1299** (the founder, 2026-12-28).
- **D-1259. The caps are counted once up to 112.5 seconds of speech, not 90** (P512; as read, under D-1017 and D-1073; decided unattended, reversible). The plan says that beside two named test lines no frozen test changes. Seven tests of `offcut-plan/tests/validate_look.rs` say otherwise: each holds a clip's limit (at most two lists, two quotes, four transitions …) on a made-up talk of 150 words whose last word ends at 105,100 ms, which D-1017's formula counted twice. Those tests stay as they are, so the added helper gives way: `by_speech` answers 1 up to `COUNTED_ONCE_MS` = 112,500 (a unit and a half), and D-1017's formula above. The 8 changed lines are the plan's. **What it costs:** D-1073's rule "never fewer units than sections" holds from 112,501 on. One video with 90 to 112.5 seconds of speech is asked in two sections and has one clip's limits for both, so when both sections fill a limit the later one loses. For P519 (B10): let the join share a limit between the two sections there. The other way is one number in those seven tests (150 words → 120), which is the founder's to allow; then the threshold goes back to 90,000. The B-roll count is not affected: it changes at 90,000, as planned.
- **D-1260. The title and the end card keep no filler in** (P514; a repair of D-1257). `with_fillers` leaves a filler alone where an item of the plan is shown on it. `HookTitle` and `EndCard` are anchored on the whole clip, so every video with an end card kept all its fillers. The two kinds are left out of that question; every other item still protects its word.
- **D-1261. One video as built** (P515 to P518; decided unattended, reversible). **(1)** One commit for the four prompts: they share their files. **(2)** The room One video needs is counted: the file, 576 KB a second for the sound files, 1,020 KB a second for the export, and 200 MB to spare; a phone that does not say how much is free is believed. **(3)** "Uses about 3 of your 40 stylings this month" is not shown yet, because before B10 one video uses none; **P524 adds it**. **(4)** "Choose the video again" puts the source back to where a reload finds it before the copy, and hands the file to `dropSameFile`: the captions are not paid for twice. **(5)** One video that is open behind Home is let go of by `phone-intake.ts` before another file is read (`backToShorts`).
- **D-1262. V6.11's new background and title behind the head are not on a phone** (P518c; the founder, 2026-12-30, for version 1 of the app). Neither the "Background" section (`StylePanel.tsx`) nor the "Title behind you" switch (`PlanItemList.tsx`) is drawn while `phoneState().phone`, whatever `new_background` and `words_behind` say; so nothing on a phone fetches the cutter's model or starts its worker. A computer keeps both. `build:e2e:phone` has both flags on, as the live site will. The words of the two sections are named in `phone-banned.test.ts` as never drawn; the two legal texts have phone wording.
- **D-1263. Two sections share one set of limits up to 112.5 seconds of speech** (P519; as read, under D-1259 and D-1073; decided unattended, reversible). The engine counts a clip's limits once up to there and drops what comes last, so two full sections would leave the video's second half bare. In that window only, `joinPlans` gives each limit's places in turn, the first section first, and what one leaves free goes to the other; punch words have their own limit of 4. The numbers stand in `plan-sections.ts` as `CLIP_LIMITS`, `PUNCH_LIMIT` and `COUNTED_ONCE_MS`, and a test reads them in `catalog.rs`, `catalog_look.rs` and `validate.rs`. Above 112.5 seconds nothing is thinned (D-1073). As read (P519): `joinPlans` therefore takes where the speech ends as a fourth argument; the typed numbers are made in `web/src/workers/plan-units.ts`, because the linter lets no other folder make them (TS §10.1).
- **D-1264. A section that has answered is not asked again** (P520; fills in D-1018, D-1020; decided unattended, reversible). Between two sections the person may stop, or Android may close the app. The answers so far stand on the phone under `offcut.onevideo.answers`, with a short sum of what was asked (the catalog, the cuts and music asks, the sections, the words with their times) and never the words themselves; the same ask finds them and asks for the rest only, any other ask does not. They go when the plan is made, and with the choice's own key when another video takes its place. How many sections have no plan stands under `offcut.onevideo.missing`, bound to the source. When a phone keeps nothing, both live as long as the page. As read (P520): "Regenerate" is known by a plan record that exists already (`plans-repo.ts`), because a late plan (one the AI was not reached for) is asked for only without one, and takes what it can get.
- **D-1265. The time of one video's export stands in a question of its own** (P523; fills in D-1026; decided unattended, reversible). §12.3b gives the sentence "Before the export" and no place; the editor's bar has no room for a third line. So Export on one video opens a sheet with it: "Export it", "Not now". Not for a short, not when the last free export asks (its sheet says the time too), not when the finished file is still at hand. `EXPORT_RATE` in `one-video.ts` is 1.7, from shorts on the founder's phone; P521's reading replaces it.
- **D-1266. Where the missing part is said, and what is counted** (P524; decided unattended, reversible). The sentence is a card above the editor's tabs that leads to Visuals, and stands over the list there, because a person who opens the video on another tab would never see it. The count is the recording's length in sections of at most 90 seconds, before captions exist; so it says "about". No line without the person's numbers, with the AI off, or with the month's stylings used up. The plan's "not finished" sentence of §12.3b is not added: the late-plan notice with "Try again" is there.
- **D-1267. One video is not offered where Chrome is a 32-bit program** (P521; the founder's rule for this night: "3 minutes on a 32-bit phone if three runs of three hold", else hidden there). None of three runs at 2:58 gave a whole film: no room for the sound, the music left out, the phone's heat guard. `ONE_VIDEO_MAX_NARROW_MS` is 0; 120,000 would offer up to two minutes, which held once, in a tab just opened. 64-bit phones keep 300,000, never measured on a real phone. The export's rate is 2.3 (measured 2.14 and 2.25).
- **D-1268. How `/plans` stands on a phone** (P525b, as built; refines D-1235, D-1236, D-1238). *Paying is open only while the page stands:* `openPaying()` is asked for as it is drawn and ended as it goes, so no other page of the same visit can pay; and never inside the app, whoever asks. *It has no bar and takes no step of the history:* it is no phone screen, and Android's back closes it or leads to where the person was. *Signed out* the offers are drawn and held, over today's form. *An account that could not be read* shows no offer: who is still billed must not be sold a second one, and the server refuses it too. *The front:* one watcher (`phone-front.ts`) reads the account again when a phone's page was away for five seconds or more; the root of the phone's page keeps it, in the app and in Chrome alike, since a person in Chrome pays beside an open video too. *On a computer* the address leads to `/account`; the small page that says so is fetched there, and no screen of a phone is.
- **D-1269. Where a phone points to the plans** (P525c, as built; refines D-1235, D-1239). *Three places:* the account's card, under the month's used-up exports (the export's sheet, the line after an export, the shorts that were left out), and under the month's used-up long video, where the website has its two offers. Inside the app each says its sentence and holds nothing to tap; in a phone's Chrome each has "See plans". *The link opens beside the page:* paying leaves the page for the merchant's, and a single video that is open does not outlive that; the page with the video stays, and reads the account when the person comes back (D-1268). *The scan for prices* lets the two sentences of the app through as words alone: in a link or a button they are found. *The package's list of addresses* is held against the site's routes by a test, so that a new page is met there.
- **D-1270. One video is offered up to 3 minutes; and a 32-bit phone hands the sound's parts over as copies** (P525d; the founder, 2026-12-31, AP-28; refines D-1016, D-1267). *The limit:* `ONE_VIDEO_MAX_MS` is 180,000. The engine's `ONE_VIDEO_MAX` stays 300,000 and no engine line changes: the page offers less than the engine reads, and its test still holds the page's number at or below the engine's. No 64-bit phone was ever measured; the number is raised in that one constant when one was. `ONE_VIDEO_MAX_NARROW_MS` stays 0: a 32-bit phone is not offered one video (two minutes held once in a tab just opened, and failed after a short). *The sound:* `soundParts` in `usecases/phone-video.ts` gives the sound worker's call its arguments. On a phone whose Chrome is 32-bit the voice and the music are copied, each into a piece of its own, and the copies are handed over (the call's `transfer`); the arrays the page keeps are not touched; the effects go the usual way. A copy that cannot be made, a 64-bit phone and every computer: the request as it is, with no second argument, as today. One changed line in `usecases/sound-program.ts` (table B) and its import; `eslint.phone.js` names the one new import. **Not measured on a phone:** the case that lost its music was three minutes on a 32-bit phone, which is no longer offered there; what is left is more room for a 90-second export late in a visit. P527's three exports in a row look for the music in each.
- **D-1271. The icon is drawing 1, at 88%** (P526; the founder at B11's pre-flight, 2026-12-31: "Icon 1"; fills in §11.1). The mark of the look page, a short cut in two, white on the violet ground; inside the package it is drawn at 88% of the look page's size, so that every corner lies inside the 66dp circle that each launcher shape shows whole. One adaptive icon gives the round and the squared shapes; the same drawing is the one-colour (themed) icon. No separate round picture: Android 12, the oldest version the app installs on, always has adaptive icons. The splash is the mark in the brand's violet on the dark ground `#0E0E11`, which is also the colour of both bars; the name is "Offcut"; version 1.0.0, code 1. The 512 px picture for the store is the middle 72dp of the same drawing (P529).
- **D-1272. `/delete-account` is the address for deleting an account without the app** (P529a; the founder at B11's pre-flight, 2026-12-31, AP-29: "a new small page"; fills in §11.3 step 7). Google wants an address that loads without error, names the app, lets a person ask without the app and says what is kept; the site's own "Delete account" stands behind the sign-in. So one new page, `web/src/ui/pages/DeleteAccountPage.tsx`, with its words in `copy/delete-account.ts` (★, drafts until CP B): how to do it oneself; the site's own contact address as a mail link, and "within 30 days"; what is deleted; what is kept (the merchant's billing records, the anonymous events for 90 days, the videos on the person's own device). It asks the server nothing and needs no sign-in. *Where it exists:* one row in `routes.tsx`, in a build with `phone` on alone, fetched by its own route alone, as `/plans` is (D-1235); with the flag off the address is unknown, as today. **A computer can open it too:** the second agreed exception to "a computer sees nothing", at an address nothing on the site links to. *The package does not claim it* (D-1237's list stays six): a link to it opens the phone's browser, never the app, so it works whether or not the app is there. On a phone the bar says "Offcut" and its arrow leads Home, because the page's own way back is hidden there as on the legal pages. **A request by mail is carried out by hand:** no tool for it exists; `close.md` says how (P533).
- **D-1273. The store kit as written** (P529; fills in §11.3; decided unattended, reversible). *The pictures stay out of the repository:* the screenshots show the kit's own clip, a real person, so they lie in `C:/Users/Mayan/app-review/store/` with the icon and the feature picture, and `listing.md` names that folder. *One data type more than §11.3 names:* **Diagnostics**, for the stage timings and error codes among the anonymous events, which carry a random id kept on the phone and are therefore not anonymous in Google's sense; the founder may strike it at the Close. *Target audience:* 18 and over, recommended. *The listing says which phones work* by graphics (Qualcomm, ARM), by the Xclipse chips left out with five Galaxy models as examples, by 4 GB, and that some older phones export 720p. *The limits it names are the app's own words:* a long video up to 45 minutes; one video up to 3 minutes (AP-28). *The Console's menu names* are written from knowledge of the Console, not read in the founder's account: the sheet says to search for the bold words when a name has moved, and the memory rule's number is marked "not verified".
- **D-1274. The audit before the merge, and what became of it** (P530, P531; the report: `sh2clips/reports/app-audit-before-merge.md`). *The package where the device is no phone* (1.1, the blocker): `decidePhone` hides prices and closes paying when the page was opened by the Android package (its referrer, or the visit's mark) although the browser's hints name no phone: a tablet, a Chromebook, Chrome's "Desktop site". Phone mode stays off there, as after a failed phone screen (D-1028); the display mode is not asked, so a computer's own window keeps its prices. The store sheet leaves tablets and Chromebooks out of the catalogue. *A late part that fails to load* (4.1): `ui/phone/late.ts` asks three times before the failure reaches the boundary, and the editor fetches its late parts when it opens. *The lock* (5.1, 5.2): `holdAwake` releases a lock that arrives after it was let go, **on a phone only** (`phoneAllowed()`): the same slip exists on a computer in the base, and stays there, because a computer does not change in this release (AP-13); table A gains `platform/wake-lock.ts`. A batch of shorts holds the lock only while a short is being made. *Google's wording* (1.2): read on 2026-12-31 on Google's own help page: an app in which nothing can be bought may give "additional information about purchasing options without direct links", with the example "Go to our website to upgrade your subscription to Premium"; the two sentences of D-1239 stay. *The word "buy" on a legal page* (found by the walks after `main` came in, not by the audit): the Refund Policy now says "Creator is charged when you buy it"; wherever prices are hidden it reads "when the plan starts" (`copy/phone-legal-pay.ts`: the phone's overlay takes the piece, and `LegalPage.tsx` lays it for a visit that shows the website's own pages, which is a phone whose screens did not load and the package off a phone). A draft until CP B, like every legal word of a phone. *The count of engine lines* (3.1): eight for one video (D-1017) and a ninth for the filler words (D-1257, `cuts_api.rs`, in table A since P510c); §15.6 now says so. *Left as they are, with the reason:* "Checkout step" in Settings' list of events (1.4: true in a phone's own browser, where `/plans` pays); the word "Pricing" in the landing page's bar when the app shows that page on a tablet or after a failed screen (1.5: it leads to nothing and shows no price; an old style file would have to change); `saturating_add` in `fillers.rs` (3.3: cannot overflow, and an engine change means every proof again); the two stale marks and the waiting copy (4.2, 4.3: harmless as read). *The founder's, at CP B:* "Up to 45 minutes" on Home while 1.5 hours is taken (7.1); "Go back to the app." (7.3); the contact address (7.5). *At the merge of `main`:* the legal page's words about buying (7.2).

---

## 3. Dependencies and environment

- **The new folder's packages: one install, which needs the founder's yes at B1's pre-flight (D-1076).** `pnpm install --frozen-lockfile` in `offcut-app` and in the base folder `$KIT/base`: the lock file's own packages, the ones the website already uses, nothing new.
- **In the page: no new dependency.** The sheet, the gestures and the share call are written with what the browser gives.
- **In Rust: no new crate and no new dependency.** B9's added functions and changed lines use what the touched crates already import (`offcut-types`, `offcut-plan`, `offcut-scene`, `offcut-wasm-render`). The wasm is rebuilt by the existing script; its size is read before and after (P528).
- **On the server: nothing.** No route, no migration, no variable. Its next deploy compiles the engine's changed lines as dead code (D-1017).
- **In the tests: none.** Playwright's own phone emulation and its connection to a debugging port are part of the installed version (1.63.0, **read**).
- **For the Android package: one round of downloads, which needs the founder's yes at B1's pre-flight (D-1064).** `androidbrowserhelper` 2.8.0 and what it pulls (`androidx.browser` 1.10.0, `androidx.core` 1.17.0, `androidx.appcompat` 1.7.0, Guava 33.4.8, Kotlin's libraries), and the Android plugin's own `aapt2` and lint tool, from Google's Maven and Maven Central, to this computer only; none enters the website's build. Gradle 8.13 and the Android Gradle plugin 8.13.0 are already in this computer's cache, and the Gradle wrapper's four files are copied from a project Android Studio made here. Google's project generator is not used.
- **Tools on this computer (read):** Android Studio's Java 21.0.7 (`C:/Program Files/Android/Android Studio/jbr`; the `java` on the path is 24 and `JAVA_HOME` is empty, so the kit's build script sets it); the Android SDK (build-tools 35.0.0 and 36.0.0, platform `android-36`); `adb` (not on the path: called as `$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe`); a debug keystore. Missing at Setup: stop and ask.
- **Accounts:** a Play Console account (the founder's, $25). At the Close, the reviewers' way in (D-1082). No other new service, host or key.
- **The phone:** a Samsung Galaxy M13 5G, Android 14, Chrome 158 (D-1048). USB debugging on; Samsung's Auto Blocker off for the week; Chrome up to date. The phone and this computer are joined by `adb reverse`, so the phone opens the test build as `http://localhost:4184/app`: the kit's proxy, which stands in front of the preview (4183) and the local API (8080) and sends the two isolation headers the live site sends. A browser treats `localhost` as a secure place, so WebGPU, the device store and the codecs are offered there. It is a **different site** from the live one: its stored projects, its storage allowance and its sign-in are separate, and the sign-in is against the kit's local API. What is proven there holds for the mechanism, not for the live account; the live check is the Close's.

---

## 4. File tree (new files; each under a checked root gets its TS §5 row in the prompt that creates it)

```
docs/app/
  appimplementation.md        this plan
  appbuildplan.md             runs, milestones, stops        
  coding-promptsapp.md        the SAB, Setup, P457 to P533, Close   
  experiments.md              TE-73 to TE-80, G-15
  appchangelog.md             the record, from Entry 1
  store/listing.md            the Play listing's words and the data-safety answers (P529)
  store/console-steps.md      the founder's Play Console sheet (P529)

scripts/
  app-gate.sh                 the release gate (Setup)

web/
  eslint.phone.js             the import policies of the phone's files (P458)

web/public/.well-known/
  assetlinks.json             D-1004 (P467, on the branch app-assetlinks)

web/src/platform/
  phone.ts                    isAndroidPhone, shownAsApp, allowPhone, withdrawPhone, phoneAllowed,
                              hidePrices, pricesHidden, landingPricesHidden (§6.2)          (P458)
  phone-encode.ts             orUpright720: the gate's answer about the encoder (D-1084) (P460)
web/src/wasm/
  phone-engine.ts             onPhone, forThisDevice, PHONE_ORT_BUILD: the engines on a phone (D-1085) (P460)
web/src/platform/
  phone-share.ts              canShareFile, shareFile                    (P477)
web/src/state/
  phone-store.ts              { phone, inApp } and its reader             (P458)
  phone-ready-store.ts        the finished short waiting for Save/Share   (P477)
web/src/usecases/
  start-phone.ts              decidePhone(): synchronous, before the first render; denyPhone;
                              the root component's holder (D-1027, D-1052)                  (P458, P459)
  phone-deliver.ts            keep, save, share a finished short          (P477)
  phone-signin-return.ts      the refresh when the app comes forward      (P472)
  phone-intake.ts             Record / Choose: one way in                 (P471)
  phone-video.ts              hdrOk() for the three import places; phoneRefusal (D-1087)   (P476); soundFirst (D-1085) (P460c)
  broll-at-time.ts            the watched moment → its word and clause    (P497)
  retime-broll.ts             a placed B-roll's new range of words        (P499)
  one-video.ts                P513 the constant and its test (never above the engine's); P515 the choice; P516 the making
  plan-sections.ts            the AI's plan asked in sections and joined  (P519 pure; P520 asked)
web/src/workers/media/
  phone-hevc.ts               onPhone, hevcClipOk, the HDR route's constant, hdrBrollOk   (P476)
web/src/workers/
  protocol-one-video.ts       the input and answer types of the new worker method        (P513)
web/src/copy/
  phone-words.ts              the words of the phone's own screens        (P469 on)
  phone-overlay.ts            the words that replace desktop words        (P459 the mechanism; entries in each prompt; complete in P493)
web/src/ui/phone/
  boot.ts                     the overlay, the root component stored      (P458 the empty file main.tsx loads; P459)
  PhoneRoot.tsx               the boundary, the router, PhoneChrome; data-device and the viewport (P459)
  PhoneBoundary.tsx           the error boundary: a mark, then a reload   (P459)
  PhoneChrome.tsx             app bar for the plain pages (settings, legal, sign-in return) (P491)
  PhoneEditorPage.tsx         which of Home, Work, Editor, Export shows   (P471)
  PhoneHome.tsx               Record, Choose a video, Continue, the counter (P471)
  PhoneSignIn.tsx             the sign-in sheet, no price line            (P472)
  PhoneWork.tsx               the processing screen of a single clip      (P473)
  PhoneEditor.tsx             the editor's layout: preview, tabs, sheet   (P474)
  PhoneAppBar.tsx             back, state, undo, redo, Export             (P475)
  PhoneAsk.tsx                the question sheet: "Start over?", "Stop the export?",
                              "Make a new plan?", the last free export (D-1034)             (P469)
  PhoneTransport.tsx          play, scrub, one frame back and forward     (P480)
  PhonePreviewTouch.tsx       the touch layer on the preview              (P484)
  PhoneWordSheet.tsx          the buttons around the editor's own field (D-1033)            (P483)
  PhoneExport.tsx             progress, "Your short is ready", Save, Share (P478)
  PhoneLongPage.tsx           the long path's frame                       (P503)
  PhoneExportShorts.tsx       the kept shorts, saved one at a time (D-1030) (P507)
  PhoneAccount.tsx            the account screen, no price                (P491)
  PhoneLimitNote.tsx          the line that stands in for an upgrade prompt (P490)
  PhoneBrollButton.tsx        the B-roll button under the video           (P497)
  PhoneBrollTiming.tsx        "From … to …", by words                     (P499)
  PhoneChoice.tsx             "One video" or "Shorts"                     (P515)
  BottomSheet.tsx             the sheet primitive, three heights          (P469)
  use-back.ts                 a sheet or a state as a history entry       (P469)
  use-insets.ts               safe areas and the keyboard                 (P469)
web/src/ui/styles/
  phone.module.css            the phone shell's own styles                (P469)
  phone-tokens.css            sizes and spaces under [data-device="phone"] (P464)

crates/                       added files, added lines, and D-1017's 8 changed lines
  offcut-types/src/one_video.rs        ONE_VIDEO_MAX (with_limit is added inside assembly.rs)  (P511)
  offcut-plan/src/one_video.rs         pick_one_video                                        (P513)
  offcut-wasm-render/src/one_video_api.rs   the page's entry for pick_one_video              (P513)

web/tests-e2e/
  phone.spec.ts               the emulated phone, end to end   (P481 first path; grows in P492, P494, P502, P509, P525;
                              whole at M4, M6, M8 and after the audit's last fix, §14.3)
  phone-off.spec.ts           a computer's requests and engine answers against the base (P514);
                              flag off, and flag on on a computer (P532)
  (unit tests beside each new file; web/src/config/pricing-readers.test.ts is the price source test, P492)

android/                      not a checked root; no TS §5 rows (P465; the release variant in P467; finished in P526)
  settings.gradle             pluginManagement + dependencyResolutionManagement: google(), mavenCentral()
  build.gradle                plugins { id 'com.android.application' version '8.13.0' apply false }
  gradle.properties           android.useAndroidX=true   (no path of this computer in it)
  gradlew, gradlew.bat, gradle/wrapper/gradle-wrapper.jar, gradle/wrapper/gradle-wrapper.properties   (copied, D-1064)
  local.properties            git-ignored: the SDK's path
  .gitignore                  build/, .gradle/, local.properties, *.apk, *.aab, *.jks, *.keystore
  app/build.gradle            namespace and applicationId com.offcut.app; minSdk 31; compileSdk 36; targetSdk 36;
                              versionCode 1; versionName "1.0.0"; Java 8 source level;
                              debug   { applicationIdSuffix ".debug"; launchUrl "http://localhost:4173/app" }
                              release { launchUrl "https://offcut-one.vercel.app/app"; signingConfig from the environment; unsigned when it is missing }
                              dependencies { implementation 'com.google.androidbrowserhelper:androidbrowserhelper:2.8.0' }
  app/src/main/AndroidManifest.xml
  app/src/release/AndroidManifest.xml      only the autoVerify link filter (the test app must not claim the live site's links)
  app/src/main/java/com/offcut/app/LauncherActivity.java     our small activity (§6.10)
  app/src/main/res/values/strings.xml      the app's name (asset_statements is a resValue of each variant in app/build.gradle: each names its own site)
  app/src/main/res/values/colors.xml       the bar colours, the splash background
  app/src/main/res/xml/filepaths.xml       needed by the splash
  app/src/main/res/drawable*/splash.png, mipmap-*/ic_launcher*.png, mipmap-anydpi-v26/ic_launcher.xml (adaptive, with a one-colour layer)
  store-assets/               icon sources, the feature graphic
```

Outside the repo: `$KIT` = `C:/Users/Mayan/app-review/kit/` (the phone stack's scripts; `harness/build-keyed-phone.sh`; the Android build script that sets `JAVA_HOME`; the two scripts the founder starts for the key and the signed build; the debug link file the proxy serves; the founder's six clips; the phone's readings; the CP A drawings, which are throwaway pages; the store screenshots; the CP pages), the signing key (`C:/Users/Mayan/app-review/keys/`, never in git), the runner (`sh2clips/app-runner.md`; `sh2clips/CLAUDE.md` is V6.9's until its Close has run).

---

## 5. Build order

### 5.1 Batches

Eleven batches in seven days (AP-17, AP-20): 77 prompts; and four more by AP-27 (2026-12-28): B10b and, after the merge, B12. The computer may run through the night for work that needs no phone. A prompt that runs on the real phone needs it on the cable, awake and unlocked ("Stay awake" in the phone's developer options, the founder's setting; not left on overnight). Each batch that touches the real phone has a phone sheet for the founder (D-1046); a real-phone line that waits for it is "owed" and does not hold the next batch.

| Day | Batch | Prompts | What exists at its end | The founder |
|---|---|---|---|---|
| 1 | **B1** The phone, measured | Setup, P457 to P464 | The flag, the test build, phones let in, the boot. The phone's own numbers. The look, drawn (CP A) | **About 2 hours of hands on day 1, over about 4 hours near the phone.** Before: the phone plugged in, Auto Blocker off, six clips (the two HDR ones from another source if the phone cannot film HDR), the yes/no of §18.3. During: the phone sheet (camera, lock, share). After: CP A |
| 1 to 2 | **B2** Phone video, the wrapper | P476, P465 to P468 | Phone video accepted, with HDR; the Android project; the test app on the phone; the upload key; the `release` app; the assetlinks file ready to merge | The key script (5 minutes, their own terminal); one small merge; a Play Console account started |
| 2 | **B3** A recording reaches the editor | P469 to P475 | The sheet, Home, Record, sign-in, the work screen, the editor on the phone with its tabs | CP A's answers, if not given yet |
| 2 to 3 | **B4** Export and share | P477 to P482 | Export, Save and Share; the first path tested; on the real phone | The phone sheet (10 to 20 minutes) |
| 3 | **B5** Every control | P483 to P490 | All of §9 reachable by touch; every message | none |
| 3 to 4 | **B6** Account, prices, words | P491 to P495 | Account, settings, the plain pages; no price anywhere; phone words everywhere | The phone sheet |
| 4 | **B7** B-roll in front | P496 to P502 | The B-roll button under the preview, stock or own, placed at the moment being watched, with timings a person sets and changes | The phone sheet; one 4K clip of their own |
| 4 to 5 | **B8** The long video | P503 to P510 | The wish card, the list, more, the picker, kept shorts | The phone sheet; one long video of their own |
| 5 | **B9** One video: the engine and the path | P511 to P518 | The engine's 8 lines, proven on computers (M7); "One video or shorts"; the path from the transcript to the editor | none |
| 6 | **B10** One video: the plan and the export | P519 to P525 | The AI's plan made in sections; five minutes measured on the phone; its export | Before: one 5-minute recording of their own on the phone. The phone sheet (30 to 45 minutes: three five-minute runs started and watched) |
| after B10 | **B10b** Paying from a phone (AP-27) | P525b, P525c | `/plans`, the app's addresses, the words, the walks again | none |
| 7 | **B11** The app | P526 to P533 | The signed bundle; the walk on the real phone; speed; the store kit; the audit, its fixes, then the website-unchanged proofs; CP B | The signing script; the phone sheet; after it: CP B (about 1 hour in all) |
| then | The **Close** | | CP B's answers worked in; merged dark; after V6.9's Close the flag on; the live check in the installed `release` app; internal testers; the closed test started; the tag | CP B's answers, the merge, the variable, the Play Console sheet, the review mailbox, "tag" |
| after the Close | **B12** The limit email (AP-27) | P533b, P533c | The server's mail, its link, its stop; one real mail | The postal address; the words; the merge; the switch at Render |

**What exists on day 7:** the test app (`debug`), which works on the founder's phone while it is on the cable; the signed bundle; the store kit. **What comes at the Close:** the app that works on its own, on the live site; the testers. The Close of the app needs V6.9's Close first (D-986).

A useful product exists after B4 (a recording to a shared short in the phone's Chrome). If the release stopped at the end of any batch from B1 to B8, the flag stays off and the website is as it was. From B9 on the engine's 8 lines are in the branch; they are proven in the same batch (M7), and without that proof they are taken out (D-1044). **If M8 is not green at the end of day 6, one video is hidden and ships in 1.1 (AP-20); B11 still runs on day 7.**

Until B8 gives the long path its phone frame, a video over 90 seconds on the phone shows the long path's desktop screens at the phone's width: they work and are not yet framed. The walks of M3 to M5 use recordings under 90 seconds.

### 5.2 Prompts

**B1: The phone, measured (day 1)**

- **Setup.** `scripts/app-gate.sh` (the newest gate copied, with this release's base, branch and lists); `$KIT` and its phone stack (the proxy on 4184 in front of the preview on 4183 and the local API, **which replays by itself**: with a switch on it answers `/api/v1/transcribe`, `/api/v1/plan` and `/api/v1/shorts` from the kit's recorded answers of the clip in use, so a phone with no script attached (TE-75, the walks by hand) gets them too; with the switch off, requests go to the local API with the real keys and the ledger is read before and after; `adb reverse`; `harness/build-keyed-phone.sh`; the Android build script with `JAVA_HOME`); the test account on the local stack set to the Creator plan, so that Free limits and offers do not cut the walks (the Free states are walked by the emulated spec); the changelog's first entry; the `.gitignore` lines. **The folder made ready** (D-1076): `pnpm install --frozen-lockfile`; the first wasm build with its own `target/` (`CARGO_INCREMENTAL=0`); `fixtures/.cache`, `fixtures/.gen` and `fixtures/.gen-local` copied from `offcut/` (all git-ignored); `corpus/long` and `.env` read from `offcut/`, never copied; the local API is the kit's, built from `offcut/` (no server file differs). The same recipe makes the base folder `$KIT/base` that P514 and P532 compare with. **M0:** `gate: ok` on the unchanged tree; the phone's model, chip and WebGPU written down (already read from the founder's screenshots, D-1048; the memory total added); a script attaches to the phone's Chrome and reads a page. The last line of M0, "the test address opens on the phone", is ticked after P457, which makes the folder it serves.
- **P457. The flag, the test build, the Playwright projects.** `phone` in `features.ts` with D-986's rule of ten and its test line; `build:e2e:phone`; `dist-phone` on 4183; the projects `media-phone` (a phone's size, touch) and two `screens` projects; whether a worker under the emulated phone reports "mobile" and "Android" (D-1037); the `screens` project run once on `dist-control`, and the states that build cannot draw written down.
- **P458. Phone mode.** `platform/phone.ts`, `state/phone-store.ts`, `usecases/start-phone.ts` (`decidePhone`, `denyPhone`, the "denied" mark, `pricesHidden`, "inside the app"); `main.tsx`'s `start()` and its added lines (D-1050), with `ui/phone/boot.ts` as the file it loads (its `bootPhone` does nothing yet; P459 fills it); the one changed line of `capability.ts`; `web/eslint.phone.js` and its two lines in `eslint.layers.js`. A test that the built phone page reaches its first picture, and a source test that neither `main.tsx` nor the boot holds a top-level `await`.
- **P459. The boot.** `ui/phone/boot.ts`, `PhoneRoot.tsx` (`data-device` on `<html>` and the viewport, off on the landing page; `/` to `/app` inside the app, tried before the first render and on a later move), `PhoneBoundary.tsx` (the mark and the reload), the added lines of `App.tsx`; the overlay's mechanism (`phone-overlay.ts`: strings, functions, the three spread copies, the import-time test); the added lines of `ui/dev-hooks.ts` (the seed kept). The built names of the phone's files are read from this first build and §6.3's list is fixed. With the flag on, the founder's phone reaches today's desktop page.
- **P460. TE-73 and TE-79a: does the engine run on this phone?** The eleven checks, each timed on three cold starts; the reported memory; the GPU's limits; a 90-second clip processed and exported at 1080p and 720p through today's page, each stage timed; the memory of all of Chrome's processes with the editor open and empty, at the peak of a 30-second clip and at the peak of the 90-second one. **Five minutes = the 90-second reading + 3.5 × (the 90-second reading − the 30-second reading);** the export's time is scaled by the length. The phone's total memory (`adb shell cat /proc/meminfo`) is written beside it. If a check only misses its 2 seconds: the one changed line of `capability.ts:26`, with its test, in this prompt.
- **P461. TE-74: phone video.** What the phone's camera films as found (codec, HDR on or off), before any setting is changed. The six clips through preview and export on the phone, with the two locks opened in a scratch build: what is decoded, how HDR looks beside the phone's own player (pictures side by side), an HDR clip as B-roll, a 4K clip under 90 seconds; whether the files carry the HDR sign. The pictures go to CP A.
- **P462. TE-75: the phone's habits.** The camera round trip ten times, and whether the recording is in the gallery when the page was closed; which chooser "Choose a video" opens and whether a video in Downloads can be reached; leaving the app and locking the screen for 30 seconds, 90 seconds and 6 minutes during processing and during export, with the script detached (D-1066): leaving and coming back by `adb` (`KEYCODE_HOME`, then `am start`), three waits; locking by `KEYCODE_SLEEP`, 90 seconds only; the founder only unlocks; the same video chosen twice (the size and the first 4 MiB's hash).
- **P463. TE-76: save and share.** Where a download lands and whether the gallery shows it; Share to three apps with a 20 MB and a 45 MB short (from a throwaway page of the kit with one button, served by the proxy; to a chat with themselves or a draft, never posted); the sound against the picture in an export made on the phone (the AAC delay, written with the phone's model and Chrome's version, D-1011).
- **P464. The phone's sizes, and the look. Push 1, and the draft pull request `app-build` → `main` (CI runs on pull requests only). M1.** `phone-tokens.css`; **the CP A page:** six key screens (the editor with the B-roll button among them) in two looks, and the icon, opened on the phone itself, with its four questions (§18.2). The drawings are throwaway pages made for the question; they live in `$KIT`, not in the repo, and no component is built from them.

**B2: The wrapper (day 1 to 2)**

- **P465. The Android project by hand, `debug`, installed (TE-77, part 1).** The founder's yes for the one download first. §4's files, with D-1064's versions and build recipe; the `debug` variant built, installed by USB, opening the test build; the script of M0 attached to the page inside the test app. The merged manifest read once, and anything the library added that version 1 does not use taken out.
- **P466. The wrapper's corners.** Chrome pinned, tried with Samsung Internet as the default browser; what `display-mode`, `document.referrer` and the `mobile` hint say inside the app (so that "inside the app" of D-1051 is right); the sign-in shared between Chrome and the app; the debug link file served by the kit's proxy and the app full screen on `localhost` (if not: the address bar is accepted and written down; the documented Chrome switch is the second try).
- **P467. The upload key, the `release` variant, the assetlinks file.** The key made by the founder's script (D-1064); the `release` variant built and signed through the same kind of script; `web/public/.well-known/assetlinks.json` with the upload fingerprint only, on its own branch `app-assetlinks` cut from `origin/main`, pushed with its own pull request, with its TS §5 row, scanned by the gate's key patterns, for the founder's early merge (a deploy of the site: not while a step of V6.9's Close is running). If the founder is not there: the `release` lines of P467 and P468 are owed, and the build goes on **(U)**.
- **P468. The `release` build against the live site (TE-77, part 2). Push 2. M2.** Installed by USB beside the test app; after the merge: the live "not supported yet" page full screen; after one good online start, a cold start in aeroplane mode shows Chrome's own "no internet" page inside the app and no crash. Owed until the merge.

**B3: A recording reaches the editor (day 2)**

- **P469. The sheet.** `phone.module.css`, `BottomSheet.tsx`, `use-back.ts`, `use-insets.ts`, `PhoneAsk.tsx`; no pull-down reload (D-1035); Android's back against a native `<dialog>`, tried. `copy/phone-words.ts` starts here.
- **P470. The primitives by touch.** The touch blocks appended to `primitives.module.css` and `controls.module.css`; `Tooltip.tsx` by tap, only for controls with `aria-disabled` (D-1032).
- **P471. Home and the way in.** `PhoneEditorPage.tsx` and the early return in `EditorPage.tsx`; `PhoneHome.tsx`, `phone-intake.ts`: Record, Choose a video, Continue (also after a list and then a short clip: the card is there again, D-1075), "Try a sample" where the build has it; no file is taken while a job runs; the hand-over of a short file done by the intake itself (audit A-14); the wait for the session and the cloud (D-1031); the storage ask (D-1002); the gallery line after a lost recording (D-993).
- **P472. Sign-in on the phone; never the model.** `PhoneSignIn.tsx`, `phone-signin-return.ts`; sign-in before the first video; the two guards of `run-pipeline.ts` (D-1031); the return page's phone words through the overlay.
- **P473. The work screen.** `PhoneWork.tsx`: progress, awake for a single clip (the added lines of `run-pipeline.ts`, D-1038), Cancel, the refused and the failed clip, the music wait, "Checking…".
- **P474. The editor's frame.** `PhoneEditor.tsx`: the same preview canvas on top, the five tabs, the existing panels inside the sheet; the watermark line under the preview.
- **P475. The app bar and "Start over?".** `PhoneAppBar.tsx`: back, the saved state, undo, redo, Export with its counter and blockers; the question sheet; the logic copied from `TopBar` and `SidePanel` (D-989).
- **P476. Phone video accepted.** *(Built in B2, first, by the founder's order of 2026-12-26: HDR accepted, AP-23.)* `phone-video.ts`, `workers/media/phone-hevc.ts`, the three `hdr_ok` places, the one changed line of `media.worker.ts`, the two of `asset.worker.ts` (D-1039, D-1040): short HEVC accepted; HDR by route C until the founder has answered CP A, then one constant.

**B4: Export and share (day 2 to 3)**

- **P477. Save and Share.** `platform/phone-share.ts`, `phone-deliver.ts`, `phone-ready-store.ts`; the one import and one line in `start-export.ts`'s `deliver()` (D-1030).
- **P478. The export screen.** `PhoneExport.tsx`: progress, awake during the export (D-1038), "Stop the export?", "Your short is ready".
- **P479. The export's other doors.** The last-free-export question, "Try again", "Faster: 720p" where the website offers it, the saved file offered again.
- **P480. Play, scrub, step.** `PhoneTransport.tsx`, in its two rows (§8.4), with the B-roll button's place kept free.
- **P481. The first path, tested.** `phone.spec.ts`: home, sign-in, a clip, the editor's tabs open, export, the ready screen, at 360 and 412 px.
- **P482. On the real phone. Push 3. M3.** Record, a short, Share to another app; each step timed and photographed into `$KIT`.

**B5: Every control (day 3)**

- **P483. Captions by touch.** `PhoneWordSheet.tsx` around the editor's own field (D-1033); follow playback, block times, hidden words, "Change all".
- **P484. The preview by touch.** `PhonePreviewTouch.tsx`: captions up and down with the snaps, a wide video sideways, tap a word; the added guard in `PreviewGestures.tsx` and the one added line in `PreviewPlayer.tsx`.
- **P485. Style.** Style cards, progress bar, numbers, motion: sizes, lists as sheets.
- **P486. Sound.** Voice cleanup, music with its track list and "Your own music file", sound effects (`SoundRows.tsx`).
- **P487. Visuals.** The plan's rows, the hook row, "Regenerate plan" / "Improve with AI" with "Make a new plan?", the late plan, the text extras with Copy, the B-roll suggestions and notes.
- **P488. Framing and cuts.** Caption position, the framing slider, parts, cuts, filler words.
- **P489. Messages, part 1.** Toasts above the bottom edge and inside an open sheet, the live region, undo in a toast, the toast that asks to sign in.
- **P490. Messages, part 2.** The error, rejection, blocker and preview-failure cards with phone words; the cloud failure with "Try again"; two audio tracks; `PhoneLimitNote.tsx`; the "not supported" page on a phone (the added lines of `UnsupportedPage.tsx`).

**B6: Account, prices, words (day 3 to 4)**

- **P491. Account, settings, the plain pages.** `PhoneAccount.tsx` and the early return in `AccountPage.tsx`; `PhoneChrome.tsx` in the phone's root (D-1052); the pages' own Back links hidden by rules appended to `pages.module.css`.
- **P492. No price anywhere.** The guards (D-1029); the two paying functions; the source test on `PRICES_USD`'s readers; the drawn walk over every route, dialog and state; the landing page at a phone's size, not inside the app, equal to the base's picture with its price cards.
- **P493. Phone words everywhere.** The overlay completed for the screens built so far; the banned-words scan over them, as a part of `phone.spec.ts`, so that M6 and M8 run it over the later ones; the import-time test (D-1036).
- **P494. Every control, tested on the emulated phone.** §9's table walked by the spec, for the rows built so far (§5.3, M4), with the paths no earlier prompt owns: the word's sheet, the preview's drag.
- **P495. On the real phone. Push 4. M4.** M4's part of §9's table by hand on the phone sheet.

**B7: B-roll in front (day 4)**

- **P496. The asset box, the rows, the Stock tab.** At a phone's size: adding from the phone's chooser, the list, the search; `editor.module.css`'s sheet rules.
- **P497. The button and the watched moment.** `PhoneBrollButton.tsx` and `usecases/broll-at-time.ts` (D-1022) with their tests. The button is put into the transport's row in P498, when the picker has its one mount.
- **P498. The picker's one mount.** The added lines of `BrollPicker.tsx` (null at the two old mounts, the new export, the phone parts in `Sources` and `Start`, loaded with `lazy`); mounted once in `PhoneEditor.tsx`; the button in the transport; the two large choices; refusals shown inside the sheet.
- **P499. Timings.** `PhoneBrollTiming.tsx`, `usecases/retime-broll.ts` (D-1023): steppers by words, the length, write-then-read for a placed one, one undo step.
- **P500. Changing one later, and the words.** The added lines of `BrollRows.tsx`: rows with start and end, the row's own sheet, the button in the empty Visuals tab; §12.3a's words.
- **P501. TE-80: B-roll on the real phone.** Real stock searches, a download and the looping preview; the founder's own 4K clip; an export with four B-rolls against one with none (also the test of five decoders at once); `brollsMissing` = 0.
- **P502. B-roll in front, tested, and on the real phone. Push 5. M5.** The spec: add at the watched moment, set its timing, change it, remove it. The same by hand on the phone, exported.

**B8: The long video (day 4 to 5)**

- **P503. The long path's frame.** `PhoneLongPage.tsx` and the early return in `LongPage.tsx`: start, gate, the two progress bars, waiting, the page's own problem cards, the converting note; the frame's `data-one-video` with its rule (D-1070, never set until B9 makes one video); awake kept across the later stages (the added lines of `run-source-pipeline.ts`, D-1038).
- **P504. The wish card on the phone.** Its three choices, the controls, the typed line with its labels, above the keyboard; the text keyboard for times (the added lines of `WishCard.tsx`).
- **P505. The list.** Rows, Keep, Delete, Open, the note, "Ask for more shorts", "Best moments without AI", the counters, the list's "Start over" behind its question (the attribute line of `ShortsPage.tsx`, D-1077).
- **P506. The picker on the phone.** Search, first word and last word by tap, times (the added lines of `TranscriptPicker.tsx`), length, title.
- **P507. The same file again, and the kept shorts one at a time.** The file-again screens with phone words; `PhoneExportShorts.tsx`, with `ExportShortsBar.tsx` drawing nothing in phone mode; the first line of `canChooseFolder()` and the accessor in `export-delivery.ts` (D-1030); the batch's "Faster" and "Try again".
- **P508. A short from the list, in the editor.** "Back to all shorts", parts, the short's export.
- **P509. The long path, tested.** `phone.spec.ts` grows: a replayed long video from the card to an exported short; the picker; the kept shorts.
- **P510. The long path on the real phone. Push 6. M6.** One real long video → the wish → a kept short exported and saved; one run through the real chooser by hand (D-1066).

**B9: One video: the engine and the path (day 5)**

- **P511. The read door (Rust).** `ONE_VIDEO_MAX`, `with_limit`, changed line 1, the test line `tests/assembly.rs:145`, the comment line; the tests: equal answers at and below 90,000 ms, the new limit, the drift test of `from_parts` against `with_limit`. The expected answers are written first, with the test green on the unchanged line, and only then is the line changed.
- **P512. The caps and the B-roll count by length (Rust).** Changed lines 2 to 8, the helpers, the test line `validate.rs:1165`; the "equal answers" tests with the edge at 90,000 and 90,001 on both sides, their expected answers recorded on the unchanged lines first.
- **P513. `pick_one_video` and its door to the page.** The function and its wasm entry; the added lines of `load-render.ts`, `render.worker.ts` and `protocol.ts`, with `protocol-one-video.ts`; the page's constant in `one-video.ts` and its test (never above the engine's); the wasm rebuilt.
- **P514. The engine proven on computers. M7.** `cargo test` and clippy for every crate that reads an `Assembly` or calls `validate` (`offcut-types`, `offcut-plan`, `offcut-scene`, `offcut-text`, `offcut-wasm-core`, `offcut-wasm-render`); the named older media suites, each on its own rebuilt folder; `phone-off.spec.ts`'s first part: the base against itself once (requests and engine answers), then the same clips through a build of the base and through this build on a computer (one of 88 to 90 seconds with an end card, whose recorded plan holds more than the cap of one kind and five punch words, with 13 B-rolls placed; one short joined from several parts; one ordinary clip), the `/plan` and `/transcribe` bodies and the engine's answers equal. A failure here is a stop **(S)** (D-1044).
- **P515. The choice.** `PhoneChoice.tsx`; `canBeOneVideo`; the choice kept as "pending" and bound to the source's id (D-1041), with `askWish` and no wish card (D-1070); not offered where Chrome reports under 4, or without room (D-1042).
- **P516. From the transcript to the row.** `usecases/one-video.ts`'s making; the branch inside `direct()` (D-1041, D-1071), with its tests for "Start over" during the pick, a failed write, and a refused pick; the row with no rules marker; the stage `directed`; "Try again" after a failure repeats the row and not the request.
- **P517. Copy, prepare, open; a reload at each stage.** The existing steps run for the one row; the editor opens by itself when the row is ready; `isOneVideo` after a reload; a reload while the file is read, at the transcript, at the row and during the preparation each go on (or ask for the same video again).
- **P518. One video's screens. Push 7.** No list, no more-card, no picker; back and "Start over"; the editor opened directly, also after a reload; the card for a failed copy or preparation, before and after a reload (D-1074).

**B10: One video: the plan and the export (day 6)**

- **P519. Sections, as pure functions.** `usecases/plan-sections.ts`: `cutSections` with its fallback, `joinPlans` with the table of fields and a test that walks every kind of item; ids; the clip-wide items; the seams; each section's body against the server's own rules (`route.rs:113-157`) as a table.
- **P520. Sections, asked.** The one added block in `planForLook`; section 1 alone first; the failure rule; "Regenerate plan" and "Improve with AI" for one video. The recorded answers for the spec are made here from recorded plans the kit already has, by cutting a long video's transcript (no new recording).
- **P521. TE-79b: five minutes on this phone.** The real path, three times, one of them through the real chooser by hand: the memory of all of Chrome's processes, the time to prepare, whether the framing path is whole after its finishing pass, the export at 1080p and 720p, the file's size, the saved file played in the gallery and uploaded once by the founder's own hands (private or unlisted, deleted after), the phone's temperature. The limit is set from it.
- **P522. The editor at five minutes.** The transcript with about 800 words, scrubbing, the Visuals rows, B-roll's count; the sound's memory; the music's loop.
- **P523. Export at five minutes.** Awake; the time said before it starts; "Faster: 720p" for a Creator; room checked; Save; a failure starts again with plain words. All in phone files.
- **P524. What it counts, and its words.** One export; one styling a section, said before the start and at "Regenerate"; §12.3b's and §12.3c's words.
- **P525. One video, tested, and on the real phone. Push 8. M8.** The spec with the cut-up 4-minute recording from the choice to "ready". The founder's own 5-minute recording → one video → exported → saved; into G-15.

**B11: The app (day 7)**

- **P525b. The plans page.** `/plans` for a phone outside the app: the plan, the two offers, managing and cancelling; `payingOpen()`; the return from the checkout on the phone's account screen (D-1235, D-1236, D-1238, D-1243).
- **P525c. The app's side of it. M8b.** The package claims named addresses (D-1237); the app's sentence (D-1239); "See plans" on the account in ordinary Chrome; the price walk and the word scan again.
- **P526. The package, finished.** Icon (round, squared and one-colour), splash, colours, the app's name, the portrait opt-out; version 1 (code 1); the signed bundle and the signed test package built by the founder's script. If the founder is not there: built unsigned, the signed bundle owed **(U)**.
- **P527. The real phone, end to end (TE-78, G-15).** The paths through the `debug` app on the test build; times, temperature, battery; one long-video run through the real chooser by hand. It runs alone: P528 measures this computer and P529's screenshots need this phone. P529's texts may be written meanwhile.
- **P528. Speed and size on computers.** The page's size with and without the flag; the wasm's size; a computer's times unchanged.
- **P529. The store kit.** `docs/app/store/listing.md`, `console-steps.md` (with the device exclusions of D-1065 and the App access step of D-1067), the screenshots from the full-screen app, the feature graphic, the data-safety answers, the privacy and account-deletion addresses.
- **P530. The audit before the merge.** One fresh agent reads the release against this plan.
- **P531. The audit's fixes,** each with its test.
- **P532. The proofs, after the fixes. M9.** The base against itself first (the noise); `phone-off.spec.ts` whole; the two `screens` projects; the named older media suites again only where their inputs changed since P514; requests and engine answers against the base. A fix a proof asks for is made here and that one proof is run again.
- **P533. The CP B page, copy-back, the report. Push 9. M10.**

- **P533b. The limit email: the server** (batch B12, after the Close). The table, the trigger, the mail, the daily cap, the stop (D-1240, D-1242).
- **P533c. The mail's link, and one real mail. M11** (batch B12). The token's checkout, `/plans` opened from the mail, the live check (D-1241).

Ticks: Setup ☑ · P457 ☑ · P458 ☑ · P459 ☑ · P460 ☑ · P461 ☑ · P462 ☑ · P463 ☑ · P464 ☑ · P465 ☑ · P466 ☑ · P467 ☑ · P468 ☑ · P469 ☑ · P470 ☑ · P471 ☑ · P472 ☑ · P473 ☑ · P474 ☑ · P475 ☑ · P475b ☑ · P476 ☑ · P477 ☑ · P478 ☑ · P479 ☑ · P480 ☑ · P481 ☑ · P482 ☑ · B5a ☑ · P483 ☑ · P484 ☑ · P485 ☑ · P486 ☑ · P487 ☑ · P488 ☑ · P488b ☑ · P489 ☑ · P490 ☑ · P491 ☑ · P492 ☑ · P493 ☑ · P494 ☑ · P495 ☑ · P496 ☑ · P497 ☑ · P498 ☑ · P499 ☑ · P500 ☑ · P501 ☑ · P501b ☑ · P502 ☑ · P503 ☑ · P504 ☑ · P505 ☑ · P506 ☑ · P507 ☑ · P508 ☑ · P509 ☑ · P510 ☑ · P510e ☑ · P511 ☑ · P512 ☑ · P513 ☑ · P514 ☑ · P515 ☑ · P516 ☑ · P517 ☑ · P518 ☑ · P518c ☑ · P519 ☑ · P520 ☑ · P521 ☑ · P522 ☐ · P523 ☑ · P524 ☑ · P525 ☑ · P525b ☑ · P525c ☑ · P525d ☑ · P526 ☑ · P529a ☑ · P527 ☐ · P528 ☑ · P529 ☑ · P530 ☑ · P531 ☑ · P532 ☐ · P533a ☑ · P533 ☐

### 5.3 Milestones (the lists are in `appbuildplan.md`)

| M | Ends | The line that matters most |
|---|---|---|
| M0 | Setup (its last line after P457) | `gate: ok` on the unchanged tree; the phone's model, chip and WebGPU are written; a script reads a page on the phone; the test address opens in the phone's Chrome |
| M1 | P464 | The phone's numbers are written; TE-74's pictures are on CP A's page; CP A's page opens on the phone |
| M2 | P468 | The test app installs and opens the test build; the upload key exists; the `release` app shows the live site full screen and survives an offline start (owed until the merge) |
| M3 | P482 | On the real phone: Record → a short → Share, with no step that needs a computer |
| M4 | P495 | Every row of §9.1 to §9.3, §9.5 and §9.7, the rows of §9.4 that are not B-roll, and the rows of §9.8 whose prompt is at or before P495, is "reached by touch at 360 px", or is on §5.4's list with its reason; no price on any route or dialog that exists; no banned word on those screens |
| M5 | P502 | On the real phone: a stock clip and an own 4K clip added at the watched moment, the timing set and changed, both in the exported short; §9.4's B-roll rows reached by touch |
| M6 | P510 | On the real phone: one real long video → the wish → a kept short exported; §9.6 and the rest of §9.8 reached by touch; the price walk and the word scan run again over the long path |
| M7 | P514 | On computers: every "equal answers" test green; the older media suites green on their own builds; a computer's requests and its engine's answers equal the base's |
| M8 | P525 | On the real phone: a 5-minute recording → one video with the AI's plan through all of it → exported and saved; the price walk and the word scan over its screens |
| M8b | P525c | `/plans` sells and cancels in a phone's browser and cannot be reached inside the app; no price anywhere else |
| M9 | P532 | After the audit's fixes: flag off = today; flag on, on a computer = today; a computer's requests and its engine's answers equal the base's |
| M10 | P533 | The test app passes the walk; the signed bundle, the store kit and CP B exist |
| M11 | P533c | One real mail reaches the founder, opens outside the app, and leads to the checkout; "stop" works; a computer's exports send nothing |

### 5.4 If the days run short (AP-7, AP-17, AP-20): what is hidden on the phone until 1.1, in this order

**First of all, by the founder's word (AP-20): one video.** If M8 is not green at the end of day 6, the choice is hidden and one video ships in 1.1 (D-1044). Before that, inside the other batches:

1. "Your own music file".
2. The text extras (hook, post caption, hashtags).
3. The hand picker.
4. Phone HDR (route C of D-1001).
5. One video's limit, lowered from 5 minutes to what TE-79b shows the phone holds (down to 3 minutes).

Each is hidden cleanly in phone mode (not drawn), named in the report and in §13. **Never cut:** Record, Choose, sign-in, captions, style, music from the library, pauses and cuts, the plan's visuals and transitions, **the B-roll button with stock and own clips**, export, Save, Share, the long video to shorts with the wish card. A prompt for one of these that cannot be made green is a stop **(S)**, not a cut.

---

## 6. Contracts

Names and shapes are fixed here; a prompt that needs another name stops and records it. All TypeScript, no `any`.

### 6.1 The flag (`web/src/config/features.ts`, added lines)

```ts
phone: boolean;            // default false
// rule: phone needs high_res, director, long_video, cuts, finished_look, music,
//       cloud_transcribe, shorts_control, layers, stock_broll   (D-986)
```

The code's flag object is `FEATURES` (`features.ts:177`). Test build: `OFFCUT_FEATURES_ON` = the full set of `build:e2e:control` plus `brand_kit` (on live since V6.10; the founder's yes for the app, 2026-12-27) and `phone`, into `web/dist-phone`, served on **4183**; Playwright project **`media-phone`**.

### 6.2 Phone mode

```ts
// platform/phone.ts   (imports nothing from config: the layer rule)
export function isAndroidPhone(hints: { mobile: boolean | undefined; platform: string | undefined }): boolean;
export function shownAsApp(match: (query: string) => boolean, referrer: string, marked: boolean): boolean;
//   display-mode standalone or fullscreen, or the referrer begins "android-app://com.offcut.app", or the session mark (D-1051)
export function allowPhone(): void;            // called once, by decidePhone
export function withdrawPhone(): void;         // the boot failed, before startApp ran
export function phoneAllowed(): boolean;       // what the gate's one line and canChooseFolder() read
export function hidePrices(inApp: boolean): void;   // called once, by decidePhone; never withdrawn
export function pricesHidden(): boolean;       // the flag is on and the browser is an Android phone's
export function landingPricesHidden(): boolean;     // pricesHidden() and inside the app

// state/phone-store.ts
export interface PhoneState { phone: boolean; inApp: boolean }
export const PHONE_OFF: PhoneState;            // { phone: false, inApp: false }
export function phoneState(): PhoneState;      // synchronous; set before the first render; PHONE_OFF on a computer

// usecases/start-phone.ts   (a few lines, imported statically by main.tsx and App.tsx; it draws nothing)
export function decidePhone(): PhoneState;
//   reads the hints through the exported browserProbe (capability.ts:87-89), the session's "denied" mark, and in the
//   test builds window.__offcutDev?.phoneSeed; sets the store; calls allowPhone and hidePrices.
//   An Android phone with the "denied" mark: PHONE_OFF, and hidePrices all the same.
export function denyPhone(): void;             // withdrawPhone, the store back to PHONE_OFF, the root component cleared
export function setPhoneRoot(root: PhoneRootComponent): void;   // called by the boot
export function phoneRoot(): PhoneRootComponent | null;         // what App() reads
export { pricesHidden, landingPricesHidden } from "../platform/phone";   // a component may not import platform
export { PHONE_OFF } from "../state/phone-store";                        // so main.tsx needs two imports only
```

`platform/capability.ts:265` becomes `notMobile: start(() => probe.mobileHint() !== true || phoneAllowed()),`. It is the only reader of the mobile hint (audit A, "checked"). "Mobile and Android" also matches an unfolded foldable and a small tablet in mobile mode; the layout is made for 320 to 480 px and stays usable above.

**Three rules for every line that reads phone mode** (D-1050):

1. Nothing at a file's top level reads `phoneState()` or `pricesHidden()`: a file's top level runs when it is imported, before `decidePhone()`. They are read inside the component or the function.
2. A guard may stand before a component's hooks only because the store never changes while a component is mounted. A failure does not flip the store: it marks the session and reloads. Each guard is still placed after the component's last hook. No tool checks hook order in this repo.
3. `phoneState()` and `pricesHidden()` are plain functions, not hooks.

**The test hook.** In the test builds only, `ui/dev-hooks.ts` keeps what a test seeded on `window.__offcutDev` before the page loaded (`installDevHooks()` overwrites the object at import, so its first added line reads the seed and the object gains `phoneSeed`). The seed can force "inside the app" and name a test file. `decidePhone` reads it from `window.__offcutDev` through the global type, under `DEV_HOOKS`; a use case does not import `ui/`. Playwright's emulated Android phone already reports `mobile` and "Android" (**assumption** about the installed version; read in P457). On the real phone the hook fetches the test file through the kit's proxy from the test server; it serves the editor's way in, not the asset box's chooser. Such a file lives in Chrome's own store and is not a picked file (D-1066).

### 6.3 The boot

```ts
// main.tsx: two imports; lines 11 to 17 wrapped, unchanged, in start(); then six lines (D-1050)
function start(): void {
  // Not awaited: the page renders at once and fills in as the start proceeds.
  void startApp({ restoreSession: window.location.pathname !== ROUTES.authCallback });

  const root = document.getElementById("root");
  if (root !== null) {
    createRoot(root).render(<App />);
  }
}
const phone = FEATURES.phone ? decidePhone() : PHONE_OFF;
if (phone.phone) {
  void import("./ui/phone/boot").then((m) => m.bootPhone()).catch(denyPhone).finally(start);
} else {
  start();
}

// App.tsx: one import and two lines before the return
const Root = phoneRoot();
if (Root !== null) return <Root router={router} />;

// ui/phone/boot.ts   (fetched only on a phone)
export function bootPhone(): void;
//   lays the words' overlay over the copy objects; stores PhoneRoot through setPhoneRoot

// ui/phone/PhoneRoot.tsx
export function PhoneRoot(props: { router: DataRouter }): ReactElement;   // types from react-router and react; PhoneRootComponent is declared in usecases/start-phone.ts
//   <PhoneBoundary> around <RouterProvider router={router} /> and <PhoneChrome router={router} />.
//   Sets data-device="phone" on <html> and the phone's viewport tag while the address is not "/", and takes both
//   away on "/". Inside the app (phoneState().inApp) sends "/" and unknown addresses to "/app" by
//   router.navigate(…, { replace: true }): before the first render, and for a later move from a
//   router.subscribe callback, in a microtask.

// ui/phone/PhoneBoundary.tsx
//   an error boundary: on a failed lazy() it sets sessionStorage "offcut.phone.denied" and reloads.
//   Used around the root, and again inside each page's early return (D-1052).
```

**No top-level `await`, anywhere.** The boot imports the copy objects and the store, which the build puts into the entry's own file; an entry that waited for the boot at its top level would wait for a file that waits for the entry, and the phone would show a white page for ever. With the lines above the entry has finished before the boot's import answers, so the boot may import from it freely. Neither `main.tsx` nor `boot.ts` may hold a top-level `await`: a source test in P458 fails if one appears. A computer on a flag-on build runs `decidePhone()` (synchronous, no fetch) and `start()`, and nothing else.

**What a failure does.** The boot fails to load: `denyPhone()` runs, then `start()`; `startApp`'s check then refuses the phone as today. A phone screen fails to load later: the boundary marks the session and reloads; `decidePhone()` then answers "not a phone" for the rest of that visit, and no phone file is asked for again, so there is no loop. Prices stay hidden in both cases.

**"A phone file", for the proofs, is a list of built names** (D-1057), as `control-off.spec.ts:19-20` does for the control:

```
/\/assets\/(boot|Phone(?!Boundary)[A-Z]\w*|BottomSheet|use-back|use-insets|phone-overlay|phone-words|phone-tokens|phone\.module|phone-intake|phone-signin-return|phone-share|broll-at-time|retime-broll|one-video|plan-sections)-[\w-]{8}\.(js|css)$/
```

The exact names are read from the first phone build in P459 and the list is fixed then. **As read (P459, 2026-12-25):** the first build puts the boot, the words, the root and the boundary into one file, `boot-<8 letters>.js`; no other phone file exists yet, and a computer asks for none (`/app` and `/` read on the built page). The pattern stands as written; each later `lazy()` screen is its own `Phone…` file. `PhoneBoundary` leaves the boot's file for a shared one when the first page imports it (P471). A computer that does not pretend to be a phone fetches none of them. A few phone files are imported statically by old files; the build puts them into the entry's file or into a shared file that every computer fetches, and each does nothing on a computer:

| Phone file | Imported statically by |
|---|---|
| `platform/phone.ts` | `capability.ts`, `save-folder.ts`, `start-checkout.ts`, `open-billing-portal.ts`, `start-phone.ts` |
| `state/phone-store.ts` | `start-phone.ts`, the old components' guards |
| `usecases/start-phone.ts` | `main.tsx`, `App.tsx`, the price guards |
| `usecases/phone-deliver.ts`, `state/phone-ready-store.ts` | `start-export.ts` |
| `usecases/phone-video.ts` | `import-clip.ts`, `import-source.ts`, `ui/phone/boot.ts` |
| `workers/media/phone-hevc.ts` | `media.worker.ts`, `asset.worker.ts`, `phone-video.ts` |
| `ui/phone/PhoneBoundary.tsx` | `EditorPage.tsx`, `LongPage.tsx`, `AccountPage.tsx` |
| `wasm/phone-engine.ts` (added to this table in P531, the audit's 2.1) | `wasm/load-core.ts`, `wasm/load-render.ts`, `workers/pool.ts`, `workers/render/asset-feed.ts`, `workers/vision/vision-runtime.ts` |
| `workers/render/phone-hdr.ts` | `workers/asset.worker.ts`, `workers/render/frame-decoder.ts` |
| `workers/render/phone-copy.ts` | `workers/render.worker.ts`, `workers/render/preview-job.ts` |
| `workers/render/phone-broll-copy.ts` | `workers/render/asset-feed.ts` |
| `platform/phone-encode.ts` | `platform/capability.ts` |
| `usecases/phone-video.ts`, also | `usecases/sound-program.ts` (D-1270) |
| `platform/phone.ts`, also | `platform/wake-lock.ts` (D-1274) |
| `copy/phone-legal-pay.ts` | `ui/pages/LegalPage.tsx`, `copy/phone-overlay.ts` (D-1274) |

`PhoneBoundary.tsx` imports React and nothing of the phone. `phone-deliver.ts` does not import `phone-share.ts`: the export screen calls that itself, by its named policy.

No web address stands in any phone file (`check-hosts.mjs` reads every build).

### 6.4 The sheet

```ts
// ui/phone/BottomSheet.tsx
export type Detent = "peek" | "half" | "full";
export interface BottomSheetProps {
  detent: Detent;
  onDetent(next: Detent): void;
  detents?: readonly Detent[];      // default all three
  label: string;                    // its accessible name
  children: ReactNode;
}
// ui/phone/use-back.ts
export function useBack(open: boolean, onBack: () => void): void;   // one history entry while open
// ui/phone/use-insets.ts
export function useInsets(): { top: number; bottom: number; keyboard: number };  // px, from env() and visualViewport
```

The handle is dragged with pointer events; a release settles on the nearest height; the content scrolls only at `full` or when it is shorter than the sheet. Moves use `transform`, and none at all under "reduce motion".

### 6.5 The way in

```ts
// usecases/phone-intake.ts
export type IntakeRefusal = "signed_out" | "busy" | "no_file";
export function canTake(): IntakeRefusal | null;
//   sign-in first (D-994); waits for the session and the cloud (D-1031). `busy` when forSource() or forImport() is not null, when the
//   source's status is probing, extracting_audio, transcribing, paused, directing, copying_parts or preparing_shorts, or when the shorts
//   store has `later` or an export batch running. Home then shows the work's card instead of taking a file. Asked before the chooser
//   opens and again before `dropSource` (D-1075)
export function takeVideo(file: File): Promise<"clip" | "long">; // hands the file to the long intake, and a short file on to the clip editor itself (audit A-14); says where it went
export function recordingOpened(): void;                         // sets one session value before the camera opens
export function recordingLost(): boolean;                        // the value is there and no file came: Home says where the recording is (D-993)
```

Two inputs in `PhoneHome.tsx`: `<input type="file" accept="video/*" capture>` for Record (`capture` with no value; video types only, or Chrome skips the camera, **web** §11.5 C) and `<input type="file" accept="video/mp4,video/quicktime,.mp4,.mov">` for Choose (today's list). On Android 13 and later Choose opens Android's photo picker, which shows the gallery's videos and returns the original file; a video saved under Downloads by another app may be harder to find there (TE-75 notes what the founder's phone shows).

### 6.6 Save and share

```ts
// platform/phone-share.ts
export const SHARE_MAX_BYTES = 50 * 1024 * 1024;                 // Chrome's limit for one share
export function canShareFile(file: File): boolean;               // navigator.canShare, and the size
export function shareFile(file: File): Promise<"shared" | "cancelled" | "failed">;   // called from a tap only

// usecases/phone-deliver.ts
export function phoneTakes(file: File, name: string): boolean;   // false on a computer; on a phone keeps the file and answers true
export function saveToPhone(): void;                             // today's anchor download, from a tap

// state/phone-ready-store.ts
export interface ReadyShort { clipId: ClipId; name: string; bytes: number }   // one at a time: the export folder keeps one export

// usecases/export-delivery.ts, added after :71 (the waiting file is private at :28)
export function waitingFile(): File | null;
export function letGoWaiting(): void;
```

`start-export.ts`'s private `deliver()` (`:217`) gains one import (after `:43`) and one first line, `if (phoneTakes(file, name)) return;` (D-1030). The file then has 700 lines (D-1084). That one line catches all five reused export starts, the stored hit, the 720p export and "Download again". The batch of kept shorts never calls `deliver()`: `canChooseFolder()` (`platform/save-folder.ts:20`, which has no other caller) gains the first line `if (phoneAllowed()) return false;`, so the batch waits on each short's own tap, and `PhoneExportShorts` shares or saves the waiting file through the two added functions.

### 6.7 Awake

No new file (D-1038). The existing `holdAwake(onLost): WakeHold` of `platform/wake-lock.ts:22` takes the screen lock, takes it again when the page is shown again, and `release()` ends it.

- **A single clip** (`run-pipeline.ts`, which has no `finally` today): `const awake = phoneState().phone ? holdAwake(() => undefined) : undefined;` before `:385` `try {`, and `finally { awake?.release(); }` on three new lines after `:408`, the catch's closing brace.
- **The long path** (`run-source-pipeline.ts`, which imports `holdAwake` already and keeps the lock in the module's own `wake`): the existing code lets the lock go at the end of each stage (`settle()`, `:173`, `:201`, `:247`, `:270`). A small function after `:67`, `keepAwake(signal)`, takes it again when phone mode is on, it is not held, `signal.aborted` is false, and `store().status` is `directing`, `copying_parts` or `preparing_shorts`. It is called before each of `:404`, `:407`, `:410`; in every other state it does nothing, so a pause, a failure, Cancel and the wait for the wish leave the lock released. The existing `settle()` calls release it. A unit test covers those four endings.
- **Later batches and "Try again"** (no old file changes): `PhoneLongPage` holds the lock while `useShortsStore`'s `later` is true, or while a row is `copied` or `preparing`, the queue runs and the source is `shorts_ready`. `PhoneEditorPage` holds it while the clip in work is a short and its status is `processing`. Both let it go when that ends or the screen is left.
- **An export:** the phone's export screens hold it while an export runs (`ui/phone/` may import `platform/wake-lock.ts` by a named policy).

The words for a lost lock ("Paused while your computer slept.", `copy/long.ts:49`) go through the overlay.

### 6.8 Phone video

*(AP-23: the constant says "accepted", and there is new picture code, D-1086. As built: P476's entry.)*

```ts
// workers/media/phone-hevc.ts   (workers may import it; phone-video.ts reads it by a named policy)
export type HdrRoute = "accepted" | "refused";
export const HDR_ROUTE: HdrRoute = "accepted";     // AP-23
export function hevcClipOk(): boolean;             // wasm/phone-engine.ts' onPhone(): mobile and Android, on a build with `phone`
export function hdrBrollOk(route?: HdrRoute): boolean;

// workers/render/phone-hdr.ts   (D-1086)
export function expectHdr(codec: string): void;                          // a 10-bit file is opened: the engine is made ready for it
export function hdrWait(frame: VideoFrame): Promise<void> | undefined;   // undefined unless this frame must wait for it
export function watchEngine(): void;                                     // once, when the file is loaded: the two browser calls, on a phone
export function standInEngine(codec: string): void;                      // the asset worker: a device where there is no engine
export function normalPicture(frame: VideoFrame): VideoFrame | OffscreenCanvas;   // the asset worker's small picture

// usecases/phone-video.ts
export function hdrOk(route?: HdrRoute): boolean;                        // phone mode and HDR_ROUTE is "accepted"
export function phoneRefusal(file: Filmed): Promise<RejectReason | SourceReject | undefined>;   // D-1087
```

The three `hdr_ok: false` places become `hdr_ok: hdrOk()`. The HEVC refusal at `media.worker.ts:333` gains `&& !hevcClipOk()` (694 → 695 with the import). The two HDR refusals of `asset.worker.ts` (`:129`, `:155`) each gain `&& !hdrBrollOk()`. No message gains a member (D-1037).

### 6.8a B-roll in front

```ts
// usecases/broll-at-time.ts
export function wordAtWatch(): Promise<number | null>;     // pauses; the last word that started, or the first; null on the end card
export function brollAtWatch(): Promise<"opened" | "no_word">;   // wordAtWatch, then today's brollHere(word), which opens the picker through the store

// usecases/retime-broll.ts
export interface StepWords { count: number; hidden: ReadonlySet<number>; cut: ReadonlySet<number> }
//   built by the caller from the edit's word_edits and the time map: a Transcript alone cannot show hidden or cut words
export function stepEdge(at: BrollAt, edge: "start" | "end", by: -1 | 1, words: StepWords): BrollAt;   // steps over cut and hidden words; stops at the ends
export function shownLength(at: BrollAt, clipLeftMs: number): number;                             // the smaller of the room and the clip's rest
export function retimeBroll(id: string, at: BrollAt, alsoClip?: BrollClipChange): Promise<BrollRefused | null>;
//   writes through review-update's exported update(…, joinsLastStep), reads brollReport(), writes back if refused or a neighbour moved;
//   after a refusal it takes the one empty step out of the history again (state/history.ts:24)
//   alsoClip is { item, startMs, fit }; the AssetRef is made here with placeIn, because edit-broll.ts's assetOf is private and closed
```

`BrollAt` stays `{ kind: "words", start, end }` (`gen/domain.ts:906`); a B-roll's id is a `string`; the refusals are the worker protocol's six (`workers/protocol.ts:686`). Nothing stored changes shape. The names audit 2 confirmed: `update(change, mode, action, detail?, joinsLastStep?)` (`review-update.ts:394-403`), `brollReport()` (`edit-broll.ts:132`), `brollHere(word)` (`:96`), `roomFor(at)` (`:84`), `partAround(transcript, word)` (`:34`), `programAt(timeMap, t)` (`state/clip-store.ts:226`), `pick` (`state/broll-store.ts:69`). The components: `PhoneBrollButton` (label "B-roll"), `PhoneBrollTiming` (two steppers, the two words shown, the length in seconds); inside `BrollPicker.tsx` they are loaded with `lazy`. `web/eslint.phone.js` gives `retime-broll.ts` the edges `edit-broll.ts` has (`review-update.ts`; `replace-all.ts`: `wordAt`; `workers/asset-protocol.ts`: `placeIn`), and `edit-broll.ts`: `brollReport`.

### 6.8b One video

```rust
// crates/offcut-types/src/one_video.rs
pub const ONE_VIDEO_MAX: DurMs = DurMs::new(300_000);
// crates/offcut-types/src/assembly.rs (added beside from_parts; the fields are private)
impl Assembly { pub fn with_limit(parts: Vec<Part>, source_duration: DurMs, limit: DurMs) -> Result<Assembly, AssemblyError>; }
//   from_parts keeps its body and its 90 s; Deserialize reads with ONE_VIDEO_MAX (changed line 1 of D-1017)

// crates/offcut-plan/src/validate.rs (added; private)
fn by_speech(t: &Transcript) -> u8;        // 1 when the last word ends at or before 90,000 (and for none); else (that end − 1) / 75,000 + 1, saturating
fn by_length(cap: u8, per: u8) -> u8;      // cap when cap is 1; else cap × per, saturating
// crates/offcut-scene/src/layers/config.rs (added)
pub fn most_in_all(until: u32) -> usize;   // MOST_IN_ALL × (until.saturating_sub(1) / 90,000 + 1), so 0 is safe; MOST_IN_ALL keeps its value and its test

// crates/offcut-plan/src/one_video.rs
pub fn pick_one_video(t: &Transcript, source_duration: DurMs, id: ShortId, limit: DurMs)
    -> Result<ShortSpec, PickRefused>;
//   one part, from 0 to the source's duration; ShortSpec made through spec_from_pick's file (INV-25)
```

The 8 changed lines are D-1017's table. The page reaches `pick_one_video` as it reaches the hand pick: one entry in `load-render.ts`, one handler in `render.worker.ts`, one method in `workers/protocol.ts`, with its input and answer types in the new `workers/protocol-one-video.ts` so that `protocol.ts` (692 lines) gains one line only.

```ts
// usecases/plan-sections.ts
export const SECTION_MAX_MS = 85_000;
export interface Section { firstWord: number; endWord: number; startMs: number; endMs: number }   // half-open; endMs is the instant of the cut
export function cutSections(t: Transcript, durationMs: number): readonly Section[];
//   D-1018's rule: 85 s decides how many, 90,000 ms is the limit no section passes, the cut is an instant
export function joinPlans(parts: readonly (EditPlan | null)[], sections: readonly Section[], words: number): EditPlan;
export function planInSections(input: LookPlanInput, ask: typeof planForLook): Promise<LookPlanChoice>;
//   cuts the words, the sentences and the voice values together; leaves out a section with no word;
//   asks section 1 alone; a failure there answers { source: "rules", why } with that section's reason and asks nothing more;
//   then the others one after another, stopping as soon as more than half have failed (the same answer); else the joined plan

// usecases/one-video.ts
export const ONE_VIDEO_MAX_MS = 300_000;                                 // a test holds it at or below the Rust constant; TE-79b may lower it (P521)
export const ONE_VIDEO_MIN_MEMORY_GB = 4;                                // Chrome reports 2, 4 or 8 (D-1042)
export function canBeOneVideo(durationMs: number): boolean;              // phone mode, above 90 s, at most the limit, memory and room
export function chooseOneVideo(choice: "one" | "shorts"): void;          // kept as "pending": the source has no id yet
export function bindChoice(sourceId: SourceId): void;                    // when the store shows the id; removes every other source's key
export function isOneVideo(sourceId: SourceId, rows: readonly ShortRow[]): boolean;   // the kept choice first; else one row longer than 90 s
export function directOneVideo(record: SourceRecord, master: Transcript, signal: AbortSignal): Promise<DirectOutcome | "not_one">;
//   what the branch inside direct() calls, in direct-source.ts's own outcome type: the earlier rows removed, the one row
//   (no rules marker), the stage `directed`; the signal checked before every write; a refused pick turns the choice to "shorts"
// `oneVideoOutcome` in the branch is this function behind an import(), "not_one" when the file cannot load
```

The branch in `planForLook` (`request-plan-tries.ts`, after the `notAsked` return at `:160`): `if (input.duration > LIMITS.MAX_CLIP_DURATION) return import("./plan-sections").then((m) => m.planInSections(input, planForLook)).catch((): LookPlanChoice => ({ source: "rules", why: "unavailable" }));` (`LIMITS` is a new import there): a file that cannot load ends in the rules' plan, not in a failed video. A computer's clip is never longer than 90 seconds, so a computer never takes it. Each section is asked through `planForLook` with its own words, sentences, voice values and duration (at most 90,000 ms, so the branch is not taken again), and `planRequestOf` builds the body: a section's body is exactly what today's code builds for a clip with those words.

**`joinPlans`, exactly.**

1. **Ids** are renumbered in play order (the model numbers each section from the same numbers, and ids key the person's switches).
2. **Word places are shifted** by the section's first word in every field that holds one: `anchors`; `QuantityRef.words` in all its six uses, `Versus.left_value` and `right_value` among them; `ListPoint.at`; `word` of KeywordPop, Emphasis, IconPop and Emoji; `QuoteCard.quote`; `Transition.at`; `KineticMoment.key` and `also`; the cuts' `Gap.after`, `KeepGap.after` and `Words.range`; `Chapter.starts_at`. `HookTitle.accent` is an index into the hook's own words and is not shifted. A test walks every `ItemParams` variant so that a new field cannot be missed.
3. **The clip-wide items.** `HookTitle` (from the first section) and `EndCard` (from the last) are checked by the engine as covering every word (`validate_params.rs:215`): their anchors become `0..N` of the joined transcript; they are not shifted. The post caption, the hashtags and the music ask come from the first section.
4. **The seams.** The earlier section's `Trail` cut and the later one's `Lead` cut are dropped: the rules' cuts are merged into every plan before it is checked (`choose-plan.ts:155`), and they read the whole transcript, so a seam with a long pause gets its `Gap` anyway. The first `Lead` and the last `Trail` stay.
5. **Caps of 1.** Of the step tracker, the timeline and the checklist, the first in time is kept and later ones are dropped.
6. **No thinning.** The engine's caps have room for every section's own cap (D-1073).
7. **A `null` part** adds nothing. `planInSections` never calls the join with a `null` first part.
8. **The rest of the answer.** `plansRemaining` is the last answered section's; `music`, `format` and `source` the first section's. If the sections' `catalog` differ, the sections of the lower one count as failed. The AI's own B-roll is off today (`ASK_BROLL`); the join names it in a comment, because each section would bring its own word numbers.

No request a computer sends is built by any of these files.

### 6.8c Paying from a phone (AP-27)

**The way a person goes.** The app says that the month's exports are used up, and "Go to Offcut's website to upgrade." The person opens the site in the phone's browser, or taps the link in the mail that came by itself. `/plans` shows the two offers. The merchant's page takes a card, or UPI in India. The person goes back to the app: Creator is on, because it belongs to the account.

| Where `/plans` is opened | What stands there |
|---|---|
| Android phone, any browser, signed out | The two offers and today's sign-in form; after signing in, the offers can be tapped |
| the same, signed in, Free | "Your plan: Free", the two offers with their prices |
| the same, Creator | "Your plan: Creator", its end or renewal, "Manage or cancel" (the merchant's portal) |
| from the mail (`#t=…`) | The offers, to be tapped at once, for the account the mail was sent to; a dead token: the page as if opened by hand, and one line that says so |
| from the mail's stop link (`#stop=…`), on any device | One button, "Stop these mails"; after it "You will get no more of these mails." Opening the link alone stops nothing: mail scanners open links |
| inside the app | Goes to `/account`; no price is drawn, not for one frame |
| a computer, an iPhone, a tablet | Goes to `/account`, today's page (except the stop link) |
| the build with `phone` off | Today's: an unknown address, so the landing page |

**What it says of Creator on a phone:** "up to 1080p, where your phone can": some phones export at 720p whatever the plan (D-1084), and nobody may pay for what their phone cannot do.

**What it is made of.** `web/src/ui/pages/PlansPage.tsx` with `plans.module.css`, loaded only by its own route; `usecases/plans-page.ts`; the offers and prices from `config/pricing.ts`; `startCheckout` and `openBillingPortal` as they are. One line in `routes.tsx`, in a build with `phone` on. No new event: the checkout's own are counted as today.

**Where one finds it:** in a phone's ordinary Chrome, "See plans" on the account screen and under a used-up limit, when the visit is not inside the app. In the app: the sentence, never a link.

**The mail (B12).** After a receipt is stored (`usage/mod.rs`), and never before the answer has gone out: the account is Free, this was the month's last free export, the request came from an Android phone, `limit_mails` has no row for this account and month, `mail_stops` has none for the account, and fewer than 100 went out today. The row is written first and wins against a second request; then the mail goes. A mail that fails is not tried again and changes nothing for the person. Both tables go with the account when it is deleted, and are in "Download my data".

### 6.9 Words

```ts
// copy/phone-overlay.ts
type Overlay<T> = {
  readonly [K in keyof T]?: T[K] extends string ? string
    : T[K] extends (...a: infer A) => string ? (...a: A) => string
    : Overlay<T[K]>;
};
export const phoneOverlay: {
  messages?: Overlay<typeof messages>; long?: Overlay<typeof longCopy>; /* one member per copy file */
};
export function layPhoneWords(): void;      // walks the overlay and writes each string or function over the copy object's,
                                            // also into the three spread copies (messages.ts:144, :220, :697)
```

A key that does not exist in the copy file fails the type check. The copy objects are not frozen, so writing works. **Arrays are never overlaid by place:** the legal pages' sections are found by their `heading`, and a heading that is not there is skipped, because the sections move when `link_source` changes. The section "YouTube links" keeps its words (it is about the computer's helper), and the scan passes over it. **Ten places copy words when their file is imported, and the overlay cannot reach them:** `ui/layout/SidePanel.tsx:33-38` (the five tab names), `ui/components/ErrorPanel.tsx:51` ("Start over"), `ui/components/PostExportQuestion.tsx:12-14`, `ui/components/style-cards.ts:19-23`, the three spread copies (`planFoundLines`, `planKindNames`, `longRejections`), and the exported string `longStorageLowTitle` (`copy/long.ts:92`). None holds a banned word today. A unit test fails when an overlay key is one of them (the three spread copies are the exception: they must be overlaid in both places), and when a string in the copy files that holds a banned word (§12.5) has no overlay entry and is not on the short list of strings a phone never shows (the landing page, the link feature, the shortcuts).

### 6.10 The package (the values, the manifest's names, our activity)

The build reads `android/app/build.gradle` and the manifests; there is no other record of the values.

*As read (P465): the test app opens port 4173, not 4184. The address that serves the music and the models lets in 4173 only; the cable leads it to the proxy. The start address is a `resValue` of each variant, as `asset_statements` is, and every quote in that text is escaped: Android drops a plain one, and the link would then fail without a word.*

*Two names more than below, also as read: version 2.8.0 of the library stops the app at its start unless its `ManageDataLauncherActivity` is declared (it opens Chrome's page for the site from Android's "Manage storage"), so the manifest has it, with `android:manageSpaceActivity`; and `…LAUNCHING_BROWSER_TOKEN` holds the fingerprint of Chrome's own public certificate, so that no other app of that name is opened. The libraries also merge in `androidx.startup.InitializationProvider`, `androidx.profileinstaller.ProfileInstallReceiver` and a `queries` part: left in.*

| Value | `debug` | `release` |
|---|---|---|
| Package | `com.offcut.app.debug` | `com.offcut.app` |
| Opens | `http://localhost:4173/app` (the kit's proxy, over the cable) | `https://offcut-one.vercel.app/app` |
| Signed with | this computer's debug key | the upload key (D-1064) |
| Claims the live site's links (`autoVerify`) | no | yes |
| minSdk / compileSdk / targetSdk | 31 / 36 / 36 | the same |
| Version | code 1, name "1.0.0" | the same |

**The manifest, exact names** (**web**: the library's `LauncherActivityMetadata.java` and its demo):

- `<application android:theme="@android:style/Theme.Translucent.NoTitleBar">` with `<meta-data android:name="asset_statements" android:resource="@string/asset_statements"/>`; the string, one for each variant, names that variant's site with the relation `delegate_permission/common.handle_all_urls`.
- `<activity android:name=".LauncherActivity" android:exported="true" android:alwaysRetainTaskState="true">` with these `<meta-data>`:
  - `android.support.customtabs.trusted.DEFAULT_URL` (the address above);
  - `android.support.customtabs.trusted.STATUS_BAR_COLOR`, `…STATUS_BAR_COLOR_DARK`, `…NAVIGATION_BAR_COLOR`, `…NAVIGATION_BAR_COLOR_DARK` (each a colour resource);
  - `androix.browser.trusted.NAVIGATION_BAR_DIVIDER_COLOR` and `…_DARK`: **the prefix really is spelled `androix`**; the library reads that spelling;
  - `android.support.customtabs.trusted.SPLASH_IMAGE_DRAWABLE`, `…SPLASH_SCREEN_BACKGROUND_COLOR`, `…SPLASH_SCREEN_FADE_OUT_DURATION` (300), `…FILE_PROVIDER_AUTHORITY` (`${applicationId}.fileprovider`);
  - `android.support.customtabs.trusted.SCREEN_ORIENTATION` = `portrait`;
  - `android.support.customtabs.trusted.LAUNCHING_BROWSER` = `com.android.chrome` (with `…LAUNCHING_BROWSER_NAME` = `Chrome`, and the token the library recommends);
  - no `DISPLAY_MODE` line (the default is what the page sees as `standalone`); no `FALLBACK_STRATEGY` line (it is ignored once the browser is pinned);
  - the property `android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`, the temporary opt-out that keeps portrait on large screens at API 36 (it ends with API 37; a fold's inner screen may still turn);
  - filters: `MAIN` + `LAUNCHER`; and in the `release` manifest only, `<intent-filter android:autoVerify="true">` with `VIEW`, `DEFAULT`, `BROWSABLE`, `<data android:scheme="https" android:host="offcut-one.vercel.app"/>`.
- `<activity android:name="com.google.androidbrowserhelper.trusted.FocusActivity"/>`.
- `<provider android:name="androidx.core.content.FileProvider" android:authorities="${applicationId}.fileprovider" android:grantUriPermissions="true" android:exported="false">` with `android.support.FILE_PROVIDER_PATHS` → `@xml/filepaths` (the splash needs it).
- The library's notification service is left out or declared with `android:enabled="false"`.
- No `<uses-permission>` of ours: Chrome does the loading. The libraries merge in a private permission of the app's own (`…DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`) and two shortcut activities; P465 expects them and takes the activities out.

**Our activity, whole** (the README names this override as the supported way to switch the deliberate crash off):

```java
package com.offcut.app;
import androidx.browser.customtabs.CustomTabsCallback;
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    @Override protected CustomTabsCallback getCustomTabsCallback() { return new CustomTabsCallback(); }
}
```

The colours are the dark theme's tokens, read from `tokens.css` in P526.

### 6.11 The link between site and app (`web/public/.well-known/assetlinks.json`)

```json
[{ "relation": ["delegate_permission/common.handle_all_urls"],
   "target": { "namespace": "android_app", "package_name": "com.offcut.app",
               "sha256_cert_fingerprints": ["<the upload key, made on day 1>", "<Google's signing key, added at the Close>"] } }]
```

The fingerprint is written exactly as `keytool` prints it (upper case, colons). No trailing comma anywhere: Chrome's reader refuses the whole file (**web**). After each deploy the check reads the body, because a missing file answers the home page with 200 (§1A). **The debug key never enters this file.** The test app's own link file names `com.offcut.app.debug` and the debug key's fingerprint, and is served by the kit's proxy at the same path on `localhost`; Chrome's checker accepts plain `http` for `localhost` (**web**, Chromium's source; on a device it is tried in P466).

---

## 7. The phone's look in numbers

The app keeps Offcut's own dark look: the editor's dark tokens (`[data-theme="dark"]`), Inter, the brand colour. What changes is size, spacing and where things sit. Every number is a custom property in `phone-tokens.css`; a component never holds its own.

**The table below was the first draft's. Rows marked "see D-1088" are replaced by the second table (the founder's "After" look, 2026-12-26).**

| What | Value | Why |
|---|---|---|
| Widths designed for | 320 to 480 px, portrait | Phones; 360 and 412 are the two test sizes |
| Smallest thing a finger must hit | 48 x 48 px | Android's own guidance |
| Space between two tappable things | at least 8 px | |
| App bar | 56 px, plus the top safe area | |
| Tab bar (five tabs, icon and word) | 56 px (see D-1088) | Words stay visible at 360 px; the existing icon-only rule at 480 px is switched off in phone mode |
| Bottom action bar (one main button) | 48 px button (see D-1088), 12 px around, plus the bottom safe area | |
| Body text | 16 px (15 px in dense lists; see D-1088) | No input below 16 px, or Android zooms the page |
| Small text (times, counters) | 13 px, never less (see D-1088) | |
| Screen titles | 20 px, 600 weight (see D-1088) | |
| Corners | controls 10 px, cards 14 px, a sheet's top 20 px (see D-1088) | A little rounder than the desktop's 6/10/16 |
| Side margins | 16 px | |
| Sheet heights | peek: handle and tab bar only; half: 40% of the screen; full: to under the app bar (see D-1088) | |
| Transport | two rows of 48 px: the scrub bar over the full width; below it the buttons (see D-1088: 88 px together) | One row leaves 6 px for the scrub bar at 360 px (audit 3) |
| Preview at "half" | as tall as fits between the app bar and the transport's two rows, 9:16, centred | About 300 px tall on a 360 x 800 screen; at "peek" about 520 px (see D-1088) |
| Preview at "full" sheet | a small 9:16 picture, 96 px tall, pinned at the top right of the sheet (see D-1088: not built) | The person still sees what they change |
| Slider thumb | 28 px drawn, 48 px hit | Today's is 16 px |
| Toasts | above the bottom bar, 16 px from the sides, at most two lines | Today's sit 24 px from the bottom edge, under a thumb |
| Movement | 180 ms for a sheet, 120 ms for a press; none under "reduce motion" (see D-1088) | |
| Press feedback | a darker surface on touch, no hover styles (see D-1088: a lighter tint) | |

**The final values (D-1088).** One CSS pixel is one Android dp.

| What | Value |
|---|---|
| Greys, from the page up | page `#0E0E11`; card and editor panel `#18181A`; modal sheet, menu `#232324`; grey button, field `#2E2E2F`; track, tab pill `#39393B` |
| Text | main `#F4F4F6`; second `#B8B8BD`; short facts only `#A3A3AD`; switched off: main at 38% |
| Main button | `#7C3AED`, white label (5.70 to 1); pressed `#894EEF`; a rare violet word `#AD9DEA` |
| Selected, how far, a switch that is on | off-white `#EDEDEF`; a selected tile: 2 px `#F4F4F6`, 2 px away |
| Rim of a picture or card, only where needed | 1 px white at 8% |
| Behind a modal sheet | flat black at 50% |
| Words, size/line, weight | big moment 28/34 600; screen title 22/28 600; body, buttons, row titles 16/24 (400, 500); second lines 14/20; small 12/16 500, nothing smaller; `tabular-nums` on times and counts |
| Spaces | 4, 8, 12, 16, 24, 32; the edge 16, in a group 8, between groups 24 |
| Corners | modal sheet 28 at the top, card 16, picture in a card 8, a picture alone 12, chip 8 |
| Main button's size | 56 high, corner 28 (12 while pressed), 24 at the sides, icon 24 |
| Small button (Export) | 40 high in a 48 touch area, corner 20 (8 while pressed), 16 at the sides, 14/20 |
| Icon button | 40 drawn, 48 touch, icon 24 |
| Top bar | 64 on Home, 56 on the work screen and the editor; no line under it |
| Tab row | 64 high; pill 56 x 32; icon 24; word 12/16 |
| Under the video | 88: the scrub bar (4 high, handle 4 x 24, touch 48, 32 from each side) and the row of buttons |
| Sheet stops | peek 31.5%, half 45.2%, full 67.1% of the page's height less the bar and the 88: 184, 264, 392 px on a page of 360 x 728 |
| Preview | laid out once at the size it has at `peek` (225 x 400 there), then only scaled: 0.80 at `half`, 0.48 at `full` |
| Row, field, switch, slider in panels | 56 (72 with two lines); 56 high, corner 12, 16 px text; track 52 x 32, thumb 16 off, 24 on, 28 pressed; track 16, handle 4 x 44 |
| Springs, damping / stiffness | sheet 0.8 / 380 with the release speed; closing 1.0 / 3800 (150 ms); screen 1.0 / 400 (460 ms); colour and corners 1.0 / 1600 (240 ms); pill and switch 0.9 / 1400 (230 ms) |
| A drag | starts after 8 px; the next stop after 56 px or faster than 125 px/s, the speed read over the last 80 ms |
| A press | 10% of the content's colour, a circle from the finger: in over 75 ms, growing over 225, out over 150 |
| Reduce motion | the fades stay, the movement goes |


Rules that make it read as an app, each checked at CP A and CP B:

1. One main action a screen, in the bottom bar, the app bar or the reused card, in the brand colour. Everything else is quieter.
2. Nothing scrolls sideways. No text is cut by the screen's edge. No button wraps to two lines at 360 px.
3. The system bars carry the app's colours; content never hides under the camera cut-out or the gesture bar.
4. A sheet, never a centred box, for anything that asks or lists.
5. Lists are rows of at least 56 px with the action at the right edge.
6. The keyboard never covers the field being typed in.
7. No word that belongs to a computer (§12.5).

Two looks are drawn for CP A from the same numbers: **A, "Studio"**: near-black, the preview edge to edge, thin lines, the brand colour only on the main action. **B, "Soft"**: dark grey surfaces, cards with more air, a filled tab bar. The recommended one is A, because it puts the video first; B3 starts on A and the founder's answer, if different, is a change of tokens.

---

## 8. Screen by screen

Each screen names its file, what is on it, and what it is made from. "Reused" means the website's component, unchanged, inside the phone's frame.

**8.1 Home** (`PhoneHome.tsx`, route `/app` with no clip, and `/app/long` idle)
- App bar: the Offcut mark; the account button. *(D-1088: 64 px, the word "Offcut", a filled person icon. Record and Choose are 56 px round buttons with an icon, the first violet, the second grey.)*
- Two buttons, stacked, full width: **Record** (main) and **Choose a video**. Under them one line: "Up to 45 minutes. English, one speaker."
- "Continue": a card for the video in work, if any (the long path's "Continue your video", or the clip in the editor).
- The month's counter (reused `MeterLine` / the export counter), no price.
- Signed out: ~~the two buttons open the sign-in sheet first~~ the choice comes first, then the sign-in sheet over Home with the video's first picture (D-1089).
- *(AP-25)* Under the buttons one large card with the last short, its picture and "Continue"; for a new person one finished sample. No wall of past shorts.
- After a recording that did not come back (Android closed the page while the camera was open): "Your recording is in your gallery. Tap Choose a video." (D-993).

**8.2 Sign-in** (`PhoneSignIn.tsx`, a full sheet)
- Email field, "Send me a link". Then: "Open the link on this phone." with "Send again" and "Use another email".
- One line on captions: "Offcut sends the sound of your video to make captions. The video itself never leaves your phone." with the link to the privacy page.

**8.3 Work, single clip** (`PhoneWork.tsx`)
- *(D-1088: the video's first picture stands at the place the editor's preview will have; one bar with the running step's name, then the list of steps. No ring.)*
- The steps and their feed (reused `ProcessingCard` content), a large progress, "Keep Offcut open until it is done.", **Cancel**. After a cancel: "Process again", "Start over".

**8.4 Editor** (`PhoneEditor.tsx`)
- App bar (`PhoneAppBar.tsx`): back ("Back to all shorts" for a short from a list, else to Home with the phone's "Start over?" sheet, D-1034), the saved state as a small dot and word, undo, redo, **Export**. *(D-1088: the saved state is a word only; undo and redo stand in the row under the video.)*
- The preview (reused `PreviewPlayer`'s canvas) with `PhonePreviewTouch` over it. Tap: play or pause.
- Transport (`PhoneTransport.tsx`), two rows. First: the scrub bar, the full width. Second: play, the time, one frame back and forward, and at the right end the **B-roll** button (`PhoneBrollButton.tsx`), in the brand's outline so it reads as the second action after Export.
- The B-roll sheets: "Stock" or "My clips" (the existing picker, full height); then `PhoneBrollTiming.tsx`: the looping preview, "From [word] to [word]" with a stepper each, the length in seconds, "Where should the clip start?" and the fit, **Add**.
- The sheet with the tab bar on its top edge: **Captions · Style · Visuals · Framing · Cuts** (the tabs the build has, as today). The tab's panel is reused.
- Above the tabs, when they apply: the export's failure card, the limit note, the late AI plan's "Use the AI plan".

**8.5 Export** (`PhoneExport.tsx`, a full-screen layer)
- Working: the stage's name, a ring with the percent, the time left, "Keep Offcut open until it is done.", **Cancel**. "Faster: 720p" where the website offers it.
- Ready: the short's first picture, its length and size; **Share** (main), **Save to phone**; "What changed" (reused `ChangeSummary`); "Would you post this as is?" (reused); **Done**.
- Failed: today's card with "Try again".

**8.5a The choice** (`PhoneChoice.tsx`, a sheet over Home, for a recording of 90 seconds to 5 minutes)
- Two large rows: **One video** ("The whole recording, edited as one. 4 minutes 10 seconds.") and **Shorts** ("The best moments as separate shorts.").
- Under One video, small: "Uses about 3 of your 40 stylings this month. Export takes a few minutes."
- **The choice comes at the gate's place** (D-1075). It is shown only when the source is `gated` with the reason `ready`; any other reason shows the reused gate. When earlier shorts would be replaced, the sheet has today's line above its rows (`shortsCopy.replace(count, since)`). **One video** then calls `chooseOneVideo("one")` and `startSource()`; the gate's lines on requests for shorts are not shown, because one video uses none. **Shorts** goes on to the reused gate.
- One video then shows the long path's work screen (reading, captions), without the wish card, and opens the editor by itself; there is no list. If it could not be prepared: a card with "Try again" and "Start over" (§12.3c).

**8.6 Long video** (`PhoneLongPage.tsx`, the frame around the reused screens)
- Gate (reused `SourceGate`): Start, "Pick shorts without AI", the allowance line without offers.
- Work (reused `SourceProgress`): the two bars, time left, the wish card, Cancel, Continue; "Choose the same video again".
- Waiting (reused `SourceTranscript`), Directing, Problem, No shorts.
- The list (reused `ShortsPage`, `MoreCard`, `ShortCard`, `TranscriptPicker`), with `PhoneExportShorts` in place of the desktop's export bar (`ExportShortsBar` draws nothing in phone mode, D-1056).
- The reused card keeps its own button; there is no second bar (audit B-20).

**8.7 Account** (`PhoneAccount.tsx`, route `/account`)
- The email, the plan as a word ("Free" or "Creator"), the month's numbers, the renewal or end date if there is one.
- "Download my data", "Sign out", "Delete my account" (today's question, as a sheet).
- Links: Settings, Privacy, Terms.
- One sentence about plans (§12.4). No price, no button to pay.

**8.8 Settings, the legal pages, the sign-in return, "not supported"** (reused pages under `PhoneChrome.tsx`: an app bar with back and the page's name). On a phone the "not supported" page shows the reason and its words only: no form, no demo.

**8.9 What a person never sees on the phone:** the landing page inside the app; the link box; the shortcuts sheet; the transcription choice; any price.

---

## 9. Every control of the website, and where it is on the phone

M4, M5 and M6 walk this table, each its own part (§5.3). "Reused" = the same component in the sheet, with phone sizes. A row marked ✂ is on §5.4's list.

### 9.1 The bar and the preview

| On the website | On the phone |
|---|---|
| Mark and clip length | App bar title; the length is in the transport |
| "Saved on this device" / "Saving…" | A dot and a word in the app bar |
| Undo, Redo | App bar; also in the toast, as today |
| Start over / Back to all shorts | The app bar's back: Home, with the video and its edits kept; "Start over?" when another video is chosen (AP-26) |
| Keyboard icon (shortcuts) | Not shown |
| Account | Home's app bar (opens in the same window, not a new one) |
| Export, its counter, its blockers | App bar button; the counter and a blocker's words on the line under the bar |
| Play / Pause / Play again | Tap the preview, or the transport's button |
| Time and scrub bar | Transport; the bar's hit area is 48 px high |
| One frame (arrow keys), one second (Shift) | Two buttons beside the scrub bar; a long press repeats |
| Watermark note | A line under the preview, Free only |
| Click a caption word on the video | Tap it: opens the word's sheet |
| Drag captions up and down, with snaps | Drag by finger; the snaps and their lines as today |
| Drag a wide video sideways | Drag by finger; one finger moves the captions when it starts on them, else the video |
| Arrow keys on the caption handle | The Framing tab's Top / Middle / Bottom, and the drag |

### 9.2 Captions

| On the website | On the phone |
|---|---|
| "Follow playback" | Reused |
| A block's time button | Not drawn (as read, P494): since P483 the words are one text (AP-25), and a tap on a word goes to its moment |
| Tap a word: inline field; Enter commits, leaving discards | `PhoneWordSheet` above the keyboard, around the editor's own field: **Done** sends Enter (commits); leaving it discards, as today (D-1033) |
| Tab to the next word | "Next word" in the sheet sends Tab |
| "⋯": Hide word, Restore original, Add B-roll here | Three buttons in the word's sheet (D-1033); the desktop's menu is not shown |
| "Show" on a hidden word | Reused |
| "Change all N", "hidden" with Undo (toasts) | Reused, in the phone's toast place |

### 9.3 Style and sound

| On the website | On the phone |
|---|---|
| Style cards (4, or 11) in two columns | Reused; two columns of live cards |
| Progress bar, Highlight numbers | Reused |
| Voice cleanup, Motion | Reused |
| Music on/off; Change: the track list by mood, suggested first | Reused at phone sizes; the list as it is; no play button (audit B-18) |
| "Your own music file…" ✂ | The phone's file chooser for sound |
| Sound effects | Reused |

### 9.4 Visuals

| On the website | On the phone |
|---|---|
| A row for each visual (transitions, zooms, emoji, cards): time, on/off | Reused; rows 56 px |
| Hook title row | Reused |
| "Regenerate plan" / "Improve with AI" | Reused; the question as a sheet |
| The late plan: "Try again", "Use the AI plan" | Reused |
| "Add B-roll here" in a word's menu (the only way in today) | Kept in the word's sheet; **and the B-roll button under the video**, which adds at the watched moment (new, D-1021) |
| B-roll rows: picture, on/off, Change, fit, Remove | Reused; each row also shows start and end; a tap opens the timing sheet (new, D-1024); Change and Remove in the row's own sheet |
| An empty Visuals tab shows nothing | Shows the B-roll button (new) |
| B-roll picker: My clips / Stock, preview, start, fit | A full sheet; opens on the two choices; then the timing sheet with "From … to …" (new, D-1023) |
| Stock search (Pixabay) | Reused inside the picker; a slow search says "Searching…" and may take some seconds |
| The asset box: add clips, name, delete | Reused; adding opens the phone's chooser |
| Hook, post caption, hashtags with Copy ✂ | Reused; Copy answers with a toast |

### 9.5 Framing and cuts

| On the website | On the phone |
|---|---|
| Caption position Top / Middle / Bottom | Reused |
| Framing slider (wide and square clips) | Reused, with the larger thumb |
| Parts of a short: seek, Remove, Restore | Reused |
| Cuts: seek, "Keep this" / "Cut this" | Reused |
| "Remove filler words" | Reused |

### 9.6 The long video

| On the website | On the phone |
|---|---|
| Drop zone, "Continue your video" | Home's two buttons; the Continue card |
| A video over 90 seconds always becomes shorts | From 90 seconds to 5 minutes: the choice "One video" or "Shorts" (new, D-1016) |
| Link box, link cards | Not shown (AP-6) |
| Gate: sign in, Start, "Pick shorts without AI", the lines | Reused |
| Progress, time left, Cancel, Continue | Reused |
| "Choose the same video again" | Reused, phone words; opens the chooser |
| The wish card: three choices | Reused; one choice a row |
| "Tell us" controls: From, To, summary, how many, how long, about | Reused; time fields open the text keyboard (D-1049) |
| The typed line and its labels | Reused; the field stays above the keyboard; a label's remove is 48 px |
| The list's note, "Ask for more shorts", "Best moments without AI" | Reused |
| A row: Open, Delete, Restore, Keep, Try again | Reused; the poster beside the words, actions under them |
| The hand picker: search, first and last word, times, length, title ✂ | Reused; its list takes the screen's height; a word is 48 px high |
| "Export kept shorts (n)", folder or tap by tap | `PhoneExportShorts`: one export after another, each saved or shared as it finishes (D-1030) |
| Counters and limit words | Reused, without offers |

### 9.7 Everything else

| On the website | On the phone |
|---|---|
| Sign-in dialog with the limits line and price | `PhoneSignIn`, no price |
| Upgrade prompt; the offers under the allowance | `PhoneLimitNote`: what is used, when it resets |
| Account page | `PhoneAccount` |
| Settings: AI switch, "Back to recommended", what leaves the device | Reused under `PhoneChrome`; the tables scroll inside their own box |
| Terms, privacy, refunds | Reused under `PhoneChrome` |
| Tooltips (names, disabled reasons) | A button's name is its visible word or its label for screen readers; a tap on a disabled control shows its reason (D-1032) |
| Toasts | The phone's place and size |
| Error, rejection, blocker and "not supported" cards | Reused, phone words |
| Model download panel | Never reached (cloud captions only) |
| "Try a sample" | Home, as a small text button, if the build has the sample |

### 9.8 Added by audit 1 (B-11): things that had no row

| On the website | On the phone | Prompt |
|---|---|---|
| "This is your last free export this month" question | A phone sheet with the same choice | P479 |
| "Download again" | "Save to phone" again on the ready screen, while the file is kept | P479 |
| The wait for music before an export | The same line, on the work screen and on the export screen | P473, P478 |
| A refused clip, a failed clip (the cards with their reasons) | The same cards with phone words; "Choose another video" | P473, P490 |
| The preview's failure card | Reused, phone words | P490 |
| The speech model's download screen | Never shown on a phone (D-1031) | P472 |
| "Checking your browser…" | Reused; the phone's splash colour behind it | P473 |
| The "not supported" page's form and demo | The reason and its words only; no form, no demo on a phone | P490 |
| The toast host, the live region, the toast that asks to sign in | Toasts above the bottom edge and inside an open sheet; the sign-in toast opens the phone's sign-in | P489 |
| B-roll suggestions, B-roll notes | Reused in the Visuals tab | P487, P500 |
| The batch's "Faster" and "Try again" | On the kept shorts' screen | P507 |
| The "converting" note of the long path | Reused, phone words | P503 |
| The long page's own cards (private to `LongPage.tsx`) | Drawn by `PhoneLongPage.tsx` with the same words | P503 |
| The list's "Start over" | At the foot of the list, as today, behind "Start over?" | P505 |
| Reasons of disabled controls (hover) | A tap shows the reason (D-1032) | P470 |
| Pull down to reload (the browser's) | Switched off (D-1035) | P469 |

---

## 10. Phone video: HEVC and HDR

**What a phone films** (**web**, not confirmed per maker): H.264 or HEVC in an MP4, often with a rotation, often at a frame rate that varies. HDR recordings are HEVC. On Samsung's flagships from 2025 on (the Galaxy S25 family) 10-bit HDR is on from the first recording; on older and cheaper phones it is a camera setting that is off unless switched on. Neither Android nor Chrome converts a video on its way into the page: the page gets the original file. With `capture`, the camera app films with its own current settings; the page cannot ask for normal colour.

**The test phone** (a Galaxy M13 5G) probably cannot film 10-bit HDR itself. TE-74's first step writes what its camera really films. The two HDR clips for TE-74 then come from another phone, sent as files, not through a chat app that re-encodes them (§18.3).

**What stands in the way today:** the two locks of §1.1, B-roll's own HDR refusal, and one unknown: what Chrome does when it turns an HDR frame into the engine's 8-bit picture.

**Settled on 2026-12-26 (AP-23): HDR is accepted, with a conversion of our own (D-1086).** Chrome's own (route A) was tried through the real path and is washed out: skin 20 to 56 levels too bright. The rest of this section is the record of how it was to be decided.

**TE-74 and the founder's eye decide the route** on six clips, on the phone, through the real render path:

| Route | What is built | When it is taken |
|---|---|---|
| **A. Chrome converts** | `HDR_ROUTE` is "chrome": `hdrOk()` at the three places; B-roll's refusal follows the same constant inside the asset worker, through `hdrBrollOk()` (a worker cannot call `hdrOk()`) | The HDR clips look right beside the phone's own player to the founder's eye (CP A's second question), and the numbers hold: skin and mid-greys within the line in `experiments.md`, no more than a few percent of values pushed to black or white beyond the SDR clip of the same scene |
| **C. Refuse HDR** | `HDR_ROUTE` is "refuse"; the HDR card gets phone words with Samsung's real path, read on a phone: "This video was filmed in HDR. In your camera's settings, switch HDR off and film again." | Route A does not look right at CP A, or CP A's answer is not there yet. HDR goes to 1.1. CP A tells the founder that Record then fails once for the owners of phones that film HDR by default |

On both routes a short HEVC clip in normal colour is accepted (`hevcClipOk()` at the clip path's lock). P476 builds route C on day 2; the founder's answer changes one constant.

Rules for both: only in phone mode (computers keep today's rules); detection stays the `colr` box's transfer value (16 or 18), and TE-74 checks whether the phone's HDR files carry that box at all: a file that is HDR in its stream but says nothing in the container would slip through as normal colour today, on computers too, and its picture is whatever Chrome makes of it; the export stays normal colour with no colour box, as today; Dolby Vision is treated as the HEVC it is carried in.

Short clips in 4K: the clip path's limit is a long side of 1920 px, and a 4K clip is taken with `high_res` on (audit E-27). TE-74's 4K clip confirms it on the phone. If it is refused there, the phone's words say "Film in 1080p" (§12.3c), and the limit is not changed in version 1.

---

## 11. The Android wrapper and the store

### 11.1 The project

- Written by hand (D-1045, D-1064), as ordinary committed files (§4): a launcher activity from `androidbrowserhelper` 2.8.0; our six-line activity that keeps the library from closing the app on a failed check; the manifest with Chrome pinned and, in the `release` variant only, the link filter for the site's addresses; the icons; the splash. Two variants (§6.10): `debug` opens the test build on this computer, `release` opens the live site. They have different package names, so both can be on the phone at once.
- **Built on this computer** with Gradle 8.13 and the Android Gradle plugin 8.13.0, by the kit's script, which sets `JAVA_HOME` to Android Studio's Java 21: an app bundle (`.aab`) for Play and a test package (`.apk`) for USB installs. Both are git-ignored. After the first build the merged manifest is read once.
- **The key.** The upload key is made on day 1 (P467) by a script in the kit that the founder starts in their own terminal window: it asks for the password without showing it, runs `keytool`, and prints only the result. A second script of the same kind passes the password to `gradlew --no-daemon bundleRelease assembleRelease` through the environment of that one process, so that no process of Gradle's outlives it with the password. The agent never sees the password, and it is never stored in a file the agent can read back, never in the repo, never printed. The key lives in `C:/Users/Mayan/app-review/keys/`. The founder keeps a copy somewhere safe. Google keeps the real signing key; ours is the upload key, and Google can reset a lost one.
- **Icons:** the Offcut mark on the app's background, as a 512 px picture, an adaptive one with a safe zone, and a one-colour one. Drawn from the existing mark; the founder sees the drawing at CP A, and P526 makes the files.

### 11.2 The link between site and app

The file of §6.11 must be live on `offcut-one.vercel.app` for the bar to disappear in the `release` app. It lists the upload key's fingerprint (for USB installs of the `release` variant) and Google's signing key (for Play installs), which exists only after the app is made in the Play Console. So the founder merges twice: once early (P467's branch `app-assetlinks`, the file and its TS §5 row), once at the Close (Google's key added). Each merge deploys the site. Until the first is live the `release` app works with an address bar, and its lines in P468 are owed. The test app does not use this file: its own link file comes from the kit's proxy.

### 11.3 The Play route (the founder's sheet, `docs/app/store/console-steps.md`)

1. Make the developer account on day 1 ($25 once; in India a government photo ID and a proof of address; Google verifies the account before any upload, which guides put at a few hours to five days; a new personal account also confirms a real phone through the Play Console's own app). A personal account shows the developer's legal name on the listing (**web**, not confirmed).
2. Make the app "Offcut", package `com.offcut.app`; read Google's signing key fingerprint and give it to the agent for the assetlinks file.
3. Upload the bundle to **internal testing**; add testers by email (the first link can take some hours). Internal testing needs no Data safety form and no review of the sign-in. The founder takes the USB `release` app off the phone first: the Play version is signed with Google's key, and Android refuses to put one over the other.
4. In the device catalogue, leave out the phones that cannot run the engine yet: Samsung's Xclipse chips (Exynos 2200, 2400, 2400e, 2500, 2600, 1480, 1580, 1680) and phones under 4 GB (to verify in the console at the Close; lifted when Chrome opens those chips).
5. Fill the store listing from `listing.md`: short and full description, screenshots taken from the full-screen app (no address bar, no "localhost"), the feature graphic, the category (Video Players & Editors), the contact email, the privacy policy's address. The listing says plainly which phones work.
6. Fill "Data safety" from `listing.md`'s table. Google's form counts sending off the device as collecting, so the sound sent for captions **is** collected. Declared: email address; user IDs; voice or sound recordings (the sound for captions); other user-generated content (the transcript text for planning); app interactions (the usage counts). Sound that is held only in memory and no longer than the request needs may be marked "processed ephemerally"; that must be true at our server and at the captions provider. A provider that works only on our behalf is not "sharing". Nothing sold; no ads. "Content rating" and "Target audience" from the same file.
7. **Account deletion:** Google wants a path in the app and a web address that loads without error, names the app, lets a person ask for deletion without the app, and says what is kept. The site's "Delete account" sits behind sign-in, so `listing.md` also gives a mail address for the request on that page.
8. **App access:** Google's reviewers cannot sign in with an emailed link, and the app shows nothing before sign-in. Google's rule asks for details that are "accessible at all times, reusable" and need no one-time code (**web**, support page 15748846). The founder chooses at the Close (§18.3): a small server change, one sign-in made only for the reviewer; or a mailbox made only for review, which the review may refuse: its address and password go into the Console's "App access" form, so the reviewer opens the link there. Tried once by the founder from a second phone (D-1067).
9. Start the **closed test** with at least 12 testers; they must stay in for 14 days in a row (one who leaves and returns starts again).
10. Apply for production; Google's review is usually a week or less. A note to the reviewer names a supported phone.

What the listing must not say: any price or "buy" (AP-1).

### 11.4 Browsers and phones

The app needs Chrome with the engine's graphics: Android 12 or later, on Qualcomm (Adreno) or ARM (Mali, Immortalis) graphics since Chrome 121, on PowerVR since Chrome 139 and Android 16 (**web**). **Samsung's own Xclipse chips are blocked in Chrome today,** with no Android-version exception (**web**: Chromium's block list, read 2026-12-25). As sold in India that covers the Galaxy S24, S24+, S24 FE, S25 FE, S26, S26+, A55, A56 and A57 (and, less surely, the S23 FE, Z Flip7, M56 and F56). A phone that lacks WebGPU sees the "not supported" page with its reason, as a computer does today (§12.6). The founder's test phone, a Galaxy M13 5G, has ARM graphics and working WebGPU (D-1048).

The app always opens Chrome (D-1006). A Chrome that is too old opens the "not supported" page. A phone where Chrome is missing or switched off shows the library's own "App Unavailable" dialog and the app closes.

### 11.5 Web facts used, with their sources (2026-12-25; read on the web or in source code, not tested on a device unless a line says so)

- **A. Wrapper.** `androidbrowserhelper` 2.8.0 (2026-11-24), maintained; its own least Android is API 24. Full screen needs the two-way link; a failed check shows a Custom Tab with a bar and logs why. Pinning one browser (`LAUNCHING_BROWSER`) and switching off the library's crash on a failed quality check (an activity that overrides `getCustomTabsCallback()`) are both in its README. New apps target API 36. Apps of Java or Kotlin only already meet the 16 KB rule. A wrapper of one's own site is allowed. [integration guide](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide), [README](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/README.md), [build.gradle](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/androidbrowserhelper/build.gradle), [QualityEnforcer.java](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/androidbrowserhelper/src/main/java/com/google/androidbrowserhelper/trusted/QualityEnforcer.java), [target API](https://developer.android.com/google/play/requirements/target-sdk), [16 KB](https://developer.android.com/guide/practices/page-sizes), [spam policy](https://support.google.com/googleplay/android-developer/answer/9899034)
- **B. Shell.** Icon, colours, splash, the start address and the pinned browser are lines of `AndroidManifest.xml` and values in `res/` (§6.10 has the names). Receiving a shared video needs a service worker. Chrome draws edge to edge from version 135 with `viewport-fit=cover`; fixed bottom elements should use `bottom: env(safe-area-inset-bottom)`. A white navigation bar bug in Chrome 153 to 155 on Android 17 is fixed in 156. From API 36, portrait is not kept on screens 600 dp wide or more; a manifest property opts out until API 37. [meta-data names](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/androidbrowserhelper/src/main/java/com/google/androidbrowserhelper/trusted/LauncherActivityMetadata.java), [demo manifest](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/demos/twa-basic/src/main/AndroidManifest.xml), [share target](https://developer.chrome.com/docs/android/trusted-web-activity/web-share-target), [edge to edge](https://developer.chrome.com/docs/css-ui/edge-to-edge), [Android 16 changes](https://developer.android.com/about/versions/16/behavior-changes-16)
- **C. Camera and the chooser.** `capture` with video types only opens the camera app directly with no limits set; mixing image and video types skips it; on Android 14 and 15 a plain video input offers no camera, so two inputs are right. The camera app saves its recording in the gallery, whatever becomes of the page. On Android 13 and later a plain video input opens Android's photo picker, which shows the gallery's videos and returns the original file: no conversion is asked for. Android converts HDR or HEVC only for apps that declare they cannot read it. [Chromium source](https://raw.githubusercontent.com/chromium/chromium/main/ui/android/java/src/org/chromium/ui/base/SelectFileDialog.java), [photo picker](https://developer.android.com/training/data-storage/shared/photo-picker/standard), [transcoding](https://developer.android.com/media/platform/transcoding)
- **D. HDR.** HEVC decode is on by default; 10-bit depends on the phone's hardware. What Chrome does to an HDR frame on its way into WebGPU is not documented; the standard's own issue is open. Galaxy S25 phones film 10-bit HDR by default (second-hand). [gpuweb 5236](https://github.com/gpuweb/gpuweb/issues/5236), [ProVideo Coalition](https://www.provideocoalition.com/samsung-s25-ultra-10-bit-hdr-galaxy-log-and-audio-eraser-for-video/)
- **E. Graphics.** WebGPU is on in Chrome for Qualcomm and ARM graphics from Android 12 (Chrome 121). **Samsung's Xclipse chips are on Chrome's block list today,** with no Android version that lifts it: Exynos 2200, 2400, 2400e, 2500, 2600, 1480, 1580, 1680 (D-1065 names the phones). The switch `chrome://flags/#enable-unsafe-webgpu` turns the block list off on one's own phone. The founder's phone has ARM graphics, and its own report shows a working adapter (read from the founder's screenshots, 2026-12-25). 8192 px textures on every reporting Android device. [status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status), [block list](https://raw.githubusercontent.com/chromium/chromium/main/gpu/config/webgpu_blocklist_impl.cc), [the switch](https://raw.githubusercontent.com/chromium/chromium/main/gpu/command_buffer/service/webgpu_decoder_impl.cc), [survey](https://web3dsurvey.com/webgpu/limits/maxTextureDimension2D/platform/Android)
- **F. Codecs.** H.264 encode goes to the phone's hardware encoder with a software one behind it; Chrome sets no top size, the limits are the phone's own, and a phone with no encoder left answers "No more encoders available". AAC encode is on for Android; Chrome does nothing about the encoder's start delay, which is the phone's own. [video encoder](https://raw.githubusercontent.com/chromium/chromium/main/media/gpu/android/ndk_video_encode_accelerator.cc), [switches](https://raw.githubusercontent.com/chromium/chromium/main/media/base/media_switches.cc), [audio encoder](https://raw.githubusercontent.com/chromium/chromium/main/media/gpu/android/ndk_audio_encoder.cc)
- **G. Storage and sharing.** One site may use up to 60% of the disk; `navigator.share` takes at most 10 files and 50 MiB in total, MP4 allowed, and needs a tap; file pickers exist on Android from Chrome 132, quality not confirmed. [storage](https://web.dev/articles/storage-for-the-web), [share limits](https://raw.githubusercontent.com/chromium/chromium/main/third_party/blink/renderer/modules/webshare/navigator_share.cc)
- **H. Background.** Chrome on Android freezes a hidden page, and the workers that belong to it, after one minute since Chrome 139; Android may close it at any time; the wake lock is dropped when the page is hidden; a notification needs a service worker. [intent](https://groups.google.com/a/chromium.org/g/blink-dev/c/NXZ_aTNzR2w), [page lifecycle](https://developer.chrome.com/docs/web-platform/page-lifecycle-api), [wake lock](https://developer.chrome.com/docs/capabilities/web-apis/wake-lock)
- **I. Memory.** Chrome on Android reports 2, 4 or 8 GB (the intent says from Chrome 146; that it shipped is not confirmed). The number is rounded to a power of two, so a phone with 6 GB reports 4 (not confirmed). [intent](https://groups.google.com/a/chromium.org/g/blink-dev/c/vXtAmrVZeDk)
- **J. Sign-in and browsers.** The app shares its browser's cookies. Without a pin the browser is the default one if it can host such apps, else another that can; with Chrome pinned (D-1006) that no longer applies, and a phone without Chrome gets the library's own "App Unavailable" dialog. [provider picker](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/androidbrowserhelper/src/main/java/com/google/androidbrowserhelper/trusted/TwaProviderPicker.java), [launcher](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/androidbrowserhelper/src/main/java/com/google/androidbrowserhelper/trusted/LauncherActivity.java), [its words](https://raw.githubusercontent.com/GoogleChrome/android-browser-helper/main/androidbrowserhelper/src/main/res/values/strings.xml)
- **K. Payments.** "Google Play allows any app to be consumption-only, even if it is part of a paid service." It may say, without a link, "Go to our website to upgrade your subscription"; it may not link to a page that leads to paying, nor use buttons or flows that lead there. [policy](https://support.google.com/googleplay/android-developer/answer/9858738), [FAQ](https://support.google.com/googleplay/android-developer/answer/10281818)
- **L. Account.** $25 once; 12 testers for 14 days in a row for personal accounts made after 2023-11-13; internal testing at once, up to 100 testers. [testing rule](https://support.google.com/googleplay/android-developer/answer/14151465), [internal testing](https://support.google.com/googleplay/android-developer/answer/9845334)
- **O. Paying on the website, and mails about it (read on Google's own pages, 2026-12-28).** "Outside of your app, you are free to communicate with your users about alternative purchase options. You can use email marketing and other channels outside of the app to provide subscription offers and even special pricing." Inside a consumption-only app, words without a direct link are allowed, among them "Go to our website to upgrade your subscription to Premium". Not allowed inside: "buttons, links, messaging" and "user interface flows, including account creation or sign-up flows, that lead users from an app to a payment method other than Google Play's billing system". [FAQ](https://support.google.com/googleplay/android-developer/answer/10281818), [policy](https://support.google.com/googleplay/android-developer/answer/9858738). **How others do it:** Spotify's app says it cannot upgrade there and sends people to the website; Amazon took buying out of the Kindle and Music apps on Android ([Engadget](https://www.engadget.com/amazon-removes-direct-purchasing-android-161708963.html)). **Google's newer programme, "billing choice":** a link from the app to one's own website, beside Google's billing, which must then be built in as well; 10% on subscriptions bought within 24 hours of the link; every sale reported within 24 hours; UK and EEA since 2026-06-30, Australia and Japan since 2026-09-30, South Africa, South Korea and Turkey from 2026-12-31. India is not on that list: there one's own billing inside the app is allowed beside Google's, for 4 points less. [programme](https://support.google.com/googleplay/android-developer/answer/17161464), [India](https://support.google.com/googleplay/android-developer/answer/13306652). Not for version 1: it needs Google's billing built in. **Links:** a filter that names only the host takes every address on Android 14 and below ([app links](https://developer.android.com/training/app-links/troubleshoot)). **The merchant:** UPI and Indian cards take subscriptions; a UPI app shows a limit of ₹15,000, which cannot be lowered; a renewal takes 48 hours; an account outside India needs Adaptive Currency on ([Dodo](https://docs.dodopayments.com/features/payment-methods/india)). **Mails:** 300 a day on Brevo's free plan ([Brevo](https://help.brevo.com/hc/en-us/articles/208580669)). A mail that asks for an upgrade most likely counts as advertising in the USA; the EU may allow it to people with a free account, with a way out in each mail ([FTC](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business), [Bird & Bird](https://cm.twobirds.com/en/insights/2025/understanding-soft-opt-in-when-free-deals-count-as-consent-under-eprivacy-rules)); read in summaries, no legal advice.
- **M. Play's forms.** An app behind a sign-in must give reviewers access details that work at any time and need no one-time code or emailed link. Data safety: "collect" means sending off the device, so the sound sent for captions, the transcript sent for planning, the email address, the user id and the usage counts are declared. Account deletion needs a path in the app and a web address that works without installing the app. The account must be verified before an app can be submitted. [access](https://support.google.com/googleplay/android-developer/answer/10281818), [data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [account deletion](https://support.google.com/googleplay/android-developer/answer/13327111), [verification](https://support.google.com/googleplay/android-developer/answer/10841920)
- **N. Driving the phone.** A script on the computer attaches to the phone's running Chrome over the cable; it cannot open a new page by itself (the tab is opened from the browser target), cannot work a file chooser or the camera, and must be detached while "leave the app" is measured. Chrome reads the link file straight from the site and accepts plain `http` on `localhost`. Samsung's Auto Blocker blocks commands over USB until it is switched off (second-hand). Chrome's memory is the sum of all its processes. [remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging), [Playwright issue 44903](https://github.com/microsoft/playwright/issues/44903), [link check](https://raw.githubusercontent.com/chromium/chromium/main/components/content_relationship_verification/android/java/src/org/chromium/components/content_relationship_verification/OriginVerifier.java), [Auto Blocker](https://adbkit.com/blog/samsung-auto-blocker-usb-debugging)

---

## 12. Copy (drafts; `web/src/copy/phone-words.ts` and `phone-overlay.ts`; the founder approves the ★ ones at CP B)

### 12.1 Home and work

| Where | Words |
|---|---|
| Home, the two buttons | "Record" · "Choose a video" |
| Home, under them | "Up to 45 minutes. English, one speaker." |
| Home, Continue | "Continue your video" |
| Home, after a recording that did not come back (D-993) | "Your recording is in your gallery. Tap Choose a video." |
| Record, the fallback line (D-993) | "Or film with your camera and choose the video." |
| Work | "Keep Offcut open until it is done." |
| Work, after coming back to a stopped job | "Offcut was closed while it worked. Start it again." (a single clip) · today's long-path words with "phone" for "computer" |

### 12.2 Sign-in

| Where | Words |
|---|---|
| Title | "Sign in to start" |
| Under the field | "We email you a link. No password." |
| Captions line ★ | "Offcut sends the sound of your video to make captions. The video itself never leaves your phone." |
| After sending | "Open the link on this phone." |
| The return page | today's, with "phone" for "computer" and no "in this browser" |

### 12.3 Export

| Where | Words |
|---|---|
| Ready, title | "Your short is ready" |
| Buttons | "Share" · "Save to phone" · "Done" |
| After Save | "Saved. Look in your Downloads." *(or "in your gallery", by TE-76)* |
| Too large to share | "This short is too large to share from here. Save it, then share it from your gallery." |
| Several | "Short 2 of 5 is ready" · "Next" |

### 12.3a B-roll ★

| Where | Words |
|---|---|
| The button under the video | "B-roll" |
| The button on the end card | "Move back into the video." |
| The first sheet | "Stock" ("Free clips to search") · "My clips" ("From your phone") |
| The timing sheet | "From" · "to" · "4.2 seconds" · "Add" |
| A timing that does not fit | today's six reasons, shown inside the sheet. The one that names a number today ("the short has the 12 it can hold") names none on the phone: "This video has all the B-roll it can hold." |
| A row in Visuals | "0:12 to 0:16" beside the picture |

### 12.3b One video ★

| Where | Words |
|---|---|
| The choice, title | "What should this become?" |
| The two rows | "One video" · "The whole recording, edited as one." · "Shorts" · "The best moments as separate shorts." |
| Under One video | "Uses about 3 of your 40 stylings this month." *(the numbers are the person's own; left out when the AI is off)* |
| Before the export | "This takes about 6 minutes. Keep Offcut open." *(the time from TE-79b's speed)* |
| A section the AI did not style | "The AI did not reach part of this video. Make a new plan to try again." |
| A plan that is not finished | "The AI's plan is not finished. Offcut asks again when you open this video." |
| "Regenerate plan" on one video | "A new plan uses about 3 of your stylings." |
| Not enough room on the phone | "This phone does not have enough free space for one video. Free some space, or choose Shorts." |
| Above 5 minutes, or on a phone where one video is not offered | no choice is shown; it becomes shorts, as today |

### 12.3c Questions and failures (added by audit 2)

| Where | Words |
|---|---|
| Another video over an edited one (AP-26) ★ | "Start over?" · "Your edits to this video are removed." · "Start over" · "Keep editing" |
| Back during an export ★ | "Stop the export?" · "The export starts from the beginning next time." · "Stop" · "Keep going" |
| One video could not be prepared ★ | "Offcut could not finish this video." · "Try again" · "Start over"; when the copy failed, "Choose the video again" in place of "Try again" |
| "Regenerate plan" ★ | "Make a new plan?" · "The AI's choices are replaced. Your caption edits stay." · "Make a new plan" · "Cancel" |
| The last free export of the month ★ | today's question as a sheet, without its pointer to the paid plan: "This is your last free export this month. They come back on the 1st." · today's two answers |
| Captions could not be made (the cloud failed, D-1031) ★ | "Offcut could not make captions. Check your connection and try again." · "Try again" |
| The pause after a lost screen lock | "Paused while your phone slept." |
| A failed export (also at five minutes) | "The export stopped. Start it again." |
| The app was closed during a job | "Offcut was closed while it worked. Start it again." |
| An own clip above 1080p, if TE-80 limits them (D-1040) | "This clip is too large for B-roll on a phone. Use one filmed in 1080p." |
| A 4K recording that is refused (§10) | "Film in 1080p." |
| A video with two sound tracks | today's refusal, with "phone" for "computer" |

### 12.4 Plan and limits (no price anywhere) ★

| Where | Words |
|---|---|
| Account, the plan | "Your plan: Free" · "Your plan: Creator" |
| Account, one sentence | "Plans are managed on Offcut's website." *(no link; of the kind Google's FAQ allows)* |
| The same, from P525c, in the app | "Plans are managed on Offcut's website. Go there to upgrade or cancel." *(no link)* |
| Under a used-up limit, from P525c, in the app | "To go on now, go to Offcut's website to upgrade." *(no link; Google's own example is "Go to our website to upgrade your subscription to Premium")* |
| The same places in a phone's ordinary Chrome | "See plans" |
| Back from paying (P525b) | "You are on Creator now." · not confirmed yet, cancelled, failed: today's words of the website |
| `/plans` (P525b) | "Offcut plans" · "Creator" · "No watermark and no monthly limit on exports, in up to 1080p where your phone can." · "Sign in first, then choose." · "When you have opened the link, come back to this page and choose." · "Looking up your plan…" · "Manage or cancel" |
| The Refund and Cancellation Policy, on a phone (P525c) | "You can cancel at any time on the plans page of Offcut's website." |
| `/plans`, in India | "Paying by UPI? Your UPI app may show a limit of ₹15,000. You pay only the price shown here." |
| After paying, in the browser | "You are on Creator now. Go back to the app." |
| The mail's subject | "You have used your 3 free exports for this month" |
| The mail | "They come back on 1 January, and nothing you made is lost. To go on now, Creator exports without the watermark, in up to 1080p where your phone can. See the plans: {link}" · "You get this mail at most once a month. Stop these mails: {link}" · "Offcut, {postal address}" |
| A used-up limit | "You have used this month's 3 free exports. They come back on 1 January." · the same shape for requests and stylings |
| The watermark | "Free exports carry a small watermark." |

### 12.5 Words a phone never shows

"drop", "drag and drop", "click", "your computer", "this computer", "this tab", "tabs", "this browser", "in your browser", "your browser", "keyboard", "shortcut", "press", "editor window", "Windows", "macOS", "Chrome or Edge". The overlay replaces each: "choose" for "drop", "tap" for "click" and "press", "your phone" for "your computer", "Offcut" or "the app" for "this tab". "download" is **not** on the list: "Download my data" and "Look in your Downloads." are right on a phone. The scan of P493 fails on any banned word on any phone screen.

### 12.6 Not supported, on a phone

| Reason | Words |
|---|---|
| Chrome is too old | "Offcut needs an up-to-date Chrome. Update Chrome and open Offcut again." |
| Chrome is missing or switched off | no page of ours can show: the wrapper's library shows "App Unavailable: This app is unavailable because Chrome is blocked" and the app closes (D-1006) |
| No WebGPU (Samsung's Xclipse chips among them) ★ | "This phone's graphics are not supported yet." |
| Memory | "This phone has too little memory for Offcut." |
| A phone screen failed to load (D-1028) | today's "not supported" words for a phone, until the app is opened again |
| iPhone, tablet | today's words |

---

## 13. What waits for 1.1, and why

§1.3's rows, plus anything §5.4 hides, and one video itself if M8 was not green on day 6 (AP-20). **Version 1.1, by the founder's order (AP-13, AP-15, AP-16):** heavier effects inside today's rules (2.5 seconds between effects and the caps stay), judged on before-and-after shorts; one video longer than 5 minutes, if TE-79b's numbers allow it (above about 7 minutes the reader, the file's index and the music fit need work first); the AI placing B-roll; B-roll on a free time, not snapped to words. **The next release after it:** 16:9 beside 9:16, for the website and the phone together (AP-13). **The rest,** in the order I would build them: (1) whatever §5.4 hid; (2) "Share to Offcut" from the gallery and the "ready" notification (one service worker serves both); (3) the single clip's resume; (4) prices inside the product in a phone's ordinary Chrome, which version 1 hides on every Android phone (D-1051); (5) HDR and short HEVC on computers; (6) the sound's delay corrected per phone (D-1011); (7) our own words when a phone has no Chrome (D-1006); (8) Google Play billing, if the founder wants it; (9) tablets and landscape. None is started in this release.

---

## 14. Tests (lean: requirement 3)

### 14.1 Written, each in its own prompt

- **Unit (Vitest), beside each new file:** phone mode (every mix of flag, mobile hint, platform and the "denied" mark; an iPhone and a tablet stay out); `pricesHidden` and "inside the app" (each of the three signs; never withdrawn); the gate's one line (an Android phone passes the first check and still fails each of the others); that `main.tsx` and the boot hold no top-level `await`; the sheet's settle arithmetic; `useBack`; the intake's refusals and the lost-recording mark; the share cap and the three answers of `shareFile`; `phoneTakes` and the ready store; the single clip's lock (taken in phone mode, released on success, failure and cancel; not taken on a computer); the two guards of D-1031; the two paying functions do nothing when prices are hidden; the overlay's keys, its function entries, the three spread copies, the ten import-time places and the banned-word list; `hdrOk`, `hevcClipOk` and `hdrBrollOk` for each route; `wordAtWatch` (a word, a gap, before the first word, a cut-out stretch, the end card); `stepEdge` over hidden and cut words, and `retimeBroll` (each refusal, undo, no empty step left); `cutSections` (never above 90,000 ms, at every length from 90,001 to 300,000 in steps of a second and with an 8-second pause at a mark; on a sentence end where one is in reach, else the longest pause, else a word boundary, else the mark; one section for a short clip); what a section is given (its first word's voice values are that word's own; no word past its ends; a sentence split at a cut; a section of silence, also as the first one); that a section's request body is what today's code builds for a clip with those words; `joinPlans` (shifted places in every field, `Versus`' two values, the unshifted accent, a clip-wide hook and end card, the seams' cuts dropped, two catalogs, a missing section); `planInSections` (section 1 alone; no further call after its failure; the stop at more than half; a "Regenerate" with a failed section keeps the old plan; the file that cannot load); `isOneVideo` (the kept choice first); the choice pending and bound, and the wish entry then says "asked"; the outcome of the branch when the job was stopped, failed, or the pick was refused.
- **The price source test (P492):** the set of files that read `PRICES_USD`, `messages.upgrade.afterExport`, `.limitReached`, `.monthly`, `.annual`, `messages.signIn.limits` or `messages.pricing` equals the five of D-1029; a sixth fails the test.
- **Rust (P511, P512, P513):** `with_limit` at 90 seconds answers as `from_parts` for every refusal case (the drift test), and refuses above its limit; the read door takes 90,001 and 300,000 and refuses 300,001, while `from_parts` still refuses 90,001; `pick_one_video` on the kit's transcripts (one part, the whole length; refused above 5 minutes); `most_in_all(0)`; and for **each of the 8 changed lines an "equal answers" test**: the same inputs at and below 90,000 ms give the same output as the base, with the edge held at 90,000 and 90,001 (the transcript's last word for lines 2 to 6, `screen.until` for lines 7 and 8). Above 90 seconds: a last word ending between 225,001 and 300,000 ms allows four times each cap above 1, and for every last word from 90,001 to 300,000 the factor is never below the number of sections, and the five caps of 1 stay 1. The crates' existing tests run unchanged except the two named test lines.
- **The emulated phone (Playwright, `media-phone` on `dist-phone`, 4183), `phone.spec.ts`:** at 360 x 740 and 412 x 915, with touch. Each path has its prompt: Home, sign-in, a clip to the editor, every tab opens, export to "ready" with Share and Save, the share call stubbed (P481); the drawn price walk (P492); every control's first answer to a tap, the word's sheet, the preview's drag (P494); B-roll from the button: add at the watched moment, set the timing, change it, remove it (P502); the long path from a replayed video through the wish card to an opened short, the picker, the kept shorts (P509); one video from the choice to "ready" with a 4-minute recording whose section answers are cut from recorded plans (P525). On every screen it asserts: nothing wider than the screen, no tappable thing under 48 px, no banned word, no price.
- **The drawn price walk (P492), in phone mode:** the 7 paths of `routes.tsx:15-23` and one unknown path; the three native dialogs and the two `GateDialog`s; the export gate at `sign_in`, `confirm_last` and `upgrade` with an offer set; the source's allowance at `none`; the batch done with skipped shorts; the return page with no token and with a dead link; the account signed out, Free, Creator and past due. It fails on "$", "/month", "/year", "Upgrade", "Buy", "Subscribe" or a plan's price. And one picture: the landing page at a phone's size, flag on, not inside the app, equals the base's, price cards included.
- **`phone-off.spec.ts`:** its first part in P514: the same clips through a build of the base and through this build, on a computer: the `/plan` and `/transcribe` bodies are equal, and so are the plan the engine accepts, the time map and the scene it builds. Whole in P532: flag off, a phone is refused as today and no phone file is fetched (§6.3's list); flag on, a computer's size and no mobile hint: the page is today's (the `screens` pictures compared with those of `dist-control`), and no phone file is fetched.
- **The real phone (scripts in `$KIT`, over Chrome's remote debugging, and the founder's phone sheets):** TE-73 to TE-80, the milestone walks. Their numbers and pictures go to `$KIT` and the changelog, not into the repo.

- **Paying from a phone (AP-27):** `plans-page.test.ts` (each row of §6.8c's table), `payingOpen()` false inside the app and before `/plans` asks, `phone-no-paying.test.ts` kept as it is for every other page; in the spec: `/plans` in Chrome with its prices and one checkout asked of the fake server, `/plans` inside the app without them, the return from the checkout. B12, in Rust: sent once in a month, not to a payer, not after a stop, not for a computer, not above the day's cap; a second request at the same moment; the token opens a checkout and nothing else, and dies with the month; both tables in the account's export and gone with its deletion.

### 14.2 Not written

- No test on a second phone model, on iPhones or tablets.
- No automated test of the Play Console's steps or of the installed package's splash and icon (looked at once, photographed).
- No new media suite for computers: a computer's engine gains lines (DC-83); its answers are proven equal by proof 3 and by the older suites (P514).
- No test of a 5-minute export on the emulated phone (the real phone runs it three times in P521 and once in P525; the emulated run would take longer than it tells).
- No test of the AI's taste in a sectioned plan: the founder judges the 5-minute video at CP B.

### 14.3 When they run

- **Per prompt, once:** the new tests; the existing tests of each old file touched, by test file; the type check and linter of `web/`.
- **`phone.spec.ts`:** its first path in P481; whole at M4, at M6, at M8 and after the audit's last fix. `dist-phone` is rebuilt only when page or wasm code changed, only through `$KIT/harness/build-keyed-phone.sh`.
- **The older media suites: twice.** They are the Playwright projects `media`, `media-flags`, `media-vision`, `media-look`, `media-sound`, `media-link`, `media-layers` and `media-control`, each on its own folder (`dist`, `dist-flags` … `dist-control`); `dist-sound` and `dist-link` share port 4179, so one is moved aside while the other runs, as V6.9's `p455-suites.sh` does. In P514, right after the engine's lines, each named suite on its own rebuilt folder of this branch; none is pointed at `dist-phone`. In P532 again, only where their inputs changed since P514. `cargo fmt --check` stays in the gate.
- **Rust:** in P511 and P512 the tests and `cargo clippy -p <crate> --all-targets` of the crate touched (`offcut-types`; `offcut-plan` and `offcut-scene`); in P513 `offcut-plan` and `offcut-wasm-render`; in P514, once, the tests of every crate that reads an `Assembly` or calls `validate` (`offcut-types`, `offcut-plan`, `offcut-scene`, `offcut-text`, `offcut-wasm-core`, `offcut-wasm-render`). Before B9 no Rust is compiled beyond the wasm the test builds already need.
- **CI** has no phone and never builds with `phone`: it is the broad run for Rust, the page's unit tests and the flag-off build. One push at each of the nine named points, and one of `app-assetlinks`; CI runs because each branch has a pull request.

---

## 15. Safety: how nothing breaks

### 15.1 The three proofs (AP-13: "the website should not break at any cost")

Comparing the built files cannot be the measure (D-1047): appended style rules rename the classes of their file, and file names carry hashes. The proofs compare what a person sees, what the server receives and what the engine answers. **First, the base is compared with itself** (P514 for requests and answers, P532 for the pictures), so the noise of the pictures and the suites is known before anything is judged. Proof 3 runs twice: for the engine in P514, right after its lines, and for the whole release in P532, after the audit's fixes.

1. **Flag off = today.** A build of this branch without `phone`: an Android phone is refused as today; no phone file is fetched (§6.3's list of built names); the `screens` pictures equal the base's within the measured noise; the named older media suites pass on their own builds (`media`, `media-control` and the others each need their own folder and are not pointed at `dist-phone`). `phone-off.spec.ts`, P532.
2. **Flag on, on a computer that does not pretend to be a phone = today.** `data-device` is never set, so no appended rule matches; `decidePhone()` answers "not a phone" without a fetch; `start()` runs at once; the gate's line answers as before; `pricesHidden()` is false. Two added `screens` projects (on `dist-phone` and on `dist-control`) give the pictures to compare. The `screens` spec writes to one folder, so each project is run on its own and its pictures are copied to `$KIT/pictures/<build>/` before the next one starts; the comparison fails when a set is empty or the two paths are the same. P532.
3. **What a computer sends and what its engine answers = today.** The same clips through a build of the base and through this build, on a computer: the `/plan` and `/transcribe` bodies are equal; the accepted plan, the time map and the scene are equal; a clip above 90 seconds still goes to shorts with no choice shown; `MAX_CLIP_DURATION`, `MAX_SHORT_DURATION` and every cap read their old values. Each of the 8 changed engine lines (D-1017) has its own "equal answers" test at and below 90,000 ms, and the crates' existing tests pass unchanged except the two named test lines. P511, P512, P514, P532.

And one more picture, because the founder's rule is about the website a visitor sees: **the landing page in a phone's ordinary Chrome = today**, price cards included (P492).

**What does change in every build, said plainly.** The wasm files, their loaders and the workers that load them change (the engine gains lines): measured in P528 and covered by proof 3. The page's own code is also divided into more files than today, with or without the flag, because parts that sit in the entry's file are now shared with the phone's pages; P528 counts the files and the bytes a computer fetches. The engine's 8 changed lines are in every build, not behind the flag; switching the flag off does not take them out. The engine's version, which is made from the text of four files, changes with the wasm, so every computer's kept export is rendered once more; that happens with every engine release. The server needs no proof: no file under `server/` or `crates/offcut-api-types/` changes. Its next deploy is built from the changed crates, and the changed lines are dead code there, because the server never calls `validate`, `validate_clip`, `Assembly` or `ShortSpec`.

### 15.2 Old files, and what happens to each (exact; base `29a8993`)

**How the gate reads these** (`scripts/v69-gate.sh:123-137`, `:168-231`, the model for `app-gate.sh`):

- One list, `ADDITIVE`, by exact path. A path the base does not have fails. A file named only in table B must be in `ADDITIVE` as well.
- For each listed file, every removed line of `git diff -U0 <base>` must match an `ALLOW` row: `"<path>|<regex on the removed line's text>"`. The check is by the line's text, not its number.
- Every other existing file under `web/src/`, `web/tests-e2e/`, `scripts/`, `crates/`, `server/` is closed or frozen: any change fails. New files are free.
- A re-indented line is a removed line. The repo has no formatter and no indent rule, so a wrap that leaves the wrapped lines as they are is additive and passes lint.
- Nothing checks hook order. The 700 lines are checked by `check-file-tree.mjs:37`, CSS included.

**Rule for every guard below:** `phoneState()` and `pricesHidden()` are plain functions, not hooks, and never change after the first render (§6.2). So a guard adds no hook, and its place among the hooks is safe. Each is still placed after the component's last hook.

#### Table A: added lines only

| Path (lines now) | Where | What | Lines after |
|---|---|---|---|
| `web/src/config/features.ts` (179) | after `:74` `readonly shorts_control: boolean;`; after `:95` `shorts_control: false,`; before `:155` `return {`; after `:170` `shorts_control: value("shorts_control"),` | the member, its default, the rule (the ten flags of D-986), the returned member | about 192 |
| `package.json`, the root's (49) | after `:19` (`build:e2e:control`); after the `e2e:media:control` line | `build:e2e:phone`, `e2e:media:phone`. `web/package.json` is closed and needs nothing | 51 |
| `web/playwright.config.ts` (331) | after `:40`; after the `media-control` project (`:215`); after the `screens` project (`:228`); after the server entry at `:323` | `PHONE_URL` 4183 and `PHONE_BUILT`; project `media-phone`; two `screens` projects; the server entry | about 365 |
| `web/src/main.tsx` (17) | two imports after `:9`; `function start(): void {` before `:11`; `}` after `:17`; then six lines | §6.3's lines. Lines 11 to 17 stay as they are, inside `start()` (D-1050) | about 28 |
| `web/src/App.tsx` (7) | one import; two lines before `:6` `return <RouterProvider router={router} />;` | `const Root = phoneRoot(); if (Root !== null) return <Root router={router} />;` (D-1052) | about 11 |
| `web/src/ui/dev-hooks.ts` (331) | a member before `:177` (the end of `DevHooks`); a first line inside `installDevHooks()` (`:253`); a member before the object's end (`:330`) | the seed is read before `:254` overwrites it; `phoneSeed` (§6.2) | about 336 |
| `web/src/ui/pages/EditorPage.tsx` (36) | a `lazy` constant after `:23`; a return after `:34` (the effect's end), before `:35` | `if (PhoneEditorPage !== null && phoneState().phone) return <PhoneBoundary><Suspense …>`. The effect at `:28-34` still runs once on a phone | about 43 |
| `web/src/ui/pages/LongPage.tsx` (294) | a `lazy` constant after `:43`, in the form of `:39`; a return after `:221`, before `:223` `let content;` | the phone's long page. The three effects (`:198-221`) still run | about 301 |
| `web/src/ui/pages/AccountPage.tsx` (437) | a `lazy` constant; a return after `:414`, before `:416` | the phone's account page, given `me` and `read` as props so the account is read once (`:402-414` still runs). In `Plan()` nothing of the offers and the portal's button, and in `SubscriptionLine()` no line about payment details, when `pricesHidden()` (D-1230) | 451 |
| `web/src/ui/pages/UnsupportedPage.tsx` (46) | first lines of the function, after `:18` | in phone mode or with prices hidden: the reason and its words only, no form, no demo (§9.8). No hooks in this file | 57 |
| `web/src/ui/pages/SettingsPage.tsx`, `LegalPage.tsx`, `AuthCallbackPage.tsx` | at most one early-return line after the hooks, only if P491 needs it | They should need none: `PhoneChrome` draws their bar from outside the router, their own Back links are hidden by rules appended to `pages.module.css`, their words come through the overlay, and the price line of the return page is switched off inside `SignInDialog.tsx` (D-1052) | unchanged, or +1 |
| `web/src/ui/components/UpgradePrompt.tsx` (111) | after `:105` (the third hook), before `:106` | `if (pricesHidden()) return null;` | 113 |
| `web/src/ui/components/AllowanceLine.tsx` (103) | after `:60` (`useState`) in `AllowanceOffers()` (`:59`) | the same | 105 |
| `web/src/ui/components/SignInDialog.tsx` (207) | one line before `:117`, one after `:119`, inside `EmailEntry` (`:103`), not `SignInForm` (`:145`) | `{pricesHidden() ? null : (` and `)}` around the `<p>` | 210 |
| `web/src/ui/landing/Pricing.tsx` (74) | after `:20` (`useRise()`) | `if (landingPricesHidden()) return null;` (inside the app only, D-1051) | 76 |
| `web/src/ui/components/ExportShortsBar.tsx` (153) | after `:70` (the last hook), before `:71` | nothing in phone mode (§8.6) | 155 |
| `web/src/ui/components/PreviewGestures.tsx` (337) | after its last hook (`:150`) | nothing in phone mode: the phone's touch layer stands in | 339 |
| `web/src/ui/components/PreviewPlayer.tsx` (261) | one line after `:185` `<PreviewGestures />` | the phone's touch layer, loaded with `lazy`, in phone mode | 267 |
| `web/src/ui/components/TranscriptPicker.tsx`; `WishCard.tsx` | one line after each of `TranscriptPicker.tsx:301`, `:315` and `WishCard.tsx:147`, `:166` | `{...(phoneState().phone && { inputMode: "text" as const })}` (a later spread wins). `WishCard.tsx:231`, the seconds field, gets none and stays numeric | +2 each |
| `web/src/ui/primitives/Tooltip.tsx` (131) | an `onClick` prop after `:89` | in phone mode a tap on a control inside `[aria-disabled="true"]` flips `open` (D-1032). No new hook | about 138 |
| `web/src/ui/components/BrollPicker.tsx` (258) | after `:256` in `BrollPicker()`; a new export after `:258`; in `Sources` after `:165`; in `Start`: a state for the refusal after `:110`, first lines inside `done` (after `:112`), one JSX line after `:119`. The lines in `done`, only when `phoneState().phone && spot.changes !== undefined`: load `retime-broll.ts` by `import()`, call `retimeBroll(spot.changes.id, spot.at, { item, startMs, fit })`, call `onDone()` only when it answers `null`, else keep the refusal for the timing part to show; then `return` | null at the two old mounts; `PhoneBrollPicker`; the two choices; the steppers. The phone's parts are loaded with `lazy`, as `:30` does for the Stock tab | about 285 |
| `web/src/ui/components/BrollRows.tsx` (154) | in `Row`, a JSX block after `:86`; in `BrollRows()` before `:126` `if (!any) {` (after the last hook, `:114`) | the row's start and end (`span`, `:43`) with the timing button; the button in the empty tab | about 166 |
| `web/src/usecases/start-checkout.ts` (44) | first line of the body, after `:18` | `if (pricesHidden()) return { ok: false, code: "E_BILLING_UNAVAILABLE" };` | 46 |
| `web/src/usecases/open-billing-portal.ts` (18) | after `:11` | the same | 20 |
| `web/src/usecases/start-export.ts` (697) | one import after `:43`; one first line after `:217` | `if (phoneTakes(file, name)) return;` | **700** with D-1084's line: full, and nothing else is added here |
| `web/src/usecases/export-delivery.ts` (71) | after `:71` | `waitingFile()` and `letGoWaiting()`: Share needs the file, which is private at `:28` | about 86 |
| `web/src/platform/save-folder.ts` (58) | first line of `canChooseFolder()`, after `:20` | `if (phoneAllowed()) return false;` (D-1030) | 60 |
| `web/src/usecases/run-pipeline.ts` (409) | the imports (`phoneState`, `holdAwake`, `WorkerCallError`); after `:255` `const mode = chooseMode();`; first line inside `:300` `if ("fallback" in cloud) {`; one line before `:385` `try {`; three lines after `:408` (the catch's `}`) | D-1031's two guards and the single clip's lock (§6.7) | about 421 |
| `web/src/usecases/run-source-pipeline.ts` (444) | a few lines after `:67`; one call before each of `:404`, `:407`, `:410`; one line inside `direct()`, before `:193` (line `:193` itself is in table B) | the lock is taken again for the later stages; one video's branch (D-1041). `continue-source.ts` gets no line | about 458 |
| `web/src/ui/pages/ShortsPage.tsx` | after `:141` `disabled={busy}` | `data-testid="shorts-start-over"` (D-1077) | +1 |
| `web/src/usecases/request-plan-tries.ts` (231) | the import of `LIMITS`; inside `planForLook` (`:156`), after the `notAsked` return (`:160`) | `planInSections` by `import()` for a duration above 90 seconds (D-1018) | about 236 |
| `web/src/wasm/load-render.ts` (486) | an import after `:81`; the type's line after `:382`; the entry after `:469` | the new wasm entry, as `pickShort` has them | about 490 |
| `web/src/workers/render.worker.ts` (619) | a handler after `:473`; its name after `:592` | the same entry's handler, as `pickShort` at `:470` | about 626 |
| `web/src/workers/protocol.ts` (692) | one method after `:550` | the same entry in the worker's interface. Its input and answer types are in the new `protocol-one-video.ts` | 693 |
| `web/src/ui/styles/` `primitives` (391), `panel` (413), `controls` (339), `components` (580), `preview` (174), `long` (121), `shorts` (130), `picker` (133), `control` (204), `broll` (391), `cuts` (55), `pages` (208), `editor` (284), each `.module.css` | at the end | the phone block, every selector under `:global([data-device="phone"])`. Room: 120 lines in `components`, 287 or more in the others | each ≤ 700 |
| `web/eslint.layers.js` (80) | an import after `:5`; one spread after `:17` | `...phonePolicies(to, fromFile)` from the new `web/eslint.phone.js` (the form of `eslint.control.js`) | 82 |
| `.gitignore` (60) | at the end | `web/dist-phone/`; the Android lines | about 66 |
| `web/src/config/features.test.ts` (295) | after `shorts_control: false,` at `:32`, `:49`, `:70`, `:96` and the later expected objects | `phone: false,` (line 9 is in table B) | about 301 |
| `crates/offcut-types/src/lib.rs`, `crates/offcut-plan/src/lib.rs`, `crates/offcut-wasm-render/src/lib.rs` | beside the other `mod` lines | one `mod` line and its `pub use` each | +2 each |
| `crates/offcut-types/src/assembly.rs` (515) | the import of `ONE_VIDEO_MAX`; after `from_parts` (`:192`); one comment line after `:300` | `with_limit`, about 32 lines; the comment that the length is the exception on read | about 548 |
| `crates/offcut-plan/src/validate.rs` (616 above its tests) | one line after `:283` in `limit`'s signature; two helpers; one import | `per: u8,`; `by_speech`, `by_length`; `MAX_CLIP_DURATION` | about 630 above its tests |
| `crates/offcut-scene/src/layers/config.rs` | after `:61` | `most_in_all(until)` | +6 |
| `web/LICENSES.md` | at the end | the licence line of the phone's icons (D-1088, the founder's yes of 2026-12-26) | |
| `web/src/usecases/cancel-job.ts` (195) | the import of `phoneState`; `stopsEarly()` before `runningStage`; one line in its `export` case; five lines in `stop()` | a phone's export that is still getting ready can be stopped (D-1095) | 211 |
| `web/src/ui/styles/brand.module.css` (396) | an appended block at the end, under `[data-device="phone"]` | the form's surface in the Style tab, a finger's sizes, the line in the bar (P488b, D-1096) | 524 |
| `web/src/ui/styles/pages.module.css` (208) | an appended block at the end, under `[data-device="phone"]` | the page of a phone that cannot run Offcut (P490, §12.6); the plain pages (P491); the app's start without its line (P492) | 352 |
| `web/src/workers/render.worker.ts` (623) | one import; `openCopy` and `startCopy` in `openSession`, `startCopy` in `attachPreview`, `closeCopy` in `closeSession` | the small copy begins and ends with the clip, on a phone (D-1099) | 632 |
| `web/src/workers/render/preview-job.ts` (403) | the import; five lines after `forPreview`; one in the play's `finally` **(U)**: a closed file, opened for phones only by the founder's answer of 2026-12-27 | a play reads the small copy (D-1099) | 410 |
| `web/src/workers/render/asset-feed.ts` (544) | two imports; `copyFor` and its field; one line each in `begin`, `now`, `ask`, `openAhead`, `closeFrames`, `close`, `#renew`, `#shut`; five in `#videoNow` **(U)**: a closed file, opened for phones only by the founder's answer of 2026-12-28 | a play over a B-roll reads its small copy (D-1251) | 568 |
| `web/src/workers/render.worker.ts` (632) | a comment and one call after `counted` | on a phone the feed gets the copies and knows when the worker is busy (D-1251) | 634 |
| `web/src/workers/render/video-source.ts` (541) | an optional member of `DemuxerHandle` **(U)**: as the row above | what the small copy says of itself (D-1099) | 543 |
| `web/src/workers/render/frame-decoder.ts` (264) | two lines in the constructor, six in the decoder's output | the small copy's own decoder settings, and its frame as large as the clip's (D-1099) | 272 |
| `web/src/ui/styles/editor.module.css` (295) | an appended block at the end, under `[data-device="phone"]` | the website's own dialog at the bottom edge (P491); its head, title and way out (P496) | 341 |
| `web/src/ui/phone/PhoneHome.tsx`, `PhoneExport.tsx`, `PhoneAsk.tsx`, `usecases/phone-deliver.ts` (ours) | P507 | the poster's hook in a file of its own, `Working` with a title, a question that counts, one hand-over for one file | |
| `crates/offcut-wasm-render/src/cuts_api.rs`, `web/src/usecases/edit-cuts.ts`, `start-short.ts`, `run-pipeline.ts`, `web/src/persistence/prefs-repo.ts`, `schema.ts`, `web/src/ui/pages/SettingsPage.tsx` | the cuts chosen by `with_fillers` while the switch is on; the switch set at a new clip's start, remembered, and forgotten by "Back to recommended" | filler words out by default, on every device (D-1257) | |
| `web/src/ui/components/StylePanel.tsx` (base `f464686`) | one import; `{phoneState().phone ? null : <>` and `</>}` around the "Background" block | not drawn on a phone (D-1262) | 3 lines more |
| `web/src/ui/components/PlanItemList.tsx` (base `f464686`) | one import; the same two lines around each of the two `{titleBehind}` | not drawn on a phone (D-1262) | 5 lines more |
| `web/src/routes.tsx` (AP-29, P529a) | before the `*` row, after `/plans`' | one row for `/delete-account` and its late-fetched page, only where `phone` is on | +4 |
| `web/src/platform/wake-lock.ts` (P531, D-1274) | the import; after the browser's answer in `take()` | on a phone (`phoneAllowed()`), a lock that arrives after `release()` is released and nothing listens to it; a computer never enters the branch | +8 |
| `web/src/ui/pages/LegalPage.tsx` (P531, D-1274) | two imports; before the page's words are read | where prices are hidden (`pricesHidden()`), the Refund Policy's sentence that names buying gets the app's words; a computer never enters | +5 |
| `docs/technicalspec.md` | §5 | the new files' rows. Not under a closed root: free | |

| `web/src/routes.tsx` (AP-27, P525b) | before the `*` row | one row for `/plans` and its late-fetched page, only where `phone` is on | +5 |
| `web/src/usecases/start-checkout.ts`, `open-billing-portal.ts` (AP-27, P525b) | this release's own guard | `pricesHidden() && !payingOpen()` | the same |

#### Table B: lines that change (each an `ALLOW` row; each file also in `ADDITIVE`)

| Path:line | Now | Proposed | Decision |
|---|---|---|---|
| `web/src/platform/capability.ts:265` (339 → 340 with the import) | `    notMobile: start(() => probe.mobileHint() !== true),` | `    notMobile: start(() => probe.mobileHint() !== true \|\| phoneAllowed()),` | D-988, D-1028 |
| `web/src/platform/capability.ts:26`, only if TE-73 needs it | `export const PER_CHECK_TIMEOUT_MS = 2_000;` | a longer wait when `phoneAllowed()` | D-988 |
| `web/src/platform/capability.ts:274` (341) | `    h264Encode: start(() => probe.h264Encode()),` | `    h264Encode: start(() => probe.h264Encode().then((fullHd) => orUpright720(fullHd))),` | D-1084 |
| `web/src/usecases/start-export.ts:539` (698 with its import; 700 with P477's two lines) | `  const faster = FEATURES.finished_look === true && options.faster === true;` | `… && (options.faster === true \|\| upright720Only());` | D-1084 |
| `web/src/wasm/load-core.ts:336` (519 → 520 with the import) | `  compiled ??= WebAssembly.compileStreaming(fetch(coreWasmUrl)).catch((error: unknown) => {` | `… compileStreaming(forThisDevice(fetch(coreWasmUrl))) …` | D-1085 |
| `web/src/wasm/load-render.ts:422` (486 → 487, before P513's lines) | `  compiled ??= WebAssembly.compileStreaming(fetch(renderWasmUrl)).catch((error: unknown) => {` | `… compileStreaming(forThisDevice(fetch(renderWasmUrl))) …` | D-1085 |
| `web/src/workers/vision/vision-runtime.ts:24` (and one import) | ``  const base = `${origin}/ort/${ort.env.versions.web}/${ORT_BUILD}`;`` | the same with `${onPhone() ? PHONE_ORT_BUILD : ORT_BUILD}` | D-1085 |
| `web/vite.config.ts`, after `:27` | nothing removed | four lines: where `phone` is on, the runtime's processor-only build is copied too | D-1085 |
| `web/src/config/features.test.ts:9` | `expect(DEFAULTS).toEqual({ cloud_transcribe: true, … shorts_control: false });` | the same with `, phone: false` | D-986 |
| `web/src/usecases/import-clip.ts:198`, `:214` (357 → 358) | `flags: { long_video: FEATURES.long_video, high_res: true, hdr_ok: false },` (the same text twice; one regex) | `… hdr_ok: hdrOk() },` | D-1039 |
| `web/src/usecases/import-source.ts:64` (251 → 252) | `  return { long_video: FEATURES.long_video, high_res: FEATURES.high_res, hdr_ok: false };` | `… hdr_ok: hdrOk() };` | D-1039 |
| `web/src/workers/media.worker.ts:333` (694 → 695) | `      if (d.probe(byteSize(handle)).video?.codec === "hevc") {` | `… === "hevc" && !hevcClipOk()) {` | D-1039, D-1037 |
| `web/src/workers/asset.worker.ts:129`, `:155` (227 → 228) | `    if (HDR_TRANSFERS.includes(String(frame.colorSpace.transfer))) {` and `  if (detail.is_hdr) {` | each gains `&& !hdrBrollOk()` | D-1040 |
| `web/src/workers/asset.worker.ts:142` | `    return await drawn(frame, fitted(width, height, THUMB_PX), THUMB_QUALITY, rotation);` | `… drawn(normalPicture(frame), …)`, and two added lines: the import, `standInEngine` before `firstPicture` | D-1086 |
| `web/src/workers/pool.ts:260` (one import added) | `const BUSY_WAIT_MS = 2000;` | `const BUSY_WAIT_MS = onPhone() ? 8000 : 2000;` **(U)**: the file was in neither table | D-1086 |
| `web/src/workers/render/frame-decoder.ts` (238 → 264), added lines only | nothing removed | the import, `expectHdr` in the constructor, the wait in the decoder's output, `#waitsForHdr` | D-1086 (AP-23) |
| `web/src/usecases/run-source-pipeline.ts:193` | `  const outcome = await directSource(record, master, signal);` | `  const outcome = one === "not_one" ? await directSource(record, master, signal) : one;` (`one` is `"not_one"` on a computer) | D-1041, D-1071 |
| **Engine 1:** `crates/offcut-types/src/assembly.rs:306` | `Assembly::from_parts(parts, source_duration).map_err(D::Error::custom)` | `Assembly::with_limit(parts, source_duration, ONE_VIDEO_MAX).map_err(D::Error::custom)` | D-1017 |
| **Engine 2:** `crates/offcut-plan/src/validate.rs:202` | `let mut kept = limit(checked, cfg, &mut dropped);` | `let mut kept = limit(checked, cfg, by_speech(t), &mut dropped);` | D-1017 |
| **Engine 3:** `validate.rs:206` | `kept = punch_rule(kept, &mut dropped);` | `kept = punch_rule(kept, by_speech(t), &mut dropped);` | D-1017 |
| **Engine 4:** `validate.rs:317` | `if so_far >= limits.max_per_clip {` | `if so_far >= by_length(limits.max_per_clip, per) {` | D-1017 |
| **Engine 5:** `validate.rs:492` | `fn punch_rule(items: Vec<ValidItem>, dropped: &mut Vec<Dropped>) -> Vec<ValidItem> {` | `fn punch_rule(items: Vec<ValidItem>, per: u8, dropped: &mut Vec<Dropped>) -> Vec<ValidItem> {` | D-1017 |
| **Engine 6:** `validate.rs:501` | `if punches.len() >= MAX_PUNCH {` | `if punches.len() >= MAX_PUNCH * usize::from(per) {` | D-1017 |
| **Engine 7:** `crates/offcut-scene/src/layers/place.rs:207` | `let full = placed.len() >= config::MOST_IN_ALL` | `let full = placed.len() >= config::most_in_all(screen.until)` | D-1017 |
| **Engine 8:** `place.rs:242` | `if standing.len() >= config::MOST_IN_ALL {` | `if standing.len() >= config::most_in_all(screen.until) {` | D-1017 |
| **Test line:** `crates/offcut-types/tests/assembly.rs:145` | `"end":90001` | `"end":300001` | D-1017 |
| **Test line:** `crates/offcut-plan/src/validate.rs:1165` (inline test) | `punch_rule(items, &mut dropped)` | `punch_rule(items, 1, &mut dropped)` | D-1017 |
| `web/tests-e2e/cuts-list.spec.ts:5`, `:45-48`; `web/tests-e2e/cuts_applied.spec.ts:126-130` | the filler switch expected off, then turned on | expected on, then turned off (and on again in the second) | D-1258, because of D-1257 |
| `web/src/usecases/sound-program.ts:311` (338 → 339 with the import) | `  mixProgram: (p) => whenFree(() => pool.audio.mixProgram(p)),` | `… pool.audio.mixProgram(...soundParts(p))),` | D-1270 |

**Not in table B:** `CaptionEditor.tsx` (D-1033: no line at all); `media.worker.ts:293`, `:670-673`; `workers/render/export-loop.ts` (D-1011: not changed in version 1); `crates/offcut-mp4/src/mux.rs` (the index holds); `continue-source.ts`, `choose-plan.ts`, `export-shorts.ts`, `ui/layout/SidePanel.tsx` (none needs a line).

**Not touched at all:** the server (every file under `server/`, every migration, `offcut-api-types`); every Rust crate except `offcut-types`, `offcut-plan`, `offcut-scene` and `offcut-wasm-render`, and in those only the lines named above; `limits.rs`, `shorts_pick.rs`, `catalog.rs`, `mux.rs`; `web/index.html`; `web/vercel.json`; `messages.ts`; `routes.tsx` (but for `/plans`, AP-27); `start-app.ts`; `eslint.config.js`; the editor's closed files (`review-update.ts`, `clip-store.ts`, `scene_api.rs`, `cuts_api.rs`, `look_api.rs`, `pipeline-steps.ts`, the time map); every golden, snapshot, fixture and existing spec. A prompt that finds it must change one of these stops (§18.4).

### 15.3 Stored data

Nothing stored changes shape. One video is a row of the kind the long path stores for any short, written by `one-video.ts` with no rules marker (D-1041), only longer; a B-roll's timing is the word range it always was. One new device key holds the choice "one video or shorts", pending and then by the source's id; other sources' keys are swept when a new one is bound. One session value marks an opened camera (D-993), one marks "inside the app" (D-1051), one marks a failed phone screen (D-1028). A project made on a phone is never opened on a computer (the device store does not travel), so no computer meets a 5-minute short. A phone's data is the phone's own (the device store is per browser and per site). The ready shorts of §6.6 are held in memory and in the existing export folder, which already keeps one export.

### 15.4 Privacy

- Nothing new is sent anywhere. On a phone the sound always goes to the captions provider (D-994), which the website already does when "Cloud" is chosen; the phone says so before the first video.
- The package asks for no Android permission: the camera app films, Android's own chooser picks, Android's own sheet shares. Chrome asks for its own camera permission at the first Record.
- No video, link, title or words of the founder's clips or test videos enter the repo; they stay in `$KIT`. The phone's number, serial number and IMEI are written nowhere.
- The typed wish and the ask id stay out of every log line, as in V6.9.

### 15.5 A failure of this release never breaks the old path

| What fails | What the person gets |
|---|---|
| A phone fails a capability check | Today's "not supported" page with its reason, phone words |
| The share call is missing or refuses | "Save to phone" still works; Share shows the "save, then share" line |
| The wake lock is refused | The job runs; the words still say "Keep Offcut open" |
| The camera app returns nothing | Home; if the page was closed meanwhile, "Your recording is in your gallery. Tap Choose a video." |
| Captions cannot be made in the cloud | The clip ends with phone words and "Try again"; the speech model is never loaded (D-1031) |
| Android closes the page during a long video | Today's resume: finished parts are kept; the same file is asked for again where needed |
| Android closes the page during a single clip or an export | Home with "Offcut was closed while it worked. Start it again." |
| The emailed link opens another browser | The app shows "Open the link on this phone", with "Send again" |
| The link between site and app fails its check | The app opens with an address bar and works |
| Chrome is missing or switched off | The library's "App Unavailable" dialog; the app closes (D-1006) |
| The boot fails to load | `denyPhone()` before the app starts: the gate refuses the phone as today |
| A phone screen fails to load later | The boundary marks the visit and reloads: the gate refuses the phone as today until the app is opened again. No price comes back |
| The first section's AI plan fails, or more than half fail | The rules style the whole video; no further request is made |
| A later section's AI plan fails | That stretch keeps its captions and gets no effects; "Make a new plan" asks again |
| One video's copy or preparation fails | A card of its own: "Try again" or "Choose the video again", and "Start over" (D-1074) |
| The 5-minute export fails | "The export stopped. Start it again."; the edit is kept, only the export starts again |
| The phone cannot hold 5 minutes (TE-79b) | The limit is lowered to what it holds, and the choice says that length |
| A stock search is slow or fails | Today's words; "My clips" still works |
| The video stands on the end card | The B-roll button says "Move back into the video." |

### 15.6 Roll-back

Take `phone` out of `OFFCUT_FEATURES_ON` and run `deploy-web` again: phones are refused as today, and the installed app shows the "not supported yet" page until the flag is back. Never an older build. The assetlinks file stays; it does nothing by itself. **The engine's 8 changed lines (D-1017), and the ninth, of the filler words (D-1257, `cuts_api.rs`), are not behind the flag.** They were proven neutral before the merge (M7, M9); if one ever had to go, its roll-back is one revert commit and a deploy, which the founder approves then. That is the one part of this release a switch cannot undo.

### 15.7 The gate (`scripts/app-gate.sh`)

The newest gate's checks with this release's lists: the branch is `app-build`; no `zz-` file; no key by pattern or value (the values are read by name from the sibling `offcut/.env`, never printed; the gate fails if that file cannot be read, because `offcut-app` has none), **and no `*.jks`, `*.keystore`, `*.aab`, `*.apk`**; table A's files gain lines only; a changed line needs its `ALLOW` row from table B; frozen and closed files unchanged; **nothing under `server/` or `crates/offcut-api-types/` changed; in `crates/`, only the new files of §4, table A's added lines and table B's 8 engine lines and 2 test lines**; nothing private tracked; `check-file-tree`; `cargo fmt --check`. It prints `gate: ok`.

---

## 16. Experiments (`docs/app/experiments.md` holds the methods, the lines and the results)

Every reading is written with the phone's model and Chrome's version beside it: Chrome may update itself during the week.

| TE | Prompt | The question | If it fails |
|---|---|---|---|
| **TE-73** | P460 | Does the engine start on the founder's phone (the eleven checks, each timed on three cold starts; the GPU's limits; the reported memory), and how fast is a 90-second clip from import to an exported file at 1080p and 720p? WebGPU itself is already known to work there (D-1048); the open points are the 2-second checks, the memory Chrome reports and the speed | A check fails that a phone cannot fix: **stop** (§18.4). Slow but working: the numbers go to §1.5 and CP A. A check only misses its 2 seconds: the longer wait of §15.2, in the same prompt |
| **TE-79a** | P460 | From the same run: frames a second, and the memory of all of Chrome's processes with the editor empty, at 30 seconds of clip and at 90. Five minutes = the 90-second reading + 3.5 × (the 90-second reading − the 30-second reading): only what grows with the length is carried on. Does five minutes look possible on this phone at all? It is a low-end phone, so this is a real question | The limit is set to 3 or 4 minutes before B9 starts **(U)**. If the estimate for 3 minutes is above the phone's total memory less 1 GB, or the 90-second run was killed: said first in B1's report and at CP A, with the recommendation; without an answer B9 is built as planned and TE-79b decides |
| **TE-74** | P461 | The phone's own video: what does its camera film as found; is HEVC decoded, 10-bit too, through preview and export; how does HDR look through the render path beside a phone's own player; an HDR clip as B-roll; a 4K clip under 90 seconds; do the files carry the HDR sign? The two HDR clips come from another phone if this one cannot film HDR | Route C (D-1039) |
| **TE-75** | P462 | The phone's habits: the camera round trip ten times, and where the recording is when the page was closed; which chooser opens, and whether Downloads can be reached; leaving the app or locking the screen for 30 s, 90 s and 6 min during processing and during export, with the script detached; the same video chosen twice (same size and hash?) | Each has its words (§15.5); the Record fallback line (D-993) |
| **TE-76** | P463 | Save and share: where does a download land and does the gallery show it; does Share reach Instagram, YouTube and WhatsApp with a 20 MB and a 45 MB short (60 MB is over Chrome's limit and never reaches an app); how far is the sound from the picture in a phone-made export? | Save by the picker **(U)**; the cap's line; the delay is written down and, at 10 ms or more, listed at CP B as a known difference (D-1011) |
| **TE-77** | P465, P466, P468 | The wrapper: does the hand-written project build with this computer's tools; does the test app install and open the test build, full screen with the proxy's link file; what do `display-mode`, the referrer and the `mobile` hint say inside it; Chrome pinned with Samsung Internet as the default; the sign-in shared with Chrome; and on the `release` build against the live site: full screen, and a cold start offline without a crash | It does not build: B2 is owed, the question stands first in the report, and B3 starts **(U)**. An address bar in the test app: accepted, written down. A crash on the offline start that our activity cannot stop: written down, the build goes on **(U)**; a small offline page by a service worker is the founder's choice before the Close. The `release` lines wait for the founder's merge: owed |
| **TE-80** | P501 | B-roll on the real phone: real stock searches, a download (up to 40 MB) and its looping preview; the founder's own 4K HEVC clip as B-roll; an export with four B-rolls against the same short with none (five decoders at once: the count that worked is written); `brollsMissing` | Own clips limited to 1080p on a phone, with words **(U)** |
| **TE-79b** | P521 | Five minutes on this phone, on the real path, three times, once through the real chooser by hand: the memory of all of Chrome's processes (`adb shell dumpsys meminfo`, the browser, each page process and the GPU process added), kills in the system log, the time to prepare, whether the framing path is whole after its finishing pass (its budget stops growing at 120 seconds), how many keys it has and whether the look's own path or the plain one was used (above 600 keys the engine takes the plain one without a word), the export at 1080p and 720p, the file's size, the saved file played in the gallery and uploaded once by the founder (private, deleted after), the temperature | The limit is the longest length that finishes three times out of three, down to 3 minutes **(U)**; below that, one video is hidden and moves to 1.1 (D-1044). Whether phones that report 4 GB keep the choice goes to CP B (D-1042) |
| **TE-78** | P527 | G-15 on the test app: a 20-minute video to its first short and to all shorts, once through the real chooser by hand; three exports in a row; the phone's temperature and battery before and after | The table goes to CP B as measured; nothing is tuned in version 1 beyond what §5.4 allows |

**Real calls** (transcription and AI planning made from the phone; the test account on the local stack is on the Creator plan, so its allowance does not cut a run): TE-73 (one clip); TE-74 (the founder's six clips, captions once each and saved for replay; the AI plan switched off); M3's walk (one recording); M4's and M5's walks (one clip each); P510 (one long video); TE-79b (one 5-minute recording three times: its captions and about four plan sections each time); P525 (the founder's own 5-minute recording, once); TE-78 (one 20-minute video to all shorts). Real stock searches in TE-80 and M5 are free. Everything else replays the kit's recorded answers; the section answers of P520 and P525's spec are cut from recorded plans, with no new recording. **$0.50 in all** (D-1014), by the ledger, read before and after each.

---

## 17. Risks

| Risk | How likely | What limits it |
|---|---|---|
| The founder's phone fails a check, or is too slow or too small | **Medium.** Its graphics work (D-1048), but it is a low-end phone: the 2-second checks, the memory Chrome reports and the speed are open | TE-73 on day 1; a stop, not a surprise on day 7; the longer wait of §15.2 |
| Other people's phones cannot run it | **High on Samsung's own Xclipse chips** (blocked in Chrome today; many Galaxy A and S models in India); low on Qualcomm and ARM graphics | The "not supported" page says why; the Play listing leaves those devices out and says which phones work (D-1065) |
| HDR looks wrong through Chrome | Medium, and it matters: the Galaxy S25 family films HDR by default | Route C: HDR stays refused with phone words and goes to 1.1 (AP-7). Then Record fails once for those owners, with words that say what to switch off |
| Android closes the page during a long job | Medium to high on some makers' phones | Awake, plain words, the long path's resume; a lost recording is still in the gallery; measured in TE-75; background work is 1.1 |
| The default browser is not Chrome (Samsung phones) | High in the field | Chrome is pinned (D-1006), tried in P466. A phone without Chrome gets the library's dialog |
| Reusing desktop panels in a sheet looks "ported", not made for a phone; about 400 copied lines of desktop logic drift later | Medium | §7's rules, CP A on day 1, the 48 px pass, phone components where touch needs them; §21 names the copies for later releases |
| A price or pay path stays reachable inside the app and Google rejects it | Low | D-1029's guard inside each component, read from `pricesHidden()`, which is never withdrawn; the two paying functions switched off; the source test and the drawn walk (P492) |
| `/plans` is taken for a pay path of the app (AP-27) | Low | The app has no link to it and does not claim its address (D-1237); opened inside the app it goes to the account; the price walk holds both |
| The limit email is felt as spam, or uses up the day's sign-in mails (AP-27) | Low | Once a month at most, one tap to stop, 100 a day at most, a switch at Render (D-1240, D-1242) |
| Google's reviewers cannot get into the app | Certain without a way in | The founder's choice at the Close: one sign-in made for the reviewer (a small server change), or the review mailbox, which may be refused because Google asks for reusable details without a one-time link; a note naming a supported phone |
| The seven days do not hold everything (77 prompts) | Medium to high | §5.4's order, agreed in advance; one video is the first to move (AP-20); the computer runs at night; the founder's hands are counted (§5.1) |
| A 5-minute export does not finish on the phone, or takes too long to be used | **Medium to high on this phone** | TE-79a on day 1, before anything is built on it; TE-79b on day 6, before the five-minute screens; the limit follows the phone; AP-20 |
| A plan made in sections reads as four separate edits (four openings, uneven style) | Medium | One hook and one end card by the join; the same style and music for all sections; the founder judges one real video at CP B |
| One video costs four stylings and a Free person has few | Certain | Said before the start; the first section is asked alone, so a failure costs one; the rules style what the AI does not |
| A changed engine line changes what a computer's engine answers | Low | 8 named lines, each neutral up to 90 seconds by its form, each with an "equal answers" test that holds the edge; M7 right after they are written; proof 3 again at M9; the older media suites twice. Not behind the flag: a revert commit is the roll-back (§15.6) |
| The test proves less than it seems: `localhost` is another site than the live one | Certain | Said in §3; the sign-in, the stored data and the mail link are checked on the live site at the Close |
| Stock search answers slowly when many people search (about one new search in 10 seconds from our server) | Medium once there are users | Today's cache and words; reported, not rebuilt, in this release |
| The B-roll button makes the phone's editor look crowded, or the preview small | Low to medium | Two rows under the video (§8.4); drawn at CP A on day 1 at the real sizes, in both looks |
| The public listing waits on 12 testers and 14 days, and on Google verifying a new account | Certain for a new personal account | The account is started on day 1; internal testing at the Close; the founder gathers testers during the week |
| The sound is a little off the picture on some phones (each phone's own encoder delay) | Unknown | TE-76 measures the founder's phone; at 10 ms or more it is listed at CP B; corrected per device in 1.1 (D-1011) |
| The site's address changes later | Open | D-1013: decide before the public listing |
| Memory: a 4K source on a 4 or 6 GB phone | Medium | TE-73 and TE-74 read the peak; the existing storage and memory gates |
| A large short cannot be shared directly | Certain above 50 MiB | The "save, then share" line; "Faster: 720p" halves the size for a Creator |

---

## 18. Founder answers, open questions, checkpoints

### 18.1 Answers of 2026-12-25 (the question tool)

| | Answer |
|---|---|
| **AP-1** | Billing: sign-in only. No price and no buy button in the app; people pay on the website and sign in |
| **AP-2** | The real engine in a Play Store app, with new phone screens. Not a native rewrite |
| **AP-3** | "Most people will use it to record and then turn their recordings to postable shorts, so that should be there, along with drop a long video to get multiple postable shorts"; cutting pauses, music, captions, transitions; "everything we offer on webapp should be there on phone too"; HDR video accepted |
| **AP-4** | Record opens the phone's own camera; the gallery too |
| **AP-5** | "Chat based controls" = the typed line that exists today. No chat editing |
| **AP-6** | Left out: the YouTube link and the helper. A long video from the phone's own files is in |
| **AP-7** | The date is fixed (first 5 days, now 7 by AP-20). The last day ships the full main path; rarely used controls and anything unproven follow in 1.1 |
| **AP-8** | The test phone is the founder's own, by USB to this computer |
| **AP-9** | "I want a proper app … it should look good. It shouldn't look bizarre." |
| **AP-10** | On a phone captions always use the cloud, and sign-in comes before the first video: yes |
| **AP-11** | There is no Play Console account yet |
| **AP-12** | Three audit rounds of this plan. And, asked in the same answer: longer single videos, a B-roll button "pretty visible, like in front, with timings, because just one person recording can get boring", both 9:16 and 16:9, and heavier effects from the AI; "if any doubts ask me" |
| **AP-13** | "Change the limits to 5 minutes first, then everything else in v1.1, and nothing on the website should change … the website should not break at any cost. 16:9 can wait for the next release" |
| **AP-14** | A recording of 90 seconds to the limit: a choice, "One video" or "Shorts" |
| **AP-15** | B-roll timings snap to words. Version 1 holds 5 minutes and the B-roll button; the other additions follow |
| **AP-16** | Heavier effects: more, inside today's rules (the spacing and the caps stay), judged on before-and-after shorts. In 1.1 |
| **AP-17** | "We will work faster, the laptop will be on for 24 hours if required, but we will finish in 6 to 7 days max" |
| **AP-18** | After audit 1 showed the engine refuses anything over 90 seconds: **"One continuous video, engine lines changed"**. Offered as: no joins, one preview, one music bed; about 10 existing engine lines changed, one in a closed file, written so the result is the same for anything up to 90 seconds, and tested; memory about 3.4 times today's, so it may fail on phones with 4 to 6 GB. Not chosen: parts joined into one file; one video with thin effects; moving it to 1.1. Audit 2 then pinned it: 8 changed lines, none in a closed file (D-1017) |
| **AP-19** | One video counts as one export |
| **AP-20** | "7 days; the 5-minute video moves to 1.1 if it slips" |
| **AP-21** | The test phone is a Samsung Galaxy. Read from the founder's screenshots, 2026-12-25: a Galaxy M13 5G (model SM-M136B), Android 14, One UI 6.1, Chrome 158, ARM Mali graphics, WebGPU working in the page and in workers (D-1048). It has 6 GB of memory (3.5 GB in use when read) and about 41 GB of free storage |
| **AP-22** | 2026-12-25, after the documents were written: both cameras of the test phone are damaged and foggy, so nothing is filmed on it. "We'll continue after that with those clips only": the founder's earlier webcam recordings, joined and cut into six files in `$KIT/clips/`. **Where the plan, the build plan, a prompt or an experiment asks for a clip, a long video or a 5-minute recording filmed by the founder on this phone, these files stand in, copied to the phone's gallery by `adb` and opened with "Choose a video"** (the table is in `experiments.md`, TE-74). The Record button is still built. Its round trip is tried with a few seconds of foggy video if the camera app still records at all; else that line is owed. No HDR clip exists: route C, HDR goes to 1.1. **Not proven by these files:** what a real phone's camera writes (HDR, a changing frame rate, the rotation mark). So one real recording from another phone is tried before the twelve testers get the app |
| **AP-23** | 2026-12-26, after B1 and the screens of CP A: **"I want the HDR video to be accepted. Yes."** Many phones film in HDR, the founder's father's too. So HDR is taken in version 1, on a phone (this replaces route C, and AP-22's "HDR goes to 1.1"), and P476 is built in B2. If the colours cannot be brought within the line after honest work, HDR stays accepted all the same and the report says what is off. **Look A, Studio.** Not answered, so the recommendations stand (U): at most 3 minutes on a 32-bit phone, icon 1, Android's own message on a phone without Chrome. A real HDR clip from the father's phone comes later; until then it is owed and holds nothing |
| **AP-24** | 2026-12-26, before B3: **"I don't want the users to feel like they're using a web app disguised as a mobile application. I want the look and feel to be like a native app that has been built like a Jetpack Compose using Java and Kotlin. … If we don't get that right, then the first impression would not be as good."** It binds every prompt from P469 on |
| **AP-25** | 2026-12-26, after the research and the drawing: (1) the look is **"After"**: solid grey cards in place of thin outlined boxes, fully round buttons, filled icons; the rest of look A stays; (2) the main button is the **deeper violet `#7C3AED`**, and violet stands almost nowhere else; (3) **sign-in after the video is chosen**, with its picture showing, before any work starts; (4) **Home shows a large card with the last short, or for a new person one finished sample**, and no wall of past shorts. Worked in as D-1088 and D-1089 |
| **AP-26** | 2026-12-27, B4's pre-flight (question tool): **back from an edited video keeps the edits.** Back goes to Home, and Home shows "Continue" with the edited video. Only choosing or recording another video asks "Start over?", because that is what removes them; a yes opens the chooser, and the old video goes only when a new one was really chosen. It changes D-1034, §8.4, §9.1 and P475 |
| **AP-27** | 2026-12-28, after B6: "what if someone wants to pay from the app … will we email him the link … what if someone does not have an laptop then?" Then, after hearing that no Android phone could pay: **"research internet first and read about how we can do this and how other projects have done this and how can a user pay use the email idea that I gave you. If applicable, go ahead, search internet first and then add everything to the plan."** It gives `/plans` and the limit email: D-1235 to D-1243, §6.8c, P525b, P525c, P533b, P533c. It changes AP-1 only in this: a phone's browser may sell, the app may not |
| **AP-28** | 2026-12-31, after B10b (chat, then the question tool): **"One video" up to 3 minutes on newer phones** (not 5; it was never measured on a 64-bit phone, and can be raised later). **On older phones (32-bit Chrome) it stays hidden:** two minutes worked once in an app just opened and failed after a short. **One line of website code may change so that an older phone keeps the music** (`sound-program.ts`), older phones only. | D-1270; D-1016 and D-1267 refined; P525d |
| **AP-29** | 2026-12-31, B11's pre-flight (question tool): the web address where a person asks for their account to be deleted without the app is **a new small page**, "Delete your Offcut account": the steps, what is kept, a mail address; a computer can open it too; it exists only when the app's switch is on. The mail address there and on Google Play is **the website's own contact address**. The icon is **drawing 1**. | D-1271, D-1272; P526, P529a, P529 |

### 18.2 The checkpoints

- **CP A (end of day 1), `C:/Users/Mayan/app-review/cpa/index.html`, also opened on the phone:** the phone's own numbers first (TE-73, TE-79a: can this phone hold five minutes at all); then (1) look A or look B, six screens each; (2) the HDR clips beside a phone's own player: "does ours look right?" (a yes takes route A; a no, or no answer yet, is route C, and then Record fails once for owners of phones that film HDR by default); (3) the icon's drawing (and, beside question 2, one line: the test phone's own screen may not show HDR, so the player's picture there may already be a converted one); (4) a phone without Chrome shows the library's own "App Unavailable" message: accept it in version 1 (recommended), or our own sentence with a button to Chrome's page. The editor's screen is drawn with the B-roll button in its place. The drawings are throwaway pages. B3 does not wait for CP A.
- **CP B (end of day 7), on the phone itself with a sheet beside it:** the measured facts first (G-15's table, the length one video ended at, what §5.4 hid, the HDR route taken, the sound's distance from the picture if it is 10 ms or more); then the founder's own 5-minute video made by the app ("would you post this?") and a short with B-roll they added themselves; then at most ten yes/no at a named screen ("does anything on this screen look out of place?", "would you post this short?"); approve-or-change for the ★ words of §12; the legal page's phone words; whether phones that report 4 GB of memory keep "One video" (with a recommendation from TE-79b's readings, D-1042); and the store listing's words. **CP B's answers are worked in as the first step of the Close,** with their own gate run.

### 18.3 Open with the founder (none blocks the documents)

0. **Done, 2026-12-25: the two-minute phone check** (D-1048). Read from the founder's screenshots: a Samsung Galaxy M13 5G (SM-M136B), Android 14, One UI 6.1, Chrome 158; "WebGPU: Hardware accelerated"; an ARM (Mali) adapter that is not a fallback. The engine's graphics requirement is met. The founder's screenshot of the same evening: 6 GB of memory (3.5 GB in use when read) and about 41 GB of free storage. Nothing is open from this check. The check, word for word, kept for any other phone that is ever used:
   1. **Settings → About phone.** Write down "Model name" and "Model number" (it looks like `SM-A556E`). Then **Software information → Android version** (it must be 12 or higher). Then **Settings → Device care → Memory**: the total (6 GB, 8 GB, 12 GB).
   2. **Update Chrome** in the Play Store. In Chrome's address bar type `chrome://gpu` and wait for the page. Take two screenshots: the top list, "Graphics Feature Status": the line that starts with **WebGPU**; and further down, "Driver Information": the line **GL_RENDERER**. The word in it names the chip: **Adreno** (Qualcomm) or **Mali / Immortalis** (ARM) is good. **Xclipse** or **Samsung** means blocked today. **PowerVR** needs Android 16. If there is a section "Dawn Info" with a line "[WebGPU Status]", screenshot it too: "Available" is good, "Blocklisted" is not.
   3. **In Chrome open `https://webgpureport.org`.** Good: it shows a table with an adapter (vendor, architecture, limits). Bad: it says WebGPU is not available, or shows no adapter. **This step decides**, because the top line of step 2 can say "Hardware accelerated" while the chip is still on Chrome's block list.
   - If step 3 is bad on an Xclipse phone: in Chrome open `chrome://flags/#enable-unsafe-webgpu`, set it to Enabled, tap Relaunch, then close Chrome fully and open it again, and repeat step 3. That switch is for the founder's own tests only: no user will have it. It is not needed on the M13.
1. **At B1's pre-flight, in one round of questions:**
   - the $0.50 cap;
   - the yes for `pnpm install --frozen-lockfile` in the new folder and in the base folder (the packages the website already uses);
   - a push at the end of each batch, the branch `app-assetlinks` too, and when the repository is public for CI;
   - the yes for the one download: `androidbrowserhelper` 2.8.0 and what it pulls (AndroidX, Guava, Kotlin's libraries), and the Android plugin's own `aapt2` and lint tool, from Google's Maven and Maven Central. The same yes covers what it leads to: the test app installed on the phone, `adb reverse`, and "Stay awake" in the phone's developer options during measuring runs;
   - the yes for the kit's server to read the provider keys by name;
   - the package name `com.offcut.app` (permanent: it is written into P465's project and into P467's file on the live site);
   - ~~six clips to film~~ settled by AP-22: they are in `$KIT/clips/`. As first written: the six clips (back and front camera, 1080p and the phone's highest quality, and **two HDR clips**: the M13 probably cannot film HDR, so these come from another phone, sent as files and not through a chat app, or the founder says there is none and HDR is route C);
   - the phone plugged in, USB debugging on, "Always allow from this computer" ticked, and Samsung's **Auto Blocker off** for the week (Settings → Security and privacy → Auto Blocker; back on afterwards).
2. (Since AP-22 the files in `$KIT/clips/` stand in for all of these.) Before B7: one clip of the founder's own for B-roll, at the highest quality the phone films. Before B8: one long video of their own. Before B10: one 5-minute recording of their own, on the phone.
3. On day 1: the Play Console account ($25; Google verifies the account before any upload; a personal account needs twelve testers for 14 days before the public listing); the key script (five minutes, in their own terminal); one small merge. During the week the twelve testers' emails. Play also asks for a web address where a person can ask for their account to be deleted, and a privacy address: the founder says which pages these are (P529).
3a. Each day with a phone sheet: 10 to 20 minutes with the phone in hand, more on days 1, 6 and 7 (§5.1).
4. At CP A and CP B: their questions (§18.2).
5. Before the Close: the site's final address (D-1013); **the way in for Google's reviewers** (D-1067): one small server change after this release's merge, as its own prompt, a fixed sign-in for one review account (recommended: Google's written rule asks for exactly that), or the review mailbox (no change; the review may refuse it and cost days); and one yes: that a revert commit and a deploy is an acceptable roll-back for the engine's 8 lines, the one part a switch cannot undo (§15.6).

**Added by AP-27, wanted before B12, none holds anything before it:** the postal address that stands in the mail (a rented post box is enough; it is seen by everyone who gets the mail); which Brevo plan is in use; whether "Adaptive Currency" is on in Dodo's dashboard; the mail's words (★, §12.4).

### 18.4 Stops agreed in advance

**(U)** decided unattended, reversible, inside the plan. **(S)** stops the chain.

| Situation | What the batch does | Mark |
|---|---|---|
| The phone is not attached, USB debugging is off, or Auto Blocker stops USB commands, at B1's start | Setup's computer part and P457 to P459 run; then stop before P460: nothing can be measured | **S** at P460 |
| M0: the phone's Chrome does not give the engine a GPU device after all (the screenshots say it does) | Stop, with the reading and the choices | **S** |
| M0: no script can attach to the phone's Chrome (D-1046) | Stop: the experiments cannot be driven | **S** |
| TE-73: a capability check fails on the founder's phone that a longer wait does not cure, or the GPU's device does not open | Stop, with the reading and the choices | **S** |
| (happened, P460) The founder's phone encodes no upright 1080p | Asked; the founder chose 720p on such a phone: D-1084 | settled |
| (happened, P460) The page of a 32-bit Chrome runs out of addresses: "Start over" crashes it, an export fails | Asked; the founder chose both cures, on phones only: D-1085 | settled |
| TE-73: a check only misses its 2 seconds | The one changed line of `capability.ts:26`, in P460 | U |
| TE-73: it works but slowly | The numbers go to CP A; the build goes on | U |
| TE-79a: five minutes looks out of reach on this phone | The limit is set to 3 or 4 minutes before B9. If the estimate for 3 minutes is above the phone's total memory less 1 GB, or a 90-second run was killed: said first in B1's report and at CP A with the recommendation "move one video to 1.1"; without an answer B9 is built as planned and TE-79b decides | U |
| TE-74: route A does not look right to the founder, or CP A's HDR answer is not there when P476 runs | *Settled by AP-23:* HDR is accepted, converted by us; never back to refusing. If the numbers do not hold, the best way found is kept and the report shows what is off | U |
| TE-74: there are no HDR clips to judge | *Settled by AP-23:* judged on the kit's two clips made from normal colour; a real clip is owed and holds nothing | U |
| TE-74: a 4K recording under 90 seconds is refused on the phone | The words "Film in 1080p."; the limit is not changed | U |
| TE-75: the camera round trip loses the page more than once in ten | Record keeps its button and gains the fallback line; the gallery line is there in any case | U |
| TE-76: a saved short does not show in the gallery | Save uses the picker where the phone has it; the words say where the file is | U |
| The founder says no to the one download at the pre-flight | B2 (P465 to P468) is owed and the build goes on in the phone's Chrome; nothing is downloaded | U |
| P465: the hand-written Android project does not build with this computer's tools | One honest look for the cause; then B2's remaining prompts are owed, the question stands first in the report, and B3 starts. Nothing is installed. It must be answered before B11 | U |
| P466: the test app shows an address bar on `localhost` | Accepted and written down; the documented Chrome switch is tried once; "inside the app" is then forced by the test hook | U |
| P467, P526: the founder is not there for the key or the signing script | The `release` lines of M2, or the signed bundle of M10, are owed; the build goes on (P526 builds unsigned) | U |
| The assetlinks file is not merged yet | The `release` app runs with an address bar; P468's lines are owed until the merge | U |
| TE-77: the `release` app closes itself on an offline start and our activity cannot stop it | Written down and put first in the report; the build goes on. The small offline page (a service worker, which changes the website) is the founder's choice before the Close | U |
| CP A is not answered when B3 starts | Look A; the answer later is a change of tokens | U |
| A prompt for one of §5.4's five items is not green at the end of its day | §5.4's order: hidden on the phone, named in the report | U |
| A prompt for anything on §5.4's "never cut" list cannot be made green | Stop | **S** |
| A file outside §15.2's two tables must change; a file of the "not touched" list must change; any file under `server/` must change | Stop | **S** |
| B12 changes files under `server/` (AP-27) | Allowed in B12 alone, on its own branch after the merge, for D-1240 to D-1242 and nothing else; in every other batch the line above holds | U |
| Google turns the app down because of the sentence about the website | The sentence goes back to "Plans are managed on Offcut's website."; the mail and `/plans` stay | U |
| P491: one of the three plain pages needs a line after all | One early-return line after its hooks; the file is already in table A | U |
| A ninth or tenth engine line is needed | Stop and ask: the bound is 10, and the founder's word is needed for each beyond the 8 named | **S** |
| P511, P512: a changed engine line cannot be written so that its "equal answers" test passes | Stop, with the line | **S** |
| P514: an "equal answers" test, an older media suite, a request body or an engine answer on a computer differs from the base | Stop. Recommended: take the engine's lines out in one revert commit; one video then ships in 1.1 | **S** |
| P532: flag off ≠ today, or flag on on a computer ≠ today, or a picture, a request or an engine answer differs from the base beyond the measured noise | Stop | **S** |
| One video cannot be made through the long path without changing a closed file | Stop | **S** |
| A section's plan is refused by the server (its size, its length) | The sections are made shorter (down to 60 seconds); never a server change | U |
| A phone reports under 4 GB of memory | "One video" is not offered there (the gate refuses such a phone anyway) | U |
| TE-79b: the 5-minute run does not finish three times out of three | The limit is the longest length that does, down to 3 minutes | U |
| TE-79b: not even 3 minutes holds, or M8 is not green at the end of day 6 | One video is hidden in phone mode and ships in 1.1 (AP-20, D-1044) | U |
| M8's real-phone line only waits for the founder's phone sheet | It is "owed", not "not green": one video is not cut for it; the cut is judged on the emulated spec and TE-79b | U |
| TE-80: the phone cannot decode the person's own highest-quality clip as B-roll | Own clips are limited to 1080p on a phone, with words | U |
| The founder's own clip, long video or 5-minute recording is not there when its batch starts | The kit's own; the founder's is run when it comes | U |
| The founder's phone sheet for a batch is not done when the batch ends | The real-phone lines are "owed"; the next batch starts; owed lines are listed first in every report | U |
| The cable or `adb reverse` drops in the middle of a run | The run is made again; the gap is written down | U |
| Chrome updates itself during the week | Its version is written beside every reading | U |
| The phone gets hot and slows down in a run | Wait until its battery reads under 38 °C (`adb shell dumpsys battery`), run again, write both | U |
| The phone's storage is full | The test build's own data and the kit's files on it are deleted, nothing else; else owed | U |
| The founder has not made TE-79b's upload or TE-76's shares | Owed; the agent never uploads or posts | U |
| The repository is private at a push | The commit is made, no push; the next batch starts | U |
| CI is red | The known flakes: one re-run; else found and fixed first in the next batch | U |
| A usage-window pause in the middle of a day | The next session goes on from the last commit; the order does not change | U |
| V6.9's Close needs a fix on `main` while this branch is built | Merged into `app-build` at the next batch's start, the gate's base moved, the touched suites once | U |
| The founder says no to the package install at the pre-flight | Stop: nothing can be built in the new folder | **S** |
| A tool is missing; a new dependency, host or paid service beyond §3's list | Stop: nothing is installed without the founder's word | **S** |
| Money above $0.50; a provider at its cap or out of credit | Recorded answers, "real calls owed"; a provider never stops the build | U |
| No Play Console account, or Google has not verified it, by day 7 | The bundle is built and kept; the Close waits for the account | U |

---

## 19. Exit checklist

- [ ] M0 to M10 ticked, each line with its result in the changelog; every "owed" line listed.
- [ ] On the founder's phone, from the test app (the `debug` variant on the test build): Record → a short → Share; a long video → the wish → a kept short saved; a 5-minute recording → one video → saved (or one video hidden by AP-20, said plainly); a B-roll added from the button, its timing changed, in the exported file. The `release` app on the live site is walked at the Close.
- [ ] §9: every row reached by touch at 360 px, or named as hidden with its reason.
- [ ] No price and no pay path on any phone screen; no banned word on any phone screen; the landing page in a phone's ordinary Chrome equal to today's.
- [ ] `/plans` in a phone's browser sells, and lets a person cancel; inside the app it shows no price; a link to it does not open the app (AP-27; the last part at the Close, with the `release` app).
- [ ] Flag off = today; flag on, on a computer = today; a computer's requests and engine answers equal the base's (P514, and again after the fixes in P532).
- [ ] Nothing under `server/` changed; in the engine only D-1017's 8 lines and 2 test lines changed, each with its "equal answers" test green.
- [ ] The audit's findings fixed with tests, and the proofs run after the fixes.
- [ ] G-15's table written; TE-73 to TE-80 answered.
- [ ] The signed bundle exists (or is owed, with its reason); the key is outside the repo and the founder holds a copy.
- [ ] The store kit and the founder's sheet exist; CP B's page exists.
- [ ] `gate: ok`; CI green on the last push; real spend at or under $0.50.

## 20. Copy-back (P533)

| Where | What |
|---|---|
| `docs/buildplan.md` §0 and a new §8A.9b "App" | The release, its flag, what 1.1 holds |
| `docs/product.md` (where phones are excluded, about :267, :307, :369, :1243) | Android phones through the app, behind `phone`; the phone's rules (sign-in first, cloud captions and never the on-device model, DC-76, DC-84; no price, DC-77); HDR on phones (:277, :1257) |
| `docs/product.md`, the export | On a phone a finished short is not downloaded by itself: Save or Share (DC-78); kept shorts one at a time, no folder choice (DC-85) |
| `docs/technicalspec.md` (:246, :2750 the desktop rule; :41, :5534 HDR; :4659 no service worker) | Phone mode, the gate's line, the boot without a top-level `await`, the phone shell's files, phone video's route, the wrapper; a new section "The Android app"; the new live file `/.well-known/assetlinks.json` (DC-79); the §5 rows |
| `docs/product.md` §9.4 (a clip is at most 90 seconds) and the V6.8 text that leaves "placing on a time" out | On a phone: one video up to the measured limit, made on the long path; the B-roll button and its timings, by words |
| `docs/technicalspec.md`, the plan request and the caps | The plan asked in sections on a phone; `ONE_VIDEO_MAX`, `with_limit`, `pick_one_video`; above 90 seconds the caps per 75 seconds of speech and the B-roll count per 90 seconds of video; that the answers are equal up to 90 seconds; the 8 changed lines by name |
| `docs/app/experiments.md` | Final results |
| The privacy page's words | "phone" beside "computer", through the overlay only |

## 21. Hand-over

- **To the Close** (after V6.9's Close, which turns `shorts_control` on, D-986): CP B's answers worked in, with a gate run; merge with the flag off; add `phone` to `OFFCUT_FEATURES_ON` and re-run `deploy-web`; the `release` app installed on the founder's phone by USB and walked on the live site; the emailed link proven to open the app; the sign-in and the stored data checked on the live site (the test build was another site, §3); the Play Console sheet (§11.3) with the device exclusions and the reviewers' way in, as the founder chose it (D-1082); the bundle uploaded to internal testing; Google's signing key into the assetlinks file (one small change and merge); the closed test started; the tag at the founder's word.
- **To 1.1:** §13's list, the founder's three first (heavier effects, longer than 5 minutes, the AI placing B-roll); G-15's table as its baseline; TE-79b's readings as the ground for a longer limit; whatever TE-75 says about leaving the app; the sound's delay per phone (D-1011); our own words when Chrome is missing (D-1006).
- **To the release after 1.1:** 16:9 for the website and the phone together (AP-13). One video's doors (`with_limit`, sections) are where a computer's longer video would start, if the founder wants it there.
- **To V6.10 and later releases:** every new screen or control needs its place on the phone (a row in §9) and its appended phone rules; a new string must pass the banned-word scan; a new place that draws a price must join the price source test. The phone's files are a new closed set for releases that do not name them. The phone's copies of `TopBar`'s and `SidePanel`'s logic do not follow a later desktop change by themselves.
- **Beside this plan:** `appbuildplan.md`, `coding-promptsapp.md`, `experiments.md`, and the runner outside the repo.

---

## 22. Audit 1 (2026-12-25): what became of each finding

Five areas read against the code by independent agents, and one comparison of routes for one video. The reports: `sh2clips/reports/app-audit-1-a-phone-mode.md`, `-b-screens.md`, `-c-one-video.md`, `-d-broll.md`, `-e-media-wrapper-process.md`, `-f-one-video-routes.md`. 7 blockers (5 different ones), 43 major, 46 minor, 17 notes. The founder's four answers after it are AP-18 to AP-21. Where audit 2 changed an audit-1 fix, the row says so; the prompt numbers are draft 4's.

| Finding | What it said, in short | What became of it |
|---|---|---|
| A-01, B-02, E-14 (blockers) | Phone mode is known only after the first render | D-1027; §6.2, §6.3 rewritten; `start-app.ts` and `routes.tsx` get no line. Audit 2 took the wait out of the entry file (D-1050) |
| A-02, E-01 (blocker) | The installed app opens the live site, where the flag is off | D-1045: a `debug` variant on the test build; the live walk at the Close |
| A-03, B-06 | "Added lines only" rows that need a changed line; price places missing | D-1029 (guards inside the child, reading `pricesHidden()`, D-1051); §15.2's tables |
| A-04 | A phone file was loaded, and waited for, on every computer | §6.2, §6.3: a static, synchronous `decidePhone`; "a phone file" is a list of built names (D-1057) |
| A-05 | A failed phone file does not fall back | D-1028; the boundary, its mark and the reload (D-1050) |
| A-06, E-24, C-16 | Comparing the built files byte by byte cannot pass | D-1047; §15.1 rewritten; the base against itself first |
| A-07 | `platform` may not import `config` | D-1028, D-1049 |
| A-08, E-23 | The test hook: name, timing, missing from the list | §6.2; `ui/dev-hooks.ts` in §15.2; P459 |
| A-09, B-23 | §6.1's flag list against D-986 | D-986 holds (ten flags); §6.1 follows it (done) |
| A-10 | The checks' 2 seconds on a cold phone; the encoder ladder | TE-73 times each check; §15.2's "only if" row |
| A-11, B-07 | `display-mode` in the wrapper unknown; prices in the address-bar fallback | D-1051: `Pricing` is off only inside the app; TE-77 reads `display-mode` and the referrer inside the wrapper |
| A-12, B-13 | The overlay misses functions, spread copies and more words | D-1036; its mechanism is made in B1 (D-1053) |
| A-13, E-10 | The first awake helper wrapped a job, which is not "added lines only" | D-1038; §6.7. Audit 2: the existing `holdAwake` is reused (D-1054) |
| A-14 | The short-file hand-over lives in effects the early return skips | P471: the intake does it |
| A-15 | `dist-phone` not ignored; vague rows | D-1049; §15.2 has the exact paths (done, audit 2's tables) |
| A-16, E-09, E-15 | How a worker learns "phone"; the AAC constant's real place | D-1037; §6.8; §15.2. The AAC constant is not changed in version 1 (D-1011) |
| A-17 | Foldables and small tablets match | §6.2: said; the layout stays usable |
| A-18 | Phone code is present in every build; `check-hosts` reads it | §6.3: said; no web address in phone code |
| A-19 | The preview has no proxy | D-1049: the kit's proxy port |
| A-20 | A V6.9 Close fix would show as changed closed files | D-1049: the gate's base moves |
| B-01 (blocker) | A price on the sign-in return page | D-1029; the walk test; P492 |
| B-03, E-03 | Reused components export with no hand-over | D-1030; §6.6 |
| B-04, E-02 | One export is kept; "Save all" cannot exist | D-1030: one at a time; no "Save all" |
| B-05, B-14 | The 215 MB model reachable on a phone; "unknown" session at a cold start | D-1031; P471, P472 |
| B-08 | Disabled reasons only on hover | D-1032 |
| B-09 | The word sheet cannot reach the editing logic | D-1033, as audit 2 rewrote it: the sheet drives the editor's own field (D-1055) |
| B-10, B-22 | Questions that do not exist; history; native dialogs | D-1034; P469, P475, P478, P487 |
| B-11 | Fifteen things with no row or phone file | §9.8 has the rows, each with its prompt (done) |
| B-12 | Pull-down reload loses work | D-1035 |
| B-15, E-25 | The return page's words; the mail link in another browser | P472; the mail link proven at the Close (D-1045) |
| B-16 | `PhoneChrome` has no clean place in `App.tsx` | D-1052: the phone's root component draws `PhoneChrome`; the pages' own Back links are hidden by CSS (P491) |
| B-17 | Typed times need ":" but ask for the number keyboard | D-1049; four added lines (§15.2; P504, P506) |
| B-18 | No per-track play button; `SoundRows.tsx` not listed | P486; no play button is added |
| B-19, D-11 | `editor.module.css` missing; CSS counts toward 700 lines | §15.2 |
| B-20 | "Main action in the bottom bar" against buttons inside reused cards | §8: the reused card's own button stays; no second bar (done) |
| B-21 | About 400 lines of private logic are copied, not reused | Accepted; said in D-989 and in §17's row on copied logic |
| B-24 | Price-free words about paying | To CP B |
| B-25 | The preview must be the same canvas element; `scrollIntoView` in a sheet | P474, P506 |
| C-01 (blocker) | The engine refuses over 90 s at five doors | AP-18; D-1017, changed line 1: the read door |
| C-02 (blocker) | The plan is re-checked with per-clip caps at every draw | AP-18; D-1017, changed lines 2 to 6: the caps by length |
| C-03 | A plan cannot be half the AI's and half the rules' | D-1018 |
| C-04, D-02 | The B-roll count is fixed in `offcut-scene` | D-1017, changed lines 7 and 8; D-1019: by length |
| C-05 | V6.9's pick cannot be used; a reload runs the Director | D-1015, D-1041; pinned by D-1061 |
| C-06 | After a reload a list with one short | D-1041; P518 |
| C-07 | TE-79 cannot run before the build | TE-79a in B1, TE-79b in B10 |
| C-08 | Memory undercounted | D-1042; §1A corrected (done) |
| C-09 | The converter keeps every frame in memory | No conversion by our own code is built (D-1039) |
| C-10 | `joinPlans` under-specified | §6.8b, exactly (D-1060); P519 |
| C-11, E-13, D-05 | The prompts are too few and some too large | §5 rewritten again by audit 2: 77 prompts in 11 batches (D-1069) |
| C-12 | Three call sites for the AI plan | D-1018: one branch in `planForLook` (`request-plan-tries.ts`) |
| C-13 | The pace of four requests | D-1018 |
| C-14 | The section count is unknown at the choice | D-1020: "about" |
| C-15 | Wrong symbols; hand-written types; files near 700 lines | §6.8b; no `PlanConfig` field; `protocol.ts` and `media.worker.ts` get no added line beyond §15.2 |
| C-17 | Storage room | D-1042 |
| C-18 | `ONE_VIDEO_MAX` to the page | D-1016: a page constant and a test that it is never above the engine's |
| C-19 | Music at five minutes | D-1043 |
| C-20, C-21, C-22 | The reader holds; framing thinned; a silent opening is cut | Notes; the face model's time is read in TE-79b |
| Route report | Three routes compared; the read-door check is no guard a person meets; the caps' factor is 1 on computers; the MP4 index may overflow | The founder chose the continuous video (AP-18); D-1017. Audit 2: the MP4 index holds at five minutes, so that file is not changed |
| D-01 (blocker) | `retimeBroll` through `roomFor` cannot work | D-1023; §6.8a |
| D-03 | The picker is mounted twice already | D-1021; P498 |
| D-04 | HDR B-roll needed a converter the asset worker does not have; the worker cannot learn the switch | D-1040, D-1037, D-1058 |
| D-06, D-07, D-08, D-09 | Reasons, the shown length, the contracts, a button dead in every gap | D-1022, D-1023; §6.8a |
| D-10 | TE-80's fallbacks do nothing | TE-80 rewritten; D-1040 |
| D-12 | The picker is a modal dialog; toasts are drawn under it | P498: refusals inside the sheet; D-1034 |
| D-13, D-14, D-15, D-16 | Stock on a phone; own clips' limits; words and cuts; `spokenAt` not to be copied | Notes; TE-80 names the real searches |
| E-04 | The converter cannot turn HDR into normal colour | D-1039 |
| E-05, E-11, E-18 | The project generator does not fit; pinning Chrome; signing | D-1045; pinned by D-1064 |
| E-06 | The wrapper may crash offline | D-1045; the offline launch on the `release` app against the live site (D-1064) |
| E-07 | "The founder: nothing" is wrong | D-1046; §5.1's last column |
| E-08 | Driving the phone by script is unproven | D-1046; M0 |
| E-12 | The older suites cannot run on `dist-phone` | §15.1; P514 and P532 name them |
| E-16 | Chrome freezes a hidden page after 1 minute | D-1049; TE-75 |
| E-17 | Samsung's own chips may have no WebGPU | AP-21; D-1048: the founder's phone has ARM graphics and WebGPU works there. Other Samsung phones: D-1065 |
| E-19 | The assetlinks branch | P467 |
| E-20 | Order: CP A before the tokens; the picker styled before its new mount; TE-79 after the Rust | §5.2: the tokens in P464; P496 trimmed; TE-79a and TE-79b |
| E-21 | `capture`; Chrome's own camera question | D-1049; TE-75 |
| E-22 | Play needs an account-deletion address, the forms, verification first | §5.1 (the account on day 1); P529; §18.3 |
| E-26 | Missing stops | §18.4 |
| E-27, E-28, E-29 | 4K is taken; two audio tracks are refused; "free" storage is quota | Notes; words for two audio tracks in P490; D-1042 reads the quota |
| E-30 | Six days fit the agent, not the phone time | AP-20: seven days; one video first to move |

---

## 23. Audit 2 (2026-12-25): what became of each finding

Four areas read against the code, the web and draft 3 itself by independent agents. The reports: `sh2clips/reports/app-audit-2-a-engine-one-video.md`, `-b-web-exact-lines.md`, `-c-consistency.md`, `-d-wrapper-phone-facts.md`; merged in `app-audit-2.md`. 96 findings: 2 blockers (one of them conditional on the phone's model, and now answered), 36 major, 42 minor, 16 notes. And 96 stale sentences, all gone from this draft: 60 as the report worded them, 19 the same with the new prompt numbers, 17 with the wording of a decision of §2.7 (S-06, S-13, S-23, S-24, S-26, S-29, S-32, S-42, S-54, S-55, S-58, S-59, S-60, S-70, S-72, S-76, S-78). The eight wrong prompt references are re-pointed with all the others, by meaning (D-1069).

| Finding | What it said, in short | What became of it |
|---|---|---|
| 2A-01 | The join loses the end card; `Versus`' two values and the accent | D-1060; §6.8b points 2 and 3 |
| 2A-02 | The cap rule cannot read a length; `screen.duration` holds the end card | D-1017: the last word's end, and `screen.until`; no fallback to the readers |
| 2A-03 | "Try again" after a failure runs the Director's metered request | D-1041: one branch inside `direct()`; `continue-source.ts` gets no line |
| 2A-04 | "One row longer than 90 s" fails for a 93-second recording | D-1041: `isOneVideo` reads the kept choice first |
| 2A-05 | `planForLook` is in `request-plan-tries.ts`; two mechanisms described | D-1018: the branch only, after `:160`; nothing stored first |
| 2A-06 | A first section that keeps failing spends stylings at every open | D-1018, D-1020: section 1 alone; stop early; §12.3b says the plan is asked again |
| 2A-07 | A 6 GB phone reports 4: the guard would hide one video there | D-1042: not offered under 4 only; phones that report 4 go to CP B |
| 2A-08 | No sentence end near the mark | D-1018, §6.8b: the longest pause, then a word boundary |
| 2A-09 | "Faster: 720p" is Creator's button; Free is 720p already | D-1026, D-1063 |
| 2A-10 | The B-roll refusal names "12" | §12.3a: no number on the phone |
| 2A-11 | The framing budget stops growing at 120 seconds | TE-79b reads whether the path is whole (§16) |
| 2A-12 | The choice is made before the source has an id | D-1041: pending, then bound; other keys swept |
| 2A-13 | The new worker method needs lines in `render.worker.ts` and a typed place | §15.2 table A; `protocol-one-video.ts` |
| 2A-14 | The refusal's text and its frozen test | D-1017: the text stays; one test line; the drift test |
| 2A-15 | No recorded answers for a 4-minute recording | P520: cut from recorded plans, no new recording |
| 2A-16 | Five kinds have a cap of 1 | D-1017, §6.8b point 5 |
| 2A-17 | The MP4 index holds at five minutes | D-1017: no change to `mux.rs`; TE-79b plays and uploads the file |
| 2A-18 | Of the other limits only `MAX_PUNCH` needs scaling | D-1017, lines 3, 5, 6 |
| 2A-19 | The server is rebuilt from the changed crates | D-1017, §15.1: dead code there, said plainly |
| 2A-20 | Stale sentences in §1A, §12.3b, §15.2 | Rewritten |
| 2A-21 | The seams' cuts can simply be dropped | §6.8b point 4 |
| 2A-22 | TE-79b's method; the two days | §16 (`dumpsys meminfo`, all processes); B9 and B10 are two batches |
| 2B-01 (blocker) | A top-level `await` on the boot never ends on a phone | D-1050; §6.3: `start()`, `.finally(start)`; a source test |
| 2B-02 | `denyPhone()` comes too late; no error boundary exists | D-1050, D-1028: `startApp` inside `start()`; the boundary marks and reloads |
| 2B-03 | The word's menu cannot be reached by touch; the field discards on blur | D-1055, D-1033: `PhoneWordSheet` drives the field |
| 2B-04 | Nine old files missing or misnamed in §15.2 | §15.2: the report's two tables |
| 2B-05 | The new awake helper clashes, has no `finally`, is not needed | D-1054, D-1038; §6.7 |
| 2B-06 | The batch is not covered by `deliver()` | D-1056, D-1030; §6.6 |
| 2B-07 | "No phone file is fetched" proves nothing as defined | D-1057; §6.3: built names |
| 2B-08 | Ten places copy words at import | D-1053, D-1036; §6.9; a unit test |
| 2B-09 | The exact guards; the sign-in price is a `<p>` in `EmailEntry` | D-1029; §15.2 table A; the walk test in §14.1 |
| 2B-10 | Withdrawing phone mode brings the prices back | D-1051: `pricesHidden()`, never withdrawn |
| 2B-11 | The boundary and `PhoneChrome` need one pattern | D-1052: the phone's root component |
| 2B-12 | The test hook's seed is overwritten; a use case may not import it | §6.2; §15.2's `dev-hooks.ts` row |
| 2B-13 | Workers: the exact lines; where the HDR route's constant lives; an emulated worker | D-1058, D-1037; §6.8; P457 reads the worker's hints |
| 2B-14 | The tooltip by tap must be for disabled controls only | D-1032 |
| 2B-15 | `data-device` must be on `<html>` | D-990, D-1035 |
| 2B-16 | The two guards of the speech path, exactly | D-1031 |
| 2B-17 | `BrollAt` has a `kind`; hidden and cut words; an empty undo step | §6.8a; D-1023 |
| 2B-18 | The picker's phone parts must be lazy | D-1021, D-1057 |
| 2B-19 | Rules for every line that reads phone mode | §6.2's three rules |
| 2B-20 | `export-loop.ts` feeds the engine's version | D-1011: the file is not changed; §1.5 and §15.1 say the version changes with the wasm |
| 2B-21 | A computer that pretends to be a phone gets phone mode | D-987; proof 2's wording |
| 2B-22 | `router.navigate` before the first render | §6.3; tried in P459 |
| 2B-23 | The three native dialogs tell React | D-1034 |
| 2C-01 | The key and the assetlinks file had three timelines | D-1064, D-1004: the upload key on day 1; two merges |
| 2C-02 | AP-13 was not said plainly | D-1068, D-1051; §1.2, §1.5, §15.6 |
| 2C-03 | What the founder holds on day 7 | D-1068; §1.5, §5.1, §19 |
| 2C-04 | The fixes came after the proofs; CP B had no slot | D-1069: P531 before P532; CP B's answers open the Close |
| 2C-05 | The engine was proven a day late; which frozen tests change | D-1059: P514 and M7; two test lines named; D-1044 and §18.4 agree |
| 2C-06 | Phone words were used before the overlay existed | D-1053: the mechanism in P459 |
| 2C-07 | The phone's awake helper collided with `holdAwake` | D-1054 |
| 2C-08 | `App.tsx` is 7 lines; the boundary's place; the plain pages' rows | D-1052; §15.2 |
| 2C-09 | The founder's hands, and where they block | D-1068; §5.1; §18.4's rows |
| 2C-10 | Batch sizes; nine two-sitting prompts | D-1069: 11 batches, 77 prompts |
| 2C-11 | Work that no prompt owned | P458 (the policies), P460 (the wait), P471 (the sample), P474 (the watermark), P478 (awake), P504 and P506 (the keyboards), P507 (the folder); the AAC correction is 1.1 |
| 2C-12 | Files missing from §4 | §4 rewritten |
| 2C-13 | Stops with no row; "hidden" for a never-cut item | §18.4 rewritten; §5.4's last sentence |
| 2C-14 | Words the screens need | §12.3c; "download" stays allowed |
| 2C-15 | Sections at 85 s, caps per 90 | Answered by a thinning in draft 4; audit 3 replaced it (D-1073) |
| 2C-16 | The "phone file" pattern | D-1057 |
| 2C-17 | `main.tsx`'s lines against `startApp` | D-1050 |
| 2C-18 | Order: used before it exists | D-1069: the hook in P459, the button mounted in P498, HEVC in B3, the test account on Creator, CP A's drawings throwaway, M0's last line after P457, §5.1's note on long videos before B8 |
| 2C-19 | The list of real calls was short | §16 |
| 2C-20 | Tests without a prompt | §14.1: each path with its prompt |
| 2C-21 | Copy-back and hand-over against the scope | §20, §21 |
| 2C-22 | The asset worker cannot learn the HDR route | D-1058; §6.8 |
| 2C-23 | The test hook's contract | §6.2 |
| 2C-24 | AP-1, AP-5 and "ask before installing" hold | Note; the pre-flight question names what the yes means (§18.3) |
| 2C-25 | The founder was told "about 10" lines, the plan allowed 15 | D-1017: 8 named, a bound of 10 |
| 2D-01 (blocker until the model was known) | Samsung's Xclipse chips have no WebGPU in Chrome | Answered for the test phone: ARM graphics, WebGPU works (D-1048). For other phones: D-1065, §1.5, §11.3 step 4, §11.4, §17 |
| 2D-02 | The build versions | D-1064: Gradle 8.13, plugin 8.13.0, the copied wrapper |
| 2D-03 | The build would start on Java 24 | D-1064: `JAVA_HOME`, `local.properties`, `adb` by its path |
| 2D-04 | Variants, keys and days said four ways | D-1064, D-1045; §6.10, §6.11, §11.1, §11.2 |
| 2D-05 | The three launches cannot be proven on the test app | D-1064: offline on `release`; the 404 case dropped |
| 2D-06 | What a phone without Chrome shows | D-1006; §12.6; CP A's fourth question |
| 2D-07 | Reviewers cannot get past the sign-in | D-1067; §11.3 step 8; §18.3 |
| 2D-08 | What a script can do on the phone | D-1066; TE-75 detached |
| 2D-09 | A 6 GB phone reports 4 | D-1042 |
| 2D-10 | The Galaxy S25 family films HDR by default | §10, §17, CP A |
| 2D-11 | A fetched file is not a picked file | D-1066; P510, P521, P527 |
| 2D-12 | What Play's forms ask | D-1067; §11.3 steps 1, 6, 7 |
| 2D-13 | A lost recording is still in the gallery | D-993; §6.5; §12.1 |
| 2D-14 | "Choose a video" opens the photo picker | §6.5; TE-75 |
| 2D-15 | Portrait is ignored on folds and tablets at API 36 | D-1003; §6.10 |
| 2D-16 | How the founder types a password into a build | D-1064; §11.1 |
| 2D-17 | Auto Blocker; memory over all processes; two missing stops | §18.3, §16, §18.4 |
| 2D-18 | The AAC delay differs between phones | D-1011: measured, corrected in 1.1 |
| 2D-19 | The decoder's limits are the phone's | TE-80 writes the count that worked |
| 2D-20 | Leftovers of the generator in the text | §4, §6.10, §11.5 rewritten |
| 2D-21 | §11.5's facts out of date | §11.5 corrected (A, B, E, F, H, I, J) |
| 2D-22 | `capture="user"` | §6.5: no value |
| 2D-23 | `localhost` is a different site | §3; §17; the Close's live checks (§21) |
| 2D-24 | Paying: the plan's reading is right | Note; §11.3 |
| 2D-25 | Android's developer verification does not touch this week | Note |
| 2D-26 | 60 MB is over Chrome's share limit; screenshots | TE-76 tries 45 MB; §11.3 step 5 |

What this round left open was read by audit 3 (§24).

---

## 24. Audit 3 (2026-12-25): what became of each finding

The last round: draft 4 read by three independent agents, against the code, the web and the plan itself. The reports: `sh2clips/reports/app-audit-3-a-web.md`, `-b-engine-one-video.md`, `-c-whole-plan.md`; merged in `app-audit-3.md`. 59 findings: no blocker, 23 major, 26 minor, 10 notes. All are worked in.

| Finding | What it said, in short | What became of it |
|---|---|---|
| 3A-01 | The cloud guards name a code that does not exist, in a shape nobody recognises | D-1031, D-1078 |
| 3A-02 | The long path's lock is taken and never let go after a pause, a failure or Cancel | §6.7: `keepAwake(signal)`, only in three states |
| 3A-03 | Later batches and "Try again" hold no lock | §6.7: held by the phone's pages |
| 3A-04 | `PhoneBoundary` is in every computer's start, against the proofs' list | §6.3: named, and out of the pattern |
| 3A-05 | A re-timed B-roll cannot be saved from the listed lines | §15.2's row; §6.8a |
| 3A-06 | "Busy" was not defined; a recording could wipe a running job | §6.5: `canTake()` |
| 3A-07 | Filming a short clip hides the finished list | D-992: restored once |
| 3A-08 | "One video" could delete earlier shorts without a word | §8.5a: the choice stands at the gate |
| 3A-09 | "Hide" loses its Undo | D-1033 |
| 3A-10 | Two type names do not compile | §6.3 |
| 3A-11 | The privacy page's sections move | §6.9: found by heading |
| 3A-12 | Two sets of pictures overwrite each other | §15.1, P457 |
| 3A-13 | Three details of table A | §15.2; D-1071 |
| 3A-14 | A computer fetches the same code in more files | §15.1 says so; P528 counts |
| 3A-15 | The last free export's question points to the paid plan | §12.3c ★ |
| 3A-16 | The wish card in one video, without an old file's line | D-1070 |
| 3B-01 | One tap in the wish card stops one video for good | D-1070 |
| 3B-02 | The sections' rule could not be met, and could pass 90 seconds | D-1072 |
| 3B-03 | Some requests refused; the wrong words' voice values sent | D-1072 |
| 3B-04 | The thinning removed what the engine keeps | D-1073 |
| 3B-05 | No signal, no code, no answer for a refused pick | D-1071 |
| 3B-06 | A failed one video shows nothing | D-1074 |
| 3B-07 | A file that cannot load fails the video | §6.8b: the rules' plan |
| 3B-08 | `most_in_all(0)` | §6.8b: saturating; its test |
| 3B-09 | A missing section could not be shown | D-1018 |
| 3B-10 | Fields of the answer the join did not name | §6.8b, point 8 |
| 3B-11 | The silent start and end were cut for good | D-1017: one part, the whole length; they are cuts a person can take back |
| 3B-12 | "Times 3.4" overstates the memory | D-1079 |
| 3B-13 | A reload while the file is read asks for it again | D-1041 says so; P517 tests it |
| 3B-14 | The proofs need named clips and answers recorded first | P511, P512, P514 |
| 3B-15 | Framing can fall back without a sign | TE-79b reads it |
| 3B-16 | Two rows one import short | §15.2 |
| 3B-17 | The AI's B-roll must stay off for sections | §6.8b, point 8 |
| 3C-01 | Nothing is installed in the new folder | D-1076; Setup; the yes at the pre-flight |
| 3C-02 | Recorded answers do not reach a phone without a script | D-1076: the proxy replays |
| 3C-03 | Wrong arithmetic could remove one video unattended | D-1079; §18.4 |
| 3C-04 | M4 asked for screens built later | §5.3; P493 to P495 |
| 3C-05 | Two questions had no way in | D-1077 |
| 3C-06 | The row under the video does not fit | D-1080 |
| 3C-07 | The Android build downloads more than was named | D-1064, §3, §18.3 |
| 3C-08 | Two needless stops | §18.4: owed |
| 3C-09 | A review mailbox does not meet Google's rule | D-1082; §1.5; §18.3 |
| 3C-10 | No pull request, so no CI | P464, P467, §14.3, §18.4 |
| 3C-11 | The gate's key search found no file | §15.7 |
| 3C-12 | The older suites were not named | §14.3 |
| 3C-13 | Judged before the noise is known | P514, §15.1 |
| 3C-14 | Sharing is tried before it is written | P463: a throwaway page |
| 3C-15 | Day 1's hours | §1.5, §5.1, P462 |
| 3C-16 | P527 beside P528 | Alone |
| 3C-17 | An upload of the founder's video | By their own hands |
| 3C-18 | One link statement for two sites | §4, §6.10 |
| 3C-19 | The password in a Gradle process | §11.1: `--no-daemon` |
| 3C-20 | Three things only a technical section said | §1.5 |
| 3C-21, 3C-22 | Situations without a row; a first row too wide | §18.4 |
| 3C-23 | The portrait opt-out may do nothing | Note |
| 3C-24 | What the libraries merge into the manifest | §6.10 |
| 3C-25 | The USB app must go before the Play one | §11.3 step 3 |
| 3C-26 | The test phone's screen may not show HDR | CP A's page says so (§18.2) |

One choice in a report was the founder's in the auditor's eyes and was decided here, because it only makes the chosen words true: the silent start and end (3B-11), "The whole recording, edited as one".
