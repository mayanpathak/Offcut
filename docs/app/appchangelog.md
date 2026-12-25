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
