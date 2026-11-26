# V6.4 plan audit — resolution matrix

The audit of 2026-11-26 (`sh2clips/reports/v6.4-docs-audit.md`, outside the repository) read `v6.4implementation.md` (the **plan**) and `coding-promptsv6.4.md` (the **prompts**) against `v6.4-build` = `144bee6`, the specs, the tester's file and the study folder. Verdict: **not ready** (4 blockers, about 20 major, the rest minor). This file lists every finding, how it was checked, and where the revised documents resolve it. The founder answered the audit's six questions the same day (**AQ-1 to AQ-6**, plan §2.2).

**Checked again before resolving:** A-1 (`rejections.spec.ts:82-85` asserts the static `copy.body`; the spec is in `FLAG_SUITES`), A-2 (TS P-15: sentence text leaves "only with the AI switch on"), A-3 (`git ls-files corpus` lists three tracked files; `git check-ignore corpus/long/x/master.json` fails). All three hold.

**The founder's answers (2026-11-26).** AQ-1: keep `REJECT_AUDIO_CODEC`'s words through V6.4. AQ-2: open item 35 only before `director` goes live. AQ-3: Groq's Dev tier before P253 (**revised the same day**: the tier cannot be bought for now; AQ-7 20-30-minute test videos; AQ-8 at least 10 videos, P270 over two days; AQ-9 research an alternative provider, report only; AQ-10 no transcription-tier condition for `director` going live). AQ-4: raise `SHORTS_BODY_LIMIT` to 256 kB. AQ-5: a word-overlap rule (S-6b). AQ-6: with no folder, the batch pauses after each export for one Download click.

**Verdict after revision: READY WITH DECISIONS** — F-1 to F-13 remain the founder's (F-14 withdrawn; F-15 answered by AQ-2), asked before Setup.

