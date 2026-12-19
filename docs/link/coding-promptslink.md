# Offcut "Link" — coding-promptslink.md (Setup, Prompts 367–384, Close)

Source documents: `docs/link/linkimplementation.md` (the plan: **§n**; decisions **D-780 to D-815**, D-816 to D-829 free; the founder's answers **L-1 to L-10**; declared changes **DC-41 to DC-45**; experiments **TE-56 to TE-58**) and `docs/link/linkbuildplan.md` (the build plan: phases 0 to 5, milestones **M0 to M4**, batches **B1, B2**). `TS`, `PS`, `BP` are the specs; **V6 CL** is `docs/v6/v6changelog.md` (from Entry 390); **HC** is the helper's contract, `sh2clips/offcut-helper-yt/docs/contract-v1.md` (read only). Written 2026-12-19 after reading the code at `v6.7-build` = `7a0727b`.

**How to use (D-781: two batch runs and a Close).** The founder types `Run B1`, later `Run B2`, then `Run Close`; `continue` after a pause or a crash. `sh2clips/CLAUDE.md` (the Link runner, outside the repo, never staged) runs each batch:

1. **Pre-flight, once per batch, in its first ten minutes:** read only the SAB and the batch's prompt blocks; list every point where the founder could be needed; ask them **all at once** with AskUserQuestion (recommendation first, each option's consequence in one line); write the answers to `$KIT/session-answers.md`; then run the prompts in order **without stopping**. Plan §16.1 lists the questions already known.
2. **Per prompt:** three lines (the prompt, the files, the one thing most likely to break); read exactly its "Read first", narrowly; implement the full scope; test per point 3; the gate; the entry; tick plan §5; one commit; three lines (done, tests, next); five lines appended to `$KIT/handoff.md`.
3. **Tests are lean, and run once (L-10; plan §12).** Per prompt: the new tests, and the existing tests of each existing file changed (by test file); the type check and the linter of the touched package. One browser spec for the release, grown by four prompts, each running **only its new cases**; the whole spec once, in P383. **Not run:** anything "to be sure"; a suite whose inputs did not change since it last passed; a rebuild of a `dist*` whose code is unchanged; the base's suites (CI runs them at each push; P383 runs four of them once, by name). A failure not obviously the prompt's is first run at the previous commit. A check that fails is fixed, never skipped; no test is weakened.
4. **Milestones.** A prompt marked **"Milestone M<n>"** ends by running that milestone's list from the build plan §3 and writing each line's result into its entry. A red line with a row in the build plan §4 takes that row; any other red line is a stop (S).
5. **Stops.** Every "Stop and ask" is marked **(U)** or **(S)**. **(U), decided unattended:** reversible, inside the plan: take the stated default, mark the entry "Decided unattended (reversible)", list it in the batch report. **(S), stops the chain:** commit what is proven at a clean point, stop, and put the question first in the batch report, objective, recommendation first. **Always (S), whatever a prompt says:** a file on the gate's closed list must change; a frozen golden, snapshot, spec or test must change beyond D-815's two named classes; a new dependency, runtime, host or paid service; a change to what the product promises beyond DC-43's paragraph; a request without `LINK_SOURCE_ENABLED` answered differently by one byte; a red milestone line with no row in the build plan §4; a test that cannot be made green inside the prompt; a disagreement the plan does not settle. **If the founder is at the keyboard,** ask with AskUserQuestion and go on with the answer.
6. **A batch starts** only if the one before has its last commit and its milestone ticked. A prompt too large stops at a clean point, commits what is proven, and the rest is `P<nn>b` in the same batch.
7. **Batch report:** any (S) question first; a table of prompts (commit, tests, result); each milestone's lines; the experiments' numbers; decisions taken (pre-answered and unattended); "real call owed" and the calls made against the caps; what is open; what was not run and why; the review page and its exact questions (B2); what the founder must do before the next step; the CI run of the batch's push.

**Think first (every prompt).** Before the first edit, write a short plan in the scratchpad: the files to touch, the frozen tests that must not change, the tests to run, and **the one thing most likely to break**. Then read the previous prompt's five lines in `$KIT/handoff.md`.

---

# Standard Agent Block (SAB) — read before every prompt

**Every terminal (Git Bash, never PowerShell or WSL)**

```bash
cd /c/Users/Mayan/Desktop/sh2clips/offcut && set -a; . ./.env; set +a
export PATH="/c/Users/Mayan/AppData/Local/Programs/Python/Python313:/c/Users/Mayan/AppData/Local/Microsoft/WinGet/Links:$PATH"
export BENCH_DEVICE=d1 CARGO_INCREMENTAL=0
BASE=7a0727b
KIT=/c/Users/Mayan/link-review/kit            # durable: handoff.md, session-answers.md, te56/, te57/, te58/, harness/, logs/
HK=/c/Users/Mayan/offcut-helper-kit           # the helper's kit: run, never edit
HELPER=/c/Users/Mayan/Desktop/sh2clips/offcut-helper-yt   # the helper's repo: read only
LAB=/c/Users/Mayan/Desktop/sh2clips/offcut-lab
git branch --show-current     # link-build, always
```

Server tests need Postgres on port 9000. `$SCRATCH` is the session's scratchpad (throwaway); **anything a later batch needs goes in `$KIT`**. `ffmpeg` and Windows Python take `cygpath -m` paths; Windows Python output carries `\r` (strip with `tr -d '\015'`); ffmpeg in a `while read` loop needs `-nostdin`; never use `drawtext`; never edit a script while it runs; before a Rust build check C: has at least 10 GB free.

**Before modifying anything**

1. Read the plan sections and decisions this prompt cites, every file it touches, and the previous prompt's entry in V6 CL. **Read narrowly:** plan § and D-numbers by `grep -n` then the range; TS by its § heading then the range; code by `grep -n` for the symbol then a ranged read. Never read `technicalspec.md`, `product.md`, `buildplan.md`, the plan, the changelog or a source file over 400 lines whole.
2. Search before creating (`git grep -n "<name>"`). Plan §4 lists every new file and §6 every new name.
3. Verify that the previous prompts' outputs behave as this prompt assumes; if not, make the smallest compatible correction and report it.
4. **Precedence.** The founder's requirements (plan §1.4) and L-1 to L-10, then D-780 to D-829, bind, also where they refine TS, PS or BP. Otherwise TS wins over the plan and PS over both. HC is frozen: the page fits it, never the reverse.

**During implementation**

