# Offcut "App": experiments.md (TE-73 to TE-80, G-15)

The methods and the lines to hold, written before anything runs (D-1008), and later the results. The questions and what follows from a failure are in the plan, §16; the stops in §18.4.

**For every reading:** the phone's model, Android's version and Chrome's version beside it (`adb shell getprop ro.product.model`, `ro.build.version.release`, `adb shell dumpsys package com.android.chrome | grep versionName`); the battery's temperature before and after (`adb shell dumpsys battery`); no other app open; the screen's brightness at half; a run that starts above 38 °C is not counted. Raw readings go to `$KIT/phone/<te>/`. Never the phone's number, serial number or IMEI: `adb devices` prints the serial, so its output is not kept.

**Reading Chrome's memory:** `adb shell dumpsys meminfo` for every process whose name begins `com.android.chrome`, the PSS totals added; once a second during a run, the highest kept. Kills are read from `adb logcat -d` (`lowmemorykiller`, `ActivityManager: Killing`) for Chrome's processes only.

---

## TE-73. Does the engine run on this phone, and how fast? (P460)

**Method.** `dist-phone` on the phone through `adb reverse`; the test account signed in. (1) Three cold starts (Chrome closed by `am force-stop` between them): each of the eleven checks of `capability.ts` with its time. (2) What the page reports: `navigator.deviceMemory`, the adapter's limits, `navigator.storage.estimate()`. (3) One 90-second clip and one 30-second clip of the kit, fetched by the test hook: import, captions (real, once, then replayed), plan (replayed), framing, preparation, the preview's frames a second over 20 seconds, the export at 1080p and at 720p. Each stage's time.

**Lines.** Every check passes; none takes over 2 seconds on any of the three starts. The preview shows at least 24 frames a second. The export finishes. No line for its speed: the number is reported (for a sense of scale: at 10 frames a second a 60-second short takes 3 minutes).

| Reading | Start 1 | Start 2 | Start 3 |
|---|---|---|---|
| Slowest check, ms | 18 | 30 | 41 |

| Stage | 30 s clip | 90 s clip |
|---|---|---|
| Captions / framing / preparation, s | | |
| Preview, frames a second | | |
| Export 1080p / 720p, s | | |
| Chrome's memory at its peak, MB | | |

## TE-79a. Do five minutes look possible? (P460, the same run)

**Method.** Three memory readings: E, the editor open and empty; M30, the peak of the 30-second clip; M90, the peak of the 90-second clip. T, the phone's total (`adb shell cat /proc/meminfo`).

**Arithmetic.** For a length L above 90 seconds: `M(L) = M90 + (L − 90) / 60 × (M90 − M30)`. So 5 minutes is M90 + 3.5 × (M90 − M30), and 3 minutes M90 + 1.5 × (M90 − M30). The export's time is scaled by the length.

**Lines.** Possible: M(300) is at or below T less 1.5 GB. Doubtful: between that and T less 1 GB. Out of reach: above. The longest of 5, 4 and 3 minutes that is possible or doubtful is the working limit for B9. If even 3 minutes is out of reach, or the 90-second run was killed: said first in the report, with the recommendation; no answer means B9 is built and TE-79b decides.

## TE-74. The phone's own video (P461)

**The clips in use (AP-22).** The test phone's cameras are damaged, so these files in `$KIT/clips/` replace everything the founder was to film. They come from the founder's own webcam recordings (1280 x 720), with all metadata removed; the tall ones are cropped and enlarged, so they are soft: judge behaviour with them, not sharpness.

| File | What it is | Stands in for |
|---|---|---|
| `all-clips.mp4` | 5:48, 1280 x 720, H.264; all six recordings | The long video (P510): longer than one video may be, so it goes to shorts |
| `one-video-5min.mp4` | 4:58, 1080 x 1920, H.264, 12 Mbit/s | The 5-minute recording (TE-79b, P525, CP B) |
| `two-minutes.mp4` | 1:54, 1080 x 1920, H.264 | The clip of 95 to 120 seconds; the shortest "one video or shorts" |
| `short-1080p.mp4` | 45 s, 1080 x 1920, H.264 | A 1080p recording; M3's and M4's walks |
| `short-1080p-hevc.mp4` | The same 45 s in HEVC, 8 bit | A phone that films HEVC (`media.worker.ts:333`) |
| `short-4k-hevc.mp4` | 20 s, 2160 x 3840, HEVC, 35 Mbit/s | The highest quality; the own clip as B-roll (TE-80, M5) |

No clip here is HDR; two were made for P476 from a chart of known colours and a webcam frame (HLG and PQ, 10 bit, 1080 x 1920; `$KIT/clips/hdr/`), and a real one from a phone is owed. A 20-minute video (TE-78) is still one of the kit's own.

**Clips (six), as first planned.** Filmed on the founder's phone at the settings as found: back camera 1080p 30, front camera 1080p 30, the highest quality it films, one of 95 to 120 seconds. Two HDR clips of about 20 seconds, one of a face and one of a bright window with a face, from a phone that films HDR, sent as files; beside each, if it can be had, the same scene with HDR off. Without them: route C.

**Method.** For each: codec, bit depth, size, frame rate, rotation, the colour box (`ffprobe`); whether it is taken; the preview; the export. The two locks are opened in a scratch build that is not committed. For the HDR clips: a still at the same instant from our export and from a phone's own player, side by side.