| ID | Sev | Finding (short) | Resolution | Where |
|---|---|---|---|---|
| A-1 | BLOCKER | Flag-dependent `REJECT_AUDIO_CODEC` words break `rejections.spec.ts` | **AQ-1:** words unchanged in V6.4 on both builds; changed statically in the release that turns `opus_audio` on; DC-23 no longer mentions copy; F-4's static additions are safe | Plan D-568, §2.3, DC-23, §7.1, §15; P244 step 5, P246 step 4, Close |
| A-2 | BLOCKER | `/shorts` sent with the AI switch off (P-15) | **D-595:** switch off, `ai_plan` off or signed out → no request, the rules list, outcome `off`, no grant; the gate says so; Vitest and a spec case | Plan D-595, §1.3, §8.1, §10.1, §11.1, §13, §14; P255, P258, P266, P268 |
| A-3 | BLOCKER | `corpus/long/` not git-ignored; public repo | **D-596:** Setup adds `corpus/long/` to `.gitignore`; the gate checks `git check-ignore` and refuses staged paths there | Plan D-558, D-596, §2.8, §16.2; SAB 8; Setup steps 4-5 |
| A-4 | BLOCKER | 160 kB size proof fails its own worst case | **AQ-4:** `SHORTS_BODY_LIMIT` = 256 kB (DC-15 revised in Setup); the proof at the route's maximum (2,000 sentences, 11,250 words) and the 9-character case | Plan D-574, D-579, §2.8, §6, §10; Setup step 3; P251 step 4, P252 |
| A-5 | MAJOR | `dismissClip` and `importCancelled` also destroy shorts; the flag-off claim | D-581 extended to three paths, independent of the flag; tests with and without shorts | Plan D-581, §2.3, §2.8, §11.3; P257 |
| A-6 | MAJOR | A removal "exactly at the part edges" can end `NoQuietJoin`; `BuildInput` literals | New `timemap::build_with_removals`; edges snapped toward the removed part; `build`/`BuildInput` untouched; `timemap_removals.rs` | Plan D-587, §2.8, §6, §14.1; P264 |
| A-7 | MAJOR | §9's tight-gap rule contradicts itself; ±60 ms test too narrow; "20-60 ms" was on-device | §9 rewritten: one whole-source `SilenceProfile`, `heard.rs`' heard edges, one tight-gap rule; tests at −100/+100 and −90/+130 ms; measured Groq error recorded | Plan D-571, D-572, §6, §9; P248 |
| A-8 | MAJOR | Opening loses `lvl48`; rewrites and re-sends events; switch dependency; tautological equality | `adoptVoice({ out48, lvl48? })`; `processPrepared`'s `opened` option skips writes and events; the switch rule stated; the real equality in P268's spec | Plan D-585, §12, §14; P254, P262, P268 |
| A-9 | MAJOR | `start-export.ts` change undeclared; `confirm_last` stalls; Download-per-short vs D-40 | `deliver` option in `start-export.ts` (declared) + `export-delivery.ts`; one confirm per Free batch as `lastConfirmed`; **AQ-6:** pause for one click per short | Plan D-589, D-590, §2.8, §13; P265 |
| A-10 | MAJOR | F-13 misses about seven existing-test changes | F-13 rewritten as an exact table; limits in `shorts.rs` and `ShortId` unbranded so two literals never change; P252's acceptance fixed | Plan D-569, §2.8, §18.1 F-13; P247, P252, P255, P266 |
| A-11 | MAJOR | `E_SOURCE_PART_COPY`, `E_SHORTS_QUOTA` planned nowhere | **D-603:** both codes with copy; P241 decides `SourceErrorCode` vs the count | Plan D-603, §2.8, §11.1, §13; P241, P252, P255, P259 |
| A-12 | MAJOR | `directorOff()` lost on reload | A `sessionStorage` key read at `transcribed`; a reload test | Plan DC-24; P267 step 1 |
| A-13 | MAJOR | TE-33 measures whole files only; no fixture reproduces yt-dlp's structure | TE-33 measures whole file, region and part; `_webm_remux` fixtures (edit list 336, first `stts` 1008); P245 repeats the part on `remux_range`'s output; D-566 follows TE-33 | Plan §1.1, D-563, D-566, §7.2, §16.1, §16.2; P241, P242, P243, P245 |
| A-14 | MAJOR | Opus-in-MOV fixture cannot be made | MOV and the `wave` path dropped for Opus; no MOV fixture | Plan §1.1, D-561, §7.1, §14.3, §16.2; P241, P242, P244 |
| A-15 | MAJOR | Real-decoder checks cannot run in Vitest | P245's real checks moved into `opus-audio.spec.ts`; posters and open-equality proven in P268's spec; Vitest keeps logic with fakes | Plan §4, §14.2, §14.3; P245, P261, P262, P268 |
| A-16 | MAJOR | P253 runs before any request builder; masters in the browser; Free quota | **D-602:** the builder in Rust (P251), WASM in P254; P253 uses a native `zz_` driver, `readIndexedDb`, a Creator test account | Plan D-602, §5, §6, §8.1; P251, P253, P254, P255 |
| A-17 | MAJOR | "One short per loop" impossible with time-only S-6 | **AQ-5:** S-6b (Jaccard ≥ 0.6 on normalised words) in the validator and the rules list; the test asserts distinct passages | Plan D-576, D-578, D-597, §6, §8.3, §8.4; P249, P250 |
| A-18 | MAJOR | Groq's free tier will pause P253, P269, P270 | **AQ-3** (the Dev tier) **was revised the same day: Groq's console refuses Developer-tier upgrades for now.** So: 20-30-minute test videos (AQ-7); at least 10 for TE-19, P270 over two days, at most 3 an hour (AQ-8); pauses continued and recorded, TE-34 states busy time apart and per-minute stages; an alternative provider researched as a report (AQ-9); `director` needs no paid tier to go live (AQ-10) | Plan §1.2, §1A, §2.2, §3, §5, §15, §16.1, §17, F-7; SAB 8; Who does what; P253, P269, P270, Close |
| A-19 | MAJOR | Open item 35 already overdue | **AQ-2:** the founder keeps it as the condition for `director` only; recorded | Plan §1.2, §2.2, §15, F-15 |
| A-20 | MAJOR | Drills without pass lines or a stop | §19 rewritten: material, metric, pass line per drill; at most 3 iterations, then a proposal | Plan §19; the drills block |
| A-21 | MAJOR | Copying through the clip store; background runs fire clip events and toasts | `copyShortParts` without clip-store calls; **D-598:** a `background` run option (no toasts, no clip events) | Plan D-583, D-592, D-598, §2.8, §11.1; P259, P260 |
| A-22 | MINOR | D-569's premise false | Rewritten: `source.rs` is not counted; `v.visit` lines; count unchanged | Plan D-569; P247 |
| A-23 | MINOR | Neither poster path works | `drawPoster` follows `styleThumbnails` with its own `OffscreenCanvas` | Plan D-586; P261 |
| A-24 | MINOR | V-4's check is private | One declared `pub(crate)` in `validate.rs` | Plan D-560, §2.8, §8.3; P249 |
| A-25 | MINOR | Client-supplied hash replayable, racy, linkable | **D-599:** stored key `SHA-256(user_id ‖ client_hash ‖ duration_ms)`; conditional insert in the quota transaction | Plan D-580, D-599, §10; P252 |
| A-26 | MINOR | Disk margin ×1.2 too low | Computed from `planPartFiles`' spans | Plan D-593; P259 |
| A-27 | MINOR | Stuck in `awaiting_file` during copying | **D-601:** "Continue with the shorts already kept" | Plan D-601, §11.1, §13; P259, P263 |
| A-28 | MINOR | "30 s" unmeasured; option missing | Corrected to a few seconds; F-5 option C added | Plan D-584, F-5; P260 |
| A-29 | MINOR | Card title vs the video's hook title | A titles-drill metric; the hint to `/plan` noted for V6.5+ | Plan §19; the drills block |
| A-30 | MINOR | F-12 A's cost omitted | Cost line added (Groq per video, the daily audio budget) | Plan F-12 |
| A-31 | MINOR | Early merge closes the PR; squash risk | Merge commit, not squash; a new draft PR after | Plan F-3; P246 step 4; Who does what |
| A-32 | MINOR | Undeclared spec differences; L8 and L3 Pause | Each added to §21; L8 and L3 Pause deferred to the quality pass unless the founder names a release; `run-source-pipeline.test.ts` kept as BP's exit names it | Plan §1.2, §11.1, §21; P258 |
| A-33 | MINOR | Old transcribed sources could direct by themselves | **D-600:** directing only from a job started at the gate; "Make shorts from it" on an old source | Plan D-600, §11.1, §13; P258, P266 |
| A-34 | MINOR | Vercel rewrite timeout unverified | P253 checks the documented limit and times one call; stop and ask if below 75 s | Plan D-579, §17; P253 step 3 |
| A-35 | MINOR | "Keep this tab open" ended too early | Kept until preparing ends; the file note separate | Plan §1.3, §13; P263 |
| A-36 | MINOR | `cutsOn()` change redundant and risky | Dropped; the build rule suffices | Plan D-588, §2.8; P260 |
| A-37 | MINOR | CP 3 not in the founder's format | One yes/no per string, or A/B, with recommendations | Plan §18.2; P263, P264 |
| A-38 | MINOR | CP 5 would mix framing into selection | The founder rates moments (text, times, a source link), not renders | Plan §18.2; P270 |
| A-39 | MINOR | `ai_quota.rs` exists; the parser's home | Marked "extended"; the parser in the server (`shorts_parse.rs`, P252) | Plan §4, D-560, §10; P251, P252 |
| A-40 | MINOR | §1A vs P241's dependencies | Aligned: P241 needs F-7 (F-14 withdrawn); P270 needs F-8 | Plan §1A; P241 |
| A-41 | MINOR | Where the ffmpeg build is pinned | Corrected: `ci.yml` (BtbN), `e2e-media.yml` (gyan, libopus) | Plan §3 |
| A-42 | MINOR | F-14 unnecessary | Withdrawn; derived fixtures are the standing rule | Plan §2.2, §16.2, F-14; P241 |
| A-43 | MINOR | Tooscut paths shortened | Full paths in §5 and in each prompt | Plan §5; P243-P269 |
| A-44 | MINOR | `long-to-shorts.spec.ts` too heavy | 2 exports in the main case; API-down, switch-off and Opus cases stop at the list | Plan §14.3; P268 |

**Also taken from the audit's notes:** the tester's first `stts` delta (1008) in §1.1; `dOps` stored in a new field, never `config` (D-563, P242); `detect` stateless with a neutral `Prosody` (D-576); `ShortSpec` `Serialize`-only, which removes P241's stop (D-569); the V6.5 notes on deploy order, `&[ShotLine]` and redrawn posters (§22).
