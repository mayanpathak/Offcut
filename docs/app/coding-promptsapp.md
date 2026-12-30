# Offcut "App": coding-promptsapp.md (Setup, Prompts 457 to 533, with P525b, P525c, P533b and P533c of AP-27, Close)

Source documents: `docs/app/appimplementation.md` (the plan, draft 5, the final draft: **§n**; decisions **D-980 to D-1083**, D-1084 to D-1089 taken while building, D-1090 to D-1099 and D-1230 to D-1243 taken since, D-1244 on free; the founder's answers **AP-1 to AP-27**; declared changes **DC-73 to DC-85**), `docs/app/appbuildplan.md` (the build plan, **BPn**: batches **B1 to B11**, milestones **M0 to M10**, the stops) and `docs/app/experiments.md` (**TE-73 to TE-80**, G-15). `TS`, `PS`, `BP` are the specs; **App CL** is `docs/app/appchangelog.md` (Entry 1 is Setup's). Written 2026-12-25 against the code at `29a8993`. Every file and line the prompts name was opened by the three audit rounds (`reports/app-audit-1.md` to `-3.md`, outside the repo).

**How to use.** The founder types `Run app B1` to `Run app B11`, with `Run app B10b` after B10, then `Run app Close`, then `Run app B12`; `continue` after a pause or a crash. `sh2clips/app-runner.md` (outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch, in its first ten minutes:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed; ask them **all at once, as clickable options** (the recommended one first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order **without stopping**.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test; the gate; the entry; tick plan §5.2; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Tests are lean, and run once (plan §14).** Per prompt: the new tests; the existing tests of each old file touched, by test file; the type check and the linter of the touched package. A check that fails is fixed, never skipped; no test is weakened.
4. **Milestones.** A prompt marked "Milestone M<n>" ends by running BP3's list and writing each line's result into its entry.
5. **Stops.** (U): decided unattended, take the stated default, mark the entry "Decided unattended (reversible)". (S): commit what is proven, stop, put the question first in the report. Plan §18.4 and BP4 settle the known ones. If the founder is at the keyboard, ask and go on with the answer.
6. **The real phone.** A line marked (phone) needs the phone on the cable, awake and unlocked. If it is not there, the line is "owed": listed first in every report, run at the next chance, holding nothing (except in B1 from P460 on).
7. A prompt too large stops at a clean point, commits what is proven, and the rest is `P<nn>b` in the same batch.

**Think first (every prompt).** A short plan in the scratchpad: the files to touch, the frozen tests that must not change, the tests to run, **the one thing most likely to break**, and **what a computer sees after this prompt (it must be: nothing new)**. Then the previous prompt's five lines in `$KIT/handoff.md`.

---

# Standard Agent Block (SAB): read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut-app
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
KIT=/c/Users/Mayan/app-review/kit            # durable: handoff.md, session-answers.md, base/, stack/, harness/, phone/, logs/
OLDKIT=/c/Users/Mayan/v6.9-review/kit        # read only: scripts and recorded answers are copied from it once, in Setup
ADB="$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe"
BASE=$(cat $KIT/base.txt)                    # 7dedca7 since B10b (f464686 in B10, b328309 in B4, 7ca07f6 in B3, first 29a8993)
git branch --show-current                    # app-build, always
```

This folder has no `.env`. A command that needs the local database reads its one value from the sibling `offcut/.env` by name, never printed. `$SCRATCH` is the session's scratchpad; anything a later batch needs goes in `$KIT`. `ffmpeg` and Windows Python take `cygpath -m` paths; Git Bash rewrites `/sdcard/…` for `adb`: set `MSYS_NO_PATHCONV=1` for that one command; never edit a script while it runs; never use `drawtext`; before a Rust build check C: has at least 10 GB free.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, by `grep -n` then the range; code by symbol then a ranged read. Never the plan, a spec or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file, §6 every new name.
3. **The line numbers are the base's** (`29a8993`). After an earlier prompt added lines, find the place by its symbol or text.
4. Verify that the previous prompts' outputs behave as this prompt assumes; if not, the smallest compatible correction, reported.
5. **Precedence.** The founder's requirements (plan §1.6) and AP-1 to AP-22, then D-980 to D-1099, bind, also where they refine TS, PS or BP.

**During implementation**

1. Only this prompt's scope. What the plan does not name is left out. A new file under `crates/`, `web/`, `scripts/` needs its TS §5 row in the same commit (`android/` does not).
2. **New behaviour goes into new files.** An old file changes only if §15.2 lists it: table A by added lines, table B by the named line with its `ALLOW` row, both in the same commit. Anything else: BP4.
3. **Not touched at all** (§15.2's last paragraph): `server/`, `crates/offcut-api-types`, every crate but the four named, `index.html`, `vercel.json`, `messages.ts`, `routes.tsx`, `start-app.ts`, `eslint.config.js`, the editor's closed files, every golden, snapshot, fixture and existing spec.
4. **A computer sees nothing.** Phone screens are reached by `lazy()` or `import()` behind `phoneState().phone`; the few files a computer does fetch are §6.3's table and do nothing there. **Three rules (§6.2):** nothing at a file's top level reads `phoneState()` or `pricesHidden()`; a guard stands after the component's last hook; both are plain functions, not hooks.
5. **No top-level `await`** in the entry or the boot.
6. **No price, ever:** a phone component never reads `PRICES_USD` or a string with a price; the guards read `pricesHidden()`, not phone mode.
7. Every phone style rule stands under `:global([data-device="phone"])` in an old file, or in `phone.module.css`. Numbers come from `phone-tokens.css`. Every tappable thing is at least 48 x 48 px with 8 px between; nothing is wider than the screen at 360 px; no text below 13 px, no field below 16 px.
8. Words only in `copy/phone-words.ts` and `copy/phone-overlay.ts`, taken from plan §12; no banned word (§12.5). **No use case imports `copy`.**
9. No source file over 700 lines. Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened test, no stub, no TODO standing in for scope.
10. **Secrets.** Never print, log, commit or paste a value from any `.env*`, a token or a key; never source `.env.deploy`. A provider's key is read by name inside the kit's server process only, with the pre-flight's yes. The signing password is typed by the founder in their own terminal and never seen. No `*.jks`, `*.keystore`, `*.apk`, `*.aab` in git.
11. **Privacy.** Never write the phone's number, serial number or IMEI anywhere: do not keep the output of `adb devices` or `getprop` whole. No photo, video, notification or file of the founder's phone is opened beyond the clips made for this release. The founder's clips stay in `$KIT`; no title, link or words of a real video in the repo.
12. **The phone is the founder's.** Install only our two packages; change no setting but `adb reverse` and, with their yes, stay-awake; uninstall nothing of theirs; delete only what this release put there. **Never upload, post or send anything from it.** **Its cameras are damaged (AP-22):** wherever a prompt says a recording, a clip, a long video or five minutes "of the founder's own", the files of `$KIT/clips/` stand in (the table in `experiments.md`, TE-74), copied to the phone's `Movies/Offcut` folder and opened with "Choose a video"; they are removed from the phone at the Close.
13. **Real calls only where a prompt says** (§16): $0.50 in all; the ledger before and after.
14. **No new dependency,** and nothing is installed beyond the two yeses of B1's pre-flight.
15. Never stage `web/dist*/`, `testclips/`, `corpus/`, `fixtures/.gen*`, `.env*`, `local.properties`, a video, or anything from `$KIT`. Long runs detached, logs in `$KIT/logs/`; no foreground command over 10 minutes. Stop only programs the session started, by process id. Scripts are written with the Write tool, never through an unquoted heredoc with backticks.
16. **Builds:** `dist-phone` only through `$KIT/harness/build-keyed-phone.sh`; the Android project only through `$KIT/harness/build-android.sh`. `$KIT/base/tree` is a build of the base and is never edited.
17. **Branch.** Commit on `app-build` only (and P467's one file on `app-assetlinks`); push only where a prompt says, after `cargo deny check` and `gh repo view --json visibility` (on PRIVATE: no push, say so, go on). Never push `main`, force-push, merge, tag, or change Render, Vercel or GitHub settings.
18. The study folder and `offcut-helper-yt/` are not needed by any prompt and are never named or edited. The folder `offcut/` belongs to V6.9's Close: nothing in it is changed.

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then the tests of point 3 above; then `bash scripts/app-gate.sh > $SCRATCH/gate.txt; echo $?` (read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. An entry of about 20 lines in App CL in the same commit: what changed, differences from the plan, the DC lines, each `ALLOW` row added, readings and real calls with the running total, the tests with their counts, the milestone's lines, "decided unattended", what is owed, "Found, not fixed". Commit `App P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>`.

---

# Batch B1: The phone, measured (day 1)

## Setup: the folder, the gate, the kit, the phone. **Milestone M0**

**Effort: High.** **Depends on:** B1's pre-flight (two yeses: the package install; the Android downloads may be a no).

**Objective.** `app-build` holds these documents; the bare folder can build and test; the gate is one script; the kit answers a phone with no script attached.

**Read first.** Plan §1A, §3, §15.2's first and last paragraphs, §15.7, D-1076; `scripts/v69-gate.sh` once, whole; `$OLDKIT/stack/` (`api-meter.sh`, `proxy.mjs`, `stack.sh`, `signin.sh`, `ledger.sh`, `make-creator.sh`), `$OLDKIT/harness/build-keyed-control.sh`, `$OLDKIT/harness/p455-suites.sh`, `$OLDKIT/inventory.md`.

**Do.**

1. The tree: `app-build` at `29a8993`, only `docs/app/` untracked. `$KIT` with `logs base stack harness phone keys-public replay clips pictures m7 te79b`; `29a8993` into `$KIT/base.txt`; `handoff.md`; `session-answers.md` with the pre-flight's answers.
2. **The folder made ready** (D-1076): `pnpm install --frozen-lockfile`; `fixtures/.cache`, `fixtures/.gen`, `fixtures/.gen-local` copied from `../offcut/`; the wasm built by the repo's own script; the web type check answers. `git status` shows no changed lock file.
3. **The base folder:** `git worktree add --detach $KIT/base/tree 29a8993`, made ready the same way.
4. **The stack.** Copied from `$OLDKIT/stack/` and pointed at this kit: the API's program as it is there (no server file differs), its placeholders, the ledger, the sign-in; the test account set to Creator. **`proxy.mjs` on 4184** in front of the preview (4183) and the API (8080), with the live site's two isolation headers. With its replay switch on it answers `/api/v1/transcribe`, `/api/v1/plan` and `/api/v1/shorts` itself from `$KIT/replay/<clip>/`, chosen by a file `$KIT/stack/clip.txt`; it serves test clips under `/kit/` and the debug link file at `/.well-known/assetlinks.json`. One script brings all up, one takes it down by the recorded process ids.
5. `scripts/app-gate.sh` from `v69-gate.sh`: base, branch, `ADDITIVE` = table A plus table B's files, `ALLOW` empty, §15.7's rules; the key values read by name from `../offcut/.env`, failing if it cannot be read; the runner's first line, whole, is found in no file but the gate itself. Each list proven once by a scratch change that makes it fail, then undone.
6. `harness/build-keyed-phone.sh` from the control one (it runs from P457 on). `harness/phone.mjs`: attaches Playwright to the phone's Chrome through `adb forward tcp:9222 localabstract:chrome_devtools_remote`, reads one page, detaches. `harness/mem.sh`: Chrome's memory, summed (`experiments.md`).
7. `.gitignore`: `web/dist-phone/`, the Android lines. App CL Entry 1: the release opened, the base, what is in and out, DC-73 to DC-85 named.
8. (phone) The model and versions written from the screenshots; the memory total read; `adb reverse tcp:4184 tcp:4184`; `phone.mjs` reads a page.
9. Commit `App setup: the documents, the gate, the kit`. No push.

**Stop and ask.** The tree is not as step 1 says; the package install changes the lock file or fails: **(S)**. The phone is not there: go on to P459, then **(S)** at P460.

**Acceptance.** M0's lines but the last.

---

## P457: The flag, the test build, the Playwright projects

**Effort: Medium.** **Depends on:** Setup.

**Objective.** `phone` exists, default off; `dist-phone` is served on 4183; a phone-sized project runs.

**Read first.** Plan D-986, D-1007, §6.1; §15.2's rows for `features.ts`, `features.test.ts`, `package.json`, `playwright.config.ts`.

**Do.**

1. `features.ts`: the member, its default, the rule of ten (each missing one throws, by name), the returned member. `features.test.ts`: the added lines and the one changed line `:9`.
2. The root `package.json`'s two scripts; `playwright.config.ts`: `PHONE_URL`, `PHONE_BUILT`, `media-phone` (Playwright's own Android phone, touch, 360 x 740), the two `screens` projects, the server entry.
3. Build `dist-phone`; read the built flags object. A scratch spec on the emulated phone prints `userAgentData.mobile` and `.platform` in the page and in a worker; written down, deleted.
4. The `screens` project once on `dist-control`: its pictures to `$KIT/pictures/control-base/`; the states it cannot draw listed.
5. (phone) `http://localhost:4184/app` opens on the phone and shows today's "not supported" page: M0's last line.

**Stop and ask.** A worker of the emulated phone does not report "mobile": the worker's answer is set by the hook in tests **(U)**.

**Acceptance.** The features test; the flags of the build; `gate: ok`.

---

## P458: Phone mode

**Effort: High.** **Depends on:** P457.

**Objective.** The page knows, once and before the first picture, whether it runs on an Android phone, whether it is inside the app, and whether prices are hidden; the gate lets that phone past its first check only.

**Read first.** Plan D-987, D-988, D-1027, D-1028, D-1050, D-1051, §6.2, §6.3's first block; `web/src/main.tsx`; `capability.ts:60-100`, `:255-275`; `eslint.layers.js`; `eslint.control.js`.

**Do.**

1. `platform/phone.ts`, `state/phone-store.ts`, `usecases/start-phone.ts` as §6.2 writes them; `phoneRoot` and `setPhoneRoot` with `PhoneRootComponent` declared there (D-1078).
2. `main.tsx`: two imports, `function start() {` and `}` around lines 11 to 17 untouched, §6.3's six lines. `ui/phone/boot.ts` with an empty `bootPhone`.
3. `capability.ts:265`, with its `ALLOW` row.
4. `web/eslint.phone.js` and the two lines of `eslint.layers.js`.
5. Tests: every mix of flag, hint, platform and the "denied" mark; iPhone and tablet out; `shownAsApp` by each of its three signs; `pricesHidden` never withdrawn; the gate's line with each other check failing; the source test on top-level `await`; the built phone page reaches its first picture; a boot that fails ends in today's page with no price.

**Stop and ask.** None beyond §18.4.

**Acceptance.** The tests; a computer on `dist-phone` runs `decidePhone()` and nothing else (no request for a phone file); `gate: ok`.

---

## P459: The boot

**Effort: High.** **Depends on:** P458.

**Objective.** On a phone the boot lays the words, stores the root, and today's page is drawn inside it; a failure ends in today's page.

**Read first.** Plan D-990, D-995 (its overlay sentence), D-1036, D-1051 to D-1053, D-1057, D-1078, §6.2 "The test hook", §6.3 whole, §6.9; `App.tsx`; `ui/dev-hooks.ts:170-180`, `:250-260`; `routes.tsx`.

**Do.**

1. `PhoneRoot.tsx` (`DataRouter`, `ReactElement`), `PhoneBoundary.tsx` (React only), the lines of `App.tsx`; `data-device` and the viewport, on and off with the address; `/` to `/app` inside the app, before the first render and on a later move.
2. `copy/phone-overlay.ts`: the type, `layPhoneWords()` for strings, functions, the three spread copies, the legal sections by `heading`; one or two entries so that it is proven; the test over the ten import-time places.
3. `dev-hooks.ts`: the seed kept, `phoneSeed`. The hook can hand a file from `/kit/` to the page.
4. Rebuild. Read the built names; fix §6.3's pattern and table in the plan; a scratch check that a computer fetches none of them but the table's.
5. (phone) Today's desktop page opens on the phone past the gate.

**Stop and ask.** BP4's row on built names.

**Acceptance.** The tests; the boundary's test (a lazy screen that fails to load: the mark, one reload, no loop); `gate: ok`.

---

## P460: TE-73 and TE-79a: does the engine run on this phone?

**Effort: High.** **Depends on:** P459, the phone. **The prompt that decides whether this phone can carry the release.**

**Objective.** Known on day 1: the checks and their times, the speed of each stage, the memory, and what five minutes would need.

**Read first.** `experiments.md` "For every reading", TE-73, TE-79a; plan D-1008, D-1048, D-1079, §18.4's TE-73 and TE-79a rows; `capability.ts:20-30`.

**Do.**

1. The two kit clips through today's page on the phone, by the hook: captions once for real, saved to `$KIT/replay/`, replayed afterwards. Every reading of TE-73's tables.
2. TE-79a's three memory readings and its arithmetic. The working limit for B9 written into `$KIT/handoff.md`.
3. If a check only misses its 2 seconds: `capability.ts:26` waits longer when `phoneAllowed()`, with its test and its `ALLOW` row.

**Stop and ask.** A check fails that a longer wait does not cure, or no GPU device opens: **(S)**, with the reading and the choices. Slow but working: **(U)**. Five minutes out of reach: §18.4's row **(U)**, said first in the report.

**Acceptance.** Every cell filled or its reason; the real calls in the ledger; `gate: ok`.

---

## P461: TE-74: phone video

**Effort: High.** **Depends on:** P460; the files in `$KIT/clips/` (AP-22: no HDR clip, so route C and no HDR stills on CP A).

**Objective.** What the phone's camera films, what the page can take, and how HDR looks through Chrome, ready for the founder's eye.

**Read first.** `experiments.md` TE-74; plan §10, D-1001, D-1039, D-1040; `media.worker.ts:325-340`; `asset.worker.ts:120-160`.

**Do.** The method of TE-74. The locks opened in the working tree for a scratch build only, reverted after it. The captions of the six clips once for real, saved. The stills side by side at the same instant, into `$KIT/phone/te74/`.

**Stop and ask.** No HDR clips: route C **(U)**. A 4K clip under 90 seconds refused: the words "Film in 1080p." **(U)**.

**Acceptance.** The table of six clips; the pictures; the tree clean of the scratch change; `gate: ok`.

---

## P462: TE-75: the phone's habits

**Effort: Medium.** **Depends on:** P460. Runs beside P463 where the founder's hands allow.

**Objective.** What Android does to the page while the camera is open, when the person leaves, and when the screen locks.

**Read first.** `experiments.md` TE-75; plan D-993, D-1066, §15.5.

**Do.** The method of TE-75, from a phone sheet for the camera and chooser parts; leaving, returning and locking by `adb`, with the script detached and the proxy replaying. Each case: went on, waited, or stopped; what the screen said.

**Stop and ask.** The page is lost more than once in ten: the fallback line **(U)**.

**Acceptance.** The table; which words of §15.5 each case needs; `gate: ok` if anything was committed.

---

## P463: TE-76: save and share

**Effort: Medium.** **Depends on:** P460.

**Objective.** Where a saved short lands, whether sharing reaches three apps, and how far the sound is from the picture.

**Read first.** `experiments.md` TE-76; plan D-999, D-1011.

**Do.** The throwaway kit page with one button. The founder makes the shares: a chat with themselves, a draft that is not posted. The sound's distance measured on this computer from the exported file.

**Stop and ask.** The gallery does not show a saved short: Save uses the picker **(U)**.

**Acceptance.** The readings; nothing of the page in the repo.

---

## P464: The phone's sizes, and the look; push 1. **Milestone M1**

**Effort: High.** **Depends on:** P460 to P463.

**Objective.** The numbers of §7 are tokens, and the founder can choose a look on their own phone.

**Read first.** Plan §7 whole, §8.1, §8.4, §8.5, §8.6, D-1080, §18.2 CP A; the design tokens in `tokens.css`.

**Do.**

1. `ui/styles/phone-tokens.css` under `[data-device="phone"]`, loaded by the boot.
2. **CP A,** in `C:/Users/Mayan/app-review/cpa/`: the phone's numbers first, in plain words (can this phone hold five minutes: yes, doubtful, no); then six screens in look A and look B at 360 x 800, **drawn at the real sizes** (two rows under the video, the sheet at 40%, the B-roll button in its place); the HDR stills; the icon; the message when Chrome is missing. Four questions, each with a recommended answer. The page opens on the phone through the proxy. The drawings are throwaway: nothing in the repo is built from them.
3. M1's list. Push 1. The draft pull request `app-build` → `main`, titled "Offcut app (dark)".

**Stop and ask.** CP A does not hold the chain: look A and route C until it is answered **(U)**.

**Acceptance.** M1's lines; the pictures looked at by the agent at 360 px before the founder sees them.

---

# Batch B2: The wrapper (day 1 to 2)

**The whole batch may be owed** (§18.4): a no to the downloads, or a project that does not build, moves the build on to B3.

## P465: The Android project by hand, `debug`, installed (TE-77, part 1)

**Effort: High.** **Depends on:** the downloads' yes; P459.

**Objective.** An app icon on the founder's phone opens the test build full screen in Chrome.

**Read first.** Plan D-1003, D-1006, D-1045, D-1064, D-1081, §4's `android/` tree, §6.10 whole, §11.1; `experiments.md` TE-77.

**Do.**

1. The files of §4, by hand, with §6.10's exact names; `asset_statements` a `resValue` of each variant; the four wrapper files copied from the local project; `local.properties` ignored.
2. `$KIT/harness/build-android.sh`: `JAVA_HOME` = Android Studio's `jbr`; `gradlew --no-daemon assembleDebug`. What it downloaded is listed in the entry.
3. The merged manifest read: the libraries' shortcut activities taken out, their private permission expected, nothing else unplanned.
4. (phone) Installed; three cold starts timed; the script attached to the page inside the app.

**Stop and ask.** It does not build after one honest look: B2 owed, B3 starts **(U)**.

**Acceptance.** The app opens the test build; a picture of it in `$KIT`; `gate: ok`.

---

## P466: The wrapper's corners

**Effort: Medium.** **Depends on:** P465, the phone.

**Objective.** "Inside the app" is known to be right, and the phone's other browsers do not break it.

**Read first.** Plan D-1006, D-1051, §6.11, §11.4.

**Do.** The debug link file (the package `com.offcut.app.debug`, the debug key's fingerprint) served by the proxy; the address bar gone or not. Samsung Internet as the default browser, set and set back by the founder. `display-mode`, the referrer and `mobile` at the first load, after a reload, after a Back link: `shownAsApp` corrected if a sign is missing, with its test. The sign-in shared with Chrome.

**Stop and ask.** The bar stays on `localhost`: accepted, written down **(U)**.

**Acceptance.** The table; `gate: ok`.

---

## P467: The upload key, `release`, the link file

**Effort: Medium.** **Depends on:** P465; the founder for five minutes.

**Objective.** The key exists, only the founder can use it, and the live site can be told about it.

**Read first.** Plan D-1004, D-1064 "Keys", §6.11, §11.1 "The key", §11.2.

**Do.**

1. `$KIT/harness/make-key.sh`, which the founder starts in their own terminal: `keytool` asks for the password itself; the key goes to `C:/Users/Mayan/app-review/keys/`; the script prints the fingerprint only and says to keep a copy.
2. `$KIT/harness/sign-release.sh`: reads the password without showing it, `gradlew --no-daemon bundleRelease assembleRelease` with it in that process's environment only. `app/build.gradle` leaves `release` unsigned when it is missing.
3. A worktree on `app-assetlinks` from `origin/main`: `web/public/.well-known/assetlinks.json` with the upload fingerprint only, its TS §5 row, one commit, pushed, its own pull request. The founder's steps for the merge, with the sentence: not while a step of V6.9's Close is running; the merge deploys the server and the site.

**Stop and ask.** The founder is not there: the `release` lines are owed **(U)**.

**Acceptance.** The JSON parses; the fingerprint is the key's; no key or password in any log; `gate: ok`.

---

## P468: The `release` build against the live site (TE-77, part 2); push 2. **Milestone M2**

**Effort: Medium.** **Depends on:** P467; the founder's merge.

**Objective.** The real package, on the real site, full screen, and calm without a network.

**Read first.** Plan §6.10, D-1064 "Launches"; `experiments.md` TE-77 part 2.

**Do.** The live link file read by its body. (phone) The `release` app beside the test app: the live "not supported yet" page full screen; one good online start, then a cold start in aeroplane mode. M2's list. Push 2.

**Stop and ask.** Not merged yet: owed **(U)**. It closes itself offline: written down, first in the report **(U)**.

**Acceptance.** M2's lines; `gate: ok`.

---

# Batch B3: A recording reaches the editor (day 2)

## P469: The sheet

**Effort: High.** **Depends on:** P464.

**Objective.** The one container every phone screen uses: a sheet that opens, drags, settles and closes on Android's back, above the keyboard.

**Read first.** Plan §6.4, D-991, D-1034, D-1035, §7 "Sheet heights", "Movement".

**Do.**

1. `BottomSheet.tsx` (peek, half at 40%, full; pointer drag; `transform` only; none under "reduce motion"), `use-back.ts`, `use-insets.ts`, `phone.module.css`, `PhoneAsk.tsx` with its four questions' words in `copy/phone-words.ts`.
2. `overscroll-behavior-y: contain` on `<html>` in phone mode.
3. Android's back against a native `<dialog>`: tried on the phone (or the emulated one), written down.

**Acceptance.** Tests: the settle arithmetic; `useBack` (open, close by back, close by tap leaves no stray entry, two nested sheets); focus moves in and returns. `gate: ok`.

---

## P470: The primitives by touch

**Effort: Medium.** **Depends on:** P469.

**Objective.** Every existing button, switch, slider and choice is a finger's size on a phone, and a disabled one can say why.

**Read first.** Plan D-989, D-1032, §7; `primitives.module.css` and `controls.module.css` by selector; `Tooltip.tsx:75-131`.

**Do.** The touch blocks appended to the two style files; the `onClick` of `Tooltip.tsx` after `:89`, only inside `[aria-disabled="true"]`.

**Acceptance.** The tooltip's test (a disabled button's tap shows the reason; an enabled icon button's tap shows nothing; no change without phone mode); the `primitives` tests; `gate: ok`.

---

## P471: Home and the way in

**Effort: High.** **Depends on:** P469, P470.

**Objective.** Record or Choose brings a video in, whatever its length, and never harms work that is running or finished.

**Read first.** Plan D-992, D-993, D-1002, D-1075, §6.5 whole, §8.1; `EditorPage.tsx`; `import-source.ts:100-165`; `state/blockers.ts:30-70`; `continue-source.ts:30-60`; `machines/source-machine.ts:78-125`.

**Do.**

1. `PhoneEditorPage.tsx` and the early return in `EditorPage.tsx` (inside `PhoneBoundary` and `Suspense`).
2. `PhoneHome.tsx`: the two inputs with §6.5's exact attributes, Continue, the counter, "Try a sample" where the build has it, the lost recording's line.
3. `phone-intake.ts`: `canTake()` with its full list of busy states, asked before the chooser and again before `dropSource`; a short file handed to the clip editor by the intake itself; the finished list restored once the clip is let go; `navigator.storage.persist()` at the first video.

**Stop and ask.** None beyond §18.4.

**Acceptance.** Tests: each refusal; each busy state; a list, then a short clip, then Home: the Continue card is there; the lost recording's mark. `gate: ok`.

---

## P472: Sign-in on the phone; never the model

**Effort: High.** **Depends on:** P471.

**Objective.** A person signs in once, before the first video, and no failure of the cloud ever starts a 215 MB download.

**Read first.** Plan D-994, D-995, D-1031, D-1078, §8.2, §12.2, §12.3c; `run-pipeline.ts:245-310`, `:380-409`; `pipeline-steps.ts:180-200`; `workers/rpc.ts:40-50`; `SignInDialog.tsx:30-145`.

**Do.**

1. `PhoneSignIn.tsx` (a full sheet: the address, "Open the link on this phone.", "Send again", "Use another email", the caption line with the privacy link); `phone-signin-return.ts`: a refresh each time the page comes forward while a link is out.
2. The two guards of `run-pipeline.ts`: `WorkerCallError`, `E_MODEL_DOWNLOAD` or `E_API_RATE_LIMITED`, `await chain;` first in the second. The overlay's words for that code.

**Stop and ask.** BP4's row on the code.

**Acceptance.** Tests: a "device" answer and a cloud failure end the clip with "Try again" and never touch the model's loader; a sign-in failure shows its own words; the refresh stops when signed in. The existing `run-pipeline` tests. `gate: ok`.

---

## P473: The work screen

**Effort: Medium.** **Depends on:** P472.

**Objective.** While a clip is prepared the phone stays awake, says what it does, and can be stopped.

**Read first.** Plan D-1000, D-1038, §6.7 first point, §8.3, §9.8's first rows; `ProcessingCard`; `run-pipeline.ts:375-409`.

**Do.** `PhoneWork.tsx`: the steps, the progress, "Keep Offcut open until it is done.", Cancel, "Process again", "Start over", the refused and failed cards, the music wait, "Checking…". The lock's four lines in `run-pipeline.ts`.

**Acceptance.** Tests: the lock taken in phone mode only, released on success, failure and Cancel. `gate: ok`.

---

## P474: The editor's frame

**Effort: High.** **Depends on:** P473.

**Objective.** The founder's video plays on the upper part of the phone, and every panel opens below it.

**Read first.** Plan D-989, D-1080, §7, §8.4; `ui/layout/SidePanel.tsx` and the preview's mount by symbol; `editor.module.css`, `panel.module.css` by selector.

**Do.** `PhoneEditor.tsx`: the same preview canvas on top, the place of the two rows, the sheet with the five tabs on its edge, each tab's existing panel inside; the blocks appended to `editor`, `panel`, `preview`; the watermark line; the small preview at "full".

**Acceptance.** Pictures at 360 x 740, 360 x 800, 412 x 915, looked at: nothing cut, nothing wider than the screen, the preview's height within §7's; the canvas is not mounted twice; `gate: ok`.

---

## P475: The app bar and "Start over?"

**Effort: Medium.** **Depends on:** P474.

**Objective.** Back, undo, redo, the saved state and Export, always in reach, and no clip lost by a stray back.

**Read first.** Plan §8.4 first point, §9.1, D-989's copied logic, D-1034; `TopBar` by symbol.

**Do.** `PhoneAppBar.tsx`, with the export's counter and blockers on the line under it; back asks "Start over?" (or returns to the list for a short of a list). The logic copied from `TopBar` and `SidePanel` is named in a comment at its head (§21).

**Acceptance.** Tests: back with and without edits; undo and redo states; each blocker's line. `gate: ok`.

---

## P476: Phone video accepted (done in B2)

**Moved to the start of B2 by the founder, 2026-12-26 (AP-23): HDR is accepted, with a conversion of our own.** The numbers that must hold, against the same clip in normal colour: skin within 8 levels, mid grey within 10, at most 2 points more pixels at 0 or 255, the export at most a quarter slower. The phone's video hardware is asked whether it plays the file before anything is paid for (D-1087).

**Effort: High.** **Depends on:** P461, P471.

**Objective.** The recording a phone makes is taken, and HDR follows one constant.

**Read first.** Plan D-1001, D-1037, D-1039, D-1040, D-1058, §6.8, §10; the exact lines of §15.2 table B.

**Do.** `phone-video.ts`; `workers/media/phone-hevc.ts` with the route's constant; the three `hdr_ok` places; `media.worker.ts:333`; `asset.worker.ts:129`, `:155`; the HDR card's phone words. The constant says "accepted" (AP-23).

**Acceptance.** Tests for each route: `hdrOk`, `hevcClipOk`, `hdrBrollOk`, all false on a computer; (phone) the founder's 1080p recording becomes an edited clip. The `import-clip` and `import-source` tests. `gate: ok`. No push.

---

# Batch B4: Export and share (day 2 to 3)

## P477: Save and Share

**Effort: High.** **Depends on:** P463, P475.

**Objective.** A finished short waits for the person's tap in place of a silent download, whichever of the five buttons started it.

**Read first.** Plan D-999, D-1030, D-1056, §6.6; `start-export.ts:205-235`; `export-delivery.ts`.

**Do.** `platform/phone-share.ts`, `usecases/phone-deliver.ts` (it does not import `phone-share.ts`), `state/phone-ready-store.ts`; the one import and one line in `start-export.ts` (699 lines after it).

**Acceptance.** Tests: `phoneTakes` false on a computer (the download goes on as today), true on a phone; the share's three answers; 50 MiB exactly, and one byte more; the ready store holds one. The `start-export` tests. `gate: ok`.

---

## P478: The export screen

**Effort: Medium.** **Depends on:** P477.

**Objective.** The person sees how far it is, keeps the phone awake, and ends on "Your short is ready".

**Read first.** Plan §8.5, §12.3, D-1038; `ExportOutcome`, `ChangeSummary`, `PostExportQuestion` by export.

**Do.** `PhoneExport.tsx`: working, ready, failed; Share (or "Save it, then share it from your gallery."), Save to phone, Done; the lock held while an export runs; back asks "Stop the export?".

**Acceptance.** Tests: each state; the lock let go at the end, on failure and on Cancel. `gate: ok`.

---

## P479: The export's other doors

**Effort: Medium.** **Depends on:** P478.

**Objective.** The last free export's question, "Try again", "Faster: 720p" and the saved file offered again all end on the same screen.

**Read first.** Plan §9.8, §12.3, §12.3c; `ExportButton.tsx:90-115`; `ErrorPanel.tsx:100-108`; `FasterExport.tsx`; `messages.ts:160-168`.

**Do.** The question as a phone sheet with §12.3c's words (no pointer to the paid plan); the others through `deliver()`'s line, each tried.

**Acceptance.** A test for each of the five starts; `gate: ok`.

---

## P480: Play, scrub, step

**Effort: Medium.** **Depends on:** P474.

**Objective.** The two rows under the video.

**Read first.** Plan D-1080, §7 "Transport", §8.4, §9.1; the transport's store functions by symbol.

**Do.** `PhoneTransport.tsx`: the scrub bar over the full width (48 px to hit); below it play, the time, one frame back and forward (a long press repeats), and at the right end the **place** of the B-roll button, kept free. Tap on the preview plays and pauses.

**Acceptance.** Pictures at 360 and 412 px with the place filled by a dummy; every target 48 px, 8 px apart; tests of the stepping. `gate: ok`.

---

## P481: The first path, tested

**Effort: Medium.** **Depends on:** P471 to P480.

**Objective.** One spec walks the phone from Home to "ready".

**Read first.** Plan §14.1 "The emulated phone"; one existing keyed media spec for its replays.

**Do.** `web/tests-e2e/phone.spec.ts`: Home, sign-in, a clip by the hook, every tab opens, the export to "ready", Share stubbed, Save; at 360 x 740 and 412 x 915. Four checks as one helper, run on every screen: nothing wider than the screen; no tappable thing under 48 px; no banned word; no price.

**Acceptance.** Green twice in a row; the `tests-e2e` type check; `gate: ok`.

---

## P482: On the real phone; push 3. **Milestone M3**

**Effort: Medium.** **Depends on:** P481, the phone.

**Objective.** On the founder's phone, a recording becomes a shared short.

**Read first.** BP3 M3; plan D-1046.

**Do.** The phone sheet for the founder (one page, big steps, a box for what went wrong). One real recording: Record, the short, Share to their own chat. Each step's time and picture into `$KIT/phone/m3/`. What is wrong is fixed here if it is small, else its own `P482b`. Push 3.

**Acceptance.** M3's lines, or "owed"; the real call in the ledger; `gate: ok`.

---

# Batch B5: Every control (day 3)

**For every prompt of this batch:** the panel is reused inside the sheet; the work is its touch block, what hover or keys did, and pictures at 360 px looked at. Each ends with its rows of §9 tried by touch on the emulated phone.

## P483: Captions by touch

**Effort: High.** **Depends on:** P474.

**Objective.** Tap a word, type, Done.

**Read first.** Plan D-1033, D-1055, §9.2, §8.4; `CaptionEditor.tsx:175-200`, `:380-420`; `CaptionWordControls.tsx:30-60`.

**Do.** `PhoneWordSheet.tsx` above the keyboard, around the editor's own field, which keeps the focus: **Done** sends Enter, **Next word** Tab, **Hide** empties and sends Enter, **Restore** puts the heard word and sends Enter, **Add B-roll** calls `brollHere`. The words list at phone sizes; block times 48 px; the desktop's "⋯" not shown. `CaptionEditor.tsx` gets no line.

**Acceptance.** Tests: each button ends in the same stored edit and the same toast (with Undo) as the desktop's key; leaving discards. `gate: ok`.

---

## P484: The preview by touch

**Effort: High.** **Depends on:** P480.

**Objective.** Drag the captions, drag a wide video, tap a word on the picture.

**Read first.** Plan D-997, §9.1's last rows; `PreviewGestures.tsx:120-200`; `PreviewPlayer.tsx:175-195`.

**Do.** `PhonePreviewTouch.tsx` with the desktop's own snaps and store calls; the guard in `PreviewGestures.tsx`; the lazy line in `PreviewPlayer.tsx`. A finger that moves less than 8 px is a tap. One drag is one undo step.

**Acceptance.** Tests of the hit rules and the snaps; no page scroll while dragging; `gate: ok`.

---

## P485: Style

**Effort: Medium.** **Depends on:** P474.

**Objective.** Style cards, the progress bar, numbers and motion by touch.

**Read first.** Plan §9.3; `StylePanel`; `style-cards.ts`.

**Do.** The blocks for its style files; live cards two in a row; a list opens as a sheet where the desktop opens a popover.

**Acceptance.** Each control tried; at most as many live cards drawn at once as the phone plays smoothly (read once on the phone; **(U)** if a still is used beyond that). `gate: ok`.

---

## P486: Sound

**Effort: Medium.** **Depends on:** P474.

**Objective.** Voice cleanup, music with its list, the person's own track, sound effects.

**Read first.** Plan §9.3, §5.4's first row; `EnhancePanel`, `SoundRows`, the track list by symbol.

**Do.** The blocks; "Your own music file" opens the phone's chooser for sound; the list as it is, without a play button.

**Acceptance.** Each control tried; an own `.m4a` and `.mp3` taken. Not green at the day's end: the own file is hidden **(U)**. `gate: ok`.

---

## P487: Visuals

**Effort: High.** **Depends on:** P474.

**Objective.** The AI's choices can be switched, changed and asked for again, with a question before anything is spent.

**Read first.** Plan D-1034, D-1077, §9.4 without its B-roll rows, §12.3c; `PlanItemList`, `TextExtrasPanel`, `LatePlan.tsx:145-160`.

**Do.** The blocks; the wrapper that catches the tap on `regenerate-plan`, asks "Make a new plan?", and lets one click through; the text extras with Copy.

**Acceptance.** Tests: No spends nothing; Yes runs today's code once. `gate: ok`.

---

## P488: Framing and cuts

**Effort: Medium.** **Depends on:** P474.

**Objective.** Position, framing, parts, cuts and filler words by touch.

**Read first.** Plan §9.5; `FramingPanel`, `PartsList`, `CutsList`.

**Do.** The blocks for `cuts` and the framing slider (thumb 28 px, hit 48).

**Acceptance.** Each control tried; `gate: ok`.

---

## P489: Messages, part 1

**Effort: Medium.** **Depends on:** P474.

**Objective.** Short messages stand where a thumb does not cover them.

**Read first.** Plan §7 "Toasts", §9.7, §9.8; `ToastHost`, `Announcement`, `ToastSignIn`.

**Do.** The host above the bottom edge and inside an open sheet; the live region once; Undo in a toast; the sign-in toast opens the phone's sheet.

**Acceptance.** Tests: one announcement a message; a toast above the keyboard. `gate: ok`.

---

## P490: Messages, part 2

**Effort: Medium.** **Depends on:** P489.

**Objective.** Every card that says no says it in the phone's words, without an offer.

**Read first.** Plan §9.7, §9.8, §12.3c, §12.4, §12.6, §15.5; `ErrorPanel`, `RejectionPanel`, the preview's failure card, `UnsupportedPage.tsx`.

**Do.** Their overlay entries; `PhoneLimitNote.tsx`; two sound tracks; the "not supported" page on a phone (reason and words only).

**Acceptance.** Each row of §15.5 that exists by now is made to happen once on the emulated phone and ends as the row says. `gate: ok`. No push.

---

# Batch B6: Account, prices, words (day 3 to 4)

## P491: Account, settings, the plain pages

**Effort: Medium.** **Depends on:** P490.

**Objective.** The account and the four plain pages look like screens of the app.

**Read first.** Plan §8.7, §8.8, D-1052, §15.2's rows for the pages; `AccountPage.tsx:395-437`; `pages.module.css`.

**Do.** `PhoneAccount.tsx` with `me` and `read` as props and the early return; `PhoneChrome.tsx` in the root; the pages' own Back links hidden by appended rules; the tables scroll in their own box.

**Stop and ask.** A plain page needs one early-return line: allowed **(U)**.

**Acceptance.** Tests: signed out, Free, Creator, past due; the account read once. `gate: ok`.

---

## P492: No price anywhere

**Effort: High.** **Depends on:** P491. **Google refuses the app if this fails.**

**Objective.** No route, dialog or state on a phone shows a price or a way to pay; the landing page in ordinary Chrome keeps its own.

**Read first.** Plan D-996, D-1029, D-1051, §14.1's two price tests, §15.2's guard rows.

**Do.** The five guards; the two paying functions; `pricing-readers.test.ts`; the drawn walk in `phone.spec.ts`, over every state §14.1 lists that exists by now, as one function M6 and M8 call again; the landing picture against the base's.

**Acceptance.** The source test fails when a sixth reader is added (tried once); the walk green inside the app and in Chrome; `gate: ok`.

---

## P493: Phone words everywhere

**Effort: Medium.** **Depends on:** P492.

**Objective.** No phone screen speaks of a computer, a drop, a click or a tab.

**Read first.** Plan §12 whole, §6.9, D-1036, D-1078's last clause.

**Do.** The overlay completed for the screens that exist; the test that every string with a banned word has an entry or is on the short list a phone never shows; the drawn scan as a function of the spec; the ★ words listed for CP B.

**Acceptance.** Both tests; a legal section overlaid with `link_source` on and off lands under its own heading. `gate: ok`.

---

## P494: Every control, tested on the emulated phone

**Effort: Medium.** **Depends on:** P493.

**Objective.** M4's part of §9, walked by the spec.

**Read first.** Plan §5.3 M4, §9; BP3 M4.

**Do.** The walk: each control's first answer to a tap; the word's sheet; the preview's drag. What fails is fixed here.

**Acceptance.** The spec whole, green; `gate: ok`.

---

## P495: On the real phone; push 4. **Milestone M4**

**Effort: Medium.** **Depends on:** P494, the phone.

**Objective.** The same table under a real thumb.

**Do.** The phone sheet: §9's rows as one page of ticks with a place for "hard to hit" and "looks wrong". One real clip. Fixes that are small. Push 4.

**Acceptance.** M4's lines, or owed; `gate: ok`.

---

# Batch B7: B-roll in front (day 4)

**The founder's priority (AP-12): one person talking gets boring without pictures. Never cut (§5.4).**

## P496: The asset box, the rows, the Stock tab

**Effort: Medium.** **Depends on:** P494.

**Objective.** The existing picker and its lists at a phone's size.

**Read first.** Plan §9.4's B-roll rows, §8.4; `BrollPicker.tsx` by component; `broll.module.css`.

**Do.** The blocks appended to `broll.module.css`; adding opens the phone's chooser; the search field above the keyboard.

**Acceptance.** Pictures at 360 px; adding, searching (replayed), deleting by touch; `gate: ok`.

---

## P497: The button and the watched moment

**Effort: Medium.** **Depends on:** P480.

**Objective.** "Here" means the word being said right now.

**Read first.** Plan D-1022, §6.8a; `edit-broll.ts:30-140`; `state/clip-store.ts:220-232`.

**Do.** `usecases/broll-at-time.ts`; `PhoneBrollButton.tsx` (not mounted yet).

**Acceptance.** Tests: in a word, in a gap, before the first word, in a cut stretch, on the end card; no closed file touched. `gate: ok`.

---

## P498: The picker's one mount

**Effort: High.** **Depends on:** P496, P497.

**Objective.** One tap on the button opens Stock or My clips, once, over the video.

**Read first.** Plan D-1021, §15.2's `BrollPicker.tsx` row, D-1034 on native dialogs; `BrollPicker.tsx:100-258`.

**Do.** Null at the two old mounts in phone mode; `PhoneBrollPicker` mounted once in `PhoneEditor.tsx`; the two large choices, lazy; the search starts with the word being said; the button in its place in the transport's row; refusals inside the sheet.

**Acceptance.** Tests: one picker in the page at a time; a computer's two mounts unchanged; the end card's "Move back into the video." `gate: ok`.

---

## P499: Timings

**Effort: High.** **Depends on:** P498.

**Objective.** "From … to …", one word at a time, before it is placed and after.

**Read first.** Plan D-1023, D-1025, D-1078, §6.8a, §15.2's row (the lines inside `done`); `review-update.ts:385-410`; `state/history.ts:15-35`.

**Do.** `PhoneBrollTiming.tsx`; `usecases/retime-broll.ts` (`placeIn` for the asset; write, read the report, write back if refused); the added lines in `Start`: for a placed one the picker closes only when the answer is `null`.

**Acceptance.** Tests: each of the six refusals leaves the old timing, shows its reason and leaves no undo step; a change of clip and timing together is one step; stepping over cut and hidden words; the length shown. `gate: ok`.

---

## P500: Changing one later, and the words

**Effort: Medium.** **Depends on:** P499.

**Objective.** Every B-roll shows its start and end, and one tap changes them.

**Read first.** Plan D-1024, §12.3a, §15.2's `BrollRows.tsx` row.

**Do.** The added lines of `BrollRows.tsx`; the row's own sheet (timing, Change, fit, Remove); the button in the empty Visuals tab; §12.3a's words, no number in the full refusal; the suggestions and notes.

**Acceptance.** Tests; the word scan over these screens; `gate: ok`.

---

## P501: TE-80: B-roll on the real phone

**Effort: Medium.** **Depends on:** P500, the phone.

**Objective.** Real searches, a real download, the founder's own clip, and what several B-rolls cost.

**Read first.** `experiments.md` TE-80; plan D-1040.

**Do.** The method; the count that worked written down.

**Stop and ask.** The own clip cannot be decoded: 1080p with words **(U)**.

**Acceptance.** The readings; `brollsMissing` = 0; `gate: ok`.

---

## P502: B-roll tested, and on the real phone; push 5. **Milestone M5**

**Effort: Medium.** **Depends on:** P501.

**Objective.** The whole B-roll path in the spec and under a real thumb.

**Do.** The spec: add at the watched moment, set, change, remove, export. The phone sheet: the same with one stock and one own clip, and the question "did you find the button without being told?". Push 5.

**Acceptance.** M5's lines, or owed; `gate: ok`.

---

# Batch B8: The long video (day 4 to 5)

## P503: The long path's frame

**Effort: High.** **Depends on:** P494.

**Objective.** A 45-minute video goes from Home to its list on a phone that stays awake.

**Read first.** Plan §8.6, D-1038, D-1054, §6.7's second and third points, §15.2's `LongPage.tsx` and `run-source-pipeline.ts` rows; `LongPage.tsx:30-45`, `:195-294`; `run-source-pipeline.ts:55-75`, `:140-275`, `:340-430`.

**Do.**

1. `PhoneLongPage.tsx` and the early return: gate, the two bars, waiting, directing, the page's own problem cards, no shorts, the converting note; the blocks for `long`.
2. `keepAwake(signal)` after `:67` and its three calls: only while `directing`, `copying_parts` or `preparing_shorts`, and never after an abort.
3. The lock for later batches and "Try again", held by the pages (§6.7's third point).

**Acceptance.** Tests: the lock is free after a pause, a failure, no speech, Cancel and the wait for the wish; held through the three stages; held while "more" runs. The `run-source-pipeline` tests. `gate: ok`.

---

## P504: The wish card on the phone

**Effort: Medium.** **Depends on:** P503.

**Objective.** The three choices, the controls and the typed line, above the keyboard.

**Read first.** Plan §9.6, AP-5, D-1049; `WishCard.tsx:140-235`; `control.module.css`.

**Do.** The block for `control`; the text keyboard for times (`:147`, `:166`), the number one for seconds; a label's remove 48 px. No chat, no edit by words.

**Acceptance.** Pictures at 360 px; "2:10" can be typed; `gate: ok`.

---

## P505: The list

**Effort: Medium.** **Depends on:** P504.

**Objective.** Keep, delete, open, ask for more; and "Start over" asks first.

**Read first.** Plan §9.6, D-1077; `ShortsPage.tsx:130-155`; `ShortCard.tsx`; `MoreCard`.

**Do.** The block for `shorts`; the one attribute line of `ShortsPage.tsx`; the caught tap with its question; the poster beside the words.

**Acceptance.** Tests: No keeps the list; Yes runs today's code once. `gate: ok`.

---

## P506: The picker on the phone

**Effort: Medium.** **Depends on:** P505.

**Objective.** A short picked by hand from the words, with no AI call.

**Read first.** Plan §9.6, D-1049, §5.4; `TranscriptPicker.tsx:290-320`; `picker.module.css`.

**Do.** The block for `picker` (a word 48 px high); the text keyboard for times.

**Acceptance.** Search, first and last word by tap, times, length, title. Not green at the day's end: hidden **(U)**. `gate: ok`.

---

## P507: The same file again, and the kept shorts one at a time

**Effort: High.** **Depends on:** P477, P505.

**Objective.** Ten kept shorts reach the gallery, one tap each.

**Read first.** Plan D-1030, D-1056, DC-85, §6.6's last paragraph, §9.8; `export-shorts.ts:125-200`; `save-folder.ts:15-58`; `ExportShortsBar.tsx:65-75`.

**Do.** The file-again screens' words; the first line of `canChooseFolder()`; `waitingFile()` and `letGoWaiting()`; `PhoneExportShorts.tsx` with "Faster" and "Try again"; the bar silent in phone mode.

**Acceptance.** Tests: the batch waits for each tap; Share gets the waiting file; a skipped one; a computer still offers the folder. The `export-shorts` tests. `gate: ok`.

---

## P508: A short from the list, in the editor

**Effort: Medium.** **Depends on:** P507.

**Objective.** Open, edit, export, back to the list.

**Read first.** Plan §9.1 "Back to all shorts", §9.5 parts; `BackToShorts` by symbol.

**Do.** Back goes to the list without a question; parts; the short's export through the same screen; a short with several parts re-timed B-roll at a join (`at_join`).

**Acceptance.** Tests; `gate: ok`.

---

## P509: The long path, tested

**Effort: Medium.** **Depends on:** P508.

**Objective.** The spec holds the long path.

**Do.** `phone.spec.ts`: a replayed long video → the wish card → the list → Keep → an opened short → exported; the picker; the kept shorts; a list, then a short clip, then Home. The price walk and the word scan over all of it.

**Acceptance.** The spec whole, green; `gate: ok`.

---

## P510: The long path on the real phone; push 6. **Milestone M6**

**Effort: Medium.** **Depends on:** P509, the phone.

**Objective.** One of the founder's own long videos becomes a short they would post.

**Do.** The phone sheet: once through the real chooser by hand (D-1066). Times into G-15's table. Push 6.

**Acceptance.** M6's lines, or owed; the real calls in the ledger; `gate: ok`.

---

# Batch B9: One video: the engine and the path (day 5)

**First:** the working limit from TE-79a (`$KIT/handoff.md`). If §18.4's row moved one video to 1.1 by the founder's word, this batch and B10 are not run.

**The engine rule for P511 to P513:** the expected answers are written first, with the test green on the unchanged line; only then is the line changed. A ninth changed line is a stop **(S)**.

## P511: The read door (Rust)

**Effort: High.** **Depends on:** nothing of the page.

**Objective.** The engine reads a continuous video of up to 5 minutes, and still makes and reads everything of today as it does today.

**Read first.** Plan D-1017 whole, D-1059, §6.8b's first block; `assembly.rs:150-200`, `:290-310`; `tests/assembly.rs:120-160`.

**Do.** `one_video.rs` with `ONE_VIDEO_MAX`; `Assembly::with_limit`; the import; **line 1**; the comment line; the test line `:145`.

**Acceptance.** Tests: equal answers at and below 90,000; 90,001 and 300,000 read, 300,001 refused; `from_parts` still refuses 90,001; the drift test over every refusal. The crate's tests and clippy. `gate: ok`.

---

## P512: The caps and the B-roll count by length (Rust)

**Effort: High.** **Depends on:** P511.

**Objective.** A longer video may hold more, and a video of 90 seconds holds exactly what it holds today.

**Read first.** Plan D-1017's table and "Where the length is read", D-1019, D-1073; `validate.rs:195-215`, `:275-325`, `:485-510`, `:1150-1175`; `layers/config.rs:50-70`; `layers/place.rs:195-250`; `layers/screen.rs:10-60`.

**Do.** `by_speech`, `by_length`, `per` in `limit`'s signature, `most_in_all` (saturating); **lines 2 to 8**; the test line `validate.rs:1165`.

**Acceptance.** Tests: the edge at 90,000 and 90,001 on both sides for lines 2 to 6 (the last word's end) and 7 to 8 (`until`), with an end card; an empty transcript; `most_in_all(0)`; for every last word from 90,001 to 300,000 the factor is at least `ceil(L / 85,000)`; four times each cap above 1 from 225,001; the five caps of 1 stay 1. Both crates' tests and clippy; only the two named test lines changed in all. `gate: ok`.

---

## P513: `pick_one_video` and its door to the page

**Effort: High.** **Depends on:** P512.

**Objective.** The page can ask for one row that covers the whole recording.

**Read first.** Plan D-1015, D-1017 "Added", §6.8b, §15.2's rows for `load-render.ts`, `render.worker.ts`, `protocol.ts`; `shorts_pick.rs` and `pickShort`'s path as the model.

**Do.** `offcut-plan/src/one_video.rs` (one part, 0 to the source's duration); `one_video_api.rs`; the three web files' lines; `protocol-one-video.ts`; `usecases/one-video.ts` with its constant and the test that it is never above the engine's; the wasm rebuilt.

**Acceptance.** Tests: the kit's transcripts; above the limit refused; a silent start and end stay in the row. `protocol.ts` at 693 lines. `gate: ok`.

---

## P514: The engine proven on computers. **Milestone M7**

**Effort: High.** **Depends on:** P513. **Nothing of the page is built on the engine's lines before this is green.**

**Objective.** A computer gets the answers it got yesterday.

**Read first.** Plan D-1059, D-1083, §14.3, §15.1 proof 3; BP3 M7; `$OLDKIT/harness/p455-suites.sh`, `p455-builds.sh`.

**Do.**

1. The tests and clippy of the six crates.
2. The eight older suites on their own rebuilt folders, detached (`dist-sound` and `dist-link` take turns on 4179). The founder is told before it starts how long it takes.
3. `phone-off.spec.ts`'s first part: the base against itself, then the base against this build, on the three named clips: request bodies, the accepted plan, the time map, the scene.
4. The diff under `crates/` read line by line against §15.2.

**Stop and ask.** Any difference: **(S)**, with "take the lines out in one revert commit; one video ships in 1.1" as the recommendation.

**Acceptance.** M7's lines in the entry; `gate: ok`.

---

## P515: The choice

**Effort: Medium.** **Depends on:** P514, P503.

**Objective.** A recording of 90 seconds to the limit asks: one video, or shorts?

**Read first.** Plan D-1016, D-1041, D-1042, D-1070, D-1075, §8.5a, §12.3b; `SourceGate.tsx:55-75`; `wish-store.ts:55-70`, `:190-205`.

**Do.** `PhoneChoice.tsx` at the gate's place, with the "replaces your shorts" line when it applies; `canBeOneVideo` (length, memory reported, room); the choice pending, then bound, with `askWish`; `data-one-video` and its rule in `control.module.css`.

**Acceptance.** Tests: 90,000 and 90,001 ms, the limit and one more; signed out shows the gate; earlier shorts are named before they go; the wish entry says "asked"; "Shorts" goes on as today. `gate: ok`.

---

## P516: From the transcript to the row

**Effort: High.** **Depends on:** P515.

**Objective.** One row, no request for shorts, and every ending handled by today's lines.

**Read first.** Plan D-1041, D-1071, §6.8b `directOneVideo`; `direct-source.ts:120-210`; `run-source-pipeline.ts:183-207`.

**Do.** `directOneVideo` and `oneVideoOutcome`; the added line and the changed line `:193` with its `ALLOW` row.

**Acceptance.** Tests: directed; "Start over" and Cancel during the pick write nothing; a failed write shows its card and "Try again" repeats the row; a refused pick goes on to shorts; a computer calls `directSource` with the same arguments; no `/shorts` request for one video. The `run-source-pipeline` and `direct-source` tests. `gate: ok`.

---

## P517: Copy, prepare, open; a reload at each stage

**Effort: High.** **Depends on:** P516.

**Objective.** The one video opens by itself, and a closed page does not lose it.

**Read first.** Plan D-1015, D-1041's last third; `prepare-shorts.ts`, `open-short.ts:40-60`, `continue-source.ts:30-60`.

**Do.** The existing steps for the one row; the editor opens when the row is `ready`, never before; `isOneVideo` after a reload.

**Acceptance.** Tests: a reload while the file is read (the same video is asked for again), at the transcript, at the row, during the preparation, and with the editor open; the kept choice gone (the fallback). `gate: ok`.

---

## P518: One video's screens; push 7

**Effort: Medium.** **Depends on:** P517.

**Objective.** One video never shows a list, and never leaves a person in front of nothing.

**Read first.** Plan D-1074, §12.3b, §12.3c; `ShortCard.tsx:50-75`.

**Do.** No list, no "more", no picker, no "rules chose" note; back to Home; "Start over"; the card for a failed copy or preparation. Push 7.

**Acceptance.** Tests: a failed row before and after a reload shows the card; "Try again" prepares it. `gate: ok`.

---

# Batch B10: One video: the plan and the export (day 6)

## P519: Sections, as pure functions

**Effort: High.** **Depends on:** nothing of the page.

**Objective.** A long transcript is cut and its plans are joined without losing or misplacing a word.

**Read first.** Plan D-1018, D-1060, D-1072, D-1073, §6.8b "`joinPlans`, exactly"; `gen/domain.ts`'s plan types; `server/src/plan/route.rs:105-160` (to read, never to change); `request-plan.ts:55-85`.

**Do.** `plan-sections.ts`: `cutSections`, the cut-down input (words, sentences, voice values together), `joinPlans` with the table of fields.

**Acceptance.** Tests: every length from 90,001 to 300,000 in steps of a second, and with an 8-second pause at a mark: no section above 90,000, none lost; each body against the server's rules as a table; section 2's first word has its own voice values; a section of silence, also as the first; a test that walks every kind of item; the hook and the end card clip-wide; two catalogs; a `null` part. `gate: ok`.

---

## P520: Sections, asked

**Effort: High.** **Depends on:** P519, P517.

**Objective.** The AI's plan runs through all of one video, and a failure costs one styling at most.

**Read first.** Plan D-1018's second half, D-1020, §6.8b's branch; `request-plan-tries.ts:140-231`; `choose-plan.ts:90-165`; `regenerate-plan.ts:85-110`, `:290-310`.

**Do.** The import and the one block in `planForLook`; `planInSections`: section 1 alone, the stop at more than half, the missing sections counted in the phone's key, a "Regenerate" with a missing section keeps the old plan. The recorded section answers cut from the kit's recorded plans into `$KIT/replay/`.

**Acceptance.** Tests for each rule; the file that cannot load gives the rules' plan; a clip of 90 seconds sends today's one body. The `request-plan-tries`, `choose-plan` and `regenerate-plan` tests. `gate: ok`.

---

## P521: TE-79b: five minutes on this phone

**Effort: High.** **Depends on:** P520, the phone, the founder's recording. **It sets the limit.**

**Objective.** Three real runs say how long one video may be.

**Read first.** `experiments.md` TE-79b; plan D-1016, D-1042, §18.4's TE-79b rows.

**Do.** The method. `ONE_VIDEO_MAX_MS` in the page follows the reading (the engine's constant stays 300,000). The recommendation on phones that report 4 GB, for CP B.

**Stop and ask.** Not three out of three: the longest that holds, down to 3 minutes **(U)**; below that, one video is hidden **(U)**, and P522 to P525's one-video parts are not run.

**Acceptance.** Every reading; the real calls; `gate: ok`.

---

## P522: The editor at five minutes

**Effort: Medium.** **Depends on:** P521.

**Objective.** 800 words, a long scrub bar and many rows stay quick.

**Read first.** Plan §8.4, D-1043; `CaptionEditor`'s list by symbol.

**Do.** What TE-79b showed slow: only the visible blocks drawn (by appended `content-visibility` rules, no old line), the scrub's step, the Visuals rows by time, the B-roll count; the music's loop listened for by its waveform.

**Acceptance.** (phone) Scrolling the captions and dragging the scrub bar feel immediate: under 100 ms from the finger to the picture, read from a trace. `gate: ok`.

---

## P523: Export at five minutes

**Effort: Medium.** **Depends on:** P521.

**Objective.** The person knows how long it takes, and a failure can be tried again.

**Read first.** Plan D-1026, §12.3b, §15.5.

**Do.** All in phone files: the time said before it starts, from TE-79b's rate; room checked; "Save it, then share it from your gallery."; "The export stopped. Start it again."

**Acceptance.** Tests: each; `start-export.ts` still 699 lines. `gate: ok`.

---

## P524: What it counts, and its words

**Effort: Medium.** **Depends on:** P520.

**Objective.** One export, one styling a section, said before it is spent.

**Read first.** Plan AP-19, D-1020, §12.3b, §12.3c.

**Do.** The line under "One video"; "A new plan uses about 3 of your stylings."; the missing part's line; the ★ words onto CP B's list.

**Acceptance.** Tests: the numbers for 91 s, 171 s, 256 s and 300 s; the line gone when the AI is off. `gate: ok`.

---

## P525: One video, tested, and on the real phone; push 8. **Milestone M8**

**Effort: High.** **Depends on:** P522 to P524.

**Objective.** The founder's own five minutes, edited as one, saved.

**Do.** The spec: the 4-minute recording from the choice to "ready"; a reload; a failed preparation; the price walk and the word scan over its screens. The phone sheet: the founder's recording → one video → one B-roll → saved. Its file is kept for CP B. Push 8.

**Stop and ask.** Not green at the end of day 6: hidden, 1.1 (AP-20) **(U)**; only waiting for the founder's hands: owed, not "not green".

**Acceptance.** M8's lines; `gate: ok`.

---

# Batch B10b: Paying from a phone (AP-27; after B10, also when one video was hidden)

## P525b: The plans page

**Effort: High.** **Depends on:** P492, P493. Not on B9 or B10: it may run earlier if they slip.

**Objective.** A person who owns only a phone can become Creator, and can cancel, on the website in the phone's browser.

**Read first.** Plan §6.8c, D-1235, D-1236, D-1238, D-1243; `platform/phone.ts`; `start-checkout.ts`, `open-billing-portal.ts`, `confirm-checkout.ts`; `AccountPage.tsx`'s return from the checkout; `PhoneAccount.tsx`.

**Do.**

1. `payingOpen()` beside `pricesHidden()`; the two paying functions' own guard asks it. Nothing else may.
2. `PlansPage.tsx`, its styles and its use case, one lazy row in `routes.tsx` where `phone` is on. Every row of §6.8c's table but the two of the mail. The page runs in a browser that cannot run the engine.
3. The phone's account screen takes `?checkout=` as today's page does, in the app and in the browser; the app reads the account again when it comes to the front.
4. The gate's list: `routes.tsx` moves from closed to additive. The source test on prices: `PlansPage.tsx` is the sixth reader, named with its reason.

**Most likely to break.** A price drawn for one frame inside the app before the page goes to the account.

**Stop and ask.** `/plans` inside the app cannot be held without a price **(S)**. A computer sees anything new **(S)**.

**Acceptance.** §14.1's page tests, red first where they guard; in the spec: `/plans` in Chrome with one checkout and one portal asked of the fake server, inside the app without a price, the return from the checkout; `phone-no-paying.test.ts` unchanged and green; the build with the flag off sends `/plans` to the landing page; `gate: ok`.

---

## P525c: The app's side of paying; push. **Milestone M8b**

**Effort: Medium.** **Depends on:** P525b.

**Objective.** The app says where to go, and the phone goes there.

**Read first.** D-1237, D-1239; §12.4; `android/app/src/release/AndroidManifest.xml`; `helpers/phone-states.ts`.

**Do.** The `release` filter names its addresses, and the merged manifest is read again. The app's two sentences, without a link. "See plans" in a phone's ordinary Chrome. The Refund Policy's and the account's words agree with where one really cancels. The price walk and the word scan over every page again, `/plans` among them. On the phone, if it is there: `/plans` in Chrome and in the test app.

**Stop and ask.** A link or a button in the app would lead to `/plans` **(S)**.

**Acceptance.** M8b's lines; `gate: ok`.

---

# Batch B11: The app (day 7)

## P526: The package, finished

**Effort: Medium.** **Depends on:** P468; CP A's icon.

**Objective.** The bundle Google takes.

**Read first.** Plan §6.10, §11.1; `tokens.css`'s dark colours.

**Do.** The icons (round, squared, one-colour), the splash, the bar colours, the name, the portrait opt-out; version 1.0.0, code 1. The founder runs `sign-release.sh`: `.aab` and `.apk` to `$KIT/release/`, never in git. The merged manifest read again.

**Stop and ask.** The founder is not there: built unsigned, owed **(U)**.

**Acceptance.** (phone) The icon in the launcher in its three shapes, the splash, photographed; the bundle's signature is the upload key's; `gate: ok`.

---

## P527: The real phone, end to end (TE-78, G-15)

**Effort: High.** **Depends on:** P526, the phone. Runs alone.

**Objective.** The whole app, timed, through the test app.

**Read first.** `experiments.md` TE-78; plan §19's second line.

**Do.** The paths of G-15's table; the 20-minute video through the real chooser by hand. What is broken is fixed here or in `P527b`; what is only slow is written.

**Acceptance.** G-15's table; the ledger; `gate: ok`.

---

## P528: Speed and size on computers

**Effort: Medium.** **Depends on:** P525. Not beside P527.

**Objective.** The website did not get slower or heavier.

**Read first.** Plan §1.6 point 5, §15.1 "What does change"; `$OLDKIT/harness/p452-table.py`.

**Do.** Against the base: the bytes and the number of files a computer fetches at `/`, `/app` and `/app/long`, flag off and on; the wasm's size; the export's time, five runs an arm, taking turns.

**Stop and ask.** The export more than 1% slower after one honest look: **(S)**.

**Acceptance.** The table; `gate: ok`.

---

## P529: The store kit

**Effort: Medium.** **Depends on:** P527 (the screenshots need the phone).

**Objective.** The founder can fill the Play Console from one sheet.

**Read first.** Plan §11.3 to §11.5, D-1065, D-1067, D-1082; `LegalPage.tsx`'s privacy table.

**Do.** `store/listing.md` (short and full text with no price, which phones work, the data-safety answers, the deletion page's words), `store/console-steps.md` (each step with what to click and what to paste; the device exclusions; "take the USB app off first"; the reviewers' way in, both ways), the screenshots from the full-screen app with no private content, the feature graphic.

**Acceptance.** Every field of §11.3 has its text; no price, no "buy"; `gate: ok`.

---

## P530: The audit before the merge

**Effort: High.** **Depends on:** P525, P529.

**Objective.** One fresh agent reads the whole release against the plan.

**Do.** One read-only agent, given the plan, the diff against `$BASE` and this order: a price on a phone; anything a computer sees or sends; the 8 lines; data lost by back, reload or a second video; the lock left on; the wrapper's manifest; words. Its report to `sh2clips/reports/app-audit-before-merge.md`.

**Acceptance.** Every finding has a severity, a file and a line.

---

## P531: The audit's fixes

**Effort: Medium.** **Depends on:** P530.

**Do.** Every blocker and major, each with its test; the small ones that cost little; the rest listed for 1.1 with the reason.

**Acceptance.** `phone.spec.ts` whole, green; `gate: ok`.

---

## P532: The proofs, after the fixes. **Milestone M9**

**Effort: High.** **Depends on:** P531. **AP-13: the website does not break at any cost.**

**Objective.** What is merged is what was proven.

**Read first.** Plan §15.1 whole; BP3 M9.

**Do.** The base's pictures against themselves (the noise); flag off; flag on, on a computer: `phone-off.spec.ts` whole; the two `screens` projects one after the other, each set copied to its own folder under `$KIT/pictures/`; the older suites whose inputs changed since M7; requests and engine answers again.

**Stop and ask.** Any difference beyond the noise: **(S)**. A fix a proof asks for is made here, and that proof run again.

**Acceptance.** M9's lines in the entry; `gate: ok`.

---

## P533: The CP B page, copy-back, the report; push 9. **Milestone M10**

**Effort: High.** **Depends on:** P532.

**Read first.** Plan §18.2 CP B, §19, §20, §21; BP3 M10.

**Do.**

1. **CP B,** `C:/Users/Mayan/app-review/cpb/index.html`: measured facts first; the founder's 5-minute video and a short with their own B-roll; at most ten yes or no at a named screen, the recommended answer with each; the ★ words; phones that report 4 GB, with a recommendation; the reviewers' way in; the listing's words.
2. The copy-back of §20. `$KIT/close.md`: the Close, step by step, for the founder and for the agent.
3. The plan's §19, line by line. Push 9. The batch report.

**Acceptance.** M10's lines; `gate: ok`.

---

# Close: the merge, the flag, the live phone, the testers, the tag

**Starts when** V6.9's Close is done (`shorts_control` is on, the tag `v6.9` exists), CP B is answered, and M10 is ticked. Each step names who does it.

1. **Agent:** `origin/main` merged into `app-build` if it moved; the gate; the touched suites once. CP B's answers worked in, each with its test; proofs 1 and 2 again if web code changed. Push; CI read.
2. **Founder:** merges the pull request, with `phone` off. Render deploys the server, Vercel the site.
3. **Agent:** the live site read from outside: the version, `/`, `/app` on a computer's Chrome as before, `assetlinks.json` by its body.
4. **Founder:** adds `phone` to the GitHub variable `OFFCUT_FEATURES_ON` and runs `deploy-web` (the exact text from `close.md`). **Roll-back:** the same variable without it.
5. **Founder, with the phone:** the test app taken off, the `release` app installed by USB; signed in from the mail link, which must open the app; one recording to a shared short; one long video; one video, if it is in; Home, Account, Settings: no price anywhere. In the phone's ordinary Chrome the landing page still shows its prices. On the computer: one clip and one long video, as always. **Paying (AP-27):** in the phone's Chrome `/plans` shows the offers, and a link to it, sent to oneself, opens the browser and not the app; the merchant's page opens from it (nothing is bought); after coming back the app still works.
6. **Founder:** the Play Console sheet: the app made, the device exclusions, internal testing. Gives the agent Google's fingerprint.
7. **Agent:** the fingerprint added to the link file, a small pull request. **Founder:** merges it. The Play install opens full screen.
8. **The reviewers' way in,** as the founder chose: the mailbox tried from a second phone; or its own prompt for the server, with its own plan, tests and yes.
9. **Founder:** the closed test started with twelve testers. The 14 days begin.
10. **Agent, at the founder's word "tag":** the tag `app`, the closing entry, the memory notes, the runner to `sh2clips/archive/`, the two worktrees listed for removal with the founder's yes.

---

# Batch B12: The limit email (AP-27; after the Close, before Creator goes on sale)

On its own branch, `limit-mail`, from `main` after the app's merge. The only batch that may change `server/`, and only for D-1240 to D-1242. **Pre-flight, all at once:** the postal address; the mail's words (★); which Brevo plan; may one real mail be sent to the founder's own address. Without the address: everything is built, the switch stays off, "owed".

## P533b: The limit email: the server

**Effort: High.** **Depends on:** the app's merge, P525b.

**Objective.** The founder's idea: who runs out on the phone gets one mail that says when the exports come back, and where the plans are.

**Read first.** Plan §6.8c "The mail", D-1240, D-1242; `usage/mod.rs`, `entitlement/issue.rs`, `mail/`, `db/magic_links.rs`, `account/export.rs`, `account/delete.rs`, the last migration.

**Do.** A new migration with `limit_mails` and `mail_stops`; the trigger after a receipt, off the request's own way; the template in two parts, text and HTML, nothing in it that loads or counts; the cap of the day; `POST /mail/stop`, with the one-click header; `LIMIT_MAIL_ENABLED`, off. The Privacy Policy gains one sentence, on the website and on a phone: when this mail is sent, and that it can be stopped (★).

**Most likely to break.** Two receipts at the same moment send two mails; a slow mail server holds up the export's answer.

**Stop and ask.** A sign-in mail could be held up by this one **(S)**. A change to any other route is needed **(S)**.

**Acceptance.** §14.1's Rust tests on the local database with a mailer that writes down instead of sending; with the switch off no row is written and nothing is sent; `cargo clippy`; the gate of that branch.

---

## P533c: The mail's link, and one real mail; push. **Milestone M11**

**Effort: High.** **Depends on:** P533b.

**Objective.** From the mail to the checkout in two taps, with no sign-in.

**Read first.** D-1241; `billing/mod.rs`; `PlansPage.tsx`; `rate_limit.rs`.

**Do.** The token's checkout: one new route, limited like sign-in, which opens a checkout for that account and nothing else. `/plans#t=` and `/plans#stop=`, taken out of the address at once. One real mail to the founder's own address, from the local server.

**Stop and ask.** The token could read or change anything of the account **(S)**.

**Acceptance.** M11's lines. The founder merges, sets the postal address and the switch at Render, and does the live check: the month's last free export on the phone, the mail, the tap, the merchant's page **without paying**, "Stop these mails". Roll-back: the switch.