# Offcut "App": changelog (App CL)

One entry a prompt, in the same commit as the change. The plan: `appimplementation.md`; the prompts: `coding-promptsapp.md`.

## Entry 1 - 2026-12-25 - Setup: the documents, the gate, the kit. Milestone M0

**The release opened** on `app-build`, from `29a8993` (V6.9's merge on `main`). In: Offcut on an Android phone, as today's website inside a small Android package, with screens drawn for a phone; everything behind the build flag `phone`, off. Out, for 1.1: HDR, a longer video than 5 minutes, heavier effects; 16:9 after that. Declared changes DC-73 to DC-85 (plan §2.5) are named here and recorded by the prompt that makes each.

**What changed.** The four documents; `scripts/app-gate.sh` from `v69-gate.sh`, with its TS §5 row; the `.gitignore` lines for `web/dist-phone/`, the Android project and signing files. Nothing under `web/src/`, `crates/` or `server/`: a computer sees nothing new.

**Differences from the plan.**
- **The package is `com.offcut.app`,** by the founder's answer at the pre-flight (the plan had `com.offcut.android`). Changed in every document before anything is built with it.
- **The kit's phone script speaks to one tab, not through Playwright.** Playwright's attachment takes hold of every tab the founder has open and switches on focus emulation (D-1066 warns of it). `harness/phone.mjs` opens the DevTools socket of our own tab only. Decided unattended (reversible).
- **The gate closes all of `web/`,** not only `web/src/` and `web/tests-e2e/`, because §15.2 names `index.html`, `vercel.json` and `eslint.config.js` as not touched; and it lets no new file into `server/`, and only §4's three into `crates/`.
- The local API runs from a copy of its program in the kit, so that a build in V6.9's folder is never blocked by it.

**Milestone M0.**
- `gate: ok` on the unchanged tree. Each list proven once by scratch changes, then undone: a removed line in an added-lines-only file, a closed file, a frozen file, a new file under `crates/` and under `server/`, a `zz-` file, a key's pattern, a key's value (a made-up one), a missing key file, a signing file, the runner's text, a file outside TS §5.
- `pnpm install --frozen-lockfile` clean in both folders, no lock file changed; the wasm build and the type check answer in both.
- The kit's proxy answers a recorded `/transcribe` and `/plan` to a plain `curl`.
- (phone) Samsung Galaxy M13 5G (SM-M136B), Android 14, Chrome 158.0.8127.125; ARM Valhall graphics, WebGPU in a page of ours, isolated; memory 5,764,192 kB in all, and the page is told 4 GB; storage quota 10.7 GB. A script reads a page in the phone's Chrome.
- (phone) "The test address opens on the phone": after P457.

**Real calls:** none. The ledger at the start: $3.529907 for the month; the kit's server stops at $0.50 above it.

## Entry 2 - 2026-12-25 - P457: The flag, the test build, the Playwright projects

**What changed.** `phone` in `features.ts`, off by default, with D-986's rule: a build that turns it on without one of its ten bases stops and names the first one missing. `build:e2e:phone` (the control build's flags and `phone`, into `web/dist-phone/`) and `e2e:media:phone`. In `playwright.config.ts`: `media-phone` (Playwright's own Android phone, touch, 360 x 740, port 4183) and the two picture projects `screens-phone` and `screens-control`. A computer sees nothing new.

**`ALLOW`:** the one literal of `features.test.ts` that lists every flag (D-986).

**Readings.**
- The built page's flags: `dist-phone` has `phone` on with all the others; `dist-control` and the plain build have it off.
- Playwright's emulated phone says `mobile: true` and "Android" in the page, in a worker and in a worker's worker: D-1037 holds as written, and nothing needs to be forced in the tests.
- (phone) `http://localhost:4184/app` opens in the phone's Chrome and shows today's page, "Offcut does not work on phones and tablets yet.": **M0's last line.**

**As read (P457).** The phone's cable dropped once in the middle; `harness/phone.mjs` lays both links again before every use. The picture run on `dist-control` needs the public asset address in its environment; the kit's `screens.sh` sets it. Its list of states is in Entry 3.

**Tests.** `features.test.ts` 14 passed (one new, 13 as before). The type check of the specs and the linter: clean. `gate: ok`. **Real calls:** none.

## Entry 3 - 2026-12-25 - P458: Phone mode (DECLARED CHANGE DC-73 begins)

**What changed.** In a build with `phone` on, `main.tsx` asks `decidePhone()` before anything is drawn: the browser says "mobile" and "Android", and this visit carries no "denied" mark. Then the phone's boot is fetched and the app starts after it; if the boot does not load, `denyPhone()` runs and the app starts as today. The page also knows whether it is inside the Android package (display mode, referrer, or seen inside it earlier in the visit) and that no price is to be shown. The gate's first check lets such a phone pass, and no other check changes. New: `platform/phone.ts`, `state/phone-store.ts`, `usecases/start-phone.ts`, `ui/phone/boot.ts` (empty until P459), `web/eslint.phone.js`.

**A computer** runs `decidePhone()`, which answers "no phone" without a request, and starts at once, as today; with the flag off not even that.

**`ALLOW`:** `capability.ts`, the one line `notMobile` (D-988, D-1028).

**Differences from the plan.** The gate's tests for a phone are in a file of their own, `capability-phone.test.ts`, because `capability.test.ts` is frozen. The seed of the test hook is read from P459 on, with the hook itself. `eslint.phone.js` holds no edge yet: the layers already allow what these files import.

**On the built page** (`dist-phone`, `harness/emulated-boot.mjs`): a computer on `/app` and `/` asks for no phone file and looks as today; an emulated phone asks for `boot` once, passes the gate and reaches the editor's first picture; with the boot's file refused, the phone ends on today's "does not work on phones" page with no price and no error.

**Tests.** 111 in 6 files, all passed (43 new: `main.test.ts` 7, `start-phone.test.ts` 8, `phone.test.ts` 15, `capability-phone.test.ts` 13; `capability.test.ts` unchanged and green). A source test holds that neither `main.tsx` nor the boot has a top-level `await`. The type check and the linter: clean. `gate: ok`. **Real calls:** none.

## Entry 4 - 2026-12-25 - P459: The boot

**What changed.** On a phone the boot lays the phone's words over the copy and stores the phone's root, which `App()` returns instead of the router alone. `PhoneRoot` writes `data-device="phone"` on `<html>` and the phone's viewport while the address is not `/`, and takes both away there; inside the app `/`, and an address nobody knows, lead to `/app`, and the landing page is never drawn. `PhoneBoundary` catches a phone screen that does not load: it marks the visit and loads the page once more, and the visit is then no phone's (DC-73). `phone-overlay.ts` holds the mechanism (strings, functions, the three spread copies, the legal sections by heading) and its first three entries: the sent-link sentence, and the two "not supported" reasons of §12.6. The test builds' hook keeps what a test seeded (`phoneSeed`), and `handFile` takes a file a script fetched.

**A computer** fetches none of it (read on the built page, `/app` and `/`); its page is today's.

**Differences from the plan.** `PhoneBoundary` imports the mark's name and `mark()` from `start-phone.ts` besides React, so that the name is written once; that file is in every entry already. `handFile` takes the file, not its address: no file outside `net/` may fetch. The root is dressed in an insertion effect, before any screen below measures itself.

**§6.3's list of built names:** one file so far, `boot`; the pattern stands (As read, P459).

**Pictures of the base** (`screens-control`, from P457; the list promised in Entry 2): all of the editor's, sign-in, account and landing states draw on `dist-control`. The state it cannot draw: the plan's group ("V6.2, the plan: the visuals list…"), which the control build's late plan shows another way.

**(phone)** The page gets past the gate's first check, and is refused at the ninth: "Your browser cannot encode H.264 video here." The phone's encoder takes no upright 1080p. P460 has the readings.

**Tests.** 28 in the 4 files of the boot, the words, the start and the hook's seed, all passed (`phone-overlay.test.ts`, `phone-root.test.ts`, `start-phone.test.ts`, `main.test.ts`); the boundary's: the mark, one reload, and no reload where no mark can be kept. The type check and the linter: clean. `gate: ok`. **Real calls:** none.

## Entry 5 - 2026-12-26 - P460, first part: the engine runs on the phone, and a phone that takes no upright Full HD exports at 720p

**What was found.** Everything Offcut needs is there on the founder's phone but one thing: its H.264 encoder refuses 1080 x 1920 at every setting (1920 x 1080 and 720 x 1280 it takes). The website's gate asks exactly that and refused the phone. This is a stop of §18.4; **the founder chose 720p on such a phone** (2026-12-25), over recording sideways and over stopping. The readings are in `experiments.md`.

**What changed (D-1084).** On a phone only, where the gate's encoder check says no, it is asked once more at 720 x 1280 (`platform/phone-encode.ts`); a yes lets the phone in and every export of it takes the profile of "Faster: 720p", also for Creator and for several shorts. A phone that takes Full HD keeps it.

**A computer** is asked nothing more, and exports as before; `capability.test.ts` and `start-export.test.ts` are unchanged and green.

**`ALLOW`:** two lines beyond the first table B, both now in it: `capability.ts` `h264Encode`, `start-export.ts` `faster` (D-1084). `start-export.ts` has 698 lines, and 700 with P477's two: full.

**Not needed:** the longer wait of `capability.ts:26`. The slowest check took 41 ms on a cold start.

**For P478 and P479:** the export screen says "720p", and "Faster: 720p" is not offered on such a phone: `upright720Only()` in `platform/phone.ts`.

**Owed to P460b:** the 90-second clip, the preview's pictures a second, TE-79a's memory readings. The founder needed the phone; the runs wait for it.

**Tests.** 217 in the 6 files of the gate, the phone and the export, all passed (6 new, `phone-encode.test.ts`). The type check and the linter: clean. `gate: ok`. **Real calls:** the captions and the plan of one 30-second clip, $0.0038.

## Entry 6 - 2026-12-26 - P464, first part: the phone's sizes, and the CP A page

**Out of order, on purpose.** The founder needed the phone, so the part of P464 that needs none was made before P460b to P463; the runs for those wait for the phone.

**What changed.** `ui/styles/phone-tokens.css`: §7's numbers, each once, under `[data-device="phone"]`, loaded by the boot. No screen uses them yet. Movement stops under "reduce motion".

**A computer** asks for no phone file: read on the built page (`/app` and `/`), where the boot is now two files, `boot-<8 letters>.js` and `.css`; §6.3's pattern already covers both.

**CP A's page** (outside the repo, `app-review/cpa/`): six screens in look A and look B at 360 x 800, at the real sizes, looked at before the founder sees them; nothing in them is cut or runs off the side, and the page does not scroll sideways at 360 px. Three icons, four questions. The phone's numbers go in when they are measured.

**The kit, for later prompts.** On the phone the page is now `http://localhost:4173`, led over the cable to the proxy on 4184: the asset host lets in 4173 and not 4184, which is why the first export had no music.

**Tests.** 130 in the 9 files of the boot, the gate and the words, all passed. The type check, the linter, `cargo deny check`: clean. `gate: ok`. **Real calls:** none.

## Entry 7 - 2026-12-26 - P460b: the crash on a 32-bit phone, and the 90-second clip

**Found.** The founder's phone runs a 32-bit Android. One page of its Chrome has 4 GB of addresses, whatever memory the phone has, and the website used 3.6 GB of them for a 30-second clip: "Start over" crashed the page every time, and two exports failed in the sound step. **(S)**, asked at once; the founder's answer: "Yes, both, phones only".

**What changed (D-1085).** `wasm/phone-engine.ts`, new. (1) On a 32-bit phone every engine is given a maximum of memory while it is loaded: 384 MB for the sound worker, 64 MB for the others and for the face detector's runtime. Without one, Chrome sets 1 GB of addresses aside per worker. (2) On every Android phone the face detector runs on the runtime's processor-only build, 14 MB in place of 27, already in the installed package: no new dependency. Its answers are the same, byte for byte, on 24 pictures with a face.

**A computer** makes the same calls and asks for the same files, read on the built page: `offcut_core`, `offcut_render` and the `asyncify` runtime, under their old names. With the flag off nothing of this is in use.

**`ALLOW`:** three lines beyond the first table B, all now in it: `load-core.ts`, `load-render.ts` (their one `compileStreaming` line) and `vision-runtime.ts` (`base`). `vite.config.ts` gains lines only.

**Two first forms of this were not enough.** With 256 MB for every engine a forced clean-up still crashed the page in 2 tries of 5. With 384 MB for the sound and 128 MB for the rest, a second 90-second clip crashed the page or failed in the sound step: Chrome's process keeps about 490 MB after a clip, and the sound worker no longer found its 384 MB in one piece. The other engines use 39 MB at most, so 64 MB each gives the room back.

**Proved on the phone with this build:** three 90-second clips one after another in one page, and three more with the page loaded again between them, each exported at once: 6 of 6 done, at most 3,212 MB of the 4,096. A forced clean-up in every worker: 6 of 6 clean. **Not proved:** longer sessions than three clips, and any other phone.

**Measured** (`experiments.md` TE-73, TE-79a): the 90-second clip is ready after 17 s and exported in 130 to 139 s, or 189 to 196 s when the export is begun at once; the preview is smooth. On a 32-bit phone the mix needs 3 to 4 MB a second in one piece: 5 minutes are out of reach as it is made today and 3 are doubtful. B9 works with 3 minutes there until TE-79b has run.

**Tests.** 12 new (`phone-engine.test.ts` 10, `phone-runtime.test.ts` 2) and the existing ones of `wasm/` and `workers/vision/`, all passed. The type check and the linter: clean. `gate: ok`. **Real calls:** the 90-second clip's captions and plan, $0.0050.

## Entry 8 - 2026-12-26 - P461 to P463, the parts without hands: phone video, leaving, the sound's distance

**No code.** Readings only; the tables are in `experiments.md` (TE-74, TE-75, TE-76).

**Phone video (P461).** With one line opened, HEVC at 1080 x 1920 is taken, plays and exports like H.264. The line was opened in what the kit's proxy serves, so no scratch build was made and the tree was never touched. HDR: no clip, route C.

**For P476 and P501:** this phone cannot play 4K, and Chrome says it can unless it is asked for the phone's own video hardware. Asked that way, with the clip's size, before the captions are paid for, the refusal comes at once: "Film in 1080p." **Decided unattended (reversible).**

**Leaving (P462).** Away for 30 s, 90 s and 6 minutes, during the work and during the export: Android freezes the page after about a minute, and everything goes on after the return. The page was never loaded again; no file was lost.

**The sound (P463).** 42.7 ms after the picture in an export made on this phone, the same from start to end: the delay of the phone's own AAC encoder (2,048 samples). Over 10 ms, so CP B lists it; nothing is corrected in version 1 (D-1011).

**Owed, for the founder's hands:** the lock for 90 s; the camera opened and left ten times; the chooser and Downloads; the same video chosen twice; saving and sharing the 20 MB and the 45 MB file.

**Tests.** None: no code. **Real calls:** the captions and plans of two clips, $0.0077.

## Entry 9 - 2026-12-26 - P464, second part: Milestone M1, push 1

**No code.** CP A's page has its numbers and was opened on the founder's phone: nothing missing, no sideways scroll.

**M1, line by line.**

| Line | Result |
|---|---|
| TE-73, TE-74, TE-75, TE-76, TE-79a have their readings and their rows | TE-73, TE-74 and TE-79a: yes. TE-75 and TE-76: the parts without hands; **owed, for the founder's hands:** the locked screen, the camera ten times, the chooser, the same video twice, the saves and the shares. Until then their fallback rows of §16 stand |
| A computer on `dist-phone` reaches today's page; the source test on top-level `await` | Yes: `/app` and `/` in Chrome, no phone file asked for, today's four engine files under their old names; `main.test.ts` holds the second |
| §6.3's built names from a real build | Yes: `boot-<8 letters>.js` and `.css` |
| CP A opens on the computer and on the phone, at the real sizes | Yes |
| `gate: ok`; push 1; the draft pull request | `gate: ok` and `cargo deny check` clean; pushed with this commit, and the draft pull request opened from it |

**CP A holds nothing back (U):** until the founder answers, look A, route C, 3 minutes at most on a 32-bit phone, icon 1.

**For the next prompts.** On a 32-bit phone the sound worker's 384 MB is enough for 90 seconds only: B9 raises it for 3 minutes (about 570 to 700 MB) and must find that much in one piece. B-rolls and one's own pictures (B7) must stay inside 64 MB in the render worker, or its limit is raised there.

**Real calls in the whole batch:** $0.0166 of the $0.50.

## Entry 10 - 2026-12-26 - B2's first step: main merged, the founder's answers, B1's hands-on results

**`main` merged** (`806cd72`: V6.9's last fix, P456b, 6 files; no conflict). The gate compares with it from now on (`scripts/app-gate.sh`, `BASE`). The kit's comparison build is still of `29a8993`: M7 rebuilds it first.

**AP-23:** the founder wants HDR video accepted in version 1, and takes look A. The plan's lines that said otherwise are corrected (D-1001, D-1039, DC-74, §6.8, §10, §18.4), and P476 moves from B3 to the start of B2.

**TE-75 and TE-76** have the results of the founder's hands (`experiments.md`); P462 and P463 are ticked. Owed, holding nothing: the lock for 90 s during an export. Not claimed: that the shared videos arrived.

**CI of push 1:** green.

**Tests.** None: no code of ours. The gate was tried with a scratch change to a closed file and failed as it must; then `gate: ok`. **Real calls:** none.

## Entry 11 - 2026-12-26 - P476: Phone video accepted, HDR too

**What a person gets (flag `phone`, on a phone only).** A clip in HEVC, as many phones film, is taken. So is HDR, and it comes out in normal colours. A clip the phone's own video hardware cannot play is refused before the captions are paid for, with "Film in 1080p." A computer is as before.

**How HDR becomes normal colour (D-1086, new file `workers/render/phone-hdr.ts`).** Chrome gives an HDR picture to the graphics card with the right values under the wrong curve, so it looked washed out. The conversion is a table worked out once, and it is applied inside the engine's own copy of the picture into its texture. No line of Rust changed. `render/frame-decoder.ts` has added lines only: a 10-bit file is announced when it is opened, and its first picture waits until the table is ready. The M13 reads HDR with another matrix than this computer does and drops two bits; the phone is measured once with a known picture of 303 bytes, not guessed.

**Tried and dropped:** converting on a second graphics device. Right colours, but 20 ms more a picture whatever its size: an export 38% longer, over the line of a quarter.

**Also in this prompt.** The small picture of an HDR B-roll (`asset.worker.ts`, which has no engine, asks for a device itself). A phone waits up to 8 s for a busy worker, not 2 (`workers/pool.ts`, one line): right after Chrome is started the first picture takes about 2 s, and an Export tapped then failed. **Decided unattended (reversible):** `pool.ts` stood in neither of §15.2's tables; it has its row now.

**Numbers** (`experiments.md` TE-74, HDR). Skin at most 3.2 levels off (line 8), grey 5.4 (line 10), no more burnt-out pixels, the export 19.6 s against 20.4 s in normal colour (line: a quarter more).

**Owed, holds nothing:** a real clip from an HDR phone. The clips measured are made ones.

**Found, not fixed.** A long video in AV1 with HDR on a phone goes through the converter without this correction (rare: phones film HEVC). `E_INTERNAL` during an import is reported in many phone runs, in normal colour too, while the clip works; not looked into.

**Tests.** `phone-hdr`, `frame-decoder-hdr`, `pool-phone`, `phone-hevc`, `phone-video`, `import-phone`, `asset.worker.phone`, `media.worker.phone` (all new); the existing tests of the files touched. **Real calls:** none, all answers replayed.

## Entry 12 - 2026-12-26 - P465 and P466: The Android project, and the app on the phone

**An app icon opens Offcut full screen** (the `debug` app, on the test build over the cable): no address bar, signed in as in Chrome, first picture 2.6 to 3.0 s after the tap.

**The project (`android/`, new)** is written by hand after D-1064 and §6.10: one Java file of ours, two variants, no permission of ours. The Gradle wrapper is copied from a local project. `local.properties`, the built files and any key are ignored. The icon is CP A's first drawing; P526 finishes it.

**Differences from the plan's list.** The library stops the app at its start unless `ManageDataLauncherActivity` is declared: added. Chrome is pinned by its certificate as well as by its name. The test app opens port 4173. The quotes in `asset_statements` are escaped, or Android drops them.

**The merged manifest was read, in the built app.** No permission but the private one that was expected. The libraries' two shortcut activities are taken out. Beyond the plan's list they bring two parts of Android's own support libraries, `InitializationProvider` and `ProfileInstallReceiver` (faster starts; neither can be used by another app without Android's own DUMP permission), and the question which browsers are installed (`queries`). Left in: they ask for nothing and send nothing.

**Fetched for the build (50, from Google's and Maven's servers):** `androidx.*` (activity, annotation, appcompat, browser 1.10.0, collection, core 1.17.0, cursoradapter, customview, drawerlayout, emoji2, fragment, lifecycle, loader, resourceinspection, startup, tracing, vectordrawable, viewpager), `com.google.androidbrowserhelper` 2.8.0, `com.google.guava`, `com.google.errorprone`, `org.jetbrains.kotlin` and `kotlinx`, `org.jspecify`, and Android's resource tool `aapt2` 8.13.0. Nothing was installed on the computer.

**Another default browser (P466).** With Brave as the phone's default the app still opened in Chrome. **Decided unattended (reversible):** Brave stands in for Samsung Internet, which this phone does not offer. What the page is told about being inside an app is in `experiments.md` TE-77; `shownAsApp` needs no change.

**Tests.** No code of the page changed. The build, the installed app and the readings are the proof; `gate: ok`. **Real calls:** none.

## Entry 13 - 2026-12-26 - P467: The upload key, the signed app, the link file

**The key.** The founder made it in their own terminal with the kit's script; it lies outside the repo, and nobody else has seen its password or read its file. The scripts are `make-key.sh` and `sign-release.sh` in the kit: both ask for the password without showing it, and it is in no log.

**The signed app.** `com.offcut.app`, version 1.0.0 (code 1), for Android 12 and later, not debuggable. Its certificate is the key's (`apksigner` against the fingerprint `keytool` printed). Without the key the project builds an unsigned one.

**The link file.** `web/public/.well-known/assetlinks.json` with the upload key's fingerprint only, and its row in the technical spec, on the branch `app-assetlinks` from `main`, with a pull request of its own (#43). Google's signing key is added after the first upload to Play (§11.3).

**The merge was the founder's** (the same day): it deploys the server and the site, so not while a V6.10 merge or Close is running.

**A fault of ours on the way.** The first signed app was built before Entry 12's `ManageDataLauncherActivity` was in the manifest, and closed itself at its start. It was signed again.

**Tests.** No code of the page changed. The file parses, its fingerprint is the key's; `gate: ok`. **Real calls:** none.

## Entry 14 - 2026-12-26 - P460c: The 90-second clip on a 32-bit phone: no crash, and an export after a reload

**The first fault.** On the founder's 32-bit phone a 90-second clip crashed the page in about half the tries, about 30 seconds after it was chosen. It was there since B1; Entry 7's six clean videos were luck. Found while P476 was measured.

**The cause.** Chrome keeps its own translation of the face detector's runtime between visits and starts from it the next time. At times that made it optimise a giant function of that file (its largest has 886,603 bytes); the work took over 600 MB of the page's 4 GB of addresses and did not end. Read from Chrome's memory trace, which outlives the page (`experiments.md` TE-73).

**The cure** (`wasm/phone-engine.ts`, about 14 lines; D-1085, point 3). On a 32-bit phone the runtime's file is handed to Chrome without its address, as our two engines' files already are, so no translation is kept. No other file changed; a computer and a 64-bit phone load it as before.

**The second fault, found while the first was checked.** With the page loaded again after a video, the next 90-second export failed in the sound step, every time it was tried. A mix takes up to 310 MB in one piece; by the time the sound engine was made, the piece had been broken up. Now the engine is made as soon as `/app` opens (the phone's boot and `usecases/phone-video.ts`, `soundFirst`) and asks for the largest piece there is, up to 384 MB. A step at the moment a video is taken was tried first and was too late: 2 of 4.

**Measured on the phone.** The crash: 0 in 8 tries, against 6 in 12. The export after a reload: 3 of 3 got past the mix, against 0 of 3. Two full videos with a reload between them: both exported, in 190 and 206 s. **The price:** a 90-second clip is ready after about 32 s, not 23 to 26.

**What stays narrow.** The clip measured is 80 seconds long after its cuts. A full 90 seconds without a cut would need about 350 MB by the same arithmetic, and has not been tried. Longer videos are B9's work, as before.

**Decided unattended (reversible):** the founder chose the cures for this phone's memory in B1; these finish them, in our own phone-only files. No existing file changed.

**Tests.** New: 2 in `phone-engine.test.ts`, 2 in `phone-video.test.ts`, 4 in `boot.test.ts`; the tests of `wasm/`, `workers/vision/`, `ui/phone/`, the imports and `main.test.ts` passed; type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 15 - 2026-12-26 - P468: The signed app on the live site; Milestone M2, push 2

**The real package opens the real site full screen.** The founder merged the link file (#43) and it is live; since then the address bar is gone. What the site shows there is still today's "cannot run in this browser yet", because `phone` is off. Without a network the app shows our icon and "You're offline", does not close itself, and loads the page once the network is back (`experiments.md` TE-77, part 2).

**M2, line by line.**

| Line | Result |
|---|---|
| The test app installs and opens the test build in Chrome with another browser as the default; what the page is told is written | Yes, with Brave: this phone does not offer Samsung Internet |
| The merged manifest was read; nothing unplanned is in it | Read. Two parts of Android's support libraries and `ManageDataLauncherActivity` were not in the plan's list; they are now, with the reason |
| The upload key exists outside the repo; its fingerprint is in the link file, with its pull request | Yes; merged |
| The `release` app shows the live site full screen; after one online start it opens offline without a crash | Yes, both |
| `gate: ok`; push 2 | `gate: ok` and `cargo deny check` clean; pushed with this commit |

**Owed, holds nothing:** a real clip from an HDR phone (P476); the screen locked for 90 s during an export (P462).

**For the next prompts.** The bar comes back for installs from Play until Google's signing key is in the link file: the second small merge at the Close (§11.3).

**Tests.** None: no code. **Real calls in the whole batch:** none; $0.0166 of the $0.50 so far.

## Entry 16 - 2026-12-26 - B3's start: `main` merged, the gate's base moved, AP-24 and AP-25

**CI of push 2** (run `51945453488`) was green.

**`main` merged** (`7ca07f6`: the base of B2 plus the Android link file, 2 files, no conflict). The gate compares with it from now on (`scripts/app-gate.sh`, `BASE`; the kit's `base.txt` beside it). Proven: a scratch line in `web/src/copy/messages.ts` still makes it fail with "closed file changed"; the line was taken out again. **V6.10 is not on `main` yet.** A trial merge with it conflicts in seven files, so whoever merges second has that to do.

**The founder's requirement for every screen from here on (AP-24):** the app must feel like a native Android app, never like a web app in disguise. **Their four answers (AP-25):** the "After" look, the deeper violet for the one main button, sign-in after the choice of the video, Home with the last short or one sample.

**Written into the plan:** D-1088 (the look and the feel; §7 now holds the final values, its replaced rows are marked) and D-1089 (sign-in after the choice, and the video kept through it; corrects D-994, D-992's order, §6.5 and §8.1). A line each in §8.1, §8.3, §8.4.

**The tokens.** `phone-tokens.css` has the new greys, sizes, corners and springs, for the phone's root and for the dark theme inside it, so that the reused panels take them by themselves. On a phone the brand's colour is off-white where the website shows "selected" or "how far", and violet only on the main button. The three heights of the editor's sheet are parts of the page's height, not fixed numbers. `tokens.css` is untouched: a computer sees nothing.

**The gate's additive list** gains `web/LICENSES.md`, for the icons' licence line (D-1088).

**Tests.** No code; `gate: ok`. **Real calls:** none.

## Entry 17 - 2026-12-26 - P469: The sheet

**The editor's sheet** (`BottomSheet.tsx`): three heights, worked out from the page's height. A finger drags it by its handle and header; let go, it settles by a spring that keeps the finger's speed, and it can be caught on its way (`spring.ts`, `sheet-drag.ts`). Only `transform` moves. What stands above it, the video, is laid out once at its largest size and gets smaller along the same curve.

**A sheet over a screen** (`ModalSheet.tsx`) for whatever asks or lists: up from the edge, pulled down or tapped away, closed by back; nothing under it can be reached meanwhile. **The four questions** (`PhoneAsk.tsx`) with §12.3c's words; beside them, a pull down and back mean the quiet answer.

**Back** (`use-back.ts`): one history entry for whatever is open, one list for the page. The router is not told of our own steps, so it neither moves nor draws the screen again.

**The page no longer behaves as one** (`phone-shell.css`): no pull-down reload (D-1035), no flash on a tap, no zoom by two fingers, no words selected by a long press but in fields, and the words follow the phone's text size up to 1.3.

**Differences from the plan.** `BottomSheet` has three props more than §6.4 (`above`, `header`, `follower`), and sheets over a screen are a component of their own. The content scrolls at every height: a drag begins on the handle or the header only, so the two do not fight.

**Measured on the emulated phone** (360 x 740, this computer, a 27-second clip playing behind the sheet, ten drags and throws, 504 frames): half of the gaps 16.7 ms, 95 of 100 at most 17.0, the worst 17.5. Each throw ended at the stop it should. A fault found by it: a frame with `overflow: hidden` can still be scrolled, and crept up by 65 px over ten drags; a phone's frame uses `clip`.

**OWED, first when the phone is there:** the same measurement on the real phone (§5a's biggest unknown), and Android's back against a native `<dialog>`. The page for it is kept in the kit (`harness/sheet-lab/`, `b3-sheet-phone.mjs`) and is not in the repo.

**Tests.** New: 21 (`spring` 6, `sheet-drag` 4, `use-back` 7, `sheets` 4); the tests of `ui/phone/`; type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 18 - 2026-12-26 - P470: The primitives by touch

**Sizes** (blocks appended to `primitives.module.css` and `controls.module.css`, every selector under `[data-device="phone"]`). Buttons are 48 px high (56 for a screen's main ones), fully round and solid; a small one is drawn 40 high and takes 48; icon buttons 48; a switch's row 56, its track 52 x 32 with Compose's knob; choices 48; a slider has a thick track, a thin upright handle and 48 px for the finger. No hover colour stays after a tap.

**The press** (`press.ts`, `phone-shell.css`): the tint grows from the finger from the moment it is down, the corner tightens, nothing shrinks. In a list that scrolls it waits 100 ms; a quick tap shows it all the same. It answers for every control on the page, so the reused panels have it without a line of their own. A long press opens no browser menu, but in fields.

**Why a control is switched off** (D-1032): `Tooltip.tsx` gains one import and one `onClick` after its `onBlur`; a tap shows the reason, a second one takes it away. The name of a control that works is never pinned on the screen.

**A computer sees nothing:** `phoneState()` is off there, the rules begin with the phone's mark, `press.ts` is fetched with the phone's root.

**Tests.** New: 7 (`press` 4, `tooltip-touch` 3). The components' own tests, which draw these primitives, pass unchanged (281 in 29 files; one of them on a second run, see below). Type check and linter clean; `gate: ok`. How it looks is seen from P471 on, with the first screen. **Real calls:** none.

**Found, not fixed:** `broll-ideas.test.ts` is unsteady on this computer: about one run in three fails, a different case each time, with this prompt's `Tooltip.tsx` and with the one before it (3 runs each, alone). It is a frozen test of the website's.

## Entry 19 - 2026-12-26 - P471: Home and the way in

**Home** (`PhoneHome.tsx`, `PhoneEditorPage.tsx`; `EditorPage.tsx` gains its early return). The bar, Record in violet, Choose a video in grey, one large card, the month's counter without a price. The card shows what is really there (`home-card.ts`): the clip in the editor, else the long video or its first finished short with its picture. A single clip does not outlive the page (nothing restores it, as on the website), so after a restart none is promised. For a new person: one finished sample, silent, playing only while it is seen and let go of with Home, and "Try a sample".

**The way in** (`phone-intake.ts`; D-992, D-1075, D-1089). One for both lengths. Work in progress is asked about before the chooser and again before the file is handed on. A signed-out person may choose: the file is held, its first picture stands on Home, and nothing else is read of it before the sign-in; today's dialog stands in for the sheet until P472. A short file goes on to the clip editor from here; a long one to its own page. A finished or unfinished long video that a short clip hid is there again once the clip is let go of; after a failed one nothing is brought back, because that would start work by itself. A refused video says why in a sheet.

**The server away.** The page asks once, at its start, whether captions can be made; a phone may have been offline just then. So the way in asks again, waits at most 45 seconds, and then says so with "Try again", which takes the same video.

**A lost recording** (D-993): one session value from Record to the file or to "cancelled"; the next page that finds it says where the recording is.

**Screens slide** (`ScreenLayer.tsx`): from a fifth of the width with a short fade, back the same way. The clip's screen stays standing behind Home. Where the phone draws the way back itself, ours does not slide a second time.

**No "Checking your browser…"** at the start: the dark colour, then Home (`phone-overlay.ts`).

**Decided unattended (reversible):** (1) the sample is the site's clip of the caption styles, cropped to the short in it, because the hero's shows a drawn wide picture first. Both are drawings with a grey figure: the founder should pick a real finished short. (2) Words that are not in the plan's tables: `phoneWords.home`. (3) `canTake()` answers "busy" or nothing; "signed out" is said by `takeVideo` (D-1089).

**Tests.** New: 37 (`phone-intake` 27, `phone-home` 10). Looked at on the emulated phone at three sizes: Home, opening, working, ready, back and forward, the same video twice, a five-minute video to its gate and back. Nothing wider than the screen, nothing under 48 px but in the old dialog. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 20 - 2026-12-26 - P472: Sign-in on the phone; never the model

**The sheet** (`PhoneSignIn.tsx`): the video's picture, one field with the mail keyboard, "Email me a link", what is sent and what is not, with the link to the privacy page. After it: "Open the link on this phone.", "Send again", "Use another email" (the address stays in the field). No price. A link that was not sent says why in the sign-in's own words.

**The video lives through it** (D-1089; `phone-waiting.ts`, `waiting-video.ts`). While the sheet waits a copy is written to the browser's own storage, in pieces, at most 500 MB and only with 300 MB to spare after it; its name is never kept. The page that comes back with a session finds it, shows the picture and goes on by itself, once. It goes when the video is taken, when another is chosen, when the sheet is closed, and at the next start after a day. Not copied: "You're signed in. Choose your video again."

**One taker.** A page that has the video holds a lock. A link that opens in Chrome beside the app therefore takes nothing: its page stays and says "Go back to the Offcut app. Your video is waiting there."; the app notices the session as it comes forward (`phone-signin-return.ts`).

**The link's page is no dead end:** in the window that asked for the link it goes one step back, so that no second Home stands behind the first; else it opens Home (`PhoneRoot.tsx`; `AuthCallbackPage.tsx` is untouched).

**Never the model** (D-1031): two guards in `run-pipeline.ts`. No session, no service or "On this device" ends the clip before anything has started; a cloud failure ends it once the voice has settled. The code is `E_MODEL_DOWNLOAD` with the words "Offcut could not make captions. Check your connection and try again.", or `E_API_RATE_LIMITED`. *As read (P472):* no other phone screen shows the first code (its other places are the model's own download).

**Found and mended on the way:** "Try again" would have failed for ever after a start without connection, because the page asks for the service once; `workAgain()` asks again first (P473 uses it). A choice of "On this device" made in Chrome before is set back to the cloud on a phone. A list that the page's start had not read yet when a short clip was chosen is brought back too.

**Decided unattended (reversible):** the 300 MB of room; the lock; the step back; a long video's copy goes when its shorts have their parts, because a long video is read where it lies. After a page is loaded again in the middle of a long job, the person is asked for the file as on the website.

**Tests.** New: 32 (`phone-waiting` 9, `phone-signin-return` 3, `phone-signin` 4, `run-pipeline.phone` 9, `phone-intake` 6 more, `phone-root` 1). `run-pipeline.test.ts` passes unchanged. **In real Chrome as an emulated phone, five ways** (`b3-signin.mjs`): the link in the same window; in a second window; the page closed in between; no room; the sheet closed. Each time one caption request at most, no speech model asked for, nothing left in storage. Type check and linter clean; `gate: ok`. **Real calls:** none. **OWED:** once on the real phone.

## Entry 21 - 2026-12-26 - P473: The work screen

**`PhoneWork.tsx`:** the video's first picture where the editor will have the video, the step that runs, one bar in as many parts as there are steps, the steps with what they brought ("74 words"), "Keep Offcut open until it is done." and Cancel. The running part of the bar breathes, so the screen is alive for the half minute it is seen. The steps are `processing-steps.ts`', the time left is `ConvertingNote`'s and shown only where it is known. No percentage is made up.

**A clip that stopped:** cancelled ("Process again", "Start over"), refused ("Choose another video"), failed ("Try again" through `workAgain()`, "Choose another video"). A failure is told once, as by the website's card.

**The screen stays awake** (D-1000, D-1038): `run-pipeline.ts` holds the wake lock on a phone while it works; the `finally` lets go of it after success, failure, Cancel and a fault of the code. A computer is never asked for it.

**A clip the page was closed over.** A single clip does not outlive its page: nothing brings it back. Home says so, once: "Offcut was closed while it worked. Start it again." or "Offcut was closed, and your video with it. Choose it again." It is remembered for the window only, so an app that was closed on purpose says nothing.

**Words.** Twenty-four errors and refusals said "browser", "computer", "tab", "reload the page" or "drop it again"; on a phone they say what a person can do there (`phone-overlay.ts`).

**`PhoneSays.tsx`:** the live region, the toasts and the sign-in a toast opens, which the desktop's frame has inside it.

**As read (P473):** the wait for music comes before an export only, never while a clip is prepared; its line belongs to the export screen (P478). "Checking…" is empty on a phone since P471.

**Decided unattended (reversible):** the bar in parts; "Try again" is not offered for a video that never came in; the second closed-over sentence, which §12.1 does not have.

**Tests.** New: 15 (`phone-work` 7, the lock 5, `phone-intake` 1, `phone-home` 2). `run-pipeline.test.ts` passes unchanged. In real Chrome as an emulated phone (`b3-work.mjs`), at 360 and 412 px: working, Cancel, "Process again", done; a broken file; the connection gone and back. Nothing wider than the screen, nothing below 48 px; the lock is taken and let go of each time. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 22 - 2026-12-26 - P474: The editor's frame

**`PhoneEditor.tsx`:** the video above, the two rows under it, one sheet with Captions, Style, Visuals, Framing, Cuts. The panels are today's components, unchanged. The video's canvas is mounted once and never moved: the sheet scales its box by `transform`; one test and one browser check hold that it is the same element after every tab and height. A reload of the preview still makes a new one (`key={canvas}`).

**What the desktop's frame did besides drawing** is held here: the dark theme, the live region and the toasts (`PhoneSays`), the late AI plan's asking (`LatePlanTrigger`), the export's failure and outcome. A preview or a change that failed is said in the sheet, not over the small video, and the sheet comes up for it. `UpgradePrompt` is not mounted. The shortcuts and their sheet are left out.

**Export** (`PhoneExportButton.tsx`): the button, its blockers, the two gates as sheets without a price, and today's progress on a card under the bar. A whole export runs to its file.

**First round of looks** (appended blocks in `primitives`, `panel`, `cuts`, `preview`, `editor`, `components`, every selector under `[data-device="phone"]`): the captions flow as one text with the spoken word in a light pill, and their times are gone; the styles stand in one row that is pushed sideways; no small capitals, no lines between rows, no outlined boxes; a heading that repeats its tab is not drawn; second actions are grey pills; the toast is a snackbar. Words: "Saved", "Tap any word to fix it."

**What still looks like a website, for B5:** *Captions:* a word is as tall as its line (28 px), its "⋯" floats over the next words and its menu opens inside the text (P481 brings the word's sheet); the keyboard's place is not looked after. *Style:* the music's list opens inside the panel. *Visuals:* a row has its time as a column of its own, and pickers for stock and own clips are the website's. *Framing:* little on it; the drag on the video needs a second touch (P484). *Cuts:* the time column. *Export:* a card over the video instead of a screen of its own (P478). "Faster: 720p" is not offered yet (P478).

**Decided unattended (reversible):** the counter and the watermark's note stand under "Saved" ("2 of 3 left, with watermark") instead of a line under the video, which had no room; "Follow playback" stands under the text; the styles' one-line descriptions are read aloud only.

**Tests.** New: 6 (`phone-editor`). In real Chrome as an emulated phone (`b3-editor.mjs`, `b3-edit.mjs`): five tabs at three heights at 360 x 740, 360 x 800 and 412 x 915, looked at one by one: nothing cut, nothing wider than the screen; playing goes on while the sheet is thrown; a word fixed letter by letter, hidden, given back; an export to its file; a Free account. The video is 184 x 326 px at the middle stop, 230 x 408 at the lowest. Type check and linter clean; `gate: ok`. **Real calls:** none. **OWED:** the sheet over a playing video, measured on the real phone.

## Entry 23 - 2026-12-26 - P475: The app bar and "Start over?"

**Back from a clip** (`use-leave.ts`), the same by the bar's arrow and by Android's back. Without edits: Home at once, the clip kept behind "Continue". With edits: "Start over?", and only a yes lets go of the clip. A short of a list: back to its list without a question, and it is let go of once, also when Android's back moved the router itself. While an export runs nobody leaves: the arrow is off with today's reason, Android's back says "Available when the export finishes". Back twice quickly closes the question and leaves the clip where it is.

**Undo and redo** (`PhoneUndo.tsx`) stand in the row under the video. **Copied from `TopBar.tsx`** (plan §21), each file's head says what: `UndoRedo`, `SaveState`, the words of `StartOver` and `BackToShorts`, `backToShorts()`; the export's part came with P474. The control names `undo`, `redo`, `shorts-back` are the website's.

**A thought for the founder, not built:** since Home keeps the clip behind "Continue", back could keep an edited clip too, and the question would not be needed.

**Decided unattended (reversible):** the bar's arrow on a list's short goes one entry back instead of opening the list anew, so that Android's back from the list does not lead into an empty editor.

**Tests.** New: 16 (`use-leave` 9, `phone-editor` 7: undo, redo, each blocker's line, the arrow). In real Chrome as an emulated phone (`b3-back.mjs`): back while it works, without edits by both ways, with edits, twice quickly, during an export, "Start over"; undo and redo of a word. **Not run in the browser:** the way back to a list, because the kit has no recorded answer for a long video and no real call is allowed; it is held by the test with the real router and the browser's history, and B8 walks it. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 24 - 2026-12-26 - B3's end: the closing checks, and what the real phone still owes

**Run once after P475.** The page's whole unit run: 3110 passed, 4 failed (`asset-box` 2, by their 5 s limit, and `broll-ideas` 2); both are the website's tests, touched by nothing in B3, and run alone all 22 pass. `emulated-boot.mjs`: seven visits right, no errors, the landing page never drawn in the app. On a computer `/`, `/app`, `/app/long` and the editor look as before. A computer asks for no phone screen. It does load two small shared files whose names begin with "phone": `phone-store` (104 bytes, the answer to "is this a phone?" that the guards in the old files read) and `phone-q...` (2.3 kB, the website's own shorts words and `platform/phone.ts`, named so by the bundler). Home, the way back, the same video twice and the sign-in were walked again on the final build.

**Owed, because the phone was not on the cable during B3; nothing below has been seen on a real phone:** (1) the sheet over a playing video (half of the gaps at most 17 ms, 95 of 100 at most 34) and Android's own back on a sheet and on a `<dialog>`; (2) a video chosen signed out, the sign-in by the link, the video still there; (3) the whole way with five tabs and an export; (4) the memory check of 32-bit Chrome, frame times, ten cold starts, the recording; (5) the founder's five minutes with the app. Older: the screen locked during a 90-second export, a real HDR clip.

**Still the browser's own, found at the end:** the long video's wish card has two native drop-down lists (`WishCard.tsx`), and the B-roll picker is a native `<dialog>`; the first is B8's, the second B7's (P496). `/account` and `/auth/callback` are the website's until B6, the long pages until B8, the price in their sign-in boxes included.

**Not pushed.** Seven prompts, `3078b08` to `3ac8488`, on this computer only. **Real calls in B3:** none.

## Entry 25 - 2026-12-26 - B3 on the real phone: the panel cured, the rest confirmed

The phone came back on the cable after Entry 24. What stood there as owed was run on it; the numbers are in `experiments.md`.

**The panel stuttered over a playing video, and is cured** (D-1090, `use-rest.ts`). The first run: half of the frames 33 ms apart, 95 of 100 within 78. The cause is the engine's drawing, not the panel. The video now rests while the sheet moves and plays on by itself from the same place: half 11 ms, 95 of 100 within 22 to 33, which holds the line. About four slower frames are left at the finger's start.

**A touched word was cut by the keyboard** (its field ended 6 px under it): one rule in `editor.module.css`, now 28 px above it. P481 brings the word's own sheet.

**Seen on the phone, by real taps and Android's own back:** back while it works, without edits, with edits, on the question, with the keyboard up, on a native `<dialog>`, during an export ("Available when the export finishes"), and out of the app from Home. Signed out: a video chosen, the address typed, the link opened in Chrome, the app again: the video was there and ready 4 s later. Five tabs, playing, an export of a 27 s short in about 70 s. The memory lines hold; the peak of two clips in one page is 3,119 MB, at the edge of "about 3,100".

**For later batches:** (1) an export of 90 s takes about 12% longer than in B2 (222 and 228 s against 197 and 203): B4 builds the export's screen and should look at what is drawn beside it. (2) An app that is killed within seconds of its start can be signed out: Chrome had not yet written the renewed session down, as far as the log shows (`auth/refresh` 401 from the sixth of ten kills on). A person who swipes the app away at once could meet it; the cure is on the server's side, which is closed here. (3) The styles' pictures stay empty while the video plays: they wait for the engine, as on the website.

**Tests.** New: 5 (`use-rest`). `src/ui/phone`: 91 pass. Type check and linter clean; `gate: ok`. **Real calls:** none. **Still owed:** the screen locked during a 90-second export, a real HDR clip, the founder's five minutes.

## Entry 26 - 2026-12-27 - P475b: Back keeps the edits

The founder's answer in B4's pre-flight (AP-26). Until now back from an edited video asked "Start over?" and a yes removed the edits.

**Back** (`use-leave.ts`), by the arrow and by Android's back: always Home at once, with the clip and its edits kept behind "Continue". A list's short and an export that runs are as before.

**Another video** (`PhoneHome.tsx`): Record and Choose ask "Start over?" when the clip behind "Continue" has edits. A yes opens the camera or the gallery and removes nothing: the old video goes only when a new one was really chosen. A list's short is not asked about, because it keeps its own edits.

**Found on the way, cured:** when the next video was refused, Home's card showed that video's picture beside the old clip. The clip has its own picture back (`phone-intake.ts`).

**A computer:** nothing. Phone files only; no `ALLOW` row.

**Tests.** `src/ui/phone` and `phone-intake` together 129 pass, 4 of them new. In real Chrome as an emulated phone (`b4-shots.mjs keep`): back, Continue with the edit there, the question, back on the question, the chooser opened by the yes and left, another video taken. Type check and linter clean; `gate: ok`. **Real calls:** none. **`main`** is still `7ca07f6`: V6.10 is not merged, so nothing was merged into this branch at B4's start.

## Entry 27 - 2026-12-27 - P477: Save and Share

**A finished export waits for the person's tap** in place of a silent download, whichever button started it. `start-export.ts` has its two lines (one import, `if (phoneTakes(file, name)) return;`) and is full at 700.

- `usecases/phone-deliver.ts` holds the file under the short's own name and as `video/mp4` (the file in the browser's storage has the storage's name and no kind; the wrap copies nothing), saves it from a tap, and lets go of it when the next export starts (which deletes it), when its clip is removed or another is opened, and when the person is done.
- `platform/phone-share.ts`: `canShareFile` (the browser's yes and at most 50 MiB), `shareFile` with "shared", "cancelled", "failed". Nothing is waited for between the tap and Android's sheet.
- `state/phone-ready-store.ts`: the clip, the name, the bytes; one at a time.

**Beyond §6.6: `readyScreen()`.** `phoneTakes()` answers "yes" only while a screen that shows a finished short is on the page. The case found: Export asks the server first, which can take seconds, and a person can leave the editor meanwhile; on the account page or the long page the file would have vanished without a word. There it is downloaded as on the website. The screen itself comes with P478; until then a phone downloads as before.

**A computer:** `phoneTakes` answers "no" at its first question; the download is the same. `start-export.test.ts` passes unchanged.

**Tests.** New: 16 (`phone-share` 6, `phone-deliver` 10). With `start-export` 131 pass. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 28 - 2026-12-27 - P478: The export screen

**From the tap on Export to the short in the person's hands: one whole screen over the editor** (`PhoneExport.tsx`), mounted for the page so that it is there whichever button started the export. Three states, whose picture stands still while the words under it change.

- **Working:** the short's picture as the editor showed it (copied small from the preview's canvas at the start), what happens now, whole percents that never go back, the time left, "720p" on a phone that exports nothing else (D-1084), "Keep Offcut open until it is done.", Cancel. The phone is kept awake while an export runs, and let go at its end, its failure, its cancel and when the page goes. It is drawn once a percent, because the 90-second export was 12% slower in B3.
- **Ready:** length and size, Share inside the tap, Save to phone once, Done. Too large to share, or refused by Android: Save alone, with the reason. Under it "What we changed" and "Would you post this as is?", both reused.
- **Failed:** "The export stopped", "Start it again."; the website's reason only where a person can do something about it (no room, no encoder, no graphics). "Try again" and "Close".

**Back:** "Stop the export?" while it works, and nothing while the file is being saved (it cannot be stopped); Done on the other two. `use-leave.ts` no longer says "Available when the export finishes": this screen is in front.

**Beside the website's list:** what could not be done ("The music could not be added...") has no tick.

**A computer:** nothing. Phone files only.

**Decided unattended (reversible):** the words "Exporting your short", "Getting ready", "Making the video", "Finishing", "Saved", "The export stopped"; "Stop" in the question is the main button, as in every phone question.

**Tests.** New: 13 (`phone-export`); `phone-editor` and `use-leave` follow the change. `src/ui/phone`, `phone-deliver` and `start-export` together 231 pass. In real Chrome as an emulated phone (`b4-shots.mjs export` and `states`): the whole way, back in each state, the shared and the saved file's name, a failure with Try again, a short too large to share. Type check and linter clean; `gate: ok`. **Real calls:** none. **Not seen yet on the real phone:** the phone was not on the cable.

## Entry 29 - 2026-12-27 - P479: The export's other doors

**Every start of an export ends on the one ready screen:** Export, the last free export's "Export it", "Faster: 720p", "Try again", and the file that is still kept.

- **The last free export** was a sheet since P474; its words are §12.3c's and name no plan.
- **No free export left** said nothing at all on a phone: the website opens its upgrade prompt there, which a phone never shows. Now a sheet: "You have used this month's 3 free exports", "They come back on 1 January." (§12.4; the day after the month the account's own token counts).
- **"Faster: 720p"** stands beside Export, for Creator only as on the website, and never on a phone where every export already is 720p (D-1084).
- **The kept file:** after "Done" a card in the editor, "Your short is ready", "Share or save it again.", leads back by `downloadAgain()`, without a new export and without spending a free one. It goes when the short is changed, because the file would then show the old one; an undo brings it back.
- "Try again" came with P478's failed state.

**A computer:** nothing. Phone files only.

**Decided unattended (reversible):** the place of "Faster: 720p"; the words "Share or save it again."; the card goes after an edit.

**Seen, not changed:** `start-export.ts` still counts "upgrade prompt shown" when the limit is met, on a phone too, where no such prompt is drawn. For the numbers later: leave phones out.

**Tests.** New: 7 (`phone-doors.test.ts`): each of the five starts by its own button through the real `start-export.ts` to the ready screen, a second tap that starts nothing, who sees "Faster", the used-up limit without a price. In real Chrome as an emulated phone (`b4-shots.mjs doors`): the same. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 30 - 2026-12-27 - P480: Play, scrub, step

**The two rows under the video are the phone's own** (`PhoneTransport.tsx`, in place of the website's `PreviewTransport`). The first: the time, the scrub bar, the length. The second: play, one frame back, one frame forward, undo, redo, and the B-roll button's place, kept free (72 px, P498).

- **Play answers in the next frame, always** (`use-play.ts`). The button shows what was asked for and the video follows. A tap before the video is there is remembered and played as soon as it can; a second tap takes it back; an export, a failure or another clip ends it. On the real phone Play did nothing for the first seconds (B3); the clip's first picture now fills the box until the video has drawn its own.
- **A tap on the video** plays and pauses (`PhoneVideo.tsx`). A drag and a second finger do not; what they do is P484's.
- **The scrub bar** (`PhoneScrub.tsx`): 48 px to hit, taken anywhere, the handle grows under the finger, the time follows it. One place is asked for at a time and the newest is the next. What played before plays on. Arrow keys move by a second, which is how a screen reader moves it.
- **One frame** a tap; held, frame after frame, each after the picture of the one before; it ends when the finger is lifted or leaves the button.
- **While the sheet moves** the video still rests (D-1090), but the button no longer changes to Play and back; a tap in that moment means pause.

**A computer:** nothing. Phone files only.

**Decided unattended (reversible), by pictures of both** (`kit/pictures/b4/play-2-...` and `play-3-...`): seven things of 48 px do not fit at 360 px. The times went to the ends of the scrub bar. The other way, undo and redo in the app bar, collides there with "Faster: 720p" and the counter of free exports. At 360 px the row is now exactly full: five of 48 px and 72 for B-roll, 8 px apart.

**Tests.** New: 11 (`phone-transport` 10, `use-rest` 1). In real Chrome as an emulated phone with touch (`b4-shots.mjs play`): the early tap shows Pause within 60 ms and plays when the video is there; the tap on the video, the scrub, the long press. Type check and linter clean; `gate: ok`. **Real calls:** none. **Not seen yet on the real phone.**

## Entry 31 - 2026-12-27 - P481: The first path, tested

**`web/tests-e2e/phone.spec.ts`** (project `media-phone`, on `dist-phone/`, a development machine only) walks the whole way as a person does, at 360 x 740 and at 412 x 915: Home signed out, a video from the gallery, the sign-in it asks for with the mail's link in another window, the work, Play tapped at once, a tap on the video, one frame, the five tabs to their ends, a word fixed letter by letter, the export, Share with a stand-in for Android's sheet, Save, Done, back Home. The API is the fake one, with a recorded transcript and plan.

**Every screen on the way is held to four checks** (`helpers/phone.ts`): nothing wider than the screen, nothing to tap under 48 px, no word of §12.5, no price; the words of the person's own video are left out. A third test puts one fault of each kind on Home and sees each check find it.

**One exception, by name, until P483:** a caption's word (28 px) and the button beside the chosen word (32 px). The spec fails when an exception is not met any more. "Go to 0:01", the second one expected, already reaches 48 px on every side.

**Found by it, cured** (`use-play.ts`, P480's): a tap that stops the video and, before it stood still, a tap on "one frame" lost the second tap, because the website's `pause()` answers at once while one is on its way. The step now waits for the stop; so does the scrub bar, and the sheet no longer starts a video again that a tap was just stopping.

**A computer:** nothing. Phone files and tests only.

**Tests.** Two more in `phone-transport` and `use-rest`. The spec's three, green twice in a row, about 75 s side by side. They need `VITE_ASSET_BASE_URL` in the environment, as every media suite does. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 32 - 2026-12-27 - B4a: The phone's smaller preview, tried and dropped

**No code changes.** The founder allowed the phone's preview to be drawn at 360 x 640 in place of 540 x 960, if that was clearly smoother. Both builds were measured in turn on the real phone, old, new, old, new: 25.1 to 26.3 pictures a second before, 25.1 to 25.6 with the change. It is not smoother, so it is not in (D-1091; the numbers are in experiments.md).

**What it tells:** the size the engine draws at does not limit this phone. B3's list of what else it is not stands in the kit's notes. Nothing else was guessed at in this batch.

**The early tap on Play** (P480), measured in the same stretch: kept each time, and played when the video was there, 1.0 s after the editor appeared in three openings and 4.4 s in one.

**A computer:** nothing. **Tests:** none; the page is the same. `gate: ok`. **Real calls:** none.

## Entry 33 - 2026-12-27 - P482: The export on the real phone

**The whole way was walked on the test phone by real taps,** from Home to a file in the phone's own folder, once with a real call to the two providers. The times, the lock and the memory are in experiments.md. The clip was handed in by the kit: the phone's cameras are broken, so Record was checked by its attributes only (AP-22).

**Three things only the real phone showed, cured in the phone's files:**

- **Back did nothing for the first seconds of an export** (up to 13 s there, a moment on the emulated phone), and Cancel was off. Both ask at once now, and the screen says "Stopping" until the job has let go (D-1092).
- **"Saved" stood there also when Chrome's own "Choose where to download" had been cancelled,** and could not be tapped again. After 5 s the button says "Save again" (D-1093).
- **"Your short is ready" stood under a blurred picture** when the video had not been played: the short's own opening blur. The sharp first picture takes its place (D-1094).

And one seen in a picture: the scrub bar reached by a keyboard had two rings; it has one.

**Left as it is:** a "Stop" in the first seconds takes 6 to 10 s, because `cancelJob` cannot stop an export before it draws; that is a line in `cancel-job.ts`, a file outside §15.2. Chrome's question where to save, and its "File downloaded", are Chrome's.

**Owed, the founder's hands:** one Share to a chat of their own, one unlock for the locked 90-second export, five minutes of holding the app.

**A computer:** nothing. Read on the built page (`dist-phone`): `/`, `/app`, `/app/long` and the editor as before, one export downloaded as today, no ready screen, no wake lock; of the phone's files only the two small shared ones B3 named.

**Tests.** New: 6 (`phone-export`). The page's whole unit run before the phone's three cures: 3,174 passed, none failed; the files changed after it were run again. `phone.spec.ts` once more on the last build. Type check and linter clean; `gate: ok`. **Real calls:** one transcript and one plan, $0.0039 by the ledger (3,549,786 to 3,553,636 micro-dollars).

## Entry 34 - 2026-12-27 - B4: V6.10 merged, the gate's base moved

**`main` merged** (`b328309`: V6.10, the brand kit, merged there in the night of this batch; AC-20 wanted it before the app). Seven files had a conflict, the seven a trial merge had named: `.gitignore`, `docs/technicalspec.md`, `package.json`, `web/eslint.layers.js`, `web/playwright.config.ts`, `web/src/config/features.ts` and its test. In each both sides had only added lines, and both stand, `main`'s first. Compared with `main`, the app changes one line of these files: the test's list of the defaults, which now ends in `brand_kit: false, phone: false`.

**The gate** compares with `b328309` from now on, and its `ALLOW` row for that line follows V6.10's. V6.10's own gate file joins those that may name the study folder, because it looks for it. Proved on a scratch change to a frozen file: it fails, and is `ok` again without it.

**`brand_kit` is off in `dist-phone`.** The kit's form in the Style tab, its line beside the export and its rows in Settings have no phone screen yet: B5 decides (a name that is off costs the phone nothing).

**A computer:** V6.10's product, and nothing of the app. **Tests.** The engine was built in full. **Real calls:** none. The page's whole unit run: 3,483 passed, none failed; `phone.spec.ts`'s three green on the merged build; type checks and linter clean; `gate: ok`.

**The founder held the app on this build** (03:30): the Share arrived in a chat of their own and plays with sound and captions; exporting, sharing and saving feel like an app; the export went on with the phone locked. **The preview's stutter still bothers them:** finding its real cause is B5's first step.

**Two yeses for later:** the early "Stop" may be made quick in `cancel-job.ts`, for phones only (B5); the memory of two 90-second videos in one page may reach 3,200 MB.

## Entry 35 - 2026-12-27 - B5a: Stop in an export's first seconds

The founder's yes from B4. "Stop" in the first seconds of an export took 6 to 10 s on the real phone: `cancelJob` could not stop an export before it draws, so the screen waited for the drawing to begin and stopped it then.

**`cancel-job.ts`, for phones only (D-1095):** while the export gets ready, its signal is aborted at once and no worker is asked. The wait was the read of the whole clip before an export, which hears that signal; the export then ends in `idle` with nothing drawn and nothing of the last export touched. `PhoneExport.tsx` calls it straight from the tap; its own waiting (D-1092) is gone.

**The brand kit, found in this batch's pre-flight:** the live build has it on, and the app is served by the same build, so its form would have stood in the app's Style tab unfitted. The founder: fit it to the phone in B5 (P488b).

**A computer:** nothing. Held by a test: the same call there aborts nothing, asks no worker and counts nothing. `cancel-job.ts` joins the gate's additive list; no `ALLOW` row, every line is added.

**Tests.** New: 6 (`cancel-job-phone` 5; one in `phone-doors` through the real `start-export.ts`). With `phone-export`, `cancel-job-vision` and `start-export` 149 pass. Type check and linter clean; `gate: ok`. **Real calls:** none. **Owed on the real phone:** how long "Stop" takes there now.

## Entry 36 - 2026-12-27 - P483: Captions by touch

**A tapped word opens a surface of its own over the lower part of the editor, just above the keyboard** (`PhoneWordSheet.tsx`): the field on top, then Hide, Restore and Add B-roll, then Next word and Done. The video stays in sight above it, at the word's moment.

- **The field is the website's own.** Rules in `panel.module.css` place it on that surface; it keeps the focus while a button is tapped, so the keyboard stays. The buttons send it Enter and Tab, as the desktop's keys do. So the stored edit, the next word, "Change all" and "hidden" with Undo are today's. `CaptionEditor.tsx` has no line.
- **Leaving discards,** as on the website: Android's back, or a tap on the video, which then does not play. "Add B-roll" keeps what was typed, then opens the picker for that word.
- **The sheet comes up by itself** from the lowest stop, and to the highest where the keyboard leaves too little (a 640 px phone); after the word it stands where it stood.
- **The words** stand 40 px a line in place of 32, each as tall as its line. A tap beside a word takes the nearest within 24 px: "I" is 9 px wide. The website's "..." and its menu are not drawn.

**Differs from the plan's row in 9.2:** a caption's time button stays away. The look the founder chose afterwards (AP-25) has the words as one text, and a tap on a word already goes to its moment.

**A computer:** nothing. Phone files, and rules under `[data-device="phone"]`.

**Decided unattended (reversible):** "Done" is off-white, because the violet button of this screen is Export; the words Hide, Restore, Next word, Done.

**`phone.spec.ts`** has no exception left: the list is empty, a word in running text is named there as what it is, and the spec fixes its word on the new surface.

**Tests.** New: 11 (`phone-word`), on the real editor and its real use cases. In real Chrome as an emulated phone at three sizes, with a keyboard's height taken away (`b5-shots.mjs word`): open, next, done, hide, restore, back, beside. Type check and linter clean; `gate: ok`. **Real calls:** none. **Owed on the real phone:** that the keyboard stays up from word to word.

## Entry 37 - 2026-12-27 - P484: The preview by touch

**The video answers the finger** (`PhonePreviewTouch.tsx`): the captions drag up and down, a wide video drags sideways, a tap on a caption word opens the word's surface (P483), and any other tap plays or pauses.

- **The rules are the website's.** What lies under the finger, the three snaps within 16 px and their line, the ends of the track and the crop come from `preview-interact.ts`; the stored edit from `setCaptionPosition` and `setCropOffset`. A mouse finds out by hovering; a finger asks when it comes down. One drag is one change, stored when the finger goes up, so one Undo takes it back.
- **A tap is less than 8 px and less than 0.4 s.** A second finger, a call that takes the finger away, or an export drops the drag and stores nothing.
- **On a playing video** a tap stops it, on a word too. A drag that begins on the captions, or on a wide video, stops it and then moves; any other movement of the finger lets it play.
- **Under a B-roll, and in a frame shown whole or split,** there is no picture to drag, as on the website.
- The layer takes every finger on the video, so `PhoneVideo.tsx` lost its own tap.

**A computer:** the same page as before. `PreviewGestures.tsx` returns nothing on a phone only (one line and its import); `PreviewPlayer.tsx` mounts the phone's layer on a phone only, from a chunk of its own.

**Tests.** New: 13 (`phone-preview-touch`): the hit rules, 7 and 8 px, the snap at 15 px and not at 19, the ends, one stored change a drag, what drops it, and that the mouse's layer is there on a computer. The controls' tests (P480) tap through the new layer. In real Chrome as an emulated phone (`b5-shots.mjs touch`): an upright clip at 360 and 412 px and a wide one; the page does not scroll under a drag. Type check and linter clean; `gate: ok`. **Real calls:** none. **Owed on the real phone:** a drag by a real finger, and the keyboard after a tap on a word of the video.

## Entry 38 - 2026-12-27 - P485: Style

**The chosen style is always in sight** (`PhoneStyle.tsx`). The styles stand in one row that is pushed sideways (B3's look, AP-25), so the seventh of eleven could be chosen and not seen. The row brings the chosen card to its middle when the tab opens, and glides there after a tap or an Undo; without movement where the phone asks for less.

- **The cards, the progress bar, the numbers, voice cleanup and motion** are today's panels in B3's rules. Each was tried by touch: the video changes with it, and Undo takes it back.
- **Differs from the plan's words:** cards in one row, not two in a row (AP-25 came after it). The Style tab has no popover, so there was no list to turn into a sheet; the one it has, the tracks, is P486's.

**A computer:** nothing. Phone files only.

**Tests.** New: 1 (`phone-panels`): the row's place at once, then by a glide, and only when the style changes. In real Chrome as an emulated phone at 360 and 412 px (`b5-shots.mjs style`). **Real calls:** none. **Owed on the real phone:** how long the eleven live cards take there; they are drawn only while the video stands still.

## Entry 39 - 2026-12-27 - P486: Sound

**The list of tracks opens on a surface of its own,** from the video down like the word's (P483), with the title "Music" and a cross. It opened under the switch before, below what is seen of the sheet, so "Change" seemed to do nothing.

- **The list is the panel's own,** placed by rules in `panel.module.css`; `SoundRows.tsx` has no line. The cross and Android's back send it Escape, as the desktop's key does. The track that plays has a tick; every row is 48 px high.
- **Your own file:** an `.m4a` and an `.mp3` were both taken and chosen, so the row stays (it was to be hidden otherwise, **(U)**). There is no play button, as on the website.
- **Words:** "Your music stays on this phone." and two more said "computer".
- "Change" keeps its place at the right when the music is off.

**A computer:** nothing. Rules under `[data-device="phone"]` and phone files.

**Decided unattended (reversible):** the surface instead of a list inside the panel; the words for the cross, "Close the list" (heard, not seen).

**Tests.** New: 1 (`phone-panels`): the cross, back and a track each close it, and a track is stored once. In real Chrome at 360 and 412 px. **Not heard here:** the library's tracks do not download on the test address (the store refuses it), so the row said "could not be downloaded"; with the live address they do. **Real calls:** none.

## Entry 40 - 2026-12-27 - P487: Visuals

**"Regenerate plan" asks first** (`PhoneVisuals.tsx`, D-1034, D-1077): "Make a new plan? The AI's choices are replaced. Your caption edits stay." The tap is caught on its way to the website's button; a yes lets one tap through, so today's own code runs, once. No, a pull down and Android's back spend nothing. A button that is switched off still says why, and asks nothing.

- **The rows,** each visual with its time and switch, the hook's row, and the texts for the post with Copy are today's panels in B3's rules, and were tried by touch.
- **Differs from the plan's row in 9.4:** Copy answers on its own button ("Copied", for two seconds), without a toast as well: one tap, one answer.

**A computer:** nothing. Phone files only.

**Tests.** New: 2 (`phone-panels`): No asks nothing of the AI and Yes asks once, and the next tap is asked about again; switched off. In real Chrome as an emulated phone, with the kept answer of the test server. **Real calls:** none.

## Entry 41 - 2026-12-27 - P488: Framing and cuts

**Tried by touch, no line needed.** B3's rules already dress both tabs. In real Chrome as an emulated phone, on an upright and a wide clip: Top, Middle and Bottom move the captions; the framing slider is 48 px high and follows a tap (a wide clip only); a cut's time goes there, "Keep this" and "Cut this" change the clip's length; "Remove filler words" switches; "Nothing to cut" is said where it is so.

- **Differs from the plan's words:** the slider's handle is Compose's thin one, 4 x 44 px in a bar 48 px high (D-1088, AP-25), not a round one of 28.
- **Not reached yet:** the parts of a short, which only a short from a list has: B8 opens those, and tries them.

**Tests.** `phone.spec.ts` holds both tabs at two sizes. `gate: ok`. **Real calls:** none.

## Entry 42 - 2026-12-27 - P488b: The brand kit on a phone

**One row, "Your brand", opens the person's colours, font and logo on a surface from the video down** (`PhoneBrand.tsx`, D-1096), so each choice is seen on the video as it is made. V6.10 put the form in the Style tab, where on a phone it would push voice, motion and music about 900 px down. This prompt is not in the plan: the founder asked for it in B5's pre-flight, because `brand_kit` is on in the live build.

- **The form is V6.10's own.** Rules appended to `brand.module.css` place it and give it a finger's sizes: 48 px for a colour, a name, a font and "Remove", 16 px letters in the field. The colour's square opens Android's own picker.
- **"Use my brand"** stands above the row, for the short that is open. **Settings** shows the same form, open.
- **On Free** the bar says "Your brand is exported on Creator." in place of "Saved"; the exports left stand under it. No price.
- **Tried with `brand_kit` on,** in a second build beside `dist-phone`: a colour by name and by code, a second one, a font, a logo, its corner, off for one short, removed; as Creator at 360 px and as Free at 412 px. A Creator's export of a wide clip carries the logo and the colour.

**A computer:** nothing. Rules under `[data-device="phone"]` and phone files. `dist-phone` still has `brand_kit` off: whether the app's build turns it on is asked at the end of B5.

**Decided unattended (reversible):** the row and the surface; the line in the bar in place of "Saved".

**Tests.** New: 2 (`phone-brand`): the row's place, both ways out, the bar's line on Free, on Creator and on a short without the brand. Type check and linter clean; `gate: ok`. **Real calls:** none. **Owed on the real phone:** Android's picker over the surface.

## Entry 43 - 2026-12-27 - P489: Messages, part 1

**A short message is never under a sheet and never over a button** (`PhoneSays.tsx`, D-1097). Three faults were there before: a message sent while a question was open lay under it, dimmed, and could not be tapped or read out; while a word was fixed, "“clips” hidden. Undo" lay on "Next word" and "Done"; and a tap on "Undo" there would have thrown away what was being typed.

- **Where it stands now:** 16 px over the bottom edge; over an open sheet; over the word's surface, also with the keyboard up; over the last lines of the work and export screens.
- **Said once:** one live region, there before the message.
- **Undo and Redo** in a message work from each of these places.
- **The message that asks to sign in** opens the phone's sheet, and the sheet goes by itself once signed in.

**Tried by touch** at 360 px: a word hidden, the next one opened, a keyboard's height taken away, Undo tapped with the field open (the field stays), a question opened over a message, an export begun under one.

**A computer:** nothing.

**Tests.** New: 5 (`phone-says`). Type check and linter clean; `gate: ok`. **Real calls:** none. **Owed on the real phone:** that a tap on Undo leaves the real keyboard up.

## Entry 44 - 2026-12-27 - P490: Messages, part 2

**Every card that says no says it in a phone's words, without an offer, and each was made to happen** (D-1098).

- **A phone that cannot run Offcut** gets "Offcut cannot run on this phone yet" and the reason, in the middle of the screen; an old Chrome is told to update. No form, no demo.
- **A used-up month** (`PhoneLimitNote.tsx`): "You have used this month's 3 free exports. They come back on 1 January.", as the sheet under Export and as a line after the last free export. No price, no pointer to a plan.
- **The stopped preview:** "Show the video again" in place of "Reload preview", in sight without scrolling.
- **Words:** a video that is too long or cannot be read is chosen again, no longer "dropped".

**Made to happen on the emulated phone, 360 x 740** (plan §15.5):

| What failed | What was seen |
|---|---|
| No WebGPU; little memory; an old Chrome | the page above, each with its reason |
| The phone's boot, or its screens, do not load | the page as for any phone, without form, demo or price |
| The captions service does not answer | "Offcut could not make captions"; "Try again" then brought the editor |
| Two sound tracks | the refusal as a sheet over Home |
| The preview's worker dies; a change fails | the card; its button brought the video back, and undid the change |
| The encoder fails for good | "The export stopped"; "Try again" then made the short |
| The screen lock is refused | the export ran to its end |
| Android's share refuses | "Save it, then share it from your gallery", Save in its place |
| The page is closed while it works on a clip | Home: "Offcut was closed while it worked. Start it again." |
| The page is closed during an export | Home: "Offcut was closed, and your video with it. Choose it again." |
| Three free exports are used | the question before the third, the line after it, the sheet at the fourth |

**Differs from the plan's words:** after an export that the page was closed over, Home asks for the video again (a single clip does not outlive its page), where §15.5 has "Start it again". The rows on the camera and the mail's link were tried in B3; the rest of §15.5 has no screen yet.

**A computer:** nothing.

**Tests.** New: 17 (`phone-refusals`). Type check and linter clean; `phone.spec.ts` passes at both sizes; `gate: ok`. **Real calls:** none.

## Entry 45 - 2026-12-27 - B5: the stutter's cause, and its cure

**The preview on the phone now plays at 30 pictures a second, evenly; it was about 25, unevenly** (D-1099, `phone-copy.ts`).

- **The cause,** found on the real phone by switching off one thing at a time: Chrome needs about 28 ms to read each picture that the phone's video hardware decoded, whatever its size. With the drawing that is over 50 ms for a picture that has 33. It was neither our drawing nor the preview's size (D-1091).
- **The cure:** while the phone has nothing else to do, the clip is written once as a small video in its memory, and a play reads that. Paused pictures and exports come from the clip itself.
- **Measured in turn on the Galaxy M13:** 31.5, 31.2 and 30.4 pictures a second against 24.9 and 24.5; 2, 3 and 10 uneven steps in 9 s against 60 and 64. A clip on its side 30.5, a 90-second clip 30.5. The colours are the same; the memory stays under its line (3,198 of 3,200 MB at the highest; 3,187 without a copy).

**Not cured yet:** a play started in the first seconds after the editor opens is as uneven as before past the part that is copied (after 2 s: 1.6 s of the clip; after 12 s: 13 s of it). HDR clips play as before. In some openings the page stands still for about 3 s just after the editor appears; that was so before, and its cause is not known.

**A computer:** nothing; no copy is made, tested. The export's files are untouched. `preview-job.ts` and `video-source.ts` left the gate's closed list, for added lines only.

**Tests.** New: 8 (`phone-copy`); the workers' 442 pass. Type check and linter clean; `phone.spec.ts` passes; `gate: ok`. **Real calls:** none.

## Entry 46 - 2026-12-27 - B5: the brand kit in the app's build, and the controls on the real phone

- **The brand kit is on in the app's own build** (`build:e2e:phone` in `package.json`), as it is on the live site; the founder's yes. The live site's list has both flags of its own: `brand_kit` is there, `phone` comes at the Close.
- **The controls of B5 were tried on the Galaxy M13** by the system's own touches (experiments.md): Stop takes 1.0 to 1.1 s in an export's first moments, up to 13 before; the keyboard stays up from word to word and after Undo in a message; the captions drag; the style cards have their pictures within 0.9 s; Android's colour window and back work over the brand surface.

**A computer:** nothing.

**Tests.** No new ones; `phone.spec.ts` passes on the new build; `gate: ok`. **Real calls:** none. **Memory:** with `te73-90s` on this build, 8 openings with an export begun: no crash, 3,082 MB at the highest (the line is 3,200); 3 exports after a reload: 3 of 3 got past the mix. **Owed:** two whole exports in one page. The phone's screen was turned off and locked as that check began; its export stood at "Getting ready" for the six minutes it was watched, on a hidden page. What such an export does once the phone is unlocked was not seen.

## Entry 47 - 2026-12-27 - B5: the small copy gives back its encoder during an export; B5 closes

- **While an export runs, the copying holds nothing** but the pictures it has written: its decoder, encoder and canvas are given back after 300 ms, and made again when the phone is free. Before, the encoder and canvas stayed.
- **Memory,** two 90-second videos made and exported in one page: 3,244 MB at the highest, 3,140 without the copy. All exports were finished, as fast as before. The founder accepts up to 3,250 MB for this case (3,200 before).
- **The founder watched the video play on their phone: "Smooth now".** That closes what they named after B3 and B4.

**Owed after B5:** an export while the phone is locked and unlocked again (a locked one stood still); the 3-second pause in some openings; a real HDR clip; the parts of a short (B8).

**A computer:** nothing.

**Tests.** `phone-copy` (8) now also checks that the encoder is given back and that no picture is lost over a pause; the workers' 442 pass; `phone.spec.ts` passes; `gate: ok`. **Real calls in B5:** none.

## Entry 48 - 2026-12-27 - P491: The account, and the bar over the plain pages

**The account is a screen of the app** (`PhoneAccount.tsx`): the email, "Your plan: Free" or "Creator", the month's exports, requests and stylings, when the period renews or ends, "Plans are managed on Offcut's website." without a link, Settings, Privacy, Terms, "Download my data", "Sign out", "Delete my account" with its question as a sheet, the safe answer first. Signed out it is the phone's own sign-in. No price, no way to pay.

- **A hole closed that no document named (D-1230):** after a phone screen failed to load, today's account page came back with both price buttons. They are left out there too. The test for it was seen red without the lines.
- **The bar** (`PhoneChrome.tsx`, D-1231) stands over the account, Settings, the legal pages and the sign-in's return. Back leads to where the person came from; from a page opened directly, to Home. Android's back does the same, but on the sign-in's return, where it leads to where the link was opened.
- **The pages slide** as the screens of `/app` do, begin at their top, and find their place on the way back. Settings' cards, the tables, the form for a new link and the brand's sign-in (now a sheet at the bottom edge) are fitted by appended rules. `SettingsPage`, `LegalPage` and `AuthCallbackPage` needed no line.
- **Bookkeeping:** this release's free numbers are D-1230 to D-1259 (plan, line 7): D-1170 to D-1199 collided with V6.11's. M3's last box is ticked: push 3 was made, its CI green.

**A computer:** nothing. A test holds that it still has both offers and the portal's button, and that they ask the server.

**Decided unattended (reversible):** past due says only "Your last payment did not go through."; after the download "Your file is ready. Your phone may ask where to save it.", true whatever is answered; the deletion's words speak of this phone. All words of `phoneWords.account` are on the ★ list.

**Tests.** New: 11 (`phone-account`) and 14 (`phone-chrome`); the phone's 210 pass; `phone.spec.ts` green at 360 and 412 px, with a new step: Home, account, the question, Terms, back twice, and the fixed word is still there. Pictures at both sizes. Type check and linter clean; `gate: ok`. **Real calls:** none. **Owed on the real phone:** the pages' slide, the download's question (P495).

## Entry 49 - 2026-12-27 - P492: No price anywhere

**On a phone no price can be reached,** in the app or in Chrome, but for the landing page in ordinary Chrome, which keeps its price cards. The guards stand where §15.2 has them: `UpgradePrompt`, `AllowanceOffers`, the price line of the sign-in form, and `Pricing` (inside the app only). `startCheckout` and `openBillingPortal` answer before anything is counted, asked or opened.

- **A source test** finds the files that read a price, however they write it, and holds them to the five that are guarded. Tried with a sixth file: red.
- **The walk** (`helpers/phone-states.ts`, three tests in `phone.spec.ts`): every page and its states inside the app, in ordinary Chrome, and in a visit whose phone screens failed to load; and six states around a finished clip. The price check now sees "/month", "/year", "Upgrade", "Buy", "Subscribe", and a price in two pieces.
- **Seen red** without the guards: the account and the sign-in in one build; the month used up on the long page, and the landing page inside the app, in another.
- **Found by it:** Settings names an anonymous event "Upgrade prompt". On a phone it says what the event means there (D-1233).
- **The landing page** in a phone's Chrome against `b328309`'s build, screen by screen at 360 and 412 px: its 464 elements have the same places, colours and words, but for one line, "Your browser can do this." The founder keeps it (D-1232). The rest is the same to the pixel, as far as Chrome is the same twice: either build against itself now and then differs on one screen too, unseen by the eye.
- **Cured on the way:** the phone's word list blanked "Checking your browser…" on the landing page too, and the page moved when the answer came. The app's own start hides that line by a rule now, and a test holds that no word of the landing page is laid over.

**Not reached in a browser, tested by itself:** the finished batch with shorts left out (`phone-batch-prices`); it takes minutes of real exports, and B8 walks it. A visit without phone screens takes no video on a phone, so it has no clip to walk around.

**To know:** the closed export files still count an "upgrade prompt shown" from a phone, where none is drawn.

**A computer:** nothing. The tests hold that both paying functions still ask the server there, and that the batch's offer is drawn.

**Tests.** New: 14 (`pricing-readers`), 4 (`phone-no-paying`), 2 (`phone-batch-prices`), 2 in `phone-overlay`, 6 in `phone.spec.ts`; the spec's other tests green on the same build. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 50 - 2026-12-27 - P493: Phone words everywhere

**No screen a phone can draw speaks of a computer any more:** no drop, click, press, browser, computer, tabs, keyboard. `phone-overlay.ts` has the last 30 or so entries, functions among them, for the screens of B7 and B8 too. The banned list is one file now (`phone-banned.ts`), read by both checks, and a little stricter than §12.5: "browser", "computer" and "reload" are out altogether.

- **The copy's test** (`phone-banned.test.ts`) reads every string and the source of every function in every copy file, with a link's flag on and off; a new copy file is met by itself. What a phone never draws is a list of seven, each with its reason; one that is no longer needed fails. Seen red first: 92 places in the two runs.
- **The drawn scan** goes with the price walk: every page and state inside the app and in a phone's Chrome, and six states around a finished clip. Red on the build before this prompt, green on this one.
- **Texts in lists (D-1234):** the legal sections are found by their heading and only the words that change are written; the rest is always the website's own. The section "YouTube links" keeps its words.
- **Found on the way, and cured:** the Privacy Policy and Settings told a phone to choose "On device" captions, which a phone does not have; the Refund Policy said that one cancels from the account page, which on a phone has no such button.
- **The box for a YouTube link** still stood on the long page of a phone, greyed out, with "Links work on Windows for now."; §8.9 says a phone never sees it. A rule in `phone-shell.css` leaves it out until P503 brings the phone's own page. The scan had read the page before the box arrived: it now waits until the words stand still, and that page's state asks for the box to be hidden (seen red).
- **Words copied when their file is imported:** looked for again over all of `web/src`, V6.10's files included: no new one is met before the boot.

**For CP B, the legal sentences** (today's · the phone's):

| Where | Today | On a phone |
|---|---|---|
| Terms, Your videos | "on your computer; when cloud captions are on, the sound of a clip is transcribed by our provider" | "on your phone; to make the captions, the sound of a video is transcribed by our provider" |
| Terms, Plans and payment | "The plans and prices are on the home page." | "The plans and their prices are on Offcut's website." |
| Privacy, Your video | "in your browser, on your computer, and keeps … in that browser's storage. You can remove them by clearing this site's data in your browser." | "on your phone, and keeps … in Chrome's storage on your phone. You can remove them by clearing this site's data in Chrome." |
| Privacy, Cloud captions | "When you are signed in and "Cloud" captions are on, which is the default for an account, the sound of each clip you drop is compressed in your browser and sent" | "On a phone, captions are written in the cloud, and you sign in for them. The sound of each video you choose is compressed on your phone and sent" |
| the same, the second paragraph | "Choose "On device" before you drop a clip, and nothing of that clip leaves your computer. Without an account, everything runs on your computer." | "On a phone, captions cannot be written without sending the sound." |
| Privacy, What we collect today | "a random id kept in your browser" | "a random id kept on your phone" |
| Privacy, Changes | "leaves your computer" | "leaves your phone" |
| Privacy, clips and stock video | "stay in this browser" · "from Pixabay to your browser" | "stay on this phone" · "from Pixabay to your phone" |
| Privacy, specific shorts | "when you press "Make shorts"" · "Stays in this browser." | "when you tap "Make shorts"" · "Stays on this phone." |
| Privacy, the brand | "kept in this browser only" | "kept on this phone only" |
| Refunds, Cancelling | "from your account page" | "from your account page on Offcut's website" |
| Settings, the sound's row | "The sound of a clip, compressed, when "Cloud" captions are on" · "Choose "On device" and nothing of the clip leaves" | "The sound of a video, compressed, to write its captions" · left out |

**For CP B, the ★ words beside today's:** "Free: 3 requests for shorts a month. Creator: 100." is "Shorts from a long video use your requests for the month. They come back on the 1st."; "After this one, exporting needs Creator or the start of next month." is "They come back on the 1st."; "Browser check" is "Phone check"; "The page was reloaded while new shorts were being chosen." is "Offcut was closed while new shorts were being chosen." And all of `phoneWords.account`, `usedUp`, `ask`, `signIn.captions` and `home.noCaptions`.

**Decided unattended (reversible):** every sentence of the two lists above; none changes who receives what (a test counts the names).

**A computer:** nothing. `phone-overlay.ts` is fetched by a phone's boot alone, and no old file changed.

**Tests.** New: 7 (`phone-banned`); the 253 of `copy/` and `ui/phone/` pass; `phone.spec.ts`: its seven walks and checks green on the last build; the path from Home to a short, at both sizes, on the build before the link box's rule (whole again in P494). Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 51 - 2026-12-27 - P494: Every control, tested on the emulated phone

**Every control of §9 that exists by now is reached by a finger at 360 px and answers its first tap.** `helpers/phone-controls.ts` walks them by name on a wide clip, in two halves: the video and the captions; style, visuals, framing, cuts and Settings. A row that fails is named and the next one is tried. `phone.spec.ts` has three new tests: the two halves, and a plan that comes late.

| §9 | Held by |
|---|---|
| 9.1 play, a tap on the video, the scrub bar tapped and dragged, one frame and held, a word tapped on the video, the captions dragged, a wide video dragged sideways, undo, redo | the walk |
| 9.1 saved, the counter, a blocker's words, the watermark's line, back, "Start over?", the account, Export | the path from Home; `phone-editor`, `phone-home` |
| 9.2 Follow playback, a word to its moment, leave, Done, Next word, Hide, Undo, Show, Restore, Change all, Add B-roll | the walk |
| 9.3 a style, the two switches of the look, voice, motion, music, the tracks and their two ways out, your own file, sound effects | the walk |
| D-1096 the brand's row: a colour, a font, a logo's file, away; "Use my brand" | the walk |
| 9.4 a visual's time and switch, Regenerate with its question, the post's texts; Try again and Use the AI plan | the walk; the late plan's test |
| 9.5 Top, Middle, Bottom; the framing slider; a cut's time, keep and cut; filler words | the walk |
| 9.7 the sign-in, the account, Settings' switch and Back to recommended, the plain pages; reasons of a control that is off; messages; cards | the walk, the path, the pages' walk; `tooltip-touch`, `phone-says`, `phone-refusals` |
| 9.8 the last free export, Save again, a refused clip, the preview's failure, a phone that cannot run Offcut | the walk around a clip; `phone-export`, `phone-home`, `phone-refusals` |

**Not walked here, with the reason:** the opening title's own row and the parts of a short need a short cut from a long video (B8); the B-roll rows and the clips' box are B7's; the sample is a download (`phone-home` holds its button).

**Differs from §9.2, as read:** a block's time button is not drawn. P483 took it away (AP-25: the words are one text), and a tap on a word goes to its moment, which the walk holds. The table says so now.

**Found:** nothing in the app had to be changed. What was red were the walk's own selectors, and a machine that another session was building on.

**A computer:** nothing; no file of the product changed.

**Tests.** The whole `phone.spec.ts` twice in a row on the emulated phone, 12 of 12 each time (5.4 minutes a run), the machine otherwise quiet. With another build running beside it the same steps took 5 to 10 times as long and some ran out of time: it is to be run alone. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 52 - 2026-12-28 - P495: On the real phone. M4

**B6's screens hold on the Galaxy M13 5G, by the system's own taps; no file of the product changed.** The person's own hands (`sheets/b6.html`, outside the repo, 23 rows, about 15 minutes) are **owed**; they hold nothing up.

| On the phone | Result |
|---|---|
| Home, the account, the question before a deletion, Terms, Privacy, Settings: width, 48 px, words, prices | nothing found, the spec's own four checks asked of the real page |
| Android's back over the question | closes the question only; the account stays |
| "Download my data" | Chrome asks "Choose where to download"; our line below it says the phone may ask; closed by back |
| The slide between pages | measured by frame: Home to the account about 0.4 s, longest frame 43 ms; back the other way, 29 ms |
| Every address of the price walk inside the test app (`com.offcut.app.debug`), top and end | no price, no way to pay, no word of a computer; `/` and an unknown address lead to Home |
| The landing page in the phone's ordinary Chrome | as today: $15 a month, $144 a year, "Your browser can do this." |
| One 30-second clip with real captions and a real plan, in the test app | Home to the editor 13 s after the choice; Stop asks and stops; the short ready 53 s after "Getting ready"; Android's sheet opened and closed; saved |
| The same clip played for 7 s while the screen was recorded | about 30 pictures a second, longest gap 83 ms, none over 100 |

"Delete my account" was not pressed to its end on the phone; that is held on the fake API (P491).

**Seen, not changed:** the provider wrote "$12 ,000" as two words with a gap, and the captions show it so. The same words reach a computer; it is not of this release.

**M4:** its lines are in the build plan. Three hold; the person's hands are owed; push 4 follows this entry.

**A computer, once on the last build** (`/`, `/app`, `/app/long`, the editor, one export, `/account` and `/settings` signed in as Free): as today, both prices and both buttons there, Checkout asks the server, no phone screen and no boot fetched. It does load the entry's own switch, `start-phone` and `phone-store` (880 bytes together): they decide that this is no phone, and stand in every entry of this build since P459.

**Tests.** No code changed, so none run again. `cargo deny check` passes; `gate: ok`. **Real calls:** one recording, captions and a plan, $0.004 (measured).

## Entry 53 - 2026-12-28 - The plan: paying from a phone, and the limit email (AP-27)

**Asked by the founder after B6:** how does somebody pay who has only a phone? As the plan stood, nobody could: P492 closes the checkout and the merchant's portal on every Android phone, in ordinary Chrome too. Creator is not on sale, so nobody has met it.

**Read on the web first** (§11.5 O, with the pages): an app may sell nothing and still say, without a link, that one upgrades on the website; outside the app one is free to write to people about it, by mail too; a button in the app that sends the link would be a forbidden way out of the app; Google's new programme for links to one's own site needs Google's billing built in, takes 10% of subscriptions, and does not cover India.

**Added, not built:** `/plans`, a page of the website for a phone's own browser, to pay and to cancel (P525b, P525c, batch B10b, before the package is finished); the limit email, once a month at most, with a link that needs no sign-in and a stop (P533b, P533c, batch B12, after the merge, the only one that may change the server). D-1235 to D-1243, §6.8c, §12.4, §14.1, §15.2, §17, §18, §19, M8b, M11.

**Found on the way:** the store's package claims every address of the site, so a link in a mail would have opened the app (D-1237).

**A computer:** nothing; no code changed. **Tests:** none, documents only; `gate: ok`. **Real calls:** none.

## Entry 54 - 2026-12-28 - P496: The asset box, the rows, the Stock tab

**The website's B-roll picker is a phone's sheet now.** As tall as the room under the bar in each of its steps, it comes up from the edge; its title is read whole and stays on top with the way out; the box has two clips side by side at 360 px, each with a 48 px cross; the search field is 48 px high with 16 px letters and stands above the keyboard; the clip's part, its start, its fit and Add stand under each other. Only appended blocks in `broll.module.css` and `editor.module.css`; no component changed.

- **Found, and cured on a phone (D-1244):** coming back from Android's file chooser without a file closed the whole picker. The test was red first. On a computer the same happens today; it is reported, not changed.
- **Words ★ for CP B, today's beside the phone's:** "This video is larger than 4K. Export it in 4K or smaller first." is "This video is larger than 4K. Use one filmed in 4K or smaller."; "This video is HDR. Export it as SDR first." is "This video is HDR. Use one filmed without HDR."
- The dialog in Settings that asks for the sign-in uses the same head: looked at again at both sizes, in order.

**Walked by touch** at 360 x 740 and 412 x 915, with a stand-in for Pixabay: two clips added; the chooser left without a file; a start chosen and Add; a clip that is in use asked about, kept, another deleted; a search with the keyboard up (the field at 275 to 323 of 440 px); a result taken. Nothing wider than the screen, nothing under 48 px, no text under 13 px (measured).

**M4:** push 4's line is ticked: CI run 52160285167 was green.

**A computer:** nothing. The styles stand under the phone's mark, the words are laid over by a phone's boot alone.

**Tests.** New: 3 (`stay-open`); with the six older files around it 60 pass. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 55 - 2026-12-28 - P497: The button and the watched moment

**"Here" is the word being said right now.** `usecases/broll-at-time.ts` stops the video, takes the last played word that began (the first one before any did), and hands it to today's `brollHere`, which offers that word's part of its sentence. `PhoneBrollButton.tsx` is a plus and the word "B-roll"; it is put into its place under the video in P498.

- **Every tap has an answer (D-1245):** the picker, or a message: one of the six reasons, "Move back into the video." on the end card, "That did not work. Try again." when nobody can say now. During an export it is off, with the reason the other controls give. Two quick taps are one.
- **Cut words are passed over,** hidden ones are not: a hidden word is a moment of the video.
- **Before the first word** the first clause is taken, as the plan says. With an opening title that is often "Too close to the start."; looked at in P498.
- **Words ★ for CP B:** "B-roll"; "Move back into the video."

**A computer:** nothing; no file it loads was changed. No closed file was touched.

**Tests.** New: 33 (22 for the moment, 11 for the button); the copy's word scan passes. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 56 - 2026-12-28 - P498: The picker's one mount

**"B-roll" stands under the video, always, and one tap on it opens Stock or My clips over the words being said.** `PhoneEditor` mounts the one picker of a phone, over whatever tab is open; its code is fetched when it first opens. In phone mode the two old mounts draw nothing.

- **Four ways in, one picker:** the button, "Add B-roll" on a word, "Change" on a row, a suggestion's "Find a clip on Pixabay". The first two begin with the two large choices, the third on its clip, the last on Stock with its search made.
- **Between Stock and My clips** one tap leads, without closing (D-1246). The field starts with the word being said; nothing is searched by itself.
- **Old file, added lines only:** `BrollPicker.tsx`: two imports' lines, the phone's part as `lazy`, three lines in `Sources`, one in `BrollPicker()`, the new export.
- **Looked at (P497's question):** right after opening the recorded 30-second clip, a tap on the button opens the picker for the first sentence; no refusal. With an opening title the answer can still be "Too close to the start."
- **Words ★ for CP B:** "Stock", "Free clips to search", "My clips", "From your phone".

**Walked by touch** at both sizes with a stand-in for Pixabay: the button at the start and while the video played (it stops, the time and the words agree); Stock, a search, My clips, back to what was found. Nothing wider than the screen, nothing under 48 px, no text under 13 px in the picker (measured). Android's back over the native dialog is for the real phone (P502).

**A computer:** the two old mounts draw the picker with today's tabs, and the phone's file is not asked for (tested).

**Tests.** New: 6 (`phone-broll`); the older files around the picker, the rows, the transport and the editor pass (52). Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 57 - 2026-12-28 - P499: Timings

**A B-roll's start and end can be moved one word at a time, before it is placed and after.** The picker's second step shows "From" and "To" with their words, two arrows each, and the length in seconds. A range that does not fit says why right there, and nothing of the video, undo or redo has changed.

- **A new one** asks the scene after each step; only the newest answer counts, and "Add" is off while there is no room.
- **A placed one** is written, the scene is asked where everything stands, and a range that is refused, or that would move a neighbour, is written back. Words and clip together are one step to undo.
- **Differs from the plan (D-1247):** the step is a file of the phone's instead of lines in `done`; one more answer, `failed`; how the length is reckoned; the sentence for `too_many`.
- **Old files, added lines only:** `BrollPicker.tsx` (the lazy file, three lines in `Start`), `broll.module.css` (the title keeps two lines there, so the arrows stay under the thumb).
- **Words ★ for CP B:** "From", "To", "4.2 seconds"; for a screen reader "Start one word earlier", "Start one word later", "End one word earlier", "End one word later"; "There is B-roll here already, or this video has all it can hold." (today: "... or the short has the 12 it can hold.").

**Walked by touch** with the real scene at 360 x 740 and 412 x 915: timed, added, a second one beside it; the first one stretched over the second is refused by "Done", and one word less is taken. No scrolling to the arrows, the reason or the button; nothing under 48 px. The length is the scene's: eleven words with other visuals on them left 0.8 seconds.

**Tests.** New: 28 (`retime-broll`, over the real update queue, history and undo) and 14 (`phone-broll-timing`); the picker's older tests pass. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 58 - 2026-12-28 - P500: Changing one later, and the words

**Each B-roll in the Visuals tab says "0:12 to 0:16", and one tap on it changes everything about it:** its words, how it fills the frame, its clip, or removes it. A tab without B-roll has "Add B-roll".

- **The row's sheet** is the timing of P499 with "Change clip", "Remove" and "Done". The row's three small buttons are gone on a phone. The sheet is gone before the picker opens; a row that disappears takes its sheet with it (D-1248).
- **Old files, added lines only:** `BrollRows.tsx` (two lazy files, a block in the row, one before the empty answer), `broll.module.css` (two lines of a row's words, the three buttons).
- **Suggestions:** their row was drawn with the real styles in its place and looks right. Nothing was switched on.

**Words ★ for CP B, all of B7, today's beside the phone's:**

| Where | Today | On a phone |
|---|---|---|
| Under the video | none | "B-roll"; on the end card "Move back into the video." |
| The picker's first step | "My clips", "Stock" | "Stock" ("Free clips to search"), "My clips" ("From your phone") |
| The timing | none | "From", "To", "4.2 seconds"; read out: "Start one word earlier", "... later", "End one word earlier", "... later" |
| No room | "There is B-roll here already, or the short has the 12 it can hold." | "There is B-roll here already, or this video has all it can hold." |
| A row | "Change", "Fill the frame" / "Show the whole picture", "Remove" | "0:12 to 0:16", "Edit"; in the sheet "Change clip", the two fits, "Remove", "Done" |
| The empty tab | nothing | "Add B-roll" |
| A file over 4K | "This video is larger than 4K. Export it in 4K or smaller first." | "This video is larger than 4K. Use one filmed in 4K or smaller." |
| An HDR file | "This video is HDR. Export it as SDR first." | "This video is HDR. Use one filmed without HDR." |

**Walked by touch** with the real scene at both sizes: the empty tab, a row, words moved, the fit, another clip, removed, undone; the back count and the page under the sheet are right after each. Nothing under 48 px, nothing wider than the screen.

**Tests.** New: 9 (`phone-broll-row`); the older tests of the rows, the suggestions, the picker and the words (the scan for banned words too) pass. Type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 59 - 2026-12-28 - P501: TE-80: B-roll on the real phone, first part

**Stock, a large download, both own clips and an export with two B-rolls work on the real phone. Four, eight and the preview over a B-roll are owed: the phone locked itself in the night.** All numbers are in `experiments.md`, TE-80.

- **Searches:** five real ones, 0.6 to 1.2 seconds. A 39 MB clip comes in 22 seconds; Cancel answers at once; its loop plays without a dropped picture.
- **The own clip in 4K cannot be played by this phone,** and the picker gave an untrue reason. It now says **"This clip is too large for B-roll on a phone. Use one filmed in 1080p."** ★ (this replaces the 4K row of Entry 58's table). In 1080p it is taken in 2.5 seconds (D-1249).
- **Found and cured:** a chosen clip's download, its Cancel and its failure stood above the results, out of sight. On a phone they now stand at the bottom of the screen.
- **Exports:** none 177 s (the first after opening), two 138 s; nothing missing in either; the frames were looked at.
- **Owed:** the exports with four and eight, none again, the preview's smoothness, and with it whether P501b is needed. Nothing here says that they work.

**Decided unattended (reversible):** committed with what is proven, so that the night goes on without the phone.

**Tests.** New: 3 (`phone-hevc`, `asset.worker.phone`): refused only where the hardware says no, Full HD and a computer never asked, the phone's own words. The picker's, the box's and the words' older tests pass. Type check and linter clean. **Real calls:** none to the AI; five searches at Pixabay with the founder's yes.

## Entry 60 - 2026-12-28 - P502: B-roll tested from the button to the finished file; push 5

**The whole B-roll path is in the phone's spec, green twice in a row, and it found one fault, which is cured. The same path by hand on the real phone is owed: the phone is locked.**

- **`phone.spec.ts` has 13 tests now.** The new one, at 360 px and by touch: the video plays, "B-roll" stops it and opens the picker for the words being said; Stock is asked only after "Search"; Add; the row's times; its words moved; a refusal inside the sheet with Undo and Redo exactly as they were; an own clip from a word's sheet; "Change clip"; "Remove"; the end card's message; the button off during an export; and in the saved file every frame of the B-roll stands where its row says, in one piece, the speaker before and after, nothing of the removed one.
- **Found and cured (D-1250):** the browser's back left the editor and kept the picker open over Home. Android may well close the dialog by itself, but that was assumed and could not be tried on a locked phone. The picker is now registered like every other sheet; the spec and a unit test hold it.
- **Seen, and right as it is:** words pushed to the very beginning are taken and shown from 0:02, the earliest place the scene gives; the row says 0:02.
- **A computer** (`b7-computer.mjs`, signed in as Free): the old picker with its two tabs, a clip added, the row's three small buttons and no times, "Change", "Done", the export downloaded, prices and buttons as today; no phone screen was asked for.
- **For the founder's hands:** `sheets/b7.html`. Its first question stands alone until it is answered.

**M5:** the spec's path and §9.4's rows: green. The phone's line and the founder's hands: owed.

**Owed:** the walk in the test app (one stock, one own, re-timed, changed, one removed, exported, saved, looked at); P501's second part.

**Tests.** New: 1 in the browser, 1 for back. 73 in the 7 files around the picker pass; type check and linter clean; `gate: ok`. **Real calls:** none.

## Entry 61 - 2026-12-28 - P501b: B-roll plays smoothly on a phone; TE-80 and M5 done

**The owed half of B7 is done on the real phone: exports with four and eight B-rolls work, the preview over a B-roll was clearly worse than beside it and is cured, and the whole path was walked in the installed test app.** All numbers are in `experiments.md`, TE-80.

- **Exports:** the 80-second short with none 181 s, with four 136 s, with eight 136 s; nothing missing in any; every B-roll found in the files where its row says. No limit is needed.
- **The preview before:** 18 to 22 pictures a second over a B-roll, pauses up to 261 ms; 26 to 27 without one.
- **The cure (D-1251), for phones only, with the founder's yes:** while nothing plays, the seconds a B-roll shows are written once as a small copy in memory, the way the preview already does it with the video itself (D-1099). A play reads the copy; the paused picture and every export read the clip. **After: 26 to 30 pictures a second, the longest pause 99 ms.** In about the first minute after a video is opened its copies are not ready yet, and it plays as before (22).
- **What it costs:** at most about 130 MB more while exporting; the time of an export stays.
- **A computer** makes no copy: `copyFor` does nothing there, which a test holds.
- **The walk in the test app,** by the system's own touches: a word's sheet to the picker; Android's back closes only the picker, from both steps; one real search; an own 1080p clip by Android's chooser (3.2 s); words moved; a refusal inside the sheet ("Too close to the start.") with the row untouched; "Change clip"; "Remove", Undo, "Remove"; the export; Save with Chrome's own question.

**Seen, not changed:**
- For about 4 seconds after Undo, its message covers the lowest row of the Visuals tab on this phone; a tap there closes the message. It is so for every message of the phone.
- Once, at the very first use, a touch on "Add B-roll" while the keyboard was rising did nothing. It did not happen again in ten tries, also after a fresh start; most likely the test's touch missed the moving button.
- Between two B-rolls whose words leave a gap, the speaker shows for a moment (0.23 s).

**M5:** all lines ticked. The person's own hands (`sheets/b7.html`) are owed; they hold nothing up.

**Tests.** New: 7 (`phone-broll-copy`): only the seconds shown and one more, once, one after the other, never beside a play or a call, let go in the middle, none on a computer. The 201 tests of `workers/render` and `render.worker` pass; `phone.spec.ts` 13 of 13, then 12 of 13: "the captions dragged up; undo" failed. Found: Chrome makes no click of a tap that follows a drag within about 0.1 s (the touch reaches the button, no click follows; measured on this build only); from 0.1 s on 0 of 120 were lost, and no hand is quicker. The spec's finger (`helpers/phone-controls.ts`) now waits 0.2 s after a drag, nothing it checks has changed: that test 20 of 20, the other control test green; a computer behaves as before in the real browser (`b7-computer.mjs`: old picker, one B-roll, the export downloaded); type check and linter clean; `gate: ok`. **Real calls:** none to the AI; stock searches at Pixabay with the founder's yes.

## Entry 62 - 2026-12-28 - P503: the long video's page on a phone

**A long video goes from Home to its list of shorts on the phone's own page, and the phone stays awake until the list is there.** Batch B8 begins.

- **`PhoneLongPage.tsx`:** the video's picture and length, then one screen at a time: the gate with Start at the thumb, the two bars, the choosing, the page's own problems with one way on, no shorts, the list. The screens are the website's, laid flat on the page with buttons as wide as the screen; they are restyled only under `[data-phone-long]`.
- **Awake (D-1038):** the lock was let go of after the transcript. `keepAwake(signal)` takes it again for the three later stages, on a phone only, never after a stop. The page holds it while more shorts are asked for or one is made again, the editor while a short is being prepared.
- **An empty page leads to Home (D-1252);** after Cancel, Home shows its normal start and no empty box, which is what the first picture showed.
- **The question first (D-1253):** the waiting screen had it under nine screens of transcript.
- The page's name in the bar is "Your long video". The rule that hid the link box on a phone is gone: nothing draws one any more.

**Measured on the emulated phone** (360 x 740, real workers, answers from the fake server): a 12-minute video chosen on Home, six shorts ready after 42 seconds, on this computer.

**Tests.** New: 32: the lock held through each stage and free after a pause, a failure, no speech, Cancel and the wait for the wish; every screen of the page by its state; Home's place. The pipeline's older tests pass unchanged. Type check and linter clean; pictures at 360 and 412 px. The phone's spec with these states runs in P509. **Real calls:** none.

## Entry 63 - 2026-12-28 - P504: what do you want from this video, on a phone

**The card with its three choices, the controls and the typed line is a phone's now: whole rows to tap, fields 48 px high in pairs, one wide "Make shorts".**

- **A time can be typed (D-1049):** "2:10" needs a ":", which a phone's number keys do not have. From and To ask for the text keys on a phone; the seconds field keeps the number keys. On a computer nothing changes.
- **What the typed line was read as** stands under it, each with a cross that is 48 px wide.
- "Exact" gives the length a row of its own, for its box of seconds.
- The words are today's; the styles hold only under `[data-phone-long]`, so the list's "Ask for more shorts" card has them too.

**Tests.** New: 3 (the keys on a phone and on a computer, "2:10" typed key by key). The older tests of the card and of the list's card (102) pass unchanged. Pictures at 360 and 412 px: nothing wider than the screen, nothing to tap under 48 px, no field under 16 px. Type check and linter clean. **Real calls:** none.

## Entry 64 - 2026-12-28 - P505: the list of shorts on a phone

**Each short is one card: its poster beside its title, length and reason, then Open, Delete and Keep. "Start over" asks first.**

- **The list:** Open is a quiet button on a phone, so that the only violet one is "Export kept shorts". A deleted short stands without a surface, with Restore.
- **"Ask for more shorts", "Pick a short yourself", "Best moments without AI"** slide sideways in one row, so that the first short is on the first screen; while one of their cards is open the row steps aside.
- **"Start over?" (D-1077):** the tap is caught on its way to the website's button (one attribute line in `ShortsPage.tsx`, `data-testid="shorts-start-over"`); "Start over" lets it through once, so today's own code runs, also while shorts are still being made. ★ "This list of shorts closes. Save the ones you want to keep first." / "Start over" / "Keep the list".
- **Found and cured:** after "Start over" on a page that had been loaded again, Home kept its empty place (D-1252 was told by what the page had seen; the long page now says it itself).

**Tests.** New: 4 (No keeps the list; Yes runs the old code once; also in the middle of the work; every other tap goes through). The list's, the card's and the intake's older tests pass. Pictures at 360 and 412 px; type check and linter clean. **Real calls:** none.

## Entry 65 - 2026-12-28 - P506: a short picked by hand, on a phone

**A person finds a place in the transcript, taps the first and the last word, and gets that short, with no request to the AI.**

- The transcript has a box of its own over half the screen, so that the title and "Make this short" stay near; an open sentence shows its words 48 px high, and what is chosen is dark on off-white, as a spoken caption word is.
- From and To stand side by side and take the text keys (":"), as in P504.
- **Walked on the emulated phone:** a word searched (9 places), one of them opened, a first and a last word chosen (1:33 to 1:57, 23 s), a title, "Make this short": the seventh short stands in the list.

**Tests.** New: 2 (the picker's keys on a phone and on a computer). The picker's 20 older tests pass. Pictures at 360 and 412 px: nothing to tap under 48 px. Type check and linter clean. **Real calls:** none.

## Entry 66 - 2026-12-28 - P507: kept shorts reach the gallery, one tap each

**"Export kept shorts" on a phone makes one short after the other on a screen of its own and waits at each for Save or Share. A video that has to be chosen again is asked for in the phone's own way.**

- While something is kept, one button stands at the bottom of the list, with Free's count under it; for Creator also "Faster: 720p", except on a phone that makes 720p anyway.
- The screen shows the short's picture, "Short 2 of 5", how far it is, and Cancel. When it is ready: **Save to phone** (and on to the next), **Share** (stays, so the same short can also be saved), or "Skip this short". At the end it says how many were saved, how many could not be made ("Try again"), and that the month's exports are used up, with no price.
- Cancel and Android's back ask "Stop here?" first. The screen is kept awake meanwhile.
- No folder is ever asked for on a phone (`canChooseFolder()`); a computer keeps its folder, its bar and its words.
- **Fault of P503 found and mended:** "Continue your video" showed the page and left for Home at once. The website's code lets go of its mark a moment before the video's stage is set, and the page read that moment as "nothing here". The video's id decides now.
- The same video again (after Offcut was closed in the middle): the website's frame to drop into is one button at the thumb, "Choose the video".

**Walked on the emulated phone:** two of six kept, Free with 3 left: the question, the first saved after 30 s as a 10 MB file, the second skipped, "1 short saved", 1 left. A stop while one is made: closed after 0.9 s. A wrong file refused, the right one goes on. A piece picked by hand asks for the video, takes it, and is the seventh card.

**Tests.** New: 11 on the screen, 1 on the folder, 1 on "Continue". The older tests of every changed file pass (batch, deliveries, folder, bar, Home, export screen, words). Pictures at 360 and 412 px: nothing too wide, too small or out of reach. **Real calls:** none.

## Entry 67 - 2026-12-28 - P508: a short from the list, in the editor

**A short opens from the list in about two seconds, is changed, exported, and the list is one step back, with no question. The parts were built in B4 to B7; this prompt walked them together and found nothing to mend.**

- **Parts:** "Remove part" and "Restore part" answer the first tap; a part taken out is still out when the short is opened again.
- **Back:** the arrow and Android's back both lead to the list; what was changed is saved.
- **The hook title's own row** (open since B5, because only a short out of a long video has one) goes off and on.
- **B-roll where two parts meet:** a range that runs over the join is shown on its longer side, by the rule of V6.8, and the row says the true times (asked for "everything … read", shown 0:08 to 0:11). One word before the join alone has no room and is refused: "This is where two moments meet. Choose words on one side." Nothing changes then.
- **Its export** has the same screen as any other, and Done leads back to the short.

**Tests.** `phone.spec.ts` grew by one walk over all of this (53 s, green), with its steps in `helpers/phone-long.ts`. Pictures of the five panels at 360 and 412 px: nothing too wide or too small to tap. No file of the product changed. **Real calls:** none.

## Entry 68 - 2026-12-28 - P509: the long path, tested

**`phone.spec.ts` now walks a long video from Home to the gallery, with every screen on the way held to the four checks: width, size, words, prices.**

- **The walk:** a 12-minute video from Home to its gate; at work, back to Home, where no other video is taken ("Record" and "Choose a video" rest, a file that comes late is left) and "Continue" leads back; the wish typed in one line ("3 shorts under 30 seconds from 2:10 to 9:00") fills the boxes, and three shorts come; a fourth picked by hand from two sentences; two kept, Free asked once for both, one saved and one shared; Home with the list's card; then a short clip, and Home with the clip's card, which leads back to it.
- **The word scan** leaves out what the person said in the long page's sentences and in the picker, as it does for captions.
- **The other rows of the list, by the finger, with pictures:** Delete and Restore, a label taken away, "Ask for more" with its one request (nothing new found is said), "Best moments without AI" (6 to 8 shorts, no request), "I will pick them myself" (an empty list that says what to do, no request).

**Tests.** The whole spec once, one test after the other: 15 of 15 green in 10 minutes, on a computer another session was using too. Type check and linter clean. No file of the product changed. **Real calls:** none.

## Entry 69 - 2026-12-28 - P510: the long path against the real services; the phone is owed

**A long video went through the real caption service and the real AI on the emulated phone. The real phone was not at hand: the founder said "Not today, push without it", so its line of M6 stays open and is done at the start of B9.**

- **Measured on this computer** (an emulated phone, a test video of 5:48, the local server): the gate, then sound, captions and choice in 30 s, the first short ready after 49 s, all five after 71 s. A phone will be slower; its own numbers go into G-15's table when they are measured.
- Every title and reason came from the video, each short is 21 to 35 s in two or three parts.
- **Not run, and owed:** the same walk on the Galaxy M13 (times, memory while several shorts are prepared, heat, two kept shorts in the gallery), and once by the founder's hand with a video of their own through Android's real chooser. If the page runs out of memory there, the founder has already said "Fix it, phones only".

**Tests.** None new; no file of the product changed. **Real calls:** 5 caption requests, 1 for the shorts, 5 plans, together $0.022; about $0.05 of the release's $0.50 so far.

## Entry 70 - 2026-12-28 - P510b: the long path on the real phone, and "Save short 1 again"

**The long path ran on the Galaxy M13, first by Claude's touches with the kit's video, then by the founder's hand with a video of about 20 minutes of their own through Android's real chooser. The page never came near the end of its memory, so the change of `prepare-shorts.ts` the founder had allowed is not made.**

- **The kit's video (5:48; caption service and AI answered from recordings):** from Start 37 s to the first short, 58 s to all five; at most 1,045 MB. Two kept shorts (31 s and 26 s) in 52 s and 43 s, saved, at most 1,199 MB. A short opens in 1.2 s; a part goes out and in; Back leads to the list. 33.6 to 36.3 °C.
- **The founder's video (real services):** from Start 116 s to the first short; seven shorts; three exports of 68, 99 and 59 s; at most 1,282 MB; 36.3 to 34.8 °C. No time for all seven: shorts are prepared only while none is open (V6.4's rule, F-5 A), and the founder opened each as it came.
- **Fixed: a kept short was lost when Chrome's own question "Choose where to download" was cancelled.** The screen went on and counted it as saved. Now "Save short 1 again" stands below while the next one is made, and at the end (D-1256). Proven on the phone: cancelled, tapped, the file was there.
- **The founder's word:** "Adding B rolls is not working. Everything is fine, probably. The 20-minute videos are also rendering quickly." Of the sheet's 12 lines 2 were marked good and 10 were not answered; those are not counted as good.
- **The B-roll search failed because of the test server, not the app:** Claude had started it without Pixabay's key, so all 14 searches were answered 503, and the panel said "The search got no answer. Tap Search again. Your own clips work." Nothing in the product changed for it. **Owed:** a stock clip added in a short on the phone, with the key; and the typed wish by touch there.

**Tests.** One new: the last short saved can be saved again, while the next is made and at the end. The phone's export tests and the words' tests (72), the type check and the linter are green. **Real calls:** the founder's own video, $0.035 by the ledger; about $0.09 of the release's $0.50 so far.

## Entry 71 - 2026-12-28 - P510c: filler words leave by themselves, on every device

**The founder: "by default, every unnecessary pause and filler word should be trimmed … Also the SFX", then: "make it really cut … don't go overboard, don't cut unnecessarily, otherwise the videos will feel very rushed". Music, sound effects and the cutting of pauses were on for every new video already. The filler switch started off, and on would have changed little: in the eight clips on the founder's phone no plan held a single filler cut.**

- **"Remove filler words" starts on** for every new clip and every new short, on a phone and on the website (their answer; an exception to "a computer sees nothing new"). Turned off once, the next video starts with it off, as with music ("Keep remembering"); "Back to recommended" turns it on again. A clip made before keeps its own.
- **It really cuts** (`offcut-plan/src/fillers.rs`): beside what the AI names, "um", "uh", "er", "hmm" as they are written, and "you know" and "I mean" only where the transcript sets them apart on both sides. In the founder's talk of 4,560 words that is 22 of 63 "you know". "As you know", "ER", "5 um" and "Hmm?" stay. It works without the AI too.
- **Gently:** of the pauses beside a filler 350 ms stay; a pause the plan marks as meant is not touched; two joins are never nearer than 1.5 s; at most a tenth of a clip; and a filler with no quiet beside it stays, so no word is clipped. A pause cut beside a filler gives way to it, and is back when the filler is kept.
- **Instead of new words to the AI,** which the founder had been offered: the fixed rule is free, gives the same answer every time, and leaves the prompt and the server as they are.
- **Proven on a real recording** (60 s, fillers spoken on purpose; real captions and AI): the first "um" left with the hesitation around it, 1.8 s; the exported file, captioned again, reads "So what to talk about pricing?" where the recording reads "So... um What to talk about pricing?". The second "um" runs into the next word and stayed; the pause before it was shortened. In a second run the AI named no filler, and the rule cut the same "um".
- **The limit, said plainly:** the caption service wrote down 2 of the fillers spoken there. One it leaves out cannot be cut.

**Tests.** 9 new for the rule, 6 for the start and the memory; the plan crate's and the page engine's whole suites, clippy, the type check, the linter, and 320 tests of the pages touched: green. Not run: the browser suites; with the switch on their clips may lose a filler, which M7's run will show. **Real calls:** five short clips captioned and planned, $0.021 by the ledger; about $0.11 of the release's $0.50 so far.

## Entry 72 - 2026-12-28 - P510d: a stock clip in a short, on the real phone

**The B-roll the founder could not add on 28 December works once the test server has Pixabay's key. Nothing in the product changed.** The founder asked Claude to do it for them, in the first of their own seven shorts, by touch on the Galaxy M13.

- **The walk:** "+ B-roll", Stock, a search (12 clips in 1.0 s), a clip chosen (on the phone 5.9 s later), "Add", played, exported (25 s of video, ready 50 s after the tap), Chrome's box answered, the file saved. At most 1,009 MB; 32.3 °C at the end.
- **The saved file, looked at:** the clip stands from 2.00 to 3.37 s, fills the frame, and the captions run over it in step with the preview. 720 by 1280, 30 frames a second, -14.5 LUFS.
- **Why 1.4 s for a sentence of fourteen words:** the opening title comes first, and a clip never runs over a cut. The panel says "1.4 seconds" before "Add", and its heading still names the whole sentence.
- **Seen, not changed:** the search box starts with a word of the sentence ("conviction"), and has no button that empties it. Who types without deleting that word first searches for both, and gets "Nothing found. Try simpler words."
- **Still owed for M6:** the typed wish by touch. It needs a new long video on the phone, which would very probably replace the founder's seven shorts, so it waits for their word.

**Tests.** None new; no code changed. **Real calls:** no AI and no captions; stock searches only, which are free.

## Entry 73 - 2026-12-29 - P510e: two old browser tests follow the filler switch

**P510c turned "Remove filler words" on for every new video, as the founder asked. Two older browser tests still expected it off. They were not run then, and CI does not run them, so nobody saw them fail.**

- **Seen red first,** on a fresh flags build, and for that reason alone: `cuts-list.spec.ts` read the switch as on where it expected off; `cuts_applied.spec.ts`, "prompt v3", found the words cut already there.
- **Repaired, not weakened** (D-1258). The first expects the switch on, and off after a click. The second now shows more than before: the words cut is there without a click, gone when the switch goes off, back when it is on again. The rest of both files is as it was.
- **The filler code itself needed nothing.**
- **The phone's spec, whole, for the first time since P510c:** 17 of 17, 13.6 minutes, on the build that has the change.
- **A tool:** the kit's `b9-suites.sh` runs an older suite only on servers it started itself. The other worktree uses the same ports, and Playwright would silently have tested its build.
- **The real phone was not on the cable** when the night began, so the typed wish by touch (M6's last open line) is still owed.

**A computer:** sees nothing new; only tests changed.

**The gate:** eight `ALLOW` rows and the two files in `ADDITIVE`, all with D-1258. **Tests.** The two repaired tests green, 2 of 2. **Real calls:** none.

## Entry 74 - 2026-12-29 - P511: the engine reads a video of up to 5 minutes

**The first of the engine's 8 lines. A short's list of parts is still made with at most 90 seconds, everywhere. Reading one back now accepts up to 5 minutes, so one video can be stored, opened and exported by the code that does it for shorts.**

- **New:** `ONE_VIDEO_MAX`, 300,000 ms, in a file of its own. `Assembly::with_limit` is `from_parts` with the limit as a value; `from_parts` itself is untouched.
- **Engine line 1** (D-1017): reading an `Assembly` calls `with_limit` with that limit. A comment there says that the length is the one exception.
- **Order kept:** the test "a short is read as it was made", at 2, 15,000, 60,000, 89,999 and 90,000 ms in one part and in two, was written first and was green on the unchanged line. Then the line was changed.
- **The two copies cannot drift apart:** one test runs both over 16 lists of parts, every kind of refusal among them, and wants the same answer.
- **The edge:** 90,001 and 300,000 ms are read, 300,001 is refused; `from_parts` still refuses 90,001. The text of that refusal still says 90,000; nobody sees it (D-1017).
- **Changed test line,** the first of the two that are named: the refusal on read is now tried at 300,001.
- **Differences from the plan:** none.

**A computer:** nothing new. It makes no video longer than 90 seconds, and what it reads at or below that is read as before.

**The gate:** two `ALLOW` rows with D-1017. **Tests.** 3 new; the whole crate, 230 tests, and clippy: green. **Real calls:** none.

## Entry 75 - 2026-12-29 - P512: a longer video may hold more

**Engine lines 2 to 8. A clip of 90 seconds holds exactly what it held: 12 keywords, 4 punch words, 12 B-rolls. One video of 5 minutes holds four times that. What a video has once, such as its title and its end card, it has once at any length.**

- **Written first, green on the unchanged lines:** 16 keywords and 11 punch words on a talk that ends at 88,000, 89,999 and 90,000 ms (12 and 4 stay, 11 are over); 14 B-rolls by hand on a program of 88 and 90 seconds, each with and without an end card (12 stay, 2 are refused, a fifteenth finds no room). Then the seven lines were changed, and the answers are the same.
- **The other side:** the B-roll count doubles at 90,001 ms of program. It reads where the end card comes, not the whole length, so a computer's 90-second clip with an end card still holds 12.
- **A difference from the plan** (D-1259, decided unattended). The plan counted the text limits twice from 90,001 ms of speech, and said no other old test would notice. Seven did: they check a clip's limits on a made-up talk of 105 seconds. Old tests are not changed, so the added helper gives way: twice from 112.5 seconds on. No clip and no short is that long. One video with 90 to 112.5 seconds of speech keeps one clip's limits; B10's join of the AI's sections has to know it.
- **Above that, never fewer units than sections of the AI's plan:** checked for every millisecond from 112,501 to 300,000.
- **Changed test line,** the second and last that is named: `punch_rule(items, 1, …)`.

**A computer:** nothing new. No clip and no short passes 90 seconds, so every factor is 1.

**The gate:** eight `ALLOW` rows with D-1017 (seven engine lines, one test line). **Tests.** 6 new; both crates whole, 1,060 tests, and clippy: green. **Real calls:** none.

## Entry 76 - 2026-12-29 - P513: the page can ask for one video

**The engine has a new question it can answer: "this whole recording as one". The answer is a row like any short's, with one part from the first to the last millisecond.**

- **New in the engine:** `pick_one_video` and its door for the page. The silence at the start and at the end stays in the row; today's cuts take it off, and the person can take them back. Its title is its first words. Refused: longer than 5 minutes, nothing said, no length.
- **New on the page:** one entry in the loader, one in the worker, one line in `protocol.ts` (693 lines), each beside the hand pick's.
- **Two limits on the page** (as read, D-1016): 5 minutes, and 3 minutes on a phone whose Chrome is a 32-bit program, such as the founder's. A test reads the engine's own file and holds both at or below its limit.
- **Differences from the plan:** the plan speaks of testing with the kit's transcripts. They stay outside the repository, so the tests use made-up talks; the kit's recording goes through this door in P518's walk.
- **Nothing calls it yet.** That is P516, after M7.

**A computer:** nothing new to see. The engine file has one more entry, which no screen of a computer asks for.

**The gate:** no removed line. **Tests.** 5 new (three for the pick, one for the door, one for the limits); both crates whole, 522 tests, the page's worker and loader tests, 53, clippy, the type check and the linter: green. The engine was built again, and nine test folders with it. **Real calls:** none.

## Entry 77 - 2026-12-29 - P514: the engine proven on computers, and one fault of ours found by it

**A build of the old website and this one were given the same three clips. What they send, the plan, the cuts, the sound, the cues and the frames are equal. The proof also found that "Remove filler words" did nothing on a video with an end card. That was ours, from P510c, and never went live. It is repaired.**

- **New:** `phone-off.spec.ts`. An 89-second clip with more emphases, punch words and icons than are allowed; a short joined from three parts; a clip with a spoken "um". Each goes through a build of the base and this build, on a computer: the bodies of `/plan` and `/transcribe`, the accepted plan, the time map, the cuts, the sound's hash, the cues, and a frame every 0.4 s.
- **Equal** in all of it, for a new person and with the filler switch off. **The one difference is the wanted one** (D-1257): the "um" leaves with the pause beside it. In the two seconds before it the slow zoom's crop differs by about 1%, because a zoom ends at the next cut.
- **The fault** (D-1260): a filler stays where something is shown on it. The title and the end card belong to the whole clip, so with either of them every filler counted as "shown", and stayed. Now those two do not count. The new test is red without the fix.
- **The older suites were cut short** on the founder's word: only what was changed is tested. What ran and what did not is at M7 in the build plan.
- **How many B-rolls a clip holds** (engine lines 7 and 8) is not in the comparison: P512's equal-answers tests hold it.

**A computer:** as before, but for the fillers of D-1257, which now also leave a video that has an end card.

**The gate:** no removed line. **Tests.** 1 new in the engine, 3 new in the browser; `offcut-plan` 433 and `offcut-wasm-render` 90, and clippy: green. **Real calls:** none.

## Entry 78 - 2026-12-29 - P515 to P518: one video, from the choice to the editor

**A phone's recording of more than 90 seconds now asks: "What should this become?" One video, or Shorts. One video is read and captioned as any long video, is never cut into a list, and opens in the editor by itself. The AI's plan for it comes with B10; until then it has the rules' look.**

- **The choice (P515)** stands at the gate's place, only once the gate has nothing left to say. It names the shorts that would go, and says what is sent. Offered from 90,001 ms to 5 minutes, or to 3 minutes where Chrome is a 32-bit program (the founder's phone); not where Chrome reports under 4 GB. Without room, One video says so and does not start; Shorts still can be chosen.
- **Kept safely:** the choice is bound to the video before the job's first step, and kept on the phone. If it is lost, one row longer than any short is still known as one video. The card "What do you want?" is never shown for one video.
- **The row (P516):** one changed line in `run-source-pipeline.ts`. One video writes its one row and asks the server for no shorts. Stopped, it writes nothing more; a failed write is today's failure card, and trying again repeats the row. A recording the engine refuses, such as one with almost no words, becomes shorts by itself.
- **It opens by itself (P517),** once, when it is ready. A person who went Home meanwhile is left there, with the video behind "Continue". A page loaded again finds it.
- **Its own screens (P518):** "Making your video", back to Home as from a single clip, and a card when it failed: "Try again", or after a failed copy "Choose the video again", which keeps the captions.
- **Found while writing it:** one video can stay open behind Home, which a short of a list never does. Another video chosen there would have been taken for a short of that list. The open one is now let go of first, its edits kept.
- **Differences from the plan** (D-1261): the four prompts are one commit, because they change the same files; the line "Uses about 3 of your 40 stylings" waits for P524, because no styling is used before B10.

**A computer:** nothing. The new line calls the same function with the same arguments, and a test holds that.

**The gate:** one `ALLOW` row (D-1041, D-1071). **Tests.** 40 new; the 53 test files of the touched folders, 513 tests, the type check and the linter: green. On the phone build: one video walked at 360 and at 412 wide, with the word, size and price checks, and the two long-video walks that touch the same files. Not run: the rest of the phone's spec, whose code did not change. **Real calls:** none.

## Entry 79 - 2026-12-29 - P518b: two old unit tests know the filler switch

**CI of push 7 (run 52552632208) was red: 7 tests of 3,809, in two files, for one reason. P510c reads the person's filler setting when a clip starts; these two files stand in for the settings' storage, and their stand-in did not have that question.**

- **Repaired as in P510e** (D-1258): one added line in each stand-in, which answers "off", as things were when the tests were written. No expectation changed.
- **Why it was not seen here:** P510c and P510e ran the tests of the files they changed. These two test the clip's pipeline as a whole, and P510e looked for old browser tests only. CI had not run since push 6.
- **CI stopped at that step,** so what comes after it has not run on this code: the two builds, the plain browser tests and the media tests.

**A computer:** nothing; only tests changed. **The gate:** no removed line; the two files are in `ADDITIVE` with D-1258. **Tests.** The two files and the three others with the same stand-in, 102 tests: green. **Real calls:** none.

## Entry 80 - 2026-12-30 - B10's start: V6.11 merged, the gate's base moved

**CI of push 7b** (`ff11248`) was green.

**`main` merged** (`f464686`: V6.11, a new background and the title behind the head, merged with both its switches off). The gate compares with it from now on (`BASE`; the kit's `base.txt` beside it).

- **Ten files conflicted, all settled by keeping both sides.** Nine were lists: flags, the file tree, the browser tests' projects, the layers' rules, imports.
- **`preview-job.ts` needed care:** both releases change what the preview shows. The phone's small copy is swapped in first, then V6.11's matte is laid over what is then played. With neither, the line does what it does on `main`.
- **The gate:** two patterns follow V6.11's text (the flags' test, the private builds with `dist-room`), and V6.11's own gate script is left out of the search for the study folder's name, as V6.10's was. No rule changed.
- **The words of a computer:** the test of the phone's copy found 17 of V6.11's texts. Fifteen belong to its two sections, which the next commit keeps off a phone (D-1262). The two on the legal pages stay on a phone, so they now say "on the device you made them on", which is true on both.
- **The browser tests' phone build** has V6.11's two flags from the next commit on.

**A computer:** the same as `main`, but for the filler switch (D-1257). Measured: `phone-off.spec.ts` with V6.11's `main` as its base, a new copy of it built beside this tree: 3 of 3, in 207 seconds.

**Tests.** The type check and the linter. `offcut-wasm-render` and `offcut-scene`: 736 tests, clippy. The page's whole unit suite once, 4 workers: 4,560 of 4,563. Two of the three were the words above, green after the repair. The third, in `phone-copy.test.ts`, waited one second for a copy while four workers shared the computer; alone all 8 of its file are green. **Not run:** the older media suites (V6.11 ran those it touched; M9 runs what is needed before the merge). **Real calls:** none.

## Entry 81 - 2026-12-30 - P518c: V6.11's two features stay off a phone

**The founder's decision for version 1 of the app (D-1262):** a new background and the title behind the head are not offered on a phone, whatever the live site's flags say. A computer keeps both.

- **Two sections are not drawn on a phone:** "Background" in the style tab, and "Title behind you" in the list of visuals, also when that list is empty. In both files only lines were added around what stands there.
- **Followed through the rest of the page (read):** only these two sections start the cutter or fetch its model. "Background" even begins a still picture as soon as it is opened, which on a phone would have fetched the model unasked. The other places with these flags (export, B-roll, drawn media, the legal pages) load small files and do nothing where no background was ever made. They got no line.
- **The phone's browser-test build has both flags on from now on,** as the live site will. So its scan for a computer's words now meets V6.11's texts too.
- **Found, not changed:** the landing page names "new backgrounds" and "the title behind you" once the flags are on, in a phone's ordinary Chrome too. A person who reads that on a phone will not find them there. It is a question for CP B.

**A computer:** nothing. The same test holds that it draws both sections where they were.

**The gate:** no removed line; two files more in `ADDITIVE` (D-1262). **Tests.** The new one was red without the change ("expected true to be false", the section was drawn on a phone). With it the files that draw these two parts and V6.11's own background tests: 9 files, 107 tests; type checks and linter green. `dist-phone` built again, with the merged engine. **Real calls:** none.

## Entry 82 - 2026-12-30 - P519: sections, as pure functions

**What it is for:** the server plans at most 90 seconds of speech at a time and is not changed. A longer video is therefore cut into sections, and their plans become one. This entry is the arithmetic alone; nothing asks yet.

- **The cut** (`cutSections`): on a sentence's end near the even mark, else in the longest pause there, else between two words, else at the mark itself. No section is longer than 90,000 ms and no word is lost or asked twice.
- **The section** (`sectionInput`): its words, their voice values and its sentences are cut out together, counted from its own start.
- **The join** (`joinPlans`): every place of a word in a plan moves by its section's first word. The code names every kind of item, so a new one does not compile until it is placed; the test besides reads the kinds and their fields from the generated type and stops at a field type it does not know.
- **Between 90 and 112.5 seconds of speech (D-1263)** there are two sections, but the engine counts a clip's limits once and drops what comes last. There the two sections share each limit in turn, so the end of the video is not left bare. Shown on the real engine at 100 seconds with six icons in each: joined, nothing is dropped and the second section keeps three; thrown together, six are dropped.
- **Differences from the plan:** `joinPlans` takes a fourth number, where the speech ends, for D-1263. The page's rules let a number become a word's place or a time in `gen/` and `workers/` only, so four one-line functions stand in `workers/plan-units.ts`.

**A computer:** nothing; no page loads the file. **The gate:** no old file changed. **Tests.** 21 new: every length from 90,001 to 300,000 ms in steps of a second for three kinds of talk, each section's request against the server's rules, silence in the middle and first, two catalogs, a missing part, the limits against the engine's own tables. Type checks and linter green. **Real calls:** none.

## Entry 83 - 2026-12-30 - P520: sections, asked

**One video of more than 90 seconds now gets the AI's plan through its whole length, a section at a time.**

- **One block in `planForLook`** (`request-plan-tries.ts`), after the check whether anything may be asked at all. Only a video longer than 90 seconds takes it, and a computer has none. Each section is asked through `planForLook` itself, so it has today's three tries, today's pace and today's request.
- **What a failure costs** (D-1018): the first section is asked alone; if it fails, nothing more is asked and its reason is the answer. A later one that fails adds nothing and is counted beside the choice on the phone, so that the editor can say it after a reload too; a whole plan clears the count. More than half failed: the rules' plan. A new plan that the person asked for comes whole, or the old one stays.
- **Stopped in the middle (D-1264):** each section that has answered cost the person a styling, so its answer is kept on the phone until the plan is whole. The next try asks for the rest only, also in a page loaded again. No half plan reaches the video. What tells one ask from another is a short sum of it; the words of the talk are not kept for this.
- **The music ask** goes with the first section only.
- **The rules' cuts and the filler words** (D-1257) join the joined plan as they join any clip's. Checked on the real engine at four minutes: a long pause and an "um" leave in each of the three sections.

**A computer:** nothing. A clip of 90 seconds sends today's one request; the test compares it byte for byte.

**The gate:** no removed line. **Tests.** 16 new, and the 18 test files that ask through these files, 274 tests in all: green; type checks and linter green. **Not run yet:** the server's own answer to a real section. **Real calls:** none.

## Entry 84 - 2026-12-30 - P523: the export of one video

**The real phone was not on the cable, so P521 (how long a video it holds) and P522 (how the editor feels at that length) are owed.** The limits stay as they are: 5 minutes, and 3 where Chrome is a 32-bit program. What follows does not rest on them.

- **How long it takes is said before it starts:** Export on one video asks "Export your video?" with "This takes about 5 minutes. Keep Offcut open." The number is the length after the cuts times 1.7, rounded up. 1.7 was measured on the founder's phone with shorts (B8, B9), not with a video of this length: P521 corrects it.
- **Never two questions in a row:** the month's last free export has a question of its own; it says the time as well, and ours is left out. A finished file that is still at hand asks nothing.
- **Its screens speak of a video:** "Exporting your video", "Your video is ready", its length as "2:50", and "This video is too large to share from here. Save it, then share it from your gallery."
- **What decides "too large" (read):** Chrome's own limit of 50 MB for one share, and Chrome's answer for this very file (`canShareFile`). One video will nearly always be above it, so Save has the main place there.
- **Room and failure were there already (read):** `start-export.ts` counts what the export needs by its length and says "There is not enough room on this phone for this video" before it starts; a failed one says "The export stopped. Start it again." A test now holds the second for one video.

**A computer:** nothing; only the phone's own files changed. `start-export.ts` has its 700 lines, untouched.

**The gate:** no removed line. **Tests.** 6 new; the export's, the five starts', the copy's and one video's: 142 in all, green; type checks and linter green. **Words for CP B (★):** the question, "This takes about 5 minutes. Keep Offcut open.", "Exporting your video", the too-large sentence. **Real calls:** none.

## Entry 85 - 2026-12-30 - P524: what one video costs, said before it is spent

**One video is one export and one styling a section of about 90 seconds. The phone now says so, with the person's own numbers.**

- **Before the start,** under "One video": "Uses about 3 of your 300 stylings this month." It is counted from the recording's length, because nothing is transcribed yet; the sections themselves are cut from what was said, so the word is "about".
- **Before a new plan:** "A new plan uses about 3 of your stylings.", in the question that was there already. A short and a clip keep today's question.
- **No line without the person's own numbers:** none before they are known, none with the AI off, none when the month's stylings are used up (the notices of today say that).
- **The part the AI did not reach** (D-1266): "The AI did not reach part of this video. Make a new plan to try again." It stands as a card above the tabs, whose button leads to Visuals, and over the list there; after a reload too, until a whole plan came.
- **The editor's sheet is called "Edit your video"** by a screen reader, where a short's says "short".
- **A wrong word for a screen reader mended:** it heard "Your video is ready" as soon as the recording was copied, also when the video then could not be prepared. Now it hears that only when it is so.
- **Not added:** §12.3b's sentence for a plan that is not finished. Today's notice for a late plan, with its "Try again", stands at that place already.

**Checked on the real server** (emulated phone, 2:58 of the kit's own recording): the three sections were each accepted, with visuals from 0:01 to 2:50 and nothing missing; both questions read as above.

**A wrong engine on this computer, found by that walk and mended.** One video would not prepare: "Offcut could not finish this video." The source was right; the built `core` file was the comparison tree's (V6.11 without the app), left in the app's cargo folder, and cargo saw nothing to build. It refuses everything over 90 seconds. Cleaned, built again: 178 and 300 seconds are read. The other engine file came out identical, so it had been right. Nothing was pushed with it, and CI builds its own. The kit's build now asks the engine for 178 and 300 seconds and fails if it refuses.

**A computer:** nothing. **The gate:** no removed line. **Tests.** 428 in the phone's screens, the copy and the sections: green; the numbers for 91, 171, 256 and 300 seconds; the line gone with the AI off. Type checks and linter green. **Words for CP B (★):** the four sentences above. **Real calls:** three plans for the walk; the sum is in P525's entry.

## Entry 86 - 2026-12-30 - P521: how long a video this phone holds. Three minutes do not hold, so one video is not offered on a 32-bit phone

**On the founder's Galaxy M13 (32-bit Chrome, always 720p) one video of 1:54 was made, exported and saved, whole and with its music. At 2:58 not one of three runs gave a whole result.** As decided before the night, "One video" is then hidden on phones whose Chrome is 32-bit, and they make shorts of such a recording, as before B9. A 64-bit phone is still offered it up to 5 minutes; **that was never measured on a real phone** and is a question for CP B.

| Run | To the editor | The export | Result |
|---|---|---|---|
| 1:54 in a Chrome tab that had just made and exported a short | stopped after 68 s | - | no room for the sound: "Offcut could not finish this video" |
| 1:54 in a tab just opened | 83 s | 228 s for 1:41 of film | saved, 64 MB, music and 15 effects in it |
| 2:58, first | 142 s; loaded again: 6 s | stopped at once, twice | the sound engine's 384 MB were too few |
| 2:58, second, that engine at 640 MB | 125 s | 343 s for 2:40 of film | saved, 101 MB, picture and sound to the end, one own B-roll; **the music left out**, and said |
| 2:58, third, with idle workers ended before the export | 134 s | not finished | the phone's own heat guard closed Chrome after 333 s, close to its end; whether the music was in is not known |

- **Why the music was left out** (read under the debugger): the page hands voice, music and effects to the sound worker as one message, a copy of about 62 MB that must lie in one piece; the largest free piece was 64 to 128 MB. The cure is one line in `usecases/sound-program.ts`, a file of the website: the parts handed over instead of copied. The night's order allowed a try in the phone's own files only, so it is a question and not done.
- **The two tries are not in the code:** the sound engine at 640 MB, and the idle workers ended before the export. The first alone was not enough, the second was never read to its end, and nothing on a phone would reach them now. The sound engine stays at 384 MB, with which the shorts, the 90-second clips and the 1:54 were measured.
- **The heat.** The third run was stopped by Samsung's device care at 04:26:19, after more than an hour of runs, charging all the while: its reading for the outside of the phone was 48.3 C, the battery's 33.4 C. **The walk had looked at the battery only,** so the rule "no run starts above 38 C" was not kept by the outside's reading: it was 40 to 43 C when the three-minute runs began. The phone then locked, and nothing more was done on it.
- **The time said before the export** now rests on this phone's readings, 2.25 and 2.14 times the film's length (it was 1.7): "about 7 minutes" for a film of 2:50, where it said 5. The three-minute film's rate is without its music.
- **The typed wish, by touch** (M6's last line): "Tell us" typed on the phone's keyboard filled the boxes; the list stood 26 seconds later and said why it held one short of three; that short was exported and saved.

**Owed:** P522, the editor's feel at that length (the phone was locked before it). 90 seconds after a larger sound engine: not needed, it was not enlarged.

**A computer:** nothing. **The gate:** no removed line. **Tests.** 95 around one video, its screens and the copy: green; the limits at 90, 120 and 180 seconds on both kinds of phone; the minutes for seven lengths. Type checks and linter green. **Real calls:** in P525's entry.

## Entry 87 - 2026-12-30 - P525: one video, tested. Milestone M8 on the emulated phone

**A recording of four minutes goes from the choice to a saved file in the browser test, with what can go wrong on the way.** On the founder's own phone it is not offered (Entry 86).

- **The new walk** (`walkFourMinutes`, in `helpers/phone-one-video.ts`): the choice with its count; a preparation that fails for real (the engine is handed a list of parts it must refuse), said, still said in a page loaded again, and mended by "Try again"; three requests for the plan, of which the middle one gets no plan; the missing part said on the first tab, in a page loaded again, and over Visuals, where the list has nothing between 1:40 and 2:20; a new plan that says what it uses and fills that gap; the export that says its time first; "Your video is ready"; the saved file.
- **The saved file:** picture and sound within 0.1 s of each other, about 174 of the 240 seconds. That is right: the test's recording holds two silences of 21 seconds and a silent end.
- **It counts as one export (AP-19):** one receipt is sent, seen in the walk.
- **The scan** for prices, for words of a computer, for width and for the size of what is tapped ran over eight screens of one video.
- **One word mended:** when the music could not be added, one video said "the short was exported with the voice alone". It says "the video" now (★).
- **On the real server** (an emulated phone, the kit's 2:58 recording): with the captions from their recorded answers the editor stood 32 seconds after the choice, with 42 visuals; the export took 113 seconds on this computer, and the film is 2:40 with one title, captions to the end, no black and no frozen picture. These are times of a computer; the phone's are in Entry 86.

**Seen, not changed:** the engine keeps 1.5 seconds between two cuts, as for every short; so of two pauses close together the second one stays, however long it is (2.5 seconds in that film). A repair would be in the engine, which is closed.

**The website, compared again.** The comparison after the merge ran with the stale engine file of Entry 85. The build was made again and compared again: the three clips are equal again, 3 passed.

**A computer:** nothing. **The gate:** no removed line. **Tests.** `phone.spec.ts` whole, once: 20 green (in three parts, because the first run was cut off after 15), and the four-minute walk once more after P521; the export's and the copy's unit tests, 70; type checks and linter green. **Real calls tonight:** $0.039 of the $0.10 allowed, for the kit's own clips: captions and sections for the walks here and on the phone, and one request for shorts. The release stands at $0.145 of its $0.50.

**One test of the small copy waits long enough now** (`phone-copy.test.ts`, of B4). It gave a copy one second that takes about one second, and failed once in three runs alone, as in the suite after the merge (Entry 80). It checks the same. **Before the push:** the unit tests of everything changed since the merge, 4,618 of 4,619, that one being the other; the licence check green.

**Owed:** P522 (the editor's feel at that length, on a phone), and one video made by the founder's hands: their phone offers it only if they say yes to two minutes (sheet `b10.html`).

## Entry 88 - 2026-12-30 - B10b's start: V6.11.1 merged, the gate's base moved

**CI of push 8** (`b87f114`, run 52634053109) was green on its first run; M8's last line is ticked.

**`main` merged** (`7dedca7`: V6.11.1, pull requests 45 and 46), without a conflict. The gate compares with it from now on (`BASE`; the kit's `base.txt` beside it).

- **What it brings to a phone too:** a visitor is no longer moved away from the landing page by the shorts' own work, and a slow line may load the tool.
- **What it brings to a computer alone:** cards beside the face and the speaker's shape with a new background, which a phone does not offer (D-1262).
- **A video may be 1.5 hours long.** A phone takes such a file too now, and says so where it refuses a longer one. Home on a phone still says "Up to 45 minutes": nobody has measured more than about 20 minutes on a phone, so the sentence promises no more than before. A question for CP B.

**A computer:** the same as `main`, but for the filler switch (D-1257). **Not run again:** the comparison with a build of the base; the merge took both sides whole, and M9 compares before the merge into `main`.

**Tests.** The engines built again and checked (`core: ok`). `offcut-types`, `offcut-scene`, `offcut-mp4`: 1,061 tests. The page's tests of every file V6.11.1 changed, with the copy, the settings and the pages: green, after V6.11.1's new 91-minute test file was put in this folder too. **Real calls:** none.

## Entry 89 - 2026-12-30 - P525b: the plans page

**A person who has only a phone can become Creator, and can cancel: on `/plans`, in the phone's own browser.** Inside the app the same address is the account, without a price.

- **The page** (`PlansPage.tsx`): signed out, the two offers over today's sign-in form; signed in on Free, the two offers; on Creator, what is paid, until when, and "Manage or cancel", which is the merchant's page. It works in a browser that cannot run Offcut, and on a visit whose phone screens did not load.
- **What it says of Creator:** "in up to 1080p where your phone can". Where the phone's clock is India's, one line says that a UPI app may show a limit of ₹15,000 (★).
- **Paying is open there alone** (`payingOpen()`): the two paying functions still do nothing on every other page of a phone.
- **After paying** the account says "You are on Creator now."; in the browser also "Go back to the app." A payment that is not confirmed within a minute says so and can be asked again.
- **The app notices by itself:** when it comes back to the front after five seconds or more, it reads the account once. No restart.
- **Decided unattended (reversible):** D-1268.

**Found, not fixed:** a person who signs in on `/plans` in a browser that is not Chrome (Samsung Internet) and has the app: the mail's link opens the app, and that browser stays signed out. The page then waits with the form. The mail of B12 has its own way around this (D-1241).

**A computer:** nothing new on any page. An address nobody links to, `/plans`, leads to the account instead of the landing page; with the flag off it is unknown, as today.

**The gate:** `routes.tsx` is additive now (two added places); no removed line. `pricing-readers.test.ts` names the sixth reader. **Tests.** New: the page in each row of the plan's table, 15; the watcher, 4; the route with the flag on and off, 2; `payingOpen()`, 1; the return on the account and the account read again, 5. Four guards were broken on purpose and their tests went red: the page's door, the checkout's guard, `payingOpen()`, the flag at the route. `phone-no-paying.test.ts` is unchanged and green. In the browser, 6 walks, the first at 360 and 412 px: one checkout and one portal asked of the fake server, and inside the app every text that ever stood in the page was written down: no price among them. **Real calls:** none.

## Entry 90 - 2026-12-30 - P525c: the app says where to go. Milestone M8b

**The app says in words where plans are managed; a phone's Chrome has the link; and the app does not open the page that sells.**

- **Inside the app** (★): "Plans are managed on Offcut's website. Go there to upgrade or cancel." on the account; "To go on now, go to Offcut's website to upgrade." under a limit that is used up. Words alone: nothing there can be tapped.
- **In a phone's ordinary Chrome** the same places have "See plans". It opens beside the page, so that an open video is still there after paying.
- **Where:** the account; the month's used-up exports, in three places; and the month's used-up long video, where the website shows its two offers and a phone said nothing.
- **The package** claims `/`, `/app`, `/auth`, `/account`, `/settings` and `/legal`, no longer the whole site. The merged manifest was read again: these six, no permission added.
- **The Refund Policy** on a phone says that one cancels "on the plans page of Offcut's website", which is now true.
- **Decided unattended (reversible):** D-1269.

**Found, not fixed:** `/plans` says what Creator changes for exports, not that it also has more requests and stylings a month; the plan gives no words for it. A question for CP B.

**A computer:** nothing. It has today's two offers at the long video's gate, and fetches no new screen. The flag-off build was made again: `/plans` leads to the landing page there, on a phone and on a computer.

**The gate:** no removed line. **Tests.** New: each used-up limit in the app, in Chrome and on a computer, 7; the account's link and its absence, 4; the package's addresses against the site's, 1. In the browser on a build of this day: the walks for prices and words over every page in three kinds of visit and around a finished clip in two, now with `/plans` and the return from paying among them; the plans page, 7; the landing page's prices; the first path from Home to a saved short at both sizes, which also proves the engine merged in Entry 88. All green. **The page's whole unit suite, once, before the push:** 4,670 of 4,672. The two were sentences of the app's own tests that had changed on purpose, and are green after the repair: the line under a used-up limit (this entry), and the refusal of a video that is too long, which says "1.5 hours" since Entry 88. That one had been red in the first run after the merge and was overlooked there. The licence check is green. **Real calls:** none tonight; the release stands at $0.145 of its $0.50.

**Owed:** `/plans` on the founder's phone, in Chrome and in the test app: the phone was not on the cable. It goes with P527. **Not run:** the rest of `phone.spec.ts` (B-roll, controls, long video, one video), whose code this batch did not touch.

## Entry 91 - 2026-12-31 - P525d: three minutes, and the sound's parts on an older phone

**The founder's three answers after B10b, worked in before B11's own prompts (AP-28, D-1270).**

- **"One video" is offered up to 3 minutes** (it was 5). The engine still reads 5; the page offers less. No 64-bit phone was ever measured, so the first release promises the smaller number; one constant raises it.
- **Not on older phones.** Asked again, because the answer typed was "yes" where the suggestion was "no": a phone whose Chrome is a 32-bit program is not offered one video. It makes shorts of such a recording, as before.
- **The music on an older phone.** The page handed voice, music and effects to the sound worker as one message, which needs one free piece of memory as large as all of them; on a 32-bit phone a long video found none and lost its music (TE-79b). Such a phone now hands the voice and the music over as copies, each in its own piece. One line of `sound-program.ts` and its import; the work is in `phone-video.ts`.
- **Milestone M8b's last line is ticked:** CI run 52749204822 on `15f2d63` was green at its first attempt.

**A computer:** the same call with the same one argument as before; a test holds it to the very same object. A 64-bit phone too. A copy that finds no room falls back to the usual way.

**The gate:** `sound-program.ts` joins the additive files, with one `ALLOW` row for its one changed line (D-1270). No new file.

**Tests.** New: the hand-over on a 32-bit phone (copies, three pieces, the page's arrays kept, the effects as they were), with no music, on a 64-bit phone and a computer, and when the copy fails, 4. Changed: the limit's cases (180,000 offered, 180,001 and 300,000 not), and its number named. `phone-video.test.ts` and `one-video.test.ts` 36 of 36; `sound-program.test.ts` green; the type check and the linter clean. In the browser, on a build of this day: the walk that took four minutes of film now takes 2:56, the longest a phone is offered, with the same failures on the way; it saves a file of 132 seconds; green alone (5.1 minutes). One run beside a second Playwright process ended with "download canceled" at the save; alone it did not.

**Not measured:** the hand-over on a real phone. The film that lost its music was three minutes on a 32-bit phone, and that is no longer offered there. P527 exports three times in a row on the founder's phone and looks for the music in each.

**Not run:** the rest of `phone.spec.ts`; P531 runs it whole.

## Entry 92 - 2026-12-31 - P526: the package, finished (unsigned until the founder signs)

**The bundle Google takes, with the icon the founder chose. Signing waits for the founder's own terminal, later today.**

- **The icon** is drawing 1 of the look page (the founder, 2026-12-31). It is drawn a little smaller inside the package (88%), so that a round launcher cuts no corner of it. The same drawing is the one-colour icon for phones with themed icons.
- **Nothing else needed a change:** the splash (the mark on the dark ground), both bars in the dark theme's ground `#0E0E11` (read again from `tokens.css` and `phone-tokens.css`: the same value), the name "Offcut", portrait with the large-screen opt-out, version 1.0.0, code 1 were all in place since P465 to P468.
- **Built:** the test app, the `release` app and the bundle, by the kit's script, in 1 minute 22 seconds. `release` is **unsigned**: 9.4 MB as an app, 3.5 MB as a bundle.
- **The merged manifest of `release`, read again:** package `com.offcut.app`, version 1.0.0 (1), Android 12 to 16 (31, 36); no permission of ours (only the library's private one of the app's own name); the six addresses `/`, `/app`, `/auth`, `/account`, `/settings`, `/legal` and no other; Chrome pinned by its certificate; the two shortcut activities taken out.
- **Decided unattended (reversible):** D-1271 (the 88%, and no separate round picture).

**A computer:** nothing. Only `android/` changed.

**Pictures** (in the kit, not in git): the icon as round, Samsung's shape, rounded square and one colour, and the opening screen, drawn from the package's own files by the installed Chrome.

**Tests.** No web code changed; the gate. The package's addresses are held against the site's by P525c's test, which this did not touch.

**Owed:** the founder's signing (`sign-release.sh`, today, when called), and with it the check that the bundle's signature is the upload key's; (phone) the icon in the launcher and the splash, photographed. Both when the phone is on the cable.

## Entry 93 - 2026-12-31 - P529a: the page for deleting an account

**Google Play asks for a web address where a person can ask for their account to be deleted without installing the app. The founder chose a new small page (AP-29).**

- **`/delete-account`, "Delete your Offcut account"** (★, drafts until CP B): how to delete it oneself (sign in, the account, delete and confirm); or write to the site's own contact address from the account's email address, "We delete it within 30 days"; what is deleted; what is kept: the merchant's own billing records, anonymous usage events for 90 days, and the videos on the person's own device, which were never on our servers.
- **Anyone can open it:** no sign-in, and it asks the server nothing. On a phone the bar says "Offcut" and leads Home.
- **Where it exists:** only in a build with `phone` on, as its own late-fetched file, like `/plans`. With the flag off the address is unknown and leads to the landing page, as today.
- **The app does not claim the address:** a link to it opens the phone's browser, so it works with or without the app. The test that holds the package's addresses against the site's now names two that stay out: `/plans` and this one.
- **Decided unattended (reversible):** D-1272: "within 30 days"; the bar's name; the address itself.

**A computer:** one thing new, and agreed: this page opens at its address, which nothing on the site links to. A computer's start fetches no new file (the page is its own late-fetched piece).

**The gate:** `routes.tsx` stays additive (four added lines). Three new files with their TS §5 rows.

**Tests.** New: the page through the real router row, 4 (it loads signed out and asks nothing; the mail link is the site's own; the steps, what is deleted and kept; no price, no offer); the address with the flag on and off, 2; the bar's name, 1. Changed: the package's addresses, one more that stays out. 28 of 28 in the three files. In the browser, on a build of this day: the walk for prices and a computer's words over every page, in the app, in a phone's Chrome and where the phone's screens did not load, with this page among them, 3 of 3. **The walk caught one word:** the first draft said "in your browser", which a phone never shows; reworded.

**Pictures** (in the kit): the page at 360 px as a phone, and at 1280 px as a computer.

**Found, not fixed:** a request by mail has to be carried out by hand, in the database; there is no tool for it. `close.md` gets the steps (P533). **For CP B:** the page's words, and whether 30 days is the promise.

## Entry 94 - 2026-12-31 - P529: the store kit (the screenshots wait for the phone)

**The founder can fill the Play Console from one sheet.**

- **`docs/app/store/listing.md`:** the name, the short and the full description (★; 77 and 1,871 characters, with no price and no "buy"), which phones work and which do not yet, the category, the privacy address; the Data safety answers row by row; the other forms (ads, content rating, target audience, app access); the deletion page's words as they stand on the site; the note to the reviewer (★).
- **`docs/app/store/console-steps.md`:** twelve steps, each with what to click and what to paste: the app made; "take the USB app off first"; internal testing; Google's fingerprint to Claude; the device exclusions (under 4 GB, and Samsung's eight Xclipse chips by name); the listing; the forms; the reviewers' way in, both ways; the closed test with twelve testers for 14 days; production.
- **The pictures** are outside the repository, in `C:/Users/Mayan/app-review/store/`: the 512 px icon and the 1024 x 500 feature picture are made (drawn from the package's own icon); the screenshots are taken from the full-screen app when the phone is on the cable.
- **Decided unattended (reversible):** D-1273: Diagnostics declared too; 18 and over; the pictures outside the repository.

**A computer:** nothing. Two documents.

**Checked:** the full description against the words a listing must not hold (`$`, `/month`, `/year`, "Upgrade", "Buy", "Subscribe", "Creator"): none. Every field of plan §11.3 has its text.

**Not verified:** the Console's menu names and the memory rule's number were not read in the founder's Play Console; the sheet says so where it matters.

**Owed:** (phone) the six screenshots.

## Entry 95 - 2026-12-31 - P528: speed and size on computers

**Measured on this computer (d1), in the installed Chrome at 1280 x 800, never pretending to be a phone. Three builds: the base (`7dedca7`, `build:e2e:room`, page `c1eb1a64c46b`), this branch at `cf8ecf2` without the phone switch (the same script, page `a35ac13b4944`) and with it (`build:e2e:phone`, page `cb2d624f65d1`).** The kit: `harness/b11-speed.sh`, its rows in `$KIT/b11/speed/`. No product code changed in this prompt.

**What a computer fetches on a first visit** (every request of the page's own files, bytes as served):

| Address | Base | This branch, switch off | This branch, switch on |
|---|---|---|---|
| `/` | 52 files, 12,228,146 B | 77 files, 12,319,303 B | 77 files, 12,319,302 B |
| `/app` | 44 files, 12,118,379 B | 69 files, 12,209,536 B | 69 files, 12,209,535 B |
| `/app/long` | 58 files, 12,156,472 B | 83 files, 12,248,721 B | 83 files, 12,248,717 B |

- **25 more files and about 91 KB more (+0.75%), the same with the switch off and on.** Three of the 25 are the phone files the plan's §6.3 lets a computer fetch (`phone-store`, `phone-video`, `start-phone`). The other 22 are not new code: they are shared pieces the bundler now cuts out of the main file, because the phone's late-loaded screens use them too (the icon button, the sign-in dialog, the tooltip, the editor's and the controls' styles, the words, React's own file and others). The main file is 52,604 B smaller; the 25 files hold 101,018 B; the render worker is 6,396 B larger.
- **The engines.** `offcut-wasm-core`: 1,136,997 B in both. `offcut-wasm-render`: 10,331,242 B in the base, 10,364,101 B here: **+32,859 B (+0.32%)**, the one-video and filler functions.
- No file is fetched by the base alone. The page's `data-device` was never set.

**The export's time** (one 60-second speech clip, 1080 x 1920, the three builds taking turns, five rounds; each row carries the processor's load before and during it):

| | Base | Switch off | Switch on |
|---|---|---|---|
| All five rows, the middle one | 33.50 s | 32.74 s (2.3% faster) | 36.31 s (8.4% slower) |
| The best row | 31.92 s | 31.29 s (2.0% faster) | 31.85 s (0.2% faster) |
| Rows with the processor to themselves (load during the row at or under 50%) | 31.92, 32.78 s | 31.29, 31.67, 32.74 s | 31.85 s |

- **The honest look.** Another session on this computer was encoding video during the run (not this release's; it is never stopped). An export alone loads the processor to 46 to 50%; the rows at 53 to 91% are the slower ones (33 to 61 s), in every build: the base itself scatters from 31.9 to 39.0 s. The loads during the five "switch on" rows were 70, 50, 75, 58 and 77%: four of its five rows were disturbed, which is where its slow middle comes from.
- **Among undisturbed rows no build is slower than the base.** But "switch on" has one such row, which is too thin for a rule of 1%. **So this line is not closed here: the comparison is repeated on the final build in P532, on a quiet processor, and the batch stops there if the export is more than 1% slower.**
- The exported files differ by a few bytes from run to run in every build (62,558,941 to 62,558,951 B): the computer's own encoder, as before.

**Decided unattended (reversible):** the 25 files and 91 KB are put to the founder at CP B as a measured fact, with the recommendation to accept them (the page is not slower to use; a first visit fetches 0.75% more).

**Not run:** a slow network's first paint; other computers.

**Gate:** `gate: ok`.

## Entry 96 - 2026-12-31 - P533a: the copy-back of §20 (done early, beside P528's long run)

**The release is written into the three product documents, as the plan's §20 lists. Documents only; P533 keeps the CP B page, the Close's sheet, §19 and the push.**

- **`docs/buildplan.md`:** a row "App" in §0's table, and a new section 8A.9b: the goal, the two parts (the wrapper, the phone inside the website), no price on a phone, the engine's lines, the limits, what is open until the Close, what version 1.1 holds.
- **`docs/product.md`:** §9.2's row for phones (an Android phone is in, with the flag; tablets and iPhones stay out); the HDR rows (accepted on a phone, DC-74; a computer still refuses); the deferred list and its two table rows; and a paragraph under §9.4 with the phone's own rules: the sign-in first and captions from the cloud (DC-76, DC-84), one video up to 3 minutes while the engine reads 5 (DC-80, DC-82, AP-28), B-roll set by words (DC-81), Save and Share and 720p where Full HD is refused (DC-78, DC-85), no price (DC-77), HDR and HEVC (DC-74, DC-75).
- **`docs/technicalspec.md`:** three rows touched (the desktop form factor, TE-21, the service worker), and a new §54 "The Android App": phone mode and the gate's line; the three rules for an old file a phone reuses; what a computer fetches (P528's numbers); the phone's shell; no price, `/plans` and `/delete-account`; phone video (HEVC, HDR, the hardware asked first, a 32-bit Chrome); the wrapper; one video's doors in the engine with the changed lines by name, and the plan asked in sections.

**Written by** `$KIT/harness/b11-copyback.py`, which refuses to write when an anchor is not found exactly once. One claim was taken out before the commit (a memory size the product spec's sentence did not need).

**Not in it:** the decisions' own text (they stay in `docs/app/appimplementation.md`); V6.11's two features on a phone (hidden in version 1; nothing to copy back).

**Gate:** `gate: ok`.

## Entry 97 - 2026-12-31 - P530: the audit before the merge

**One fresh agent read the whole release against the plan, read-only: `app-build` at `cf8ecf2` against the base `7dedca7`. Its report is saved as it came, in `sh2clips/reports/app-audit-before-merge.md` (outside the repository).** Nothing was built, run or tested by it; no device and no Google page was consulted. This entry holds no code.

**25 findings: 1 blocker, 2 major, 7 minor, 15 notes.** Each has a severity, a file and a line.

| | Finding | Where | Severity |
|---|---|---|---|
| 1.1 | The installed app on a tablet, a Chromebook or with Chrome's "Desktop site" on is no phone, so prices were not hidden and the checkout worked inside the app | `usecases/start-phone.ts:59` | **blocker** for the Play submission, not for the website |
| 4.1 | One missed download of a late-loaded part (the B-roll picker, the brand panel, the bar's note) left phone mode and lost the open video | `ui/phone/PhoneBoundary.tsx:22` | **major** |
| 5.1 | A screen lock let go while it was still being asked for stayed on; a long video opened again without its file meets it every time | `platform/wake-lock.ts:32` | **major** |
| 1.2 | Two in-app sentences send the person to the website to upgrade; Google's wording not checked | `copy/phone-words.ts:163`, `:201` | minor, not verified |
| 2.1 | The plan's table of phone files that old files import is behind the code | plan §6.3 | minor |
| 3.1 | A ninth engine line (the filler words, D-1257) is not counted where the plan says 8 | `offcut-wasm-render/src/cuts_api.rs:226` | minor |
| 5.2 | The lock is held while a finished short waits for a tap | `ui/phone/PhoneExportShorts.tsx:108` | minor |
| 6.1 | The link file holds the upload key alone; Google's key is owed | `web/public/.well-known/assetlinks.json` | minor, owed at the Close |
| 7.1 | Home says "Up to 45 minutes"; 1.5 hours is taken | `copy/phone-words.ts:10` | minor, the founder's |
| 7.2 | The legal page says nothing can be bought yet, while `/plans` sells | `copy/messages.ts:370` | minor, `main` has newer words |

The fifteen notes are in the report (1.3 to 1.5, 2.2 to 2.4, 3.2, 3.3, 4.2, 4.3, 6.2, 6.3, 7.3 to 7.5).

**Found sound by it:** every removed line of an old file is on the gate's allow list and every changed old file is additive; no hook runs after a phone guard; every added top-level style rule in the 14 old style files is scoped to a phone; `server/`, `offcut-api-types`, `web/public`, `index.html` and `vercel.json` are untouched; the boot has no top-level `await`; the eight engine lines give equal answers up to 90,000 ms; back, reload and a second video keep what AP-26 promises (but for 4.1); the wrapper's manifest (no permission of ours, six addresses, Chrome pinned, no key in the repository); no banned word, no price in the listing or on the delete page.

**Not checked by it:** anything that needs a build, a device or the network; most phone screens beyond the lines it cites; the tests themselves.

**What became of each finding: P531's entry.**

**Gate:** `gate: ok`.

## Entry 98 - 2026-12-31 - B11: `main` merged (Creator on sale), the gate's base moved

**`main` merged** (`0d5cc80`: V6.11.1's P611, pull request 47, "Creator goes on sale, the page's side"), without a conflict, before the audit's fixes are tested and before the last proofs, so that what P532 proves is what is merged. The plan gives this step to the Close; it is done here because the audit (2.4, 7.2) found `main` ahead of the base, and the proofs would otherwise be run twice. The gate compares with `0d5cc80` from now on (`BASE`; the kit's `base.txt` beside it).

**What came in** (11 files, none of this release's own): the prices' words and the landing page's Pricing (`config/pricing.ts`, `copy/landing.ts`, `ui/landing/Pricing.tsx`, `ui/pages/LandingPage.tsx`), the legal pages' words now that Creator is sold (`copy/messages.ts`), their tests, one line each in the three product documents, and V6.11.1's changelog.

- **The audit's 7.2 is answered by it:** the legal pages no longer say that nothing can be bought. The phone's swaps of the legal words still find their sentences (`phoneLegal`; its tests green).
- `ui/landing/Pricing.tsx` holds both sides: `main`'s new lines and this release's phone guard.

**Tests, once:** the type check; the words', the prices' and the landing page's unit tests (14 files, 88 tests); the pages that read prices and legal words (7 files, 57 tests): green. The browser's walks over every phone page run in P531, on the build made from this merge.

**Decided unattended (reversible):** the merge is made in B11 and not at the Close.

**Gate:** `gate: ok`.

## Entry 99 - 2026-12-31 - P531: the audit's fixes

**The blocker and both majors are fixed, each with its test; two small ones too; the rest is listed with its reason (D-1274).** The report: `sh2clips/reports/app-audit-before-merge.md`.

| | What was wrong | What it is now | Its test |
|---|---|---|---|
| 1.1 blocker | The installed app on a tablet, a Chromebook or with "Desktop site" on showed the website's prices and a working checkout | `decidePhone` (`usecases/start-phone.ts`) hides prices and closes paying when the package opened the page (`openedByApp`: its referrer, or the visit's mark), whatever the device; phone mode stays off there. A computer's own "standalone" window, and another app's referrer, keep the prices | `start-phone.test.ts`: three devices, the later page of the visit, and the two cases that keep prices; `phone.spec.ts`: the account and the landing page in a computer-sized Chrome that carries the app's mark: no price, no phone screen, no call to the merchant |
| 4.1 major | One missed download of a late part left phone mode and lost the open video | `ui/phone/late.ts`: three tries, 0.8 s apart, before the boundary hears of it; the editor fetches the B-roll picker, the brand panel and the bar's note when it opens | `late.test.ts` (4) |
| 5.1 major | A lock let go while it was still being asked for stayed on (a long video opened again without its file) | `platform/wake-lock.ts`, eight added lines: on a phone, the lock that arrives late is released and nothing listens to it. A computer does not enter the branch (AP-13); the same slip stays in the base's code there | `wake-lock-phone.test.ts` (3: released on a phone; a kept lock untouched; a computer as it was) |
| 5.2 minor | The lock was held while a finished short waited for a tap | `PhoneExportShorts.tsx`: held only while a short is being made | `phone-export-shorts.test.ts`: one hold for each short, let go while it waits; none left at the end (the old line expected one hold for the whole batch) |
| (the walks) | With `main`'s new legal words the Refund Policy said "Creator is charged when you buy it", inside the app too: no price, but our own rule lets no sentence name buying there (the three "no price on any page" walks went red on it, as they should) | Wherever prices are hidden it reads "when the plan starts": the phone's overlay, and `LegalPage.tsx` (five added lines) for a visit that shows the website's own pages. A computer reads the website's sentence | `legal-page-charged.test.ts` (3); the three walks |
| 2.1, 3.1 minor | The plan's table of phone files, and the count of engine lines, were behind | §6.3's table has the seven rows; §15.6 and the technical spec name the ninth line (D-1257) | |
| 1.2 minor | Google's wording not checked | Read on Google's own help page on 2026-12-31: an app that sells nothing inside may say where to buy "without direct links"; its example is "Go to our website to upgrade your subscription to Premium". Our two sentences stay | |
| 7.2 minor | The legal page said nothing can be bought | Answered by the merge of `main` (Entry 98) | |

**The store sheet:** `console-steps.md` leaves tablets and Chromebooks out of the device catalogue (marked "not verified in the Console"); `listing.md` says "made for" phones with Qualcomm or ARM graphics, not "works on" (7.4).

**Not changed, with the reason (for 1.1 or never):** "Checkout step" in Settings' list of events (1.4: true in a phone's own browser); the word "Pricing" in the landing page's bar where the app shows that page off a phone (1.5: it shows no price; an old style file would have to change); `saturating_add` in `fillers.rs` (3.3: cannot overflow; an engine change means every proof again); the stale marks and the waiting copy (4.2, 4.3). **Owed at the Close:** Google's key in the link file (6.1). **The founder's, at CP B:** "Up to 45 minutes" (7.1), "Go back to the app." (7.3), the contact address (7.5).

**Old files:** `platform/wake-lock.ts` (eight added lines; now in the gate's additive list) and `ui/pages/LegalPage.tsx` (five added lines; it was in the list); both in the plan's table A. Two new source files (`late.ts`, `copy/phone-legal-pay.ts`), three new test files.

**Tests, once:** the new and touched unit tests (the phone decision, the lock, the late parts, the legal sentence, the overlay) and the phone screens that changed: 12 files, 93 tests; the type check and the linter: clean. **The browser:** `phone.spec.ts` whole on the build of this code (`dist-phone`, page step only), three times: the first run found the legal sentence (23 of 26, the three "no price on any page" walks red), the second its second place (25 of 26, the visit whose phone screens did not load), **the third 26 of 26 green** (20.5 minutes on a busy computer; 9.7 on a quiet one), the three-minute walk in it.

**Not run:** a real tablet, a Chromebook or "Desktop site" inside the installed app (no such device here; the unit test and a computer-sized Chrome stand in); the wake lock on the phone (P527 reads it).

**Gate:** `gate: ok`.

## Entry 100 - 2027-01-01 - P532: the proofs, after the fixes (milestone M9)

**What is merged is what was proven: every proof below ran after the audit's fixes, on fresh builds of `2ffec35`, against the live code (`0d5cc80`, `main`) built in the kit's base tree.** No source file changes in this entry. Every server was started by its own run; one browser run at a time.

| M9's line | What ran | Result |
|---|---|---|
| Flag off = today | `phone-off.spec.ts` whole (joined, long, um), with the base against itself first | **3 of 3**: requests, plans, sound and frames equal; the base equals itself (6.4 min) |
| No phone file fetched | what a computer fetches at `/`, `/app`, `/app/long`, base, off, on | **none of D-1057's names**, off and on alike. 52 to 78, 44 to 70, 58 to 84 files; +92,931 B at `/` and `/app` (+0.76%), +94,024 B at `/app/long`. One file more than P528 counted: the bundler now cuts `react` in two (7,876 + 684 B against 8,464 B) |
| The pictures, flag off and flag on | `screens.spec.ts` four times: the base's room build twice (the noise), this room build, this phone build (room + `phone`); `$KIT/pictures/m9-base-1`, `m9-base-2`, `m9-off`, `m9-on` | 60 pictures in each. **34 equal to the pixel in all four sets.** 26 hold something that moves and differ between the base's own two runs |
| Requests and engine answers; the older suites | control; sound; `phone.spec.ts` (P531) | control **8 of 8**; `phone.spec.ts` **26 of 26**; sound **10 of 11**, the one red also red at the base |
| Export on a computer (owed from P528) | five rounds, the three builds taking turns, the processor quiet (load before each row 11 to 12%) | **no slowing**: see below |

**The pictures, read honestly.** The noise is known from two runs only. Eight pictures differed from the base by more than the base's two runs did, or in another place: the landing pages, the model download, the processing screen. Four were looked at with the differing pixels marked: the scrolling band of words on the landing page, the yellow marker in its headline, the loading shimmer of the processing screen. The other four by their numbers: fewer pixels than the base's own noise, a largest step of 1, or a box one or two pixels wider. No layout, word or colour differs. Judged inside the noise; `harness/m9-table.py` prints the list.

**One walk has no pictures on any side.** "V6.2, the plan" (`screens.spec.ts:287`, two sizes) fails before its first picture, waiting for `hook_title` in the list: on the base's room build, on the base's control build, and the same on this branch's. It is skipped on the plain build (the AI plan is off there). The walk is behind the product at the base; the spec is not changed here. The Visuals tab on a computer is covered by `phone-off.spec.ts` (equal plans) and the control suite.

**The sound suite.** First run: 8 passed, 2 failed, 1 did not run. `sound-identity.spec.ts:266` compared against `dist-look`, which was an old build; rebuilt, it passes. `sound-export.spec.ts:151` stays red: the test's first export ("mono", both switches off before any sound is set) does not have the audio packets of its later export with both switches off. **Run at the base on the base's own fresh build: red in the same way, with the same two values** (`a7369901…` against `c612eef4…`; this branch's second run gave `5e60fd7b…` for the first export, so it differs from run to run). The later export's value is the same in the base and here. So it is not this release's. It was green in M7's run on this branch (29 December); the base has gained V6.11 and V6.11.1 since. Recorded, not hidden, not mended here: an existing spec and the website's own code. `:208` did not run because the file is serial.

**Export time, seconds** (the same clip, 62.6 MB out):

| | Five rounds | Middle | Mean | Best |
|---|---|---|---|---|
| The base | 35.78, 36.53, 36.70, 37.28, 39.79 | 36.70 | 37.22 | 35.78 |
| This build, `phone` off | 37.05, 34.97, 35.73, 38.19, 37.73 | 37.05 (+1.0%) | 36.73 (-1.3%) | 34.97 |
| This build, `phone` on | 36.98, 35.78, 37.46, 35.83, 36.49 | 36.49 (-0.6%) | 36.51 (-1.9%) | 35.78 |

One build's own rounds lie 4 seconds apart, so 1% cannot be told from nothing; neither the middle, the mean nor the best shows a slowing beyond 1%. The stop of §18.4 is not met.

**Decided unattended (reversible).** The suites run again are those whose inputs changed since M7: sound and control; `media` is left to CI's run of push 9. The pictures are judged inside the noise, with the reasons above.

**Not run.** The look, vision, layers and link suites, and `media` on this computer (the lean set above). The phone: P527 waits for it.

**Kit:** `harness/m9-screens.sh`, `zz-m9.config.ts`, `m9-compare.py`, `m9-table.py`, `m9-plain.sh`, `zz-m9p.config.ts`, `b11-base-sound.sh`, `zz-one.config.ts`; logs `m9-*.log`.

**Gate:** ok.

## Entry 101 - 2027-01-01 - P533: the CP B page, the Close's sheet, the exit list; the batch's push (milestone M10)

**The page for the founder exists: `C:/Users/Mayan/app-review/cpb/index.html`.** The measured facts first (the phone's, then the website's on a computer), ten questions with the recommended answer, every ★ word as built (read from `copy/phone-words.ts`, `copy/delete-account.ts`, `copy/phone-overlay.ts`, `copy/phone-legal-pay.ts`), the legal pages' phone wording beside the website's, the listing's words with the icon and the feature picture, and what was decided for them. No source file changes in this entry. The copy-back of §20 is Entry 96 (P533a).

**The ten questions:** "Up to 45 minutes" while 1.5 hours is taken; phones that report 4 GB and "One video"; the 26 files and 93 KB more on a computer; the reviewers' way in; the yes for a revert commit as the engine's roll-back; tablets and Chromebooks left out; "when the plan starts"; what `/plans` says of Creator; the landing page on a phone naming V6.11's two features; "Go back to the app.".

**`$KIT/close.md`** has the Close step by step for the founder and the agent; it gained what B11 owes with the phone (step 0a) and the one part a switch cannot undo (the engine's nine lines).

**Owed, and why.** *The phone (P527) did not run:* the founder chose "now, tonight" on 31 December, the phone did not appear on the cable until this entry, and nothing may be done on it without them. So G-15's open rows, `/plans` and `/delete-account` on the real phone, the icon and the opening screen, the lock after P531, P522's feel check and the six store screenshots are owed; `close.md` step 0a runs them before the merge. *The signing:* the bundle is built and unsigned (`sign-release.sh` is the founder's, in their own terminal). *The founder's sheets* b6, b7, b8, b10. *The founder's own 5-minute video* cannot be made on their phone: "One video" is hidden there (D-1267), said on the page. *A 64-bit phone:* 3 minutes was never measured on one. *A clip from a real HDR phone:* never tried.

**The plan's §19, line by line.**

| Line | State |
|---|---|
| M0 to M10 ticked, results in the changelog, owed lines listed | M0 to M9 ticked. M10: every line but the phone's; the owed lines are above |
| The walk on the founder's phone from the test app | Done in its parts during B3 to B10 (a recording to a short and Share; a long video, the wish, a kept short saved; B-roll from the button, timed, in the file; one video hidden, said plainly). **Not done again after the audit's fixes: owed** |
| §9: every row by touch at 360 px | On the pretend phone: `phone.spec.ts` 26 of 26. On the real phone: the founder's sheets, owed |
| No price, no pay path, no banned word on a phone; the landing page in a phone's Chrome = today | `phone.spec.ts`, the three walks "no price on any page" and the package off a phone, green (P531) |
| `/plans` sells in a phone's browser and lets a person cancel; no price inside the app; a link does not open the app | On the pretend phone green (P525b, P525c). On the real phone: owed; the last part at the Close |
| Flag off = today; flag on, on a computer = today; requests and engine answers equal | Entry 100 |
| Nothing under `server/` changed; the engine's lines | `git diff 0d5cc80 -- server crates/offcut-api-types`: no file. The engine: nine lines (D-1017's eight, D-1257's one) and the two test lines, held by the gate's rows |
| The audit's findings fixed with tests, the proofs after | Entries 97, 99, 100 |
| G-15's table; TE-73 to TE-80 | Four of G-15's rows are open (the phone). TE-73 to TE-80 have their results; TE-78's "to all shorts" was not timed |
| The signed bundle | **Owed:** unsigned until the founder runs the script. The key is outside the repository (`C:/Users/Mayan/app-review/keys/`); whether the founder holds a second copy is theirs to say |
| The store kit, the sheet, CP B's page | `docs/app/store/listing.md`, `console-steps.md`; the icon and the feature picture; the page. The screenshots: owed |
| `gate: ok`; CI on the last push; real spend | Gate ok. `cargo deny check`: ok. The push follows this commit; its CI run is read after it and written into the report and the handoff. Real calls: $0.145 of $0.50, none in B11 |

**Decided unattended in B11 (reversible):** the sound's parts handed over as copies on a 32-bit phone (D-1270); the icon's files from drawing 1 (D-1271); the delete page's draft words (D-1272); the store sheet's answers (D-1273); what became of each audit finding (D-1274); `main` merged in mid-batch (Entry 98); the lean set of suites and the pictures judged inside the noise (Entry 100); the recommendation to accept the 93 KB.

**Not run:** P527; the look, vision, layers and link suites; `media` on this computer.

**Gate:** ok.