1. Only this prompt's scope. A new file under `crates/`, `server/`, `web/`, `scripts/`, `fixtures/` or `.github/` needs its TS §5 row in the same commit.
2. **New behaviour comes through new files and new entries (plan §13.1).** An existing file changes only if it is on the gate's additive list (plan §4, second table), and then by added lines; a removed line needs its `ALLOW` pattern citing its D-number, in the same commit. Every other existing file is closed.
3. **Frozen:** every golden, snapshot, fixture, spec and test at `7a0727b`. Two classes may change, by added members or lines only, quoted before and after in the entry: the flag literals of `features.test.ts` (P368), and `server/tests/analytics_allowlist.rs` (P382).
4. **`link_source` defaults off, needs `long_video` and `director`, and has its own build** (D-782): `pnpm build:e2e:link` into `web/dist-link/`, port 4179, the `media-link` project. **With the flag off nothing of this release is fetched, computed, written or offered** (D-783): link code is reached only through dynamic imports behind `FEATURES.link_source`.
5. **A job never fails in a new way (plan §13.6).** Every failure of the helper, of YouTube or of the captions ends in a sentence from `copy/link.ts`; the drop zone is never hidden; an exception in the captions path means today's transcription.
6. No source file over 700 lines above its test module. Rust non-test code: no `unwrap`, `expect`, `panic!`, slice indexing, wildcard match arm. TypeScript: no `any`, `!`, `@ts-ignore`, empty `catch`, inline style. No disabled lint, no weakened or deleted test, no stub, no TODO standing in for scope. Run `cargo fmt` before every commit that touches Rust.
7. User-facing text only in `copy/` (this release's in `copy/link.ts`). Every tuned value is a named constant in the file the plan names (§8, §9). A temporary file is `zz-…`/`zz_…` and is deleted (or kept in `$KIT`) before the gate.
8. **Secrets.** Never print, log, commit or paste a value from `.env`, `.env.local`, `.env.deploy`, a token or a key; never `cat` those files; never source `.env.deploy`; never query the production database. A key is read by name into a variable and only used.
9. **Privacy (PS §17; plan §13.5).** No frame, image, pixel, sound or file name in any request. **The pasted link, the video's ID, its title, its channel and its thumbnail never reach Offcut's server, the analytics, a log or any store.** A real video's link, ID or title is never written into the repo, a test, a fixture, the changelog or the plan: experiments name videos as "episode 1" to "episode 8", and their links stay in `$KIT`.
10. **Real calls only where a prompt says** (P367, P381, P384), within the caps of B1's pre-flight, each listed in the entry with the running totals. **The build never stops for a provider:** at a cap or without credit, the fake, the rules or "owed".
11. **The helper is another project.** Never edit `$HELPER` or `$HK`. Its debug build may be run; if it is older than 0.1.2 it may be rebuilt from `$HELPER`'s HEAD into `$HK/target` (`cargo build -p helper-app`, no file of that repo changed).
12. Never stage `testclips/**`, `corpus/**`, `fixtures/.gen*/**`, `web/test-results/**`, `web/dist*/**`, `.env*`, anything from `$KIT`, `$HK` or a downloaded video. Long runs detached, logs in `$KIT/logs/`, read from a tail; no foreground command over 10 minutes. Trim test output to result lines. Append to the changelog with the Edit tool. Never put backticks in an unquoted heredoc; write scripts with the Write tool.
13. **Builds:** the link build only through `$KIT/harness/build-keyed-link.sh` (P368 makes it from `build-keyed-v67.sh`); a keyed build needs `VITE_ENTITLEMENT_TEST_PUBLIC_KEY` = the first token of `ci.yml`'s `E2E_TEST_PUBLIC_KEY` line, unset afterwards (the gate checks). `pnpm build` (the production build) only where P369, P374 and P383 say, for `check-hosts`.
14. **Branch.** Commit on `link-build` only; push only where the prompt says, after `cargo deny check`; never push to `main`, force-push, merge, delete a branch or tag, or change Render, Vercel, GitHub variables, provider or R2 settings. Ask before installing anything.

**When existing code disagrees with the plan.** If it blocks the prompt, fix the minimum and record it as an "As read (P<nn>)" note under the decision in the plan. Otherwise report it under "Found, not fixed".

**The gate.** The new case alone first; then the tests of point 3 of "How to use"; then `bash scripts/link-gate.sh > $SCRATCH/gate.txt; echo $?` (the exit code read on its own line, never through a pipe, never chained with `git commit`) prints `gate: ok`. Add an entry of **about 25 lines** to V6 CL in the same commit: what changed, differences from the plan, DECLARED CHANGE / DC lines, every `ALLOW` pattern added and its D-number, every real call with the totals against the caps, the tests run with their counts, the milestone's lines where the prompt ends one, "Batch: B<n>; pre-answers used; decided unattended", what is open, "Found, not fixed". Tick the prompt in plan §5's Ticks line. Commit `Link P<nn>: <title>` with the trailer `Co-Authored-By: <the model that ran> <noreply@anthropic.com>`.

---

# Who does what

| When | Founder | Agent |
|---|---|---|
| Done 2026-12-16 to 19 | L-1 to L-10 | Recorded in plan §2.1 |
| `Run B1` | Answers the pre-flight round in the first ten minutes (where the box shows; the default quality; the caps; the push) | Setup, P367 to P376, M0, M1, push 1, the draft PR |
| `Run B2` | Nothing before it | P377 to P384, M2, M3, M4, push 2, the checkpoint page |
| After B2 | **The checkpoint** (`C:/Users/Mayan/link-review/cp/index.html`); marks the PR ready and merges | — |
| `Run Close` | After `main` is green: sets `LINK_SOURCE_ENABLED` on Render; adds `link_source` to `OFFCUT_FEATURES_ON`; does the live checks in their own Chrome; says "tag" | The checkpoint's changes, the `main` run, the live reads, the tag at the founder's word, the closing entry |

---

# Batch B1 — A pasted link becomes shorts (phases 0, 1 and 2)

## Setup prompt — The documents, the gate, the kit

**Effort: Medium.** **Depends on:** L-1 to L-10. The first prompt of B1.

**Objective.** `link-build` holds the Link documents; the gate is one script with D-815's frozen, additive and closed lists; the kit exists; the specs point at this release.

**Read first.** Plan §1A, §2.2, §2.7, §4, §13.2; V6 CL Entry 389; `scripts/v67-gate.sh` (by its numbered check headings, then each check's range).

**Do.**

1. Check plan §1A: `git branch --show-current` is `v6.7-build` at `7a0727b` with only `docs/link/` untracked; `origin/main` is `e5e2a58`; tag `v6.7` exists. `git switch -c link-build`.
2. `mkdir -p $KIT/logs $KIT/te56 $KIT/te57 $KIT/te58 $KIT/tools`; create `$KIT/handoff.md` and `$KIT/session-answers.md` (the pre-flight's answers go in first); copy V6.7's harness (`C:/Users/Mayan/v6.7-review/kit/harness/`) to `$KIT/harness/`, the scripts of its `stack/` (`*.sh`, `*.py`, `*.mjs`; no log, no pid file) to `$KIT/stack/`, and its `tools/gitleaks/` to `$KIT/tools/gitleaks/`.
3. `docs/link/experiments.md` exists (written with the plan): check that each of TE-56 to TE-58 has its question, method, pass line and "Result. Pending."
4. **Spec notes (no content moved yet):** BP §0, under its table: "**The Link release (2026-12, `docs/link/`)** comes between V6.7 and V6.8: a YouTube link pasted on the long page becomes shorts, through the Offcut Helper. V6.8 to V6.11 keep their numbers and their order." TS §24.1 and §43.2, and PS §9.4 and §17, each get under their heading: "Where `docs/link/linkimplementation.md` refines this section, the plan binds until P384 copies it back."
5. `.gitignore` gains `web/dist-link/` (DC-42); `git check-ignore -q web/dist-link/x` succeeds.
6. `scripts/link-gate.sh` from `v67-gate.sh` (D-815, plan §13.2): `BASE=7a0727b`; branch `link-build`; `ALLOW` emptied; **frozen:** every file at the base that is a golden, a snapshot, a fixture, a spec (`web/tests-e2e/**`) or a test (`**/tests/**`, `*.test.ts`, `*.test.tsx`), except the two named classes of SAB point 3, which are additive; **additive:** plan §4's second table, file by file (lines added only, through `additive_only`); **closed:** any other file that exists at the base under `crates/`, `server/`, `web/src/`, `web/tests-e2e/`, `scripts/` or `.github/` may not differ, and the crates `offcut-dsp`, `offcut-scene`, `offcut-plan`, `offcut-detect`, `offcut-text` and `offcut-entitlement` may gain no file either; new files elsewhere are allowed. Kept from the V6.7 gate: no `zz` file; no key by pattern and by the `.env` values read by name; the keyed build's variable unset; nothing private staged (`web/dist-link` added to that list); the 700-line limit; the runner outside the repo; its own exemptions gain `scripts/link-gate.sh`. The V6.7 gate's goldens-changed check and its part-T allow-list are dropped: this release changes no golden.
7. The floor (no local run): copy the counts of V6.7's last full CI run (V6 CL Entry 387, run 50058254111) into this entry.
8. `cargo deny check`; record the result.
9. Check that `sh2clips/CLAUDE.md` is the Link runner and that `git status` does not show it.
10. V6 CL **Entry 390:** Link opened; the base; the founder's requirements; L-1 to L-10; what is in and out (plan §1.2, §1.3); DC-41 to DC-45 named; the gate's three lists; the floor; `cargo deny`.
11. Commit `Link setup: the Link documents, the gate`. **No push** (one push a batch, in P376).

**Stop and ask.** `cargo deny check` reports an advisory on the base: **(U)** if a patch-level bump of that one crate clears it and its tests stay green (its own commit `Link setup b: <crate> <version>`); otherwise **(S)**. The tree at step 1 is not as plan §1A says: **(S)**.

**Acceptance.**

- [ ] `git show --stat HEAD` lists `docs/`, `.gitignore` and `scripts/link-gate.sh` only.
- [ ] `gate: ok`; each of the three lists proven once by a scratch change that makes it fail (a changed spec; a removed line of an additive file; a one-character change in a closed file), each undone.
- [ ] `$KIT` exists with the harness; the runner is outside the repo.

---

## Prompt 367 — TE-56: YouTube's captions against our own transcription. **Milestone M0**

**Effort: High.** **Depends on:** Setup; B1's pre-flight (the caps on real calls). No product code.

**Objective.** The eight-episode table of TE-56 is measured; the constants of plan §8 are chosen from it; the Director's request for 90 minutes is estimated.

**Read first.** `docs/link/experiments.md` TE-56; plan §8, D-804, D-806; HC §2, §5, §6, §7 (the calls used); `$HELPER/docs/plan.md` D-4's row and the helper's start switches (`git -C $HELPER grep -n "no-tray\|--port" -- crates/helper-app/src | head`); `web/src/workers/asr/cloud-audio.ts` from line 155 (`dropSilentWords`, the silence guard's rule); `$HK/captions-check/candidates.tsv` (its columns only).

**Do.**

1. **Tell the founder first:** about 45 to 60 minutes; the machine downloads eight ten-minute parts (about 0.6 GB) and sends about 230 short sound pieces for transcription (about 2 cents).
2. Check `$HK/target/debug/offcut-helper.exe` starts with no tray on a port and that `hello` says 0.1.2 or newer (SAB 11 if not). Check C: has 10 GB free.
3. Write the experiment's scripts with the Write tool into `$KIT/te56/` (Python, standard library, plus ffmpeg): `fetch.sh` (TE-56 step 1, through the helper's API with `curl`, the two headers, one captions call and one part per episode, `received` after each), `reference.py` (step 2; the key read by name from `.env.local` into the request header, never echoed), `align.py` (steps 3 and 4), `estimate.py` (step 5), `table.py`.
4. Run them detached, logs in `$KIT/logs/te56-*.txt`, read from a tail. An episode YouTube refuses: the next candidate (build plan §4).
5. The cross-check of the reference on one episode with the local `.env` provider (ten minutes of its allowance).
6. Fill `experiments.md` TE-56's table and "Chosen" line; write `$KIT/te56/constants.json`; delete the downloaded parts (`part.mp4`), keep the caption files and the reference words in `$KIT`.
7. The entry: the table; the chosen constants and how each followed from the numbers; the 90-minute estimate against 2,000 sentences and 262,144 bytes; every real call with the totals against the caps. **No episode's link, ID or title in the entry** (SAB 9).

**Stop and ask.** Every row of the build plan §4 that names TE-56: **(U)**. The 90-minute estimate over a limit: **(U)**, recorded: TE-57 decides with the real request (D-811).

**Acceptance.**

- [ ] `experiments.md` TE-56 filled; `$KIT/te56/constants.json` exists; `git status` shows only `experiments.md`, the plan's tick and the changelog.
- [ ] M0's four lines are in the entry, each green or with the fallback it took.

---

## Prompt 368 — The flag `link_source`, the link build, `media-link`

**Effort: Medium.** **Depends on:** Setup.

**Objective.** `link_source` exists, defaults off and needs `long_video` and `director`; `dist-link` builds and is served on port 4179 to `media-link`.

**Read first.** Plan D-782, D-783; `web/src/config/features.ts` and its test (where `music` needs `finished_look`); root `package.json` (the `build:e2e*` lines); `web/playwright.config.ts` (the `media-sound` project and its server); `$KIT/harness/build-keyed-v67.sh`.

**Do.**

1. `features.ts`: the member `link_source` with its doc comment (the release, D-782), default off; a build with `link_source` and without `long_video`, or without `director`, throws ("link_source needs long_video and director (D-782)"), beside the `music` rule. New test cases for the rule, each way. The one frozen class: `features.test.ts`'s `DEFAULTS` expectation and every full flag object after it gain `link_source: false` and nothing else, each quoted before and after; the `ALLOW` pattern for the one-line `DEFAULTS` expectation, citing D-782.
2. Root `package.json`: `build:e2e:link` = `build:e2e:sound`'s line with `link_source` added to its flag list and `--outDir dist-link`; `e2e:media:link`. The existing lines unchanged.
3. `playwright.config.ts`: the `media-link` project (`testMatch: "link-*.spec.ts"`, as `media-sound` is set up) and its server on port 4179, started only where `dist-link/index.html` exists. `link-off.spec.ts` is not matched by it (P383 puts that one in the flags list by name: use `testIgnore` or a narrower match so the two never overlap).
4. `$KIT/harness/build-keyed-link.sh` from `build-keyed-v67.sh`, for `build:e2e:link`. Run it once; check the built flags object holds `link_source` true (list every flags object in the bundle and read the built one, not the first).

**Stop and ask.** None beyond the SAB.

**Acceptance.**

- [ ] `dist-link` builds; its built flags are the sound build's plus `link_source`; the other build lines unchanged.
- [ ] The features Vitest green; `gate: ok`.

---

## Prompt 369 — The security header (DC-41); the helper's addresses

**Effort: Medium.** **Depends on:** P368.

**Objective.** The page may call the helper's three addresses and nothing else new; both header checks know it.

**Read first.** Plan D-784, DC-41, §13.7; `web/vercel.json`; `scripts/check-hosts.mjs` (its section 1's allow entries and section 2, by `grep -n` then the ranges); `scripts/check-headers.mjs` (what it compares); `web/vite.config.ts` by `grep -n "vercel\|headers"` (how the preview gets the production headers); HC §1, §2.

**Do.**

1. `web/src/config/helper-hosts.ts`: `HELPER_ORIGINS` (the three, in HC §1's order), `HELPER_START_LINK`, `HELPER_MIN_VERSION`, each with its HC section in a comment. Its TS §5 row.
2. `web/vercel.json`: `connect-src` gains the three origins after the asset host; nothing else of the line changes. The `ALLOW` pattern for the one CSP line, citing DC-41.
3. `scripts/check-hosts.mjs`: section 2 passes when the CSP's hosts are exactly the asset host and the three helper origins, and says so in its last line; section 1 allows the three `http://127.0.0.1:<port>` literals only in the link chunk (the chunk's name pattern is set in P374 when the chunk exists: until then the rule names a pattern that matches no file, and P374 sets it). The three origins are constants in the script with a comment naming `helper-hosts.ts`; a new Vitest case reads the script's text and checks they equal `HELPER_ORIGINS`. `ALLOW` patterns for each changed line, citing DC-41.
4. `pnpm build` once (the production build `check-hosts` reads), then `node scripts/check-hosts.mjs`: ok. A scratch fourth host in the CSP makes it fail (undone).
5. `vite preview` of `dist-link` on port 4179 and `node scripts/check-headers.mjs http://localhost:4179`: the CSP served is the new line.
6. The entry carries **DECLARED CHANGE DC-41** with the line before and after, and the note that `web/dist` now holds a production build (no `media` project is run by this release; anyone who runs one rebuilds it with `build:e2e`).

**Stop and ask.** `check-headers` or `check-hosts` cannot be made to pass without changing a rule beyond the three origins: **(S)**.

**Acceptance.**

- [ ] The CSP differs from the base by the three origins only; both checks pass; the scratch failure was seen.
- [ ] `gate: ok`.

---

## Prompt 370 — The contract's copy and the helper client

**Effort: High.** **Depends on:** P369.

**Objective.** `helper-client.ts` speaks HC's subset (plan §6.1) and is proven against the helper's own examples.

**Read first.** Plan D-784, D-785, §6.1, §6.2, §11; HC whole except §6's stills, §10 and §12 (it is 370 lines: read §1 to §5, §6's captions, §7, §8, §9, §11 by their headings); `$HELPER/contract/v1/` (the schema's top-level names and the 18 examples' file names); `web/src/net/api-client.ts` by `grep -n "export"` then how it shapes a result and a failure (follow its shape, do not import its host guard); H1b's two findings in HC §2.

**Do.**

1. `fixtures/helper-contract-v1/`: a copy of `$HELPER/contract/v1/schema.json` and `examples/`, with `README.md` naming the helper's commit (`0c1616a`), the date, and "frozen: v1 only grows; a new copy is a new folder". TS §5 row.
2. `web/src/net/helper-types.ts`: the types of plan §6.1's calls, written by hand from HC (`Hello`, `Probe`, `CaptionTrack`, `JobAsk`, `JobState`, `JobFile`, `UpdateState`, `HelperCode` as the 30-member union, `HelperAction`), and a parser for each answer that returns the type or a `protocol` failure (unknown fields ignored, a missing required field refused). No `any`.
3. `web/src/net/helper-client.ts`: plan §6.2's `findHelper` and `Helper`. Every `fetch` through one function that sets D-784's five fields (`targetAddressSpace` through a local type that extends `RequestInit`); one retry after a first `TypeError`; a `permission` failure when both tries fail on every port while a `hello` had succeeded earlier in the session, `absent` when no port ever answered; a failure body parsed into `{ code, action, detail }` (the helper's `message` is dropped); the version compare (`HELPER_MIN_VERSION`, `features`); `events` reads ndjson by lines, ignores `keepalive`, reopens a broken stream (up to 5 times, 1 s apart) and resolves with the first state that is `ready`, `failed` or `cancelled`; every call takes an `AbortSignal`.
4. Vitest (`helper-client.test.ts`, `helper-types.test.ts`): every example of the fixtures parses with its parser; each call's method, path, headers and init fields against a fake `fetch`; discovery (one of three answers; a wrong `app`; none; too old; a feature missing); the retry; `permission` against `absent`; the ndjson reader (split chunks, keepalive, a break and a reopen, each terminal state); the 30 codes each map to their action exactly as HC §3's table.

**Stop and ask.** An example of the fixtures does not parse because HC's text and the schema disagree: **(U)**: HC's text is right (HC's first paragraph); the parser follows the text; reported, and noted for the helper's project in the batch report.

**Acceptance.**

- [ ] All 18 examples covered; the client's tests green; no call to the network in any test.
- [ ] `git grep -n "127.0.0.1" -- web/src` finds only `helper-hosts.ts` and tests; `gate: ok`.

---

## Prompt 371 — The copy, the store, the 30 codes

**Effort: Medium.** **Depends on:** P370.

**Objective.** Every sentence of the release exists in one file; the flow's states are one tested machine.

**Read first.** Plan D-791 to D-793, §10, §11; `web/src/copy/sound.ts` and its test (the file's shape); `web/src/state/source-store.ts` (how a store and its `send` are written; by `grep -n "send\|create("` then the ranges); how the Music switch is remembered (`git grep -n "localStorage" -- web/src | head`).

**Do.**

1. `web/src/copy/link.ts`: plan §10's sentences (the box, details, trim, download, storing, the five cards, the transcript line, the gone line) and one sentence for each of the 30 codes and the four page-only codes (plan §11), written for a person who has never heard of the helper; functions for the lines with numbers (length, MB, GB, percent, time left). Its test: every member of `HelperCode` and of the page-only codes has a sentence (an exhaustive record, so a new code fails the build); no sentence contains "yt-dlp", "localhost" or a port number.
2. `web/src/state/link-store.ts`: D-791's machine as a table of `(status, event) → status`, with what the store holds in each state (the probe's title, channel, length and heights; the thumbnail's `blob:` address, revoked when the state is left; the free bytes; the chosen height; the progress; whether the video is trimmed; the failure). `cancel` and `reset` from every state. The remembered height (D-793) read and written in the way the Music switch's is.
3. Vitest: every `(status, event)` pair is either a listed transition or ignored (no pair throws); the thumbnail address is revoked on every way out of `details`; the remembered height survives a new store.

**Stop and ask.** None beyond the SAB. The wording is the founder's to approve on the checkpoint page (plan §16.2 question 6): **(U)** now.

**Acceptance.**

- [ ] The two files and their tests; nothing imports them yet; `gate: ok`.

---

## Prompt 372 — The `link/` folder and the download worker

**Effort: High.** **Depends on:** P370.

**Objective.** A file served by the helper is written in place into the browser's private storage, with progress, cancel and resume; the folder's three files are read and written by one module.

**Read first.** Plan D-797, D-798; `web/src/persistence/opfs.ts` by its exports (which primitives exist; the file is closed, so it is used, not changed); `web/src/workers/pool.ts` by `grep -n "new Worker"` (how a worker is made so Vite bundles it); `web/src/workers/rpc-worker.ts`'s exports (whether a new worker can use it unchanged); `$HELPER/docs/trials/h1b-windows-browser.md` by `grep -n -i "opfs\|createWritable\|sync"` (what was measured).

**Do.**

1. `web/src/persistence/link-opfs.ts`: the paths `link/video.mp4`, `link/captions.json`, `link/meta.json`; `readMeta`, `writeMeta` (D-798's shape, `format: 1`; an unknown format reads as absent), `writeCaptions`, `readCaptions`, `videoFile()` (the stored file as a `File`, or `undefined` when it is absent or its size is not the meta's), `empty()`. It uses `opfs.ts`'s exports where they fit and the storage API directly where they do not.
2. `web/src/workers/link-protocol.ts` and `web/src/workers/link.worker.ts`: one job, `store({ url, bytes })`: the fetch with D-784's fields; the body written to `link/video.mp4` through a sync access handle in pieces of 4 MiB, the file truncated to 0 first; progress messages at most 5 a second; a broken body resumed with `Range: bytes=<written>-` up to 3 times; the result `{ ok: { bytes } }`, `{ failed: "storage" | "network" | "short" }` or `{ cancelled: true }`; a cancel message aborts the fetch, closes the handle and removes the file. The loop is a pure function over a reader and a sink, so it is tested without a browser.
3. Vitest: the loop with fakes (the exact count; a short body; a break and a resume from the right offset; three breaks; a cancel between two pieces; a sink that fails); `link-opfs` with a fake of the storage API (a round trip of each file; a size that does not match; an unknown format; `empty`).

**Stop and ask.** `rpc-worker.ts` cannot serve a new worker without a change: **(U)**: the worker uses its own two-message protocol in `link-protocol.ts`.

**Acceptance.**

- [ ] The three files and their tests green; `opfs.ts`, `pool.ts`, `protocol.ts` unchanged; `gate: ok`.

---

## Prompt 373 — `import-link`: probe, checks, job, hand-over

**Effort: High.** **Depends on:** P371, P372.

**Objective.** One use-case takes pasted text to a started long job, through today's `dropSource` and `startSource`, with every failure a code.

**Read first.** Plan D-792 to D-800, D-802, §7; `web/src/usecases/import-source.ts` (`dropSource`, `gateReason`, `neededBytes`, `startSource`, by their ranges); `web/src/usecases/request-shorts.ts` by `grep -n "gateAllowance"` then its range (D-796); `web/src/usecases/transcribe-source.ts`'s `TranscribeSourceDeps` (the shape of a use-case's injected dependencies); `web/src/platform/wake-lock.ts`'s exports; how `currentShorts()` is read at the gate (`git grep -n "currentShorts" -- web/src/usecases`).

**Do.**

1. `web/src/usecases/import-link.ts`, with an injected `deps` object (the helper client, the worker, `link-opfs`, the store, `dropSource`, `startSource`, the auth state, `settledAvailability`, `currentShorts`, the clock) and browser defaults:
   - `pasteLink(text)`: 1 to 2,000 characters or nothing happens; `findHelper` → the store's `absent`, `denied` or `outdated` states, or `probe` → `details`; the thumbnail fetched and held as a `blob:` address; **the captions asked in the background** (D-802) and held in memory; a code from the probe is the store's failure.
   - The limit: `SOURCE_LIMITS.MAX_SOURCE_DURATION` for now (P380 makes it follow the server). **The trim (D-794)** is built here against that limit: a longer video asks for `part` from 0 to the limit less `LINK_PART_MARGIN_MS`, and the store says it is trimmed.
   - `startLink(height)`: D-795's checks in its order (signed in; the API reachable; room, from `hello` asked again now; the "replaces" line already shown in `details`), each failing check a line in `details`; D-796 as P373 reads it; then `link-opfs.empty()`, `startJob`, the events into the store's progress under `holdAwake`, the worker's `store`, the byte count against the job's file, `received`, `writeMeta` (the hash is `clipsRepo.hashPrefix` of the stored file, the same call `dropSource` makes) and `writeCaptions`, then `dropSource(file)` and D-799's three outcomes.
   - `cancelLink()`: aborts whatever runs, `cancel`s the job, empties `link/`, resets the store.
2. Every await is abortable; a failure after the job exists `DELETE`s the job; the title, the channel and the pasted text are never passed to anything but the store and the helper client.
3. Vitest with fakes: the whole flow to `handed`; each check failing; each of the page-only failures; a helper code at the probe, at the job, in the events; the trim's numbers (a video of the limit + 1 s; of 2 hours); a cancel in each state; the short-video outcome (`handed_over`); a gate that is not `ready` (the flow ends in `handed` and does not call `startSource`); **no argument of any call to `dropSource`, the store's persisted part, or the analytics holds the title, the channel or the pasted text** (asserted on the fakes).

**Stop and ask.** The allowance cannot be read without a file: **(U)** (D-796's second branch). `dropSource` or `startSource` would have to change for the flow to work: **(S)** (they are not on this prompt's list; P379 adds only the optional parameter).

**Acceptance.**

- [ ] `import-link.ts` and its tests green; `import-source.ts` unchanged in this prompt; `gate: ok`.

---

## Prompt 374 — The link box and its cards on the long page

**Effort: High.** **Depends on:** P373.

**Objective.** With the flag on, on Windows, the long page shows the box under the drop zone and every state of the flow; with the flag off the page is today's.

**Read first.** Plan D-786 to D-790, §10; `web/src/ui/pages/LongPage.tsx` lines 220 to 269 (the default content and the layout); `web/src/ui/components/DropZone.tsx` (its markup and style classes, to sit under it without changing it); one existing component test of the long page's components (`git ls-files web/src/ui | grep test | head`); how the page announces progress to a screen reader (`announcement`); `$HELPER/docs/updates.md` by `grep -n -i "setup" ` (the `setup` entry's shape, D-787); `web/src/net/asset-fetch.ts`'s exports.

**Do.**

1. `web/src/net/helper-setup.ts`: reads `helper/v1/manifest.json` from the asset host through `asset-fetch.ts`'s host, and returns the setup file's address, size and version, or a failure. Its test, with the list's shape as read.
2. `web/src/ui/components/LinkBox.tsx` and `LinkCards.tsx`, with their style file in the project's way: the box (a labelled input, "Find video", Enter submits), `details` (thumbnail, title, channel, length, the two sizes as a choice, the free space, the trim line, the replaces line, the check lines, Start, Cancel), `downloading` and `storing` (a progress bar with its text, Cancel), the five cards (plan §10), the failure line with its action (plan §11: another link, Try again, the update card, the free-disk line, drop the file). Labels, focus order, `aria-live` for progress, the buttons reachable by keyboard. The "Open Offcut Helper" button opens `HELPER_START_LINK` inside the click and starts D-786's 60 s of discovery.
3. `LongPage.tsx`: one added block: under the drop zone's slot, when `FEATURES.link_source` and the system is Windows (D-790, B1's pre-flight answer), a lazily imported `LinkBox` inside a `Suspense` with no fallback content. No other line of the page changes.
4. `scripts/check-hosts.mjs`: the chunk pattern left open in P369 is set to the link chunk's real name pattern; `pnpm build` and the check once.
5. Component tests: each state renders its text from `copy/link.ts`; Start is disabled while a check fails; Cancel calls `cancelLink`; the box is absent when the system is not Windows; no title or channel is put in an attribute that could be logged (`data-testid` values are fixed strings).

**Stop and ask.** The setup entry's shape cannot be read from the helper's documents or the live list: **(U)** (build plan §4's row). The box cannot sit under the drop zone without changing `DropZone.tsx`: **(S)**.

**Acceptance.**

- [ ] The component tests green; `LongPage.tsx` differs from the base by added lines only; `DropZone.tsx` unchanged.
- [ ] `check-hosts` passes on the production build with the link chunk present; `gate: ok`.

---

## Prompt 375 — After a reload: the stored file continues the job

**Effort: Medium.** **Depends on:** P374.

**Objective.** A link source that waits for its file gets it from the browser's storage by itself; a stale `link/` folder is emptied.

**Read first.** Plan D-798, D-801; `web/src/usecases/continue-source.ts` (`restoreSource`, `dropSameFile`, by their ranges); `web/src/ui/components/SourceProgress.tsx` lines 60 to 100 (what it shows while `awaiting_file`); `web/src/usecases/run-source-pipeline.ts`'s `cancelSource`.

**Do.**

1. `web/src/usecases/resume-link.ts`: `cleanStale()` (at mount: `link/meta.json`'s hash is not the newest source's → `empty()`; no source at all → `empty()`); `supplyStoredFile()` (the source's status is `awaiting_file` and the meta's hash is that source's `sourceHashPrefix` → `videoFile()` → the existing `dropSameFile(file)`; returns `continued`, `gone` or `not_a_link`). It never runs twice at once.
2. `web/src/ui/components/LinkResume.tsx`: renders nothing, except on `gone`: the card "This video is no longer kept on this computer. Paste the link again." with one button that calls the existing `cancelSource()`. It calls `cleanStale()` once at mount and `supplyStoredFile()` whenever the source's status becomes `awaiting_file`.
3. `LongPage.tsx`: one added line: a lazily imported `LinkResume`, when `FEATURES.link_source`, beside the page's content (it must be mounted whatever the page shows).
4. Vitest: each of the three results; the stored file's size not matching (`gone`); a source that did not come from a link (`not_a_link`, today's ask shows); `cleanStale` with no source, with the same source, with another.

**Stop and ask.** `dropSameFile` refuses the stored file as "different" (its hash or size does not match what `startSource` recorded): **(U)**: find which of the two differs and record the same value in the meta that `startSource` records; never change `dropSameFile`.

**Acceptance.**

- [ ] The tests green; `continue-source.ts` and `SourceProgress.tsx` unchanged; `gate: ok`.

---

## Prompt 376 — `link-source.spec.ts`; push 1. **Milestone M1**

**Effort: High.** **Depends on:** P375.

**Objective.** On the link build, under the production headers, a pasted link becomes shorts; the cards show; a reload continues. The batch is pushed.

**Read first.** The build plan's M1; plan §12 (the cases); `web/tests-e2e/long-to-shorts.spec.ts` lines 1 to 70 (how a long fixture, the fake API and the patient waits are used); `web/tests-e2e/helpers/fake-api.ts` by its exports (how it answers `/transcribe` for `long_12min.mp4`, and how it hooks the page); `web/tests-e2e/long-shorts-resume.spec.ts` by `grep -n "reload"` (how a reload case is written).

**Do.**

1. `web/tests-e2e/helpers/fake-helper.ts`: a stand-in that answers HC's subset on `http://127.0.0.1:38917` from the copied examples, with the fixture `long_12min.mp4` as the file (its real byte count in the job's file; `Range` honoured), the probe's length and sizes taken from the fixture, and switches for the cases: no helper at all; a first call that fails as the permission prompt does; a `hello` below the minimum version; a probe that answers `private`; a slow download for the cancel. First find out whether a Playwright route sees the worker's `fetch`: if it does, the stand-in is a route handler; if not, it is a small Node server the spec starts on port 38917 and stops (build plan §4).
2. `web/tests-e2e/link-source.spec.ts`, cases 1 to 3 of plan §12: (1) paste → details (the fixture's length and the two sizes) → Start → the download's bar → the page's own stages → the list of shorts; the response headers of `/` hold the three origins; then a file dropped on the same build is still taken; (2) the cards and the failure line, one step each, and a cancel during the slow download leaves `link/` empty and the store `idle`; (3) after the Director answered, a reload: the job continues to the list with no drop and no ask. Also: loading the long page and doing nothing makes no request to `127.0.0.1`.
3. Rebuild `dist-link` with `$KIT/harness/build-keyed-link.sh` (page code changed since P368) and run `media-link` once, detached, the log in `$KIT/logs/`.
4. **Milestone M1:** the build plan's six lines, each with its result, in the entry.
5. `cargo deny check`; `gate: ok`; then `git push -u origin link-build` and `gh pr create --draft --base main --title "Link: paste a YouTube link, get shorts"` with the build plan's §1 table as the body, ending with the attribution line. Before the push, read the repository's visibility (`gh repo view --json visibility`): public → push; private → B1's pre-flight answer on the push decides.

**Stop and ask.** A case fails because today's long path behaves differently from what `link-source` assumes (not because of this release's code): run `long-to-shorts.spec.ts` at the base on the flags build before touching anything; a pre-existing failure is recorded, never hidden: **(U)** if the link case can be written around it without weakening it, else **(S)**. A red M1 line with no row in the build plan §4: **(S)**.

**Acceptance.**

- [ ] `media-link`: cases 1 to 3 green, once.
- [ ] M1's six lines in the entry; push 1 made; the draft PR's number in the entry and in `$KIT/handoff.md`.

---

# Batch B2 — Captions, 1.5 hours, proof (phases 3, 4 and 5)

**Before P377:** read push 1's CI run (`gh run list --branch link-build --limit 3`); its counts against the floor go into P377's entry. A red job that is a known flake (`model-download.spec.ts:129`, `cancel.spec.ts:190`, known issue 11) is re-run once and recorded; any other red job is fixed first, as `P376b`.

## Prompt 377 — The judge and the words

**Effort: High.** **Depends on:** P367 (`$KIT/te56/constants.json`), P372.

**Objective.** A caption track is judged and turned into Offcut's window words by pure, tested code; plan A or plan B of D-803 is chosen by a test against the real merge.

**Read first.** Plan D-803 to D-806, §8; HC §6 (the track's shape and its cleaning rules); `web/src/workers/asr.worker.ts` lines 113 to 150; `web/src/workers/asr/word-timestamps.ts` (`mergeWindows` from line 25 and its seam rule; `postProcess` from line 57); `web/src/usecases/transcribe-source.ts`'s `windowCount` and `windowOffsetMs`; `$KIT/te56/constants.json`.

**Do.**

1. `web/src/usecases/captions-config.ts`: plan §8's seven constants with TE-56's values, each with one line saying what measured it.
2. `web/src/usecases/captions-words.ts`: D-806 as a pure function from the track's words and the file's length to cleaned words.
3. `web/src/usecases/judge-captions.ts`: D-804's verdicts before the guard (`none`, `not_english`, `line_timed`, `sparse`, `short_cover`, `no_punctuation`), from the track, the probe's sound language and the used length; and `guardVerdict(given, kept)` for D-805.
4. In `captions-windows.ts` (the file P378 finishes), the pure half: `cutWindows(words, durationMs)` → for each `k`, the window's words in the shape `cloudWindowWords` takes, by plan §8's rule.
5. **The seam test:** fixture words (Offcut's own: the fake transcription's words for `long_12min.mp4`, never a real video's) cut by `cutWindows`, each window's words given confidence 1, merged by the real `mergeWindows` and `postProcess`: every word is in the result exactly once, in order, at its time. Green: plan A. Red in a way `cutWindows` can cure without losing a word (for example, a word on a seam put in one window only): cure it and record the rule. Otherwise plan B: record it as "As read (P377)" under D-803.
6. Vitest: each verdict from a mutated fixture track (no track; another language; line-timed; one word a minute; half covered; punctuation stripped); the words (the shift; an end cut to the fitted length; an end never past the next start; a word past the file's length dropped; an empty word dropped); `cutWindows` (a word in an overlap is in both windows; relative times; the last window; a video shorter than one window).

**Stop and ask.** Plan B: **(U)**. TE-56 left `CAPTIONS_SHORTCUT` false: **(U)**: the constant is false and every test of this prompt and the next sets it on through its injected config.

**Acceptance.**

- [ ] The four files' tests green; plan A or B written under D-803; nothing imports these files outside tests yet; `gate: ok`.

---

## Prompt 378 — The windows from captions; the pipeline's one call. **Milestone M2**

**Effort: High.** **Depends on:** P377, P376.

**Objective.** With passing captions the transcript is built from YouTube's words and no sound is sent; with anything else today's transcription runs, untouched.

**Read first.** Plan D-803, D-805, D-807, D-808a, D-808b, §13.6; `web/src/usecases/run-source-pipeline.ts` lines 336 to 386; `web/src/usecases/transcribe-source.ts` lines 138 to 160 and 225 to 242; `web/src/persistence/sources-repo.ts` by its exports (`windows`, `putWindow`, `update`); `web/src/persistence/opfs.ts`'s `readPcm16Window`; the transcript view's component (`git grep -n "SourceTranscript" -- web/src/ui`).

**Do.**

1. `captions-windows.ts`, the second half: `prefillFromCaptions(record, signal, deps)`. In order: `CAPTIONS_SHORTCUT` off → `none`; `link/meta.json`'s hash is not the record's, or no captions kept → `none`; the store already holds a window whose label is not `youtube:auto` → `none` (the cloud path has begun: never mix); the judge's verdicts before the guard; the words; `cutWindows`; **every window computed in memory first**, each through `pool.asr.cloudWindowWords` with `readPcm16Window(record.sourceId, k)` and the record's level, one at a time; `guardVerdict` over all windows; only on `used`: each window not yet stored is written with `sources.putWindow` (label `youtube:auto`), then `sources.update` with the windows' count. The verdict is written into `link/meta.json` (`captions`) and returned. **Any exception is caught and returns `none`.** Plan B, if P377 chose it: the single-window master as D-803 says, with the same order of checks.
2. `run-source-pipeline.ts`: inside the `transcribing` branch, before `await transcribe(current, signal)`, added lines only: with `FEATURES.link_source`, a dynamic import of `captions-windows` and `await prefillFromCaptions(current, signal)` inside a `try` whose `catch` records nothing and goes on (a comment says why it is not empty: the verdict `none` is the handling). Nothing else of the file changes.
3. The transcript view: one added line, shown when `FEATURES.link_source` and the transcript's `model_version` is `youtube:auto`: D-808a's sentence from `copy/link.ts`.
4. Vitest: the order of the checks, each ending in its verdict with nothing written; `used` writes every window once; a second run writes nothing more; a partly written set is completed; a store that holds a cloud window → `none`; a guard that drops too much → `guard_dropped`, nothing written; an exception in each dependency → `none`.
5. `fake-helper.ts`: captions for the fixture made from the fake transcription's own words for `long_12min.mp4` (HC §6's shape, with the helper's measures computed from them), and a switch that strips their punctuation. `link-source.spec.ts` cases 4 and 5: (4) **no request to `/transcribe` at all**, the transcript line shows, the list of shorts comes; (5) with the punctuation stripped the cloud path's requests are made as in case 1 and the line is absent. Rebuild `dist-link`; run cases 4 and 5 only.
6. **Milestone M2:** its four lines.

**Stop and ask.** The fixture's sound fails the guard on its own fake words (the fixture is synthetic): **(U)**: the spec's captions are shifted onto the fixture's voiced spans by the fake API's own word times (they already pass the cloud path's guard in case 1), and the entry says so. A red M2 line with no row: **(S)**.

**Acceptance.**

- [ ] The unit tests green; cases 4 and 5 green, once; `run-source-pipeline.ts` differs from the base by added lines only.
- [ ] M2's four lines in the entry; `gate: ok`.

---

## Prompt 379 — 1.5 hours on the page: the constants, `route_probe_link`

**Effort: High.** **Depends on:** P373.

**Objective.** A file from a link may be up to 90 minutes on the page's side; a dropped file's routing is today's, to the byte.

**Read first.** Plan D-809, D-810, §9; `crates/offcut-types/src/source.rs` lines 14 to 40; `crates/offcut-types/src/lib.rs` by `grep -n "MAX_SOURCE_DURATION\|MAX_SOURCE_WINDOWS"` (the export list and its inline test); `crates/offcut-mp4/src/route.rs` lines 118 to 254; `crates/offcut-mp4/tests/route_probe.rs` by `grep -n "fn \|Duration"` (its table of cases); `crates/offcut-wasm-core/src/source_api.rs` lines 370 to 420; `web/src/workers/media.worker.ts` lines 255 to 290 and `routeOpened`'s range; `web/src/workers/protocol.ts` lines 96 to 108; `web/src/usecases/import-source.ts` lines 110 to 125.

**Do.**

1. `source.rs`: `MAX_LINK_SOURCE_DURATION` and `MAX_LINK_SOURCE_WINDOWS` (D-809), with a const assertion that the window count is `window_count(MAX_LINK_SOURCE_DURATION) + 1`; `lib.rs`: both in the exported limits, with new assertions beside the existing ones. `pnpm gen:types`.
2. `crates/offcut-mp4/src/route_link.rs` (D-810) and the one `mod` line; `route_probe_with` untouched.
3. `crates/offcut-mp4/tests/route_link.rs`: 45 min + 1 ms, 60 min, 90 min accepted as `Route::Long` with the same `SourceInfo` `source_info` gives; 90 min + 1 ms refused for `Duration`; `long_video` off refused as before; **for every case of the existing `route_probe.rs` table whose length is not between 45 and 90 minutes, `route_probe_link` equals `route_probe_with` with `Entry::Long`**; a file between 45 and 90 minutes that also breaks an earlier rule (HDR, no sound, an unsupported decode) keeps that rule's refusal.
4. `source_api.rs`: the wasm entry `route_probe_link`, beside `route_probe_with`'s. `media.worker.ts` and `protocol.ts`: the handler `routeLinkFile`, beside `routeConvertFile`, by added lines (if `routeOpened` needs a way to pick the entry, a new sibling function, not a changed signature). A new test file `media.worker.link.test.ts` (the existing test file is frozen).
5. `import-source.ts`: `dropSource(file: File, origin?: "link")`; with `origin === "link"` and `FEATURES.link_source` the route is `pool.media.routeLinkFile`; otherwise every line runs as today. The `ALLOW` pattern for the signature line, citing D-810. `import-link.ts` passes `"link"`. A new test file `import-source.link.test.ts`: a 60-minute file with and without the origin; the existing test file runs unchanged.

**Stop and ask.** An existing test of `offcut-mp4`, `offcut-types` or the media worker would have to change: **(S)**. `routeOpened` cannot be reused without changing an existing line: **(U)** if one `ALLOW` line citing D-810 does it and the existing media worker tests stay green; otherwise **(S)**.

**Acceptance.**

- [ ] `cargo test -p offcut-mp4 --test route_link`, `--test route_probe` and `-p offcut-types --lib` green; the two new Vitest files and the existing `import-source` and media worker tests green.
- [ ] `cargo clippy -p offcut-mp4 -p offcut-types -p offcut-wasm-core --all-targets` clean; `gate: ok`.

---

## Prompt 380 — 1.5 hours on the server: the setting, the three checks, the health field

**Effort: High.** **Depends on:** P379.

**Objective.** With `LINK_SOURCE_ENABLED` unset the server is today's to the byte; set, it takes 90 minutes and says so; the page's limit follows it.

**Read first.** Plan D-809, D-812, D-813, DC-44, §6.3; `server/src/config.rs` lines 130 to 165 (how an optional setting is read apart from `Config`); `server/src/main.rs` (the boot's order; by `grep -n "transcribe_model\|transcribe_budget"`); `server/src/transcribe/route.rs` lines 67 to 90; `server/src/plan/shorts_route.rs` lines 78 to 90 and 320 to 330; `server/src/router.rs` lines 140 to 155; `crates/offcut-api-types/src/transcribe.rs` lines 25 to 55; `web/src/net/api-client.ts` by `grep -n "checkHealth"`.

**Do.**

1. `server/src/link_limits.rs` (plan §6.3): `LinkLimits`, `limits_for`, `enabled_from` (unset, empty or `false` → false; `true` → true; anything else stops the boot with the setting's name, as the other settings do), `install` (a `OnceLock`, set once), `current` (never installed → `limits_for(false)`). The `mod` line; `main.rs`: `install(enabled_from(env)?)` beside the other optional settings, and one log line with the value (a boolean, no secret).
2. The three comparisons read `link_limits::current()`: `total <= …max_windows` in `transcribe/route.rs`; `duration > …max_duration` in `shorts_route.rs`'s `sentences_ok` and in its allowance handler. An `ALLOW` pattern for each changed line, citing D-812. Their doc comments gain one sentence; no other line changes.
3. `HealthResponse` gains `link_source` (plan §6.3: absent when false); `router.rs` sets it from `current()`. `pnpm gen:types`.
4. `server/tests/link_limits.rs` (the setting off, nothing installed): the limits are the two old constants; `/healthz`'s body has no `link_source` key and is byte-equal to a body built without the field; a `/shorts` body of 46 minutes and a window header of `0/36` are refused exactly as the existing tests say. `server/tests/link_limits_on.rs` (its own binary; `install(true)` first): 90 minutes and `0/69` accepted, 90 minutes + 1 ms and `0/70` refused, `/healthz` says `link_source: true`. Unit tests of `enabled_from` (each value).
5. The page: `linkLimitMs()` in `import-link.ts` (D-809): `checkHealth()`; `link_source === true` → `MAX_LINK_SOURCE_DURATION`, anything else (false, absent, no answer) → `MAX_SOURCE_DURATION`; P373's fixed limit is replaced by it; the job's `max_duration_ms` is the same value. Its tests: each answer; the trim's numbers at both limits.
6. `link-source.spec.ts` case 6: the fake helper's probe says 2 hours; with the spec's own `/healthz` answer carrying `link_source: true` the job asks for `part` 0 to 5,385,000 ms and the trim line says 1 hour 30 minutes; without it, 0 to 2,685,000 ms and 45 minutes. Rebuild `dist-link`; run case 6 only.
7. The entry carries **DECLARED CHANGE DC-44** and the exact Render steps the founder will take at the Close (the setting's name and value; the two budget names with the recommended values of D-813).

**Stop and ask.** An existing server test would have to change, or the server's state must gain a field that existing constructions do not set: **(S)** (D-812 chose the process-wide value to avoid exactly this). An env example file in the repo lists the server's settings: **(U)**: it gains one commented line and joins the gate's additive list in this commit, D-812 cited.

**Acceptance.**

- [ ] `cargo test -p offcut-api --test link_limits --test link_limits_on` and the existing test files of `transcribe/route.rs` and `shorts_route.rs` green (find them by `git grep -ln` for the two modules); `cargo clippy -p offcut-api --all-targets` clean.
- [ ] Case 6 green, once; `gate: ok`.

---

## Prompt 381 — TE-57 and TE-58: real videos through the real helper. **Milestone M3**

**Effort: High.** **Depends on:** P378, P380; the caps of B1's pre-flight.

**Objective.** A real video of 80 to 100 minutes goes from a pasted link to exported shorts on this machine; shorts from captions are measured against shorts from our transcription.

**Read first.** `docs/link/experiments.md` TE-57 and TE-58; the build plan's M3 and §4; `$KIT/harness/` by its file names, then the script that drives the local page signed in (the V6.7 checkpoint's: `cp.sh` and what it calls); `$KIT/stack/` (`stack.sh`, `api-local.sh`: the local API on port 8080 and the proxy on 4180) and V6.7's handoff lines on them (`grep -n "8080\|4180" C:/Users/Mayan/v6.7-review/kit/handoff.md`); `$LAB/README.md` by `grep -n -i "caption\|cut\|onset"` (the tools TE-58 names); `verify/` by `git ls-files verify | head` (`verify_mp4.py`).

**Do.**

1. **Tell the founder first:** about 90 minutes to 2 hours; the machine downloads three real videos (about 2 GB at 720p), runs the whole pipeline on them and exports eight shorts.
2. The stack: the local API (port 8080) and its proxy (port 4180) through `$KIT/stack/`, with `LINK_SOURCE_ENABLED=true` and, for the cloud runs, the live site's provider in its shell only (experiments.md TE-57: exported, never written, never printed); `dist-link` on port 4179 (rebuilt only if page code changed since P380's build); the helper's debug build (SAB 11); the harness script in `$KIT/te57/` (not in the repo), from V6.7's. Both servers are stopped at the end, by their recorded process ids.
3. **TE-57**, as written: the 80-to-100-minute video with passing captions; the over-100-minute video to the hand-over; the 50-minute video whose captions fail, on the cloud path to the transcript. Each number of "Measured" recorded.
4. **TE-58**, as written: the two runs, the eight shorts, the lab's measures; one tuning if a line is missed; the three pairs kept for the checkpoint, the key in `$KIT/cp-key.json`.
5. The fallbacks, if a line fails (D-811; experiments.md): the constant's change, its window count, the tests that name it (P379's, P380's), in this prompt's commit.
6. `experiments.md` TE-57 and TE-58 filled. The downloaded videos removed; the exported shorts, the measurements and the recorded network kept in `$KIT`.
7. **Milestone M3:** its five lines. The entry: every real call with the totals against the caps; no video's link, ID or title.

**Stop and ask.** Every row of the build plan §4 that names TE-57, TE-58, the debug helper or a provider: **(U)**. A real run shows a fault in today's long path (not this release's code): recorded under "Found, not fixed", with the evidence; the run goes on if it can: **(U)**. A fault in this release's code: fixed here, with its test.

**Acceptance.**

- [ ] `experiments.md` TE-57 and TE-58 filled, each line with its number and pass or the fallback taken.
- [ ] M3's five lines in the entry; `git status` shows only the plan, `experiments.md`, the changelog and whatever a fallback or a fix changed.

---

## Prompt 382 — Analytics, the privacy text, `link-privacy.spec.ts`

**Effort: Medium.** **Depends on:** P381.

**Objective.** One event says how a link ended, by codes only; the privacy text says what happens to a link; a spec proves on the wire that the link never leaves the computer.

**Read first.** Plan §6.4, DC-43, DC-45, §13.5; `crates/offcut-api-types/src/analytics.rs` by `grep -n "LongSourceAccepted\|long_source_accepted"` then each range (the member, its name, its doc row, its example); `server/tests/analytics_allowlist.rs` lines 50 to 75; `web/src/copy/messages.ts` lines 480 to 495; where the privacy text is (`git grep -n -i "DeepInfra" -- web/src/copy`); `web/tests-e2e/vision-privacy.spec.ts` lines 1 to 60 (how a privacy spec records requests).

**Do.**

1. `analytics.rs`: the member for `link_import` with plan §6.4's props as enums (the 34 failure codes as one enum; D-804's verdicts plus `unknown`), its name, its doc row and its example, by added lines. `pnpm gen:types`. The allow-list test gains its accepted case and a refused case (a prop with free text).
2. `import-link.ts` and `captions-windows.ts`: the event is sent once per link: at `failed` or `cancelled` with `captions: "unknown"`; for a handed link, when `prefillFromCaptions` has its verdict (or, where the source never reaches it, at the hand-over with `unknown`). Tests: exactly one event per flow; its props.
3. `messages.ts`: the "What leaves" list gains the event's row ("How a pasted link ended: finished, cancelled or failed, with a code. Never the link or the video's name.").
4. The privacy text gains this paragraph (DC-43; the founder approves it on the checkpoint page): "**YouTube links.** When you paste a YouTube link, Offcut Helper, a program on your own computer, downloads the video over your own internet connection. The link, the video's title and the video itself are never sent to Offcut's servers. The video is kept in your browser's storage on this computer until you start another video. If the video has English captions on YouTube that are good enough, Offcut uses them and does not send the video's sound for transcription; otherwise the sound is transcribed as for any long video." The copy's existing tests run; a new case checks the paragraph is present.
5. `web/tests-e2e/link-privacy.spec.ts` (in `media-link`): during case 1's flow, with the fake helper's probe carrying a marker title, channel and ID: every request's host is the page's own, the asset host or one of the three helper origins; no URL or body sent to the page's own origin holds the marker title, the marker channel, the marker ID or the pasted text; the analytics body holds `link_import` with only the listed props; after the flow, no key of `localStorage`, no IndexedDB record of the source stores and no file of `link/` holds a marker. Rebuild `dist-link`; run this spec only.

**Stop and ask.** The privacy text would need to change beyond one added paragraph: **(S)**. A marker is found anywhere: fixed here, never excused.

**Acceptance.**

- [ ] `cargo test -p offcut-api-types --lib` and `-p offcut-api --test analytics_allowlist` green; the touched Vitest files green; `link-privacy.spec.ts` green, once.
- [ ] The entry carries **DECLARED CHANGE DC-43 and DC-45**; `gate: ok`.

---

## Prompt 383 — The safety audit: flag off is V6.7's

**Effort: High.** **Depends on:** P382.

**Objective.** Plan §13.3's five lines and §13.4's size are proven and written down; the release's own spec passes whole, once.

**Read first.** Plan §13 whole (it is about 70 lines); the build plan's M4; `web/playwright.config.ts`'s `FLAG_SUITES` list and the `media-flags` project; `$KIT/harness/build-flags-only.sh`.

**Do.**

1. **A reading pass over the diff** (`git diff --stat $BASE` then each existing file's diff in full): every changed existing file is on the additive list; every added line in an existing file is behind `FEATURES.link_source`, or is a new entry nothing old calls, or is one of the server's three reads; no new code path can run for a dropped file. Anything else is fixed here.
2. `web/tests-e2e/link-off.spec.ts` (plan §13.3 line 3) and its name added to `FLAG_SUITES` (an added line). The flags build once (`build-flags-only.sh`, keyed); `link-off.spec.ts` and the four long-path specs by name on `media-flags`, once, detached.
3. Plan §13.3 line 2: the entry chunk's static import closure, walked by a script in `$KIT/tools/` (not in the repo), searched for the three markers; every flags object in the bundle listed and the built one read.
4. Plan §13.4: `pnpm build`, `node scripts/check-hosts.mjs`, the shell's size from its output; the base's size from the log of `main`'s run 50304383203 (`gh run view --log`, the `check-hosts` line). The difference against the 400-byte line.
5. `link-source.spec.ts` **whole, once**, on a `dist-link` rebuilt from this commit, with `link-privacy.spec.ts` (the `media-link` project).
6. The entry: the five lines, the size, the diff's summary by file (lines added, lines removed with their `ALLOW`), what was not run and why (every base suite but the four; CI runs them).

**Stop and ask.** A line of §13.3 cannot be made true without touching a closed file: **(S)**. The shell grew by more than 400 bytes: **(U)** if moving an import behind the dynamic import cures it (fixed here); otherwise **(S)**. One of the four long-path specs fails: run it at the base on the same build setup first; a pre-existing failure is recorded: **(U)**; a failure this release caused is fixed here.

**Acceptance.**

- [ ] §13.3's five lines and §13.4's size in the entry, each with its result.
- [ ] `media-link` whole: green, once. `gate: ok`.

---

## Prompt 384 — The review page; copy-back; push 2. **Milestone M4**

**Effort: High.** **Depends on:** P383.

**Objective.** The founder has one page of facts and at most ten objective questions; the specs say what was built; the batch is pushed.

**Read first.** Plan §16.2, §18; the build plan's M4; V6.7's checkpoint page builder in `$KIT/harness/` (`cp.sh` and what it calls), by its file names then the page's template; BP §0's table rows for V6.7 and V6.8; PS §9.4's table by `grep -n "45 minutes"`; TS §24.1 and §43.2 by their headings.

**Do.**

1. `C:/Users/Mayan/link-review/cp/index.html` (outside the repo), from V6.7's builder: **the facts first** (TE-56's table without any video's name; TE-57's times; TE-58's measures; §13.3's five lines; the shell's size; what fell back, if anything), then plan §16.2's questions, each with the recommended answer first. The three blind pairs are TE-58's kept shorts, played side by side, A and B assigned by the sealed key. The box, the details, the download and each card as screenshots taken from `dist-link` by the spec's own steps. The privacy paragraph in full. Nothing on the page comes from a build that is not the product's.
2. Copy-back (plan §18): BP, PS and TS, each by added or replaced paragraphs under the notes Setup left; the notes removed.
3. `cargo deny check`; `gate: ok`; `git push origin link-build`; the PR's body updated with the batch report's table and "Checkpoint answer pending".
4. **Milestone M4:** its five lines.
5. `$KIT/handoff.md`: what the Close needs (the PR's number; the Render steps; the live checks' list from plan §17).

**Stop and ask.** None beyond the SAB. The checkpoint's questions are the founder's: the batch ends here.

**Acceptance.**

- [ ] The page opens from the file system, shows the facts and at most ten questions; the key is in `$KIT/cp-key.json` and nowhere on the page.
- [ ] M4's five lines in the entry; push 2 made.

---

# Close — The checkpoint's answer, the merge, the setting, the flag, the live checks, the tag

**Effort: Medium.** **Depends on:** B2; the founder's answers.

**Do.**

1. Record the checkpoint's answers in plan §16.2 and V6 CL. A change they name is `P384a…`, run first, with its tests and the gate; a changed privacy paragraph is DC-43's final wording.
2. Read push 2's CI run (and a `P384a…` push's, if there was one). Tell the founder the PR is ready to be marked ready and merged. **The founder merges.**
3. Read the `main` run (about 45 minutes): `changes`, `ci`, `e2e-media`, `deploy-api`, `deploy-web`. The site is now live with the flag off. Live reads: `/healthz` names the merge commit and has no `link_source`; `node scripts/check-headers.mjs https://offcut-one.vercel.app` passes (the CSP holds the three origins); the bundle's built flags object has `link_source` false (list every flags object, read the built one).
4. **The founder sets on Render:** `LINK_SOURCE_ENABLED=true`, and the budget values they chose (D-813). Read `/healthz`: `link_source: true`.
5. **The founder adds `link_source` to the GitHub variable `OFFCUT_FEATURES_ON`** and re-runs `deploy-web`. Read the bundle's built flags.
6. **The live checks, in the founder's own Chrome, signed in** (the agent gives each step and reads the result): the box shows; "Get Offcut Helper" downloads the setup named by the live list; install (More info, Run anyway); the page finds the helper; the permission prompt, Allow; a video under 45 minutes to shorts; a video between 45 and 90 minutes with captions (no transcription request; the transcript line); a video without usable captions (the cloud path); a video over 90 minutes (the trim line; the file under the limit); Cancel during a download; a reload during the Director's work; **sleep and wake in the middle of a download** (owed since the helper's phase 5); one export checked with `verify_mp4.py`.
7. Anything wrong live: the flag off (plan §13.7), the finding recorded, a fix as its own prompt.
8. At the founder's word: the annotated tag `link` on the merge commit, pushed.
9. The closing entry: what shipped; the Close step by step; what is known; roll-back; "Not run" with reasons. BP §0's row marked "As built". The memory notes updated; the runner moved to `sh2clips/archive/CLAUDE-link-batch-runner.md` at the founder's word.
