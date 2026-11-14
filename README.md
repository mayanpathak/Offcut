# Offcut

**A speech-driven short-form video editor that renders entirely in the browser.**

Offcut turns a talking-head recording into a finished vertical short. It transcribes what you said, has an AI plan the edit from the transcript, and renders captions, motion and visual events on the GPU, all in the browser. The video file never leaves the user's computer.

**Live:** <https://offcut-one.vercel.app> (in active development, desktop Chrome)

| | |
|---|---|
| **Stack** | Rust → WebAssembly, WebGPU (wgpu + Vello), WebCodecs, React 19 + TypeScript, Axum + Postgres |
| **Size** | ~66,000 lines of Rust, ~46,000 lines of TypeScript (tests included), 12 Rust crates + an API server |
| **Tests** | 950 Rust tests (unit, property-based, golden-frame), 40 Vitest suites, 21 Playwright end-to-end suites |
| **History** | 328 commits on `main` since 2026-10-07, shipped as 9 tagged releases (`v2` … `v6.2`) |
| **Infra** | Vercel (web), Render via GHCR image (API), managed Postgres, Cloudflare R2 (assets), fully automated CI/CD |

---

## Contents

- [What it does](#what-it-does)
- [Architecture](#architecture)
- [Engineering highlights](#engineering-highlights)
- [Testing and quality](#testing-and-quality)
- [CI/CD and deployment](#cicd-and-deployment)
- [Repository layout](#repository-layout)
- [Running it locally](#running-it-locally)
- [Status and roadmap](#status-and-roadmap)
- [Documentation](#documentation)

---

## What it does

1. **Import.** The user drops in a clip (up to 90 s) or a long video (up to 45 min, including 4K and HEVC). Long files are read in place through random access, never copied into memory whole.
2. **Transcribe.** Either on the device, with Whisper running in a Web Worker on WebGPU (falling back to WASM), or in the cloud through Groq's `whisper-large-v3-turbo` when the user picks the faster option. Cloud transcription receives audio only, never video.
3. **Plan.** An LLM reads the transcript text and word timings (never audio or video) and returns an edit plan: which words to emphasise, where numbers, lists and comparisons appear, the hook title, motion, and the post caption. A strict validator is the only way to construct a plan the renderer accepts. If the AI is off, over budget or wrong, a deterministic rule engine produces the same kind of plan.
4. **Preview and edit.** The user sees the result immediately and changes it by clicking: toggle an event, fix a word, change the caption style or position, adjust framing. There is no timeline.
5. **Render and export.** Every frame is composed on the GPU (Vello over wgpu/WebGPU), encoded with WebCodecs, and muxed into an MP4 by a Rust muxer written for this project. The audio chain does noise reduction and normalises loudness to −14 LUFS. Free exports are 720p with a watermark; paid exports are 1080p.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (all media work happens here)"]
    UI["React UI<br/>state machines + use cases"]
    subgraph Workers["Web Workers (typed RPC)"]
      ASR["ASR worker<br/>Whisper · WebGPU/WASM"]
      MEDIA["Media worker<br/>offcut-wasm-core<br/>MP4 demux · DSP · text"]
      RENDER["Render worker<br/>offcut-wasm-render<br/>scene · Vello/wgpu · muxer"]
    end
    OPFS[("OPFS + IndexedDB<br/>models, projects")]
    UI <--> Workers
    Workers <--> OPFS
  end

  subgraph API["API server (Rust · Axum · Postgres)"]
    AUTH["Auth: magic links, sessions"]
    ENT["Entitlements: Ed25519-signed tokens"]
    PLAN["/plan: LLM proxy, spend cap, quota"]
    TR["/transcribe: audio-only, budgeted"]
    BILL["Billing webhooks (merchant of record)"]
  end

  UI -- "transcript text + timings" --> PLAN
  ASR -- "audio only (optional)" --> TR
  UI -- "sign-in, plan, usage" --> AUTH
  ENT -- "signed token, verified in WASM before export" --> RENDER
```

The video itself never crosses the network. The server knows about accounts, plans and usage, and has a test (`no_media_routes.rs`) that fails if any route starts accepting media.

### The Rust crates

| Crate | Responsibility |
|---|---|
| `offcut-types` | Shared domain types, units and limits; exported to TypeScript with `ts-rs` |
| `offcut-mp4` | MP4/MOV reading through a random-access trait, and a streaming muxer. No file is read or held whole |
| `offcut-dsp` | Resampling, the voice chain (RNNoise-based denoise, EBU R128 loudness), prosody measurement |
| `offcut-text` | Tokens, sentences, and parsing of spoken, read and written numbers |
| `offcut-detect` | Rule-based detection of visual events (numbers, lists, from–to comparisons, keyword pops), precision-first and deterministic |
| `offcut-plan` | The edit-plan catalog, the generated LLM prompt and JSON schema, the rules producer, and `validate`, the only constructor of a `ValidPlan` |
| `offcut-scene` | Turns transcript + plan + user choices into a scene; `frame_at(t)` is a pure function of the scene and time |
| `offcut-render` | The compositor: draws a display list with Vello on wgpu (WebGPU) |
| `offcut-entitlement` | Verifies the server's Ed25519-signed plan token and turns it into an export profile, with no network, storage or clock |
| `offcut-api-types` | API request/response types and the analytics allowlist |
| `offcut-wasm-core`, `offcut-wasm-render` | Thin `wasm-bindgen` layers over the crates above, split into two bundles so each worker loads only what it needs |

## Engineering highlights

- **Private by construction, not by policy.** Decoding, rendering, encoding and muxing all run client-side (WebCodecs + WASM + WebGPU). What does leave the device is narrow: transcript text and timings for the plan, and audio for optional cloud transcription. A server test fails if any route starts accepting media.
- **AI output is untrusted input.** The LLM's plan is parsed against a schema generated from the same Rust catalog that drives the renderer, then validated. An invalid plan can't reach the screen, and a wrong number is never shown. A per-month spending cap and per-user quota sit on the server, and the rule engine takes over when either is hit, so no export is ever blocked by the AI.
- **Deterministic, pure core.** Detection, planning and scene building take no clock, randomness, browser or GPU. The same inputs give the same frames, which makes golden-frame testing possible.
- **Large-file handling in a browser.** A 45-minute 4K source is read through a random-access reader and only the parts that are needed are kept. Long jobs survive tab reloads and can resume.
- **Own MP4 muxer.** No ffmpeg is shipped in the product. A Rust muxer writes fast-start MP4 (H.264 + AAC) directly, which keeps the bundle smaller and avoids ffmpeg's licensing burden.
- **Server-signed entitlements, verified offline.** The API issues Ed25519-signed tokens, and the render bundle verifies them in WASM before choosing the export profile.
- **Hardened web surface.** Cross-origin isolation (COOP/COEP), a strict CSP (`default-src 'none'`), HSTS, no referrer, and a permissions policy that denies camera, microphone and location. A CI script checks the live headers after every deploy.
- **Typed boundaries everywhere.** Rust types generate the TypeScript definitions, and CI fails if the generated files drift. Workers talk through a typed RPC layer, and the UI is driven by explicit state machines and use-case functions.

## Testing and quality

- **Rust:** 950 tests, including property-based tests (`proptest`) for number parsing, DSP and the muxer, golden-frame tests that render real frames on a software GPU (Mesa lavapipe) in CI, compile-fail tests (`trybuild`), and server integration tests that each spin up their own Postgres database.
- **TypeScript:** Vitest suites for the state machines, use cases, RPC and networking.
- **End-to-end:** Playwright suites against a production build, split into non-media suites (Linux) and media suites that import real video, render and export in Chrome on Windows with a software WebGPU adapter.
- **Independent export checker.** [`verify/`](verify/README.md) is a separate Python tool that shares no code with the product. It uses `ffprobe`, `ffmpeg` and NumPy to check every exported file: container layout, codecs, exact frame timing, A/V sync, loudness, resolution and watermark.
- **Static checks:** `rustfmt`, `clippy -D warnings`, `cargo-deny` (licenses and advisories), ESLint with enforced architectural boundaries, `tsc`, a 700-line limit per source file, and checks that every user-facing string is catalogued.

## CI/CD and deployment

GitHub Actions run on every pull request and on every push to `main`:

1. **Lint, type-check and unit tests** on Linux, with a Postgres service container and `SQLX_OFFLINE` query checking.
2. **Golden frames** rendered on lavapipe.
3. **Production build** with WASM bundles optimised by `wasm-opt`.
4. **End-to-end suites**, non-media on Linux and media in Chrome on Windows.
5. **Deploy the API:** a Docker image is pushed to GHCR, and Render pulls it through a deploy hook.
6. **Deploy the web app** to Vercel once the API runs the same commit, followed by a live smoke test and a header check.

Every third-party tool CI downloads (ffmpeg, wasm-bindgen, Binaryen, cargo-deny, gitleaks) is pinned to a version and verified against a SHA-256 checksum. Secrets are scanned with gitleaks. Pull requests that only touch documentation skip the heavy jobs.

## Repository layout

| Path | What it is |
|---|---|
| [`web/`](web/) | The app: React 19, TypeScript, Vite; `src/workers` (ASR, media, render), `src/usecases`, `src/state`, `src/ui` |
| [`crates/`](crates/) | The Rust engine (see the table above) |
| [`server/`](server/) | The API: Axum, sqlx/Postgres, auth, billing, entitlements, `/plan` and `/transcribe` proxies, rate limiting, log redaction |
| [`verify/`](verify/) | The independent MP4 checker |
| [`fixtures/`](fixtures/), [`corpus/`](corpus/), [`bench/`](bench/) | Derived test media, the evaluation corpus, device benchmarks |
| [`scripts/`](scripts/) | WASM build, type generation, repo checks |
| [`docs/`](docs/) | Product spec, technical spec, build plan, and a plan and changelog for every release |

## Running it locally

**Prerequisites:** Rust (the version is pinned in `rust-toolchain.toml`; rustup installs it along with the `wasm32-unknown-unknown` target), `wasm-bindgen-cli` (the version in `Cargo.lock`), `wasm-opt` from Binaryen, Node 24+, pnpm 10, and a Chromium-based browser with WebGPU. The export checker also needs Python 3.13 with `verify/requirements.txt` and `ffmpeg`.

```sh
pnpm install
pnpm dev          # build the WASM bundles, then start Vite with a rebuild watcher
pnpm build        # production build
pnpm check        # fmt, clippy, cargo-deny, eslint, tsc and repo checks
pnpm test         # Rust + Vitest
pnpm e2e          # Playwright, non-media suites
```

The API server (`server/`) needs a Postgres database and the environment variables listed in `render.yaml`.

## Status and roadmap

Offcut is ahead of its public launch and ships in numbered releases, each with its own plan and changelog.

**Live today (through `v6.2`):**
- Clip editing end to end: import, on-device or cloud transcription, kinetic captions, rule-based visual events, preview and click-to-edit, 720p/1080p export
- The AI edit plan, with validation, spend cap and rules fallback
- Motion with easing curves, the hook-title lockup, and the Enhance panel with voice cleanup
- Long-video import (up to 45 min, 4K/HEVC, read in place) with cloud transcription
- Accounts (magic-link sign-in), signed entitlements, usage receipts, account export and deletion, and a privacy-preserving analytics allowlist

**Next:**
- **V6.3:** cuts and the assembly (trimming pauses, stitching sections from different parts of a source)
- **V6.4:** long video → 5–10 shorts, chosen from the transcript
- **V6.5:** shot detection and face-tracked framing that follows the speaker
- **Later releases:** music with ducking and sound effects, B-roll from the user's clips and stock, transitions, brand kits, and chat-based editing

## Documentation

- [`docs/product.md`](docs/product.md): the product spec, covering users, scope, pricing logic and success metrics
- [`docs/technicalspec.md`](docs/technicalspec.md): the implementation contract, covering architecture, invariants and test plan
- [`docs/buildplan.md`](docs/buildplan.md): the release plan
- `docs/v1/` … `docs/v6.2/`: per-release implementation plans and changelogs, recording every decision and how it was checked

---

Designed and built by [@mayanpathak](https://github.com/mayanpathak).