**Lines for route A.** The founder's yes at CP A. And by numbers, on the paired scene: the mean of a skin patch within 8 levels (of 255) of the normal-colour clip, a mid-grey within 10, and at most 2 percentage points more pixels at 0 or 255. The numbers alone never decide a yes.

## TE-75. The phone's habits (P462)

1. (AP-22: the camera is foggy. A few seconds of any picture are enough here; if the camera app does not record at all, this line is owed and Record keeps the fallback line.) **The camera's round trip, ten times:** the file arrives; the page was not loaded again; if it was, the recording is in the gallery. Line: at most one loss in ten.
2. **Choose a video:** which chooser opens; whether a file in Downloads can be reached; the file's size equals the original's.
3. **Leaving and locking,** script detached (D-1066): the page writes a time log every second. Leave for 30 s, 90 s, 6 min; lock for 90 s; during the processing of a 90-second clip and during its export. For each: did the work go on, wait and go on, or stop; what the screen said afterwards.
4. **The same video chosen twice:** size and the hash of the first 4 MiB equal.

## TE-76. Save and share (P463)

**Method.** A kit page with one button. A 20 MB and a 45 MB short: saved (where is it, does the gallery show it, after how long), shared to WhatsApp (the founder's own chat), Instagram and YouTube (a draft, not posted). Then the sound against the picture in an export made on the phone, from a clip with a flash and a click every 5 seconds: the difference at the start, the middle and the end.

**Lines.** The gallery shows a saved short within a minute, else Save uses the picker. The sound within 10 ms: nothing is said; 10 ms or more: listed at CP B. Nothing is corrected in version 1.

## TE-77. The wrapper (P465, P466, P468)

**Part 1 (`debug`).** The project builds from the command line with the script's Java 21. Installed. A cold start: from the tap to the page's first picture, three times. With Samsung Internet as the default browser: Chrome opens. What `matchMedia("(display-mode: standalone)")`, `(display-mode: fullscreen)`, `document.referrer` and `navigator.userAgentData.mobile` say at the first load, after a reload, after a Back link. The address bar on `localhost`: gone or not. The sign-in made in Chrome is there in the app.

**Part 2 (`release`, after the early merge).** Full screen on the live site. One good online start, then a cold start in aeroplane mode: Chrome's own "no internet" page inside the app and no crash.

## TE-80. B-roll on the real phone (P501)

**Method.** Five real stock searches (time each); one download of a large clip and its looping preview; the founder's own best-quality clip added; a 60-second short exported with none, with two, with four and with eight B-rolls.

**Lines.** `brollsMissing` = 0 in every export. The export with four takes at most twice the time of the one with none. The highest count that worked is written. Own clips that cannot be decoded: limited to 1080p on a phone, with words.

**Results (P501, 2026-12-28; SM-M136B, Android 14, Chrome 158.0.8127.125; screen awake, cable in; raw readings in `$KIT/phone/te80/`). Measured, unless it says otherwise.**

| Reading | Result |
|---|---|
| Five real searches, 10 s and more apart | 1.17, 0.72, 0.61, 0.62, 0.62 s; 12 clips each; the largest clip of each search 24.1, 38.9, 13.6, 12.7, 24.9 MB |
| The largest one, 38.9 MB (1920 x 1080, 15 s), from the tap to the second step | 21.6 s |
| Cancel at 25% of it | answers in 0.17 s; the 12 results stay |
| Its loop over 8 s | 245 pictures, none dropped |
| The picker's first opening, its code fetched | 1.06 s |
| The own clip in 4K (HEVC, 35 Mbit/s) | refused in 2.8 s; this phone's video hardware does not play it. Until P501 the reason given was untrue ("Offcut can't read this video"), now it says 1080p (D-1249) |
| The own clip in 1080p (HEVC) | taken in 2.5 s |

| Export of the 90-second clip (a short of 80 s, 720p) | Time | Chrome's memory at its peak | Missing | Battery before and after |
|---|---|---|---|---|
| no B-roll (the first export after opening) | 177.0 s | 1403 MB | 0 | 37.5 to 37.8 °C |
| 2 B-rolls | 138.4 s | 1338 MB | 0 | 37.7 to 38.2 °C |
| no B-roll, in the morning (the first after opening) | 181.0 s | 1407 MB | 0 | 30.4 to 30.7 °C |
| 4 B-rolls | 136.1 s | 1348 MB | 0 | 30.8 to 31.2 °C |
| 8 B-rolls | 135.9 s | 1353 MB | 0 | 31.3 to 31.9 °C |
| no B-roll, with P501b | 181.3 s | 1410 MB | 0 | 33.0 to 32.6 °C |
| 2 B-rolls, with P501b, in the test app (the first after opening) | 197.3 s | not read | 0 | 31.9 to 31.6 °C |
| 4 B-rolls, with P501b, in the test app | 143.0 s | 1984 MB, with a second page of ours open in Chrome (about 480 MB) | 0 | 31.6 to 31.8 °C |
| 5 B-rolls, with P501b, in the test app, one page open | 141.7 s | 1487 MB | 0 | 31.5 °C |

**The highest count that worked: eight.** The one with four takes 0.75 times the time of the one with none: the line (at most twice) holds. Why an export with B-roll is quicker, and the first one after opening the slowest, was not looked into. P501b leaves the time as it was (136 to 143 s) and takes at most about 130 MB more at the peak; the line of B5 is 3,200 MB.

**The files were compared frame by frame with the one without B-roll:** each B-roll of the exports with two, four and eight stands where its row says, captions and emoji over it. Between two neighbouring ones the speaker shows for 0.23 s where the words leave that gap (7.77 to 8.0 s); that is today's scene, on a computer too (read, not measured there).

| The preview, played over a B-roll and without one (pictures a second; longest pause) | Over a B-roll | Without |
|---|---|---|
| Even playback, counted in the exported file: the most there can be | 29.8 | 27.5 |
| Before P501b | 21.8 and 18.3; 121 and 261 ms | 26.6 and 26.0; 127 and 125 ms |
| With P501b, before the copies are ready (about the first minute after opening) | 22.5 and 21.6 | |
| With P501b, after that | 26.0, 29.8 and 29.5; 86 to 99 ms | 26.2 to 27.0 |
| With P501b, right after "Add" | 27.8 and 27.8; 86 and 84 ms | |

Clearly worse before, so P501b was built (D-1251); after it a B-roll plays as evenly as the rest.

**A night's reading that is none:** the export with four "in 600 s" was a phone that had locked itself.

## TE-79b. Five minutes on this phone (P521)

**Method.** A real recording of 4:45 to 5:00, on the real path: the choice, captions, sections, preparation, the editor, one B-roll, the export at 1080p, then at 720p. Three runs, one through the real chooser by hand. The memory of all of Chrome's processes; kills; each stage's time; how many sections answered; whether the framing path is whole, how many keys it has and whether the look's own path was used; the file's size; the temperature. The saved file played in the gallery to the end, and uploaded once by the founder, private, then deleted.

**Lines.** Three finished runs out of three. A kill in any of them is a run that did not finish. The limit is the longest of 5, 4 and 3 minutes that holds; below 3 minutes one video is hidden and moves to 1.1.

## TE-78 and G-15. The whole app, timed (P527)

| Path | Reading | Result |
|---|---|---|
| A 60-second recording to the ready editor | s | |
| Its export at 1080p / 720p | s | |
| A 20-minute video to its first ready short (the real chooser) | min | 1.9 from Start (116 s; the founder's own video, about 20 minutes, real services; 2026-12-28, P510b) |
| The same to all shorts | min | not timed: the founder opened each of the seven as it came, and the others wait meanwhile. A 5:48 video: 58 s to all five, with recorded answers |
| A 5-minute video from the choice to a saved file | min | |
| A 60-second short with four B-rolls against none | times | |
| Three exports in a row: each one's time | s | |
| The battery: temperature and percent, before and after | °C, % | |

Version 1 records them; nothing is tuned beyond what the plan's §5.4 allows.

---

## Real calls ($0.50 in all, D-1014)

The local ledger is read before and after each. Estimates are the planner's, from V6.9's measured prices; the ledger decides.

| Where | Calls | Spent |
|---|---|---|
| TE-73 | captions of one 90-second and one 30-second clip | 30 s: $0.0038 with its plan; 90 s: $0.0050 with its plan |
| TE-74 | captions and a plan of two short clips, once each, then replayed | $0.0077 |
| M3's, M4's, M5's walks | one recording each: captions and a plan | M4: 1 recording, $0.004 (P495, 2026-12-28) |
| P510 | one long video: captions, the request for shorts, plans for its shorts | |
| TE-79b, with the typed wish and the walks on the emulated phone | the captions of the kit's clips once, their sections, one request for shorts, then answered again | $0.039 (2026-12-30) |
| P525 | the founder's 5-minute recording, once | |
| TE-78 | one 20-minute video to all shorts | |

At the cap, or without credit: recorded answers, and "real calls owed".

## Results

Written here by each prompt, under its test's heading.

### TE-73 (P460 and P460b)

Samsung Galaxy M13 5G (SM-M136B), Android 14, Chrome 158.0.8127.125, 25 December 2026; battery 33.9 to 34.4 °C.

**The eleven checks, three cold starts** (Chrome stopped between them, each of the browser's answers timed from inside the page). The slowest is the graphics adapter: 18, 30 and 41 ms. None comes near 2 seconds, so `PER_CHECK_TIMEOUT_MS` stays as it is. From the page's start to Home: 2.1, 1.2 and 0.9 s.

**The ninth check fails as it was written.** The H.264 encoder, by its own answers and by real encodes:

| Upright | Lying down |
|---|---|
| 1080 x 1920: refused, at every profile, level, mode and acceleration asked | 1920 x 1080: yes, about 34 pictures a second |
| 1080 x 1440 and smaller: yes; 720 x 1280: about 52 pictures a second | |

There is no H.264 encoder in software. **(S)**, asked at once; the founder's answer: such a phone exports at 720p (**D-1084**). With it all eleven checks pass on this phone.

**The 30-second clip, first run** (captions and plan for real; the memory was read during the run, which slows it): ready after 18.7 s, of which captions about 4 s and the plan about 4 s; the export of its 27.6 seconds at 720 x 1280: 45.3 s of rendering, 53.2 s in all, about 18 pictures a second; the file 17.4 MB. This export had no music: the asset host does not let in the test address, a fault of the test set-up and not of the phone.

**The crash (P460b, 26 December 2026).** The founder's phone runs a 32-bit Android (`armeabi-v7a`), so its Chrome is 32-bit: 4 GB of addresses for one page, whatever memory the phone has. The website as it is, on this phone:

| What | Seen |
|---|---|
| Addresses of the page's process, a 30-second clip | 1.45 GB empty, 3.6 GB at the peak |
| "Start over" once the clip is ready | "Aw, Snap!", every time it was tried (4 of 4); the report is a trap on one of Chrome's own background threads |
| Sitting idle with the clip open | Fine |
| An export | One failed in the sound step (30-second clip), one likewise (90-second clip); each worked where more addresses were free |
| The page's free stretch of addresses with a clip open | Under 1 GB |

What was tried, by changing only what the kit's proxy serves:

| Served | "Start over" | Peak of addresses |
|---|---|---|
| As it is | crash | 3,625 MB |
| A maximum of 256 MB in the two engine files | crash | 3,625 to 3,670 MB |
| The same, and in the face detector's runtime | crash | 3,766 MB |
| The face detector's runtime refused | lives | 2,961 MB |
| Its processor-only build, 14 MB in place of 27, and the maximum | lives; so does a forced clean-up in every worker | 3,310 MB |
| The processor-only build alone | four clips in a row live; a 90-second export begun soon after the clip was ready still failed in the sound step | 3,062 MB; 3,317 MB with the 90-second clip |
| Both, the 90-second clip exported at once | done, 181 s | 3,432 MB |

**The limits, by what each engine used** (90-second clip, read in every worker during the work and the export): sound 149 MB at work and **252 MB** while mixing; media 36, render 39, the face detector's runtime 23, the others under 3. So 256 MB for all was too little for the sound and far too much for the rest: with it on every engine, a forced clean-up still crashed the page in 2 tries of 5. With 384 MB for the sound worker and 128 MB for every other, one forced clean-up in 11 still crashed, and so did a second 90-second clip in the same page; a second one after a new load of the page failed in the sound step.

**Why the second clip failed.** After one clip about 490 MB of addresses stay taken in Chrome's process, also after the page is loaded again and also when one waits: the process is the same one. The largest free piece on the next page was then 367 MB, less than the sound worker's 384, so Chrome gave it a smaller one and the mix ran out. No address of the site is served without the isolation headers (D-990), so a page cannot ask for a new process.

**The limits now: 384 MB for the sound worker, 64 MB for every other** (their largest use was 39 MB). With a 30-second clip open the page uses about 2,700 MB of addresses in place of 3,050, and the next page's largest free piece is 408 MB.

| The final build, 26 December 2026 | Result |
|---|---|
| Three 90-second clips one after another in one page ("Start over" between them), each exported at once | 3 of 3 done: ready in 23 to 25 s, exported in 192 to 196 s; peak 3,085, 3,182 and 3,212 MB of 4,096 |
| Three more, the page loaded again between them | 3 of 3 done: ready in 25 to 26 s, exported in 189 to 194 s; peak 2,999, 2,902 and 3,148 MB |
| A forced clean-up in every worker and in the page, 30-second clip | 6 of 6 clean |

The times to ready include fetching the test clip over the cable. The margin is narrow in one place: after a new load the largest free piece was between 367 and 410 MB, and the sound worker used up to 310. A watched run of the sound worker read 310 MB in the export, where the first reading was 252.

**The page still crashed, found in B2 (P460c).** The three-of-three above were luck. The 90-second clip, while it was prepared: on B1's exact build 2 crashes in 5 tries (2 clean, 1 cut short), on B2's build 6 in 12, about 30 seconds after the clip was handed over. Addresses climbed to 3.6 or 3.7 GB, where a good run stops at 3.0. HEVC clips never did it: their faces are not read, so the runtime is not loaded.

What fills them was read from Chrome's own memory trace, which outlives the page:

| | A good run | A crash |
|---|---|---|
| Held by Chrome's code compiler | about 110 MB at its peak | over 640 MB, still growing |
| The same trace, function by function | function 11238 of the face detector's runtime, 886,603 bytes long, gets the quick translation only | the optimising of a very large function of this file begins 2 s after the clip is handed over and is never finished |

The runtime's file is the only one that Chrome loaded from its own store of translations (the event says "Deserialize"), and Chrome writes that store again after every visit, so each visit starts from another state. The two engines' files are handed over without an address and are never stored. The trace does not name the optimised function; that it is 11238 is concluded from its size and its moment.

**The cure:** the runtime's file is handed over without its address too. Eight tries of the same clip, each until 9 s into its export: none crashed, at most 3,022 MB.

**A second fault behind it: an export after a reload.** A 90-second clip, the page loaded again, the clip once more: the second export failed in the sound step after 55 to 62 s. The sound engine asked for 384 MB in one piece, and Chrome gives a far smaller memory, without a word, when that piece is not there. It then cannot grow to the up to 310 MB that a mix takes. Each row is one Chrome, the page loaded again before every video but the first:

| The sound engine | Exports after a reload that got past the mix |
|---|---|
| 384 MB, made when the work needs it (as in B1) | 0 of 3; and 0 of 2 in runs to the end |
| 352 MB, the same | 0 of 1; the largest piece was 344 |
| The largest piece there is, the same | 0 of 1; 280 of the 376 MB at the page's start were left |
| The same, made when a video is taken | 2 of 4; it got 336 and 368 where it passed, 304 where one failed |
| **The same, made when `/app` opens (as built)** | **3 of 3** |

The build as it is, two 90-second videos to the end with a reload between them: both done, exported in 190 and 206 s, at most 3,066 MB. They were ready after 32 s, where B1's took 23 to 26: the price of no kept translation and of the sound engine's early start was not taken apart.

B1's two exports after a reload passed, by the table above; why they did is not known.

The two builds of the runtime gave the same outputs, byte for byte, for 24 pictures with a face. **(S)**, asked at once; the founder's answer: both, on phones only (**D-1085**).

**The clips, with both changes** (answers replayed, no script holding the phone back but the reader of states; 29 to 30 °C):

| | 30-second clip | 90-second clip (79.9 s after the cuts) |
|---|---|---|
| Ready after | 7.5 s and 8.9 s | 17.3 s and 17.4 s |
| Preview, played to its end | 719 pictures, 47 late; 754, 8 late | 2,202 pictures, 23 late; 2,079, 60 late |
| Export at 720 x 1280 | 50.7 s and 46.8 s | 129.9 s and 138.7 s; 181 s when begun at once |
| Pictures a second while exporting | about 18 | 17.5 to 18.7 |
| The file | 17.4 MB | 50.2 MB, with the music |
| Chrome's memory at its peak | 1,153 MB | 1,191 MB |

The 90-second clip with real captions and a real plan: ready after 24.8 s. An export takes about 1.7 times the length of the video on this phone.

### TE-79a (P460b)

T is 5,629 MB; E 353 MB, M30 1,153 MB, M90 1,191 MB. By the arithmetic: M(3 minutes) 1,248 MB and M(5 minutes) 1,324 MB, far under T less 1.5 GB (4,093 MB). **By memory, five minutes are possible.**

**But on a 32-bit phone memory is not what bounds it.** By addresses, with the same arithmetic on 3,310 MB (30 s) and 3,432 MB (90 s): about 3,615 MB for 3 minutes and 3,860 MB for 5, of 4,096, where the largest free stretch matters more than the sum. **Doubtful.** And the mix alone took 252 to 310 MB for 80 seconds, so by the same arithmetic about 570 to 700 MB for 3 minutes and 950 to 1,160 MB for 5, in one piece, where the largest free piece with a clip open was under 1 GB. So on a 32-bit phone **5 minutes are out of reach as the mix is made today, and 3 minutes are doubtful**. The working limit for B9 on such a phone is **3 minutes**, with the sound worker's limit raised for it, until TE-79b has run; a 64-bit phone keeps 5.

### TE-79b (P521; Galaxy M13 5G, Android 14, 32-bit Chrome, 720p, 2026-12-30, 03:10 to 04:26)

The recordings came through the phone's own file chooser; captions and plans were recorded once and answered again. Addresses: of 4,096 MB. "Outside" and "battery" are the phone's own readings.

| Run | To the editor | Chrome's memory, most | Addresses, most | Export | Outside / battery at its end |
|---|---|---|---|---|---|
| 1:54 after another job in the same tab | failed at 68 s | 1,236 MB | 3,371 MB | - | 38 / 29 C |
| 1:54, tab just opened | 82.6 s | 1,104 MB | 2,782 MB | 228.2 s, film 1:41 (2.25 times); 1,532 MB; 3,175 MB; 64 MB file; music in | 42 / 30 C |
| 2:58, sound engine up to 384 MB | 142.4 s | 1,274 MB | 2,993 MB | failed at once, twice | 45 / 31 C |
| 2:58, up to 640 MB | 125.0 s | 1,427 MB | 3,315 MB | 343.1 s, film 2:40 (2.14 times); 1,513 MB; 3,441 MB; 101 MB file; music left out | 47 / 32 C |
| 2:58, up to 640 MB, idle workers ended | 134.1 s | 1,379 MB | 3,306 MB | closed by the phone's heat guard after 333 s; 1,443 MB; 3,429 MB | 48 / 33 C |

- **What the sound engine needs for 2:58:** 583 MB (measured on the emulated phone). For 1:54 the 384 MB were enough.
- **The sections:** three of three answered at 2:58. **The framing** of the 1:54 was kept in three parts, with faces found up to its end; its last part came late.
- **Not measured:** a third whole run; 1080p (this phone exports at 720p, always); a 64-bit phone at any length; the upload and the gallery, which are the founder's.
- **The line "three of three" is not reached. The limit on a 32-bit phone: none is offered (D-1267).**
- **For the next runs:** read the outside (`dumpsys thermalservice`, SKIN), not the battery; the guard closes Chrome at about 48 C.

### TE-75, the part without hands (P462)

The phone's Home button pressed during the work on the 90-second clip and during its export, no script attached, then Chrome opened again.

| Away for | During the work | During the export |
|---|---|---|
| 30 s | went on; ready | went on at full speed |
| 90 s | went on, frozen by Android after about a minute; ready after the return | went on for about a minute, waited, went on after the return |
| 6 minutes | the same, frozen for 5 minutes | the same; finished with a good file, 472 s in all |

The page was never loaded again, and nothing was lost. So leaving is not a failure: the export waits, and the words of §15.5 say so.

### TE-74 (P461)

Files of the kit (AP-22), 8 bit, 4:2:0, no rotation, no colour tag beyond ordinary colour, sound AAC 48 kHz stereo. "Opened" is the one line of `media.worker.ts:333` opened in what the kit's proxy serves; no scratch build was needed and the tree was never touched.

| Clip | Picture | Today's page on the phone | With the line opened |
|---|---|---|---|
| `short-1080p` | H.264, 1080 x 1920, 45.2 s | taken: ready after 18.0 s with real captions; preview 982 pictures, 35 late; exported in 71.6 s | the same |
| `short-1080p-hevc` | HEVC, the same 45 s | refused: "This video uses HEVC" | taken: ready after 9.0 s (answers replayed); preview 983 pictures, 31 late; exported in 68.2 s; the pictures are right |
| `short-4k-hevc` | HEVC, 2160 x 3840, 20 s | refused: "This video uses HEVC" | taken, captions made, and only then "The picture of this clip could not be read" |
| `two-minutes` | H.264, 1080 x 1920, 1:54 | "This clip is too long", with "Make shorts from it" | |
| `all-clips` | H.264, 1280 x 720, 5:48 | the same | |
| `one-video-5min` | H.264, 1080 x 1920, 4:58 | not run: the same route by its length | |

**4K on this phone.** Asked in general, Chrome says it can decode 2160 x 3840 in both codecs; asked for the phone's own video hardware (`hardwareAcceleration: "prefer-hardware"`), it says no, and yes for 1440 x 2560 and 1080 x 1920. The second answer is the true one. So P476 asks the second question with the clip's own size before the captions are paid for, in phone mode only, and a no is answered with "Film in 1080p." **(U)**. The question is the same for an own clip as B-roll (P501).

**HDR:** no clip then; settled since by AP-23 and P476 (below).

### TE-74, HDR (P476, AP-23; Galaxy M13 5G, Chrome 158, 26 December 2026)

The clips are made ones: the same scene in normal colour, in HLG and in PQ. **A clip filmed by an HDR phone has not been tried: owed**, from the founder's father's phone.

**Colour, in the exported file, against the same clip in normal colour** (levels of 255):

| | Line | HLG | PQ |
|---|---|---|---|
| Skin, the largest difference | 8 | 3.2 | 0.7 |
| Mid grey, the largest difference | 10 | 4.1 | 5.4 |
| Pixels at 0 or 255 | at most 2 points more | 0.5%, against 0.4 to 0.5% | the same |

On this computer: HLG 4.1 and 3.9, PQ 1.2 and 5.6. The still pictures side by side looked right to the agent's eye; the founder has the sheet.

**Speed: a 12-second clip exported on the phone**, against the same clip in HEVC with normal colour (an H.264 clip also has its faces read, about 12 s, which HEVC never had: the two are not compared):

| | Tap to file | The export itself |
|---|---|---|
| Normal colour | 21.7 s | 20.4 s |
| HDR, not converted | 22.8 s | 21.6 s |
| HDR, converted on a second graphics device (tried first) | 29.5 s | 28.2 s, 38% more: over the line of a quarter |
| **HDR, converted inside the engine's own copy (as built)** | **20.8 s** | **19.6 s** |

The last two gave the same picture, bit for bit.

**The first picture** takes 1.0 to 1.2 s for HDR and 0.6 s for normal colour; right after Chrome was started 2.1 s and 1.7 s. An Export tapped in that time failed with "Busy" after 2 s: on a phone it now waits up to 8 s, and every such export got through.

**An HDR clip of 84 seconds, twice in one page:** both exported, in 139 and 144 s, at most 3,193 MB of addresses.

### TE-76, the sound's distance (P463)

A 40-second clip with a white flash and a click at the same instant every 5 seconds (0.1 ms apart in the source), exported on the phone, measured on this computer in the file:

| At | 5 s | 10 s | 14.1 s | 19.1 s | 24.1 s | 29.1 s |
|---|---|---|---|---|---|---|
| The click after the flash | 42.8 ms | 42.7 ms | 42.7 ms | 42.7 ms | 42.8 ms | 42.8 ms |

The same everywhere, so it does not drift: 2,048 samples at 48 kHz, the delay of the phone's AAC encoder (Galaxy M13 5G, Chrome 158). It is 10 ms or more: listed at CP B, not corrected in version 1.

### TE-75 and TE-76, with the founder's hands (2026-12-26; Galaxy M13 5G, Android 14, Chrome 158)

| Test | Result |
|---|---|
| TE-75, the camera opened and left, ten times | 10 of 10 came back; the page was never loaded again |
| TE-75, the same video chosen twice | the same size (46,225,710 bytes) and the same mark both times |
| TE-75, locked for 90 s during the work | not loaded again, nothing lost; frozen while locked, finished after the unlock |
| TE-75, locked for 90 s during an export | **owed**: the phone stayed on its lock screen |
| TE-76, saving 20 MB and 45 MB | both in the gallery |
| TE-76, sharing | handed over in 2 to 4 s and the apps opened. **Nobody checked that the videos arrived** |

So Record needs no fallback line, a saved short is in the gallery, and the "same file again" check of the long path can trust a phone's chooser.

### TE-77, part 1 (P465, P466; the `debug` app; Galaxy M13 5G, Android 14, Chrome 158, 26 December 2026)

| Asked | Seen |
|---|---|
| Does the hand-written project build with this computer's tools | Yes, with Android Studio's Java 21; 50 files of libraries were fetched from Google's and Maven's servers |
| A cold start, from the tap to the page's first picture | 2.99, 2.70 and 2.62 s |
| The address bar on `localhost` | Gone: the page is 781 high on a screen of 854, the rest is Android's own two bars |
| Another browser as the default | Opens in Chrome all the same, twice, 2.72 and 2.59 s. **Brave, not Samsung Internet:** this phone does not offer that one |
| The sign-in made in Chrome | Is there in the app |

| The page is told | First load | Reload | Another page | Back |
|---|---|---|---|---|
| `display-mode: standalone` | yes | yes | yes | yes |
| `display-mode: fullscreen` | no | no | no | no |
| `document.referrer` | `android-app://com.offcut.app.debug/` | not the app | not the app | not the app |
| `userAgentData.mobile` | yes | yes | yes | yes |

So `standalone` alone carries "inside the app" (D-1051), and `shownAsApp` stays as it is.

### TE-77, part 2 (P468; the `release` app on the live site; the same phone and day)

| Asked | Seen |
|---|---|
| The live `/.well-known/assetlinks.json`, read by its body | `application/json`, the upload key's fingerprint and no other |
| The `release` app before the merge | Opens, with Chrome's address bar on top |
| After the merge and the deploy, two cold starts | Full screen, no bar: the live "cannot run in this browser yet" page. Android calls the site's link "verified" |
| A cold start in aeroplane mode, Chrome stopped too | Our icon and Chrome's own "You're offline", inside the app; no crash |
| The network back | The page loads by itself, full screen |

### B3 on the real phone (2026-12-26, evening; Galaxy M13 5G, 32-bit Chrome, the `debug` app)

**The sheet over a playing video** (time between frames while it moves; the screen shows 90 a second; goal: half at most 17 ms, 95 of 100 at most 34):

| | Half | 95 of 100 | Worst |
|---|---|---|---|
| The video plays on | 11.1 to 38.5 | 33 to 89 | 133 |
| The video paused by hand | 11.1 | 16.7 | 27.8 |
| The video rests by itself while the sheet moves (D-1090), three runs | 11.1 | 22.2 to 33.2 | 83 to 116 |

The panel's own content, the video getting smaller and the canvas cost nothing that can be measured: the engine's drawing does. What is left is about four slower frames (33 to 83 ms) as the finger starts, while the engine's last pictures are drawn.

**Memory, a 90-second clip:**

| Check | B2 | B3 |
|---|---|---|
| 8 times to 9 s after Export | 0 crashes, peak to 3,022 MB | 0 crashes, peak 3,016 to 3,050 MB |
| 3 exports after a reload | 3 of 3 | 3 of 3 |
| 2 in the same page, back and the next one | both exported, peak 3,094 MB, 197 and 203 s | both exported, peak 3,119 MB, 222 and 228 s |

**Ten cold starts,** from the tap to the page's first picture: 2.50 to 3.25 s, half at most 2.7; Home's content 0.6 to 1.1 s later. No address bar and no white flash; between our icon and Home about half a second of plain dark.

### B4: the preview at 360 x 640 against 540 x 960 (2026-12-27, night; the same phone, `te73-30s`, 12 s a play)

| In turn | Pictures a second | Late | The phone's skin |
|---|---|---|---|
| 540 x 960 | 25.3, 26.3 | 1, 7 | 39.8 C |
| 360 x 640 | 25.3, 25.4 | 2, 14 | 40.0 C |
| 540 x 960 | 25.1, 25.5 | 7, 9 | 40.2 C |
| 360 x 640 | 25.6, 25.1 | 14, 0 | 40.3 to 40.5 C |

The line to stay was 2 more a second in both rounds, or 26. Neither: dropped (D-1091). At "half" and at "peek" the two could not be told apart by eye on the emulated phone. 56% fewer pixels and the same speed: the engine's drawing size is not the limit.

**Play after the editor appears:** the video could play after 0.70 to 0.76 s in three of four openings, and after 4.05 s in one, the first of a new build. A tap made at once was kept each time and played 0.25 to 0.3 s after that.

### B4: the export screen on the real phone (2026-12-27, night; Chrome, 32-bit, skin about 40 C)

**The walk by real taps, with one real call** (`te73-30s`, 27.6 s of video; the clip was handed in by the kit, because the cameras are broken): from the clip to the editor 11.4 s; the first export's "Getting ready" up to 13 s, then 48 s from the first picture to "ready" (17.4 MB, 720p).

| The screen is kept on by our page (read with no tool attached) | |
|---|---|
| The video is worked on | yes |
| The editor, the video standing | no |
| Exporting | yes |
| After Cancel | no |
| Ready | no |

| Asked for | Seen |
|---|---|
| Android's back while it exports | "Stop the export?" at once; "Stop" took 1.8 s while it draws, 6 to 10 s in the first seconds |
| Share | Android's sheet opens; back closes it and the screen is as before |
| Save | Chrome asks "Choose where to download"; accepted, the file is in Downloads; cancelled, "Save again" saves it |

**Memory, a 90-second clip:**

| Check | B3 | B4 |
|---|---|---|
| 8 times to 9 s after Export | 0 crashes, peak 3,016 to 3,050 MB | 0 crashes, peak 3,008 to 3,061 MB |
| 3 exports after a reload | 3 of 3 | 3 of 3 |
| 2 in the same page, back and the next one | both exported, peak 3,119 MB, 222 and 228 s | both exported, twice over: 192 and 198 s, 194 and 200 s; **peak 3,155 and 3,145 MB, above the line of about 3,100** (the largest free piece the same, 240 MB) |

The founder accepts up to 3,200 MB in the last row (2026-12-27).

**An export of 90 s with the phone locked** (V6.10's engine, 90 s in the dark, unlocked by the founder): it went on by itself, the longest pause 1.3 s, the page not loaded again.

**The same memory check on V6.10's engine** (after the merge, `brand_kit` off): 0 crashes of 8, peak 2,994 to 3,063 MB; 3 of 3 after a reload; two in one page both exported, 188 and 201 s, peak **3,173 MB**.

### B5: why the preview stutters, and the cure (2026-12-27; Galaxy M13 5G, Android 14, 32-bit Chrome 158; `te73-30s`, 8 to 9 s a play, skin 39 to 44 C)

**One suspect at a time, in the real editor.** Pictures a second; an even picture is 33 ms.

| What was changed | Pictures a second |
|---|---|
| Nothing (today) | 22.7 to 25; one step in twenty takes 79 to 94 ms |
| The decoded picture is not handed to the graphics | 30.0 |
| Handed over another way (external texture), or at half the size | 24.2, 24.5 |
| The decoder asked for hardware, or for low delay | 25.4, 24.1 |

**The cause.** Chrome's graphics process needs about 28 ms each time it reads a picture that came out of the phone's video hardware: once 28, twice 57, four times 113, whatever the size and the way. Our drawing (about 13) and the page's (8 to 10) come on top: 50 ms and more for a picture that has 33. A 540 x 960 picture that the processor decoded costs 8 (VP9) to 11 ms (VP8), its decoding included. The phone cannot decode H.264 on the processor.

**Making the small copy on the phone,** a picture: VP8 through a 2D canvas 27 ms, VP9 38, straight from the hardware's picture 65 to 69.

**The cure (D-1099), in turn with today's way:**

| Clip | Copied before the play | Pictures a second | Steps over 50 ms in 9 s |
|---|---|---|---|
| `te73-30s`, today's way | none | 24.9 | 60 |
| `te73-30s` | whole | 31.5, 31.2 | 3, 2 |
| The same two again on the committed build, skin 44.6 C: today's way, then the copy | none; whole | 24.5; 30.4 | 64; 10 |
| `te73-30s` | the first 12 s | 29.8 | 17 |
| `te73-30s`, played 2 s after the editor opened | 1.6 s | 24.5 | 48 |
| `wide-14s` (on its side) | whole | 30.5 | 4 |
| `te73-90s` | whole (2,678 pictures) | 30.5 | 7 |

- **Time:** 24 to 30 ms a picture while nothing else runs, so a 28-second clip is copied about 24 s after the editor opens.
- **Colour:** the same moment from the copy and from the clip, as the phone's screen shows it: under 1 of 255 apart on average in each colour. Side by side no difference is seen.
- **Memory** (`te73-90s`, then an export; the line is 3,200 MB): 3,096 and 3,198 with the whole copy, 3,187 with next to none. The second and third in the same page, one after the other.
- **The page itself** draws 49 to 59 frames a second while the copy is made; in some openings nothing moves for the first 3.2 s, with the copy and without it: the pause B4 saw, its cause not looked for yet.

### B5: the controls on the real phone (2026-12-27; Chrome, by the system's own touches)

| What | Seen |
|---|---|
| Stop in an export's first moments ("Getting ready") | the editor is back in 1.0 and 1.1 s; it took up to 13 |
| A word opened, "Next word" three times | the keyboard stays up each time |
| Undo in a message while another word is open | the keyboard stays up, the word stays open |
| The caption tapped on the video | that word opens, with the keyboard; Android's back closes both |
| The captions dragged on the video | they follow, and stay at the new height |
| The 11 style cards | their pictures are there within 0.9 s of the tap on Style |
| A brand colour | Android's own colour window opens over the brand surface; back closes the window alone, a second back the surface |

### B5: two 90-second videos made and exported in one page, with the small copy and without (2026-12-27; the same phone)

| Build | First export: seconds, most memory | Second export: seconds, most memory | Largest free block before the second |
|---|---|---|---|
| With the copy, as first committed | 194, 3,100 MB | 200, 3,256 MB | 240 MB |
| With the copy, its encoder given back during an export (kept) | 190, 3,101 MB | 201, 3,244 MB | 240 MB |
| The same build, no copy made | 198, 3,059 MB | 202, 3,140 MB | 240 MB |

All six exports were finished; no crash. The copy costs about 100 MB in this case. The founder accepts up to 3,250 MB for it (2026-12-27). Another try had the phone's screen turned off as it began: on the hidden page the export stood at "Getting ready" for the six minutes it was watched.
