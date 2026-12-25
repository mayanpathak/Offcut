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

There is no HDR clip: route C. A 20-minute video (TE-78) is still one of the kit's own.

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

## TE-79b. Five minutes on this phone (P521)

**Method.** A real recording of 4:45 to 5:00, on the real path: the choice, captions, sections, preparation, the editor, one B-roll, the export at 1080p, then at 720p. Three runs, one through the real chooser by hand. The memory of all of Chrome's processes; kills; each stage's time; how many sections answered; whether the framing path is whole, how many keys it has and whether the look's own path was used; the file's size; the temperature. The saved file played in the gallery to the end, and uploaded once by the founder, private, then deleted.

**Lines.** Three finished runs out of three. A kill in any of them is a run that did not finish. The limit is the longest of 5, 4 and 3 minutes that holds; below 3 minutes one video is hidden and moves to 1.1.

## TE-78 and G-15. The whole app, timed (P527)

| Path | Reading | Result |
|---|---|---|
| A 60-second recording to the ready editor | s | |
| Its export at 1080p / 720p | s | |
| A 20-minute video to its first ready short (the real chooser) | min | |
| The same to all shorts | min | |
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
| TE-73 | captions of one 90-second and one 30-second clip | 30 s: $0.0038 with its plan |
| TE-74 | captions of up to six short clips, once each, then replayed; the AI plan off | |
| M3's, M4's, M5's walks | one recording each: captions and a plan | |
| P510 | one long video: captions, the request for shorts, plans for its shorts | |
| TE-79b | the captions and about four plan sections, three times | |
| P525 | the founder's 5-minute recording, once | |
| TE-78 | one 20-minute video to all shorts | |

At the cap, or without credit: recorded answers, and "real calls owed".

## Results

Written here by each prompt, under its test's heading.

### TE-73 (P460; the 90-second clip follows in P460b)

Samsung Galaxy M13 5G (SM-M136B), Android 14, Chrome 158.0.8127.125, 25 December 2026; battery 33.9 to 34.4 °C.

**The eleven checks, three cold starts** (Chrome stopped between them, each of the browser's answers timed from inside the page). The slowest is the graphics adapter: 18, 30 and 41 ms. None comes near 2 seconds, so `PER_CHECK_TIMEOUT_MS` stays as it is. From the page's start to Home: 2.1, 1.2 and 0.9 s.

**The ninth check fails as it was written.** The H.264 encoder, by its own answers and by real encodes:

| Upright | Lying down |
|---|---|
| 1080 x 1920: refused, at every profile, level, mode and acceleration asked | 1920 x 1080: yes, about 34 pictures a second |
| 1080 x 1440 and smaller: yes; 720 x 1280: about 52 pictures a second | |

There is no H.264 encoder in software. **(S)**, asked at once; the founder's answer: such a phone exports at 720p (**D-1084**). With it all eleven checks pass on this phone.

**The 30-second clip, first run** (captions and plan for real; the memory was read during the run, which slows it): ready after 18.7 s, of which captions about 4 s and the plan about 4 s; the export of its 27.6 seconds at 720 x 1280: 45.3 s of rendering, 53.2 s in all, about 18 pictures a second; the file 17.4 MB. This export had no music: the asset host does not let in the test address, a fault of the test set-up and not of the phone. Not yet read: the preview's pictures a second, and clean times without the memory reader.
