# v6changelog.md - record of every change made while building V6 and V6.1-V6.11

Entries are oldest first. Each states what changed, what differs from the plan, how it was checked, and what is open. V6's first prompt opens the build; Entry 0 below came before it.

## Open items

| # | Item | Owner | Where |
|---|---|---|---|
| 1 | `AI_MONTHLY_CAP_USD`, starting value 50 | Founder, at V6.2 | TS §52 |
| 2 | Provider and model, quality first | Founder, at TE-15 | TS §52 |
| 3 | Whether to run E-12 (optional, recommended) | Founder | PS §19 |
| 4 | Reorder or drop any of V6.8-V6.11 after the alpha | Founder | BP §8A.0 |
| 5 | Each person-mask effect after TE-25 | Founder | TS §51.4 |
| 6 | ~~A 10-minute cap, if TE-18 or TE-20 fails on real laptops~~ No longer applies: long sources are transcribed in the cloud (Entry 21, decision 6). TE-20 (hidden tab, sleep) still stands | Founder | PS §20.2A |
| 7 | The launch date, when V6.11 closes | Founder | PS A-2 |
| 8 | The long-path fixtures and labelled set of at least 10 real long videos | Founder, by V6.4 | BP §8A.4 |
| 10 | Dodo Payments' verification. **Read 2026-11-04:** identity and bank approved; the product review is on hold because the live landing page reads as a waitlist ("Offcut is not open yet", no way into the app), with a resubmission allowed once the site is public. Not V6's: live mode is the founding release's (D-285, D-303). The founder decides after V6 | Founder, after P150 | Entry 0.1, Entry 18 |
| 14 | Tell Dodo the pricing and legal pages are live, and check its product form's description against them | Founder | Entry 3 |
| 16 | Delete the webhook logger service on Render and its endpoint in Dodo's test mode (keep the `offcut-api` endpoint, registered 2026-11-04); remove `MAIL_API_KEY` from Render, as the V6 deploy is healthy | Founder | Entry 13, Entry 20 |
| 17 | V6 went live with P148's legal and pricing words and with the account page's two offers, which lead to Dodo's test mode while the pages say Creator is not on sale (D-285). Keep the offers or hide them until the founding release; decide with open item 10's resubmission | Founder, after V6 | Entry 17, Entry 20 |
| 18 | Spec revision v1.4 (TS §43, §45, §48; PS §12.9-§12.15; BP §8A) from Entry 21's decisions, before V6.1's plan. **Done 2026-11-08 (Entry 22);** the founder reads it | Agent, founder approves | Entry 21, Entry 22 |
| 23 | ~~Confirm or change the agent's 15 design choices of Entry 22~~ **Confirmed by the founder, 2026-11-08** | Founder | Entry 22, Entry 23 |
| 19 | Groq's Dev tier before the private alpha (45-minute sources are about 30 windows each) | Founder | Entry 21, D-342 |
| 20 | Re-read Pixabay's API terms and licence before V6.8 is planned | Agent | Entry 21 |
| 21 | ~~The Submagic benchmark shorts and the caption references, outside git~~ **Done:** six Submagic promos in `sh2clips/documents/submagic_clips/`, read 2026-11-09 (Entry 38) | Founder | Entry 21, Entry 38 |
| 22 | The local Tooscut copy (`sh2clips/old_project_study_editor/`) holds no licence file; keep upstream's licence text beside it so the study rule's basis is on disk | Founder | Entry 21, Entry 0 |
| 26 | D-428's three analytics events (`long_source_accepted`, `source_stage_timing`, `source_paused`) are not built: `analytics.rs`' tests pin the event list and no existing test may change tonight. Build them, editing those pinned lists, before `long_video` goes on in production (V6.4); nothing is lost while it is off | Founder decides, V6.4 | Entry 30, D-428 |
| 25 | HEVC clips on `/app`: the render worker (frozen in V6.1) configures its decoder with the `avcC` only, so V6.1 refuses HEVC on the clip page even with `high_res` (DC-2 holds for 4K H.264 only). Passing the `hvcC` through `frame-decoder.ts` reopens the render path: for the release that next opens it (V6.3, part copies) | Agent, V6.3 | Entry 29, D-427 |
| 24 | Groq's free tier answered 429 after 27 window requests in about 66 s (a per-minute limit, about 20), with the hour's audio far from spent. Two windows in flight (D-409) meet it on every 45-minute source. Before `long_video` goes on: the Dev tier (open item 19), or one window in flight | Founder, before V6.4's alpha | Entry 26, experiments.md TE-18 |
| 28 | ~~Confirm or change the agent's 15 design choices of Entry 38 (v1.5) before V6.2's plan is written~~ **Confirmed by the founder, 2026-11-11** | Founder | Entry 38, Entry 39 |
| 29 | E-16, the blind test against Submagic: 3 source videos, 20 viewers, after V6.8 and before the founding release | Founder, after V6.8 | Entry 38, PS §19 |
| 30 | At least 10 two-person podcast videos (wide two-shots) with the speaker marked per sentence, outside git, for TE-27 | Founder, by V6.5 | Entry 38, TS §46.6 |
| 31 | TE-29's side-by-side panel: 20 shots, graded and ungraded, unlabelled | Founder, at V6.6a | Entry 38, TS §47.4 |
| 27 | TE-18 (P181): at the 10 s overlap, 2 words lost and 3 changed within 2 s of the 29 seams of a 40-minute run, none doubled: the base rate of Groq's own variation (96 edits in 4,677 words), so the merge adds nothing measurable, but §13's "no word lost at a seam" fails by 2. Decide with V6.4's labelled long set before `long_video` goes on: accept, a larger overlap, or one window in flight | Founder, before V6.4's alpha | Entry 36, experiments.md TE-18 |
| 32 | ~~V6.2's founder questions F-1 to F-9~~ **Answered 2026-11-11:** yes to all; billing already on; 15 transcripts for TE-15; AI plans for signed-in people only (v6.2implementation D-493, D-494) | Founder | Entry 40 |
| 33 | **Closed 2026-11-11 (Entry 43): moot, DeepSeek replaces Gemini (v6.2implementation D-500).** Was: ~~The Gemini key's Google project is on the free tier~~ (P183: a 429 naming only `free_tier` quotas, Pro's at 0), although billing was thought on. Link the key's project to an active Cloud Billing account (or make a key in the billed project and put it in `.env` and `.env.deploy` as `PLAN_API_KEY`); AI Studio shows the tier. **No Gemini call until then (P183b).** Also recommended: turn off the developer logs in AI Studio's Logs and Datasets page (on by default for projects made on or after 2026-10-26, kept up to 55 days) | Founder, before P183b and P188 | Entry 42 |
| 34 | **Closed 2026-11-11 (Entry 43): moot, Gemini is not used (D-500).** Was: ~~Gemini 3.8 Flash's price doubles on 2027-01-01~~ (0.75 / 3.75 → 1.50 / 7.50 USD per 1M tokens): set `PLAN_PRICE_IN_USD_PER_MTOK` and `PLAN_PRICE_OUT_USD_PER_MTOK` on Render again that day, or the spend cap counts low | Founder, 2027-01-01 | Entry 42, v6.2implementation D-463 |
| 35 | **The privacy page and the settings table name DeepSeek before `ai_plan` goes on in production.** The privacy page promises "We will update this page before any new kind of data leaves your computer"; its "Cloud captions" style section, its "Who handles it" list and the settings "What leaves your device" table gain a row: the words of the transcript and their timings go to DeepSeek, in China, to plan the edit; never the audio or video. They cannot say "not kept" or "never used to train" (DeepSeek's terms state neither; D-492's note). The landing page does not change (the founder). Optional: write to DeepSeek to opt the account out of training, a right its privacy policy names | Founder (wording at CP 3) | Entry 43, v6.2implementation D-492, D-500 |
| 36 | **Closed 2026-11-12 (Entry 48): renamed with the founder's yes.** Was: **DeepSeek's key is `PLAN_API_KEY2`** in `.env` and `.env.deploy`; D-465's configuration reads `PLAN_API_KEY`. May the agent rename it, replacing the Gemini line (name only, value never printed)? | Founder, before P189 | Entry 43, v6.2implementation D-465 |
| 37 | **Closed 2026-11-12 (Entry 49): the founder chose `deepseek-flash`, thinking off, at 0.30 / 1.20 USD per 1M tokens; yes to the revision (done in P188b) and to item-level parsing (P190).** Was: **Checkpoint 1 (P188): choose the model, confirm the prices, and say yes or no to the prompt revision and item-level parsing.** Read `~/v6.2-review/plans/README.md`'s ten plans first, then `docs/v6.2/experiments.md` TE-15's full read. Recommended: `deepseek-flash`, thinking off; one prompt revision and Flash re-read (15 calls, about $0.02); item-level parsing in P190. P189 was built with `deepseek-flash` as the default model (the founder, 2026-11-12) | Founder, before P190 | Entry 47 |
| 38 | **Closed 2026-11-12 (Entry 51): the founder said yes; done in P189b.** Was: **A rollback to V6.1 after V6.2's migration would not boot.** sqlx refuses a database holding a migration the binary does not know (`VersionMissing(2)`, reproduced locally). Recommended: (a) V6.2's `db::migrate` sets `ignore_missing(true)`, so later rollbacks (V6.3 → V6.2) work; and (b) §14.4 and the merge's rollback note gain one step: before booting V6.1 on a migrated database, `DELETE FROM _sqlx_migrations WHERE version = 2` (the three tables stay, unused). Nothing was changed; the founder decides, before P212 | Founder, before P212 | Entry 48 |
| 39 | **Checkpoint 3's points, open after the founder's go (2026-11-13, no change asked).** Each is the founder's, for the quality pass (BP §8A.12) or earlier: (1) Clean: a highlight looks like the spoken word's pill; (2) Bold, Mono, Glow: a coloured word is the spoken word's colour; (3) Mono: the cursor joins a spoken word's highlight; (4) Bold: a highlight close to a popping neighbour; (5) a punch word followed at once by speech shows about 0.4-0.5 s; (6) Glow's halo and Mono's cursor grow with a punch word; (7) at Bottom an emoji "under" its word is drawn over it; (8) white icons on a yellow disc are weak in contrast (**done in P206b, Entry 70**); (9) at Bottom the icon sits about 120 lp above the captions; (10) the hook is centred, over the speaker's face; (11) **the landing page has no sign-in entry, yet AI plans need one** (**done in P206a, Entry 69**); (12) the model may leave the hook item out (it did on the founder's clip) (**done in P206c, Entry 71**). The founder asked for (8), (11) and (12) to be fixed (2026-11-13, Entry 68); the others stay open | Founder | Entries 63-67, `~/v6.2-review/look/README.md` |

## Known issues for later prompts

| # | Issue | Prompt |
|---|---|---|
| 3 | Carried from V5 (its known issue 3): `openEditor`'s wait for the drop zone fails on the hosted runner, most often on the first model case after `cancel.spec.ts`. Run 41502704869 failed it and its retry; a re-run passed. Its message showed `UNSUPPORTED_STORAGE`, so the storage check now has a second try (Entry 12). Whether that cures the flake is read on the next CI runs: the first attempt's page held the drop zone's words only as the 90 s ended, which a storage retry may not explain. Push 2's run 41602738386 and push 3's run 41822657804: nothing flaky. **The merge's run 41827888094 failed it on both tries** (`model-download.spec.ts`'s first case, right after `cancel.spec.ts`): the first try held "Checking your browser…" for 90 s, the retry read `UNSUPPORTED_WEBGPU`, and the setup's own check read `UNSUPPORTED_WEBGPU` once that run. A re-run of the job passed. Suspects: the runner's WebGPU adapter coming and going, and `start-app.ts`'s `anonymousId()`, an IndexedDB read with no timeout before the capability check (since V1). **Seen again (V6.2 push 2, run 43263410381):** two `model-download.spec.ts` `@no-gpu` cases held "Checking your browser…" and passed on their retry; the run was green | V6.1 |
| 4 | **Done in P192 (Entry 54): `requestPlan` makes one attempt (`retry: "none"`), as `transcribeAudio` does; `http.ts` is unchanged.** Was: (P191) `web/src/net/http.ts` reads a 502, 503 or 504 as a waking API and tries again, unless its body's code is in `PROVIDER_FAILURES`. `plan_unavailable` (502, 504) and `plan_invalid` (502) are answers from a running API: `request-plan.ts` must not wait them out as a cold start. Add them to `PROVIDER_FAILURES` with their own `ErrorCode`, or call `/plan` without the waking retry | P192 |
| 6 | **Done in P193 (Entry 55): (a) `import-clip.ts` clears `plans` behind the flag; (b) a cancelled run sends no `plan_result`.** Was: (P192) Two things the pipeline's wiring must do. (a) `plans-repo.ts`' `clear()` is called where `import-clip.ts` sweeps the clip before (D-40), only with `ai_plan` on, so a past clip's plan does not stay behind. (b) `planFor` reads a cancel by the caller as `unavailable`: `plan_result` is not sent when the run's own signal was aborted, as `transcribe-cloud.ts` does | P193 |
| 7 | **Done in P194 (Entry 56).** Was: (P193) The plan's interface, with its copy in `copy/plan.ts`: the settings row "AI edit plan" calling `chooseAiPlan` (its help line names DeepSeek, open item 35, wording at CP 3); the "Regenerate plan" control calling `regeneratePlan` and its toast for each reason (`plan.regenerate.failed` for `busy` and `failed`); the fallback line, once, from the clip's `planFallback`, the sign-in line for `signed_out` (D-494). The logic is done and tested; nothing shows it yet | P194 |
| 8 | **Closed by V6.3 P213 (Entry 85): "Planning the edit" is the card's fifth step while a plan request is out.** Was: **Moved to P211 by P210 (Entry 76):** the fake API answers at once, so no wait can be read here; P211 reads the real API's wait and the founder judges it at CP 4. Was: (P194) `plan.processing` ("Planning the edit") is not shown: the plan's wait sits inside the processing card's "Finding visual moments" step, and the store has no field that says a request is out. Show it with the flags-on run of P210 if the wait reads as a stall | P211 |
| 9 | **Done in P196 (Entry 58): no dark fringe at 0.5×, 1.37× or 1.5×, read as pixels; Vello premultiplies each texel before it filters.** Was: (P195) Every transparent pixel of the bundle is 0, 0, 0, 0 (straight alpha). P183 read no dark fringe with Vello's straight-alpha image fill on a test disc; `image_basic` must show none on the real files at 0.5×, 1× and 1.5× and at opacity 0.5, read at 200% | P196 |
| 10 | (P199) `flags-identity.spec.ts` line 130, `expect(on.version).toBe(2)`, fails since P192: with `ai_plan` on, the flags-on build opens the `plans` store at structure version 3 (D-469), as designed. Every other check of the case passes with the pin read as 3 (P199's temporary probe: the same records, the same export). Widen it with D-440 (8)'s edit of the spec: version 3 when the build has `ai_plan`, else 2, declared | P209 |
| 11 | **The lavapipe SIGSEGV in `golden_frames`** (carried from V5 CL known issue 9 and the cloud release's known issue 2): the test process dies on CI's software GPU partway through the goldens, after the ones read so far passed. Seen in V6.2 at push 1 (run 43185400050 on `6078648`, a server-only commit; not read at the time) and push 3 (run 43329295884 on `1c94d83`, attempt 1: 14 of 33 goldens passed, each 0.9997, then the crash; attempt 2 passed in full). The rule stands: read the log, re-run the failed job once. **Two of V6.2's three pushes so far**, where V5 saw one in 26 runs: if it stops a re-run too, or keeps this rate past push 4, look into it (one thread per golden, or a fresh device per test) | Watch |
| 5 | (P191) §14.2's deploy check sends `POST /api/v1/plan` with a tiny body and expects `E_PLAN_UNAVAILABLE`; since D-494 it answers 401 without a bearer, before the switch is read. Corrected in the plan's §14.2 | P212 |

## Entry 0 - 2026-11-02 - Spec revision v1.3: the long path (outside a prompt)

**Founder's decisions.**

| Question | Decision |
|---|---|
| Order | V6 first, then V6.1-V6.11, then V7-V10 |
| The rule | Nothing that works is broken without being certain the new thing works; each release leaves the code ready for the next; a feature not worth what it would break goes back to the founder |
| Old V6.x items kept | Emoji, video inside shapes and shape transitions, all cards |
| Moved post-launch | Chapter markers, lower third |
| Person mask | Text behind the speaker and background change both in V6.11, each gated on quality |
| AI cost | A paid provider is allowed under a monthly cap; everything else stays on free tiers |
| Free plan | 1 long video a month, with all its shorts in preview; 3 exports a month as before |
| Vision | Local signals only; no frame leaves the computer |
| Test week (E-12) | Optional. Recommended and written down as such; the build does not wait for it |
| Positioning | Long videos and short clips equal on the landing page |
| B-roll | The user's own files only at launch |
| Tooscut | Read to learn approaches; Offcut's code is written here. No copying or line-by-line translation (Elastic License 2.0) |

**Decisions made while writing, for the founder to overrule.**

| Decision | Why |
|---|---|
| A short is a **virtual clip** behind an `Assembly` | The whole downstream pipeline stays as it is, and moving a hook to the front costs nothing. `TimeMap` keeps its ascending contract |
| The Director selects **whole sentences**, with a sentence-level request | Mid-sentence cuts cannot happen, by type, and a 20-minute request fits INV-4's 64 kB |
| A long source is **copied to OPFS** | Every worker keeps its handle, and no file name is stored through a `FileSystemFileHandle` (P-11). Cost: disk; TE-17 reads it |
| Long videos **need an account at the drop** | Costs real money, and a limit must be shown before the work. Clips stay anonymous |
| Offline **rules producer** for a shorts list | A failed AI request never dead-ends a long job |
| Every inference model runs in `asr.worker` | The worker count stays four, and ONNX Runtime stays one runtime |
| Person matte stored as a **low-resolution H.264 video** | INV-12 holds, and playback needs no new code |
| Chat returns **typed `PlanOp`s** in `EditState` | The validator stays the only gate, and undo is the existing history |
| `plan_usage` becomes `ai_usage` with a `kind` | One table for plan, shorts and chat; it was never created |
| Density rule V-9 applies to **model plans only** | Applied to rules plans, it would have changed V5's frames |
| Creator stays at $15 | Founder has not changed it; E-5 reads it |

**Changed.**

| File | What |
|---|---|
| `docs/technicalspec.md` (v1.3) | §41 compatibility contract; §42 version map; §43 long source; §44 `Assembly`; §45 Director; §46 vision; §47 launch catalog; §48 layers; §49 chat; §50 brand, memory, queue; §51 person mask; §52 AI cost; §53 experiments TE-17 to TE-25, INV-25 to INV-31, budgets, study notes, analytics, open items. §0, §5 tree, §10, §15, §16, §22.1, §23, §25.1, §28, §36, §37, §38 (TDR-22 to TDR-25), §39.3, §40 updated. All old V6.x references renumbered |
| `docs/product.md` (v1.3) | Positioning, ICP, a new persona, jobs 7-10, differentiation with an honest table of where Offcut can win and the moat, principles 3, 4, 6, 7; §9.1, §9.2, §9.4, §9.5, §9.6-§9.8 (H5); §10.1 long-path journey; §11; §12.7, §12.8, new §12.9-§12.15; §13.1, new §13.9 with the 3,000-paid-user arithmetic and channels; §14-§18; §19 E-12 to E-14; §20.1, new §20.2A; §21 items 15-21 |
| `docs/buildplan.md` (v1.3) | Header, version table, rules; V6's first prompt and carried items; §8A rewritten: rules for all releases, founder's work, estimate, then goal, demo, dependencies, build list, experiments and exit boxes for each of V6.1-V6.11; additions to V7-V10; Appendices A-D |
| `docs/v6/v6changelog.md` | New: this file |

**Learned from studying Tooscut, in our own design.** Windowed region decoding of audio; per-frame source requests grouped by source; layers in a frame description; cross-transition boundaries; the HE-AAC sample-rate correction. Not adopted: text drawn last above all layers, a 169-sample blur, preview and export through different decoders. Recorded in TS §53.4.

**Checked.** Documents only: no code or test changed, and nothing was built. `node scripts/check-file-tree.mjs` passes on the revised tree. Every `§41`-`§53` reference inside the new sections, every `TS §` reference from PS and BP, and the new PS section references resolve to a real heading. Anchors for every in-place edit matched exactly once, or the patch stopped.

**Estimates, not readings.** Time and cost figures for the long path (21-27 minutes of ASR on D1, 25-55 minutes end to end, 0.7-3.5 cents of AI per long video, 143 prompts, February 2027) are derived from V5's numbers and third-party price listings. TE-15, TE-18 and V9 read them. Competitor statements come from third-party sources or are unconfirmed, and are marked so in PS; E-12 tests the main one by hand.

**Not done.** Not committed: the founder asked for the documents. `docs/v6/v6implementation.md`, the V6 build guide and prompts come next, as for earlier versions. The 57 code comments stay until V6's first prompt.

## Entry 0.1 - 2026-11-02 - Mail by SMTP with lettre; merchant under review (outside a prompt)

**Founder's decisions.** Email goes out through `lettre` 0.11 over SMTP. The merchant application is submitted: the dashboard shows personal information approved, product and bank details recorded, review stated as up to 72 hours, and test mode available.

**Checks made (scratch project outside the repository; nothing here was built into the product).**

| Check | Result |
|---|---|
| The features as first proposed, `["smtp-transport", "builder"]` | Default features stay on, so they bring `native-tls`, where the server uses rustls, and no `tokio1`, so sending would block an async handler |
| `default-features = false`, features `smtp-transport`, `builder`, `hostname`, `tokio1-rustls`, `ring`, `webpki-roots` | `cargo check` passes; no `native-tls` or OpenSSL in the tree; `rustls` 0.23.46 |
| `cargo deny check licenses bans` with this repository's `deny.toml` | Bans pass. One licence error: `quoted_printable` 0.5.2 is `0BSD`, which needs one line in `allow` |
| Render's free web services | Render's changelog: outbound 25, 465 and 587 blocked since 2025-09-26. Port 2525 is not on that list. **Not tried from Render** |

**To change when V6's plan is written.** TS §5 and §22.8 and BP §8.1 name `http_mailer.rs` and `MAIL_API_KEY`. They become `smtp_mailer.rs` and `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, with `MAIL_FROM` kept, in `config.rs` and `render.yaml`. `config.rs` aborts on a missing variable, so the new values go into Render before the deploy that reads them. `0BSD` goes into `deny.toml` in the same change as the dependency.

**Brevo, same day.** Account made; SMTP login with a key on port 2525 succeeds from D1, with no email sent. This does not prove Render can reach it, or delivery. Brevo flags the sender: a Gmail address, DKIM "Default" and DMARC "Freemail domain is not recommended". The first real sends read whether mail arrives (TE-8). The SMTP key expires on 2027-11-02.

**Open.** Open items 9 and 10. If no port works from Render, the `Mailer` trait keeps the change to one file: an HTTP adapter without `lettre`, or a paid Render instance, which is the founder's decision (BP §1.1).

## Entry 0.2 - 2026-11-02 - V6's plan, guide and prompts (outside a prompt)

**Written.** `v6implementation.md` (D-241 to D-292), `v6buildguide.md`, `coding-promptsv6.md` (Setup and P137 to P150), after reading the code at `3cae48e` and the specs. Fourteen prompts against BP's rough 10.

**Checked.** Documents only: no product code changed and nothing was deployed. One test mail through Brevo was accepted, to the sender's own address. In a scratch project, with this repository's `deny.toml`: `lettre`, `reqwest` with `rustls-no-provider`, `rustls` on `ring`, `hmac`, `getrandom` and `sqlx` compile together on one crypto provider, STARTTLS on port 2525 and HTTPS connect; `cargo deny` reports only the two allowances the plan makes. The port probe's command runs on D1. Not run: anything on Render, any Dodo call with a key.

**Found in the specs while planning, each decided in the plan.** The spec's `parse_event` cannot see Dodo's event id (D-274). Refresh in the grace with no new cookie would sign people out after a lost response (D-258). `http.ts` reads the server's own 502 and 503 as a waking API (D-287). `magic_links` has no column for the address as given (D-260). "Minus outbox length" would spend Free counts on Creator exports and break a protected suite (D-267). A webhook for a just-deleted user would fail its foreign key and retry eight times (D-272). Recovery from a failed renewal has no row in the table (D-276). Changing one protected assertion needs a new row, DC-12, for the founder (D-246).

**Dodo's documents do not say,** and P144 reads in test mode before writing the mapping (D-279): whether checkout `metadata` reaches subscription webhooks, the refund event's name and fields, which event a scheduled cancel sends, whether `webhook-id` is stable across retries.

**Changes Entry 0.1's plan.** TS and BP are copied back in P150 (TS §5 as files appear), as in V5, not when the plan is written. Decisions bind meanwhile (the SAB's precedence).

**Open.** Open items 9, 10, 11, 12.

## Entry 1 - 2026-11-02 - Setup: the branch, the documents, the floor

**Founder's answers.** The merchant is Dodo Payments. Mail test 1 arrived; the answer does not say inbox or spam (open item 12). DC-12 is yes, "but carefully": the plan now fixes it to three lines of one case, with the rest of that case and file untouched, and P147 quotes the diff (D-246, TS §41.2).

**Render's port check is not done.** The founder asked for it to be run, and the agent cannot: no Render API key exists here, and the deploy hook of `.env.deploy` deploys production, so it is not a way to run a test. It stays the founder's step, G 2.1, and blocks P138.

**Done.** `v6-build` from `v5-build` at `3cae48e`, which is `origin/main` (`4ff3b74`) plus that one docs commit. The v1.3 specs and V6's documents are this commit. TS §5 has the `docs/v6/` rows; TS §41.2 has DC-12.

**Counts.** Read on D1 on this tree: Rust 657 passed, 0 failed, 4 ignored; Vitest 336 passed. Both equal the floor (D-244). `pnpm e2e`, the verifier self-test and the media suite were not re-run: no code has changed since V5's close.

**After the commit, same day.** Mail test 1 reached the inbox (founder). It went from a Gmail address to itself, so it says little about other mailboxes; TE-8 reads those. The first port probe failed on Render with "Application exited early" and no output: the command held quotes and spaces, and Render does not document how that field parses them. A second form, with no quote and no space, puts the script in an environment variable, and it ran.

**Render's reading (founder's logs, 2026-11-02, free web service):** `2525: open`, `587: blocked`, `465: blocked`. `lettre` stays (D-252, V6 section 6.2). This is a TCP connection only, so open item 9 stays until a real mail goes out from Render.

## Entry 2 - 2026-11-02 - The audit of the V6 documents: fixes before P137

**Source.** An outside audit the founder supplied: 9 blocking problems, 7 gaps, smaller items and stale text. Each was checked against the code at `v6-build` before being applied. All held. One was narrower than reported: Dodo's documents do give a way to force a test renewal, by patching `next_billing_date`, with a failure card, so item 8 needs no short-interval product.

**Founder's decision.** The founding offer goes live after V6.6 (D-303). BP §8A.6 now holds a founding release, with live payments, every offer purchasable, the legal pages moved forward, and Vercel's terms accepted. BP §8.2's TE-9 row, §11.3, §12.3 and PS §19 follow. V6 itself ships it off.

**The plan was wrong on sessions, and now is not.** D-258 as first written moved the previous hash on each use and retried refresh for 70 s against a 30 s grace. It would have signed people out in three ways: a third request with one cookie, a late retry read as reuse, and crossed responses read as reuse 15 minutes later. D-258 is rewritten; the lock and the 25 s budget are D-297; the fourth row of §7.3 sends no `Set-Cookie`; the tests now hold three concurrent refreshes and a rotated-away token used after 30 s.

**Fixed.**

| Audit item | Decision |
|---|---|
| Two more protected assertions (lines 142, 321) | D-293: the title keeps the sentence, so neither changes and no new row |
| Seeded tokens | D-294 |
| Main sign-in path illegal | D-295 |
| Callback tab races itself | D-296 |
| Prompts out of order | D-298 |
| DC-11 fails the frozen check | D-245, G 0.4: `verify/README.md` excluded by name |
| P144 cannot answer its questions | G Phase 8 rewritten, with a logging endpoint (V6 §6.3) and forced renewals |
| M1 walk cannot finish | G 13: local rows with the key set-up; checkout at G 14.6 |
| Old subscription's events; double charge | D-299, D-300 |
| Protected interface limits | D-302, named in P147's and P148's gates |
| Receipts across accounts | D-267: `sub` on the row |
| Mail proven too late | D-304: a real send from Render and TE-8 in P138; visible From recorded; rollback in §18 |
| S-10 half built | D-270: an export test against the list |
| Unlisted test edit | D-246 names `start-export.test.ts`'s case |
| Smaller items | Close line before 134 (D-246); `Resumed`, `PlanChanged` (D-301); `is_partial` (D-277); `forCheckout` needs a session (§12); open the link on this computer (D-302) |
| Stale text and core-doc conflicts | §1A, D-242, D-260, D-305, §4's count, the channel's name, §21's additions, G 14.2, G 14.6, the "feature-complete" wording |

**Corrected for the record.** Entry 1's open-item numbers: item 11 closed with DC-12's yes, item 12 with the inbox reading, item 13 with pull request 10. Entry 1's "Docker" assumption in the older documents: server tests need Postgres on port 9000 only (D-305).

**Tested.** The two new probes ran on D1 as plain argument lists: the webhook log answered 500, 200 and 500 for a first delivery, a retry and another event, and served its log; the mail probe sent "Offcut mail test 2" to the sender's own address. Not run: anything on Render, any call to Dodo with a key.

**Counted once.** Thirteen new decisions make D-241 to D-305. Fourteen prompts stay; P138 and P144 grow.

## Entry 3 - 2026-11-02 - Pricing and legal pages, ahead of V6 (outside a prompt)

**Founder's decisions.** Pricing, Terms, Privacy, Refund and contact go live now, since Dodo's FAQ says its review reads them on the live site, and there is little harm in showing them. Dodo's form holds no price, so the site shows the plan's: Free $0, Creator $15/month or $144/year. The contact is the Brevo sender's address. The pages name "Offcut" only, for now.

**Built on `site-pages`, from `origin/main`,** not on this branch: V6 will not merge for days. A section on the landing page with no way to buy, saying "not on sale yet" and listing only export limits; `config/pricing.ts`; `ui/pages/LegalPage.tsx` at `/legal/:doc`, both already in TS §5; a footer; all copy in `messages.ts`. No request, no event, no change to the clip path, so the exported file is untouched. This branch takes it by merging `origin/main` once the founder has merged it, before P146 touches `routes.tsx` and `messages.ts`.

**What this moves.** BP §8A.6's first box is done early, apart from a re-read when accounts open. Those pages say what happens "when accounts open", so P148 re-reads them against what V6 built.

**Read on D1.** `pnpm check` exit 0; Vitest 336; `pnpm e2e` 16 passed, up from 12; the new pages looked at. CI not read: it needs the founder's pull request. **Not lawyer-reviewed:** BP §10.3's known gap. The founder reads them before merging.

## Entry 4 - 2026-11-02 - P137: comments through the version map; known issues 10 and 3

**Before it.** The founder read the legal pages and merged pull request 11 as `343a7c9`. This branch merged `origin/main` as `1f8d054`, ahead of the plan's "before P146", so V6 is built on what is live.

**DC-11.** One regex, one pass (D-245): 49 hits read, 48 lines changed in 24 files, the regenerated `web/src/gen/domain.ts` among them. Two sentences the map alone made wrong were corrected by hand: chapters now read post-launch, and `ChangeSummary`'s comment no longer names a chapters row in V6.6. `verify/README.md` line 16 by name. **Proof:** a script stripped comments from each of the 23 code files at `HEAD` and in the tree, strings left alone, and they compared equal. No `.snap` or `.png` in the diff. The renumbered comments were read once as sentences. TS §42 said about 57 comments; 49 lines is what exists.

**Known issue 10, closed.** `aria-details` is set only on the Captions tab, where the transcript exists. `review-edit`'s case 16 now scans all four tabs: on the old `PreviewPlayer.tsx` it failed with `aria-valid-attr-value: 1 node(s)` on the Style tab, on the new it passes, keyed build, `d1`.

**Known issue 3, read and not cured (30 minutes, as the prompt limits).** V5's last run (41289198237) shows `getByTestId('drop-zone')` not found for 90 s, then a pass on the retry, with nothing saying what the page held. Whether the fake clock holds the capability check back cannot be told from that, and a change made on a guess would hide it. `openEditor` in `model-download.spec.ts` now throws with the page's text, so the next occurrence names the cause. The wait is unchanged.

**A wrong turn, for the record.** A first keyed build took the wrong value for the test key, from a greedy `sed` over `ci.yml`, so the app stopped at start with no drop zone. It looked like known issue 3 and was not. Nothing committed came of it.

**Counts.** Rust 657 / 0 / 4; Vitest 336; `pnpm check` passes from the commit (`check-gen-clean` compares with what is committed). Frozen check: no output. `pnpm e2e` not re-run: nothing it reads changed since Entry 3's 16.

## Entry 5 - 2026-11-02 - The pages went live; Vercel blocks a private repository's deploy (outside a prompt)

**What happened.** The founder made the repository private on 2026-11-01. Pull request 11's merge `343a7c9` passed `ci`, `e2e-media` and `deploy-api`, then `deploy-web` hung at `vercel deploy --prebuilt --prod`, which took 5 s the day before. Vercel's dashboard said: "The deployment was blocked because the commit email 133807457+mayanpathak@users.noreply.github.com could not be matched to a GitHub account." Vercel's Redeploy button was not used: it would skip the test-key check.

**Fixed for now, by the founder's decision.** Before anything was published, every commit on every pushed branch was searched for the real values of `.env.deploy`: none found, and no `.env`, key or video was ever committed. The agent made the repository public and re-ran only `deploy-web`. Attempt 2 passed every step, including the rewrite, the headers and `@smoke`. The live bundle holds the new pages; `healthz` shows `343a7c9`.

**What this proves and does not.** The same commit and email deploy while public and are blocked while private, so visibility decides it today. It does not say why: every merge on `main` since 2026-10-07 has this same noreply address, and the founder recalls deploys working while private around V3. Vercel may have tightened the check, which its forum suggests; nobody here can read that from its side.

**Going private again.** The next merge to `main` will meet the same block, and private Actions minutes ran out once already (2026-10-29), at about 50-75 minutes a push. `vercel-email-check` holds one docs commit, ready to test merging with the Gmail address while private. That is untested.

## Entry 6 - 2026-11-02 - P138: mail through lettre, config, fakes

**Changed.** `mail/{mod,smtp_mailer,templates}.rs`: the `Mailer` trait, `lettre` over STARTTLS with an 8 s limit, and one template with one link, no image and no tracking. `billing/{mod,provider}.rs`: the trait of V6 section 10.1 with `UnconfiguredBilling` (D-298). `AppState` holds both; `main.rs` installs `ring` once and builds them. `Config`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `BILLING_API_BASE_URL`; `MAIL_API_KEY` gone, also from `render.yaml`; `.env` names changed, 19 now, with placeholder values. `tests/common/mod.rs`: `FakeMailer`, `FakeBilling`. `deny.toml`: `0BSD`. TS §5: `smtp_mailer.rs`.

**Differs from the plan.**

| Point | What and why |
|---|---|
| Dependencies | Only what this prompt uses: `lettre`, `rustls`, `async-trait`. `getrandom` comes with P139, and `reqwest`, `hmac`, `webpki-roots` with P144, each with its `deny.toml` line and its re-read of `cargo tree` |
| `MAIL_FROM` | `Config` also checks that it parses as an address, so a bad value stops the boot by name |
| `SMTP_USERNAME` | Redacted in `Debug`, as a login is half a credential |
| `FakeBilling` | `verify_signature` and `parse_event` are stubs until P143 |
| Fakes as plain data | Public fields and one read in `TestApp::drop`: the repository has no `#[allow(dead_code)]`, and each test binary uses a different part of `common` |

**Read on D1.** `cargo deny check`: advisories, bans, licenses, sources ok. `cargo tree -p offcut-api` holds no `native-tls`, `openssl` or `aws-lc`. `Config` tests: each of the 19 missing or empty names itself, `SMTP_PORT` malformed names itself, no value in an error, 7 redactions in `Debug`. Mailer tests: nothing listening and a server that never answers are each `Unavailable`. **One real mail through the real `SmtpMailer`**, from a temporary example since deleted, on port 2525 at 16:25 UTC: `Ok`, to `MAIL_FROM`.

**Counts.** Rust 666 / 0 / 4, up from 657; Vitest 336; `pnpm check` exit 0; frozen check no output. Not pushed: the first push is P142.

**Open: the three human boxes of open item 9.** Not ticked. Until they are, nothing proves mail from Render with a login, or delivery beyond one Gmail address.

## Entry 7 - 2026-11-02 - P139: a link becomes a user, a session and a token

**P138's human boxes.** One real send from Render read `sent` in its logs (founder's screenshot, 17:07 UTC), so `lettre` on 2525 stands. **TE-8 is cut down by the founder's decision:** two Gmail addresses only, "if it works it works", no 50 mails. Three template mails went to the second address. `docs/v6/experiments.md` holds what this does not prove: no other mail provider has been tried. P138's last box stays with open item 9.

**Changed.** `offcut-entitlement`: `sign.rs` behind the feature `sign`, `tests/token_roundtrip.rs`, `tests/profile.rs`. `auth/{mod,session,access_token}.rs`; `db/{users,magic_links,sessions,subscriptions,usage_receipts}.rs`; `entitlement/issue.rs` as TS §22.3; `AppError`'s seven variants, mapped as D-264. Routes `POST /auth/magic-link` and `POST /auth/verify`, 1 kB each. `deny.toml`: `offcut-api` may use `getrandom` (D-257). `server/.sqlx/` gains 8 queries.

**Differs from the plan.**

| Point | What and why |
|---|---|
| `limit()` in `rate_limit.rs` | Not added. The one route here that needs a key from its body calls `limiter.check` directly, as `by_ip` does. P140 adds `limit()` with its first three users, so one helper is not written for one caller |
| `reqwest` in tests | Its `json` feature is on for the dev-dependency, for `auth_flow.rs` |
| `token_roundtrip.rs` | `required-features = ["sign"]`. It runs in `cargo test --workspace`, as CI does; `cargo test -p offcut-entitlement` alone needs `--features sign` |
| The access token's `verify` | Written and tested now, since verify's answer must be checked. The extractor that uses it is P140's |

**Read on D1.** `auth_flow.rs` 11 cases, among them: only the hash stored, a second request spends the first link, mail failure 503 and no row, expired, used, unknown, **two racing verifies give one success**, one user across two sign-ins, the cookie's text exact, the access token's lifetime, a Free token that verifies with `ENTITLEMENT_SIGNING_KEY`'s public key. `cargo tree -p offcut-wasm-render -e features` holds no `sign`. `SQLX_OFFLINE=true cargo check -p offcut-api --tests` passes.

**Counts.** Rust 691 / 0 / 4, up from 666; Vitest 336; `pnpm check` exit 0; frozen check no output; no `native-tls`, `openssl` or `aws-lc`. Not pushed: the next push is P142.

**Found, not fixed.** A failed mail deletes the new link, but the address's older unused link was already spent in the same statement. So a mail failure can kill a link that was still in the inbox. Small: the person asks again. As §7.1 says.

## Entry 8 - 2026-11-02 - P140: rotation, logout, the extractor, /me

**P138's last box, closed.** The founder read the three mails: all in the inbox of the second Gmail address, each link's host `example.invalid`, so Brevo does not rewrite the link (D-255). The Render mail-probe service is deleted, and pull request 12 is closed. The visible From was not reported, so `experiments.md` keeps it as unread.

**Changed.** `auth/extract.rs`'s `AuthUser`, verifying with no database read, and putting the user's tag on the request's log line (TS §24.4). `auth/session.rs`: `decide`, a pure function of §7.3's table, `refresh`, `check_csrf`, `refresh_token_of`, `cleared_cookie`. `POST /auth/refresh`, `POST /auth/logout`, `GET /me`. `limit()` in `rate_limit.rs`, which the magic-link route now uses too (Entry 7's difference, closed). `db/sessions.rs`, `db/users.rs`'s `email`, `db/subscriptions.rs`'s `summary`. `issue()` returns the plan beside the token, so `/me` has no second reckoning of a plan (D-266).

**Tests first.** 17 of the 18 new `auth_flow.rs` cases failed before the code; the 18th, wrong method, holds by the router's fallback.

**The tests were tried against the bugs they guard, then restored.**

| Bug put back | Caught by |
|---|---|
| A retry moves the previous hash, the plan's first design | `row_2`, `three_concurrent`, `a_token_rotated_away` |
| A reuse does not revoke | `row_3` |
| A refused refresh clears the cookie | `row_4` (both), `a_token_rotated_away` |

The four race and grace cases then ran 12 times: no failure.

**What holds after this, and what does not.** The lock of D-297 arrives with P145; until then only these tests stand behind the concurrent case. A session ends 60 days after its sign-in however active it is, as section 7.3 assumes, so a daily user signs in again every 60 days. It is one line to make it slide, and a founder's call if that proves annoying. The cookie through Vercel's rewrite and a real `Origin` are first read at G 14.6.

**Counts.** Rust 713 / 0 / 4, up from 691; Vitest 336; `pnpm check` exit 0; frozen check no output; no `native-tls`, `openssl` or `aws-lc`. Not pushed: the next push is P142.

## Entry 9 - 2026-11-02 - P141: the token and receipts

**Founder's decision.** A session ends 60 days after its sign-in, however active the person is: kept as section 7.3 assumes (Entry 8's question).

**Changed.** `GET /entitlement`, `POST /usage/receipts`, `usage/mod.rs` with `FairUseLog` (D-269), which `AppState` holds. `issue.rs`: `plan_now`, so a receipt's `plan_at_export` and a token's plan come from one place; `utc_month` is public for the fair-use count. `db/usage_receipts.rs`: `record`, `creator_used_since`.

**Tests.** `entitlement_rules.rs` 12: 3, 2, 1, 0 and floored; the seven fields; only Free exports count, and only one's own; the first instant of a month and of a year, by a clock passed in; a UTC month read from another offset; active, past due and canceled each Creator to the second their period ends, and Free the next; a refund; both route refusals. `usage_receipts.rs` 8: the row under the plan of now; Creator spends no Free count; a repeat and another user's id change nothing; **over the limit accepted, with a token**; no session and a gone user; a bad body; fair use logged once, at 101 and not 100, with the user's tag.

**Differs from the plan.** None. D-268's server half is that a receipt needs a session: without one it is 401, and the client's outbox waits (P145).

**Counts.** Rust 734 / 0 / 4, up from 713; Vitest 336, as nothing under `web/` changed; `pnpm check` exit 0. Not pushed: the next push is P142.

## Entry 10 - 2026-11-03 - P142: account, S-10, retention, the guard tests

**Changed.** `POST /account/delete`: the merchant first, 502 and nothing deleted if it refuses, then one transaction; 204 and a cleared cookie, also for an account already gone. `GET /account/export`: the user, session times, the subscription's summary, receipts oldest first; no hash and no merchant id. `USER_TABLES` in `db/mod.rs` (S-10). `purge_once` also takes links over a day old, webhook events over 90 days and sessions revoked or expired. `db/webhook_events.rs`, so far its purge only.

**Tests.** `account_delete.rs` 9, `account_export.rs` 6, `rate_limit.rs` 3, `no_media_routes.rs` 3, `log_redaction.rs` 1, and one retention case in `analytics_allowlist.rs`.

- `no_media_routes.rs` reads its routes from `router.rs`, so a new route is walked with nobody remembering. A new POST route fails until it is named as reading a body or not. P143 and P144 meet this.
- `log_redaction.rs` runs at `DEBUG`, louder than production. It carries 18 markers through sign-in, refresh, `/me`, a receipt, the export, analytics, the waitlist, a failed mail, a bad body, an unmatched path and the delete. It also asserts that the request lines are there, with the route's template and the user's tag, so an empty log cannot pass. The webhook joins in P143.
- `rate_limit.rs` covers 13 of the 16 groups through the real routes. The three billing groups join in P143 and P144.

**The tests were tried against the bugs they guard, then restored.**

| Bug put back | Caught by |
|---|---|
| `usage_receipts` left out of `USER_TABLES` | `user_tables_names_every_table_with_a_user_id_column` |
| A handler logs the address | `no_flow_writes_a_secret_or_a_person_to_the_log` |
| The export leaves out the receipts | `a_row_of_every_listed_table_appears_in_the_export`, and the shape case |
| A delete that skips the merchant | `a_live_subscription_is_cancelled_at_the_merchant`, and the refusal case |

**Differs from the plan.** `users.email` serves as the normalized address in the delete, since D-260 makes them the same.

**Noted for P144.** A cancel that succeeded at the merchant, followed by a crash before the delete commits, leaves a row still `active` until the webhook lands. A retry then cancels a subscription already cancelled, so `adapter.rs` must answer that as a success. If it does not, the person cannot delete their account.

**Tier 3.** `pnpm check` exit 0; `pnpm fixtures` up to date; `pnpm test`: Rust 758 / 0 / 4, up from 734, Vitest 336; `pnpm e2e` 16; frozen check no output; no `native-tls`, `openssl` or `aws-lc`. **Push 1:** P137's CI passed earlier; this one carries P138 to P142, and P143 reads it first.

## Entry 11 - 2026-11-03 - P143: billing core on a fake provider

**Before it.** Push 1's CI (run 41502704869): media failed on known issue 3, its first attempt and its retry; a re-run of the failed job passed, with the same case flaky first. No web or CI file had changed since the run before. See the known issue.

**Changed.** `billing/webhook.rs`: signature, then one transaction with the dedupe insert and the change. `next()`, pure, is TS §22.5's table with D-276's and D-301's rows. `billing/offers.rs`: offer to product and back. `db/subscriptions.rs`: `for_update`, `upsert`, `user_of_customer`. `db/webhook_events.rs`: `record`. `db/users.rs`: `lock`, so a delete cannot take a user from under a change. `POST /billing/webhook`, 64 kB, by address. `FakeBilling` reads its webhook from a plain JSON body. `no_media_routes.rs`, `rate_limit.rs` and `log_redaction.rs` meet the route.

**Tests first.** `billing_events.rs` 10: **all 32 cells**, 8 kinds by 4 starting states, 17 applied and 15 ignored, against rows written by hand apart from the code; an ignored cell changes nothing. Then older events, the same second, another subscription (D-299), a refund naming no subscription, a customer-only owner (D-275), an unknown customer (D-284), missing fields. `webhook_idempotency.rs` 11: bad signature; applied, and the next token says Creator; replay; two deliveries at once; of no interest; unreadable; **a `Canceled` for a deleted user is 200 with the event kept**; **a forced failure in the change leaves no event row, and the retry applies it**; 64 kB read and one over refused.

**The tests were tried against the bugs they guard, then restored.**

| Bug put back | Caught by |
|---|---|
| Older events apply | `an_event_older_than_the_last_one_applied_is_ignored` |
| Another subscription's event applies (D-299) | `an_event_for_another_subscription_is_ignored_except_activated` |
| A recovery from past due is ignored (D-276) | `every_cell_of_the_table` |
| The event row commits before the change | `a_failed_apply_leaves_no_event_row_and_the_retry_applies_it` |

**Decided where the plan leaves it open.** `Canceled` and `PlanChanged` with no date keep the date there is: an event with no date must not end paid time. A signed body that cannot be read is 400, so the merchant retries while it is fixed; unknown types are 200 in `adapter.rs`.

**Counts.** Rust 782 / 0 / 4, up from 758; Vitest 336; `pnpm check` exit 0. Not pushed: the next push is P148.

## Entry 12 - 2026-11-03 - The storage check's second try (outside a prompt, founder's decision)

**Why.** Known issue 3's new message showed a capable browser told "Your browser will not let Offcut keep files". The check has 2 s, and no answer counted as a no. A person on a busy laptop could be told the same, wrongly, and go looking for a setting that is not there.

**Changed.** `platform/capability.ts`: `storageAnswer`. A check that has not answered is asked once more, and either try's answer counts. A no or a rejection is final at once. Only this check; the others keep one wait.

**Trade-off, accepted by the founder.** With a slow disk the run can take up to 4 s, past PS §9.3's 3 s. A normal run is unchanged. P150 copies this to TS §13.2.

**Tests first.** 8 cases in `capability.test.ts`; 4 failed before the code. Two existing cases used `storageOk` as their example of a check that hangs, and now use `aacEncode`, or leave storage out, with the same assertions: this is not a weakened test, as the storage check's own rule has its own cases now. One case caught a real bug in the first version, which read a rejection as no answer yet and asked again.

**Counts.** Rust 782 / 0 / 4; Vitest 344, up from 336; `pnpm e2e` 16; `pnpm check` exit 0.

## Entry 13 - 2026-11-03 - P144: the provider's adapter, from real payloads

**Founder's steps.** Three test-mode products, tax-inclusive (the founder's decision: the price on the page is what a person pays), an API key, and a throwaway logging endpoint for webhooks. Payments and a refund by hand. **Still the founder's:** delete the logger service on Render, and remove its webhook endpoint from Dodo's test mode (open item 16).

**What real deliveries answered, 64 of them (V6 §10.2's questions).**

| Question | Reading |
|---|---|
| Does `metadata.user_id` reach subscription events? | **Yes**, and payment events. D-280's stop is not met |
| Is `webhook-id` the same on a retry? | **Yes**: the same id with a new timestamp. No stop |
| Do real signatures verify? | **Yes**, 64 of 64 through the Rust adapter, with the real secret |
| A first payment | `subscription.active`, `renewed` and `updated` in one second, in either order |
| A renewal | `subscription.renewed`, with the new `next_billing_date` |
| A declined renewal | `payment.failed`, then `subscription.on_hold`. **`next_billing_date` has already moved forward**, so the paid period is read only from kinds that say a period was paid |
| Recovery | `renewed` and `active` together. D-276 is real, and either alone recovers |
| A scheduled cancel, and taking it back | `subscription.updated`, with its flag |
| A cancel | `subscription.cancelled` and `updated`, `next_billing_date` kept as the paid time |
| A refund | `refund.succeeded`: `is_partial`, the customer, **no metadata, no subscription id**. D-275 is real |
| A second cancel | 200, so a retried delete cannot stick (Entry 10's note) |
| A partial refund, `plan_changed`, `past_due` | Not produced. Mapped from the documents and fixtures edited to match. **G 14.6 reads them if they occur** |

**Two things only the real payloads showed, and the code changed for them.**

1. **A refund does not stop the subscription at the merchant.** With the plan as written, the row said `canceled` while Dodo went on charging monthly, the renewals ignored from `canceled`: a person paying and on Free. The webhook now cancels at the merchant, inside the transaction, so a failure leaves no event row and the retry does it. The Refund policy on the live site says a refund ends the plan, which is now true.
2. **`subscription.updated` fires on nearly every change.** Mapped to `Resumed`, 28 of 64 deliveries, each moved `last_event_at` and could have hidden a retried older event. `Resumed` now applies only to a row with a cancel scheduled. Entry 11's line saying otherwise is removed.

**Changed.** `billing/adapter.rs`; `POST /billing/checkout`, with D-300's refusal; `GET /billing/portal`; `db/subscriptions.rs`'s `customer_id`; `main.rs` builds the real provider, and a secret that is not a `whsec_` value stops the boot, so G 14.4 says so. `reqwest`, `hmac` join the server. `UnconfiguredBilling` goes: nothing uses it now.

**Differs from the plan.** `webpki-roots` is not added: the image has `ca-certificates`. Fixtures replace the real address and phone though the founder did not mind, because the repository is public and a fixture does not need them; the script checked 20 real values absent from all 11 files. `past_due` from `subscription.on_hold` is the same kind as `subscription.past_due`.

**Tests.** `dodo_adapter.rs` 18, including Standard Webhooks' published vector and one-byte, wrong-secret, old-timestamp and missing-header refusals. `billing_routes.rs` 8. `webhook_idempotency.rs` +2, on the refund's cancel. `billing_events.rs` +1. **Against the real thing, from a temporary program since deleted:** every real delivery parsed, with no error; a real checkout and portal link; a cancel of a cancelled subscription; a bad id and an unknown subscription each refused.

**The tests were tried against the bugs they guard, then restored.**

| Bug put back | Caught by |
|---|---|
| A refund does not cancel at the merchant | `a_refund_cancels_the_subscription_at_the_merchant`, and the retry case |
| The signature is not compared | The one-byte, wrong-secret and vector cases |
| A declined renewal moves the paid period | `subscription_on_hold_is_past_due_and_does_not_move_the_paid_period` |

**Open.** A refund names only the customer, so a refund of an old payment also ends the current plan. The founder issues refunds, so this is known and left. No live-mode call has been made.

**Counts.** Rust 812 / 0 / 4, up from 782; Vitest 344, as nothing under `web/` changed; `pnpm check` exit 0; no `native-tls`, `openssl` or `aws-lc`. Not pushed: the next push is P148.

## Entry 14 - 2026-11-03 - P145: the client's foundations

**Changed.** `http.ts`; `api-client.ts` (the 12 functions, `authed`, the single-flight refresh under the lock); `state/{auth-store,entitlement-store}.ts`, `state/machines/auth-machine.ts`; `entitlement/entitlement.ts`; `persistence/receipt-outbox.ts`, `entitlement-repo.clear`, `schema.ts`'s outbox value; `platform/broadcast.ts`; `usecases/restore-session.ts`, `start-app.ts`'s marker, `main.tsx`; `tests-e2e/helpers/fake-api.ts`, every route, `/auth/refresh` 401 by default. `config/pricing.ts` is unchanged: it came with the pricing pages (Entry 3). No interface yet, and `start-export.ts` is not touched: nothing writes a receipt or reads a blocker until P147.

**REOPENED CONTRACT `http.ts` (D-286, D-287).** `HttpRequest` gains `bearer`, `csrf`, `budgetMs`. A 5xx whose body is `email_unavailable` or `billing_unavailable` is one attempt and its own failure. Every other 502, 503 and 504 still reads as a waking API.

**Differs from the plan.**

| What | Why |
|---|---|
| D-306: `connectAccount`, and one lint edge | `net` and `persistence` import no store. It runs first, as the callback page can verify before `start-app.ts` reaches its marker |
| D-307: a 429 keeps a receipt | §11.5's rule would have dropped a row that can still succeed, handing back a Free export. Any 4xx with no readable body stays too |
| D-308: `main.tsx` tells `startApp` whether to restore | `ROUTES` lives in `routes.tsx`, which imports every page |
| `authed` with a token already replaced uses it, without refreshing | A caller whose 401 lands after another's refresh ended would otherwise start a second one, which the acceptance forbids |
| A flush stops at the first row that cannot go | The others would meet the same answer |
| `api-client.test.ts`, `restore-session.test.ts`, `entitlement-store.test.ts` | New rows of TS §5: §4 did not name them, and these are where D-288, D-289, D-291 and D-292 are proven |

**One test changed: `landing.spec.ts`, not a protected file (TS §41.1).** "A dropped file" waited for `/healthz` as the last request the start makes. The refresh now follows it, so the case raced. It now waits for `/auth/refresh`, and a refresh after that wait still fails the case, so it is no weaker. Three cases added: one refresh, after the wake, with no error; a page that still works when the refresh never answers; no refresh on the callback tab.

**A protected proof that could have raced, measured.** `pipeline-preview`'s "quiet processing" fails on any request after the drop but files and analytics, and the refresh leaves at the same point the drop zone appears. Six runs, three at once: the refresh leaves 23 to 65 ms after the zone shows, and the drop ends 586 to 656 ms after. Both slow together on a slower machine, so D-289's marker stays and the spec is unchanged, confirmed by its hash. If a run ever names `/auth/refresh` in that case, this is why.

**Acceptance.** `auth-machine.test.ts` walks `unknown`, verify, `signed_in`. A 502 `billing_unavailable` makes one attempt and gives `E_BILLING_UNAVAILABLE`. Two callers meeting 401 cause one refresh. The refresh takes the lock, waits for a lock held by another tab, and stops at 25 s counted from its send, with attempts at 0, 11 and 23 s. Keyed build, `pipeline-preview`: "quiet processing" and "preview before sign-in" pass; "preview before sign-in" passes again with a temporary change making `/auth/refresh` never answer, in the same 1.5 minutes, so nothing waits on it. That change is gone, by hash.

**The tests were tried against the bugs they guard, then restored: 18 of 18 caught.** The budget ignored; a provider's failure retried; no CSRF header; no bearer; refresh not single-flight; no lock; the 70 s budget; refresh before the wake; a late 401 refreshing again; a 429 dropping a row; a lost session clearing the token (D-291); another account's rows sent (D-267); Creator rows counted as Free; a timer with no session (D-268); every account subtracted; no floor; the callback path throwing; an undecodable token kept (D-292).

**Not proven yet.** The outbox's database is an in-memory map in `receipt-outbox.test.ts`: real IndexedDB is read by `export-free.spec.ts` in P147. Two real tabs and the broadcast are read by `signin.spec.ts` in P146.

**Counts.** Vitest 455, up from 344; `pnpm e2e` 19, up from 16; Rust 812 / 0 / 4, as nothing under `server/` changed; `pnpm check` exit 0. Frozen check empty. Not pushed: the next push is P148.

## Entry 15 - 2026-11-03 - P146: sign-in on screen

**Changed.** `ui/components/SignInDialog.tsx`, holding `SignInForm` and `SignInDialog`; `ui/pages/AuthCallbackPage.tsx`; `ui/pages/AccountPage.tsx`, minimal: the form, and sign-out once signed in; `routes.tsx` mounts both; `usecases/{request-magic-link,complete-sign-in,sign-out}.ts`; copy for the four `E_AUTH_*`, off `COPY_PENDING`; `signin.spec.ts`, in `non-media`. `API_WAKING` is `messages.api.waking`, as it has been since V1. `signin_step` is sent at its two places. Nothing opens the dialog until P147.

**Differs from the plan.**

| What | Why |
|---|---|
| `SignInForm` uses the waitlist form's classes, and `[data-theme="dark"] .signIn` maps their colours to the editor's | One form on both themes. The pages' light colours in the dark dialog would fail contrast |
| A sign-out whose `/auth/logout` fails changes nothing and says so | The cookie cannot be removed from the page, so the next start would sign the person back in. D-291 does not say. Telling them is the honest way round on a shared computer |
| A callback whose connection failed keeps the token in memory and offers Try again | Only a dead link needs a new one. The token stays out of the address |
| A link with no token at all reads as `E_AUTH_LINK_INVALID`, with no request | Nothing to verify |
| "The callback tab does not ask for a session" moved from `landing.spec.ts` to `signin.spec.ts` | The callback now has its own page, and the landing file's helper reads the landing page. Stricter there: it also reads that the token is in no analytics batch |
| `sign-in.test.ts`: a new row of TS §5 | The three use-cases' rules, as §4 names none for them |

**Not read here.** Axe on the dialog itself: it opens only on a clip, so `export-free.spec.ts` reads it, in P147. `signin.spec.ts` reads axe on the same form on `/account`, on the sent state, on the error, on the callback's three states and signed in.

**The tests were tried against the bugs they guard, in the browser, then restored: 3 of 3 caught.** The callback restoring too; the token leaving the address late; a broadcast not heard.

**Counts.** Vitest 468, up from 455; `pnpm e2e` 33, up from 19 (landing 18, signin 15); Rust 812 / 0 / 4; copy pending 7, down from 11. Not pushed: the next push is P148.

## Entry 16 - 2026-11-03 - P147: the gate, the counter, the receipt

**Changed.** `blockers.ts`: the last three codes, `forCheckout`, `disablesExport`, `effectiveNow`. `export-store.ts`: `gate`, `gateFailure`, `upgradeOffer`; `unavailable` and `setUnavailable` gone. `start-export.ts`: the gate before the export, with D-294's reload, and the receipt in V5's one place; `planOf` gone. `ExportButton.tsx`: the counter, D-290's split, the last-export dialog. `UpgradePrompt.tsx`, a stub with both placements and no way to buy until P148. `use-shortcuts.ts`. Copy: both `E_ENTITLEMENT_*` and the three blockers, off `COPY_PENDING`, which now holds the two billing codes; `messages.export.unavailable` gone. `export-free.spec.ts`, in `MEDIA_SUITES`.

**DC-12, carefully. The whole of `git diff -- web/tests-e2e/export-creator.spec.ts`:**

```diff
-  test("no token: the button says exporting needs an account, and nothing is exported", async () => {
+  test("no token: the sign-in dialog opens with the limits, and nothing is exported", async () => {
-    await expect(page.getByTestId("export-status")).toHaveText(messages.export.unavailable, { timeout: 30_000 });
+    await expect(page.getByTestId("sign-in-dialog").getByTestId("sign-in-limits")).toHaveText(/720p.*1080p/, { timeout: 30_000 });
+    await page.keyboard.press("Escape");
```

The title, line 127's assertion, and one line closing the dialog before line 134. No import changed. The other lines of the case are untouched and pass, and the next case, "a token signed with another key", passes after it. Lines 142 and 321 pass as they are (D-293): `E_ENTITLEMENT_INVALID`'s title and `messages.editor.failedStub` are one constant. The case at lines 274-282 passes with the prompt showing.

**D-246's one Vitest case, `start-export.test.ts`:** `store().unavailable` became `store().gate === "sign_in"`; its `idle` and no-calls assertions stay.

**One helper in that file changed, not named by D-246, and no assertion with it.** `tokenNaming` made a token holding only `{ plan }`. D-292 counts a token it cannot read as none, so every case would have read "no token". It now writes all seven claims. The cases read the same.

**Differs from the plan.**

| What | Why |
|---|---|
| D-309: `forExport(room)` asks only the room; one lint edge, `blockers.ts` to `entitlement.ts` | An export in `gating` is not sent back to the sign-in dialog. TS §12.5 asks `effective()` from a layer that could not import it |
| D-310: `gateFailure` | TS C-7 asks for the error card, but nothing began, and the table's only way to `failed` would announce an `export_started` |
| D-311: the shortcuts stand aside for a dialog | Space on a dialog's button would play the video. **The plan did not foresee this** |
| A session with no token reads as `B_ENTITLEMENT_EXPIRED` | It can fetch one. TS's table names only `exp < now` |
| The last-export dialog's button says "Export it", not "Export" | Playwright sees a button behind a modal, and protected cases press "Export" by its exact name |
| The prompt's offer is once per export, by its id | A hit shares its export's id, so a dismissed one stays dismissed. PS §11's "after the first watermarked export" narrows this; P148 decides, with the final prompt |

**Found by the protected tests while building.** Waiting on the gate left a gap before `start`: two quick clicks both passed, and the second threw. `start-export.test.ts`'s "a second click" caught it. The re-check V5 had at that spot is back. `dialog` text in the DC-12 line reads the limits by a pattern and not exact words, so that a price change does not need a new row of TS §41.2; `export-free.spec.ts` reads the exact words.

**Acceptance, on keyed builds.**

| Suite | Result |
|---|---|
| `export-free.spec.ts` | 10 of 10. Three exports, each all 11 checks and each refused as a Creator's; signed out, enabled, the click opens the dialog; axe on both dialogs and the prompt; the link in a second tab closes the dialog; the button's name still exactly "Export" with the counter showing; a receipt on each miss, none on a hit; the fourth renders nothing, and Download again still works |
| `export-creator`, `timeline-preserved`, `cancel` | 34 of 34, in full and not by named case: all three seed tokens |
| `pnpm e2e` on CI's build, hosts check | 33 of 33; exit 0 |

**The tests were tried against the bugs they guard, then restored: 20 of 20 caught.** Unit, 19: the account never asked; an expired token usable; signed-out expired asking for a renewal; the outbox not subtracted at the limit; Creator blocked at zero; every blocker disabling the button; the room re-asking the account; checkout taking a cached token; no reload (D-294); the second-click check gone; no receipt on a miss; the receipt's plan from the page's claims (INV-9); no flush; a failed write failing the export; no last-export question; asked again after yes; a renewal failure not shown; the offer on Creator; a dismissed offer returning. Browser, 1: the shortcuts' guard removed. An earlier version of the keys case typed into a field, where shortcuts already stand aside, and so proved nothing of it: the case now presses Space with no field focused.

**Not run here.** `pipeline-preview`, `preview-sync`, `review-edit`, `rejections`, `model-download`: they export nothing, and the one full media run is P150's (G 0.5). `ExportButton` and `use-shortcuts.ts` are on their pages, so that run reads them.

**Found, not fixed.** `messages.ts` is at 653 of 700 lines, with P148's copy still to come. The Git Bash `python` is MSYS's and has no NumPy, so `verify_mp4.py` needs Python 3.13 first on `PATH` on D1.

**Counts.** Vitest 500, up from 468; `pnpm e2e` 33; Rust 812 / 0 / 4; media `export-free` 10 new; copy pending 2, down from 7. Frozen check empty. Not pushed: the next push is P148.

## Entry 17 - 2026-11-03 - P148: upgrade, checkout, the account page

**Changed.** `usecases/{start-checkout,confirm-checkout,open-billing-portal,delete-account,export-account-data}.ts`. `UpgradePrompt.tsx`, finished: the two offers, "Make another clip" after an export, "Not now", and its line for a failure. `AccountPage.tsx`, whole: the plan and its counter, the offers or "Manage subscription", the return from checkout with its wait, the account's data, deletion behind a question, sign-out. `TopBar.tsx`'s "Account" link, its path handed down from `routes.tsx` through `EditorPage` and `EditorLayout`. `upgrade_prompt` `shown` and `dismissed` in `start-export.ts`, `clicked` in `start-checkout.ts`; `checkout_step`'s three steps. The last copy: both billing errors, the account page and the top bar's link. `COPY_PENDING` is empty. `fake-api.ts` refuses a checkout for a live subscription and answers the portal 404 with none, as the server does. `checkout.spec.ts`, in `non-media`. A development hook, `fakeUpgrade`, for the captures.

**The legal and pricing words, for the founder to read (open item 17).** Each "when accounts open" that V6's merge makes true now says so; what is about payment stays as it was, as Creator goes on sale only with the founding release (D-303):

| Where | Was | Now |
|---|---|---|
| Pricing section | "Not on sale yet. These plans start when accounts open: leave your email below to hear when they do." | "The Free plan comes with a free account. Creator is not on sale yet: leave your email below to hear when it is." |
| Terms, Plans and payment | "They start when accounts open, and until then nothing can be bought." | "The Free plan starts when you create an account. Creator is not on sale yet, and until it is, nothing can be bought." |
| Privacy, heading | "What we will collect when accounts open" | "What we collect when you have an account" |
| Privacy, that section | "You will be able to export this data or delete your account" | "You can …", and two facts the server keeps that it did not name: when each sign-in began and was last used, and a sign-in link for a day at most |
| Privacy, Who handles it | "When accounts open, Brevo will send sign-in emails" | "Brevo sends the sign-in emails, so it receives your email address" |
| Refunds, first heading | "Before accounts open" | "Before Creator goes on sale" |
| All three | "Last updated 2 November 2026." | "3 November 2026." |

**Differs from the plan.**

| What | Why |
|---|---|
| D-312: "Account" opens in a tab of its own | Leaving `/app` would let go of the clip; `restoreClip` is V7's |
| D-313: the analytics queue is sent before leaving for checkout | The `started` step did not arrive when left to the send as the page unloads |
| D-314: once per watermarked export, until dismissed; "Make another clip" after an export only | Settles P147's open reading of PS §11 |
| D-315: offers on Free with no live subscription; "Manage subscription" with any subscription row; D-300's refusal goes to the portal in `startCheckout` | One way out of the refusal, from the prompt or the page |
| The wait for Creator reads again after a failed read, and stops when the session has ended | TS C-11 does not say. A 429 is likely for a page asking every 2 s; a lost session will not mend itself |
| The offers' buttons say "$15/month" and "$144/year" | At 1280 the panel was 5 px too narrow for "Creator, $15/month" beside "Creator, $144/year". The sentence above each pair names the plan |
| `account.test.ts`: a new row of TS §5 | §4 names no test of the five use-cases |

**Acceptance.**

| Box | Result |
|---|---|
| `COPY_PENDING` empty; its check and the analytics tests | `check-copy-codes`: pending 0, every list in full. `analytics_allowlist.rs` and the client's tests pass; no event or field was added |
| `checkout.spec.ts` as §15.4 | 12 of 12, three times over: to the provider's page; the return asks every 2 s until Creator, the address cleaned and the device's token Creator; past the minute `E_BILLING_PENDING` with Check again (the page's clock moved forward); the cancel; the portal; the refusal to the portal; the provider down; the data file; deletion |
| `UpgradePrompt` | Its placement type has two members; non-modal; outside `export-outcome`; no focus. `export-free.spec.ts` reads all three, its four buttons in order, and its events |
| `export-creator`, "summary and the question", unchanged in Tier 2 | The whole file, as its cases are serial: 18 of 18 with the prompt showing. The file has no change since P147 |
| Axe at 0; keyboard | Axe on every account state, the question, the prompt. Tab alone reaches the yearly offer and Enter buys; Tab and Enter open the question, the focus is on keeping, Escape keeps, Tab and Enter delete |
| The legal pages and the pricing section | The table above |
| Tier 3 | `pnpm build`, then `pnpm check && pnpm fixtures && pnpm test`, `pnpm e2e`: all exit 0. `pnpm e2e` 45 of 45 (landing 18, signin 15, checkout 12) |

**The tests were tried against the bugs they guard, then restored by hash: 16 of 16 caught.** No session check; no portal on D-300's refusal; no send before leaving; the click not told; no wait between reads; a failed read ending the wait; an ended session waiting on; the token not kept; a shorter minute; a retry told as a return; a failed deletion clearing the device; a deletion keeping the token; the data file's address kept; shown on every press at the limit; dismissed under the wrong placement; a dismissed offer shown again. Two were missed at first: the failed read was a 500, which `http.ts` retries as a waking API, so the test now reads a 429; and a guard in `offerUpgrade` that no flow could reach is gone.

**Captures, for the founder's one look.** `~/v6-review/`, 32 pictures at 1280 x 800 and 1920 x 1080: the sign-in dialog and the sent state, the callback, the counter, the last-export question, the prompt after an export and at the limit, the account page signed out, on Free, on Creator, with a payment not confirmed, and the delete question; and the empty, ready, exporting and done states with the new link. One capture failed once on its own race: the clock moved forward while the session's first refresh was still out. It now waits for the signed-in page.

**Found, not fixed.**
- An offer chosen in the editor's prompt leaves the page for the merchant's, as TS C-11 says, and with it the clip, until V7's `restoreClip`. After an export the file is already downloaded; at the limit the edit is lost.
- From the merge until the founding release, the offers lead to Dodo's test mode (D-285) while the pages say Creator is not on sale (open item 17).
- `messages.ts` is at 679 of 700 lines.

**Counts.** Vitest 522, up from 500; `pnpm e2e` 45, up from 33; Rust 816 / 0 / 4, every `test result` line of `pnpm test` summed: no Rust file has changed since P144's 812, so the 4 are a difference of counting, not new tests; media `export-free` 13, up from 10; copy pending 0, down from 2. Frozen check empty. **Push 2**, not waited on.

## Entry 18 - 2026-11-04 - P149: TE-9, the M1 list's local rows

**Push 2's CI.** Run 41602738386 is green: `ci` (Vitest 522, `pnpm e2e` 45, every Rust test) and `e2e-media` (26 passed, 1 skipped, nothing flaky). The deploy jobs were skipped, as on any branch. Nothing to fix.

**Changed.** `docs/v6/experiments.md`'s TE-9 and this entry. No product code, test or fixture: no reading asked for one.

**TE-9, as far as test mode allows.** In `experiments.md`. In short: a test purchase made on D1 turned the next token Creator. To get there, Dodo's real deliveries were forwarded to the local API byte for byte, with Dodo's own signatures. Also read: a real `subscription.plan_changed` applied as D-301 says, a real partial refund that ends nothing (D-277), and a cancel that keeps Creator to the period end. Not producible: `subscription.past_due`, as Dodo sends `on_hold`. Left for G 14.6: the deployed site's own endpoint, a delivery to a sleeping host, and whether the portal offers a plan change.

**The M1 walk (BP §8.3), on D1.** Set up as G 13 says: the API on 8080 with `APP_ORIGIN=http://localhost:5173`, the test seed's key, and `.env.deploy`'s five mail values; the web app through `pnpm --filter web dev` with `ci.yml`'s public key, checked against the seed before start. The founder walked it. The local database records what the walk did:

| Row | Ticked by | Evidence |
|---|---|---|
| Capability detection and the unsupported page | Walk | One browser refused with `UNSUPPORTED_AAC_DECODE`; Chrome or Edge passed |
| Input probe and actionable rejections | Founder, on V1-V5's proof | Not exercised: no `clip_rejected` |
| One-time model download | Founder, on V1-V5's proof | Not exercised: this origin had the model, so no `model_download` |
| Local transcription with word timestamps | Walk | WebGPU, 77 s for a 79 s clip |
| Pattern detector | Walk, in part | One number and one keyword. Lists and from-to on V1-V5's proof |
| Voice cleanup and loudness, duration unchanged | Walk | -14.1 LUFS; both exports 78.933 s |
| Captions in Clean, Bold, Tech | Founder, on V4's proof | Clean in the walk; no style was picked |
| NumberReveal, ListReveal, FromTo, KeywordPop | Walk, in part | NumberReveal and KeywordPop. The others on V1-V5's proof |
| 9:16 framing | Walk, in part | A landscape clip cropped; the offset not moved, no portrait clip |
| Preview with synced audio | Walk | `preview_played` |
| Review UI | Founder, on V4's proof | No `review_action`: no word edited, no event turned off |
| Export: Creator 1080 x 1920, Free 720 x 1280 with watermark | Walk | Both files pass `verify_mp4.py`, all 11 checks |
| "What we changed" summary | Walk | Shown after each export (founder) |
| Account: magic link, entitlement cache, usage receipt | Walk | A real mail signed in; a `free` receipt, then a `creator` receipt |
| Checkout, Creator plan | Walk, locally | Guide G 13 leaves this to G 14.6; it could be walked here because of the forwarding. G 14.6 still walks it on the deployed site |
| Settings page "What leaves your device" | Founder, on V4's proof | Not exercised: it sends no event |
| Allowlisted analytics, 19 events | Walk, in part | 11 of 19 arrived. The 8 not seen need a rejection, a download, an edit, a failure, a cancel, an answer, or clearing local data. The allowlist tests pass; the formal proof is V8's |

**Differs from the plan.**

| What | Why |
|---|---|
| The local API also took `.env.deploy`'s six test-mode billing values, not only the five mail values G 13 names | The boot stops on a secret that is not `whsec_` (P144), and `.env` holds placeholders |
| The checkout row walked locally, through the forwarded deliveries | The logger of G 8.2 records the signature, so a real delivery could be replayed unchanged. G 14.6 still walks it on the deployed site |
| Rows the walk did not reach, ticked by the founder on earlier versions' proof | The founder's decision, 2026-11-04. Each is named in the table above |

**Afterwards.** The test subscription was cancelled through the API; no test subscription is running. The two servers and the forwarding script are stopped. Its scripts lived in the session's scratchpad, printing no key, address, name, id or link.

**Open.** Open item 10 now reads Dodo's answer of 2026-11-04: identity and bank approved; the product on hold, as the live site reads as a waitlist. Open item 16: the logger can go. Open item 17 is unchanged and is needed before P150's merge.

**Found, not fixed.**
- The test purchase was charged in INR (1,476.89), not 15 USD: Dodo shows a local currency to a buyer in India, while the pricing section names dollars. Read again in live mode before the founding release.
- With `do_not_bill`, a plan change from monthly to annual keeps the monthly cycle's date, so the row reads annual with a period end a month away. That is correct for what was paid. A portal change, if the portal offers one, may bill differently: G 14.6.

**Counts.** Unchanged from Entry 17, as no code changed: Vitest 522, `pnpm e2e` 45, Rust 816 / 0 / 4, media `export-free` 13. Frozen check empty. Not pushed: the next push is P150's.

## Entry 19 - 2026-11-04 - P150: copy-back, the final gate (before the merge)

**Changed.** The copy-back of v6implementation §21, every row:

| Where | What |
|---|---|
| TS §1, §2, §3, §33 | Mail through Brevo's SMTP relay on 2525 (D-248, D-252); Dodo Payments named; `reqwest` and `lettre` rows; test-mode production until the founding release (D-285); the five SMTP variables in Render |
| TS §7 | V6's edges: `start-app.ts` to `restore-session.ts` (D-306), `blockers.ts` to `entitlement.ts` (D-309); `getrandom` direct in `offcut-api` (D-257) |
| TS §9 | C-1 (D-289, D-296, D-306, D-308), C-7 (D-290, D-294, D-309 to D-311, D-314), C-8 (D-254, D-259, D-287, D-302), C-11 (D-312 to D-315), C-19 (headers, the owner, the refund's cancel) |
| TS §12.1-§12.3, §12.5 | `effective()` counts this account's Free rows (D-267); claims read without verifying (D-292); the auth machine's new rows (D-295); the button split and the room-only gate (D-290, D-309, D-310) |
| TS §13.2; PS §9.3 | The storage check's second try, up to 4 s on a slow disk (Entry 12) |
| TS §13.3, §13.4; PS §11 | `LastExportDialog`, `SignInDialog`, `UpgradePrompt`, `AuthCallbackPage`, `AccountPage`; once per watermarked export (D-314) |
| TS §22.1, §22.2; PS §16 | The magic link's 503 (D-254); checkout's 403 (D-300); `users.email` normalized (D-260); rotation's grace and the lock (D-258, D-297); sessions end 60 days after sign-in |
| TS §22.4, §23.1, §23.3 | The outbox row's `plan` and `sub` (D-267); a receipt without a session waits (D-268); a 429 keeps its row (D-307) |
| TS §22.5 | The trait as built, `EventOwner`, `Resumed`, `PlanChanged`, the subscription id, the refusal, the mapping read from real deliveries, the refund's cancel at the merchant (D-274 to D-278, D-299 to D-301) |
| TS §22.8, §22.9 | Variables (D-251, D-273); `whsec_`; the retry read in TE-9 |
| TS §24.1 | The SMTP relay and the merchant's hosts |
| TS §37, §39.3 | TE-8 and TE-9 as read; items 3, 18, 20 and 22 |
| PS §17 | The address passes through Brevo |
| BP §8.1, §8A.0 | `smtp_mailer.rs`; `effective()`; "As built"; V6 at 14 prompts, the total about 147 |

TS §5 was kept right as files appeared. `server/src/auth/magic_link.rs`'s first comment said "the magic-link flow itself arrives in V6": it now says where the flow is.

**Step 14.1.** `git grep -nP "\bV6\b(?!\.\d)" -- web/src crates server`: no marker of work to do is left in `web/src` or `server`. Two comments in frozen crates still speak of V6 in the future (below).

**Tier 4 (D1, once).** `pnpm build`, `pnpm check`, `pnpm fixtures`, `pnpm test`, `pnpm e2e`, the verifier's self-test, a keyed `pnpm build:e2e`, then the full `pnpm e2e:media`, detached:

| Suite | Count | D-244's floor |
|---|---|---|
| Rust | 812 / 0 / 4 | 657 / 0 / 4 |
| Vitest | 522 | 336 |
| `pnpm e2e` | 45 | 12 |
| Verifier self-test | 16 | 16 |
| Media | 106 passed, 1 skipped (`rej_h264_444`, as before), in 35.1 min; nothing flaky | 94 + 1 skip |

Rust reads 812, as P144 recorded: P148's 816 summed lines from outside `cargo test --workspace`. No bench: no render path changed. The full media run is V6's one (D-242).

**Found, not fixed.**
- `crates/offcut-api-types/src/errors.rs` says the seven codes are "defined now so V6 adds handlers", and `crates/offcut-entitlement/src/token.rs` says `encode` is used "by tests now, and by the signer of V6". Both are true of the past now. The crates change only as comments in P137, so they wait for V6.1, which opens its own branch.
- From Entry 18: the INR price shown to a buyer in India, and the portal's plan change, unread.

**Open, for the founder, in order (G 14).** Open item 17 before the merge. G 14.4, Render's variables, with `BILLING_WEBHOOK_SECRET` a real `whsec_` value. G 14.5, ready and merge. G 14.6, the webhook for the deployed site, the live journey, the saved exports for `verify_mp4.py`, the production read. G 14.8, the tag. The closing entry follows the merge.

## Entry 20 - 2026-11-04 - V6 closed: merged, deployed, tagged

**Merge.** The founder merged pull request 10 as `f948429`, with the same tree as `638eaf5`. Tagged `v6` on `f948429` and pushed by the agent, at the founder's request.

**The `main` run, 41827888094, in three attempts.**

| Attempt | What happened | Done |
|---|---|---|
| 1 | `ci` green. `e2e-media` failed one case on both tries, the flake of known issue 3 (above); the deploy jobs were skipped, so nothing went out | The founder agreed to a re-run of the failed job |
| 2 | `e2e-media` 26 of 26. `deploy-api` pushed the image and called the hook, but Render kept the old instance: the new one stopped at boot with `config error: MAIL_FROM`. Render's value was not a bare address, which `lettre::Address` requires. `deploy-web` waited 300 s for the new version and stopped, so Vercel was not touched | The founder set `MAIL_FROM` to `.env.deploy`'s bare address. `healthz` read `f948429` at 13:14 UTC |
| 3 | `deploy-web` re-run: green | V6 live |

So the order held: the old API and the old site stayed together while the new API could not start. G 14.4 now says why: the check is the address alone, with no display name, quotes or spaces.

**Step 14.7.** `healthz` through the site reads `f948429`. `/account`, `/auth/callback`, `/legal/privacy` answer 200; `/api/v1/me` without a session 401. The live bundle holds V6's words. Headers on `/`: CSP as TS §24.3, COOP `same-origin`, COEP `require-corp`, `nosniff`, `no-referrer`, Permissions-Policy, HSTS.

**G 14.6, the live journey (founder and agent, test mode).**

| Step | Who | Read |
|---|---|---|
| Webhook endpoint for `offcut-api` | Founder | Registered and enabled in test mode (read through Dodo's API); its secret in Render |
| Sign-in with a real mail | Founder | Signed in on the deployed site |
| Free export | Founder | `offcut-20261104-1859.mp4`: 720 x 1280, watermark correlation 0.78, -14.1 LUFS; `verify_mp4.py` all 11 pass |
| Test purchase, $15/month | Founder | A new subscription at Dodo with `metadata.user_id`; the live account page read Creator, so the deployed webhook verified Dodo's signature and the row changed |
| Creator export | Founder | `offcut-20261104-1916.mp4`: 1080 x 1920, correlation -0.02, -14.2 LUFS; all 11 pass, with the expected length 45,200 ms of the video stream (the audio's 45,205 ms gives one frame more, so it is not the length to pass) |
| Cancel | Founder, in Dodo | The page read "It ends on 4 December 2026, and then you are on the Free plan": Creator kept to the period end (TS §22.5) |
| Full refund | Agent, through Dodo's API | `succeeded`, not partial |
| Account data | Founder | `offcut-account-data.json` downloaded |

**Not reported before the tag, so named here:** the account page after the refund (expected Free), the founder's read of the production `subscriptions` row (expected `canceled`, period end at the refund), and the deletion of the test account. The refund path is proven in test mode on D1 (Entry 18) and in `webhook_idempotency.rs` and `billing_events.rs`.

**Found, not fixed.**
- `web/vercel.json`'s rule for every path but `assets/` and `ort/` sets `Cache-Control: no-cache`, and so overrides the API's `no-store` on `/api/v1/*` through the site. It is from V1. A browser still revalidates, but responses that carry tokens should be `no-store`. For V6.1.
- Known issue 3, above, for V6.1.
- From Entries 18 and 19: the INR price shown to a buyer in India; the portal's plan change; two stale comments in frozen crates.

**Open after V6.** Open item 10: Dodo's product review, on hold as the live site read as a waitlist; with V6 live, the site now has free accounts and exports. Items 16 and 17 above. Then V6.1 opens its own branch from `main` (BP §8A.0).

**Final counts.** Rust 812 / 0 / 4; Vitest 522; `pnpm e2e` 45; verifier self-test 16; media 106 passed, 1 skipped, on D1. Every box of v6implementation §20 is ticked, each with its evidence.

## Entry 21 - 2026-11-08 - Founder's decisions for spec v1.4: two paths, 45-minute sources, stock B-roll (outside a prompt)

A brainstorming session after the cloud release closed (`cloudchangelog.md` Entry 12). Nothing in the code changed. The specs are not yet revised: these decisions are the input to the v1.4 revision, which comes before V6.1's plan is written. Where a line below contradicts TS v1.3, PS v1.3 or BP v1.3, this entry wins until v1.4 copies it in.

**Founder's decisions.**

| # | Decision | Replaces |
|---|---|---|
| 1 | **Two separate entry points and pages:** "Make shorts from a long video" and "Edit my clip". The person chooses the path; a file's duration no longer chooses it. Both paths open the same editor | TS §43.1's model line ("a file longer than 90 seconds is a source") |
| 2 | **One flow for both paths:** the transcript and a base prompt describing everything the editor can do go to the LLM; the plan is validated; **our editor applies it automatically**. The person sees a finished short and can switch any item off or undo. There is no approve-each-step screen. On the long path the LLM first returns the parts to cut and stitch (the Director), then one edit plan per short, exactly as for a clip | As designed (TS §40, §45); the "apply, then review" behaviour is now explicit |
| 3 | **The build order stays as BP §8A.0 sets it** (V6.1 first). Quality is inspected and improved after all features work, against a Submagic benchmark | BP §8A.0 confirmed; the "core first" reorder offered in the session was declined |
| 4 | **B-roll from two sources:** the person's own clips (for example a diagram or a lecture clip on "black hole", which stock cannot give) and **Pixabay stock**. The person can place B-roll on a specific word by hand ("Add B-roll here"); the plan also places it. Own clips need a choose-the-part trim | TS §48's model line (stock rejected, 2026-11-02) and its "Placement by the user" row (chat only, from V6.9). V6.8 keeps the feature |
| 5 | **Long sources up to 45 minutes**, and **no copy of the whole file**: the dropped file is read in place for the session, its audio is extracted and transcribed, the Director picks the parts, and only those ranges (from the keyframe before each part) are copied into OPFS | TS §43.2's 20-minute and 16 GB limits; §43.4's whole-file copy |
| 6 | **A long video requires cloud transcription.** If Groq fails, the job pauses with "Continue"; it does not fall back to the device (about 50-60 minutes for 45 minutes of speech on D1, derived). Clips keep the device fallback (D-348) | TS §43.6's on-device windows, its time budget and the two-pass seam |
| 7 | **Limits by duration and resolution only;** no file-size cap on the long path | TS §43.2's 16 GB |
| 8 | **Submagic-style auto zoom and visual editing** (zooms on key words, emoji, highlights, cards, sound cues, transitions) so a short is visual and engaging. Quality bar: Submagic and the founder's caption references | Extends V6.2's `PunchIn` and V6.6 part C |
| 9 | **Tooscut is the main study source for the editing engine:** read how it solves each problem, then design and write Offcut's own version, customised to shorts. Same rule as Entry 0: no copying or line-by-line translation of code, shaders, structs or constants; each idea learned is named in the changelog (TS §54) | Entry 0's rule, confirmed with more weight |

**What the decisions imply (the agent's reading, for v1.4).**

- **V6.1 gets smaller:** no 16 GB copy, no quota eviction for sources, no device transcription of a source, no two-pass seam. Range copying moves to where the parts are known (V6.3, V6.4). A tab closed before the parts are copied resumes by dropping the same file again (`sourceHashPrefix`, TS §43.7).
- **45 minutes is about 30 cloud windows of 90 s.** Groq's free tier (7,200 audio-seconds per rolling hour, 2,000 requests per day, read in TE-C1) carries about 2-3 such videos an hour, shared with every clip: the Dev tier is needed before the alpha, not at launch (D-342).
- **The Director's request grows** to about 7,000 words of transcript: the 64 kB request bound (BP §8A.4) and the body limit of `POST /shorts` rise to about 160 kB.
- **Pixabay** (terms read 2026-10-29, to be re-read before building): a free key, 100 requests per 60 s, searches cached 24 h, "from Pixabay" shown wherever results appear, commercial use without credit, `cdn.pixabay.com` sends `Access-Control-Allow-Origin: *`. A server search route keeps the key off the client and holds the cache. Search terms are transcript words that leave the device: the "What leaves" table, P-rules and `privacy-network.spec.ts` must name them. The plan proposes a search term at a word; the person can swap the result.
- **Own-clip B-roll** adds a Terms line: the person is responsible for the rights to clips they add.
- **The founder's caption references** (`sh2clips/documents/`, outside the repo; read by the agent as frame sheets) show three families beyond today's word-by-word captions: (a) **typographic lockups**: words of mixed size and weight stacked into one block, one accent colour, a rotated side word, the camera pushing through the block as it grows; (b) **mixed-font pairs** placed beside the speaker's head ("THIS" bold sans with "Style" in an italic serif), which needs a serif italic in the font registry and the face position of V6.5; (c) **glass cards** with icons, numbers and a soft glow, with the background blurred behind them. V6.6 part C and parts A/E are where these are weighed.

**Benchmark (founder).** A few Submagic-made shorts downloaded from YouTube, kept outside git (the repository is public), as the bar to beat in the final quality pass.

**Open items added:** 18 to 22 in the table at the top. Open item 6 (a 10-minute cap if TE-18 fails) no longer applies: long sources are transcribed in the cloud (decision 6).

## Entry 22 - 2026-11-08 - Spec revision v1.4: the core documents rewritten for Entry 21 (outside a prompt)

The founder asked for every core document to carry Entry 21's decisions, carefully. `technicalspec.md`, `product.md` and `buildplan.md` are now v1.4. Each change is marked "v1.4" where it sits, and v1.3's wording is kept beside it where a reader needs the history. No code changed. Uncommitted on the working tree; V6.1's setup commits it with this entry.

**Where each decision landed.**

| Entry 21 decision | TS | PS | BP |
|---|---|---|---|
| 1 Two pages | §43.1 (`Entry`, `route_probe` rules 11-15, `/app/long`), DC-1 rewritten | Positioning, §3, J2, L0, §9.4 | §0, §8A.1 |
| 2 One flow; the editor applies the plan | §40 unchanged (it already worked so) | §12.8 "applies the plan automatically", L6 | §8A.0 goal |
| 3 Order kept; quality pass at the end | §47.2 "The bar" | §9.5 row, E-15 in §19 | Table row, §8A.0, new §8A.12 |
| 4 Own and Pixabay B-roll, placed by hand | §48 model line, §48.5, new §48.6, §49.1-§49.2, P-17, INV-32, TE-26, §24.1 host 4, §24.3 CSP, §22.1 route, §22.8 key | §9.2, §9.5, §12.7, §12.8, §12.12, §17, §20.1, §21 item 14 | §8A.8, §8A.9, appendices |
| 5 45 minutes, read in place, parts copied | §43 rewritten, new §44.8 (`remux_range`, `SourceMedia`), §45.2, DC-15, §46, §50.3, §52, §53.3 | §9.1, §9.4, §12.9, §20.2A | §8A.1, §8A.3, §8A.4, §8A.5 |
| 6 Long path cloud only, pause on failure | §43.6, §43.7, §43.8, §16, §22.1 window budget, P-1, P-5, INV-3, INV-28, TE-18 | Principle 4, §9.2, §12.6, §12.7, L1, L3, L4, §17, §18 | §1.1, §8A.1 |
| 7 Duration and resolution limits only | §43.2, DC-3 | §9.4 | §8A.1 |
| 8 Auto zoom, Submagic-class look | §40.2, §47 table, new §47.2 | §9.5, §12.8 | §8A.2, §8A.6 part C |
| 9 Tooscut as main study source | §53.4 | §18 licences row | §0 paragraph |

**The agent's design choices, for the founder to confirm or change.** Entry 21 gave the decisions; these are the ways the specs now carry them, chosen by the agent:

1. **Pages.** `/app` stays the clip page, exactly as today (so every protected suite sees the page it knows), with one link to the new `/app/long`. A file of 90 s or less dropped on the long page opens as a clip. The clip page's "too long" panel gains a "Make shorts from it" button, with its words unchanged (DC-1).
2. **Clip-page file size** follows `high_res` instead of `long_video`: 16 GB with 4K input on, 500 MB off (DC-3).
3. **The sound is still written to OPFS** as `pcm16.f32` (about 173 MB for 45 minutes), so transcription, the Director and preparing shorts resume after a reload without the file. Only the audio step, the coarse vision pass and the part copies need the file again.
4. **Part copies** are one small MP4 per part, remuxed without re-encoding, with a 1 s handle each side (`PART_COPY_HANDLE`, assumption), built in V6.3 and called in V6.4 (TS §44.8). Adding a part later through chat asks for the original file.
5. **Cloud windows:** 90 s with 5 s overlap (32 windows for 45 minutes), 2 in flight, 2 retries, then a pause for one of four reasons (unavailable, busy, signed out, offline).
6. **Server limits for windows** (the founder sets the values): a window header on `POST /transcribe`, `LONG_AUDIO_PER_USER_DAY = 3 h` of audio per user per day instead of the 20 clips, 200 an hour per IP, and the global budget read from `TRANSCRIBE_BUDGET_HOUR_S` and `TRANSCRIBE_BUDGET_DAY_S` so the Dev tier raises it without code.
7. **`POST /shorts` takes 160 kB** (DC-15): a 45-minute request is about 115 kB.
8. **The coarse vision pass runs before transcription,** while the file is surely in hand.
9. **Auto zoom** is `PunchIn`'s new `motion: Snap | Push`, scales 1.12 and 1.25, one per sentence at most, never over a jump-cut zoom (all assumptions, E-11).
10. **Stock search** is `POST /api/v1/broll/search`, signed-in only, 20 a minute per person and 90 a minute for the server (under Pixabay's 100), cached 24 h by the query's hash so the words are never stored; the browser downloads the clip from `cdn.pixabay.com` through a new `net/stock-fetch.ts`. The plan writes a search term; `resolve-stock.ts` turns it into a local asset before validation, so the renderer only sees local files.
11. **The stock switch is on by default while the AI plan is on.** This is the founder's call at V6.8.
12. **Placing B-roll by hand** goes through `plan_ops` (`PlaceAsset`, `RemoveAsset`), built in V6.8 instead of V6.9, so it is one undo step and passes the same validator. The part picker (a window dragged along a clip's frames) is written into principle 3 as the one direct control besides the crop offset.
13. **The caption references** become three named candidates for V6.6 part C (typographic lockup, mixed-font pair beside the head, glass cards with a blurred background), each a cost check by name, not a commitment.
14. **The quality pass** is a step of its own after V6.11 (BP §8A.12, PS E-15): tuning inside the existing contracts; a new kind is a stop-and-ask.
15. **Estimates:** V6.1 12 prompts (was 14), V6.3 16 (was 14), V6.8 19 (was 16); about 150 in all with V6.

**Older errors fixed while editing.**
- PS principle 4 still said "Video and audio never leave", which has been untrue for clips since the cloud release. It now says what leaves.
- Two references in TS pointed at a "§54" that does not exist; they now point at §53.4, where the Tooscut table is.

**Checked.** Every "20 minutes", "16 GB", "64 kB", "copy" and "stock" in the three files was read after the edits; the remaining ones are history marked v1.3, the clip path's own import, or unrelated (CI runner times). Two table rows that an edit had joined were split again.

**Open items.** 18 is done, pending the founder's read of the choices above. New: 23 (the agent's choices 1-15 above, founder to confirm). Open items 19-22 stand.

## Entry 23 - 2026-11-08 - The founder confirms v1.4; V6.1's implementation plan (outside a prompt)

**Founder's confirmation.** On 2026-11-08 the founder answered "yes i confirm" to the agent's fifteen design choices of Entry 22. Open item 23 is closed; open item 18 is done.

**V6.1's plan written:** `docs/v6.1/v6.1implementation.md` (decisions D-383 to D-432; declared changes DC-1 to DC-4 only; prompts P171 to P182 after a Setup), modelled on `cloudimplementation.md` and V6's plan, after reading the code at `afb82bf`. TS §5 has its row. The build guide, the prompts file and `docs/v6.1/experiments.md` come next. This changelog stays V6.1's (BP §8A.0 step 1; D-384).

**What reading the code changed against the specs** (each copied back in P182, plan §18):

- **IndexedDB is at version 1 today,** not the "version 3" TS §43.4 assumed. V6.1 adds a structure version 2 opened only by the long path, keeps the records' `schemaVersion` at 1, and adds a `VersionError` rule so a later rollback can still open the database (D-414, plan §12.4).
- **The demuxer opens only an OPFS sync handle** (a web-sys type), so reading a `File` in place needs a new additive entry point in `offcut-wasm-core` with a structural reader (D-399).
- **The clip path decodes a whole track into one buffer** (about 520 MB for 45 minutes at 48 kHz), so the long path resamples in a stream: a new `StreamResampler` beside `resample_mono`, proved equal to it sample for sample (D-401).
- **HEVC is recognised by its four letters only;** `hvcC` parsing, the codec string and HDR from `colr` are new (D-396, D-397).
- **Feature flags all default to on** (cloud release, D-365). A V6.1 flag that did would ship at the merge, so flags get defaults and the V6.x flags default to off, turned on by `OFFCUT_FEATURES_ON` (D-393), with a second e2e build for the flag suites (D-394).
- **`POST /transcribe`'s IP limit is a route layer,** which cannot see a header, so the window header's rate groups move the IP check into the handler (D-411).
- **A clip import wipes `clips/` and every clip store** until V7's eviction, so sources live apart, and V6.1 keeps one source (D-415). `quota.ts` (BP §8A.1) moves to V7.
- **D-382's silence guard judges a word against the clip's own level;** a long source's quiet windows need the source's level, measured during the audio step (D-404, D-407).

**Open for the founder:** F-1 (45 minutes of the looped reference clip to Groq for TE-18), F-2 (a phone HDR clip for TE-21, or HDR stays rejected), F-3 (`high_res` on in production after V6.1), F-4 (`long_video` off in production until V6.4's alpha), F-5 (the copy of plan §10.5).

## Entry 24 - 2026-11-08 - The founder's answers; V6.1's guide, prompts and overnight run (outside a prompt)

**The founder's answers,** 2026-11-08, word for word: "yes to all". Read as (plan §15):

| # | Answer |
|---|---|
| F-1 | Yes: the looped reference clip's audio may go to Groq in P171 and P181 (about 5,400 s in all) |
| F-2 | Yes, the founder has a phone HDR clip. It is used locally only if placed at `sh2clips/testclips_private/hdr/` before the run, never committed or sent. **V6.1 ships with `hdr_ok = false` whatever TE-21 reads**: an unattended night does not widen what is accepted (the agent's reading, recorded in the plan) |
| F-3 | Yes: `high_res` on in production after V6.1 if TE-17's 4K memory read passes. It is the founder's morning step (a Vercel variable, then a re-run of `deploy-web`), not the night's |
| F-4 | Yes: `long_video` stays off in production until V6.4's alpha |
| F-5 | Yes: the copy of plan §10.5 as drafted |

**The founder's instruction for the build:** one unattended overnight session; "when I wake up tomorrow the feature must be implemented and merged, strictly without breaking, and do everything carefully". The agent is authorised to merge and tag under `overnight-run.md` §3 and §7, and never to change a production setting.

**Written:** `docs/v6.1/v6.1buildguide.md` (phases 0-12, the frozen and additive checks, tiers, 22 "bites"), `docs/v6.1/coding-promptsv6.1.md` (the SAB, Setup and Prompts 171-182, each with a "think first" rule and an overnight path for every stop), `docs/v6.1/overnight-run.md` (the master prompt: the founder's pre-sleep checklist, authorisations, safe paths, merge gates with a 06:30 cut-off, live checks, rollback, morning steps, report). Modelled on the cloud release's guide and prompts and the design release's overnight run. TS §5 has their rows; `check-file-tree.mjs` passes.

**Found while writing them** (each now in the guide):

- **An unattended session cannot sign in to a local API:** the magic link goes by the real relay (STARTTLS only) to an inbox nobody reads at night. P181 drives the real product build signed in through the e2e fake API, and real Groq calls go through a scratch proxy that calls Groq as `groq.rs` does (G Phase 11).
- **`.env.deploy` must never be sourced whole:** it holds the real mail relay and billing settings beside the Groq key. Scripts read `TRANSCRIBE_API_KEY` alone.
- **`fixtures/.gen-local/` and `web/dist-flags/` are not git-ignored at `afb82bf`;** P171 and P173 add them.
- **pnpm runs scripts through `cmd.exe` on Windows,** so `build:e2e:flags` wraps its environment prefix in `sh -c`, as `dev` does.
- **CI builds the keyed `web/dist` in the `ci` job and hands it to `e2e-media`;** the flags build follows the same path (plan §12.1, as read).
- **Production's flags come from the Vercel project's variables** (`vercel pull` in `deploy-web`), so turning a flag on is the founder's dashboard step plus a re-run of `deploy-web`, never the Redeploy button.

## Entry 25 - 2026-11-08 - V6.1 Setup: the branch, the documents, the floor

Built in one unattended session under `docs/v6.1/overnight-run.md`, started at 04:46 IST.

**Branch.** `v6.1-build` from `origin/main` at `2568a6e` (checked). Cherry-picked `429d8aa` and `afb82bf` (the cloud release's closing entries) as `1f71eca` and `277b0d6`; they change `docs/cloud_transcription/cloudchangelog.md` only. This commit holds the v1.4 specs (`technicalspec.md`, `product.md`, `buildplan.md`), Entries 21-25 of this changelog, and `docs/v6.1/` (plan, guide, prompts, overnight run, and the new `experiments.md` with one heading per experiment, "Not read yet"). TS §5 gains `experiments.md`'s row; `check-file-tree.mjs`: ok, 551 files.

**The founder's answers** are Entry 24's ("yes to all", F-1 to F-5). **Before sleeping, the founder also answered the run's own questions** (2026-11-08, 04:50 IST), recorded in `overnight-run.md` §12 (A-1 to A-7), which wins over its §7.2:

- A-1: the run began too late for §7.2's "merge before 06:30". The merge may start **whenever every §7.2 gate is green, never after 22:00 IST**; the work continues after the founder wakes.
- A-2: no HDR clip. TE-21 is read on `rej_hdr_hlg.mov` only; `hdr_ok` stays `false`.
- A-3: the real Groq calls go through production's key as planned (about 5,400 s, at most 3,000 s an hour), stopping if Groq's remaining hourly or daily audio falls under 25%.
- A-4: if free disk falls under 15 GB, the whole `target/` may be deleted (66 GB free at the start).
- A-5: narrow local allow rules for the pushes, the pull request and the merge, in a git-excluded `.claude/settings.local.json`; pushes to `main`, force-pushes and deletes are denied. Removed at the close.
- A-6: phone notifications at key moments only. A-7: building goes on while the founder uses the laptop; a media case failing only under load is re-run once.

**The floor (V6.1's baseline, BP §8A.0 step 1),** read on D1:

| Suite | Read | D-386 floor |
|---|---|---|
| Rust (`cargo test --workspace`) | 863 / 0 / 4 | 863 / 0 / 4 |
| Vitest | 568 (24 files) | 568 |
| `pnpm e2e --workers=4` (after `pnpm build`, `check-hosts.mjs` ok) | 57 passed | 57 |
| Media | not run (D-385); floor 112 passed, 1 skipped (CT CL Entry 11) | |

**Checks.** `git diff --name-only origin/main` lists docs only. No product code changed.

**Open:** nothing new. **Found, not fixed:** none.

## Entry 26 - 2026-11-08 - P171: the probes

No product code. Every reading, with its numbers, is in `docs/v6.1/experiments.md`; the scripts stayed in the scratchpad.

- **`.gitignore`** gains `fixtures/.gen-local/` before anything was written there (G item 18); `git check-ignore` confirms it.
- **Local long files** (D1 only, never staged): `long_45min_4k_hevc.mov` (1.48 GB), `long_45min_1080p_h264.mp4` (5.61 GB, past 4 GiB on purpose), `hevc_main10_2s.mov`, from the reference clip's sound looped with 5 s of room tone, made in about 2 minutes by encoding a 10 s video segment and copying it in a loop.
- **TE-17, first read:** `FileReaderSync` in a worker reads 1 MiB blocks in 3-7 ms p50 (warm cache), reads `moov` (3 MB) in under 9 ms, and **reads blocks past 4 GiB correctly** (7 of 7 hashes equal to Node's); page memory stays near 1 MB. D-400 stands.
- **HEVC:** D1's Chrome decodes Main and Main 10 through hardware only (strings from real `hvcC`: `hvc1.1.6.L150.90`, `hvc1.2.4.L120.90`, `hvc1.1.6.L93.90`). P171's "no HEVC" stop does not fire.
- **Long AAC:** 45 minutes through one `AudioDecoder` in 5.3 s, 48 kHz on every output, 9.7 MB peak. HE-AAC could not be made on D1 (no encoder); it stays a unit-test case and TE-12's.
- **Audio track:** `demux.rs` reads the first audio track in file order already; D-402 needs no new demuxer code.
- **TE-18, first read (F-1), the decision of the night so far.** 32 windows of the looped reference sound to Groq: 2.8 s p50, 5.9 s p90 per window, about 80 s for all 32 two at a time. Merged as `mergeWindows` merges, **3 of 31 seams lost or doubled a word** (1 lost, 2 doubled), and 25 of 32 windows had words at their edges: TE-18's seam line fails and P171's stop condition fires. **ON §6's safe path: `CLOUD_OVERLAP_S = 10`** (step 80 s, 34 windows for 45 minutes, `MAX_SOURCE_WINDOWS = 35`), written as "As read" under D-405 and D-411. P181 re-reads it through the product.
- **Found: Groq's free tier limits requests per minute.** A 429 (`retry-after: 3`) came after 27 requests in about 66 s while 4,872 of the hour's 7,200 audio seconds were left. D-409's two in flight (confirmed by the founder, Entry 23) is kept; open item 24 asks the founder to choose the Dev tier or one in flight before `long_video` goes on.

**As read in the plan:** D-398 (HEVC answers), D-402 (the audio track), D-405 (10 s overlap), D-409 (latency and the per-minute limit), D-411 (`MAX_SOURCE_WINDOWS = 35`).

**Real Groq calls (F-1, `overnight-run.md` §12 A-3).** The looped reference clip's sound only, through production's `TRANSCRIBE_API_KEY` read alone by the script's process.

| When (IST) | Windows | Audio sent | Statuses |
|---|---|---|---|
| 05:06:36-05:07:46 | 0-28 (two in flight) | 28 × 90 s answered | 28 × 200, 1 × 429 (window 27) |
| 05:08:43-05:08:56 | 27, 29, 30, 31 | 3 × 90 s + 65 s | 4 × 200 |
| **Total** | 32 windows, 33 requests | **2,855 s** (under the hour's 3,000 s) | Groq's hour: 4,597 of 7,200 s left at the end |

**Counts:** unchanged from Entry 25 (no code): Rust 863 / 0 / 4, Vitest 568, `pnpm e2e` 57.

**Open:** item 24 (new). **Found, not fixed:** the per-minute limit above (a founder decision, not a code fix).

## Entry 27 - 2026-11-08 - P172: types, HEVC, colr and `route_probe`

**Built.**

- `offcut-types/src/source.rs` (new): `Entry`, `RouteFlags`, `VideoDetail`, `SourceInfo` (with `is_hdr`, `avg_fps`, `video_codec`, `audio_track` 0, `audio_tracks`), `Route`, `SourceReject` (`REJECT_HDR`), `RouteReject` (untagged: a V5 `RejectReason` or a `SourceReject`), `SourceErrorCode` (`E_SOURCE_READ`, `E_SOURCE_AUDIO`), the constants `MAX_SOURCE_DURATION` (45 min), `MAX_INPUT_LONG_SIDE` (3840), `MAX_FILE_SIZE_HIGH_RES` (16 GB, DC-3), `CLOUD_WINDOW_S` 90, `CLOUD_OVERLAP_S` **10** (P171), `MAX_SOURCE_WINDOWS` 35, and `window_count()`. `lib.rs` adds the module and, in its generator, the eight types after every V5 type, `SOURCE_LIMITS`, `SOURCE_REJECT_REASONS` and `SOURCE_ERROR_CODES`.
- `offcut-mp4`: `hevc.rs` (`parse_hvcc`, `codec_string` per Annex E), `colr.rs` (`parse_colr`, `is_hdr`), `route.rs` (`route_probe`, §6.2's 17 rules; rule 1 returns `validate_probe`'s answer as it is; a private `clip_info` builds the `ClipInfo` as `validate_probe` does), `demux.rs` gains `VideoEntryBoxes` and `Demuxer::video_entry_boxes()` (a second walk to the track `open` chose, for `hvcC` and `colr`), `probe.rs` gains `video_detail()`, `validate.rs` gains the one line `pub use crate::route::route_probe;`.
- `pnpm gen:types`: `web/src/gen/domain.ts` gains 83 lines, removes none.

**DECLARED CHANGE / REOPENED CONTRACT.** Additions only in `offcut-types` and `offcut-mp4` (D-387): G 0.4's additive check prints nothing for `validate.rs`, `media.rs`, `error.rs`, `limits.rs`, `demux.rs`, `probe.rs`, both `lib.rs` and `demux_fixtures.rs`. No existing function body changed; `validate_probe`, `probe`, `read_stsd` and `video_decoder_description` are as they were.

**What differs from the plan (As read under D-395 and D-397).** V5's tests pin `RejectReason` and `ErrorCode` (exhaustive matches and the TypeScript unions' exact counts), `limits.rs` (21 constants) and every `VideoTrackInfo` literal; adding a member, a constant or a field would have meant editing those cases, which ON §3 forbids. So the codes and the rules are the plan's, but `REJECT_HDR` and the two `E_SOURCE_*` codes live in their own enums, the constants in `source.rs`, and `is_hdr` with the HEVC string in a `VideoDetail` passed beside the `ProbeInfo`. `colr.rs` reads `nclc` as well as `nclx` (ffmpeg writes `nclc` in a `.mov`). `SourceId` is left to TypeScript (P176). The copy check learns the two new code arrays in P179, with their copy.

**Tests (all new; no existing case touched).** `source.rs` 6 (window counts for a 10 s overlap, the limits' order, the codes' serialization); `lib.rs` 1 (the generated long-path types and arrays); `hevc.rs` 4 (three real `hvcC` headers give `hvc1.1.6.L93.90`, `hvc1.1.6.L150.90`, `hvc1.2.4.L120.90`; Annex E's space, tier and inner zero bytes; malformed); `colr.rs` 5; `demux_fixtures.rs` 1 (`rej_hevc.mov`'s `hvcC` and codec string, H.264 clips have none); `route_probe.rs` 10: with both flags off `route_probe` equals `validate_probe` on all 24 fixtures the demuxer opens, with decode yes and no, from both pages; with `high_res` on every fixture V5 accepts is the same `ClipInfo` (and opens as that clip from the long page); `rej_4k.mp4` and `rej_hevc.mov` accepted with `high_res`; every rule alone from the long page; resolution, rotation and HEVC with `high_res`; the clip page keeps V5's duration and track rules; the earlier of two failing rules wins; the long page with its flag off is the clip page; a two-track source reads track 0; 45:00 is long, 45:00.001 is refused.

**Counts.** Rust 890 / 0 / 4 (863 + 27; `cargo test -p offcut-types -p offcut-mp4`, the workspace is P182's), Vitest 568, `pnpm e2e` 57 (no web code changed). `pnpm check`: fmt, clippy, deny, eslint, both `tsc`, file tree (556 files: rows for `colr.rs`, `route.rs`, `route_probe.rs`), gen clean, copy codes: ok. Frozen check empty.

**Carried to P173.** The fixtures' manifest entries must name the code V5 gives (`rej_hdr_hlg.mov` is HEVC, so `REJECT_HEVC` for `validate_probe`), since `probe_rejections.rs` and `demux_fixtures.rs` read the manifest with `deny_unknown_fields` and expect `validate_probe`'s reason; `REJECT_HDR` is asserted in `route_probe.rs`. The HLG fixture's `colr` case joins `demux_fixtures.rs` then.

**Open:** nothing new. **Found, not fixed:** none.

## Entry 28 - 2026-11-08 - P173: the stream resampler, the WASM entries, the flags, the fixtures

**Built.**

- **`StreamResampler`** (`offcut-dsp/src/resample.rs`, below `resample_mono`, additive): `push` and `finish`, the same `rubato` `Fft` calls `process_all` makes, the start-up delay dropped from the head, the same zero pump and length rule. **It equals `resample_mono` bit for bit** (no fallback needed): `stream_resample.rs` (new, 4 cases) at 48 and 44.1 kHz in random pieces of 1 sample to 10 s, around every chunk edge, equal rates, and a rate change mid-stream. The long case runs 2 minutes of noise, not the plan's 7, which took 128 s in a debug build.
- **A demuxer for 45 minutes.** Found: `Demuxer::open` expands no track over 20,000 samples (V2 D-60), so it cannot read a long source's audio (45 minutes of AAC is about 126,600 samples). Added, without touching `open`: `sample_table::resolve_up_to` and `Demuxer::open_source` (the same steps with `MAX_SOURCE_SAMPLES = 400,000`, about 16 MB a track at most), and `Demuxer::audio_sample_meta` (a sample's times without its bytes, for the region search). A unit test proves `open_source` reads what `open` reads; `demux_fixtures.rs` reads `long_12min.mp4` (33,750 audio, 21,600 video samples) to its last sample, where `open` cannot.
- **WASM** (`offcut-wasm-core/src/source_api.rs`, new): `JsByteReader` (any object with `size()` and `readAt()`), `open_demuxer_reader` with a `SourceDemuxerHandle` (probe, `video_detail`, `hevc_description`, the descriptions, `audio_sample_time_us`, `read_audio_sample`), `route_probe` (one pure export over a `ProbeInfo` and a `VideoDetail`), the `StreamResampler` class. A file that cannot be read is `E_SOURCE_READ`, a broken sample `E_SOURCE_AUDIO`. `media_api.rs` gains, additively, `video_detail` and `hevc_description` on `DemuxerHandle` (the clip page with `high_res`). `load-core.ts` gains `openDemuxerReader`, `routeProbe`, `newStreamResampler` and the two `CoreDemuxer` methods. `pnpm build:wasm` builds.
- **Flags (D-393, REOPENED CONTRACT `features.ts` and `vite.config.ts`).** `FeatureFlags` has `long_video` and `high_res`; `DEFAULTS = { cloud_transcribe: true, long_video: false, high_res: false }`; `featureFlags(on, off)` moved from `vite.config.ts` into `features.ts` (exported, so a test reaches it), reading `OFFCUT_FEATURES_ON` beside `OFFCUT_FEATURES_OFF`; an unknown name or a name in both stops the build. `features.test.ts` (new, 3 cases). `cloud_transcribe`'s behaviour is unchanged.
- **Two builds (D-394).** `package.json`: `build:e2e:flags` (through `sh -c`, G 3.3; run on D1) and `e2e:media:flags` (its project comes in P180). `web/dist-flags/` is git-ignored. **Read:** `pnpm build`'s bundle holds `cloud_transcribe: true`, `long_video: false`, `high_res: false`; `dist-flags/` holds both V6.x flags `true` (the define over the `false` defaults).
- **Fixtures (D-430).** `gen_fixtures.sh` step 5c makes `long_12min.mp4`, `rej_too_long_46min.mp4`, `rej_8k.mp4`, `rej_hdr_hlg.mov`; **they are listed in `fixtures/manifest-long.json`, not `manifest.json`**, because V5's `probe_rejections.rs` requires every `rej_*` entry of `manifest.json` to be one of its twelve cases. The script checks, probes and stamps both manifests (the stamp gains `long_manifest_sha256`). HLG needed `setparams` and `-movflags +write_colr`; the file carries `colr` `nclc` 9/18/9 (P172's `nclc` reading confirmed). **Time:** the four add about 30 s to `pnpm fixtures` on D1 (23.1 s, 6.1 s, 0.4 s, 0.6 s; the 46-minute room tone at 16 kHz cut it from 27 s); the whole run is 114 s on D1. Under G item 19's 60 s.
- `scripts/gen-long-fixture.sh` (new, D1 only): P171's 45-minute files, refusing to run unless `fixtures/.gen-local/` is git-ignored.

**New tests.** `stream_resample.rs` 4; `demux.rs` 1 (`open_source` equals `open`); `route_probe.rs` 3 (the four fixtures route as `manifest-long.json` says from all three entries; the HLG file is HDR Main 10; `long_12min.mp4` is a 12-minute source of 9 windows); `demux_fixtures.rs` 1 (`long_12min.mp4` to its end, the HLG `colr`); `source_api.rs` 1; `features.test.ts` 3. No existing case changed; `manifest.json` is unchanged.

**Checks.** `pnpm check` ok (560 files; TS §5 rows for `source_api.rs`, `stream_resample.rs`, `features.test.ts`, `manifest-long.json`, `gen-long-fixture.sh`). Frozen check empty; additive check: no line removed from `validate.rs`, `resample.rs`, `media_api.rs`, `demux.rs`, `sample_table.rs`, `load-core.ts`, `demux_fixtures.rs` or `manifest.json`.

**Counts.** Rust 900 / 0 / 4 (890 + 10; per crate), Vitest 571 (568 + 3), `pnpm e2e` 57 (not re-run: no page changed). Media: none run.

**As read in the plan:** D-399, D-401, D-430. **Open:** nothing new. **Found, not fixed:** none.

## Entry 29 - 2026-11-08 - P174: the media worker reads a file in place

**Built.**

- `workers/media/file-random-access.ts` (D-400): a `ByteReader` over the dropped `File` through `FileReaderSync`, 1 MiB aligned blocks, the last 8 kept; any failed read is `SourceReadError`. Test: 4 cases (within and across blocks, the cache and its eviction, `NotReadableError`, a file shorter than it said).
- `workers/media/audio-region.ts` (§7.2): `decodeAudioRegion` (from the sample at or before `from − 100 ms` found by a binary search over `audio_sample_time_us`, `decodeTrack`'s batching and queue, mono, audio before 0 and from `to` on dropped, chunks of at most 10 s, the decoded rate reported with each) and `writeWholePcm16` (the file cut to the resume point, the part already written re-read into the level histogram, a `StreamResampler` per rate, silence for any gap and the tail, a flush and a checkpoint every 10 s, `round(duration × 16)` samples), `LevelHistogram` (0.1 dB bins; its 95th percentile within 0.1 dB of `cloud-audio.ts`'s sort). Test: 7 cases with a fake demuxer, decoder and resampler (placement, audio before 0 dropped, **a resume from 30 s equals the run from 0 bit for bit**, a rate change rebuilds the resampler and keeps the length, the level, cancel, a decoder failure).
- `media.worker.ts` (additive; the handlers line is the one changed): `routeFile` (reads in place, asks `isConfigSupported` with the `avcC` or the `hvcC`, `routeProbe`), `importAndRoute` (the 16 GB rule with `high_res`, the V5 copy, `routeProbe` from the clip page), `extractSourcePcm16` (into `sources/<id>/pcm16.f32` through a sync handle). `protocol.ts` gains the three methods, `SourceId`, `Routed`, `SourceFailed` (additive). `opfs.ts` gains `sourcesRoot`, `sourceDir`, `sourcePcm16` (additive; §9.2's paths, wanted here first).

**DECLARED CHANGE / REOPENED CONTRACT:** `protocol.ts`' additive members (D-387); `media.worker.ts`' handlers line. `import.ts`, `audio-decode.ts`, `rpc.ts`, `rpc-worker.ts`, `pool.ts` and the render worker are untouched (frozen check empty).

**What differs from the plan (As read under D-403 and D-427).**

- **E_SOURCE_* as values.** `rpc.ts` (frozen) turns any code that is not a V5 `ErrorCode` into `E_INTERNAL`, so the source handlers return `{ failed: "E_SOURCE_READ" | "E_SOURCE_AUDIO", detail }`. Storage failures still throw their V5 codes.
- **The 16 kHz grid.** The scratch smoke found a resumed run 0.31 apart from the run from 0: a resampler started on a packet boundary is shifted by a fraction of a 16 kHz sample. A resampler now starts on an input sample on the 16 kHz grid (at most 2 samples skipped at 48 kHz, 440 at 44.1 kHz, inside the pre-roll).
- **HEVC on the clip page.** Found: the render worker (frozen) configures its decoder with the `avcC` only, so an HEVC clip could be accepted and then fail in preview and export. `importAndRoute` refuses HEVC with `REJECT_HEVC` even with `high_res` (ON §6's "H.264 up to 4K only"); `high_res` on `/app` means 4K H.264 and 16 GB. The long page reads HEVC sources' sound. Open item 25.
- `decodeAudioRegion` takes the opened demuxer, not a reader; the handler opens it. The checkpoint reaches the main thread as throttled progress (`stage: "import"`, milliseconds of flushed sound); a lagging checkpoint costs only re-decoding.

**The scratch smoke (G Phase 4, Tier 0)** on `long_12min.mp4` through the real media worker under the Vite dev server (a `zz-` page, deleted): `routeFile` 412 ms (in place); `extractSourcePcm16` 5.4 s for 12 minutes; `pcm16.f32` **11,520,000 samples, exactly `round(720,000 × 16)`**; `levelP95` −20.3 dBFS; **peak page memory 14 MB** (no buffer of the file or the track). **Correlation with ffmpeg's own decode:** the first second is near-digital silence (RMS 1.1e-5), where the figure means nothing (0.93); a speech second gives 0.986 against ffmpeg's resampler and 0.986 against soxr, at lag 0. The rest is the decoder (Chrome's against ffmpeg's) and the placement `decodeTrack` shares, which V5's sync proofs cover; the guide's 0.99 is not met on this measure, recorded. **Resume in the browser:** from 300 s, the same length; equal to 1e-6 for 3.3 s, then within 0.0027 (−51 dBFS) where the FFT resampler's blocks fall elsewhere.

**Counts.** Rust 900 / 0 / 4 (unchanged), Vitest 582 (571 + 11), `pnpm e2e` 57 (not re-run). Checks: `tsc` (both), eslint, file tree (564; rows for the four new files). Media: none run.

**Open:** item 25 (new). **Found, not fixed:** the 0.986 above, recorded rather than chased: the long path's sound is the clip path's sound by construction.

## Entry 30 - 2026-11-08 - P175: the server, windows, budget, events, no-store

**Built.**

- **The window header (D-411, REOPENED CONTRACT CT D-363).** `transcribe/route.rs`: `window_of()` parses `X-Offcut-Window: <index>/<total>` (`0 ≤ index < total ≤ MAX_SOURCE_WINDOWS = 35`, digits only); absent is a clip, as before. The handler now runs: the header (malformed is 400, logged `bad_window`); **the address's bucket** (`TranscribeWindowIp` or `TranscribeIp`, from `client_ip` as the layer had it); **the bearer**, extracted by hand after the address's bucket so an unauthenticated request still takes its tokens; the person's bucket (`TranscribeWindowUser` or `TranscribeUser`); then steps 3-8 unchanged. `router.rs` drops the route's `ip(…)` layer and keeps `body(MAX_AUDIO_BYTES)`. The log line gains `window: true/false`, never the index. `rate_limit.rs`: `TranscribeWindowUser` 120 a day, `TranscribeWindowIp` 200 an hour (members at the end).
- **The budget from configuration (D-412).** `config::transcribe_budget()` reads `TRANSCRIBE_BUDGET_HOUR_S` and `TRANSCRIBE_BUDGET_DAY_S` (optional; unset or empty keeps 7,000 and 27,000; anything else but a whole number above 0 stops the boot with its name); `main.rs` builds the `Budget` from them. `budget.rs` is unchanged. `render.yaml` lists both, `sync: false`, unset.
- **No-store reaches the browser (D-429).** `web/vercel.json`'s no-cache rule is `/((?!assets/|ort/|api/).*)`. `check-headers.mjs` gains a static assertion that no no-cache rule covers `/api/v1/*` (it fails on the old rule; read) and passes against `vite preview`.
- **D-428's three analytics events: not built.** `analytics.rs`' tests pin the list (20 samples zipped with the docs, the union's count); adding events means editing them, which ON §3 forbids. `long_video` is off in production until V6.4, so nothing would be sent before then. Open item 26; As read under D-428.

**What differs from the plan (As read under D-411, D-412, D-428).** `Config` gains no field: four test files build it as a literal. The log check is a new binary, `server/tests/transcribe_window_log.rs` (TS §5 row): in `transcribe_route.rs` it raced the other tests over tracing's process-wide callsite state (it passed alone, failed in parallel), as `log_redaction.rs`' own note warns.

**Tests.** Every existing case of the server's test files passes **with no change to its code** (`git diff $BASE -- server/tests/` adds cases and one file only). New: `transcribe_route.rs` 4 (windows answered as clips; malformed headers 400 before bearer and body; the 121st window of a person in a day is 429 while their clips pass; an address's clip and window buckets are apart, 60 and 200); `transcribe_window_log.rs` 1; `route.rs` 1 (the header's grammar); `config.rs` 1; `rate_limit.rs` 1.

**Counts.** Rust 908 / 0 / 4 (900 + 8), Vitest 582, `pnpm e2e` 57 (not re-run; `check-headers` against `vite preview` ok). No migration; no new dependency.

**Open:** item 26 (new). **Found, not fixed:** none.

## Entry 31 - 2026-11-08 - P176: storage and state

**Built.**

- **`schema.ts`** (additive): `DB_STRUCTURE_VERSION = 2`; `SOURCE_STORES` (`sources`, `sourceTranscripts`, `masterTranscripts`), apart from `STORES`; `SourceId`, `SourceStage`, `SourceRecord`, `SourceWindowRecord`, `MasterTranscriptRecord`, `OffcutSourcesDb`. `DB_VERSION`, the records' `schemaVersion`, stays 1.
- **`db.ts` (REOPENED CONTRACT, D-414).** Upgrade 2 creates the three stores; the upgrade loop runs only up to the version being opened (a fresh clip-path open at 1 never makes them); `open()` falls back to the database's own version on `VersionError`; `openSourcesDb()` opens version 2, only for `sources-repo.ts`. `openDb()` and its callers are unchanged.
- **`opfs.ts`** (additive): `readPcm16Window(id, k)`, `[80k, 80k + 90)` seconds.
- **`sources-repo.ts`**: put, get, update, newest, windows by `[sourceId, index]`, the master transcript, `removeSource` (rows, windows, transcript, `sources/<id>/`) and `removeAll` (D-415's sweep; clips untouched); the newer-`schemaVersion` rule; failures as `OpfsError`.
- **`source-machine.ts`** (§9.4, D-417): 11 states, 20 events, 33 legal pairs, `transcribed` V6.1's end. **`source-store.ts`**: the status through the machine, the page's state (gate, pause, progress, transcript, resumable, a different file). **`blockers.ts`** (D-416, additive): `forImport()` answers `B_PIPELINE_BUSY` while a source job works; new `forSource()` answers it while a clip is busy or an export runs. Its both-ways test is P178's (`import-source.test.ts`, §11.3).

**Tests.** `sources-repo.test.ts` 5 (a mocked database, as `receipt-outbox.test.ts` does: the project has no fake IndexedDB and gains no dependency); `source-machine.test.ts` 37 (every legal pair through `transition` and the store, every other pair refused, one or more per state, the pairs that must never happen). **The upgrade itself, read in Chrome** (a `zz-` page under the Vite dev server, deleted): the clip path writes version-1 records, the long path upgrades to 2, every version-1 record is byte for byte the same, the three stores exist, and the clip path reads its records afterwards through the `VersionError` fallback.

**Tier 2 on the keyed `dist/`.** `pipeline-preview.spec.ts`' first case ("feed: …") and its storage case ("OPFS: …"): passed, with `media-setup` (2.3 min). No media spec reloads and restores a clip, so G Phase 6's "restore cases" are these two, which write through the changed `db.ts`.

**What differs from the plan (As read under D-414).** `SOURCE_STORES` apart from `STORES`; `openSourcesDb()` in place of `openDb({ structure: 2 })`; the bounded upgrade loop; the `VersionError` rule is needed within this build, not only for a rollback.

**Counts.** Rust 908 / 0 / 4, Vitest 624 (582 + 42), `pnpm e2e` 57 (not re-run). Media: 2 cases on `dist/` (above).

**Open:** nothing new. **Found, not fixed:** none.

## Entry 32 - 2026-11-08 - P177: transcription in cloud windows

**Push 1** (P176's commit `2cd61f2`): CI run `42447624770`, read at P182.

**Built.**

- **`cloud-audio.ts` (DECLARED, D-407):** `dropSilentWords(words, pcm16, refLevel?)`; absent, the window's own 95th percentile as before, so `fromCloud`'s call and every existing case are unchanged.
- **`asr.worker.ts`** (handlers line and two import lines changed): `cloudWindowWords` (the guard against the source's level, words relative to the window, unmerged) and `buildMasterTranscript` (`mergeWindows`, `postProcess`, `normalizeTranscript`; fewer than `MIN_WORDS` is `NoSpeech`). Neither touches the model session. `protocol.ts` gains both and `WindowWord` (additive).
- **`net/http.ts`** (additive): `HttpRequest.window` sends `X-Offcut-Window: <index>/<total>`. **`api-client.ts` (DECLARED, D-413):** `transcribeAudio(ogg, signal, window?)`.
- **`usecases/transcribe-source.ts`** (§8.1): `windowCount` (10 s overlap: 9 windows for 12 minutes, 34 for 45), the missing windows in order, two in flight, each kept in `sourceTranscripts` before it counts; D-410's paths: 429 pauses `busy` at once; an `E_AUTH_*` (the session gone after `authed()`'s refresh) pauses `signed_out`; 503 `transcribe_unavailable` asks `/healthz`, off pauses `unavailable`, on is retried; a timeout, offline or other failure is retried after 1 s and 4 s, then pauses `offline` or `busy`; a pause aborts the other request in flight and keeps what answered before; then the master transcript is built and kept. No device fallback. An encoder this browser cannot use ends `{ failed: "encoder" }` (not in D-410; the caller fails the job with `E_SOURCE_AUDIO`).

**Tests.** `transcribe-source.test.ts` 10 (counts and offsets; order and at most two in flight; resume sends only what is missing; 429; timeout twice then kept with waits 1 s and 4 s; offline and failures to their pauses; 503 with `/healthz` off and on; a lost session; a pause stopping the other lane; `NoSpeech`; the encoder). New cases in existing files (no existing case changed): `api-client.test.ts` 1 (**a clip's request has today's headers exactly; a window's adds only `X-Offcut-Window`**), `cloud-audio.test.ts` 3 (a quiet window's invented words kept against its own level, dropped against the source's; a real word kept).

**Counts.** Rust 908 / 0 / 4, Vitest 638 (624 + 14), `pnpm e2e` 57 (not re-run). Media: none.

**Open:** nothing new. **Found, not fixed:** none.

## Entry 33 - 2026-11-08 - P178: the job, import, run, resume, hand-over

**Built.**

- `platform/wake-lock.ts` (D-418): `holdAwake(onLost)` takes the screen lock, takes it again when the tab is shown, reports once a lock lost while visible that cannot be taken again; `showProgressInTitle` ("42% - Offcut", then the page's title back).
- `usecases/import-source.ts` (§9.3): `dropSource` (blockers, the hash prefix, `routeFile` in place; a refusal, a failure, or a short file handed to `/app` through `handOff`/`takeHandOff`, memory only, read once), the gate in order (signed in; cloud, waiting up to 45 s; room on the disk, `round(D × 16) × 4 B + 2 GB`; then `ready`, the line on what is sent and Start), `recheckGate`, `startSource` (the previous source swept, D-415; the record made at `extracting_audio`; the job run).
- `usecases/run-source-pipeline.ts` (§9.5): extraction with the file (checkpoints every 10 s of flushed sound, D-403; the level and `windowsTotal` kept), then the windows; pause, failure and the end let go of the wake lock and the title; `cancelSource` removes the source; the file stays in hand for Continue while the page lives.
- `usecases/continue-source.ts` (D-419): `restoreSource` (at start, `long_video` on only: the newest source offered as "Continue your video", or its transcript shown), `resumeSource` (transcription goes on at once, extraction waits for the file), `dropSameFile` (size and hash prefix both match, or "This is a different file"), `continueSource` (after a pause or a failure, back to the stage it left; a pause during extraction with the file gone asks for it).
- `start-app.ts` (step 9, D-419): `restoreSource()` only when `FEATURES.long_video`, so production never opens the source stores.
- `import-clip.ts` (D-427, D-421): with `high_res` on, `importAndRoute`; otherwise today's `importAndProbe`, unmoved in the `else` (`git diff -w` shows only `probed`'s type widened); `REJECT_HDR` is shown but not sent as `clip_rejected` (open item 26); with `long_video` on, `REJECT_DURATION` hands the `File` to the long page ("Make shorts from it").
- `clip-store.ts`: `reject` is a `RouteReject` (V5's codes and `REJECT_HDR`). `copy/long.ts` (new): §10.5's strings as approved, `REJECT_HDR`, `E_SOURCE_READ`, `E_SOURCE_AUDIO`; `messages.ts` gains `long` and spreads `REJECT_HDR` into `rejections` (`satisfies Record<RouteReject, …>`); 673 of 700 lines.
- `eslint.config.js`: §4.1's edges (`run-source-pipeline → transcribe-source`; `import-source`, `continue-source → run-source-pipeline`; `import-clip → import-source`) and `start-app → continue-source`.
- `crates/offcut-text/tests/sentences_long.rs` (new): 45 minutes of Script A's words looped with room tone: every word in one sentence, in order; none over 40 words; none across a loop's pause; a stretch written without stops split at its 400 ms pauses; every sentence of this corpus within TS §43.6's 25 s.

**What differs from the plan.** The job's cancel is its own controller in `run-source-pipeline.ts` with `pool.cancel("media")`, not a `"source"` scope of `cancel-job.ts`. The gate ends in `ready` with Start (§10.2's last line), so nothing is written before Start. `sentences_long.rs` builds its corpus from Script A, since the fake windows that write the 12-minute master transcript are P180's. TS §43.6 names `MAX_SENTENCE_MS = 25 s`; `offcut-text` splits by 40 words and may not change (D-387): the test holds 25 s over this corpus, and the rule itself is for the release that may reopen `sentences.rs` (Found, not fixed).

**Tests.** `import-source.test.ts` 6 (each gate in order, Start with the sweep, the hand-over once, a refusal and a failure, the blockers both ways); `run-source-pipeline.test.ts` 5 (stages in order with the checkpoint, the wake lock and the title; a resume without the file; no file asks for it; a worker's failure; a pause; cancel). `sentences_long.rs` 2. Existing cases: none changed.

**Tier 2 on the keyed `dist/`** (rebuilt): `pipeline-preview.spec.ts` and `rejections.spec.ts` whole, with `media-setup`: **32 passed, 1 skipped** (the existing skip), 4.4 min. Their code unchanged.

**Counts.** Rust 910 / 0 / 4 (908 + 2), Vitest 649 (638 + 11), `pnpm e2e` 57 (not re-run).

**Open:** nothing new. **Found, not fixed:** TS §43.6's `MAX_SENTENCE_MS` is not a rule of the code (above). The clip page's `REJECT_RESOLUTION` and `REJECT_FILE_SIZE` copy names V5's limits; with `high_res` on it must name 3,840 px and 16 GB (TS §43.2, "messages.ts picks by page and flag"): P179.

## Entry 34 - 2026-11-08 - P179: the interface

**Built.**

- `routes.tsx` (D-422): `ROUTES.long = "/app/long"`, behind `CapabilityGate`, with `long_video` off an explicit `<Navigate to="/app" replace>`.
- `ui/pages/LongPage.tsx` (§10.1): by `source-store`, the drop zone (with "Continue your video" when a reload left a source), the gate, the work, a refusal (`REJECT_DURATION` in the long page's words), a failure (Continue where it helps), the transcript; a short file goes to `/app`; a file handed over by "Make shorts from it" is taken on arrival; a cancelled source brings the drop zone back; a sign-in completed during the gate lets the gate ask again.
- `ui/layout/LongLayout.tsx` (D-423): the editor's bar (mark and account link), one column, the dark theme and the polite live region; no clip store.
- `ui/components/SourceGate.tsx` (§10.2), `SourceProgress.tsx` (§10.3: two stages with their bars, time left after 10%, "Keep this tab open", Cancel; paused, the reason and Continue, Sign in first when signed out; awaiting the file, a drop zone and "This is a different file"), `SourceTranscript.tsx` (§10.4); `ui/styles/long.module.css` (the editor's tokens only).
- `DropZone.tsx` (D-424, additive): `kind: "clip" | "long"` (default `clip`) and `onFile`; the long zone has no sample clip and no transcription card; under the clip page's stage zone, with `long_video` on, the quiet link "Got a long video? Make shorts from it". `RejectionPanel.tsx` (DC-1): with `long_video` on, `REJECT_DURATION` gains "Make shorts from it", its words unchanged. `EditorPage.tsx`: a file handed over by the long page opens as a clip with the toast "This one is short, so it opens as a clip."
- Copy: `copy/long.ts` gains the gate's "Sign in" (§1.3 names the button); `messages.ts` (678 of 700 lines) picks `REJECT_FILE_SIZE` (16 GB) and `REJECT_RESOLUTION` (3840) by `high_res` (TS §43.2), today's words with it off; `check-copy-codes.mjs` reads `copy/long.ts` and checks `SOURCE_REJECT_REASONS` and `SOURCE_ERROR_CODES`: 1 of 1, 2 of 2.

**What differs from the plan.** `LongLayout` does not mount `TopBar`, whose controls all act on a clip; it draws the same bar from the same styles. No user Pause button: §10.5 has no word for it and D-410 no reason for it; Cancel and the automatic pauses are there. The summary's word and sentence counts are not shown (§10.5 has no words for them). **The captures, axe and the self-review (G 9.2-9.4) move to P180**, whose specs drive every state of the page on `dist-flags/`; taking them twice would cost an hour of the night for nothing.

**Two fixes from the review before the commit.** (1) A file held by `import-clip` after a `REJECT_DURATION` was taken by the long page on any arrival: a person who chose Start over and later followed the link would have had that old file started on. "Make shorts from it" now navigates with `{ handOver: true }`, and the long page takes the handed file only then; any other is let go. (2) Waiting for the file had no way out: it gains Cancel (the machine's `awaiting_file → cancel`), so every working state has one.

**Tier 2 on the flags-off `dist/`** (keyed, rebuilt; the bundle's `long_video` and `high_res` both `!1`): a quick check (a scratch spec, deleted) that `/app` has no long link, `/app/long` lands on `/app`, and `rej_too_long_91s.mp4`'s panel has no new button: passed. `pipeline-preview.spec.ts` and `rejections.spec.ts` whole, with `media-setup`: **32 passed, 1 skipped** (the existing skip), 4.5 min. `pnpm e2e` (with `landing.spec.ts`): **57 passed**. Their code unchanged.

**Counts.** Rust 910 / 0 / 4 (no Rust change), Vitest 649, `pnpm e2e` 57.

**Open:** nothing new. **Found, not fixed:** none.

## Entry 35 - 2026-11-08 - P180: end to end, both builds, CI

**Built.**

- `tests-e2e/helpers/fake-api.ts` (D-431, additive): `transcribe.windows?: (index, total) => unknown` answers a request that carries `X-Offcut-Window`; without it every request gets `response`, as before. No other option and no default changed (CT G item 3).
- `tests-e2e/helpers/long-windows.ts` (new): each window's answer of `long_12min.mp4` from `fixtures/cloud/speech_60s_portrait.json` shifted by `n × 79.517 s + 0.960 s` (D-431 as read); `openLong`, `openClipSignedIn` (Free or Creator, a large file through the zone's own file field), the source stores' readers, and `capture` (G 9.2, only with `V61_REVIEW_DIR` set; never in CI).
- `playwright.config.ts` (D-394): `webServer` is two entries, `dist/` on 4173 and `dist-flags/` on 4174 (the second only where that build exists); the project `media-flags` runs `FLAG_SUITES` on 4174, one worker, after `media-setup`.
- The four specs: `route-long.spec.ts` 9 cases (the `/app` link and DC-1's button carrying the file; the empty page; the gate checking, then ready; the gate off; `long_12min.mp4` read in place and transcribed: 9 windows, each once with `X-Offcut-Window` and an Ogg body under 1 MiB, all 1,143 words with none lost or doubled, the first sentence, no request carrying any of 20 pieces of 32 bytes of the video; a 60 s file handed to `/app` and processed; `REJECT_DURATION`, `REJECT_RESOLUTION`, `REJECT_HDR` in their words; axe on every state). `long-resume.spec.ts` 6 cases (a reload while transcribing sends no kept window again; a reload during the audio step asks for the file, refuses another, and goes on from the checkpoint; 503 with the switch off pauses `unavailable`; 429 pauses `busy`; offline pauses `offline`; a lost session pauses `signed_out` and Continue opens the sign-in dialog; Continue finishes each; the tab title). `high-res.spec.ts` 4 cases (`rej_4k.mp4` taken at import; HEVC refused on the clip page, D-427 as read; above 3840 refused in words that say 3840; a 4K speech clip, made in the test from the reference, processed and exported by Creator at 1080 × 1920 with all 11 checks). `flags-identity.spec.ts` 1 case (below).
- CI (§12.1 as read): the `ci` job builds `web/dist-flags` (`OFFCUT_FEATURES_ON=long_video,high_res`, the same test key) and uploads it; `e2e-media` downloads it and runs `pnpm e2e:media:flags --grep @no-gpu` after `pnpm e2e:media --grep @no-gpu`; its timeout 30 → 45 minutes.

**Found by the first browser run, and fixed (the long page had not run in a browser before P180).**

1. **Every window failed with `E_INTERNAL`** (P177): the asr worker takes one job at a time and refused the second lane's call as `Busy`. `transcribe-source.ts` queues its calls to the asr worker; the requests stay two in flight (D-409 as read).
2. **The gate asked again forever** (P179): its "a sign-in while waiting" effect ran on every return to `gated`. It now asks again only from `signed_out`.
3. **A switched-off server paused as `busy`** (P177): a `/healthz` without `cloud_transcribe` is a server that does not transcribe (the type's `serde(default)`); the check reads `=== true` (D-410 as read).
4. **Offline at the first window showed "Something went wrong in Offcut"** (P178): the asr worker's script is fetched at its first use. A window step that throws while offline now pauses `offline`; a `run-source-pipeline.test.ts` case added.
5. **The long page's bar sat at the bottom right** (P179): the editor's bar places itself in a grid area `top` that `LongLayout`'s grid did not name. Named.
6. **axe: scrolling regions with nothing to focus** (P179): the page scrolls instead of an inner region; the long column's cards grow with their content; the transcript's list, which does scroll, is focusable and named by its heading.
7. **"Transcribing 0 of 0" before the windows start** (P179): the count is known from the duration and shown.

**What differs from the plan.** `rejections.spec.ts` is **not edited at all**: DC-1's button is asserted by `route-long.spec.ts`' first case, and the three cases whose file the flags-on clip page takes (`rej_4k.mp4`'s refusal, DC-2; "start over", whose refused file is that 4K one; the 500 MB limit, DC-3) are left out of `media-flags` by its `grepInvert`, not by an edit. `flags-identity.spec.ts`: two exports of one build are not byte-identical (sizes 33,461,716 and 33,580,996 B; the same 1,800 frames; identical audio packets; video PSNR 50.8 dB average, 45.4 dB least), so the comparison is identical audio packets, the same frame count and size, and PSNR at least 40 dB, beside equal transcript, edit state and render-cache key; the flags-on build's database is at structure version 2 after start (D-419), the flags-off build's at 1 (D-394 as read). `high-res.spec.ts`' processed 4K clip is the reference scaled to 2160 × 3840 in the test (`rej_4k.mp4` has no speech). Large files go through the drop zone's file field (`setInputFiles`): `dropFile` sends the bytes in one DevTools message, which closes the page at about 80 MB. The gate's "checking" is held by delaying only the page's first `/healthz`, since the session's own waits for `/healthz` too.

**P179's G 9.2-9.4, done here.** Every long-page state captured by the specs at 1280 × 800 and 1920 × 1080 into `~/v6.1-review/` (outside git), axe 0 serious or critical on every state the specs drive, and the self-review against ON §5's rubric: round 1 found the bar misplaced, the scrolling regions, "0 of 0" and, on the over-45-minutes card, its title said twice (the card now leaves out a body that only repeats the title); round 2 read every capture again: **self-review, rubric passed**.

**DECLARED CHANGE** `fake-api.ts`' `windows` option (D-431): its two changed lines are the option's type, widened, and the answer, which takes `windows` only when given. **Tests:** no existing case edited.

**Runs.** FLAG_SUITES on `dist-flags/`: run 1 **34 passed, 1 skipped** (the existing `rej_h264_444` fixme, D-78), 8.2 min; run 2 (after the last fix) **34 passed, 1 skipped**, 7.8 min. Tier 3: `pnpm check` ok; Vitest 650; `pnpm e2e --workers=4` 57 passed (rebuilt keyed `dist/`). The Rust workspace and `pnpm fixtures` have not changed since P178 and P173: P182's Tier 4 runs them. `cloud-transcribe.spec.ts` on `dist/` (it uses `fake-api.ts`' transcribe option): 8 passed with `media-setup`, 7.1 min, unchanged.

**Counts.** Rust 910 / 0 / 4 (no Rust change), Vitest 650 (649 + 1), `pnpm e2e` 57.

**Open:** nothing new. **Found, not fixed:** none.

## Entry 36 - 2026-11-09 - P181: experiments and the walk

**How it was read.** A scratch Playwright spec (`zz-te.spec.ts`, deleted) drove the real flags-on build (`dist-flags/`) in Chrome, signed in through `fake-api.ts` (G Phase 11: no inbox at night). Files were chosen in the long page's own file field, so Chrome read them from the disk. Readings in `docs/v6.1/experiments.md`.

**TE-17 (second read).** 45-minute 4K HEVC (1.48 GB) and 1080p H.264 (5.6 GB) read in place: probe 0.16 and 0.15 s, the audio step 22 and 55 s, peak page memory 34 and 37 MB; every pass line holds. **F-3's condition: 4K clip peak 883 MB: `high_res` may be turned on** (an 89 s 4K H.264 clip on `/app`, processed in 97 s and exported by Creator in 52 s; the founder's morning step).

**TE-18 (second read).** 40 minutes through Groq by the product: 31 requests (30 × 200, one 429 that paused the job `busy`; Continue finished it), p50 0.72 s and p90 1.05 s a window, 33 s of windows when not limited. At the 29 seams (a second run at 01:57 with the words kept): 4,677 words, 96 edits against the first loop (2.1%), **5 within 2 s of a seam (2 lost, 3 changed, none doubled)**, the base rate of edits elsewhere; no word in room tone. §13's "no word lost or doubled at a seam" fails by 2 lost words: stop-and-ask, recorded as open item 27; it does not block a dark merge.

**TE-20 (simulated).** A reload mid-run lost only the window in flight (10 requests for 9 windows; no kept window sent again). The hidden tab and a frozen page could not be simulated on the automated Chrome (it stayed `visible` minimised, and a visible page is not frozen): the real test is the founder's morning step.

**TE-21.** On `rej_hdr_hlg.mov` only (A-2): Chrome maps the HLG frame into sRGB without washing it out (levels and highlights match ffmpeg's straight decode) but clips saturated colours to black (49% of channels at 0 against 32%). `hdr_ok` stays `false` in every committed build.

**The scripted walk** (ON §5, P181 step 5): every row of §1.3's table captured into `~/v6.1-review/walk/` (outside git) and read with the Read tool: the `/app` link; the too-long panel with "Make shorts from it"; the gate signed out; cloud off; the line on what is sent; "Transcribing 3 of 30", "About 2 minutes left" and "55% - Offcut" in the tab; a 60 s file opened on `/app` with "This one is short, so it opens as a clip."; "Continue your video"; a pause with Continue; the transcript. Each says what is happening and what to do next.

**Every real Groq call** (F-1, A-3; the reference clip's looped audio only; the key read alone from `.env.deploy`, never printed): (1) 23:51-00:21, stopped: its calls were not recorded, at most 2,690 s (experiments.md says what that means for A-3); (2) 00:54-00:56, 31 requests, 30 answered, **2,690 s**; (3) 01:57-01:59, 31 requests, 30 answered, **2,690 s**. Groq's own limit (7,200 s an hour) was never reached; the 25% stop never fired.

**Found, not fixed.** `MAX_SOURCE_DURATION` is exact: `long_45min_4k_hevc.mov`, whose video track lasts 45:00.067, is refused as longer than 45 minutes. A phone's "45:00" recording can run a fraction of a second over; a tolerance (as the frame rate has) is the founder's call. `measureUserAgentSpecificMemory` counts the page and its workers, not Chrome's GPU process, so the decoders' own memory is not in these numbers; Chrome's task manager by hand is the founder's (R1).

**Counts.** Rust 910 / 0 / 4 (the workspace, run in this prompt), Vitest 650, `pnpm e2e` 57; the full media run on `dist/` (P182's Tier 4, run here while Groq's hour refilled): **112 passed, 1 skipped**, 40.5 min, the floor exactly. No product code changed in P181.

**Open:** **27 (new)**, the 2 words lost near seams; 19 and 24 stand, re-read.

## Entry 37 - 2026-11-09 - P182: copy-back, the two runs, ready to merge

**The founder merges** (their instruction of 2026-11-08: "do everything and tell me to merge, don't merge yourself"). So this prompt ends at a green, ready pull request; the merge, the `main` run and the tag follow when the founder merges, then §12.2's live checks and the closing entry.

**Copy-back (§18), each marked "(V6.1, as built)".**

- TS §5 (rows as files came; `flags-identity` and `route-long` with hyphens), §7 (V6.1's lint edges; `transcribe-source.ts` the second use-case that sends audio; the P-1 row), §22.1 and §24.5 (the window header, the two groups, the IP check in the handler, the log field), §22.8 (the two budget variables), §23.3 (structure version and record version; the `VersionError` rule), §39.3 (item 34: the long path's assumptions as measured), §41.3 (flag defaults, `OFFCUT_FEATURES_ON`, the two builds), §43.1-§43.9 (the rules in their real order; the types beside V5's pinned ones; `SOURCE_LIMITS`; reading in place; storage version 2; `audio-region.ts`; the windows at 10 s overlap, 34 for 45 minutes; the failure rules as built; the machine as built; the copy in `copy/long.ts`), §53.1 (TE-17, TE-18, TE-20, TE-21 read), §53.5 (the three events: not built, open item 26).
- PS §10.1 (L0-L4 as built, dark), §20.2A (the budgets read). BP §0 (V6.1's line), §8A.1 (as built; `quota.ts` eviction to V7, REOPENED BP §8A.1).
- The plan's §17 exit checklist ticked, the founder's boxes named.

**Tier 4 (the two runs and the rest), on the final code.** Rust workspace **910 / 0 / 4**; Vitest **650**; `pnpm e2e` **57**; the full media run on `dist/` **112 passed, 1 skipped** (40.5 min; the protected path as production runs it); `FLAG_SUITES` on `dist-flags/` **34 passed, 1 skipped** (P180's second run, after the last code change); `pnpm fixtures` up to date with both manifests. No product code changed after those runs: P181 and P182 changed documents only.

**ON §7.2's gates, with their evidence.**

- [x] Locally: `pnpm check` ok; Rust, Vitest, `pnpm e2e` as above; `pnpm build` ok with `check-hosts.mjs` ok (one host, the asset host, as in the CSP) and the bundle's `long_video:!1, high_res:!1`; counts at or above Setup's baseline (863 / 0 / 4, 568, 57).
- [x] The full `pnpm e2e:media` on `dist/` passed once: 112 passed with the one existing skip, the floor.
- [x] `FLAG_SUITES` on `dist-flags/` passed (`route-long`, `high-res`, `long-resume`, `flags-identity`, `rejections`), twice.
- [x] G 0.4's frozen check prints nothing; the additive check prints only its named lines (the handlers lines; `db.ts`' `open()` body, D-414; `transcribeAudio`'s signature, D-413; `dropSilentWords`' signature and level line, D-407; `route.rs`' moved steps, D-411; and two import lines of `asr.worker.ts`, P177).
- [x] `git diff --name-only $BASE...v6.1-build -- web/tests-e2e/`: the four new specs, `long-windows.ts` and `fake-api.ts` (its one option); `rejections.spec.ts` unchanged (no edit was needed); `server/tests/` adds cases only (0 removed lines).
- [x] `git diff --stat $BASE...v6.1-build`: 104 files, the plan's §4 files, their tests, docs, the fixtures scripts and the two workflows.
- [x] Goldens and snapshots: `git diff --name-only $BASE -- '*.snap' '*.png'` empty.
- [ ] The CI run on the pull request's head: push 3 below; read before the founder is told to merge.
- [x] The self-review rubric passed (P180).
- [x] `git grep -nE "gsk_[A-Za-z0-9]{20}"` empty; nothing private staged (no `.env*`, `testclips*`, `fixtures/.gen*`, `web/dist*`, no `zz-` file).
- **Time (A-1):** the founder merges when they choose; the deploy is watched by the agent after it.

**After the founder merges (the agent, ON §7.3):** the `main` run (`ci`, `e2e-media`, `deploy-api`, `deploy-web` with its smoke); `/healthz` with the merge's version and `cloud_transcribe: true`; `/api/v1/me` 401 with `Cache-Control: no-store` (D-429); an unauthenticated `POST /transcribe` with `X-Offcut-Window: 0/2` 401; `@smoke` against the live site; `/app` with no long link and `/app/long` redirecting to `/app`; then the tag `v6.1` on the merge commit (the founder's, or the agent's at their word), and the closing entry.

**For the founder, in the morning (ON §8).** (1) F-3: `high_res` may go on (TE-17's 4K clip read 883 MB); Vercel's `OFFCUT_FEATURES_ON=high_res` (Production), then re-run the `main` run's `deploy-web` job; never the Redeploy button. (2) TE-20's real test: a long video on `dist-flags/` through a five-minute sleep and a background tab. (3) Open items 19, 24 (Groq's Dev tier, or one window in flight, before `long_video` goes on), 25, 26, 27 (2 words lost near seams). (4) Found, not fixed: `MAX_SOURCE_DURATION` has no tolerance (a 45:00.067 file is refused). (5) `long_video` stays off until V6.4's alpha (F-4).

**Counts.** Rust 910 / 0 / 4, Vitest 650, `pnpm e2e` 57, media 112 + 1 skipped, `FLAG_SUITES` 34 + 1 skipped.

**Open:** 27 (P181). **Found, not fixed:** as above.


## Entry 38 - 2026-11-09 - Spec revision v1.5: the Submagic benchmark as rules, the picture work Tooscut showed, the Enhance panel (outside a prompt)

A planning session after V6.1's merge. Nothing in the code changed. The founder's rule: **Offcut survives only if its shorts match or beat Submagic's; skip what is very hard or a big change with low impact, keep anything that makes the output much better.** The agent read the six Submagic promos in `sh2clips/documents/submagic_clips/` frame by frame (only the "AFTER" halves of four show real Submagic output; one is an AI-generated presenter), then Tooscut's colour grading, transitions, keyframes and audio effects, and put the decisions to the founder as multiple-choice questions with a recommendation each. The three core documents are now v1.5; every change is marked "v1.5" where it sits.

**What the benchmark showed.** A visual change about every 2 s (one output: 11 changes in 23 s); every shot slowly pushing in; whooshes and pops on each B-roll or card entry over a quiet music bed (-16.3 LUFS); captions plainer than expected (one to four words, a heavy white sans with a soft glow, the keyword coloured with an emoji under it, punch words about 2x in capitals, hard swaps); a mixed-size hook lockup; full-screen stock B-roll; the 9:16 crop following whoever speaks in two-person podcasts. Submagic's outputs keep the source's colours unchanged. **The gap is not the captions** (Bold is near parity, and Offcut is likely ahead on line breaks, safe areas and timing) **but motion, sound, B-roll and following the speaker.**

**Founder's decisions (2026-11-09).**

| # | Question | Decision | Replaces |
|---|---|---|---|
| 1 | Order | **Keep the release numbers;** put each addition into the release that already holds what it needs; build V6.6 as V6.6a "Picture" and V6.6b "Graphics" | BP §8A.0's order, extended; "look before the Director" was declined |
| 2 | Following the speaker | **In, at V6.5:** mouth movement matched to speech, no new model; switch only at sentence starts; split when unsure or both speak; only in shots with two or more faces | PS §9.2's "one speaker at launch"; TS §46's rejection of speaker detection |
| 3 | Motion | **On by default, by rules,** on talking-head shots, alternating in and out; the plan's zooms on top; one switch | TS §47.2's "zoom only where the plan asks" |
| 4 | Switching enhancements off (the founder's request) | **Measured first, one switch each, remembered:** an Enhance panel with Voice cleanup, Motion, Colour & light, Sound effects, Music; the last choice starts the next video; Voice cleanup off keeps the loudness levelling | Voice chain always on (PS §8 principle 3) |
| 5 | HDR | **Keep rejecting HDR** with advice; no tone mapping | TE-21's open question; the agent recommended testing real phone clips first |
| 6 | Sound effects | **Synthesize our own** in code | TE-16's licensed bundle |
| 7 | Music | **The person's own track only;** no library at launch | TE-16's bundled tracks; the agent recommended buying a small licensed pack |
| 8 | Captions | **Four display fonts, six presets** with our own names, word pages, glow, punch words, emoji under the keyword | |
| 9 | Cards B and part D | **Keep both** before launch | The agent recommended moving them after launch |
| 10 | Quality check | **Rules fix what they can, CI checks the corpus,** never blocks an export | |
| 11 | Founding release | **After V6.8,** behind a blind test against Submagic (E-16) | BP §8A.6: right after V6.6 |
| 12 | V6.9-V6.11 | **Before launch, built while the founding offer sells** | Unchanged from Entry 0 |

**The agent's design choices, for the founder to confirm or change (open item 28).**

| # | Choice | Why |
|---|---|---|
| 1 | The quality work is a set of rules in the scene and the DSP (motion track, sound cues, quality check), not plan items the model must remember | The worst short must be good; a model forgets |
| 2 | `Enhance` lives in `EditState` with `#[serde(default)]` = `Enhance::v5()`, and `Enhance::v5()` gives V5's frames and samples (DC-16, INV-33) | A stored clip reopens exactly as saved; `flags_identity.spec.ts` keeps its meaning |
| 3 | Both voices (`out48` Clean and `lvl48` Level) are prepared, so the switch only re-runs `assemble` | The switch is instant in the preview |
| 4 | Motion: a 5% drift per segment, segments split at 4 s, never on screen recordings, scales multiplied and capped at 1.35 | Reads as a camera operator, never as a zoom effect |
| 5 | Speaker: a switch is a hard cut at a sentence start, at least 1.5 s per turn; the split stacks the two faces, left person on top; the Framing panel offers Follow, Show both, Show one | An editor cuts, never pans, between speakers |
| 6 | The grade is one uniform in the video pass (`Video.grade`), so a graded list stays on the simple path; `None` keeps the old pipeline byte for byte (DC-18) | No second render path for colour; goldens untouched |
| 7 | Grade bounds: ±0.5 EV, face light at most +0.3 EV, vignette at most 12%, saturation weighted away from skin; no colour controls for the person | Do no harm is the pass line (TE-29) |
| 8 | Caption glow is drawn as faded strokes in Vello, not a blur | Captions stay on the simple path |
| 9 | Six synthesized sounds; rules cues are not plan items, at most 12 per short and one per 0.8 s | Switching an item off removes its sound with it |
| 10 | Voice tuning: denoise by measured noise floor and a three-band EQ bounded to ±3 dB; no gate, reverb or de-esser yet | A good microphone is left almost alone |
| 11 | Quality fixes are `PlanOp::AddItem` with `origin: QualityFix`, so V6.8 builds `AddItem` early | Each fix is visible, switchable and undoable |
| 12 | V6.6b builds parts in the order A, C, E, B, D | The benchmark weighs captions above more cards |
| 13 | Tags `v6.6a` and `v6.6b`; a new milestone id M1.23 for Picture | Numbers and tags stay readable |
| 14 | The Creator bitrate (8 Mb/s) is re-read in the quality pass under TE-4, not changed now | Constant motion is harder to encode; a change needs a §41.2 row |
| 15 | B-roll takes the same drift; joins gain `ZoomIn` and `ZoomOut` (from Tooscut's transition types), each with a whoosh | |

**Learned from Tooscut, in our own design (TS §53.4).** Its colour model (lift, gamma and gain wheels; slope, offset and power) becomes the automatic grade's parameters; its bezier keyframe easing becomes `easing.rs`; its `ZoomIn`/`ZoomOut` transitions join §48.3; its three-band EQ (low shelf, peak, high shelf) becomes voice tuning. Not adopted: log colour spaces, its simple tone mapping (HDR stays rejected), LUT looks, HSL and power-window controls, rotate, flip and wipe transitions, reverb, a noise gate. The no-copy rule is unchanged.

**Changed.**

| File | What |
|---|---|
| `docs/technicalspec.md` (v1.5) | Status and §0; DC-8 widened from V6.5; new DC-16 (Enhance), DC-17 (speaker split), DC-18 (`Video.grade`), DC-19 (voice tuning); §41.3 flags `motion`, `speaker_framing`, `picture`, `voice_tune`; §41.5 rows for V6.2, V6.5, V6.6a, V6.6b, V6.7, V6.8; §42 the V6.6a/V6.6b note; §40.2 `Emphasis.size`, `Emoji.place`, `HookTitle` to V6.2; §40.10 rows; §46 model line, §46.1's extra outputs, new §46.6 following the speaker; §47 retitled with the quality bar; §47.1 own music, synthesized sounds, rules cues, voice tuning; §47.2 motion by rules and easing curves; new §47.3 captions, §47.4 picture, §47.5 the Enhance panel, §47.6 the quality check; §48.3 zoom transitions, §48.4 the blur's source; §49.2 `AddItem` in V6.8 with `OpOrigin`; §28 milestones M1.9-M1.19 and new M1.23; TE-16 and TE-21 closed; new TE-27, TE-28, TE-29; INV-33; §53.4 Tooscut rows; §53.5 `export_done` fields; §53.6 items 12-15; the founding release after V6.8 |
| `docs/product.md` (v1.5) | Title and positioning; ICP and "not targeted"; principle 3 (the Enhance panel); §9.1 flows; §9.2 rows (music, two people on screen, HDR); §9.2.1 voice cleanup off; §9.4 HDR and speakers; §9.5 rows for V6.2, V6.5, V6.6a, V6.6b, V6.7, V6.8 and the founding release; §9.7 rows; §12.8; §12.10 two people on screen; §12.12 zoom transitions; new §12.16 the finished look and the Enhance panel; §16 `MusicTrack`; §13, §18 and E-5 timing; new E-16 (the blind test); §21 items 20, 22 (HDR), 23 (music library) |
| `docs/buildplan.md` (v1.5) | Status; a v1.5 paragraph; the version table (V6.6a, V6.6b); §8A goal and order; the founder's table (two-person set, TE-29's panel, E-16 after V6.8); the estimate; §8A.2, §8A.5, §8A.7, §8A.8 additions; §8A.6 rewritten as 8A.6a Picture and 8A.6b Graphics; the founding release and its boxes moved after V6.8; §8A.12's v1.5 inputs; V6's founding-release mentions, §11.3, §12's boxes, appendices A and B |
| `docs/v6/v6changelog.md` | This entry; open items 21 (closed), 28-31 |

**Estimate.** 154 prompts still to build (V6.2 19, V6.3 16, V6.4 14, V6.5 14, V6.6a 9, V6.6b 21, V6.7 10, V6.8 21, V6.9-V6.11 30): **+30 against v1.4,** about 6-8 weeks at the founder's pace. Public launch about February to early March 2027 (ESTIMATE). TE-27 or TE-29 at twice its estimate adds up to about 11 prompts.

**Checked.** Documents only: no code or test changed, nothing built. Every edit's anchor matched exactly once, or the script wrote nothing. Every new `§` reference (§46.6, §47.1-§47.6, §8A.6a, §8A.6b, §8A.8, §12.16, PS §21 items 22-23, E-16, DC-16 to DC-19, TE-27 to TE-29, INV-33, M1.23) resolves to a heading or a row. `node scripts/check-file-tree.mjs` passes.

**Not done.** Not committed: the founder asked for the documents. `docs/v6.2/v6.2implementation.md`, its guide and prompts come next, after the founder confirms open item 28; as before, each release's plan adds its new files to TS §5's tree. V6.1's tag and closing entry still wait (the V6.1 status of Entry 37).

## Entry 39 - 2026-11-11 - V6.1 closed: merged, deployed, tagged; v1.5 confirmed; V6.2's branch (outside a prompt)

**Merge.** The founder merged pull request 16 as `b73fea5` on 2026-11-09 (03:35 UTC), with the same tree as `628c995`. Tagged `v6.1` on `b73fea5` and pushed by the agent at the founder's word (2026-11-11).

**The `main` run, 42557223857.** All five jobs green on the first attempt (`ci`, `e2e-media`, `deploy-api`, `deploy-web` with its smoke).

**ON §7.3's live checks (agent, 2026-11-09).** `/healthz` through the site reads `b73fea5` with `cloud_transcribe: true`; `/api/v1/me` without a session 401 with `Cache-Control: no-store` (D-429); an unauthenticated `POST /transcribe` with `X-Offcut-Window: 0/2` 401; `@smoke` against the live site green; `/app` shows no long link and `/app/long` redirects to `/app` (`long_video` off). The only console noise is the signed-out `POST /auth/refresh` 401, which predates V6.1 and is not a regression. Screens kept outside git.

**Flags in production.** `long_video` off until V6.4's alpha (F-4). `high_res` may go on at the founder's choice (F-3, Entry 37); not read here.

**v1.5 confirmed.** The founder confirmed the agent's 15 design choices of Entry 38 (2026-11-11): open item 28 is closed, and the three core documents at v1.5 are committed with this entry, unchanged since Entry 38.

**V6.2's branch.** `v6.2-build` from `main` at `b73fea5` (BP §8A.0 step 1); this entry is its first commit. V6.1's narrow permission rules (ON A-5) are removed from the git-excluded `.claude/settings.local.json`. `docs/v6.2/`'s plan, guide and prompts are not written yet, at the founder's word; Setup's baseline of TS §41.1's proofs is read when they are.

**Open after V6.1.** For the founder: F-3 (`high_res` in production); TE-20's real sleep test; open items 19, 24 and 27 before V6.4's alpha; 25 (V6.3) and 26 (V6.4); 16 and 17 from V6. Found, not fixed: `MAX_SOURCE_DURATION` has no tolerance (a 45:00.067 file is refused).

**Final counts (Entry 37).** Rust 910 / 0 / 4, Vitest 650, `pnpm e2e` 57, media 112 + 1 skipped, `FLAG_SUITES` 34 + 1 skipped.

## Entry 40 - 2026-11-11 - V6.2's plan, guide and prompts (outside a prompt)

**The founder's decisions (2026-11-11).** (1) **Gemini is the only AI provider;** the key is in `.env` and `.env.deploy`. TE-15 therefore compares two Gemini models, not two providers; the `PlanProvider` trait stays, with one adapter. (2) **V6.2 is built carefully, by hand, one prompt at a time:** "this version is very crucial because further versions depend heavily on it; I don't care if the number of prompts increases." No overnight run; risky parts are split so each proves one thing before the next is built on it; four founder checkpoints.

**Written (uncommitted until V6.2's Setup).** `docs/v6.2/v6.2implementation.md` (D-433 to D-499), `docs/v6.2/v6.2buildguide.md`, `docs/v6.2/coding-promptsv6.2.md` (Setup and P183-P212: 30 prompts against BP §8A.0's 19), and their TS §5 rows. Read against the code at `aef4a1a`.

**What the reading of the code changed against the specs** (each marked REOPENED in the plan, copied back in P212):

- `offcut-scene/src/motion.rs` is V4's caption motion, so the camera drift goes in a new `camera.rs` (TS §47.2 named `motion.rs`); `easing.rs` gains the bezier beside its existing `Easing` enum.
- The resolved params of the new kinds go in `EventParams`, where V4's `ValidItem` keeps them (TS §40.2 lists them only as wire params).
- `HookTitle.accent` is an index into the hook's own words, not a transcript `WordIdx`.
- The `plans` store is IndexedDB structure version 3 (V6.1 took 2); the unused `events` store is kept, not removed (TS §40.8).
- `EditState.enhance` is skipped when it equals `Enhance::v5()`, so stored records and the render-cache key are unchanged for every existing clip; `Enhance` has two fields in V6.2 (`voice`, `motion`), and `EnhanceReport` waits for the first stage that adapts to a measurement (V6.6a, V6.7).
- TS §47.3 gives the glow to none of V6.2's three styles, so nobody would see it: F-3 proposes a fourth style, Glow, leaving Clean, Bold and Mono and their goldens as they are.
- Images are drawn in the Vello overlay rather than a new compositor pass, so the video path is untouched; the emoji and icons are embedded in the render binary as the fonts are.
- `privacy-network.spec.ts` is V8's; V6.2's network rules are asserted in a new `ai-plan.spec.ts`.
- Nine existing tests pin V4's catalog and V6's lists on purpose; the plan names each one that V6.2 widens (D-440), and allows no other.

**Open.** Item 32 (F-1 to F-9) before Setup. Open item 1 (`AI_MONTHLY_CAP_USD`) is F-6; open item 2 (provider and model) is now Gemini, the model chosen at CP 1 (P188).

**The founder's answers (2026-11-11, later the same day).** "Yes to all", except: billing on the key's Google project was **already on** (F-2); **TE-15 reads 15 labelled transcripts, not 31** (D-493: `a01` and `w01`-`w14`, 60 calls; `a02`, a private recording's transcript, is never sent); **no AI plans for signed-out people, only for signed-in ones** (D-494): `/plan` requires a bearer and there is no anonymous quota, which reopens TS §40.7's "Bearer optional" and §52's anonymous row (copied back in P212). Free 40 plans a month and Creator 1,000 soft stand; the cap is 50 USD (F-6). Open item 32 is closed; open item 1 is answered (set on Render at the merge).

**A review of the three documents (2026-11-11), and the founder's answers.** An independent review checked the plan against the code (every fact it sampled held) and found five problems. The founder answered yes to all but one, and the plan records them as D-495 to D-499:

- **The emoji and icon names come before the catalog** (D-495): P184 fixes the 72 names (CP 2a), so TE-15 tests the real prompt; P195 makes their images (CP 2b).
- **Real recordings in TE-15: declined.** "Gemini provides fine models": TE-15 stays on the 15 transcripts of D-493.
- **CP 1 reads ten plans as annotated transcripts; CP 3 is the whole reference clip with its real plan, exported in the browser and watched beside the Submagic benchmark** (D-496). The review asked for a native render; the repository decodes video only in the browser, so the export is the browser's.
- **`motion` stays off in production until V6.5** (D-497), because nothing before V6.5's shots can tell a screen recording apart (Entry 38, choice 4).
- **Latency** (D-498): p90 ≤ 10 s targeted, 20 s the hard line, a 20 s client timeout, 15 s per provider call; the Flash-class model unless Pro's plans are clearly better.
- **Process** (D-499): P187 joins P186 and P198 joins P199 (28 runs, numbers kept); Medium effort where goldens guard and on records, High kept on punch words, emoji and the hook; a fresh session per prompt, cited sections only, trimmed test output, entries of about 30 lines; Setup adds `scripts/v62-gate.sh`, `debug = "line-tables-only"` for dev and test builds, and `rust-lld` for the Windows target only.

## Entry 41 - 2026-11-11 - V6.2 Setup: the documents, the key's name, the gate, the build settings, the floor

**Branch.** `v6.2-build` at `aef4a1a` on `main`'s `b73fea5` (G 0.2 checked). Built by hand, one prompt at a time (D-434). This commit adds `docs/v6.2/` (plan, guide, prompts, `experiments.md`), Entries 40-41 and TS §5's rows.

**Founder's answers, as recorded** (Entry 40; the plan's D-442, D-493 to D-499): F-1 to F-9 yes, with billing already on, TE-15 on 15 transcripts, AI plans for signed-in people only; the review's points yes, except real recordings in TE-15; Motion off in production until V6.5.

**The key (F-1).** `GEMINI_API_KEY` renamed `PLAN_API_KEY` in `.env` and `.env.deploy` (one line each, value untouched, never printed); `.env` gains `PLAN_ENABLED=true`, `PLAN_PROVIDER=gemini`, `AI_MONTHLY_CAP_USD=5`. Both files stay git-ignored. Google's model list answers the key with HTTP 200 (no content sent). **Found:** the key is not in the `AIza…` form, so a pattern alone would not catch it in a file; the gate also searches for the exact values of `PLAN_API_KEY` and `TRANSCRIBE_API_KEY` from `.env`, never printing them, and skips values under 20 characters (the local `TRANSCRIBE_API_KEY` is a 6-character placeholder, which matched ordinary words).

**Build settings (G 0.8).** Root `Cargo.toml`: `[profile.dev]` and `[profile.test]` with `debug = "line-tables-only"`; `[profile.release]` unchanged; no `opt-level` change. `.cargo/config.toml` (new): `rust-lld.exe` for `x86_64-pc-windows-msvc` only. Kept: from a clean `target/`, `offcut-render`'s golden tests built and linked in 89 s and `offcut-api` in 90 s. `target/` was 20.5 GB before (cleared with `cargo clean`); 6.2 GB after the whole workspace's tests.

**The gate (G 0.9).** `scripts/v62-gate.sh` (TS §5 row added): branch, `zz` files, key patterns and values, the entitlement test key unset, G 0.4's frozen paths (changed or new files), no modified golden or snapshot of the base, the additive check against an allow list kept in the script (empty now; a prompt that must remove a line adds its pattern with the D-number), nothing private tracked, `check-file-tree.mjs`, and no `ignore = "V6.2` once a P206 commit exists. Self-tested: planted `zz` files, a key pattern, a frozen-file edit, a removed line in `easing.rs` and a changed golden each failed it; restored, it answers `gate: ok`.

**The floor, with the new settings (D-438; V6.2's baseline, BP §8A.0 step 1).** Rust **910 / 0 / 4** (421 s); Vitest **650**; `pnpm e2e` **57**. Media 112 + 1 skipped and `FLAG_SUITES` 34 + 1 stand from V6.1 (not re-run: D-437).

**Open.** Nothing new. Next: P183, read before building.

## Entry 42 - 2026-11-11 - P183: read before building

No product code changed: two temporary probes ran and were removed, and two renderer files patched for a probe were restored byte for byte. Readings are in `docs/v6.2/experiments.md`; the plan gains "As read (P183)" notes under D-457, D-459, D-460, D-463, D-470, D-471, D-472, D-492 and §10.1, TE-31's pass line, and a row P183b.

**Gemini (TE-15 first read).** The key sees 62 models; the candidates are `gemini-3.8-flash` and `gemini-3.1-pro-preview`, with `gemini-4-argon` a third for CP 1. Prices and terms read from Google's pages: paid-tier prompts are not used to improve products, are kept 55 days for abuse checks with possible review by Google staff; developer logs are on by default in new projects and can be turned off.

**Real calls (F-9: `a01` only).** (1) `gemini-3.8-flash`, the `@v1` texts and schema: 200 in 22.7 s; 4,782 in, 937 out, 1,557 thinking tokens; about 1.3 cents. Gemini accepted the canonical schema but ignored `const` (`format` and `catalog` came back as `{}`); with the server setting both, the plan parsed and `validate` kept all 7 items. (2) `gemini-3.1-pro-preview`: **429, free-tier quotas only**. Plus Setup's and P183's two free model-list calls.

**Stop and ask (open item 33): the key's project is on the free tier.** On it Google may train on what is sent and humans may read it, so no further call is made until the founder confirms billing. P183b takes the remaining reads (Pro-class, Flash with less thinking) before P188; P184 to P187 do not need them.

**Decisions changed by the readings.** The server sets `format`, `catalog` and `source`; the model never writes them (D-457, D-460). Thinking is on by default and makes the call slow: `PLAN_THINKING` from configuration (D-459). Prices change on 2027-01-01 (open item 34). Straight alpha needs no premultiplying (D-472).

**Vello's images (TE-30 first read, WARP).** `Scene::draw_image` with peniko's `ImageBrush` (straight alpha, bilinear, an opacity multiplier) through the real `render_to_image`: exact colours at 0.5×, 1× and 1.5×, the exact half-opacity blend, no dark fringe, soft edges, clean clipping.

**Licences.** Fluent Emoji: MIT, notice only, pinned at `1ffb34c`; 3D PNGs are 256 px RGBA (about 550 kB for the bundle at 160 px, under D-471's 600 kB). Lucide: ISC, already in `web/LICENSES.md`; icons rasterised with Playwright's Chromium (no new package).

**Drift (TE-31 first look).** A linear 1.00 → 1.05 drift through the real video pass moved a shape 0.021-0.039 output px every frame (0.030 expected), never zero then a jump: no snapping, so the pass line becomes "no stepping", not a speed limit.

**Counts.** Unchanged (no product code): Rust 910 / 0 / 4, Vitest 650, `pnpm e2e` 57 (Entry 41).

**Open.** 33 (billing, logs), 34 (prices on 2027-01-01). Next: P184 (the types, CP 2a); P183b once billing is confirmed.

## Entry 43 - 2026-11-11 - P183b: DeepSeek's reads (the founder's provider)

**Founder's decision (D-500, REOPENED D-435):** the paid Gemini account is blocked, so **DeepSeek is the only AI provider, with thinking always off.** The adapter becomes `deepseek.rs`. The three V6.2 documents gain one rule: where they say Gemini, read DeepSeek. P183's Gemini readings stay as history. No product code changed.

**Read** (`experiments.md` TE-15, "The founder's decision"): models `deepseek-flash` (V4.1 Flash) and `deepseek-v4-pro`; prices per 1M tokens at peak: Flash 0.006 / 0.30 / 1.20 (cache hit / miss / output), Pro 0.044 / 1.32 / 3.96, off-peak half; the API, JSON-mode and thinking docs; the privacy policy and the Open Platform terms.

**Real calls (F-9: `a01` only).** Thinking off, `json_object`, the `@v1` texts with the schema in the system prompt. Flash ×3: 200 in 2.5-2.8 s, about 5,670 in / 460-520 out; `validate` kept 7, 9 and 7 items (drops: two `AnchorRule`, one `NumberUnresolved`). Pro ×1: 200 in 5.1 s, 5 of 5 kept. `json_schema` strict: **400, unavailable.** Before P183b, at the founder's request: thinking on took 35 s (Flash) and 145 s (Pro). Balance $1.99 → $1.93 over thirteen calls in all.

**Decisions changed by the readings.** No provider-shaped schema: the schema goes in the system prompt as text (D-457). No `PLAN_THINKING`: always disabled (D-459 → D-500). Blank content is a parse failure and takes the one retry. The spend counts input at the cache-miss price unless P191 adds a third price (D-463). `PLAN_PROVIDER=deepseek` (D-465).

**Terms, and what the product may say (D-492).** DeepSeek's terms do not say that API inputs are not kept or not trained on, and its privacy policy stores data in China. So the in-app copy names DeepSeek and China and makes neither claim. The landing page does not change (the founder: its promise is about the video). The privacy page and the settings table gain DeepSeek before `ai_plan` goes on (open item 35).

**First read against TE-15's lines:** parse 4/4, latency well under 10 s, cost about $0.0007 a Flash plan with the cached prompt. **Flash's median drop rate of 12.5% is over the 10% line on this one transcript;** P186's prompt prose and TE-15's 15 transcripts take it up.

**Gate.** `scripts/v62-gate.sh` also searches for `PLAN_API_KEY2`'s value and a DeepSeek key pattern.

**Counts.** Unchanged (no product code): Rust 910 / 0 / 4, Vitest 650, `pnpm e2e` 57.

**Open.** 33 and 34 closed (moot). New: 35 (the privacy page and the settings table name DeepSeek before `ai_plan` is on), 36 (rename `PLAN_API_KEY2`, before P189). Next: P184 (the types, CP 2a).

## Entry 44 - 2026-11-12 - P184: the types

**Founder's decisions for this night (2026-11-12).** P184 to P189 run in one session, overnight, instead of one fresh session each (bends D-499); P188 makes 30 DeepSeek calls, not 60 (each model once on the 15 transcripts); open item 36's rename is a yes; P189's default model is `deepseek-flash`; a small disagreement between documents follows the D-number with an "As read" note, while stored formats, privacy, money and promises still stop the run.

**CP 2a: the 72 names, approved by the founder as drafted (2026-11-12).** Each was checked against the upstream file list first (Fluent Emoji at `1ffb34c`, 3,146 "3D" PNGs; `lucide-static` 1.61.0, 2,171 SVGs), so P195 can fail only on looks. Each variant's doc in `assets.rs` names its upstream file. Emoji (48): laughing, heart_eyes, star_struck, mind_blown, thinking, shocked, crying, cool, partying, skeptical, eyes, angry, nervous; thumbs_up, thumbs_down, clap, raised_hands, muscle, folded_hands, handshake (the "Default" tone); money_bag, banknote, money_wings, gem, chart_up, chart_down, trophy; light_bulb, brain, target (Bullseye), crown, rocket; fire, hundred, sparkles, lightning, star, collision, party_popper; check, cross, warning, question, exclamation; alarm_clock, hourglass; heart, broken_heart. Icons (24): trending_up, trending_down, bar_chart, dollar, wallet, shopping_cart, briefcase, clock, calendar, lightbulb, target, check, cross, alert, arrow_right, heart, star, book, lock, shield, users, smartphone, laptop, mail.

**What changed.** `offcut-types`: `EventKind` gains `Emphasis`, `IconPop`, `PunchIn`, `Emoji`, `HookTitle` at the end; `EventParams` the five resolved arms and `ItemParams` the five wire arms, at the end (§6.1); `DropReason` gains `Density`, `HookMissing`. New `assets.rs` (`EmojiId`, `IconId`, each with `ALL`, `NAMES`, `name()`), `enhance.rs` (`VoiceMode`, `Enhance`, `v5()`, `is_v5()`, `defaults(motion_flag)`), `params.rs` (`Treatment`, `EmphasisSize`, `ZoomScale`, `ZoomMotion`, `EmojiPlace`). **REOPENED CONTRACT (D-446, D-485):** `EditState.enhance` with `#[serde(default = "Enhance::v5", skip_serializing_if = "Enhance::is_v5")]` and `#[ts(optional, as = "Option<Enhance>")]`, so a `v5()` state's JSON is byte for byte V6.1's and TypeScript sees `enhance?: Enhance` (no web code had to set it). **DECLARED CHANGE:** `offcut-wasm-render`'s `EditInput` reads `enhance` (default `v5()`) and passes it on; nothing reads it yet. Every new arm is "not drawn": the scene's `layout` returns `Ok(None)`; `validate` drops the five at V-2 (`UnknownKind`, no catalog row until P186). `pnpm gen:types`: `domain.ts` gains the nine types and the arms.

**Differs from the plan (As read notes under D-439 and D-440).**
- **`offcut-detect` is additive, not frozen.** It matches every `EventKind` by name and holds D-446's codes 4-8 (`event_id.rs`), so the kinds cannot be added with it frozen. Arms only: codes 4-8 in `event_id.rs` and `lib.rs`' order, a threshold of infinity, a hold of 0, never an overlay, priority 4 in `resolve.rs`. No line removed, no file added; the gate now checks exactly that. Its tests pass with their assertions unchanged.
- **Existing tests touched beyond D-440's nine.** (10) `events.rs`' `event_params_typescript_is_a_union_tagged_with_kind`: before `count(), 4`, after the four names kept, the five added and `count(), 9` (the gate's allow list names that one line). (11) An added arm, with no line changed, in each exhaustive `match` of a test file: `offcut-detect`'s four test modules and `tests/{precision_recall,rules_table,determinism,redetect}.rs`, `offcut-plan/tests/plan_from_rules.rs`, `offcut-scene/tests/{catalog_complete,timemap_identity}.rs`, `offcut-render/tests/golden_frames.rs`.
- **`params.rs`** holds the five param enums (§6.1 put them in `events.rs`), so `typescript_declares_every_type_and_limit_once` stays unchanged, as V6.1's `source.rs` did.
- **The web code had to name the kinds too:** `copy/plan.ts` (new, D-491) with the list's kind names (§12's drafts) and type-only feed lines, imported by `messages.ts` (680 lines); stand-in icons (Type, Sparkles, Crop) and switch cases in `PlanItemList.tsx`, `ProcessingFeed.tsx` and `run-pipeline.ts`'s `displayOf` (none reachable: the detector never makes the five).

**Tests.** New: 3 in `assets.rs`, 3 in `enhance.rs`, 5 in `edit.rs` (a `v5()` state equals V6.1's literal; a record without the field reads `v5()`; `motion: true` round-trips; a V6.1-shaped reader accepts a V6.2 record; the TypeScript field is optional). No golden or snapshot touched.

**Counts.** Rust **921 / 0 / 4** (910 before this prompt, re-read first); Vitest **650**; `pnpm e2e` not run (decision 8A: once, at the night's end). `pnpm check` green.

**Found, not fixed.** The list's draft names give "Emphasis" to both `keyword_pop` (V4) and `emphasis` (§12): one to rename at CP 3. TS §52 says the closed sets live "next to their drawing code"; D-447 puts them in `offcut-types`, as built.

**Open.** 35, 36 (36 answered yes; the rename is done in P189). Next: P185.

## Entry 45 - 2026-11-12 - P185: validation pieces

**What changed (`offcut-plan`).** `ParamTy::Index { max }` (0 to `max`), with its arms in `config.rs`, `validate_params.rs` and `prompt.rs` (text "a whole number from 0 to N", schema integer 0..N); no row uses it yet, so the `@v1` snapshots are unchanged. **DC-7 (D-449):** V-1 refuses only a catalog newer than `CATALOG_VERSION`. **`ValidPlan.extras`** (`ValidExtras { hook, post_caption, hashtags }`, accessor `extras()`, exported) holds the extras that pass D-454; cuts, chapters and music stay `NotInThisBuild` (D-455). Per item: the five kinds resolve (the four word pointers copy through; `HookTitle` takes the valid hook's text, `HookMissing` without one, its accent below the hook's word count and within the row's `Index`, else `ParamsMismatch`, D-453); `ClipWide` anchors are exactly `0..word count`; a `PunchIn` spans 1-3 words (`Snap`) or 2-40 (`Push`) inside one sentence, else `AnchorRule` (D-450). After V-6, three passes in anchor order: the zoom rule (two `PunchIn`s never overlap, one a sentence: `TooClose`), the punch words (6 s from the last punch's end: `TooClose`; 4 a clip: `OverLimit`, D-452), and for a model's plan V-9 (one visual start in any 2.5 s: `Density`, D-451). `hold_ms`: `IconPop` holds the event zone as V4's visuals do, the other four hold none. The kinds still have no catalog row, so `validate` drops them at V-2 until P186.

**DECLARED CHANGE (D-440 (2)), each assertion before and after.**
- `tests/validate.rs` `case_20_not_in_this_build_each_non_item_field`: before, the hook, the post caption and `["editing"]` each gave one `NotInThisBuild`; after, each is kept with no drop (`extras().hook == "I almost quit"`, the caption, `hashtags == ["#editing"]`: a hashtag now needs its `#`). The five cuts, the chapter and the music keep their assertion.
- `tests/validate.rs` `the_non_item_fields_are_dropped_and_the_items_kept`: before `dropped.len() == 6`; after `3` (cut, chapter, music) and `extras().hashtags == ["#editing"]` (the input's hashtag gains its `#`).
- `validate.rs`' inline `every_non_item_field_is_dropped_in_v4`: before `8`; after `4`, with the hook, the caption and `["#editing", "#video"]` kept.
- **Beyond the plan's list:** `offcut-wasm-render`'s `a_field_v4_does_not_apply_is_dropped_and_reported` used the hook as its example of a field not applied; it now uses the music cue, with its assertion unchanged (the gate's allow list names the two removed lines). And `offcut-plan/tests/ui/valid_plan_private.stderr` (trybuild) was regenerated, as its driver says to: building a `ValidPlan` outside the crate still fails on private fields, and the message now names `extras` too.

**As read** (notes under D-453 and D-454, and D-440's (12)): a hashtag without `#`, empty or with another character is `ParamsMismatch`; a ninth hashtag `OverLimit`; a hook outside 2-9 words `LabelTooLong`. A gap is measured from the last kept item's end, as V-6's `min_gap` is; the density window from start to start.

**Tests.** New: `tests/validate_v62.rs` (5: the hook, the caption, the hashtags, a rules plan without extras, DC-7), inline `validate.rs` (4: the zoom rule, the punch words, V-9, DC-7, each on `ValidItem`s directly), inline `validate_params.rs` (2: the hook's checks, the zoom's span rule). `validate_rules_plans.rs` and `plan_from_rules.rs` unchanged and passing, so every rules plan of the labelled set still validates whole.

**Counts.** Rust **932 / 0 / 4**; Vitest **650**; no golden or snapshot touched. `cargo test -p offcut-plan`: 65.

**Found, not fixed.** `validate.rs`' inline `v1_another_format_or_catalog_refuses_the_plan` refuses `empty_rules(2)` as a catalog too new; with `CATALOG_VERSION = 2` in P186 it will be read. P186 must handle it (it is not on D-440's list).

**Open.** 35, 36. Next: P186.

## Entry 46 - 2026-11-12 - P186 (with P187): the catalog rows, the prompt and the schema, v2

**What changed.** **REOPENED CONTRACT (D-448):** `CATALOG_VERSION = 2` with §6.2's five rows after V4's four, all `Producers::Model`: `emphasis` (caption, Point, 12, 800 ms), `icon_pop` (event, Point, 6, 2,500 ms), `punch_in` (video, Words 1-40, 8, 1,500 ms), `emoji` (caption, Point, 6, 2,500 ms), `hook_title` (hook, ClipWide, 1, 0). Their `Enum` params list P184's final names (`IconId::NAMES`, `EmojiId::NAMES`) and the param enums' serde names; a new test proves each name deserializes. New zones `"video"` and `"hook"`, and the scene's `ZoneId` gains `Video` (the canvas) and `Hook` (the safe area), drawing nothing. The rules plan's `catalog` is 2. `pnpm gen:types`: `CATALOG_VERSION = 2` in `domain.ts`.

**The prompt's new paragraphs (D-456), generated after the kinds and before the rules, numbers read from `validate`:**
> A finished short: open with a hook title only if the first sentence does not already hook; zoom in on each sentence's key claim; never stack two visuals, so at most one visual (a number, a list, a from-to, an icon, an emoji or the hook title) starts in any 2.5 seconds; end on the payoff, not a call to action, unless the speaker asks for one.
>
> Zooms: zoom on the claim, the number or the punchline, never on filler. A snap covers one strong word (1 to 3 words); a push covers a sentence that builds (2 to 40 words). A zoom stays inside one sentence; a sentence has at most one, and two zooms never overlap.
>
> Emphasis and emoji: emphasis marks the one word that carries a sentence. Give size punch only to the line that lands hardest: at most one punch word in any 6 seconds, and at most 4 in a clip. Put an emoji under its word, or beside it, only where it says the word better than text. Use only the icon and emoji names listed above.
>
> Text extras, under extras: hook, a title for the short in the speaker's voice, 2 to 9 words and at most 48 characters, with no digit the speaker did not say. Write it always; add a hook_title item, whose accent is the index of the hook's strongest word counting from 0, only if the first sentence does not already hook. post_caption: the text to post with the short, at most 2200 characters. hashtags: at most 8, each # followed by 1 to 30 letters, digits or underscores.

Also: a `ClipWide` kind's anchors now read "the whole clip, written {"start": 0, "end": the number of words}" (validate takes exactly that, P185); the five rows' own sentences are §6.2's drafts word for word.

**The schema's changes (`output_schema@v2`).** `catalog` const 2; `extras.properties` gains `hook` (string, maxLength 48), `post_caption` (string, maxLength 2200), `hashtags` (array, maxItems 8, items string `^#[A-Za-z0-9_]{1,30}$`); `items.oneOf` gains the five arms, each with `kind` const, word-range anchors, required params (`Enum`s as `enum` lists, `accent` integer 0-8), `confidence` null. No provider-shaped schema: DeepSeek takes the canonical schema as text (D-457, D-500).

**Snapshots (new files, each read in full before acceptance).** `catalog_snapshot__system_prompt@v2.snap`, `catalog_snapshot__output_schema@v2.snap`, `catalog_snapshot__user_message@v2.snap` (its body identical to `@v1`'s, 190 lines: the user message is unchanged). The three `@v1` files stay on disk, unchanged and untested.

**DECLARED CHANGE (D-440 (1), (9)).** `catalog.rs`' two inline tests keep every V4 assertion and gain the rows (`the_rows_are_in_code_order_once_each`: nine kinds, four zone names; `the_rows_hold_the_numbers_of_the_plan`: V4's four are `Both`, the five rows' numbers and zones, the five `Model`). `catalog_complete.rs`' three cases carry `#[ignore = "V6.2: the five kinds are drawn by P206"]`. **Beyond the list (D-440 (13), As read):** the catalog's count or version pinned in `config.rs` (4 → 9), `prompt.rs` (4 → 9), `validate.rs`' V-1 case and `offcut-wasm-render`'s refusal case (newer catalog 2 → `CATALOG_VERSION + 1` and 3; the gate allows the one removed line), `offcut-types`' TS test (`CATALOG_VERSION = 1` → 2); and one match arm in `catalog_complete.rs` for the two new zones.

**Tests.** New: 8 in `validate_v62.rs` (each kind kept and resolved; a rules plan of catalog 2 refuses them; the hook title's four drops; a word outside its anchors for the three word kinds; V-3; D-452; V-9 with the hook title, and a rules plan exempt from V-9 where a model's same plan is not), `catalog.rs`' enum names, `prompt.rs`' v2 kinds and extras read as an `EditPlan`.

**Counts.** Rust **939 / 0 / 7** (the three ignores are D-440 (9)'s); Vitest **650**; `cargo test -p offcut-plan` 75. Every scene snapshot and golden unchanged (gate).

**Found, not fixed.** `offcut-api`'s `no_media_routes.rs` `every_post_route_refuses_a_body_over_the_limit` failed once in a full parallel workspace run and passed alone and on the re-run: load-sensitive, not a change of this prompt.

**Open.** 35, 36. Next: P188 (TE-15 on DeepSeek, 30 calls, then CP 1).

## Entry 47 - 2026-11-12 - P188: TE-15 on DeepSeek; checkpoint 1 waits for the founder

**No product code changed.** TE-15's full read is in `docs/v6.2/experiments.md`, the 30 annotated plans in `~/v6.2-review/plans/` (outside git) with a README naming the ten to read first. The scratch caller and validating tool were built on the repository's crates and are not committed. A redacted record of one exchange per model is in `~/v6.2-review/records/` for P190's fixtures.

**Every real call (F-9, D-500; the founder cut TE-15 to 30 plans: each model once).** 2026-11-11 23:15:55-23:17:56 UTC, off-peak. Sent: the `@v2` system prompt with the `@v2` schema as text, and the `@v2` user message of `a01` and `w01`-`w14` (written scripts in the repository); never `a02`, audio or a frame. 33 calls, all HTTP 200, all `finish_reason: stop`, no thinking tokens:
- `deepseek-flash`, 17 calls: one per transcript, plus a second for `w03` and `w10` (first answers named emoji outside the 72). Per plan: 4,823-6,989 tokens in (3,840-5,120 cache hits), 460-906 out, 2.4-6.0 s.
- `deepseek-v4-pro`, 16 calls: one per transcript, plus a second for `w05` (its first answer named the icon `cloud`). Per plan: 4,820-6,986 in, 551-1,591 out, 3.1-7.4 s.
- The account's balance went from $1.93 to $1.89: about $0.04 for the 33 calls (off-peak, half the peak prices). Plus one free balance read with no content.

**Against TE-15's lines.** Parse after one retry 15/15 for each model (pass). p90 latency 3.3 s (Flash) and 6.1 s (Pro) (pass). **Median item drop rate 16.7% (Flash) and 28.6% (Pro): both over the 10% line.** Cost per plan at peak: $0.0011 (Flash), $0.0050 (Pro). The terms line ("paid-tier data does not train models") cannot pass for DeepSeek, whose terms say neither; the founder accepted that in D-500 and D-492.

**Why the drops.** Pro anchors every item to its whole sentence, so `AnchorRule` takes 14 of its 30 emphasis marks, 7 of its 12 numbers and most of its icons and emoji. Flash keeps the anchor rules but zooms on almost every sentence (56 zooms in 15 short scripts), losing 12 to the 1.5 s gap and V-3; it also lays icons over numbers (4 `ZoneTaken`). Every parse failure was a single name outside the closed sets, which fails the whole plan under serde.

**Recommendation (open item 37, CP 1).** `deepseek-flash`, thinking off: more items kept, half the latency, a fifth of the cost. Then one prompt revision (one-word anchors written as `{"start": w, "end": w + 1}`; a zoom only where it earns it; no icon over a number) and a 15-call re-read on Flash, about $0.02; and item-level parsing in P190 so an unknown name drops one item, not the plan. Prices to confirm: Flash 0.006 / 0.30 / 1.20, Pro 0.044 / 1.32 / 3.96 USD per 1M tokens (cache hit / miss / output), peak; off-peak half.

**Stop at CP 1, as the prompt says.** P188's acceptance "the founder's choice in the entry" waits for the morning; the choice will be recorded in the commit that applies it. P189 runs tonight, as the founder allowed, with `deepseek-flash` as the configuration's default.

**Counts.** Unchanged (no product code): Rust 939 / 0 / 7, Vitest 650.

**Open.** 35, 36 (done in P189), **37 (CP 1)**. Next: P189.

## Entry 48 - 2026-11-12 - P189: the tables and the configuration

**What changed.** `server/migrations/0002_ai_usage.sql`: `ai_usage`, `ai_shorts_grants`, `ai_spend` exactly as TS §52 (D-462). `db/ai_usage.rs`: `increment` (counts a success, returns the month's count, one upsert), `count`, `month_of` (the first day of the UTC month), and the export's rows. `db/ai_spend.rs`: `add` (adds a call's micro-dollars, returns the month's total), `total`. **S-10:** `USER_TABLES` gains `ai_usage` and `ai_shorts_grants`; deletion takes them by their foreign keys, as before. The export carries `ai_usage` (month, kind, count) and `ai_shorts_grant_months` (month only, never the hash) in a server-side wrapper around `AccountExport`, each left out while empty, so an account that never used the AI plan exports exactly V6.1's JSON and `offcut-api-types` does not change. `server/.sqlx/` gains 6 queries (`cargo sqlx prepare` against the local database, migrated). **Configuration (D-465, D-500):** `config::plan_settings`, read apart from `Config` as `transcribe_budget` is: `PLAN_ENABLED` (default false), `PLAN_PROVIDER` (`deepseek` only), `PLAN_MODEL` (default `deepseek-flash`, the founder's choice for tonight; CP 1 may change it), `PLAN_API_KEY`, `PLAN_API_BASE_URL` (default DeepSeek's), `AI_MONTHLY_CAP_USD`, the two prices. With the plan on, the key, a cap above 0 and both prices are required, and the key is named first; a bad value stops the boot even with the plan off; `Debug` hides the key. `main.rs` reads them at boot (P191 hands them to the route). `render.yaml` lists the eight with `sync: false`.

**Before any other change** (step 1): with the migration alone, today's server tests passed against the migrated schema, 279 of 280; the one failure was S-10's guard (`user_tables_names_every_table_with_a_user_id_column`), which this prompt satisfies.

**Found, and stopped for the founder (open item 38): the V6.1 binary would not boot on the migrated database.** Its `sqlx::migrate!().run()` refuses a database holding a version it does not know (`VersionMissing(2)`; sqlx-core 0.9.0's `validate_applied_migrations`, default `ignore_missing = false`). Reproduced on local Postgres with a scratch program: V6.2's migrations, then V6.1's (0001 only) → `Err(VersionMissing(2))`; the same with `ignore_missing` → `Ok`. §14.4's rollback assumed the opposite. Recommended, not done: `db::migrate` sets `ignore_missing(true)` from V6.2, and the rollback note gains `DELETE FROM _sqlx_migrations WHERE version = 2` before booting V6.1.

**The key (open item 36, the founder's yes).** `.env` and `.env.deploy`: the Gemini `PLAN_API_KEY` line removed, `PLAN_API_KEY2` renamed `PLAN_API_KEY` (names only; no value printed). `.env` (local only) also gains `PLAN_PROVIDER=deepseek`, `PLAN_MODEL=deepseek-flash` and Flash's prices (0.30 in, 1.20 out, per 1M). DeepSeek's balance endpoint answered the renamed key with 200 (no content sent). The gate's comment now names `PLAN_API_KEY` as DeepSeek's.

**DECLARED CHANGE (D-440 (6)).** `account_delete.rs`' `rows_for` inserts an `ai_usage` row and a grant for the person, so its every-table checks cover them; `account_export.rs`' every-table test gains the two tables' arms and their rows (made through `db::ai_usage`), plus a new case: the AI rows by month, the grant without its hash, and an account without AI rows exporting only V6.1's four keys.

**Tests.** New: 5 in `config.rs` (off by default; on reads every value; on without the key, cap or a price stops the boot naming it; a bad value stops it with the plan off; `Debug` hides the key), 1 in `db/ai_usage.rs`, 1 in `account_export.rs`, 2 in `ai_cap.rs` (the month's spend added and read; 20 concurrent adds lose nothing).

**Counts.** Rust **948 / 0 / 7**; `cargo test -p offcut-api` 289; Vitest **650**; `pnpm e2e` **57** (the night's one run, decision 8A, on a fresh `pnpm build`).

**Open.** 35, 37 (CP 1), **38 (the rollback)**; 36 closed. Next: P190, after CP 1.

## Entry 49 - 2026-11-12 - P188b: checkpoint 1, the prompt revision, TE-15 on Flash again

**Checkpoint 1 (open item 37, closed).** The founder took all four recommendations: `deepseek-flash` with thinking off; the budget prices 0.30 in / 1.20 out USD per 1M tokens (as `.env` has had since P189); one prompt revision and a 15-call Flash re-read; item-level parsing in P190. Recorded in D-498. P188's acceptance ("the founder's choice in the entry") is met here.

**What changed.** `offcut-plan/src/prompt.rs`: the finished-short and zoom paragraphs ask for fewer zooms, each covering only its claim's words, and state the 1.5 s gap between zooms; two new paragraphs, on pointing at words (a one-word item anchored `{"start": w, "end": w + 1}`; a number's range exactly the number and its unit) and on the event zone the four event kinds share (1.5 s hold). Their numbers come from the catalog and `validate` (`EVENT_HOLD_MS` is now `pub(crate)` for it). `catalog.rs`: `punch_in`'s purpose says `push` covers "the few words that build to it". The prompt's unit test pins the new lines. **Snapshot changed:** `catalog_snapshot__system_prompt@v2.snap`, read and accepted (it is P186's own; nothing ships on `@v2` yet). The `@v2` output schema and user message are unchanged.

**Every real call (D-500's request).** 2026-11-12 07:16-07:17 UTC, peak hours. Sent: the revised `@v2` system prompt with the `@v2` schema as text, and the `@v2` user message of `a01` and `w01`-`w14`; never `a02`. 15 calls to `deepseek-flash`, all HTTP 200 and `finish_reason: stop`, no thinking tokens, no retry. Per plan: 2.3-3.6 s, median 5,408 tokens in (4,096 cache hits) and 500 out. About $0.017 at peak prices; the balance, shown to the cent, read $1.87 before and after (two free balance reads).

**Result.** Parse 15/15 first try (P188: 13/15). Zoom drops 12 → 1, anchor drops 6 → 0. Median drops 16.7% → **14.3%**, mean 17.8% → 10.9%: **the 10% line still fails on the median.** Seven of the eight number drops left take one word past the number (`$12 a`, `$60 an`, `3 sets of`, `10 pm`). Not acted on, as only one revision was approved: a second line on where a number's range ends, or a trailing-word trim in `validate`. The table and the drops are in `experiments.md`; the 15 annotated plans in `~/v6.2-review/p188b/plans/` (outside git).

**Counts.** `cargo test -p offcut-plan --all-features` green (75). Rust and Vitest otherwise unchanged: 948 / 0 / 7, 650.

**Open.** 35, **38 (the rollback)**; 37 closed. Next: P190.

## Entry 50 - 2026-11-12 - P190: the provider and the DeepSeek adapter

**What changed.** `server/src/plan/` (new, `pub mod plan` in `lib.rs`):
- `provider.rs`: `PlanProvider` (`enabled`, `complete`), `ProviderRequest { system, user, schema }`, `ProviderOutput { text, usage, model }` with `Usage { input_tokens, cached_input_tokens, output_tokens }`, `PlanProviderError` (`Unavailable`, `Timeout`, `Blocked(Usage)`), and `UnconfiguredPlanProvider`. No error holds provider text; `ProviderOutput`'s `Debug` shows the text's length only.
- `deepseek.rs`, the only file that names the provider: D-500's request exactly (the system prompt, then `SCHEMA_LEAD` and the compact schema; `thinking` disabled, `json_object`, temperature 0.2, `max_tokens` 8000; bearer key). `PLAN_UPSTREAM_TIMEOUT` = 15 s (D-498). Any non-2xx (429 never retried, D-459), a body that is not the answer, no choice, or no usage → `Unavailable`; a timeout → `Timeout`; a `finish_reason` other than `stop` or `length` → `Blocked` with its usage, since it was billed. A blank or cut answer returns as text for the parse to refuse. Logs carry `kind` and `status` only.
- `parse.rs`, **checkpoint 1's item-level parsing**: `parse_plan(text, source)` sets `format`, `catalog` and `source` itself (D-457, D-460), reads the plan outside `items` strictly, then each item alone. An unreadable item is left out and counted; the rest stands. A blank, non-JSON or non-plan answer is a `ParseFailure`: its `retry_note()` gives the parser's message to the model for the one retry (D-460); its `Debug` and `Display` show the kind alone.

`server/Cargo.toml` gains `offcut-plan` with `prompt` (D-458). `check-file-tree.mjs` allows the edge. `cargo deny check bans` is ok: `offcut-plan` is already a wrapper of the `offcut-text` ban. TS §5 gains the rows for `deepseek.rs`, `parse.rs`, `deepseek_adapter.rs` and `fixtures/deepseek/`; `provider.rs`'s row is corrected. TS §7 notes the new edge.

**Fixtures (`server/tests/fixtures/deepseek/`, no key or account identifier).** All are real; `id`, `system_fingerprint` and the request id are redacted:
- two answers on `a01`: Flash from P188b and Pro from P188;
- the recorded request, with the texts cut to their lengths;
- the 400 that refused `json_schema` (P183b);
- three first answers from P188 that each named one value outside the 72: the emoji `cat`, `lock` used as an emoji, and the icon `cloud`.

**Tests.**
- `deepseek_adapter.rs`, 7 tests, no real call:
  - both recorded answers read with their exact token counts and parse whole;
  - the three one-bad-name answers fail whole under serde, as in P188, but parse item by item with one item left out each;
  - the request matches the recorded one field for field, and the system message is the same 16,159 characters P188b sent;
  - 400, 401, 402, 429, 500 and 503 all map to `Unavailable`, with one request per call;
  - malformed JSON and no choice map to `Unavailable`, a blocked answer to `Blocked` with its usage, a stall to `Timeout`;
  - a blank answer comes back with its usage, and the parse refuses it as `Blank`;
  - nothing listening maps to `Unavailable`;
  - a captured log holds none of the model's text, the error body, the user message, the prompt or the key.
- 9 unit tests: 2 in `provider.rs`, 3 in `deepseek.rs`, 4 in `parse.rs`.

**Differs from the plan.** The Gemini names read as DeepSeek (D-500). `parse.rs` is new (CP 1). The timeout is D-498's 15 s, not the 25 s that D-500's note repeats from TS §40.7 (recorded in D-500). `ProviderOutput` carries a `Usage` with the cache hits, rather than D-458's two token fields.

**Found.** On Windows, a connection to a closed local port takes about 2 s to be refused. A 2 s timeout races it and reads as `Timeout`, so the "nothing listening" case waits 10 s. `groq_adapter.rs` passes only because it maps both outcomes to one error.

**Counts.** `cargo test -p offcut-api` **305** (289 + 16), with `.env` loaded for `DATABASE_URL`. Rust **964 / 0 / 7** by count (948 + the 16 new): only `offcut-api` changed, and only `offcut-api` and `offcut-plan` were re-run. Vitest 650, unchanged: no web change, not re-run. `clippy -D warnings`, `fmt` and the gate are clean.

**Open.** 35, **38 (the rollback; the founder's yes still due before P212)**. Next: P191 (the route, quotas, the cap; push 1).

## Entry 51 - 2026-11-12 - P189b: the rollback across the migration (open item 38)

**The founder's answer.** Yes to all of open item 38's fix, including the gap found while explaining it: going back to V6.2 after a rollback would rerun `0002` over its own tables. Open item 38 is closed.

**What changed.**
- `db::migrate` sets `ignore_missing(true)`, so this build ignores a version it does not know. A rollback from a later release to V6.2 then boots.
- `0002_ai_usage.sql` creates its three tables `IF NOT EXISTS`. Its checksum changes, which is safe because no deployed database has it yet.
- §14.4 gains the one step for V6.1: `DELETE FROM _sqlx_migrations WHERE version = 2` before V6.1 boots. The tables and their rows stay, unused.
- `migration_rollback.rs` is new, with its TS §5 row.

**Tests (`migration_rollback.rs`, 2).**
1. On a database V6.2 migrated, V6.1's migrator (`0001` alone, as its binary embeds it) is refused with `VersionMissing(2)`. After the step it runs. V6.2's migration then runs again, `ai_spend`'s row is kept, and versions 1 and 2 are recorded.
2. A version 3 recorded by a later release is ignored.

**Found.** sqlx 0.9 returns `VersionMissing` while still holding its advisory lock, on the connection the pool keeps. In production the refused binary exits, which frees the lock. In a test that goes on, the next migration waits forever: the first run hung and was stopped. The test's V6.1 migrator now takes no lock. The hung run left one `offcut_test_*` database behind; it was dropped.

**The local development database** recorded `0002` with its old checksum and would have refused the new file. It was repaired with §14.4's own step: the row deleted, then `sqlx migrate run --ignore-missing`. `0002` ran again over its three tables, with the new checksum.

**Counts.** `cargo test -p offcut-api` 307 (305 + 2). Rust 966 / 0 / 7 by count.

**Open.** 35. Next: P188c (the founder's yes to a second prompt fix), then P191.

## Entry 52 - 2026-11-12 - P188c: where a number's range ends

**The founder's answer.** Yes to the second prompt fix P188b offered (about $0.02).

**What changed.** `offcut-plan/src/prompt.rs`'s pointing paragraph now says where a number's range starts and ends. It starts on the number and ends on the number or on the one unit word just after it (hours, percent, dollars, users), never on `a`, `an`, `of`, `per` or `pm`. Both sides of a from-to are numbers the speaker says. **Snapshot changed:** `catalog_snapshot__system_prompt@v2.snap`, read and accepted; nothing ships on `@v2` yet.

**Every real call (D-500's request).** 2026-11-12 08:03-08:04 UTC, peak hours: 16 calls to `deepseek-flash` on `a01` and `w01`-`w14`, never `a02`. All were HTTP 200 and `stop`, with no thinking tokens. One was a parse retry: `w14`'s first answer named `lock` as an emoji. The calls cost about $0.016 at peak prices; the balance read $1.85 before and after (two free balance reads).

**Result: TE-15 passes on `deepseek-flash`.** Median item drops **0.0%** (mean 8.5%; P188b: 14.3%, 10.9%). Parse after one retry 15/15, p90 3.3 s. No zoom was dropped. Of the 9 drops left, 5 are from-tos whose sides still end on `a` or `an`, 2 are numbers that do not resolve (`3 sets`, `Version 2`), and 2 are icons over numbers. No further revision is proposed. The table is in `experiments.md`; the plans are in `~/v6.2-review/p188c/plans/` (outside git).

**Counts.** `cargo test -p offcut-plan --all-features` green (75). Rust 966 / 0 / 7 by count, unchanged.

**Open.** 35. Next: P191.
## Entry 53 - 2026-11-12 - P191: the route, quotas and the cap

**What changed.**
- `offcut-api-types/src/plan.rs`: `PlanRequest`, `PlanWord` and `PlanResponse` (§7.1), each `deny_unknown_fields`. `ApiErrorCode` gains `plan_quota`, `plan_catalog`, `plan_unavailable` and `plan_invalid`, placed before `internal`. `web/src/gen/api.ts` was regenerated, and `web/src/net/http.ts`' table of codes gains the four (the type requires it).
- `server/src/plan/route.rs`: `POST /api/v1/plan` in §7.2's order (D-460 as read). The `PlanIp` layer and the 64 kB limit come first. The bearer is checked before the body, so a request without one is 401 even when its body is not JSON. Then `PlanUser`, the body, the catalog (409), the switch and the month's spend (502), the person's row (401), the quota (429) and the transcript (400). Then the provider, within 18 s for the whole request, and one parse retry with the parse error appended, made only with 4 s left. The answer is refused over 32 kB, a success is counted, and one log line of counts is written.
- `plan/quota.rs`: Free 40 a month; Creator logs above 1,000 and stops at 3,000; the tier comes from `plan_now`.
- `plan/spend.rs`: `SpendCap` prices each call at the cache-miss price, rounded up, charges blocked answers too, logs one 80% line a month, and refuses at 100%.
- `plan/mod.rs`'s `PlanState` joins `AppState`. `main.rs` builds `DeepseekProvider` when `PLAN_ENABLED=true` and `UnconfiguredPlanProvider` otherwise.
- `rate_limit.rs`: `PlanIp` and `PlanUser`, each 10 a minute.
- `error.rs`: the five plan errors; a timeout is 504 with `plan_unavailable`.
- `db/users.rs`: `exists`, with its query added to `server/.sqlx/`.
- TS §5 rows for `offcut-api-types/src/plan.rs` and `server/tests/common/plan.rs`. `/healthz` is unchanged.

**Tests.**
- `plan_route.rs` (14): the plan as the model wrote it, with the server's source, counted and charged, and the system and user messages checked; the source set whatever the model claimed (catalog 1, the rules); no bearer is 401 before the body, with nothing sent, counted or spent; an unknown field, another catalog and a tab in a word are each refused before the provider; the switch off; a deleted account with a live token; the Free 41st, with last month's 40 not counting; a Creator's 3,001st; one parse retry with the error in the second message, counted once and charged twice; two bad answers are `plan_invalid`, charged and not counted; an unknown emoji leaves its item out with no retry; unavailable is 502, timeout 504, blocked 502 and charged, none retried; over 32 kB is `plan_invalid` and not counted; ten a minute per person across addresses, and ten per address before any bearer.
- `ai_cap.rs` (+1): at the cap the 4th call is refused and not sent; last month's full spend does not close this month.
- `ai_quota.rs` (2, new): only a plan that came back is counted; each month and each person counts alone.
- `log_redaction.rs`: the plan case. A word of the request, the model's text and a parse error quoting it never appear in the log; the line shows `retried` and both calls' tokens; the 80% line appears exactly once.
- `no_media_routes.rs`: `/plan` is in `READ_BODY`, so it is refused over 64 kB and with each media type.
- Unit tests (9): `route.rs` 3 (the transcript checks, the buckets), `quota.rs` 2, `spend.rs` 2 (cost, once a month), `error.rs` 1 (the plan errors beside the table), `rate_limit.rs` 1 (the plan groups beside the table). `offcut-api-types` gains 1 (`plan.rs`).

**DECLARED CHANGES (D-440 as read).** None of these deletes an assertion.
- (7) needed no edit: a test beside the table, as V6.1 did.
- (14) `errors.rs`: 14 codes → 18, and the test's name.
- (15) `lib.rs`' TypeScript test: 43 → 46 names, with four imports added.
- (16) `no_media_routes.rs`' `READ_BODY` gains `/plan`.
- (17) `log_redaction.rs` gains the plan block.

**Found, and fixed here: P188c broke a P190 test.** `deepseek_adapter.rs` pins the system message to the recorded request's length. P188c lengthened the prompt, and P188c was committed after only `offcut-plan`'s tests, so `the_request_is_the_one_recorded` failed from `031a9ec` until this commit. Its recorded request is now P188c's (16,366 characters).

**Found.**
1. A thread-local log subscriber missed the 80% line when its test ran beside others, though it passed alone (tracing's callsite cache). The check moved into `log_redaction.rs`, whose subscriber is the process's.
2. The local `.env` cannot boot the full server: `MAIL_FROM` is not an address, and `BILLING_WEBHOOK_SECRET` lacks `whsec_`. Both are 14-character placeholders. The real call ran with stand-ins for those two, for that process only. `.env` was not changed.
3. §14.2's deploy check expected `E_PLAN_UNAVAILABLE` for a bare request; with D-494 it is 401 first. Corrected in the plan.

**The one real local call (F-9, step 4).**
- 2026-11-12 08:23:31 UTC, peak hours. The real server on `offcut_dev` with `PLAN_ENABLED=true` (that process only) and DeepSeek's key.
- A throwaway user, deleted after (its `ai_usage` row went with it), and an access token signed in-process with the local key, never printed.
- The body was `a01`'s `PlanRequest` (157 words, 17 sentences, 11.6 kB, the repository's script).
- **Result:** HTTP 200 in 3.8 s (provider bucket `lt5`); 9 items: 2 numbers, 3 zooms, 1 from-to, 1 list, 1 icon, 1 emphasis. Source `deepseek` / `deepseek-flash`, catalog 2, `plans_remaining` 39; a hook, a caption and 6 hashtags; counted once.
- The log line: `{"message":"plan","kind":"ok","provider_s_bucket":"lt5","input_tokens":7303,"cached_input_tokens":7168,"output_tokens":668,"retried":false,"items":9,"items_skipped":0}`, inside the request's span (route, hashed user). No word of the transcript appears anywhere in the server's log.
- The balance read $1.83 before and after (one call, about $0.003).

**Counts.** Tier 3's server and Rust parts, run in full: `pnpm test` with `.env` loaded gives **Rust 993 / 0 / 7** (966 + 27: 26 in `offcut-api`, now 333, and 1 in `offcut-api-types`, now 32) and **Vitest 650**. `pnpm check` is clean (clippy on the workspace, cargo-deny, eslint, both `tsc`, the file tree, gen-clean, copy codes). The golden frames pass, 19. Browser e2e and `pnpm fixtures` were not run (no client change but the four codes; P192 runs the client).

**Push 1.** `v6.2-build` pushed after this commit (not waited on, as the prompt says).

**Open.** 35. Known issues 4 and 5 (P192, P212). Next: P192.

## Entry 54 - 2026-11-12 - P192: flags, the request, the store

**What changed.**
- `config/features.ts`: `ai_plan` and `motion`, both default off (D-443). `featureFlags`' one-line return of three flags becomes a return of five, the one removed line Step 0.4 allows; `scripts/v62-gate.sh` gains its allow-list pattern. `vite.config.ts` is unchanged: its define writes whatever `featureFlags` returns.
- `package.json`'s `build:e2e:flags` and `ci.yml`'s `dist-flags/` step: `long_video,high_res,ai_plan,motion` (D-444). Nothing reads the two new flags yet, so `dist-flags/` behaves as before.
- `net/api-client.ts` (additions only): `PLAN_CLIENT_TIMEOUT_MS = 20_000` and `requestPlan(body, signal)`, through `authed` (one refresh on a 401), **one attempt**, 20 s.
- `usecases/request-plan.ts` (new): `planFor({ transcript, prosody, duration, switchOn, signal })` → `{ source: "model", plan, plansRemaining }` or `{ source: "rules", why }` (D-466).
  - `ai_plan` off or the switch off → `off`; not signed in → `signed_out`; offline → `offline`. Each at once, with no request.
  - Otherwise one `POST /plan` and a 20 s timer over the whole request; the request is aborted when the timer wins.
  - Codes map as D-466's note says. It never throws.
  - `planRequestOf` builds the body from the transcript as heard and the prosody: four fields, nothing the person typed.
  - No caller yet (P193).
- `persistence/schema.ts` (additions): `PLANS_STRUCTURE_VERSION = 3`, `PLAN_STORES`, `PlanRecord { plan, source: "model" | "rules", requestedAt, catalog }`, `OffcutPlansDb`. `DB_STRUCTURE_VERSION` stays 2.
- `persistence/db.ts` (additions): upgrade 3 makes `plans`; `openPlansDb()` copies `openSourcesDb`: asks for 3, opens a newer database as it is, closes itself when another tab upgrades.
- `persistence/plans-repo.ts` (new): `put`, `get` (a newer `schemaVersion` is absent and removed), `clear`; failures are `OpfsError`.
- TS §5: rows for the four new files; `features.ts`' row says five flags; `plans-repo.ts`' row loses "its op log" (D-469 has none).

**Known issue 4 (closed).** `requestPlan` uses `retry: "none"`, as `transcribeAudio` does. A 502 or 504 `plan_unavailable` and a 502 `plan_invalid` come back on the first answer with their code, so `planFor` reads them as `unavailable` and `invalid` at once. A proxy's 502 to 504 with no body (an API still waking) is one attempt too, read as `unavailable`: the plan never waits for a cold start, and the clip goes on with the rules plan. The other fix (two new `ErrorCode`s in `PROVIDER_FAILURES`) was not taken: it would change `offcut-types`, the generated files and `http.ts` for no gain. A check: with `retry: "cold-start"` put back for a moment, 5 of the new cases failed.

**Tests.**
- `request-plan.test.ts` (29, new):
  - off by the flag, off by the switch, four signed-out states, offline: each with no request;
  - the model's plan, and a Creator's without a count;
  - 12 failures, each to its outcome;
  - a 200 without a plan is `invalid`; a client that throws, at once or later, is `unavailable`;
  - a caller's cancel reaches the request;
  - no answer by 20 s is `timeout`, with the request aborted (not at 19.999 s); an answer at 19.999 s is used and no timer is left;
  - the body field for field; word edits in the clip store never reach it; a missing prosody entry reads as 0.
- `plans-repo.test.ts` (9, new): the real `db.ts` and `plans-repo.ts` over an in-memory `openDB` that keeps IndexedDB's version rules (no npm package added, §3.1):
  - **1 → 3 and 2 → 3 keep every record**, compared store by store, and the clip path and long path read theirs after;
  - **the clip path still opens version 1 and the long path 2**, neither making `plans`;
  - a new page's clip path on a version-3 database asks for 1, is refused and opens it as it is; a database at 4 opens as it is;
  - records, the newer-`schemaVersion` rule, the sweep, `OpfsError` quota and io;
  - only `db.ts` and `plans-repo.ts` name `openPlansDb` (D-469).
  - Two changes to `db.ts`, each tried for a moment, failed 7 and 4 of these.
- `api-client.test.ts` (+7, new cases only): the body once as JSON with the token and one refresh; 502 `plan_unavailable`, 504 `plan_unavailable` and 502 `plan_invalid` each one attempt; a proxy's 503 one attempt; a 401 after the refresh is `E_AUTH_SESSION_EXPIRED` with no third attempt; the attempt may take 20 s.
- `features.test.ts`: one new case (the four names on, each new flag alone, a name in both lists).

**Real browser (once, not committed).** The Vite dev server and installed Chrome, through the real `db.ts` and `plans-repo.ts`:
- 1 → 3: 8 stores → 12, version 3, with the clip, transcript, edits and `meta` records read back;
- 2 → 3: 11 → 12, with the source and window records read back too;
- in both, a reloaded page's clip path read the version-3 database.

**DECLARED CHANGE (D-440 (18), as read).** `features.test.ts`' two cases that compare the whole flag object gain `ai_plan: false, motion: false`; every old key and value is kept, and no assertion is deleted. `api-client.test.ts` gains new cases only.

**Differs from the plan.**
- The timer is 20 s (D-466, D-498), not §8.1's or TS §40.7's 30 s; TS's flow line still says 30 s, for P212's copy-back.
- `ci.yml` changed as well as `package.json`, since CI builds `dist-flags/` with its own list.
- `planFor` takes the switch as an input (P193 reads it).

**Found.**
1. Chrome's headless shell is not installed for Playwright here; the check used installed Chrome (`channel: "chrome"`), as the e2e suites do.
2. Opening 1 → 3 also makes the three source stores, empty, in a build with `long_video` off (D-469's note).
3. Two things for P193, as known issue 6: the clip sweep must clear `plans`, and a caller's cancel must not be reported.

**Counts.** Vitest **696** (650 + 46: 29 + 9 + 7 + 1). Rust 993 / 0 / 7 by count, unchanged: no crate or server file changed (`pnpm check`'s clippy covered the workspace). `pnpm check` is clean (clippy, cargo-deny, eslint, both `tsc`, the file tree, gen-clean, copy codes). `pnpm build`'s bundle has `cloud_transcribe:!0,long_video:!1,high_res:!1,ai_plan:!1,motion:!1` (in the page's `index-*.js`). The gate prints `gate: ok`. Browser e2e was not run: no page reads the new flags or calls the new code yet (P193, P194).

**Open.** 35. Known issues 5 and 6 (P212, P193). Not pushed (push 2 is P197). Next: P193 (the pipeline chooses the plan).

## Entry 55 - 2026-11-12 - P193: the pipeline chooses the plan

**First, before any change.** The call-sequence case in `run-pipeline.test.ts`: with `ai_plan` off, the run's calls are exactly today's 15 (`DEVICE_CALLS`), in order, with no `plan_result`, a person signed in and the card on this device. It passed on the unchanged code (30 of 30). After the change it still passes, and the mocks of `request-plan` and `plans-repo` write into the same call list, so any plan call with the flag off would fail it.

**What changed.**
- `usecases/choose-plan.ts` (new):
  - `startPlan` (step 11b): with the switch on, a plan kept for this clip is used with no request; otherwise `planFor`, with whether a request went out and how long it took.
  - `choosePlan` (step 12b):
    - a model's plan that keeps at least one item is used; else the rules plan, with the reason;
    - a plan asked for now is kept for the clip, the rules plan too when the model's could not be used;
    - a fallback other than `off` is set on the clip once (`planFallback`);
    - one `plan_result`.
- `run-pipeline.ts`: 11b starts the plan only with `FEATURES.ai_plan`; 12b waits for it inside `detect_scene`, after the rules plan, then `setScene` once with the plan chosen. One line changed (the rules plan's name), 576 lines.
- The binding: `validate_plan` in `scene_api.rs` (additive): `validate` alone, no session, `{ kept, dropped }` or `{ refused }`. It is wired through `load-render.ts`, the render worker's `validatePlan` and `protocol.ts`' `PlanCheck` (additive).
- `review-update.ts`:
  - a word edit keeps a model's plan, and the scene validates it against the edited words; only a rules plan is made again;
  - `replacePlan` puts a plan in place of the clip's in the update queue.
- `regenerate-plan.ts` (new): asks again, checks, replaces, keeps; any failure changes nothing and returns the reason.
- The settings switch:
  - `META_KEYS.aiPlan` (the gate's allow list gains the one-line `META_KEYS`);
  - `prefs-repo.ts`' `getAiPlanSwitch` and `setAiPlanSwitch` (on unless stored `false`);
  - `state/plan-store.ts` and `usecases/set-ai-plan.ts` (new);
  - `start-app.ts` reads the switch only with the flag on.
- `import-clip.ts`: the sweep clears `plans`, only with the flag on (known issue 6a).
- `clip-store.ts`: `planFallback` and `planFellBack`, as `asrFallback`.
- `plan_result` (D-490):
  - `offcut-api-types` gains `PlanResultSource`, `PlanOutcome`, `LatencyBucket`, `MAX_DROPPED = 99`, the variant and its description;
  - the server bounds `items` (10,000) and each drop count (99);
  - `messages.ts` gains its name;
  - `pnpm gen:types` was run.
- `request-plan.ts`: its three "no request" checks are now `reasonNotToAsk`, exported so the pipeline knows a request went out; `planFor`'s behaviour is unchanged (its 29 tests pass).
- `eslint.config.js`: the edges `run-pipeline → choose-plan`, `choose-plan, regenerate-plan → request-plan`, `regenerate-plan → review-update`.
- TS §5: rows for the six new files.

**Tests.**
- `run-pipeline.test.ts` (+19, new cases only):
  - the call-sequence case;
  - a model plan chosen: asked right after the prosody, checked before the scene, kept, `plan_result` exact;
  - a model plan with some drops still wins, the drops counted by reason;
  - **a fully dropped model plan**: the rules plan as `invalid`, kept, its drops counted;
  - a newer catalog: `catalog`;
  - **each fallback** (7): quota, unavailable, invalid, timeout, offline, catalog, signed out (signed out keeps nothing and has no latency);
  - the switch off: no stored read, nothing kept, no line;
  - **restore makes no request** (3): a kept model plan used and checked with no request and no second `plan_result`; a kept rules plan, no request and no check; a kept plan that no longer keeps an item gives the rules plan, no request;
  - Retry after a failure past the plan asks nothing;
  - a cancel while the plan is awaited ends `accepted`, with no scene, nothing kept and nothing reported;
  - a word edit on a model's plan keeps it (`redetectSentence`, `setScene`, `editsRepo.put`; no `rulesPlan`).
- `regenerate-plan.test.ts` (16, new): success with the edit kept whole and no history step; 8 request outcomes; every item dropped, newer catalog, another format; a scene that fails; a worker that cannot check; a clip that went; not ready; flag off.
- `set-ai-plan.test.ts` (4, new): on by default and when unreadable; kept under `aiPlan`; a failed write.
- `scene_api.rs` (+2): kept and drops reported without a session; refused whole; a bad word-edit key.
- `analytics.rs` (+1): a fallback without latency; a map key or value off the list is refused.
- `analytics_allowlist.rs` (+1): stored as sent; 100 drops and 10,001 items refused; at the caps accepted.
- Breaking the code on purpose:
  - each of four changes failed the new cases: a fully dropped plan used (1), no stored read (4), the flag ignored (13, the call-sequence case among them), a word edit making the rules plan (1);
  - removing `regeneratePlan`'s empty-plan guard failed 1.

**DECLARED CHANGES (D-440, as read; none deletes an assertion).**
- (5) `analytics.rs`: 20 → 21 samples, 17 → 20 enum rows.
- (15) `lib.rs`: 46 → 49 names, `DropReason` imported, 21 docs.
- (19) `server/tests/analytics_allowlist.rs`: `one_of_each` gains `plan_result`, 20 → 21 rows, 22 → 23 bodies.

**Differs from the plan.**
- `PipelineStage::Plan` is not added (D-467's note: it widens the web's failure stages; `latency_bucket` measures the wait).
- The plan helpers live in `choose-plan.ts`, not `run-pipeline.ts` (700 lines).
- §8.3's "`restore-session.ts` reads `plansRepo`": that file restores the account; there is no clip restore before V7, so the stored plan is read when a clip's run starts again.
- The interface is P194's (known issue 7).
- No `plan_result` for a reused plan or for "Regenerate plan".

**Found.**
1. `review-update.ts` would have replaced an AI plan with the rules plan on the first word edit, while the store kept the AI one. Fixed here (D-469's note).
2. `run-pipeline.ts` would have reached 709 lines with the helpers inside it.
3. `eslint --fix` removed `as` casts in two `vi.hoisted` objects that gave their fields their types; `tsc` caught it, and the objects now have return types.

**Counts.**
- Vitest **735** (696 + 39: 19 + 16 + 4).
- Rust **997 / 0 / 7** by count (993 + 4): `offcut-wasm-render` 11, `offcut-api-types` 33, and `offcut-api` 334 run in full with `.env` loaded.
- `pnpm check` is clean (fmt, clippy on the workspace, cargo-deny, eslint, both `tsc`, the file tree, gen-clean, copy codes). The gate prints `gate: ok`.
- `landing.spec.ts` on a fresh `pnpm build:e2e`: 30 passed. Its table test counts the events against the generated list, so it checked the new `plan_result` row.
- No media suite was run: with the flag off the run's calls are unchanged.

**Open.** 35 (the privacy page and settings must name DeepSeek before `ai_plan` goes on). Known issues 5 and 7 (P212, P194). Not pushed (push 2 is P197). Next: P194.

## Entry 56 - 2026-11-12 - P194: the list, the text extras, the copy

**What changed.**
- **Copy:**
  - `copy/plan.ts` gains `planCopy` with §12's drafts, DeepSeek in place of Gemini (D-500);
  - `fallbackLine` and `regenerateLine` choose the line for a reason;
  - the Enhance and Glow drafts wait there for P201 and P208;
  - `messages.ts` gains the import and one key, `plan` (683 lines).
- **The visuals list** (`PlanItemList.tsx`):
  - the five kinds get their own Lucide 1.61.0 icons in `icons.tsx` (highlighter, shapes, zoom-in, smile, heading; with copy and refresh-cw for the buttons);
  - "Regenerate plan" sits under the list, also under an empty one, with `ai_plan` and the switch on. It is disabled while an export runs or a change is applied. A plan that changes nothing gives one toast with the reason.
- **`TextExtrasPanel.tsx`** (new): "Text for your post" under the visuals. The hook, the post caption and the hashtags (as one line) each have Copy, which turns to "Copied" for 2 s and is announced to a screen reader. It shows only extras that passed, and nothing on a rules plan.
- **The extras that passed reach the page.** `validate_plan` answers `extras` (D-454's note). The clip store holds `planExtras`, set where a model's plan is used: the pipeline, a stored plan, regenerate. A run again starts without them.
- **The fallback toast:** `usePlanFallbackToast` beside the cloud's, in `Stage`, once a run. Signed out, it says that signing in gives an AI-planned edit (D-494).
- **The settings page, with the flag on only:**
  - the "AI edit plan" switch and its line;
  - a row of "What leaves your device" after the sound's (open item 35's wording, a draft for CP 3).
  - With the flag off the page and its table are as before.
- **Dev hooks:** `flags`, `fakePlan` (a model's plan with one item of each new kind and its extras, on the list only, the scene not rebuilt) and `fakePlanFallback`.
- **`screens.spec.ts`:** one new test, skipped unless the build has `ai_plan`.
- **TS §5:** rows for `TextExtrasPanel.tsx` and `copy/plan.test.ts`; `PlanItemList.tsx`' row.

**Captures** (`OFFCUT_FEATURES_ON=ai_plan pnpm screens --grep "V6.2"`, development build, D1). 14 files in `~/v6.2-review/ui/`, each at 1280 x 800 and 1920 x 1080:
- `plan-visuals`: the list with the five kinds, the signed-out toast of the real run;
- `plan-text-extras`;
- `plan-copied`;
- `plan-fallback-quota`;
- `plan-regenerate-signed-out`;
- `settings-ai-plan-on`, `settings-ai-plan-off`.

The real run, signed out, sent no request and showed the sign-in line. Copy put the hook on the clipboard (read back). The switch off was kept across a reload.

**axe.** No serious or critical violation (the suites' `axe` helper) on each of the 7 states, at both widths.

**Tests.**
- Vitest (+9):
  - `run-pipeline.test.ts` +5: a model plan's extras reach the clip; none when every item is dropped, none after a failed request; a stored plan brings them back with no request; a run again starts without them;
  - `regenerate-plan.test.ts` +1: new extras replace the old, and a failure keeps them;
  - `copy/plan.test.ts` (3, new): each fallback's and regeneration's line; the settings line names DeepSeek and China and promises no keeping or training.
- `scene_api.rs` +1: the extras that passed, a bad hashtag left out.
- Removing the pipeline's `setPlanExtras` for a moment failed 1.
- `review-edit.spec.ts`, unchanged: 18 passed on a fresh keyed `pnpm build:e2e` (`dist/`, `ai_plan:!1`).
- `landing.spec.ts`: 30 passed on the same build (the settings table, flag off).

**Declared.**
- P193's two `validate_plan` tests in `scene_api.rs` (V6.2's own, not of the base) gain the `extras` field in their expected JSON; nothing removed.
- No test of the base changed.
- `screens.spec.ts` gains one test; its existing tests are unchanged.

**Differs from the plan.**
- §12's Gemini line reads DeepSeek.
- Three regeneration lines and the settings row are new drafts (§12's as-read note).
- `plan.processing` is not shown (known issue 8).
- The captures need a flag-on development build, as the fake API has no `/plan` until P210; the model's plan is put on the list by a dev hook.

**Found.**
1. The page had no way to know which text extras passed. Fixed through `validate_plan`.
2. `pnpm screens` writes its development build into `dist/`, so `dist/` must be built again (`pnpm build:e2e`) before a media suite.

**Counts.**
- Vitest **744** (735 + 9).
- Rust **998 / 0 / 7** by count (997 + 1; `offcut-wasm-render` 12).
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35: the settings line and row are drafted; the privacy policy's own text still needs DeepSeek before `ai_plan` goes on, and its wording is the founder's at CP 3. Known issues 5 and 8 (P212, P210). Not pushed (push 2 is P197). Next: P195 (the images; checkpoint 2b).

## Entry 57 - 2026-11-12 - P195: the image bundle

**Founder's decisions at CP 2b (2026-11-12).**
- **The 72 images are approved as drawn, with no swaps** ("I don't want to swap anything until anything is breaking").
- **160 px, with D-471's size line raised from 600 kB to about 1.0 MB:** "effortless user experience should be prioritized; most customers use 5G and wifi; downloading a few extra MBs might not be as big a deal".
- The sheets they read: `~/v6.2-review/images.png` (all 72 at 1×, emoji on mid-grey, icons on mid-grey and on dark, then all at 48 px), `images-2x.png`, `images-128-vs-160.png`, `images-README.md`.

**What changed.**
- **`scripts/gen-image-bundle.mjs`** (new; `node scripts/gen-image-bundle.mjs`, with `--out` and `--size` for dry runs):
  - reads the names and upstream files from `assets.rs`' variant docs;
  - fetches each at its pin: Fluent Emoji `raw.githubusercontent.com/microsoft/fluentui-emoji/1ffb34c…/assets/<Name>/3D/<name>_3d.png` (the six hand gestures from `Default/`), and `unpkg.com/lucide-static@1.61.0/icons/<name>.svg`;
  - emoji: resized 256 → 160 px in Node, Lanczos-3 on premultiplied colour, written with straight alpha;
  - icons: drawn white by the installed Chrome (Playwright, `channel: "chrome"`, GPU off, network blocked) on Lucide's 24-unit grid, stroke 2;
  - encodes every PNG itself (IHDR, IDAT, IEND only), keeping the smallest of a few filter and zlib settings;
  - downloads go to a fresh temporary folder.
- **`crates/offcut-scene/assets/images/`** (new):
  - `emoji/` (48) and `icons/` (24): 160 × 160 RGBA PNGs, 997,875 bytes;
  - `manifest.json`: per image its set, id, code, key, file, bytes, SHA-256, pinned source, the upstream file's SHA-256 and the licence. A later run fails if a pinned upstream file changed;
  - `LICENSES/fluent-emoji-MIT.txt` and `LICENSES/lucide-ISC.txt` (with Feather's MIT), as shipped.
- **`offcut-scene/src/images.rs`** (new):
  - `ImageSet::embedded()` (`include_bytes!` of each PNG by `ImageKey`, `Clone`), with `get`, `contains`, `iter`, `len` and `SIZE = 160`;
  - `ImageKey::of_emoji` (the code) and `ImageKey::of_icon` (`ICON_BASE` 1000 + the code);
  - `lib.rs` exports it.
- **`web/LICENSES.md`:** two rows for the bundle and Fluent Emoji's MIT text. The bundle's Lucide icons are covered by the Lucide section; eight of them are Feather's.
- **`offcut-scene/Cargo.toml`:** `png` and `sha2` as dev-dependencies only. Both are workspace dependencies already, so `Cargo.lock` gains two lines in the crate's list and no package. `cargo deny check` is clean.
- **Docs:** TS §5 rows (the script, `images.rs`, `assets/images/`, `image_bundle.rs`); "As read (P195)" notes under D-470, D-471 and §3.1.

**Determinism.** Two runs into scratch folders, then a third in place: byte-identical files, icons included (Node 24.19.0, Chrome, D1).

**The render binary (`offcut_render_bg.wasm`, release, `pnpm build:wasm`).**

| Build | Bytes | Growth | Brotli |
|---|---|---|---|
| Before (`67d6247`) | 6,481,347 | | 2,452,729 |
| After, as committed | 6,481,347 | 0 | |
| With every image kept (a temporary reference, not committed): what P196/P197 ship | 7,480,690 | **+999,343** | 3,451,389 |
| The same at 128 px (D-471's fallback, not taken) | 7,220,049 | +738,702 | 3,191,793 |

Nothing in `offcut-wasm-render` uses `ImageSet` until P197, so the linker drops the images today. P183's estimate (10-11 kB an emoji, from Fire) was low: they average 19.7 kB.

**Tests (+7).**
- `images.rs` +3: the keys are the codes and the icons start at the base; one image per name, in key order, the same bytes when asked again; `Debug` shows lengths.
- `tests/image_bundle.rs` (new, 4):
  - the manifest's names equal `EmojiId::NAMES` and `IconId::NAMES` in order (72 in all), with each code and key;
  - each file is a 160 × 160 RGBA PNG, not blank, with its SHA-256;
  - keys and files are distinct, and the embedded bytes of each key hash to the manifest's;
  - each source is pinned and each licence file exists.
- Swapping two names in `images.rs` for a moment failed 1.
- Re-run: `offcut-types` 93 / 0 / 1, `offcut-scene` 102 / 0 / 4, `offcut-render` 25 / 0 / 0 (`golden_frames` 19 passed, no golden touched), `offcut-wasm-render` 12.

**Declared.** No existing test changed. No web code changed, so Vitest was not run.

**Found.**
1. Every transparent pixel is 0, 0, 0, 0. P183 read no dark fringe with straight alpha; P196's `image_basic` reads it on these files (known issue 9).
2. `ImageSet` is not in `SceneInput` yet. P204 adds it where the scene first emits `Image` (§9.2).

**Counts.** Rust **1005 / 0 / 7** by count (998 + 7); Vitest **744**. `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8 and 9 (P212, P210, P196). Not pushed (push 2 is P197). Next: P196 (the renderer draws images).

## Entry 58 - 2026-11-12 - P196: the renderer draws images

**P195 checked again first.** The script, run into a fresh folder, reproduced the committed bundle byte for byte. Its 7 tests pass. The commit holds its 86 files and nothing else.

**What changed.**
- **`vello_backend.rs`:**
  - `decode` reads a bundle PNG into peniko's `ImageData` (`Rgba8`, straight alpha, as the file holds it).
  - `Overlay::set_images` decodes each file once and replaces the set held before; on an error the old set is kept.
  - The overlay's `Image` arm draws with `draw_image`: bilinear (`ImageQuality::Medium`), the command's opacity, scaled into its rect, in list order with the text.
  - A key not held, or a rect or opacity that is not a number, is `Unsupported`, never a blank (§9.2). An empty rect or an opacity of 0 draws nothing.
- **`lib.rs`:** `Renderer::set_images(&ImageSet)`; `render`'s signature is unchanged; `Unsupported`'s doc names the image cases.
- **`composite.rs`:** `video_of` accepts `Image` after the video (D-473, DC-8's V6.2 part). `Compositor::draw` and `video_pass.rs` are untouched.
- **`Cargo.toml`:** `png` becomes a normal dependency of `offcut-render` (D-472, §3.1), and its dev-dependency line goes. No package is added; `cargo deny check` is clean.
- **Docs:**
  - TS §5 rows (`vello_backend.rs`, `image_draw.rs`, `fixtures/golden/`);
  - "As read (P196)" under D-472 and D-473;
  - TE-30's P196 read in `experiments.md`.

**Differs from the plan.** Nothing is premultiplied at decode (the prompt and §9.2 say "premultiply"). D-472's P183 note holds: Vello 0.11's shader premultiplies each texel before it filters, and an 8-bit premultiply would lose colour at soft edges. The pixel test proves the result, and marking the pixels premultiplied fails it by 127 levels.

**Tests (+7).**
- `vello_backend.rs` +3: a bundle file decodes to its straight-alpha pixels; a file that is not an RGBA PNG is refused; an image is scaled into its rect, then moved.
- `tests/image_draw.rs` (new, 3, WARP):
  - every pixel of an emoji at 1x is its file blended over grey (worst 0.50 of a level), and at opacity 0.5 (worst 0.74);
  - a white icon at 0.5x, 1.37x and 1.5x between pixels has soft edges and no dark fringe (known issue 9, closed);
  - a key not held is `Unsupported`: before any set, between the sets, past the icons, after an empty set. A NaN rect is `Unsupported`; an empty rect draws nothing.
- `golden_frames.rs` +1, **`image_basic`**:
  - three emoji at 0.5x, 1x and 1.5x (the last between pixels, over the disc), one at opacity 0.5, one across the right edge, a white icon, and a half-dark rectangle over one emoji (list order);
  - written once on WARP, read at 200%: clean edges, no rim, the cut at the edge, the rectangle over the emoji.

**Declared.**
- D-440 (3): in `composite.rs`' `a_list_outside_v4s_rule_is_unsupported`, the case "an image" (`[video, image]`, `Unsupported`) is replaced by "an image before the video" and "an image and no video", both still `Unsupported`. `a_scenes_list_is_drawn_with_its_video` gains `[video, text, image, pop]`, drawn.
- `golden_frames.rs` gains one line in `golden()`, so every golden is drawn with the bundle held, plus two `use` lines and the new test. No line is removed.

**Every old frame unchanged.** All 16 old goldens read SSIM **1.0000** with the images held; parity 0.9996, 0.9997, 0.9998. Rewriting every golden to compare bytes:
- 14 come out byte-identical;
- `tech_list` has the same pixels with different PNG bytes (an older encoder);
- `bold_number` differs in 0 to 2 pixels by 1 level from run to run. It does so **with and without P196** over five draws, so it is WARP's own variation, which the SSIM line allows.

All restored; no golden of the base is modified.

**Render binary.** 6,481,347 → **6,484,358** bytes (+3,011): the image arm makes Vello's image path reachable. The decoder and the 1.0 MB of images arrive with P197's `set_images` call.

**Counts.**
- Rust **1012 / 0 / 7** by count (1005 + 7). `offcut-render` 32 (9 + 3 + 20); `offcut-wasm-render` 12 and `offcut-scene` 102 / 0 / 4, both re-run.
- Vitest **744** (no web code).
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5 and 8 (P212, P210); 9 closed. Not pushed (push 2 is P197, waited on: CI's lavapipe must pass `image_basic`). Next: P197 (images in the browser, TE-30).

## Entry 59 - 2026-11-12 - P197: images in the browser, TE-30; push 2

**What changed.**
- **`offcut-render/src/check.rs`** (new, `pub mod check`): TE-30's frame defined once, the goldens' synthetic source (`pattern`) and `image_basic`'s list. `golden_frames.rs` asserts both equal its own:
  - `image_basic` gains `assert_eq!(list, check::image_basic())`;
  - a new test compares the two patterns at 1080 × 1920 and 1920 × 1080, and the canvas size.
- **The binding:**
  - `session.rs` (additive only): `attach_canvas` hands `ImageSet::embedded()` to the renderer when it makes it; a later canvas keeps them. `render_error_value` is added for the check.
  - `check_api.rs` (new): `check_source()` and `draw_image_check(canvas, frame)`. The second uses a renderer of its own with the images held, kept alive until the page has read the canvas, and gives `decode_ms()`.
- **The worker passes nothing** (the prompt says it passes the images). The images are in the WASM (D-471), so the binding hands them over itself ("As read (P197)" under D-474).
- **Web:**
  - `protocol.ts` (additive): `devImageCheck` and `ImageCheckResult`;
  - `render.worker.ts` serves it only when `DEV_FAULTS` holds;
  - `workers/render/image-check.ts` (new): a `VideoFrame` of the source (`RGBA`), the draw, and the canvas read back through an `ImageBitmap`;
  - `load-render.ts`: `checkSource`, `drawImageCheck`;
  - `usecases/dev-faults.ts`: `imageCheck`;
  - `ui/dev-hooks.ts`: `__offcutDev.imageCheck()`.
- **`tests-e2e/image-parity.spec.ts`** (new, in `MEDIA_SUITES`; no `@no-gpu` case, so D1 only) and **`helpers/ssim.ts`** (new): a line-for-line copy of `ssim.rs`, which gives Rust's numbers to 10 decimals on three golden pairs. The browser's frame is kept in `web/test-results/image-parity/`.
- **Docs:** TS §5 rows (`check.rs`, `check_api.rs`, `image-check.ts`, `helpers/ssim.ts`, `image-parity.spec.ts`); "As read (P197)" under D-474; TE-30 in `experiments.md`.

**TE-30 (D-474): passes on D1.**
- **SSIM 0.9995** (line 0.98), browser against the WARP golden, on Chrome's WebGPU, Intel "gen-12lp".
- Read by eye at 200%: the same placement, edges, opacity, order and cut as the golden.
- **The 72 images decode in 24 ms**, once per renderer, in the worker. `pipeline-preview`'s "no main-thread task over 100 ms from the drop to ready" passes.

**The render binary.** 6,484,358 → **7,496,980** bytes: +1,012,622 for this prompt, **+1,015,633 against P195's base** (the images, the PNG decoder and the check), the ~1.0 MB the founder approved at CP 2b.

**Production build** (checked in a scratch folder):
- no `__offcutDev`, no `imageCheck`, and none of `image-check.ts`' text;
- what stays is the `devImageCheck` stub, which refuses (`NoHandler`), and the two loader wrappers (about 100 bytes);
- the WASM carries `check_api`, a few kB.

**Tests.**
- **Tier 3:**
  - `pnpm check` clean;
  - `pnpm fixtures` up to date;
  - `pnpm test`: Rust **1013 / 0 / 7** (the workspace, run), Vitest **744**;
  - `pnpm e2e --workers=4`: **57**;
  - `golden_frames` 21 (+1).
- **Media, on a keyed `pnpm build:e2e`:**
  - `image-parity.spec.ts` 1;
  - `pipeline-preview.spec.ts` 15 and `export-creator.spec.ts` 18: every session now decodes the images, and both pass, with the verifier's PASS on the Creator export.

**Declared.**
- `golden_frames.rs` gains lines only.
- `playwright.config.ts`' `MEDIA_SUITES` gains one line.
- `session.rs` and `protocol.ts` gain lines only, as the gate checks.
- No test of the base changed.

**Found.** From the Bash tool, `verifyMp4`'s plain `python` is MSYS2's 3.9 without NumPy, so `export-creator`'s verifier case failed on the first run ("NumPy cannot be imported"). With Python 3.13 first on `PATH` it passed. This is the machine's setup; nothing in the repository is changed.

**Push 2.** Pushed after this commit and waited on. CI's result (`golden_frames` on lavapipe, `image_basic` included) is recorded in the next prompt's entry.

**Open.** 35. Known issues 5 and 8 (P212, P210). Next: P199 with P198 (Bezier easing and the camera drift).

## Entry 60 - 2026-11-12 - P199 (with P198): bezier easing and the camera drift

**P197's push 2, read (CI run 43263410381, head `1f531d5`): green.** Jobs `changes`, `ci` and `e2e-media` succeeded (deploys skipped, as on a branch).
- `golden_frames` on lavapipe (llvmpipe, LLVM 21.1.8): `image_basic` **0.9997**, every golden at least 0.9996, 21 passed. TE-30 passes on both lines.
- gitleaks: 288 commits, no leaks (the bundle's SHA-256s pass).
- The media job: 24 passed and 29 passed (flags). Two `model-download` `@no-gpu` cases passed on their retry: known issue 3, seen again.

**What changed.**
- **Easing first (P198's part).** `easing.rs` gains, below `ease()`:
  - `CubicBezier` and `bezier(c, t)` (Newton's method, bisection where it fails, solved in f64);
  - `STANDARD` (0.4, 0, 0.2, 1), `OUT` (0, 0, 0.2, 1), `IN_OUT` (0.65, 0, 0.35, 1).
  - `Easing` and `ease()` are byte for byte as before (the gate's additive check).
- **`camera.rs`** (new, pure; D-476):
  - `CameraTrack` (`none()`, `scale_at`, `segs`), `CameraSeg`, `build(changes, sentences, duration)`, `for_clip(transcript, map)`;
  - `MAX_SEG_MS = 4,000`, `MIN_SEG_MS = 800`, `DRIFT = 0.05`.
- **`video.rs`** (D-477):
  - `Track` holds the camera and the source frame's size; `src_at(t)` is the crop at a scale of exactly 1.0, else the crop shrunk about its centre and clamped inside the frame;
  - `MAX_TOTAL_ZOOM = 1.35` caps it (the `PunchIn` keys join in P200).
- **`build_scene`** takes `Track::fixed(crop)` with `Enhance.motion` off (today's path) and the camera's track with it on.
- **Docs:**
  - TS §5 rows (`camera.rs`, `easing.rs`, `video.rs`, `tests/camera.rs`, `motion_mid`);
  - "As read (P199)" under D-475, D-476, D-477;
  - TE-31 and TE-30's lavapipe line in `experiments.md`.

**Differs from the plan (the As read notes).**
- `build` takes no `shots` (none exist before V6.5).
- The only change point is the clip's start: the hook's end joins when P205 draws the hook.
- The scale is continuous: each segment starts where the last ended, and a held segment (under 0.8 s) holds that level, not 1.0, so a split inside one shot never jumps.

**Who sees it.** Nobody yet. No web code sets `enhance` until P208's panel, so every build, flags on included, draws `v5()`: Motion off, today's frames.

**Tests (+21).**
- `easing.rs` +5:
  - ends exact, and NaN and outside held;
  - rising over 1,000 points;
  - **known values to 1e-4** at five points per curve, computed apart from the code (bisection to 1e-13 in Python); moving one control point by 0.02 fails it;
  - Newton and bisection agree to 1e-5 (Newton answers more than 900 of 999 points);
  - `IN_OUT` symmetric.
- `video.rs` +5:
  - no drift equals today at every frame of a 60 s clip, `src` bit for bit;
  - a scale of exactly 1.0 gives the crop bit for bit;
  - the zoom is about the centre;
  - the clamp at the frame's edge;
  - the cap.
- `tests/camera.rs` (new, 10):
  - `none()`; no split up to 4 s; the split at the nearest sentence start, repeated, the earlier of two;
  - a long stretch with no start stays whole; changes as bounds;
  - alternation without a jump; the held short segment; the curve and the range; determinism;
  - **the six labeled cases with motion off and on: at every frame, only `Video.src` differs** (inside the crop, smaller by at most the drift), and off is today's.
- `golden_frames.rs` +1, **`motion_mid`**: Clean's NumberReveal with motion on at the middle of the first segment (scale about 1.03, asserted). Written once on WARP, read beside the same instant with motion off: the video zoomed about its centre, the captions and the visual unmoved.

**TE-31: passes** (`experiments.md`).
- 150 frames (5 s at 30 fps) of the drift, drawn on WARP and read to a fraction of a pixel.
- The frame follows the scale to within 0.019 px.
- In 136 of the frames the expected move is over 0.005 px. There each frame moved 0.81 to 1.12 times its expected move (median 1.008), and none stood still then jumped.
- The fastest move is 0.14 output px a frame.

**Every existing frame unchanged.** No snapshot changed. Every old golden reads SSIM 1.0000 on WARP.

**Media (Tier 2):**
- keyed `pnpm build:e2e` and `pnpm build:e2e:flags`;
- `flags-identity.spec.ts` fails at its V6.1 pin of the flags-on database version (2; 3 since P192's `plans` store), **not from this prompt**: known issue 10, for P209 with D-440 (8);
- read with the pin temporarily at 3, the whole case passes (the same records, and the same export from both builds), and the spec file was restored unchanged.

**Render binary.** 7,496,980 → **7,507,007** bytes (+10,027: the curves and the camera).

**Counts.**
- Rust **1034 / 0 / 7** by count (1013 + 21; `offcut-scene` 122, `offcut-render` 34, `offcut-wasm-render` 12 re-run).
- Vitest **744** (no web code).
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8, 10 (P212, P210, P209). Not pushed (push 3 is P206). Next: P200 (`PunchIn`).

## Entry 61 - 2026-11-13 - P200: PunchIn

**What changed.**
- **`events/punch_in.rs`** (new; D-478): `Track { span, scale, motion }`, `layout`, `scale_at`, and a `draw` that adds nothing (as `KeywordPop`'s):
  - `Snap` is at the scale from its first word's program start over its anchors;
  - `Push` rises from 1.0 on `IN_OUT` across them;
  - both release to 1.0 over `ZOOM_RELEASE_MS = 300` on `OUT`;
  - `MILD = 1.12`, `STRONG = 1.25`.
- **`events/mod.rs`:** `EventTrack::PunchIn`, its `kind`, its layout arm (the item's program span) and its `draw` arm. `PunchIn` leaves the "not drawn yet" arm.
- **`video.rs`:** `Track::with_punches` and `Track::scale_at`. The scale is the drift times the strongest zoom at `t` (two zooms never multiply), capped at `MAX_TOTAL_ZOOM = 1.35`, never below 1.0.
- **`lib.rs`:** `video_track` hands the plan's zooms to the video track.
  - Motion off and no zoom: `Track::fixed`, today's path.
  - **The plan's zooms stay with motion off** (§12: "the plan's zooms stay"); the switch is the camera's only.
- **Tests' `common/model.rs`** (new): `with_model_items`, a model's plan of given items validated for a case. It is its own file, so the binaries that do not use it do not warn.
- **Docs:** TS §5 rows (`events/punch_in.rs`, `tests/punch_in.rs`, `common/model.rs`, the goldens); "As read (P200)" under D-478.

**Tests (+14).**
- `punch_in.rs` +5:
  - Mild and Strong;
  - a snap in at its first word, held, released over 300 ms on `OUT`, falling all the way;
  - a push on `IN_OUT`, half way at half time;
  - an empty span only releases;
  - it draws nothing.
- `video.rs` +3:
  - a zoom multiplies the drift, and alone it leaves the crop bit for bit before and after;
  - two zooms whose release and start touch take the stronger, never the product;
  - the product capped at 1.35.
- `tests/punch_in.rs` (new, 4; a model's plan of one Strong zoom on "3,000 users"):
  - a snap held over its anchors and released in 300 ms with motion off, about the centre, at every frame;
  - a push rising across its anchors;
  - **the zoom changes only `Video.src`**, switched off (`event_overrides`) it is gone, and it is one visual moment of the summary;
  - with motion on, the drift times the zoom at every frame, never past the cap.
- `golden_frames.rs` +2:
  - **`punch_snap`** (×1.25 at the middle of its anchors) and **`punch_push`** (×1.125, half way), motion off, the scale asserted before the golden;
  - written once on WARP, read side by side: the video zoomed about its centre, the captions unmoved.

**Declared.** `golden_frames.rs` gains lines only (a module line and the two tests). No test of the base changed. P199's `video.rs` tests are unchanged (`with_punches` is additive).

**Every existing frame unchanged.**
- No snapshot changed. Every old golden reads SSIM 1.0000 on WARP.
- **`punch_in_110.png` is byte for byte its committed file.** The update run's name filter (`punch_`) also matched it: it was rewritten identically, then checked out from git and its hash compared.
- Media: on a keyed `pnpm build:e2e`, `pipeline-preview`'s three preview cases pass.
- No browser flow can draw a `PunchIn` yet: model plans arrive through `/plan`, which the fake API lacks until P210.

**Render binary.** 7,507,007 → **7,507,821** bytes (+814).

**Counts.**
- Rust **1048 / 0 / 7** by count (1034 + 14; `offcut-scene` 134, `offcut-render` 36, `offcut-wasm-render` 12 re-run).
- Vitest **744**.
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8, 10 (P212, P210, P209). Not pushed (push 3 is P206). Next: P201 (Glow and the Glow style).

## Entry 62 - 2026-11-13 - P201: glow and the Glow style

**What changed.**
- **The glow (D-479):**
  - `styles.rs`: `Glow { layers, spread, alpha }` with `reach`, and `StyleSpec.glow`, `None` for Clean, Bold and Mono. Its reach is counted in `decoration_width`/`decoration_height` as a `max` with half the stroke, so a style with none lays out bit for bit as before.
  - `captions_draw.rs`' `draw_glow`, after the shadow and before the words: per layer, the widest first, each word's runs again as glyph runs with a clear fill and a stroke of the word's own colour at `alpha`.
  - `display_list.rs`: `Rgba::with_alpha`, so no colour literal leaves the files `styles_use_theme.rs` allows.
- **The Glow style (D-480):** `StyleId::Glow` appended (`edit.rs`, additive; the default stays Clean).
  - Its spec: Inter 800 at 76 lp as spoken, 2 lines of 14 characters, 3 words, no outline, Clean's drop shadow, the glow (4 strokes of 24, 18, 12 and 6 lp at alpha 41, reaching 12 lp), the spoken word highlighted in the accent, cut in hard, a keyword in `AccentAlt`.
  - Its theme is Clean's. **Each word glows in its own colour:** white words white, the spoken word and the keyword yellow.
- **Web:**
  - the picker's fourth card (`messages.plan.glow`, and `glowLine` in `copy/plan.ts`, a draft for CP 3: "Bright and soft: white words that glow, the keyword in colour.");
  - **the cards in two rows of two** (`panel.module.css`), so each keeps its width;
  - the worker draws four thumbnails (`THUMBNAIL_STYLES`);
  - `pnpm gen:types` (`StyleId` gains `"glow"`);
  - comments in `StylePanel.tsx` and `style-thumbnails.ts`.
- **Docs:** TS §5 rows (`styles.rs`, `captions_draw.rs`, `StylePanel.tsx`); "As read (P201)" under D-479, D-480 and D-440 (20).

**Differs from the plan.**
- `Glow` has no `role` (D-479 named one): the word's own colour is D-480's "keyword in the accent colour with glow" in one rule, with no new theme role.
- `protocol.ts`' doc line still says "three frames" (an additive file; its wording is left).
- The analytics' `style` is the `StyleId` type, so `"glow"` is accepted with no list changed.

**Tests (+8).**
- `edit.rs` +1: Glow serializes as `"glow"`, and the default is Clean.
- `styles.rs` +1: only Glow has a glow; its values; its decoration room (12 lp + the shadow).
- `theme.rs` +1: Glow's theme is Clean's.
- `captions_draw.rs` +2:
  - four strokes a word's run, the widest first (24 to 6), each the word's colour at alpha 41, white and yellow, all before the words;
  - Clean, Bold and Mono draw no glow.
- `layout_safe_area.rs` +1: **Glow over the 31 labeled files at three placements, watermark on: 79,059 frames and 748,344 glow strokes, each box counting its stroke's width; none leaves the safe area or meets the watermark.**
- `display_list_snapshots.rs` +1: Glow with each kind before, during and after: **12 new snapshot files**. `glow_keyword_pop_during` read command by command: the shadow layer, four glow layers, the words, the keyword at 1.25.
- `golden_frames.rs` +1, **`glow_style`**: the KeywordPop input during its pop. Written once on WARP and read beside `clean_keyword` and at 200%: a soft, graded halo with no hard ring; "brutal" yellow on a yellow glow.

**Declared.**
- D-440 (20): `review-edit.spec.ts` case 14 counts four cards, not three (`toHaveCount` and the observer that times them, and its words). The 400 ms budget and every other assertion are unchanged.
- Other test files gain lines only.

**Every existing frame unchanged.** No snapshot of Clean, Bold or Mono changed. Every old golden reads 1.0000. `styles_use_theme.rs` passes with Glow.

**Media** (keyed `pnpm build:e2e`, D1):
- **the four cards came 72 ms after the tab's click** (budget 400);
- `review-edit.spec.ts` 16 and `export-free.spec.ts` 12 passed (30 with the setup), axe clean on the editor.

**Captures** (`pnpm screens`, development build): `~/v6.2-review/ui/style-tab-glow-1280x800.png` and `-1920x1080.png`.
- At 1920 × 1080 the four cards and Highlight numbers fit.
- **At 1280 × 800 the second row's lines and the Highlight numbers switch are below the fold** (the panel scrolls). The layout is the founder's at CP 3.

**Render binary.** 7,507,821 → **7,508,635** bytes (+814).

**Counts.**
- Rust **1056 / 0 / 7** by count (1048 + 8; `offcut-types` 94, `offcut-scene` 140, `offcut-render` 37, `offcut-wasm-render` 12, `offcut-api-types` 33 re-run).
- Vitest **744**.
- `pnpm check` is clean (generated files staged first); the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8, 10 (P212, P210, P209). For CP 3: Glow's card line, and the style cards at 1280 × 800. Not pushed (push 3 is P206). Next: P202 (`Emphasis`).

## Entry 63 - 2026-11-13 - P202: emphasis

**What changed.**
- **`events/emphasis.rs`** (new; D-481): `Track { word, treatment, size, start }`, `layout` (the word from its program start), and a `draw` that adds nothing, as `KeywordPop`'s. `events/mod.rs`: `EventTrack::Emphasis`, its `kind`, layout and `draw` arms; `Emphasis` leaves the "not drawn yet" arm.
- **`lib.rs`:** `build_scene` hands each Emphasis to the captions as a `captions_draw::Mark` in the scene's new `marks` list, beside `Emphasis` (two V4 tests build that struct field by field, so it gains no field). **A word the captions do not show is not marked, has no track and is not counted** (a model's plan is kept on word edits, P193). `frame_at` and `caption_words` read the marks.
- **`captions_draw.rs`** (559 lines above its tests): `Mark`, `mark_at`, `marked_role`, `underline`, `highlight`, `draw_marks`, and `draw_marked`; `draw_with` is `draw_marked` with no mark.
  - **`Colour`:** the word in `Accent`, after the spoken word and a KeywordPop, before a number (D-169's first layer wins).
  - **`Underline`:** a bar in `Accent`, 0.10 em below the baseline, 0.08 em thick, round ends, inside the glyph box.
  - **`Highlight`:** the pill's box at rest (12 x 4 lp, radius 14) in `Accent`, padding shrunk at the safe area's edge; the word in `OnAccent`, with no outline, shadow or glow, spoken or not.
  - Order: panel, shadow, glow, **underlines and highlights**, pill, words, cursor. Both grow with the word.
- **`summary.rs`:** an Emphasis counts as **captions emphasized** ("N words emphasized"), not as a visual moment.
- **Docs:** TS §5 rows (`events/emphasis.rs`, `tests/emphasis.rs`, `captions_draw.rs`, `summary.rs`, the goldens, with P201's `glow_style` that the row missed); TS §10.6's field comment; "As read (P202)" under D-481.

**Differs from the plan.**
- The marks are a list of their own, not a field of `Emphasis` (see above).
- **`size: Punch` is drawn with its treatment at the captions' size**; P203 gives it its chunk and its size.
- A mark ends with its chunk: in Mono and Glow "brutal" ends its chunk, so it is marked only while said.

**Tests (+20).**
- `events/emphasis.rs` +1: the track for each treatment and size; it draws nothing.
- `captions_draw.rs` +7: a mark not started or on another word draws as before (four styles, every 10 ms); the role order over 16 layer combinations and three active treatments; colour from its start to the chunk's last frame, a KeywordPop winning; the underline's place, size and order in four styles; the highlight's box, ink, no outline, shadow or glow, clear of both neighbours, in four styles; a spoken highlighted word in ink on Bold's pop and under Clean's sliding pill, both marks growing with it; a highlight at the safe area's edge.
- `summary.rs` +1: three emphases and a KeywordPop are 4 emphasized, a zoom 1 moment.
- `tests/emphasis.rs` (new, 6; a model's plan on "The first week felt brutal for everyone." and the tail): marked exactly from its start while its chunk shows, **never the second "week" in another chunk** (four styles, every frame); coloured in the accent; **a word an edit hid is neither drawn nor counted** (every frame equals the plan without it); switched off it is gone, on it counts 1; **only the captions change** (the video and every run's place the same, new rectangles on the word, in the safe area); a punch word draws as a normal one.
- `display_list_snapshots.rs` +1: **18 new snapshot files** (three treatments in four styles while "brutal" is said; and after it in Clean and Bold). `emphasis_highlight_bold_after` and `_underline_bold_after` read command by command.
- `layout_safe_area.rs` +1: **the 31 labeled files in four styles at three placements, watermark on, each with a model's plan of up to 12 emphases: 3,132 marks drawn, 316,236 frames, 0 problems.**
- `golden_frames.rs` +3, Bold at 2,600 ms, the fill and the marks asserted first: **`emphasis_colour`, `emphasis_underline`, `emphasis_highlight`**. Written once on WARP by exact name (only the three files appeared); read beside the frame without the emphasis and at 200%, with the other three styles from a scratch render.

**Declared.** No test of the base changed. `display_list_snapshots.rs`, `layout_safe_area.rs` and `golden_frames.rs` gain lines only (a module line and new tests).

**Every existing frame unchanged.** No existing snapshot or golden is modified; every old golden reads SSIM 1.0000 on WARP; parity 0.9996-0.9998.

**Media** (keyed `pnpm build:e2e`, D1): `pipeline-preview.spec.ts`' preview cases, 5 passed. No browser flow can draw an Emphasis yet: model plans come through `/plan`, which the fake API lacks until P210.

**Render binary.** 7,508,635 → **7,509,799** bytes (+1,164).

**Counts.**
- Rust **1076 / 0 / 7** by count (1056 + 20; `offcut-scene` 157 / 0 / 4, `offcut-render` 40, `offcut-wasm-render` 12, `offcut-types` 94, `offcut-api-types` 33 re-run).
- Vitest **744**. `pnpm e2e` (non-media) not re-run: no web file changed.
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8, 10 (P212, P210, P209). **For CP 3:** in Clean a highlight looks like the spoken word's pill (both yellow); in Bold, Mono and Glow a coloured word is the spoken word's colour; in Mono the cursor joins a spoken word's highlight; in Bold a highlight sits close to a neighbour as it pops. Not pushed (push 3 is P206). Next: P203 (punch words).

## Entry 64 - 2026-11-13 - P203: punch words

**What changed.**
- **`captions.rs`** (D-482; 455 lines above its tests): `PUNCH_SCALE = 1.9`, `chunk_punched(words, sentences, look, block, punches)` and `punch_line`. `chunk` keeps its signature and calls `chunk_punched` with no punch word, so the frozen `line_breaks.rs` and every V4 caller are untouched.
  - A punch word is a hard break before and after it: a chunk alone; the rest of its sentence is laid out by the same search on each side. No other sentence's chunks change.
  - In capitals in every style. **Its size is its line's `scale`** (the runs shaped at the style's size), which every part of the drawing already follows: glyphs, outline, Clean's pill, Mono's panel and cursor, Glow's glow, P202's marks, word boxes and hits. `captions_draw.rs` is unchanged.
  - Too wide at 1.9 for the block less the decoration grown 1.9 times: as large as fits. Down the block as `lines` places one line (DC-13's lowering), the decoration inside.
- **`lib.rs`:** `build_scene` takes the punch words before chunking: each switched-on `Emphasis { size: Punch }` whose word the captions show. Switched off or hidden: the chunks are as without it. One `shown` closure now serves both loops.
- **`events/emphasis.rs`:** its doc says where `Punch` goes now.
- **Docs:** TS §5 rows (`captions.rs`, `tests/punch_word.rs`, the goldens); "As read (P203)" under D-482 and D-440 (21).

**Differs from the plan.** None of substance. `captions_punch.rs` was not needed (455 lines, under 650). The reading floor needed no code: `hold_for_reading` runs on every chunk.

**Tests (+12).**
- `captions.rs` +4:
  - with no punch word, `chunk_punched` is `chunk` (four styles, three placements), and a punch word the captions do not hold changes nothing;
  - a punch word alone, every word once in order, in capitals at 1.9, shaped at the style's size, centred, its box and decoration in the block (four styles, three placements);
  - "internationalization" drawn as large as the block holds;
  - at a sentence's start or end, alone too.
- `tests/punch_word.rs` (new, 5; a model's plan over written sentences, four styles):
  - **the reading floor:** with silence after it, shown exactly 700 ms; with the next word at once, shown until the next chunk (470 ms), every word whole;
  - **two punch words 6 s apart** each alone, and a third 3 s after the second dropped (D-452 counts from the end of the one before);
  - **at the clip's last word:** the last chunk, shown to the floor or the clip's end, in capitals;
  - only its own sentence chunked anew, and a normal emphasis changes no chunk;
  - switched off or hidden by an edit, every frame as without it; on, one emphasis of the summary.
- `layout_safe_area.rs` +1: **the 31 labeled files in four styles at three placements, watermark on, up to 4 punch words each: 1,416 kept, 15,972 frames with one, 0 problems.**
- `display_list_snapshots.rs` +1: **8 new snapshot files** (four styles, while said and the next chunk). Clean, Bold and Mono read command by command: Clean's pill around "BRUTAL" at 1.9 in ink; Bold's pop held to about 1.016 by the safe area (1.93); Mono's panel and a cursor 63.8 lp wide.
- `golden_frames.rs` +1, **`punch_word`** (Clean, while said; one caption run, "BRUTAL" at 1.9, asserted first). Written once on WARP by exact name (only the one file appeared); read beside the frame without it and at 200%, with the other three styles, its fade-in and the hand-over from a scratch render.

**Declared.** D-440 (21): `tests/emphasis.rs`' `a_punch_word_is_marked_at_the_captions_size_until_p203` (P202's, pinning P202's interim rule) becomes `a_punch_word_is_marked_with_its_treatment_in_a_chunk_of_its_own`. Its frame equality is kept for the other sentence; it gains the punch word alone, in capitals, 1.9 times as tall, still marked. The equality over the punch word's own sentence cannot stay: D-482 changes those frames by design. Other test files gain lines only.

**Every existing frame unchanged.** `line_breaks.rs` passes unchanged; no existing snapshot or golden is modified (P202's 18 emphasis snapshots included); every old golden reads SSIM 1.0000 on WARP; parity 0.9996-0.9998.

**Media** (keyed `pnpm build:e2e`, D1): `pipeline-preview.spec.ts`' preview cases, 5 passed. No browser flow can draw a punch word yet (model plans come through `/plan`; the fake API has it from P210).

**Render binary.** 7,509,799 → **7,512,492** bytes (+2,693).

**Counts.**
- Rust **1088 / 0 / 7** by count (1076 + 12; `offcut-scene` 168 / 0 / 4, `offcut-render` 41, `offcut-wasm-render` 12, `offcut-types` 94, `offcut-api-types` 33 re-run).
- Vitest **744** (no web file changed; not re-run). `pnpm e2e` (non-media) not re-run.
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8, 10 (P212, P210, P209). **For CP 3** (besides Entry 63's): a punch word followed at once by speech is on screen only for its own word (about 0.4 to 0.5 s); Glow's halo and Mono's cursor grow with it. Not pushed (push 3 is P206). Next: P204 (emoji and icons).

## Entry 65 - 2026-11-13 - P204: emoji and icons

**What changed.**
- **`events/emoji.rs`** (new; D-483): the track (word, image key, place, start) draws nothing in `events::draw`: the emoji belongs to the captions (the catalog's zone). `place` sets it once by its chunk's layout boxes into a `Placed`; `draw_placed` pops it in and stops at the chunk's end.
  - Size: 1.6 times the capitals' height of its line, never above its 160 px.
  - **`Under`:** below the chunk's lines, centred on the word. **Over the lines when that would reach the watermark's band or leave the safe area: at Bottom, the default, always.**
  - **`Beside`:** at the end of the word's line, centred on the capitals, if it fits in the safe area and is clear of every word of the chunk; else as `Under`.
  - Each place keeps the decoration, a 16 lp gap and a KeywordPop's growth off the words.
- **`events/icon_pop.rs`** (new): a 168 lp disc in `Accent` with the 112 lp white icon, drawn through `events::draw`; `layout` centres it in the zone, `attach` sets it on its word (across, kept in the zone; down, on the zone's edge by the captions) and the chunk's end.
- **`events/mod.rs`:** `EventTrack::{Emoji, IconPop}` and their arms; `image_pop` (0.6 → 1.0 over 120 ms on `OUT`) and `about_centre`. `HookTitle` is the last kind not drawn.
- **`layout.rs`:** `cap_height`, parley's `cap_height` of "H" (0.7 of the size if a face says nothing).
- **`lib.rs`:** `build_scene` places each emoji (into the scene's `emojis`) and attaches each icon by the chunk that shows its word; a word not shown, or an emoji with no place, has no track and no count. `frame_at` draws the emoji after the captions. **`testing::bounds` measures an `Image`** (D-440 (4)).
- **Docs:** TS §5 rows (`events/emoji.rs`, `events/icon_pop.rs`, `layout.rs`, `tests/emoji_icon.rs`, the goldens); "As read (P204)" under D-483, D-471 and D-440 (4).

**Differs from the plan.**
- **`ImageSet` is not added to `SceneInput`** (D-471 planned it): the scene emits only keys, every key exists (`image_bundle.rs`), the renderer holds the set since P197, and a new field would change every test that builds `SceneInput`.
- `Under` is below the chunk's lines, not the 280 lp block, and over them without room (D-483 had no fallback for `Under`).
- The icon also leaves with its word's chunk (D-483 named the exit for both).

**Found and fixed in the prompt.** The safe-area sweep's first run found 1,114 frames of an emoji over a caption word (three cases at Top): `Beside` beside a short first line sat over a wider second line. `Beside` now needs to be clear of every word of the chunk; the run after: 0.

**Tests (+16).**
- Unit +6:
  - `emoji.rs` 2: the track draws nothing; the placed emoji pops on `OUT` about its centre and stops at its end;
  - `icon_pop.rs` 2: disc and icon, their pop and times; `attach` centred on the word, kept in the zone, on the edge by the captions;
  - `layout.rs` 1: Inter's and JetBrains Mono's capitals;
  - `lib.rs` 1: `bounds` of an image.
- `tests/emoji_icon.rs` (new, 6; four styles):
  - under below the lines at Top and Middle, over them at Bottom, never on a word, in the safe area and off the band;
  - beside when the line leaves room, else under;
  - the pop, and shown exactly while the word's chunk is;
  - the icon's circle in the accent, in the event zone, centred on the word, on the edge by the captions, leaving with the chunk;
  - **only images and the disc are added to a frame**; hidden or switched off, every frame as without; two visual moments;
  - on a punch word, 1.9 times as large, capped at 160.
- `layout_safe_area.rs` +1: **the 31 labeled files in four styles at three placements, watermark on, an emoji under, an emoji beside and an icon in turn every 2.7 s: 3,056 kept, 75,237 images drawn, none outside the safe area, on the watermark or on a caption word.**
- `display_list_snapshots.rs` +1: **16 new snapshot files** (under at Middle, over at Bottom, beside, the icon; four styles). Three read command by command: Bold's fire under the second line centred on "BRUTAL", 97.8 lp; Bold's beside falling back under the full line; Clean's disc on the zone's bottom edge with key 1009.
- `golden_frames.rs` +2, the list asserted first: **`emoji_under`** (Bold at Middle) and **`icon_pop`** (Clean at Bottom). Written once on WARP by exact name (only the two files appeared); read by eye, with the four styles at three placements from a scratch render at 200%.

**Declared.** D-440 (4): `testing::bounds`. Other test files gain lines only.

**Every existing frame unchanged.** No existing snapshot or golden is modified; every old golden reads SSIM 1.0000 on WARP; parity 0.9996-0.9998.

**Media** (keyed `pnpm build:e2e`, D1): `pipeline-preview.spec.ts`' preview cases and `image-parity.spec.ts`, 6 passed; TE-30 again 0.9995, the 72 images decoded in 19 ms. No browser flow can draw a plan's emoji or icon yet (model plans come through `/plan`; the fake API has it from P210).

**Render binary.** 7,512,492 → **7,522,176** bytes (+9,684).

**Counts.**
- Rust **1104 / 0 / 7** by count (1088 + 16; `offcut-scene` 182 / 0 / 4, `offcut-render` 43, `offcut-wasm-render` 12, `offcut-types` 94, `offcut-api-types` 33 re-run).
- Vitest **744** (no web file changed; not re-run). `pnpm e2e` (non-media) not re-run.
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8, 10 (P212, P210, P209). **For CP 3** (besides Entries 63 and 64): at Bottom, the default, an emoji "under" its word is drawn over it; **the white icons on Clean's, Bold's and Glow's yellow disc are weak in contrast** (Mono's green is fine; a dark disc or an accent ring are the alternatives); at Bottom the icon sits about 120 lp above the captions. Not pushed (push 3 is P206). Next: P205 (the hook title).

## Entry 66 - 2026-11-13 - P205: the hook title

**What changed.**
- **`lockup.rs`** (new, pure; D-484, §10.4): `lay_out(text, accent, (width, height), fonts)`. The hook's words in Inter 800 capitals (`LOCKUP_FONT`).
  - Every split into 2, then 3, lines is tried. **Each line takes its own size**: the largest from 140 lp down to 48 lp in steps of 4 at which it fits the width, the accent word at twice its line's.
  - Least worst distance from the width wins; ties go to fewer lines, then the first split.
  - Lines are stacked by their capitals, 0.25 of the smaller size apart; the lockup must fit the room.
  - Words are measured once at 100 lp and scaled. A one-word hook, a bad accent, or a line too wide at 48 lp gives `None`.
- **`events/hook_title.rs`** (new): the lockup centred in the safe area above the watermark's band; the theme's `Text`, the accent word in `Accent`, over a drop shadow of Clean's grown with the size; entering 0.9 → 1.0 over 150 ms on `OUT`; shown over `[0, 2 s)` of program time or a shorter clip's length.
- **`events/mod.rs`:** `EventTrack::HookTitle`; the item carries its text (`EventParams::HookTitle { text, accent }`), so it is laid out like any kind. **Every kind of the catalog is now drawn.**
- **`lib.rs`:** `pub mod lockup`; `Scene.hook_until`; `shown_chunk`: **under the hook no caption is drawn, hit or boxed, nor its emoji**.
- **`display_list.rs`:** `DrawCmd::scale` public, so that a test can compose a list as `frame_at` does.
- **Docs:** TS §5 rows (`lockup.rs`, `events/hook_title.rs`, `display_list.rs`, `tests/{lockup,hook_title}.rs`, `common/hook.rs`, the goldens); "As read (P205)" under D-484 and §10.4.

**Differs from the plan.**
- `lay_out` takes the room's width and height and returns `Result<Option<..>>`: the height rules out a split too tall, and a font error is not a hook that does not fit.
- D-484's "within 10% of the safe width" is what the search reaches, not a rule: two short words cannot ("STOP / SCROLLING" leaves 58%). Hooks of 5 words or more reach 0.7-3.1%.
- **The two goldens' lists are composed, not built by a scene:** a hook plan needs a `Label`, which `offcut-render`'s tests cannot build without a new dependency (§3.1). `hook_title.rs` proves a scene's frame under the hook equal to that composition at 1080 and at 540.

**Tests (+18).**
- `events/hook_title.rs` +3:
  - its colours and centre, until 2 s or a shorter clip;
  - the entry on `OUT`, shadow then runs, gone at its end;
  - a hook that cannot fit has no track.
- `tests/lockup.rs` (new, 7):
  - widths linear in the size (to 1e-3);
  - the face is Inter 800;
  - each line as large as fits (one size up does not), the accent at 2×, capitals, every word once;
  - **against a brute force that shapes every line at every size: the same worst distance and the same number of lines** for 8 hooks;
  - long hooks within 10%;
  - one word, a bad accent, a word too wide, an accent too wide, no room: `None`;
  - the same lockup twice.
- `tests/hook_title.rs` (new, 4; four styles):
  - **for 2 s each frame is the video and the hook exactly, then the frame without the hook exactly** (1080 and 540);
  - no caption word boxed or hit under it;
  - a hook that cannot fit, or switched off: every frame as without, not counted; on, one visual moment;
  - a clip under 2 s shows it throughout.
- `layout_safe_area.rs` +1: **12 hooks with each word the accent, four styles, three placements, watermark on: 804 of 816 drawn (the 12 others, one accent word too wide at 96 lp, not drawn), 676,287 boxes, 0 problems.**
- `display_list_snapshots.rs` +1: **8 new snapshot files** (four styles, entering and at rest). Clean read command by command: "THE ONE THING" at 112, "NOBODY" at 120 in the accent beside "TELLS YOU" at 60, the shadow layer first, 0.9 when entering.
- `golden_frames.rs` +2: **`hook_short`** ("STOP / SCROLLING") and **`hook_long`** ("THE ONE THING / NOBODY TELLS YOU / ABOUT SAVING"), Clean at 1,000 ms. Written once on WARP by exact name (only the two files appeared) and read by eye.

**Declared.** No test of the base changed. `display_list_snapshots.rs`, `layout_safe_area.rs` and `golden_frames.rs` gain lines only.

**Every existing frame unchanged.** No existing snapshot or golden is modified; every old golden reads SSIM 1.0000 on WARP; parity 0.9996-0.9998.

**Media** (keyed `pnpm build:e2e`, D1): `pipeline-preview.spec.ts`' preview cases and `image-parity.spec.ts`, 6 passed (TE-30 0.9995). No browser flow can draw a hook yet (model plans come through `/plan`; the fake API has it from P210).

**Render binary.** 7,522,176 → **7,534,119** bytes (+11,943).

**Counts.**
- Rust **1122 / 0 / 7** by count (1104 + 18; `offcut-scene` 198 / 0 / 4, `offcut-render` 45, `offcut-wasm-render` 12, `offcut-types` 94, `offcut-api-types` 33 re-run).
- Vitest **744** (no web file changed; not re-run). `pnpm e2e` (non-media) not re-run.
- `pnpm check` is clean; the gate prints `gate: ok`.

**Open.** 35. Known issues 5, 8, 10 (P212, P210, P209). **For CP 3** (besides Entries 63 to 65): the lockup is centred in the frame, over a speaker's face for its 2 s. **For P206:** `catalog_complete.rs`' harness item gains the five kinds; a caption-zone kind (Emphasis, Emoji) draws nothing in `events::draw`, IconPop draws in the event zone, PunchIn nothing (the video's), HookTitle in the safe area. Not pushed (push 3 is P206). Next: P206 (everything together, CP 3, push 3).

## Entry 67 - 2026-11-13 - P206: everything together, checkpoint 3; push 3

**What changed.**
- **`catalog_complete.rs` un-ignored (D-440 (9))**: the release's only ignores are gone (`git grep 'ignore = "V6.2' crates` is empty). The harness is widened, nothing deleted:
  - `KINDS` 4 → 9, and `item` makes one of each new kind;
  - the zone names gain `video` and `hook`, and `points` measures an `Image`;
  - each kind is drawn at 1,500 ms as well as 3,300 ms (the hook shows in the program's first 2 s);
  - a caption- or video-zone kind draws nothing of its own; every other kind draws inside its zone.
- **`tests/common/all_kinds.rs`** (new): the reference transcript (`a01-scriptA`) with a model's plan of a hook, four emphases (one a punch word), two emoji, two icons, a snap and a push, every item kept, Motion on.
- **New cases** (with all five kinds, four styles):
  - `determinism.rs`: two builds equal, the same bytes at every frame and in any order;
  - `parity.rs`: 540 and 720 the 1080 list after scaling, at every frame;
  - `display_list_snapshots.rs`: Glow at ten instants (10 new files, each read to show its kind).
- **The frame cost** (§10.5): `scene_timing_all_kinds` (ignored, release only). **0.78-1.23× today's per frame** (Mono's the worst, under the 1.5× line), every frame in microseconds; recorded in `docs/v6.2/experiments.md`.
- **Captures** in `~/v6.2-review/look/`: each kind at rest in each style (40), the hook at three lengths, ten drift frames, and `README.md` with §12's copy and the points to judge.
- **The whole clip** (D-496), in `~/v6.2-review/cp3/`: the MP4 and `plan-annotated.md`. How it was run is "As read (P206)" under D-496: `dist-flags/` behind a scratch same-origin proxy to the local API, per-process values for that run only, the founder's real SMTP values in the local `.env`, sign-in by magic link.
- **Docs:** TS §5 rows (`common/all_kinds.rs`, `determinism.rs`); "As read (P206)" under D-440 (9), D-496 and §10.5; open item 39.

**Checkpoint 3.** The founder's own recording (79 s), cloud transcription, **DeepSeek's plan (D-500)**, Glow, exported at the free plan's 720p.
- **The plan:** 15 items, **11 drawn** (3 zooms, 3 emphases one a punch word, 2 emoji, 2 icons, 1 number), 4 numbers dropped `NumberUnresolved`, **no `hook_title` item** (a hook text only).
- **Motion could not be turned on:** its switch is P208's Enhance panel, so the clip has the plan's zooms and no drift.
- **Found on the way** (not code faults; how the local run is set up):
  - the build verifies plan tokens with its test key, so the local API signed with the e2e test seed;
  - the cloud card needs `TRANSCRIBE_ENABLED`;
  - the landing page has no sign-in entry.
- **The founder's go, 2026-11-13, with no change asked.** The points raised stay open: open item 39 (twelve, from Entries 63-66 and this run).

**Differs from the plan.**
- The provider is DeepSeek, not Gemini (D-500).
- No drift in the clip (P208).
- `v62_kinds.rs` (§13.1) was built as one test file per kind (`emphasis.rs`, `punch_word.rs`, `emoji_icon.rs`, `hook_title.rs`, `lockup.rs`).

**Tests (+6, 3 un-ignored).** `catalog_complete.rs` 3 now run; `determinism.rs` +1 (+1 ignored timing); `parity.rs` +1; `display_list_snapshots.rs` +1.

**Declared.** D-440 (9): `catalog_complete.rs` as above. Other test files gain lines only (`display_list_snapshots.rs`' `labeled` module carries `#[allow(dead_code)]`: only its `case` is used there).

**Every existing frame unchanged.** No existing snapshot or golden is modified; every golden reads SSIM 1.0000 on WARP (32 readings), parity 0.9996-0.9998.

**Tier 3** (D1):
- `pnpm check && pnpm fixtures && pnpm test` exit 0 (`.env` loaded for the server's database tests);
- `pnpm e2e --workers=4`: 57 passed;
- `golden_frames`: 33 passed.

**Render binary.** 7,534,119 bytes (no scene code changed).

**Counts.**
- Rust **1128 / 0 / 5** (`cargo test --workspace`: 1122 + 6; the ignores 7 - 3 + 1; `offcut-scene` 204 / 0 / 2).
- Vitest **744**. `pnpm e2e` 57.

**Open.** 35, 39. Known issues 5, 8, 10 (P212, P210, P209). **Push 3** (not waited on). Next: P207 (the levelled voice in the DSP).

## Entry 68 - 2026-11-13 - The plan gains P206a to P206c (the founder's CP 3 changes)

**What changed.** Docs only. After the go, the founder asked for three of checkpoint 3's points to be fixed (open item 39 (8), (11), (12)). As CP 3's rule says, they become prompts before P207:
- **P206a**, a way to sign in from the landing page (D-501). The fallback line's "Sign in" opens the dialog in place: leaving the editor would lose the clip before V7.
- **P206b**, icons on a dark disc ringed in the accent (D-502). The icon goldens and snapshots are regenerated by name; the founder sees the new icon before the commit.
- **P206c**, the hook title always shown when the AI writes a hook (D-503): `validate` adds the item a model left out (no AI call), and the prompt asks for it. The prompt's re-read (about $0.02) waits for the founder's yes.

Written into `coding-promptsv6.2.md`, D-501 to D-503, §17's prompt table, and the build guide's Phase 6 table; open item 39 marks the three as planned.

**Open.** 35, 39. Not pushed (push 4 is P209). Next: P206a.

## Entry 69 - 2026-11-13 - P206a: sign in from the landing page; push 3's CI read

**What changed.**
- **The landing page's top bar** gains one link to `/account`: "Sign in", or "Account" once this tab is signed in (`ui/landing/account-link.ts`, its words in `messages.landing.account`). It sits after the section links and stays on a phone, where they are hidden. `LandingPage` and `TopBar` take `accountPath` (the route passes `ROUTES.account`). Its styles join the section links' rules in `landing.module.css` (687 lines).
- **The AI plan's signed-out toast** ("Sign in to get an AI-planned edit…") gains a **"Sign in"** action (`ui/components/plan-fallback.ts`; the other reasons carry none). It sets `ui-store`'s new `signIn`, and `EditorLayout` draws `SignInDialog` over the editor, as it draws the shortcuts sheet. The page never leaves `/app`, so the clip stays. Once the tab is signed in, the dialog closes, as the export gate's does.
- **The dialog's title** from the toast is "Sign in for an AI-planned edit": `SignInDialog` gains an optional `title`, and "Sign in to export" stays the default for its two other callers.
- **Copy (drafts for the founder):** "Sign in", "Account" (the landing page); "Sign in", "Sign in for an AI-planned edit" (`copy/plan.ts`).
- **Captures** in `~/v6.2-review/look-fixes/` (`p206a-*`): the landing page at 1280 × 800 and 390 × 844, signed out and signed in; the toast with its "Sign in"; the dialog over the editor. They come from three new cases in `screens.spec.ts`. The editor's half processes the reference clip signed out with `ai_plan` on, clicks the toast's "Sign in", checks the dialog and its title at `/app`, then closes it with Escape and checks that the clip still plays.
- **Docs:** TS §5 rows for the two new modules and their tests; "As read (P206a)" under D-501; open item 39 (11) done; known issue 11.

**Differs from the plan.** The dialog's own title (the plan said only "opens `SignInDialog`"): opened from the plan's toast, "Sign in to export" read wrong.

**Push 3's CI** (run 43329295884 on `1c94d83`, read at this prompt's start):
- **Attempt 1 failed:** `golden_frames` died with SIGSEGV on lavapipe after 14 of 33 goldens had passed, each at 0.9997. Push 1's run 43185400050 had failed the same way and was not read at the time.
- **Attempt 2, one re-run of the failed job as the rule allows, passed in full:**
  - goldens on llvmpipe (LLVM 21.1.8): 33 passed, every one at least 0.9997 (`motion_mid`, `punch_push` 1.0000; `punch_snap`, `tech_list` 0.9999);
  - non-media 57 passed;
  - media 26 passed and flags 29 passed, no flaky case, one standing skip each.
- Recorded as known issue 11, to watch.

**Tests (+7).** Vitest +5 (`account-link.test.ts` 2, `plan-fallback.test.ts` 3); `landing.spec.ts` +2 (signed out: "Sign in" leads to the form; signed in: "Account", on a phone too). Every existing case unchanged.

**Tier 3** (D1, with P206b's uncommitted Rust in the tree; the two touch no common file):
- Vitest **749**;
- `pnpm e2e` **59 passed** (keyed `build:e2e`). In one earlier targeted run, L-11 (axe on the landing page) failed once under four workers; it passed alone, in the full file and in the full run;
- `pnpm check` exit 0.

**Open.** 35, 39. Known issues 5, 8, 10, 11 (P212, P210, P209, watch). Not pushed (push 4 is P209). Next: P206b (icons on a dark disc, waiting for the founder's yes on the look).

## Entry 70 - 2026-11-13 - P206b: icons on a dark disc

**What changed.**
- **`events/icon_pop.rs`** (D-502):
  - `Track` gains `panel` (`Role::Panel`) beside `color` (the accent).
  - `draw` pushes the accent disc (168 lp), the panel's disc 8 lp inside it (`ICON_RING`, 152 lp), then the white icon (112 lp). The pop scales all three about the disc's centre.
  - Every colour comes from a theme role, so Mono gets its green ring.
- **Regenerated by exact name** (V6.2's own files, not the base's):
  - `fixtures/golden/icon_pop.png`;
  - the snapshots `icon_pop_clean`, `icon_pop_bold`, `icon_pop_tech`, `icon_pop_glow`, `all_kinds_glow_icon_numbers` and `all_kinds_glow_icon_laptop`.
  - Each snapshot's diff is the inner disc's `FillRect` alone (17 lines); nothing else moved.
- **Review frames** in `~/v6.2-review/look-fixes/` (`p206b-*`, with a README): each style at Top and Bottom, today's icon and the new one side by side at 200%, over a still of the reference clip. "Today's" is the same list without the inner disc. A throwaway test drew them and was deleted.
- **Docs:** "As read (P206b)" under D-502 and D-440 (22); open item 39 (8) done.

**The founder's yes on the new look, 2026-11-13.** Panel is 85% opaque, so a little of the accent shows through the dark disc: dark olive in Clean, Bold and Glow, dark green in Mono. The founder liked it as it is.

**Declared (D-440 (22)).** Three checks widened, none deleted:
- `icon_pop.rs`' unit test (renamed `the_disc_is_ringed_in_the_accent_dark_inside_centred_in_the_zone_with_the_icon_on_it`) asserts the ring, the inner disc and their pop, keeping every other assertion;
- `emoji_icon.rs`' `without_images` also takes out a panel-coloured circle 100 lp across or more;
- `golden_frames.rs`' `icon_pop` reads the ring and the inner disc, with the icon inside the inner one.

**Every other frame unchanged.** No other golden or snapshot changed; `golden_frames` 33 passed on WARP. The safe-area sweep (`layout_safe_area.rs`' emoji and icon case) is green.

**Tests (0 new).** Three widened, as declared.

**Tier 3** (D1):
- Rust **1128 / 0 / 5** (`cargo test --workspace`, `.env` loaded; the same counts as Entry 67: nothing added);
- Vitest 749; `pnpm e2e` 59 passed (keyed `build:e2e`, with this change built in);
- `pnpm check` exit 0.

**Open.** 35, 39. Known issues 5, 8, 10, 11 (P212, P210, P209, watch). Not pushed (push 4 is P209). Next: P206c (the hook title always shown; the prompt's re-read, about $0.02, waits for the founder's yes).

## Entry 71 - 2026-11-13 - P206c: the hook title always shown

**What changed.**
- **The guarantee, in `validate` (D-503), with no AI call.**
  - A model plan with a valid `extras.hook` that kept no `HookTitle` after V-2 to V-5 gains one, checked by `check_item` like any item.
  - The added item: anchors `0..word count`; accent the hook's longest word by letters and digits (the first of equal ones); id one more than the plan's largest (1 for an empty plan). Nothing is reported as dropped for it.
  - It replaces a model's own hook item that fails too (TE-15 below found 5 in 15). A plan of the rules never gains one.
- **V-9 reads the hook title first** (`density_rule`). `limit` sorts by first word, then kind, and `HookTitle` sorts last, so a visual anchored on the clip's first word used to beat the hook. Only that tie changes; the hook opens the clip.
- **The instruction:**
  - the "finished short" line says "open with the hook title";
  - the extras line says to "always add a hook_title item with it";
  - the catalog row's purpose begins "Always, with the hook".
  - The system message is 16,261 characters (16,366).
- **The re-read** (the founder's yes, about $0.02): 15 Flash calls, $0.017, balance $1.81.
  - **The model wrote the hook item in 15 of 15 plans** (1 of 15 at P188); 10 of its own were valid.
  - The other 5 counted wrong (an accent past the hook's last word 3, anchors short of the clip's end 2), and the guarantee replaced each. **Every clip opens on its hook.**
  - Median drops 10.0%, at TE-15's line, from those 5 (0.0% without them, as P188c); p90 2.9 s; parse 15 / 15 first try.
  - In `experiments.md` (TE-15, "The hook line"); the annotated plans are in `~/v6.2-review/p206c/plans/`.
- **Docs:**
  - TS's two statements of the old rule now name D-503;
  - the implementation doc's "not checked" row is struck through and its catalog table row updated;
  - "As read (P206c)" under D-503 and D-440 (23);
  - open item 39 (12) done.

**Differs from the plan.**
- "Kept no `HookTitle`", not "has none": a model's broken hook item would otherwise leave the clip without its hook. The re-read showed this happens a third of the time.
- V-9's hook-first order is new: the plan assumed the added hook is always the first visual, and on a tie at the first word it was not.

**Declared.**
- **D-440 (23).** Three cases build a model plan with a valid hook to test the extras or the non-item fields: `validate.rs`' inline `every_non_item_field_is_dropped_in_v4`, `tests/validate.rs`' `the_non_item_fields_are_dropped_and_the_items_kept` and `offcut-wasm-render`'s `validate_plan_answers_the_text_extras_that_passed_and_only_those`. Each now counts the added hook beside its items (1 → 2, 5 → 6, 1 → 2), keeping every other assertion. `scene_api.rs` is additive, so `v62-gate.sh`'s ALLOW gains the one line it loses.
- **Changed by design:**
  - `catalog_snapshot__system_prompt@v2.snap` (three lines: the catalog row, the finished-short line, the extras line);
  - `server/tests/fixtures/deepseek/request.recorded.json`'s system length (16,366 → 16,261) and its test's comment.
- Every other validate case unchanged, the V6.2 hook and V-9 cases included.

**Tests (+6).**
- `validate_v62.rs` +5:
  - the hook added, with its accent and id;
  - V-9 after it, and a first-word visual giving way;
  - a plan's own valid hook untouched;
  - a failing hook item dropped and replaced;
  - nothing added without a valid hook, or to a plan of the rules.
- `hook_title.rs` +1: the founder's case (a hook, no item) draws every frame as the same hook written as an item would, the lockup over the first 2 s, in the four styles.

**Tier 3** (D1):
- Rust **1134 / 0 / 5 (1128 + 6)** (`cargo test --workspace`, `.env` loaded);
- Vitest 749; `pnpm e2e` 59 passed (keyed `build:e2e`);
- `pnpm check` exit 0.

**Open.**
- Items 35 and 39 stay open: 39's three fixes are done, its other points stay for the quality pass.
- Known issues 5, 8, 10 and 11 (P212, P210, P209, watch).
- Not pushed (push 4 is P209).
- Offered: a third prompt revision on the hook item's counting (about $0.02, the founder's call).
- Next: P207 (the levelled voice in the DSP).

## Entry 72 - 2026-11-13 - P206c, second commit: the hook item counted right

**What changed.** The third prompt revision Entry 71 offered, with the founder's yes. `prompt.rs`' extras line now spells out the hook item:
- its accent counts the hook's own words from 0, not the transcript's ("We cut our bill": "bill" is 3; the last of n words is n - 1);
- its anchors are every word of the transcript, start 0, end one past the last word's index.

The system message is 16,500 characters (16,261).

**The re-read** (15 Flash calls, $0.0175, balance $1.81 just after; `experiments.md`, TE-15, "The hook item's counting"):
- **The model's own hook item kept in 14 of 15 plans** (10 of 15 in Entry 71); the one miss, `w04`'s accent 4 on a 4-word hook, was replaced by `validate`'s item. Every clip opens on its hook.
- Parse 15 / 15 first try; p90 3.0 s.
- **The median drop rate is 11.1%, over TE-15's 10% line** (mean 10.7%, down from 13.1%). The drops over the line are all outside this revision:
  - numbers that do not resolve (9);
  - two visuals V-9 kept apart;
  - one zoom too close.
- Their paragraphs are unchanged since P188c, and the drops moved between transcripts from run to run. Read as the variance of 15 plans, not a regression; no further revision proposed.

**Declared.** Changed by design:
- `catalog_snapshot__system_prompt@v2.snap` (the extras line);
- `request.recorded.json`'s system length (16,261 → 16,500) and its test's comment.

**Tests.** No new or changed case. `offcut-plan` 80, `offcut-api` 334, `pnpm check` exit 0.

**Docs.** TE-15's new section; D-503's "As read (P206c)" gains (5).

**Open.** 35, 39. Known issues 5, 8, 10, 11 (P212, P210, P209, watch). Not pushed (push 4 is P209). Next: P207 (the levelled voice in the DSP).

## Entry 73 - 2026-11-13 - P207: the levelled voice

**What changed.**
- **`offcut-dsp/src/level.rs`** (new, D-487): `level_only(pcm48, &ChainConfig) -> Result<ChainOutput, DspError>`, the voice with Enhance's voice switched off.
  - It is loudness to the target, the limiter at the ceiling and one corrective pass: `run_chain`'s steps 4 to 7, written out again so that `run_chain` stays as it is.
  - No high-pass, denoise or compressor, and no progress callback.
  - It refuses what the chain refuses. The +24 dB gain cap is the chain's.
- **`assemble`'s voice.** `ProgramConfig` gains `voice: VoiceMode` (re-exported from `offcut_dsp::program`), `Clean` by default.
  - `assemble`'s signature is unchanged: its first argument is the voice the config names, `out48` for `Clean` and `lvl48` for `Level`.
  - `ProgramConfig`'s one-line empty struct is the one line `program.rs` loses; `v62-gate.sh`'s ALLOW names it.
- **WASM** (`offcut-wasm-core/src/audio_api.rs`, additive):
  - `level_only(pcm48)` answers `{ lvl48, loudness, peak }`;
  - `assemble_voice(voice48, voice, time_map, speech)` answers as `assemble` does; an unknown voice is `E_INTERNAL` `Voice`.
  - `run_chain`, `assemble` and `measure_prosody` are unchanged. Nothing in the page calls the new entries until P208.
  - **Read from Node on the built module:**
    - a -30 dBFS sine levelled to -14.00 LUFS;
    - the Level program bit for bit `lvl48`;
    - `"clean"` bit for bit the old `assemble`;
    - an empty input `E_DSP` `Empty`.
  - The core binary grew 3,917 bytes (804,508 → 808,425).
- **Docs:** TS §5 rows (`level.rs`, `tests/level_only.rs`, `program_identity.rs`' new line); "As read (P207)" under D-487.

**Differs from the plan.** D-487 names `chain::level_only`; the prompt and the build guide name `level.rs`, which keeps `chain.rs` without a diff. Followed the prompt.

**Acceptance.**
- `git diff -- crates/offcut-dsp/src/chain.rs` is empty.
- `program_identity.rs`' three old cases pass unchanged: no line of the file is removed, only an import and the new case added.

**Tests (+8).**
- `level.rs` 2 (what it refuses; silence stays at the floor).
- `tests/level_only.rs` 5, on two derived recordings and synthetic signals:
  - the length is the input's;
  - the loudness is the target as the meter reads it, and the gain cap holds;
  - no sample passes the ceiling;
  - where the limiter does not act, the output is the input times one gain, so nothing else is done;
  - `run_chain` on the same input is unchanged, bit for bit, and the input is untouched.
- `program_identity.rs` +1: with `voice: Level` the program on the identity map is `lvl48` bit for bit, at its loudness, and music is refused as before.

**Tier 3** (D1):
- Rust **1142 / 0 / 5** (`cargo test --workspace`, `.env` loaded; 1134 + 8);
- Vitest 749; `pnpm e2e` 59 passed (keyed `build:e2e`, the new WASM in it);
- `pnpm check` exit 0.

**Open.** 35, 39. Known issues 5, 8, 10, 11 (P212, P210, P209, watch). Not pushed (push 4 is P209). Next: P208 (the Enhance panel, `lvl48` in the audio worker, the export's voice).

## Entry 74 - 2026-11-13 - P208: the Enhance panel

**What changed** (all behind `motion`; with it off, every path is V6.1's).
- **`lvl48`** (D-487):
  - The audio worker's `runChain` makes the levelled voice from the same `pcm48` when the page asks with `level: true`. The page asks with `motion` on; the worker reads no flag.
  - `takeLevel()` hands it over, and `assembleVoice()` builds a program on a named voice.
  - `run-pipeline.ts` writes `clips/<id>/lvl48.f32` after `out48.f32`; `prog48.f32` stays the clean program, written as before.
- **`voice-program.ts`** (new): the program on a voice, in one place for the review, the pipeline and the export. Clean reads `prog48.f32`, as the export always did; Level reads `lvl48.f32` and assembles it.
- **`set-enhance.ts`** (new):
  - `setEnhance` is a review change in mode `scene`, one history step, with no `review_action`;
  - it is remembered under `meta.enhanceDefault` once the clip shows it;
  - `startEnhance` gives a new clip the remembered state, else the recommended `{ clean, motion: true }`;
  - `resetEnhance` is settings' "Back to recommended".
  - With the flag off, nothing is read, written or switched.
- **The voice swap** (`review-update.ts`): when the voice differs between the edit before and the new one (the switch, its undo, its redo), the program on the new voice replaces the paused preview's buffer (`control-preview.ts`' `swapAudio`) and the clip's `prog48`. A failure restores the edit before.
- **`EnhancePanel.tsx`** (new): "Enhance" under the Style tab's cards, Voice cleanup and Motion with §12's lines, disabled during an export. **Settings:** "Enhance", a line, "Back to recommended" and a line once pressed. The two lines are new drafts.
- **The export** reads `prog48.f32` for Clean, unchanged, and assembles `lvl48.f32` for Level.
- **`export_done`** (D-490): `items_kept`, `items_disabled` (with `ai_plan`, counted as the Visuals tab counts) and `enhance_off` (with `motion`).
  - They are optional on the server: a V6.1 page's event is read and stored as before. The server caps the counts and refuses a row named twice.
  - The event's description in "What leaves your device" gains "which Enhance switches you turned off".
- **Docs:**
  - TS §5 rows (four files), the OPFS row for `lvl48.f32`, the `export_done` row;
  - "As read (P208)" under D-440, D-486, D-487, D-488, D-490;
  - `experiments.md`, D-488's switch time.

**The switch time on D1** (D-488, Chrome, the flags-on keyed build, the reference clip; read from the page's own `performance` measures):
- paused, Voice 32-83 ms (to Level about 75, back to Clean about 35) and Motion 11-20 ms;
- while playing, Voice 86-139 ms, its pause and play included;
- **all inside the 150 ms budget**, the playing switch closest.

The same run: `lvl48.f32` had `out48.f32`'s size (14,343,360 bytes); undo took a switch back; an export with Voice cleanup off finished, its `export_done` carrying `enhance_off: ["voice"]`, `items_kept: 4`, `items_disabled: 0`. The scratch case was not committed. P209's `enhance-panel.spec.ts` is the lasting proof, reading the exported voice through a dev hook.

**Differs from the plan.**
- `export_done`'s fields are sent only with their flags. Otherwise a flags-off export would differ from V6.1's, and `export-creator.spec.ts` pins its props key for key.
- The switch sends no `review_action`: its kinds are the server's closed list, and D-490 counts the choice in `export_done`.
- `runChain`'s parameter gains `level?` rather than the worker reading the flag.
- "Back to recommended" has a heading and two lines; §12 drafted only its button.

**Declared.**
- `v62-gate.sh` ALLOW: `protocol.ts`' two `runChain` lines (D-487).
- `eslint.config.js` edges:
  - `set-enhance.ts` → `review-update.ts`;
  - `run-pipeline.ts` → `set-enhance.ts`;
  - `review-update.ts`, `run-pipeline.ts`, `start-export.ts` → `voice-program.ts`.
- D-440:
  - (5) the prop-enum table 20 → 21 rows;
  - (15) the TypeScript test 49 → 50 names;
  - the server test helper gains the three fields as `None`;
  - the fakes of `run-pipeline.test.ts` and `start-export.test.ts` gain the new methods, and `start-export.test.ts` mocks the flags at their defaults.
- No existing case changed.

**Known issue 10 (P209), wider.** `flags-identity.spec.ts`' flags-on clip now starts with the recommended Enhance, so its edit and export differ from the flags-off build's by design, as well as by the IndexedDB version. P209's dev hook sets `Enhance::v5()` for case 1, as planned.

**Tests (+17).**
- `set-enhance.test.ts` 9 (a new clip's start, a bad stored value, flags off, Motion, Voice, undo and redo, no change, a failed swap, Back to recommended).
- `run-pipeline.test.ts` +3 (`lvl48` written beside `out48`; a clip starting on Level previews its program; a run again keeps the clip's own).
- `start-export.test.ts` +3 (flags off: V6.1's keys and `prog48.f32`; the item counts; `enhance_off` and the Level program).
- `analytics.rs` +1, `server/src/analytics` +1.

**Tier 3** (D1):
- Rust **1144 / 0 / 5** (`cargo test --workspace`, `.env` loaded; `offcut-api` 335 again after the clippy fix);
- Vitest **764**; `pnpm e2e` 59 passed (keyed `build:e2e`);
- `pipeline-preview.spec.ts` (media, flags off) 17 passed: the clip's folder still holds exactly `out48.f32`, `prog48.f32`, `source`;
- `pnpm check` exit 0.

**Open.** 35, 39. Known issues 5, 8, 10, 11 (P212, P210, P209, watch). Not pushed (push 4 is P209). For the founder: the panel's place (Style tab) and the two settings lines, with a capture in `~/v6.2-review/look-fixes/p208-enhance-panel-1280x800.png`. Next: P209 (Enhance end to end, DC-16; push 4).

## Entry 75 - 2026-11-13 - P209: Enhance end to end, DC-16; push 4

**The founder's answers (2026-11-13).** The Enhance panel's place, under the Style tab's cards, and the two settings lines of P208 are approved for now; the founder will ask for changes after using them.

**What changed.**
- **DC-16, in the page.** `set-enhance.ts`' `withEnhance` and `isV5`: an Enhance equal to `Enhance::v5()` leaves `EditState` without `enhance`, at a clip's start (`run-pipeline.ts`) and on a switch. Rust already leaves it out of its JSON (D-485). Before this, a flags-on clip on V5's settings would have stored and hashed `"enhance":{…}`, unlike V6.1.
- **The video mirror** (development and test builds only, as the caption mirror):
  - `Scene::video_crop` and `video::Track::crop`;
  - `RenderSession::video_mirror(t)` answering `{ src, crop }` (`scene_api.rs`, additive);
  - the render worker's `videoMirror` (`atMs` in, the worker makes it an `OutMs`), `load-render.ts`' type, `dev-faults.ts`' `videoMirror`.
- **Three dev hooks:**
  - `startAsV5()`: the next clip is made as V5 made it, the AI plan switch off and `Enhance::v5()` as its start (`dev-faults.ts`);
  - `videoMirror(at)`;
  - `programSamples(at)`, the preview's program samples.
- **`flags-identity.spec.ts`** (D-440 (8)):
  - case 1's flags-on clip is made through `startAsV5()`;
  - the version pin reads 3 with `ai_plan` (the `plans` store, D-469), else 2;
  - the flags-off run is made once for both cases;
  - **case 2** is new: with the defaults, the clip record, the transcript, the voice (audio packets) and the frames' count and size are V5's; the edit differs by `enhance` (`{ clean, motion: true }`) alone, and so the cache key; the mirror shows V5's crop at every time read and the drift moving `src` off it at some.
  - **Known issue 10 closed.**
- **`enhance-panel.spec.ts`** (new), one clip and a second:
  - `lvl48.f32` beside `out48.f32`;
  - the recommended start;
  - Motion off: every time read shows the crop again;
  - Voice off: the preview's program is `lvl48.f32`'s, sample for sample at 31 places, and `prog48.f32`'s again after undo; redo brings `lvl48` back;
  - each switch within the edit budget, by the page's own measure;
  - the memory `{ level, motion: false }`;
  - the next clip starts with both off, previewing its `lvl48`;
  - settings' "Back to recommended" says so and forgets the memory.
- **`FLAG_SUITES`** gains `enhance-panel.spec.ts`. ~~so CI's media job runs it~~ **Corrected in P210 (Entry 76):** CI runs the flags suites with `--grep @no-gpu` only, and this spec has no such case, so it runs on D1 only, as `flags-identity.spec.ts` does. `openClipSignedIn` gains an optional `before` step.
- **Docs:** TS §5 row; "As read (P209)" under D-440 ((8), (24)).

**Both on `dist-flags/`, twice each** (D1, keyed builds, `--project=media-flags`, two separate runs):
- 5 passed and 5 passed: `enhance-panel` 2.0 min, `flags-identity` case 1 2.9 min, case 2 1.5 min;
- the switches: Motion 15 ms and 15 ms, Voice 74 ms and 67 ms.

**Declared.**
- D-440 (8) as above.
- D-440 (24): `set-enhance.test.ts`' two P208 cases that read `{ clean, motion: false }` in the edit now read no `enhance` (the normalisation), every other assertion kept; two cases are added for it.

**Tests (+5).** `scene_api.rs` +1 (the mirror: the crop with motion off, the drift with it on); `set-enhance.test.ts` +2; `flags-identity.spec.ts` +1; `enhance-panel.spec.ts` 1.

**Tier 3** (D1):
- Rust **1145 / 0 / 5** (`cargo test --workspace`, `.env` loaded);
- Vitest **766**; `pnpm e2e` 59 passed (keyed `build:e2e`);
- the two flags suites as above;
- `pnpm check` exit 0.

**Push 4** (not waited on): P206a to P209, read at P210's start. Known issue 11 (the lavapipe SIGSEGV) applies: one re-run of the failed job if it shows.

**Open.** 35, 39. Known issues 5, 8, 11 (P212, P210, watch). Next: P210.

## Entry 76 - 2026-11-13 - P210: the AI plan end to end

**Push 4's CI** (run 43412796622 on `0dd99db`, P206a to P209): attempt 1 failed only on the lavapipe SIGSEGV in `golden_frames` (known issue 11); one re-run of the failed jobs passed everything: 33 goldens (23 at 0.9997, 3 at 0.9999, llvmpipe LLVM 21.1.8), Vitest 766, Playwright 59, the media cases 25 passed with 1 flaky (the first-run model download, known issue 3) and 1 skipped, the flags cases all passed with 1 skipped. Known issue 11 has now shown on 3 of V6.2's 4 pushes (1, 3, 4), each time cleared by one re-run.

**A correction to Entry 75.** It said `FLAG_SUITES` gaining `enhance-panel.spec.ts` makes CI's media job run it. It does not: CI runs the flags suites with `--grep @no-gpu`, and neither `enhance-panel.spec.ts` nor `flags-identity.spec.ts` has such a case (the run's log names neither). Both run on D1 only, as planned for their acceptance. Entry 75's line is struck through and points here.

**What changed.**
- **`fake-api.ts`' `plan` option** (D-444): absent by default, so `/plan` still answers 404 and every existing suite is unchanged. With it, a request without the fake's bearer is 401 (as the server, D-494), and one with it gets `response` after `delayMs`, or `failure`. `api.setPlan` changes it later (for "Regenerate plan").
- **`web/tests-e2e/fixtures/plan/speech_60s_portrait.json`**, a model's `PlanResponse` for the reference clip's cloud transcript. It was made by hand from TE-15's DeepSeek Flash answers for `a01-scriptA` on the items of P206's `all_kinds.rs`, whose word indexes are the cloud transcript's: the hook ("I almost quit making videos", accent "making"), two emoji, four emphases (one a punch word), two zooms and two icons. That is 11 items, and the browser's validation keeps all of them. It sits beside `fixtures/cloud/`, where the e2e fixtures live. The build guide's "a plan from P211's first run if available" was not available: P211 comes after.
- **`helpers/plan-fixtures.ts`:** the cloud answer with three marker words planted at words no item points at (`Zorblax`, `Quintessa`, `Vexmoor`); the recorded plan and its kinds; the regenerated plan (3 of its items, a new post caption); and `signedInPlan()`.
- **`ai-plan.spec.ts`** (new, in `FLAG_SUITES`), 11 cases:
  - *Signed in, the switch on, one clip transcribed in the cloud:*
    1. One `POST /plan`, its words the transcript as heard, markers included. `plan_result` is `{ model, ok, items 11, dropped_by_reason {} }`. No fallback line. Only `POST /api/v1/plan` carries a marker word, and no request carries any of 20 pieces of 32 bytes of the clip. The list shows the model's 11 items in time order, "11 of 11 visuals on", the text for the post and "Regenerate plan". axe 0.
    2. Each Copy puts its text on the clipboard.
    3. At the emoji's word ("nobody") the caption shows it, and the pointer finds a caption word with the emoji drawn over the block.
    4. Each of the 11 items switched off (10 of 11), then undone (11 of 11).
    5. The export says "4 words emphasized" and "7 visual moments", and `export_done` carries `items_kept: 11, items_disabled: 0`.
    6. Run again: a new clip whose scene is refused once after its plan was kept (`failNextSetScene`); "Try again" makes no request, shows the same 11 items and sends no second `plan_result`.
    7. "Regenerate plan": one request, the 3-item plan and its new caption; then a 429 `plan_quota` makes a second request, says "…this month's AI plans are used…" and changes nothing. axe 0.
  - *Signed out* (transcribed on the device): no `/plan` request, only V4's kinds, the sign-in line once, and `plan_result` `{ rules, signed_out }`. No request carries the media.
  - *The switch off* (Settings, then the clip): no `/plan` request, the rules plan, no "Regenerate plan", no fallback line, `plan_result` `{ rules, off }`. No request carries a marker word or the media.
  - *Fallbacks:* 502 `plan_unavailable` and 429 `plan_quota`. Each makes one request, gives the rules plan and no text for the post, and shows its line once.
- **Read in the first run:** case 6 first used `failClip` on the ready clip. A ready clip forced to `failed` keeps its files open, so its run again failed `E_STORAGE_IO` ("Offcut could not save on this device"). That is a fault of the hook, which skips the clip machine on purpose, not of a real failure. The case now uses a failure during processing.
- **Known issue 8** ("Planning the edit" not shown) moves to P211: the fake answers at once, so the wait can only be read on the real API, and the founder judges it at CP 4.
- **Docs:** TS §5 rows for the spec, the helper and `fixtures/plan/`. "As read (P210)" under D-444, D-468, §13.4's row and §14.1.

**`ai-plan.spec.ts` twice on `dist-flags/`** (D1, keyed `build:e2e:flags`, `--project=media-flags`):
- Run 1 (spec alone): 9 of the 11 cases passed. Case 6 failed as read above, and case 7 did not run after it. After the fix, the signed-in group's 7 cases passed (44.5 s with setup).
- Run 2, inside the whole of `FLAG_SUITES`: all 11 passed. Signed-in cases 5.8 s, 0.2 s, 0.7 s, 2.1 s, 17.6 s (export), 5.7 s, 0.9 s. Signed out 1.1 min (device transcription). Switch off 5.1 s; 502 5.7 s; 429 4.7 s.

**V6.1's flags suites in `dist-flags/`** (D-444), the same run: 47 passed and 1 skipped (`rejections.spec.ts`' standing skip), in 13.5 min. That covers route-long 9, rejections 13, long-resume 6, high-res 4, flags-identity 2 and enhance-panel 1, besides `ai-plan`'s 11 and setup's 2. The Enhance switches took 17 ms (Motion) and 81 ms (Voice).

**Declared.** No existing test case changed. `fake-api.ts` only gains an option and a method. `FLAG_SUITES` gains one name.

**Tests (+11).** `ai-plan.spec.ts` 11.

**Tier 3** (D1):
- Rust **1145 / 0 / 5** (`cargo test --workspace`, `.env` loaded; no Rust changed);
- Vitest **766**; `pnpm e2e` **59** passed on a rebuilt keyed `build:e2e` (`dist/` unchanged);
- the flags suites as above;
- `pnpm check` exit 0; the gate `gate: ok`.

**Not pushed** (push 5 is P212).

**Open.** 35, 39. Known issues 5, 8, 11 (P212, P211, watch). Next: P211 (the real product, CP 4; five real calls, about $0.01, at the founder's word).

## Entry 77 - 2026-11-13 - P211: the real product, checkpoint 4 (readings)

**The real product on D1, read for speed, cost and look** (TE-15's product read, E-11; both in `docs/v6.2/experiments.md`). The setup:
- the local API with the real DeepSeek key, `PLAN_ENABLED=true`, `deepseek-flash`;
- `dist-flags/` behind a scratch proxy, so the app and the API share one origin;
- transcription on the device for the agent's runs;
- signed in as a local test address through a magic link written into the local database (no mail sent);
- the reference clip five times, from a throwaway Playwright driver (deleted, never committed).

**Every call** (six, listed one by one in `experiments.md`):
- **What happened:** all six answered 200 on the first try, with no retry, no item skipped by the parse, a hook title in every plan and no fallback.
- **Speed:** 4.0 to 5.3 s in the browser.
- **Size:** 7,433 input tokens each (7,296 cached after the first) and 902 to 1,167 output tokens.
- **Cost:** the server's spend counter says 21,146 µ$ (about $0.0035 a plan, cached input counted at the full price); DeepSeek's balance went $1.80 → $1.79.
- **The extra call:** the first attempt of the driver hung on its own bug after one call (a locator read with no timeout), so it was stopped and run again; that call is call 0.

**Drops** (10 of 63 items, median 14.6%, over TE-15's 10% line):
- `zone_taken` 5, an icon placed on a word inside the list's span;
- `number_unresolved` 4, the device transcript writes "$12 ,000";
- `anchor_rule` 1.

**E-11:** `plan_result` and `export_done` arrive in the local sink with every V6.2 field (`items_kept`, `items_disabled`, `enhance_off ["voice", "motion"]` with both off) and no content. Pass.

**Captures and exports** are in `~/v6.2-review/product/`, with a README for the founder: the two exports (the defaults; Voice cleanup and Motion off), the editor, settings, and each item of run 1 at its time.

**Four findings, put to the founder:**
1. The Visuals tab lists items the validation left out, with their switch on ("10 of 10 visuals on" with 8 drawn), and `items_kept` counts them.
2. The Hook title row's description is the whole transcript (its words are the clip's).
3. "What we changed" says "Voice cleaned" with Voice cleanup off (`summary.rs` always said true).
4. The drop rate above.

**A mistake of the agent's.** The local stack was left for the founder with cloud transcription off (`TRANSCRIBE_ENABLED=false`, set for the agent's runs), and the message did not say so. The founder found no Cloud option. The API was restarted with it on (17:15 UTC). A stack handed over for a checkpoint now runs the product's own settings, and the message says what differs.

**The founder's answers (CP 4, 2026-11-13).**
- **Fix 1, 2 and 3:** P211a.
- **The hook title:** fix 2 only, the row; nothing else about the hook.
- **The post caption:** shorter: one or two sentences, at most 150 characters, asked in the prompt; the 2,200-character check stays. The founder had read it as a caption for Instagram and other social sites. P211b, with a re-read of about $0.02.
- **The landing page:** "Start free" becomes "Start creating". P211a.
- **Finding 4:** not asked for.
- **Still to come after P211a and P211b:** the go, and the founder's read of known issue 8.

**Open.** 35, 39. Known issues 5, 8 (the founder's read at CP 4), 11. Next: P211a, then P211b, then the founder's go.

## Entry 78 - 2026-11-13 - P211a: the founder's CP 4 fixes

**Asked for at CP 4** (Entry 77): fixes 1, 2 and 3, and "Start creating" on the landing page. Recorded as D-504 to D-507 in the plan.

**What changed.**
- **Fix 1, the list shows what is drawn (D-504):**
  - `set_scene` now also answers `kept`, the ids of the plan's items its validation kept. It reads its input a second time and validates it once more, so `scene_of` and the two tests that build `SceneReport` are unchanged; `KeptReport` flattens `SceneReport` and adds the field.
  - Every caller of `setScene` stores the ids (`clip-store`'s `planKept`, `setPlanKept`): the pipeline, the three review updates and the preview's reload.
  - `listedItems` is the one rule: with `ai_plan` on, only the kept items; with it off, or before a scene says, every item, as in V6.1. The Visuals tab uses it, and so does `export_done`'s `items_kept` / `items_disabled`.
- **Fix 2, the hook row (D-506):** the Hook title row's description is the hook's own text (the plan's validated `extras.hook`), no longer its words, which are the whole clip.
- **Fix 3, "Voice cleaned" (D-505):** `Scene` keeps whether the edit's voice is `Clean`, and `summary()` reports that as `voice_cleaned`. It is true for every V5 and V6.1 edit, so their summaries are unchanged; with Voice cleanup off (`Level`) "What we changed" no longer says "Voice cleaned".
- **The landing page (D-507):** `landing.cta.startFree` reads "Start creating" in the top bar, the hero, pricing and the final call. The key keeps its name; two comments that quoted the old words are updated.
- **The gate:** two ALLOW patterns for the lines this changes, `protocol.ts`' one-line `SceneReport` (now a block with an optional `kept`) and `scene_api.rs`' `to_js(&SceneReport { dropped, chunks })`.

**Tests (+4).**
- `scene_api.rs` +1: the ids kept, as many as `validate_plan` keeps with a word edit, none for a refused plan, and the answer's shape.
- `offcut-scene`'s `lib.rs` +1: `voice_cleaned` false with `Level`, true with `Clean` and with `Enhance::v5()`, the items counted the same.
- `start-export.test.ts` +1: an item the scene left out is not in `items_kept`; `listedItems`' three cases.
- `ai-plan.spec.ts` +1: a plan with one more item that the validation leaves out (an emoji past the transcript's end). The list shows the 11 kept, "11 of 11 visuals on"; `plan_result` counts the drop; the Hook title row reads "I almost quit making videos" and none of the transcript.

**Declared.** No existing test case changed. `SceneReport`'s `kept` is optional in `protocol.ts`, so the Vitest fakes that answer `{ dropped, chunks }` are unchanged.

**Browser runs** (D1, keyed builds):
- **`dist-flags/`:** `ai-plan.spec.ts` 12 of 12, the new case in 4.9 s; `enhance-panel.spec.ts` 1 of 1 (Motion 18 ms, Voice 57 ms, inside the 150 ms budget with the second validation); `flags-identity.spec.ts` 2 of 2.
- **Read along the way:** `flags-identity`'s case 1 failed once, because the run had a fresh `dist-flags/` and a stale `dist/`. The render-cache key holds `RENDERER_VERSION`, a hash of the render WASM, so two builds of different WASM give two keys by design. It passed on the two builds made from the same tree.
- **`dist/`:** `pnpm e2e` 59 passed (the landing page with "Start creating"); `review-edit.spec.ts` and `export-free.spec.ts`, 30 passed with setup (the flags-off list and summary unchanged).

**Tier 3** (D1):
- Rust **1147 / 0 / 5** (`cargo test --workspace`, `.env` loaded);
- Vitest **767**;
- the browser runs as above;
- `pnpm check` exit 0; the gate `gate: ok`.

**The local CP 4 stack** serves the rebuilt `dist-flags/`, so the founder sees these fixes on a reload. Its API now runs from a copy of the binary in the scratchpad, so the workspace tests could rebuild `target/debug/offcut-api.exe` (Windows locks a running file); cloud transcription is on.

**Not pushed** (push 5 is P212).

**Open.** 35, 39. Known issues 5, 8 (the founder's read at CP 4), 11. Next: P211b (the post caption at most 150 characters; a re-read of about $0.02), then the founder's go.

## Entry 79 - 2026-11-14 - P211b: a shorter post caption

**Asked for at CP 4** (Entry 77): a shorter post caption, one or two sentences of at most 150 characters, to post on Instagram and other social sites. Recorded as D-508.

**What changed.**
- **The prompt:**
  - `prompt.rs`' extras line asks for the post caption in "one or two sentences and at most 150 characters" (`POST_CAPTION_TARGET_CHARS`, new);
  - the output schema's `maxLength` and the validation's `POST_CAPTION_MAX_CHARS` stay 2,200, so a longer answer is still kept, not dropped;
  - the system message grows from 16,500 to 16,524 characters.
- **`system_prompt@v2.snap`:** that one line changes ("one or two sentences and", 2200 → 150). It was new in P186, so it is not a snapshot of the gate's base.
- **The recorded request:** `request.recorded.json` holds the new length, 16,524, from this re-read's record, and `deepseek_adapter.rs`' comment says so; every other field is as recorded before.

**The re-read** (TE-15, `experiments.md`; the founder's yes at CP 4):
- **Calls:** 16 Flash calls on the 15 transcripts (one parse retry), $0.0171.
- **Captions:** every one 79 to 148 characters (median 103), one or two sentences, all 15 kept by the validation.
- **The hook:** kept 15 of 15.
- **Drops:** median 12.5% (11.1% at P206c's second re-read). The reasons moved between kinds whose paragraphs did not change; read as variance.

The annotated plans are in `~/v6.2-review/p211b/plans/`.

**Declared.** `deepseek_adapter.rs`' recorded length (16,500 → 16,524) and its comment, as in P206c (Entries 71, 72). No assertion changed.

**Tests.** `offcut-plan` and `offcut-api` 415 passed, 0 failed (`.env` loaded); clippy clean.

**The local CP 4 stack** gets a rebuilt API with this prompt, so the founder's runs show the short caption.

**Not pushed** (push 5 is P212).

**Open.** 35, 39. Known issues 5, 8 (the founder's read at CP 4), 11. Next: the founder's go at CP 4, then P212.

## Entry 80 - 2026-11-14 - P211: the founder's go at checkpoint 4

**The founder's go (2026-11-14):** "go i have verified everything". They ran it on the local stack (the rebuilt `dist-flags/` with P211a's fixes, and the API with P211b's prompt and cloud transcription on).

**P211's acceptance:**
- the readings recorded, every call listed (Entry 77, `experiments.md`);
- the founder's go recorded (here);
- the commits `371c935`, `ddf5a92` (P211a) and `d2be873` (P211b).

**Known issue 8** ("Planning the edit" not shown; the plan's 4 to 5 s wait inside "Finding visual moments") had no separate word from the founder, so it stays open.

**Open.** 35, 39. Known issues 5, 8, 11. Next: P212 (copy-back, the full runs, push 5, merge, tag).

## Entry 81 - 2026-11-14 - P212: copy-back and close

**Copy-back (§20).** Each edit is marked "(V6.2, as built)":
- **TS:** §7 (the V6.2 lint edges, `png` in `offcut-render`), §22.1's `POST /plan` row (bearer required), §39.3 item 35 (the plan's assumptions as measured), §40.2 (the five kinds, `HookTitle.accent` an index into the hook, the closed `IconId` and `EmojiId`, `Density` and `HookMissing`), §40.4 (V-1 as one rule, the zoom rules, V-9, punch words, the hook, the extras, D-508), §40.7 (DeepSeek, the route's order, the deadlines, the logs), §40.8 (the call sequence, the plans store, run again, `kept`), §41.2 (DC-8's V6.2 part, DC-16, D-440), §47.2, §47.3, §47.5, §52 and §53.1. TS §5's rows were added as the files appeared.
- **PS:** §10 (the account, the sign-in toast, "Start creating"), §11 (the quotas), §12.8 (the Visuals tab and "Text for your post"), §12.16 (the look and the Enhance panel).
- **BP:** §0's V6.2 row and §8A.2's as-built paragraph.

**Tier 4** (D1, keyed builds of the final code, both rebuilt):
- Rust **1147 / 0 / 5** (`cargo test --workspace`, `.env` loaded);
- Vitest **767**; `pnpm e2e` **59**;
- the media run on `dist/`: **113 passed, 1 skipped** (50.8 min, none flaky);
- `FLAG_SUITES` on `dist-flags/`: **48 passed, 1 skipped** (14.1 min): ai-plan 12, enhance-panel 1 (Motion 18 ms, Voice 58 ms), flags-identity 2, high-res 4, long-resume 6, rejections 13, route-long 9, setup 2;
- the verifier self-test **16**;
- every count at or above D-438's floor.

**Goldens and snapshots:** 13 new goldens and 75 new snapshots; none of `b73fea5`'s changed (the gate's rule 6).

**§19:** every box ticked with its evidence but two, which are the founder's: `AI_MONTHLY_CAP_USD` on Render (open item 1; not read while `PLAN_ENABLED` is false), and the merge, the deploy, §14.2's checks (the agent's, after the merge) and the tag.

**Push 5** (P210 to P212), waited on: its CI read follows in the closing note after the merge.

**For the founder, in order:**
1. **Render:** `PLAN_ENABLED` unset or `false` (unset, nothing else of the plan is read). The other plan variables may wait for the turn-on (§14.3).
2. Mark PR #17 ready and merge.
3. After the agent's §14.2 checks, tag `v6.2` (or tell the agent to).

**Open after V6.2:**
- 35: the privacy page names DeepSeek before `ai_plan` goes on in production;
- 39: CP 3's points left for the quality pass;
- open item 1 (the cap);
- known issues 5 (§14.2's plan check reads the 401 or uses a bearer, as read in P191), 8 ("Planning the edit"), 11 (lavapipe, 3 of 4 pushes, each cleared by one re-run).

## Entry 82 - 2026-11-14 - V6.2 closed: merged, deployed, checked, tagged (outside a prompt)

**Merge.** The founder marked pull request 17 ready and merged it as `57d9a3e` on 2026-11-14. Tagged `v6.2` on `57d9a3e` and pushed by the agent at the founder's word (2026-11-14).

**The `main` run, 43567630788.** Attempt 1 failed only on the lavapipe SIGSEGV in `golden_frames` (known issue 11). The founder re-ran the failed jobs; attempt 2 passed every job (`ci`, `e2e-media`, `deploy-api`, `deploy-web` with its smoke) and deployed.

**§14.2's live checks (agent, 2026-11-14), with `PLAN_ENABLED` off on Render:**
- `/healthz` through the site reads `57d9a3e`;
- an unsigned `POST /api/v1/plan` answers 401 (known issue 5's reading, D-494);
- the live bundle reads `ai_plan:!1` and `motion:!1` (both off);
- `check-headers` passes;
- the deploy smoke: 1 passed.

**Flags in production, the founder's call (2026-11-14, for a creator demo): every flag on**, knowingly ahead of open item 35 (the privacy page naming DeepSeek) and open items 24 and 27 (`long_video` on Groq's free tier).
- Render: `PLAN_ENABLED=true`, `deepseek-flash`, the cap at 50 USD (open item 1's value), prices 0.30 / 1.20 USD per 1M tokens.
- Vercel: `OFFCUT_FEATURES_ON=long_video,high_res,ai_plan,motion`; `deploy-web` green on attempt 6; the live bundle reads all four on (`!0`).
- **Gotcha:** Vercel's "Add variable" form defaults Type to Secret, and `vercel pull` in CI writes a Secret variable as the literal `[SENSITIVE]`, so a flag variable must be Type Config.

**Known issue 11** has now stopped 4 of V6.2's 6 runs (pushes 1, 3 and 4, and `main`), each cleared by one re-run. Suggested, not done: retry or isolate the golden step, or pin llvmpipe.

**Open after V6.2:**
- 35, **now urgent**: `ai_plan` is on in production before the privacy page names DeepSeek;
- 24 and 27: `long_video` is on in production on Groq's free tier;
- 39: CP 3's points left for the quality pass;
- known issues 8 ("Planning the edit") and 11 (lavapipe).

## Entry 83 - 2026-11-14 - A top-level README for recruiters (outside a prompt, on `main`)

**What.** `README.md` at the repository root, which had none. It is written for recruiters and engineers reading the public repo: what Offcut does, the architecture (with a diagram), the role of each crate, the engineering highlights, testing, CI/CD, the layout, how to run it, and what is live through `v6.2` against what is still to come.

**Where.** Committed and pushed directly to `main` at the founder's word (2026-11-14). It is a document only, and no code changes.

**Checked.** Every figure and file named was read from the repository on 2026-11-14: about 66,000 lines of Rust and 46,000 of TypeScript, 950 `#[test]` functions, 40 Vitest files, 21 Playwright specs, 328 commits on `main`. Features still planned (V6.3 onwards) are listed under "Next", not as live.

## Entry 84 - 2026-11-18 - V6.3 Setup: the documents, the gate, the floor

**What.** V6.3 "Cuts and the Assembly" opens on `v6.3-build`, made from `origin/main` at `c61c79d` (D-509). Committed: `docs/v6.3/` (`v6.3implementation.md`, `coding-promptsv6.3.md`, `audit-resolution.md`, and `v6.3plan.md`, the speed plan of 2026-11-14, kept as history under a "superseded" banner), `scripts/v63-gate.sh` (D-527) with its TS §5 row, and the spec edits of 2026-11-18 (plan §21.1).

**How it was decided (2026-11-18, the founder).**
- The speed plan was dropped for V6.2's careful way (D-520), with Tooscut read in every prompt (D-523). The plan was audited, revised end to end (D-509 to D-552), re-checked and patched; `audit-resolution.md` lists every finding, its check against the code, and its fix. Verdict: ready.
- F-1 to F-4 as answered on 2026-11-14; F-5 revised (known issue 11 watched, not pre-fixed, D-522); F-6 and F-7 withdrawn; **F-8 A** (prompt v3 only through `PlanRequest.cuts`), **F-9 yes** (two derived fixtures), **F-10 A** (`startAsV5()` turns cuts off; case 2's line in P235, case 3 in P238), **F-11 yes** (the rules' backfill merged into the model plan before it is stored). D-521 ("Planning the edit", known issue 8, in P213); D-529 (open items 35, 24 and 27 left as they are).
- **Ship in 3 days, in batches** (the founder, later on 2026-11-18): the runner `sh2clips/CLAUDE.md`, outside the repository, runs day batches of up to 3 prompts and two overnight batches of 5 (N1: P218-P222; N2: P231-P235), each after one round of the founder's answers to every decision the batch can foresee. Tests are targeted per prompt and broad once per batch. It replaces only the prompts' "How to use", D-520's session rule and "Think first"'s test-before rule; the prompts' contents do not change. Batch B1: Setup, P213, P214.

**DECLARED CHANGE (spec, DC-21).** The rules plan's conservative cuts with `cuts` on (D-518, F-1): TS §36, INV-5's header, §39.1, §41.1 and §41.2; PS §8 principle 7, §9.2.1, the rule-only row and an acceptance line; BP §2's row: each with a "Was" note. TS §44 carries a note: the plan binds where it refines §44 until P240.

**As read (Setup).**
- Entry 83 was already taken (the README merge on `main`), so V6.3's first entry is 84; the plan's references were renumbered.
- The README merge (`c61c79d`) added `README.md` with no TS §5 row, so `check-file-tree.mjs` failed on `main` itself; the row is added here.

**The floor (V6.3's baseline, D1).** Rust: 1,147 passed, 0 failed, 5 ignored (`cargo test --workspace`). Vitest: 767 passed (40 files). `pnpm e2e`: 59 passed (a fresh keyed `build:e2e`; `web/dist` was from 2026-11-14). The build held P213's uncommitted change, which in a flags-off build draws the same four steps, so the count is the baseline's.

**Found, not fixed.** Open item 25 (the render worker configures its decoder with `avcC` only, so an HEVC clip or part file cannot be previewed) names "V6.3, part copies", but the V6.3 plan schedules no prompt for it. V6.3's stitched short and specs use H.264, so nothing in V6.3 fails; HEVC part files are previewed first by V6.4's long path. For the founder: in V6.3 (P230, beside the second decoder) or in V6.4.

**Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P213 ("Planning the edit"), in batch B1.

## Entry 85 - 2026-11-18 - P213: "Planning the edit" shown (batch B1)

**What changed.** While the AI plan is asked for, the processing card shows a fifth step, "Planning the edit" (`planCopy.processing`, already written in V6.2), turning while the request is out and ticked when it comes back however it ends. A run that asks for no plan shows the four steps exactly as before. Known issue 8 closed.
- `state/clip-store.ts`: `planning?: "asking" | "answered"`, and `planningEdit()`, which sets it only while the clip is processing. Each run, retry and cancel starts without it (`acceptedFields` builds from `empty()`).
- `usecases/choose-plan.ts`: `startPlan` sets `asking` before and `answered` after `planFor`, only when it really asks (`reasonNotToAsk` is clear and no plan is kept for the clip).
- `ui/components/processing-steps.ts` (new): `STEPS`, `stepStates` (moved, unchanged), `shownSteps`, `stepLabel`. `ProcessingCard.tsx` and `EditorLayout.tsx`' screen-reader line draw `shownSteps`.

**Differs from the plan (As read under D-521).** A store field, not two feed lines: `ProcessingFeed.tsx` draws every feed line as a chip, so feed lines would have added a visible chip. The step comes **after** the four, not between captions and visuals, so the four keep their places (`cancel.spec.ts` finds steps by position). The lines sit in `startPlan`, where the request is made, not in `run-pipeline.ts`.

**DECLARED CHANGE.** `ClipState` gains an optional field; `ProcessingCard`'s step list, with `ai_plan` on and signed in only.

**Tooscut.** `frame-renderer.worker.ts`, `RenderProfileData` and `getAndResetProfile`: a worker's counters that the caller pulls and resets, `null` when there is nothing to report. Not adopted: the card subscribes to a store the use-case pushes to. The "nothing to report, so absent" idea matches `planning` being absent when no request is made.

**Tests.** New `processing-steps.test.ts` (5 cases: the four steps for every stage and feed, unchanged; the plan's step running, then done, after the four; the labels) and `choose-plan.test.ts` (6: asked; not asked when off, signed out or offline; a kept plan; a clip no longer processing). Touched modules' tests: 13 files, 283 passed. `tsc --noEmit` and eslint on the touched files clean. The flags-off e2e floor (59 passed) ran with this change in its build.

**Pre-answers used (B1).** None needed by this prompt.

**Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P214 (read before building; the derived fixtures).

## Entry 86 - 2026-11-18 - P214: read before building; the derived fixtures (batch B1)

**What.** Every "P214 confirms" of the plan read from the code, the fixtures and Tooscut; F-9's two fixtures made. No product source changed.
- `docs/v6.3/tooscut-study.md` (new): every file and routine of the plan's §5 Tooscut column, per prompt, in prose: the problem, the idea, the edge cases its tests cover, adopt or not. No code (the acceptance grep is empty).
- `docs/v6.3/experiments.md` (new): TE-32, TE-22, TE-17 (part copies) and D-516's rows, empty; the fixtures' reads.
- `fixtures/manifest-v63.json` (new) and `gen_fixtures.sh` step 6b: `speech/speech_60s_markers.mp4` (the portrait recipe with a keyframe every 4 s, scene cuts off, white frames at 5, 15, ..., 55 s) and `speech/speech_20s_long_pause_4k.mp4` (3840x2160, a keyframe every 4 s). The generator builds, stamps (`v63_manifest_sha256`) and probe-checks the new manifest. All 32 fixtures regenerated in 2 min 24 s; step 8 passed.
- TS §5 rows: `manifest-v63.json` and the six `docs/v6.3/` files.

**As read (P214)** (pre-answer used: a small mismatch is fixed minimally and recorded; none changed a contract, a proof or the product):
- **The new fixtures live in their own manifest.** The plan's first try, `manifest-long.json`, failed `route_probe.rs`' `the_long_fixtures_route_as_their_manifest_says`, which pins that manifest at four fixtures; `manifest.json` is read row by row by V5's tests. A third manifest changes no test (under D-531).
- **The reference recording has its own white frame** (uniform luma 255) at 4.033 s, also in `speech_60s_portrait.mp4`; the markers are uniform luma 235. `stitched.spec.ts` expects it or avoids it (under D-531).
- **`processPrepared` takes more** than §12.4 named: `run`, `edit` and `startedAt` are used by steps 11 to 14 (under D-550).
- **No clip restore exists before V7** (`start-app.ts`); `restore-session.ts` is the account session. P234's "restore" is a short's run starting again, from its record and part files (§12.6).
- **`stsd` and the tables:** `boxes::descend` gives a `BoxHeader { start, body, end }`, so `stsd` is `start..end`; `read_ctts` and `read_elst` are public. `ok_bframes.mp4` and `rej_hevc.mov` have B-frames, `ctts` and an edit list; **only `rej_hdr_hlg.mov` has a `colr` box** (P228 reads it) (under D-512).
- **The reader:** `fileRandomAccess(file: Blob)` takes any `Blob`, so an OPFS file is read in place the same way (under D-549).
- Confirmed as planned: every name of §6 is free; `EditState` and `ChangeSummary` have no `deny_unknown_fields` (§15's rollback holds); the labelled set has no clip duration, so §7.3's rule (last word's end plus 1,000 ms) stands; the speech fixtures already carry `.pcm48.f32` (generator step 7), which P222 can read for the pause fixture.

**Tooscut.** Read once for the release, into `tooscut-study.md`. Each prompt still reads its own routines and records adopt or not.

**Tests.** Every test that reads `fixtures/.gen` against the regenerated set: `offcut-dsp` (`chain_no_clicks`, `duration_preserved`, `level_only`, `loudness_target`, `program_identity`, `prosody`) and `offcut-mp4` (`demux_fixtures`, `mux_reorder`, `probe_rejections`, `route_probe`): 87 passed, 0 failed, 1 ignored (as before).

**Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: batch B2 (P215, P216, P217).

## Entry 87 - 2026-11-18 - P215: `SourceMs` and the Assembly (batch B2)

**What.** A short is a validated list of source parts in play order, with its source's duration; `Assembly::whole` is provably the identity (TS §44.1, §44.2; D-532, D-536, D-537, D-538).
- `units.rs`: `SourceMs` (the derives and serde of `TimeMs`, `new`/`get`, no `From`). `tests/ui/source_ms_rejected.rs` (new) + its `.stderr`: a `u32`, `TimeMs` or `OutMs` where a `SourceMs` goes, a `SourceMs` where a `TimeMs` goes, and `.into()` between them all fail to compile.
- `assembly.rs` (new, [ONLY]): `SourceSpan`, `Part`, `PartRole`, `Assembly` (private `source_duration` and `parts`; `Serialize` writes both; `Deserialize` reads a shadow and runs `from_parts`), `AssemblyPos`, `AssemblyError` (+ `Display`), `OpfsPath` (checked by `new` and on read; generated as `string`).
- `limits.rs`: `MAX_PARTS_PER_SHORT = 8`, `MAX_SHORT_DURATION = 90 000 ms` (`PART_COPY_HANDLE` comes with its user, P216). `LIMITS` in `domain.ts` gains both.
- `pnpm gen:types`: `domain.ts` +48 lines, additive only (`SourceMs` brand; the six types after every V6.2 type). TS §5 rows for `tests/assembly.rs` and the ui case.

**Differences from the plan.**
- **`to_recording` at a part's end** (TS says only "None outside every part"): a part holds `s` in `[start, end)`; only when no part holds it does a part's end match, mapping to the end of its stretch. So the round trip is exact over `0..duration` for any assembly, including out-of-order touching parts (where a closed end, as `TimeMap::to_out` has, would answer for the wrong part), and the clip's end maps back when no part starts there. "As read (P215)" under D-532.
- **Check order in `from_parts`:** none, too many, then each part empty / outside, then overlaps (pairwise, any order; touching allowed), then too long. `is_whole` is about the mapping only (one part over `[0, source_duration]`, any role).
- **An existing test changed (founder, pre-flight Q2 this batch: "Plan placement, bump counts").** `lib.rs`' `typescript_declares_every_type_and_limit_once` pins the names of `units.rs`/`plan.rs`/…, the unit brands and `limits.rs`' constants. Only its number literals change: names 81 → 82, brands 25 → 26, limits 21 → 23; its per-name checks now also cover `SourceMs` and the two limits. `limits()` returns 23 entries. TS §43.2's "(V6.1, as built)" note that `limits.rs` is "pinned at 21 constants" no longer holds; P240 copies this back.

**DECLARED CHANGE.** `units.rs`, `limits.rs` (additive); `domain.ts` (additive). No REOPENED CONTRACT.

**Tooscut.** `clip-operations.ts` (`splitClip`, `trimClipLeft`, `trimClipRight`, `findOverlappingClips`, `canPlaceClip`, `isClipsSorted`), its "does not consider touching clips as overlapping" case, DESIGN "Clip Structure", "Sorted Clips Invariant", "No Overlapping Clips on Same Track". Adopted: overlap means each starts before the other ends, so touching is allowed (our `SourceSpan::overlaps`, tested in both orders); empty spans refused. Not adopted: keeping clips sorted (our parts are in play order, out of source order by design) and validating per edit (an `Assembly` is checked once, at construction and on read). Ours is a pairwise scan over at most 8 parts, in Offcut's types.

**Tests.** `tests/assembly.rs` (19, new): every refusal; every refusal on read, `OutsideSource` also when only `source_duration` shrinks; touching parts in both orders; out-of-order parts; the round trip's exact JSON; `to_recording(to_source(t).at) == Some(t)` for every ms of a three-part out-of-order assembly; INV-26 for `whole(d)` at every ms of `0..=d` for d in 0, 1, 1 000, 74 705, 90 000; `joins` ascending; `OpfsPath`'s accepted and refused paths, also on read. `cargo test -p offcut-types`: 93 + 19 + ui 1 passed, 0 failed, 1 ignored (the generator). Clippy clean. No snapshot changed; new: `tests/ui/source_ms_rejected.stderr`. Rust 1,166 (floor 1,147 + 19). Vitest and e2e not run (types only; batch end runs Vitest).

**Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Found, not fixed: none. Next: P216.

## Entry 88 - 2026-11-18 - P216: `SourceMedia`, part files, `short_clip_info` (batch B2)

**What.** A source time maps to a file and a time inside it; parts that share media share a file; a short has a `ClipInfo` (TS §44.8, §10.8; plan §11.3; D-539).
- `assembly.rs`: `PartFile { covers, starts_at, path }`; `SourceMedia` (private, never empty: `whole`, `from_files`, `files`, `file_at`); `plan_part_files`. Kept in `assembly.rs` (522 lines, under D-532's ~550 for a split).
- `limits.rs`: `PART_COPY_HANDLE = 1 000 ms` (assumption, TS §44.8); `LIMITS` gains it.
- `offcut-mp4/src/route.rs`: `source_info` made `pub`; `short_clip_info(source, assembly)`: the assembly's duration, every other field from the `SourceInfo`. `Assembly` imported on a line of its own, so the file stays additive.
- `scripts/v63-gate.sh`: the first `ALLOW` entry, `source_info`'s old signature line (D-539).
- `pnpm gen:types`: `PartFile`, `SourceMedia` (`{ files: PartFile[] }`), `PART_COPY_HANDLE`; additive. TS §5: `assembly.rs`' row names the new types; rows for `tests/source_media.rs` and `offcut-mp4/tests/short_clip_info.rs`.
- `cargo fmt` on P215's `assembly.rs` and `tests/assembly.rs` (P215 committed them unformatted; layout only).

**Differences from the plan.**
- **`SourceMedia` holds its files as a first file and the rest**, so `file_at` returns a `&PartFile` (the plan's signature) with no `Option` and no panic. It serializes as `{ "files": [...] }` through a checked shadow (`SourceMediaWire`, generated as `SourceMedia`). Reading checks what needs no assembly: at least one file; each `covers` non-empty with `starts_at <= covers.start`. `from_files` adds the parts.
- **`from_files`** sorts by `covers.start` and refuses (`BadFiles`) unless each part's range widened by `handle` and clamped to the source (as `plan_part_files` widens it) lies inside **one** file.
- **`file_at`**: the first file in source order whose `covers` holds `s`, end included. A time no file holds (a caller's error, since `from_files` checked every part) gets the last file starting at or before it, or else the first. The time inside is `s − starts_at`.
- **The count test's limits literal** moves 23 → 24 (founder, pre-flight Q2: "Plan placement, bump counts").

**DECLARED CHANGE.** `route.rs`: `source_info` made `pub` (additive, D-539); `limits.rs`, `domain.ts` additive. No REOPENED CONTRACT.

**Tooscut.** `audio-render.worker.ts` `getNeededSourceRegions`; `video-frame-loader.ts` `VideoFrameLoaderManager` (`getExistingLoader`, `disposeLoader`). Adopted: widen each needed range by a padding and clamp it to the source (our `PART_COPY_HANDLE`, clamped to `[0, source_duration]`). Different: Tooscut merges every range of one source into a single hull; we merge only spans that overlap or touch, so parts far apart in a 45-minute source get separate files rather than one copy of everything between them. Not adopted here: the loader cache (one reader per file waits for P230).

**Tests.** `offcut-types/tests/source_media.rs` (14, new): `whole` the identity at every ms (d = 0, 1, 60 000, 90 000); a whole clip's one file; the grouping (overlap shares, widened spans touching merge, touching parts merge, far apart doesn't, source order, clamping at 0 and the end, handle 0); `from_files` accepts in any order, refuses 1 ms short at either end, a missing part, no file, two files that only together cover a group, an empty `covers`, a late first sample; `file_at` at every boundary and between, before and after the files; every time of a three-part short lands inside its file at the right offset; the exact JSON round trip; the checks on read. `offcut-mp4/tests/short_clip_info.rs` (3, new): a 3-part short of a 45-min portrait HEVC source; a landscape H.264 source; on every accepted fixture, `short_clip_info(source_info(p), whole)` equals `validate_probe`'s `ClipInfo`. `cargo test -p offcut-types -p offcut-mp4`: every existing suite unchanged and green (`route_probe` 13, `demux_fixtures` 14, `mux_roundtrip` 20, `probe_rejections` 15, `mux_reorder` 1, units 49 and 93); +17. Clippy clean. Rust 1,183. No snapshot.

**Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. For P227/P233: `from_files` needs `covers.end >= min(part end + handle, source_duration)`; a source whose `mvhd` duration runs past its last video frame could fail that at the source's end (read it when `remux_range` reports `covers`). Found, not fixed: none. Next: P217.

## Entry 89 - 2026-11-18 - P217: `CutKey` and the edit and summary fields (batch B2)

**What.** A cut has a stable name; an edit can restore cuts and switch fillers on; a summary can report cuts; a V5 edit and summary serialize, hash and read exactly as before (D-540, D-541, D-542; TS §10.6).
- `plan.rs`: `CutKey(String)`, built only by `CutKey::of(&Cut)` (`lead`, `trail`, `gap:<after>`, `words:<range.start>`; `KeepGap` none); `as_str`; serialized as its string, checked on read (decimal, no leading zero, fits `u32`); `Ord` = byte order of the strings. Generated as `string`. The deserializer names serde by path, so the `use` line stays (additive file).
- `edit.rs`: `EditState.cut_restores: BTreeSet<CutKey>`, `filler_cuts: bool`, each `serde(default, skip_serializing_if)` and `ts(optional)`; `Default` adds them empty and `false` (its output unchanged).
- `summary.rs`: `ChangeSummary.pauses_shortened: u32`, `time_removed: DurMs`, each skipped while 0, `ts(optional)`. `offcut-scene`'s `change_summary` writes them as 0 until the scene counts its cuts (P223); `Scene::summary` takes them through `..`.
- `scene_api.rs`: `EditInput` gains both with `serde(default)`; `scene_of` copies them into its `EditState`. Every other `EditState` literal in `crates/` already uses `..`; no other `ChangeSummary` literal outside tests.
- `pnpm gen:types`: `cut_restores?: Array<CutKey>`, `filler_cuts?: boolean`, `pauses_shortened?: number`, `time_removed?: DurMs`, `CutKey = string`; additive.

**An existing test changed (founder, B2 pre-flight Q1: "Add the 2 zero fields").** `summary.rs`' `change_summary_keeps_rust_field_names` builds a full literal: it gains `pauses_shortened: 0, time_removed: DurMs::new(0)` (the answer named `DurMs::ZERO`, which does not exist; `new(0)` is the same value). Its assertion and expected JSON are byte for byte unchanged. Count test (pre-flight Q2): names 82 → 83.

**DECLARED CHANGE.** `EditState`, `ChangeSummary` (D-541, D-542); `scene_api.rs` (additive); `domain.ts` (additive). No REOPENED CONTRACT.

**Tooscut.** `clip-operations.ts` `linkClips`, `unlinkClip`; DESIGN "Linked Clips". There an edit names what it changes by id, links are mutual ids, and unlinking clears both sides. Not adopted: we name a cut by what it removes (`gap:12`), not by an id or index, so a restore survives a regenerated plan that proposes the same cut, and a key the new plan lacks is simply ignored.

**Tests.** `tests/cut_key.rs` (7, new): every kind; `KeepGap` none; same removal with another `keep`, `why` or end gives the same key; the string round trip; 21 bad strings refused (leading zeros, signs, overflow, a full-width digit, `keep_gap`, `trail:1`, non-strings); the order is the strings' byte order (`gap:10 < gap:100 < gap:9 < lead < trail < words:20 < words:3`), as a sort with `a < b`; a set serializes sorted without duplicates. `edit.rs` inline (+6): a default state's JSON is still V6.1's literal; a record without the fields reads them empty; one restore round-trips to an exact JSON; `filler_cuts: true` round-trips and `false` is dropped; restores come back sorted and a bad key is refused; the TS fields are optional. `summary.rs` inline (+4): no-cut JSON as V6.2; a stored V6.2 summary reads zeros; counts round-trip and only non-zero ones are written; the TS fields are optional. `scene_api.rs` inline (+3): no fields reads empty; restores and fillers read and the scene builds; a bad key is refused. `cargo build --workspace` green. **Batch-end runs (also P217's acceptance):** `cargo test --workspace --no-fail-fast` (with `.env` loaded, Postgres on 9000): **1,203 passed, 0 failed, 5 ignored** (floor 1,147 + P215 19 + P216 17 + P217 20); full Vitest 778 passed in 42 files (unchanged); `tsc --noEmit` for `web` and `tests-e2e`, `cargo fmt --check`, clippy on the four touched crates, `check-copy-codes`: clean. `pnpm e2e` not run (no UI or pipeline change). No snapshot.

**Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Found, not fixed: none. Next: batch N1 (P218 to P222; P220's five DeepSeek calls asked before the start; P222 ends with the CP 1 package).

## Entry 90 - 2026-11-18 - `lettre` 0.11.24 for RUSTSEC-2026-0560 to 0565 (outside a prompt, founder's ask)

**Why.** CI failed on Setup's push (`9f8bc4d`) at `cargo deny`: six advisories published after `main`'s last green run (2026-11-14) against `lettre` 0.11.23, the SMTP library of `server/src/mail/smtp_mailer.rs` (Brevo, port 2525, STARTTLS). Every step after `cargo deny` was skipped, so CI had run no V6.3 code. The founder: "apply the lettre fix".

**What.** `cargo update -p lettre`: `Cargo.lock` only, two packages: `lettre` 0.11.23 → 0.11.24 and `email-encoding` 0.4.2 → 0.4.3. No `Cargo.toml` change, no new dependency or service, no code change.

**Tests.** `cargo deny check`: exit 0 (no advisory; the duplicate-crate and unused-wrapper warnings are as before). `offcut-api`: the mailer's unit tests 8, `auth_flow.rs` 29, the whole crate 335 passed, 0 failed (with `.env` loaded, Postgres on 9000).

**Production.** `main` still has 0.11.23. The STARTTLS advisory needs an attacker on the path between the API and Brevo. The founder may merge a fix to `main` sooner; otherwise it ships with the V6.3 merge.

**Push.** Pushed to `v6.3-build` at once, outside the push plan, so CI runs Setup through P217 now rather than at P224 (push 1 stays where it is). Open: as Entry 89. Next: batch N1.

## Entry 91 - 2026-11-19 - P218: V-7 and `validate_clip` (batch N1)

**What.** With the clip's duration, validation keeps the cuts that obey V-7 and drops the rest with a named reason, deterministically; `validate` without a duration is unchanged (§7.1, §7.2, D-517, D-543, D-544; TS §40.4 V-7).
- `validate_cuts.rs` (new, 288 lines, `[ONLY constructor of ValidCut]`): `ValidCut { key, cut, removes }`; `validate_clip(plan, t, edits, cfg, duration)` takes the cuts out of the plan, runs `validate` on the rest (so V-1 to V-6 and V-9 are exactly `validate`'s: one shared core, no copy) and then V-7's eight steps in §7.2's order. Kept cuts ascending by `removes.start` (then key).
- `validate.rs` (additive, +15 lines; 509 non-test lines): `ValidPlan` gains the private `cuts: Vec<ValidCut>`, `cuts()` and a crate-private `with_cuts`; `validate` builds it empty, so its behaviour is unchanged (every cut `NotInThisBuild`).
- `config.rs`: `PlanConfig.min_join_gap` 1,500 ms (D-517), `lead_keep_min` 250 ms, `trail_keep_min` 400 ms (§6 constants; `min_keep_gap` and `max_cut_share_permille` already existed).
- `plan.rs`: `DropReason` gains `CutDuplicate`, `CutKeep`, `CutAtKeepGap`, `CutOverItem` at the end; `pnpm gen:types` (`domain.ts`, the union only; `choose-plan.ts`' `Partial<Record<DropReason, number>>` needs nothing).

**Differences from the plan.** (1) `Gap { keep }` removes `[w[k].end + ⌊keep/2⌋, w[k+1].start − ⌈keep/2⌉)`, so exactly `keep` stays when `keep` is odd (§7.1 writes `keep/2` on both sides). (2) An empty `Words` range (`start >= end`) is `AnchorsOutOfRange` (step 1), not `CutKeep`: it names no word. (3) A `KeepGap` outside the transcript is dropped `AnchorsOutOfRange`; a valid one is consumed silently (no cut, no drop).

**Existing tests.** The three named by the prompt call `validate` and pass unchanged: `tests/validate.rs` `case_20_not_in_this_build_each_non_item_field`, `the_non_item_fields_are_dropped_and_the_items_kept`, `validate.rs`' inline test at the `plan.cuts = vec![…]` case. **One existing expected output changed, Decided overnight (reversible):** `tests/ui/valid_plan_private.stderr`, the trybuild proof that `ValidPlan` has no public constructor (INV-21): rustc's note now reads "other private fields `extras` and `cuts`" instead of "other private field `extras`", the direct effect of D-543's private field. The error, the test and what it proves are unchanged. Taken by analogy with B2's standing answer (compile-only change, assertions unchanged). Revert: drop the line and ask for another home for the cuts. The acceptance line "no existing test file changed" is therefore met for every `.rs` file, not for this `.stderr`.

**DECLARED CHANGE.** `DropReason` (four members appended; `domain.ts`); `PlanConfig` (three fields); `ValidPlan` (a private field, an accessor). No REOPENED CONTRACT.

**Tooscut.** `clip-operations.ts` `trimClipLeft`, `trimClipRight`; `tests/clip-operations.test.ts` "prevents negative duration", "prevents zero or negative duration". Tooscut refuses a trim that would leave a duration of zero or less by returning the clips unchanged, silently. Adopted: the minimum (a cut whose span would be empty or whose keep is under its minimum never applies). Differs: we drop the cut and name why (`CutKeep`), so the summary and analytics can count it; nothing is clamped.

**Tests.** `tests/validate_cuts.rs` (18, new): each kind kept with its span; the odd keep; step 1 (`WrongProducer`, `AnchorsOutOfRange` ×6 shapes, `CutDuplicate` by key and by overlapping `Words`); step 2 (six `CutKeep` shapes, the minimums kept, touching words); step 3 (`KeepGap` vetoes, is consumed); step 4 (`CutOverItem`, the item kept); step 5 (from the previous *kept* `Gap`; `Lead`/`Trail` exempt and not "previous"; given in reverse order); the order case (three density drops not counted: 7,750 of 8,000 ms kept, 12,550 if counted); step 6 (11,950 of 12,000 kept; with the trail every cut goes, the `Words` cut too); step 7 (against a kept `Gap`, against `Words`, not against `Lead`); step 8 (one at a time, a later shorter one kept); a `Words` cut never drops a `Gap`; items and drops equal to `validate`'s; `validate` drops all four cut kinds `NotInThisBuild`; determinism; the new reasons' JSON names. `cargo test -p offcut-plan -p offcut-types`: 242 passed, 0 failed, 1 ignored. Clippy (`-D warnings`, all targets), `cargo fmt`, gen-clean, `tsc --noEmit` (web), file tree, gate: ok. Workspace and Vitest at N1's end. No snapshot.

**Found, not fixed (for the founder, morning report).** V-7 step 4 measures `Words` cuts against every kept item's anchors, and D-503's `HookTitle` anchors the whole clip (`0..words.len()`). So read literally, **a model plan with a hook keeps no `Words` cut**. Implemented as written; `Words` cuts are off by default (filler switch) until P236. Question for B3: exempt `HookTitle` from step 4, or keep it?

**Batch.** N1; pre-answers used: none specific to P218 (N1-Q5 flake rule: no flake). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P219.

## Entry 92 - 2026-11-19 - P219: rules cuts and the F-11 backfill (batch N1)

**What.** The rules plan proposes conservative cuts that validation never drops (D-518, DC-21); per F-11 (yes, D-535) a model plan gains the rules' cuts it left alone (§7.3, §7.4).
- `from_rules.rs` (additive, 89 → 167 lines): `from_rules_cuts(events, t, duration)` = `from_rules` plus `Lead { 250 }` (first word after 250 ms), `Trail { 400 }` (more than 400 ms after the last word), `Gap { k, 400 }` at every pause of 1,200 ms or more; never `Words`. `RULES_GAP_MIN_MS` 1,200 and `RULES_GAP_KEEP_MS` 400 are the file's constants; the lead and trail keeps are `PlanConfig`'s minimums. `from_rules` is unchanged.
- `backfill_rules_cuts(model, rules)`: appends each rules `Lead`, `Trail`, `Gap` when the model has no cut of that key and no `KeepGap` at that pause; the model's cuts first, and its own cut wins at a key. Returns the model plan (source unchanged), to be stored as is (P235 wires it before `plansRepo.put`; its WASM entry is P229).
- `validate_cuts.rs`: step 5 is now `Clip::gap_density` (one code for validation and producer), and `producer_cuts` (crate-private) applies steps 2 and 5 and the share for the producer, so a rules plan never carries a cut `validate_clip` would drop.

**Decided overnight (reversible): the producer's share is a greedy cap.** §7.3 says the producer "applies V-7's step 6". Applied literally, step 6 is all or nothing: a pause-heavy clip just over 40% would get **no** rules cut. Instead the producer keeps cuts in ascending order while the total stays within `MAX_CUT_SHARE` (later ones still tried), so the clip keeps cuts up to the limit, and validation still drops none. A clip under the limit is unaffected (every candidate kept). Revert: one loop in `producer_cuts`.

**The pause fixture (N1-Q4's timing source).** No transcript of `speech_20s_long_pause.mp4` exists. `rules_cuts.rs` builds it as the README derives the clip (the reference clip's 9.160–14.160 s, 5 s of tone, its 18.100–28.100 s) from the committed cloud transcript `web/tests-e2e/fixtures/cloud/speech_60s_portrait.json` (+960 ms; a word belongs to a piece when its middle does). The pause after "hand." is 5,620 ms (the 5 s of tone plus the clip's own silence); the rules cut it to 400 ms, 200 ms on each side.

**Existing tests.** `plan_from_rules.rs` (including `no_event_gives_a_valid_empty_plan`) and `validate_rules_plans.rs` are unchanged (frozen; `git diff c61c79d` empty) and pass: they call `from_rules`. `validate_cuts.rs` (P218) passes unchanged after the step-5 refactor.

**DECLARED CHANGE.** `offcut-plan` gains `from_rules_cuts`, `backfill_rules_cuts` (DC-21: the rules plan cuts, behind the `cuts` flag from P235). No REOPENED CONTRACT.

**Tooscut.** `audio-engine/src/effects/noise_gate.rs`: `NoiseGateParams` (threshold, attack, release), `process` (a peak envelope in dB against a threshold, the gate's gain smoothed by attack and release), `time_constant`; its tests "loud signal passes", "quiet signal gated". Adopted as an idea: act on a pause only when it lasts (our 1.2 s minimum, read from word times, is the gate's hold). Not adopted: level gating. A gate closes on any quiet stretch, a breath or a soft word included; we never decide from level, only from the transcript's word times, and keep 400 ms of every pause.

**Tests.** `tests/rules_cuts.rs` (12, new): the 31 labelled transcripts (duration: last word's end + 1,000 ms, §7.3; the loader times written files as the labelled tests do) give items equal to `from_rules`', no `Words`, at least a lead and a trail each, and `validate_clip` drops nothing; the pause fixture; pauses of 1,199 ms left and of exactly 1,200 ms shortened, a trail of 401 ms cut; pauses every 1.6 s keep every other cut (10 of 19), each 1.5 s or more apart; a clip at 62% keeps cuts up to 40% and one more would pass it; a clip at 37% keeps every candidate; F-11: added when left alone (order: model's first), a `KeepGap` vetoes, the model's own cut wins, the stored plan (JSON round trip) validates to the same cuts and drops, density over the union (the model's `gap:1` drops for the rules' earlier `gap:0`: time decides, not plan order), share over the union (a greedy model loses every cut), no rules cuts changes nothing. `cargo test -p offcut-plan`: 110 passed, 0 failed. Clippy, fmt, file tree, gate: ok. No snapshot.

**Batch.** N1; pre-answers used: N1-Q4 (the cloud transcript as the timing source). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Found, not fixed: none new. Next: P220.

## Entry 93 - 2026-11-19 - P220: prompt v3 and the request field; five real calls (batch N1)

**What.** The model is asked for cuts only by a client that asks (F-8 A, D-530), and five real calls show its cuts parse and validate (§7.5, D-519, DC-20).
- `prompt.rs` (additive): `PROMPT_CUTS_VERSION = 3`; `system_prompt_v3()` = `system_prompt()` with a cuts paragraph before "Rules:" (the five kinds as JSON, V-7's limits read from `PlanConfig::default()`: lead ≥ 250, trail ≥ 400, gap ≥ 150 and under the pause, one cut per pause and word, 1.5 s between cuts, 40% at most; never words an item points at); `output_schema_v3()` = `output_schema()` with `cuts` taking a `oneOf` of the five kinds. `catalog` stays `CATALOG_VERSION` (2): the kinds of item are v2's, so a v3 plan passes V-1. `system_prompt()`, `output_schema()` and `user_message()` are unchanged.
- `offcut-api-types` `PlanRequest.cuts: bool` (`serde(default, skip_serializing_if)`, `ts(optional, as = "Option<bool>")`); `deny_unknown_fields` kept. `pnpm gen:types`: `cuts?: boolean` in `api.ts`.
- `server/src/plan/route.rs` (additive): v3 prompt and schema when `body.cuts`, v2 otherwise. A model's cuts already reach the plan through `parse_plan` (serde of `Cut`; an unreadable cut fails the parse and gets the one retry, as an unreadable plan does).
- `web/src/usecases/request-plan.ts`: `planRequestOf(transcript, prosody, duration, o = { cuts: false })`; `cuts: true` only when `o.cuts`. No caller passes it yet (P235 will, from the flag); `features.ts` untouched.

**Snapshots (new, read in full).** `catalog_snapshot__system_prompt@v3.snap` (v2's text plus the 8-line cuts paragraph, nothing else), `catalog_snapshot__output_schema@v3.snap` (v2's schema with `cuts.items.oneOf` of `lead`, `trail`, `gap`, `keep_gap`, `words`; `maxItems: 0` gone). `@v1`, `@v2` unchanged on disk and in the tests. Two tests added at the end of `catalog_snapshot.rs` (named by `PROMPT_CUTS_VERSION`); its existing tests untouched.

**Existing tests (B2's standing rule: compile-only).** `server/tests/common/plan.rs` `request()` and `route.rs`' inline `body()` gain `cuts: false`; no assertion changed. **Decided overnight (reversible):** `plan_cuts_request.rs` puts `#[allow(clippy::unwrap_used, expect_used, panic, indexing_slicing)]` on its `mod common;` line only: the shared harness uses `unwrap`, and every other file that includes it allows these lints crate-wide; this file's own code keeps them (SAB: no disabled lint in new code).

**DECLARED CHANGE.** `offcut-api-types` (`PlanRequest.cuts`, D-530); DC-20 (prompt and schema v3, sent only when asked). No REOPENED CONTRACT. Production's plans do not change: no client sends `cuts` until P235.

**Real calls (N1-Q1: 5 calls + at most 1 re-ask each; N1-Q2: transport rule).** Five `deepseek-flash` calls, thinking off, `json_object`, temperature 0.2, through the server's `DeepseekProvider` and `parse_plan` from a temporary `zz_` example (deleted): `a01` (the reference clip's transcript with times per N1-Q4: 116 words from the cloud fixture, 41 from the README's sentence spans; duration 74,705 ms), `w01`, `w02`, `w03`, `w04` (synthesized times; duration per §7.3). Inputs: in 7,898 / 6,257 / 6,062 / 6,208 / 6,016 tokens; out 723 / 581 / 459 / 549 / 442; 6.2 / 3.7 / 3.1 / 3.7 / 2.9 s. **Every plan parsed on its first answer; no re-ask, no timeout. Cost 13,040 micro-USD (about $0.013).** `validate_clip` (temporary example, deleted): `a01` 6 proposed, 6 kept (7.8 s, 10.5%); `w01` 7 proposed, 6 kept, `TooClose` 1; `w03` 2 kept; `w02`, `w04` no cut proposed. No `words` or `keep_gap` cut proposed. Neither stop condition met (no double parse failure; the share dropped nothing). TE-32 in `docs/v6.3/experiments.md` with the rules beside the model; annotated transcripts in `~/v6.3-review/cp1/model/` (with `a01.plan.json` and `a01.json`, the timed input, for P222).

**Tooscut.** `DESIGN.md` "Unified Transitions": there one design section describes the transition contract and later changes edit that section in place. Not adopted: ours versions a contract by snapshots on disk (`@v1`, `@v2`, `@v3`), each kept and each still produced where it is still served, so an old prompt cannot change unnoticed.

**Tests.** `server/tests/plan_cuts_request.rs` (4, new): no field → v2 (and the body has no `cuts` key); `false` → v2; `true` → v3 and a v3 answer's cuts come back in the response; an unknown field, or a `cuts` that is not a boolean, is 400 and nothing is sent. `offcut-api-types` inline (+1): the field's default, skip and round trip, a V6.2 body byte for byte. `prompt.rs` inline (+1): each v3 cut kind reads as a `Cut`; v3 equals v2 but for `cuts`; the prompt is v2's plus one paragraph. `catalog_snapshot.rs` (+2). `request-plan.test.ts` (+3): no option or `{ cuts: false }` gives V6.2's body byte for byte (a literal) and no `cuts` key; `{ cuts: true }` appends `"cuts":true`; `planFor` sends no `cuts`. **Acceptance:** `cargo test -p offcut-plan -p offcut-api-types -p offcut-api` (`.env` loaded): 487 passed, 0 failed, 1 ignored; Vitest `request-plan.test.ts` 32 passed; `tsc --noEmit` (web), ESLint on both web files, clippy (three crates, all targets), fmt, gen-clean, file tree, gate: ok.

**Found, not fixed.** One unreadable cut makes the whole answer unreadable (`parse_plan` reads `cuts` with serde, unlike `items`, which are skipped one by one). No call hit it; P239's calls will show whether a lenient read of cuts is worth adding.

**Batch.** N1; pre-answers used: N1-Q1 (5 calls, a re-ask allowed, none needed), N1-Q2 (no transport failure), N1-Q3 (no stop condition met), N1-Q4 (a01's times). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P221.

## Entry 94 - 2026-11-19 - P221: `TimeMap::from_segments` and `timemap::build` (batch N1)

**What.** Validated cuts become a `TimeMap` with joins on the 30 fps grid at the quietest allowed point, never in or near a kept word, with no drift; restores and the filler switch honoured (§8, D-510, D-511; TS §40.1).
- `offcut-types/src/timemap.rs` (additive): `TimeMap::from_segments` with the deserializer's four checks, `segments()`, and `CUT_XFADE` (20 ms). `timemap_error.rs` (new): `TimeMapError` (`Empty`, `EmptySource`, `OutOfOrder`, `EmptyHold`), its `Display` the deserializer's words. **DECLARED CHANGE** (`TimeMap` gains a constructor).
- `offcut-plan/src/timemap.rs` (new, 290 lines, `[ONLY]`): `CUT_SNAP` (40 ms), `BuildInput`, `BuiltMap`, `AppliedCut`, `CutKind` (`Lead`, `Trail`, `Gap`, `Words`), `Unplaced` (`NoQuietJoin`, `TooShort`), `build`. Cuts not restored, `Words` only with `fillers`, in ascending order. Each edge snaps to a recording time `x` with `x − removed_before` on the program grid (`FrameIdx::to_out_ms`) within `CUT_SNAP`; allowed only when it is outside every kept word by at least `CUT_XFADE / 2` (a `Words` cut's own words are not kept); the quietest 10 ms window of `SilenceProfile` wins, ties to the earlier; a `Gap` keeps at least `MIN_KEEP_GAP` of its pause. `Lead` keeps 0 and `Trail` the end (no join). Spans that touch merge. No applied cut → `TimeMap::identity(duration)`.

**As read (P221).** (1) "Each edge independently, to a grid point of the program time that edge will have": the start edge's program time is the join; the end edge is snapped as the program would read it without this cut, so every removed span is a whole number of frames and the frames after a join keep their phase. (2) The deserializer's checks are not moved into `from_segments`: `timemap.rs` is additive, so the four checks are written once more and `timemap_from_segments.rs` proves both agree on every list of up to three segments from a set of six, with the same words. (3) `TimeMapError` has its own file: in `timemap.rs` it would raise the count of `lib.rs`' TypeScript test (83) and need a `NOT_GENERATED` entry, a change beyond B2's number-literal rule; in its own file no existing test changes (as `assembly.rs`). (4) `CUT_XFADE` lives in `offcut-types`, the one crate both `offcut-plan` (snapping) and `offcut-dsp` (P222's splices) depend on; a new edge between them would change TS §7's graph. `CUT_SNAP` is `offcut-plan`'s alone.

**Decided overnight (reversible).** The loader of the labelled set moved from `rules_cuts.rs` (P219) into `tests/common/labelled.rs`, included by `#[path]` in `rules_cuts.rs` and `timemap_build.rs`; `rules_cuts.rs`' tests unchanged and passing.

**Tooscut.** `render-engine/tests/frame-rate.test.ts` (all: presets, `frameRateToFloat`, `framesToSeconds`, `secondsToFrames`, round trips, large counts) and `src/types.ts` `framesToSeconds`, `secondsToFrames`, `FRAME_RATE_PRESETS`. Adopted as ideas: a round-trip test of the conversions and a large-count test (ours: 50 joins with every join exactly its start less what was removed before, and the last of INV-5's `ceil(out × 30 / 1000)` frames in the last kept span). Not adopted: rational presets (23.976, 29.97): we output 30 fps only (`OUTPUT_FPS`), and Tooscut converts with floating point where we place every join in integer milliseconds on `FrameIdx::to_out_ms`, absolute, so no error builds up.

**Tests.** `offcut-types/tests/timemap_from_segments.rs` (3, new): a good list equals the deserializer's map (and its `out_duration`, `joins`, `to_out`, `to_src`); each refusal with the deserializer's words; both agree on every short list (over 200). `offcut-plan/tests/timemap_build.rs` (10, new): no cut → identity; every join on the grid, `out_duration` = kept spans, each `Gap` keeps ≥ 150 ms, `to_out`/`to_src` round trip on kept words; 50 cuts with no drift and INV-5's last frame; the 31 labelled transcripts (detector events, edits, `from_rules_cuts`, `validate_clip`): no join in or within 10 ms of a kept word, every join on the grid; a filler touching both neighbours with `fillers` on is placed inside it (both edges in 1,310–1,490 ms) and with `fillers` off nothing is cut; restoring a key removes only it and the six joins stay on the grid; `NoQuietJoin` (a span inside a long kept word; and through V-7, a 160 ms pause the minimum keep leaves no point for); `TooShort` (a trail whose quieter point leaves 10 ms); the quietest point wins and ties go to the earlier; the grep test (`from_segments(` only in the two `timemap.rs` outside `tests/`). **Acceptance:** `cargo test -p offcut-types -p offcut-plan -p offcut-scene`: 476 passed, 0 failed, 3 ignored; `timemap_identity.rs` unchanged (`git diff c61c79d` empty). Clippy (all targets), fmt, file tree, gate: ok. No snapshot.

**Batch.** N1; pre-answers used: none specific (N1-Q5: no flake). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Found, not fixed: none new. Next: P222 (CP 1).

## Entry 95 - 2026-11-19 - P222: program audio splices; checkpoint 1 package (batch N1) — CP 1 answer pending

**What.** A cut clip's program audio is exactly the map's length, with equal-power splices taken from the removed side (§9, D-510; TS §40.6).
- `offcut-dsp/src/program.rs` (additive): `assemble_cuts(out48, map, speech, music, cfg)`. On the identity map, or with music, it returns `assemble`'s answer (identity: `out48` unchanged; music: `Unsupported`). On a map of `Source` segments it lays the kept spans end to end and writes, at each join, a `CUT_XFADE` (20 ms) window centred on it: the outgoing span read on past its end, the incoming one from before its start (both extras are removed audio; `build` keeps every removed span ≥ 20 ms), gains cos/sin. `samples.len() == out_duration × 48`; samples past `out48`'s end read 0. A `Hold` is `Unsupported` (V6.6). `lib.rs` re-exports it.

**STOP QUESTION, Decided overnight (reversible): `assemble_cuts`, not `assemble`.** §9 and P222 say "`assemble` on a non-identity map". The frozen `program_identity.rs` (§2.7) holds `a_map_that_is_not_the_identity_and_music_are_refused`: `assemble` on a map with a second cut out of the middle must be `Unsupported`. No row of TS §41 covers `assemble` (DC-5 is `set_scene`), and §41 says a new row needs the founder. So `assemble` is unchanged and the frozen proof stays green, and the splice is a new entry point in the same file, as D-544 did for `validate` and `from_rules`. INV-10 names `program::assemble` as the only function that changes length; `assemble_cuts` is in the same `[ONLY place that changes duration]` file. **Founder (B3):** (A) keep `assemble_cuts` (P224/P229's WASM entry calls it; INV-10's wording gains its name), or (B) fold it into `assemble` with a new DC row in TS §41 changing `program_identity.rs`' middle assertion, as `P222a`.

**Tests.** `tests/program_splice.rs` (5, new): independent noise either side (two seeds): every 10 ms window across the fade within ±1.0 dB of the level outside; the same 1 kHz tone in phase: the fade's peak at most +3.1 dB, and above +2.5 dB (equal power, not linear); four joins between different tones: the largest step at each at most 1.5 × the input's largest; silent kept spans with markers and a removed second at 0.3: every marker at full level outside the window, the window's only sound the removed side's, rising before the join and falling after; exact length on four maps (one past the voice's end), identity equal to `assemble`, `assemble` still refusing a cut map, `Hold`, music and empty refused. `cargo test -p offcut-dsp` (release): 94 passed, 0 failed, 1 ignored; `program_identity.rs` and `duration_preserved.rs` unchanged (`git diff c61c79d` empty). Clippy (all targets), fmt, file tree, gate: ok. No snapshot.

**Checkpoint 1 package** (`~/v6.3-review/cp1/`, `README.md` there). No crate decodes AAC, so each clip's sound was extracted with ffmpeg 9.0.2 into the scratchpad (48 kHz mono f32); temporary `zz_` examples (deleted) ran `offcut-dsp`'s chain to `out48` and `silence_profile`, the cuts through `validate_clip` and `timemap::build` (fillers off, no restore), and `assemble_cuts`, and wrote 16-bit 48 kHz mono WAVs (N1-Q6). Word times per N1-Q4 (the reference clip: 116 words from the cloud transcript, 41 from the README's sentence spans; the pause fixture: the cloud words, cut as the fixture is derived). The reference clip's sound is 74.517 s in a 74.705 s container; the program reads 0 past it.

| WAV | Cuts from | Proposed / kept / placed | Length | Removed | Joins |
|---|---|---|---|---|---|
| `2_pause_cut_rules` (`speech_20s_long_pause`) | rules | 3 / 3 / 3 | 20.00 → 13.00 s | 7.00 s (35.0%) | 2 |
| `4_reference_cut_rules` | rules | 6 / 6 / 6 | 74.70 → 65.97 s | 8.74 s (11.7%) | 4 |
| `5_reference_cut_model` | P220's model plan | 6 / 6 / 6 | 74.70 → 67.03 s | 7.67 s (10.3%) | 5 |

Plus the two uncut WAVs, three annotated transcripts with every pause before → after snapping and each join's time in the cut WAV (the pause fixture's 5.62 s pause → 0.45 s at 0:04.6), the constants, and five questions (the joins by ear; the 400 ms keep; the 1.2 s threshold; rules or model as the default; the 20 ms fade and 40 ms snap). **The founder's CP 1 answer: pending** (B3; changes become `P222a`).

**Tooscut.** `audio-engine/src/transition.rs`: `get_cut_point`, `get_transition_range` (a window of the transition's length centred on the cut point), `check_clip`, `get_gain` (outgoing `1 − p`, incoming `p`, eased) and its four tests; `mixer.rs` `calculate_cross_transition_gain`; `types/src/transition.rs` `CrossTransition`, `CrossTransitionType`. Adopted: the window centred on the join. Not adopted: linear gain (two uncorrelated voices dip about 3 dB at the middle; ours is equal power, held to ±1 dB by test 1), and two overlapping clips (our extra is removed audio of one recording, read from `out48`, so no second clip and no mixer).

**Batch.** N1; pre-answers used: N1-Q4 (word times), N1-Q6 (16-bit WAV). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11; **CP 1 answer**; the `assemble_cuts` question; P218's `HookTitle` question. Next: B3 (CP 1 answer and any `P222a`, then P223, P224 with push 1).

## Entry 96 - 2026-11-19 - P222: the CP 1 answer (batch B3)

**CP 1, founder (2026-11-19):** "CP 1 everything is fine and it's a go from my end; if it requires quality tuning I will tell." All five CP 1 questions are accepted as built: the joins sound natural; the 400 ms keep stays; the 1.2 s threshold stays; the defaults stay as built (the rules plan when signed out, the model plan with the F-11 backfill for AI); `CUT_XFADE` 20 ms and `CUT_SNAP` 40 ms. **No `P222a`.** Plan §5 row 222 is now `222 ✓`.

**N1's open questions, answered in B3's pre-flight (`batch-answers.md` B3-Q1 to Q4):**
- **`assemble_cuts` stays** (B3-Q1, option A). `assemble` is unchanged and `program_identity.rs` stays frozen and green; P229's WASM entry calls `assemble_cuts`. TS INV-10 (`technicalspec.md` line 14) now names both `program::assemble` and `program::assemble_cuts` as the only functions that produce audio of another duration. This is a wording change; the invariant itself is unchanged.
- **`HookTitle` and V-7 step 4** (B3-Q2): the founder chose to exempt `HookTitle`. The fix is `P218a`, the next commit.
- **The producer share stays a greedy cap** (B3-Q3): cuts are taken in order while the total stays at or under 40% (Entry 92).
- **Kept as built** (B3-Q4): the note in `tests/ui/valid_plan_private.stderr`, which names `extras` and `cuts`, and the allow scoped to the `mod common;` line in `server/tests/plan_cuts_request.rs`.

No code changed; no tests ran (docs only). Gate: ok. **Batch.** B3; pre-answers used: B3-Q1, B3-Q3, B3-Q4. **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P218a.

## Entry 97 - 2026-11-19 - P218a: a `HookTitle` never blocks a `Words` cut (batch B3)

**What.** V-7 step 4 (§7.2) drops a `Words` cut over the anchors of a kept item. D-503 gives every model plan with a hook a `HookTitle` anchored on words `0..len` (`validate.rs` `hook_item`), so step 4 dropped every `Words` cut in such a plan as `CutOverItem`. Found in P218 (Entry 91). `offcut-plan/src/validate_cuts.rs` step 4 now skips items of kind `HookTitle`. A hook title is drawn over the whole clip, not over particular words, and a cut word only leaves its caption. Every other item still blocks a cut over its anchors. Only step 4 changed: the share, density and ordering steps are untouched, and so is `validate` (no duration).

**Founder (B3-Q2):** "Exempt HookTitle (P218a)". Recorded as **As read (P218a)** under D-503/D-517: step 4's "a kept item" excludes the clip-wide `HookTitle`.

**Tests.** `tests/validate_cuts.rs` gains `step_4_a_hook_title_never_blocks_a_words_cut` (+1). Case 1: a model plan with a hook and the cuts `words(2,4)` and `words(6,7)` keeps its one `HookTitle` item and both cuts, with no drop. Case 2: the same plan with a `KeywordPop` on word 3 keeps both items and drops `words:2` as `CutOverItem`. The existing `step_4_no_words_cut_over_a_kept_item` is unchanged. `cargo test -p offcut-plan`: 124 passed, 0 failed, 0 ignored. Frozen files untouched (`validate.rs`' inline tests, `tests/validate.rs`, `validate_rules_plans.rs`, `plan_from_rules.rs`). Clippy (all targets), fmt, gate: ok. No snapshot.

**Tooscut.** Not read (a one-line rule fix; no Tooscut line).

**Batch.** B3; pre-answer used: B3-Q2. **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** none. Next: P223.

## Entry 98 - 2026-11-19 - P223: the scene on a cut map (batch B3)

**What.** The scene draws a cut clip and reports what was cut (§10, D-542; TS §40.5, DC-5).
- **REOPENED CONTRACT (DC-5).** `offcut-wasm-render/src/scene_api.rs` `set_scene` no longer refuses a map that is not the identity. It refuses one, as `TimeMapDuration`, only when `map.out_duration ≠ clip.duration − Σ appliedCuts.removed`. That is the length `assemble_cuts` gives the program audio for those cuts (founder **B3-Q13**: the render session never sees the audio, and the plan names no length field). The identity map with no cut is V4's input and always passes, so today's flows are unchanged. The input gains `appliedCuts` (`#[serde(default)]`, empty when absent), the `AppliedCut`s `timemap::build` reports. `AppliedCut` and `CutKind` (`offcut-plan/src/timemap.rs`) now also derive `Deserialize`; a bad `CutKey` in one is refused. Gate: four ALLOW entries for the removed lines (the D-164 comment, the identity check, `TimeMapNotIdentity`, and the test assertion), each citing DC-5.
- **Captions** (`offcut-scene/src/captions.rs`). A word with no program time was already not shown, so a removed word is not captioned. New: a number said across a join is shown as its words (`across_a_join`; never on the identity map). `chunk_at_joins` makes a join between two words a hard break, and `chunk_punched` now calls it with no joins, chunk for chunk as before. A page's lead-in starts no earlier than the join before its first word, so the page before is handed over at the join with no blank frame. `keep_within_joins` (after `hold_for_reading`) ends a page no later than the join after its last word. These intervals are half-open: at a join, the page after it shows.
- **Items** (`lib.rs` `program_span`). An item's span is mapped once. On a cut map, an unplayed end is replaced by the nearest end of a played anchor word, and an item with no played anchor word is not drawn. On the identity map, an unplayed span is still `SceneError::TimeMap`.
- **Summary (D-542).** `Scene::with_applied_cuts(&[AppliedCut])` counts the applied `Gap` cuts as `pauses_shortened`. `time_removed` is `clip.duration − out_duration`, always 0 on the identity map. `set_scene` passes its `appliedCuts`. `SceneInput` is unchanged (frozen `timemap_identity.rs` builds it).

**Existing tests changed (founder, asked mid-prompt under B3-Q5):**
- `offcut-scene/src/lib.rs` `an_item_the_program_does_not_play_is_an_error` is now `…_is_not_drawn` (**B3-Q12**). Same hand-made map and input; the scene now builds, its "three" NumberReveal has no track, and the word is not captioned.
- `scene_api.rs` `a_map_that_is_not_the_identity_and_a_plan_of_another_build_are_refused`: one assertion now expects `TimeMapDuration` (**B3-Q14**); its other three are unchanged.

**Tests.** New: `offcut-scene/tests/cut_map.rs` (7) and `scene_api.rs` (+3), covering a cut map that builds and is summed up, refused lengths, and the identity summary as before.
- Snapshots: **`cut_map_before_join`** ("felt brutal", "brutal" popped, one millisecond before the words join) and **`cut_map_at_join`** ("everyone." at its entry's first instant, opacity 0). Both were read in full.
- `cargo test -p offcut-scene -p offcut-wasm-render -p offcut-render -p offcut-plan`: 402 passed, 0 failed, 2 ignored. No existing snapshot or golden changed (`git status`: only the two new `.snap` files). Clippy (all targets), fmt, file tree, gate: ok. TS §5 row for `cut_map.rs`.

**Tooscut.** `render-engine/src/frame-builder.ts`: `isClipVisible` (half-open `start ≤ t < start + duration`), `findFirstPotentiallyVisible` (a binary search on ends), `getVisibleClips`. Adopted: half-open intervals for which side of a join a frame shows (`Chunk::visible_at`, `keep_within_joins`, `to_src`'s `into < len`). Not adopted: the binary search, since a short has a handful of segments and pages and a linear scan is clearer.

**Batch.** B3; pre-answers used: B3-Q5 (stop and ask, which produced Q12 and Q14), B3-Q13, B3-Q6 (not needed: `scene_api.rs` is 493 lines above its tests). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** `web/src/wasm/load-render.ts`' `SceneInput` has no `appliedCuts` yet (P229 generates `AppliedCut`; P235 passes it). Next: P224.

## Entry 99 - 2026-11-19 - P224: jump cuts, join points, `cuts_api.rs`; push 1 (batch B3)

**What.**
- **Jump-cut zoom (D-552).** `offcut-scene/src/video.rs` has `JUMP_ZOOM = 1.08` (assumption, TS item 29; re-exported for tests), `Track::with_jumps` (sorted, each once) and `jump_at`: `JUMP_ZOOM` after an odd number of joins at or before `t`, else 1.0, so in, out, in… from the first join, half-open. `scale_at` = camera × max(plan zoom, jump zoom), and the jump zoom is 1.0 while a `PunchIn` holds the frame (its span). The two never multiply; in a punch's release the stronger wins. Only `Video.src` changes. With no joins the track is bit for bit as before, so every existing snapshot and golden is unchanged.
- **Join points (TS §44.3).** `build_scene` gives the video the map's joins (none on the identity map). `Scene::with_join_points(&[TimeMs])` takes an `Assembly`'s joins, keeps each one the map plays as a join point on program time (deduplicated with the map's joins), and alternates at both. There are also `Scene::joins()`, `join_points()` and `jump_at()`. `RenderSession` gains `assembly: Assembly` (`Assembly::whole(clip.duration)` until P229's `openSession`). `set_scene` hands `self.assembly.joins()` to the scene; this is the `scene_api.rs` reader of TS §44.3. For `whole` there are none and the scene is unchanged (test).
- **`cuts_api.rs` (D-533, new; TS §5 row).** `build_time_map(input, silence: Float32Array)` (D-551): `{ transcript, plan, wordEdits, duration, restores, fillers }` → `validate_clip` → `timemap::build` → `{ timeMap, applied, unplaced: { key, why }[] }`. A refused plan is an `E_INTERNAL` failure with its name. **As read (D-551, P224):** `silence` comes as a second `Float32Array` argument, as `run_chain` and `assemble` take samples, not inside the object. `validate_clip(input)`: `validate_plan`'s `{ kept, dropped, extras }` plus the kept `cuts` `{ key, cut, removes }`, or `{ refused }`. `RenderSession::joins()` and `join_points()` (`Uint32Array`) are for P230's `video-source.ts`. `scene_api.rs` gains `refused_name` (`pub(crate)`) for these. `scene_api.rs` is 502 lines above its tests; `cuts_api.rs` 207.
- **Fix of P223 (As read, P224).** `timemap::build` merges touching spans but reports each cut's own span, so two applied spans may overlap. `set_scene`'s DC-5 check (B3-Q13) now subtracts the **union** of the applied spans, not their sum (test).

**A snapshot of this batch changed.** P223's `cut_map_before_join` (one commit old, made before the jump zoom existed) now has `Video.src` zoomed by 1/1.08. That frame lies between the two joins, so after one join it is zoomed in, as D-552 requires. Only those four numbers changed; its captions are identical. No pre-V6.3 snapshot or golden changed.

**Tests.**
- `video.rs` +2: the alternation, about the centre, each join once, none unchanged; a punch holding the frame and its release.
- `tests/cut_map.rs` +3: alternation at the map's joins and never on the identity map; join points with `whole` (none, scene equal), on program time, removed ones dropped, one on a map join counted once; the snapshots.
- `cuts_api.rs` +5: applies and answers the map; a restore, and restoring all gives the identity; `TooShort` as `{ key: "trail", why: "too_short" }`; refused plan and bad inputs; `validate_clip`'s cuts beside `validate_plan`'s answer.
- `scene_api.rs` +1: overlapping applied cuts counted once.
- New snapshots: **`join_points_before`** (the crop), **`join_points_first`** (1000 × 1777.78 at 40, 71.1: 1/1.08 about the centre), **`join_points_second`** (the crop again). All three were read in full.
- **`cargo test --workspace`** (env loaded, `--no-fail-fast`): **1,281 passed, 0 failed, 5 ignored** (floor 1,259). This is also B3's batch-end run (it touches offcut-plan, offcut-scene and offcut-wasm-render). `cargo check --target wasm32-unknown-unknown -p offcut-wasm-render`: ok. Clippy (all targets), fmt, file tree, gate: ok. Vitest and `pnpm e2e` were not run: no `web/` file changed, and the identity pipeline is unchanged (no cut reaches the page until P235).

**Tooscut.** `render-engine/src/frame-builder.ts` `getVisibleClipsWithTransitions` (pulls the other side of a join into the frame while a cross transition overlaps it); `types/src/transition.rs` `TransitionEffect::calculate` (scale and opacity as functions of progress, e.g. `ZoomOut` 2 → 1). Noted: scale-by-progress. Not adopted: transitions (V6.8, TS §48.3). Our jump cut is a step at the join, with no progress and no second clip, a function of the joins only (D-552).

**Push 1.** `v6.3-build` pushed after this commit; CI is read at P225 (B4-Q7).

**Batch.** B3; pre-answers used: B3-Q6 (not needed), B3-Q13 (the union fix), B4-Q7 (push not waited on). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** `web/` has no `buildTimeMap`, `validateClip`, `joins` or `joinPoints` members yet (P229). Next: B4 (P225).

## Entry 100 - 2026-11-19 - P225: `rebase_transcript` (batch B4)

**What.** `offcut-text/src/rebase.rs` [ONLY] (new; TS §5 row existed) gives a short's transcript from the master's (TS §44.4, §11.1).
- For each part in play order, it takes the master's words whose **middle** lies in the part's span. It keeps their text and confidence and clamps their times to the part (founder **B4-Q13**), so no word crosses a join. It then shifts them onto the short's clock, where each part starts where the one before ended.
- Sentences are `segment_sentences` per part, re-indexed to the short's own `WordIdx`. Numbers come from `normalize_transcript`'s own pass (`numbers_by_sentence`, now `pub(crate)` in `normalize.rs`; that is the only change there). So no sentence and no number crosses a join, and a number spoken across one stays two.
- `model_version` is copied. `Assembly::whole` returns the master itself. `lib.rs` re-exports `rebase_transcript`.
- **As read (TS §44.4, founder B4-Q12):** the signature is `rebase_transcript(master, assembly)`. TS's third argument, `ranges: &[SentenceRange]`, is V6.4's type (TS §45.1); V6.3 takes words by each part's span, and V6.4 adds the argument when the Director produces ranges. This was asked as a §5 stop (a signature the plan does not settle).

**Tests.** `tests/rebase.rs` (6, new; TS §5 row):
- `whole` equals the master by `PartialEq`, `Debug` and every confidence's bits.
- Out-of-order parts (sentence 3 then sentence 1) are read in play order. They are on the short's clock ("Then" at 50 ms, "We" at 4,900), with text and confidence kept, the master's model, the short's own indices, and each part's numbers.
- "two hundred fifty dollars" (one number in the master) split by a join between "hundred" and "fifty" gives `(2..4)` and `(4..6)`, never one across.
- Middle-decides-and-clamp at a join inside "grew", both ways; words outside every part are left out.
- One part equals `normalize_transcript` of its shifted words.
- A proptest (64 cases) over any disjoint parts, rotated, cut anywhere including inside words: every invariant holds. Those are non-empty ordered words; each word in exactly one sentence, sentences timed by their words; numbers inside one sentence, in order, never overlapping.
- `cargo test -p offcut-text -p offcut-types`: 200 passed, 0 failed, 1 ignored. Clippy (all targets), fmt, file tree, gate: ok. No snapshot.

**Found, not fixed:** P225's "Read first" names `transcript.rs`' "invariant checker"; there is none, so `tests/rebase.rs` carries its own `holds_every_invariant`.

**Tooscut.** `render-engine/src/clip-operations.ts` `splitClipWithLinked` (a split applies to a clip and its linked clip together, or to neither) and `sortClipsByStartTime`. Adopted: "edit both or neither", as a word's text, times and number moving together; the numbers are found again per part, never carried over stale. Not adopted: sorting, because play order is the `Assembly`'s, not source time.

**Push 1 CI.** Run 44406590440 is still in progress at P225's start; it is read at B4's end (B4-Q7).

**Batch.** B4; pre-answers used: B4-Q7, B4-Q12, B4-Q13. **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P226.

## Entry 101 - 2026-11-19 - P226: `concat_parts` with handles (batch B4)

**What.** `offcut-dsp/src/regions.rs` [ONLY] (new; TS §5 row existed) gives a short's audio from its parts (TS §44.5, D-546, D-510).
- `concat_parts(parts: &[PartPcm<'_>], xfade: DurMs) -> Vec<f32>`, with `PartPcm { pcm48, head, body, tail }` (D-546). The signature is D-546's; it refines TS §44.5's `chunks, rate` form, and the TS text follows in the release's doc pass (plan §21).
- `JOIN_XFADE = 30 ms` (assumption).
- The output is the bodies in order, exactly `sum(body)` samples; a region shorter than it says reads 0.
- At each join the window `[join − h, join + h)` is faded with cos/sin gains, the same centred, equal-power shape as `assemble_cuts`. The outgoing part reads on into its tail and the incoming one starts in its head, so the extra is the handles' audio.
- `h` is half of `xfade`, shortened to the outgoing tail, the incoming head and half of either body, so two windows never meet. A handle of 0 gives a butt join (D-510's source edge), and a short handle gives twice its length.
- `lib.rs` re-exports `concat_parts`, `PartPcm` and `JOIN_XFADE`.

**Tests.** `tests/regions.rs` (9, new; TS §5 row) covers §11.2's list:
- the constant;
- exact length on four part lists and a short region;
- every 10 ms window across a join of independent noise within ±1.0 dB (two seed pairs);
- an in-phase 1 kHz tone at most +3.1 dB and above +2.5 dB;
- no click at four joins of different tones and levels (step ≤ 1.5 × the input's largest), while the same parts butted do click;
- one part is its body, bit for bit;
- tail 0 and head 0 give butt joins, bit for bit;
- a 100-sample tail fades only `[join − 100, join + 100)`;
- the extra is the handles' audio (silent bodies: the incoming head rising before the join, the outgoing tail falling after).

Every bound held on the first run, so B4-Q9 (stop on a miss) was not needed. `cargo test -p offcut-dsp --release`: 103 passed, 0 failed, 1 ignored. The frozen DSP tests are unchanged (`git status`: only `lib.rs` and the two new files). Clippy (all targets), fmt, file tree, gate: ok. No snapshot.

**Tooscut.**
- `audio-engine/src/source.rs`: `update_buffer` (extends the last segment in place, skipping overlap), `merge_adjacent_segments` (2-sample tolerance), `find_segment`, and the `test_windowed_*` tests.
- `workers/audio-render.worker.ts`: `isRangeCovered` (1 ms tolerance) and `addBufferedRange` (merges ranges within 10 ms).
- `render-engine/src/audio-engine.ts`: `subtractRanges` (the gaps of a wanted range).
- Adopted for P233 (D-513): covered ranges, so a region is decoded only where not yet covered, and the gaps are what is left to decode.
- Merge tolerance noted (2 samples, 10 ms). Ours will be exact sample counts on one 48 kHz clock, so no tolerance is needed.
- Not adopted here: `concat_parts` gets whole decoded regions with their handles and keeps no buffer.

**Batch.** B4; pre-answer used: B4-Q9 (not triggered). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P227.

## Entry 102 - 2026-11-19 - P227: `remux_range` for H.264 (batch B4)

**What.** `offcut-mp4/src/remux.rs` [ONLY] (new) copies a range of an H.264 source, B-frames included, without re-encoding into a small MP4, `moov` first (TS §44.8, §11.3, D-512, D-549). Signature (plan §11.3, D-549): `remux_range(src: &mut dyn RandomAccess, span, handle, out: &mut dyn MuxSink) -> Result<PartFileInfo { covers, starts_at, bytes }, RemuxError { Read, Codec, NoSyncSample, Write }>`.
- It opens the source with `Demuxer::open_source` and chooses by the demuxer's own clip-timeline times. Video runs from the last sync sample shown at or before `start − handle`, in decode order (the first sync sample when none is), to the last sample shown at or before `end + handle`; every sample a B-frame of the range needs lies between.
- `covers` runs from that sync sample's time to the earliest frame not copied, or the copied frames' end, whichever is sooner. `starts_at` = `covers.start`, the part's time 0.
- **As read (P227, founder B4-Q10):** when the copy reaches the source's last frame, `covers.end` is the source's own duration as `probe` gives it, so `SourceMedia::from_files`' `covers.end ≥ min(end + handle, source_duration)` holds at the end (tested). An `mvhd` longer than the video does not matter, since `probe` reads the video track.
- Tables are rebuilt in the source's media timescale: `stts`, `ctts` (offsets shifted to be non-negative, written only when samples are out of order), `stss` (only when not all are sync), `stsz`, one chunk per track in `co64`, and `stsc`. The video edit list starts at the first sync sample's composition time.
- Audio: P227 copies the AAC samples sounding over `covers`, with an edit list that lines them up with the video, because `validate_probe` needs an AAC track for the part to "read as a clip". P228 adds `AAC_PREROLL` and HEVC; HEVC is `Codec` until then. Any other codec is `Codec`.
- Each track's `stsd` is the source's, byte for byte (with `avcC`, `esds`, and any `colr` or `pasp`). The video `tkhd` comes from the new `mux_boxes.rs` `tkhd_with_matrix` (additive; `tkhd` is untouched, so exports stay byte-identical; 0 lines removed). There is no `udta`, and creation times are 0.
- Samples are copied through the source's reader, one at a time, into batches of at most `COPY_BATCH` = 8 MiB written to the `MuxSink`.
- New `remux_boxes.rs` builds the part's `moov` with the muxer's writers (`TrackOut`, `moov`; 93 lines). `remux.rs` is 326 lines.

**Small additions to existing code (no existing test changed):**
- `demux.rs`: `Track.stsd` (the header, set in both track readers), `Demuxer::box_bytes` and `video_sample_meta` (`pub(crate)`), 622 lines above its tests.
- `reader.rs`: `impl RandomAccess for &mut R`, so a `&mut dyn RandomAccess` opens a `Demuxer` (D-549's `ReaderAccess` is passed that way).

**Tests.** `tests/remux.rs` (6, new; TS §5 rows for `remux.rs`, `remux_boxes.rs` and the test). Every part file goes through `check`:
- It opens with `Demuxer::open`, probes, and passes `validate_probe` as the source's clip: display size, rotation, orientation, codec strings and rate equal, duration = `covers` ±1 ms.
- It covers `[start − handle, end + handle]`, clamped to the source.
- Its first video sample is sync.
- **Every frame the source shows inside `covers` is in the part once, in order, byte for byte, at its source time less `starts_at` (±1 µs), and nothing else is shown there.**
- The audio sounds from 0 to the end, within one frame.
- `stsd` is equal byte for byte for both tracks, and there is no `udta`.
- Writes are ≤ `COPY_BATCH`, through a one-read-at-a-time reader.

Cases:
- `ok_bframes.mp4` (`-bf 2`, `ctts`, edit list): three ranges, from the keyframe at 1 s, from 0, and with a 150 ms handle.
- `ok_rotated_90.mov`: rotation kept (it probes `R270` as the source does).
- `speech_60s_markers.mp4` (F-9): 9-10 s with a 0.5 s handle starts at the 8 s keyframe, and 5-6 s with 1 s starts at 4 s. Each marker frame is therefore the source's frame at its time; this is proven by sample bytes, not by decoding.
- The source's start (0) and end (`covers.end` = 60,000 = probe's duration).
- Refusals: MP3 audio and no audio give `Codec`, truncated gives `Read`; a failing sink gives `Write`.
- `NoSyncSample` has no fixture (a stream without a sync sample does not probe as a clip); its path is the one `ok_or`.

`cargo test -p offcut-mp4`: 122 passed, 0 failed. Every existing demux, mux and probe test is unchanged (B4-Q11 not triggered). Clippy (all targets), fmt, file tree, gate: ok. No snapshot.

**Tooscut.** `video-frame-loader.ts` `detectRotationMismatch`, `sampleToBitmap`, the `needsRotationFix` comments; `DESIGN.md` "Export Pipeline". Not adopted, as the plan expected: Tooscut has no remux. Its rotation fix-up guards a decoder that ignores the container's matrix, while we copy the matrix (`tkhd_with_matrix`) and our probe and renderer apply it. Its export writes `moov` after `mdat`, and ours writes `moov` first, sizes known from the source's `stsz`.

**Batch.** B4; pre-answers used: B4-Q10 (end covered to the source's duration), B4-Q11 (not triggered). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** none. Next: B5 (P228, push 2).

## Entry 103 - 2026-11-19 - P228: HEVC, AAC pre-roll and shared part files (batch B5)

**What.** `offcut-mp4/src/remux.rs` (P227's, plan §11.3, TS §44.8, D-512, D-549) now copies HEVC and the audio pre-roll.
- **HEVC.** `hvc1` and `hev1` are copied as `avc1`/`avc3` are: the source's `stsd` (with its `hvcC`) byte for byte, so the codec string carries over. Any other video codec is still `Codec`.
- **AAC pre-roll.** New `pub const AAC_PREROLL: DurMs = 100 ms` (TS §44.8; the client's `AAC_PREROLL_MS` in `audio-region.ts`, the same value, held equal by a test that reads that file). The audio copied runs from the AAC frame sounding at `covers.start − AAC_PREROLL` (the source's first frame when none is) to the last sounding before `covers.end`. The audio edit list starts at `covers.start`, so the pre-roll frames sit before the part's time 0 (about −100 ms) and a decoder primes on them. Plan §11.3 writes `[start − handle − AAC_PREROLL, …]`; the copy measures from `covers.start` (the sync sample at or before `start − handle`), which holds that range and lines the pre-roll up with the first frame shown.
- **Open GOP (found while testing HEVC).** `rej_hevc.mov`'s keyframe at 1 s is a CRA: the two frames decoded after it are shown before it (0.933 and 0.967 s) and need the GOP before. P227's copy took them, and since the demuxer puts a file's time 0 at its earliest frame, the part's time 0 was the 0.933 s frame. The copy now leaves out every frame after the first sync sample that is shown before it (its leading pictures: outside `covers`, and no later frame depends on them, an HEVC rule). Each copied sample's `stts` duration runs to the next copied sample's decode time, so no presentation time moves. H.264 sources with IDR keyframes have no such frames and copy as before.
- **Shared files.** No code change: P216's `plan_part_files` already merges parts whose handled ranges overlap. A test runs a short through it into `remux_range` and `SourceMedia::from_files`. Each planned span is copied with **no further handle** (it is already widened by `PART_COPY_HANDLE`); P233's `prepare-short.ts` must call `remuxRange` the same way.
- Read in place (D-549): unchanged from P227; the tests copy through a reader that serves one read at a time, as `source_api.rs`' `ReaderAccess` does. The WASM entry is P229's.
- `remux.rs` is 372 lines.

**Tests.** `tests/remux.rs` 6 → 10:
- `check` (every part file): the part's verdict equals its source's on both routes (founder B5-Q4): the clip probe gives the same refusal or a clip, and the high-res route gives a clip with the part's duration, size, rotation and codec strings; plus the HEVC codec string from `video_detail`.
- `check`'s audio (**founder B5-Q3: one P227 assertion changed**). P227 held that the first audio frame sounds at 0. Now: every source AAC frame from the one sounding `AAC_PREROLL` before the part to the last before its end is in the part, byte for byte, at its source time less `starts_at` (within one audio tick). The first is within one frame before −100 ms (unless the source's first frame is reached), and the last ends within one frame of the part's end. P227's entry announced this change. No pre-V6.3 test changed.
- New: `an_hevc_range_keeps_its_hvcc_and_its_codec_string` (from the CRA at 1 s, and from 0 with a handle; `Hevc` on the clip probe, `hvc1.1.6.L93.90` on both; the leading pictures left out); `the_audio_starts_one_preroll_before_the_part`; `the_preroll_is_the_clients`; `two_parts_close_in_the_source_share_one_file` (three parts out of source order; two spans, 9-15 s and 29-33 s; `from_files` accepts them; `file_at(10 s)` is 2 s into the file starting on the 8 s keyframe).

`cargo test -p offcut-mp4`: 126 passed (122 + 4). `cargo test --workspace`: 1,307 passed, 0 failed, 5 ignored (B4 ended at 1,303). Vitest unchanged (no `web/` change). Clippy (all targets), fmt, file tree, gate: ok. No snapshot.

**Local reading (founder's `testclips/WIN_*_Pro.mp4`, H.264 1280×720, no rotation tag; never committed; founder B5-Q5).** Five parts with `PART_COPY_HANDLE`, through a temporary `zz_` example (deleted):

| Clip | Range | Covers | Size | Copy | Frames decoded |
|---|---|---|---|---|---|
| 16_05_38 (74.7 s) | 10-18 s | 8.991-19.023 s | 10.4 MB | 26 ms | 302 |
| 16_05_38 | 40-47.5 s | 38.911-48.527 s | 9.7 MB | 44 ms | 289 |
| 16_05_38 | 70 s-end | 68.847-74.705 s | 5.9 MB | 26 ms | 176 |
| 16_07_42 (19.3 s) | 3-9 s | 1.776-10.032 s | 5.0 MB | 14 ms | 139 |
| 16_07_42 | 0-4 s | 0-5.040 s | 3.3 MB | 14 ms | 85 |

Every part probes as H.264 + AAC at 1280×720, keeps the identity matrix (the source's: no rotation), and decodes in full with `ffmpeg` with no decode error. The 16_05_38 parts show ffmpeg's null-muxer "non monotonically increasing dts" warnings; the source itself gives 79 of them (its variable frame rate: nominal 60/1, time base 1/30000), so they are not the copy's. The 16_07_42 source's audio is 0.35 s shorter than its video, so the 0-4 s part's audio is 4.69 s for 5.04 s of video, as the source's. Copies are from memory (`MemReader`); the OPFS reading is P233's. Parts are in `~/v6.3-review/p228/` for the founder to watch (optional).

**Tooscut.** `audio-render.worker.ts` `SOURCE_PADDING` (0.1 s each side of a region) and `getNeededSourceRegions` (one min/max region per source per window); `source.rs` `update_buffer` (skips the part of a new chunk that overlaps the last segment); `mixer.rs` `update_source_sample_rate`. Adopted: the padding idea as `AAC_PREROLL`, before the range only (the end is covered by the handle). Not adopted: the merge into one min/max region per source, because ours merges only overlapping or touching handled ranges (`plan_part_files`) so far-apart parts do not copy the media between them. The overlap skip and the rate correction are noted for P233 (decoded chunks of two parts of one file overlap by the pre-roll; check the decoded rate against the part's declared rate).

**Batch.** B5; pre-answers used: B5-Q3 (P227's audio assertion updated), B5-Q4 (same verdict as the source on both routes), B5-Q5 (local reading, files kept), B5-Q1/Q2 (push 2's CI read in P229). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** none. Next: P229 (WASM entries; read push 2's CI).

## Entry 104 - 2026-11-19 - P229: WASM entries for the audio and media workers (batch B5)

**What.** The first half of P229 (founder B5-Q7: split; the render worker's entries and `openSession`'s `short` are P229b). Plan §12.2, D-545, D-546, D-549; founder B3-Q1 (`assemble_cuts`).
- **`offcut-wasm-core`** (WASM bindings, **DECLARED CHANGE**, additive; every existing entry unchanged):
  - `audio_api.rs`: `silence_profile(out48) -> Float32Array` (D-545, `rms_db_10ms`). `concat_parts(parts, xfade_ms)` (D-546): `parts` is `{ pcm48, head, body, tail }[]`; counts that do not add up to the samples are `E_INTERNAL` `Parts`. `assemble_cuts(voice48, voice, timeMap, speech)`: `assemble_voice` through `offcut_dsp::assemble_cuts`. `assemble` and `assemble_voice` are unchanged, so `assemble` still refuses a cut map, as the frozen `program_identity.rs` holds. The founder's B3 answer says "P229's WASM entry calls `assemble_cuts`"; §12.2 does not list the entry, so it is added beside them (additive), and P235's pipeline calls it.
  - `source_api.rs` (D-549): `remux_range(reader, span, handle_ms, sink)` through the same `JsByteReader` and `ReaderAccess` as `open_demuxer_reader`. Output goes through a `JsMuxSink` (the object's `writeAt`, as `mux_api.rs`' in the render module). It answers `{ covers, starts_at, bytes }`. Failures: `Read` is `E_SOURCE_READ` `Read`; `Codec`, `NoSyncSample` and `Write` are `E_MUX` named by the variant. `source_info(reader)`: `route::source_info` (D-539) over a file read in place, `null` without a video and an audio track, `{ rejected }` for a file that does not open. `open_demuxer_reader` is unchanged (the file is additive-only in the gate); the two new entries check the size as it does (`access()`).
- **`load-core.ts`**: `CoreApi` gains `silenceProfile`, `concatParts`, `assembleCuts`, `remuxRange`, `sourceInfo`, and the types `PartPcm`, `PartSink`, `PartCopy`.
- **`protocol.ts`** (**DECLARED CHANGE**, additive): `AudioWorkerApi.silenceProfile({ out48 }) → { silence }` (copied in, not kept, transferred out); `concatParts({ parts, xfade }) → { pcm48 }`; `assembleCuts(…) → { prog48, loudness }`. `MediaWorkerApi.remuxRange({ file, span, handle, clipId, part }) → { file: PartFile, bytes } | SourceFailed` and `sourceInfo({ file }) → { info } | { rejected } | SourceFailed`. Type `PartPcm`. The audio worker's header comment now names the three entries; it still decides nothing.
- **`media.worker.ts`**: `remuxRange` reads the `Blob` in place (`fileRandomAccess`, the long path's reader) and writes `paths.clipPart(clipId, part)` through `OpfsSink` (the export's sink). The sink's own storage error is kept, so a full disk is `E_STORAGE_QUOTA`, not `E_MUX` `Write`. The file is removed after any failure. `sourceInfo` as `routeFile` reads a file.
- **`opfs.ts`**: `paths.clipPart(id, n)` = `clips/<id>/parts/<n>.mp4` (§12.5's path), `n` a whole number from 0.
- `backfillRulesCuts` (F-11 yes) and the other render-worker entries are P229b's.

**Tests.** One Vitest per entry through the worker's own `serveWorker` (a scripted worker scope, requests posted as the page posts them, as `rpc.test.ts` does), on the **real** `offcut_core.wasm`. CI builds it and the fixtures before Vitest, and no Vitest loaded a real module before this. `fetch` is stubbed to serve the built module to `loadCore`, which is otherwise unchanged.
- `audio.worker.test.ts` (5): `silenceProfile` (−6.02 dB for 0.5, the −100 floor, transferred out, the input untouched); `concatParts` (`sum(body)`, faded only inside the join's window; a bad part `E_INTERNAL` `Parts`); `assembleCuts` (equal to `assembleVoice` on the identity; a cut map spliced to its length, which `assembleVoice` refuses `E_DSP` `Unsupported`).
- `media.worker.test.ts` (6): `remuxRange` on `speech_60s_markers.mp4` read through `fileRandomAccess` (the `JsByteReader`) into an in-memory OPFS. The part covers from the 8 s keyframe, writes are ≤ 8 MiB, and the written file opens through the same reader and probes as H.264 with audio and the part's duration. An unreadable source is `{ failed: E_SOURCE_READ }`, a full disk `E_STORAGE_QUOTA`, MP3 audio `E_MUX` `Codec`, each leaving no file. `sourceInfo` describes the fixture, and a non-MP4 is `REJECT_CONTAINER`.
- `worker-test-files.ts` (new, tests only): reads the module and fixtures with `node:fs` through a dynamic import typed `unknown` (`web/` has no Node types; `?inline` does not take `.wasm`).
- TS §5 rows for the three new files. `offcut-wasm-core` native tests 11 (+3: sample counts, part counts, the part file's JSON).

Vitest 792 (781 + 11); `src/workers` 80. `pnpm build:wasm` ok; `check-gen-clean.sh` clean (no generated type changed); tsc, ESLint, clippy, fmt, file tree, gate: ok.

**Tooscut.** `workers/compositor-api.ts`, `workers/waveform-api.ts` (P214's note): a lazily made worker behind an RPC proxy, heavy buffers transferred. Not adopted, as the plan expected: ours is `protocol.ts` with its own RPC, and PCM is already transferred (`silence`, `pcm48`, `prog48` here).

**Batch.** B5; pre-answers used: B5-Q7 (split into P229 and P229b), B5-Q2 (push 2's CI read before this commit), B5-Q9 (asked mid-batch: re-run the flake once). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11.

**Found, not fixed.** Push 2's CI (run 44480612624) failed in `cargo test` on one test P228 did not touch, `server/tests/deepseek_adapter.rs` `no_text_of_the_request_or_the_answer_is_logged`: the captured log lacked the expected `plan request failed` line (only hyper's connection lines were in it). It passed in push 1's CI, in P228's local workspace run and 8 times of 8 locally. It reads as a `tracing` race: a thread-local subscriber (`set_default`) misses a callsite whose interest another test, running in parallel without a subscriber, cached as off. Not known issue 11. **Founder (B5-Q9): re-run the failed job once and note it**; the re-run (attempt 2) was running at this commit. The test itself is unchanged (an existing test; fixing it would need the founder).

Next: P229b (render-worker entries, `openSession`'s `short`).

## Entry 105 - 2026-11-19 - P229b: the render worker's entries and a short's session (batch B5)

**What.** The rest of P229 (founder B5-Q7). Plan §12.2, D-518, D-535 (F-11 yes), D-536, D-539, D-551, §11.1, §11.3.
- **`offcut-wasm-render`** (WASM bindings, **DECLARED CHANGE**, additive):
  - `cuts_api.rs` gains `rules_plan_cuts({ transcript, events, duration })` (`from_rules_cuts`), `backfill_rules_cuts(model, rules)`, `check_assembly(parts, source_duration)` (`{ ok: Assembly }` or `{ refused: <AssemblyError variant> }`), `plan_part_files(assembly, handle_ms)` and `short_clip_info(source, assembly)`. P224's `validate_clip` and `build_time_map` are now wired to the page.
  - `RenderSession` gains `use_whole(path)` (`Assembly::whole` + `SourceMedia::whole`, the identity), `use_short(assembly, partFiles)` (`SourceMedia::from_files` with `PART_COPY_HANDLE`, checked once; `E_INTERNAL` `PartFiles` otherwise, the session unchanged) and the getters `assembly()` and `part_files()`.
  - `session.rs` (additive in the gate) gains the field `media: Option<SourceMedia>`.
- **`plan_part_files` is an entry though §12.2 does not list it.** P233's `prepare-short.ts` runs it first (§12.5), and P229's objective is "the workers can call everything V6.3 built in Rust".
- **As read (P229b): `rebaseTranscript` is the media worker's, not the render worker's.** §12.2 lists it under the render worker, but TS §7's crate graph does not let `offcut-wasm-render` depend on `offcut-text` (`check-file-tree.mjs` refuses it), and `offcut-render` has `offcut-text` as a dev-dependency only, so it cannot pass it on as it passes on `offcut-scene` (D-61). TS wins over the plan. `rebase_transcript(master, assembly)` is in the core module's `text_api.rs`, beside `normalize_transcript`, and `MediaWorkerApi.rebaseTranscript({ master, assembly })` serves it. No dependency or crate edge changed.
- **`protocol.ts`** (**DECLARED CHANGE**, additive):
  - `openSession(p: { clipId; clipInfo; short?: ShortMedia })`, where `ShortMedia = { assembly, partFiles }`. This is the one line of `protocol.ts` that changed rather than grew: the gate's `ALLOW` list gains it, citing §12.2.
  - `setScene` gains an optional `appliedCuts` (DC-5; `set_scene` has read it since P223). It is passed only when given, and it is kept in `SceneState`, so the export's and the preview's re-sets carry it.
  - New `RenderWorkerApi` members: `validateClip`, `buildTimeMap` (`silence` copied in), `rulesPlanCuts`, `backfillRulesCuts`, `checkAssembly`, `planPartFiles`, `shortClipInfo`.
  - Types: `AppliedCut`, `BuiltTimeMap`, `ClipCheck`, `AssemblyCheck`, `ShortMedia`. `load-render.ts` has the same shapes (`…Value`), as `PlanCheckValue` mirrors `PlanCheck`.
- **`render.worker.ts`**: without `short`, `openSession` opens the clip's own file as before and calls `use_whole(paths.clipSource(clipId))`. With `short`, it opens the part file that holds the first part (`media/import.ts` `openPartFile`, as `openSource`) and calls `use_short`. A refused short closes the file and keeps no session. P230's `source-position.ts` reads each frame from the file that holds it. The stateless entries share one `stateless()` wrapper (stage `detect_scene`, as `rulesPlan`'s). `worker` is exported for the test (nothing in the app imports a worker file). 387 lines.

**Tests.** `render.worker.test.ts` (8, new; TS §5 row) through `serveWorker` on the **real** `offcut_render.wasm`, with OPFS in memory:
- `rulesPlanCuts` keeps lead and both pauses and leaves out the trail that would pass `MAX_CUT_SHARE`; `rulesPlan` has no cuts; `backfillRulesCuts` merges them.
- `validateClip`'s cuts, and `buildTimeMap`'s applied cuts among them. The map plays the clip less what was removed, and restoring every applied key applies none (D-516).
- `checkAssembly` (play order kept; `Overlap` named); `planPartFiles` (4-8 s and 19-23 s); `shortClipInfo` (4 s, the source's picture).
- `openSession` without `short`: the clip's file, the whole assembly and one file, no join points. With `short`: the hook's file opened, assembly and part files kept, in source order. Files that miss a part: `E_INTERNAL` `PartFiles`, no session, the file closed.

`media.worker.test.ts` +1 (`rebaseTranscript`: play order, the short's clock, a word outside the parts dropped). Native: `offcut-wasm-render` 28 (+2: `check_assembly`'s refusals by name; part files that must hold every part).

Vitest 801 (792 + 9); `src/workers` 89. `pnpm build:wasm` ok; `check-gen-clean.sh` clean; tsc, ESLint, clippy, fmt, file tree, gate: ok. No existing test changed; the existing session paths (preview, export, `closeSession`) are unchanged.

**Tooscut.** P229's reading (Entry 104) covers this half too; nothing new was read.

**Batch.** B5; pre-answers used: B5-Q7 (the split). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11; push 2's CI re-run (B5-Q9). **Found, not fixed:** none new. Next: P230 (`source-position.ts`, the second decoder at every join).

## Entry 106 - 2026-11-19 - P230: `source-position.ts` and a second decoder at every join (batch B5)

**What.** The preview reads every frame through one door and starts the decoder of the next run before each join (plan §12.3, D-514, D-515, TS §44.3, INV-27).
- **`RenderSession.source_position(t)`** (`cuts_api.rs`) answers `{ path, at }`: `Assembly::to_source(t)` then `SourceMedia::file_at`, in Rust, so recording time reaches source time only through the `Assembly` (INV-27). `null` before `use_whole`/`use_short`. For a dropped clip it is its own file at `t`.
- **`source-position.ts`** (new; TS §5 row from the plan). `sourcePosition(session, t)` asks it. `joinsOf(session)` turns the scene's `joins()` (cuts) and `join_points()` (stitches), ascending with each time once, into `{ at, next }` on recording time through `source_at`: a cut has `next > at`, a stitch `next = at`. It computes no time itself.
- **`video-source.ts`**: a run is a decoder and its queue on one file, read forward from a keyframe. **`#next`** (D-514): when the asked time is within **`JOIN_LEAD_MS` = 2,000 ms** (TS §44.3's `JOIN_LEAD`, assumption, homed here) of a join, a second run starts at `keyframe_at_or_before` of the time after the join, in the file `source-position.ts` names. At the join the source swaps to it, with no restart. At most two runs. A seek away closes it, and two joins 1.5 s apart start the second run at the first swap. A time in another file with no run ready opens one there. The export (`frameAtBlocking`) starts no run ahead, as TS §44.3 says ("export ... needs nothing new").
  - **The stall counter** (D-515, local only): a `frameAt` that has no frame after a join, until a frame of the new run shows. `takeJoinStalls()` reads it, and `runPreview` adds `joinStalls` to `PreviewStats` when there were any (`protocol.ts`, optional field, additive).
  - With no media given, the source reads its one demuxer at the recording time, as before.
- **Part files** (beyond the prompt's file list, needed for a stitch to play; no later prompt opens them). New `part_api.rs`: `open_part_demuxer(handle) → PartDemuxer` with the session's four feed calls (D-30). `session.rs` gains, additively, `JsRandomAccess::of` and `container_error_name`, the way `render_error_value` wraps a private item. `openSession` with a short opens every other part file once (≤ `MAX_PARTS_PER_SHORT`) for its run's decoder, and `closeSession` frees them and closes their handles. `Session` (`export-job.ts`) gains `media`, `joins` (made again at every `setScene`) and `parts`; `closeFrames` keeps the media.
- `video-source.ts` 535 lines; `render.worker.ts` 441.

**Tests.**
- `video-source.test.ts`: the 8 existing cases are unchanged; 6 new ones with fake decoders, demuxers and positions:
  - a cut join (the next run from sample 240, the keyframe of 8 s; the frame after the join there at once, no restart, no stall);
  - a stitch join (a second file, from its keyframe; forward reads in each file);
  - two joins 1.5 s apart (the third run at the first swap; never more than two decoders live);
  - stalls counted until a frame of the new run shows;
  - a seek away closes the next run;
  - the export starts no run ahead.
- `source-position.test.ts` (5, new; TS §5 row): the session's answer, a session without media refused, cuts and stitches as recording joins, a time on both lists once.
- `render.worker.test.ts` (on the real module): a short opens every part file, the first part's for the session. Positions come from Rust: 0.5 s → file 1 at 4.5 s, 2.5 s → file 0 at 1.5 s. The other file's `PartDemuxer` reads samples, and `closeSession` closes both files. A dropped clip reads its own file at `t`. P229b's assertion that only one file opens changed with it (a test of this batch).
- `cuts_api.rs` +1: `file_position` (a join's instant belongs to the part after it; the dropped clip's identity; the JSON).

Vitest 812 (801 + 11); `src/workers/render` green; `offcut-wasm-render` 29. `pnpm build:wasm` ok; `check-gen-clean.sh` clean; tsc, ESLint, clippy, fmt, file tree, gate: ok. **REOPENED CONTRACT:** none. **DECLARED CHANGE:** `protocol.ts` (`PreviewStats.joinStalls?`), the render bindings (`source_position`, `PartDemuxer`), additive.

**Tooscut.** `video-frame-loader.ts` `readSequentialFrame` and `closeSequentialFrame`, `MediaBunnyAdapter.getImageBitmaps`; `tests/video-frame-loader.test.ts` "iterates over frames in a range", "measures seek performance across video", "measures sequential playback performance". Adopted: one forward reader per ascending run, each frame closed when passed (our `Run`, fed forward from a keyframe; the "forward reads within each run" assertion). Not adopted: their timing tests, which measure a real decoder in a browser (TE-22 and `preview-sync.spec.ts`' join case, P238, measure ours; Vitest has a fake decoder). Ours: starting the next run `JOIN_LEAD_MS` early, where Tooscut resets at the request.

**Batch.** B5; pre-answers used: none needed beyond B5-Q6 (not triggered). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11; push 2's CI re-run (B5-Q9). **Found, not fixed:** the render worker's decoder is configured with `video_description()`, which is the `avcC` only, for every clip and now every part file. An HEVC source gets no `hvcC` there: the `hvcC` reaches only the media worker's decode-support check (`media.worker.ts` `decodeSupported`, D-398). This predates V6.3 for a high-res HEVC clip, and an HEVC short would meet it too. Outside P230's list; noted for P233 and CP 2a. Next: N2 (P231-P235).

## Entry 107 - 2026-11-19 - P228a: the import cases seed the model (push 2's media CI) (batch B5)

**Why.** Push 2's `e2e-media` job (run 44480612624) failed on attempts 2 and 3. Attempt 2: `rejections.spec.ts` "start over" failed and "an accepted file leaves its record" passed only on its retry. Attempt 3: `high-res.spec.ts` "a 4K file is taken at import" failed twice, and the record case again passed only on its retry. Each waits 30 s for the feed's "Cleaning voice". The `ci` job was green on attempts 2 and 3 (attempt 1's server-test flake, Entry 104, did not come back). The pushed commit was P228, and P225-P228 changed nothing under `web/`.

**Root cause (not B5's code, not the product).**
- **The CI snapshot:** both page snapshots at the timeout show "Getting ready … downloading what it needs to write your captions (about 210 MB) … About 5 seconds left", with no feed.
- **By design** (`Stage.tsx` `useStageView`, since V4), while a clip waits for a first-run model download the download panel takes the processing card's place. So "Cleaning voice" can show only after the 210 MB model has downloaded into the test's fresh browser.
- **So** these three cases, which mean to test only the import ("the case ends before the model is needed"), have always waited for a full download through Playwright's route. In CI they took 20-28 s against their 30 s on the green runs (run 44354824470: 24.9-27.9 s; push 1: 20.1-20.9 s), and 31-34 s on push 2's runner. Every retry passed in 4-5 s.
- **Measured locally**, with a temporary timing spec and config (`zz-`, deleted), from the drop:

| CPU | Model | Panel shown | Panel gone | "Cleaning voice" |
|---|---|---|---|---|
| this machine | downloaded | 0.4 s | 11.3 s | **11.3 s** |
| this machine | seeded | never | — | **0.3 s** |
| 4× slowed (CDP) | downloaded | 1.1 s | 17.0 s | **17.1 s** |
| 4× slowed (CDP) | seeded | never | — | **0.6 s** |

**Fix (founder B5-Q11; three existing e2e cases changed, with approval).** `await ensureModelCached(context)` before the app opens in `rejections.spec.ts` "start over" and "an accepted file leaves its record" (both builds), and in `high-res.spec.ts` "a 4K file is taken at import" (its callback now takes `context`). The same file's size-limit case already does this. The model is then on the device as a finished download leaves it, the cases test the import only, and `model-download.spec.ts` still tests the download. `expectAccepted`'s comment says why. Nothing else changed.

**Verification (local, HEAD with this change):**
- The three cases ×5 on both builds: 29 of 29 passed, 4.8-5.6 s each (25-34 s on CI before).
- `pnpm e2e:media --grep @no-gpu`: 26 passed, 1 skipped (the decode-unsupported case, skipped on CI too). `pnpm e2e:media:flags --grep @no-gpu`: 29 passed, 1 skipped.
- Every step of `ci.yml` that runs on this machine, in its order:
  - Rust: `cargo fmt --check`, clippy `-D warnings`, `cargo deny check`, the native GPU backend guard (both targets), `pnpm gen:types` with `check-gen-clean.sh`, the verifier's own test (16), golden frames (33).
  - Web: `pnpm build:wasm`, ESLint, both `tsc`, file tree, copy codes, Vitest 812, `pnpm build:vite` with `check-hosts.mjs`, the flags-on build, `pnpm e2e` 59 passed.
  - Not run here: the secret scan, which needs gitleaks. It passed on all of push 2's attempts, and this change holds no secret-like text.
- `cargo test --workspace`: 1,313 passed, 0 failed, 5 ignored.

**Watched, not changed.** `pipeline-preview.spec.ts` "sample clip" (@no-gpu) has also slowed on CI (21-29 s on the green runs, 34-36 s on push 2). Its waits do not need the download: the feed shows during the import (60 s limit), and the analytics poll (20 s) waits for the 10 s flush. It has wide margins and was not part of B5-Q11.

**Batch.** B5; pre-answers used: B5-Q10 (the media re-run), B5-Q11 (this fix). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** none new. Next: push (with the founder's word), then N2.

## Entry 108 - 2026-11-19 - P228b: D-522's retry of known issue 11 (batch B5)

**Why.** Push 2b (run 44517618910, `abb4703`) failed twice on **known issue 11**: lavapipe (llvmpipe, LLVM 21.1.8) ended the golden frames' test binary with `signal: 11, SIGSEGV`, partway through, after cases had passed. Attempt 1 crashed in `cargo test --workspace`. Attempt 2, D-522's one re-run (founder B5-Q1), passed that step and crashed in the separate "Golden frames, with their readings". Nothing failed in a test's own assertions. D-522 says that once the issue stops a V6.3 run, "the next prompt gains a step that retries the golden step once when it ends by a signal (exit 139 or `signal: 11`); any other failure fails as today". It struck after B5's last prompt, and the founder wants a green CI before N2, so the step is added now instead of in P231.

**What.** `.github/workflows/ci.yml`, the two steps that run the goldens: `cargo test` and "Golden frames, with their readings".
- Each runs its command through `tee` into `$RUNNER_TEMP`, with `pipefail`.
- A run whose log shows `signal: 11`, `SIGSEGV` or `exit code: 139` runs once more, with a `::warning::` that names known issue 11 and D-522.
- Any other failure fails as before, and a second crash fails the step.
- Nothing else in the workflow changed.

**Verification.** Each step's script was taken out of `ci.yml` by its indentation (the text GitHub runs) and run under `bash -e` against a fake `cargo` in four cases:

| Case | Exit | `cargo` runs | Warning |
|---|---|---|---|
| passes | 0 | 1 | none |
| crashes, then passes | 0 | 2 | 1 |
| ordinary failure | 1 | 1 | none |
| crashes twice | 101 | 2 | 1 |

Both steps behave the same. The run on the push that carries this commit is its real test.

**Batch.** B5; pre-answers used: B5-Q1 (D-522: re-run, then the retry), B5-Q12 (push and wait for green). **Open.** 1, 24, 25, 27, 35, 39; known issue 5; known issue 11 now retried once (D-522). Suggested before (Entry 82), still not done: isolate the golden step, or pin llvmpipe. **Found, not fixed:** none new.

## Entry 109 - 2026-11-19 - P231: the export loop on part files (batch N2)

**What.** The export reads every frame through the source's one door and sums its stage times (plan §12.3, TS §44.3, D-515, INV-27).
- **`export-loop.ts`.** Output frame n asks the scene `source_at(t)`; the recording time `recorded(pos)` goes to `VideoSource.frameAtBlocking`, which since P230 asks `source-position.ts` (Rust `RenderSession.source_position`: `Assembly::to_source`, then `SourceMedia::file_at`) for the file and the time inside it. So for a short the frame is the part file's frame at its own time, and its index comes from that file's time; for a dropped clip it is the clip's own file at the same time, as before. The loop itself computes no source time (the file's header now says so, naming `to_source` and `SourceMedia` for P234's `assembly_readers.rs`).
- **Stage times (D-515), local only.** Each attempt sums `decode` (waiting for `frameAtBlocking`), `draw` (`render_frame`), `encode` (queue wait and `encode`), `audio` (feeding the AAC encoder) and `flush`; `onStages` (optional, new in `ExportArgs`) gets them once, for the attempt that encoded everything, just after `onEncoded`. `export-job.ts` keeps the last one; the render worker answers `devExportStages()` in a development build only (a production build refuses it, as `devImageCheck`); `dev-faults.ts` `exportStages()` and the dev hook `exportStages()` read it for the checkpoints (CP 2a). Nothing reaches `track`: `stageTimings` (`render_encode`, `mux`) are unchanged.
- `protocol.ts` (additive): `ExportStageTimes` and `devExportStages`. `export-loop.ts` 492 lines.

**Tests.** `export-loop.test.ts`: the 18 existing cases unchanged (identity, the S-8 seam, frame accounting, every restart), +4 with a real `VideoSource`, fake part files whose samples name their file, and a decoder that runs by itself:
- a stitch (two parts out of order, two files): each of 90 frames is the right file's frame at the time inside that file; file 0 read from its keyframe at 1 s; every file read forward; no decoder left open;
- a cut (1-4 s removed): the frame after the join is the recording after the cut; decoding restarts at the 4 s keyframe (sample 120) and reads nothing deep inside the cut;
- the stage times: reported once, six fields, whole non-negative milliseconds, `frames` = 30;
- an attempt that failed reports none; the one that finished reports once.
The privacy test is unchanged (no file of it touched).

Vitest: `src/workers/render` 49 (45 + 4), `render.worker.test.ts` 8; full count at the batch end. tsc, ESLint clean. **REOPENED CONTRACT:** none. **DECLARED CHANGE:** `protocol.ts` (`devExportStages`, `ExportStageTimes`), additive; the dev hook `exportStages` (development builds only).

**Tooscut.** `frame-renderer.worker.ts` `renderFrames`, `collectProfileData` (and `getAndResetProfile`); `DESIGN.md` "Export Pipeline". Adopted: summed per-stage times over the frames, read once and reset (ours: one clock per attempt, so a restarted attempt's time is dropped, and `stagesOf` rounds to whole ms; no `fps` field, frames are given). Not adopted: batching decodes by asset across frames and `transferToImageBitmap` for capture (our capture is TE-3's method A, and our source reads one run forward per file); encoding on the main thread (ours stays in the worker, TS §21.3).

**Batch.** N2; pre-answers used: none needed (N2-Q1..Q6 apply to later prompts). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11 (retried once, D-522). **Found, not fixed:** the HEVC `hvcC` gap of Entry 106 stands (N2-Q3: a CP 2a question). Next: P232.

## Entry 110 - 2026-11-19 - P232: the pipeline split, a pure move (batch N2)

**What.** Steps 11 to 14 of a clip's run move out of `run-pipeline.ts` into the new `usecases/pipeline-steps.ts` as `processPrepared`, unchanged (plan §12.4, D-550, D-533).
- **`processPrepared(clipId, { transcript, clipInfo, edit, startedAt }, run, signal)`**, the signature of D-550's "As read (P214)": the prosody on the cleaned voice (`measureProsody`, which takes `out48` back from the audio worker), the plan asked for (`ai_plan`), the events, the plan and the scene, the stored voice and level, the program's audio, the records, "ready" and `pipeline_done`. It expects the voice chain already settled in the audio worker; `run.stage` is the caller's on entry. The statements are the old lines, cut by line range and pasted, not retyped.
- **Moved with it**, because both files use them or only steps 11-14 do: `capMs` and the two caps, `recordingTime` and `identityTimeMap`, `RunCancelled`, `goOn`, `answered`, `owned`, the `Run` type (exported for `run-pipeline.ts`), and `displayOf`, `displayToOf`, `assertNever` (step 12 only). N2-Q1 (move the helpers too) was not needed beyond these.
- **`run-pipeline.ts`** keeps steps 1 to 10 (the import's timer, Enhance's start, cloud or device, the model, `extractAudio`, `runChain` at step 3, ASR, the checks of steps 9 and 10) and calls `processPrepared` after step 10. No new parameter, no new path. **400 lines** (was 605); `pipeline-steps.ts` 252.
- **`eslint.config.js`** (the moved code keeps its permissions, none added in kind): the `choose-plan.ts` edge and the `voice-program.ts` edge now start from `pipeline-steps.ts` (they started from `run-pipeline.ts`, which no longer imports either); a new edge `run-pipeline.ts` → `pipeline-steps.ts`; the `TimeMs` minting entry (`recordingTime`, V4 Prompt 99) follows its helper to `pipeline-steps.ts`. TS §5 gains the file's row and an "Edges added in V6.3" line.

**Tests.** No test file changed. `src/usecases` 313 passed (14 files), `run-pipeline.test.ts` among them (its mocks are by module path, so they reach `pipeline-steps.ts` the same way). Full Vitest **816** passed, 46 files (812 + P231's 4), no test file changed. `pnpm e2e`: run once at the batch end (CLAUDE.md §4) and cited in P235's entry. tsc and ESLint clean.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none (a move).

**Tooscut.** `render-engine/docs/DESIGN.md` "Architecture Overview": "Stateless Design", "Data Flow". Noted, not adopted: their engine renders each frame from the timeline with no state between frames, so export can run on several workers. Ours keeps its stores (the clip store, the repos, the worker's session) and runs one pipeline per clip in order. What the split keeps from the idea: `processPrepared` takes what it needs as arguments (transcript, `ClipInfo`, edit, start time) and reads no earlier step's locals, so a short can call it with its own (P233).

**Batch.** N2; pre-answers used: N2-Q1 (prepared, not triggered: the move alone reached 400 lines). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** none. Next: P233.

## Entry 111 - 2026-11-19 - P233: prepare-short, the part files, the dev driver; checkpoint 2a (batch N2)

**What.** A fixed `Assembly` over the clip on screen becomes a ready short (plan §12.5, TS §44.4, §44.5, §44.8, D-513, D-546, D-548, D-550).
- **`usecases/prepare-short.ts`** (new; TS §5 row existed, test row added). `prepareShort({ clipId, sourceKey, source, sourceInfo, master, assembly })`: `shortClipInfo` → `planPartFiles` (spans already widened by `PART_COPY_HANDLE`) → `remuxRange` per span with handle 0 into `paths.clipPart(id, n)` → each part's region, `JOIN_XFADE / 2` either side clamped to the source and its file (`regionsOf`) → **D-513's covered ranges** (`coveredReads`: a file's regions merged where they overlap or touch, each stretch decoded once) → `partAudio` → each part cut from its read with head, body, tail (`partPcmOf`) → `concatParts` over `JOIN_XFADE` → exactly `round(duration × 48)` samples (one sample of slack, else `E_INTERNAL ShortLength`) → `rebaseTranscript` → **`runChain` here**, then **step 9** (fewer than `MIN_WORDS` rebased words: rejected once the chain settled, files removed, `clip_rejected`) and **step 10** (the chain's failure) → `processPrepared`. Failures, cancels and the session close as `runPipeline`'s.
- **`processPrepared` gains an optional `short`**, handed to `openSession` at step 12 (unchanged call when absent: `run-pipeline.test.ts` passes unchanged). *As read (P233):* §12.5 opens the session with `short` before `runChain`; step 12 opens it again, so it is opened once there. **Decided overnight (reversible).**
- **`partAudio`** (media worker, new entry; `protocol.ts` `PartRead`, additive; **Decided overnight (reversible)**: §12.5 calls `decodeAudioRegion` from the page, which only the media worker can run, and names no entry). Each read: the part file opened in place, `decodeAudioRegion` (the AAC pre-roll primes it, then is dropped), `regionOf` (new in `audio-region.ts`: chunks to one run over exactly the range, at the **decoded** rate, which may differ from the declared one, TS §43.5; two rates refused), resampled to 48 kHz and cut. **Found while testing:** the resampler's filter starts and ends on silence, so a read resampled alone had its first samples faded (0.71 of the level at 2x the rate); reads are now decoded 20 ms wider (`RESAMPLE_MARGIN_MS`) and cut after resampling.
- **The dev driver** (D-548): `makeShort(parts)` in `prepare-short.ts`, installed as the dev hook `makeShort` (`DEV_HOOKS` builds only): the ready clip on screen is the source (`clips/<id>/source` read in place), its transcript the master, `sourceInfo` of the file, `checkAssembly` of the parts; the clip is let go of as "Start over" does but its files stay; a new clip id (`import-clip.ts`' `newClipId`).
- `pipeline-steps.ts` takes `failureOf`, `releaseAudio`, `settle` from `run-pipeline.ts` (moved as they were). `JOIN_XFADE_MS = 30` with a Rust test holding it equal to `offcut-dsp`'s `JOIN_XFADE` (`regions.rs` +1). `eslint.config.js`: `prepare-short.ts` → `pipeline-steps.ts`, `import-clip.ts`; one `DurMs` minting helper (`durationOf`) for the copy handle and the fade (**Decided overnight (reversible)**).
- Lines: `prepare-short.ts` 330, `run-pipeline.ts` 374, `pipeline-steps.ts` 285, `media.worker.ts` 519.

**Tests.** `prepare-short.test.ts` (11, fake workers): the copies (one per span, handle 0, the short's paths); the covered ranges (two touching parts of one file in one read; half a fade either side; clamped at the source's edges; regions apart stay two reads); heads, bodies, tails in play order and the first body sample at each part's source time; the chain's length exactly the short's; the chain before `processPrepared`, which gets the rebased words and the part files; a chain failure and too few words stopping it; an unreadable source failing before any decode. `audio-region.test.ts` +4 (`regionOf`). `media.worker.test.ts` +3 on the real wasm with a stubbed decoder whose samples hold their frame's time: a part file's range is exactly its 48 kHz samples, each from its own place, at the declared rate and at twice it; a missing file is `E_STORAGE_IO` (its memory OPFS gains `getFile`, a fake, no assertion changed). `offcut-dsp` `regions` 10.

**Checkpoint 2a.** On the keyed flags build (`pnpm build:e2e:flags` with the E2E test key of `ci.yml`), a temporary `zz-cp2a.spec.ts` opened `speech_60s_markers.mp4`, called `makeShort` with three parts out of order (40-48 s, 8-16 s, 24-31 s; N2-Q2) and exported with the Export button. Package: `~/v6.3-review/cp2a/` (README, `short.mp4`, `short.wav`, a 2 s WAV around each join, stills either side of each join, `verify.txt`, `run.json`).
- The short: 23.000 s, 690 frames; `verify_mp4.py` **11 of 11 PASS** at the expected 23,000 ms (check 8 not measured without `--source`); -14.2 LUFS.
- **Markers** (white frames at source 45, 15, 25 s) found at program **5.000, 15.000, 17.000 s**, as the `Assembly` says. Joins at program 8.000 and 16.000 s.
- Timings (d1): export 11.7 s for 23 s; stage sums decode 623 ms, draw 1,377, encode 8,840, audio 472, flush 55 (P231's hook).
- Audio at the joins: largest step within ±10 ms 0.126 at both, against 0.228 for the whole clip (p99 0.073); both joins fall mid-word (the test spans are whole seconds).
- On the way: the first two runs exported nothing ("Your plan on this device could not be verified"): my local flags build lacked the E2E test key; rebuilt with it. Not the product.
- **Questions put to the founder** (README): (1) the short plays in order with clean picture joins: accept or changes; (2) the 30 ms join fade: keep, longer or shorter; (3) the HEVC `hvcC` gap: fix now as `P233a`, or leave as a known issue.
- **CP 2a answer pending** (overnight, CLAUDE.md §5): answered in B6; changes become `P233a`.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** `protocol.ts` (`partAudio`, `PartRead`), additive; the dev hook `makeShort`.

**Tooscut.** `audio-render.worker.ts` the loop after `waitForAck` (`WINDOW_SECONDS` 10, `MAX_BUFFER_SECONDS` 30, `isRangeCovered`); `source.rs` `evict_if_needed`. Adopted: decode only what a range needs and skip what is covered (D-513: ours merges a file's regions before decoding, so nothing is decoded twice, where theirs checks each window against what was buffered). Not adopted: windowed rendering and eviction (a short is at most 90 s, `MAX_SHORT_DURATION`; its parts' sound is held whole for `concatParts`, then handed to the chain); posting chunks with an ack (ours returns each read at once).

**Batch.** N2; pre-answers used: N2-Q2 (markers fixture, parts 40-48 s, 8-16 s, 24-31 s), N2-Q3 (HEVC `hvcC`: a CP 2a question, no code), N2-Q6 (temporary `zz-cp2a.spec.ts` with a `zz-playwright.config.ts`, both deleted). **Open.** CP 2a answer; 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** the render worker's decoder gets `avcC` only (Entry 106), a CP 2a question; `tests-e2e/helpers/fixtures.ts` `trackSaves` reads `document.body.textContent` before the body exists, a page error on every load of a media case (test side, harmless, pre-existing). Next: P234.

## Entry 112 - 2026-11-19 - P234: the short's record, cache key and restart; `assembly_readers.rs`; push 3 (batch N2)

**What.** A short is stored, cached and started again like a clip, with no V5 record or key touched (plan §12.6, D-547, D-545, TS §44.3, §44.7, INV-27).
- **`ClipRecord.short?: ShortRecord`** (`schema.ts`, additive; D-547): `{ sourceKey, sourceClip, sourceInfo, assembly, partFiles }`. No structure upgrade: `DB_VERSION` and `schemaVersion` unchanged, so the clip path's database stays at structure version 1, and an older build ignores the field. For a short `sourceHashPrefix` is its source's (`clipsRepo.hashPrefix` of the source file). **`sourceClip: ClipId`** is beyond D-547's shape: in V6.3 the master a restart reads is the source clip's stored transcript, and a use-case may not cast `sourceKey` (a string) to a `ClipId` (V6.4's sources store replaces it). **Decided overnight (reversible).** `prepare-short.ts` writes the record once the part files exist, before any sound is decoded.
- **The cache key** (`render-cache-repo.ts`): `CacheInputs.assembly?`; `start-export.ts`' `keyOf` adds `record.short.assembly` for a short only. A clip's inputs have no `assembly`, which `canonicalJson` leaves out.
- **Restart** (*As read (P214)*: no clip restore before V7, so "restore" is a short's run starting again). The clip store gains `short?: true` (`markShort`), kept across a retry by `acceptedFields`. `runPipeline` sends a short to **`restartShort(clipId)`** before anything of its own (synchronous check, no new await on the clip path): from the record and the part files, nothing copied, the source not read, the master rebased again; then the same run (`fromParts`). `prepare-short.ts` is restructured into `copyParts` (new short) and `fromParts` (both), under one `runShort`. The silence profile is not stored (D-545): a run makes `out48` again and P235's cuts path computes it from that `out48`.
- `makeShort(parts, clipId)`: the dev hook passes `newClipId()`, so `prepare-short.ts` no longer imports `import-clip.ts` (which imports `run-pipeline.ts`: no cycle). `eslint.config.js`: `prepare-short.ts` → `pipeline-steps.ts`; `run-pipeline.ts` → `prepare-short.ts`. TS §5: `assembly_readers.rs` row; the V6.3 edges line.
- **`crates/offcut-types/tests/assembly_readers.rs`** (new; the four readers, a grep test): (1) outside `offcut-types`, the door's calls (`.to_source(`, `.file_at(`, `SourceMedia::whole`/`from_files`) are in `cuts_api.rs` alone; (2) on the page, only `source-position.ts` asks `source_position` (and `load-render.ts` declares it); (3) the page's sources that name `to_source` or `SourceMedia` (whole words) are exactly the three readers `source-position.ts`, `export-loop.ts`, `prepare-short.ts` and the two declarations `load-render.ts`, `protocol.ts`; `cuts_api.rs` and `scene_api.rs` hand the scene `join_points`. Comments and inline tests are not code.
- Lines: `prepare-short.ts` 434, `run-pipeline.ts` 381.

**Tests.**
- `start-export.test.ts` +1: `cacheKey(BASE)` is pinned to `d0ca529a…c31ed`, the value **V6.2's code computed before `CacheInputs` changed** (read with a placeholder first), so a clip's key is byte-identical; `canonicalJson(BASE)` has no `assembly`; a short's key differs from the clip's and from another short's.
- `prepare-short.test.ts` +3 (14): the record (the source's prefix, the parts, the files; a structured clone equal to it; written before `partAudio`; the store's `short`); a failed short started again (no copy, no `shortClipInfo`, the master read under `sourceClip`, `processPrepared` given the record's assembly and files); **Retry through `runPipeline`** goes to the restart (no `extractAudio`). The P233 cases of this file gained the repos' mocks and `sourceClip` (a test of this batch).
- `assembly_readers.rs` 3. `run-pipeline.test.ts` unchanged and green.
- **Counts:** `cargo test --workspace` **1,317** passed, 0 failed, 5 ignored (1,313 + `regions` 1 + `assembly_readers` 3); Vitest **838** (47 files; 816 + P233's 18 + P234's 4). The full Vitest and the workspace run are P234's own acceptance and also stand for the batch end.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** `ClipRecord.short` (`schema.ts`, additive, D-547); `CacheInputs.assembly` (absent for a clip).

**Tooscut.** `video-frame-loader.ts` `VideoFrameLoaderManager.disposeLoader`, `disposeAll`. Noted, as expected: a reopened clip lets go of every loader it held (ours: `closeSession` closes the session's file and every part file's handle, P230; a restart opens them again through `openSession` with the record's files). Not adopted: a manager of loaders by asset id (our render worker holds one session, so one set of files).

**Push 3.** Pushed with this commit (P228's D-522 retry in place). Its CI run is read in full, `e2e-media` included, at the start of P235, and recorded in Entry 113.

**Batch.** N2; pre-answers used: N2-Q4 (push 3's CI: one re-run, then investigate and go on). **Open.** CP 2a answer; 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** none new. Next: P235.

## Entry 113 - 2026-11-19 - P235: cuts in the pipeline (batch N2)

**Push 3's CI** (run 44545726395 on `e276696`): **green on attempt 1**, 53 min: `changes`, `ci` (`cargo test`, the goldens, the non-media Playwright 59 passed), `e2e-media` (media 26 passed in 15.2 min, media-flags 29 passed in 3.1 min); the deploy jobs skipped as on every branch run. Read in full: D-522's retry (P228b) did not fire (no known-issue-11 warning; the matches in the log are the step's own script text). The watched `pipeline-preview` "sample clip" case took 23.3 s (36 s on run 44524078676; limits 60 s and 20 s).

**What.** With `cuts` on, a clip is cut by its plan; with it off, or the path turned off, every call is V6.2's (plan §2.3, §12.7, §14.3, D-544, D-545, F-8, F-10 A, F-11, DC-21, DC-22).
- **The flag** (`features.ts`, additive lines; **DECLARED CHANGE**): `cuts`, default off. **`build:e2e:flags` gains `cuts`** (root `package.json`; **DECLARED CHANGE**).
- **`processPrepared`** (`pipeline-steps.ts`), with the path on (`cutsOn()`: the build's `cuts` and no dev hook turned it off): 11a `silenceProfile(out48)` (kept in memory in the clip store's `cuts`, never stored, D-545); 11b the request asks for cuts (`startPlan(…, { cuts: true })` → `planFor({ cuts })` → P220's `planRequestOf(…, { cuts })`); 12 `rulesPlanCuts` on the clip's length in place of `rulesPlan`; 12b `choosePlan` checks with `validateClip` (V-7 on the length, D-544) in place of `validatePlan`, and **F-11**: `backfillRulesCuts(model, rules)` joins the model's plan **before** it is checked and `plansRepo.put` stores it (`choosePlan`'s new optional `backfill`); 12c `buildTimeMap` (the plan, the word edits, the length, the silence, `cut_restores`, `filler_cuts`); `setScene` with `appliedCuts`; 13 a map with an applied cut is spliced by **`assembleCuts`** (founder B3-Q1; `voice: "clean"`), the identity by `assemble` as V6.2. **Off: `rulesPlan`, `validatePlan`, no request field, no `buildTimeMap`, the identity map**, exactly the V6.2 calls.
- **"Regenerate plan"** (`regenerate-plan.ts`): with the path on, the request asks for cuts, `rulesPlanCuts` from the clip's events, `backfillRulesCuts`, `validateClip`, and the merged plan is used and kept (F-11). The scene's map is rebuilt for it by P236's review rebuild (D-516); until then the clip keeps its map.
- **F-10 (A)** (`dev-faults.ts`, the dev hooks; `plan-store.ts`' `useCutsOffStore`): `startAsV5()` also turns the whole cuts path off for the next clip; new **`startWithoutCuts()`** (the same, Enhance's defaults kept) and **`restoreAllCuts()`** (every applied cut's key into `cut_restores`, sorted, as one review change through `review-update.ts`). *Decided overnight (reversible):* `restoreAllCuts` makes the edit change; the map is built again from it by P236's D-516 rebuild in `review-update.ts`, which P238's case 3 runs after. `eslint.config.js`: `dev-faults.ts` → `review-update.ts`.
- **`flags-identity.spec.ts`, case 2** (DC-22, F-10 A; the one change the plan allows here): before `const on = await runOn(browser, FLAGS_ON, scratch);`, after `const on = await runOn(browser, FLAGS_ON, scratch, { cutsOff: true });`. For it, `runOn`'s options gain `cutsOff` (it runs the hook `startWithoutCuts` before the drop, as `asV5` runs `startAsV5`), and the spec's `Hooks` type gains `startWithoutCuts`. Case 1 unchanged.
- **Existing test changed, `features.test.ts`** (**Decided overnight (reversible)**; first in the morning report): the four literals that list every flag gain `cuts: false`, as V6.2's P192 added `ai_plan` and `motion` to them; nothing removed or weakened. New case: `cuts` alone and with the others, and both lists refused.
- Lines: `pipeline-steps.ts` 339; `regenerate-plan.ts` 109.

**Tests.** `pipeline-cuts.test.ts` (new, 9; TS §5 row): the flag on (silence, `rulesPlanCuts`, the map, `setScene` with the applied cuts, `assembleCuts`, the clip store's map and cuts); a plan placing no cut (the identity, `assemble`); with `ai_plan` (the request's `cuts`, V-7 on the length, F-11's merged plan stored and shown); **a run again from the stored plan builds the same map** (no request, no second backfill); `startWithoutCuts` and `startAsV5` (no cut call at all, `rulesPlan`, `assemble`, no `appliedCuts`, no `cuts` field, the identity); Regenerate on and off. `request-plan.test.ts` +1 (`planFor`'s `cuts`). **`run-pipeline.test.ts`' existing cases unchanged and green** (flag off: every call as V6.2, `assemble` on the identity map). `features.test.ts` 5.

**The two-build suite** (SAB 10: `pnpm build:e2e && pnpm build:e2e:flags`, both with the E2E test key, then `pnpm e2e:media:flags --grep "flags-identity"`): **green**, 2 of 2 (4.7 min with the setup): case 1 unchanged (the flags-on clip as V5 made it, `startAsV5` now with the cuts path off: the same records, cache key and export as flags-off; the database at version 1 off, 3 on), case 2 with its line (`startWithoutCuts`: the same transcript and audio packets, the edit differing by `enhance` alone).

**Other runs.** `timeline-preserved.spec.ts` on `build:e2e` **green** (11 cases + 2 setup). The flags build with `cuts` on, every `@no-gpu` case of `media-flags`: **29 passed, 1 skipped** (the skip as before and as on CI), so no `FLAG_SUITES` case went red (N2-Q5 not triggered). `pnpm e2e` **59** passed (also P232's acceptance run, held for the batch end per CLAUDE.md §4).

**Counts.** Vitest **849** (48 files; 838 + `pipeline-cuts` 9 + `request-plan` 1 + `features` 1); `cargo test --workspace` 1,317 / 0 / 5 (Entry 112; no Rust change since); `pnpm e2e` 59.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** `features.ts` `cuts`; `build:e2e:flags` gains `cuts`; DC-22 (`flags-identity.spec.ts` case 2's line); `PlanInput.cuts`, `startPlan`'s and `choosePlan`'s optional arguments (additive).

**Tooscut.** `mixer.rs` `set_timeline`; `audio-engine.ts` `setTimeline`. Adopted, as expected (D-516): the state is replaced whole, never patched (ours: `buildTimeMap` gives the whole map from the plan and the edit, and `setScene` takes it whole). Not adopted: their per-clip stretcher and effect caches cleared on every timeline (we keep no per-cut state between builds).

**Batch.** N2; pre-answers used: N2-Q4, N2-Q5. **Open.** CP 2a answer; 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** with the path on and a remembered Level voice, step 13c's `programOn` calls `assembleVoice`, which refuses a map with cuts; P236 makes `voice-program.ts` assemble `lvl48` on the cut map (its own item). Next: B6 (CP 2a answer, P236, P237).

## Entry 114 - 2026-11-19 - P233a: the CP 2a answer; HEVC's decoder configuration (before B6)

**CP 2a answer** (founder, 2026-11-19, on the package of Entry 111): (1) **the short is accepted**: the three parts play in order, the picture joins at 8 s and 16 s are clean; the white frames seen near the joins are the markers fixture's own (source 5, 15, 25 … s, D-531), at 5.000, 15.000 and 17.000 s of the short, not at a join (checked again: `join_8.000.png` and `join_16.000.png` show the speaker). (2) **`JOIN_XFADE` stays 30 ms.** The two joins fall mid-word because the test parts start and end on whole seconds (N2-Q2); a short's own parts will start `PART_LEAD` before a word and end `PART_TAIL` after one (V6.4's Director), and cuts inside a clip join only where no kept word is (D-511), with `CUT_XFADE` and the jump-cut zoom (D-552): their smoothness is judged at CP 2b (P236). (3) **The HEVC gap of Entry 106 is fixed now, as this prompt** ("go ahead fix stuff and test and finish everything required before the next batch").

**What.** The render worker's video decoder was configured with `video_description()`, which was the track's `avcC` only (V5's `video_decoder_description`); an HEVC track has none, so its decoder got no `hvcC` and could not decode. Now:
- **`offcut-mp4/src/decoder_config.rs`** (new; TS §5 row): `video_decoder_config(&mut Demuxer)`: the `avcC` as before; else, for an `hvc1` or `hev1` sample entry, its `hvcC` (read by V6.1's `video_entry_boxes`, D-396); else `None`. `lib.rs` gains the module line.
- **`RenderSession`** (`session.rs`) and **`PartDemuxer`** (`part_api.rs`): read it once when they open (`video_config`), and `video_description()` returns it. For an H.264 clip or part the bytes are V5's, unchanged. `session.rs` is ADDITIVE (gate): its V5 lines stay (the `avcC` doc line, V5's `video_decoder_description` line as the fallback when nothing was read, `let demuxer = …`), with lines added around them; the browser runs below were on a build before that reshaping, which returns the same bytes in every case. `video-source.ts`' `DemuxerHandle` comment says so; no TypeScript code changed (`frame-decoder.ts` already passes whatever it is given as `description`, under the clip's codec string).
- Where it matters today: a short whose source is HEVC (a part file keeps its source's `stsd` byte for byte, D-512). The clip page still refuses HEVC (D-427 as read), so V6.2's clips are untouched.
- Not changed, noted: `video_full_range()` reads an H.264 SPS only; an HEVC track says `false` (limited range), as before. A full-range HEVC source would show slightly flat colours; none of the fixtures is one, and phones record limited range.

**Tests.** `crates/offcut-mp4/tests/decoder_config.rs` (new, 4; TS §5 row): H.264 clips (`ok_60fps.mp4`, the markers fixture) and a part of one give the `avcC` exactly as `video_decoder_description`; `rej_hevc.mov`, where V5's call gives nothing, gives its `hvcC` (version 1, codec string `hvc1.1.6.L93.90`, samples still read after the second walk); two `remux_range` parts of it give the source's `hvcC`; the HLG fixture's `hvcC` parses. `video-source.test.ts` +1 (new `describe`, no existing case touched): an HEVC short's two runs each configure their decoder with the `hvcC` of the part file they read, under the source's codec string. `cargo test -p offcut-mp4 -p offcut-wasm-render` 159 passed, 0 failed; clippy and fmt clean; render Vitest 42 (+1).

**Browser runs** (keyed `pnpm build:e2e`, the new wasm): `pipeline-preview.spec.ts` and `preview-sync.spec.ts` green (drift max 26.6 ms, 0 late of 1,800 frames; edit to preview p90 29 ms); `export-creator.spec.ts` **20 passed** (the 11 verifier checks on the Creator exports). A first run from Git Bash failed its two verifier cases before measuring ("NumPy cannot be imported": msys64's Python came first on `PATH`); re-run with the Windows Python first, green. Together 39 cases, the H.264 decode path unchanged in the browser.

**Counts.** Vitest **850** (48 files; 849 + 1); Rust: `decoder_config` +4 (workspace 1,321 / 0 / 5 by sum; not re-run whole, no other crate changed).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** `video_description()` of the render session and of a part file returns an HEVC track's `hvcC` where it returned nothing (P233a, founder's CP 2a answer).

**Tooscut.** Not read: a demuxer accessor, no idea needed (TS §53.4).

**Batch.** Before B6 (founder: "go ahead fix stuff and test and finish everything required before the next batch"); answers used: CP2a-1, CP2a-2, CP2a-3 (`batch-answers.md`). **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** a local media run from Git Bash takes msys64's Python first, which has no NumPy, so the verifier fails before measuring; run with the Windows Python first on `PATH` (test environment only). Next: B6 (P236 with CP 2b, P237 with CP 3).

## Entry 115 - 2026-11-20 - P236: restore, fillers, undo, the summary line; CP 2b (batch B6)

**What.** Restoring a cut, cutting it again and the filler switch are review changes. Each builds the map again from memory, is one undo step, and "What we changed" reports the cuts (plan §12.8, D-516, D-541, D-542).
- **`edit-cuts.ts`** (new; TS §5 row): `withRestores` / `withFillers` keep `cut_restores` sorted (`a < b`) with no duplicates, and leave both fields out while they are empty or false (D-541), so a V5 edit is byte for byte unchanged. `restoreCut`, `removeCut` and `setFillerCuts` go through `update(…, "scene", null)`; a no-op change is not sent. There is no `review_action`: the server's list names no cut action. `eslint.config.js`: edge `edit-cuts.ts` → `review-update.ts`.
- **`review-update.ts`, the D-516 rebuild:** on the cuts path (the clip store holds `cuts`), a change of the restores, the filler switch, the words (mode `plan`) or the plan ("Regenerate", `replacePlan`) calls `buildTimeMap` from memory (transcript, plan, silence profile; no decode, no new plan). `setScene` then gets the map **and its `appliedCuts`**, and every scene call passes them, including `undoFailedChange`. When the map moved, the program is assembled again on it. After the edit is written, the clip takes the map (`setCutMap`), the program and the swapped audio, and a paused preview is moved to the same moment of the recording (`sameMoment`). Off the cuts path, every call is V6.2's (no map build, no `appliedCuts`). Undo and redo snapshot the edit, so they cover restores and the switch with no new mechanism.
- **`voice-program.ts`:** `programOn(…, applied?)`. On the cuts path, either voice is assembled from the stored voice on the clip's current map: `assembleCuts` with cuts; on the identity map `assemble` (Clean) or `assembleVoice` (Level), so "restore all" gives V6.2's program (P238's case 3). This **fixes P235's Level bug**: `pipeline-steps.ts` step 13c passes the applied cuts. `start-export.ts`: on the cuts path the export's program comes from `programOn` (a restore may have made `prog48.f32` stale), and the room check uses the map's out duration. `PreviewPlayer.tsx`: the scrub bar is the map's length on the cuts path. Off the path, both are unchanged.
- **The summary line:** `copy/cuts.ts` (new, held by `messages.ts` as `messages.cuts`, as `copy/plan.ts` is; INV-15): `cuts.summary`, "Shortened 3 pauses, 6.4 s removed" ("1 pause"; "1.2 s removed" when no pause). `ChangeSummary.tsx`' `summaryRows` adds it when `time_removed > 0`.
- Dev hooks `appliedCuts()` and `restoreCut(key)` for CP 2b. `clip-store.ts`: `setCutMap`, `programLength`. Lines: `review-update.ts` 474, `messages.ts` 686, `start-export.ts` 620.
- **As read (P235's outputs, smallest corrections):** with cuts on, every review change failed (the rebuild sent a cut map without `appliedCuts`, which `set_scene` refuses as `TimeMapDuration`); the scrub bar and the export's room check used the clip's full length.

**Tests.** `edit-cuts.test.ts` 17 (sorting; omission; a V5 edit's `canonicalJson` unchanged; a restore builds the map, the scene with its applied cuts and the program, as one history step; undo and redo; `removeCut`; the paused preview's moment; a failed scene leaves map and edit; **restore-all gives the identity and `assemble`**; the filler switch; Regenerate rebuilds the map; Level on the cut map; off the path no map and no `appliedCuts`; `sameMoment`). `pipeline-cuts-level.test.ts` 2 (**the Level bug**: a clip that starts on Level with cuts previews `lvl48` through `assembleCuts`; it fails without the fix). `change-summary.test.ts` 2. **D-516 timing test** `workers/restore-timing.test.ts` 1: `buildTimeMap` + `assembleCuts` on a 90 s clip, real wasm, **33 ms on D1** (bound 250 ms for CI runners). No existing test changed.

**CP 2b** (`~/v6.3-review/cp2b/`; B6-Q1..Q3): the pause fixture and the reference recording, each uncut and cut, through the flags build's real export (Creator); the reference's longest cut (the 2.8 s end trim) restored and exported. **The restore took 87 ms in the browser** (75 s clip). Per cut: a 2 s WAV, before/after frames, edge loudness, click and gap checks (`analysis.json`). The pause cut's edges are at −75 dB, with no click and no gap. **Defect:** the reference's start trim ends at 1.300 s, but "Last" starts in the sound at 1.27 s (the on-device transcript says 1.56 s), so 30 ms of the word is cut. **Finding:** on-device word times hide pauses (the reference's real 1.34 s and 1.23 s pauses show as ≤ 0.46 s), so only the start and end were trimmed. White frames confirmed with ffmpeg: pause fixture frames 60 (2.000 s) and 450 (15.000 s); reference frames 150 (**4.992 s, not D-531's 4.033 s**) and 1,950 (64.848 s).

**The founder's CP 2b answer (2026-11-20):** the pause join is **not smooth**: the picture jumps, the sound is abrupt, too little pause is left, the overlay vanishes ("the cuts are feeling abrupt sometimes mid speech and mid pronounciation"). **P236a, now (B6-Q5):** joins and trims placed by the sound, pauses measured from the sound (CP2b-2); `JUMP_ZOOM` 1.08 → 1.04 (CP2b-4); `CUT_XFADE` 20 → 60 ms (CP2b-5); `RULES_GAP_KEEP_MS` 400 → 600 (CP2b-6); a graphic keeps its full time across a join (CP2b-7); the voice kept in memory for a faster restore (CP2b-3). D-516 is not yet signed off.

**Counts.** Vitest **872** (52 files; 850 + 22). Rust: no change (1,321 / 0 / 5, Entry 114).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** `messages.cuts`, and the "What we changed" cuts line (`ChangeSummary.time_removed`, D-542). On the cuts path only, the export's program is assembled on the current map.

**Tooscut.** `mixer.rs` `seek`; `audio-engine.ts` `seek`. Adopted, as an idea only: a seek moves the playhead and resets what plays from it. Ours: after a restore, the whole program is swapped, and a paused preview is moved to the same moment of the recording on the new map (`sameMoment`). Not adopted: their per-source stretcher and effect resets (we keep no per-source playback state).

**Batch.** B6; pre-answers used: B6-Q1, Q2, Q3, Q4 (the restore met the time, so no speed-up was needed inside P236; the founder then asked for one, CP2b-3), Q5. **Open.** P236a; 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** the export holds a source frame for two output frames at some times (the pause fixture's white frame shows at 2.000 and 2.033 s in the no-cuts export, which is V6.2's path); D-531's "4.033 s" for the reference's white frame (it is 4.992 s). Next: P236a, then P237.

## Entry 116 - 2026-11-20 - P236a: cuts placed by the sound; the CP 2b answer (batch B6)

**Why.** The founder's CP 2b answer (Entry 115; `batch-answers.md` CP2b-1..7): the pause join is not smooth; place cuts by the sound (both edges and pauses); 4% zoom; 60 ms fade; 600 ms pause kept; a graphic keeps its full time; a faster restore. P236a-Q1: captions use the same corrected times. P236a-Q2: the V6.3 tests and snapshots pinning the changed values may follow them.

**What.**
- **`offcut-plan/src/heard.rs`** (new; TS §5 row): `heard_words(transcript, silence, duration)`. Each quiet stretch of the silence profile (≥ `HEARD_PAUSE_MIN_MS` 150) becomes the pause at the word boundary it holds, or the nearest within `HEARD_ASSIGN_MAX_MS` 600 (the longest wins). Stretches before the first word's middle and after the last's set the start and end. Words keep at least 50 ms; text, order and indexes are unchanged; sentences follow. `quiet_db`: 30 dB under the speech (p95), at least 6 dB over the floor (p10) and 12 dB under the speech; a profile with less than 12 dB between speech and floor has no speech to tell, so everything is quiet and the transcript alone rules. The thresholds are assumptions, read at the CP 2b re-run.
- **`timemap::build`** (D-511 refined): a join is also allowed only where every 10 ms window across the fade (`CUT_XFADE / 2` each side) is quiet; windows past the profile are not read.
- **`offcut-wasm-render/src/heard_api.rs`** (new; TS §5 row): `heard_transcript`. Web: `protocol.ts` (additive) `heardTranscript`, `load-render.ts`, `render.worker.ts`.
- **`pipeline-steps.ts`** 11a′: on the cuts path, after the silence profile, the heard transcript drives the request (the model's pause lines), detection, `rulesPlanCuts`, V-7, `buildTimeMap`, the scene and captions, and the clip store. Prosody is measured on the recogniser's transcript, and the recogniser's is stored, so the heard one is made again on every run. Off the path, nothing changes.
- **Constants:** `CUT_XFADE` 20 → **60** ms; `RULES_GAP_KEEP_MS` 400 → **600**; `JUMP_ZOOM` 1.08 → **1.04**. The first two lines are in gate-ADDITIVE files: two `ALLOW` entries in `scripts/v63-gate.sh` (CP2b-5, CP2b-6).
- **`offcut-scene` `program_span`** (CP2b-7): on a cut map an item keeps its recorded length from where it starts, carried over a join, capped at the program's end. On the identity map the span is as before.
- **Faster restore** (CP2b-3): `voice-program.ts` `holdVoice` / `storedVoice` keep the clip's stored voice(s) in memory (the pipeline holds them on the cuts path); a restore gets a copy and reads no file.

**Existing tests changed (P236a-Q2), values only, nothing weakened.** `rules_cuts.rs`: `KEEP` = 600 replaces the rules' 400 (the pause fixture keeps 600 ms, 300 per side; the test is renamed `…keeps_600_ms…`). "Near the share" uses pauses of 1,600 (was 1,300) and expects 11,850 removed (was 10,750), still 35-40%. The stored-plan backfill uses a model keep of 700 (was 300) so the union stays under the share. Density comment 900 → 1,100 ms. `program_splice.rs`: `HALF` 480 → 1,440. Snapshots `cut_map__cut_map_before_join`, `cut_map__join_points_first`: the crop at 1/1.04 (1038.5 wide, was 1000), 4 lines each. `pipeline-cuts.test.ts`: the fake render worker gains `heardTranscript`; the off-path case also requires it is not called. `pipeline-cuts-level.test.ts`: the fake gains it. `timemap_build.rs`, `cut_map.rs`' other cases and every V5/V6.2 golden and frozen proof are unchanged.

**New tests.** `heard_cuts.rs` 2: on late, stretched recogniser times the start trim is refused (`NoQuietJoin`) rather than cut into the word, and the pause is missed; on the heard words the trim ends ≥ 30 ms before the voice, the 1.34 s pause keeps ~600 ms, and every join is quiet over the fade. `heard.rs` 4 (incl. the noisy room and the flat profile). Scene: an item keeps its full time across a join and never past the end. `pipeline-cuts.test.ts` +1 (the heard transcript runs plan, cuts, scene; prosody on the recogniser's). `edit-cuts.test.ts` +2 (restores read the voice once; a held voice reads none).

**CP 2b re-run** (`~/v6.3-review/cp2b-r2/`): pause clip, 2 cuts (the hidden 1.34 s pause at 12.27 s is found now), edges −72 dB and below. Reference: the start trim ends at 1.000 s (the voice starts at 1.27 s), the real 1.34 s pause at 20.4 s is shortened to ~0.6 s, the end trimmed; every edge silent, no click. **Restore 71 ms** in the browser (was 87). Two clip facts recorded so they don't read as defects: the pause fixture's 5 s pause is room tone over video of the speaker talking (`fixtures/speech/README.md`), and the "3,000 hours" graphic fades at its own time, the same in the uncut export. **Founder: "Smooth now, accept"**, so CP 2b and D-516 are signed off.

**Counts.** `cargo test --workspace` **1,328 / 0 / 5** (1,321 + 7); clippy and fmt clean. Vitest **875** (52 files). `pnpm e2e`: at the batch end.

**REOPENED CONTRACT:** none. **DECLARED CHANGE** (the founder's CP 2b answer): `CUT_XFADE` 60, `RULES_GAP_KEEP_MS` 600, `JUMP_ZOOM` 1.04; joins only in quiet sound (D-511 refined); on the cuts path, the heard transcript runs plan, cuts and captions; items keep their full time on a cut map; `protocol.ts` `heardTranscript` (additive).

**Tooscut.** Not read: the founder's answer settles every choice here; no Tooscut idea needed (TS §53.4).

**Batch.** B6; answers used: CP2b-1..7, P236a-Q1, P236a-Q2, CP2b re-run. **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** the export's two-frame hold of a source frame (Entry 115). Next: P237.

## Entry 117 - 2026-11-20 - P237: the cuts list; CP 3 (batch B6)

**What.** The person sees every applied or kept cut, can keep any, can switch fillers on, and sees the total (plan §1.3 item 4, §8 step 5, §13; F-3).
- **Where (founder, P237-Q1):** a fifth side-panel tab, **Cuts** (`SidePanel.tsx`, behind `FEATURES.cuts`; the `Tab` type gains `"cuts"`; new `Scissors` icon). With `cuts` off, the tab bar is V6.2's four. V4's empty `CutsSection` placeholder in the Visuals tab stays empty.
- **`CutsList.tsx`** (new; TS §5 row) and **`ui/styles/cuts.module.css`** (new; TS §5 row): a row per applied cut and per restored key the clip knows, in recording order. Each row has its program time (a tap pauses and goes there), its kind, its length ("−0.7 s") or "Kept", and **Keep this** / **Cut this** (`edit-cuts.ts`: instant, undoable). Each row is a group named by its kind. Then **Remove filler words** (`Switch`, its hint) and the total in the section's hint ("−1.7 s · 2 cuts"). All controls are disabled while an export locks the preview. No waveform, and no play-across (F-3).
- **What a kept cut removes:** the clip store's `cuts.known` (`knownCuts`, merged on every rebuild). On a run whose edit already restores cuts, the pipeline builds the map once more with nothing restored to learn them (§8 step 5: "applied plus every restored key the plan holds"). `programAt` moved from `review-update.ts` to `clip-store.ts` (shared with the rows).
- **`copy/cuts.ts`:** the rest of §13's drafts (title, total, kinds, removed, Keep this / Cut this, Kept, the switch and its hint, the empty line), all approved at CP 3.

**Tests.** `cuts-list.test.ts` 7 (rows: applied, kept in place, none for a filler with the switch off or an unknown key; `knownCuts`; the total and the row times; the words). **`cuts-list.spec.ts`** (new, media-flags, a development-machine case like `ai-plan.spec.ts`; added to `FLAG_SUITES`; TS §5 row): the pause fixture's tab, the total, Keep this (the row says Kept, one cut fewer), Undo, the filler switch, **axe light and dark: no serious violation**, green. Axe first found `<li role="group">` (list semantics broken); the group moved inside the item. `pnpm lint` clean; `tsc` for `web` and `tests-e2e` clean.

**CP 3** (`~/v6.3-review/cp3/`, B6-Q7): the reference clip with its cuts and its end trim kept, at 1280×800 and 390×844, light and dark (the editor is always dark, D-316, so the pairs are the same); axe clean at each; no sideways scroll at phone width. **Founder: layout and every word approved as shown (CP3-1)**; at phone width the tabs show icons only (CP3-2), and the top bar shows the cut length (CP3-3): both are **P237a**. **Found, not fixed:** at phone width the editor squeezes the video beside the panel (the existing phone layout, whatever the tab).

**Counts.** Vitest **882** (53 files; 875 + 7). In the full run `models/download.test.ts` (V2, untouched) timed out twice under machine load (5.7 s and 11 s against 5 s); re-run alone, 16/16 green: a load flake, not this prompt. Rust unchanged (1,328 / 0 / 5).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** the flags-on side panel gains a fifth tab, Cuts (with `cuts` on only); `ClipState.cuts.known` (optional).

**Tooscut.** `workers/waveform.worker.ts` `extractWaveform`, `SAMPLES_PER_SECOND`. Not adopted, as expected (F-3: no waveform in the list): it decodes the whole file into per-bar RMS levels at 30 bars a second (at least 100) to draw one. Ours already measures a 10 ms profile (`silenceProfile`) should a later release want a picture of the cuts.

**Batch.** B6; answers used: B6-Q6 (axe: nothing to record), B6-Q7, P237-Q1, CP3-1..3. **Open.** P237a; 1, 24, 25, 27, 35, 39; known issues 5, 11. Next: P237a, then the batch end.

## Entry 118 - 2026-11-20 - P237a: the CP 3 answer: phone tabs, the top bar's length (batch B6)

**What** (the founder's CP 3 answer, CP3-2 and CP3-3):
- **Icons only on a phone, with five tabs.** `Tabs.tsx` gives its tab list `data-count`, and with more than four tabs each tab gets its name as `title`. `controls.module.css`: under 481 px, the labels of a five-tab list are hidden visually and stay the tab's name for assistive technology. A four-tab list (every cuts-off build) is unchanged: no `title`, labels as before.
- **The top bar's length** (`TopBar.tsx`): on the cuts path, the program's length (`programLength` of the map), so it matches the player and the export (0:14 for the pause fixture's 15 s cut, where it said 0:20). Off the cuts path, the clip's duration as before.

**Tests.** `cuts-list.spec.ts` +1: at 390×844 the five tabs are visible and named, each label one pixel wide; the top bar names the scrub bar's length (the program's); axe clean. Through `media-flags --grep`: **2 cases green** (+2 setup). `tsc` (web, tests-e2e) and lint clean. The new phone shot is `~/v6.3-review/cp3/cuts_390x844_after_p237a.png`.

**Counts.** Vitest 882 (unchanged); Rust unchanged.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** with `cuts` on, the side panel's tabs are icons only under 481 px, and the top bar shows the cut length.

**Tooscut.** Not read: the founder's answer settles it (TS §53.4).

**Batch.** B6; answers used: CP3-2, CP3-3. **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** the editor's phone layout squeezes the video (Entry 117). Next: the batch end, then B7 (P238 with push 4, P239 with CP 4).

## Entry 119 - 2026-11-20 - P238: the specs, DC-22 (batch B7, overnight)

**What.** The cut and stitched paths proven in a browser on the flags build, and the two-path proof with `cuts` on (§14.3, TS §44's acceptance).
- **`cuts_applied.spec.ts`** (new; TS §5 row filled; `FLAG_SUITES`): (1) the pause fixture, cut by the rules (DC-21), exports `ceil(out_duration × 30 / 1000)` frames, within one frame of `out_duration`; the recording's white frames (2.000, 15.000 s) where the map plays them, ±1 frame; the verifier's checks 3, 5 and 8 pass, check 8 against a reference made by ffmpeg from the map's kept spans (no tags of its own, so check 11 reads nothing of it); one cut restored, the next export is longer by exactly its span, and passes the same checks. (2) Prompt v3 through the fake `/plan`: the request carries `cuts: true`, the model's `Words` cut passes V-7 (`plan_result` ok, no drop), is not applied while the filler switch is off (§8), is applied once it is on, and restoring it grows the map by its span (±1 ms, below).
- **`stitched.spec.ts`** (new; TS §5 row; `FLAG_SUITES`): CP 2a's three parts of the markers fixture out of order through `makeShort`; all **11 checks** at the map's length, check 8 against the same source spans joined by ffmpeg (3 flashes compared); each white frame of the export is the marker of its source time (5.000, 15.000, 17.000 s ↔ source 45, 15, 25 s), ±1 frame; captions run on across both joins (the stored words are in order on the short's clock, with words on both sides of each join, and the caption mirror shows text 300 ms either side).
- **`preview-sync.spec.ts`**: two join cases on `dist-flags/` (port 4174), each in its own page, skipped where the flags build is missing (CI): a whole play of the cut pause clip (joins at 5.3, 7.9 s) and of the stitched short (joins at 8, 16 s) keeps TS §20's 80 ms and 5%; a paused seek to the white frame after a join shows it, within 300 ms for the cut clip, and for the short within 300 ms or 1.5× the same frame's seek in its source clip. The four existing cases are untouched.
- **`fake-api.ts`:** `FakePlan` gains `cutsResponse`, the answer to a request that asks for cuts; `plan-fixtures.ts` `withCutsAnswer()` (the recorded plan plus one `Words` cut, words 73-74). **`helpers/cuts.ts`** (new, TS §5 row; not in the plan's §4: one home for what the four specs share). **`dev-hooks.ts`:** `timeMap()` (the clip's map, test builds only).
- **`flags-identity.spec.ts` per F-10 A (DC-22): case 3 added; cases 1 and 2 unchanged.** Every changed line, before → after: none changed; added after line 204: a comment block, `import { appliedOf, exportTo, frameCount, framesFor, outDurationMs, restoreAll, timeMapOf } from "./helpers/cuts";` and the test "with cuts: out_duration's frames, shorter than flags-off; every cut restored gives the identity map and flags-off's audio and frames" (flags' defaults with cuts: frames = `framesFor(out_duration)` < flags-off's; `restoreAll` then the map is one source segment from 0, the audio packets' SHA-256 and the frame count equal flags-off's). Only the map, the audio and the frames are compared (§14.3); the heard transcript may change captions, pixels and the cache key. P235's line (case 2, `{ cutsOff: true }`, Entry 113) is the other change. **DC-22 written into TS §41.2** (both prompts' changes). The gate ran as `V63_PROMPT=238`.

**As read (P238), found by the new specs.**
- **`Words` cuts rarely place since P236a (stop-list check: a product rule, so not changed overnight; first in the morning report, proposed `P239a`).** D-511 snaps a join within `CUT_SNAP` (40 ms) of the cut's edge; P236a requires every 10 ms window across the 60 ms fade to be quiet. A `Words` cut's edges are the heard word edges, where the sound crosses the quiet level, so a join needs a grid point in the 10 ms between 30 and 40 ms past the edge; on a 33 ms grid most edges have none and the cut is left `NoQuietJoin` (it removes nothing and the list does not show it). On `speech_60s_portrait.mp4`, with the page's own silence profile (quiet level −42 dB): **1 single word of 127** can be cut, and 3 ranges of up to 5 words. So the filler switch and the model's false-start cuts would mostly do nothing. "And honestly," (67-68) and "So I added it up." (15-19), between clear silences, were both left unplaced; the spec uses "There are" (73-74), which places.
- A restored `Words` cut grew the map by 967 ms where its `removed` said 966 (frame-grid rounding; within a frame). The spec allows 1 ms.
- The scrub bar keeps to the program's 30 fps grid; after a cut the recording's frames sit off it, so the grid point at a white frame's time can show the frame before (the export reads the same, ±1 frame). The spec seeks to the first grid frame at or after it.
- A 3 s play across one join read 9 late of 104 frames (the play's start); the join cases play the whole program, as the drift case does.
- The markers fixture's seeks take longer than the portrait clip's (a keyframe every 4 s): a seek to source 25 s in the source clip itself read 219, 287 and 355 ms (D1); the short's 160 to 439 ms.

**Tests and runs (D1).** Each new spec alone with `--max-failures=1`: `cuts_applied` 2/2, `stitched` 1/1, the join cases 2/2. Two-build suite (`build:e2e && build:e2e:flags`, then `media-flags` `flags-identity.spec.ts`): **3/3** (cases 1, 2 and the new 3; 7.2 min). `timeline-preserved.spec.ts` on `build:e2e`: **13/13**, unchanged. Full `pnpm e2e:media` once: **114 passed, 1 failed, 1 skipped** (45 min); the failure, `review-edit.spec.ts` case 9 (`resetClip`'s 15 s wait), passed alone on the re-run (18/18): **a flake, named**. Full `pnpm e2e:media:flags` once: **52 passed, 2 failed, 1 skipped**; both failed again alone (below). Vitest **882** (53 files, unchanged); `pnpm e2e` **59**; Rust untouched (1,328 / 0 / 5, Entry 116).

**Found, not fixed: two flags-build suites red since P235 (stop question for the founder; push 5 held).** With `cuts` in `build:e2e:flags` (P235), the rules cut every clip of the flags build, and two existing `FLAG_SUITES` specs still expect the uncut timeline: `high-res.spec.ts` "a 4K speech clip … passing all 11 checks" (`FAIL 3: 449 frames, expected 450`; `FAIL 8`: the sound 67.5 ms from the source's, the lead trim) and `enhance-panel.spec.ts` (the program samples at fixed indexes moved). Neither runs in CI (no `@no-gpu`); both reproduce alone. P238 cannot cause them (its one product change is a read-only hook). F-10 adapted `flags-identity.spec.ts` alone; changing these two is an existing-test change and needs the founder's OK (recommended: each case's flags-on clip through `startWithoutCuts()`, as case 2 of `flags-identity`, recorded under DC-22).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** DC-22 (TS §41.2). Test builds gain the dev hook `timeMap()`.

**Tooscut.** `render-engine/tests/transition-videos.test.ts` (the fixture approach): scenes are flat colours, so any output frame's origin is known by its look. **Adopted** as an idea for `stitched.spec.ts`: a frame whose source time is known by its look; ours is one uniform white frame of a real recording at known source times (the markers fixture, D-531), found by its 16 × 16 mean (≥ 225, the verifier's flash rule), not a drawn scene. `src/testing/snapshot-tester.ts` (compare and tolerance only): a per-pixel colour threshold and a share of differing pixels. **Not adopted:** our identity proof compares encoded audio packets, frame counts and PSNR (≥ 40 dB, P180), and the markers need only a frame's mean; a pixel-share tolerance adds nothing to either.

**Correction (founder, B7 pre-flight).** Entry 115 says D-531's "4.033 s" is wrong. It is not: 4.033 s is the white frame's time in the portrait and markers fixtures, which start 0.96 s into the recording; in the recording itself it is 4.992 s. D-531 only names the wrong file. The wording is fixed in P240's copy-back.

**Batch.** B7; pre-answers used: 1 (push 4), 2 (the spec runs), B7-Q2 (a bug in B5/B6 code: fixed only within the plan; the `Words` placement is a rule, so reported). **Decided overnight (reversible):** the `Words` fixture cut moved to words 73-74 so the spec proves the v3 path, the finding reported rather than hidden; the shared `helpers/cuts.ts`; the join cases' whole-program play and the short's seek limit. **Open.** The `Words` placement (P239a, the founder's); `high-res` and `enhance-panel` on the flags build (the founder's OK); 1, 24, 25, 27, 35, 39; known issues 5, 11. **Found, not fixed:** the markers clip's own seek over 300 ms (355 ms once); the export's two-frame hold (Entry 115). **Pushed:** push 4 (this commit and the six before it). Next: P239, CP 4; P240 waits for the founder's answer.

## Entry 120 - 2026-11-20 - P227a: a part copy covers its whole range on a variable-rate source (batch B7, overnight)

**Found in P239's readings.** A short of three parts of the reference recording (`testclips/speech_scriptA_landscape_720p.mp4`, the founder's phone recording: H.264 with B-frames, time base 1/30000, 30.07 fps on average, keyframes at irregular times) failed every time with the editor's fault card, `E_INTERNAL · detect_scene · PartFiles`, picked or dropped. The same hook on the markers and the 4K pause fixtures (exact 30 fps) works.

**Cause.** `remux.rs` `covered_until` (P227) ended a copy's `covers` at the sooner of the next frame decoded after the copy and the end of the latest frame copied (`pts + duration`). On this file the part 8-16 s, widened by `PART_COPY_HANDLE` to 7-17 s, copies up to a frame whose own duration ends at 16,992 ms, while the next frame shows at 17,000.3 ms; so `covers` ended at 16,992, short of the 17,000 asked for, and `SourceMedia::from_files` rightly refused the files. A scan of 80 three-second spans: 1 of 80 short on the reference; the generated fixtures' "short" ends are all at the source's own end (correct).

**Fix (Decided overnight, reversible; B7-Q2: a bug found by this batch's runs, inside the plan, no protected proof, frozen or existing test changed).** `covered_until` now gives the earliest frame decoded after the copy, the first the source shows that the copy lacks; only a copy that reaches the source's last frame takes the end of its latest frame. The source shows the last copied frame until that next frame, so the copy holds every frame shown over `covers` (TS §44.8). On a constant-rate source the two rules agree, which is why no fixture showed it. The part file's own length can now be up to one frame shorter than `covers` on a variable-rate source (the existing `tests/remux.rs` check, within 1 ms, runs on constant-rate fixtures and is unchanged).

**Tests.** `remux.rs` inline tests (new): the reference's case built from four frames (the copy covers to 17,000.3 ms; **fails on P227's rule**, checked by restoring it, and passes on the new one); a copy to the last frame covers its end. `offcut-mp4` **132 passed, 0 failed**; clippy and fmt clean. In the browser: the reference short now prepares (no fault card); `stitched.spec.ts` 1/1 again.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none (a fix to P227's reading of a source). **Tooscut.** Not read: a fix to our own copy rule. **Batch.** B7; B7-Q2. **Not pushed** (push 5 waits for the founder, Entry 119). Next: P239.

## Entry 121 - 2026-11-20 - P239: readings and the real product, CP 4 (batch B7, overnight; CP 4 answer pending)

**Readings** (`docs/v6.3/experiments.md`, all `d1`, 2026-11-20; F-9 yes, so 4K too):
- **TE-22** (the preview across a join): reference recording 720p, a cut join (the rules' `gap:42` at 19.4 s) and a stitch join (a short of three parts, joins at 8 and 16 s); `speech_20s_long_pause_4k.mp4`, a cut join (5.3, 7.9 s) and a stitch join (4, 8 s). **No stall at any join** (0 late frames in each 3 s play across a join; worst drift 10.4-29.3 ms); whole plays 0-8 late of 328-2,133 frames. **Pass** at 720p; 4K recorded, not gating.
- **TE-17** (part copies): 720p about 29 MB per minute of part file, 41-122 ms a file; 4K about 68 MB per minute, about 145 ms a file. `makeShort` whole: 926 ms (720p, 23 s of parts), 863 ms (4K, 12 s).
- **TE-32** (the reference clip in the real product): the model (prompt v3) proposed lead, trail and 5 pauses, all 7 kept and placed, 6.6 s (8.9%); the rules on the same clip, 4 cuts, 5.1 s (6.9%); every plan parsed, share under 40%.

**The real product** (the flags build behind a scratch same-origin proxy to the local API with `.env`'s keys; `PLAN_ENABLED` and `TRANSCRIBE_ENABLED` on for the process, the entitlement key the e2e test seed, a made-up webhook secret of the right form; local database only, signed in as a local test address by a magic link written into it (B7-Q3); never `.env.deploy`, the production database or site). **Every real call:** DeepSeek 2 (`deepseek-flash`, prompt v3 with `cuts: true`, the reference clip's transcript only; 8,061 input / 816 and 747 output tokens; 4.8 s in the browser; 12 and 11 items, none skipped, no retry); **$0.0067** for the two at `.env`'s prices, cached input counted in full (cap $0.10). Groq 3 (`whisper-large-v3-turbo`, the reference clip only, 155 words). No other paid service. Pre-answers 3 and 4.

**CP 4** (`~/v6.3-review/cp4/`, built as `cp2b-r2/`; pre-answer 5): a plain README first; the cut export (1:08, 7 cuts) and the export with the 0:19 pause restored (1:09); per join a 2 s WAV, the frames before and after, the loudness either side; the captures "Planning the edit", the editor, the Cuts tab, the tab after "Keep this" (the restore took 105 ms); the clip's own white frames listed (recording 4.992 and 64.848 s, export 4.13 and 60.90 s). **Measured: no defect** (pre-answer 6): every join silent in the source and the export (−88 dB or quieter), the largest sample step at a join 0.0001 (the clip's p99 0.108), the sound 0 ms from the recording at the map's times in all six stretches, no white or black frame but the clip's own. The digital silence (−180 dB) beside some joins is the recording's own (6.7% of its 10 ms windows; within 100 ms of each cut in the source). The verifier: 10 of 11 checks pass on both exports; check 8 read the sound 33 ms off at the end against an ffmpeg-made reference, and the direct measurement shows 0 ms, so that is the reference (a variable-rate video re-timed to 30 fps in six pieces), not the export.

**Found and fixed first:** a short of the reference recording failed (`PartFiles`), fixed as P227a (Entry 120); TE-22 at 720p and TE-17 were read after it.

**CP 4 answer pending.** The README asks: (1) are the five joins smooth (yes / which second); (2) the `Words` cuts (Entry 119): A, a word cut's join may move into the silence next to the word (recommended, `P239a`), B, leave it for V6.4, C, hide the filler switch; (3) `high-res` and `enhance-panel` on the flags build (Entry 119): A, their flags-on clip through `startWithoutCuts()` (recommended); (4) the go.

**Tests.** None new (readings and a scratch driver, deleted). **Counts** unchanged since Entry 120: `offcut-mp4` 132; Rust otherwise as Entry 116; Vitest 882; `pnpm e2e` 59.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none.

**Tooscut.** `tests/video-frame-loader.test.ts` "performance" cases: a random-seek and a sequential-read case, each printing the average and the worst. **Adopted** as TE-22's table shape: per case a count (late frames) and a worst (drift), with a comparison play away from any join. Ours reads the player's own statistics in the browser, not a loader in isolation.

**Batch.** B7; pre-answers 3, 4, 5, 6, 7; B7-Q2 (P227a), B7-Q3 (the local account). **Decided overnight (reversible):** P227a; the "Planning the edit" capture repeated (its first locator matched two elements), the second DeepSeek and third Groq call. **Open.** CP 4 (four questions); 1, 24, 25, 27, 35, 39; known issues 5, 11. **Not pushed.** Next: the founder's CP 4 answer, then `P239a` if any, then P240 (push 5).

## Entry 122 - 2026-11-20 - P239a: the CP 4 answer: word cuts placed in the pause beside them; two flags-build cases without cuts (batch B8)

**The founder's CP 4 answer (2026-11-20):** "a green from me for now": the joins are smooth (CP4-Q1), go (CP4-Q4); word cuts **A** (CP4-Q2), the two flags-build cases **A** (CP4-Q3). Don't merge: quality-tuning drills follow the coding. The white flashes the founder still saw are the recording's own frames (4.992 and 64.848 s), left as they are (B8-Q3).

**What.**
- **`offcut-plan/src/timemap.rs`** (D-511 refined again): a `Words` cut's edge may still move `CUT_SNAP` (40 ms) into the words it removes, and now also into the pause beside them **up to that pause's middle** (the start edge into the pause before the first removed word, the end edge into the pause after the last). Of the grid points there that are allowed (D-511: none in or within `CUT_XFADE / 2` of a kept word) and quiet over the whole fade (P236a), the one **nearest the word's edge** wins, keeping the most of the pause (B8-Q1); ties to the earlier. New `grid_between`, `Snapper::snap_word`; `build` calls it for `Words` cuts only. `Lead`, `Trail` and `Gap` cuts are unchanged (the quietest point within 40 ms).
- **`high-res.spec.ts`** (the 4K export case) and **`enhance-panel.spec.ts`**: the flags-on clip through `startWithoutCuts()`, as `flags-identity` case 2 (CP4-Q3, DC-22). Before → after:
  - `await openClipSignedIn(page, clip, { picked: true, plan: "creator" });` → `await openClipSignedIn(page, clip, { picked: true, plan: "creator", before: (p) => p.evaluate(() => …__offcutDev.startWithoutCuts()) });`
  - `await openClipSignedIn(page, CLIP);` → `await openClipSignedIn(page, CLIP, { before: (p) => p.evaluate(() => …__offcutDev.startWithoutCuts()) });`
  
  Each gains a comment line. No assertion changed. TS §41.2's DC-22 row names them.

**Correction to Entry 119.** "1 single word of 127 can be cut" counted words that no rule can cut quietly: on `speech_60s_portrait.mp4` (the page's silence profile, quiet level −42 dB) only **7 of 125** inner words have 60 ms of quiet on both sides. The old rule placed **1** of those 7; the new one places **all 7**. Words spoken straight into their neighbours, with no silence, still stay unplaced, rather than fade inside a kept word.

**Tests.** `timemap_build.rs` +2 (new; no existing test changed, so B8-Q2 was not needed): a filler with a pause on each side whose 40 ms windows hold no quiet grid point is now placed at 1,733 and 1,966 ms, nearest the word (it **fails on the old rule**, checked by restoring it); a filler with no quiet room beside it is still unplaced. `offcut-plan` **132 / 0** (130 + 2); `offcut-wasm-render` 29 / 0; clippy and fmt clean. `media-flags`: `high-res.spec.ts` (4 cases, with the 4K export, red since P235), `enhance-panel.spec.ts` (red since P235), `cuts_applied.spec.ts` 2/2 and `cuts-list.spec.ts` 2/2: **11 passed** (with the setup).

**REOPENED CONTRACT:** none. **DECLARED CHANGE** (the founder's CP 4 answer): a `Words` cut's joins may lie in the pause beside its words, up to the pause's middle; DC-22 covers the two flags-build cases.

**Tooscut.** Not read: the founder's answer settles it (TS §53.4).

**Batch.** B8; answers used: CP4-Q1..Q4, B8-Q1, B8-Q3. **Open.** 1, 24, 25, 27, 35, 39; known issues 5, 11. **Not pushed** (push 5 is P240). Next: P240 steps 1-3.

## Entry 123 - 2026-11-20 - P240: copy-back and close (batch B8; steps 1-3)

**Steps 1-3 of P240, as the founder asked (2026-11-20): copy-back, the full runs, push 5. Not merged: quality-tuning drills follow the coding. The merge, the live checks, the tag and the closing entry wait for the founder.**

**Copy-back** (plan §21.2):
- **TS:**
  - §40.1: `build` as built: `BuildInput` → `BuiltMap`, the grep-limited `from_segments`, D-511 with P236a's quiet fade and P239a's word cuts, the heard transcript, D-516.
  - §40.4: V-7 as built, with `validate_clip`, the four new drop reasons, `from_rules_cuts` with `RULES_GAP_KEEP_MS = 600`, and the F-11 backfill.
  - §40.6: `CUT_XFADE = 60 ms` (was 20); `assemble_cuts`, D-510, the voice on the cut map and held for a restore.
  - §40.10: `JUMP_ZOOM = 1.04` (was 1.08).
  - §10.6: `CutKey`, D-541's two `EditState` fields, D-542's `ChangeSummary` fields. §10.8: the V6.3 owners.
  - §44.2: D-536 and D-537's `AssemblyPos`; §44.5: D-546; §44.7: D-547; §44.8: D-512, D-549's built signature, P227a's `covers`, `plan_part_files`, TE-17.
  - §44's note of 2026-11-18 replaced, so §44 binds.
  - §41.2: DC-20 added; DC-21's pause keep is now 600 ms (was 400); DC-22 as answered (P238, P239a).
  - §53.4: 15 rows, one per adopted Tooscut idea (Entries 87-121).
  - §5: the `timemap.rs` row.
- **PS §9.2.1** (founder B8-Q5: yes):
  - "shortened to 0.6 s" (was 0.4 s);
  - "placed only where the sound is quiet across the whole cross-fade… at the quiet point nearest the word" (was "snapped to the quietest 10 ms around the boundary");
  - each with its "was" in the line.
- **BP:** the V6.3 row "as built".
- **The plan:** D-531's wording, corrected (Entry 119's correction): the white frame is at 4.033 s in the portrait and markers fixtures, and at 4.992 s (and 64.848 s) in the recording itself. §5's row 240 ticked (steps 1-3), and §20's first four items.

**Full runs (D1, 2026-11-20).**

| Run | Result |
|---|---|
| `cargo test --workspace` | **1,332 / 0 / 5** (1,328 + 2 `remux.rs` + 2 `timemap_build.rs`) |
| Vitest | **882** (53 files) |
| `pnpm e2e` | **59** |
| `pnpm e2e:media` (flags off, once) | **115 passed, 1 skipped**, 43.5 min; last run's `review-edit` flake did not recur |
| `pnpm e2e:media:flags` (once) | **54 passed, 1 skipped**, 19.4 min, with `high-res` and `enhance-panel` green (P239a) |

**Push 5** to `v6.3-build`: P227a, P239, P239a and this commit; CI below.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** the product spec's §9.2.1, two sentences, as built (the founder's CP 2b and CP 4 answers).

**Tooscut.** Nothing new read (P240). §53.4 now holds every V6.3 idea adopted.

**Batch.** B8; answers used: CP4-Q1..Q4, B8-Q1..Q5. **Open.**
- **The founder:** the merge (after the quality-tuning drills); then the live checks (`main`'s deploy, healthz's version, `cuts:!1` in the live bundle, the deploy smoke); then the tag `v6.3` and the closing entry.
- **Items:** 1, 24, 25, 27, 35, 39; known issues 5, 11.
- **Found, not fixed:** the editor's phone layout squeezes the video (Entry 117); the export's two-frame hold (Entry 115); the markers clip's own seek over 300 ms once (Entry 119).

## Entry 124 - 2026-11-20 - P240a: the adapter's log test alone in its binary (batch B8)

**Why.** Push 5's CI (run 44677582515) was red twice on one test, `server/tests/deepseek_adapter.rs`' `no_text_of_the_request_or_the_answer_is_logged` (V6.2, P-14, D-464); it was red once at push 2 too (B5-Q9), and green 20 of 20 on D1. P238-P240 touch no server code.

**Cause.** The test captures logs with a thread-local subscriber (`set_default`) while the file's other tests run on other threads through the same adapter. On a slow two-core runner, their use of the same log points can leave the adapter's lines unrecorded for this thread. Both CI failures show only `hyper`'s trace lines, none of the adapter's "plan request failed". The test's assertion is right; the run beside it is the trouble.

**Fix (the founder's B8-Q6: an existing-test change, approved).**
- **`server/tests/deepseek_log.rs`** (new; TS §5 row) holds the test moved **word for word** (checked by a diff against the last commit), with a copy of the file's mock helpers. It is the only test in its binary, so nothing runs beside it.
- **`deepseek_adapter.rs`** loses that section and its two log imports; its other six tests are unchanged.
- No assertion changed.

**Tests.** `deepseek_log` 1/1, `deepseek_adapter` 6/6; clippy and fmt clean. Workspace count unchanged (1,332: the test moved).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none. **Tooscut.** Not read. **Batch.** B8; B8-Q6. Next: push 5 again, CI waited on.

## Entry 125 - 2026-11-21 - Quality drills QT1: the limiter's ceiling for a true peak under -1 dBTP

**Why.** The founder's quality drills (after V6.3's coding, before the merge; the founder's autonomy grant of 2026-11-21: small, obvious fixes without asking). Five new drill recordings and three earlier test clips went through the real product on the local flags build (local API, Groq, DeepSeek), and every export was measured with the local review toolkit (outside the repository). Every export's **true peak** sat at or just over the platforms' usual -1 dBTP: -1.0, -1.0, -0.9, -0.9, -0.9, -0.7 dBTP (the AAC encoder adds a little over the limiter's sample peak). Loudness was on target in all (-14.0 to -14.3 LUFS).

**Change.** `LIMIT_CEILING_DBFS` -1.0 → **-1.5 dBFS** (`crates/offcut-dsp/src/config.rs`; TS §18.3, a constant marked "assumption, tuned"). The chain is unchanged: the same limiter, the same loudness pass and retry.
- The config's own spec test (`default_is_the_spec`) reads -1.5: a literal of an assumption constant, changed with it.
- TS §18.3's row says why.

**Tests.** `offcut-dsp` all green (41 unit + 63 integration: loudness target, the ceiling held, the level-only path, length preserved); `offcut-wasm-core` 11/11; clippy and fmt clean. No frozen file touched.

**Not changed here (proposals for the founder, in the drills report, `offcut-lab/drills/REPORT.md`, outside the repository):** text over the face (hook title, number and list overlays, captions), filler removal (Groq drops "um"/"uh"; the filler prompt; long silences left around a removed word), tighter pauses (experiment EXP-2), the hook at the top (experiment EXP-3).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** the export's peak level is 0.5 dB lower at its loudest; loudness unchanged. **Tooscut.** Not read. **Batch.** Quality drills (QT1), decided autonomously (reversible).

## Entry 126 - 2026-11-21 - Quality drills QT2: the hook title at the top of the frame

**Why (the founder's answer QD-1: "Yes, move it up").** In the quality drills (Entry 125), the hook lockup, centred vertically in the safe area, covered the speaker's eyes for its whole 2 s in **6 of 8** clips. Experiment EXP-3 placed it at the top of the safe area. In the real product, the eyes were covered for 0 s in **5 of 5** clips: baseline, pauses, face, speech_scriptA and v3testclip, measured by the local review toolkit (MediaPipe eye keypoints against OCR text boxes). All 4 blind reviewers (2 packs, opposite orders) picked the experiment's hook. In the 12 reference shorts, 5 of the 6 that show a title put it at the top, and none puts text across the eyes. The hooks masterclass says the same: "slap that context right at the top of the screen" (principles P7–P9).

**Change.**
- `offcut-scene/src/events/hook_title.rs`: the lockup's top is `room().y` (the top of the safe area, 250 lp), not centred in the room. Each line is still centred across the width. Its size, timing, entry, shadow and captions-hidden rule are unchanged.
- TS §47.3 and the TS §3 tree line say where it sits and why.

**Existing tests changed (QD-9, approved): all lock the hook's position, and nothing else.**
- The unit test `the_hook_is_centred_in_the_room…` → `the_hook_is_at_the_top_of_the_room_in_its_colours…`. The colour and timing asserts are unchanged; the vertical assert now checks the lockup's top on the room's top.
- 9 display-list snapshots (`hook_{clean,bold,glow,tech}_{enter,rest}`, `all_kinds_glow_hook`). The diff is numbers only (checked: 0 non-numeric lines), and only the y translation (e.g. 841.85 → 364.72); x is unchanged.
- 2 golden frames, `fixtures/golden/hook_short.png` and `hook_long.png`, written with `OFFCUT_GOLDEN_UPDATE=1` and reviewed by eye: the lockup sits at the top, inside the safe area.

**Tests.** `offcut-scene` all green (117 unit and every integration binary); `offcut-render --test golden_frames` 33/33; clippy and fmt clean.

**Gate (the founder's gate answer, 2026-11-21: "add a named exception, ship in V6.3").** `scripts/v63-gate.sh` rule 6 (no golden or snapshot of the base changes) now names exactly these 11 files as allowed to be **modified**, never deleted. Every other base golden stays protected: checked by changing `display_list_snapshots__all_kinds_glow_colour.snap`, which the gate failed.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** the hook title appears at the top of the frame, not the middle (every model plan with a hook; the AI plan is on in production, so this reaches live shorts after the merge). **Tooscut.** Not read. **Batch.** Quality drills; QD-1, QD-9.

## Entry 127 - 2026-11-21 - Quality drills QT3: the short-form rhythm (tight pauses, a 100 ms lead)

**Why (the founder's answer QD-2: "Tight, 150-250 ms").** At the drills, DeepSeek kept 400–600 ms at every pause it shortened, and the clip started 250–590 ms before the first word. The 12 reference shorts (8 creators) keep long pauses at 135–299 ms (90th percentile) and start 40–110 ms before the first word. The reel course cuts every silence; John Hague, Jenny Hoyos and Jack Cole warn against cutting every beat (principles P1, P2, P26, conflict C1).

**Experiment EXP-2** in the real product, 5 clips, same prompt line and minimum as here:
- Joins per clip went from 3–8 to 7–20. Every join landed in silence; checked against the time map, 0 in sound.
- The median heard pause went from 340–600 ms to 210–310 ms, and the 90th-percentile pause from 525 to 389 ms.
- The lead went from 0.38 s to 0.12 s, and clips came out 4–8% shorter.
- All 4 blind reviewers preferred the experiment on cuts and rhythm, and as the one to post.

**Change.**
- **The prompt (v3, cuts only):** one line, "Keep the rhythm of a short: a gap usually keeps 150 to 250 ms and the lead about 100 ms; keep 400 ms or more only for a beat that lands a point."
- **`PlanConfig.lead_keep_min` 250 → 100 ms:** V-7's floor for a `Lead` keep, and the schema's minimum.
- **The rules path is unchanged:** `from_rules_cuts` keeps D-518's 250 ms lead and 400 ms trail through its own constants and a shadowing config (additive; no line of `from_rules.rs` removed).
- `MIN_KEEP_GAP` (150 ms) and `min_join_gap` (1.5 s, D-517: the preview decoder's handover at each join, TE-22) are unchanged.
- The plan doc's constants line is updated, and the gate ALLOWs the one changed `config.rs` line (QD-2).

**Existing tests changed (QD-9, approved).**
- `validate_cuts.rs` `step_2_…`: the "under the minimum" literal `lead(249)` → `lead(99)`.
- The v3 snapshots `system_prompt@v3` (the minimum text and the new line) and `output_schema@v3` (`minimum` 250 → 100). Both are V6.3's own, not base files.
- The v2 prompt is untouched.

**Tests.** `offcut-plan` 132/0 (all binaries). The workspace and e2e runs are cited in the batch's closing entry.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** with cuts on and the AI plan, pauses are shortened to about 150–250 ms and the start to about 100 ms; shorts come out a few percent shorter. The rules path is unchanged. **Tooscut.** Not read. **Batch.** Quality drills; QD-2, QD-9.

## Entry 128 - 2026-11-21 - Quality drills QT4: end on the last line (a 200 ms trail floor)

**Why (the founder's answer QD-3: "Yes, end ~0.25 s after").** The drill exports ended 0.65–0.73 s after the last word (median of 5 clips): the trail minimum was 400 ms, and DeepSeek asked for 400–600. The 12 reference shorts end 0.18–0.55 s after it (median 0.26 s). Jenny Hoyos's retention graph: trimming one dead second at the end took a short from 83% to 88% (principle P23).

**Change.**
- **`PlanConfig.trail_keep_min` 400 → 200 ms:** V-7's floor for a `Trail` keep, and the schema's minimum.
- **The prompt's rhythm line** (Entry 127) now asks for "the trail about 250 ms, so the clip ends on its last line".
- **The rules path keeps 400 ms** (its own constant since Entry 127; D-518's conservative cuts). Lowering it too is a reversible follow-up for the founder.
- The plan doc's constants line is updated, and the gate ALLOWs the changed `config.rs` line (QD-3).

**Existing tests changed (QD-9, approved).**
- `validate_cuts.rs` `step_2_…`: `trail(399)` → `trail(199)`.
- The v3 snapshots: the trail's minimum text and the rhythm line in `system_prompt@v3`, and `minimum` 400 → 200 in `output_schema@v3`.

**Tests.** `offcut-plan` 132/0. The real-product verification (3 clips, QD-12) and the workspace and e2e runs are cited in the batch's closing entry.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** with cuts on and the AI plan, a short ends about a quarter second after its last word. **Tooscut.** Not read. **Batch.** Quality drills; QD-3, QD-9.

## Entry 129 - 2026-11-21 - Quality drills QT5: "text off the face" added to V6.5's plan (docs only)

**Why (the founder's answer QD-7: "Yes, add to V6.5").** Offcut's caption block and event zone are fixed bands. The caption block sits at 0.61–0.75 of the frame's height and the event zone at 0.42–0.59, so in a close framing they land on the face. At the drills (webcam, face 0.52–0.61 of the frame's height):
- Captions covered the mouth 14–27 times per clip.
- Number and list overlays crossed the eyes ("$12,000", "40 minutes", "How it broke down", "120,000 views").

The scene can't avoid the face without knowing where it is. V6.5 brings the face tracks (TS §46).

**Change.** `docs/buildplan.md` §8A.5 V6.5:
- a paragraph "Text off the face": the face tracks also place the caption block and the event zone clear of the eyes and mouth, and the hook stays above the eyes;
- an exit line: no caption or overlay over the eyes or the mouth on the V6.3 drill clips (`text_covers_eyes` and `text_covers_mouth` both 0).

No code. TS §46 is written when V6.5 is planned.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none in V6.3. **Batch.** Quality drills; QD-7.

## Entry 130 - 2026-11-22 - Quality drills: verification and close (QT1–QT5)

**What shipped** (`v6.3-build`):
- QT1 `714919d`: the limiter ceiling at −1.5 dBFS.
- QT2 `d23a2b4`: the hook at the top of the frame.
- QT3 `8cd65e0`: tight pauses and a 100 ms lead.
- QT4 `426b2b6`: a 200 ms trail floor.
- QT5 `6a2448f`: text off the face, added to V6.5's plan.

The founder's answers are QD-1–QD-12, plus the gate answer of Entry 126.

**Verified in the real product** (the local flags build at `426b2b6`, local API, real Groq and DeepSeek; QD-12: baseline, pauses, speech_scriptA; joins checked against each export's time map):

| | baseline | pauses | scriptA |
|---|---|---|---|
| Joins (in sound) | 12 (0) | 10 (0) | 18 (0) |
| Median heard pause at a join | 230 ms | 260 ms | 250 ms |
| Silence before the first word | 0.14 s | 0.10 s | 0.17 s |
| Silence after the last sound | 0.29 s | 0.27 s | 0.25 s (end cut in silence, −97 dB) |
| Hook over the eyes | 0 s | 0 s | 0 s |
| True peak | −1.5 dBTP | −1.2 dBTP (QT1 run) | — |

Before, the 5-drill medians were 0.38 s lead, 0.73 s trail and the hook over the eyes for 2.0 s. The references: lead 0.04–0.11 s, trail 0.18–0.55 s.

**Not shipped (experiments; patches in `offcut-lab/experiments/`, outside the repository):**
- **EXP-1, fillers (QD-5: hold for V6.4).** DeepSeek picked the right fillers, but only 2 of 7 could be placed, and each left 1.1–1.3 s of silence.
- **EXP-4, fewer zooms: not run.** Measured the references' way (no source, 15% threshold), Offcut's zoom changes are 0.6–1.4 per 10 s, inside the references' 0.5–2.9. The "2–4× too many" was a threshold mismatch in the lab.
- **EXP-5, keep beats whole.** The model found the right beats, but a whole beat kept 1.3 s of silence.
- **EXP-5b, shorten a beat to 500–700 ms.** Good beats at about 0.6 s, but in one clip the model then cut only 4 pauses, not 20. Needs more runs before a decision. A/B clips: `offcut-lab/drills/ab/`.

**Tests at the close.**
- **Workspace:** 1,332 passed / 0 failed / 5 ignored with `.env` loaded for the server's database tests. One golden case failed once with "wgpu error: Out of Memory" while renders ran alongside; `golden_frames` then passed 33/33 on its own.
- **`pnpm e2e`:** 59: 53 passed in the full run. The 6 `landing.spec.ts` cases failed there with "browser has been closed" under load, then passed 32/32 alone. No `web/` file changed since `19380a4`.
- **Gate:** ok.

**Lab (outside the repository; the founder's QD-10).** Webcam false alarms are fixed, recorded in `offcut-lab/CHANGELOG.md`:
- audio on the video's clock;
- near-zero "cuts" dropped;
- a "clipped" sound the render still plays isn't a clip.

The self-test's planted tail clip is caught again after a correction.

**Open.**
- The rules path keeps 250/400 ms lead and trail (lowering them is the founder's call).
- `min_join_gap` (1.5 s) still leaves some pauses long when two cuts fall close together. The 90th-percentile pause is 360–389 ms against the references' 135–299.
- The filler switch's copy is unchanged (QD-6).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** the ones of Entries 125–128. **Batch.** Quality drills; push once (QD-11).

## Entry 131 - 2026-11-22 - QT7: the rebase property test keeps to the 8-part limit (test only)

**Why.** The push of `7b7f001` (CI run 44938087881) was red on one test: `offcut-text/tests/rebase.rs` `every_invariant_holds_for_any_parts` (P225, Entry 97), with "called `unwrap()` on an `Err` value: TooManyParts".
- **The cause is the test:** its random bounds (2–11 points) can make up to 10 parts, but `Assembly::from_parts` allows `MAX_PARTS_PER_SHORT` = 8 (TS §44.2). So an unlucky draw fails before the property is even checked.
- **It's pre-existing:** CI's seed (`cc 3d96fed1…`) reproduces it at `19380a4`, before the quality drills. Earlier CI runs simply never drew such a case.

**Change (the founder's OK, 2026-11-22: "Fix the test, re-push"; an existing-test change).** One line: `prop_assume!(parts.len() <= MAX_PARTS_PER_SHORT as usize)`, so cases a short can't have are skipped. The property and its asserts are unchanged. No product code changes.

**Tests.** `offcut-text` all green, with CI's failing seed replayed locally first (since skipped). The seed file wasn't kept: it isn't in TS §5's tree, and its case is now skipped by construction.

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none. **Batch.** Quality drills.

## Entry 132 - 2026-11-24 - The url crate to 2.5.9 for RUSTSEC-2026-0592 (lockfile only)

**Why.** The founder merged V6.3 (PR #20, `ae34a67`, 2026-11-23). The `main` run 45287150360 was red in one step, `cargo deny`: advisory RUSTSEC-2026-0592 (stack overflow in `Url::origin()` on nested `blob:` URLs) against `url` 2.5.8, published after the last green run (44940311077, 2026-11-21). So `e2e-media`, `deploy-web` and `deploy-api` were skipped: nothing was deployed, production stayed on V6.2.
- `url` reaches only the server (`offcut-api`, via `reqwest`, `sqlx-core` and `lettre`). Offcut never calls `Url::origin()` on user input, but `deny.toml` treats every advisory as an error, and ignoring it was not chosen.

**Change (the founder's OK, 2026-11-24: "Bump url").** `cargo update -p url --precise 2.5.9`: `Cargo.lock` only, `url` 2.5.8 -> 2.5.9 and `form_urlencoded` 1.2.2 -> 1.2.3 (its own dependency). No `Cargo.toml`, no new crate, no code change. `deny.toml` unchanged.

**Tests.** `cargo test -p offcut-api` 339 / 0 / 0; `cargo deny check`: advisories, bans, licenses, sources ok.

**Next.** The founder merges again; then the `main` run, the live checks (healthz version, `cuts:!1` in the live bundle, deploy smoke), the `v6.3` tag (founder's word given, 2026-11-24: tag after the checks pass) and the closing entry (133).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none. **Batch.** B8 finish.

## Entry 133 - 2026-11-24 - V6.3 closed: merged, deployed, checked, tagged (B8 finish)

**Merge.** The founder merged pull request 20 as `ae34a67` (2026-11-23). Its `main` run, 45287150360, was red only in `cargo deny` (RUSTSEC-2026-0592, Entry 132), so nothing deployed. The fix went out as pull request 21, CI 45289341767 green (`ci`, `e2e-media`), and the agent merged it as `29cc97d` at the founder's word (2026-11-24: "do all the required steps from here merge").

**The `main` run, 45298167036.** Green on the first attempt in every job: `ci`, `e2e-media`, `deploy-api`, `deploy-web` (headers, smoke). No lavapipe crash (known issue 11).

**Live checks (2026-11-24).**
- `/api/v1/healthz` through the site reads version `29cc97d` (`cloud_transcribe` true);
- the live bundle's production flags read `long_video:!0, high_res:!0, ai_plan:!0, motion:!0, cuts:!1`: cuts ship off (DC-22, F-10), the four V6.2 flags stay on as the founder set them on 2026-11-14;
- `check-headers`: ok, 7 headers value for value;
- the deploy smoke: 1 passed.

**Tag.** Annotated `v6.3` ("V6.3: Cuts and the Assembly") on `29cc97d`, pushed by the agent (founder's word, 2026-11-24: tag after the checks pass).

**Plan.** §20's last line ticked; every §20 line is now ticked.

**Still open (unchanged by V6.3).** Open item 35 (privacy page / DeepSeek) and items 24/27 (Groq limits), as the founder left them; known issue 11 watched (D-522); the rules path's 250/400 ms lead and trail (Entry 130) is the founder's call; text off the face is in V6.5's plan (QT5). Turning `cuts` on in production is a separate founder decision (Vercel `OFFCUT_FEATURES_ON`).

**REOPENED CONTRACT:** none. **DECLARED CHANGE:** none. **Batch.** B8 finish (overnight; pre-answers: re-run flakes / no tag on a failed check / closing PR left unmerged).

## Entry 134 - 2026-11-26 - V6.4 opened: the documents, the gate, the floor (Setup)

**Base.** `v6.4-build` from `v6.3-build` at `144bee6` (Entry 133); `origin/main` is `29cc97d` (V6.3, tag `v6.3`). Entry 133 rides to `main` with V6.4 (PR #22 closed unmerged).

**The documents.** `docs/v6.4/v6.4implementation.md` (the plan, D-553 to D-603), `coding-promptsv6.4.md` (Setup, P241 to P271, the drills, the close) and `audit-resolution.md`. The audit of 2026-11-26 (`sh2clips/reports/v6.4-docs-audit.md`, outside the repository) found 4 blockers, about 20 major and the rest minor (A-1 to A-44); every finding is resolved in the plan, verdict "ready with decisions".

**The founder's answers (2026-11-26).** AQ-1 keep `REJECT_AUDIO_CODEC`'s words through V6.4; AQ-2 open item 35 only before `director` goes live; AQ-3 Groq's Developer tier, revised the same day to the free tier (the tier cannot be bought), with AQ-7 (20-30-minute test videos), AQ-8 (at least 10 videos, P270 over two days), AQ-9 (an alternative provider researched, report only), AQ-10 (no transcription-tier condition for `director`); AQ-4 `SHORTS_BODY_LIMIT` 256 kB; AQ-5 S-6b; AQ-6 one Download click per short. F-1 batches by V6.3's rules; F-2 A (`opus_audio`); F-3 B (no early merge); F-4 to F-6 A; F-7 yes; F-8 A; F-9 A ($3 of DeepSeek); F-10 to F-12 A; F-13 yes (exactly §2.8's list); F-14 withdrawn; F-15 answered by AQ-2. Written into plan §2.2 (dated) and into the branches they select: D-557 (no early merge), §2.3 (`opus_audio`, F-2 A), §7.3 (F-4 A's line), and the prompts P260 (F-5 A) and P266 (F-12 A).

**Spec edits.** TS §45 gains the note "Where `docs/v6.4/v6.4implementation.md` refines this section, the plan binds until P271 copies it back" (as V6.3 did for §44). **DC-15 revised by AQ-4:** TS §41.2's DC-15 row, §45.2's size line and §45.3's route row read **256 kB**, each with a "Was: 160 kB" note; so do, for consistency, the other places TS states the figure (§1's summary line, the routes table, the `no_media_routes.rs` paragraph, INV-4 and TDR-23), each marked "was 160 kB, AQ-4". BP §8A.4's limit row and size exit line likewise. TS §5 gains `scripts/v64-gate.sh`.

**DECLARED CHANGE: `.gitignore`** gains `corpus/long/` (D-596, A-3: `corpus/` is tracked and the repository is public); `git check-ignore -q corpus/long/probe` succeeds.

**The gate, `scripts/v64-gate.sh`** (D-558), from `v63-gate.sh`: branch `v6.4-build`, base `144bee6`; `zz` files; keys by pattern and by `.env` value; the test key unset; **§2.8's frozen list** (the identity and assembly proofs, the rejection proofs, `route_probe.rs`, `demux_fixtures.rs`, `offcut-mp4/src/validate.rs` with `validate_probe`, the frozen specs, `audio-decode.ts`, `fixtures/labeled`, `fixtures/cloud`); **`offcut-plan/src/validate.rs`' inline tests** compared with the base (the rest of that file is in the additive list, D-560); **DC-24's guard** (`route-long.spec.ts`, `long-resume.spec.ts` unchanged until a P267 commit, or with `V64_PROMPT=267`); no golden or snapshot of the base modified or deleted (V6.3's named exceptions are in the base); the additive check over V6.3's list plus `offcut-types/src/lib.rs`, `offcut-plan/src/timemap.rs`, `offcut-api-types/src/{errors,analytics}.rs` (ALLOW empty: a prompt that must remove a line adds its pattern with its D-number); nothing private tracked; no `CLAUDE.md` tracked; **`corpus/long/` ignored and no path under it tracked or staged**; `check-file-tree.mjs`; no Tooscut name outside `docs/`. Run: `gate: ok`.

**The floor (D1, at `144bee6`).** `cargo test --workspace` with `.env` loaded: **1,332 passed, 0 failed, 5 ignored** (as V6.3's close). Vitest: **882 passed (53 files)**. `pnpm e2e`: **59 cases**: the full parallel run 52 passed, 7 failed (6 of `landing.spec.ts`, 1 of `checkout.spec.ts`: timeouts and "browser has been closed" under load, as Entry 130 recorded); `landing.spec.ts` and `checkout.spec.ts` then ran with one worker: **44 of 44 passed**. Nothing in `web/` changed since `144bee6`. Recorded, not hidden: the non-media suite flakes under full parallel load on D1.

**`sh2clips/CLAUDE.md`** (outside the repository, never staged): the V6.4 batch runner, written 2026-11-26 from the archived V6.3 runner (F-1). It names `v6.4-build`, `v64-gate.sh`, plan §5.1's batches and the founder's answers; `git status` does not show it, and the gate fails if any `CLAUDE.md` is tracked.

**Tooscut** (`render-engine/docs/DESIGN.md`: "Audio Source Modes", "Fallback Path", "Key Design Decisions"). Tooscut decodes any audio the browser can (a demuxing library, falling back to the browser's whole-file audio decode) in bounded windows, and writes exports straight into a file stream the person chose (fragmented MP4, capped queues). V6.4 takes the fallback **as an independent reference only** for TE-33's measurement (D-563: our decode stays our demuxer's and WebCodecs', `audio-decode.ts` frozen), and the chosen-file idea **as a folder each finished export is written to** (D-590), not a stream into it: the export path and D-40's one-export rule stay. Windowed audio is not adopted (Offcut's region and part PCM already bound memory).

**Batch.** B1; pre-answers used: B1-Q1 "Push + draft PR"; B1-Q2 "Run it fully" (the floor above); B1-Q3, B1-Q4 apply to P241. **Open:** none. **Found, not fixed:** the e2e flake under parallel load (above).

## Entry 135 - 2026-11-26 - P241: read before building; the derived fixtures; the study

**Re-checks (step 1), one line each, all hold at `335aaac`.** `detect` (`detect_api.rs`) and the planning calls `rules_plan`, `validate_plan` (`scene_api.rs`), `validate_clip`, `build_time_map`, `rules_plan_cuts` (`cuts_api.rs`) are free `wasm_bindgen` functions with no session state; `rejections.spec.ts:84` asserts the static `copy.body`; `EditState` (`edit.rs:92`) derives serde with no `deny_unknown_fields`; `corpus/long/` is ignored (Setup); the count test reads 13 files (`lib.rs:439-451`, `names.len() == 83`); `styleThumbnails` (`preview-job.ts:240`) throws `NoCanvas` without the page's preview canvas; `startExport` has `passGate(lastConfirmed)` and `confirm_last` (`start-export.ts:121,160`), its own `deliver` (208) and the `exports/` sweep (314); `dismissClip` (`import-clip.ts:69`) and `importCancelled` (108, which calls `clipsRepo.clear()`) are as the audit read; `timemap::build` snaps edges to the 30 fps grid within `CUT_SNAP` (`offcut-plan/src/timemap.rs`); `takeLevel` is called inside `processPrepared` (`pipeline-steps.ts:330`).

**Open readings (step 2), each written as "As read (P241)" in the plan.** Under §6: `PlanSource`, `PartRole`, `SentenceIdx`, `SilenceProfile` serve as written; **`Label` has no public constructor** (founder's choice, below). D-571: `heard_words` and `quiet_db` run on a whole-source profile with **no change to `heard.rs`**. D-603: **both codes join `SourceErrorCode`**, `ERROR_CODES == 29` stays, and `check-copy-codes.mjs` needs no `.persistent` variant (copy in `copy/long.ts`' `longErrors`). D-598: the five event and notice calls of a clip run, by file and line. D-585: `processPrepared`'s five writes and two events. D-597: the only filler list is `offcut_detect::config::FILLERS`, **and `offcut-detect` is only a dev-dependency of `offcut-plan`** (founder's choice, below). D-560: V-4's digit check is `resolve.rs`' `label_digits_ok`, **already `pub(crate)`**, so `validate.rs` needs no change.

**TE-36, first reading (step 3; `experiments.md`).** `detect` over 9,000 synthetic words (1,187 sentences, 45:00) with a neutral `Prosody`, native debug: 88, 88, 98, 133, 87 ms, 210 events: far under 2 s, no per-window fallback. D-594: `long_12min.mp4`'s fake transcript has 144 sentences, 0.98 to 5.38 s, 0 over 25 s. `heard_words` over 270,000 windows and 9,000 words: 1,264 ms native debug when every boundary has a pause. The temporary tests (`zz_te36.rs`, `zz_heard_whole.rs`) were deleted.

**Derived fixtures (step 4).** `gen_fixtures.sh` step 5d makes **seven** fixtures into the new `fixtures/manifest-v64.json` (stamped `v64_manifest_sha256`, probe-checked by step 8); TS §5 gains its row. Read by `ffprobe` and a box dump on D1 (ffmpeg 9.0.2 gyan):

| Fixture | Entry, `dOps` | Edit list | `stts` | roll |
|---|---|---|---|---|
| `speech/speech_60s_opus.mp4` | Opus, 2 ch, pre-skip 312, 48000, family 0 | 312 | 3000 × 960, 304 | −4 |
| `speech/speech_60s_opus_webm_remux.mp4` | the same | **336** | **1 × 1008**, 2999 × 960, 288 | −4 |
| `speech/opus_clicks.mp4` | Opus, 1 ch, 312, family 0 | 312 | 3000 × 960, 312 | −4 |
| `speech/aac_clicks.mp4` | mp4a, 1 ch | 1024 | 2813 × 1024, 512 | −1 |
| `speech/opus_clicks_webm_remux.mp4` | Opus, 1 ch, 312 | **336** | **1 × 1008**, 2999 × 960, 336 | −4 |
| `long_12min_opus.mp4` | Opus, 2 ch, 312, family 0 | 312 | 36000 × 960, 312 | −4 |
| `rej_opus_surround.mp4` | Opus, **6 ch, family 1** | 312 | 50 × 960, 312 | −4 |

**The two `_webm_remux` files reproduce the tester's structure.** The tester's file (read in place, B1-Q4; not copied or committed) shows `Opus`, `dOps` version 0, 2 channels, pre-skip 312, 48,000, family 0; edit list 336; `stts` 1 × 1008 then 3,216 × 960; roll −4; 64.334 s. The sound of the Opus fixtures is timed by its sample count (`aresample`, `asettb=1/48000`, `asetpts=N`): without it the 60 s portrait's AAC timestamps gave irregular deltas (954, 967) and alternating rolls, which the plan's "normal `stts`" excludes. Generation: 4 min 20 s for all fixtures; `offcut-mp4` 132/132 and `program_identity` 4/4 green on the new STAMP (its existing keys are unchanged).

**The study (`docs/v6.4/tooscut-study.md`).** Every file and function of §5's Tooscut column, in prose: the problem, the idea, the edge cases its tests cover, the V6.4 prompt, adopted or not. It states at the top that Tooscut has no transcript or selection logic. `git grep -nE "fn |function |=>" docs/v6.4/tooscut-study.md` is empty. **Tooscut** (this prompt): edges noticed for later prompts: a disposed loader's pending load is not forgotten (P257, P262 must ignore an in-flight read); the region merge takes the hull (P259 merges only overlapping or touching parts); the audio worker frees its engine on success only (P260 releases in a `finally`); linking leaves an old partner's link (P264: an edit names everything it changes).

**Contradictions with the plan (step 6), for the founder, each with a recommendation** (none is a stop; each concerns a later prompt). **C-1** `Label` has no public constructor; `shorts_from_rules` and S-7 must make one (P249, P250). Recommended: P247 adds `Label::new(String)` to `offcut-types/src/plan.rs`, additive and declared. **C-2** The filler list lives in `offcut-detect`, a dev-dependency of `offcut-plan` (P249, P250). Recommended: make it a normal dependency (a workspace crate, no cycle, no new external crate). **C-3** D-560's `pub(crate)` in `validate.rs` is not needed (`label_digits_ok` is in `resolve.rs`, already `pub(crate)`). Recommended: drop the declared change.

**Counts.** No product source changed; Rust, Vitest and e2e as Entry 134 (1,332; 882; 59). Changed: docs (the plan's As-read notes and ticks, the study, `experiments.md`, TS §5), `fixtures/gen_fixtures.sh`, `fixtures/manifest-v64.json`. **Batch.** B1; pre-answers used: B1-Q3 "Stop and ask me" (no stop condition fired: every reading holds, `heard_words` needs no change, `detect` is about 100 ms, the remuxes reproduce the structure); B1-Q4 "Read it in place". **Open:** C-1 to C-3. **Found, not fixed:** none.

## Entry 136 - 2026-11-26 - P242: Opus in the probe and the demuxer

**What changed.** `offcut-mp4` reads Opus in MP4; nothing accepts it yet (`validate_probe` and `route_probe` still refuse every non-AAC track, `REJECT_AUDIO_CODEC` unchanged).
- **`opus.rs` (new):** `OpusConfig { channels, pre_skip, input_rate, gain, family }` and `parse_dops` (version 0; big-endian pre-skip, input rate and signed gain; a family other than 0 has its mapping table read only to refuse it: a table cut short, a zero stream count or more coupled streams than streams is `None`); `OpusConfig::is_supported` (family 0, one or two channels); `OPUS_RATE = 48_000`; `place_without_edit_list` (D-564). Nine inline tests.
- **DECLARED CHANGE `boxes.rs`:** `SampleEntry` gains `opus: Option<OpusConfig>`; `read_stsd` reads `dOps` directly under an `Opus` entry into it, **never into `config`** (D-563), and returns before the `esds` and `wave` search (D-561: MP4 only, no `wave` path). A missing, oversized or malformed `dOps` leaves `opus` empty.
- **DECLARED CHANGE `probe.rs` `audio_info`:** an `Opus` entry with a supported `dOps` is `AudioCodec::Opus`, codec string `"opus"`, 48,000 Hz, channels from `dOps`. **An `Opus` entry with no, malformed or unsupported `dOps` is now `AudioCodec::Other`** (it was `Opus`); both are refused by the same "not AAC" rule (`validate.rs:39`, `route.rs:154`), so no outcome or message changes.
- **DECLARED CHANGE, the demuxer (`demux.rs`):** `audio_decoder_description()` is unchanged and so returns `None` for Opus (its `config` is empty), as D-563 expects; new `audio_opus_config()`. With no audio edit list, an Opus track's `edit_offset` grows by the pre-skip (converted to the media timescale) and its shown length shrinks by it, in both `read_track` and `read_track_up_to` (the clip and long paths). With an edit list the list places the track, as for AAC.

**Proof: `tests/demux_opus.rs` (new, 11 cases)** on `manifest-v64.json`'s fixtures: codec string, rate and channels (stereo and mono); the `dOps` fields of three fixtures; **the first audio sample at −6,500 µs with ffmpeg's edit list (312), then 13,500 and 33,500; at −7,000 µs with yt-dlp's (336), lasting 21,000 µs (1,008 samples), then 14,000 and 34,000; at −6,500 µs with no edit list** on both structures (a copy made in the test by renaming the audio `edts` to `free`: every offset unchanged); AAC without an edit list still starts at 0; no description for three Opus fixtures; `aac_clicks.mp4`'s description still its `AudioSpecificConfig` (`0x11 0x88`: AAC LC, 48 kHz, mono); `rej_opus_surround.mp4` read as 6 channels, family 1, unsupported, and probed `Other` with codec string `"Opus"`.

**Frozen, unchanged and green:** `demux_fixtures.rs`, `probe_rejections.rs`, `route_probe.rs`, `validate.rs` (including its inline Opus case). `pnpm gen:types`: no generated type changed (`SampleEntry` and `OpusConfig` are not exported to TypeScript).

**Tooscut** (`render-engine/src/audio-engine.ts` `registerAudioSource`, read in P241). Its idea, asking the track whether it can decode and taking the rate from the track, is taken as two parts: the probe states Opus's rate as the codec's own 48 kHz (the `dOps` input rate is informational and ignored) and its channels from `dOps`; the "can it decode" question is P244's (`AudioDecoder.isConfigSupported`, D-567). Ours refuses an undecodable track by name instead of skipping it silently.

**Counts.** `offcut-mp4`: 132 → **152** (+11 `demux_opus.rs`, +9 inline in `opus.rs`). Rust workspace 1,332 → 1,352; Vitest 882; `pnpm e2e` 59 (no `web/` change). `cargo clippy -p offcut-mp4 --all-targets` clean; `cargo check --workspace --all-targets` clean. TS §5 gains `opus.rs` and `demux_opus.rs`. **Batch.** B1; no pre-answer applied (P242 has no stop). **Open:** C-1 to C-3 (Entry 135). **Found, not fixed:** none.

## Entry 137 - 2026-11-26 - P243: TE-33, Opus placement measured

**What changed.** Documents only: TE-33 measured, its row in `docs/v6.4/experiments.md` filled, *As measured (P243)* notes under D-563, D-564 and D-566 in the plan, one *Measured (P243)* line under each of the two Tooscut sections read, §5's row 243 ticked. **No product file changed:** the chosen configuration is the one P242 built (`audio_decoder_description()` returns `None` for Opus), so no `OpusHead` and no demuxer change.

**How it was measured.** A temporary keyed `vite build --mode test` of a `zz` page (`zz-te33.html`, `src/zz-te33/`, `zz-vite-te33.config.ts`, `zz-playwright-te33.config.ts`, `tests-e2e/zz-opus-placement.spec.ts`; all deleted before the gate) whose worker called the product's `decodeAudio` (the whole file, through an OPFS sync handle) and `decodeAudioRegion` + `regionOf` (a region from 30 s; a part file) unchanged. Configuration (b) wrapped the demuxer's `audioDescription` inside that worker with an `OpusHead` built from the file's `dOps`; a wrapped `AudioDecoder` logged the first output's timestamp and frame count. Part files: ffmpeg 9.0.2 `-ss 20 -to 40 -map 0 -c copy` of the three clicks fixtures into the scratchpad (empty edit, media time 0; first Opus packet at 13.5 ms / 14.0 ms, AAC at 10.7 ms), deleted after. Chrome **158.0.8127.88** (Playwright `channel: "chrome"`), D1.

**Result** (samples at 48 kHz, Opus click against the AAC twin's, whole / region / part):
- **(a) no description:** ffmpeg structure **0 / 0 / 0**; yt-dlp structure **−24 / +24 / +24**. Chrome trims nothing (first output 960 frames).
- **(b) `OpusHead`:** −312 / −312 / −312 and −336 / −288 / −288. Chrome trims the pre-skip at every `configure` (first output 648 frames), so (b) would shift every region and part (A-13's concern, confirmed).
- **References:** the AAC twin sits exactly on the signal's true position in every decode, and agrees exactly with AAC `decodeAudioData`. **`decodeAudioData` on Opus in MP4 double-trims the pre-skip** (−312 / −336 against the true position): (a) reads +312 against it.
- **Locator.** The click is a flat 48-sample pulse; the prompt's peak of |x| lands on either edge (0..+47 even for AAC against the true position). The 48-sample matched filter, recorded beside it, gives one value per decode; the table above is the matched filter.

**Stop and the founder's answers.** The pass line's `decodeAudioData` half is not met by (a), so per the pre-answer ("Stop and ask (Recommended)") the measurements were put to the founder: **"Choose (a), go on (Recommended)"** (D-563 stands; `decodeAudioData` is no reference for Opus) and **"Leave it (Recommended)"** for yt-dlp's 0.5 ms (D-564 as written). Pre-answer Q2 ("(a) if it passes, else (b)") applied.

**Tooscut** (`audio-engine/src/source.rs` `update_buffer`; `render-engine/docs/DESIGN.md` "Fallback Path"). *Counting samples vs trusting the decoder's timestamps:* not adopted as Tooscut does it (timestamps at discontinuities); Offcut keeps counting integer samples from the container's time of the first decoded sample, and TE-33 shows why: with an `OpusHead` Chrome moved the whole file's first timestamp to 0 but left a region's unchanged while trimming 312 samples in both. *The browser's whole-file decode as a fallback:* adopted only as a measurement reference, as planned, and TE-33 found it wrong for Opus in MP4, a second reason it stays out of the product.

**Counts.** Unchanged: Rust workspace 1,352 (`offcut-mp4` 152); Vitest 882; `pnpm e2e` 59 (no product change; the batch-end run covers it). Media cases run: the temporary TE-33 spec, 1 case (25 decodes). No real call, no spend. **Batch.** B2; pre-answers used: Q1 (stop and ask), Q2 ((a) if it passes). **Open:** C-1 to C-3 (Entry 135, for B3). **Found, not fixed:** Chrome's `decodeAudioData` double-trims Opus pre-skip in MP4 (a browser behaviour, outside the product).

## Entry 138 - 2026-11-26 - P244: Opus accepted behind opus_audio (DC-23)

**What changed.** With `opus_audio` on, an MP4 whose first audio track is Opus routes like AAC on both pages where the browser can decode it; with it off, everything is as before. **`REJECT_AUDIO_CODEC`'s words do not change** (AQ-1).
- **DECLARED CHANGE `route.rs` (additive but one line, D-562):** `DecodeAnswers { video, opus }`, `AudioAccept { opus }` and `route_probe_with(p, detail, answers, entry, flags, accept)`. Rule 8 reads "AAC, or Opus with `accept.opus && answers.opus`"; every other rule and their order are `route_probe`'s, whose body moved under the new entry unchanged. `route_probe(…)` is now a call of it with `opus: false` in both, so every V6.1 caller and test is unchanged. The one removed line (`if audio.codec != AudioCodec::Aac {`) is allowed in the gate under D-562.
- **WASM (additive):** `route_probe_with` in `offcut-wasm-core/src/source_api.rs`, taking the answers and the acceptance as three booleans; `load-core.ts` gains `routeProbeWith`. `pnpm gen:types`: no generated type changed.
- **DECLARED CHANGE, the media worker's routing calls (D-567):** `routeOpened` asks `AudioDecoder.isConfigSupported({ codec: "opus", sampleRate: 48000, numberOfChannels, description? })` for an Opus track (the demuxer's description, none for Opus: TE-33), **only when the build accepts Opus**, so a flag-off build never asks, and calls `routeProbeWith`.
- **As read (P244), under D-562:** a worker may not import `config/` (the architecture lint's `boundaries/dependencies` refused `FEATURES` in `media.worker.ts`), so the page passes `accept: { opus: FEATURES.opus_audio }` to `routeFile` (`import-source.ts`) and `importAndRoute` (`import-clip.ts`). **DECLARED CHANGE `protocol.ts`:** each call's parameter gains an optional `accept?: AudioAccept` (new type; absent is off); its two widened lines are allowed in the gate under D-562. No existing test asserts those calls' arguments.
- **DECLARED CHANGE `features.ts`:** `opus_audio`, default `false` (additive). **DECLARED CHANGE root `package.json`:** `build:e2e:flags` gains `opus_audio` (`…,motion,cuts,opus_audio`).
- **Copy, F-4 A (D-568):** `REJECT_CONTAINER`'s and `REJECT_VIDEO_CODEC`'s actions gain the static sentence "Save or export it as MP4 with H.264 video." (now "Save or export the clip as an MP4, then drop it again. Save or export it as MP4 with H.264 video." and "Export the clip as H.264, then drop it again. Save or export it as MP4 with H.264 video."). `REJECT_AUDIO_CODEC` unchanged.
- **DC-23** added to TS §41.2; TS §5 gains `route_opus.rs` and notes `route_probe_with` on `route.rs` and `source_api.rs`.

**F-13, the one existing test that changes: `web/src/config/features.test.ts`' all-flags literals.** Before: `{ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: false }` (and four multi-line literals ending `cuts: false,` / `cuts: true,`). After: each gains `opus_audio: false` (`…, cuts: false, opus_audio: false }`; `cuts: …,` then `opus_audio: false,`). No assertion removed or weakened. New case: "V6.4: opus_audio is a name a build can turn on, alone or with the others".

**Proof: `tests/route_opus.rs` (new, 6 cases):** with Opus closed (by the build, or by the browser) `route_probe_with` equals `route_probe` on every fixture of `manifest.json` and `manifest-v64.json`, every flag set, both pages, both video answers; for a file that is not Opus both answers open change nothing; Opus accepted only with both (each of the three other combinations is `REJECT_AUDIO_CODEC`), as a long source and as a clip with `high_res` on; rule 1 (`high_res` off, and the long page with its flag off) still refuses it; rules 2-7 still win over an accepted Opus track and rules 9-17 still apply after it (refused at rule 8 when closed); MP3, PCM and `Other` refused whatever the answers; each `manifest-v64.json` fixture routes as its `expect.opus_audio` says (`rej_opus_surround.mp4` refused) and is refused with the flag off; `rej_mp3_audio.mp4` stays refused.

**Two-build suite (SAB item 10), `rejections.spec.ts` unchanged:** `pnpm build:e2e && pnpm build:e2e:flags` (keyed, then the key unset), then `rejections.spec.ts` on each: **`dist/` 17 passed, 1 skipped** (`media-setup` and 16 cases; the skip is the spec's own `test.fixme` for a Chrome that decodes H.264 High 4:4:4, D-78), **`dist-flags/` 14 passed, 1 skipped** (`media-setup` and 13 cases, less the three `FLAGS_TAKE` removes). So the two static F-4 lines and `REJECT_AUDIO_CODEC`'s unchanged words hold on both builds, as D-568 expected.

**Tooscut** (`render-engine/src/video-frame-loader.ts` `MediaBunnyAdapter.fromSource`). Its idea, asking each track whether it can decode before any work, is adopted for Opus as D-567 says, differently: Tooscut throws for a video it cannot decode and silently drops an audio track it cannot decode; Offcut asks once at the route and refuses the file with a stated reason (`REJECT_AUDIO_CODEC`), since a clip without its sound has no captions.

**Counts.** `offcut-mp4` 152 → **158**; Rust workspace 1,352 → **1,358** (`offcut-wasm-core` 11, no new case); Vitest 882 → **883** (53 files; the full run is the batch end's); `pnpm e2e` 59 (the batch-end run). `cargo clippy -p offcut-mp4 -p offcut-wasm-core --all-targets` clean; `tsc --noEmit` and ESLint on the changed files clean. No real call, no spend. **Batch.** B2; pre-answers used: Q3 (the two-build run as named), Q4 (flake handling). **Open:** C-1 to C-3 (Entry 135, for B3). **Correction to Entry 137:** its "keyed" build carried a malformed key (the agent's extraction from `ci.yml` kept the line's `# gitleaks:allow` comment; found here, when the first two-build attempt stopped in `media.setup.ts` on "VITE_ENTITLEMENT_TEST_PUBLIC_KEY is not base64"). The TE-33 page never read the key (no entitlement code in it), so its readings stand. **Found, not fixed:** `REJECT_CONTAINER`'s action now says "Save or export" twice (F-4's line is the founder's wording, kept exactly; a rewording is the founder's call).

## Entry 139 - 2026-11-26 - P245: Opus in regions, pcm16 and part copies

**What changed.** An Opus source works on the long path (sound extraction, cloud windows) and in part copies, sample-exact, proven with Chrome's real decoder.
- **DECLARED CHANGE `remux.rs` (D-566):** `copies_audio` accepts `Opus` with a `dOps` V6.4 decodes (family 0, one or two channels) beside AAC; every other codec is still `RemuxError::Codec`. Opus is copied exactly as AAC is: the `stsd` verbatim (with `dOps`; no byte rewritten, as TE-33's "no description" allows), the samples from `AAC_PREROLL` (100 ms) before the part, and the rebuilt edit list (always written, so a part never falls into D-564's no-edit-list shift).
- **`audio-region.ts` (D-565):** `OPUS_PREROLL_MS = 80` added beside `AAC_PREROLL_MS`; **no decode line changed**: the region decode already configures from the source's own fields (`"opus"`, 48 kHz, the channels, the demuxer's description, none for Opus), which is TE-33's configuration.
- **Dev hooks (development builds only):** `partSound` (a range copied by `remux_range`, then read back through `partAudio`) and `sourcePcm16` (`extractSourcePcm16` from a second, read back from OPFS) in `usecases/dev-faults.ts`, exposed by `ui/dev-hooks.ts`, which mints the ids (`newClipId`, `newSourceId`: the lint allows a brand cast only in its minting file).
- **`web/tests-e2e/opus-audio.spec.ts` begins** (in `FLAG_SUITES`; P246 adds the rest).

**Proof.**
- **`tests/remux_opus.rs` (new, 5 cases):** parts of `speech_60s_opus.mp4` and `speech_60s_opus_webm_remux.mp4` (20-40 s with no handle; an odd range with `PART_COPY_HANDLE`; the source's first and last seconds) start on a sync sample, hold every Opus sample sounding from the pre-roll to the end byte for byte at its source time less the part's start (within a tick), have at least 80 ms before 0 (unless clamped at the source's start), the sample at 0 is the source's at the start, end within a frame, keep the `stsd` (with `dOps`) byte for byte, and probe as the source does (refused with `high_res` off, a clip with Opus open); `rej_opus_surround.mp4` is still `Codec`; `AAC_PREROLL >= 80 ms`. `tests/remux.rs` unchanged, green (10).
- **Vitest, `audio-region.test.ts` (+4 cases, none changed):** `AAC_PREROLL_MS >= OPUS_PREROLL_MS (80)`; the decoder configured `{ codec: "opus", sampleRate: 48000, numberOfChannels: 2 }` with no `description` key, AAC's with its own; an Opus region from 30 s starts on the packet at or before 29.9 s and is sample-exact from the packets' times (first at −6,500 µs); `pcm16` drops the 312 samples before 0 and keeps `round(duration × 16)` samples.
- **`opus-audio.spec.ts` on the two-build suite** (`pnpm build:e2e && pnpm build:e2e:flags` keyed, then `--project=media-flags opus-audio.spec.ts`; Chrome 158.0.8127.88): **5 passed** (`media-setup`'s two, and the spec's three; `--project=media` finds no case, the spec being in `FLAG_SUITES` only).
  - TE-33's part measurement repeated on `remux_range`'s own output: yt-dlp's structure (`opus_clicks_webm_remux.mp4`) **+24 samples (0.5 ms) in the part over 20-40 s and in its region from 30 s**, ffmpeg's (`opus_clicks.mp4`) **0 and 0**, every click (n 20 and 10) against the AAC twin's part, located by the 48-sample matched filter: exactly TE-33's readings, so `remux_range` adds no offset
  - `pcm16` written from 30 s on the source (the long path's region): **+8 samples at 16 kHz** (0.5 ms, the same 24 samples at 48 kHz) for every click after 30 s (n 30) against the AAC twin's.
  - `long_12min_opus.mp4` through `writeWholePcm16`: **11,520,000 samples for 720,000 ms**, exactly `round(duration × 16)`, as the AAC version's; level p95 **−20.3 dBFS for both** (difference 0.0 dB; line 1 dB).

**Tooscut** (`workers/audio-render.worker.ts` `SOURCE_PADDING`, `getNeededSourceRegions`). Decoding a margin before the needed point is adopted as D-565 says, as it already was for AAC (V6.1's `AAC_PREROLL_MS`): Tooscut pads every needed source region by 0.1 s on both sides; Offcut pads only before it (100 ms, which covers Opus's 80 ms), since nothing primes a decoder at a region's end, and the samples before the region are dropped by position, never by the decoder's timestamps (TE-33).

**Counts.** `offcut-mp4` 158 → **163** (+5); Rust workspace 1,358 → **1,363**; Vitest 883 → **887** (53 files; the full run is the batch end's); media-flags cases: **+3** (`opus-audio.spec.ts`). `cargo clippy -p offcut-mp4 --all-targets` clean; `tsc` (app and e2e) and ESLint on the changed files clean. No real call, no spend. **Batch.** B2; pre-answers used: Q2 ((a): no description, so no pre-skip or edit-list change in parts), Q3 (the two-build run as named), Q4. **Open:** C-1 to C-3 (Entry 135, for B3). **Found, not fixed:** none.

## Entry 140 - 2026-11-27 - P246: Opus end to end, CP 1

**What changed.** The tester's kind of file works in the real product, and the founder heard it (CP 1). Push 1.
- **`web/tests-e2e/opus-audio.spec.ts` completed per §14.3** (5 new cases; the P245 three unchanged):
  - **On `dist-flags/`:** the AAC twin `speech_60s_portrait.mp4`, then `speech_60s_opus.mp4` (ffmpeg's structure) and `speech_60s_opus_webm_remux.mp4` (yt-dlp's), each processed through `openClipSignedIn` (Creator), exported, and checked against **the 11 checks** (`expectAllChecks`) at its map's `out_duration`. Check 8's reference is the source's kept spans, joined by `referenceOf`, as in `cuts_applied.spec.ts`: the flags build applies the rules' cuts.
  - **Lip-sync:** each Opus export's sound against the AAC twin's export, at the same recording times. Windows of 3 s centred at 10-50 s are found in each export through its own map, kept whole by both. They are cross-correlated sample by sample (±20 ms, parabolic peak); each must be within 5 ms, and at least 3 windows are compared.
  - **Surround refused:** `rej_opus_surround.mp4` gives `REJECT_AUDIO_CODEC` with the copy's words.
  - **On `dist/` (flag off):** `speech_60s_opus.mp4` gives `REJECT_AUDIO_CODEC`, with **today's words held as literals** (AQ-1). The case opens `http://localhost:4173` (playwright.config's `PREVIEW_URL`) from the `media-flags` project. It is skipped against a deployment.
- No product code changed; no protected proof touched. `rejections.spec.ts` and `export-creator.spec.ts` are unchanged.

**Proof.**
- **Two-build suite** (keyed `pnpm build:e2e && pnpm build:e2e:flags`, then `opus-audio.spec.ts rejections.spec.ts` on each; Chrome 158.0.8127.88):
  - `media` (dist): `rejections.spec.ts` **17 passed, 1 skipped** (its own `test.fixme`, 4:4:4, D-78).
  - `media-flags`: **22 passed, 1 skipped**: `opus-audio.spec.ts` 8/8, `rejections.spec.ts` 12 + the fixme, and `media-setup`'s 2.
  - **Lip-sync readings:** ffmpeg's structure **0.00 ms** at 10, 30, 40 and 50 s; yt-dlp's **−0.50 ms** at each (TE-33's 24 samples); r 1.00. The 20 s window is skipped: a rules cut lies in it. yt-dlp's export plays 59,234 ms in 2 kept spans; check 8 reads 1.8 ms and 1.0 ms.
- `pnpm --filter web exec vitest run` (full): **887 passed** (53 files). `cargo test -p offcut-mp4 -p offcut-wasm-core`: **174 passed** (163 + 11). `tsc -p tests-e2e` and ESLint on the spec clean.

**CP 1 (D-556 format).** The package is `~/v6.4-review/cp1/` (`CP1-facts.md`, the export, `verify.txt`).
- **The run.** The tester's file (`Nomis Solutions Vignette [rXl5yfBDzr4].mp4`, read in place) ran on the local real stack:
  - the flags build behind the 4175 proxy, and the local API with real Groq;
  - the AI plan off: no DeepSeek, and no sentence text left the device;
  - the local Free account, so the export is 720×1280 with the watermark.
- **Facts:**
  - **Verifier 11/11.**
  - **Audio offset against `ffmpeg -i <source> -vn -ac 1 -ar 48000`, cross-correlated over 9 windows at source 10-50 s: median −0.02 ms, worst −0.12 ms.**
  - **Loudness −14.1 LUFS**, LRA 6.9 LU, true peak −1.4 dBTP.
  - The rules cut the silent 7.2 s lead (digital silence until 7.4 s) and an 8.4 s trail, so the export is 48.767 s.
  - Ready 3.5 s after the drop; the export took 14.5 s (D1).
- **The founder's answers:**
  - 0:21, lips in sync: **yes**.
  - 0:28-0:40, voice clean: **yes**.
  - 0:00-0:01, first captions match the speech: **no; note it for QT**. About 10 words are timed inside the first second, the first six most likely Groq's words for the silent intro.
  - 0:48, a lone "." caption on the end card: **yes, small; note it for QT**.
- **No `P246a`.**
- **Real calls:** **2 Groq transcriptions** (free tier, $0; each 200 in under 1 s, `whisper-large-v3-turbo`, 111 words). The first run's driver did not press "Export it" on the Free account's "last free export this month" dialog; the founder allowed the second call. No DeepSeek.

**Push 1** to `v6.4-build` (`0b85979`..this commit). Its CI is read and recorded in Entry 141. No early merge (F-3 B).

**Counts.** Rust workspace **1,363** (unchanged); `offcut-mp4` 163; `offcut-wasm-core` 11; Vitest **887**; media-flags cases **+5** (`opus-audio.spec.ts` 8). **Batch.** B3; pre-answers used: Q4 (one Groq call; Q12, a second), Q5 (push), Q6 (stop if off by more than 5 ms: not needed), Q7 (the two-build suite as named), Q9 (`REJECT_CONTAINER` kept). **Open:** QT notes, the opening captions over a silent intro and a punctuation-only caption. **Found, not fixed:** those two (caption text and timing, not Opus).

## Entry 141 - 2026-11-27 - P247: the Director's types and limits

**What changed.** The types of TS §45.1 exist where D-569 places them, and a `ShortSpec` can be built only by `validate_shorts` (INV-25).
- **`offcut-types/src/shorts.rs` (new, D-569).** It holds:
  - `ShortId`: a `u32`, generated as a plain `number` (no brand).
  - `SentenceRange`: half-open; its `Deserialize` refuses `start >= end` and unknown fields.
  - `ShortStyle`: seven styles, `snake_case`.
  - `PartDraft`, `ShortDraft` and `ShortsPlan`: `deny_unknown_fields`.
  - **`ShortSpec`:** `Serialize` + `TS` only; seven private fields with accessors.
  - `DropShortReason` (11 reasons, `Duplicate` included), `DroppedShort`, and `SHORTS_FORMAT = 1`.
  - **The V6.4 limits:** `MIN_SHORTS_PER_SOURCE` 3, `MAX_SHORTS_PER_SOURCE` 10, `MIN_SHORT_DURATION` 15 s, `MAX_DIRECTOR_PARTS` 4, `MIN_WORDS_PER_SHORT` 25, `SHORT_SHARE_MAX_PERMILLE` 200, `SHORT_WORDS_JACCARD_MAX_PERMILLE` 600, `PART_LEAD` 120 ms, `PART_TAIL` 200 ms, `FREE_LONG_VIDEOS_PER_MONTH` 1, `SHORTS_BODY_LIMIT` 262,144 B, `POSTER_WIDTH` 360 px. They are generated as **`SHORTS_LIMITS`** with `SHORTS_FORMAT`, after `SOURCE_LIMITS` (`shorts_ts` in `lib.rs`' generator). `MAX_SHORT_DURATION` and `MAX_PARTS_PER_SHORT` stay in `limits.rs`.
- **`ShortSpec`'s one constructor (the founder's B3 answer on INV-25).** Rust cannot limit a public function to one other crate. So:
  - `ShortSpec::from_validated` is `#[doc(hidden)]`.
  - A test reads every product source of the workspace (each crate's `src/`, and `server/src`) and fails if any file but `offcut-types/src/shorts.rs` and `offcut-plan/src/shorts.rs` (P249) names it.
  - The struct literal is refused by a trybuild case.
- **DECLARED CHANGE `plan.rs` (C-1, the founder's B3 answer):** `Label::new(String)`, additive. `Label` holds no invariant a constructor could bypass: deserializing accepts any text, and V-4 checks it where it is shown. Used by P250's titles and S-7.
- **`lib.rs`:** `pub mod shorts` / `pub use shorts::*`, plus nine `v.visit` lines in `declared`, after `CutKey` (a non-test edit).
  - **The count test is unchanged and green:** `names.len() == 83`, `limit_names.len() == 24`, `__unit` 26. No count literal moved, as D-569 said.
  - New generator test `typescript_declares_the_director_after_v6_3`: each new type declared once, after V6.3's; `ShortId = number`; the limits' values; 12 `SHORTS_LIMITS` lines; `SHORTS_FORMAT = 1`.
- **`web/src/gen/domain.ts`** is regenerated: +64 lines, all appended after V6.3's; `LIMITS` and `SOURCE_LIMITS` are untouched.
- **C-3 (the founder's B3 answer):** D-560's declared `pub(crate)` in `offcut-plan/src/validate.rs` is dropped as not needed (`label_digits_ok` is already `pub(crate)` in `resolve.rs`); `validate.rs` is untouched.

**Proof.**
- **`tests/shorts_types.rs`** (new, 7 cases):
  - the plan and drafts round-trip, wire form included;
  - unknown fields are refused;
  - empty and reversed ranges are refused on read, also inside a plan;
  - a `ShortSpec` serializes with its assembly and ranges;
  - every `DropShortReason` round-trips;
  - the limits: `MAX_DIRECTOR_PARTS <= MAX_PARTS_PER_SHORT` and 3 more as compile-time `const` assertions (clippy's `assertions_on_constants`), and `MAX_SHORT_DURATION == MAX_CLIP_DURATION`;
  - only `offcut-plan/src/shorts.rs` calls `from_validated`.
- **`offcut-plan/tests/ui/short_spec_private.rs`** (new; `.stderr` beside it): E0451, the seven private fields, and no missing import.
- `cargo test -p offcut-types -p offcut-plan` green. `cargo clippy -p offcut-types -p offcut-plan --all-targets -D warnings` is clean. `pnpm gen:types` then `check-gen-clean.sh` is clean once committed. `tsc` (web) is clean.

**Tooscut** (`render-engine/src/clip-operations.ts` `findOverlappingClips`, `canPlaceClip`; re-read). The overlap is strict (`a.start < b.end && b.start < a.end`), so touching clips do not overlap; placing skips the clip being updated. **Adopted** as the half-open `SentenceRange`: ranges `3..5` and `5..8` share no sentence. S-5 and S-6 use exactly this in P249, with a touching case in their tests. Not adopted: the per-track grouping and the cross-transition exceptions (Offcut's parts have no tracks, and joins never overlap).

**Counts.** `offcut-types` +8 (lib 104, `shorts_types` 7); `offcut-plan` +1 (trybuild `ui`, 1 run, 2 files). The Rust workspace total is at the batch end. Vitest 887 (no web logic changed). No real call. **Batch.** B3; pre-answers used: Q1 (C-1, `Label::new`), Q3 (C-3 dropped), Q10 (a count literal would stop: none moved), Q11 (`from_validated` + the caller test). **Push 1's CI** is read in the next entry. **Open:** none. **Found, not fixed:** TS §5's `offcut-plan/tests` already lists `shorts.rs`, `shorts_prompt_snapshot.rs` and `shorts_rules.rs` (P249-P251's files, rows written ahead).

## Entry 142 - 2026-11-27 - P248: part edges by the sound

**What changed.** A sentence range becomes a source span whose edges lie in the quiet between words, from a whole-source `SilenceProfile` (D-571, §9).
- **`offcut-plan/src/part_edges.rs` (new): `part_span(range, t, profile) -> Option<SourceSpan>`.** The signature is §6's.
  - **Heard edges.** V6.3's `heard_words` (reused, not copied) finds, by the sound, the edges of the part's first and last words and of the neighbours (`prev`, `next`). It reads the transcript **3 s either side** of the part with the whole profile, so a 45-minute transcript is not re-read per part. A pause is assigned within 600 ms, so the slice gives the whole transcript's edges; an inline test holds this for every 1-, 2- and 4-sentence range of a 400-word source with recogniser times off by ±120 ms.
  - **A gap of 60 ms or more:** the quietest 10 ms window of `W`. A start is at most `PART_LEAD` before the first word and `CLEAR` (30 ms, half of `CUT_XFADE`) clear of it; an end is at most `PART_TAIL` after the last word and `CLEAR` clear of it. Ties go to the window farther from the part's word.
  - **The one tight-gap rule (under 60 ms, or touching):** the quietest window around the boundary, so both parts meeting there cut at the same point. With even sound, the boundary itself.
  - **The source's first and last sentences** clamp to 0 and to the profile's length (at most 9 ms over the source; P249's `validate_shorts` holds `cfg.source_duration`).
- ***As read (P248), under D-571:***
  - **(a) Where the recogniser's words overlap or touch, "tight" is also judged on the recogniser's own times, and the quiet is looked for ±130 ms around the recogniser's boundary (A-7's largest error), never past either word's far end.** The case: the reference clip's "result." and "If" overlap by 200 ms in Groq's answer, while the voice dips for 40 ms at 49.385 s. And when an end overruns into the next pause, `heard.rs` (V6.3, unchanged) gives that pause to the wrong boundary. The centred look is Tooscut's centred window, as the study adopted it.
  - **(b) The test's "sounding" line is the product's own join line, `quiet_db`** (30 dB under the speech, at least 6 dB over the room; −47.1 dB on the reference clip), on the edge's 10 ms window and the one inside it. The plan's "floor + 12 dB" (−54 dB) flags the decay of a word that ends cleanly into a breath at every shift pattern, Groq's own times included (0:30.0).
- **D-594: not needed (P241: 0 of 144 sentences over 25 s, 0%).** P253 reads the founder's real videos before this is final (`experiments.md`).
- `heard.rs` and `rebase.rs` are unchanged, and so are their tests. `lib.rs`: `pub mod part_edges`, `pub use part_edges::part_span`.

**Proof.** `tests/part_edges.rs` (new, 7 cases) and the inline case.
- **Real sound:**
  - the reference clip with its real Groq answer (Groq's invented "Thank you." after the 60 s left out, as P241 did);
  - the pause fixture, whose words are the same answer's at its pieces' times (partial words clamped to their pieces);
  - 16 shift patterns: Groq's own times, the four corners of −100..+100 ms (starts) and −90..+130 ms (ends), an alternating one, and 10 seeded draws (a small LCG; no new dependency);
  - every sentence alone, in pairs and whole: no edge sounds above the line, every edge lies between the neighbouring words' middles, and the first and last sentences clamp;
  - **the property:** assemblies of every 2nd and 3rd sentence (at most `MAX_DIRECTOR_PARTS` parts, in order and reversed) give `rebase_transcript` exactly the ranges' words.
  - **512 spans** checked on the reference clip, **160** on the pause fixture. **With Groq's own times, zero faults on both.**
- **Pinned, as measured (the founder's B3 answer, "pin the 2 cases"):**
  - Reference clip **0:30.0**: "back." into a 350 ms breath (−40 dB), then 80 ms of silence before "And". With the recogniser about 100 ms off, an edge lands in the breath or within 15 ms of "And"'s onset, at most **7.05 dB** over the line (bound 7.1 dB, edges within 29.99-30.47 s), in patterns 1-7, 9-12.
  - Reference clip **0:49.4**: with "If" said early (patterns 1 and 7), the cut is in the 40 ms dip, but `rebase_transcript` (V6.3, by the recogniser's middles) files "If" under the previous part. Exactly the word "If" is allowed to be lost, nothing else.
  - **48** pinned faults met on the reference clip. On the pause fixture, **40** are excluded as the fixture's own cuts inside words (0 s, 5.0 s, within 150 ms).
  - **Any other fault fails.**
- **Synthetic rules (5 cases):**
  - a 40 ms gap: both parts cut at its quietest window;
  - touching words: their boundary;
  - a 600 ms pause: start and end at the quietest windows of `W`, and ties to the far side;
  - clamps to 0 and to the end;
  - ranges outside or empty give `None`;
  - late recogniser times: the heard edges are the voice's.
- `cargo test -p offcut-plan -p offcut-text` green; `cargo clippy -p offcut-plan --all-targets -D warnings` clean.

**Tooscut** (`audio-engine/src/transition.rs`, the centred window, re-read; `effects/noise_gate.rs` `process`). **Adopted:** the centred window, as the search around a tight boundary (±130 ms, a symmetric reach either side of where the recogniser puts it). Offcut's join cross-fade stays `CUT_XFADE`, and `CLEAR` is half of it, as the transition's half-length either side of the cut. **Not adopted:** the gate's peak envelope with fast attack and slow release. Offcut already has the 10 ms RMS `SilenceProfile` and `heard.rs`' heard edges, the measure D-571 names.

**Batch end (B3).**
- `cargo test --workspace` (`.env` loaded): **1,379 passed**, 0 failed, 5 ignored (1,363 + 16: P247 +8, P248 +8).
- Vitest **887** (53 files).
- Keyed `pnpm build:e2e`, then `pnpm e2e` **59 passed** (no flake).
- The two-build suite in P246 (Entry 140). The gate: ok.
- **Push 1's CI** (run 45887530734, `fa9e829`): `changes` pass; `ci` **pass** (26m44s, no known issue 11); `e2e-media` **pass** (22m46s); `deploy-api` and `deploy-web` skipped (a pull request); run conclusion **success**.

**Counts.** `offcut-plan` +8 (`part_edges` 7, inline 1). No real call. **Batch.** B3; pre-answers used: the P248 answer (pin the 2 cases); D-594 noted. **Open:**
- the two pinned cases, for CP 2's real videos (N1): a breath-aware edge, and `rebase_transcript` on heard times (V6.3's file: a declared change if taken);
- `part_span`'s end may be up to 9 ms past the source (P249 clamps).

**Found, not fixed:** `heard.rs` gives a pause to the wrong boundary when a recogniser's end overruns into the next word's following pause (V6.3 behaviour, frozen).

## Entry 143 - 2026-11-27 - P249: validate_shorts

**What changed.** The only door to a `ShortSpec` (INV-25, D-575, D-578, D-597; TS §45.5, plan §8.3).
- **`offcut-plan/src/shorts.rs` (new):** `ShortsConfig` (§6's fields; `ShortsConfig::new(source_duration)` gives the product's limits), `ShortsRejected` (S-1: `Format { found }`), `SHORT_TITLE_MAX_CHARS = 60`, and `validate_shorts`, the one caller of `ShortSpec::from_validated`.
  - **D-578's order:** S-1 (whole plan) → per short: S-2 (no part, an empty range → `Empty`; past the transcript → `OutsideTranscript`), S-3 (the type), S-5 on the ranges, D-571's spans, S-5 on the spans, S-4 (`MAX_DIRECTOR_PARTS`, then the spans' total against 15 s and 90 s), S-8 (25 words), `Assembly::from_parts` (`Assembly` on refusal) → S-6 (time shared over 20% of the shorter) → **S-6b** (Jaccard ≥ 0.6 → `Duplicate`) → S-7 → S-9 (`OverLimit`) → S-10.
  - **S-6b's words:** lower case, letters and digits only, `offcut_detect::config::FILLERS` (16) left out.
  - **S-7 never drops:** a title empty, over 60 characters, or with a digit run not spoken in the short's own words (through `resolve.rs`' `label_digits_ok`, already `pub(crate)`) becomes the short's first words in play order, cut at a word.
  - **Spans:** `part_span`, the end held at `cfg.source_duration` (P248's open item, closed). Where one part's range starts where another's ends (hook moved first, or touching parts), the later-in-source part starts where the other's span ends, so they meet and never overlap.
- **As read (P249), under D-575:** S-10's top-up is a function argument, as the prompt says: `validate_shorts(plan, t, profile, cfg, top_up: impl FnOnce() -> ShortsPlan)`. It is called once, only when fewer than `min_shorts` survive; its shorts pass the same rules against the kept ones until `min_shorts`; each kept is `source = Rules`. A top-up short that fails is not one of the plan's drops and is not listed. D-575's four arguments plus this one; TS §45.5's older signature (no profile) is superseded by D-575.
- **C-3 (B3's answer): D-560's declared change dropped (C-3).** `validate.rs` is untouched; the digit check was already `pub(crate)` in `resolve.rs`.
- **C-2 (B3's answer): `offcut-detect` is a normal dependency of `offcut-plan`** for `FILLERS` (a workspace crate on `offcut-types` and `offcut-text`; no cycle, no new external crate). The dev-dependency line stays.
- **Q9 (N1 pre-flight, "Add as dev-dependency"): `proptest`** (workspace, `std`) is a dev-dependency of `offcut-plan`; already in `Cargo.lock`, used by four crates.
- `lib.rs`: `pub mod shorts`; `pub use shorts::{SHORT_TITLE_MAX_CHARS, ShortsConfig, ShortsRejected, validate_shorts}`.

**Proof.** `tests/shorts.rs` (new, 17 cases) and `tests/common/talk.rs` (new: a synthetic talk, words sounding exactly over their recogniser times; shared with P250).
- One case per rule: S-1, S-2 (three ways), S-3 (the rebased transcript holds exactly the range's words), S-4 (too short, too long, five parts; five sentences measure 15-17 s on their spans), S-5 (a shared sentence), S-6 (a third shared dropped, a sixth kept), S-6b (the same passage again 30 sentences later, upper case, commas, "Um" and "basically" added: `Duplicate`; half of it again: kept), S-7 (an unspoken "7", 65 characters, blank: replaced; a spoken "3": kept), S-8 (20 slow words over 15 s), S-9 (11 → 10, index 10 `OverLimit`), S-10 (topped up past a duplicate and a too-short candidate, marked `Rules`; three kept never call the rules), `Assembly` (a 100 s short under a 200 s config).
- Stitched (claim at 3:01, proof at 8:03) kept; hook moved first kept, in play order, rebased words in play order; touching parts kept and meeting.
- **Property (proptest, 48 cases):** random talks (30-70 sentences, 3-14 words, words 150-400 ms) and plans (0-12 shorts, 1-5 parts): every kept short is whole sentences (rebased words equal), each part inside its gaps and the source, 15-90 s, ≤ 4 parts, ≥ 25 words, pairwise ≤ 20% shared time and < 60% Jaccard; kept + dropped = drafted.

**Tooscut** (`render-engine/src/clip-operations.ts` `isClipsSorted`; `tests/clip-operations.test.ts` the overlap cases). **Adopted:** touching is not overlapping (half-open spans, as `SourceSpan::overlaps` already says), tested on parts that touch. **Not adopted:** a sortedness check. A short's parts are in play order, which may differ from source order (a hook moved first), so order is never required; only overlap is refused.

**Counts.** `offcut-plan` +17 (`tests/shorts.rs`). `cargo test -p offcut-plan` green; `-p offcut-types --test shorts_types` (the caller scan) green; `cargo clippy -p offcut-plan --all-targets -D warnings` clean. No real call. **Batch.** N1; pre-answers used: C-2, C-3, Q9.

**Open:** S-7 checks the title only; `why` is not V-4-checked (no rule names it; a replacement text would be user copy, which Rust does not hold). For B4 to settle if wanted.

**Found, not fixed:** none.

## Entry 144 - 2026-11-27 - P250: shorts_from_rules

**What changed.** The offline list of shorts (D-576, TS §45.6, plan §8.4): deterministic, honest, never empty while speech can make a short.
- **`offcut-plan/src/shorts_rules.rs` (new): `shorts_from_rules(t, events, energy, profile, cfg) -> ShortsPlan`** (§6's signature) and **`rules_top_up(...)`**, the same call as `validate_shorts`' S-10 closure (the wiring P249 left open: a caller passes `rules_top_up(t, events, energy, profile, cfg)`).
  - Candidates: runs of consecutive whole sentences (no joins, no reorder) whose part span lasts **25-75 s** (`RULES_RUN_MIN`, `RULES_RUN_MAX`) and that hold at least `cfg.min_words`. Score: +1 for each of `ListReveal`, `NumberReveal`, `FromTo` held wholly inside the run, plus the run's mean `energy_z` (one per sentence; missing or not finite is 0).
  - Greedy by score, then earlier start, then earlier end; a run is skipped when it shares over 20% of the shorter's time with a chosen run (S-6) or its normalised words have Jaccard ≥ 0.6 with one (S-6b, D-597, the same `normal_word` as `validate_shorts`); at most **5** (`RULES_MAX_SHORTS`).
  - Title: the run's first words, at most 60 characters, cut at a word (spoken: V-4 holds). `why` = `RULES_WHY` ("Picked without AI"). `source = Rules`. One `Body` part.
  - ***As read (P250):*** D-576 names no style: `Listicle` when a list is inside, `Explainer` for a number or a from-to, otherwise `Story`. When no run lasts 25-75 s, the runs `validate_shorts` accepts (15-90 s) are listed instead, so a 20 s talk still gives one short; a talk with no speech gives none.
- **TE-36 (`experiments.md`): first version over the line, fixed, now a pass.** Asking `part_span` for every sentence cost 3.3-3.5 s release and 36-39 s debug, because each call runs `heard_words` (V6.3, frozen), which sorts and scans the whole 45-minute profile. The fix stays in `shorts_rules.rs`:
  - runs are listed and ranked by the recogniser's times (the estimate: word start less `PART_LEAD`, end plus `PART_TAIL`; 0 and the source's end at the two ends), from `min + 320 ms`, since an exact span is at most `PART_LEAD + PART_TAIL` shorter;
  - S-6b on interned word ids, then a safe S-6 bound on the estimate (it skips only runs over the line whatever the exact edges, 1 s slack each edge);
  - `part_span` is asked once per sentence, lazily, only for runs that pass; each run is kept by its exact span (duration and S-6).
  - **Reading (D1, synthetic 9,000 words, 1,187 sentences, 45:00): 286-406 ms debug, 31-38 ms release**; `detect` 160 ms debug, 12 ms release. **No per-window fallback needed** (Q5, N1 pre-flight: "build it if over 2 s"; it is not over, and `detect` is not the cost). The timing test was a temporary `zz_te36.rs`, deleted.
- `shorts.rs`: `normal_word` (one word as S-6b compares it); `words_of`, `first_words` made `pub(crate)` for the rules. `lib.rs` re-exports the new names.

**Proof.** `tests/shorts_rules.rs` (new, 6 cases).
- **`long_12min.mp4`'s fake transcript** (the reference clip's Groq answer, its 127 words within 60 s, in nine loops at `n × 79.517 s + 0.960 s`, as `long-windows.ts`; 1,143 words): at most 5 shorts, **no two sharing ≥ 60% of their words**, titles spoken and ≤ 60 characters, every short kept by `validate_shorts`.
- **Planted list, number and from-to** (the detector's own sentences from `rules_table.rs`, found by `detect` with a neutral `Prosody`): the number and from-to run first (`Explainer`), the list next (`Listicle`). *As measured:* a second run holding the number and from-to ranks before the list, sharing 19.6% of its time with the first (S-6 allows 20%).
- Ties go to the earlier start (flat energy, shorts in start order, all `Story`); loud sentences 30-45 come first; the same input twice gives the same plan; the 20 s talk; the top-up of an empty model plan gives 3 shorts, all `Rules`.

**Counts.** `offcut-plan` 163 test cases in all (+6). `cargo test -p offcut-plan` green; `cargo clippy -p offcut-plan --all-targets -D warnings` clean. No real call. No Tooscut (the prompt names none). **Batch.** N1; pre-answers used: Q5 (the fallback; not needed).

**Open:** the rules list on the founder's real videos (P253's CP 2 package shows it beside the AI's).

**Found, not fixed:** `heard_words` (V6.3, frozen) sorts the whole profile on each call; `part_span` inherits that (2.4 ms release a call on 45 minutes). It only matters where many spans are asked for, which the rules producer now avoids.

## Entry 145 - 2026-11-27 - P251: the shorts request, prompt and schema

**What changed.** What the client sends to `/shorts` and what the model is asked, built in one place (D-572 to D-574, D-602; TS §45.2, §45.4; plan §8.1, §8.2).
- **`offcut-api-types/src/shorts.rs` (new, D-573):** `ShortsResponse { plan, long_videos_remaining }`, `ShortsAllowanceRequest { prefix_hash }`, `ShortsAllowanceResponse { long_videos_remaining, this_source_granted }`, all `deny_unknown_fields`, and the re-export of the request: `ShortsSentence`, `ShortsRequest { duration, sentences, want }`, `SHORTS_WANT = 8`, `SHORTS_MAX_SENTENCES = 2,000` (the route's maximum, D-579). Three inline round-trip tests (integer times, unknown fields refused at both levels, the allowance's JSON).
- ***As read (P251), under D-573 and D-602:* the request is defined in `offcut-types/src/shorts.rs` and re-exported by `offcut-api-types::shorts`.** D-602 has `offcut-plan` return `ShortsRequest`; D-573 placed it in `offcut-api-types`; TS §7 (the gate's `check-file-tree.mjs`) allows `offcut-plan` to depend on `offcut-text`, `offcut-types` and `offcut-detect` only. The first attempt (a dependency on `offcut-api-types`) failed the gate and was undone. Every path the plan names still works (`offcut_api_types::ShortsRequest`); no count changes: `shorts.rs` is not among the files the 83-type test reads, the two structs have no `v.visit` line yet, and `SHORTS_WANT`/`SHORTS_MAX_SENTENCES` are not in `SHORTS_LIMITS`' explicit list.
- **`offcut-plan/src/shorts_request.rs` (new, D-602): `shorts_request_of(master, profile)`** (one `ShortsSentence` a sentence: words joined by single spaces, `start`/`end` from its first and last word, `energy_z` to 2 decimals, `pause_before` from the previous sentence's last word, 0 for the first; `duration` = the profile's length; `want = 8`) and **`sentence_energy(master, profile)`** (D-572: the mean 10 ms level in dB over the sentence's time, z-scored over the source's sentences; all 0 for a flat source).
- **`offcut-plan/src/shorts_prompt.rs` (new, feature `prompt`):** `SHORTS_PROMPT_VERSION = 1`, `shorts_system_prompt()` (TS §45.4's seven rules, §8.2's lessons: a first sentence that stands alone, a last that completes the thought, 30-60 s aimed, 15-90 s, ≤ 60-character titles with no unspoken number, a one-sentence `why`; 5-10 shorts, best first), `shorts_user_message(r)` (`DURATION m:ss`, `WANT n`, then `[i] (mm:ss, 4.2 s, energy +1.3, pause 0.8 s) text`), `shorts_output_schema()` (`{ shorts: [ { title, style, why, parts: [ { start, end, role } ] } ] }`, sentence indexes half-open, ≤ 4 parts, ≤ 10 shorts; no `format` or `source`: the server sets them). The parser stays the server's (P252, A-39).
- **Decided overnight (reversible): the placement above** (no dependency added; the render WASM still builds: `cargo build -p offcut-wasm-render --target wasm32-unknown-unknown --no-default-features`).
- **Not done, for the morning (stop list: an existing test outside F-13):** the new API types are **not generated into `web/src/gen/api.ts`** yet. `offcut-api-types/src/lib.rs`' TypeScript test pins `names.len() == 50` and the exact list of imported domain types; generating `ShortsResponse` (it imports `ShortsPlan`) and the allowance types changes that list (the request's two structs can join `domain.ts` with two `v.visit` lines, no count change), and F-13 does not name the test. P252 and P253 need only the Rust types; P254 ("generated types", B4) is where the question is answered. Recommended: add the test to F-13 (the names count grows by the three API types only if `shorts.rs` joins its `sources`; the imports gain `ShortsPlan`), quoted before and after in P254's entry.
- `lib.rs` (both crates): the new modules and re-exports.

**Proof.**
- `tests/shorts_request.rs` (new, 4): the builder on a synthetic talk at −20/−25/−30 dB (text, times, 400 ms pauses, z = +1.22, 0, −1.22 to 2 decimals, integers in the JSON); a flat source and an empty transcript.
- **The size proof (D-574, AQ-4), untrimmed through `shorts_request_of`:** the route's maximum, **2,000 sentences, 11,250 words of 5 characters: 216,699 bytes, 108.3 a sentence, 82.7% of 262,144**; the first draft's case, **1,000 sentences, 9,000 words of 9: 164,659 bytes, 164.7 a sentence, 62.8%**. Both under `SHORTS_BODY_LIMIT` (the audit's estimates: about 210 kB and 164.1 kB).
- `tests/shorts_prompt_snapshot.rs` (new, 3). **New snapshot files only** (written as `.snap.new` with `INSTA_UPDATE=new`, read, then accepted; no other snapshot touched): `shorts_prompt_snapshot__shorts_system_prompt@v1.snap`, `shorts_prompt_snapshot__shorts_output_schema@v1.snap`, `shorts_prompt_snapshot__shorts_user_message@v1.snap` (the reference clip's real Groq answer, 16 sentences, louder every third).

**Counts.** `offcut-plan` 170 (+7), `offcut-api-types` 38 (+3), `offcut-types` 158 (unchanged). `cargo clippy -p offcut-plan -p offcut-api-types -p offcut-types --all-targets -D warnings` clean. No real call. No Tooscut (the prompt names none). **Batch.** N1; pre-answers used: none needed; one overnight decision (above).

**Open:** `api.ts` generation and the pinned test (P254, B4).

**Found, not fixed:** none.

## Entry 146 - 2026-11-27 - P252: POST /shorts and its quota

**What changed.** The Director's route (D-579, D-580, D-599, D-603; TS §45.3, §52; plan §10). Everything that can refuse runs before the provider.
- **`server/src/plan/shorts_route.rs` (new): `POST /api/v1/shorts`**, in §10.1's order: bearer → `ShortsUser` (6 a minute) → body ≤ 256 kB (the route's layer, `MAX_SHORTS_BODY` = `SHORTS_BODY_LIMIT`), JSON, `deny_unknown_fields` → `X-Offcut-Source` (`SOURCE_HEADER`, 64 lower-case hex, `source_of`/`hash_of`, as `X-Offcut-Window` is read) → the sentences (`sentences_ok`: 0 < duration ≤ 45 min, 1-2,000 sentences, text with no line break, `start ≤ end ≤ duration`, starts in order, energy finite; recogniser overlaps between sentences allowed) → the account → quota (`E_SHORTS_QUOTA` 429; a source already granted this month passes) → the switch and the spend cap (`E_PLAN_UNAVAILABLE`) → the provider (`SHORTS_DEADLINE` 70 s; one retry on a parse failure with ≥ 15 s left) → the answer ≤ 32 kB (else `E_PLAN_INVALID`) → the grant (success only) → `ShortsResponse { plan, long_videos_remaining }`. **`POST /shorts/allowance`** (`ShortsAllowance`, 30 a minute, 1 kB): the long videos left and `this_source_granted`, no AI. The log lines hold a kind and counts only (sentences, tokens, provider-time bucket, retried, shorts, shorts skipped).
- **`shorts_quota.rs` (new):** Free 1 (`FREE_LONG_VIDEOS_PER_MONTH`), Creator soft 200 (a log line above), hard 600; counted as `ai_shorts_grants` rows per UTC month (no migration). **D-599's key:** `SHA-256(user_id (16 B) ‖ client hash (32 B) ‖ duration_ms (u32, big-endian))`. **The grant:** one transaction that locks the person's row (`SELECT … FOR UPDATE`; `users::lock` is `FOR SHARE`, which two requests can both hold), reads the month again, and inserts only if the source has no grant and one is left; a request that lost the race gets `E_SHORTS_QUOTA` after its call.
- **`shorts_parse.rs` (new):** the model's `{ shorts: [ { title, style, why, parts: [ { start, end, role } ] } ] }` read short by short; a short that does not read (unknown style or role, a part with `start ≥ end`, no parts) is skipped and counted; fields the schema does not name are ignored; zero read is a failure; the server sets `format` and `source`. A failure's `Debug` shows its kind alone; its detail goes back to the model on the retry only.
- **The provider:** `PlanProvider` gains a default method `complete_shorts` (= `complete`); `DeepseekProvider` overrides it with **thinking on (F-8)**, a per-request **`SHORTS_UPSTREAM_TIMEOUT` = 60 s** (D-579) and `max_tokens` 32,000. `/plan`'s call is unchanged (thinking off, 15 s, 8,000). ***As read (P252):*** the fake provider of `tests/common/mod.rs` and `PlanState` are untouched; the fake answers `/shorts` through `complete`.
- **D-603: `ApiErrorCode::ShortsQuota`** (`shorts_quota`, before `internal`); `AppError::ShortsQuota` → 429; `web/src/gen/api.ts` regenerated; **DECLARED CHANGE:** `web/src/net/http.ts`' `API_ERROR_CODES` gains `shorts_quota` (one line; the type requires it). Copy for `E_SHORTS_QUOTA` is P255's.
- `rate_limit.rs`: `ShortsUser` (6/min), `ShortsAllowance` (30/min, assumption). `router.rs`: the two routes. The gate's ALLOW gains three `errors.rs` lines (D-603, F-13).
- ***Decided overnight (reversible): `ShortsAllowanceRequest` gains `duration`.*** D-599 says the allowance "computes the same key", which holds the duration, but D-580's struct had the hash alone. The type is P251's; no existing test changes. The client sends both (P266).

**F-13, quoted.**
- `offcut-api-types/src/errors.rs`: **before** `const CODES: [&str; 18]`, `ApiErrorCode::Internal => 17,`, `fn api_error_code_has_18_snake_case_members()`; **after** `const CODES: [&str; 19]` (`"shorts_quota"` before `"internal"`), `ApiErrorCode::ShortsQuota => 17,` and `ApiErrorCode::Internal => 18,`, `fn api_error_code_has_19_snake_case_members()`. Nothing else in the test changed.
- `server/tests/no_media_routes.rs`: **before** `const READ_BODY: [&str; 8] = [` … `"/plan",`; **after** `const READ_BODY: [&str; 9] = [` … `"/plan",` `"/shorts/allowance",`, and, added, `JSON_BODY = [("/shorts", 256 * 1024)]` with its branch: a signed-in JSON body one byte over 256 kB → 413 `payload_too_large`; the limit at most 256 kB. `/shorts` still gets 415 for every media type (the existing loop).
- `server/tests/log_redaction.rs` (additive): a `/shorts` call with a retry; a sentence, a title, the parse error's quoted field and the source's hash never reach the log; the route's line is there with `shorts_skipped`.
- `server/tests/ai_quota.rs` (two cases appended, none changed): Free's one long video, the same source free, last month's grants not counted, no plan counted; Creator's 600th passes, the 601st refused, the 600th again passes.

**Proof.** `server/tests/shorts_route.rs` (new, 9 cases, a fake provider): each refusal before the provider (no bearer, no or bad header, an unknown field, over 45 minutes, no sentences, Free's quota) costs no call and no spend; the switch off and the cap refuse before the provider; the model gets `shorts_system_prompt()` and `shorts_user_message(&request)`, and the answer is the parsed plan; a bad answer retried once, two bad answers `E_PLAN_INVALID`, a provider failure, none with a grant; an answer over 32 kB refused without a grant; **the body limit both sides: 262,144 bytes → 200, 262,145 → 413**; the grant once per source and month, **the same hash with another duration counted** (refused on Free, a second grant on Creator), stored keys neither the client's hash nor shared; **two concurrent last requests: one 200, one 429, both reached the provider, one grant**; the allowance (1/false → 0/true; another source 0/false; another duration not granted; Creator `None`; 401, 400 for a bad hash or no duration; no AI). Inline: `shorts_quota` (limits, keys), `shorts_parse` (3), `shorts_route` (4), `error.rs` (1), api-types round trips.

**Counts.** `offcut-api` **360** tests passed (all, `.env` loaded, Postgres on 9000); `offcut-api-types` 38. Vitest `src/net` 70; `tsc --noEmit` (app and e2e) and eslint clean. `server/.sqlx` gains 3 query files. No real call. No Tooscut. **Batch.** N1; pre-answers used: none needed; one overnight decision (above).

**Open:** the allowance's `duration` for P266's gate; the copy of `E_SHORTS_QUOTA` (P255).

**Found, not fixed:** `users::lock` takes `FOR SHARE`, which does not serialize two writers (fine for its callers, which only hold off a delete); `shorts_quota::grant` takes its own `FOR UPDATE`.

## Entry 147 - 2026-11-27 - P253: real Director calls, CP 2 (CP 2 answer pending)

**What happened.** The prompt met three real long transcripts through the request builder the product uses; the CP 2 package is written; push 2. **CP 2 answer pending** (B4; changes become `P253a`).
- **The Creator account (the founder's N1 permission):** `n1-creator@offcut.test`, created by a magic link inserted into the **local** database (`offcut_dev`, port 9000; every `psql` call behind the `:9000` check) and opened at `/auth/callback`. **Test payment: tried, not completed.** The Account page's "$15/month" called the local API's `/billing/checkout`; Dodo's test API refused it (`billing request failed`, kind `refused`; the app's 502 `billing_unavailable`), so no checkout page opened. Then the row the webhook would have written: `INSERT INTO subscriptions (user_id, provider_customer_id, provider_subscription_id, plan, billing_interval, status, cancel_at_period_end, current_period_end, last_event_at) SELECT id, 'cus_test_local_n1', 'sub_test_local_n1', 'creator', 'monthly', 'active', false, now() + interval '30 days', now() FROM users WHERE email_normalized = 'n1-creator@offcut.test'`. `/me` then read `plan: creator`. No token printed; no production system touched.
- **Transcription (real path):** the local stack (API on 8080 from `target/debug`, `TRANSCRIBE_ENABLED=true`, `PLAN_ENABLED=true`; the keyed flags build behind the 4175 proxy), the long page, `pickFile`, the gate, Start; one video at a time; **Groq free tier, 3 calls ($0)**: `tar-CPDUw2ZZkT0` 4,721 words in 30 s; `hk-QcuoOgv2LI0` 6,242 words in 45 s; `us-v-U35n9L3h4` 5,174 words in 110 s with **one "busy" pause at 35 s, continued after 65 s** (Continue, AQ-3 revised). The master transcripts were read out of IndexedDB into `corpus/long/<id>/master.json` (git-ignored). The AI plan switch stayed off in the browser: the app sent no sentence; the sentences went to `/shorts` only from P253's own driver.
- **The native driver** (a temporary `offcut-plan/tests/zz_n1.rs`, deleted): 16 kHz mono by ffmpeg → the 10 ms profile (`silence_profile`'s formula) → `shorts_request_of` → `request.json` → `POST /shorts` through the local proxy with `X-Offcut-Source` (the SHA-256 of the file's first MiB, a local stand-in) → `validate_shorts` with `rules_top_up` and, beside it, `shorts_from_rules`.
- **DeepSeek, every call** (`deepseek-flash`, thinking on, F-8; costs at `.env`'s $0.30 / $1.20 per M):
  - `tar` call 1: **504 after 60.2 s** (cut off by `SHORTS_UPSTREAM_TIMEOUT`); call 2: 200 in 45.8 s, 16,294 in (16,128 cached) / 10,218 out, **$0.0172**, 8 shorts; call 1 again (*Decided overnight (reversible)*: one extra call after the timeout, within F-9 and the pre-flight's estimate): 504 after 60.2 s.
  - `hk` call 1: 200 in 52.4 s, 44,525 in (768 cached) / 11,582 out, **$0.0273**, 8 shorts; call 2: 504 after 60.2 s.
  - `us` calls 1 and 2: 504 after 60.2 s.
  - **7 calls: 2 answered, 5 cut off.** The ledger (`ai_spend`) moved by exactly $0.044406; the cut-off calls are not in it (V6.2's rule: unknown usage); at most about $0.03 each, so **N1's total is at most about $0.19** (F-9: $3; pre-flight Q1: allowed).
- **D-579 (the founder's Q4):** Vercel's documented timeout for a proxied request to an external rewrite is **120 s** on every plan (`vercel.com/docs/limits`, "Proxied request timeout"; `ROUTER_EXTERNAL_TARGET_ERROR` after it). The real calls through the local proxy: 45.8 s and 52.4 s answered, 60.2 s cut. **120 s ≥ 75 s: no stop.**
- **D-594 (B3's note, the founder's Q6): 0 of 2,260 sentences over 25 s (0%)**; longest 23.4 s. No `P248b`.
- **CP 2 package:** `~/v6.4-review/cp2/README.md` (outside the repo): per video the facts (transcript, sentence lengths, request bytes, each call), the AI's shorts and the rules list with times, parts, durations, titles, reasons, text and a link that plays the local file from the first part; then **34 questions** (31 "Would you post this moment?" and 3 listening checks at part edges), each with the recommended answer.
- **Facts the package states:** AI answers: 8 drafted, 8 kept, 0 dropped, 0 S-6b duplicates, 0 top-ups (both). Rules lists: 5 kept each, 0 dropped; **8 of 15 rules shorts start mid-sentence** (sentences split at 700 ms pauses). By Groq's times, 37 of 54 part edges have a neighbouring word overlapping the span by 5-125 ms (within A-7's ±130 ms; listening checks in the package). Variance between two calls: not measurable (no video had two answers).
- `experiments.md`: P253's readings. The `zz` files, `web/test-results/zz-*`, the API binary copy and the proxy are gone; the stack is stopped.

**Counts (batch end, N1).** `cargo test --workspace` (`.env` loaded): **1,433 passed**, 0 failed, 5 ignored (1,379 + 54: P249 +17, P250 +6, P251 +10, P252 +21 with the inline cases). Vitest **887** (53 files). `pnpm e2e` not run: N1 changed no UI and no pipeline code (Rust, the server, `http.ts`'s code list, a scratch driver); its last run is B3's 59. The gate: ok. No product source changed in P253. **Batch.** N1; pre-answers used: Q1 (spend), Q2 (account), Q3 (push), Q4 (D-579: not triggered), Q6 (D-594: not triggered), Q7 (busy pause: 65 s, continued).

**Open (the morning's questions):** the Director's call takes 45-60+ s with thinking on, and 5 of 7 were cut at 60 s (D-579's numbers vs F-8); the rules list starts runs on mid-sentence fragments; `why` not V-4-checked (Entry 143); `api.ts` generation of the shorts types (Entry 145).

**Found, not fixed:** a call the deadline cuts off is not in the spend ledger, although the provider may bill it (V6.2's rule, `route.rs` and `shorts_route.rs` alike).

## Entry 148 - 2026-11-27 - P253a: the Director's limits and thinking off (CP 2 answered)

**What happened.** CP 2's answer and B4's D-579 answer applied; the real calls of CP 2's variance check made again; the product's `/shorts` call is now **thinking off**.
- **Push 2's CI (read here, D-557):** run 45916159055 on `40ebc78`: **success**; changes 11 s, ci 29m46s, e2e-media 32m12s, deploys skipped; no known issue 11.
- **CP 2 (the founder, 2026-11-27, verbatim):** "my cp 2 review is it looks fine as of now but i would tell better when real short clips will be there for now its mostly fine". Read as: the 34 recommended answers in `~/v6.4-review/cp2/README.md` stand; **no prompt or snapshot change** from CP 2's picks; the real judgement comes at CP 3 / CP 4 with rendered shorts.
- **D-579 vs F-8, the founder's answer A (given before B4):** `SHORTS_UPSTREAM_TIMEOUT` 60 → **100 s** (`deepseek.rs`), `SHORTS_DEADLINE` 70 → **105 s** (`shorts_route.rs`), client **110 s** (P255); `SHORTS_MIN_RETRY_LEFT` stays 15 s (a parse retry follows a first answer of at most 90 s). All under Vercel's 120 s for a proxied request. "If any call still runs past 100 s: stop and ask."
- **The calls (local stack: API copy on 8080, `PLAN_ENABLED=true`, the 4175 proxy; `n1-creator@offcut.test` in the local `offcut_dev`; N1's `request.json` bytes; answers as `answer3`-`answer5.json`, N1's kept).** Thinking on (`deepseek-flash`): `us` call 3 **504 at 100.3 s** → **the stop line; the agent stopped the loop and asked.** The founder's answer (B4 Q8): **"Measure, then decide"**: the remaining calls at 100 s plus one thinking-off call per video from a local-only build (the source patched for that build and restored; never committed).
  - Thinking on: `us` 4 (first try, client stopped at the stop line) **200 at 88.2 s on the server**, 23,915 in (23,680 cached) / 11,500 out, **$0.0210**, answer lost; `us` 4 504 at 100.2 s; `tar` 3, 4 504 at 100.2 s; `hk` 3 504 at 100.2 s; `hk` 4 **200 in 72.9 s**, 44,525 in (44,288 cached) / 16,006 out, **$0.0326**, 8 shorts.
  - Thinking off: `us` 5 **200 in 5.3 s**, 23,890 / 601, $0.0079; `tar` 5 **4.7 s**, 16,269 / 537, $0.0055; `hk` 5 **4.6 s**, 44,500 / 580, $0.0140; 8 shorts each.
  - **10 calls; the ledger (`ai_spend`) moved by exactly $0.081001** ($0.209772 → $0.290773). The 5 cut-off calls are not in it (at most about $0.03 each): B4 at most about $0.23, **V6.4 at most about $0.42** (B4 Q4: stop at $1; F-9: $3).
- **Variance:** `hk` thinking on vs on (N1 call 1, B4 call 4): 3 of 8 picks identical, 5 of 8 at 0.5 word overlap or more; on vs off: `hk` 3 of 8, `tar` 5 of 8. Kept by `validate_shorts`: on 8 of 8 in all four answers; off 5, 7, 7 of 8 (overlap 3, too short 2); no top-ups.
- **The founder's answers (B4 Q9, Q10):** asked which `tar` list they would post from, A (on) or B (off), **A: thinking on** (crisper titles; B copies titles from the speech). Asked the setting: **thinking off** for `/shorts`. Done: `deepseek.rs` sends `thinking: disabled` for both calls (one literal; the token limit stays 32,000 as an upper bound); `provider.rs`' comment; TS §45's table gains a "Thinking" row; plan D-579's *As answered* note; `experiments.md`. **F-8 is unchanged:** TE-19's second candidate (P270) is thinking on, asked by P270's own driver (open, below).
- **CP 2 addendum:** `~/v6.4-review/cp2/addendum-p253a.md`: every call, the variance, the two lists side by side, and **video 3's first AI shorts** (thinking off; 7 kept) with **7 questions** "Would you post this moment?" (recommended: yes 5, no 2).
- New test: `deepseek_adapter.rs` `a_shorts_call_is_the_recorded_request_with_its_own_token_limit` (the `/shorts` body is the recorded request, thinking off, `max_tokens` 32,000). No existing test changed; no snapshot.

**Counts.** `offcut-api`: `deepseek_adapter` 6 → **7**, `deepseek_log` 1, `shorts_route` 9, `log_redaction` 1, `no_media_routes` 3, lib `plan` 33: green (`.env` loaded). Rust workspace expected 1,433 → **1,434** (the batch end's run). Vitest 887, `pnpm e2e` 59: not touched here. Gate: ok.

**Batch.** B4; pre-answers used: the founder's D-579 A and CP 2 answer (given before B4), Q4 ($1), Q6 (no extra call for a non-time failure; none happened), Q8, Q9, Q10 (asked inside B4 at the stop line). The `zz` driver, the API copies and the proxy are gone from the tree and stopped; `corpus/long/` untouched by git.

**Open.** (1) TE-19's thinking-on candidate (P270): 4 of 14 such calls finished within 100 s, so P270's driver needs a longer local limit or a direct call: a question for N3's pre-flight. (2) Title wording (B copies titles from the speech): for the drills (QT). (3) A client's stop does not stop the server's call (it ran on and was billed): a question for the drills or V6.5 (cancel the provider call when the client goes).

**Found, not fixed:** a call cut off by the deadline is not in the spend ledger (B4 Q5: note only; Entry 147).

## Entry 149 - 2026-11-27 - P253b: the rules list at real sentence edges

**What happened.** CP 2's fact "8 of the 15 rules shorts start in lower case" fixed in `shorts_from_rules`, as the founder answered in B4's pre-flight (Q1: "Fix as P253b"; the alternative was to leave it to the quality drills).
- **Why it happened:** the recogniser's sentences split at every 700 ms pause (V2's rule), and the rules producer started and ended its runs at any of those splits, so many runs began mid-thought.
- **`shorts_rules.rs`:** `real_edges(t)` marks, once per call and in one pass, each edge between two sentences as real when the sentence before ends in `.`, `?` or `!` (after any closing quote or bracket; not a trailing `..`) and the next starts with a capital or a digit, **or** comes after at least `RULES_EDGE_PAUSE = 1 s` of silence; the transcript's two ends are real. `shorts_from_rules` chooses first among runs from real edge to real edge (25-75 s, then `cfg.min_duration`-`cfg.max_duration` as before when none). When that gives fewer than S-10's minimum (`cfg.min_shorts`, 3), runs at any edge are added, **up to 3 only**, against every short already chosen (S-6, S-6b). When it gives none (a transcript with no punctuation or no capitals), the list is exactly as before. `choose` now appends to one list under an `Ask { edges, limit }`; `runs` skips starts and ends that are not edges. Still lazy (TE-36): `part_span` is asked only for runs that pass S-6b and S-6's safe bound.
- **TE-36 again** (the same 9,000 words over 45:00, 1,187 sentences, 210 events, a temporary `zz_te36.rs`, deleted): **30-45 ms release, 322-659 ms debug** (P250: 31-38 ms and 286-406 ms; the line is 2 s). `experiments.md`.
- **On CP 2's three videos** (the B4 driver's `analyse` step, no call): 5, 5 and 5 rules shorts; **mid-sentence starts 8 of 15 before, 0 of 15 after**; every short ends where a sentence ends. The lists, with links, are appended to `~/v6.4-review/cp2/addendum-p253a.md` (facts; no question).
- **New tests** (`tests/shorts_rules.rs`, 6 → 9): `rules_runs_start_and_end_where_a_sentence_really_ends` (every fourth sentence capitalised: every short starts and ends there and its title opens with a capital; the same talk in lower case gives the list as before, which starts off those edges), `a_lower_case_sentence_after_a_long_pause_is_an_edge`, `too_few_real_edges_are_filled_to_the_minimum_only` (one real edge inside: 0..14 first, then filled to exactly 3). **P250's 6 tests unchanged and green**; every short of the new tests passes `validate_shorts`.
- Docs: TS §45.6 (the rule, `RULES_EDGE_PAUSE`); plan D-576's *As answered* note and the §5 row `253b`.
- No snapshot, no `@v1` change, no real call, no spend.

**Counts.** `offcut-plan` 170 → **173** (all green); `shorts` 17 and `shorts_rules` 9 green. `cargo clippy -p offcut-plan --all-targets` clean. Rust workspace expected **1,437** (the batch end's run). Vitest, `pnpm e2e`: not touched. Gate: ok.

**Batch.** B4; pre-answers used: Q1 (this fix, its tests, TE-36 re-checked, the addendum's rules list refreshed with no calls, P250's tests unchanged).

**Open:** none new. **Found, not fixed:** none.

## Entry 150 - 2026-11-27 - P254: the Director's worker entries

**What happened.** The client can call every Director function it needs, typed from the Rust types.
- **Render (`offcut-wasm-render/src/shorts_api.rs`, new):** `shorts_request_of(master, silence)` (D-602: the one request builder; the bytes P253's real calls sent), `validate_shorts({ plan, transcript, events, duration }, silence)` (S-1 to S-10 and S-6b, topped up from the rules by `rules_top_up`: `{ shorts, dropped }` or `{ refused: "Format" }`), `shorts_from_rules({ transcript, events, duration }, silence)`; all stateless. The limits are `ShortsConfig::new(duration)` (the product's); a sentence's energy (D-572) is worked out inside from the same profile. Two unit tests (the rules list validated whole; an empty model plan topped up; a wrong format refused by name).
- **Media:** `sourceSilence({ sourceId })` reads `sources/<id>/pcm16.f32` (opened for reading, never made) **10 s at a time**, never whole, through `media/source-silence.ts`' `silenceOfPcm16` (new) and the core's new `silence_profile_16k`: `offcut_dsp::silence_profile` generalised to a window size (48 kHz: 480 samples as before; 16 kHz: 160). A read is a whole number of windows, so the pieces' profiles join into the whole file's, which is the profile P253's driver measured. A short read fails `E_STORAGE_IO` `ShortRead`. About 1 MB out for 45 minutes, transferred.
- **Audio:** `adoptVoice({ out48, lvl48? })` holds a prepared short's stored voice as `runChain`'s output: `measureProsody` gives `out48` back, `takeLevel` gives `lvl48` (or `null`), once each, as after a chain (D-585).
- **DECLARED CHANGE (additive):** `protocol.ts` gains `MediaWorkerApi.sourceSilence`, `AudioWorkerApi.adoptVoice`, `RenderWorkerApi.shortsRequestOf`/`validateShorts`/`shortsFromRules`, and the types `ShortsInput`, `ShortsCheck`; `load-render.ts` and `load-core.ts` the matching module calls. No existing member changed.
- **As built, beside plan §6's sketch:** the entries take `silence` (V6.3's name for the same `Float32Array`, as `heardTranscript` and `buildTimeMap` do) and `duration` instead of `profile` and `cfg` (`ShortsConfig` has no serde form; the product's limits are its `new`); `shortsFromRules` takes `events` and derives `energy` itself. Recorded under plan §6.
- **Generated types (`pnpm gen:types`):** `domain.ts` gains `ShortsSentence` and `ShortsRequest` (two `v.visit` lines; `shorts.rs` is not among the files the 83-type test reads, so no count moves); `api.ts` gains `ShortsResponse`, `ShortsAllowanceRequest`, `ShortsAllowanceResponse`, importing `ShortsPlan`.
- **F-13 (the founder's B4 Q2: add `offcut-api-types/src/lib.rs`' `typescript_declares_every_type_once` to F-13's list; done in plan §2.8):**
  - before: the sources end `include_str!("errors.rs"),`; `assert_eq!(names.len(), 50);`; the imports list `…"RejectReason", "StyleId", …`; comment `// V6.2's \`plan_result\` adds DropReason.`
  - after: `include_str!("shorts.rs"),` joins the sources (so the three new types are checked to be declared once); `// V6.4's route adds three (P254; its request is \`offcut-types\`').` `assert_eq!(names.len(), 53);`; the imports gain `"ShortsPlan",` between `"RejectReason"` and `"StyleId"`; the comment adds `V6.4's \`ShortsResponse\` adds ShortsPlan.` Nothing else in the test changed.
- **Tests:** `media/source-silence.test.ts` (new, 2: three reads of 10 s, 10 s and the rest join up window by window; an empty file; a short read); `audio.worker.test.ts` +2 (`adoptVoice` then `takeLevel` gives `lvl48` back and `measureProsody` `out48`, once each; without `lvl48`, `null`); `render.worker.test.ts` +3 on the real `offcut_render.wasm` (`shortsRequestOf`'s sentences, times and pauses, z-scores summing to about 0; `shortsFromRules` then `validateShorts` keeps all; an empty model plan topped up, format 99 refused); `offcut-dsp` +1 (160-sample windows; a split read joins up). Existing tests unchanged.
- **Tooscut** (`workers/compositor-api.ts`, `workers/waveform-api.ts`, as the study's P254 section): the idea, types derived from one definition and a worker made once and reused, is **adopted as Offcut already has it**: `protocol.ts` types each worker's handlers (`Handlers<…Api>`), and the Director's types are generated from Rust (`pnpm gen:types`), so neither side can drift; no messaging library, no new dependency.
- TS §5 rows: `shorts_api.rs`, `media/source-silence.ts`, `media/source-silence.test.ts`.

**Counts.** `offcut-dsp` 105, `offcut-wasm-core` 11, `offcut-wasm-render` 31 (+2), `offcut-types` 158, `offcut-api-types` 38: green. Vitest `src/workers/`: 13 files, **124 passed** (+7). `tsc --noEmit`, ESLint (`src/workers`, `src/wasm`), `cargo clippy --all-targets` on the five crates, `cargo fmt --check`: clean. Rust workspace expected **1,440**, Vitest **894** (54 files): the batch end's runs. Gate: ok.

**Batch.** B4; pre-answers used: Q2 (the F-13 addition, quoted above), Q7 (`pnpm e2e` once at the batch end). No real call, no spend. Size: one prompt, no `P254b`.

**Open:** none new. **Found, not fixed:** none.

## Entry 151 - 2026-11-27 - P255: request-shorts

**What happened.** The client asks for shorts only with the AI switch on (P-15, D-595) and always ends with a list.
- **`usecases/request-shorts.ts` (new):** `shortsFor(ask, render)`. **First the AI switch**, with `/plan`'s own `reasonNotToAsk`: switch off or `ai_plan` off → `off`; signed out → `signed_out`; offline → `offline`; in each, **no body is built and no request made**, and the plan is the render worker's `shortsFromRules`. Otherwise: the body from the worker's `shortsRequestOf` (D-602; no TypeScript builder); over `SHORTS_BODY_LIMIT` (256 kB, UTF-8 JSON) → `too_large`, never sent (D-574); `prefixHashOf(sourceHashPrefix)` (the lower-case hex SHA-256, D-599; the prefix itself never leaves); the allowance (`POST /shorts/allowance`, D-580): none left and this source not counted → `quota` with no `/shorts` request; an allowance that cannot be read leaves it to `/shorts`, which checks the quota itself; then **one `POST /shorts` with `X-Offcut-Source`**, `SHORTS_CLIENT_TIMEOUT_MS` in all. Outcomes `model` (with `longVideosRemaining`) or `rules(reason)`, reasons `off | unavailable | quota | invalid | timeout | offline | signed_out | too_large`; API codes `shorts_quota` → quota, `plan_invalid` → invalid, `plan_unavailable` → unavailable; a 401 after the refresh → signed_out; anything else, an answer without a plan, or a throw → unavailable/invalid. Never rejects. No analytics (P266).
- **The client's timeout: 110 s, not the prompt's 75 s** (the founder's D-579 answer A, given before B4: "client 110 s"): `SHORTS_CLIENT_TIMEOUT_MS = 110_000` in `net/api-client.ts`.
- **`net/`, additive (DECLARED CHANGE):** `HttpRequest.source` sends `X-Offcut-Source` (as `window` sends `X-Offcut-Window`); `requestShorts(body, source, signal)` (one attempt, as `requestPlan`) and `shortsAllowance(req, signal)`.
- **`E_SHORTS_QUOTA` (D-603, DECLARED CHANGE):** joins `SourceErrorCode` (`offcut-types/src/source.rs`, as P241 decided), generated into `SOURCE_ERROR_CODES`; **`ERROR_CODES == 29` unchanged** (so F-13's 29 → 31 row does not apply). Its card in `copy/long.ts`' `longErrors`: title "This month's long video is used", body "You have used this month's long video." (the plan's `shorts.error.quota`), action "Pick shorts without AI" (`shorts.gate.rules`). `check-copy-codes.mjs`: ok, `SOURCE_ERROR_CODES` 3 of 3.
- **Stop and answer inside B4 (Q11):** P241 had missed that two existing tests pin `SourceErrorCode`'s members; neither was on F-13's list, so the agent asked. The founder: **add both to F-13** (done in plan §2.8; they change again for `E_SOURCE_PART_COPY` in P259):
  - `source.rs` `source_error_codes_serialize_as_e_codes`: before `"\"E_SOURCE_READ\" | \"E_SOURCE_AUDIO\""`; after `"\"E_SOURCE_READ\" | \"E_SOURCE_AUDIO\" | \"E_SHORTS_QUOTA\""`.
  - `lib.rs` (the TS-generation test): before `"export const SOURCE_ERROR_CODES = [\n  \"E_SOURCE_READ\",\n  \"E_SOURCE_AUDIO\",\n] as const;"`; after the same with `\n  \"E_SHORTS_QUOTA\",` before `\n] as const;`. Nothing else in either test changed.
- **ESLint boundaries:** one new edge, `request-shorts.ts` → `request-plan.ts`, for the `reasonNotToAsk` specifier only (D-595: one switch check for both routes), commented as V6.2's edges are. No rule disabled.
- **`tests-e2e/helpers/fake-api.ts`, additive:** a `shorts` option (`response`/`delayMs` or `failure`, as `plan`'s, and the `allowance`), `setShorts`, and `shortsSources` (the `X-Offcut-Source` of every `POST /shorts` that arrived: empty means no request reached the fake, for P268's switch-off case); `forget()` clears it. Without the option `/shorts` is 404, as before, so no existing spec changes.
- **`request-shorts.test.ts` (new, 15):** the first test is the switch: **off → no body built, no allowance, no `/shorts`**, the rules list; `ai_plan` off, signed out, offline the same; the body is the worker's, the header is SHA-256("abc") = FIPS 180-2's example, never the prefix; `too_large` never sent; the allowance mapping (0 and not counted → quota with no request; counted, Creator's `null`, or unreadable → sent); six failure codes to their reasons; no plan → invalid; a throw → unavailable; **110 s** with fake timers, then the request is aborted. Every case ends with a plan.
- TS §5 row `request-shorts.test.ts`; TS §43.9's V6.4 *as built* note. `scripts/v64-gate.sh`'s additive check gains one `ALLOW` pattern, for `lib.rs`' removed `SOURCE_ERROR_CODES` line (D-603; F-13 as Q11 added it; it covers P259's change too).

**Counts.** Vitest `src/usecases`, `src/net`, `src/copy`: 22 files, **448 passed** (request-shorts +15). `offcut-types` green (104 + 19 + 3 + 7). `tsc` (app and e2e), ESLint on the touched files, `check-copy-codes.mjs`: clean. Gate: ok. Full Vitest, the workspace and `pnpm e2e`: the batch end's runs.

**Batch.** B4; pre-answers used: the founder's D-579 A (client 110 s), Q11 (asked here). No real call, no spend.

**Open:** none new. **Found, not fixed:** none.

## Entry 152 - 2026-11-27 - P256: the shorts store

**B4's batch end (recorded here, as B4's report asked).** Rust workspace **1,440 passed / 0 failed / 5 ignored** (`.env` loaded; the "handler panicked" line in the log is `router::tests`' deliberate panic route); Vitest **909 (55 files)**; keyed `pnpm build:e2e` ok; `pnpm e2e` **59 passed**; gate ok.

**What happened.** The list survives a reload, and no one's database upgrades with `director` off (D-582).
- **`persistence/schema.ts` (DECLARED CHANGE, additive but for one line):** `SHORTS_STRUCTURE_VERSION = 4`, `SHORT_STORES = { shorts: "shorts" }`, `ShortRow` exactly as plan §6 (`sourceId, shortId, spec: ShortSpec, clipId, state, kept, deleted, posterPath?, failure?`; `ShortRowState` names the five states), `OffcutShortsDb` (key `[SourceId, ShortId]`). **`SourceStage` gains `directed`, `parts_copied`, `shorts_ready`** (D-582): the one changed line is allowed in `scripts/v64-gate.sh` by a new `ALLOW` pattern under D-582. `DB_VERSION` (every record's `schemaVersion`) stays 1.
- **`persistence/db.ts` (additive):** upgrade 4 in `UPGRADES` creates the `shorts` store; `openShortsDb()` opens at 4 exactly as `openPlansDb()` opens at 3 (once, `blocking` closes it for a newer tab, `VersionError` opens the stored version as it is).
- **`persistence/shorts-repo.ts` (new):** `put(row)`, `listBySource(id)` (list order by `shortId`; a row of a newer `schemaVersion` is absent and removed, TS §23.3), `updateState(id, shortId, change)` (state, `kept`, `deleted`, `posterPath`, `failure`; `undefined` and nothing written when there is no row), `removeBySource(id)` (the key range `[id, 0]..[id, MAX]`, as `sources-repo.ts`' windows). The only caller of `openShortsDb`. Failures are `OpfsError` quota/io (D-103).
- **`state/shorts-store.ts` (new, zustand):** the rows in list order, the queue's state (`idle | running | paused | done`), the open short. *As read (P256):* the architecture lint forbids `state/` → `persistence/`, so the store declares `ListedShort` with `ShortRow`'s fields (`SourceId` from `workers/protocol.ts`, as `source-store.ts` does); a row read by `shorts-repo.ts` is assignable to it.
- **`usecases/continue-source.ts`, As read (P256):** widening `SourceStage` made `restoreSource`'s `resumable.stage` ill-typed; a source at any stage after `transcribed` shows its transcript as a transcribed one does, until P258 restores the Director's stages. No record holds those stages yet, so nothing behaves differently.
- **Tests (new):** `shorts-repo.test.ts` (11): the real `db.ts` over the version-keeping in-memory `openDB` of `plans-repo.test.ts`, with key ranges: **1 → 4, 2 → 4 and 3 → 4 keep every record** (the plans too) and make only the missing stores; the clip path opens 1, the long path 2, the plan path 3, and **none makes `shorts`**; on a database at 4 each of the three is refused (`VersionError`) and opens it as it is; a database at 5 is opened as it is; the rows, the update, removal by source leaving the other, the newer-schemaVersion rule, quota/io; **only `db.ts` and `shorts-repo.ts` name `openShortsDb`, and only `schema.ts` and `db.ts` name `SHORTS_STRUCTURE_VERSION`**. `shorts-store.test.ts` (3). **No existing test changed**; `plans-repo.test.ts`' own naming test (openers of 3) still holds. `flags-identity.spec.ts` untouched: the clip path still opens at 1 (above).
- TS §5: rows for `shorts-repo.test.ts`, `shorts-store.test.ts`; the existing `shorts-repo.ts` and `shorts-store.ts` rows describe them.

**Counts.** Vitest `src/persistence`, `src/state`, `continue-source`, `import-source`: 14 files, **247 passed** (+14). `tsc` (app and e2e) and ESLint on the touched files clean; `check-file-tree.mjs` ok. Gate: ok. Full Vitest, the workspace and `pnpm e2e`: the batch end's runs.

**Batch.** B5; pre-answers used: none needed for P256 (the batch's answers are in P257's and P258's entries). No real call, no spend.

**Open:** none. **Found, not fixed:** none.

## Entry 153 - 2026-11-27 - P257: the source's shorts survive clip actions

**What happened.** No clip action deletes the current source's shorts (F-11 A; D-581's three paths, independent of the flag); a new long video replaces them only after the gate says so. **DECLARED CHANGE** (`import-clip.ts`: the sweep, `dismissClip`, `importCancelled`, D-581).
- **Path 1, step 4's sweep:** `currentShorts()` (new `persistence/source-shorts.ts`) reads the clip records (the clip path's store, version 1) and, only if one is a short, the newest `sources` row; the records whose `short.sourceKey` is that source's id are kept. **With none, the sweep is today's, call for call** (`opfs.remove("clips")`, the four `clear()`s, `plansRepo.clear()` with `ai_plan`). With some, `sweepKeeping(keep)`: every other folder under `clips/` one by one (a leftover without a record too), `keepOnly(keep)` in clips, transcripts, edits and plans, then the render cache cleared (D-40). Shorts of a source that is no longer the newest go as any clip does.
- **Path 2, `dismissClip()` on a short** (`clipStore.short`): the session is closed as today, **the folder is kept**. Going back to the list is the page's (P262/P264 build the list). On a clip: today's behaviour.
- **Path 3, `importCancelled()`:** with shorts on the device only the clip's own folder and record go (`clipsRepo.remove`); with none, today's `clipsRepo.clear()`.
- **The replace (founder, B5 Q4: "The gate's Start"):** `dropSource` sets `replaces: { count, since }` (the source's `createdAt`) in the source store when the current source has shorts; `SourceGate` shows `shorts.replace` above Start; **nothing is removed before Start** (as today). Start runs `removeReplacedShorts` before `sources.removeAll()`, then clears the line. A failure there does not stop the new video (the next clip import's sweep keeps only the current source's shorts).
- **`cancelSource`** removes the source's shorts too (D-415's "nothing of it is left"), then the source.
- **The shorts store (founder, B5 Q5: "Only when shorts exist"):** `removeBySource` runs only when one of the source's shorts' clips is on the device (it was made by a director build, so the database is already at 4); P258 adds `rows: FEATURES.director`.
- **Repositories, additive:** `clipsRepo.all/remove/keepOnly`; `remove`/`keepOnly` in `transcript-repo.ts`, `edits-repo.ts`, `plans-repo.ts`. **`cancel-job.ts`: `releaseClipIfOpen(ids)`** (the use-case every use-case may import, TS §7): when the clip on the page is one of the shorts being removed, the page lets go of it and its session closes **before** their files go. *As read (P257):* `import-source.test.ts` mocks `./run-source-pipeline` with one export, so the replace removal lives in `source-shorts.ts` and the release is passed in; **no existing test changed**.
- **Copy (B5 Q6):** new `copy/shorts.ts` (`shortsCopy.replace(count, since)`: "This replaces your {count} shorts from {date}.", the day as "26 Nov", en-GB; `shortsCopy.empty`, the plan's words).
- **Tooscut (TS §53.4; `video-frame-loader.ts` `disposeLoader`, `disposeAll` only; ideas, no code):** a manager releases one asset's decoder and forgets it, or releases all and also clears the pending loads, so a load in flight cannot bring a disposed asset back. **Adopted as Offcut's own rule:** before a source's shorts' files are removed, whatever reads them (the open short's render session) is released first, by id, and the page lets go of it at once; the source job's own reads are stopped by its abort before `cancelSource` removes anything. Not adopted: a loader cache (Offcut has one session at a time). Posters and the queue do not exist yet (P259-P261); their release joins the same path then.
- **Tests (new):** `import-clip.test.ts` (10): each path with shorts and without; **without, every removing call is today's, in today's order (spied)**, with one read (the clip records) before; with every flag off a short survives. `replace-source.test.ts` (7): the gate's line, and none without shorts; Start removing each short's folder and rows, then the list's rows, then the old source, with **the open short's session closed first**; another clip on the page untouched; a cancel with and without shorts. `copy/shorts.test.ts` (2).
- TS §5 rows: `source-shorts.ts`, `copy/shorts.ts` (+ test), `import-clip.test.ts`, `replace-source.test.ts`.

**Counts.** Vitest `usecases`, `persistence`, `state`, `ui/components`, `copy`: 40 files, **655 passed** (+19); `import-source.test.ts`, `run-source-pipeline.test.ts`, `start-export.test.ts` unchanged and green. `tsc` (app and e2e), ESLint on the touched files, `check-file-tree.mjs`: clean. Gate: ok. **`cancel.spec.ts` (`pnpm e2e --grep cancel`): covered by the batch end's full `pnpm e2e` (B5 Q7), cited in P258's entry.**

**Batch.** B5; pre-answers used: Q4 ("The gate's Start"), Q5 ("Only when shorts exist"), Q6 ("New shorts.ts + long.ts"), Q7 ("pnpm e2e once at the end"). No real call, no spend.

**Open:** none. **Found, not fixed:** the plan's `shorts.replace` reads "your 1 shorts" for one short; the words are CP 3's to approve (kept exactly).

## Entry 154 - 2026-11-27 - P258: the directing stage

**What happened.** After `transcribed`, with `director` on and a job started at the gate, the job chooses its shorts and keeps them; every failure kind ends with a list; a source a V6.1-era job left at `transcribed` never directs by itself (D-600).
- **`config/features.ts` (DECLARED CHANGE):** `director` (default false) in `FeatureFlags`, `DEFAULTS` and `featureFlags`; **a build with `director` on and `cuts` off stops** ("director needs cuts", thrown where an unknown name throws, D-588). Additive lines only. `build:e2e:flags` unchanged (P267 adds it).
- **F-13, `features.test.ts`' all-flags literals** (plan §2.8 row P258): before, the `DEFAULTS` literal `{ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: false, opus_audio: false }`; after, the same with `, director: false` before `}`. Each of the five multi-line literals (two in "turns flags on and off by name", one each in the V6.2, V6.3 and V6.4 `opus_audio` cases) gains one line `director: false,` after `opus_audio: …,`. Nothing else in the file changed; a new case proves the rule (alone, with every other flag, with `cuts` off by name; `cuts,director` builds; off by name is today's).
- **The source machine (DECLARED CHANGE):** states `directing`, `copying_parts`, `preparing_shorts`, `shorts_ready`; events `direct` (only from `transcribed`), `directed`, `no_shorts` (directing → shorts_ready), `parts_copied`, `prepared`, `pause`/`fail`/`cancel` from each working state, `continue_directing|copying|preparing` from `paused`, `restore_directing|preparing|shorts_ready` from `idle` and `restore_copying` → `awaiting_file` (copying needs the file, D-582), `copy_again` and `keep_copied` (D-601) from `awaiting_file`, `retry_directing|copying|preparing` from `failed`; `shorts_ready` only `reset`.
- **F-13 added by the founder (B5 Q1: "Add it to F-13"), `source-machine.test.ts`:** before, the states literal `["awaiting_file", "cancelled", "extracting_audio", "failed", "gated", "idle", "paused", "probing", "rejected", "transcribed", "transcribing"]`; after, the same eleven (one per line) and `"directing", "copying_parts", "preparing_shorts", "shorts_ready"`. `EVENTS` gains the 17 V6.4 events after `"reset"`; `LEGAL` gains 27 pairs after `["failed", "reset", "idle"]`. Every V6.1 row, the refused-pair test and "names the pairs that must never happen" unchanged; a new `describe` names the V6.4 pairs that must never happen (direct from anywhere but `transcribed`, the file asked for only for copying, the stages' order). Plan §2.8 gains the row.
- **Events (B5 Q2: "New stateless entry"):** `sourceEvents({ transcript })` in `RenderWorkerApi` and `render.worker.ts` (DECLARED CHANGE, additive): the detector with a neutral prosody (every `energy_z`, `pitch_z` 0; D-576 as read), **never writing into an open clip session** as `detect` does. No WASM change.
- **`usecases/direct-source.ts` (new):** `sourceSilence` → `sourceEvents` (a failure → no events; the rules still pick by energy) → **`shortsFor` (D-595's switch inside; this file sends nothing itself, a test reads its text)** → `validateShorts` (top-up, S-10); a model plan the check refuses → the rules' list, checked, as `invalid` → the source's earlier rows removed, rows "queued" (`shortId` = the spec's id, `clipId` from `newClipId`), stage `directed` (or `shorts_ready` with none), the shorts store filled. A cancel meanwhile writes nothing.
- **`run-source-pipeline.ts`:** after `transcribed`, `direct` only when `FEATURES.director` and the job's record carries the mark; `directing` runs without the file (the master from the store or `getMaster`), then `directed` (on to `copying_parts`, P259) or `no_shorts`. `cancelSource` also stops the three Director stages, removes the shorts' rows (`rows: FEATURES.director`) and clears the list. **Without the flag the job ends at `transcribed` exactly as today** (test).
- **The mark (B5 Q3: "Optional record field"):** `SourceRecord.direct?: true`, written at Start in a director build (`import-source.ts`) and by "Make shorts from it". `continue-source.ts`: a reload with the flag on directs a marked transcribed source at once, restores `directed` → `awaiting_file`, `parts_copied` → `preparing_shorts`, `shorts_ready` → the list (rows from the shorts store); with the flag off, any later stage shows the transcript (the kill switch); a failure while directing continues to `directing`. **`makeShortsFrom()` (D-600):** "Make shorts from it" (`long.makeShorts`) on the transcript screen (`SourceTranscript.tsx`, shown in `LongPage.tsx`, director builds only); the gate's allowance line before it is P266's.
- **`LongPage.tsx` (DECLARED CHANGE):** the three working stages as one line (`long.stage.directing` "Choosing shorts", `copying` "Keeping the chosen parts", `preparing` "Preparing shorts {done} of {total}", plan §13's words, B5 Q6) with Start over; `shorts_ready` with no short shows `shorts.empty`.
- **ESLint boundaries:** `direct-source.ts` → `request-shorts.ts` (`shortsFor`, `ShortsFallback`; D-595) and → `import-clip.ts` (`newClipId` only; D-59), `run-source-pipeline.ts` → `direct-source.ts` (D-600), each commented. No rule disabled.
- **Tests:** `direct-source.test.ts` (new, 15): the call order; each of the eight fallbacks ends with rows; the refused model plan; the empty list; no file (only the id reaches the worker) and a run again removes earlier rows first; the unreadable profile; a cancel writes nothing; no request of its own. **`run-source-pipeline.test.ts` gains 18 cases** (its fakes gain the Director's entries, `sourceSilence`, `getMaster`, `get`, a `director` switch; its seven V6.1 cases unchanged): D-600 without the flag (exactly today), with it, an unmarked job, the button, a reload in `directing` without the file; **every failure kind ends in a usable list** (eight fallbacks, a refused plan, failed events, the switch read from the plan store, no short → `shorts.empty`, the unreadable profile → Continue → a list, a cancel). `render.worker.test.ts` +1 (`sourceEvents` = `detect` with zeros; an open clip's detection untouched). `features.test.ts` +1, `source-machine.test.ts` +3 and 27 `LEGAL` rows.
- TS §5 rows: `direct-source.ts` (+ test). Plan D-600 gains an *As built (P258)* note.

**Counts (the batch end).** Full Vitest **1,008 passed (61 files)** (B4's end: 909 / 55; B5 +99). Keyed `pnpm build:e2e` ok. `pnpm e2e` **59 passed** (the `non-media` project). **`cancel.spec.ts` on the keyed build's `media` project (`pnpm e2e:media cancel.spec.ts`): 5 passed** (import, model, pipeline, export and timeout cancels), with the 2 setup cases. *Correction to Entry 153:* `pnpm e2e` runs only the `non-media` project, so P257's `cancel.spec.ts` acceptance is met by this media run, not by the full `pnpm e2e`. No Rust crate was touched in B5, so no cargo run (the workspace stands at B4's 1,440 / 0 / 5). `tsc` (app and e2e), ESLint on the touched files, `check-file-tree.mjs`: clean. Gate: ok. `route-long.spec.ts` and `long-resume.spec.ts` are flags-build suites (two builds, P267's DC-24), not run here.

**Batch.** B5; pre-answers used: Q1 ("Add it to F-13"), Q2 ("New stateless entry"), Q3 ("Optional record field"), Q5 (rows with the flag), Q6 ("New shorts.ts + long.ts"), Q7 ("pnpm e2e once at the end"); from B4: `/shorts` thinking off (unchanged here), the rules at real sentence edges (unchanged). No real call, no spend.

**Open:** until P259 copies the parts, a directed job waits at `copying_parts` (only a director build reaches it, and none exists yet). P266 adds the allowance line before "Make shorts from it". Nothing pauses `directing` yet (it takes at most the 110 s client limit); its `pause` and `continue_directing` are in the machine for P259-P261. **Found, not fixed:** none.

## Entry 155 - 2026-11-27 - P259: copying the parts

**What happened.** After the directing stage, every short's parts are copied from the long video while the file is in hand; after a reload the same file is asked for; the disk is checked first (D-593); a copy that fails is that short's failure only (D-603); "Continue with the shorts already kept" goes on without the file (D-601).
- **`usecases/copy-short-parts.ts` (new, D-583, A-21):** `copyShortParts(spec, file, clipId, { run, signal, onInfo? })` is V6.3's `copyParts` taken out of `prepare-short.ts` **without its clip-store calls**: `shortClipInfo` → `planPartFiles` → one `remuxRange` per span → `clipsRepo.put` with `short.sourceKey` (a `SourceId` for a long source's short, which the sweep keeps). A source that cannot be read is returned as its `SourceFailed` value. The stage: `copySourceShorts(record, file, signal)` checks the room, then copies each row still "queued" in list order, marking it "copied", or "failed" with `E_SOURCE_PART_COPY` (a copy refused by the worker, `E_MUX`, a full disk, or a sound it cannot read); `E_SOURCE_READ` (the file moved or changed) stops the stage with what was copied kept. `keepCopiedOnly(sourceId)` (D-601) removes the uncopied rows (`shorts-repo.ts` `removeRow`, new, additive) and whatever of their parts a stopped copy left; with none copied it does nothing.
- **The disk check (D-593):** `copyRoomBytes` = for each short, its `planPartFiles` spans × the source's bytes per ms (`sourceBytes / duration`), + 3 × 4 B × 48 × its length (the sum of its parts), + 2 MB for posters. Under it: **the source fails with `B_STORAGE_LOW` and the amount in `failure.detail`** (the founder's N2 Q2, "Failed, B_STORAGE_LOW"); the long page's card shows V6.1's gate line under the title "There is not enough room on this device" (`copy/long.ts` `longStorageLowTitle`, a CP 3 question); Continue checks again (`retry_copying`, then `copy_again` with the file in hand, or the file asked for).
- **`prepare-short.ts` (DECLARED CHANGE, the split of D-583):** `copyParts` now calls `copyShortParts` and keeps `clipStore.accepted` / `processing` in its `onInfo`, so the clip store moves at the same point as before; a `SourceFailed` is thrown as before (`sourceFailure`). `restartShort` reads the master by `sourceClip` only when the record has one. **`prepare-short.test.ts` unchanged and green (14).** 434 → 414 lines.
- **`schema.ts` (D-583, the founder's N2 Q3, "Make it optional"):** `ShortRecord.sourceClip?: ClipId` (absent on a long source's short); the old comment kept, one line added; gate `ALLOW` pattern with its D-number.
- **`run-source-pipeline.ts`:** after `directed`, `copy()`: the file in hand → `copySourceShorts`; no file, or the file no longer readable → `fail` + `retry_copying` (`awaiting_file`); then `parts_copied` written and sent (on to `preparing_shorts`, P260). `cancelSource` also cancels the media worker in `copying_parts`.
- **`continue-source.ts`:** `dropSameFile` sends **`copy_again`** when the source's stage is `directed` (the same-file check, size + hash prefix, unchanged; another file is V6.1's "This is a different file"); **`continueWithKept()`** (D-601) drops the uncopied rows, writes `parts_copied`, sends `keep_copied`; Continue after a copying failure checks again.
- **`E_SOURCE_PART_COPY` (D-603, DECLARED CHANGE):** `offcut-types` `SourceErrorCode::SourcePartCopy`; `pnpm gen:types` (diff: the union and `SOURCE_ERROR_CODES` gain the code, nothing else). Copy in `longErrors`: title **"One short could not be kept"** (the founder's N2 Q1), the plan's body, no action. `check-copy-codes.mjs`: SOURCE_ERROR_CODES 4 of 4. `ERROR_CODES == 29` unchanged.
- **F-13 (B4 Q11), quoted:** `lib.rs` before `"export const SOURCE_ERROR_CODES = [\n  \"E_SOURCE_READ\",\n  \"E_SOURCE_AUDIO\",\n  \"E_SHORTS_QUOTA\",\n] as const;"`, after the same with `\n  \"E_SOURCE_PART_COPY\",` before `\n]`; `source.rs` before `"\"E_SOURCE_READ\" | \"E_SOURCE_AUDIO\" | \"E_SHORTS_QUOTA\""`, after `… | \"E_SOURCE_PART_COPY\""`.
- **F-13 (the founder's N2 Q13, "Add to F-13; assertions follow"), `run-source-pipeline.test.ts`' P258 director cases:** before, seven lines `expect(useSourceStore.getState().status).toBe("copying_parts");`; after, `.toBe("preparing_shorts");` (the job now copies with the file the page holds and goes on). **Decided overnight (reversible), under Q13:** the gate case's `expect(fake.updates.at(-1)).toEqual({ stage: "directed" });` becomes `expect(fake.updates).toContainEqual({ stage: "directed" });` (the last stage written is now `parts_copied`; the case still proves `directed` was written). Its fakes gain `remuxRange`, `planPartFiles`, `shortClipInfo`, `updateState`, `removeRow` and a `clips-repo` mock. Every V6.1 case unchanged. Plan §2.8 gains the row.
- **ESLint:** `copy-short-parts.ts` → `pipeline-steps.ts` (`answered`, `goOn`, `Run`); `prepare-short.ts`, `run-source-pipeline.ts` → `copy-short-parts.ts`; `continue-source.ts` → `copy-short-parts.ts` (`keepCopiedOnly`); `copy-short-parts.ts` mints `DurMs` once (`durationOf`); each commented with D-583/D-601. TS §5 rows and the TS §7 edge note.

**Tooscut (P259: `workers/audio-render.worker.ts` `getNeededSourceRegions`' merge, re-read).** It merges all needed ranges of one source into one hull. Ours: within one short `planPartFiles` merges overlapping or touching spans (not the hull across gaps); **across shorts not adopted** (TS §44.8): shorts that share source time each copy it into their own part files, so deleting a short or removing a part never touches another; the room is counted by D-593. `tooscut-study.md` gains the re-read line.

**Tests.** `copy-short-parts.test.ts` (new, 11): the calls in order and **no clip-store call** (the store's state object unchanged); the record keyed by the source, no `sourceClip`, the record's prefix used; `onInfo` before any copy; a source failure returns its value, no record; D-593's amount exactly; list order and rows already copied skipped; too little room copies nothing; a failed copy on that short only (thrown `E_MUX`, `E_SOURCE_AUDIO`); a file no longer readable; a cancel between shorts; D-601 with and without copied rows. `run-source-pipeline.test.ts` gains 5 (copied with the file; `B_STORAGE_LOW` then Continue copies; unreadable → `awaiting_file`, a different file refused, the same file `copy_again`; no file after a reload → `awaiting_file`; D-601 refused with none copied, then goes on).

**Counts.** Vitest `usecases/`, `persistence/`, `state/`, `copy/`: **718 passed (38 files)**; `ui/`: 19 passed (5 files); `offcut-types` 158 passed; `assembly_readers.rs` 3 passed (frozen, unchanged); **`stitched.spec.ts` on a keyed `pnpm build:e2e:flags` (`pnpm e2e:media:flags stitched.spec.ts`): **1 passed** (with the 2 setup cases; 2.1 min)**. Both typechecks, ESLint, `check-copy-codes`, `check-file-tree` ok; gate ok.

**Batch.** N2 (overnight); pre-answers used: Q1 (title), Q2 (`B_STORAGE_LOW`), Q3 (`sourceClip?`), Q13 (F-13 for the P258 cases); from B5: Q1 (machine events unchanged: `copy_again`, `keep_copied`, `retry_copying` used as built), Q3 (`direct`), Q5 (rows), Q6 (copy files); B4 Q11 (`E_SOURCE_PART_COPY` in both literals). No real call, no spend.

**Open:** P260 prepares from `preparing_shorts` (a run reaching it today holds the wake lock until the page settles). The card that shows a row's `E_SOURCE_PART_COPY` and "Continue with the shorts already kept" is P263's. **Found, not fixed:** `tooscut-study.md`'s earlier "V6.4" line said a part file shared by shorts is copied once; the re-read line corrects it (TS §44.8).

## Entry 156 - 2026-11-27 - P260: preparing shorts

**What happened.** Once every short's parts are copied, each copied short becomes ready in list order, one at a time, without the file, sending no clip event and showing no notice; a failure stays on its card with Try again; opening a short pauses the queue after the short being prepared (F-5 A).
- **D-598 `background` (DECLARED CHANGE, `pipeline-steps.ts`, `choose-plan.ts`):** `processPrepared(…, o: PreparedOptions = {})` with `PreparedOptions = { background?: boolean }`; with it, `stage_timing` (`detect_scene`) and `pipeline_done` are not sent, and `choosePlan(…, o)` returns its plan before `planFellBack` and `plan_result` (the plan is still stored: opening asks for nothing, D-469). **Without the option every call, event and notice is today's** (`pipeline-options.test.ts`: `["plan_result", "stage_timing", "pipeline_done"]` and the `unavailable` notice; the background run's worker calls equal the clip run's).
- **`prepare-short.ts` (D-583):** `prepareCopied(clipId, o)` is `restartShort`'s path generalised: the clip store holds the short (`importing`, from `begin`) → `markShort`, `accepted`, `processing` → `runShort(copiedOf)`, returning `ready | failed (code) | rejected | cancelled`. `copiedOf` reads the record and the master: by `sourceClip` (V6.3) or, with none, the long source's master transcript from the sources store when `sourceKey` is the newest source's id (D-415: one source). The background option runs through `runShort` and `fromParts`: no `stage_timing` (`audio_chain`), no `clip_rejected`, no `client_error` (`failureShown`), and `processPrepared` gets it (a clip's run calls it with its four arguments, as before). `restartShort` calls `copiedOf` (unchanged behaviour). **`cutsOn()` not changed** (D-588). 414 → 477 lines (under 700; D-583's split keeps it well within the limit).
- **`usecases/prepare-shorts.ts` (new, D-584):** `prepareShorts(sourceId, signal, whileOpen?)`: until no row is "copied" or "preparing" (a reload resumes from the first not ready): row "preparing" → `begin` → `prepareCopied(…, { background: true })` → (P261's `whileOpen`, while the session is open) → **`closeSession`, the audio worker's `release`, the clip store emptied** → row "ready", or "failed" with the code (`REJECT_NO_SPEECH` for too few words); a cancel puts the row back to "copied". `pauseShorts()` (F-5 A: resolves when the short being prepared has finished), `allowShorts()`, `retryShort(shortId)` ("failed" → "copied"), `shortsRunning()`. A clip at work at a boundary pauses it too. Queue state in the shorts store (`running`, `paused`, `done`). **F-5 C not built** (the founder's N2 Q5).
- **`run-source-pipeline.ts`:** after `parts_copied`, `prepare()`: the queue; "paused" leaves the source `preparing_shorts` and lets go of the screen; "done" writes `shorts_ready` and sends `prepared`. `resumeShorts()` ("Back to all shorts", P262; Try again) runs the job on from `preparing_shorts`, or a pass once `shorts_ready`; `retryShortAt(shortId)`. `cancelSource` in `preparing_shorts` also cancels the clip pipeline's job (`cancelJob("pipeline")`). `continue-source.ts`: a reload in `parts_copied` prepares at once, without the file.
- **The analytics event (the founder's N2 Q4, "Send nothing; P266 wires it"):** `source_stage_timing { stage: preparing_shorts }` is not sent yet; open for P266.
- **F-13 (the founder's N2 Q13), `run-source-pipeline.test.ts`:** before, eleven lines `expect(useSourceStore.getState().status).toBe("preparing_shorts");` (P258's seven, P259's four); after, `.toBe("shorts_ready");`. **Decided overnight (reversible), under Q13:** P259's two `expect(fake.updates.at(-1)).toEqual({ stage: "parts_copied" });` become `expect(fake.updates).toContainEqual({ stage: "parts_copied" });` (the last stage written is now `shorts_ready`). New fake members: `./prepare-shorts` mocked (`fake.queue`, `fake.queueCalls`), `listBySource`, `newest`. Plan §2.8's row says so. **`prepare-short.test.ts` (14) and `run-pipeline.test.ts` unchanged and green.**
- **ESLint:** `run-source-pipeline.ts` → `prepare-shorts.ts`; `prepare-shorts.ts` → `prepare-short.ts` (`prepareCopied` only), commented with D-584/D-598. TS §5 rows (4) and the TS §7 note.

**Tooscut (P260: `workers/audio-render.worker.ts`, the loop after `waitForAck`).** One chunk rendered, posted, and the next only once acknowledged; a cancel rejects the wait. **Adopted as the queue's shape:** one short prepared, let go of, then the next; the boundary is where a pause or a cancel is read. Ours differs: the acknowledgement is the short's own end, not a page message; a cancel aborts the short through the clip pipeline's job, and its row goes back to "copied". `tooscut-study.md` gains the line.

**Tests.** `prepare-shorts.test.ts` (new, 7): list order, one at a time, background, `closeSession` + `release` between two, the clip store empty after; a failure in the third leaves the others ready; F-5 A pause mid-queue waits for the current short, then Back goes on; a clip at work pauses it; a reload resumes from the first not ready; Try again; a cancel. `prepare-copied.test.ts` (new, 6): the master from the sources store, nothing copied; background: no event and `processPrepared` told so; without the option today's `stage_timing` and four arguments; a failure with its code, no `client_error`; too few words; the wrong clip refused. `pipeline-options.test.ts` (new, 3). `run-source-pipeline.test.ts` gains 5 (prepared to `shorts_ready`; paused then `resumeShorts`; a reload in `parts_copied`; Try again after the list; a cancel while preparing).

**Counts.** Vitest `usecases/`, `persistence/`, `state/`, `copy/`, `ui/`: **758 passed (46 files)**. Both typechecks, ESLint, `check-copy-codes`, `check-file-tree` ok; gate ok. No Rust change.

**Batch.** N2 (overnight); pre-answers used: Q4 (no analytics event), Q5 (F-5 A only), Q13 (F-13). No real call, no spend.

**Open:** `source_stage_timing { stage: preparing_shorts }` (P266). P261 passes the poster as `whileOpen`; P262's `open-short.ts` calls `pauseShorts` and `resumeShorts`. The card's Try again (`retryShortAt`) is P263's UI. **Found, not fixed:** none.

## Entry 157 - 2026-11-27 - P261: posters

**What happened.** Each ready short has a small poster, drawn as the export draws (captions and hook title), at its first spoken word plus 0.5 s, 360 px wide, JPEG 0.8, in `sources/<sourceId>/thumbs/<shortId>.jpg` (D-586).
- **`drawPoster({ atMs, width })` (render worker, `protocol.ts` additive member, `render.worker.ts` handler; DECLARED CHANGE as `protocol.ts`' additive members):** in `render/preview-job.ts` beside `styleThumbnails`, following its drawing: the frame at the program time (`frameTime`, `source_at`, `frameAtBlocking`), **a canvas of its own** at `width` (even) × the preview's shape (360 × 640 for a 1080 × 1920 short), the session's scene at that profile, `render_frame`; **no restore step** (no preview canvas exists while the queue prepares; the queue closes the session next). The WebGPU canvas is read with `transferToImageBitmap` (as `styleThumbnails` reads it), drawn on a 2D `OffscreenCanvas`, then **`convertToBlob({ type: "image/jpeg", quality: 0.8 })`**: the plan's encoding, through a 2D canvas because a WebGPU canvas's own `convertToBlob` is not what `styleThumbnails` proves. No scene → `WorkerFailure("E_INTERNAL", "NoScene")`.
- **`opfs.ts` (the founder's N2 Q6, "Add opfs.paths helper"):** `paths.sourceThumb(sourceId, shortId)` → `sources/<id>/thumbs/<shortId>.jpg` (TS §43.4) and `writePoster(path, jpeg)`, additive. A source's removal (cancel, replace, D-415) removes its `thumbs/` with its folder.
- **`usecases/short-poster.ts` (new):** `posterAtMs(transcript, timeMap)`: the first word's `start_ms` + `POSTER_LEAD_MS` (500) through `programAt` (the short's map: a cut start moves it), within the program (one frame before its end); no word → the lead. `drawShortPoster(row)`: only for the short the clip store holds `ready` (its session open), `pool.render.drawPoster({ atMs, width: POSTER_WIDTH })` (360), then `opfs.writePoster`, giving `{ posterPath }`; a cancelled draw gives nothing.
- **The order (D-586's "before the session closes"):** `run-source-pipeline.ts` passes `drawShortPoster` to `prepareShorts` as `whileOpen` (and in `resumeShorts`); the queue calls it after `prepareCopied` is ready and **before `closeSession`**, and the row's "ready" carries the `posterPath`. A poster that fails leaves the short ready without one (the card shows none).
- **ESLint:** `run-source-pipeline.ts` → `short-poster.ts` (`drawShortPoster` only), commented with D-586. TS §5 rows (3) and the TS §7 note.

**Tooscut (P261: `workers/compositor.worker.ts` and `workers/compositor-api.ts`, `captureThumbnail`).** It renders a frame to pixels, puts them on a full-size 2D canvas, scales down on a second and encodes JPEG at 0.7; the API refuses when not ready. **Adopted:** render, scale and encode in the worker, so only a small JPEG crosses to the page. Ours differs: the program frame is drawn at the poster's size directly (no full-size read-back, no aspect drift), one 2D canvas to JPEG at 0.8, our time (first spoken word + 0.5 s), our frame with captions and hook title. `tooscut-study.md` gains the line.

**Tests.** `workers/render/poster.test.ts` (new, 3; a fake session and canvases): the calls in order (`source_at`, the frame, `attach_canvas` 360 × 640, `set_scene` at that profile with the scene's edit, `render_frame`, bitmap, 2D draw, `convertToBlob`, bitmap closed), JPEG at 0.8; one canvas attached, no restore; no scene draws nothing. `short-poster.test.ts` (new, 4): the time on an identity map and on a map that cuts the first second; no word, the end clamp; drawn at 1,700 ms and 360 wide, then written to `sources/s1/thumbs/2.jpg`; nothing for another clip or a cancelled draw. `prepare-shorts.test.ts` gains 1: the poster while the session is open (clip `ready`), before `closeSession`, its path on the row; a failed poster leaves the row ready without one. **WebGPU drawing itself is proven in P268's spec** (posters present, A-15).

**Counts.** Vitest `usecases/`, `workers/`, `persistence/`, `state/`: **867 passed (54 files)**. Both typechecks, ESLint, `check-file-tree` ok; gate ok. No Rust change.

**Batch.** N2 (overnight); pre-answers used: Q6 (the path helper). No real call, no spend.

**Open:** the card shows the poster (P263). Posters are redrawn when V6.5 frames a short (§22). **Found, not fixed:** none.

## Entry 158 - 2026-11-27 - P262: open a short; push 3

**What happened.** A prepared short opens in the editor without redoing its work, and "Back to all shorts" releases everything and lets the queue go on (D-585, §12, F-5 A). Then the workspace, full Vitest and push 3.
- **`processPrepared`'s `opened: true` (DECLARED CHANGE, `pipeline-steps.ts`, D-585):** `PreparedOptions = { background?, opened? }`. Opened: **no writes** (`opfs.writeAudio` `out48`, `writeLevel` `lvl48`, `writeProgram` `prog48`, `transcriptRepo.put`, `editsRepo.put`), **no clip events** (`stage_timing`, `pipeline_done`, and the plan's `plan_result` / fallback notice, as a background run), and **no plan request**: `choose-plan.ts`' new `storedPlanOnly(clipId)` gives the stored plan with the AI switch on (as `startPlan` finds one; checked as a stored plan is), the rules plan with it off or none kept; nothing is re-put. Everything else runs as a clip's (prosody on the adopted voice, the cuts' profile and map, the scene, `takeLevel`, the program in memory, `ready`). **Without the option: today's run** (`pipeline-options.test.ts`' first cases unchanged; a new case proves `opened` sends no event and keeps no plan).
- **`usecases/open-short.ts` (new):** `openShort(shortId)` (a "ready" row only): `pauseShorts()` (F-5 A: after the short being prepared) → let go of any clip (a run still processing cancelled first; preview paused; `closeSession`; audio `release`; clip store emptied) → `begin`, `markShort`, `accepted` (its stored `ClipInfo`), **`restoreEdit` (the stored edit; new, additive in `clip-store.ts`)**, `processing` → `opfs.readAudio` and, with `motion`, `readLevel` → **`adoptVoice({ out48, lvl48? })`** (transferred) → `processPrepared(…, short media, { opened: true })`. The shorts store's `open` is the short. A failure is the clip's as any run's (`failed`, reported once, `client_error`, D-153). `backToShorts()`: let go of the clip, `open` null, `resumeShorts()` (P260).
- **The switch rule (D-585):** with the AI switch off, the stored plan is not even read: the rules plan, as a clip would show (test).
- **ESLint:** `open-short.ts` → `pipeline-steps.ts` (`answered`, `failureOf`, `processPrepared`, `releaseAudio`, `Run`), → `prepare-shorts.ts` (`pauseShorts`), → `run-source-pipeline.ts` (`resumeShorts`), commented with D-585/F-5. TS §5 rows (2), the TS §7 note.

**Tooscut (P262: `render-engine/src/video-frame-loader.ts` `disposeLoader`, re-read).** Disposing a loader releases it and forgets it; `disposeAll` also forgets loads in flight. **Adopted as the checklist** of Back to all shorts and of opening a short over another: preview paused, session closed (its part-file readers and frames with it), audio released, clip store emptied, and a run still processing cancelled first: Offcut's answer to the edge the study noted (a load in flight bringing a disposed asset back). `tooscut-study.md` gains the line.

**Tests.** `open-short.test.ts` (new, 6; fake workers, the real steps 11 to 14 with `ai_plan` and `motion` on): the calls in order (queue paused, preview paused, session closed, audio released, `readAudio`, `readLevel`, `adoptVoice`, then the run), ready, a short, `open` set, the stored edit used; **`lvl48` given back by `takeLevel`** (and `null` without a stored one); **no `runChain`, no plan request, nothing written, no clip event** with the stored plan; the switch off reads no stored plan; a short not ready is left alone; **Back to all shorts:** preview paused, session closed, audio released, queue resumed, editor empty. `pipeline-options.test.ts` gains 1 (its `runSteps` helper's option type widened to take `opened`). **The real equality (plan, `TimeMap`, `prog48` hash before and after opening) is P268's spec, with real workers (A-8, A-15).**

**Counts.** `cargo test --workspace` (`.env` loaded, Postgres on 9000): **1,440 passed, 0 failed, 5 ignored** (B4's figure: N2 changed two `offcut-types` literals and added no Rust test). Full Vitest: **1,060 passed (68 files)** (B5's end: 1,008 / 61; N2 +52). Both typechecks, ESLint, `check-file-tree`, `check-copy-codes` ok; gate ok.

**Push 3** (`git push origin v6.4-build`, carrying B4, B5 and N2's P259-P262): the CI read is in Entry 159 (P263), which follows the push; run ids and results there and in the batch report.

**Batch.** N2 (overnight); pre-answers used: Q7 (a red CI that is not known issue 11 → P262b if small), Q8 (a flake re-run once). No real call, no spend.

**Open:** the editor's "Back to all shorts" button and the list's Open are P263's UI. **Found, not fixed:** none.

## Entry 159 - 2026-11-27 - P263: the shorts page and card; CP 3 (answer pending)

**What happened.** The list a person sees (§1.3 steps 3-5): the stage's line while the parts are copied and the shorts prepared, the cards as they come, then "Your shorts"; each card with its poster, title, length, parts, reason, "Picked without AI" for the rules' picks, Keep, Delete or Restore, Open; the editor's "Back to all shorts"; D-601's button while the file is asked for. **CP 3's package is built; the founder's answer is pending** (changes become `P263a`, first in B6).
- **Copy (plan §13's drafts, exact; B5 Q6's files):** `copy/shorts.ts` `title`, `count` (singular "1 short from your video"), `card.{length, parts (singular "1 part"), rules, open, keep, delete, restore, preparing, failed, retry}`, `back`, `paused`; `copy/long.ts` `stage.copyingNote`, `continueKept`. The singulars are the two places the drafts' "{n} parts" / "{count} shorts" would read wrong; asked at CP 3.
- **`ui/pages/ShortsPage.tsx` (new; TS §5's row is under `pages/`):** `pageLines(status, rows, queue)` (pure): copying → "Keeping the chosen parts" + "Keep this tab open"; preparing → "Preparing shorts N of M" + "Keep this tab open" + **the file's note from the end of copying** (A-35, PS L3) + the paused line while a short is open (F-5 A); ready → "Your shorts" and the count of shorts not deleted. The list of `ShortCard`s; Open waits for `openShort` (the queue pauses at its boundary first), then goes to `/app`; Start over cancels while working, clears once ready.
- **`ui/components/ShortCard.tsx` (new) + `ui/styles/shorts.module.css` (new):** `cardView(row)` (pure): length to the second from the parts, parts, rules tag, phase (queued/copied/preparing → "Preparing…"), failure words (**`E_SOURCE_PART_COPY` → the plan's `long.error.partCopy` body and no Try again**; any other → "This short could not be prepared." + Try again via `retryShortAt`), Open only for a ready short not deleted. Keep is the `Switch` primitive (its checked state for screen readers, no new string); Delete → Restore (dashed outline, dimmed poster). The poster through `short-poster.ts`' new `posterUrl(path)` (an object URL from the OPFS file, revoked when the card goes); `prepare-shorts.ts`' new `markShortRow(shortId, { kept?, deleted? })`.
- **`LongPage.tsx` (DECLARED CHANGE, as P258's):** `directing` keeps its one-line card (now with "Keep this tab open"); `copying_parts`, `preparing_shorts` and `shorts_ready` with rows show `ShortsPage` (**the list replaces the transcript screen with `director` on**); the announcement says the stage. **`SourceProgress.tsx`:** in `awaiting_file`, with `director` on and at least one short copied, **"Continue with the shorts already kept"** (D-601) beside Cancel. "Make shorts from it" (D-600) stays on the transcript screen (P258).
- **"Back to all shorts" (the founder's N2 Q11, "Editor top bar, P263"):** `TopBar.tsx` shows it in place of Start over when the clip on screen is a short opened from the list (`director`, the shorts store's `open`): it goes to the long page and calls `backToShorts()`. `longPath` passes from `routes.tsx` (`ROUTES.long`) through `EditorPage` and `EditorLayout` (optional prop; without it, today's bar).
- **Tests:** `ui/components/short-card.test.ts` (new, 11): the card's lines for ready, one part and a rules' pick, each preparing state, a failed short, a part copy that failed, deleted and kept; the page's lines while copying, preparing and paused, and ready with the count of shorts not deleted. TS §5 rows (3).

**CP 3 (D-556's format, A-37; the founder's N2 Q9 and Q12).** `C:\Users\Mayan\v6.4-review\cp3\`: 18 captures (9 screens at 1280 × 800 and 390 × 844), `facts.json`, `README.md`. Made with a local, uncommitted capture build (`director`, `cuts` on, keyed, `dist-zz/`, deleted afterwards) and a `zz-cp3` Playwright driver on the fake API (the 12-minute fixture's fake transcription, a fake Director answer of three shorts on its first minute); the zz files were moved to `n2-kit/zz/` before the gate. **No real call, no spend.** Facts: **axe 0 (serious and critical) on all 9 screens at both widths** (the deleted card failed `color-contrast` at 60 % opacity and was fixed before the package: dashed outline, dimmed poster only); 3 cards, 3 posters drawn; choosing at 16.6 s, preparing 21.3 s, ready 24.7 s; copying (about 1 s) not caught on screen; a reload during copying staged through IndexedDB (stage `directed`, one row "queued") shows the file asked for with D-601's button, and Continue goes on with the 2 copied shorts. The fake answer's first title ("3,000 hours of editing by hand") was replaced by the check's opening-words title: "3,000" is not said that way (the digit rule, as designed; a quality-drill matter). **20 questions, 1 A/B** (the file's note: the plan's "After this, the original file is no longer needed." or "Your original video file is no longer needed."; recommended B). **CP 3's answer (list part): pending.**

**Push 3's CI read (P262's push, `40ebc78..1f3b403`):** CI run **45990740986: success** (changes ok; `ci` 28 m 3 s; `e2e-media / media` 36 m 48 s; deploy-api and deploy-web skipped, a branch). Not known issue 11; no re-run. N2's pre-answer Q7 (a red run → `P262b`) was not needed.

**Counts (the batch end).** Full Vitest **1,071 passed (69 files)** (B5's end: 1,008 / 61; N2 +63). Rust: P262's `cargo test --workspace` (`.env` loaded, Postgres on 9000) **1,440 passed, 0 failed, 5 ignored**, nothing in Rust after it (N2 touched `offcut-types` only, in P259: 158 passed). Keyed `pnpm build:e2e` ok; **`pnpm e2e` 59 passed** (`non-media`); **`pnpm e2e:media cancel.spec.ts` 7 passed** (5 cancels + 2 setup; the source paths changed); `stitched.spec.ts` on the keyed flags build 1 passed (P259). Both typechecks, ESLint, `check-file-tree`, `check-copy-codes` ok; gate ok.

**Batch.** N2 (overnight); pre-answers used: Q9 (the capture build and driver), Q10 (`ShortsPage` + `ShortCard`), Q11 (Back in the editor's bar), Q12 (CP 3's scope); B5 Q6 (the copy files). No real call, no spend.

**Open:** CP 3's answer → `P263a`. P264 adds the parts list; P265 export; P266 the gate's allowance line and the analytics events (incl. `source_stage_timing { preparing_shorts }`, N2 Q4); P267 `director` in `build:e2e:flags`; P268 the WebGPU proof (posters present, an opened short equal to its preparation). **Found, not fixed:** `.gitignore` covers `web/dist/` and `web/dist-flags/` only, so a `dist-zz/` capture build shows as untracked (deleted here); a later prompt may widen it to `web/dist*/` (not changed: not in N2's scope).

## Entry 160 - 2026-11-27 - P263a: CP 3's answer

**What happened.** The founder answered CP 3's list part on 2026-11-27, verbatim: **"yes for all recomendations ok"**. Read as: every recommended answer in `C:\Users\Mayan\v6.4-review\cp3\README.md` stands, so **CP 3's answer (list part): yes for all recommendations; Q4 B**.
- **Q4 (the one A/B, the file's note):** B. `copy/long.ts` `longCopy.stage.copyingNote` was "After this, the original file is no longer needed." (the plan's §13 draft) and is now **"Your original video file is no longer needed."** `ShortsPage.tsx`' doc comment on the line quotes the new words. Plan §13's `long.stage.copyingNote` row gains an *As answered (CP 3, 2026-11-27, Q4 B)* note with the new words; the draft is kept.
- **Unchanged (the other 19 answers, yes as captured):** "Choosing shorts"; "Keep this tab open" until preparing ends; "Preparing shorts N of M"; "Preparing…"; "Your shorts"; "N shorts from your video" / "1 short from your video"; "17 s · 1 part"; the poster left on a computer and above on a phone; Open + Delete on one row with Keep as a switch under them; the dashed deleted card with Restore; the count leaves out deleted shorts; "Back to all shorts" in the editor's bar in place of Start over; "Continue with the shorts already kept"; V6.1's "Drop the same video to continue…" also during copying; "Picked without AI"; "This short could not be prepared." + "Try again"; the part-copy text with no Try again; "Preparing the rest when you go back to all shorts."; "There is not enough room on this device".
- **Tests:** none changed. `short-card.test.ts` reads the string through `messages.long.stage.copyingNote` (`git grep copyingNote`: `copy/long.ts`, `ShortsPage.tsx` only), so it follows the copy. Vitest `src/ui/components/short-card.test.ts src/copy` green; ESLint and `tsc` on the touched files ok.
- Plan §5: row 263 now reads `263 ✓` (was `263 ✓ (CP 3 answer pending)`).

**Batch.** B6 (day); pre-answers used: CP 3's answer (the founder's B6 message: "Q4 = B … all other strings stay as drafted"). No real call, no spend. Nothing pushed (push 4 is P268's, B7).

**Counts.** No count falls: Vitest as Entry 159 (1,071 / 69 files; the touched files re-run green); Rust untouched (1,440 / 0 / 5, P262). Gate ok.

**Open:** CP 3's parts part (P264, live in B6). **Found, not fixed:** none.

## Entry 161 - 2026-11-27 - P264: the parts list; removing a part as an edit

**What happened.** A short's parts can be removed and restored instantly, with captions, cuts and undo intact (D-587, F-10 A). A removal is an edit that the time map applies: no transcript is rebased and no word index moves.
- **`EditState.part_removals` (DECLARED CHANGE; `edit.rs`, additive):** `BTreeSet<u32>` of part indexes in the short's assembly (play order), `#[serde(default, skip_serializing_if = "BTreeSet::is_empty")]`, `#[ts(optional)]`. Tests: **a V5 edit and a V6.3 edit (restore + filler switch) serialize, so hash and cache, unchanged**; a removal round-trips sorted and empty is left out; the TS field is `part_removals?: Array<number>`. Threaded through `scene_api.rs`' `EditInput` with `serde(default)` (additive lines). `pnpm gen:types`: `domain.ts` gains the field and one doc line, nothing else.
- **`timemap::build_with_removals` (new; the founder's B6 Q1: a child module `offcut-plan/src/timemap/removals.rs`, so `timemap.rs` only gains `mod` + `pub use` and `CutKind::Part`; `build`, `BuildInput` and their tests untouched, no `BuildInput` literal changed).** Each removed part (touching parts as one removal) has its edges snapped on the 30 fps program grid **searching from the join toward the removed part** (up to `CUT_SNAP` into its first or last word, as `snap_word` reaches into a filler), then the kept side within `CUT_SNAP`, with the kept words' clearance; the first point quiet over the whole fade, else **the quietest allowed one (B6 Q3)**, so a removal never ends `NoQuietJoin`. A plan cut overlapping a removed part is dropped; the other cuts are placed exactly as `build` places them. Removing every part removes nothing. `removed_parts(assembly, indexes, duration)` gives the spans from `Assembly::joins`. *As built (differs from the plan's signature `&[Span]`):* `&[RemovedPart { index, span }]`, because the applied entry needs the part's index.
- **How a removal is reported (the founder's B6 Q9, a stop during P264):** the program audio (`cutsProgram` → `assembleCuts` only with applied cuts) and `set_scene`'s length check both read the map's applied list, so a removed part is an applied cut of **`kind: "part"`, key `part:<index>`**: `CutKind::Part` (additive), `CutKey::part(n)` and `part:N` read by `CutKey`'s check (one added line; every old key reads as before; `cut_key.rs` gains a case), the TS `AppliedCut` kind union gains `"part"` (`protocol.ts`: **gate ALLOW pattern, D-587**; `load-render.ts`). Audio, length check, export and cache work unchanged.
- **`build_time_map`'s WASM input (B6 Q2: in `cuts_api.rs`, 395 counted lines):** optional `removedParts: { assembly, parts }`; with parts, `build_with_removals`, else `build` as V6.3. Test: part 1 of a three-part short is applied as `part:1`, the pauses touching it drop, the map lasts the clip less it; an empty list gives V6.3's map exactly. `scene_api.rs` test: a `part` cut counts in the length check and not in the pauses.
- **Web:** `state/short-parts.ts` (pure: `partSpans`, `partRows` with the word edits, `removedOf`, `removedPartsOf`, `insideRemoved`); the clip store keeps the short's `assembly` beside its cuts; `pipeline-steps.ts` (both `buildTimeMap` calls) and `review-update.ts` (`mapFor`; `cutsDiffer` also compares `part_removals`, so undo/redo rebuild) pass `removedParts`. **`usecases/edit-parts.ts`** (`withPartRemovals`, `canRemovePart`, `removePart`, `restorePart`; at least one part kept) through `review-update.ts` (ESLint edge added with D-587, as `edit-cuts.ts`'). **`ui/components/PartsList.tsx` at the top of the Cuts tab (the founder's B6 Q10, a stop: the prompt's `CutsSection` is V4's empty placeholder in the Visuals tab)**, shorts only: time, role and length, first words, Remove part / Restore part, the last part's reason. The cuts list leaves out part rows and kept cuts inside a removed part; its count leaves out parts. **"What we changed" counts removed parts** (`summaryRows(s, partsRemoved)`; the export store records the exported edit's count; `start-export.ts` two calls gain the argument): `ChangeSummary` is not changed (a new field would change `summary.rs`' full test literals, not on F-13).
- **Tests:** `tests/timemap_removals.rs` (new, 7): **every part of every fixture short is removable and none ends `NoQuietJoin`** (25 parts × fillers on/off: the 12-minute fixture's first loop with its real word times, synthetic talks at normal, tight (60 ms pauses) and slow pace), the part's words gone, kept words clear, edges quiet, length = clip less applied; restoring gives `build`'s map; cuts before the part as `build` places them; touching parts; a cut inside a part dropped and a restore kept; a noisy room (B6 Q3). `edit.rs` +2, `cut_key.rs` +1, `cuts_api.rs` +1, `scene_api.rs` +1. Vitest: `edit-parts.test.ts` (new, 8), `short-parts.test.ts` (new, 4), `parts-list.test.ts` (new, 4), `cuts-list.test.ts` +1, `change-summary.test.ts` +1. TS §5 rows (7) and the edge line.
- **Frozen, unchanged:** `timemap_identity.rs`, `timemap_build.rs`, `heard_cuts.rs`, `program_identity.rs`, every snapshot; no existing assertion changed.

**Tooscut** (`render-engine/src/clip-operations.ts`, `linkClips` only). It names a relation by the clips' string ids and returns a new array with both clips' `linkedClipId` set. **Adopted:** a change is a new value, never a mutation (ours: a new `EditState` per removal, through the one update rule). **Not adopted:** ids or link fields on the items: a short's assembly is fixed, so a part is named by its index in it, and the removal lives in the edit, not on the part (D-587).

**CP 3 (parts part; D-556's format, A-37; B6 Q4).** `C:\Users\Mayan\v6.4-review\cp3\parts\`: 8 captures (the list with multi-part cards, the parts list, a part removed, the last part kept; 1280 × 800 and 390 × 844), `facts-parts.json`, `README.md`. A local, uncommitted capture build (`director`, `cuts` on, keyed, `dist-zz/`, deleted before the gate) and a `zz-cp3p` driver on the fake API with a fake Director answer of two three-part shorts on the 12-minute fixture's first loop (moved to `b6-kit/zz/`). **No real call, no spend.** Facts: **axe 0 on every screen at both widths**, no page error; removing the Body part changed its row in **63 ms** and the program in **186 ms** (21.0 s → 13.6 s); two parts removed → 6.2 s; two undos → 21.0 s; Restore part puts a part back. **The capture build found a bug the fixtures had missed:** a removed part's applied span was clipped to the part's raw edges, so when an edge snapped onto the kept side (within `CUT_SNAP`) the length check refused the map (`E_INTERNAL`); now the first part reports from the snapped start and the last to the snapped end (new test `edges_moved_to_the_kept_side_are_counted_in_full`, red before the fix). **The frozen `timemap_build.rs`' `from_segments_is_called_only_by_build` caught a second constructor call** in the child module: the map is now made by a private `kept_map` appended to `timemap.rs` (additive), which stays the one caller; the frozen test is unchanged and green. **The founder's answer, live: all five recommended**: "Parts" + "N of M playing" yes; the row "Hook · 7 s" + first words and the role words (Hook, Setup, Body, Payoff, Call to action, Whole video) yes; "Remove part" / "Restore part" / "Removed" yes; "A short keeps at least one part." yes; **"What we changed": A** ("Removed 1 part, shortened 2 pauses: 18.3 s in all"). Plan §13's `shorts.parts.*` rows stand as drafted; the new words are in `copy/shorts.ts`.

**Batch.** B6 (day); pre-answers used: B6 Q1 (child module), Q2 (`cuts_api.rs`), Q3 (quietest point), Q4 (fake answer, $0); asked during the prompt: Q9 (the `part` cut), Q10 (the Cuts tab). No real call, no spend.

**Counts.** `cargo test -p offcut-types -p offcut-plan -p offcut-wasm-render`: **374 passed, 0 failed, 1 ignored** (`timemap_removals.rs` 7; `timemap_build.rs` 12, unchanged). Vitest in the touched folders (`src/usecases src/state src/ui src/workers src/wasm src/copy`): **885 passed (62 files)**; the full run is at the batch end. Both typechecks, ESLint on the touched files, `check-file-tree` ok; `pnpm build:wasm` ok; gate ok.

**Open:** P265 (export kept shorts) next. **Found, not fixed:** none.

## Entry 162 - 2026-11-27 - P265: export kept shorts; the folder or a click per short

**What happened.** The kept shorts export one after another, counted with one confirm, delivered without Chrome's multiple-download prompt, with one export on disk at a time (D-589, D-590, F-6 A, AQ-6).
- **`start-export.ts` gains a `deliver` option (D-590; DECLARED CHANGE; 620 → 644 lines):** `startExport(clipId, { lastConfirmed?, deliver? })`, `export type Deliver = (file: File) => Promise<void>`; `renderAndDeliver` and `deliverStored` hand the file over through `handOverFile`, which is today's anchor (`deliver`, C-10) when none is given, and otherwise awaits the batch's function, so the export is `done` only once the file was delivered and the next export's sweep of `exports/` comes after it (D-40). Every other line of the path is as it was; `export-creator.spec.ts` and `export-free.spec.ts` unchanged and green (below). `start-export.test.ts` +2: a miss and a hit hand their file to `deliver` in the anchor's place; the 98 cases before unchanged.
- **`platform/save-folder.ts` (new):** `canChooseFolder`, `chooseFolder()` (`showDirectoryPicker`, mode `readwrite`, feature-detected; a cancel or refusal (`DOMException`) is no folder; a narrow local `Window` type: no `any`, no `!`, no `@ts-ignore`), `saveInto(folder, name, file)` (a failed write is aborted, so nothing half-written stays). No dependency.
- **`usecases/export-delivery.ts` (new):** `batchName(at, n)` = `offcut-<yyyymmdd-hhmm>-<n>.mp4` (local time, never the source's name); `intoFolder`; `afterClick` (holds the file until `downloadWaiting()`, called in the "Download short n of m" click: a user gesture, so no multiple-downloads prompt).
- **`usecases/export-shorts.ts` (new; TS §5's planned row):** `keptShorts` (kept, ready, not deleted, list order), `beginExport`, `confirmExport`, `closeExport`, `retryFailed`, `exportingShorts`. Per short: `openShort` → `startExport(clipId, { lastConfirmed, deliver })` → the next opens in its place; at the end `backToShorts()` (the queue goes on, F-5 A). **Free: one confirm for the batch** (`shorts.export.confirmFree`) passed to every export as `lastConfirmed`, so `confirm_last` never stalls it (A-9); **more kept shorts than exports left: the first ones, the rest skipped** (B6 Q5), and the gate's own upgrade prompt shows (`setGate("upgrade")`, `upgrade_prompt` shown, as `passGate` does); the count running out under the batch stops it there. **The folder is asked for in the click that starts the batch** (B6 Q6: after the Free confirm, in its click); cancelled, refused or no picker → a click per short. A short that fails (to open or to export) is recorded and the next starts; **"Try again" exports only the failed ones** (B6 Q7). The batch's state is `ShortsState.exporting` (`ExportBatch`, `shorts-store.ts`, additive). ESLint edges `export-shorts` → `open-short`, `start-export`, `export-delivery` (D-589, D-590), with the TS §5 edge line.
- **`ui/components/ExportShortsBar.tsx` (new), on `ShortsPage` above the list:** the button with the count, the Free line, the confirm (V6's `GateDialog`, its "Export it" / "Not now"), the status line ("Choose a folder…", "Exporting short n of m"), "Download short n of m", the summary with "Saved in “folder”", Try again, Close and the upgrade prompt. While a batch runs, Open and Start over do nothing (the batch has the shorts).
- **Copy (`copy/shorts.ts` `export.*`):** plan §13's drafts exactly (`button`, `free` with "1 export" singular, `folder`, `confirmFree`, `download`, `summary` with ", n failed"), and two lines the plan has no words for, asked live: `progress` "Exporting short n of m", `savedIn` "Saved in “folder”".
- **Tests:** `export-shorts.test.ts` (new, 10): list order; the click per short (the next export starts only after the click); **one export on disk at a time**; the folder (asked in the start's click, files numbered 1-3) and the folder cancelled; Free's one confirm as `lastConfirmed` with **no `confirm_last` stall**; more kept than left (skipped + upgrade); the count reaching 0 under the batch; Not now; a failure skipped and Try again on the failed only. `export-delivery.test.ts` (new, 3), `save-folder.test.ts` (new, 5), `export-shorts-bar.test.ts` (new, 2). TS §5 rows (7) and the edge line.
- `export_done.from_short` comes with P266 (not here).

**Tooscut** (`render-engine/docs/DESIGN.md` "Key Design Decisions", "Backpressure management" only). Tooscut streams its export straight into a `FileSystemWritableFileStream` of a file the user chose, with the encoder and chunk queues capped. **Adopted:** writing into a place the person chose, through the browser's writable stream (`saveInto`), so a batch never meets the multiple-downloads prompt. **Not adopted:** streaming the render itself into the person's file: our export already streams to OPFS (the render cache, one export on disk, a cancel that leaves nothing), and the finished file is written once into the folder; the encoder backpressure is our export worker's since V5, unchanged.

**The export strings, live (B6 Q8).** `C:\Users\Mayan\v6.4-review\cp3\export\`: 18 captures (9 screens at 1280 × 800 and 390 × 844), `facts-export.json`, `README.md`; the capture build (`director`, `cuts`, keyed, `dist-zz/`, deleted) and a `zz-cp3e` driver with fake Free (3 left, 1 left) and Creator sessions; the folder picker stubbed in the page (cancelled on Free; on Creator a folder of the origin's private storage, so the folder write is real). **No real call, no spend.** Facts: Free 3 left: one confirm, then each export waited for its click (5.8 s, 12.6 s), downloads `offcut-20261127-2323-1.mp4` and `-2.mp4`; Free 1 left: 1 exported, 1 skipped, the upgrade prompt shown; Creator: both written into the folder (17.2 MB, 19.6 MB), "Saved in “zz-shorts”". **Axe 0 on all 9 screens** (the confirm read once its fade-in had ended: read mid-fade, its button label blended to 4.17:1). **The founder's answer, live: all four "Yes (Recommended)"**: the bar and the Free line; the confirm (title, line, "Export it" / "Not now"); "Choose a folder for your shorts", "Exporting short 1 of 2", "Download short 1 of 2"; the summary lines, "Saved in “folder”", Try again and the upgrade prompt.

**Batch.** B6 (day); pre-answers used: B6 Q5 (Free batch over the count), Q6 (picker on Export), Q7 (Try again), Q8 (strings live). No real call, no spend.

**Counts (the batch end, runner §4, once, with P265 in the tree).** `cargo test --workspace` (`.env` loaded, Postgres on 9000; B6 touched three crates): **1,452 passed, 0 failed, 5 ignored** (N2: 1,440; +12). Full Vitest **1,111 passed (76 files)** (N2's end: 1,071 / 69; +40). Keyed `pnpm build:e2e` ok. **`pnpm e2e` (non-media): 58 passed, 1 failed**: `landing.spec.ts` L-6 ("every clip loads from the asset host under the isolation headers, and plays"): a landing clip's `readyState` stayed 0 for its 20 s, twice (re-run once with `--workers=1`, N2 Q8). **Not B6's:** B6 changed no landing, config, CSP or header file (`git diff fabbc8d`), and the external asset host answered slowly from this machine at that time (a 1 KB range: 2.2 s to the first byte, 41 s in all). **The founder (B6, asked at the batch end): "Record and commit"**; L-6 runs again in B7's batch end and in push 4's CI. **`pnpm e2e:media export-creator.spec.ts export-free.spec.ts cancel.spec.ts`: 37 passed** (the two frozen export specs unchanged and green, P265's acceptance; cancel as N2). Both typechecks, ESLint, `check-file-tree` ok; gate ok.

**Open:** P266 (the gate's allowance line, analytics incl. `export_done.from_short` and `source_stage_timing { preparing_shorts }`), P267 (`director` in `build:e2e:flags`), P268 (the WebGPU proof, push 4). **Found, not fixed:** the editor at 390 px squeezes the preview into a narrow column beside the side panel (seen in CP 3's `06-open-short-390` and the parts captures; pre-existing, approved at CP 3); `.gitignore` covers `web/dist/` and `web/dist-flags/` only (N2's note, still open).

## Entry 163 - 2026-11-28 - P266: the gate's allowance and the analytics

**What happened.** The month's long video is said before the work, a Free user with none left chooses, and the Director's events exist (D-591, D-592, D-595, D-598, D-600, F-12 A).
- **The gate's line (D-591; the founder's B7 Q1-Q3).** `request-shorts.ts` `gateAllowance(sourceHashPrefix, duration, switchOn)`: the AI switch (or `ai_plan`) off → the switch's line, no request (D-595, `reasonNotToAsk` as `/shorts`); signed out or offline → no line; otherwise one `POST /shorts/allowance` (the hash and the length, never words), raced against `GATE_ALLOWANCE_WAIT_MS` 15 s: `{left} left`, counted, none; Creator, an error or no answer → no line, Start still works and `/shorts` decides. `import-source.ts` reads it once the gate is `ready` (a director build; kept only while the same video is at the gate; cleared at Start); `continue-source.ts` `readMakeShortsAllowance()` reads it for "Make shorts from it" (D-600), shown above the button, one click directs. `source-store.ts` gains `allowance: AllowanceLine | null` (additive). `ui/components/AllowanceLine.tsx` (new): the line, and at none left V6's two checkout offers (`startCheckout`, placement `limit_reached`; no new words) with "Pick shorts without AI" where Start was: it starts the job, whose `/shorts` is never asked (the allowance says none → the rules' list, `quota`), every card "Picked without AI". `SourceGate.tsx`, `SourceTranscript.tsx` use it. Copy `shortsCopy.gate.*`: plan §13's five strings word for word.
- **Analytics (D-592; B7 Q5-Q8).** `analytics.rs`: four events after `plan_result` (`long_source_accepted`, `source_stage_timing`, `director_result`, `short_action`) and seven prop enums (`LongDurationBucket`, `ResolutionBucket`, `SourceTimingStage`, `MsBucket`, `DirectorOutcome`, `ShortActionKind` = TS §45.9's five, `PartsBucket`); `codec` is `VideoCodec`, `director_result.source` `PlanResultSource`, `dropped_by_reason` a map of `DropShortReason` (gains `PartialOrd, Ord`, additive). **DECLARED CHANGE:** `export_done.from_short: Option<bool>` (absent unless set: every earlier export reads and writes as before). Server: `within_bounds` caps `director_result`'s counts (10,000; drops 99); the generated union and `ANALYTICS_EVENT_DOCS` grow (`pnpm gen:types`; `api.ts` +29 lines, `domain.ts` 1 comment line). **Differences from the plan, recorded as "As built (P266)" under D-591 and D-592:** `short_action.style` is the short's `ShortStyle`, not the caption style (TS §50.2's creator memory counts kept, deleted and exported by `ShortStyle` from `short_action`); parts are counted by the spec's sentence ranges (one per part, `validate_shorts`); `source_stage_timing` carries TS §53.5's `resumed`.
- **Where each is sent.** `long_source_accepted` at the drop (`import-source.ts`); `source_stage_timing` for `directing` and `copying_parts` (`run-source-pipeline.ts`; `resumed` when the run began in that stage) and **`preparing_shorts` once per short from the queue** (`prepare-shorts.ts`; `resumed` for a short a reload left preparing; the background run still sends no clip event, D-598); `director_result` after the rows are kept (`direct-source.ts` `directorResult`, each drop count capped at 99 on the device too); `short_action` kept / deleted (`markShortRow`; taking either back sends nothing), opened (new `openShortFromList`, used by `ShortsPage`; the batch's own opens count as exported), part_deleted (`removePart`), exported (`export-shorts.ts`, per short exported); `export_done.from_short` through `startExport(…, { fromShort: true })` from `export-shorts.ts` only. `analytics/buckets.ts` (new): the buckets and `shortActionProps` (a row read back without its ranges counts as one part: analytics never throws, TS §11.3). The privacy table: four labels in `copy/messages.ts` and four descriptions; `export_done`'s description gains "and whether it was a short made from a long video". ESLint edge `import-source`, `continue-source` → `request-shorts` (`gateAllowance`), with its TS §5 line; TS §5 rows (4).
- **F-13 (plan §2.8; quoted).** `analytics.rs`: `const SAMPLES: [&str; 21] = [` → `const SAMPLES: [&str; 25] = [` (four samples added); `assert_eq!(table.len(), 21);` → `assert_eq!(table.len(), 28);` (seven rows added). **Added by the founder in B7:** `offcut-api-types/src/lib.rs` `typescript_declares_every_type_once` (Q4): `assert_eq!(names.len(), 53);` → `assert_eq!(names.len(), 60);`, `assert_eq!(docs.lines().count(), 21);` → `assert_eq!(docs.lines().count(), 25);`, the imports literal gains `"DropShortReason"`, `"ShortStyle"`, `"VideoCodec"`; `server/tests/analytics_allowlist.rs` (Q4, Q14): `one_of_each()` gains the four samples, `assert_eq!(stored.len(), 21);` → `assert_eq!(stored.len(), 25);`, `assert_eq!(bodies.len(), 23);` → `assert_eq!(bodies.len(), 27);`; `server/src/analytics/mod.rs` inline tests (Q13, asked when they stopped compiling): the two `ExportDone` literals gain `from_short: None,`. Every assertion otherwise unchanged. Gate ALLOW patterns (D-592) for the three removed `analytics.rs` lines.
- **Tests.** `request-shorts.test.ts` +9 (each allowance state, switch off and `ai_plan` off with no request, signed out / offline, error and throw, the 15 s wait aborted); `direct-source.test.ts` +12 (the result's shape, each fallback's outcome, refused → invalid with 0 shorts, nothing on a cancel or a failure, the 99 cap); `prepare-shorts.test.ts` +3; `run-source-pipeline.test.ts` +5 (the two stages' timings and `resumed`; none without the flag; the line above "Make shorts from it" read once and cleared by the click); `import-source.test.ts` +6; `export-shorts.test.ts` +2; `open-short.test.ts` +2; `edit-parts.test.ts` +1; `start-export.test.ts` +1 (`from_short` on a miss and a hit, absent otherwise: the V6.1 key list case unchanged); `buckets.test.ts` (new, 6), `allowance-line.test.ts` (new, 2); `analytics.rs` +2, `analytics_allowlist.rs` +1. No property holds text: `no_event_can_carry_text` and the server's free-text case cover the four events.

**No Tooscut** (the prompt names none). **No real call, no spend.**

**The gate strings, live (the runner's rule; B7's message item 3).** `C:\Users\Mayan\v6.4-review\b7-kit\gate\`: 14 captures (7 screens at 1280 × 800 and 390 × 844) and `facts.json`, from a capture build (`director` on, keyed, `dist-zz/`, deleted) and a `zz-p266` driver on the fake API with a fake allowance. Facts: 6/6 cases passed; **axe 0 on all 7 screens**; none left: Start replaced, then 5 shorts all "Picked without AI" and **0 `/shorts` requests**; the switch off: its line and no allowance read; Creator: no line; the privacy table 25 rows. **The founder, live: all six "Yes (Recommended)"**: the Free line; "already counted"; none left with V6's offers and "Pick shorts without AI"; the switch's line; the four new rows; `export_done`'s added clause.

**Batch.** B7 (day); pre-answers used: B7 Q1-Q8; asked during the day: Q13 (the server's two literals), Q14 (23 → 27).

**Counts.** `offcut-api-types` + `offcut-types`: 201 passed, 0 failed, 2 ignored; the server's analytics: 4 (lib) + 18 (`analytics_allowlist.rs`, +1) passed (`.env` loaded, Postgres on 9000). Full Vitest **1,160 passed (78 files)** (B6's end: 1,111 / 76; +49). `cargo fmt`, clippy (`offcut-api-types`, `offcut-types`, `offcut-api`, all targets), both typechecks, ESLint, `check-file-tree` ok; gate ok. `pnpm e2e` and the workspace run at B7's batch end (P268).

**Open:** P267, P268 (push 4); open item 26 (V6.1's own stages in `source_stage_timing`) stays open (B7 Q7). **Found, not fixed:** a short opened and exported from the editor (not the batch) sends no `from_short` (the prompt sends it from `export-shorts.ts`); `.gitignore` covers `web/dist/` and `web/dist-flags/` only.

## Entry 164 - 2026-11-28 - P267: resume at every stage; `director` in the flags build; DC-24

**What happened.** The flags-on build runs the Director, a reload at any of its stages goes on correctly, and the two V6.1 long specs stay proofs of V6.1's path (D-582, D-584, D-600, D-601, DC-24, A-12).
- **`directorOff()` (DC-24; DECLARED CHANGE, `dev-faults.ts`).** The development hook writes `DIRECTOR_OFF_KEY` in the tab's `sessionStorage` (`state/plan-store.ts`, beside DC-22's `cutsOff`: `setDirectorOff`, `directorOffInSession`, storage that cannot be read is "no"). `run-source-pipeline.ts`' `directs(record)` (now exported) reads it, only where `DEV_HOOKS` holds (a production build drops the read with the constant): at `transcribed`, and in `continue-source.ts`' `restoreSource` after a reload, so a job of such a tab ends at `transcribed` as V6.1's did, reloads included (A-12: a store in memory would be lost). `dev-hooks.ts` gains `directorOff`. **No `LongPage.tsx` change:** the hooks are on `/app/long` already (`EditorPage` installs them when `routes.tsx` loads it). `helpers/long-windows.ts` gains `directorOff(page)`, which calls the real hook the moment the page installs it, on every load.
- **`build:e2e:flags` gains `director`** (root `package.json`, DECLARED CHANGE): `OFFCUT_FEATURES_ON=long_video,high_res,ai_plan,motion,cuts,opus_audio,director`.
- **DC-24 (F-13; quoted; the founder's B7 Q15).** `route-long.spec.ts` and `long-resume.spec.ts` each gain exactly: `  directorOff,` in the existing import list from `./helpers/long-windows`, and `test.beforeEach(({ page }) => directorOff(page)); // DC-24 (P267): with director on, the job ends at transcribed, as V6.1's.` after `const copy = messages.long;`. Nothing else in either file changes. DC-24's row in TS §41.2; an "As built (P267)" note under the plan's DC-24 line.
- **`long-shorts-resume.spec.ts` (new; in `FLAG_SUITES`, an added entry; TS §5 row).** One job reloaded in each stage in turn (A-44), the fake Director answering three shorts of distinct passages (the first three of P268's six, kept by `validate_shorts` on the 12-minute talk; three, so the list is the Director's alone, S-10 topping a shorter list up to three): in `directing` (the answer after 8 s) it directs again from the stored master and then asks for the file to copy; in `copying_parts` (caught each frame) it asks for the file again, refuses another ("This is a different file…") and goes on with the same; in `preparing_shorts` (the first short still preparing) it goes on at once without the file to a list of three ready shorts; with the list shown, the same titles and the kept mark come back, with no `/shorts` request and no file asked. Its @no-gpu case: `directorOff()` called, a reload mid-transcribing, Continue: the job ends at `transcribed` with "Make shorts from it" and **no `/shorts` request**, the session's key still there.
- **Tests (Vitest).** `run-source-pipeline.test.ts` +3: a gate job of a director build ends at `transcribed` once the hook was called; a key written before a reload holds; unreadable storage is no hook.

**No Tooscut** (the prompt names none). **No real call, no spend.**

**The two-build suite (SAB 10).** Keyed `pnpm build:e2e` and `pnpm build:e2e:flags` (now with `director`), then `pnpm e2e:media:flags route-long.spec.ts long-resume.spec.ts long-shorts-resume.spec.ts flags-identity.spec.ts`: **21 of 22 passed** (with the 2 setup cases): `flags-identity` 3, `long-resume` 6, `route-long` 9 and the DC-24 case passed; the serial case failed only at its last count (3 cards where it expected 2: with a 2-short answer S-10 adds a rules short, as designed), after every reload had held. The spec now answers three Director shorts; `pnpm e2e:media:flags long-shorts-resume.spec.ts` on the same two builds: **4 passed** (2 setup, the serial case 37.3 s, the DC-24 case 24.3 s). **`flags-identity.spec.ts` (frozen) unchanged and green with `director` in the flags build**, as expected: a clip never reaches the Director.

**Batch.** B7 (day); pre-answers used: the runner's DC-24 note ("not asked": DEV_HOOKS reach); asked during the day: Q15 (DC-24's two lines).

**Counts.** Vitest of the touched folders (`run-source-pipeline.test.ts`, `state/`): 276 passed (11 files). No Rust changed. Full Vitest, `pnpm e2e` and the workspace run at B7's batch end (P268). Both typechecks, ESLint, `check-file-tree`, `check-copy-codes` ok; gate ok.

**Open:** P268 (push 4). **Found, not fixed:** none new.

## Entry 165 - 2026-11-28 - P268: long-to-shorts; push 4

**What happened.** The Director's whole path is proven end to end on the fixture, with the API up and down (D-585, D-589, D-591, D-595, A-8, A-15, A-44).
- **`helpers/shorts.ts` (new; TS §5 row).** The fake Director's answer for `long_12min.mp4`. **As asked (the founder's B7 Q16, Q9 being impossible):** the loop is 16 sentences, 127 words and about 58 s, and a short needs 15 s and 25 words, so six shorts with no sentence number shared would need at least 150 words; at most three fit. The six (A to F) take passages of loops 0 to 7, checked first through `validate_shorts` on the 12-minute talk with a temporary `zz_` Rust test built as `tests/shorts_rules.rs` builds it (kept out of the tree): **6 of 6 kept, 0 dropped, at most 47.8 % of their words shared** (S-6b drops at 60 %; a first draft lost E at 60.8 % against C and was changed), no two overlapping in time, **E and F stitched across loops (4 + 6, 5 + 7)**. Also `storedShorts`, `sourceSpansOf` (a short's kept spans through its parts to the long file's time), `readySnapshots`, `pickerCancels`, `expectPosters`.
- **`dev-hooks.ts` gains `readySnapshots()` (a development seam, as P238's `timeMap()`; no production path changes):** each time a clip is ready, or its map, plan or program changes while ready, its id, plan, map and the SHA-256 of its `prog48` (copied first), in order. It is how the spec reads the short as the queue prepared it, which nothing stores (D-585: opening writes nothing).
- **`long-to-shorts.spec.ts` (new; in `FLAG_SUITES`, an added entry; TS §5's planned row, now described).** Main case, one job (A-44), a Free session (10 exports) with one long video left: the gate's line "Free: 1 long video a month (1 left)" before Start; the list: six titles in order, every card ready, **every poster drawn and loaded** (A-15); two kept (A and the stitched E) and **exported by the batch** (Free's one confirm, the picker stubbed to cancel, so a click per short, B7 Q10): **each file's frame count is its own map's duration, and all 11 checks pass**, check 8 against an ffmpeg cut of the long file over the short's source spans; **opening equality:** E opened from the list, and every time it was ready (prepared by the queue, opened by the batch, opened now) its plan, `TimeMap` and `prog48` hash equal the prepared ones exactly (D-585, A-8, real workers); **a part removed** in the Cuts tab: the map shorter, and the editor's export at the shorter duration, 11 checks; back to the list, **a reload with no file in hand**: the list returns, nothing asks for the file, and B opens equal to its prepared snapshot. List cases: **`/shorts` down** (503): every card "Picked without AI"; **the AI switch off:** the gate's switch line, **no `/shorts` request reaches the fake** (D-595); **`long_12min_opus.mp4`** reaches the list of six.

**Tooscut** (`render-engine/tests/transition-videos.test.ts`, the fixture approach, re-read). Tooscut makes its fixtures inside the test (flat colour textures with a label, rendered into short videos), snapshots frames at known points of each case, and writes a video per case for a person to look at. **Adopted:** fixtures derived, never recorded (`gen_fixtures.sh`'s `long_12min.mp4` and its Opus twin, as P241's study says), and facts checked at known points: each export's frame count against its own map, the 11 checks against a reference cut from the same fixture, the opened short against its prepared snapshot. **Not adopted:** pixel snapshots of frames (our checks compare against a reference cut, not a stored picture) and encoding a container inside the test (our exports are the product's own, verified by `verify_mp4.py`).

**No real call, no spend.**

**Batch.** B7 (day); pre-answers used: B7 Q9 (as changed by Q16), Q10 (the picker cancelled), Q11 (the batch end is this pre-push run), Q12 (L-6); asked during the day: Q16 (the six shorts).

**Counts (B7's batch end = push 4's pre-run, runner §4, once, with P268 in the tree).** `cargo test --workspace` (`.env` loaded, Postgres on 9000; B7 touched `offcut-api-types`, `offcut-types` and the server): **1,455 passed, 0 failed, 5 ignored** (B6: 1,452; +3, P266). Full Vitest **1,163 passed (78 files)** (B6: 1,111 / 76; +49 in P266, +3 in P267). Keyed `pnpm build:e2e` and `pnpm build:e2e:flags`: ok. **`pnpm e2e` (non-media): 59 passed**, `landing.spec.ts` L-6 included: **green again** (B6's two failures were the external asset host's slowness, as recorded; nothing changed in the test or the page). **`pnpm e2e:media:flags route-long.spec.ts long-resume.spec.ts long-shorts-resume.spec.ts long-to-shorts.spec.ts`: 23 passed** (2 setup; `long-resume` 6, `long-shorts-resume` 2, `long-to-shorts` 4, `route-long` 9; 6.9 min).** Before it, `long-to-shorts.spec.ts` alone on a fresh flags build: 6 passed (2 setup; the main case 1.0 min, the three list cases 18-19 s). Both typechecks, ESLint, `check-file-tree` ok; gate ok.

**Push 4.** After this commit, `git push origin v6.4-build` from `1f3b403`: P263, P263a, P264, P265, P266, P267 and P268. Its CI run is read in B7's report and recorded in N3's first entry (as push 3's was in Entry 159). Known issue 11 handled per D-522 (one re-run, recorded).

**Open:** N3 (P269, the CP 4 package; P270 day 1). **Found, not fixed:** a short opened and exported from the editor sends no `from_short` (Entry 163); `.gitignore` covers `web/dist/` and `web/dist-flags/` only.

## Entry 166 - 2026-11-28 - P268b: push 4's CI read; the DC-24 case on a development machine

**Push 4's CI** (run 46071306930, `1f3b403..589120c`, P263 to P268): `changes` ok, **`ci` ok (26 min)**, **`e2e-media` failed (16 min)**: the media suites 26 passed and 1 skipped; media-flags 29 passed, 1 skipped, **1 failed twice** (its retry too): `long-shorts-resume.spec.ts`' DC-24 case, `page.evaluate: TypeError: Cannot read properties of undefined (reading 'directorOff')`. **Not known issue 11** (no crash): the case was tagged @no-gpu, so CI ran it, but CI's `web-dist-flags` (`ci.yml`, "Build the web app with the V6.1 flags on") is a **production-mode build with V6.2's flags** (`long_video,high_res,ai_plan,motion`): it has no development hooks and no `director`, so `window.__offcutDev` is absent and "Make shorts from it" could never show. `route-long.spec.ts` and `long-resume.spec.ts` passed there: with `director` off their jobs end at `transcribed` anyway, and `directorOff(page)`'s setter simply never fires. `landing.spec.ts` L-6 passed in `ci`'s `pnpm e2e`.

**The fix (in plan; the founder's rule for a red run that is not known issue 11: a small fix as `P268b`, one more push, both recorded).** The DC-24 case loses its @no-gpu tag (and `NO_GPU` its import): like the rest of `long-shorts-resume.spec.ts`, `long-to-shorts.spec.ts`, `stitched.spec.ts`, `cuts-list.spec.ts` and `opus-audio.spec.ts`, it runs on a development machine. The spec's header and the `FLAG_SUITES` comment say why. No assertion changes. `pnpm e2e:media:flags long-shorts-resume.spec.ts` on the batch end's builds: **4 passed** (2 setup; the serial case 35.3 s, the DC-24 case). Plan §5 gains the `268b` row.

**Batch.** B7 (day); the rule used: the founder's N2 Q7 / B7 message (a red CI run not known issue 11: diagnose; small in-plan fix as P268b, one more push). No real call, no spend.

**Counts.** As Entry 165's batch end (no source file changed since: only a test tag and two comments); this spec re-run as above; gate ok.

**Found, not fixed:** CI's flags-on build names V6.2's flags only, so no V6.3 or V6.4 flag suite (cuts, Opus, the Director) runs in CI; they run on the development machine before a merge (`ci.yml` lines 446-453; a `ci.yml` change is outside V6.4's declared changes). **Open:** push 4b's CI (read in B7's report and recorded in N3's first entry).

## Entry 167 - 2026-11-28 - P269: the real product on a real long video; CP 4 (answer pending)

**Push 4b's CI (recorded here, as Entry 166 said):** run **46076152369** on `6b0e9df` (`589120c..6b0e9df`): **success**; `ci` 26 m 1 s, `e2e-media` 25 m 49 s; no known issue 11; no re-run.

**What happened.** The founder's real product, end to end, on one of the founder's long videos, timed and measured (plan §16.1 TE-34, TE-35, TE-17; §18.2 CP 4; D-556). No source file changed: this prompt records readings and builds CP 4's package.
- **The run (N3 Q1, Q3):** `us-f1NNmiz547U` (Huberman Lab Essentials with Dr. Gina Poe, 29:48, 1080p H.264 + AAC, 510 MB, git-ignored `corpus/long/`). The keyed `build:e2e:flags` (`director`, `cuts`, `opus_audio`) in Chrome 158 behind the local proxy (4175 → the app on 4174, the real local API on 8080, a debug build at HEAD), Groq on its free tier, DeepSeek thinking off as shipped, the local Creator test account `n1-creator@offcut.test` (N1's). An out-of-repo Playwright driver (`~/v6.4-review/n3-kit/zz-n3.spec.ts`, copied in only while it ran, deleted) dropped the file, pressed Start, and each second read the stored stage, the screen's statuses and the short rows; then opened three shorts and exported five: **short 1 into a chosen folder** (a stand-in picker handing a real OPFS folder, so the product's own `saveInto` wrote it; N3 Q3), **shorts 2-5 with no folder** (the picker cancelled: one Download click per short, AQ-6).
- **TE-34:** from Start, audio 12.4 s, transcription 32.4 s (**0 s paused**: 5 of 28 window requests got Groq's 503 and were retried inside the client, no pause shown), the Director 6.2 s, copies 2.1 s, 10 shorts prepared in 50.4 s; **list ready, all prepared, 103.6 s = 3.48 s per minute of source** (about 2.6 min at 45 min). A short opens in 0.5 s; an export takes 20-44 s. **Pass** against PS §20.2A scaled.
- **TE-17:** 17 part files, **157.8 MB**, copied in **2.1 s**; prepared sound 257.4 MB beside them.
- **TE-35** (offcut-lab `analyze.py --source` on the five exports; each high finding checked against its waveform): 20 part edges and 5 joins; **1 clipped word confirmed** (short 4's join at 0:16.3 starts inside speech, source 17:03.2), **3 for the founder's ears** (CP 4 B, C, D), the rest false alarms (a repeated phrase confusing the matcher; an in-breath; the 500 ms ceiling on pause cuts in near-silence). Loudness steps at the joins 2.4, 1.4, 0.8, 2.8, 0.6 LU. Export durations equal their maps within a frame. Recorded in `experiments.md`; QT part edges measures the ≥ 40-edge line.
- **CP 4** (`C:\Users\Mayan\v6.4-review\cp4\README.md`): the facts, then 9 viewer questions (A-G, H1-H5, I) with recommended answers. The real folder picker is a one-minute live check in B8. **CP 4 answer pending** → `P269a…` first in B8.

**Tooscut** (`render-engine/tests/video-frame-loader.test.ts`, the two "performance" cases only): each timing is stated with its budget derived from the requirement (33 ms a frame for 30 fps), as average and maximum over repeated seeks. **Adopted:** every stage stated beside PS §20.2A's budget scaled to the source, and per minute of source. **Not adopted:** averaging over repeats: one 30-minute run is the reading (a repeat costs another free-tier hour of audio, AQ-8).

**Real calls and cost (F-9; N3 Q5's $1.00):** Groq 28 window requests (free tier); `/shorts` 1 call; `/plan` 10 calls (one per prepared short); DeepSeek **$0.038** (local ledger 290,773 → 328,827 micro-USD).

**Batch.** N3 (overnight); pre-answers used: Q1 (the video), Q3 (the stand-in picker), Q5 (the spend cap). As found: a first driver run hung reading the gate's allowance line (absent on Creator) before any audio was sent; the driver was fixed (no wait for an absent element) and re-run.

**Counts.** No source or test changed (docs only): as Entry 165's batch end, Rust workspace 1,455 / 0 / 5, Vitest 1,163 (78 files), `pnpm e2e` 59; gate ok.

**Found, not fixed (for CP 4 and QT):** card 2's title is a fragment of the speech ("And is this similar to the case with growth hormone where if"; B4's thinking-off titles); card 2 stitches 17:35 → 4:50 → 17:24; the hook title covers the eyes in 3 of 5 exports (centre crop of a landscape source, V6.5, A-38); short 5 has 0.6 s of frozen video at 0:00.1; two joins step over 2 LU where the speaker changes; Groq's 503s are absorbed silently (no "busy" pause shows, so a slow transcription is not explained to the person).

## Entry 168 - 2026-11-28 - P270 (day 1): TE-19 on the labelled set; CP 5 pending

**What happened.** TE-19's material for the founder's blind ratings (plan §16.1 TE-19, §18.2 CP 5; TS §53.1; PS E-13), all of it in one day: the per-account audio day held it (below). No source file changed.
- **The labelled set (N3 Q2):** the 10 AAC videos in the git-ignored `corpus/long/` (244 min); the 2 Opus videos stay for the QT Opus drill. **The marked moments: the founder's instruction of 2026-11-28 ("you do this"), changing F-7's "you mark postable moments":** the agent marked 6 per video (60 in all) in each `labels.json` (`{"start","end","note"}` + `marked_by`), from the master transcript **before either candidate's list was read**; for `us-f1NNmiz547U` the P269 list's titles had been seen first (stated in its `labels.json`). TE-19's verdict is unchanged: the founder's blind yes/no.
- **Transcripts:** N1's three reused; `us-f1NNmiz547U`'s from P269's run; six new through the real long path (an out-of-repo driver with the DC-24 `directorOff` hook so the page stops at the transcript), **at most 3 starts an hour** (one every 20 min, AQ-8): 25-46 s each, **0 "busy" pauses**. The day's audio: 9,700 s (2.7 h) of the account's 3 h; 130 window requests (125 answered, 5 × 503 retried), none refused.
- **The two candidates (F-8; N3 Q4):** per video `shorts_request_of` at HEAD (N1's `request.json` kept as `request-n1.json`), then **candidate 1, `POST /shorts` as shipped** (thinking off, through the local proxy and the real local API: the route's prompt, parse, retry, ledger), and **candidate 2, thinking on**: an out-of-repo test driver (`zz_n3_on.rs`, copied into `server/tests/` only while it ran, deleted) building the route's exact system message (`shorts_system_prompt`, `shorts_output_schema`, `deepseek::system_message`), user message (`shorts_user_message`), body with `thinking: enabled`, the route's one parse retry (`retry_note`), `deepseek::parse` and `parse_shorts`, with a 300 s limit and one transport retry; no repo or deployed setting changed. Both answers through `validate_shorts` with the rules' top-up (`zz_n3.rs` in `offcut-plan/tests/`, deleted).
- **Facts:** off 10/10 answered (3.6-6.0 s), 68 of 83 kept (12 too short, 2 overlap, 1 shared too much), median 30.8 s; **on 10/10 answered (45-90 s, all under the route's 100 s; B4 had 2 of 7)**, 79 of 80 kept, median 36.7 s; on a marked moment (≥ 50%, N3 Q7) 38.2% vs 38.0%. In `experiments.md` (TE-19).
- **CP 5** (`C:\Users\Mayan\v6.4-review\cp5\`, N3 Q6): `index.html`, 147 shorts, per video List A / List B in a seeded random order, per short its title, times, words, a Play of the local source part by part, Yes/No, kept in the browser, "Save answers" → `cp5-answers.json`; `README.md`. Checked in Chrome: Play seeks to the first part and plays; Yes marks and counts. The A/B key is sealed outside the review folder (`n3-kit/cp5-key.json`). **CP 5 pending** → rated live in B8 (P270b), then the tally (`n3-kit/tally.py`), the recommendation and the founder's decision.

**Real calls and cost (F-9; N3 Q5's $1.00):** Groq 102 window requests for the six new videos (free tier). `/shorts` thinking off: 10 calls, about $0.079 (ledger). Thinking on: 10 calls, **$0.247** (13-52 k input, 10-27 k output tokens; the driver's cost at the configured prices, not in the ledger). **N3's spend $0.364** (with P269's $0.038); V6.4's about $0.79 of $3.

**Batch.** N3 (overnight); pre-answers used: Q2 (the set), Q4 (the driver), Q5 (spend), Q6 (the page), Q7 (the overlap rule), Q8 (not needed: no budget hit). The founder's instruction on the moments, above.

**Counts.** No source or test changed: Rust workspace 1,455 / 0 / 5, Vitest 1,163 (78 files), `pnpm e2e` 59 (Entry 165's); gate ok.

**Open:** CP 5's ratings and the founder's choice of candidate (B8, P270b; a prompt change becomes `P270a` with its snapshots). Thinking on is slower (45-90 s against the route's 100 s limit) and about 3× the cost a call; its lists are fuller (8 of 8 kept in 9 of 10 videos).

## Entry 169 - 2026-11-28 - Spec v1.7: big emoji that stay (V6.6b part C) and the opening reveal (V6.6a)

**What happened.** After browsing CP 5 (N3), the founder said the shorts "look fine" but are a person talking under animated captions, less engaging than Submagic's, and named three things: B-roll that appears on a keyword, a first frame that opens with a blurred zoom, and emoji that "just flash once and disappear… they should be big". Checked against the plan: B-roll on a word is V6.8's (own clips and Pixabay, placed by the plan; TE-26 reads the stock's relevance); the other two were not planned. **The founder's decision of 2026-11-28, verbatim:** "Emoji: bigger images, a larger size, and staying on for the whole sentence. I'd do this in V6.6b part C, the kinetic captions part. Opening reveal: a blur-zoom into the hook, sized to the first 0.3–0.5 s, in V6.6a. add these to the plan docs".
- **TS §47.3, a new row "Big emoji that stay (v1.7)", V6.6b part C:** the emoji images re-derived from the same pinned source (Fluent Emoji 3D, MIT) at 512 px (was 160 px); `EmojiPlace::Big` at about 4.5 × the cap height (assumption), in the event zone clear of the face, the default place for model emoji; on screen from its word to the end of its sentence (1.5–4 s, assumption) with the `Pop`, an idle motion and a 150 ms exit; V-9 unchanged; embedded or fetched on first use is V6.6b's plan's choice (download size secondary, the founder's CP 2b rule).
- **TS §47.4, "The opening reveal (v1.7)", V6.6a:** a blur-zoom into the first frame over `REVEAL_MS` (300–500 ms; 400 ms assumed), blur to sharp and about 1.15 to 1.0 on an ease-out, the hook landing as it ends; only the picture moves (map, sound, duration unchanged); only those frames take the second path, every later frame byte-identical to the list without it; under the Enhance panel's "Motion" switch; V6.7's riser ends on it.
- **BP §8A.6a:** the demo line, the build line and an exit box (goldens at 0, 200, 400 ms; identity after `REVEAL_MS`; Motion off draws none; `REVEAL_MS` chosen by the founder on finished shorts at TE-29's panel). **BP §8A.6b:** part C's build and exit (big-emoji goldens; the size and hold chosen by the founder on finished shorts) and the demo line.
- **The founder's note for checkpoints that judge quality:** a verdict given from moments or text alone is "yeah good fine but nothing conclusive"; such checkpoints show finished shorts.

**Not changed:** V6.4's plan and prompts (no V6.4 scope added); PS (the finished look is already its scope, §47); no code, test or protected proof.

**Counts.** Docs only: Rust workspace 1,455 / 0 / 5, Vitest 1,163 (78 files), `pnpm e2e` 59 (Entry 165's); gate ok.

## Entry 170 - 2026-11-28 - P269a: CP 4's answer, short 4's join diagnosed, the real folder picker live

**What happened.** CP 4 answered (plan §18.2 CP 4; P269's Entry 167) and acted on. No source or test changed.
- **CP 4's answer (the founder, 2026-11-28: "yes for all recommendations")**, every recommended answer in `~/v6.4-review/cp4/README.md`: A **yes** (short 4, `export-click-3`, 0:16: a cut-off syllable as the second part starts); B **yes** ("And" starts cleanly); C **no** (no stray tail before "That thumb drive…"); D **no** ("wakefulness" not cut short); E **no** (short 2's three parts, 17:35 → 4:50 → 17:24, no longer mean what the speakers meant); F **no** (no volume jump at the speaker change, 2.8 and 2.4 LU); G **yes** (the hook title over the guest's eyes is a bother); H post as it is: 1 yes, 2 no, 3 yes, 4 no, 5 yes; I post first: **short 3, "Alcohol suppresses REM and the memory transfer"**. TE-35's B, C and D are not clipped: **1 clipped word confirmed in 20 part edges** (A), as answered.
- **A, diagnosed on the real data (B8 Q2: "diagnose + small fix")** (`corpus/long/us-f1NNmiz547U/`: `master.json`, `audio16.f32`; the short's spec in `cp4/run/shorts.json`): part 2 is sentences 219-224, `src.start` = 1,023,335 ms. The recogniser: s217 "Is that right?" (host) 1,022,520-1,023,280; s218 "Yeah." 1,023,280-1,023,460, one word; s219 "You" from 1,023,460, touching. The sound (10 ms RMS; speech p95 −14.3 dB, room p10 −45.2): a dip at 1,023,295-1,023,355 (−38.8 dB at its lowest, just above the quiet line), then one unbroken burst 1,023,365-1,023,755 that holds **"Yeah, you"** (the lab's whisperx hears "Yeah," first), then a real gap. `part_edges.rs`' tight look (±130 ms around the touching boundary, reaching to the neighbour's far end: P248's "As read") chose 1,023,335 (−36 dB), **the dip before "Yeah", not inside speech**; the fade's last 20 ms over the attack is under 3 dB. So the short plays "…of the brain. | Yeah, you think of it again, like a party.": **a stray reply word** to the dropped "Is that right?", and `rebase_transcript` (by middles) gives the short "Yeah." too. The lab's recovered cut put the resume 165 ms early (1,023,170, inside the earlier burst): its "−17 dB, 420 ms off 'that'" is that estimate's error, its "500 ms off 'brain.'" the known ceiling (part 1's end, 1,001,145, is at −54 dB). **CP 4's A is corrected: a stray reply word at the join, not a clipped syllable.**
- **No small fix helps (stop asked, B8 Q4: "Record, no code"):** bounding the tight look at the neighbour's middle (its doc comment's words) puts this edge at 1,023,375, 10 ms inside "Yeah"'s attack (a real clipped "-eah"); §9 rule 4's literal boundary (1,023,460) is inside the burst. A survey with the product's `part_span` over every single-sentence span of the 10 videos (an untracked `zz_` test, deleted): **969 of 11,868 edges (8.2%) pass a neighbouring word's recogniser middle** (starts 487, ends 482), p50 25 ms past, at most 55 ms, 967 of them beside a word of ≤ 250 ms. Both go to **QT's part-edges drill (≥ 40 edges, finished shorts)**: a rule that no part starts on a reply to a dropped question (e.g. extending the start back over a touching one-word reply and its question to the last heard pause), and the edges past a middle. In `experiments.md` (TE-35).
- **E = no, H2 = no:** recorded; QT's stitches drill (prompt rule 3). **G = yes:** recorded; V6.5's QD-7 (text off the face). F, B, C, D: nothing to change.
- **The real folder picker, live (N3 Q3; B8 Q3):** a headed Chrome on the local stack (debug API, the flags build behind the proxy; N3's builds, no code changed since `6b0e9df`), `n1-creator@offcut.test`, `us-f1NNmiz547U` dropped again: the list in 172.8 s, 8 shorts, 1 kept ("You don't delay the washout, you miss it"). **The founder pressed "Export kept shorts" and picked a folder in the browser's own picker: "Yes, file + status"; "it landed in the folder".** The driver: picker called once, phase `done`, status "1 exported", and the hint `savedIn` ("Saved in “…”") shows only for a folder with a file written. The stack stopped afterwards.

**Real calls and cost:** the picker run: Groq (free tier, the transcript re-made) and `/shorts` thinking off + the preparations' `/plan` calls: **$0.030** (local ledger 408,225 → 438,428 micro-USD). V6.4 about $0.82 of F-9's $3.

**Batch.** B8 (day); pre-answers used: B8 Q2 (diagnose, small fix or stop), Q3 (re-drop for the picker), Q4 (the stop: record, no code), Q5 (the picker: the founder's answer); CP 4 as the B8 prompt quotes it.

**Counts.** No source or test changed: Rust workspace 1,455 / 0 / 5, Vitest 1,163 (78 files), `pnpm e2e` 59 (Entry 165's); gate ok.

**Open:** the stray-reply rule and the 8.2% of edges past a middle → QT part edges; E/H2 → QT stitches; G → V6.5 QD-7.
**Found, not fixed:** `part_edges.rs`' doc says the tight look stops at "either word's middle"; the code reaches the neighbour's far end (`far`), as P248's "As read" chose: recorded for QT, not changed (changing it clips this case).

## Entry 171 - 2026-11-28 - P270b: CP 5 closed, TE-19 on the founder's verdict, thinking stays off

**What happened.** TE-19 and CP 5 closed (plan §16.1 TE-19, §18.2 CP 5; TS §53.1; PS E-13) on Entry 168's material. No source or test changed; no real call.
- **CP 5, the founder's answer (2026-11-28, after browsing `~/v6.4-review/cp5/index.html`):** "I've seen most of the shorts in the html page, most look fine, but I would still not be completely satisfied until I see finished shorts… anything I say would be either yeah good fine but nothing conclusive." **No per-short yes/no was given** (no `cp5-answers.json`). The founder's further words (the shorts are a person talking under animated captions, less engaging than Submagic's) were acted on in spec v1.7 (Entry 169) and are not reopened here.
- **How it closes (B8 Q1, the founder: "A: verdict, keep off"):** **TE-19 passed on the founder's overall verdict, with no per-short count: the ≥ 60% "rated postable" line was not counted.** The judging of quality moves to the QT drills, on finished shorts (hooks, endings, titles, stitches: plan §19), as the founder asked that checkpoints judging quality show finished shorts.
- **The candidate kept: thinking off**, `/shorts` as shipped (`deepseek-flash`, thinking off, hard-coded in `server/src/plan/deepseek.rs` since P253a; D-579's 100 s upstream / 105 s route / 110 s client). **No code or configuration changed** (it is already the default; configuration is the founder's). Why: 10 of 10 answered in 3.6-6.0 s against the route's 100 s, where thinking on took 45-90 s (and was cut 5 of 7 times in B4), at about a third of the cost a call; the marked-moment overlap is level. F-8's thinking-on stays a measured alternative only. No prompt change, so **no `P270a`**.
- **The key, opened after the founder's answer** (`n3-kit/cp5-key.json` → `cp5/key.json`), so the lists were blind: List A was **thinking on** for `hk-QcuoOgv2LI0`, `us-v-U35n9L3h4`, `us-f1NNmiz547U`, `us-cc5C8hRblBY`, `us-gvgZfrIBT4s`, and **thinking off** for `tar-CPDUw2ZZkT0`, `tar-auBiZ41TBRQ`, `hk-0v1MKQDr7d8`, `us-EF3R5tkxrwo`, `tar-3ZA5J0Ohz2o` (List B the other each time).
- **The tally, facts only** (`n3-kit/tally.py` over the 10 videos, B8's run in `b8-kit/tally-b8.json`, the same as N3's): **off** 10 of 10 calls, 68 shorts (all the model's, no rules top-up), 26 on a marked moment (38.2%, mean overlap 0.366), median 30.8 s; **on** 10 of 10, 79 shorts, 30 on a moment (38.0%, 0.364), median 36.7 s; rated 0 and 0. (The moments are the agent's, at the founder's instruction: a fact, not the verdict.) In B4 the founder preferred the thinking-on list's titles; P269 found a thinking-off title that is a fragment of speech: both go to QT's titles drill.
- `experiments.md` TE-19: the decision written into the row.

**Real calls and cost:** none. V6.4 about $0.82 of F-9's $3 (Entry 170's).

**Batch.** B8 (day); pre-answers used: B8 Q1 (close on the verdict, keep thinking off, tally for the facts only).

**Counts.** No source or test changed: Rust workspace 1,455 / 0 / 5, Vitest 1,163 (78 files), `pnpm e2e` 59 (Entry 165's); gate ok.

**Open:** TE-19's counted line was not measured: QT's drills judge finished shorts (titles: thinking-off fragments vs the thinking-on titles the founder preferred).

## Entry 172 - 2026-11-28 - P271: copy-back and full runs; push 5

**What happened.** The specs now say what V6.4 built (plan §21; TS §45's binding note removed), every suite ran green locally, and push 5 carries P269 to P271. No product source or test changed; no real call.

**Copy-back (B9-Q1: "Exactly §21's list"; each changed promise keeps a "Was" note).**
- **TS §45** (its top note now says the section binds; *Was:* the plan bound until P271). §45.1: the types in `offcut-types/src/shorts.rs`, `ShortSpec` `Serialize`-only with private fields and a `source` field, `from_validated` called only by `validate_shorts` (D-569, D-577); `MAX_DIRECTOR_PARTS = 4` beside `MAX_PARTS_PER_SHORT = 8` (D-570). §45.2: `ShortsRequest { duration, sentences, want }` without `shots`/`memory`, built by `shorts_request_of`; above 256 kB refused locally (`too_large`), never trimmed (D-573, D-574, D-602; *Was:* trimmed by the client). §45.3: the check order, the `X-Offcut-Source` header and the stored grant key, `/shorts/allowance`, the AI switch, TE-19's outcome and thinking off (D-579, D-580, D-595, D-599). §45.5-§45.6: `validate_shorts`' `profile` and `top_up`, `shorts_from_rules`' `energy` and `profile`, S-6b, the rule order (D-575, D-576, D-578, D-597). §45.7: the flow as built, part edges by the heard words on a whole-source profile (D-571), `rebase_transcript` **without** `ranges`, one session per short closing after its poster (*Was:* "a render session opens when a short is opened"; D-584, D-586), quiet background preparation (D-598), opening (D-585), the kept source (D-581). §45.8: part removal as an edit through `build_with_removals` (*Was:* rebuild the virtual clip; D-587), `director ⇒ cuts` (D-588), the batch export and delivery, the real folder picker proven live (D-589, D-590; P269a). §45.9: the seven enums (D-592) and the acceptance as built (*Was:* "5 exported shorts"; B7 Q16).
- **TS §43.8** the states as built (D-582, D-600, D-601); **§43.4** the `shorts` store's `ShortRow` at structure 4; **§43.9** both codes as source errors, no `.persistent` (D-603; *Was:* `ErrorCode` with `.persistent`); **§41.2** a V6.4 as-built block (DC-15, DC-23, DC-24, F-13 only, no existing golden or snapshot changed); **§41.3** `opus_audio`, `director`, no `assembly` flag, `director ⇒ cuts` (*Was:* an `assembly` flag listed).
- **TS §15.2-§15.3 and PS §9.4:** Opus in MP4 accepted behind `opus_audio`, not in MOV; `REJECT_AUDIO_CODEC`'s words as they stand (AQ-1).
- **PS §10.1:** L1, L3-L7 as built; **L8 and L3's user Pause deferred to the quality pass (BP §8A.12)** (B9-Q5: "Defer to quality pass"). **PS §12.9:** S-6b, edges by the sound, the AI switch, thinking off and TE-19, removal as an edit, delivery, CP 4's times.
- **BP §8A.4:** the build row as built; exit lines ticked as far as they go (the size line at 256 kB; `run-source-pipeline.test.ts` as written, with `direct-source.test.ts`; `long-to-shorts.spec.ts` as built; TE-19 decided); the tag and the flags stay open (*Was:* an `assembly` flag). **BP §8A.12** gains the two deferrals.
- **TS §5:** checked complete: all 88 files V6.4 added are named (7 by their folder's row: insta snapshots, `.sqlx`, the trybuild `.stderr`); no row changed. **TS §53.4:** twelve V6.4 rows (from the entries' Tooscut paragraphs) and V6.4's "not adopted" list.
- **Reported, not copied** (outside §21's list): the plan's As-read notes on test literals (F-13's, already quoted in their entries); `experiments.md` (already holds TE-33, TE-35, TE-36, TE-19).

**Full runs (B9-Q2: "All locally, then push"; runner §4's batch end, once).** Sequential, detached, from `b9-kit/fullrun.sh` (2026-11-28 23:19 to 11-29 00:53, d1): `pnpm fixtures` ok; `cargo test --workspace` (`.env` loaded, Postgres on 9000) **1,455 passed, 0 failed, 5 ignored**; full Vitest **1,163 passed (78 files)**; fresh keyed `pnpm build:e2e` and `pnpm build:e2e:flags` (the key from `ci.yml`, first token only) ok, so the two-build suites ran on two builds (SAB rule 10); **`pnpm e2e` 59 passed** (2.0 min); **`pnpm e2e:media` 115 passed, 1 skipped** (46.6 min); **`pnpm e2e:media:flags` 68 passed, 1 skipped** (30.3 min; `flags-identity`, `route-long`, `long-resume`, `long-to-shorts`, `long-shorts-resume`, `opus-audio`, `stitched`, `cuts-list` among them). No flake, no re-run, no lavapipe crash. Against Entry 133's floor (ws 1,332 / 0 / 5; Vitest 882; e2e 59; media 115 + 1; media-flags 54 + 1) and Entry 171's (1,455; 1,163; 59): none below.

**Push 5** (`6b0e9df..` this commit: P269, P270, spec v1.7, P269a, P270b, P271). Its CI is read after the push (B9-Q3: one re-run for known issue 11; any other red a `P271b`) and recorded in the batch report and the next entry, as Entry 167 recorded push 4b's. PR #23's description updated to what V6.4 holds; **it stays draft** (B9-Q4; the founder marks it ready after the drills).

**Plan §20** ticked as far as it goes: acceptance and Tooscut paragraphs; the frozen list unchanged since `144bee6` (`git diff` of every §2.8 file: none) and green; the runs at or above Entry 133's; CP 1-5 answered and TE-19 decided. Open: the drills; push 5's green-and-merge line; the live checks; the tag.

**Real calls and cost:** none. V6.4 about $0.82 of F-9's $3; ledger 438,428 micro-USD.

**Batch.** B9 (day); pre-answers used: B9-Q1 to Q5 (`b9-kit/batch-answers.md`).

**Counts.** Rust workspace 1,455 / 0 / 5; Vitest 1,163 (78 files); `pnpm e2e` 59; media 115 + 1; media-flags 68 + 1 (above). Changed: `docs/technicalspec.md`, `docs/product.md`, `docs/buildplan.md`, the plan (§5 row 271, §20), this changelog. Gate ok.

**Open:** the QT drills in plan §19's order, judged on finished shorts (part edges first, from Entry 170's diagnosis: the stray-reply rule and the 8.2% of edges past a neighbour's middle; then endings, hooks, stitches E/H2, titles, …); G → V6.5 QD-7; `opus_audio` live only with `REJECT_AUDIO_CODEC`'s new words (AQ-1); `director` + `cuts` live after the alpha and open item 35 (AQ-2); AQ-10; open items 24 and 27 (Groq's free tier); AQ-9's report is in `sh2clips/reports/` (no product change). **Found, not fixed:** `part_edges.rs`' doc vs its code (Entry 170), unchanged.

## Entry 173 - 2026-11-29 - QT-1 answered: QT1-QT6 added to the plan; push 5's CI

**What happened.** QT-1 ran overnight on 2026-11-29, measurement only and with no code (the founder's instruction). It made 78 finished shorts from 12 long videos through the real product. Report: `~/v6.4-review/qt1/gap-report-v2.md`; review page `qt1/review/round1.html`. The founder watched the shorts and answered (F-16): yes to all seven recommendations, read with the founder's own review. This entry writes that answer into the plan and the prompts. No product source or test changed; no real call.

**The founder's review (F-16, in the founder's words, lightly edited):** the shorts are good enough to post; the hooks, and starting from a sentence, are good ("I would keep watching after 3 seconds"); the endings do not finish the thought ("I would rather watch a 45-second reel than be disappointed by a 30-second one"); the framing is wrong on slides and presentations with the speaker's window at the bottom (no active-speaker detection); music and motion graphics will make the shorts far more watchable.

**Plan (`docs/v6.4/v6.4implementation.md`).**
- §2.2: **F-16**. Existing tests that may change: only those §19.1 names, each quoted. Any other, or any golden, is a stop.
- §5: rows QT1-QT6; push 6 in QT5. §5.1: QT-1 ✓, then QT-2 (QT1-QT3), QT-3 (QT4, QT5), N4 (QT6, the round-2 page), and QT-4… for the remaining drills.
- §19: QT hooks passed on the founder's verdict; QT endings failed on it and go to QT4; QT lengths' pass line is now a median of 40-55 s (*was:* 30-60 s).
- New **§19.1**, decisions **D-604 to D-611**:
  - D-604: `split_long` splits near the middle, prefers a comma, and leaves no piece under 8 words.
  - D-605: Groq's punctuation, investigated first, with a fixed punctuated `prompt`.
  - D-606: `/plan` gets the heard word times.
  - D-607: the batch-export stall, fixed before the merge.
  - D-608: endings lengthened to the finished thought, `FINISH_MAX` 75 s, the aim 40-60 s with prompt `@v2`, `LAST_PART_TAIL` 250 ms.
  - D-609: T1, kept only if no hook gets worse.
  - D-610: round 2.
  - D-611: hand-over.
- §20: an exit line for QT1-QT6 and push 6.
- §22: to V6.5's scope:
  - **framing screen sources**: a split for slides with a speaker window (the founder's case), fit for faceless screens, and the blur-first question;
  - **speaker turns** from `speaker.rs`, as an optional request field.

  Music (V6.7) and motion graphics (V6.6b) are noted as the founder's priority, with two questions for the founder before V6.5's plan: does V6.7 move ahead of V6.6, and does "own music only" still stand?

**Prompts (`docs/v6.4/coding-promptsv6.4.md`).** Prompt blocks QT1 to QT6 under "Quality drills", each with Read first, Do, Stop and ask, and Acceptance taken from §19.1's pass lines.

**Push 5's CI** (run 46181003962, `6b0e9df..0a9d46e`): **green** (ci 29 m, e2e-media 24 m), as Entry 172 expected.

**Spend.** QT-1: $0.59 of the $0.80 the founder allowed (server ledger 438,428 → 816,819 micro-USD, plus direct experiment calls $0.21). V6.4 ≈ $1.41 of F-9's $3. QT2, QT4 and QT6 together are estimated at about $1.00.

**Open.** Two parts of QT-1's page stay unanswered, the 14 joins by ear and the 11 blind pairs; both are asked again on QT6's round-2 page. Next: `Run QT-2`.

---

## Entry 174 - 2026-11-30 - Spec v1.8: time anchors in the op log (V6.8, V6.9)

**What happened.** The founder asked whether, after V6.11, a full "Edit videos" page (an AI editor in Cardboard's lane, with Tooscut-level manual control) would be small. Reading BP §8A.5–8A.11: V6.11 brings the AI half and most of the render and effects half. It does not bring a free, time-anchored timeline, because the plan layer points only at words (TS §40, §49; `tooscut-study.md`'s "Ours differs at the root"). The renderer already works in time (`ValidItem.span`). The op log (`EditState.plan_ops`) is a new stored format in V6.8, so letting it also anchor on time now avoids a migration later. **The founder's decision of 2026-11-30, verbatim:** "add it".
- **TS §49.5 (new), "Anchors on time":** `Anchor { Words(WordRange), Source(SourceSpan) }` in `offcut-types/src/anchor.rs`, on the source's clock (§44.1), so it survives part moves and cuts. Only `Person` and `QualityFix` ops may write `Source`. Chat ops and model plans stay on words (`TimeFromModel`), so §49's rule that no operation the model writes contains a timestamp stands. `ItemSpec.time_ok` is on for `Broll` and `PunchIn` only; number, list, quote and label kinds stay on spoken words (INV-21). `event_id_at` hashes with a `0xFF` tag byte, so §17.1's stored word ids are unchanged. V-3/V-6/V-7 read a `Source` item's span. `MIN_TIME_ANCHOR = 300 ms` (assumption). There is no interface at launch.
- **TS §49 model line, §49.1:** `PlaceAsset { at: Anchor }` (was `words: WordRange`), `AddItem { item, at: Option<Anchor> }`. **§48.5 and §48.6:** pointers to §49.5. **§49.4 acceptance:** the chat refusal and the words-only schema.
- **BP §8A.8:** a build line and an exit box. **BP §8A.9:** a build note and an exit box.

**Not changed:** V6.4's plan and prompts; `PlanItem`'s stored format; PS §8 principle 3 (no timeline at launch); PS; no code, test or protected proof.

**Counts.** Docs only: Rust workspace 1,455 / 0 / 5, Vitest 1,163 (78 files), `pnpm e2e` 59 (Entry 165's); gate below.

---

## Entry 175 - 2026-12-02 - QT1: sentences split near the middle (D-604)

**Batch:** QT-2 (day). Pre-answers used (`~/v6.4-review/qt2-kit/batch-answers.md`): Q1 "New ones only" (sentences are stored); Q2 D-605 "Ship if all 3 hold"; Q5 scratch script for Groq; Q8 (asked during the day) "Pass on fragments, keep replies".

**What changed.** `split_long` (`offcut-text/src/sentences.rs`) now uses `split_point` (D-604). Neither piece is shorter than `SPLIT_MIN_WORDS = 8`. Among the allowed splits it takes the longest gap if that gap is at least `SPLIT_GAP = 250 ms`; otherwise after the word ending in `,` `;` or `:` nearest the middle; otherwise the middle. Ties go nearest the middle, then to the earlier split. Where a sentence ends (`.` `?` `!`, 700 ms) does not change. TS §17.2 carries the rule with a *Was* note.

**Stop met at Do 1, answered.** Sentences are **stored** with the transcript (`normalize_transcript` runs at transcription; the `masterTranscripts` and `transcripts` stores hold them). The founder: new transcripts only. The stored format is unchanged, and saved transcripts keep their sentences. Plan D-604 gains an "As read (QT1)" note.

**Measured** (the 12 videos' stored words through the product's `segment_sentences`, one-word sentences before → after): hk-0v1 1,466 → 0; hk-JV 541 → 65; hk-Qcuo 1,018 → 3; tar-3ZA5 102 → 1; tar-CPDU 140 → 2; tar-auBi 189 → 1; us-CZ5W 251 → 1; us-EF3 320 → 1; us-cc5C 201 → 1; us-f1N 46 → 9; us-gvgZ 42 → 5; us-v-U35 251 → 43.
- **One-word pieces made by the split: 0 on all 12.** Every one left is a real sentence Groq ended with a full stop: "Yeah." 40, "Okay." 23, "Yes." 9, "Right." 7, and so on.
- On the line's literal reading, 4 videos stay over 1%: hk-JV 12.3%, us-v-U35 10.3%, us-f1N 2.8%, us-gvgZ 2.0%. The founder chose to pass on fragments and keep the replies (Q8): a reply standing alone lets the Director avoid opening a short on it (P269a's stray "Yeah").
- **Equality:** the product's sentences equal QT-1's `resegment.py` (updated to D-604, `qt2-kit/seg_d604.py`) on **all 12** videos (the line asked for 4).

**Existing tests changed (F-16, `split_long`'s own only):**
- `sentences.rs` inline `a_sentence_over_40_words_is_split_at_its_longest_gap`, the equal-gaps case. Before: `expected = vec![1; 50]` then `40`. After: `[22, 23, 22, 23]`.
- `tests/sentences.rs` `forty_one_words_with_equal_gaps_split_after_the_first`, `[(0, 1), (1, 41)]`. After: `forty_one_words_with_equal_gaps_split_at_the_middle`, `[(0, 20), (20, 41)]`.
- No golden moved.

**New tests:** `touching_words_split_near_the_middle_never_into_single_words`, `a_comma_near_the_middle_is_where_a_long_sentence_splits` (250 ms beats a comma; 249 ms does not), `no_piece_of_a_split_is_shorter_than_8_words`.

**D-605** (Groq's punctuation with a fixed `prompt`) is being measured on the free tier (5 passes, paced) and closes as **QT1b**.

**Real calls:** none for D-604 ($0).

**Counts:** Rust workspace 1,458 / 0 / 5 (+3); Vitest and `pnpm e2e` untouched (1,163; 59); batch-end runs in QT3's entry.
- Flake, recorded: `no_media_routes::every_post_route_refuses_a_body_over_the_limit` failed once on a connection reset while sending an over-limit body. It passed on the re-run (3/3) and is not this change (Q6).

**Found, not fixed:** "Dr." ends a sentence (us-f1N; an abbreviation read as a full stop). Rare; left for the transcript rules.

---

## Entry 176 - 2026-12-02 - QT2: a small pause cut no longer blocks a real one (D-606, as read)

**Batch:** QT-2 (day). Pre-answers used: Q3 "Diagnose and fix the real cause"; Q4 $0.50 cap; Q9 (asked during the day) "Commit fix, close on real cause".

**The premise did not hold.** D-606 said a short's `/plan` request carried the recogniser's times. It does not: with the cuts path on, `processPrepared` (`pipeline-steps.ts` step 11a') sends the heard times.
- QT-1's captured requests open 12-17% of word gaps against 2.5-4% in the recogniser's.
- On tar-CPDU, the requests match the audio itself: 0-2 quiet stretches of 250 ms or more per short, measured on the 16 kHz source with `quiet_db`'s rule.
- So `heard_words` works; that video has almost no pauses.

**The measured cause.** V-7 run natively on QT-1's recorded plans (an out-of-tree test). Step 5 (`gap_density`) read the cuts in order:
- A `Gap` that removed 30 ms (a 430 ms pause kept at 400) became "previous" and dropped the real 190 ms cut 1.5 s later as `TooClose`.
- The time map then refused the 30 ms one as `TooShort` (under `CUT_XFADE`, 60 ms).
- us-f1N's first short exported with every pause kept.

**What changed** (`offcut-plan/src/validate_cuts.rs`, `gap_density`):
- A `Gap` that removes less than `CUT_XFADE` is read after the others. It is never "previous", and it is kept only at least `min_join_gap` from every `Gap` kept before it.
- With no such small `Gap`, the step is exactly as before: same keeps, same drops, same order.
- TS §40 (V-7's "As built") carries it with a *Was* note.
- `producer_cuts` (rules) shares the step; rules cuts remove 600 ms or more, so they are unaffected.

**New test:** `step_5_a_gap_under_the_crossfade_never_blocks_a_real_pause` (`tests/validate_cuts.rs`, not frozen), from us-f1N's case.

**Existing tests changed:** none. A first try that dropped small gaps at step 2 moved frozen `timemap_build.rs::no_allowed_point_is_no_quiet_join`; it was withdrawn and the fix moved to step 5.

**Measured** (12 videos, QT-1's driver, `/transcribe` answered from the stored masters, real `/shorts` and `/plan`; `~/v6.4-review/qt2/runs/qt2`, 80 shorts):

| | QT-1 (before) | QT2 (after) |
|---|---|---|
| One-segment time map with ≥ 3 gap cuts | 13 of 78 | **9 of 80** |
| us-f1N's shorts with no cut applied | 1 | 0 |
| Median share removed | 1.7% | 1.6% |

- All 9 come from sources whose audio barely pauses: tar-CPDU 4, tar-3ZA5 2, tar-auBi 1, us-CZ5W 1, us-EF3 1, each with 0-2 heard gaps of 250 ms or more (the others' median: 4).
- On those, the model plans `keep: 200` at gaps of 0-240 ms, which remove nothing (`CutKeep`).
- The founder closed QT2 on its real cause (Q9). The pass line's second part (the 17's median share) has no population left to read.
- Getting the 9 to 0 needs the `/plan` prompt to change, and its snapshots are frozen; not in V6.4.

**Real calls:** 12 `/shorts` + 80 `/plan` on the local server, December ledger 0 → 295,197 micro-USD (**$0.295**; cap $0.50). V6.4 ≈ $1.71 of F-9's $3.

**Counts:** Rust `offcut-plan` all green (+1 test); workspace at the batch end (QT3's entry).

**Found, not fixed:** the model plans `Gap` cuts whose keep is at or over the pause (most `CutKeep` drops). Harmless, but noise in the plan; a prompt line for V6.5.

---

## Entry 177 - 2026-12-02 - QT1b: Groq's punctuation prompt measured, not shipped (D-605)

**Batch:** QT-2 (day). Pre-answers used: Q2 "Ship if all 3 hold"; Q5 "Scratch script, the server's exact request".

**How it was measured.** An out-of-tree script (`~/v6.4-review/qt2-kit/groq_d605.py`) sent `groq.rs`' exact request: `whisper-large-v3-turbo`, `verbose_json`, word timestamps, `language=en`, `temperature=0`, `audio.ogg`. It used the page's windows (90 s with 10 s overlap; Ogg Opus at 32 kbit/s, 16 kHz mono). Each window was sent once as today's request and once with `prompt` = "Hi, welcome back. In this video, we talk about what works, why it matters, and how to use it." The key was read from the environment and never printed.
- Five passes, paced over about 1.5 h: hk-0v1 ×2, hk-Qcuo ×2, us-f1N ×1 with the prompt.
- 99 windows, about 2.5 h of audio (the overlap included). 7 "busy" answers of a few seconds each, continued (AQ-3).
- Cost $0 (free tier).

**Measured** (sentence ends per 100 words from the segments' text; drift = aligned word differences against the stored transcript inside each window, 5 s off each edge):

| Video | Stored | Today's request | With the prompt |
|---|---|---|---|
| hk-0v1 | 1.92 | 1.65 (drift 6.4%) | **5.01** (drift 10.3%) |
| hk-Qcuo | 3.96 | 4.29 (5.1%) | 4.53 (11.3%; 5% fewer words) |
| us-f1N | 5.83 | — | 5.40 (**2.3%**) |

Language: English in every window.

**The three conditions:**
1. Ends at least half of us-f1N's rate (2.9): met.
2. us-f1N's words within 1% of its stored transcript: **2.3%, not met**.
3. Language unchanged: met.

**Decision (Q2's rule): not shipped.** The server's Groq request and its field test are unchanged. TS is unchanged. D-604 stands alone. Plan D-605 carries the result.

**A caution for later:** even today's request differs 5-6% from the stored hk transcripts (run-to-run variation plus the page's window merge and silent-word drop), so 1% is tight against that noise. The prompt's doubling of the hk drift says it changes the words as well as the punctuation (Whisper copies the prompt's clean style). Worth a proper A/B with a no-prompt us-f1N pass in V6.5 if punctuation matters again.

**Counts:** no code; Rust, Vitest and e2e as Entry 176.

---

## Entry 178 - 2026-12-02 - QT3: the batch export stall was a GPU device per short (D-607)

**Batch:** QT-2 (day). Pre-answers used: Q6 routine; Q7 scope (the founder answered the out-of-scope fix during the day, Q10: "quality tuning is about the resulting video; as long as users get their videos we are fine; don't overcomplicate; do what you deem fit, quickly"); Q11 "Real-browser runs + session test".

**Reproduced** with QT-1's driver extended by a mode that runs N batches of all 8 kept shorts into the stub folder in one page (`~/v6.4-review/qt2-kit/zz-qt1.spec.ts`, `QT_BATCH_ALL`). us-f1N, the recorded answers replayed, $0.
- Before: **4 of 5 batches stalled** (at shorts 3, 6, 8 and 5).
- The fifth ended "4 exported, 4 failed" in 70 s.

**Found** (temporary breadcrumbs at every await, from `runBatch` into the worker; all removed):
- Neither of `runBatch`'s awaits is the cause. Inside `startExport`, `renderAndDeliver` sent `exportClip`, and the worker's `writeExport` never came back from its first `attach_canvas`. A successful attach takes 25-60 ms.
- A batch opens each short in a new render session, and on the list page no preview canvas is attached. So each export's attach builds a `Renderer`: a new adapter and a new GPU device.
- `closeSession` frees the session, but wgpu's web backend leaves a dropped device to the garbage collector. After 2 to 7 shorts in one page, the next `requestDevice` never answered.
- The fast failures after a reload are `E_STORAGE_IO` / `NoModificationAllowedError` at `detect_scene`: files the hung worker still held.
- QT-1's "the editor's Export works" was measured with a page reload between shorts, so one device per page.

**What changed.**
- `offcut-render/src/gpu.rs`: `impl Drop for Gpu`, browser build only, calls `device.destroy()` when the session that made the device is freed. The lost-device flag is the `Gpu`'s own, so nothing reads it after the drop. A native (headless) `Gpu` is dropped as before.
- No frozen file, stored format or worker protocol changed. No timeout was added.

**Proof** (a fake cannot reproduce a browser GPU leak; the founder's Q11):
- Real runs on the fixed build: 11 batches of 8 (exp1 3, final 5, diagnostic 3), **0 stalls**. The final 5: 8, 8, 8, 7 + 1 failed, 8 exported. The after-reload export works every time (15 s). The editor's own Export of card 3: 15 s, saved.
- New Vitest `shorts opened one after another never hold two sessions at once (the batch export)` (`open-short.test.ts`).

**Pass line:** no stall in 5 of 5. 39 of 40 shorts exported in the final 5 (one short failed once, in 6 s, without a recorded cause). The 3 diagnostic batches after it with failure breadcrumbs exported 24 of 24. The batch's summary offers "Try again" for a failed short. Recorded under the founder's Q10.

**Counts (the batch-end runs, also for Entries 175-177):**
- Rust workspace 1,459 / 0 / 5 (Entry 175's 1,458 + QT2's test).
- Vitest 1,164 (78 files, +1).
- `pnpm e2e` 59.
- Media on the keyed build: `export-creator` + `export-free` 32 passed.
- Media-flags: `long-to-shorts` + `long-shorts-resume` 8 passed.
- QT-2 spend: $0.295 (QT2); V6.4 ≈ $1.71 of F-9's $3.

**Found, not fixed:** the one fast failure (1 of 88 shorts after the fix). Its cause was not captured: no console error and no breadcrumb on that path in that run.

---

## Entry 179 - 2026-12-02 - QT4: endings that finish the thought; about 45 s; the last part's tail (D-608)

**Batch:** QT-3 (day). Pre-answers used: Q1 cap $0.40, raised during the batch to $0.50 (Q9); Q2 "Real run, all 12"; Q3 "(b) only if it moves the median"; Q4 "2 fresh judges + your ear"; Q5 "Record it, keep limits"; Q6 "Proceed without speaker identity"; Q10 "Ship the best aim, record it".

**What changed** (`offcut-plan`, `offcut-types`):
- (a) `shorts.rs`: `finish_thoughts` / `finished`. A kept short whose last sentence leaves its thought open (no `.` or `!` at its end, a last word of and/but/so/because/or, or a question the next sentence answers) has its last part (play order) lengthened by the fewest whole sentences that end one, within `FINISH_MAX` = 75 s, S-2 to S-8 and the assembly, adding no time shared with another kept short. Otherwise it stays as drafted.
- **As read:** run after S-6, S-9 and S-10 against every other kept short, not just the earlier ones. The first build checked only the shorts kept before it, and `shorts_rules.rs::long_12min_gives_at_most_five_distinct_passages` caught a later short dropped `SharedTooMuch`. D-608 says lengthen, not drop, so the pass moved; the test is unchanged.
- (b) `shorts_prompt.rs`: `AIM_SECONDS` (45, 60) and rule 2 "…and end where the speaker finishes the thought; … A short under 30 seconds rarely holds a whole thought: take in the setup before the point and the payoff after it." `SHORTS_PROMPT_VERSION` 2.
- (c) `part_edges.rs`: `last_part_span` / `tail_end`. The last part ends `LAST_PART_TAIL` = 250 ms (`offcut-types`) after its last heard word, at least `CLEAR` before the next word's sound, never earlier than `part_span`'s end; other parts keep `PART_TAIL`. `shorts_rules.rs`' exact spans use it (every rules short is one part), so the producer's S-6 is validation's: 50 ms more tail had tipped a run packed at the 20% line.
- TS §45.4 rule 2 and a §45.5 paragraph; plan D-608 "Measured".

**Snapshots** (F-16 covers `shorts_prompt_snapshot.rs`): new `shorts_system_prompt@v2`, `shorts_output_schema@v2`, `shorts_user_message@v2`. Before (rule 2, @v1): "Prefer whole thoughts over a fixed length. Aim for 30 to 60 seconds; never under 15 or over 90 seconds in all." After (@v2): the text above. Schema and user message are byte-identical to @v1 under the new name. The @v1 files stay.

**Existing tests changed:** none. **New tests** (`tests/shorts.rs`): connective ending, no stop, question with its answer, rhetorical question kept, `FINISH_MAX` reached, collision with a kept short, only the last part in play order, the 250 ms tail, the tail clear of the next word.

**Measured, iteration 1** (12 videos, QT-1's driver, real `/shorts` with the first @v2 wording, "Aim for 40 to 60 seconds, and end where the speaker finishes the thought", and real `/plan`; `~/v6.4-review/qt2/runs/qt4`, 84 shorts; `qt3-kit/qt4_table.py`):

| | QT-1 | QT-2 | QT4 it. 1 |
|---|---|---|---|
| Median length | 32.2 s | 31.2 s | **35.6 s** |
| Under 15 / over 90 | 0 / 0 | 0 / 0 | 0 / 0 |
| Endings left open | 11/78 | 13/80 | 8/84 (10 lengthened) |
| Director drafts' median | 29.7 s | 27.7 s | 32.2 s |

- (b) moved the drafts (27.7 → 32.2 s): it stays.
- **Blind pairs** (QT-2's answers replayed, so each pair differs only by (a)+(c); `qt3/packs/qt4-pairs`, 2 fresh judges, sides hidden): us-f1N's "washout" short, which now ends on the guest's "Yeah, it should be okay.", won 2/2. tar-CPDU's "hero" short **lost 2/2**: it ran past the speaker's "You still think he's portrayed as a hero?" (the payoff) into a new topic.

**Iteration 2** (D-608's levers: the list and the aim):
- A trailing question extends only into its answer: the next sentence opens on yes/yeah/yep/no/nope/right/exactly/sure/absolutely/definitely/correct/okay/ok or "That's right/correct/true". On every question ending in QT-1, QT-2 and the variant's drafts (5), that keeps the hero short and the two unanswered interviewer questions as drafted, and lengthens "Is that right?" → "That's right." and the washout short.
- Aim 45-60 with the under-30 line: the Director on QT4's own 12 requests (direct calls, the server's request, `qt3-kit/ds_shorts3.py`): drafts' median **38.1 s** (32.2), under 30 s 28/100 (42/96). With QT4's measured +3.4 s from finishing and tails, the predicted median is about 41.5 s, inside 40-55; QT6 tonight measures the product.

**(c), measured at the source** (the last part's end minus the last loud 10 ms window, `heard.rs`' `quiet_db` rule): the full 250 ms on **20 of 84** shorts (QT-2: 3 of 80); P50 0.055 s (0.05); under 0.18 s 57/84 (72/80). The rest end where the next word follows within 280 ms, 33 with no pause at all, so the tail pass line (P50 ≥ 0.24 s) is **not met**: the quiet is not there to keep. The lab's Whisper reading (QT-1's instrument, about 3 min a short) runs on a 12-short sample; its numbers are in Entry 180.

**Real calls:** 12 `/shorts` + 84 `/plan` (server ledger 295,197 → 624,750 µ$) + the replay's changed `/plan`s (→ 639,150) = $0.344; 12 direct Director calls $0.062. QT4 $0.406; V6.4 ≈ $2.12 of F-9's $3.

**Counts:** `offcut-plan` 190 passed (+9); `offcut-types`, `offcut-wasm-render` and the server's `shorts_route` green. Workspace at the batch end (QT5's entry).

**Open:** the founder's ear on the new tails (before push 6); QT6's round-2 page asks "does the last sentence finish the thought?" again.

**Found, not fixed:** a held tail (the last frame and a short fade after the last word) in the render would give every short its tail; that's V6.5's render work. 8 endings stay open because no finish fits inside 75 s or another short's time.

---

## Entry 180 - 2026-12-02 - QT5: a leading connective trimmed at the hook (D-609); push 6

**Batch:** QT-3 (day). Pre-answers used: Q4 "2 fresh judges + your ear"; Q7 "ear checks in this batch, before push 6"; Q8 routine (QT5 replays QT4's calls); Q11 (the founder's ear, before push 6: all clean).

**What changed** (`offcut-plan`):
- `part_edges.rs`: `start_after_first_word`. It finds where a first part starts once its first word is left out: in the quiet between that word and the next, at most `PART_LEAD` before the next word and `CLEAR` clear of both (`quietest`, ties to the earliest). Only where the edge is clean: the two words' heard sounds lie at least `2 × CLEAR` apart (D-571's tight gap is not one), and the start falls after the word's middle and at or before the next word's middle by the recogniser's times (`rebase_transcript` keeps a word by its middle, so the short's transcript and captions start at the next word).
- `shorts.rs`: `LEADING_CONNECTIVES` = and, but, so, because, also (beside the validator); `trim_connective` in `build`, on the first part in play order only. The part's `SentenceRange` is unchanged (S-3). S-7's first-words title skips a trimmed word.
- TS §45.5 paragraph; plan D-609 "Measured".
- **Existing tests changed:** none. **New tests** (`tests/shorts.rs`): a leading And with a clean edge (start, captions and title at the next word; But/So,/because/Also too), a connective touching the next word (0 and 40 ms: kept), a word outside the list and a later part (kept).

**Measured** (QT4's 84 shorts replayed through the T1 build, the same Director answers; `~/v6.4-review/qt2/runs/qt5`; the trimmed shorts' `/plan` real):
- 16 shorts open on a listed word (QT-1's list had 17). **3 are trimmed:** us-EF3 "~~But~~ that doesn't mean…" (+300 ms), us-f1N "~~So~~ I liken that…" (+930 ms), us-f1N "~~And~~ then when we go into REM…" (+560 ms). No other short's start moved.
- The other 13 have no clean edge, measured at the source (`qt3-kit/opener_gaps.py`, `quiet_db`'s rule): 7 have under 60 ms of quiet anywhere around the two words. The other 6 have 60-280 ms of quiet near them, but not between the two words' heard sounds: on hk-JV "So | Claude" (280 ms) a native check with the source's profile put it *before* "So", because Groq starts the word early. The same check on us-f1N "So | I" gave the trim the product made. The other 5 were not checked one by one.
- **Blind pairs** (`qt3/packs/qt5-pairs`, 2 fresh judges, sides hidden): T1 won **6 of 6** "would you post?" verdicts (the baseline none); both judges named the cleaner first line and reaching the hook sooner. D-609's line: kept. A confound: a trimmed short's `/plan` is a new call, so pair 2's hook title is worded differently.
- **The founder's ear** (`qt3/ear/`): all 3 new starts clean; QT4's two 250 ms endings (hk-0v1 "people who are good", "leetcode is dying") clean too.
- The trim never needed the word-cut path (D-609's stop line).

**QT4's tail, the lab's own instrument** (Whisper word ends, as QT-1 measured; 14 QT4 shorts, one or two per video): P50 **0.228 s** (QT-1 0.220 s on 78), under 0.18 s 4 of 14 (about 8.6 per 30; QT-1 about 12.3). Better, and still short of D-608's line (P50 ≥ 0.24 s, at most 3 of 30), as Entry 179 found at the source.

**Real calls:** the trimmed shorts' `/plan` (ledger 639,150 → 650,278 µ$): $0.011. QT-3 total: $0.355 server + $0.062 direct = **$0.417** of the founder's $0.50; V6.4 ≈ $2.13 of F-9's $3. December's ledger reads 650,278.

**Batch-end runs** (also for Entry 179):
- Rust workspace **1,471 / 0 / 5** (QT-2: 1,459; +9 QT4, +3 QT5). The first attempt stopped at link time: **the C: drive was full** (79 MB free). `target/debug/incremental` (31.9 GB, the compiler's incremental cache) was deleted, and the batch-end builds ran with `CARGO_INCREMENTAL=0`; 27 GB free after.
- Vitest 1,164 (78 files; no web change).
- `pnpm e2e` 59.
- Media on the keyed build: `export-creator` + `export-free` 32 passed.
- Media-flags: `long-to-shorts` + `long-shorts-resume` 8 passed.
- Gate ok.

**Push 6:** `git push origin v6.4-build` after this commit (0a9d46e..HEAD: QT1, QT2, QT1b, QT3, QT4, QT5). Its CI is recorded in the next entry.

**Found, not fixed:**
- The driver's `download.saveAs` was cancelled on us-f1N's last card (7 of 8 saved; the trimmed cards 2 and 4 were saved). A driver matter, not the product's.
- `collect.py` writes a render's text from the master's sentences, not the short's own transcript, so it still shows a trimmed word. A kit matter; the pack used the short's heard words.
- The disk: `target/` holds 40 GB of `debug/deps` too. Worth a periodic `cargo clean` outside batches.

---

## Entry 181 - 2026-12-02 - QT5b: push 6's CI, and curve25519-dalek 5.1.0 (RUSTSEC-2026-0620)

**Batch:** QT-3 (day). Pre-answer used: Q12 (asked when push 6's CI failed) "Update to 5.1.0".

**Push 6** (`0a9d46e..3668a63`, CI run 46821556422): **failed at `cargo deny`** (advisories), after 9 min. The later steps never ran.
- `changes` passed; `e2e-media`, `deploy-api` and `deploy-web` were skipped.
- The cause is RUSTSEC-2026-0620, "Scalar Multiplication Arithmetic Bug in AVX-512 Backend", against `curve25519-dalek` 5.0.0. It came in through `ed25519-dalek` 3.0.0, which `offcut-entitlement` (server and WASM) uses to sign and check entitlements.
- The advisory was published after push 5. No commit since touched a dependency.
- Offcut is not exposed in practice: the bug needs the AVX-512 backend (a nightly feature, a `--cfg`, or `target-cpu=native`), and our builds are stable with no such flag. `cargo deny` fails on the advisory all the same.

**What changed:** `Cargo.lock` only: `cargo update -p curve25519-dalek` moves it from 5.0.0 to 5.1.0, the advisory's fix. Nothing else in the lock moved, no crate was added and `Cargo.toml` is unchanged. Not a new dependency (TS §41 / SAB 6); the founder chose it over an ignore line in `deny.toml`.

**Tests:**
- `offcut-entitlement` + `offcut-api` + `offcut-wasm-render`: 411 passed, 0 failed (the entitlement signature tests included).
- `cargo check -p offcut-wasm-render --target wasm32-unknown-unknown`: ok.
- `cargo deny check advisories`: ok.
- Gate ok.
- The rest of the batch-end runs are Entry 180's: this change touches no other code.

**Push 6b:** pushed with this commit. Its CI is recorded in the next entry.

---

## Entry 182 - 2026-12-02 - QT6: round 2, the 12 videos again, measured (D-610); answer pending

**Batch:** N4 (overnight). Pre-answers used (`~/v6.4-review/n4-kit/batch-answers.md`): Q1 "$0.40" (stop line 1,050,278 µ$); Q2 "Retry once, then skip" (not needed: 12 of 12 ran first time); Q3 "12 pairs, you + 2 AI judges"; Q4 "clear target/debug/deps if C: < 5 GB" (not needed).

**Push 6 / 6b CI (QT-3's pushes, recorded here):** run 46821556422 red at `cargo deny` (RUSTSEC-2026-0620) → QT5b. Run 46834491988: attempt 1 red on known issue 11 (`golden_frames` SIGSEGV, every golden ok before the crash); attempt 2 (D-522's one re-run) **green** (ci, changes, e2e-media).

**What ran** (no code change): the 12 videos through the real product with QT1-QT5 in, QT-1's driver (`qt2-kit/run.sh`, stored transcripts: D-605 did not ship, so no Groq), real `/shorts` (@v2) and `/plan`. **91 shorts, every one exported** (`~/v6.4-review/qt2/runs/qt6`, `renders/qt6`). Measured with QT-1's tools plus `n4-kit/{oneword,t1_trims,openers}.py`.

| | QT-1 | QT-2 | QT4 | Round 2 | Line |
|---|---|---|---|---|---|
| Median length | 32.2 s | 31.2 s | 35.6 s | **37.0 s** | 40-55: **not met** (predicted ~41.5) |
| Under 15 / over 90 | 0/0 | 0/0 | 0/0 | 0/0 (15.1-71.3) | met |
| Director drafts' median | 29.7 | 27.7 | 32.2 | 35.7 s | (direct test 38.1) |
| Open endings (text rule) / lengthened | 11/78 | 13/80 | 8/84, 10 | 10/91, 8 | founder's yes/no |
| Source tail: full 250 ms / P50 | - | 3/80, 0.05 | 20/84, 0.055 | 28/91, 0.13 s | P50 ≥ 0.24: **not met** |
| Lab tail (14 sample): P50 / under 0.18 | 0.220, 32/78 | - | 0.228, 4/14 | 0.253, 5/14 | P50 met; count **not met** |
| One-word sentences | 4,567 | 132 | 133 | 133 (3.7%) | split pieces 0: met |
| One-segment maps (≥ 3 gap cuts) | 13/78 | 9/80 | 9/84 | 12/91 | fact (QT2's cause) |
| Connective openers / T1 trimmed | 17 | - | 16 / 3 (replay) | 24 / 2 | no short worse |
| Edges with a neighbour's middle inside | 8.2% | - | 3.0% | 3.3% (14/424) | 0 clipped: ear |
| Joins flagged (sound through) | 33/105 | - | 36/98 | 35/121 | 0 clipped: ear |

- **Length:** the Director drafted longer (35.7 s), but in the product drafts moved less than QT-3's direct test (38.1 s) and fewer shorts were lengthened (8). Short videos (hk-Qcuo 21.3 s, us-EF3 25.2 s medians) pull it down.
- **T1** is measured by start time, since T1 keeps the `SentenceRange` (S-3) and the render's text keeps the word. The threshold (start > the word's recogniser start + 200 ms) is calibrated on QT4 (no T1: 0 of 16) and QT5 (3 of 16, its known 3). Both round-2 trims are QT5's moments again (us-EF3 "But that doesn't mean", us-f1N "And then when we go into REM").
- **Found, not fixed (scratch tools):** `join_check.py` reads words by `master.json`'s sentence indexes, which are stale since D-604. The page takes each join's words from the render's own part texts.

**Blind pairs** (`qt2/packs/qt6-pairs`, `n4-kit/make_pack6.py`: per video, QT-1's baseline short against round 2's with the most shared source time, sides hidden, 2 fresh judges):
- Judge 1: round 2 won 5, baseline 5, tie 2. It saw some of the frames and judged most pairs from the text.
- Judge 2: round 2 won 6, baseline 6.
- Both judges picked the baseline in 5 pairs (1, 3, 4, 6, 10). The reasons given: a shorter, tighter version; a punchier last line. Both picked round 2 in 5 pairs (2, 5, 7, 9, 11). The reasons given: it finishes the argument, a better hook title, a cleaner opener.
- The founder's verdict decides.

**The round-2 page:** `~/v6.4-review/qt2/review/round2.html`. Facts first; then 20 endings (8 lengthened, 2 ending on a question, a spread), 38 edges by ear (2 of QT-1's joins that round 2 makes again, 34 flagged joins, 2 T1 starts) and 12 blind pairs. That is 70 questions, each with its reading hidden until answered. All 251 links resolve.

**Real calls:** ledger 650,278 → 992,439 µ$ = **$0.342** of N4's $0.40. V6.4 ≈ $2.47 of F-9's $3.

**Counts:** no code changed (docs only), so no suite ran. Previous counts stand (Entry 180: Rust 1,471/0/5, Vitest 1,164, e2e 59, media 32, media-flags 8). Gate ok.

**Open:** the round-2 answer comes first in the next day batch (`QT6a…` if it changes anything). Then §19's remaining drills in their order.

---

## Entry 183 - 2026-12-02 - QT6 answer: round 2 passed on the founder's verdict; the flair experiment (for V6.6b)

**Batch:** QT-4 (day). Pre-answers used (`~/v6.4-review/qt4-kit/batch-answers.md`): A1 (the round-2 verdict), A2 (flair as scratch only, ships in V6.6b); Q1 "Yes, as written" (3 commits, no push); Q2 "$0.10"; Q3 "About 2×, gaps halved"; Q4 "Regenerate at 256 px"; Q5 "8, seeded, emoji/zoom ones"; Q6 "Yes, 2 judges"; Q8 "One page for all three". After the page: R1 "Yes, 3 is enough".

**The round-2 answer (D-610).** It is the founder's overall verdict, recorded the way F-16 was: "real increase in quality; most of the shorts are genuinely postable; the cuts and joins have a good yes-to-no ratio in smoothness." **Round 2 passes on it; no `QT6a`.** QT lengths stays **not met** (median 37.0 s against 40-55); QT tails stays as Entry 182 measured it. The 70-question round-2 page was not filled, and the verdict replaces it. Plan §19.1 D-610 reads "Answered (2026-12-02)"; §5's QT6 row is ticked for the answer.

**The flair experiment** (scratch only: no V6.4 product code). The founder's ask: shorts with more moving parts were slightly more engaging; "users are not paying us for simply clipping viral moments, they are paying us for giving finished engaging short videos"; "a bit more flair", not ugly.
- **How it was built:** a detached git worktree outside the repo at `f062af1`, removed at the end; the main tree was never edited. The scratch diff is kept outside the repo (`qt4-kit/flair-wt-code.patch`).
- **Today:** round 2's render: 1.6 × cap height, 160 px images, shown only while the caption chunk is.
- **L1:** TS §47.3's "big emoji that stay" (spec v1.7) on today's plan, replayed for free:
  - emoji images re-derived at 256 px from the same pinned Fluent set (`gen-image-bundle.mjs --size 256`), drawn at 4.5 × cap height;
  - held to the end of the emoji's sentence (1.5-4 s) with a 150 ms exit;
  - at the safe area's right edge, since there are no face tracks before V6.5. The first try sat above the captions, on the mouth, so it was moved.
- **L2:** L1 plus a `/plan` asking for about 2× the zooms and emoji. In the scratch catalog, PunchIn's gap went 1.5 → 0.75 s, Emoji's 2.5 → 1.25 s, and V-7/V-9's density window 2.5 → 1.25 s.
- **Material:** 8 shorts from 8 face videos, seeded (`qt4-kit/pick_flair.py`).
- **Counts:** emoji / zooms over the 8 shorts: today and L1 14 / 38; L2 33 / 89. L1's big emoji was on screen 0.2-9.4 s per short (frame diff against today). In one short (tar-auBiZ 02) it sat on an eye or the mouth for 6.0 s, because the speaker is off-centre (lab face detector).
- **The founder** (`qt4/review/qt4.html`) judged 3 of 8 and said that was enough (R1). **Today's version won all 3.** The founder's notes:
  - the emoji "are on the screen even after the thoughts which they are conveying have passed";
  - they "feel stretched";
  - they "appear at one position";
  - on F1, L2 "was close", L1 "a bit too much".
- **Two blind AI judges** (contact sheets only, sides hidden) picked L1 in 5 of 8 each, today on the off-centre short, L2 on one; they split on the last. Both flagged L2 for clutter and off-tone emoji (star-eyes on "miserable", a red X held over a positive line), and for losing one-word callouts.
- **For V6.6b part C** (plan §22, new note):
  - an emoji leaves when its thought ends, so the "1.5-4 s, whole sentence" assumption is too long;
  - positions vary and avoid the face (V6.5's face tracks);
  - more emoji gets a second try once those two hold, with each emoji's tone checked against its words;
  - size alone was not the complaint.
  - TS §47.3 is left as written; V6.6b's plan revises it.

**Real calls:** 8 `/plan` (L2's chosen shorts; every other `/plan` and `/shorts` replayed): ledger 992,439 → 1,021,791 µ$ = **$0.029** of the $0.10 cap. V6.4 ≈ $2.50 of F-9's $3.

**Counts:** docs only (plan §5, §19.1 D-610, §22; this entry); no suite ran. Entry 180's counts stand (Rust 1,471/0/5, Vitest 1,164, e2e 59, media 32, media-flags 8). Gate ok.

**Open:** QT7 stitches and QT8 duplicates follow in this batch.

---

## Entry 184 - 2026-12-02 - QT7: stitches (§19), passed on the first measurement; no change

**Batch:** QT-4 (day). Pre-answers used: Q7 "16 + AI-flagged" (the founder's set); Q8 "One page for all three". After the page: R2 "Accept the text check"; R3 "Not met as written; no change".

**Material:** every stitched short of round 2: 71 of 91 shorts, 121 joins (`~/v6.4-review/qt2/renders/qt6`). The page (`qt4/review/qt4.html`) offered 20 of them, the 16 with the widest jumps plus the 4 flagged, and the 4 loudest joins. The founder left those 24 questions unanswered and delegated the verdict (R2, R3).

**Meaning (line ≥ 90% yes).** A fresh text judge read all 71 (`qt4/packs/meaning`: each part's words and what each join leaves out) and asked "does the stitched short still mean what the speaker meant?".
- **Result: 67 yes, 4 no (94%): passed.** The founder accepted this result (R2).
- **The 4, checked afterwards against each render's own text and the lab's splice analysis** (`analyze.py --source`):
  - **S64** (us-v-U35 01): the cut leaves out the new rule and "what was it before", so the old rule reads as YouTube's update. A real meaning change.
  - **S70** (us-v-U35 07): the cut leaves out the subject ("the actual relationship with your audience"), so "that's becoming more important" points at the wrong thing. A real meaning change.
  - **S16** (hk-Qcuo 04): the part keeps "No random person can…" in its text, but its edge starts 125 ms after the recogniser's start of "No". The lab finds the cut "cuts … off the start of 'no'". The viewer may hear the opposite, so it fails, through a clipped word.
  - **S51** (us-f1N 02): the part keeps "Until we've metabolized…", and the lab finds no clipped word at that join. The judge's "no" came from the scratch pack, which took each part's words by time and so dropped a first word that starts before the edge. **With S51 corrected, 68 of 71 (96%).**
- **Proposals, not built (V6.4's autonomy: the line is met):**
  - (a) Prompt rule 3: a part after a join must not need what the join leaves out (a referent, the question it answers).
  - (b) For the part-edges drill: a part's start never lands more than about 60 ms after its first word's recogniser start unless the source is silent there (S16's "No").

**Loudness step across each join (line ≤ 2 LU).** Measured with BS.1770 K-weighting, gated, over 3 s on each side of the join, 50 ms clear of it (`qt4-kit/join_loud.py`).
- **Joins:** P50 0.97 LU, P90 2.78 LU, max 5.53. Over 2 LU at **23 of 121**: **not met as written.**
- **The same measure inside parts, at 159 points with no join:** P50 1.09, P90 2.62; over 2 LU at 31 of 159. The joins step no more than the speech itself.
- **The table's typical fix, a per-part gain, simulated:** the parts' whole loudness differs by more than 2 LU at only 8 of 121 joins, and after levelling them, 23 joins are still over 2 LU (P90 2.44).
- Recorded as not met; **no change** (R3).

**Real calls:** none (the text check and the lab are local). **Counts:** docs only (plan §5's QT7 row; this entry); no suite ran; Entry 180's counts stand. Gate ok.

**Found, not fixed (scratch tools):** `meaning_pack.py` takes each part's words by the recogniser's times, and so drops a first word whose start is before the edge. A future pack should use the render's `text`.

---

## Entry 185 - 2026-12-02 - QT8: duplicates (§19), passed on the first measurement; no change

**Batch:** QT-4 (day). Pre-answers used: Q8 "One page for all three". The founder's page answers: D1 No, D2 No. After the page: R4 "Count D3 and D4 as No".

**Material:** all 12 round-2 lists, 91 shorts, 309 pairs within a list (`qt4-kit/dupes.py`).

**S-6 and S-6b, measured on every pair:**
- **S-6 (source time shared, over the shorter short; line 20%):** one pair shares any time, 1.6% (us-gvgZ 01/08).
- **S-6b (Jaccard of the words, fillers out; line 60%):** the highest pair is 23.9% (us-CZ5W 06/07). Every pair sits between about 15% and 24%: one speaker's ordinary vocabulary.
- So neither rule separates anything. A short that makes the same point in other words would pass both.

**Candidates:** a fresh text judge read each list (titles and spoken text, `qt4/packs/dupes`). It named 4 pairs making the same point and 13 close ones:
- D1: tar-auBiZ 03 / 04;
- D2: tar-auBiZ 04 / 09;
- D3: tar-auBiZ 03 / 09 (all three are on Dharma losing its identity by chasing trends);
- D4: us-gvgZ 02 / 07 (minimalism cannot fix consumption because of inequality).

**The founder:** D1 **No**, D2 **No** (my reading was Yes, so the founder's bar is stricter); D3 and D4 counted No (R4). **Pairs called "the same short": 0, against a line of 0: passed.** No change to S-6 or S-6b.

**Note for later (not built):** if a duplicate is ever reported, a word or time threshold will not catch it. The fix then is in the Director's prompt (each short makes a different point), with a meaning check.

**Real calls:** none. **Counts:** docs only (plan §5's QT8 row; this entry); no suite ran; Entry 180's counts stand. Gate ok.

**Open:** §19's remaining drills: titles (with A-29's card title against the hook title; the round-2 hook title "YOU ARE NOT THE NICHE" contradicts the speaker's "you are the niche", us-CZ5W pair_07, a contradiction for that drill), captions at joins, fillers, posters, rules list, Opus. Then the verification entry, push 7, Close.

---

## Entry 186 - 2026-12-02 - The drills' verification entry (§19, as Entry 130); the drills closed (F-17)

**The founder's decision (F-17, 2026-12-02, after QT-4):** "we can safely skip the title drill, close the drills and then we will merge … everything that we have built should be live." The drills not yet run close as they stand and move to V6.5. All three V6.4 flags go on in production for the founder's own testing (below).

**Each drill against its pass line:**

| Drill | Pass line | Measured | Result |
|---|---|---|---|
| Hooks | ≥ 80% "keep watching" | The founder's overall verdict on QT-1's 78 shorts (F-16); QT5's T1 trims made none worse (6 of 6) | **Passed** (verdict) |
| Endings | ≥ 80% "finishes the thought" | Failed on F-16; QT4 lengthened to the finished thought; round 2 (91 shorts) | **Passed** on the founder's round-2 verdict (Entry 183) |
| Lengths | Median 40-55 s; none < 15 or > 90 s | Median 37.0 s; 0 under 15, 0 over 90 | **Not met** (median); recorded |
| Stitches | ≥ 90% meaning kept; step ≤ 2 LU | 67 of 71 (68 corrected); 23 of 121 joins over 2 LU, the same as inside parts | **Passed** (meaning); loudness not met as written, no change (Entry 184) |
| Duplicates | 0 pairs "the same short" | 0 (of 4 candidates in 309 pairs) | **Passed** (Entry 185) |
| Part edges | 0 clipped words | Round 2: a neighbour's middle inside 3.3% of edges; 35 of 121 joins flagged; S16's join clips "No" (lab) | **Not run as a drill**; known clips; to V6.5 |
| Titles | ≥ 80% right; 0 contradictions | One known contradiction: the hook title "YOU ARE NOT THE NICHE" against "you are the niche" (us-CZ5W) | **Not run** (F-17); known issue; to V6.5 |
| Captions at joins | 0 broken captions | Not measured | **Not run** (F-17); to V6.5 |
| Fillers | Founder prefers the change | Not measured | **Not run** (F-17); to V6.5 |
| Posters | ≥ 80% good | Not measured | **Not run** (F-17); to V6.5 |
| Rules list | ≥ 50% postable | P253b: 0 of 15 rules shorts start mid-sentence (was 8 of 15) | **Not run** (F-17); to V6.5 |
| Opus | Lip-sync ≤ 5 ms; verifier 11/11 | CP 1, the tester's file: 11 of 11, −0.02 ms against ffmpeg | **Met on one file**; the 2 extra downloads not run (F-17) |

**QT1-QT6** (§19.1, each with its own entry):
- **QT1:** sentences split near the middle.
- **QT2:** `/plan` sees the heard word times.
- **QT3:** the export stall fixed.
- **QT4:** endings that finish the thought.
- **QT5:** T1 trims a leading connective at the hook.
- **QT6:** round 2.

**Flags in production (F-17).** The founder adds `cuts,opus_audio,director` to Vercel's `OFFCUT_FEATURES_ON` (today `long_video,high_res,ai_plan,motion`), a setting only the founder changes. The server needs nothing new: `/shorts` runs under `PLAN_ENABLED` and the DeepSeek key, both on since V6.2. This goes knowingly ahead of:
- **AQ-1:** with `opus_audio` on, an Opus file in MP4 is accepted, but `REJECT_AUDIO_CODEC`'s words, still shown for other codecs, name AAC only. A frozen test pins those words, so they change in a later release.
- **AQ-2:**
  - **Open item 35:** the privacy page does not yet name DeepSeek, and sentence text now reaches `/shorts` with the AI switch on.
  - **The alpha reading.**
  - **AQ-10:** long videos run on Groq's free tier, where users press Continue on "busy".

**What stays open, for V6.5 and later:**
- the drills not run, above;
- QT7's two proposals: prompt rule 3 for referents, and a part's start against its first word;
- the flair findings for V6.6b (plan §22);
- QT lengths and tails;
- recommendations 6 and 7 (D-611);
- open items 24, 27 and 35;
- `REJECT_AUDIO_CODEC`'s words (AQ-1);
- AQ-9's transcription report.

**Spend:** V6.4 ≈ $2.50 of F-9's $3. **Counts:** docs only (plan §2.2 F-17, §5, §20; this entry); Entry 180's counts stand (Rust 1,471/0/5, Vitest 1,164, e2e 59, media 32, media-flags 8). Gate ok. **Push 7** follows this commit.

---

## Entry 187 - 2026-12-02 - Close a: the merge's `main` run, and pin-project-lite 0.2.19 (yanked 0.2.17)

**Push 7 and the merge.**
- Push 7 (`a73f9bd..1dda5ed`) started no pull-request run: GitHub created none in 20 minutes, while the PR's mergeability still read "unknown". The 5 commits were docs only, and the last green PR run was `a73f9bd`'s.
- The founder merged PR #23: `main` is `5ab0cd6`.
- **`main` run 46935593068 failed at `cargo deny`**: "detected yanked crate (try `cargo update -p pin-project-lite`)". `changes` passed; `e2e-media`, `deploy-api` and `deploy-web` were skipped, so **nothing deployed**, and production is still V6.3.
- `pin-project-lite` 0.2.17 was yanked upstream after this morning's green run. No commit touched a dependency.

**What changed:** `Cargo.lock` only. `cargo update -p pin-project-lite` moves it from 0.2.17 to 0.2.19 (a patch release). Nothing else in the lock moved, no crate was added and `Cargo.toml` is unchanged: not a new dependency (TS §41 / SAB 6), the same kind of fix as QT5b (Entry 181).

**Tests:**
- `cargo deny check`: advisories ok, bans ok, licenses ok, sources ok.
- `cargo test -p offcut-api`: 362 passed, 0 failed.
- `cargo check` of `offcut-wasm-render` and `offcut-wasm-core` for `wasm32-unknown-unknown`: ok.
- Gate ok. The other counts are Entry 180's: the crate is a macro-only dependency of the async stack, and no code changed.

**Next:** this commit goes to `main` through a new PR from `v6.4-build`, which the founder merges. Then come the `main` run, the live checks with F-17's flags, the tag at the founder's word, and the closing entry.

---

## Entry 188 - 2026-12-03 - Close b: production's flags from a repository variable (F-17)

**Where it stood:**
- PR #24 merged (`c6059a7`).
- `main` run 46953466492:
  - attempt 1 failed on one media case, `model-download.spec.ts:129`, "first run: the panel says…". It timed out waiting for the drop zone in both tries.
  - The same tree passed it on PR #24's run (3.3 min), so it was a slow runner. One re-run: attempt 2 green.
  - Both deploys done, with the headers check and the smoke case passing.
- **Live:** `/api/v1/healthz` gives version `c6059a7…` and `cloud_transcribe: true`. **The live bundle's flags were all off**: `long_video:!1 … cuts:!1, opus_audio:!1, director:!1`. Only `cloud_transcribe:!0`.

**The flags didn't reach the build.**
- The founder set Vercel's `OFFCUT_FEATURES_ON` (type Config, Production) to all 7 flags. Three web-deploy re-runs, the last well after the save, still built with every flag off.
- The deploy did download the project's production variables ("Created .vercel/.env.production.local").
- An empty value, not an unknown name, must have reached `vite.config.ts`: `featureFlags` stops the build on an unknown name (D-588), and the build did not stop.
- The cause inside Vercel's download is not known. With the founder's choice ("use a GitHub variable"), production's flags no longer depend on it.

**What changed:** `.github/workflows/ci.yml` only, step 13 ("Build the web app for Vercel"), which `deploy-web` uses:
- **The step reads `OFFCUT_FEATURES_ON` from the repository variable** of that name (`vars.OFFCUT_FEATURES_ON`).
- **The value replaces the name's line in the pulled `.vercel/.env.production.local`.** It wins whichever file holds it.
- **The log says whether Vercel's file named it, and prints the flags it builds with.** These are feature names only, nothing secret.
- **The repository variable** (a GitHub Actions variable, not a secret) is set to `long_video,high_res,ai_plan,motion,cuts,opus_audio,director`, as F-17 asks.
- The flags-on test build (step 10) and the test-key guard (step 14) are unchanged.

**Tests:** none apply to a workflow step; it is proved on `main` by the live bundle's flags (`director:!0`, `cuts:!0`, `opus_audio:!0` and V6.2's four). Gate ok.

**Next:** PR to `main`, the founder merges, the `main` run, the live flags read again, the tag at the founder's word, the closing entry.

---

## Entry 189 - 2026-12-03 - V6.4 closed: merged, live with every flag on, tagged `v6.4`

**Batch:** Close. Pre-answers used: F-17 ("everything we have built should be live"); the founder's "tag it" (2026-12-03).

**Merges (the founder's):**
- PR #23 → `5ab0cd6`. Its `main` run 46935593068 failed: `pin-project-lite` 0.2.17 had been yanked (Entry 187).
- PR #24 → `c6059a7`. Run 46953466492 had one media flake (`model-download.spec.ts:129`); the job was re-run once and passed (Entry 188).
- PR #25 → `6ff46d5`. Run 46976638035 was green on the first try: changes, ci, e2e-media, deploy-api and deploy-web. Both deploys passed, with the headers check and the smoke case passing.

**Live checks (2026-12-03):**
- `/api/v1/healthz`: `{"ok":true,"version":"6ff46d5…","cloud_transcribe":true}`.
- The live bundle at `/app/long` has two flag objects:
  - The built one: `cloud_transcribe:!0,long_video:!0,high_res:!0,ai_plan:!0,motion:!0,cuts:!0,opus_audio:!0,director:!0`. All eight are on, as F-17 asks.
  - The other is the `DEFAULTS` object the built one spreads over (all `!1` except `cloud_transcribe`).

**Correction to Entry 188.** Its finding that "the flags didn't reach the build" was wrong.
- The check behind it read only the first match (`head -1`), which is the `DEFAULTS` object, three times over.
- The `main` run of #25 logs "Vercel's file names OFFCUT_FEATURES_ON: 1 time(s)". So the Vercel variable the founder saved most likely did reach the build.
- Entry 188's change is harmless: the repository variable holds the same seven names and wins. It stays as the single source of production's flags.
- **How to read flags from now on:** take every match of `cloud_transcribe:!…`, and read the object that spreads over `...defaults`, never the first match.

**Tag:** annotated `v6.4` ("V6.4: The Director (and Opus audio)") on `6ff46d5`; tag object `7c184b3`, pushed at the founder's word.

**Spend:** V6.4 used about $2.50 of F-9's $3 for DeepSeek; Groq stayed on its free tier (AQ-3).

**What stays open, for V6.5's plan:**
- The drills F-17 closed without running: titles, captions at joins, fillers, posters, rules list, part edges and Opus (Entry 186).
- Framing screen sources and speaker turns (F-16, plan §22).
- QT7's proposals (Entry 184).
- The flair notes for V6.6b (Entry 183, plan §22).
- Item 35 and the other open items in plan §22 and Entry 186.

**Tests:** none run; docs only. The live checks above are this entry's proof. Gate ok.

**Next:** V6.5's plan. This entry reaches `main` with V6.5's first merge, or sooner through a docs PR if the founder asks for one.

---

## Entry 190 - 2026-12-03 - V6.5 Setup: the V6.5 documents, the gate, the floor

**Session:** S1. **Prompt:** Setup. V6.5 "Framing" opens on `v6.5-build`, from `v6.4-build` at `a2ed54b` (`origin/main` = `6ff46d5`, tagged `v6.4`).

**The founder's three requirements (they come first):** (1) speed does not get worse: the gate of D-620, measured before any product code (P272) and again on the product (P280, P288); (2) the header button "Long → Shorts" ships either way; (3) nothing live breaks: `vision` is off by default and has its own build, and nothing under `server/` or the Director changes.

**The founder's answers (plan §2.2), as answered 2026-12-03:** F-1 scope A (the framing release); F-2 the gate's numbers; F-3 stop and ask if the feasibility gate fails; F-4 the blur is built; F-5 a single moving speaker is followed, more than one person or any doubt shows the whole frame; F-6 posters only; F-7 up to $2 of DeepSeek; F-8 two videos (`two-80lpa`, `mov-RFxIm7fcB7c`; no screen recording without a face was given); F-9 the face model in the build, `onnxruntime-web` direct at the lockfile's version; F-10 to F-13 the button; F-14, F-15 the roadmap; F-16 `vision` on at the close; F-17 the exact list of existing-test changes plus the mechanical class; F-18 two rules reopened, measured first; F-19 two review pages of at most 12 questions; F-20 the "On the way" card removed; F-21 the build never stops for DeepSeek's credits; F-22 test lean. AQ-1 (one token in `catalog_complete.rs`, P282) and AQ-2 (a pair that fits one crop is framed together).

**Scope A and what moved out (plan §1.2):** in: the speed gate, the button, face-tracked framing per clip, the layouts (Single, Split, Fit, Centre), the blur, text off the face, posters. Out: the whole-source pass and any change to the Director's request, speaker turns and following the speaker, the `vision_result` event, a Framing panel, `vision` in `build:e2e:flags` and CI's builds, rotated and HEVC sources in the pass, six of V6.4 F-17's drills, the provider switch.

**The audit:** `docs/v6.5/audit-resolution.md` (9 major and 16 minor findings, each resolved; verdict after revision: ready). The prompts are P272 to P289 (18 and Setup).

**Named for later prompts (TS §41.2 rows come with P275):** DC-25 (a fifth worker, only if TE-37 chooses it), DC-26 (INV-12 reworded: the speech model's session and the render session never coexist), DC-27 (`onnxruntime-web` as a direct dependency, a second runtime file).

**What changed in this commit:**
- `docs/v6.5/` committed: `v6.5implementation.md`, `coding-promptsv6.5.md`, `experiments.md`, `audit-resolution.md`.
- **Spec notes:** TS §46 gains, under its heading, "Where `docs/v6.5/v6.5implementation.md` refines this section, the plan binds until P289 copies it back". BP §8A.5 gains one line pointing to plan §1 and D-620 (its speed lines and its speaker work are superseded; nothing is deleted).
- **DECLARED CHANGE, `.gitignore`:** `web/dist-vision/` (D-624). `git check-ignore -q web/dist-vision/x` succeeds; `corpus/long/probe` is still ignored.
- **The gate, `scripts/v65-gate.sh`** (D-617), from `v64-gate.sh`: base `a2ed54b`, branch `v6.5-build`; `zz` files; keys by pattern and by `.env` value; the test key unset; §2.8's frozen list (V6.4's list and proofs, `landing.spec.ts`, `tests/framing.rs`, `tests/placement.rs`, `display_list_snapshots.rs`, `shorts_prompt_snapshot.rs`, `model-download.spec.ts`, `download.test.ts`), each path checked to exist at the base; **5b** `framing.rs`' inline tests frozen; **5c** `catalog_complete.rs` frozen until a P282 commit exists or while `V65_PROMPT=282`; **5d (new)** nothing differs from the base under `server/`, `crates/offcut-plan/`, `crates/offcut-detect/`, `crates/offcut-dsp/`, `crates/offcut-entitlement/` (changed or new), and `crates/offcut-api-types/` only in `src/lib.rs`' test module; **5e (new)** no `.onnx` outside `web/public/models/face-v1/`; no golden or snapshot of the base changed (now also every file of `fixtures/golden/`); the additive check, V6.4's `ALLOW` entries and the DC-24 block removed, seeded with F-17 row 2 (`assert_eq!(names.len(), 83)`), and now holding `package.json` (so `build:e2e:flags`' line cannot change), `.gitignore`, `framing.rs`, `display_list.rs`, `media.rs`, `opfs.ts`; `corpus/long/` and `web/dist-vision/` ignored and never staged; `check-file-tree.mjs`; the study folder's name outside `docs/`. Its TS §5 row.
- **The new checks, each proven once by a scratch change (then undone):** a line added to `server/src/account/delete.rs`: "the server or the Director changed"; a new file under `crates/offcut-plan/src/`: "new file under the server or the Director"; a line above `offcut-api-types`' test module: refused; a line inside that test module: allowed (exit 0); an `.onnx` under `web/public/`: refused by 5e; an `.onnx` inside `web/public/models/face-v1/`: passed by 5e (the file tree check then asks for its TS §5 row, P275's); a line in `catalog_complete.rs`: refused by 5c. The clean tree afterwards: `gate: ok`.
- **The kit:** `C:/Users/Mayan/v6.5-review/kit/` (`handoff.md`, `session-answers.md`, `logs/`), outside the repository. **The runner:** `sh2clips/CLAUDE.md` is the V6.5 session runner (it names `v6.5-build`, `v65-gate.sh`, S1 and S2, `$KIT`); V6.4's is at `sh2clips/archive/CLAUDE-v6.4-batch-runner.md`; `git status` shows neither.

**The floor (F-22):** Vitest run once locally: **1,164 passed (78 files)**, equal to the last stated count. `cargo test --workspace` and `pnpm e2e` were not run here: their floor is Entry 180's counts (the last entry that states them; Entries 181 to 189 changed no code under test: Rust 1,471/0/5, e2e 59, media 32, media-flags 8) and the CI run of this push, read at P280.

**`cargo deny check`:** cargo-deny 0.20.2 (= `ci.yml`'s pin, already installed): "advisories ok, bans ok, licenses ok, sources ok".

**Pre-answers used (S1's pre-flight, `session-answers.md`):** S1-A1 "From today": V6.5's $2 is counted from the ledger's reading of 1,021,791 micro-USD (month 2026-12), so real DeepSeek calls end at 3,021,791. S1-A2 "Both, as written": this push and P280's. S1-A3 all five real Groq transcriptions. S1-A4 P277's mechanical edits approved in advance where P272 lists them. S1-A5 to S1-A8: the prompts' defaults (the pill hidden below 375 px if it cannot fit at 360; the calmer tracking setting; a patch-level bump for an advisory; small window faces fall to Fit). **Decided unattended:** nothing.

**Real calls:** none. **Counts:** Vitest 1,164 (78 files); nothing else run (above). Gate ok.

**Found, not fixed:** V6.4's gate lists `fixtures/cloud`, a folder the base does not have; V6.5's gate keeps the name (so no file can appear there) and skips it in its "exists at the base" check. `cargo deny` prints a warning for an unmatched `getrandom` wrapper (`offcut-render`) in `deny.toml`; it is not an error.

**Open:** the draft PR's CI run (the floor's; read at P280). **Next:** P272, the feasibility gate.

---

## Entry 191 - 2026-12-03 - P272: the feasibility gate (TE-23, TE-37): passed

**Session:** S1. **No product file changed** (`git show --stat`: `docs/` only). The harness (a scratch page, worker and drivers) lives in the kit, `C:/Users/Mayan/v6.5-review/kit/harness/`; every `zz` file it placed in the tree while running is deleted.

**The gate (the founder's requirement 1, F-2, D-620, D-621): PASS. Vision is built.** D1, Chrome 158, the keyed flags build, the network replayed at recorded latencies, a fresh browser per run, three runs an arm, alternated (`experiments.md` has every run).
- **TE-23, the detector:** YuNet (`face_detection_yunet_2026may.onnx`, OpenCV Zoo, MIT, 229,738 bytes) at 640 px on the long side finds a face in **120 of 121 face frames (99.2%)** of 140 labelled frames from the 14 videos, every face in a window over a screen (27 of 27 frames), **no find on 14 no-face frames**, five points (eyes, nose, mouth corners), **29 ms a frame on one thread**. BlazeFace short range (Apache-2.0): 65% whole, at best 93%: dropped on recall. Record: `docs/v6.5/face-model.md`.
- **TE-37, the pass beside the product (keyframes), medians against no load:** `us-f1NNmiz547U` M1 54.66 s against 54.14 (line 56.85), M2 97.03 against 97.07 (line 101.92); `hk-QcuoOgv2LI0` M1 47.37 against 46.48 (line 49.00), M2 79.61 against 79.45 (line 83.43); `us-v-U35n9L3h4` M1 44.12 against 43.87 (line 49.45), M2 79.96 against 80.41 (line 86.97). All inside the plain 5% too. **M6: 75 of 75 shorts had their path before they were ready**: the pass takes 0.7 to 1.5 s of a 4.4 to 9.1 s wait. **0 read failures** on files the product held (177 passes).
- **Refinement:** two stretches (about 10 s of a short's video) fit: with a 3.5 s budget 27 of 27 shorts in time (smallest margin 0.9 s), M1 51.13 against 50.31, M2 92.64 against 92.34. A 4 s budget checked only between stretches ran to 5 to 6.7 s (16 of 75 in time): rejected.

**As measured (written under the plan's decisions):** D-625 YuNet 2026may at 640, one thread (480 the fallback); **D-628 (a), the fifth worker (DC-25; F-18's condition is met:** each of the product's two media-worker calls per short arrives inside the pass's first second and would be refused "Busy", which no `pool.media` call waits out); D-630 `KEY_STEP_MS` 1,000, `VISION_BUDGET_MS` 3,000, a stretch begun only if it fits, the stretches with the most movement first.

**As read (written under the plan's decisions):** D-627 a direct `onnxruntime-web` import uses the copied `asyncify` files (no second build, `vite.config.ts` untouched); D-628 a `getFile()` read succeeds beside another worker's access handle (Chrome); D-643 every removal takes the clip's folder whole; §8 the reader-based demuxer handle gives no video samples (P276 adds additive entries); §10 "the scene cache's key" is the export's `cacheKey`, where an absent optional member changes nothing; the sources' sync samples are about 5 s apart.

**A reading that contradicts the plan (for the founder, before P282; S1 is not affected):** D-638 and the audit's A-1 say a `DrawCmd::Backdrop` variant breaks one test. `Cargo.toml:91` denies wildcard match arms, so **about 14 further test matches in 8 further files** stop compiling too (`emoji_icon.rs`, `hit.rs`, `layout_safe_area.rs`, **`timemap_identity.rs`, on V6.4's frozen list**, and the test modules of `captions.rs`, `captions_draw.rs`, `lib.rs`, `number_reveal.rs`). Each needs AQ-1's one token; none is F-17's mechanical class. Options are under D-638 ("As read"); the list is in the kit's handoff ("F-17 found"). **(S) at P282; asked in S1's report.**

**The founder's two videos:** `mov-RFxIm7fcB7c` (29:23, 1280 × 720, 29.97 fps) transcribed in 40 s; **`two-80lpa` is a fragmented MP4, which the product refuses** ("Offcut cannot open this kind of file"); the original is kept and `source.mp4` is a stream copy into a plain MP4 (the same samples; 17:27, 25 fps), transcribed in 20 s. Both `master.json` made through the local real stack, no "busy" pause; `corpus/long/INDEX.md` updated (not tracked).

**Tooscut (TS §53.4):** read `render-engine/src/video-frame-loader.ts` (`getImageBitmap`, `getImageBitmaps`, `getVideoFrame`, `getRgbaData`) and its two performance tests. Adopted as ideas: decode a stretch forward once rather than seek per sample; close every frame at once; time both shapes. Not adopted: lookup by time through a library, a full-size canvas and bitmap per frame, rotation by drawing. `docs/v6.5/tooscut-study.md`.

**Real calls:** Groq, free tier: 2 long transcriptions (47 minutes of audio), 0 pauses (3 answers of 503 retried by the product, as V6.4 saw). DeepSeek: 3 recording runs (one `/shorts` and 7 to 9 `/plan` each): **ledger 1,021,791 → 1,125,982 micro-USD: $0.104** (estimate $0.11); V6.5's line is 3,021,791 (S1-A1). Every other run replayed the recordings: $0.

**Pre-answers used:** S1-A1 (the $2 counted from 1,021,791), S1-A3 (the transcriptions), S1-A8 (not needed: the window faces are found). **Decided unattended (reversible):** (1) the fragmented file is stream-copied for the corpus, the original kept; (2) the newer `2026may` export of the same YuNet weights is the chosen file (it was not in the plan's wording; same origin and licence, F-9 covers it); (3) `VISION_BUDGET_MS` 3,000 inside the measured 3,500; (4) two runs disturbed by a machine-wide slowdown (audio extraction 25 s against 9 s) were repeated under one rule for every arm, and three refinement runs spoilt by the harness' own fault were run again; all five are kept and listed in `experiments.md`; (5) the worker question was answered from the product's recorded worker jobs, not by running the pass inside the media worker (that needs product code).

**New files:** `docs/v6.5/face-model.md`, `docs/v6.5/tooscut-study.md`. No golden, snapshot or test changed. **Counts:** none run (docs only); Entry 190's stand (Vitest 1,164). Gate ok.

**Found, not fixed:** (1) a fragmented MP4 gets the general "cannot open this kind of file" message, though re-saving it as a plain MP4 is all it needs; screen recorders and downloaders make such files. (2) Yesterday's V6.4 test API (port 8080) and proxy (port 4175) were still running; the agent may not stop processes, so the kit used them (the same server code as the base). **P275's preview needs port 4175: the old proxy must be stopped first.** (3) The detector also finds photographs behind a speaker and drawn faces: P281's rule for "two or more people" must compare sizes (`face-model.md`).

**Open:** D-638's question (P282). TE-39 on the walking speaker: between refined stretches the path has one sample about every 5 s. **Next:** P273, the header button.

---

## Entry 192 - 2026-12-03 - P273: the header's "Long → Shorts" button

**Session:** S1. The founder's requirement 2 (F-10 to F-13, F-20; D-645, D-646). Independent of vision.

**What a visitor sees.** With `long_video` on, the landing's top bar has a pill between the section links and "Sign in": a yellow spark and "Long → Shorts", 36 px high, on the bar's own dark, with a light (the brand's violet running into the caption yellow) travelling round its border once every 4 s; the arrow moves 2 px on hover; it leads to `/app/long`. Below 720 px it is the spark alone in a 36 px circle (the label stays its name for a screen reader) and the bar's gap is 8 px. With reduced motion nothing moves. With `long_video` off the bar is exactly as it was (no element, no class, no rule that applies).

**What changed.**
- `copy/landing.ts`: `nav.long` "Long → Shorts", `nav.longHint` "Make shorts from a long video" (the link's `title`). **F-20:** the "On the way" item "One long video, many shorts" is removed, and with it `SHORTS_FROM_LONG_MIN` and `SHORTS_FROM_LONG_MAX` (nothing else read them; `check-external-facts.mjs` names neither).
- `ui/landing/TopBar.tsx`: `longPath?: string` and a small `LongLink` (`data-testid="landing-long"`, an inline SVG spark, the label with its arrow in a span of its own). `ui/pages/LandingPage.tsx`: gives `longPath` to the bar only when `FEATURES.long_video`.
- New `ui/styles/landing-long.module.css`: the pill, the sweep (a conic gradient on `::before` behind the dark inside on `::after`, turned by `transform: rotate` alone; its keyframe under `prefers-reduced-motion: no-preference`, as every keyframe of the landing is), the phone rules.
- New `tests-e2e/landing-long.spec.ts`, 8 cases, all `@no-gpu`, no development hook: the link by its name with `href="/app/long"` and its hint, between the section links and the account link; at 1920, 1280, 390 and 360 px no sideways scroll and no two children of the bar overlap; at 390 the pill is 36 × 36 (± 1) and named by the label; with reduced motion `document.getAnimations().length` is 0 after 1 s; without it one animation runs on the pill's `::before`, animating `transform` only, 4 s, endless; a signed-out click lands on `/app/long`; axe finds nothing serious or critical at 1280 and 390; the bar is 64 px high with and without the pill, and the flags-off build (port 4173) has no `landing-long`.
- **DECLARED CHANGE** `web/playwright.config.ts`: `FLAG_SUITES` gains `landing-long.spec.ts` (no project matched it otherwise). TS §5 rows for the two new files.

**Differences from the plan.**
- **The pill's styles are in a file of their own**, not in `landing.module.css`: that file is 687 lines and the pill's rules would take it past 700 (D-619).
- **As read (P273):** `LandingPage` gets its paths as props from `routes.tsx` (importing `ROUTES` into the page would be a circle), so `routes.tsx` gains one line (`longPath={ROUTES.long}`), outside §2.8's list; the flag is read in `LandingPage`, as the prompt says.
- **The pill has a set width (148 px) on a wide screen.** The prompt asks for "its final size from the first paint"; a width that follows the label changes when the web font arrives. A changed label needs this number changed with it (a comment says so).
- The link's accessible name is the label on every width (the prompt's case); plan §13 says the hint is its name on a phone. The hint is the `title`.
- At 360 px the bar holds the pill without overlap (wordmark 20-92, pill 100-136, "Sign in" 144-213, "Start creating" 221-344): S1-A5's fallback (hide below 375 px) is not used.

**Cost at load (D1, Chrome 158, `dist-flags`, 5 loads each, medians; before = the build of the base).**

| Width | Largest contentful paint, before → after | Layout shift over 3 s, before → after |
|---|---|---|
| 1280 | 355 ms → 345 ms | 0.0033 → **0.0034** |
| 390 | 350 ms → 335 ms | 0.0231 → **0.0233** |

- The paint is inside the line (it did not grow).
- **The layout shift: the prompt's line is "does not grow", and it grows by 0.0001 and 0.0002.** The page already shifts once, about half a second in, when its web font arrives: the hero's lines move 5 px and the bar's links 6 to 24 px (0.0033 and 0.0231 on the same code without the pill, the flags-off build). The pill is one more item in that bar, so it moves a few pixels with the rest and adds its own small area. **First reading 0.0245 and 0.0386:** the pill was mid-turn when the font arrived and the browser counted the turn as a move. The prompt's (U) step (remove `will-change`) changed nothing (0.0245, 0.0395); giving the pill its set width and centring the gradient by margins instead of a second transform brought it to 0.0034 and 0.0233. `will-change` stays removed. **Decided unattended (reversible).**
- **Still over the literal line after the (U) step: (S), asked of the founder at this commit** (accept 0.0001 and 0.0002, or show the pill only once the font is in, which makes its share exactly 0 but lets it appear about half a second late). No visible change either way beyond what the page does today.

**Tests (F-22, once).** `landing-long.spec.ts` on `dist-flags`: 8 of 8 (D1). `pnpm e2e` on the rebuilt default build: **59 passed** (the floor's 59), `landing.spec.ts` unchanged (`git diff --stat a2ed54b -- web/tests-e2e/landing.spec.ts` empty). Vitest of `copy/` and `ui/landing/`: 7 passed (3 files; no unit test added: the bar's proof is in the browser). eslint, `tsc` (both projects), `check-file-tree`, `check-copy-codes`: clean. Builds: `pnpm build:e2e`, `pnpm build:e2e:flags`, then Vite alone twice for the two style changes. No golden or snapshot. Gate ok.

**Pre-answers used:** S1-A5 (not needed). **Real calls:** none.

**Found, not fixed:** the landing's own font-swap shift (0.0231 on a phone: the hero's clip moves 27 px when the headline's font arrives) is older than V6.5 and is the larger part of every figure above.

**Open:** the founder's answer on the layout shift's 0.0001 and 0.0002. CP 1 shows the pill at 1280, 390 and 360 px. **Next:** P274.

---

## Entry 193 - 2026-12-03 - P274: `FramePath` and `offcut-vision` (shots, tracking)

**Session:** S1. The path's type, the pure core, the derived fixtures and the WASM entry (plan §6, §9, D-632, D-634, D-635, §16.2). Nothing calls any of it yet: with every flag as it is, the product is unchanged.

**The founder's answer on P273 (S1-A9, asked after Entry 192's commit):** "Accept it (Recommended)": the pill stays as built; the layout shift's 0.0001 and 0.0002 are accepted and go on the CP 1 page.

**What changed.**
- **`offcut-types/src/vision.rs` (new):** `NormRect`, `FaceBox`, `FaceSample` (a sample is numbers measured from one picture: its faces, a 16-bin luma histogram, the share unchanged, the edge density), `ShotKind`; V6.5's limits `MAX_FRAME_KEYS` 600, `MAX_FACE_SAMPLES` 4,000, `MAX_FACES_PER_SAMPLE` 4, `LUMA_BINS` 16, generated as `VISION_LIMITS` (so `limits.rs` and `limit_names.len() == 24` are untouched).
- **`offcut-types/src/frame_path.rs` (new, [ONLY]):** `FrameLayout` (`single`, `fit`, `split { top, bottom }`), `FaceZone`, `FrameKey`, `FramePath` with a private field. `from_stored` gives `none()` for keys out of order or two at one time, more than 600, a `cx`, rectangle or zone value that is not a finite share, or a Split rectangle that is empty or leaves the frame. `cx_at` moves between two keys of one shot and holds up to a key whose `cut` is set; `layout_at` and `zone_at` are the last key's.
- **`crates/offcut-vision` (new; depends on `offcut-types` only):** `shots.rs` (`Shot`, `luma_diff`, `shots_of`: a histogram change over `SHOT_DIFF` starts a shot at the later sample, a join always starts one at the join); `tracking.rs` (`build_path`: per shot one `cut` key on the face; the crop holds while the face is in the middle 30% of the crop, then moves to it over at least 400 ms; a lost face is held 2 s, then the crop eases to where it was last seen; `cx` kept inside the source; more than 600 keys are thinned evenly with every cut kept; a one-euro filter of its own on the face's centre). Until P281 a shot with exactly one sure face (score 0.6 or more, in 80% of its samples, never two) is followed and every other shot keeps the centre crop.
- **`offcut-wasm-core/src/vision_api.rs` (new):** `build_frame_path(samples, joins, clip)` → the keys. `web/src/gen/domain.ts` regenerated (+67 lines: seven types and `VISION_LIMITS`); `api.ts` unchanged.
- **DECLARED CHANGE:** `scripts/check-file-tree.mjs` `ALLOWED_CRATE_DEPS` (`offcut-vision` on `offcut-types`; `offcut-wasm-core` on `offcut-vision`) and TS §7; `offcut-types/src/lib.rs` (two modules, their re-exports, seven `visit` lines, `vision_ts`: lines added only); the workspace's `Cargo.toml` and `Cargo.lock` (one member, no new outside dependency); `fixtures/gen_fixtures.sh` (step 6c; the stamp and the count take the fifth manifest) and the new `fixtures/manifest-v65.json`.
- TS §5: the rows of `vision.rs` and `frame_path.rs` say what is built; new rows for `tests/frame_path.rs`, `vision_api.rs`, `manifest-v65.json`.

**Differences from the plan.**
- **No existing test changed. F-17 row 2 is not needed:** `assert_eq!(names.len(), 83)` counts the type names of a fixed list of source files, and V6.3's and V6.4's files were never added to that list; `vision.rs` and `frame_path.rs` are not either. The gate's ALLOW pattern for that line stays unused. `offcut-api-types` is untouched (row 4: no change, as expected).
- **How the centre moves between keys:** a monotone cubic through the keys (flat at a shot's ends and wherever the centre holds or turns), not one ease-in-out per pair of keys. A plain ease per pair stops and starts at every key, which a walking speaker sampled several times a second would show as a stutter; the cubic is smooth through a walk, still eases every start and stop, and never passes a key's value. The plan's words ("eased between keys") hold.
- `FrameLayout` and `ShotKind` are written in the crate's own style (`{"kind":"split",...}`, snake case). A stored key reads without `layout` or `zone` (Single, none).
- `offcut-vision` has its own small filter and no use of `offcut-scene`'s easing: TS §7 gives it `offcut-types` only (the prompt's "else their own small functions").
- One constructor: `offcut-vision` builds its path through `from_stored` too, so its output passes the same checks as a stored one.

**The fixtures (`pnpm fixtures`; each 20 s, 1280 × 720, 600 frames, H.264 and AAC, probed as the manifest says).** `vision/face_static.mp4` (5.3 MB), `vision/face_moving.mp4` (1.7 MB; the reference at 60% sliding 512 px over 8 s and back; **a keyframe every 5 s only, as the long test videos have them**), `vision/face_cut.mp4` (1.7 MB), `vision/two_faces.mp4` (2.5 MB), `vision/screen_window.mp4` (0.7 MB), `vision/screen_only.mp4` (0.4 MB), `vision/footage.mp4` (8.1 MB). No `drawtext`: the slide is boxes and a grid.

**Decided unattended (reversible).** (1) The prompt's (U): the one-euro constants (rest cutoff 1 Hz, speed term 0.5, speed cutoff 1 Hz) and `SHOT_DIFF` = 0.35 are assumptions, marked so in the code; TE-39 fixes them in P280. (2) `face_cut.mp4` changes its background with the cut (dark grey, then light grey), a simpler picture that still proves the row's point: the same picture moved sideways has the same histogram and is a move, not a cut. (3) `face_moving.mp4` has 5 s between keyframes, so P279's tracking case meets what TE-37 found in the real files.

**Tests (F-22, once).** `cargo test -p offcut-types -p offcut-vision -p offcut-wasm-core`: green. New: `tests/frame_path.rs` 13, `tests/shots.rs` 8, `tests/tracking.rs` 12, `vision_api.rs` 1 inline. `offcut-types`' own 106 unit tests and its 8 other test files unchanged and green (the generation test included). `cargo clippy` on the three crates with `-D warnings`, `cargo fmt --check`, `cargo check --workspace`, `tsc`, `check-file-tree` (14 crates): clean. No golden or snapshot. Gate ok.

**Found, not fixed.** (1) **A cut between two pictures with the same brightness spread is not seen** by D-634's histogram rule (two camera angles on one set, as in `two-80lpa`): the crop would pan to the new face in 400 ms instead of jumping. A sample's `still` (the share of the picture unchanged) would tell a cut from a move; it is a refinement of D-634 for TE-39 (P280), not made here. (2) With a sample only every 5 s between refined stretches, a boundary found by the histogram is placed at the later sample, up to 5 s after the real cut, unless the file has a keyframe at the cut (encoders usually put one there).

**Pre-answers used:** none. **Real calls:** none. **Open:** TE-39's constants. **Next:** P275.

---

## Entry 194 - 2026-12-03 - P275: the `vision` flag, the face model, the runtime and the worker

**Session:** S1. On the vision build a fifth worker holds a checked face model and answers a detection, off the main thread; on every other build no vision worker is made and nothing of it is fetched (plan D-624 to D-629, §2.3).

**What changed.**
- **The flag (DECLARED CHANGE, `config/features.ts`):** `vision`, default false, needing no other flag.
- **The build (DECLARED CHANGE, root `package.json`):** `build:e2e:vision` (the flags build's list plus `vision`, into `web/dist-vision/`) and `e2e:media:vision`. **`build:e2e:flags` is untouched** (the gate's additive check holds its line). **`web/playwright.config.ts` (DECLARED CHANGE):** the `media-vision` project (`vision-*.spec.ts`, port 4175), its server started only where `dist-vision/index.html` exists. No vision spec is tagged `@no-gpu`.
- **The model in the build:** `web/public/models/face-v1/face_detection_yunet_2026may.ebafce4e3c118d65.onnx` (229,738 bytes, as OpenCV Zoo ships it) with `LICENSE.txt` (its origin, digest and MIT text); `web/src/config/models/face.json` (`modelId`, `path`, `bytes`, `sha256`, `licence`, `origin`). `check-file-tree.mjs` took the file with its TS §5 row: no allowance was needed. `vercel.json` untouched.
- **`workers/vision/face-model.ts`:** one same-origin GET; the bytes are used only when their length and SHA-256 (Web Crypto) are the manifest's (INV-20). **`workers/vision/vision-runtime.ts` (DC-27):** the one other file that imports `onnxruntime-web`; one session on the `wasm` provider, one thread, the proxy off, pointed at the copied `/ort/<version>/ort-wasm-simd-threaded.asyncify` files. **`workers/vision/face-detect.ts`:** the detector's arithmetic (640 on the long side, each side a multiple of 32; the tensor; the faces read from the twelve outputs as shares of the frame, overlapping boxes thinned, the four largest kept).
- **`workers/vision.worker.ts` and the pool's fifth row (DC-25, D-628 (a)):** `warm({ model })` (the model fetched and checked, the session made; `ready: false`, never a failure, when the model is not the manifest's) and a development-only `detect(picture)`. `pool.vision` is made only on a build with `vision` on, by the first call that needs it, and **ended after 60 s without a job**; on any other build its client refuses every call (`E_INTERNAL`, `NoWorker`) and no worker exists. The vision script is not preloaded. The four rows are as they were. `protocol.ts`: `WorkerKind` gains `"vision"` (the gate's ALLOW has the changed line), `FaceModel`, `VisionWorkerApi` (additive).
- **`web/package.json` (DC-27):** `onnxruntime-web` at `1.31.0-dev.20260914-8d85527a0`. **`pnpm-lock.yaml` gained the importer's entry and nothing else** (three lines: the name, the specifier, the version; no new package, no new version).
- **eslint (DECLARED CHANGE):** `vision-runtime.ts` may import `onnxruntime-web` and nothing else of the speech runtime; `face-model.ts` joins the files that may call `fetch`. Development hooks `visionWarm(sha256?)` and `visionDetect(picture)` (`dev-faults.ts`, `dev-hooks.ts`).
- **TS:** §5 rows for the eleven new files; §41.2 rows **DC-25, DC-26, DC-27**; **INV-12 now reads "the speech model's session and the render session never coexist"** (DC-26; its proof `run-pipeline.test.ts` unchanged); §31's "Workers" row.

**F-17 row 1, quoted (`web/src/config/features.test.ts`; nothing else in an existing case touched).** Before: `expect(DEFAULTS).toEqual({ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: false, opus_audio: false, director: false });` After: the same with `, vision: false` before the brace. And in each of the six multi-line literals of `featureFlags(...)`, the line `director: false,` (or `director: true,`) is followed by a new line `vision: false,`. One new case added ("V6.5: vision is a name a build can turn on, alone or with the others"). **F-17 row 3 was not needed:** no existing test pins the worker list (`rpc.test.ts` and `run-pipeline.test.ts` are unchanged and green).

**Differences from the plan.**
- **As read (P275): a worker's file may not import `config`** (the eslint layers: `workers` may import `wasm` and `gen` only). So `warm` takes the manifest's entry as its argument (the plan wrote `warm()`), handed over by the caller (the development hook now, `frame-clip.ts` in P278); and the pool reads the `vision` flag from the build-time define itself, as `config/features.ts` does, instead of importing it.
- **DECLARED CHANGE not in §2.8's list: `scripts/check-hosts.mjs`** (the network gate, TS §24.1). A production build puts ONNX Runtime's script into the vision worker's chunk, and the gate reads every built file: it found `https://web.dev/cross-origin-isolation-guide/` (the text of a warning), `https://rolldown.rs/in-depth/bundling-cjs` (the text of a bundler error) and `http://www.apache.org/licenses/LICENSE-2.0` (the licence comments the bundler keeps). The first two are already allowed in the speech worker's chunk for the same reason. Three entries, each holding **in the vision worker's chunk only**; none is ever requested (the worker makes two same-origin GETs; P287's `vision-privacy.spec.ts` records every request). Without them CI's `check-hosts` step would have failed at push 1. **Decided unattended (reversible); the product's promise is unchanged: no new host in the CSP or in any request.** The model's `LICENSE.txt` and manifest carry no address with a scheme, for the same gate (a unit test holds that).
- The detector's arithmetic is in a file of its own, `face-detect.ts` (not in §4's list), so it is tested without a runtime.
- The vision worker's chunk (369 kB) is written into every build, as every worker's is; with the flag off it is never requested.

**Proofs.**
- `pnpm build:e2e:vision` builds. `pnpm e2e:media:vision --grep "warm|finds|changed"` on D1: **3 of 3** (warm succeeds and a frame of `face_static.mp4` has one face, its eyes above its mouth inside the box; `screen_only.mp4` and `footage.mp4` have none; with one byte of the model changed on its way to the worker `warm` answers `ready: false` and nothing is detected, and so with a manifest that names another digest).
- **On `dist/` (the default build) the clip page makes 13 requests at load: 0 under `/models/face-v1/`, 0 under `/ort/`, 0 for the vision worker's script; no worker is alive.** (The same on `dist-vision/` before any job: the worker is made only when needed.)
- **The eslint rule, quoted:** a scratch file importing `onnxruntime-web` under `workers/vision/`: "'onnxruntime-web' import is restricted from being used. The speech runtime is imported by workers/asr/whisper-runtime.ts only (TDR-3)"; `@huggingface/transformers` added to `vision-runtime.ts`: "'@huggingface/transformers' import is restricted from being used. workers/vision/vision-runtime.ts imports onnxruntime-web only (TDR-3, DC-27)". Both removed.
- `node scripts/check-hosts.mjs` on a production build: ok (the app shell 588.2 kB gzip, the vision worker's chunk counted in it).
- Vitest of `config/` and `workers/`: **161 passed (18 files)**. New: `pool-vision.test.ts` 7, `face-model.test.ts` 9, `face-detect.test.ts` 9, one case in `features.test.ts`. eslint, `tsc` (both projects), `check-file-tree` (913 files): clean. No golden or snapshot. Gate ok.

**Pre-answers used:** none of S1-A1 to A8. **Asked in the session (S1-A10):** yesterday's V6.4 test proxy held port 4175; the founder authorised stopping it and the old local API ("You stop them"); done. **Decided unattended:** the `check-hosts.mjs` entries; `warm({ model })`; `face-detect.ts`. **Real calls:** none.

**Found, not fixed:** nothing. **Open:** `frameClip` (P276). **Next:** P276.

---

## Entry 195 - 2026-12-03 - P276: the sampler (`frameClip`)

**Session:** S1. `frameClip` turns a clip's own files into face samples and the keys of its `FramePath`, inside its budget, holding no file another worker needs (plan D-630, §8, §6). Nothing in the product calls it yet (P278); with `vision` off nothing changes.

**What changed.**
- **New `workers/vision/sample-frames.ts`:** (1) every file opened with `getFile()` through the long path's in-place reader, never an access handle, and **the bytes of every chosen keyframe read before any decode** (D-628); (2) the keyframe pass: the sync samples inside each read's region, at most one per `KEY_STEP_MS` = 1,000, each decoded alone (`decode`, `flush`), scaled to the detector's picture, read back and closed, then detected; a 16-bin luma histogram, `still` and `edges` from the same small picture; (3) the refinement inside `budgetMs`: stretches between two keyframe samples, decoded forward and sampled `FACE_FPS` = 5 times a second: the most movement first (over `REFINE_MOVE` = 0.10 of the width), then a face lost or found, then a group of pictures over `LONG_GOP_MS` = 4,000; a stretch is begun only if one like the last would still end inside the budget (TE-37); (4) `build_frame_path` of the core. Outcome `ok`, `partial` (the budget, a failed read or a failed decode ended the refinement) or `none` (another codec, a rotation, no file, a decoder that fails on a keyframe, a detector that is not warm). **Every frame is scaled and closed inside the decoder's output callback** (TE-37's lesson).
- `vision.worker.ts`: the `frameClip` handler with the real file, `VideoDecoder` (configured as the render worker's: the clip's codec string, its display size, the file's `avcC`), canvas and detector. `protocol.ts` (additive): `FrameRead` (`path`, `startsAt`, `fromMs`, `toMs`, and `at`, the clip's recording time of `fromMs`), `FramedClip`, `VisionWorkerApi.frameClip`.
- **Additive Rust (as P272 read):** `offcut-mp4` `Demuxer::video_sample(index)` (a public door to the existing private `video_sample_meta`); `offcut-wasm-core` `SourceDemuxerHandle::video_sample_count`, `video_sample_table` (every sample's time, duration and keyframe mark in one call) and `read_video_sample` (`source_api.rs`: lines added only); `vision_api.rs` `same_shot` (the core's own histogram rule, so the threshold has one home). `load-core.ts`: `videoSampleTable`, `readVideoSample`, `buildFramePath`, `sameShot`.
- Development hook `visionFrame(budgetMs)`: the pass over the clip on screen (its one source file, whole); a refusal by a busy worker comes back as `{ refused }`.
- TS §5 rows for `sample-frames.ts` and its test.

**Two things the browser run taught, fixed here.**
- **A jump across a cut is not a move.** `face_cut.mp4` first came back `partial`: the sampler tried to refine the stretch across the cut. A move or a loss now counts only between two samples of one shot (`same_shot`); a long group of pictures still asks whatever is in it.
- **Two people are not a move from one to the other.** `two_faces.mp4` spent its whole budget (2.99 s, `partial`) refining a flip between two equal faces. The face followed for refinement is now the one sure face of a sample, or none.

**The pass's time on each fixture (D1, Chrome 158, `dist-vision`, each brought in as a real clip, budget 3,000 ms, three passes each; ms).** `face_static` 1,530, 1,135, 1,063 (20 samples, 1 key, `ok`); `face_cut` 1,661, 1,047, 928 (20 samples, 2 keys, the second `cut` at 10,000, `ok`); `two_faces` 1,530, 1,074, 1,002 (1 key at 0.5, `ok`); `screen_window` 1,693, 1,113, 940 (1 key on the window's face: Single until P281); `screen_only` 1,804, 994, 1,028 and `footage` 1,833, 973, 945 (1 key at 0.5, `ok`); **`face_moving` (a keyframe every 5 s) 2,159, 2,532, 2,586: 4 keyframes and one refined stretch of the four, `partial`, 28 samples, 11 keys.** The keyframe pass is about 55 ms a keyframe; a refined stretch about 2 s here.

**Proofs.**
- `pnpm e2e:media:vision --grep "frameClip"` on D1: **2 of 2**. `frameClip` on `face_static.mp4` gives one key and `ok` **while the open clip's render session holds its source file with an exclusive handle** (the page's own request for a writer on that file is refused with `NoModificationAllowedError` before and after the pass; the preview still stands); on `face_cut.mp4` two keys, the second with `cut` at 10,000 ms; of two passes asked at once one runs and the other is refused cleanly ("Busy"), and the next is taken. P275's three cases green on the same build.
- `sample-frames.test.ts`: 21 cases with fake files, decoder and detector (which samples; the keyframes' bytes before the first decode; times through two regions of one file and through two files; the refinement's order and its budget; a cut; two people; a read or a decode that fails; `none` for a rotation, another codec, no file, no description; cancelled; every frame closed, also when the scaling throws; the statistics).
- `cargo test -p offcut-mp4 --lib video_sample` and `-p offcut-wasm-core` (13) green; clippy `-D warnings` on both; Vitest of `workers/` and `wasm/`: **174 passed (18 files)**; eslint, `tsc` (both projects), `check-file-tree` (915): clean. No golden or snapshot; no existing test changed. Gate ok.

**Differences from the plan.** `frameClip` reads the file through `offcut-mp4`'s demuxer and the long path's block reader (`fileRandomAccess`), not byte offsets handed to JavaScript: no offset crosses the boundary. A read's `at` is given by the caller (the plan's `FrameRead` had no fields written). The first prompt stop (a `getFile()` read failing beside a handle) did not occur: P272's reading holds on the product's own file.

**Tooscut (TS §53.4):** `getImageBitmaps` read again: one forward read per batch, the frame in hand closed as the reader passes it, a `finally` on every way out: adopted for the refinement. Offcut holds no frame outside the decoder's callback at all (`docs/v6.5/tooscut-study.md`, "P276").

**Decided unattended (reversible):** `same_shot` exported from the core; refinement only for one sure face.

**Found, not fixed (for P279 and TE-39).** (1) **With a keyframe only every 5 s, one stretch (5 s of video) is refined inside 3 s; the rest of a moving speaker's path comes from one sample every 5 s.** On `face_moving.mp4` the stretch with the turn-round (5 s to 10 s) is not the one with the most movement between its ends, so it is not the one refined, and the crop will be off there. Inside the plan: the 480 px input, fewer samples a second, or a second, unhurried pass after the short is ready whose path arrives late (D-641 stores and applies one). (2) A region that starts between two keyframes has no sample until its first keyframe; the shot's first key then takes the first face found. (3) `screen_window.mp4` is followed as Single on the window's face until P281.

**Pre-answers used:** none. **Real calls:** none. **Next:** P277.

---

## Entry 196 - 2026-12-03 - P277: the framed scene (DC-9)

**Session:** S1. A scene can now follow a clip's `FramePath`: the main video's `src` is read from the path at each frame's recording time, and nothing else of the scene changes. A scene built without a path is the scene of before, value for value (plan D-633, D-640, §10). Nothing in the product gives a path yet (P278); with `vision` off nothing changes.

**What changed.**
- **`offcut-scene/src/framing.rs` (additions only; `crop_rect` and its inline tests untouched, the gate's 5b):** `loses_sides(clip)` and `crop_rect_at(clip, offset, cx)`: for a clip wider than 9:16, the 9:16 strip with its centre at the share `cx` of the width, shifted by the person's offset (an offset of 1 is half the free width, as `crop_rect`'s) and then kept inside the frame; a clip that is not wider than 9:16 gets `crop_rect`'s crop whatever `cx`.
- **`video.rs`:** `Track` holds an optional path with what turns a program time into its crop (the scene's time map, the clip's shape, the offset). `src_at(t)` takes the crop at `t` (the fixed crop with no path; else the strip at `cx_at(recording time of t)`, a held frame keeping the crop of the instant it holds), then the camera's drift, the plan's zooms and the jump zoom exactly as before. With no path the code reads `self.crop`, as it did.
- **`lib.rs`:** `build_scene_framed(input, &FramePath)` and `Scene::with_frame_path(frame, clip, offset)`. `SceneInput` is unchanged, and **`build_scene` is not edited**.
- **The render WASM (`scene_api.rs`, additions only):** `set_scene` reads one more member, `frame` (the keys), on its own: absent, empty, or keys that cannot be read or that `FramePath::from_stored` refuses are no path, never a failure. The scene it keeps is `scene_of`'s (unchanged) with the path.
- **Web:** `protocol.ts` `setScene`'s `frame?: FrameKey[]` (additive); `render.worker.ts` keeps the keys with the scene it was built from, so the export's scene, the low preview's, the thumbnails' and the poster's (every `set_scene` made again from the kept scene) are built from the same keys; with no keys the kept scene has no member and the input is the one of before. `render-cache-repo.ts` `CacheInputs.frame?`: given only for a clip with a path, so a key without one is V6.4's byte for byte.
- TS §5 rows (`framing.rs`, `video.rs`, `tests/framed.rs`, `render-cache-key.test.ts`).

**Proofs.**
- **New `crates/offcut-scene/tests/framed.rs`, 9 cases.** (1) For **every case `display_list_snapshots.rs` builds (55) and the six labeled clips**, on the snapshots' portrait clip without and with the watermark, on the landscape clip at offsets -1, 0 and 1, and on a map with a part removed: `build_scene_framed(none)` **equals** `build_scene` as a whole `Scene`, and every display list a third of a second apart is equal. (2) With a path that moves, cuts and moves again, motion off and on: the lists have the same commands from the second on, the video command keeps its slot, `dst`, opacity and mask and the strip's size, and only `src` moves, inside the frame. (3) One key: one `src` for the whole clip (x 272.25 for a centre at 0.3 of 1920); a key at 0.5 is today's centred crop bit for bit. (4) Two keys: held before and after, half way at half time, never back, slow at both ends (the middle tenth of a second moves more than five times the first and the last), under a hundredth of the width per frame. (5) A `cut` key: the old crop up to the frame before, the new one from the cut. (6) With the recording's 1.0 to 2.5 s removed, program time `t` shows the path at `t + 1.5 s`. (7) The offset shifts by its share of the free width and clamps at both edges; a centre that is not a number is the left edge. (8) 1080 x 1920, 1080 x 2340 and 720 x 1280 ignore the path (the same `Scene`); a square clip is moved.
- `scene_api.rs`: 2 new native cases (what `set_scene` reads as a path, from an input without one, with keys, with keys out of order, outside the frame, or not keys; and a path moving only the crop of a landscape clip).
- `render.worker.test.ts`: 2 new cases **on the rebuilt `offcut_render.wasm`, through the worker's own `setScene`**: without keys the strip is at 656.25 and the kept scene has no `frame`; with keys the mirror's `src.x` is the path's at 0, 2, 4, 9.967 and 10 s while the clip's own crop stays; a scene set again without keys is centred again; four kinds of keys the core cannot take leave the crop centred and never fail. `render-cache-key.test.ts`: 2 cases (no member with no path; a path and each other path is another key). The V6.2 key pinned in `start-export.test.ts` still passes, unedited.
- `cargo test -p offcut-scene -p offcut-render -p offcut-wasm-render`: green (29 test binaries). **`git status --short crates fixtures` shows no snapshot and no golden modified, and no `.snap.new`.** clippy `-D warnings` on both crates, `cargo fmt`. Vitest of `workers/render*`, `wasm/`, `persistence/` and `start-export.test.ts`: **204 passed (11 files)**. eslint, `tsc` (both projects), `check-file-tree`: clean. Gate ok.
- **No existing test was edited** (so the pre-flight's approval of P272's mechanical list, S1-A4, was not needed): `render.worker.test.ts` gained a `describe` at its end and nothing else.

**Differences from the plan.**
- **D-633 says `build_scene` becomes a call to `build_scene_framed` with `FramePath::none()`; this session's hard line says `build_scene` is not edited.** Built the other way round, with the same result: `build_scene_framed` builds through the frozen `build_scene` and gives the scene its path (`with_frame_path`), so with none the two are one scene (case 1 above proves it by equality, not by reading the code).
- "The scene cache's key gains the path's hash": the key is the SHA-256 of the canonical JSON of its inputs, so the member is the keys themselves and the hash is the key's own. `start-export.ts` `keyOf` gives the member from the stored path in **P278**, where a stored path first exists.
- A layout other than `Single` moves the crop by its `cx` like any key; what `Fit` and `Split` draw is P282 to P284.

**Tooscut (TS §53.4):** `render_media_layer` read: its crop is four numbers given to the shader per draw, so a crop that moves costs nothing but those numbers. Adopted as an idea: the path gives each frame's `src`; nothing the renderer holds is made again. Its insets on four sides and its crop after the transform are not adopted (`docs/v6.5/tooscut-study.md`, "P277").

**Decided unattended (reversible):** the path is applied after the scene is built (`with_frame_path`), also by the WASM binding, so `scene_of` stays as it was; a held frame keeps the crop of the instant it holds.

**Pre-answers used:** none. **Real calls:** none. **Next:** P278.

---

## Entry 197 - 2026-12-03 - P278: the pass beside the plan (`frame-clip`)

**Session:** S1. With `vision` on, every clip the pipeline prepares gets its path while it waits for its plan, and no job waits for one (plan D-641, D-643, §11). With `vision` off nothing runs, nothing is read and nothing is written: every existing use-case test passes unedited.

**What changed.**
- **New `usecases/frame-clip.ts`.** `startFraming(clipId, media, signal)` answers at once with `{ ready(), whenDone }` (plan §6) and two calls for the job (`sceneSet()`, `jobEnded(ok)`). The pass: the reads (a clip's one source file, whole; a short's parts in play order, each from the part file that holds it, with the joins), a warm-up, `frameClip` with `VISION_BUDGET_MS` = 3,000 (P272's measured budget), then the store. **One pass at a time** (the worker refuses a second job): a clip's pass waits in line for the one before it. The job's signal stops the pass (and cancels it in its worker when it is the one running). A model that is refused, a worker that fails or is busy, a cancel, a device that refuses the file: no path, never a failure.
- **`processPrepared` (`pipeline-steps.ts`, 450 lines):** starts the pass first; at `setScene` it reads `ready()` and gives the keys if they are there; a `finally` tells the pass its job has ended. The steps themselves moved, unchanged, into a private function. **A late path** is stored with `late: true` and then: for the clip on screen, applied at once (the scene set again with it) **only when the clip is still that clip and ready, no export runs, and the edit and the plan are the ones its scene was set with**; otherwise it is the clip's at its next open. For a short the queue prepares in the background the scene is never set again: its row is marked `posterStale` (P286 redraws the poster). A background short's pass still running when its job ends is stopped (plan §11: "a short's pass ends with its job") and nothing is stored; P286's quiet upgrade frames it later. An opened short reads its stored path and runs no pass (an opened short writes nothing, D-585).
- **Every scene set again carries the same keys:** the clip store holds them (`frame?`, `setFrame`, `sceneFrame()`; `reset` and the next clip keep nothing), and `review-update.ts` (three calls), `control-preview.ts` (the preview's reload on a fresh worker) and `start-export.ts` (`keyOf`: the export cache's key, only when the clip has a path) read them. The export's own scene is the worker's kept one (P277).
- **New `persistence/frame-store.ts`:** `clips/<clipId>/frame.json` = `{ v: 1, keys, outcome, found, late? }`, written under `frame.json.tmp` then moved; a file that cannot be read or is not this shape is no path. **It is never written for a clip whose directory is gone** (`opfs.writeBeside`), so a pass that outlives Start over does not make the clip's folder again. `opfs.ts` (additive): the two paths, `writeBeside`, `readText`.
- **`found`:** the recording times of the samples in which a face was found (D-644's poster reads them in P286). The vision worker reads them off the samples its path is built from; `FramedClip` gains the member (`protocol.ts`, V6.5's own line). The sampler and its tests are unchanged.
- **`cancel-job.ts` (DECLARED CHANGE, as the prompt names it):** the pipeline's scope asks the vision worker too, **only in a build with `vision`**; without it the list is the four of before.
- **Warm-up:** one call when a clip's run starts and one when a long job's run starts (`warmVision`; off: nothing). Because the vision worker is ended after 60 s without a job (DC-25), every pass also asks for the warm-up first: on a live worker it answers at once.
- **`persistence/schema.ts` (additive) `ShortRow.posterStale?`** (no structure version) and `shorts-repo.ts` `markPosterStale`, one read-write transaction.
- **Development hooks:** `visionOff()` (a key in the tab's session, read only where `DEV_HOOKS` holds, as DC-24's `directorOff`) and `visionStored(clipId?)` (the file on the device and the keys of the scene on screen). `eslint.config.js`: the four import edges of `frame-clip.ts`. TS §5 rows.

**Proofs.**
- **`frame-clip.test.ts`, 23 cases, each compared with the same job run with `vision` off** (its worker calls in order, its events, its records, the clip's state): in time (one scene, with the keys; the file; the clip's one read inside the budget); nothing to follow (stored as that, the scene of before); late and untouched (the job ends as without vision, then the file with `late` and a second scene with the keys); late but edited, exporting, or another clip on screen (stored, the scene left alone); the device refusing the file; cancelled (ends as a cancelled job without vision, nothing stored; a pass in flight is cancelled in its worker); the model refused, the warm-up failing, the pass failing, the worker busy (the run without vision, nothing stored); a failed job stops its pass; a short's reads and joins; a background short in time, still running at its job's end (stopped, nothing stored), and late (stored as late, its row marked, the scene never set again); an opened short (its stored path, no pass, nothing written); one pass at a time; the warm-up; the flag off and `visionOff` (nothing touched).
- `frame-store.test.ts` 16 (on a file system in memory: the temporary name then the move; a second write; a clip that is gone; a device that refuses the write or the move; eleven kinds of file read as no path). `shorts-repo-stale.test.ts` 2, `cancel-job-vision.test.ts` 2, `clip-store-frame.test.ts` 3.
- **Vitest of `usecases/`, `persistence/`, `state/`, `workers/`: 1,042 passed (69 files); before this prompt the same folders gave 996: up by the 46 new cases and nothing else. No existing test file was edited.** eslint, `tsc` (both projects), `check-file-tree`: clean. Gate ok.
- `vision-framing.spec.ts` gains three cases, **written here and run once with P279's run (F-22)**: a dropped clip gets `frame.json`, its scene is built with it, the preview's strip is on the face in both shots and stays there after a style change; a reload keeps the file; Start over removes it.

**Differences from the plan.**
- "The clip's restore reads `frame.json`": the product restores no dropped clip after a reload (`start-app.ts`: "V7: restoreClip()"); its files stay on the device until the next clip is dropped. What exists is the preview's reload on a fresh worker, which takes the keys from the store, and the opened short, which reads its file. The spec's "a reload keeps it" therefore checks that the file is still on the device, whole.
- `regionsOf` is not called: `frame-clip.ts` importing `prepare-short.ts` would close a circle of imports (`prepare-short` → `pipeline-steps` → `frame-clip`). The pass uses the same rule (the part file that covers the part) on the parts' own spans.
- The late mark is kept twice: in the file (`late`), which cannot race, and on the short's row, which the prompt names. The row's other writes read and write in two steps (V6.4's `updateState`), so the mark is written in one transaction and can at worst be lost, never put an older state back.

**Decided unattended (reversible):** a background short's unfinished pass ends with its job (the plan's sentence, taken literally); a pass with no key is stored (`outcome` says why), a pass that could not run (no model) is not; "exporting" is every export state but `idle`, `done` and `failed`; "untouched" is the same edit (by value) and the same plan (by identity) as when the scene was set.

**For P279.** The product's own pass now uses the vision worker when a clip is brought in; P276's two `frameClip` cases call the development hook right after the clip is ready and must first wait for the product's pass to be over (`visionStored().stored`), or the worker may answer "Busy".

**Pre-answers used:** none. **Real calls:** none. **Next:** P279.

---

## Entry 198 - 2026-12-03 - P279: `vision-framing.spec.ts`

**Session:** S1. The framing is proven in the browser the product runs in, on the derived fixtures, against their recipes; and vision off is proven to be the flags build. Three faults of the product were found by measuring and are fixed here; one reading of P278 is corrected.

**What the measurements found, and what changed.**
- **A source with few keyframes had one stretch followed (P276's known risk).** `face_moving.mp4` (a keyframe every 5 s) came back `partial` with 11 keys: the walk was followed for 5 s of its 16. **The finishing pass** (`frame-clip.ts`, `VISION_FINISH_MS` = 20,000; plan §8 "As measured (P272)" names it as the choice inside the plan): a clip **on screen** whose pass ended `partial` is read again once it is ready, and the fuller path replaces the first in the file and, under D-641's rule, in the scene. It has the lowest priority there is: a new pass, an export, a change by the person, the clip leaving the screen or the job's signal stops it in its worker, and the first path then stays. A short the queue prepares is not read again (P286's quiet upgrade is the place for those: their file says `partial`).
- **The seconds after a clip's last keyframe had no sample at all** (and those of a short's part before its first keyframe). `sample-frames.ts`: the group of pictures of a region's last keyframe sample, up to the region's end, and the frames from the region's start to its first keyframe (decoded from the keyframe before the region), are stretches too when they last longer than `LONG_GOP_MS` (D-630's "a group of pictures longer than 4 s").
- **`DEAD_ZONE` 30% → 20% (tuning round 1 of 3; TS §46.4 gave 30% as an assumption for TE-39).** With 30% a move begins only once the face is 15% of the crop's width off the centre, which is TE-39's line itself. New `offcut-vision/tests/follow_line.rs` (the recipe of `face_moving.mp4`, sampled five times a second): **30%: 90.3% of frames inside the line, the worst 16.7% of the crop's width; 24%: 100%, 13.6%; 20%: 100%, 12.2%; 16%: 100%, 10.5%.** 20% is taken: the reference speaker's own sway is about 10% of the crop's width, and at 16% the still fixture would no longer be a still crop. `tracking.rs`' twelve cases pass unedited (they name the constant). TS §46.4 says so.
- **Correction to Entry 197.** A background short's pass still running when its job ends is **not** stopped: it finishes inside its budget and its path is stored as late, with the row's poster marked (P278's own words: "afterwards `whenDone` stores a late path"). Only a failed or cancelled job stops its pass. `frame-clip.test.ts`' case for it now says so.

**The spec: 18 cases on `dist-vision` (D1), each on a clip the product itself prepared.** P275's three and P276's two (the two `frameClip` cases now wait for the product's own pass to end before they use the worker); P278's three, run here for the first time (a dropped clip's `frame.json`, its scene built with the path, the strip on the face in both shots and still there after a style change; a reload keeps the file; Start over removes it); and P279's ten (item 8 is two cases):
1. **The still face:** one key; the same strip at five times across the clip (under half a pixel); within 10% of the crop's width of where the detector, alone, finds the face.
2. **The walking face:** every half second of the clip against the recipe, with the speaker's own place inside the reference picture read time by time from the still fixture by the detector alone (a person sways: 0.496 to 0.564 of the picture's width). **38 of 38 reads inside 15% of the crop's width; the worst 14.2%.** Each of the eight named times inside; never against the face's direction; about 512 px travelled.
3. **The cut:** the nine frames before the cut hold the left shot's crop, the nine after it the right shot's, each read at its start and half way through; no middle value.
4. **Two faces, a screen, footage:** every key at the middle, the strip at 0.5 at three times each.
5. **The export against the preview:** three frames of the walking face, the speaker's band of the picture, SSIM **0.979, 0.970, 0.990** (another place of the walk: under 0.8).
6. **Identity:** `speech_60s_landscape.mp4` through `dist-flags` and through `dist-vision` with `visionOff()`: **the same stored clip record, transcript, edit state and export cache key; the same audio packets, frame count and size; the least frame PSNR at least 40 dB** (`flags-identity.spec.ts`' measure); no `frame.json` on either.
7. **The drag:** a small drag shifts both shots by the stored offset; dragged as far as it goes, the shot on that side is held at the frame's edge and the other is shifted by half the free width; the scene keeps the path.
8. **A cancel during the pass:** the clip is kept without `frame.json` or its temporary name, and the worker takes the next pass at once. **A model that fails its check:** a ready clip, nothing stored, the centre crop at both shots.
9. **The long path:** `long_12min.mp4` with the fake API on `dist-flags` and on `dist-vision`: the same six rows, titles and order of readiness; on the vision build **every short has its path** (six of six `ok`, two keys each, all late: with the fake Director's instant answers a short is ready before its pass ends).

**Faults of the spec's first run, not of the product (each read before it was changed).** Six of the eighteen failed first: a missing `trackSaves` before a style change and a drag (two cases); a picture asked of a sought video before its frame was there (P275's case, a race under load); the cut read without regard to the program's frames (the crop jumps on a frame boundary, 1/30 s apart: the product was right); the export compared with the frame after the one the preview shows; a drag expected to reach the edge from a centred face (a full offset is half the free width: the product was right); a cancel set up with a hung render worker, which on the cuts path stops the run before its last stage is shown.

**Found, not fixed (not vision's).** The paused preview's picture at a time is the export's frame **one before** that time, at all three times read (the preview shows the last frame its decoder gave). It is V6.4's behaviour; the crop is the same in both. For the session report.

**Proofs.**
- `pnpm e2e:media:vision` on D1: **18 of 18 (20 with the two set-up checks), 11.0 min**, after the first full run (12 of 18) and the re-runs of the six. `pnpm e2e:media:flags` for `flags-identity.spec.ts`, the spec unchanged: **3 of 3**.
- `cargo test -p offcut-vision`: `follow_line` 2 new, `tracking` 12 and `shots` 8 unedited; clippy `-D warnings`, fmt. Vitest of `usecases/` and `workers/`: **1,049 passed (69 files, with `persistence/` and `state/`): 1,042 before, and the 7 new cases**. `sample-frames.test.ts` 22 (1 new: the tail, a tail of four seconds or less, a part that starts between two keyframes). `frame-clip.test.ts` 29 (6 new for the finishing pass; 1 rewritten for the correction above).
- **Two expectations of P276's own `sample-frames.test.ts` changed with the sampler's new stretch, quoted:** `["decode 1", "decode 1", "decode 1", "decode 150", "decode 150"]` → `[…, "decode 150", "decode 150", "decode 150"]` and `w.frames.made` `3 + 300` → `3 + 450`; `samples: 3 + 24 + 24` → `3 + 24 + 24 + 24` (a 15 s file with keyframes at 0, 5 and 10 s now has its last five seconds read). No test that existed at the base was touched.
- eslint, `tsc` (both projects), `check-file-tree`: clean. Gate ok. The three keyed builds were rebuilt with this commit's code.

**Tooscut (TS §53.4):** `render-engine/tests/transition-videos.test.ts` read: its clips are recipes made by the suite, so the expected picture at a frame is known. Adopted as an idea: the vision fixtures are recipes and the spec computes the face's place from them (`docs/v6.5/tooscut-study.md`, "P279").

**Decided unattended (reversible):** the finishing pass, for the clip on screen only, at 20 s; the tail and head stretches; `DEAD_ZONE` 20% (round 1; cases 2 and 3 pass, so no second round); the export's comparison at 45 x 40 on the speaker's band, against the frame the preview shows.

**For P280 (TE-39).** `REFINE_MOVE` = 0.10 of the frame's width is 32% of the crop's width: a face that moves less than that between two keyframes a second apart is not refined, and is then followed from one sample a second. The fixtures do not show whether that holds the line; the founder's walking-speaker video will.

**Pre-answers used:** none. **Real calls:** none. **Next:** P280.

---

## Entry 199 - 2026-12-03 - P280: the speed gate on the product (TE-38); CP 1 (answer pending)

**Session:** S1, its last prompt. The founder's speed gate measured on the real product: **every line passes.** Tracking measured on the fixtures and on real exports. The CP 1 page is made; **the CP 1 answer is pending.** Documents only: no product code changed in this prompt.

**CI.** Setup's run (47018090872, commit `3c1992e`) had failed in `ci` at "Golden frames": the test process ended by SIGSEGV on llvmpipe, twice (known issue 11, D-522); no golden's reading was under its line. The one allowed re-run: **attempt 2 green, `ci` and `e2e-media`.**

**TE-38 (D-620, D-622; `docs/v6.5/experiments.md`).** Off (`dist-flags`) and on (`dist-vision`), alternated, three runs each on the three gate sources, the network replayed at its recorded latencies, the product's own pass (no scratch worker), each run a fresh profile (so the vision build's 27 MB runtime file is fetched and compiled in every run):
- **M1, the first short ready:** 51.50 → 52.44 s (line 54.58), 43.71 → 44.04 (45.90), 42.93 → 43.95 (45.08): **pass** (+0.3 to +1.0 s, 0.7% to 2.4%).
- **M1b, `preparing_shorts`** (recorded): 42.98 → 43.73, 37.02 → 37.44, 36.90 → 37.96: inside its lines.
- **M2, all shorts ready:** 93.99 → 94.91 s (98.69), 75.62 → 76.03 (79.40), 79.35 → 80.36 (83.32): **pass** (+0.4 to +1.0 s, 0.5% to 1.3%).
- **M3, opening a short:** median 453 → 498 ms (+45 ms; line +200): **pass.**
- **M4, an export: pass, after a first read 29 ms over its line.** Three exports a build, not alternated: off median 21,871 ms (range 21,846 to 22,119), on 23,148 (line 23,119). Measured again, alternated, eight exports a build, with the export's own stage times: off median 22,725, on 21,959; drawing, encoding, decoding and sound take the same on both. Every export counted: off (11) median 22,144 ms, range 21,846 to 23,639; on (14) median 22,554, inside the range. **No change was made to the product**: neither of the two changes the prompt allows was used.
- **M5, a 60 s clip on `/app`:** 8.07 → 8.11 s (line 8.65): **pass.**
- **M6, the work is not done late:** **74 of 75 shorts (98.7%) had their path when marked ready (line 80%); 75 of 75 within 5 s after `shorts_ready`: pass.** 4 late. The pass: 2,368 ms at the median, 3,475 at the most. **73 of the 75 passes ended `partial`** (a keyframe about every 5 s).
- **The real network, vision on (recorded, not gating):** the lists ready in 156.0 s (one Groq "busy" pause of 60 s, continued), 71.0 s and 70.3 s; 19 of 21 shorts framed when ready.

**TE-39 (tracking).** Fixtures: the still face's crop is still in every frame; the walking face is inside 15% of the crop's width in 38 of 38 reads (worst 14.2%). Real exports, the face within 15% of the picture's middle, framed against the centre crop: the founder's walking-speaker video 99%, 100%, 95% against 0%, 1%, 55%; a two-camera podcast 85%, 95% against 0%, 18%; a podcast 88%, 87% against 50%, 36%.

**Found, not fixed here (the session report's first items).**
- **At a camera cut the crop does not always jump.** On the two-camera podcast it stays where the first speaker was for about 3 s, or slides across up to 5 s; in those seconds the centre crop is the better picture. Cause: with a keyframe every 5 s, one stretch of a short is sampled finely inside the budget and the rest once every 5 s, the path eases across the whole gap, and the two cameras' pictures look alike to the histogram. CP 1's questions 7 and 8 show both moments. Proposed as `P280a`: finish a partial path in the background once the list is ready; take a face that moves faster than a person can as a shot change.
- **A screen recording with a webcam window is framed on the window** (`hk-QcuoOgv2LI0`: keys at 0.84 of the width). The layouts of P281 to P287 are what it needs; it is not among CP 1's pairs.
- From P279: the paused preview shows the export's frame one before the scrub time (V6.4's behaviour).

**CP 1** (`C:/Users/Mayan/v6.5-review/cp1/index.html`, outside the repository; the key sealed in the kit). Eight measured facts first, four things worth knowing (the two faults above, the photo video, nothing live changed), then **eleven questions**: 1 to 6, "Which would you post?" on six blind pairs, the same short exported from `dist-flags` and `dist-vision`, sides shuffled by a seeded generator (two from the walking-speaker video, one from `tar-auBiZ41TBRQ`, one from the two-camera podcast, two from the other podcast); 7 and 8, "did the picture slide sideways while the speaker stayed where they were?" at 0:38 and 0:05 of the two-camera podcast's other short (recommended: Yes, the known fault); 9 to 11, the button (its name and look at 1,280 px; the sweep; the phone's icon pill; recommended: Yes to each). The page opens with its 15 videos and 4 pictures, and its answers download as a file.

**The session's end.** `cargo test --workspace`: **1,520 passed, 0 failed, 5 ignored** (floor 1,471). Vitest: **1,268 (88 files)** (floor 1,164). `pnpm e2e`: **59** (floor 59). `pnpm e2e:media:vision`: **18 of 18** (20 with the two set-up checks). `flags-identity.spec.ts` on the two builds: **3 of 3**, unchanged. `cargo deny check`: advisories, bans, licenses, sources ok. Gate ok.

**Real calls and cost.** Groq (free tier): one 60 s clip and three long sources (87.6 min of audio; with P272's two, about 2.3 h today); one "busy" pause, continued. DeepSeek: the ledger 1,125,982 → 1,268,590 micro-USD in this prompt (**$0.143**: one clip plan, the Director and the plans of the walking-speaker video and `tar-auBiZ41TBRQ` for the pairs, and of the three real-network runs). **V6.5 so far $0.247 of F-7's $2.** No call was replaced: **no "real call owed".**

**Decided unattended (reversible):** M4 judged on every export measured, the first three included; the pairs' three "other face videos" are one short of the two-camera podcast and two of the other podcast (the screen source is not a face video; the podcast's second short is kept for questions 7 and 8, so that it does not name a pair's side); no cold-cache run apart (every run is cold).

**Pre-answers used:** S1-A1 (the $2 counted from today), S1-A2 (push 1 as written), S1-A3 (the real transcriptions). **Next:** the founder's CP 1 answer, then `Run S2`.

---

## Entry 200 - 2026-12-04 - CP 1 answered; S2's opening round

**Session:** S2, its first step. Documents only. Push 1's CI run (47110215424, commit `24a70ba`) was green on the first attempt (`ci`, `e2e-media`): S1 ended green.

**CP 1's answer (the founder, 2026-12-03; decoded with the kit's sealed key).**
- **Blind pairs: the framed short was chosen in 5 of 6**: pairs 1 and 2 (the walking speaker), 4 (the two-camera podcast), 5 and 6 (the podcast). **Pair 3 (`tar-auBiZ41TBRQ` #3, photos and clips): the centre crop.** A face in a photo is not to be followed: carried into P281.
- **Questions 7 and 8** (the picture sliding sideways at 0:38 and 0:05 of the two-camera podcast's other short): **Yes, Yes.** The camera-cut fault of Entry 199 is confirmed and becomes **`P280a`**, run before P281: a `partial` path is finished in the background once the list is ready; a face that moves faster than a person can is a shot change.
- **The button** (its name and look, the sweep, the phone's pill): **Yes, Yes, Yes.** Kept as built.
- Recorded in plan §18.2; §1A item 7 ticked.

**S2's opening round (2026-12-04; `session-answers.md` in the kit, S2-A0 to S2-A11).** The founder runs S2 overnight: every question was asked before any work, and nobody is asked again.
- **S2-A0, for this session only:** the runner's "(S) stops the chain" is replaced by the founder's table of fallbacks ("Approve all"): a screen shot that still comes out Centre is forced to Fit; an existing golden, snapshot or test that would change, or a test that cannot be made green, is reworked, else the prompt is reverted, marked "deferred to the founder" and the run goes on with what does not depend on it; a blur that cannot be made, or that is too slow, ships as the plain fill; a privacy difference is fixed, else nothing that causes it is committed and nothing is pushed; a failed speed gate gets its two changes, then CP 2 with the failing lines first and no push; a red suite is fixed or recorded with no push; where the plan is silent, today's behaviour or the whole frame. Never: `main`, a force-push, a merge, a tag, the PR marked ready, a setting of a service, an existing golden or snapshot modified, a test weakened, a pixel in a request.
- **S2-A1 (D-638): option A.** `DrawCmd::Backdrop` stays a new variant; each of the about 14 test matches it breaks gains the one token, quoted before and after in P282's entry; the gate gets a guard for `timemap_identity.rs`; `video_of` is not changed. Recorded under plan §2.6's "As read" note.
- **S2-A2:** a still photo or montage picture with a face keeps **the centre crop**. **S2-A3:** Fit's fill is **the blurred, dimmed copy** (`BACKDROP_DIM` 0.35). **S2-A4, S2-A5:** text in Split and in Fit as the plan lays it out. **S2-A6:** text moves off the face **only at the default placement**. **S2-A8, S2-A9:** old shorts are framed quietly, and posters take the plan's rule.
- **S2-A7, a change of copy:** the first-run note reads **"Setting up framing (once)"**, not the draft's "Getting face framing ready (one time)". Plan §13's row changed, with its "was".
- **S2-A10:** push 2 as written (a draft PR, only if every suite is green). **S2-A11:** real calls as planned; when DeepSeek's credits or the cap end, calls are mocked and listed as "real call owed", and the session does not stop (F-21, said again by the founder today).
- Every technical point is the agent's: the prompt's stated default or its recommendation, each listed as "Decided unattended (reversible)".

**Counts.** None run (documents only). Gate ok. **Spend:** none. **Next:** `P280a`.

---

## Entry 201 - 2026-12-04 - P280a: the camera-cut fix (CP 1's change)

**Session:** S2. **Pre-answers used:** CP 1's "Yes, Yes" to questions 7 and 8 (Entry 200); S2-A0 (nobody is asked again); S2-A8 ("old shorts are framed quietly", which this prompt starts for the shorts whose path ended `partial`). **No request changed; no frame, image or pixel leaves the tab (INV-28).**

**The fault (Entry 199; TE-39).** On a two-camera video the two pictures look alike to the luma histogram, so a camera cut was not a shot boundary; and a source with a keyframe about every 5 s ends the 3 s pass `partial`, sampled once every 5 s. The crop then slid from one speaker to the other across 1.5 to 5 s, or stayed where the first speaker was.

**What changed.**
- **A face that jumps is a cut** (`offcut-vision/src/shots.rs`: `face_jump`, `JUMP_MIN` 0.12, `JUMP_SPEED` 0.75; used by `shots_of` beside the histogram). Between two samples that each hold exactly one sure face: the centre moves more than 12% of the width, faster than 75% of the width a second, no face is left where the old one was, and none was already where the new one is. Through WASM as `face_jump` (`vision_api.rs`, `load-core.ts`).
- **The cut's own frame** (`workers/vision/sample-frames.ts`): after each finely read stretch, every frame between two neighbouring samples where the face jumped is decoded and read (at most `JUMPS_PER_STRETCH` 2 a stretch, 16 frames each, under the same budget rule), so the `cut` key is on the new camera's first frame. The pass also checks for a cancel before each detection.
- **A partial path is finished** (`usecases/frame-clip.ts`, new `usecases/frame-existing.ts`): the short on screen as before; an opened short whose stored path is `partial`; and, once the list is ready (after `prepared`, and after "Back to all shorts"), every ready short whose path is `partial`, one at a time in the background (`finishStored`). The budget is half the clip's length, 20 s to 120 s (`finishBudget`). It gives way at once to an opened short, an export, a new run, a hidden list and the pass of a newer clip. `frame.json` gains `finished` (optional; read only when `true`), so nothing is read twice. An opened short's read no longer waits behind the background line.
- **One stray second face no longer costs a shot its path** (`tracking.rs`, `kind_of`): the interim rule counted "any sample with more than one sure face"; it now counts samples with exactly one (at least `SURE_SHARE`). Found on the founder's walking speaker once shorts were read in full (1 sample of 100).
- Development only: `dumpClip` in the vision worker and the `visionDump` hook (the samples of a clip, for TE-39 and P281); refused outside a development or test build.

**Two of V6.5's own tests changed scenario (P274's, not base tests; the assertions are the same).** Their "moves" were faster than a person and are camera cuts now. `a_move_takes_at_least_min_pan…`: before `samples.extend((21..=40).map(|i| one(i * 100, 0.6)));` and `(cx(&path, 4_000) - 0.6).abs()`, after `one(i * 100, 0.5)` and `- 0.5`. `more_than_600_keys_are_thinned_to_600_and_every_cut_is_kept`: before `{ 0.3 } else { 0.7 }`, after `{ 0.4 } else { 0.5 }`. One expectation of `frame-clip.test.ts` gained `finished: true` (stronger). No golden, snapshot or base test changed.

**Measured on the real product (D1; the network replayed, no paid call; `experiments.md` TE-39).** `us-f1NNmiz547U` #2, the short of questions 7 and 8: 2 cut keys and 4 slides before, **10 cut keys and no slide** after; the face inside the 15% line in 85% of samples before, **100%** after (119 of 119). #7: 95% to 99%, the second speaker centred from the first frame after the cut. The walking speaker: no cut invented (#0: 3 cut keys before and after, 100% inside; #6: 95% to 97%). The finishing run: 119.7 s for the podcast's 9 shorts, 46.6 s for the walking speaker's 7, all `ok` after it.

**Decided unattended (reversible).** `JUMP_MIN` and `JUMP_SPEED` (a person crossing a medium shot reads 47% of the width a second in the tables; the smallest of the podcast's cuts moved the crop 0.16 of the width between two frames); the two "is the old face still there" guards; the frame-by-frame read and its caps; `finished` in `frame.json`; finishing an opened partial short on screen; `frame-existing.ts` created now (P286's file, which P286 extends); the finishing budget; the opened read leaving the line; the development hook; the two test scenarios above.

**Files.** `offcut-vision` (`shots.rs`, `tracking.rs`, `lib.rs`, `tests/shots.rs` +6, `tests/tracking.rs` +4); `offcut-wasm-core/src/vision_api.rs`; `web/src`: `wasm/load-core.ts`, `workers/protocol.ts` (lines added only), `workers/vision.worker.ts`, `workers/vision/sample-frames.ts` (+ test, +6), `workers/vision/core-rules.worker.test.ts` (new: the real WASM core's rule), `persistence/frame-store.ts` (+ test), `usecases/frame-clip.ts` (+ test), `usecases/frame-existing.ts` (+ test, new), `usecases/run-source-pipeline.ts` (two calls), `usecases/dev-faults.ts`, `ui/dev-hooks.ts`, `eslint.config.js` (four allowances); TS §5 rows; plan §4, §5 (row 280a), D-634's "As built"; `experiments.md`.

**Counts.** `cargo test -p offcut-vision -p offcut-wasm-core`: 2 + 14 + 16 and 13, green; clippy `-D warnings` and `cargo fmt --check` clean. Vitest of `usecases`, `persistence`, `workers`, `wasm`, `state`: 1,086 in 71 files, green. `tsc` (app and e2e) and ESLint clean. `e2e:media:vision` on the rebuilt `dist-vision`: 18 of 18 (20 with the two set-up checks; 10.9 min, D1), first run. Gate ok. **Spend:** none (DeepSeek's ledger unchanged at 1,268,590 of 3,021,791 micro-USD). **Open:** `dist` and `dist-flags` are older than `web/src` (rebuilt before their suites, P286 to P289); TE-38's M3 and M4 again in P288 with the finishing run present. **Next:** P281.

---

## Entry 202 - 2026-12-04 - P281: shot kinds; doubt shows the whole frame

**Session:** S2. **Pre-answers used:** S2-A0 (nobody is asked again; a screen still Centre would be forced to Fit and recorded: not needed); S2-A2 ("a photo keeps the centre crop"); AQ-2 (a pair that fits one crop is framed together); F-5 (any doubt shows the whole frame). **No request changed; no frame, image or pixel leaves the tab; no paid call (the dumps ran on the fake API).**

**What it does.** Each shot is now decided Single, Split, Fit or Centre by `offcut-vision::layout::decide` (new `layout.rs`), and `build_path` gives Fit and Split their keys: one key at the shot's start with `cut` set, `cx` 0.5 and the layout; Split carries `top` (the whole frame) and `bottom` (the median box round the faces over the shot, grown by 8% of the frame on each side, clamped). The scene still reads only `cx`, so a Fit or Split shot renders as the centre crop until P284 draws the layouts. A shot under `MIN_LAYOUT_MS` 1,500 takes its longer neighbour's decision; a portrait clip is never Fit or Split.

**The rules as built (D-636, with what TE-39's 77 dumps changed; plan §2 D-636 "As built").**
- **Single:** one sure face in at least 80% of the samples. One sure face at least twice as high as every other counts as the one (`DOMINANT`: a commentator in front of a film poster). A speaker half hidden by a hand or a microphone counts: sure in at least 60% (`SEEN_SHARE`), the rest unsure finds where that face sits.
- **A pair that fits (AQ-2):** two or more faces in at least 80% of the samples (and at least `GROUP_MIN_SAMPLES` 3), never wider than 70% of the crop: followed on the group's middle, with the group's zone.
- **Split:** the picture is screen-like, the faces are small (median height at most `WINDOW_FACE_MAX` 0.25 of the frame) and nearly every sample's faces are inside one box of at most 35% of the frame that stays within `WINDOW_STILL` 0.06. Two people in one small window are Split, not Fit (`hk-JVhiHjqQNwc`).
- **Fit:** a screen with no face; a screen with faces elsewhere, too seldom, or in a window that moves; people too far apart; and every doubt.
- **Centre:** nobody and no screen (footage); and a photo of a person held still (S2-A2: the picture does not change and the face is exactly where it was).
- **Screen-like**, measured: the share of the picture exactly unchanged since the sample before (median over the shot) at least 0.90 with an edge density over 0.072, or at least 0.96 over 0.008; with no face at all, 0.70 over 0.072 (a chart being drawn).

**Two things the dumps found that the plan did not have.** (1) The sampler's `still` ("within 8 luma levels") read 0.92 on a calm talking head and 0.97 on a screen; it is now **exactly unchanged** (`STILL_LUMA` 2), measured against the sample before in time (`stillInOrder`), which reads 0.93 to 0.99 on screens and at most 0.88 on a camera with a person. (2) **A picture that changes all at once is a cut** (`shots::changed_at_once`, `STILL_DROP` 0.30, `STILL_GAP_MS` 1,000; `cut_between` = histogram, face jump or this): one podcast range held 12 camera cuts neither earlier rule saw. The sampler reads the exact frame of any such cut (`cutBetween` replaces `faceJump` in the worker's dependencies).

**Measured (TE-39's kinds, `experiments.md`; D1).** 299 shots of at least 1.5 s from 70 ranges of the 14 videos and the 7 fixtures, each named from its frame: **258 of 274 agree (94.2%; 25 pieces of B-roll left out as either way); every screen shot is Split or Fit; none is Centre.** Split 17 of 17, Fit 46 of 46, Single 173 of 181 (8 shown whole: the face sure in 55% to 79% of samples), Centre 22 of 30 (7 shown whole, 1 followed). The line (at least 90%, no screen Centre) is met.

**V6.5's own tests changed (P274's and P276's, not base tests; quoted).** `tests/tracking.rs` and `tests/follow_line.rs`, the sample helper: before `still: 0.9,` after `still: 0.8,` (0.9 with edges 0.1 now reads as a screen; the tests are about a person in front of a camera). `tests/tracking.rs`: before `fn until_the_layout_decision_a_shot_without_exactly_one_sure_face_keeps_the_centre_crop()` after `fn a_shot_without_one_sure_face_is_one_key_at_the_middle_with_no_zone()` (same assertions: `cx` 0.5, no zone). `sample-frames.test.ts`, `pictureStats`: before `expect(pictureStats(picture(() => 103), first.grid).still).toBe(1);` after `…(() => 101)…toBe(1);` and `…(() => 102)…toBe(0);`; its fake `faceJump` dependency is `cutBetween`. No base test, golden or snapshot changed.

**Decided unattended (reversible).** Every constant above that the plan did not fix (`STILL_LUMA`, `STILL_DROP`, `STILL_GAP_MS`, `SCREEN_STILL`, `SCREEN_TEXT`, `SCREEN_STILL_PLAIN`, `SCREEN_EDGES`, `SCREEN_STILL_EMPTY`, `WINDOW_FACE_MAX`, `WINDOW_STILL`, `WINDOW_GROW`, `STRAY_SHARE`, `DOMINANT`, `SEEN_SHARE`, `GROUP_MIN_SAMPLES`, `PHOTO_STILL`, `PHOTO_FACE_STILL`, `PHOTO_MIN_SAMPLES`); the redefinition of `still`; the all-at-once cut; a large face never Split; a frozen picture with small faces Fit (a slide or a poster) and with a large face Centre; a still, plain picture with a small moving face is a stage and its speaker's shot; the short shot's tie goes to the shot before; the dumps taken from 5 ranges a video through the clip path. **Known limits (TE-39):** a photo that is zoomed cannot be told from footage (one face is followed, several show it whole); a screen showing moving video with no face keeps the centre crop; a motionless speaker on a still wide stage reads as a window.

**Files.** `crates/offcut-vision`: `src/layout.rs` (new), `src/tracking.rs`, `src/shots.rs`, `src/lib.rs`, `tests/layout.rs` (new, 17), `tests/shots.rs` (+3), `tests/tracking.rs`, `tests/follow_line.rs`; `crates/offcut-wasm-core/src/vision_api.rs` (`cut_between`); `web/src`: `wasm/load-core.ts`, `workers/vision.worker.ts`, `workers/vision/sample-frames.ts`, its test and `core-rules.worker.test.ts`; `docs/technicalspec.md` §5 rows; plan §5 row 281 and D-636; `experiments.md`.

**Counts.** `cargo test -p offcut-vision -p offcut-wasm-core`: 2 + 17 + 17 + 16 and 13, green; clippy `-D warnings` and `cargo fmt --check` clean. Vitest of `workers`, `wasm`, `usecases`, `persistence`, `state`: 1,089, green. `tsc` (app and e2e) and ESLint clean. `pnpm e2e:media:vision` on the rebuilt vision build: 20 passed (18 and the set-up), 11.2 min. Gate ok.

---

## Entry 203 - 2026-12-04 - P282: the renderer's second path (DC-8)

**Session:** S2. **Pre-answers used:** S2-A1 ("A": every test match on `DrawCmd` gains `| DrawCmd::Backdrop { .. }`, quoted before and after; the gate gets a guard for `timemap_identity.rs`; `video_of` is not changed); AQ-1 (F-17 row 5); S2-A0. **No existing golden or snapshot changed; no request changed.**

**What it does.** A display list may now start with a fill and hold one or two videos from the one decoded frame: the shapes Fit and Split need (D-637). `offcut-scene` gains `DrawCmd::Backdrop { src, blur, plain }`. In `offcut-render`, `render` and `render_to_image` first ask V4's rule (`composite::video_of`); a list it accepts is loaded and drawn by the calls that drew it before, in the same order. Only a list it refuses is read by the new `layered.rs` (`layers_of`: a `Backdrop` first, its `src` a part of the frame; then one or two `Video { Main }`, each opaque, unmasked, `src` a part of the frame, `dst` inside the canvas, not overlapping; then the overlay's commands with no video or fill among them); every other list is `Unsupported` as before. `Compositor::draw_layered` clears the target to the fill (in this prompt the plain colour over black; the blur is P283's), draws the held frame once per video inside a scissor on that video's pixels (V4's video shader paints black outside its rectangle; the scissor keeps that off the fill and the other video, by the shader's own pixel-centre test), then the overlay. The second video has its own placement buffer and bind group over the same frame texture (`SecondVideo`), made again only when the frame's texture is another.

**The old path, byte for byte.** `video_of`'s body is as it was but for one arm the compiler requires (`DrawCmd::Backdrop { .. } => return Err(RenderError::Unsupported)`: no list that existed before holds the variant); `VideoPass::load`, `load_image`, `draw` and `Compositor::draw` are untouched (the additions to `video_pass.rs` are a separate `impl` and one free function). Proved three ways: the 29 existing goldens pass unchanged (`golden_frames.rs`, 33 tests); `tests/layered.rs` asserts the path taken (`path_of` = `Simple`) for every style and kind scene of the goldens with and without the watermark at each of their three instants (72 lists) and for the hand-made lists (`image_basic`, one video on the whole canvas); and a V4 list drawn before and after a layered one on the same renderer, and on a fresh renderer, gives the same bytes.

**New goldens (reviewed by eye).** `fixtures/golden/fit_plain.png`: the fill, the whole 16:9 frame at y 268.25 to 572 of 540 × 960 (D-637's Fit at the preview's size), a bar of the overlay above it. `split_plain.png`: the whole frame at y 125, the frame's bottom-right ninth fitted to the width at y 569, the fill between them. Their tests also read pixels: the fill's colour (14, 14, 17) on every side of each picture and between the two; each picture's own part of the source inside its rectangle to the edge rows; the overlay over the fill.

**Existing tests changed: one arm each, nothing else (S2-A1; F-17 row 5). 15 matches in 9 files; no assertion, input or expected value changed.** `rustfmt` put four of the arms on separate lines.
- `tests/catalog_complete.rs`, `points()` (row 5). Before: `DrawCmd::PushLayer { .. } | DrawCmd::PopLayer | DrawCmd::Video { .. } => Vec::new(),` After: `DrawCmd::PushLayer { .. } | DrawCmd::PopLayer | DrawCmd::Video { .. } | DrawCmd::Backdrop { .. } => Vec::new(),` (on four lines).
- `tests/timemap_identity.rs`, `runs()` (V6.4's frozen list). Before: `| DrawCmd::Video { .. }` / `| DrawCmd::Image { .. } => None,`. After: the line `| DrawCmd::Backdrop { .. }` added between them.
- The same one line added after `| DrawCmd::Video { .. }` in: `tests/emoji_icon.rs` (`an_icon_is_on_an_accent_disc…`; and `without_images`, where `| DrawCmd::Video { .. } => true,` became `| DrawCmd::Video { .. }` / `| DrawCmd::Backdrop { .. } => true,`); `tests/hit.rs` (`centres`, `a_word_is_hit_within_its_padding…`); `tests/layout_safe_area.rs` (`bounds`; and `kind`, where `DrawCmd::Video { .. } | DrawCmd::Image { .. } => "a picture".to_owned(),` became `DrawCmd::Video { .. } | DrawCmd::Backdrop { .. } | DrawCmd::Image { .. } => { "a picture".to_owned() }`); the test modules of `src/captions.rs` (`DrawCmd::FillPath { .. } | DrawCmd::Video { .. } | DrawCmd::Image { .. } => {` became the same arm with `| DrawCmd::Backdrop { .. }` after the video, on four lines), `src/captions_draw.rs` (3), `src/events/number_reveal.rs` (1), `src/lib.rs` (`testing::bounds`: `DrawCmd::PushLayer { .. } | DrawCmd::PopLayer | DrawCmd::Video { .. } => return None,` with `| DrawCmd::Backdrop { .. }` added; and one in `tests`).

**The gate.** `timemap_identity.rs` left the frozen list for its own check (5c2): it may differ from the base by the one added line `| DrawCmd::Backdrop { .. }` and nothing else. `display_list.rs` (the additive list) lost no line: `scale` has a new arm of its own.

**Decided unattended (reversible).** The variant's fields: `blur` is a `bool` ("with `blur` set", P283) and a third field `plain: Rgba` carries the fallback colour, because the renderer does not know the theme (D-639: "the Backdrop is the theme's `panel` colour"). `video_of`'s one new arm refuses the list (the alternative, ignoring the fill, would let V4's path draw a list with a fill after the video and drop the fill). The videos must directly follow the fill; a video or a fill after the overlay began is `Unsupported`. A scissor in place of a second shader entry point (no shader changed). The "path taken" is asserted for the goldens whose lists the shared test inputs build (the 12 style and kind goldens, the two watermark ones, `image_basic`, the two one-video lists); the 13 V6.2 goldens' lists are built inside `golden_frames.rs` and are covered by the rule itself (a list `video_of` accepts never reaches `layers_of`: `path_of` and `render` ask it first) and by their own byte tests.

**Files.** `crates/offcut-scene/src/display_list.rs` (the variant; `scale`'s arm); `crates/offcut-render/src/`: `layered.rs` (new), `composite.rs` (`draw_layered`; `is_part` and `inside` visible in the crate), `video_pass.rs` (`placement_bytes`, a second `impl`), `lib.rs` (`render`, `render_to_image`, `DrawPath`, `path_of`, `MAX_VIDEOS`), `vello_backend.rs` (one arm); `tests/layered.rs` (new); the two goldens; the 9 test files above; `scripts/v65-gate.sh`; `docs/technicalspec.md` (§5 rows, the goldens' row, DC-8's row "Built in V6.5 (P282)"); plan §5 row 282 and D-638.

**Counts.** `cargo test -p offcut-render -p offcut-scene`: 286 passed in 29 binaries, 0 failed, green (the 29 existing goldens unchanged; `layered.rs` 6 and its 5 unit tests new); clippy `-D warnings`, `cargo fmt --check`, `cargo check --workspace --all-targets` and the `wasm32` check of `offcut-render` clean. `git status --short fixtures/golden crates`: the only new files are `layered.rs` (2) and the two goldens; no snapshot changed. Gate ok (run as `V65_PROMPT=282`).

---

## Entry 204 - 2026-12-04 - P283: `blur.rs` and the blurred Backdrop

**Session:** S2. **Pre-answers used:** S2-A3 ("the blurred, dimmed copy at `BACKDROP_DIM` 0.35"; "under 0.9 × export speed after the (U) steps, or no pass possible: the plain fill ships, first in the report"); S2-A0. **No existing golden or snapshot changed; no request changed; no new crate or wgpu feature.**

**What it does.** A layered list whose `Backdrop` has `blur` set gets a soft, dimmed copy of the frame behind its pictures. `offcut-render/src/blur.rs` (TS §47.4, D-639): the fill's `src` (the frame's 9:16 centre strip, turned as the clip is) is drawn with V4's video pipeline into a texture a quarter of the canvas each way; that picture is halved `BLUR_LEVELS` = 3 times and doubled back with a dual filter (`shaders/blur.wgsl`: `down` reads five points, `up` eight, every read one bilinear sample; no pass loops over a wide window); the quarter-size result is drawn over the whole target at 1 − `BACKDROP_DIM` = 65% of its value, then the videos and the overlay as in P282. Seven small passes and one full-target read a frame: at the export's 1080 × 1920 the passes touch 270 × 480 pixels and fewer.

**The plain fallback (D-639).** The blur's pipelines are made inside a validation error scope when the renderer is made (`Blur::checked`, awaited by `Renderer::new` and `new_headless`); a device that refuses them has no blur. A canvas too small to blur for (a quarter under 2 pixels) or a quarter larger than the device's largest texture has no chain. In each case `draw_layered` clears to the fill's `plain` colour as in P282 and the list still draws. `Renderer::without_blur` (native only) puts a renderer in that state for the test.

**The preview and the export show one fill.** The chain's sizes are shares of the canvas, so the blur is as wide at 1080 × 1920 as at 540 × 960: the test draws the same Fit frame at both sizes and compares six points of the fill (within 6 levels of 255).

**Tests (`tests/layered.rs`, +4; `blur.rs`, 3 unit tests).** `fit_blur` and `split_blur` (new goldens, reviewed by eye: the pictures sharp, the fill a soft dark version of the strip): the pictures and the overlay are pixel for pixel the plain frame's; along three rows and a column of the fill no two neighbours differ by more than 4 levels (the picture's own grid steps by more than 60); the fill's mean is the strip's mean × 0.65 within 12 levels, channel by channel. A renderer without the pass draws a blurred list byte for byte as the plain one, and a V4 list as a renderer with it. The shader is read by the browser build's compiler (naga): valid, each pass using the three bindings of its layout. The chain's sizes for the preview, the export, a small and a tiny canvas, and a device with small textures.

**The cost reading (step 4) is taken in P284, not here.** It asks for an export of a Fit short against a Single short on D1; no scene makes a Fit list before P284 (this prompt's own "Depends on: P282" comes before the stage), and a scratch build is not the product's. P284 measures it on the vision build as its first step after the stage draws, records it in its entry and in this one's place in `experiments.md`, and applies this prompt's (U) steps there if the Fit export is under 0.9 × (two levels, then a smaller first picture; still under: the plain fill ships and is first in the report).

**Decided unattended (reversible).** Three halvings from a quarter (the plan: "two or three levels"); "dimmed by 0.35" read as 65% of the blurred frame (CP 2 shows it; `BACKDROP_DIM` is one constant); the dim is applied in the last pass, on sRGB-encoded values as every other colour of the pass is; the blur's textures take the target's format so that V4's video pipeline draws the first picture (no second shader for the frame); `SecondVideo` of P282 renamed `FramePart` (the second video and the fill's part are both one); the golden helper of `layered.rs` writes only a golden that does not exist; the cost reading moved to P284 (above).

**Files.** `crates/offcut-render/src/`: `blur.rs` and `shaders/blur.wgsl` (new), `composite.rs` (`draw_layered` takes the blur), `layered.rs` (`FramePart`), `lib.rs` (the `blur` field, the two constructors, `BACKDROP_DIM`, `BLUR_FIRST`, `BLUR_LEVELS`, `has_blur`, `without_blur`); `tests/layered.rs`; `fixtures/golden/fit_blur.png`, `split_blur.png`; `docs/technicalspec.md` §5; plan §5 row 283 and D-639.

**Counts.** `cargo test -p offcut-render`: 65 passed in 5 binaries, 0 failed, green (the 29 existing goldens and P282's two unchanged); clippy `-D warnings`, `cargo fmt --check` and the `wasm32` check of `offcut-render` and `offcut-wasm-render` clean. Gate ok.

---

## Entry 205 - 2026-12-04 - P284: the stage for Fit and Split

**Session:** S2. **Pre-answers used:** S2-A4 ("The plan's layout": the caption block at 0.665 between the pictures, the hook title in that block while it shows, event visuals not drawn during Split shots); S2-A5 ("The plan's layout": captions at the bottom placement, the hook title and events in the band above the picture; on 4:3 or 1:1, if the band is too small, the title keeps today's place); S2-A3 (the blurred, dimmed fill; the plain fill only under 0.9 times the export speed); S2-A6 (a moved placement is kept); S2-A0. **No existing golden, snapshot or test changed; no request changed.**

**What it does.** A shot whose key says Fit or Split is now drawn that way (D-637). `offcut-scene/src/frame_layout.rs` (new, pure) turns a layout and the clip's shape into a stage: the fill's part of the frame (its 9:16 centre strip), each picture's `src` and `dst`, the caption block, and the bands left for the hook title and the event zone. **Fit:** the whole frame fitted inside y 250 to 1,144 and resting on 1,144 (16:9: y 536.5 to 1,144); the captions stay in the Bottom block (1,164 to 1,444); the band above the picture takes the hook title and the event zone. **Split:** the screen fitted at y 250, the caption block (280 lp) under it, the speaker's window in the box from there to y 1,746, cropped round the window to the box's shape and enlarged at most `MAX_UPSCALE` 4.0 (a smaller window is drawn at 4 times and centred); for 16:9 these are the plan's 250 to 858, 858 to 1,138, 1,138 to 1,746. `staged.rs` (new) makes the list: `Backdrop { src, blur: true, plain: the theme's panel }`, the picture or the two pictures on whole output pixels (no drift, punch or jump zoom applies), then what any frame draws over its video, each text where the stage has it. `Scene::frame_at` asks the video track for the stage first (`video::Track::stage_at`: the layout of the last key that starts a shot at or before the recording time, so a layout changes only at a cut and follows the recording's clock under a cut map); a Single shot, a scene with no path and a frame not wider than 9:16 never reach the new code.

**Text (only while the caption placement is the default, S2-A6).** Fit: the event zone (320 lp) is made smaller into the band above the picture when it fits at `BAND_MIN_SCALE` 0.75 or more (16:9: 286.5 lp, 0.895; 2:1: 354 lp, its own size) and the hook's lockup the same; where the band is smaller (4:3: 84 lp; 1:1: none) both keep their place. Split: the captions are drawn 306 lp higher (the block at 858), the hook's lockup is fitted into that block, and no visual of the event zone is drawn. A placement the person moved keeps every text where any frame has it (a Split still draws no event visual).

**The page (D-640).** Hit-testing uses the block on screen: `Scene::hit` and `word_box` follow the moved captions, `caption_block_at(t)` gives the block of the frame. In a Fit or a Split frame the WASM answers `{ kind: "picture" }` for a point that is not a caption (the picture and the fill), added beside the three kinds; the preview's gestures start no drag from it (`dragOf`), so the horizontal drag does nothing there. `offcut_scene::Hit` is unchanged.

**P283's cost reading (its step 4): PASS.** `experiments.md`, "The blur's cost". The vision build, `vision/screen_only.mp4` (584 frames), exported as Fit (the pass on) and as the centre crop (the pass off), alternated, 6 exports each: **9,775 ms against 9,821 ms (medians): Fit is 1.005 times as fast (the line is 0.9).** The draw stage gains 140 ms (0.24 ms a frame); the encoder is a little faster on the Fit picture. No fallback: the fill ships blurred.

**New snapshots and goldens (each read before it was kept).** Snapshots `staged__fit_number_reveal` (the fill, the frame at y 537 to 1,144, the caption at 1,310 and 1,397, "3,000 users" at size 132 on y 415 in the band), `staged__split_number_reveal` (the screen at 250 to 858, the window `src` 671.4 x 378 round (1,584, 837) at 1,138 to 1,746, the caption at 1,004 and 1,091, no visual), `staged__split_hook` (the lockup's baselines at 983 and 1,086, inside 858 to 1,138). Goldens through the renderer at 540 x 960, the blurred fill: `stage_fit_16x9`, `stage_split_16x9`, `stage_fit_2x1`, `stage_split_2x1`; their test also reads each picture's own part of the source from the pixels, and the fill under the last picture (not the plain colour, no step along a row).

**Decided unattended (reversible).** (1) `FIT_GAP` 20, `WINDOW_MIN` 405 (a third of the pictures' room: a 4:3 or 1:1 screen is fitted smaller so the window keeps a box), `BAND_MIN_SCALE` 0.75. (2) The prompt's (U): on 4:3 and 1:1 the hook title keeps its place over the picture's top; the same for a lockup too tall for the Split's block. **For CP 2.** (3) Event visuals on a 4:3 or 1:1 Fit frame keep their place over the picture (the band cannot take them). (4) While the hook title is in a Fit frame's band, the zone's visuals are not drawn (two seconds at most; one that starts under the hook shows from the hook's end). (5) A Split draws no event visual whatever the placement (D-637's sentence has no condition); P288 counts them for CP 2. (6) Pictures on whole output pixels (a stretch of half a pixel at most). (7) A new hit kind for the page, not a new variant of `Hit` (that would add an arm to `tests/hit.rs`). (8) Known limit: a caption drag begun in a Split frame starts from the stored placement (Bottom), not from the block at 858; the block then follows the person's placement as in any frame. (9) The development video mirror answers the first picture's `src` (the whole frame, or the screen); P287 reads it. (10) The cost reading's arms: one clip with the pass on and off, on the product's build.

**Files.** `crates/offcut-scene/src/`: `frame_layout.rs`, `staged.rs` (new), `display_list.rs` (`DrawCmd::shift`; additive), `video.rs` (`stage_at`), `lib.rs` (`frame_at`, `hit`, `word_box`); `tests/frame_layout.rs`, `tests/staged.rs` and three snapshots (new). `crates/offcut-render/tests/stage.rs` and four goldens (new). `crates/offcut-wasm-render/src/scene_api.rs` (additive). `web/src/`: `wasm/load-render.ts`, `workers/protocol.ts` (additive), `usecases/preview-interact.ts`, `usecases/preview-interact.test.ts` (new), `ui/components/PreviewGestures.tsx`. `docs/technicalspec.md` (§5 rows), `docs/v6.5/experiments.md`, plan §5 row 284, D-637 and D-639 ("As built").

**Counts.** `cargo test -p offcut-scene -p offcut-render -p offcut-wasm-render`: 357 passed in 33 binaries, 0 failed (new: `frame_layout.rs` 7, `staged.rs` 11 and 4 unit tests, `stage.rs` 4, `scene_api` 1; the 29 goldens and every snapshot that existed unchanged); clippy `-D warnings` and `cargo fmt --check` clean. Vitest of `workers`, `wasm`, `usecases`, `ui/components`: 831 passed in 62 files (3 new); `tsc` (both projects) and ESLint clean. The WASM and `dist-vision` rebuilt for the reading. Gate ok.

---

## Entry 206 - 2026-12-04 - P285: text off the face (QD-7)

**Session:** S2. **Pre-answers used:** S2-A6 ("Only at the default": a caption placement the person has moved is kept; the pass acts only while the placement is the default); S2-A0 (the fallbacks: TE-40 not at 0 and 0 after its rounds ships the best and CP 2 asks at the listed times). No real call (DeepSeek's ledger unchanged).

**What it does.** With `vision` on and a path whose keys hold a face's zone, the captions and the event zone's visuals are kept off the speaker's eyes and mouth (D-642). `offcut-scene/src/face_zones.rs` (new, pure): a key's zone becomes an eyes band and a mouth band on the canvas, through the crop and the stretch's largest zoom (`EYES_ABOVE` and `EYES_BELOW` 0.06 of the face's height, `MOUTH_ABOVE` 0.05, `MOUTH_BELOW` 0.07). The clip is cut into **stretches**: the keys from a cut, or from a key whose eyes have moved more than `MOVED` (0.05 of the height), to the next. For each stretch the scene holds a shift for the captions and a place for the event zone; nothing is laid out again, the frame's commands are drawn moved (`Scene::face_frame`, through P284's `compose`). With no path, no zone, `vision` off, or a moved placement there is one stretch and today's block: every snapshot and golden that existed is unchanged.

**The rule as built.** A caption is **under the mouth or above the eyes by `EYES_ROOM` (40 lp), never between the two**: the placement nearest the clip's own that is clear of the face (steps of 0.05); with none, the clip's own, counted. Inside a shot the captions go back to the clip's own place when it is clear, else keep the block of the stretch before while that is clear, else search. The event zone: today's side, the other side, the top of the safe area, the bottom of the safe area, the first that is clear of both bands and `EVENT_ZONE_GAP` off the captions' lines; with none, the place with the least over the eyes, counted. A stretch that starts without a cut starts between two captions (no caption jumps while it is read). The hook title never moves; a stretch where it is over the eyes is counted. Fit and Split shots are left to P284's stage. `Scene::face_text()` is the report (stretches, captions moved, kept and over the mouth, zones moved and kept, hook over the eyes). Hit-testing and the drag use the block on screen.

**The tracker (`offcut-vision::tracking`).** Round 1 showed a key's zone 30 to 53 s old, because a key was made only where the crop moved sideways. The tracker now also keys the zone while the crop stands: when the followed face's **eyes** have moved up or down by more than `ZONE_STEP` (0.05) in **two samples running**, in the same direction, no closer than `ZONE_KEY_MS` (1,000) to the key before, it writes two keys: where the face still was at the sample before, and where it is. A key's mouth and height are the median of the last five readings (`Shape`), so a mouth that speaks and a box that stirs make no key. The picture never changes from these keys (`cx` and the layout are the key before's).

**TE-40 (the acceptance's measurement): not 0 and 0.** `experiments.md`, "TE-40: text off the face". The five V6.3 drill clips, the vision build, local transcription, the rules plan, each short exported and read by the lab (`text_covers_eyes`, `text_covers_mouth`: runs of frames at 5 a second). **Before (the pass off): eyes 8, mouth 83. After (round 6, ships): eyes 8, mouth 29.** By clip (eyes / mouth, before to after): baseline 4 / 17 to 1 / 18; pauses 0 / 18 to 3 / 2; fillers 2 / 12 to 2 / 7; face 2 / 19 to 1 / 2; loudness 0 / 17 to 1 / 0. Six measurements: 5 / 50, 14 / 28, 12 / 38, 9 / 38, 10 / 42, 8 / 29. What remains, with its times: baseline's list "3 MISTAKES" at the bottom left, 7.4 to 27 s (15 of the 29: a face that fills the crop leaves a 320 lp visual no place clear of both bands); baseline 35.4 to 42 s (the eyes at 0.34 of the height: no caption fits above them); fillers 41.6 s (a caption over the eyes for 2.4 s while the head rises slowly) and 38.2 s (over the mouth 3.2 s); the rest are head moves between two samples, 0.2 to 1.6 s each. **(U) taken: the best ships, the times are listed, CP 2 asks at them.** P288 measures again on 10 of CP 2's shorts.

**Decided unattended (reversible).** (1) A block per stretch, also where the speaker moves inside a shot; texts moved by a shift at draw time. (2) **Captions above the eyes or kept, never between the eyes and the mouth**: this departs from D-642's "the nearest placement that clears both bands", which round 2 measured as a bar across the nose that lands on the eyes at the head's next move (eyes 14); D-642 carries an "As built" note. (3) The clip's own place first, then the block held. (4) The event zone judged against the captions' lines, its fourth place, and the least-over-the-eyes fallback. (5) A stretch without a cut starts between two captions. (6) The hook title never moves (counted), and a zone visual at the top is not drawn over it. (7) The tracker's zone keys and their numbers (0.05, two samples, 1,000 ms, a median of five). (8) Six measurements instead of three: rounds 4 to 6 each measure one fix found by the round before or by `vision-framing.spec.ts` (round 4's keys on a still face). (9) TE-40's "before" is the vision build with the pass off (P279's identity test holds it equal to the flags build), not a second build. (10) Whether a caption on the forehead reads better than one on the mouth is the founder's: CP 2 shows it.

**Files.** `crates/offcut-scene/src/face_zones.rs` (new), `lib.rs` (the `face` field, `frame_at`), `staged.rs` (`compose` shared), `video.rs` (`rec_at`, `shot_at`, `framed`); `crates/offcut-scene/tests/face_zones.rs` (new, 14 tests). `crates/offcut-vision/src/tracking.rs` (`ZONE_STEP`, `ZONE_KEY_MS`, `Stirred`, `Shape`), `layout.rs` (`median` shared), `lib.rs`; `crates/offcut-vision/tests/tracking.rs` (3 tests added, none changed). `docs/v6.5/experiments.md`, the plan (§5 row 285, D-642 "As built", §12), TS §5 rows. No existing snapshot or golden modified; `tests/placement.rs`, `tests/framing.rs` and `display_list_snapshots.rs` unchanged; `build_scene`, `crop_rect` and `video_of` unchanged; nothing under `server/`.

**Counts.** `cargo test -p offcut-scene -p offcut-vision -p offcut-wasm-render -p offcut-render -p offcut-wasm-core`: 441 passed, 0 failed; clippy `-D warnings` and `cargo fmt --check` clean. `vision-framing.spec.ts` on the rebuilt `dist-vision` and `dist-flags` (D1): 20 passed (18.0 min), the still face one key again, the identity test green. The gate: ok.

**Open.** TE-40's remaining times go to CP 2 (P288). P286 next.

---

## Entry 207 - 2026-12-04 - P286: posters after framing; existing shorts upgraded

**Session:** S2. **Pre-answers used:** S2-A7 (the note's wording, the founder's "Shorter wording": **"Setting up framing (once)"**); S2-A8 ("Quietly, as planned": old shorts are framed without a word on the page); S2-A9 ("The plan's rule": the poster at the first sample with a face within 3 s after the first word + 0.5 s). No real call.

**What it does.** (1) **The poster's time** (`short-poster.ts` `posterAtMs`, D-644, F-6): with `vision` on and a stored path that has keys, the first time the path found a face from the first word + 500 ms to `POSTER_FACE_WITHIN_MS` (3,000) after it, through the time map; otherwise the time of V6.4. (2) **A stale poster is drawn again** (`redraw-poster.ts`, new): a short whose path came after its poster (`posterStale`, P278) is loaded as an opened short (`load-prepared.ts`, new: the part of `open-short.ts` that adopts the stored voice and runs steps 11 to 14 `opened`; nothing written, no event, no plan asked for), its poster drawn, the session and the audio let go of, the mark taken off in one transaction (`shortsRepo.posterRedrawn`) and the card told to read the file again (`posterDrawn`, a member of the page's row only). (3) **Existing shorts** (`frame-existing.ts`, D-644): P280a's unhurried pass now also frames a ready short with **no** stored path (made before V6.5, or prepared before the model arrived); a short nothing could be stored for is not asked again on the page. Each short's poster is drawn again right after it is framed. (4) **The first-run note** (D-647): the vision worker's `warm` sends one progress when the model itself came over the network (the runtime's 27 MB follow); `warmVision` holds that in `state/vision-store.ts` (new) until the call ends; `FirstRunNote` (new) shows the line under the long page's stages (`SourceProgress`, `DirectorWork`), the shorts list's stage line and the clip page's processing card.

**Never in anybody's way.** The redraw needs the render session, so it runs as the queue's resting work (`prepare-shorts.ts` `whileResting`, new): started only when no pass runs, no pause is asked for and no clip is at work; opening a short (`pauseShorts`), a pass of the queue (`prepareShorts`) or the job's signal aborts it and **waits for its letting go**, so the session and the audio worker are never shared. The framing itself stops in its worker as in P280a. `prepare()`'s own pass is unchanged, so `shorts_ready` comes when it came.

**Tests.** Existing cases untouched in `short-poster.test.ts` and `prepare-shorts.test.ts` (new cases added after them: the time with found times, 2; `whileResting`, 4); `open-short.test.ts` unchanged and green on the shared load. New: `redraw-poster.test.ts` (7: the calls in order, the clip store empty after, nothing while a clip is at work or without a record, a failed load, a stop and a failed draw keep the mark, which rows are stale), `short-poster-framed.test.ts` (8: the poster drawn where the path found a face; V6.4's time with no face in time, no key, no path, an unreadable file, `vision` off; **the note with a slow fake fetch**: on from the worker's word to the call's end, taken back on a failure). `frame-existing.test.ts` (P280a's): its "no file" example now expects the short framed, and 4 cases added. **Browser (D1, `dist-vision` rebuilt):** `vision-framing.spec.ts` "the poster of a short is drawn with its path": `long_12min.mp4`, six shorts, each path late (2 keys); every poster's file was written after its path's, and the opened short's poster against its framed preview at the poster's time (665 ms): **SSIM 0.9996** (line 0.9).

**Decided unattended (reversible).** (1) The redraw as the queue's resting work, aborted by an open; a load of about a second a short, only for shorts whose path came late or was finished later. (2) The note's signal is the model's own fetch coming over the network (no extra request; a cache that holds the model but not the runtime shows no note). (3) The note's places: under the stage on the long page (three places) and under the feed on the processing card (the prompt's (U): the plan's place). (4) `load-prepared.ts` taken out of `open-short.ts` so the two share one load. (5) The browser case compares the pictures inside the preview canvas's rounded edge (`bandOf`'s new `inset`, 5% a side): the first reading, 0.897, was that edge alone on flat colour (each window of the left column at 0.5, every other at 1.000), not the picture. (6) A short nothing can be stored for is tried once a page. (7) The linter's allow-list (`eslint.config.js`) has the four new use-case edges.

**Files.** `web/src/usecases/`: `short-poster.ts`, `prepare-shorts.ts`, `frame-existing.ts`, `open-short.ts`, `frame-clip.ts` (`warmVision`); new `load-prepared.ts`, `redraw-poster.ts`; tests as above. `web/src/state/vision-store.ts` (new), `shorts-store.ts`; `persistence/shorts-repo.ts`; `workers/vision.worker.ts`; `copy/long.ts`; `ui/components/FirstRunNote.tsx` (new), `ShortCard.tsx`, `SourceProgress.tsx`, `ProcessingCard.tsx`, `ui/pages/LongPage.tsx`, `ShortsPage.tsx`; `web/eslint.config.js`; `web/tests-e2e/vision-framing.spec.ts`, `helpers/vision.ts`. The plan (§5 row 286, D-644 and D-647 "As built"), TS §5 rows and §45's posters. Nothing under `server/`; no request added or changed.

**Counts.** Vitest of `usecases`, `workers`, `state`, `ui`, `persistence`, `copy`: 1,162 passed in 85 files; `tsc` (the app and the specs) and ESLint clean. `vision-framing.spec.ts --grep "poster"`: 1 passed (41 s). The gate: ok.

**Open.** If P288's reading of "open a short" moves (an open now first stops a poster being drawn), the redraw waits longer after `shorts_ready`: measured there. P287 next.

---

## Entry 208 - 2026-12-04 - P287: the layouts, the long path and the privacy proof

**Session:** S2. **Pre-answers used:** S2-A3 (Fit's fill is the blurred, dimmed copy: proven present on D1, so the plain fallback is not hiding a failure); S2-A4, S2-A5 (the plan's layouts for Split and Fit: the captions' bands measured); S2-A8 (old shorts upgraded quietly); S2-A0 (the fallback table: **not used**: no request body differs, the fill is not plain). No real call.

**What it proves, in the browser, on the vision build (D1).** (1) **`vision-layouts.spec.ts`** (new, 5 cases; the stage's rectangles worked out in `helpers/vision-layouts.ts` from `frame_layout.rs`' numbers). `screen_window.mp4` is Split on every key, its window 0.753, 0.709, 0.225, 0.291 against the recipe's 0.731, 0.717, 0.250, 0.250 (each edge within 5% of the frame); in an exported frame the screen and the window match the scaled source (SSIM 0.9971 and 0.9784), 4,633 caption pixels lie inside the band and 0 anywhere else, and the fill's spread is 116.5 above and 5.6 below (a plain colour reads 0). `screen_only.mp4` and `two_faces.mp4` are Fit (0.9807 and 0.9882; 3,797 and 3,187 caption pixels in the band, 0 elsewhere; fill 116.4 / 6.8 and 0.0 / 5.0). `footage.mp4` keeps the centre crop (no layout; the export against the middle strip 0.9277). The new `face_then_screen.mp4` (a face shot, then a slide from 10 s) has two keys, `single` at 0 and `fit` at 10,000 ms, both cuts; in the export the frame before the cut reads 0.122 as "the whole frame, fitted" and the frame at it 0.978. (2) **`vision-framing.spec.ts` case 4** now says what is built: two faces and a screen are Fit, footage keeps the centre (it said centre crop for all three). (3) **`vision-long.spec.ts`** (new, 4 cases, the fake API). The new `long_screen_window.mp4` (12 minutes of the slide with the speaker's window under `long_12min.mp4`'s sound): six shorts ready, every key Split with the recipe's window, every poster drawn after its path, the opened short's poster against its framed preview SSIM 0.9459. `long_12min.mp4` reloaded while the first short is prepared: goes on without the file, six ready and framed. Shorts made with the pass off (as V6.4 made them) are upgraded when their list is shown again: all Split, the six posters redrawn (old against new 0.049 to 0.124), and **0 shorts framed during the 8 s a short stood open**. The first-run note ("Setting up framing (once)") shows on the long page while the runtime's files are held back, the page passes axe with it (no violation), and it goes when they are in. (4) **`vision-privacy.spec.ts`** (new, 2 cases; D-631, INV-28): one long job and one clip on the vision build against the same two on the flags build, every request of the page and its workers recorded.

**The privacy proof's readings.** The long job: 49 requests against the flags build's 44; the same hosts; no body is or holds a picture (content type, magic bytes, a PNG inside, a multipart part); no body larger than the same request's; **the `/shorts` body (1) and the `/plan` bodies (6) byte for byte the flags build's**; the 9 `/transcribe` bodies no larger; what is new is four files, each a same-origin GET with no body: `/assets/vision.worker.js`, the face model, the runtime's two files. The clip: 52 against 46; `/plan` byte-equal; new: the vision worker's script and the face model only (a clip's own transcription already loads the runtime on the flags build). Analytics: the same events on both (the long job: 12 events of 5 names; the clip: 9 of 6), the same fields, the same words.

**A gap of P286 found and closed.** The upgrade of D-644 started after `shorts_ready` and after "Back to all shorts", but **not when a finished list was shown again after a reload** (the case D-644 names first: a V6.4 user's list). `run-source-pipeline.ts` gains `upgradeShorts(sourceId)` (the job's controller, then `finishFraming`), and `continue-source.ts` calls it after `restore_shorts_ready`. With `vision` off `finishFraming` does nothing, as before. Proven by the upgrade case above and one new unit case (`run-source-pipeline.test.ts`, after the existing ones, none changed).

**Fixtures (derived, no recording; `manifest-v65.json` now nine).** `vision/face_then_screen.mp4`: the reference face clip with the slide laid over it from 10 s (20 s, 600 frames, the truth: the cut at 10,000 ms). `vision/long_screen_window.mp4`: `screen_window.mp4`'s picture looped as a stream copy under `long_12min.mp4`'s sound (1280x720, 720 s; the truth: the window 936, 516, 320, 180). `pnpm fixtures`: 48 fixtures, exit 0.

**Decided unattended (reversible).** (1) **The analytics request is compared event by event, not by its size.** An `/events` body is a batch; on one run the vision build's largest batch was 584 bytes against 481 because more events were waiting when it left. V6.5 changed nothing under `analytics/` and adds no `track` call; the spec now ends both runs as a hidden tab does (what waits is sent) and asserts every event's name, fields and words are the flags build's: equal on D1, counts included. Every other body keeps the prompt's rule (no larger than the flags build's). (2) **The vision worker's own script file is allowed among the new requests** (the prompt names `/models/face-v1/` and `/ort/`): `/assets/vision.worker.js` is the build's own code, a same-origin GET with no body; the rule allows `/assets/` and the run shows that one file. (3) On a clip only the model is new: the runtime is asked by V6.4's own transcription there (the control says so per run). (4) The harness's dropped-file address (`/e2e-fixture/<a new id each run>`) is compared without its id. (5) "The caption's pixels inside its band": pixels whose luma steps by 48 or more to a neighbour, counted inside the band (more than 300) and outside the pictures, the band and, on Fit, the band above the picture where an event's visual may be (at most 20; read: 0). (6) "The blurred fill, not the plain colour": the spread of an 8 x 8 grid of averages above or below the stage is 3 or more. (7) The upgrade and "opening a short pauses it" are one case; the shorts without a path are made by a whole job with the development switch `visionOff`, not by deleting `frame.json`. (8) The note's case holds `/ort/**` back with the test's router so the first fetch lasts as long as the case needs.

**Files.** `web/tests-e2e/`: new `vision-layouts.spec.ts`, `vision-long.spec.ts`, `vision-privacy.spec.ts`, `helpers/vision-layouts.ts`; `vision-framing.spec.ts` (case 4; the poster case's helper), `helpers/vision.ts`. `web/src/usecases/run-source-pipeline.ts` (`upgradeShorts`), `continue-source.ts`, `run-source-pipeline.test.ts` (+1 case). `fixtures/gen_fixtures.sh`, `fixtures/manifest-v65.json`. Docs: TS §5 rows; plan D-631 "As built", row 287.

**Counts.** `pnpm e2e:media:vision` on D1: **32 passed** in 19.5 min (2 set-up; `vision-framing` 19, `vision-layouts` 5, `vision-long` 4, `vision-privacy` 2), first run of the whole. `pnpm e2e:media:flags --grep "long-to-shorts|long-shorts-resume"`: **8 passed** (3.1 min), both specs unchanged. Vitest of `usecases` 631 (630 + 1); `tsc` (the app and the specs) and ESLint clean. The gate: ok. `dist` (the plain build) is not rebuilt since P286: P289 rebuilds the three.

**Open.** P288 next (the real product, TE-38 again with the open-a-short line, CP 2).

---

## Entry 209 - 2026-12-04 - P288 (first part): the speed gate again (TE-38); the blurred fill's passes made on demand

**Session:** S2. **Pre-answers used:** S2-A0 (the fallback table's row for TE-38: at most two measured changes; **one was needed and made, and the gate passes**); S2-A3 (the blurred fill: the picture is unchanged); S2-A11 (real calls: none here, M5 replayed from S1's recording). The rest of P288 (the 14 videos, TE-39, TE-40, TE-41, CP 2) follows as P288b in the same session (runner §3.3).

**What was found (the founder's first requirement).** TE-38's batch passed every line on P287's builds. M5 (a 60 s clip) passed by 0.04 s, so its measure was checked: the driver's poll steps by up to a second. With the ready moment stamped in the page, M5 passed (+0.14 s), but both builds read about 9.0 s where S1 had read about 8. **V6.4's own code (`a2ed54b`), built beside today's and run alternately: 7.75 s. V6.5 with `vision` off: 9.06 s. S2's code had made every clip ready about 1.3 s later, with framing off or on,** and D-620's gate compares on with off, so it passed with the fault in both. The page's own stage times were equal (pipeline total 7,095 and 6,955 ms): the time went after the pipeline, before the first frame.

**The cause and the change.** P283 made the blurred fill's three GPU pipelines with every renderer and awaited the device's answer (`Blur::checked` in `Renderer::new`), whether or not a shot would draw a fill. Now: `Renderer::new` makes none; `Renderer::ready_blur` makes them once, on demand (`blur_pending` says whether it has still to be asked). `RenderSession` knows whether its scene has a shot shown whole or split (`layered`, set by `set_scene` from the path's keys); `attach_canvas` awaits `ready_fill` for such a scene; the render worker's `setScene` awaits it (the session held, as for `attach_canvas`) when a path arrives on a canvas already attached. A clip without such a shot, and every clip with `vision` off, makes its renderer exactly as V6.4. A frame drawn before the passes exist has the plain fill, as on a device that refuses them (D-639's fallback, unchanged). `new_headless` (the native tests') still makes them at once; `new_headless_lazy` is the browser's way, for the new test.

**After.** The clip, alternated, four runs each: **V6.4 7.76 s; `vision` off 7.80 s (+0.04); `vision` on 7.99 s (+0.19 s on off, 2.4%; the line is 5%).** The long path, V6.4's build against `vision` off (`us-v-U35n9L3h4`, three runs each): first short 46.76 against 46.21 s, all shorts 83.85 against 83.08 s (medians). **TE-38 on the changed builds: every line passes:** M1 +0.41, +0.74, +0.47 s (0.8%, 1.6%, 1.0%); M2 +0.35, +0.47, +0.67 s (0.4%, 0.6%, 0.8%); M3 512 ms off, 603 on (+91 ms; the line is +200); M4 24,056 ms on, inside the off range (23,641 to 24,438); M5 as above; M6 71 of 75 shorts (94.7%) framed when ready, 75 of 75 within 5 s. The tables: `docs/v6.5/experiments.md`, "TE-38 again".

**Tests.** New: `tests/stage.rs` `the_blurs_passes_are_made_when_asked_for_and_the_frame_is_then_the_same` (a renderer made the browser's way draws the plain fill, byte for byte the fallback's; after `ready_blur` it draws byte for byte what a renderer that made them at once draws; a second call changes nothing). No existing test changed (`poster.test.ts`' fake session is why the worker's one new call is in `setScene` and the rest is inside `attach_canvas`). `cargo test -p offcut-render -p offcut-wasm-render`: 108 passed (17, 33 goldens, 3, 12, 7, 36). Vitest of `workers`: 188 passed. `vision-layouts.spec.ts` and `vision-long.spec.ts` on the changed vision build: 11 passed, every reading as in Entry 208 (the fill's spread 116.5 and 5.6, the poster against the preview 0.9459): the exports and the preview still have the blurred fill. `tsc`, ESLint, clippy, `cargo fmt`: clean. The gate: ok.

**Decided unattended (reversible).** (1) The fix itself and its shape (on demand, inside `attach_canvas`, one call in the worker). (2) M5 is read from a stamp in the page, not the driver's poll (the kit's `zz-m5p.spec.ts`). (3) Three runs of `hk-QcuoOgv2LI0` disturbed by the machine (every stage slow on both builds, 12:37 to 12:42) were repeated; the first six are kept in the kit. (4) V6.4's build is made in a temporary checkout outside the repo (`a2ed54b`, the kit's `te38-base.sh`, `m5p-base.sh`), never staged; P289 repeats M5 against it on the final builds.

**For the founder (first in the morning report).** Speed did get worse in S2 for a while, with framing off too, by 1.3 s a clip; it was found by comparing with V6.4 itself, fixed, and measured level again. The gate's own comparison (on against off) would not have caught it; the comparison with V6.4's build is now part of the session's measures.

**Files.** `crates/offcut-render/src/lib.rs`, `tests/stage.rs`; `crates/offcut-wasm-render/src/session.rs`, `scene_api.rs`; `web/src/workers/render.worker.ts`; `docs/v6.5/experiments.md` (TE-38 again), the plan (D-639 "As built (P288)"), TS §5 rows (`blur.rs`, `session.rs`).

**Open.** P288b: the 14 videos, the real-network runs, TE-39's kinds, TE-40, TE-41, CP 2.

---

## Entry 210 - 2026-12-04 - P288b: the real product on the 14 videos (TE-39, TE-40, TE-41); CP 2 (answer pending)

**Session:** S2. **Pre-answers used:** S2-A11 (real calls as planned, inside F-7); S2-A0 (the fallback table: no stop; a line not met is recorded and shown at CP 2); S2-A2 (photos keep the centre crop); S2-A4 (Split: event visuals not drawn, CP 2 reports the count); S2-A6 (text off the face only at the default placement); S2-A7 (the note's words: "Setting up framing (once)"); S2-A9 (posters by the plan's rule). The founder's own line for this session: mock DeepSeek if the credits run out, the session does not stop (F-21): **not needed, no real call is owed.**

**What was done.** No product code changed. Each of the 14 videos went through `dist-vision` (the build of Entry 209): five replayed, **nine recording runs** (the real `/shorts` and `/plan`). 109 shorts; every one has a path (106 ok, 3 partial, none `none`) and a poster. 47 shorts were exported (every short of the three screen sources and of `two-80lpa`; two of each other video, seeded), and 19 of the screen sources' shorts a second time with their Split shots as Fit. One real-network run of each gate source (Groq, the real Director and plans). The lab measured 12 exported shorts with a face. CP 2's page was made from these.

**The numbers** (`docs/v6.5/experiments.md`, "P288: the real product on the 14 videos"):
- **Layouts.** Of the shorts' time 61.8% is Single, 17.9% Fit, 20.3% Split. **The shorts whose layout the agent judges wrong: 8 of 47** (84 of 93 layout stretches right by eye, 90%): two one-person wide shots taken for a screen with its speaker's window (Split); two short stretches of a screen source and one tweet shown as a centre crop (**TE-39's second line, "no screen shot comes out Centre", is not met on these**); three shorts where a title card, book covers or a question card are cropped with their words cut.
- **Event visuals hidden during Split shots: 47 of 265** (46 in the screen sources, 46 of 59 there).
- **TE-40:** 7 of 12 shorts read 0 and 0; on a framed face the eyes 6 times and the mouth 3 times, 7 of the 9 the hook title in a short's first two seconds (it never moves, D-642 as built). **Not 0 and 0.** The lab's other readings (11 and 12) fall in Fit shots and were looked at: captions under the picture, no face under them.
- **TE-41:** asked at CP 2; the agent's read is 5 of 6 postable. **Posters:** the agent's read is 7 good of 10 (the line is 8; the hook title over a face in two).
- **The real network (not gating):** lists ready at 174.0, 169.7 and 112.1 s; one "busy" pause of 60.1 s, continued; **15 of 25 shorts had their path at the moment they were ready, 25 of 25 within 1.0 s** (the replayed gate: 94.7%).

**CP 2: answer pending.** `C:/Users/Mayan/v6.5-review/cp2/index.html` (outside the repo), facts first, then twelve questions: six "would you post this?" (screen sources), two blind pairs Split against Fit (the key sealed in `$KIT/cp2-key.json`), two "is any text over the eyes or the mouth?" at exact times, the ten posters, the first-run note's words; each with its recommended answer. Opened headless: 12 questions, 18 videos and 15 pictures load, no error, no sideways scroll at 1100 or 390 px.

**Real calls and the ledger (F-7).** Nine recording runs $0.255, three real-network runs $0.097: **$0.353** (planned $0.40). The ledger: 1,268,590 to 1,621,138 micro-USD of the 3,021,791 cap. Groq: three long videos inside one hour (its limit), one pause.

**Decided unattended (reversible).** (1) **The shot rule is not changed in P288.** The stretches that come out as a centre crop are shots of one or two samples, or stills the source moves; the pass's two measures cannot tell them from footage, and the pre-approved fallback ("force that kind to Fit") would here mean every shot without a face shown whole, which would shrink every cutaway. CP 2 states them; a change is `P288a`. (2) The picks for the page are seeded (20261204), not chosen by eye: two shorts a screen source, two pair shorts from two sources, ten posters from ten videos. (3) TE-40 was run on 12 shorts, not 10 (two close-up shorts were added because their captions looked nearest the face). (4) The two face questions are the two longest readings on a framed face, both the hook title. (5) The blind pairs' other arm is the same short with its stored path's Split keys made Fit, exported from the product's build (no scratch build). (6) The real network's "framed when ready" (60%) is recorded beside the gate, which is measured on the replayed network and holds (D-620).

**Tests.** None changed, none added (no code changed). The gate: ok.

**Files.** `docs/v6.5/experiments.md` (the rows of TE-39, TE-40, TE-41; the new section), the plan (§18.2 "As built (P288)", row 288 ticked), this entry. Outside the repo: the page, the key, the runs and the kit's scripts (`cp2-batch.sh`, `cp2-facts.py`, `cp2-pick.py`, `make-cp2.mjs`).

**Open.** CP 2's answer (the founder). P289: the copy-back, the full runs, M5 once more against V6.4's build, `cargo deny`, push 2.

---

## Entry 211 - 2026-12-04 - P289: the copy-back and the full runs (push 2)

**Session:** S2. **Pre-answers used:** S2-A10 (push 2 as written: the PR stays a draft, the push only if every suite is green); S2-A0 (the fallback table: a red suite that is not a known flake is fixed if it is this session's, otherwise recorded and not pushed). **No product code changed in this prompt.**

**The copy-back (plan §21), each changed promise with its "Was" note.**
- **TS §46** rewritten to what was built: one pass per clip in a worker; the model (YuNet `face_detection_yunet_2026may`, MIT, 229,738 bytes, in the build, used only after its SHA-256 matches); the types (`FaceSample`, `FrameKey`, `frame.json`); shots, tracking and the three layouts with F-5's rule; the stage, the blurred fill, text off the face, posters, privacy, acceptance; §46.6 marked "not planned (the founder, 2026-12-03)".
- **TS:** INV-28's proof column (`vision-privacy.spec.ts`); DC-17's row (revised); notes on DC-10, TDR-2 and TDR-3; §47.4 (the blur and the Backdrop built in V6.5, `Renderer::ready_blur`, and the 1.3 s finding); §41.3 (`vision`); §53.4 (three rows of ideas taken from Tooscut, no code). TS §5 was checked: every file V6.5 added is listed.
- **`product.md` §20.2A:** the speed promise as measured ("Was: Vision over the whole file, 7 min").
- **`buildplan.md`:** the release table's row; §8A.5 "As built" above the v1.3 to v1.5 plan, with honest ticks; §8A.6 (F-14's order: V6.6a, V6.7, V6.6b); the rows for fixtures (TE-27 not run), prompt count, tests, experiments and analytics (`vision_result` not built).

**The full runs, on the three keyed builds rebuilt today (15:28).** Against the floor of Entry 190 (Rust 1,471 / 0 / 5; Vitest 1,164; `e2e` 59; `e2e:media` 32; `e2e:media:flags` 8):
- **`cargo test --workspace` (with `.env`): 1,619 passed, 0 failed, 5 ignored** (140 binaries).
- **Vitest: 1,337 passed** (93 files).
- **`pnpm e2e`: 59 passed.** **`pnpm e2e:media`: 115 passed, 1 skipped** (46.2 min). **`pnpm e2e:media:flags`: 76 passed, 1 skipped** (33.5 min). **`pnpm e2e:media:vision`: 32 passed** (20.2 min).
- **`cargo deny check`:** advisories, bans, licenses and sources ok. **The gate:** ok.

**Three runs that were red first, and why. None is a fault of the product; each is green in a whole run of its suite.**
1. **`landing.spec.ts`** (frozen, unchanged): four cases timed out in the first `pnpm e2e` run and one (L-6, "every clip loads from the asset host") in the second. Measured at the time: the public asset host served the landing clips at 65 to 84 kB/s from this machine (another host: 1 MB/s). The landing's code and the spec are unchanged since S1's push, whose CI was green. The third run, later: 59 of 59. **For the founder: production's landing loads its clips from the same host; on a slow day a visitor waits for them.**
2. **`crates/offcut-render/tests/stage.rs`**, the P288 case for the lazy blur: once, in the first workspace run, the frame after `ready_blur` was not the same bytes as the frame of a renderer that made the passes at once. Not seen again in 45 further runs of the case (alone, the whole file, three at once) or in two whole workspace runs. The blur's passes clear before they draw and hold no state that differs between the two. **The assertion is unchanged (the same bytes); the case now says how many bytes differ and by how much if it happens again**, which the first failure did not record.
3. **`server/tests/no_media_routes.rs`**, `every_post_route_refuses_a_body_over_the_limit`: once, in the second workspace run, the client's send of an oversize body ended with Windows error 10053 (the server had already refused and closed). `server/` is unchanged in V6.5 (the gate refuses a change there). Five runs of the file and the third whole run: green. Recorded, not touched.

**M5 once more against V6.4's own build** (`a2ed54b`, the comparison that found the 1.3 s fault of Entry 209), on the final builds, alternated, three rounds: V6.4 7.83 s, `vision` off 7.74 s, on 7.97 s (the line is 8.13): level, pass. The temporary checkout was removed.

**The PR (#26).** Its text is rewritten: what the release does, the flag, the gate's table and the fault found, the suites, what is known and shown at CP 2, the close in its order, the rollback. **It stays a draft.** Push 2 follows this commit; its CI is read after it.

**Decided unattended (reversible).** (1) The two one-off failures (2 and 3) are recorded and their suites run again whole, not treated as a stop: neither is reproducible and neither test was weakened. (2) The diagnostic in `stage.rs` is an addition to a test this session wrote (P288), not a change to a test at the base. (3) Push 2 is made on the third, green, run of `pnpm e2e`; the first two are recorded here. (4) The kit's session script printed "exit 0" for every step (it read the status after a `date` call); every result above was read from the suites' own logs, and the script is fixed.

**Tests.** None added; one made to explain itself (`stage.rs`). No existing test at the base changed. No golden or snapshot changed.

**Files.** `docs/technicalspec.md`, `docs/product.md`, `docs/buildplan.md` (the copy-back); `docs/v6.5/experiments.md` (M5 on the final builds); the plan (§20's ticks, row 289); `crates/offcut-render/tests/stage.rs`; this entry.

**Open.** CP 2's answer (the founder); then `Run Close`: any `P288a`, the founder marks the PR ready and merges, the `main` run, `vision` into the variable after it, the live checks, the tag at the founder's word. Not met and shown at CP 2: TE-40's 0 and 0; TE-39's second line on three stretches.

---

## Entry 212 - 2026-12-04 - P289a: why push 2's CI failed; a timeline of the model-cancel case on CI's runner (diagnosis)

**Session:** diagnosis between S2 and the Close (founder at the keyboard). **Founder's answers (2026-12-04):** E1, "Diagnostic push"; E3, "No, record only"; E2, "Yes, add to known flakes". **No product code changed.**

**The CI history** (every `ci` and `e2e-media` job on `v6.4-build`, `main` and `v6.5-build` since 2026-11-20, every attempt, read from the job logs; same runner image `windows-2025-vs2026` 20261123.321.1 throughout):
- **E1, `cancel.spec.ts:190` ("model cancel").** Passed the first try in all 19 media jobs before V6.5's code (to Setup `3c1992e`). Since S1: `24a70ba` failed once, passed on retry; `f242e32` attempt 2 failed twice; attempt 3 passed. Same error each time: no `model_download` reached the fake API in 25 s, after the resumed download finished. Its failing tries were not slow (49 s and 1.2 min; passes take 42 s to 2.2 min).
- **E2, `model-download.spec.ts:213` (wrong hash).** Not V6.5's: flaky already on V6.4 (runs 45990740986, 46076152369, 46976638035 at `main` 6ff46d5), as `:129` (5 times) and `:257` (once) are. Added to the plan's known flakes (§ CI line) at the founder's word.
- **E3, the lavapipe SIGSEGV in `golden_frames`.** Not new, and not new in the middle either: on V6.4's renderer it crashed after 10, 0, 20 and 4 of 33 goldens (runs 45916159055, 46976638035 twice, 47018090872 at Setup). S1 changed nothing in `offcut-render` and crashed once (after 27). Per run of the binary: about 5 in 35 on V6.4's renderer, 3 in 5 on S2's (`f242e32`: after 11 and 19 in attempt 1, which made it red; after 20 in attempt 2). A suspect, not proven: since P288 `Renderer::new_headless` (used only by tests) builds the blur's three pipelines in every golden test, on lavapipe, in parallel threads. Recorded; known issue 11 keeps its one re-run.

**E1 on this machine: never reproduced.** About 60 runs, all green, under: CI's env (`E2E_TIMEOUT_SCALE=3`, CI's Chrome arguments); a SwiftShader WebGPU adapter; the page's CPU slowed 6 times (CDP); 4 workers at once; the whole @no-gpu list in CI's order; CI's own build (production mode, the E2E test key; `DEV_HOOKS` off). A timeline taken with a scratch copy showed, every time: the held model request rejects with `AbortError` in the same millisecond as the cancel; the analytics flush fires every 10 s; no main-thread task over 0.6 s; the resumed download is made by a new run, and `model_download` leaves at the next flush. Ruled out as well: the lock file (S1 added `onnxruntime-web` at the version already locked), a reload (the app has none), the runner image.
- What the code allows (`run-pipeline.ts` `waitForModel`, `model-manager.ts` `ensureReady`): the event is skipped only if the second run joins a model wait still pending from the cancelled run (its `onProgress` and aborted signal), or if its batch is lost. Which one happens on the runner is what this commit measures.

**This commit:** `web/tests-e2e/cancel-model-timeline.spec.ts`, @no-gpu, in `MEDIA_SUITES` and TS §5's tree: the case three times, with a timeline in the job's log (each model request with the number of the signal it carries, each `/events` batch with its event names, flush ticks, long tasks, the stage's views, page errors). No frame or pixel, no trace. It asserts the case's steps up to the resumed download and writes, not asserts, whether `model_download` came. Removed by the commit that fixes the cause (Entry 213). `cancel.spec.ts`, `fixtures.ts`, `fake-api.ts` unchanged.

**E4, local one-offs during P289, recorded:** `stage.rs`'s lazy-blur compare once (1 in 46 runs; its `same(...)` report stays, its exact equality too); `server/tests/no_media_routes.rs:224` Windows error 10053 once (the server answered 413 and closed before the client finished; `server/` is not changed); `landing.spec.ts` L-5/6/9/12 while the public asset host served 28 to 217 kB/s.

**Tests:** the new spec green locally under CI's env (3 of 3); eslint and the tests' tsc clean; the gate ok. Logs in the kit (`logs/cihist/`, `logs/diag-*.log`).

**Open.** The CI run of this push; then the fix of E1 with its test (Entry 213), or the founder's call. CP 2's answer; `Run Close`.

---

## Entry 213 - 2026-12-04 - P289b: known issue 11's cause; offcut-render's tests run with one thread in CI

**Session:** diagnosis between S2 and the Close (founder at the keyboard). **Founder's answers (2026-12-04):** after P289a's CI went red twice on the lavapipe crash, "Re-run, then fix E3"; then "Reproduce in Docker, then fix". **No product code changed; no test changed.** Corrects Entry 212 on E3.

**What CI showed.** P289a's run 47366601210 went red before its media job, twice: the goldens crashed after 21 and 4 of 33 (attempt 1); `layered.rs` after 2, then the goldens after 4 (attempt 2). With push 2's attempt 1, that is three `ci` attempts red in a row, so E1's timeline could not run.

**The cause, measured.** Every `ci` log since 2026-11-20 shows the Mesa the job installs from apt: 26.0.8 until 2026-12-02 (11 jobs, 1 crash), then 26.2.4, a phased Ubuntu update, `amd64v3` build (crashes in 4 of 6 jobs on V6.4's renderer, Setup and S1 included, and in 3 of 3 on S2's). It was the driver, not V6.5: Entry 212's "more frequent on S2's renderer" mixed the two drivers. Reproduced in Docker (`ubuntu:26.04`, 4 CPUs as the runner, the test binaries built from `1759234` and `a2ed54b` in WSL), 10 runs each:
- 26.2.4 `amd64v3`, S2's goldens, default threads: 3 crashes; plain `amd64` build: 6; `LP_NUM_THREADS=0`: 4; V6.4's goldens: 4. So 17 of 40 runs, at any golden (after 0 to 27).
- 26.0.3 (the archive's other version; 26.0.8 is gone): goldens 5 of 10, `layered` 1 of 10. Pinning an older Mesa is no fix.
- **One test thread (`--test-threads=1`), on 26.2.4 `amd64v3`: goldens 0 of 16, `layered` 0 of 10** (`layered` with default threads: 1 of 10). A single-thread goldens run takes about 27 s.
- WSL's own Mesa 25.2.8 never crashed (14 of 14), which is why this machine never saw it.
- So lavapipe ends the process when several threads of one test binary each draw on their own device at once. Each golden test makes its own renderer (`software()` in `golden_frames.rs`), and `cargo test` runs them four at a time on the runner.

**The change (`.github/workflows/ci.yml`).** "cargo test" runs `cargo test --workspace --exclude offcut-render`, then `cargo test -p offcut-render -- --test-threads=1`; its one re-run on a signal (D-522) stays. "Golden frames, with their readings" runs with `--test-threads=1`. Nothing else in the workspace is slowed; the split recompiles 44 crates once for the other feature set (1.6 min here). `actionlint`: no new finding. `golden_frames.rs` and every golden unchanged. Known issue 11's line in the plan names its cause.

**Housekeeping.** The crashes in WSL left 10 core dumps (12.4 GB) in `%TEMP%\wsl-crashes`; they were removed (C: back to 15.8 GB free before any build). The Docker images used (`offcut-mesa26`, `offcut-mesa26v3`, `offcut-mesa2603`) and the WSL clones are kept until the session's report, then removed.

**E1 is still open.** `cancel-model-timeline.spec.ts` stays: this push's media job is the first to run it. E1's fix becomes Entry 214, and removes the spec.

**Tests:** none of the product's changed; `cargo test --workspace --exclude offcut-render --no-run` and `cargo test -p offcut-render --no-run` compile; the gate ok.

---

## Entry 214 - 2026-12-05 - P289c: E1 not reproduced on CI's current runner; the diagnostic spec removed

**Session:** diagnosis between S2 and the Close (founder at the keyboard). **Founder's answers (2026-12-04/05):** "Re-run media twice"; then "Remove spec, record". **No product code changed.** `web/playwright.config.ts`, `docs/technicalspec.md` and `web/tests-e2e/` are again as at `f242e32`.

**The runs of `424a232` (P289b), CI run 47383516433.** `ci` green on its first try, no lavapipe signal (P289b's fix held). The media job, three attempts:
- Attempt 1: green (28 passed, `:243` flaky once: `clip_accepted` not seen after `flushAnalytics`; flags `REJECT_CONTAINER` flaky once: `client_error E_WORKER_CRASH` at import, first seen).
- Attempt 2: red on `model-download.spec.ts:129` (a known flake), failed twice; `:213` and `:257` flaky. All three: `openEditor` saw no drop zone in 90 s ("Checking your browser…", or the drop zone just after), on a slow runner (13.1 min). The same messages as their V6.4 failures (runs 46953466492, 46969393782, 45990740986, 46076152369, 46976638035).
- Attempt 3: green, every case first try (29 and 37 passed).
- **E1:** `cancel.spec.ts:190` and the three timeline tries passed in all three attempts: **15 of 15**. Every timeline was the normal one: the cancelled run's requests carry one signal and fail with `AbortError` at the cancel; the resumed download is a new run on a new signal; `model_download { ok, resumed: true }` leaves at the next flush.

**Why E1 is not reproduced.** CI's Windows runner image moved from `20261123.321.1` to `20261129.326.1` between push 2 and this run (Chrome 158.0.8127.108 on both). E1 failed only on the old image and only with V6.5's code: on `20261123.321.1`, V6.4's code passed 19 media jobs out of 19; S1 and S2 failed 3 tries out of 5. On the new image S2's code passes 15 of 15, with no change to `web/src`. Its cause could not be seen: neither this machine (about 60 runs, 7 conditions, Entry 212) nor the new image fails. Recorded as **not reproduced, unexplained**. Two weaknesses of the code that the reading found are noted, not changed without proof: a second caller of `ensureReady` joins the first's run with the first's `onProgress`, and a batch whose POST fails is dropped (TS §11.3, by design).

**If it comes back** (the Close's `main` run or later): one re-run, recorded, and E1 is reopened with the timeline spec from `1759234` (`git show 1759234:web/tests-e2e/cancel-model-timeline.spec.ts`).

**Recorded, not changed:** `model-download.spec.ts:243` (once) and the flags suite's `REJECT_CONTAINER` (once), both first seen in 47383516433 attempt 1.

**Tests:** none changed; the gate ok. Logs in the kit: `logs/ci-47383516433-*.log`.

---

## Entry 215 - 2026-12-05 - P288a: a Split's screen without its speaker's window (CP 2's answer, correction C-1)

**Session:** CP 2's answer, between S2 and the Close (founder at the keyboard). **Founder's words (2026-12-05):** "there is a window in which the speaker is speaking and then in the video background there is the slides or the screen sharing ... we take the speaker window and the whole video split the screen and then speaker in the bottom and the whole screen video at the top the problem it is creating is there are 2 speakers in the video not one"; the rule: "Cut the side that holds less content. Remove either the strip to the window's side or the strip above or below it, whichever has fewer edges and less text. Usually that's empty margin, and the slide gets bigger. If both choices would cut real content, don't blur. Fill the window's spot with the slide's own background colour, taken from the pixels around it." Fallback chosen: **A, colour fill** (with the stored field). And: "i dont want the fix for harkirats video only i want a generalized intelligent system ... for slide show videos or screenrecording or more such videos". **Decided at the keyboard, not unattended.**

**What changed.**
- `offcut-vision/src/window.rs` (new): `without_window`. Each sample now carries a cell map (32 x 18 cells: edge share, share of points changed since the sample before in time, mean colour). A screen holds still and a camera's picture never does, so **the window is the block of cells that keeps changing (`LIVE_SHARE` 0.25 of the shot's maps) joined to the cells under the face** (8-connected; any corner or side; one person or two). It is a camera's window only if it is a rectangle that changes all through: its cells fill at least `CAMERA_FILL` 0.7 of its box, their median change share is at least `CAMERA_SHARE` 0.6, and it is no wider or taller than `SPAN_MAX` 0.65 (measured on the 14 videos: camera windows fill 0.75 to 1.00 and change 0.88 to 1.00; `tar-CPD`'s film scene 0.55 and 0.28). **Anything else is doubt, and the shot is Fit (the founder's F-5):** a picture moving far past any window, a person moving in a still shot, and a face over cells that never change (a photo on a slide, a still or slow-motion film frame). The window grown by one cell is cut out on one side: of the four cuts (right, left, under, above it, each keeping at least `KEEP_MIN` 0.4 of the frame) the one that loses the fewest cells of text (`INK_TEXT` 15/255 at the shot's fullest, the 90th percentile of its samples: a bullet that comes late counts), the larger on a tie; it is taken when it loses at most `CUT_SPARE` 2 cells (a page number, a logo). Else the whole screen is kept and the window's place painted (`Cover`) the per-channel median colour of the still, plain cells in the ring round it. The speaker's picture is the face's band inside the window, half a cell in from its border. With no maps (fewer than `MAPS_MIN` 3, or none) the Split is as before.
- `offcut-types`: `FrameLayout::Split` gains `cover: Option<Cover>` (`#[serde(default, skip_serializing_if)]`): **a stored format, answered by the founder (fallback A)**; a path stored before reads as before (no cover), `FRAME_FILE_VERSION` stays 1, `vision` is off in production. `CELL_COLS`, `CELL_ROWS`, `CELL_MAP_BYTES` in `VISION_LIMITS`.
- `tracking.rs`: `build_path_with(samples, maps, joins, clip)`; `build_path` is it with no maps. `offcut-wasm-core` `build_frame_path` takes the maps as one `Uint8Array` (a copy, not a value per byte).
- Web: `workers/vision/cell-map.ts` (new) measures the map from the grid the sampler already reads; the change block is filled in time order with `stillInOrder`'s rule. **Privacy (INV-28):** numbers measured from the picture, in the worker and the core only; never stored, never in a request.
- `offcut-scene`: the speaker's picture is drawn whole, centred in its box, never widened past its part of the frame (the widening took in the slide beside the camera: the stray letters of CP 2's "worth knowing"); the cover is a `FillRect` over the screen, under every text (`Rgba::opaque`, a measured colour, in `display_list.rs`: `styles_use_theme` unchanged).
- Plan: D-636's "As built (P288a)"; §18.2 records CP 2's answers.

**Tests.** New: `offcut-vision/tests/window.rs` (10), `cell-map.test.ts` (4), a stage test of the cover. Changed, V6.5's own (none existed at `a2ed54b`): `tests/layout.rs` (the field), `offcut-types/tests/frame_path.rs`, `offcut-scene/tests/frame_layout.rs` and `staged.rs`, `offcut-render/tests/stage.rs` (the field; the window's place drawn whole, not filling its box: **because the box's widening was the stray letters' cause**), snapshots `staged__split_hook.snap`, `staged__split_number_reveal.snap` (the window's `src` 480 x 378, its `dst` 772 wide at x 154: the same reason). The goldens `stage_split_*` and `split_*` unchanged (within their SSIM line). No test from before V6.5 changed; none weakened.

**The real product on the screen sources** (`dist-vision`, the network replayed from P288's runs, no real call; `$KIT/runs/p288a/vision`, the final rule's paths in `runs/p288a4/vision`; before/after frames in `$KIT/hk-frames/compare/`):
- `hk-0v1MKQDr7d8` (camera at the left, the slide to its right): shorts 0 to 6, the screen cut to x 0.344 to 1 (the slide drawn 1.33 times as large on the phone); short 7 (the tweet), text on every side, covered `[17, 17, 17]`. The speaker shows once; the stray letters are gone.
- `hk-QcuoOgv2LI0`: all 7 covered `[17, 17, 17]`. `hk-JVhiHjqQNwc`: its Split stretches covered (`[17, 17, 17]`, `[21, 25, 31]`), its Fit stretches as before.
- The four Splits outside the screen sources, each judged wrong at CP 2 (a one-person wide shot or a film scene taken for a screen): `mov-RFxIm7fcB7c` #1, `us-gvgZfrIBT4s` #6, `us-EF3R5tkxrwo` #3 now Fit; `tar-CPDUw2ZZkT0` #0's slow-motion film shot (a face over cells that hardly change, the body moving under it), which the first rule painted brown over the person, now Fit.
- The camera check and the still-face rule left every hk path as it was (compared short by short).
- **Trade-off, recorded:** where the cut makes the screen taller, the speaker's box below it is smaller. The tweet (question 2) stays small: a cover keeps the whole screen. Cropping to the content's box is a possible later proposal, not built.

**Speed (D-620, on D1, `dist-flags` against `dist-vision`, alternated).** M5 (60 s clip, drop to ready, 3 rounds): median 8.17 s off, 8.18 s on: pass. TE-38 on `hk-QcuoOgv2LI0` (3 rounds): M1 47.63 s off, 46.88 s on; M2 80.12 s off, 79.71 s on: pass. M3 (open a short): 921 ms off, 902 ms on: pass. M4 (export): 35.7 to 37.0 s off, 37.4 to 38.6 s on (the files differ: a cover's flat colour against a moving window). The export's noise, the same two shorts of `hk-QcuoOgv2LI0` on four runs of the same work: #0 40.5, 36.6, 37.1, 37.2 s (P288: 37.3 s); #3 21.2, 19.3, 19.4, 19.0 s (P288: 19.4 s): a spread of about 10%, and the after-fix times within it: pass.

**Pre-answers used:** fallback A (colour fill); the correction list complete; CP 2 walked with the founder. **Decided unattended:** none. **Real calls:** none. The gate: ok.

---

## Entry 216 - 2026-12-05 - P288c: a short's poster draws its hook title off the face (CP 2's answer, correction C-2)

**Session:** CP 2's answer, between S2 and the Close (founder at the keyboard). **CP 2's question 11 (posters): 7 of 10, the line 8**; posters 3 (`mov-RFxIm7fcB7c` #6) and 9 (`us-f1NNmiz547U` #2) have the hook title across the speaker's eyes. The founder chose **"Fix the poster only"**; questions 9 and 10 (the same title in the video, at 0:01): "Yes, but it is fine", so the video's frames do not change. **Decided at the keyboard, not unattended.**

**What changed.**
- `offcut-scene/src/poster_title.rs` (new): `Scene::poster_frame(t)`. While the hook title is shown no caption is (D-484), so on a poster the title may go anywhere in the safe area that keeps clear of the face: from the stored path's key at the poster's time, the eyes and mouth bands (`face_zones::bands`, at the frame's zoom); a title over them goes above the eyes (`EYES_ROOM` 40 lp) or under the mouth (`TITLE_GAP` 24 lp, assumption), the nearer at its own size; else fitted (`frame_layout::fitted`, at `BAND_MIN_SCALE` 0.75 or more) above, then under; else where it was. A shot shown whole or split (its title has its own place, D-637), a path without a face's zone, a title already clear, and a time the title is not shown: `frame_at`'s list, unchanged.
- `face_zones.rs`: `face_frame(t, moves)` is `frame_with(t, Option<Moves>, hook: Place)` (the hook's place given; `frame_at` passes `Place::Kept`, so its lists are as before).
- `offcut-wasm-render`: `set_scene` reads an optional `poster` beside the scene's input (like `frame`), kept as the session's `poster`; `render_frame` draws `poster_frame` for such a scene. `preview-job.ts` `drawPoster` sets its scene with `poster: true` (`load-render.ts`' `SceneInput` gains the optional field); every other scene is set without it and draws as before. **Lines added only:** `session.rs` and `scene_api.rs` are on the gate's additive list, and `poster.test.ts` (V6.4, at the base) pins the calls `set_scene` and `render_frame`: both stay, and it passes as it was.
- TS §5 and §(text off the face); plan D-642's "As built (P288c)".

**Tests.** New: `poster_title.rs`'s own (4: a title clear stays; across the eyes to the nearer side at its size; no room above, under the mouth; too tall for either side, fitted or kept) and `tests/poster_title.rs` (2: on a scene, the title over high eyes moves under the mouth as one, every line by the same amount, inside the safe area, the picture and the video's frame unchanged; a clear title, no face, a shot shown whole, a time after the title: the poster is the video's frame). `web/src/workers/render/poster-title.test.ts` (1: `drawPoster` sets the short's scene for a poster, at the poster's profile). Changed: `face_zones.rs`'s own test calls `frame_with` (V6.5's own file). No test from before V6.5 changed; none weakened; no golden or snapshot changed.

**The real product** (`dist-vision`, replayed, no real call; `$KIT/runs/p288c/vision/<id>/posters`): poster 3 (`mov-RFxIm7fcB7c` #6): the title, which covered the speaker's face, is under his chin at its own size, his face clear. Poster 9 (`us-f1NNmiz547U` #2): the title, across her glasses, is under her mouth, eyes and mouth clear (its first line close to the chin: `TITLE_GAP` 24 lp is the number to raise if that reads tight). Before and after: `$KIT/hk-frames/posters/`. **The founder (2026-12-05): "The posters look fine".**

**Speed.** A poster is one frame: the change adds the title's box and one path lookup to it. Nothing in the preview or the export changed.

**Pre-answers used:** "Fix the poster only". **Decided unattended:** none. **Real calls:** none. The gate: ok.

---

## Entry 217 - 2026-12-05 - P288d: the final checks; the layouts spec follows P288a's stage

**Session:** CP 2's answer, the final checks before the final push. The founder (2026-12-05, before sleeping): "Just commit and push. Work autonomously. In the branch, don't screw anything up ... I want the final commit to be pushed". **Decided unattended (reversible):** this entry's change to a V6.5 spec.

**The checks (D1, after `1cadd06`):** the plain build rebuilt; Vitest 1,342 passed (95 files); `cargo test -p offcut-types -p offcut-render` (one thread) 246 passed; `cargo deny check` ok (advisories, bans, licenses, sources); `pnpm e2e:media:vision` 31 passed, 1 failed; `flags-identity.spec.ts` (the flags build against the plain one) 5 passed.

**The failure, and why it is P288a's, not a fault:** `vision-layouts.spec.ts`'s Split case scored the speaker's picture 0.84 against the source (the line 0.9). Its helper `splitStage` still worked out the window as P287 drew it, widened to its box's shape about its centre; P288a draws it whole and centred, never widened (the widening was CP 2's stray letters). The helper now works it out as `frame_layout.rs` draws it, and the cover's place on the screen. The spec gains P288a's own proof: the speaker shows once (the recipe's window is cut from the screen, or a cover holds it, to within a cell of the 32 x 18 map), and a cover's place in the exported frame is one flat colour (the spread of its 8 x 8 block means at most 3). **Both are V6.5's own files (P287); the line 0.9 and every other check unchanged; nothing weakened.**

**After:** `vision-layouts.spec.ts` 7 passed: the fixture's window covered (`0.688, 0.667, 0.313, 0.333`, rgb `242, 242, 242`, the screen's own white), the cover's spread 0.0; the pictures 0.9091 and 0.9816 (the window was 0.8398); captions 3,733 pixels in their band, 0 elsewhere.

**Files:** `web/tests-e2e/helpers/vision-layouts.ts`, `web/tests-e2e/vision-layouts.spec.ts`, TS §5's two lines. **Real calls:** none. The gate: ok.

---

## Entry 218 - 2026-12-05 - V6.5 closed: merged, live with `vision` on, tagged `v6.5`

**Session:** Close, the founder at the keyboard. **Pre-answers used** (`$KIT/session-answers.md`, C-A1 to C-A4):
- C-A1: the final look's questions 1 to 7 were "All Yes".
- C-A2: the agent adds `vision` to the variable itself ("You do it now"), the founder's explicit OK for this one change.
- C-A3: tag when the live checks pass.
- C-A4: this entry is committed and pushed to `v6.5-build`.

**The final look** (`C:/Users/Mayan/v6.5-review/final/index.html`, after `P288a`, `P288c`, `P288d`): all eight questions answered Yes.
- Questions 1 to 6: CP 2's screen-recording shorts after the fix, each "would you post this?".
- Question 7: the film scene, shown whole.
- Question 8: merge.
- Recorded in plan §18.2.

**The final push:** `66c5dc2..8954778`, CI run 47465104548, green on the first try (about 59 minutes; media 26 and 37 passed, none flaky).

**The merge (the founder's):** PR #26 → `fa9be3f`. Its `main` run 47498097438 was green on the first try (08:14 to 09:21 UTC): changes, ci, e2e-media, deploy-api and deploy-web, with the headers check and the smoke case.

**The variable:** after the green run, `OFFCUT_FEATURES_ON` went from `long_video,high_res,ai_plan,motion,cuts,opus_audio,director` to `long_video,high_res,ai_plan,motion,cuts,opus_audio,director,vision`. The merged code defines `vision` (`features.test.ts`). The run's `deploy-web` job was re-run and passed at 09:41 UTC, including the version wait, `check-headers` and `@smoke`.

**Live checks (2026-12-05, after the re-run):**
- `/api/v1/healthz`: `{"ok":true,"version":"fa9be3f…","cloud_transcribe":true}`.
- The live bundle (`/` and `/app/long`): every flags-object match listed, as Entry 189 requires.
  - The built object, spread from the defaults (`{...ta,…}`), reads `cloud_transcribe:!0,long_video:!0,high_res:!0,ai_plan:!0,motion:!0,cuts:!0,opus_audio:!0,director:!0,vision:!0`.
  - The `DEFAULTS` object reads all `!1` except `cloud_transcribe`.
- `node scripts/check-headers.mjs https://offcut-one.vercel.app`: ok, the 7 headers of `web/vercel.json`.
- The landing's button, checked in Chrome on the live site: at 1280×800 and at 390×844, the link `Long → Shorts` is visible, and a click lands on `/app/long`.

**Tag:** annotated `v6.5` ("V6.5: Framing") on `fa9be3f`, tag object `8458232`, pushed (the founder's word, C-A3).

**Spend:** DeepSeek ledger 1,621,138 micro-USD at P288's reading (Entry 210), of the 3,021,791 cap. V6.5 used about $0.60 of F-7's $2. Groq stayed on its free tier.

**What stays open (plan §22, and these):**
- The tweet short (CP 2's question 2) is still small on a phone, because Cover keeps the whole screen. A content-box crop is a possible proposal.
- Exit item 5 (TE-40 at 0 and 0) was not met: the video's hook title is not moved (D-642 as built; the founder's "Yes, but it is fine").
- Real calls owed (F-21), as listed in their entries.
- V6.6a's items in §22: `vision_result` analytics, a Framing panel, `vision` in `build:e2e:flags` and CI, rotated and HEVC sources.
- The transcription provider: Groq's Developer tier upgrades are paused ("temporarily unavailable due to high demand"). The founder is weighing a switch (Fireworks `whisper-v3-turbo` or Deepgram) before creators arrive. Not in V6.5.
- The spec says the rules plan shortens pauses of 1.2 s or more to 0.4 s (TS §36, DC-21). `from_rules.rs` keeps 600 ms. To be reconciled in the spec.

**Tests:** none run; documents only. The `main` run and the live checks above are this entry's proof. The gate: ok.

**Next:** V6.6a's plan (F-14: V6.6a, then V6.7, then V6.6b). This entry reaches `main` with the next merge.

---

## Entry 219 - 2026-12-05 - V6.5.1 P1: why a Fit or Split short loses its zooms and visuals (diagnosis)

**Session:** V6.5.1, the founder at the keyboard. **Pre-answers used** (`$KIT/session-answers.md`):
- V651-A1: `v6.5.1-build` from `be9290d`; this changelog continues from Entry 219.
- V651-A2: the new `scripts/v651-gate.sh`, a copy of `v65-gate.sh` with only the branch check changed (to `v6.5.1-build`). `v65-gate.sh` is untouched.
- V651-A4: no real call; mock and note.
- V651-A5: test only what is needed: three real videos, live against fixed.

**The founder's report:** in V6.5's Fit and Split shorts, the List, From → To, Number and Icon visuals are missing, in the preview and in the export. The shot also stands still, with no drift, zoom or jump zoom as in V6.4.

**Cause, from the code at `be9290d`** (the full table is in `$KIT/runs/v651-diag/DIAGNOSIS.md`). The preview, the export and the poster all draw from one scene (`Scene::frame_at`). A time whose shot has a stage goes to `staged_frame`, which:
- **drew each picture at its fixed part of the source.** The camera drift, the plan's `PunchIn` and the jump zoom at the joins (`video::Track::scale_at`) were never applied. A `PunchIn` was mapped to `Place::Kept`, which draws nothing.
- **never drew an event-zone visual in a Split.** `Stage.draws_events` was false, so the visual got `Place::NotDrawn`, also when the person had moved the caption placement.
- **hid an event-zone visual in a Fit while the hook title held the band above the picture.** This is rare in a model's plan: the density rule V-9 keeps 2.5 s between visuals and the hook title shows for 2 s, so it needs a cut to pull a visual into the first 2 s. It is fixed anyway.

**Evidence:**
- **Failing tests.** `crates/offcut-scene/tests/staged_parity.rs`: scenes of a Number, a List and a From → To, each with a strong snap zoom, Motion on and one join, plus the reference transcript (hook, emphases, emoji, icons, two zooms). Every 100 ms the scene with no path is compared with the same scene in a Fit and in a Split. Applied alone on `be9290d`, all four tests fail:
  - the Split draws 14 commands where the Single frame draws more;
  - the Fit's picture is `1920 x 1080` where the Single frame's is zoomed;
  - no visual is drawn in the Split;
  - the List is not drawn in the Split.
- **The live product.** Three corpus videos were exported on the vision build with the network replayed (no real call): hk-0v1 (a Split with the window cut from the screen), hk-Qcuo (a Split with the window painted over) and tar-CPD (a Fit).
  - ORB scale measurement of each zoom: 1.000 at every planned zoom in a Fit or Split shot.
  - Frame strips: the Number, List and Icon visuals are absent at their times.
- **A short from the field** (`$KIT/runs/v651-diag/field/`): flat at 1.000 except at one layout change.

**Decided unattended (reversible):**
- The diagnosis and its failing tests are not committed red. The tests are committed with the fix (Entry 220), where they pass. This commit holds the gate and this entry.
- The prompt's P2 (motion) and P3 (visuals) are one commit, because they touch the same function.

**Changed:** `scripts/v651-gate.sh` (new; it exempts itself from the study-folder check, as each earlier gate does), and its line in TS §5. **Tests:** none run for this commit (a script and documents). The gate: ok.

## Entry 220 - 2026-12-05 - V6.5.1 P2: every zoom and every visual in a Fit or Split shot; the speaker's zoom; a panel over the screen

**Session:** V6.5.1, the founder at the keyboard. **Pre-answers used** (`$KIT/session-answers.md`):
- V651-A1 and V651-A2: the branch and the gate.
- V651-A4: no real call. The real videos ran on the replayed network; no real call is owed by this change.
- V651-A5: test only what is needed: three real videos, the changed browser spec, `flags-identity`, and the push's CI as the broad run.
- **V651-A6** ("Zoom the speaker only"): in a Split the plan's zoom is the speaker's window's alone; the screen keeps the drift and the jump zoom.
- **V651-A7** ("Add a dark panel"): a List, a From → To and a Number over a Split's screen sit on a rounded panel in the style's panel colour. This is the prompt's (S) for a new design element, answered.

**The fix (`crates/offcut-scene`).** Entry 219 has the causes.
- `staged.rs`. Each picture of a Fit or Split frame is zoomed inside its box by `video::Track::scale_at`: the drift, the `PunchIn` and the jump zoom, capped at `MAX_TOTAL_ZOOM`. The zoom is about the picture's centre and never goes outside its part of the source (`zoomed_part`). The P288a cover is re-mapped to stay on the speaker's window (`moved_cover`).
  - In a Split, the screen takes `scale_without_punch_at` (new in `video.rs`) and the window takes the full scale (V651-A6).
- **The event zone (`zone_place`):**
  - **Split:** drawn over the screen, 40 lp above the captions as on any frame, moved with them. Where the screen is too short, it is fitted into the screen's rows (`frame_layout::squeezed`).
  - **Fit:** fitted into the band above the picture as before. While the hook title holds the band, it is drawn at its own place over the picture (was: not drawn).
  - **A placement the person moved:** drawn where any frame has it (was: not drawn in a Split).
- `frame_layout.rs`. `Stage.draws_events` is replaced by `zone_in_screen`. A Split's `events` are the screen's rows; `fitted` now delegates to `squeezed`.
- `zone_panel.rs` (new): in a Split, a List, a From → To or a Number is `Place::Backed`, drawn on a rounded rectangle in `theme.panel`. The rectangle's radius is 28 lp and it extends 28 lp beyond the drawn extent. It sits inside the visual's first layer, so it fades with the visual. An icon keeps its disc.
- **Unchanged:** a Single frame, vision off, the protocol, the stored formats, `server/` and the Director.

**V6.5's own tests changed** (none of them existed at V6.4's base `a2ed54b`; F-17's list is untouched).
- `tests/frame_layout.rs`, Fit:
  - was: `assert!(stage.draws_events);`
  - now: `assert!(!stage.zone_in_screen);`
- `tests/frame_layout.rs`, Split:
  - was: `(stage.events, stage.draws_events) == (None, false)`
  - now: `(Some(rows), true)`, where `rows` is the screen's rows across the safe area.
- `tests/staged.rs`, the Split test (renamed `..._and_the_visual_over_the_screen`):
  - was: the texts were a prefix of the plain list, and the list held `3 + captions` commands.
  - now: the texts, set aside the panel, equal the plain list shifted 306 lp; the list holds the plain list's length + 3 (the fill, the second picture, the panel); there is one panel; baselines fall in 250 to 1,138 (was 858 to 1,138).
- `tests/staged.rs`, the moved-placement test:
  - was: for a Split, the texts were a shorter prefix.
  - now: `now.cmds[1 + pictures..] == was.cmds[1..]` for both layouts.
- `snapshots/staged__split_number_reveal.snap` (P284's): +190 lines, 0 removed (the number and its panel).

**New tests:**
- `tests/staged_parity.rs`, five cases. Every 100 ms the scene with no path is compared with the same scene in a Fit and in a Split:
  - every text and visual is drawn;
  - each picture is zoomed by its scale (a Split's screen without the plan's zoom; the speaker's window with it);
  - the event zone is above the captions and in the screen;
  - a visual is as large in a Split as in a Single frame;
  - a Split's words sit on one panel round them, and a Fit draws none.
- Inline tests in `staged.rs` (the zoomed part and its cover) and in `zone_panel.rs`.
- `web/tests-e2e/vision-layouts.spec.ts`:
  - the Split, Fit and layout-change cases compare each picture zoomed as the scene draws it;
  - a new case per kind, `V6.5.1: a <kind> shot zooms on the plan's zoom and draws its icon`, on a model plan (a strong snap zoom and a laptop icon). Split: the window is zoomed ×1.2 or more, the screen less than ×1.1, and the icon is drawn over the screen. Fit: the picture is zoomed ×1.2 or more and the icon is in the band.

**Results:**
- `cargo test -p offcut-scene`: 280 passed. Clippy and fmt are clean.
- `vision-layouts.spec.ts` (media-vision, D1): 9 of 9 passed. The first full run had 8 passed and 1 failed: the Split zoom-and-icon case read 168.7 before the icon (limit < 20), because its band crossed the P288a cover, which the export paints flat while the source shows the speaker. The comparison now leaves the cover's blocks out (`blockDiff`'s `skip`, the cover as the page's mirror places it); same limits. Rerun: the window zoomed 1.300, the screen 1.044; the export against the zoomed part 0.9547, against the unzoomed 0.3007; the icon's place 152.9 at its time, 2.5 before it. Fit: zoomed 1.304 (0.9876 against 0.4298); the icon 1864.0 at its time, 0.0 before it.
- `flags-identity.spec.ts` (media and media-flags): 5 passed (6.9 min): the two setup checks and the three identity cases. Vision off and the flags' defaults export as before.

**Real videos** (the vision build, the network replayed): 5 shorts, live code against the fix.
- hk-0v1 #0 and #2 (Split, the window cut from the screen):
  - The Number "5 years" and both Lists are drawn on their panels, readable over the slides.
  - The speaker's window zooms; the screen stays at ×1.0, so the slide's edges are whole.
  - The Single shots zoom ×1.14 to ×1.22.
- hk-Qcuo #0 and #6 (Split, the window painted over):
  - "Tools in the loop" is drawn on its panel, which hides the slide's own text under it.
  - The icons are drawn, each for its caption chunk, as in V6.4.
- tar-CPD #0 (Fit, then Single):
  - The Fit's zoom eases to ×1.13 at 21.7 s (measured every 0.2 s; a whole-second reading misses it).
  - Its Single shots zoom ×1.13 to ×1.25.
- Live (`be9290d`): ×1.000 at every zoom in a Fit or Split, and no visual in a Split.

**Speed (export of one short, vision build, D1):** tar-CPD #0 exported in 39.5 s and 37.8 s (mean 38.7 s) on mains with nothing else running. Live reference (p288a runs): 33.9 to 36.7 s, mean about 35.3 s: +9.6%, inside the founder's stop line of about 10%. Part of it is the work the fix adds: a Fit or Split shot now draws its zooms and visuals, which live skipped. On battery the same export read 50 to 56 s (every step about 35% slower). Recorded for the review page.

**Decided unattended (reversible):**
- The browser spec does not read the window's scale through the page: the page's mirror reports the first picture only, and the worker protocol is not changed for a test. The spec reads the screen's scale from the mirror and finds the window's from the export's pixels: the best match of 1 to 1.35 in steps of 0.025.
- The panel's padding and radius (28 lp) are assumptions, shown at the review page.
- The Split icon check leaves out the cover's blocks: the cover is the product's (P288a), not the source, so comparing it with the source measured the cover, not the icon.

**Changed:** `crates/offcut-scene/src/{staged,frame_layout,video,lib,zone_panel}.rs`, the scene tests above, `web/tests-e2e/{vision-layouts.spec.ts,helpers/vision-layouts.ts,helpers/long-windows.ts}`, D-637 (As changed), TS §46.5 and §5. The gate: ok.

## Entry 221 - 2026-12-05 - V6.5.1 P2a: the two Split goldens follow the visual over the screen

**Session:** V6.5.1, the founder at the keyboard. **The founder's answer** (asked, an existing golden): "Replace both": the two goldens become CI's own drawing of the frame.

**Why.** PR #27's run 47530656549 (attempt 1) went red at "cargo test" on `offcut-render`'s `tests/stage.rs`: `stage_split_16x9` scored SSIM 0.8811 and `stage_split_2x1` 0.8875, under the line of 0.98. Every other test in the job passed, including `stage_fit_16x9` and `stage_fit_2x1`. Entry 220 draws the event zone over a Split's screen on a panel (V651-A7), and the stage test's scene has a Number ("3,000 users / last month") active at its frame. So the frame now holds that visual and its panel over the screen, where P284's goldens hold none. This is the change Entry 220 meant to make. It was not caught locally because P2's tests did not run `offcut-render`'s suite (V651-A5), which was a miss. Attempt 2 re-ran the job on the same commit; the test gives the same result on every run.

**The change.** `fixtures/golden/stage_split_16x9.png` and `stage_split_2x1.png` are replaced by the frames CI drew on lavapipe, the adapter the test compares on (the run's `golden-out` artifact, 540 × 960). Before they were kept, each was read: the screen at the top with the Number on its rounded dark panel, the captions between the pictures, and the speaker's window in its place below them. The window's width is P288a's, which already stood within the line against P284's goldens.

**Unchanged.** `GOLDEN_SSIM_MIN` (0.98), the test's code, the two Fit goldens, every other golden and snapshot, and the code. The gate's rule 6 counts from `a2ed54b`, and these two goldens were added in V6.5 (P284, `6ea0d1d`). No test was weakened.

**Tests.** The proof is this push's CI run: `cargo test -p offcut-render --test-threads=1` on lavapipe. The local Windows adapter is not the one the goldens are compared on.

**Changed:** `fixtures/golden/stage_split_16x9.png`, `fixtures/golden/stage_split_2x1.png`, this entry.

## Entry 222 - 2026-12-05 - V6.5.1 P2b: the stage test's pixel reading leaves out what a panel covers

**Session:** V6.5.1, the founder at the keyboard. They asked to check the run after Entry 221.

**Why.** With Entry 221's goldens, run 47539227260 matched both Split frames exactly (SSIM 1.0000) and failed later in the same tests, at `tests/stage.rs`'s pixel reading (`shows`). That reading checks a 5 × 3 grid of points on each picture against the source. One point lies under the Number's panel, which Entry 220 draws over the screen (V651-A7):
- `stage_split_16x9`: (32, 358) shows [30, 36, 36], not the source's [105, 149, 128].
- `stage_split_2x1`: (32, 242) shows [23, 43, 36], not [63, 191, 128].

The panel is the product's drawing, not the source, so the reading measured the panel. This is the same cause as Entry 220's Split icon check.

**The change (`crates/offcut-render/tests/stage.rs`, V6.5's own test, P284; not at `a2ed54b`).**
- `over_pictures` (new) lists the rectangles drawn over the pictures: each `FillRect` or `Image` after the first video.
- `shows` does not read a point inside one of them (2 px margin for the smoothed edge). Every other point is read as before, with the same tolerance (6) and the same minimum of 4 points read per picture.

**Unchanged.** The goldens, `GOLDEN_SSIM_MIN`, the fill check under the last picture, the code.

**Tests (local, D1).** `cargo test -p offcut-render --test stage -- --test-threads=1`: 7 passed (Split SSIM 0.9994 on this machine's adapter). Without this change, the same run fails at the same two points as CI, so the local adapter does reproduce this test. Entry 221's line that it could not was wrong, and P2's miss could have been caught here. `cargo clippy -p offcut-render --all-targets -D warnings` and `cargo fmt --check`: clean.

**Changed:** `crates/offcut-render/tests/stage.rs`, this entry.

---

## Entry 223 - 2026-12-06 - V6.5.1 closed: merged, live, tagged `v6.5.1`

**Session:** the V6.5.1 close, the founder at the keyboard. Their words: "I merged the v6.5.1 yesterday and it works on the live app, push the tag", then "add the closing entry".

**What V6.5.1 fixed.** After V6.5's close, a live export showed that Fit and Split shots dropped their engagement visuals (Entry 219's diagnosis). In `staged.rs`, pictures had no drift, PunchIn or jump zoom, and Split drew no zone visuals (List, FromTo, Number, Icon). Entry 220 restored every zoom and every visual in those shots, added the speaker's zoom, and drew a panel over the screen. Entries 221 and 222 updated the two Split goldens and the stage test's pixel reading to match. `vision` stays on, and Fit and Split are kept (the founder's call).

**The merge (the founder's):** PR #27 (`v6.5.1-build`, 5 commits) became merge commit `342bdae` on 2026-12-05 at 17:25 UTC. Its `main` run, 47547787558, passed on the first try (17:25 to 18:27 UTC): changes, ci, e2e-media, deploy-api and deploy-web.

**Live checks (2026-12-06):**
- `/api/v1/healthz`: `{"ok":true,"version":"342bdae…","cloud_transcribe":true}`.
- The live bundle (`/app/long`) has two flags objects, both listed as Entry 189 requires:
  - The built object reads `cloud_transcribe:!0,long_video:!0,high_res:!0,ai_plan:!0,motion:!0,cuts:!0,opus_audio:!0,director:!0,vision:!0`.
  - The defaults read all `!1` except `cloud_transcribe`.
- `OFFCUT_FEATURES_ON` was not changed.
- The founder confirmed the fix works on the live app.

**Tag:** annotated `v6.5.1` ("V6.5.1: Fit and Split shots keep their zooms and visuals") on `342bdae`, tag object `aa36d8f`, pushed on the founder's word.

**Review page:** `C:/Users/Mayan/v6.5-review/v651/index.html` (live vs fixed clips for `hk-0v1`, `hk-Qcuo` and `tar-CPD`, and the List over the screen).

**Still open (unchanged from Entry 218):**
- The tweet short is still small on a phone; a content-box crop is a possible proposal.
- TE-40: the hook title is not moved off the face in the video.
- Real calls owed (F-21).
- V6.6a's items in plan §22.
- The transcription provider switch (Groq's Developer tier is paused).
- The spec and `from_rules.rs` disagree on the shortened pause: the spec says 0.4 s, the code keeps 600 ms.

**Tests:** none run; this change is documents only. The `main` run and the live checks above are this entry's proof.

**Next:** V6.6a's plan. This entry reaches `main` with the next merge.

## Entry 224 - 2026-12-06 - V6.6b setup: the V6.6b documents, the gate, the floor

**Session:** batch B1 of V6.6b "Graphics" (the founder typed `Run B1`), on `claude-fable-5-2`. **Batch: B1; pre-answers used: B1-Q1 (both pushes allowed; the repository is private, which the founder corrected me on), B1-Q2 (one re-run by the agent of a job that fails on a known random failure), B1-Q3 (under 10 GB free: this batch's scratch, old scratch builds, then `target/` may be deleted); decided unattended: nothing.**

**V6.6b is open.** Branch `v6.6b-build` from `d4db530` (Entry 223); `origin/main` is `342bdae`, tagged `v6.5.1`, live with nine flags on. The plan is `docs/v6.6b/v6.6bimplementation.md` (decisions D-648 to D-693), the build plan `v6.6bbuildplan.md` (phases 0 to 10, milestones M0 to M10, batches B1 to B5, then a short Close), the prompts `coding-promptsv6.6b.md` (Setup, P290 to P328, Close). Entry 223's "Next: V6.6a's plan" is replaced by the founder's F-5 and F-7: V6.6a is skipped; V6.6b, then V6.7.

**The founder's five requirements (2026-12-06), which come before everything else:** (1) nothing that works today is compromised: with `finished_look` off the product is V6.5.1 byte for byte, proven three ways (plan §15), and every video still renders; (2) slow and safe beats fast: a prompt too large is split, never rushed; (3) test only what is being written; (4) nothing is built before its base; (5) speed does not get worse (plan §7, three arms).

**The founder's answers (plan §2.2).** F-1 the end card only when the speaker asks for something. F-2 the progress bar off by default, one switch, remembered. F-3 an existing test may gain the new names only (the mechanical class). F-4 review pages after B2, B3 and B5. F-5 V6.6a skipped. F-6 the opening blur-zoom is V6.6b's. F-7 V6.6b, then V6.7. F-8 the five requirements. (F-9, the spend cap, is asked in B2's pre-flight; B1 makes no real call.)

**In (plan §1.2):** the foundation (the flag `finished_look` and its build, every new type, catalog 4 beside catalog 2, the server answering both, the identity proof); the card frame and eight card kinds; glass; four display fonts, word pages, kinetic rows, six presets, big emoji; the opening reveal; the progress bar; the end card with a hold; video in a shape and a shape wipe; the three-arm proof and the safety audit. **Out (plan §1.3):** V6.6a's picture work; any change to the rules producer or the Director; sound, B-roll, join transitions, brand colours; any new analytics event, dependency, runtime, host or paid service; sliders.

**Declared changes named (plan §2.9), each proven in its own prompt:** DC-28 catalog 4 beside catalog 2; DC-29 `EditState.look`; DC-30 `DrawCmd::Frost` and the second path's third list shape; DC-31 a `Hold` is made and played; DC-32 `StyleId` gains six members and `StyleSpec` two fields; DC-33 `Video.mask` is drawn by the second path.

**What this commit changes.**
- `docs/v6.6b/`: the plan, the build plan, the prompts (as written 2026-12-06), and `experiments.md` (new: one section per experiment of plan §16, TE-28 and TE-42 to TE-46, each "pending").
- `docs/technicalspec.md`: under §47's heading, "Where `docs/v6.6b/v6.6bimplementation.md` refines this section, the plan binds until P328 copies it back. V6.6a is skipped (the founder, 2026-12-06)."; §5 gains the row of `scripts/v66b-gate.sh`. `docs/buildplan.md`: under §8A.6's heading, the order line. No content moved.
- **DECLARED CHANGE:** `.gitignore` gains `web/dist-look/` (D-659); `git check-ignore -q web/dist-look/x` succeeds.
- `scripts/v66b-gate.sh` (new, D-653), from `v651-gate.sh`.

**The gate and its new checks.** `BASE=d4db530`; branch `v6.6b-build`. `FROZEN` is the old list plus `timemap_identity.rs` (its one-off allowance, the old 5c2, is part of the base now) and V6.5's proofs (the four `vision-*.spec.ts`, `framed.rs`, `staged.rs`, `staged_parity.rs`, `face_zones.rs`, `layered.rs`, `stage.rs`). Checks 5b, 5c and 5c2 are removed. **Check 5d is plan §2.9's "Locked":** `offcut-entitlement` whole; the Director's `shorts.rs`, `shorts_prompt.rs`, `shorts_request.rs` (no difference) and `shorts_rules.rs` (added lines only); `server/` apart from `src/plan/route.rs`, `src/plan/parse.rs` and new test files in `server/tests/`; `offcut-dsp` apart from `src/program.rs` and `src/lib.rs` (added lines only) and new test files; `offcut-detect` (added lines only, no new file). **Check 5f is new:** each file that `$KIT/mechanical.md` names (when the file exists) must exist at the base and may differ from it by added lines only; a frozen file on that list is held by 5f instead of "no change at all". The gate can pin that list by its SHA-256 (`MECHANICAL_SHA256`, empty until P292). Check 6 (no golden or snapshot of the base modified or deleted) is kept. `ADDITIVE` is kept and gains `offcut-plan`'s `catalog.rs`, `prompt.rs`, `validate.rs`, `timemap.rs`, `offcut-scene`'s `styles.rs`, `motion.rs`, `fonts.rs`, `images.rs`, `offcut-render`'s `composite.rs`, `layered.rs`, `blur.rs`, `video_pass.rs` and `offcut-dsp`'s `program.rs`. `ALLOW` is empty and now serves 5d, 5f and 7 alike. `web/dist-look` is in the "nothing private" and ignore checks; the runner check is kept.

**Differences from the plan (small, inside it).** (1) §2.9 does not name `offcut-api-types`, which the old 5d locked; the new 5d follows §2.9 and does not lock it. (2) A count literal that grows is a changed line, not an added one: 5f refuses it unless `ALLOW` holds its pattern with F-3 named (P292 adds those, in its commit). (3) The SHA-256 pin of the mechanical list is an addition of mine: the list lives outside git, so the gate can refuse a list that changed after P292 used it.

**The proof of 5d and 5f (scratch changes, each undone; 16 gate runs).** Refused, as wanted: a change in `server/src/plan/quota.rs`; in the existing `server/tests/plan_route.rs`; a new file in `server/src/`; a change in `offcut-entitlement`; in `shorts.rs`; a removed line in `shorts_rules.rs`; a removed line in `offcut-detect`; a change in `offcut-dsp/src/chain.rs`; a frozen test changed with no mechanical list; a listed file with a changed line; a list naming a path the base does not have. Accepted, as wanted: a change in `plan/route.rs`; an added line in `shorts_rules.rs`, in `offcut-detect`, in `dsp/src/program.rs`; a listed frozen file with an added line only. A new test file in `server/tests/` passes 5d and is then refused only by the file tree's check until it has its TS §5 row.

**The floor (lean, D-654).** Vitest, run once: **1,342 passed (95 files)**, equal to the last stated count (Entry 217's checks). `cargo test --workspace` and `pnpm e2e` were not run here: their floor is the last entry that states them (Entry 211's full runs: Rust 1,619 passed / 0 failed / 5 ignored; `e2e` 59; `e2e:media` 115 and 1 skipped; `e2e:media:flags` 76 and 1 skipped; `e2e:media:vision` 32; Entry 223 states none) and the CI run of this commit's push, read later in this batch.

**`cargo deny check`:** advisories ok, bans ok, licenses ok, sources ok (cargo-deny 0.20.2; one "unmatched wrapper" warning for `getrandom`, as before). **The runner** `sh2clips/CLAUDE.md` names `v6.6b-build` and `v66b-gate.sh`; `git status` does not show it. **The kit** `C:/Users/Mayan/v6.6b-review/kit/` exists with `logs/`, `handoff.md`, `session-answers.md` and V6.5's harness (97 files, copied, not edited in place).

**Tests:** Vitest 1,342 / 95 files; the gate: ok (and 16 proving runs). No product code changed.

**Open:** the CI run of this push (about 40 minutes). **Found, not fixed:** nothing. **Next:** P290 (reading and measuring; milestone M0).

## Entry 225 - 2026-12-06 - V6.6b P290: read before building; the base (TE-42). Milestone M0

**Batch: B1; pre-answers used: B1-Q3 (disk: nothing had to be deleted but this prompt's own scratch worktree; C: went from 20 GB free to 16 GB); decided unattended (reversible): the four points marked (U) below.** No product code changed: this commit holds the plan's "As read (P290)" notes, `experiments.md`' readings and this entry. The kit (`C:/Users/Mayan/v6.6b-review/kit/`) gained `mechanical.md`, `hold.md`, `render.md`, `base.md`, the base build and the runs.

**1. The mechanical list (F-3; `$KIT/mechanical.md`).** In a scratch worktree outside the repository (never the branch), one dummy member was added to each of `EventKind`, `EventParams`, `ItemParams`, `EmojiPlace`, `StyleId` and `DrawCmd`; `cargo check --workspace --all-targets --keep-going` was run in rounds, each round's sites given the dummy arm so the next crate could be reached, until the workspace compiled (7 rounds, into the repository's own `target/`); the worktree was then removed. **66 matches in 35 Rust files:** offcut-detect 24 (7 source, 17 test) in 12 files; offcut-plan 14 (11 source, 3 test) in 4; offcut-scene 24 (6 source, 18 test) in 15; offcut-render 4 (3 source, 1 test) in 4. None in offcut-types, offcut-dsp, offcut-mp4, offcut-entitlement, the wasm crates or the server. Frozen files among them: `plan_from_rules.rs` (3), `timemap_identity.rs` (2), `staged_parity.rs` (1). TypeScript, by reading: 8 sites in 6 files of the page (4 of them exhaustive `Record<EventKind, …>`); no Vitest file names a kind. `EmojiPlace` has no match anywhere. One count literal grows (`offcut-types/src/lib.rs:578`, 83 exported types).

**2. The catalog, the validator, the prompt.** D-663 can be built without editing `catalog()`: `catalog_look.rs` copies its rows. D-665: the prompt's row writers are private; `prompt_look.rs` as a child module of `prompt.rs` reads them with one added line. **D-664 disagrees with the code in one place (U):** four existing tests say `validate` refuses a plan of catalog 3 (one names 4 as well), and the worker's two say the same, so V-1 cannot change inside `validate`. Seam: `PlanConfig` gains `catalog` (every literal uses `..`); a new `admit(plan)` lowers the stamp of a plan stamped exactly 4, called by the worker on an added line before `validate`; V-2 and V-6 read the config's catalog by one changed line each in the private helpers `v2_kind_and_params` and `limit` (allowed in the gate under D-664); `validate` and `validate_clip` are not edited. **(U)** An unknown kind is dropped as `UnknownKind` today, not `NotInThisBuild`: the code's reason is kept.

**3. The server (D-690): confirmed.** Two branches fit `route.rs` (the refusal at line 164; the catalog-4 texts after the four lines that build today's); the existing tests refuse catalog 1 and need no edit. One thing for P294: after P292 the server's types know the new names, so the parse must skip an item whose kind has no row in the request's catalog, which for catalog 2 is today's result exactly.

**4. The hold (D-689; `$KIT/hold.md`): the stop does not apply.** Both loops already walk the map's length, ask `source_at`, and read a `{ held }` answer through `recorded()`; the video source answers the same frame again without a decode. Neither loop file changes. To add around them, by added lines: `joinsOf` skips the boundary where a hold starts; `program_length_agrees` adds the hold's time; `with_end_hold` after the map's builders; `assemble_held` beside `assemble_cuts`.

**5. The renderer (`$KIT/render.md`).** D-680: `video_of`'s match has no catch-all, so P292 gives it one arm that refuses a `Frost` (as it refuses a `Backdrop`); the `Frost` list shape gets its own reader in a new file; a `Frost` frame costs the blur chain a Fit frame already runs, once a frame, and one draw per `Frost`. **D-683: no contradiction**; the cost of Vello drawing the mask can only be measured (P322), and a cheaper way (the shader computes the rounded shape itself, no extra pass) is noted for that prompt.

**6. The page.** The remembered default follows `enhanceDefault` (`prefs-repo.ts`). The e2e fake API answers `/plan` with what a spec hands it and does not read the body's catalog yet. `request-plan.ts` sends the generated `CATALOG_VERSION`. `gen-image-bundle.mjs` already takes `--size` and `--out`; **its source pictures are 256 px (U, for P309):** an `EMOJI_BIG_PX` above 256 would only enlarge the same picture, so TE-43 chooses up to 256 or reports that a sharper emoji needs another source (a look question for CP 2).

**7. V6.5.1's build and newer data (plan §15.6), as read.** A plan of a newer catalog with known kinds: refused by V-1, the clip opens with the rules plan. A plan naming an unknown kind cannot be read (`deny_unknown_fields`; `validate_plan` fails as `E_INTERNAL`): what the page then shows is P326's to measure. An edit with the unknown field `look` is read; one with an unknown `style` is refused.

**8. TE-42, the base (D1; `$KIT/base.md`, `experiments.md`).** **(U) The build:** the keyed vision build of tag `v6.5.1`'s code was made from the working tree after `git diff --quiet v6.5.1` (everything but `docs/`, `.gitignore` and the gate) answered "no difference", and written outside the repository (`$KIT/base-v651/dist-vision`); no second checkout, so no second `target/`. Chrome 158 headless, the network replayed, 9 runs, all exit 0, no real call.
- G-1 first short ready: `us-f1` **52.94 s**, `hk-Qcuo` **45.79 s**, `us-v-U` **49.66 s**; all shorts ready: **96.44 s**, **78.88 s**, **87.70 s** (medians of 3; spreads 1.6 to 11.8 s, the largest from the batch's cold first run).
- G-2 opening a short: **632 ms** (median of 5). G-3 exporting a 48 s short: **24,518 ms** (median of 3; spread 3,388 ms).
- G-6 the render module: **7,895,035 bytes** (brotli 3,561,947); first load **418.6 ms** (median of 7 fresh contexts).
- `frame_at`, native release: 0.002 ms a frame, the heaviest scene 0.0025 ms. Draw in the product: **1.9 ms a frame**.

**Milestone M0.**
- [x] `gate: ok` on `v6.6b-build`; the draft PR is open (#28); Setup's CI run is started (run 47670012112: `changes` and `ci` green, `e2e-media` still running at this commit). **Green.**
- [x] `$KIT/mechanical.md` lists every existing match and literal P292 must widen, by file and line (66 + 8 sites). **Green.**
- [x] `$KIT/base.md` holds TE-42's numbers (three sources, V6.5.1's build). **Green.**
- [x] P290's reading agrees with the plan on D-683, D-686, D-689 and D-690; the other disagreements (D-662's reason name, D-664's seam, D-679's source size, the base build's making) are each recorded under their decision and in the batch report. **Green.**

**Differences from the plan.** The four (U) points above. TypeScript sites were read, not compiled, as the prompt says. The scratch worktree used the repository's `target/` (the founder's instruction).

**Tests:** none of the product's (no product code changed). Run for measuring: `cargo check --workspace --all-targets` in the scratch worktree (7 rounds, the last one clean); the existing ignored timing `scene_timing` (2 passed); the harness's 9 product runs and 1 module run; the gate: ok.

**Open:** `e2e-media` of Setup's CI run. **Found, not fixed:** the plan expects about 30 files in the mechanical list; there are 35 Rust files and 6 of the page (no action: P292 edits exactly the list). **Next:** P291.

## Entry 226 - 2026-12-06 - V6.6b P291: the flag, the look build, `Look`

**Batch: B1; pre-answers used: none (this prompt has no founder point); decided unattended (reversible): the three points marked (U) below.** Nothing a user can see changes: the flag `finished_look` exists and is off, a clip's edit can hold a `Look` and holds none, and a fifth build line makes `web/dist-look/`.

**1. The flag (D-658).** `web/src/config/features.ts`: `finished_look`, default off, with no dependency on another flag (three added lines and its comment). A build that does not name it is as before; `dist-vision`'s list does not name it, so `dist-vision` is the flag-off arm.

**2. The look build (D-659).** Root `package.json`: `build:e2e:look` (the vision build's list plus `finished_look`, `--outDir dist-look`) and `e2e:media:look`, two added lines; the lines of `build:e2e`, `build:e2e:flags` and `build:e2e:vision` are untouched (the gate's additive check). `web/playwright.config.ts`: the project `media-look` (`look-*.spec.ts`, as `media-vision` is) and its preview server, started only where `dist-look/` exists. **(U) The fourth port is 4177**, not 4176: the speed measurements serve V6.5.1's build on 4176, and a server left running there would be taken for this one (`reuseExistingServer`). No spec named `look-*` exists yet (P296 adds the first).

**3. `Look` (D-673, DC-29).** New `crates/offcut-types/src/look.rs`: `Look { progress_bar, reveal, glass }`, `none()` (all off), `is_none()`, `defaults(progress_bar)` (reveal and glass on, the bar as given), `Default` = `none()`; its `visit` line in `lib.rs` after every V6.5 type. `EditState.look`, the last field, with `#[serde(default = "Look::none", skip_serializing_if = "Look::is_none")]` and `#[ts(optional, as = "Option<Look>")]`: left out of the JSON while it is none. **The pinned JSON of `EditState` did not change: `edit.rs`' tests pass with no edit to them** (the (S) of this prompt did not arise). The generated `web/src/gen/domain.ts` gains `look?: Look` and the type.

**4. The worker and the page (D-673).** `crates/offcut-wasm-render/src/scene_api.rs`: the worker's `EditInput` gains `look` (`#[serde(default = "Look::none")]`) and `scene_of`'s `EditState` literal gains `look: input.edit.look` (added lines only; it was the one full literal in the workspace). Nothing draws from it yet. New `web/src/usecases/look-defaults.ts`: **`effectiveLook(flags, stored)`**, the one function that decides: the stored look with the flag, none without it, whatever is stored. `drawnEdit(edit)` applies it to an edit and returns **the same object** when the edit has no look, so on every clip of today nothing changes.

**(U) Where it is applied.** The plan says "without the flag the worker passes `Look::none()` whatever is stored" and leaves the place open. Two were possible: drop a stored look when a record is read (two lines, but a short opened while the flag is off would lose its look for good, because opening writes the edit back), or leave the record alone and take the look out at each hand-off. **Taken: the hand-offs**, so that turning the flag off and on again (plan §15.6, the roll-back) loses nothing. They are the page's six `setScene` calls (`control-preview.ts`, `frame-clip.ts`, `pipeline-steps.ts`, `review-update.ts` three times) and the export's cache key (`start-export.ts`), so the key always matches the frames: with the flag off a stored look is in neither. Every later scene of the worker (the export, the low preview, the thumbnails, the poster) is made from the one `setScene` gave it. One lint rule lets those five use-cases import `look-defaults.ts` (TS §7's edges gain the line).

**(U) One line of a names-only file.** `pipeline-steps.ts` is on the mechanical list (for its `switch`, P292's), so the gate holds it to added lines. Its `setScene` line changed (`edit` to `edit: drawnEdit(edit)`); the gate's `ALLOW` gains that exact line, citing D-673. No other line of a listed file changed.

**F-3, the names-only changes to an existing test (`web/src/config/features.test.ts`), each quoted.**
- Line 9, before: `expect(DEFAULTS).toEqual({ cloud_transcribe: true, long_video: false, high_res: false, ai_plan: false, motion: false, cuts: false, opus_audio: false, director: false, vision: false });` After: the same line with `, finished_look: false` before ` });`.
- Seven all-flags literals (the ones ending at the base's lines 26, 37, 52, 72, 90, 108 and 132): before, the literal's last member is `vision: false,` (line 132: `vision: true,`); after, one line `finished_look: false,` follows it. No assertion, value or other member changed.
- New (not a change): one test, "V6.6b: finished_look is a name a build can turn on, alone or with the others".

**Correction to P290's note.** `$KIT/mechanical.md` said the count of exported types in the types crate's `lib.rs` (`83`) would grow with `Look`. It does not: that test counts the types of a fixed list of files, and a new file is not on it. The test passed unchanged; the note is corrected for P292.

**Files.** New: `crates/offcut-types/src/look.rs`, `web/src/usecases/look-defaults.ts`, `web/src/usecases/look-defaults.test.ts`. Changed: `crates/offcut-types/src/{edit,lib}.rs`, `crates/offcut-wasm-render/src/scene_api.rs`, `package.json`, `web/playwright.config.ts`, `web/eslint.config.js`, `web/src/config/features.ts` and its test, `web/src/gen/domain.ts` (generated), the five use-cases above, `scripts/v66b-gate.sh` (one `ALLOW` entry), `docs/technicalspec.md` (§5: three rows; §7: the V6.6b edges), the plan's §5 tick.

**Acceptance.**
- [x] `pnpm build:e2e:look` builds (`web/dist-look/`, 37 MB, in 4 min 20 s on D1; the built flags hold `finished_look` on; its render module is 7,896,218 bytes, 1,183 more than V6.5.1's 7,895,035; the test key was unset afterwards); the three other build lines are unchanged (the gate's additive check on `package.json`).
- [x] `cargo test -p offcut-types`: 182 passed, 1 ignored (the library's 114 hold 8 new in `look.rs`: none is left out of the edit's JSON; a record without the field reads none; `defaults` sets reveal and glass; each switch alone is not none; a later field is read past). The features and look-defaults Vitest files: green. `gate: ok`.

**Tests (once each; only what was written or changed).** `cargo test -p offcut-types` 182 passed; `cargo test -p offcut-wasm-render scene_api` 21 passed (1 new: the edit reads its look, and none without one); Vitest, 17 files, 356 passed: `features.test.ts`, the new `look-defaults.test.ts` (8 tests) and the 15 files that import one of the five use-cases changed; `cargo fmt --check`, `cargo clippy` on the two crates, ESLint on the whole page, `tsc` (page and e2e), the file-tree check (967 files): clean. `check-gen-clean` passes once the generated file is committed (it compares with the commit). Not run, by the plan: the workspace's tests, any browser suite.

**Differences from the plan.** The three (U) points: the port, the place the look is taken out, the one allowed line. **Open:** `e2e-media` of Setup's CI run (47670012112) was still running when this was written. **Next:** P292.
