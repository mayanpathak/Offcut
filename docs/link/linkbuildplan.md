# Offcut "Link" — linkbuildplan.md (the build plan)

How `docs/link/linkimplementation.md` (the plan) is built: the phases, what each rests on, the milestones, the two batches, and the stops agreed in advance. The prompts are in `docs/link/coding-promptslink.md`. Written 2026-12-19.

---

## 1. The whole release on one page

| Batch | Phases | Prompts | Ends with | Founder input |
|---|---|---|---|---|
| **B1** (a night) | 0 Setup and the captions measurement; 1 The connection; 2 The link box | Setup, P367 to P376 | M0, **M1** (a pasted link becomes shorts through today's path), push 1 | The pre-flight round, in the first ten minutes: where the box shows; the default quality; the caps on real calls; the push |
| **B2** (a night) | 3 The captions shortcut; 4 The 1.5 hours; 5 Proof and the review page | P377 to P384 | **M2**, **M3**, **M4**, push 2, the checkpoint page | Before it: nothing. After it: the checkpoint |
| **Close** (short) | | The checkpoint's answer (+ `P384a…`); the founder merges; the `main` run; the server setting; the flag; live checks; the tag | | The checkpoint; the merge; the Render values; the GitHub variable; "tag" |

20 prompts: Setup, 18 numbered, the Close.

**What the founder can do after each batch.** After B1: nothing live (the flag is off and the branch is not merged); the batch report says what TE-56 found. After B2: open the checkpoint page, watch the pairs, read the privacy paragraph, answer. After the Close: the link box is live.

---

## 2. Why this order (the dependency table)

Nothing is built before its base (requirement 4).

| Piece | Rests on | So it comes |
|---|---|---|
| TE-56 (captions against our transcription) | Only the helper's kit and a transcription key | First: it needs no code, the founder is still awake to cap its calls, and it sets the constants of phase 3 |
| The flag and the link build | Nothing | Before any page code: every later prompt builds behind it |
| The security header | Nothing | Before the client: a call to the helper is blocked without it |
| The contract's copy and the client | The header | Before the store: the store's failures are the client's |
| The copy and the store | The client's types | Before the use-case and the interface |
| The `link/` folder and the worker | The client (the file's address) | Before the use-case |
| `import-link` | Client, store, worker, `dropSource`'s parameter | Before the interface |
| The box and the cards | Everything above | Last of phase 2 |
| The stored file after a reload | `import-link`, the `link/` folder | After the box (it shows a card) |
| The browser spec | All of phase 2 | Ends B1 |
| The judge and the words | TE-56's numbers | Opens B2 |
| The windows and the pipeline's call | The judge; `link/captions.json` from phase 2 | After the judge |
| 1.5 hours on the page | The link path (only a link source uses it) | After the captions, so that a 90-minute video can skip 68 windows |
| 1.5 hours on the server | The constants | After the page's constants exist |
| The real runs | Captions, both halves of the 1.5 hours | When all three exist |
| Analytics and the privacy text | The flow's final states and verdicts | After the real runs settled them |
| The safety audit | Everything | Second to last |
| The review page | The audit's facts, the real runs' shorts | Last |

---

## 3. The phases

### Phase 0 - Setup and the captions measurement (B1)

**Prompts:** Setup, P367. **Goal:** the branch, the documents, the gate with its three lists, the kit; TE-56 measured.

**Milestone M0** (P367):

- [ ] `link-build` exists at Setup's commit; `gate: ok`. (The draft PR opens with push 1: one CI run a batch.)
- [ ] Each of the gate's three lists was proven once by a scratch change that makes it fail.
- [ ] TE-56: eight episodes measured; the table in `experiments.md`; the constants of plan §8 chosen, or the fallback taken and said.
- [ ] The estimate of the Director's request for the longest episode's first 90 minutes: sentences and bytes, against 2,000 and 262,144.

### Phase 1 - The connection (B1)

**Prompts:** P368, P369, P370. **Goal:** a build with the flag exists; the page is allowed to call the helper; the client speaks the contract.

No milestone of its own; its proof is M1.

### Phase 2 - The link box (B1)

**Prompts:** P371 to P376. **Goal:** paste, details, download, hand-over, shorts; the cards; a reload continues.

**Milestone M1** (P376):

- [ ] On `dist-link`, with the fake helper: a pasted link ends in the list of shorts, under the production headers (`link-source` case 1).
- [ ] The cards: absent, permission, outdated, a refused video, cancel (case 2).
- [ ] A reload after the Director answered continues without a drop (case 3).
- [ ] The drop zone still takes a dropped file on that build (case 1's last step).
- [ ] On `dist-link` with the flow never started: no request to `127.0.0.1` is made by loading the long page.
- [ ] `gate: ok`; `cargo deny check` clean; push 1 made and the draft PR opened.

### Phase 3 - The captions shortcut (B2)

**Prompts:** P377, P378. **Goal:** good captions become the transcript without a cloud call; anything else takes today's path.

**Milestone M2** (P378):

- [ ] With passing captions: no `/transcribe` request at all; the master's label is `youtube:auto`; the transcript line shows (case 4).
- [ ] With captions that lack punctuation: the cloud path runs as today; nothing was written to the window store beforehand (case 5).
- [ ] An exception thrown inside `prefillFromCaptions` (a test's fault) ends in today's path.
- [ ] Every word of the passing fixture is in the master exactly once (the seam test).

### Phase 4 - The 1.5 hours (B2)

**Prompts:** P379, P380, P381. **Goal:** a link source may be 90 minutes on the page and on the server; a real one goes through.

**Milestone M3** (P381):

- [ ] `route_probe_link` accepts 46 to 90 minutes and equals `route_probe_with` everywhere else; a dropped file of 46 minutes is still refused.
- [ ] The server without the setting: the old limits (its tests); with it: 90 minutes and 69 windows; `/healthz` says so.
- [ ] The page: the limit follows `/healthz`; a longer video asks the helper for a part and says so (case 6).
- [ ] TE-57: one real video of 80 to 100 minutes, through the real debug helper and the local API with the real provider, ends in exported shorts; its times are recorded. Or D-811's fallback is taken and said.
- [ ] TE-58: shorts from captions against shorts from our transcription, measured; each line of `experiments.md` filled.

### Phase 5 - Proof and the review page (B2)

**Prompts:** P382, P383, P384. **Goal:** the analytics and the privacy text; the proof that the flag off is V6.7's; the page the founder answers.

**Milestone M4** (P384):

- [ ] `link-privacy.spec.ts` green: hosts, bodies, the analytics event.
- [ ] Plan §13.3's five lines, each with its result.
- [ ] Plan §13.4's size, against its line.
- [ ] `link-source.spec.ts` whole, once, green.
- [ ] The checkpoint page built from the product's own builds; its key sealed; the copy-back done; `cargo deny check` clean; push 2 made; the PR's body updated.

### The Close

Plan §17. In order: the checkpoint's answers recorded and `P384a…` run; the founder marks the PR ready and merges; the `main` run is read; the site is live with the flag off (dark); the founder sets `LINK_SOURCE_ENABLED=true` (and the budget values they chose) on Render; `/healthz` is read; the founder adds `link_source` to `OFFCUT_FEATURES_ON` and `deploy-web` runs; the live checks in the founder's own Chrome; the tag at the founder's word; the closing entry.

---

## 4. Stops agreed in advance

Every "Stop and ask" in the prompts is marked **(U)** (decided unattended: reversible, inside the plan) or **(S)** (stops the chain). These are settled here so a night batch does not wait.

| Situation | What the batch does | Mark |
|---|---|---|
| TE-56: fewer than 3 of 8 episodes pass | `CAPTIONS_SHORTCUT = false`; phase 3 is still built and tested with the shortcut forced on in its tests; reported first | U |
| TE-56: the time shift differs in sign between episodes | `CAPTION_SHIFT_MS = 0`; reported | U |
| TE-56 cannot reach YouTube (bot check, rate limit) for an episode | The next episode of the captions-check set; under 5 episodes measured in all → the constants keep their first values, "measurement owed" reported | U |
| The transcription key for TE-56's reference is missing or refused | Groq's free tier through the local key for as many ten-minute parts as its limit allows (3 an hour), the rest "owed"; never a stop | U |
| `mergeWindows` doubles or loses identical words at a seam | Plan B of D-803 | U |
| Playwright cannot see the worker's `fetch` | The spec starts its own small server on port 38917 | U |
| The helper's list has no usable `setup` entry | The card reads the name from a constant that a test checks against the live list | U |
| The allowance cannot be read before a file exists | Read at the gate after the hand-over, as today (D-796) | U |
| TE-57 fails at 90 minutes | 75, then 60, then 45 minutes: the longest that passes becomes the constant | U |
| TE-58: a measure outside its line after one tuning | `CAPTIONS_SHORTCUT = false`; reported first | U |
| The kit's debug helper is missing, or older than 0.1.2, or will not start | P381's real runs are "owed" and M3's two real lines are reported open: **B2 continues to P384**, and the checkpoint page says what is owed | U |
| DeepSeek at the cap, or out of credit | No further real call; the fake API or the rules; "real call owed" | U |
| A file on the closed list must change | Stop: the question, with the smallest change that would do | **S** |
| A frozen golden, snapshot, spec or test must change beyond D-815's two named classes | Stop | **S** |
| A request without the server setting would be answered differently by one byte | Stop | **S** |
| A new dependency, runtime, host or paid service is needed | Stop | **S** |
| The privacy promise would have to change beyond DC-43's paragraph | Stop | **S** |
| A red milestone line that has no row above | Stop | **S** |
| A test that cannot be made green inside its prompt | Stop | **S** |

---

## 5. What each batch leaves for the next

**B1 leaves:** `$KIT/te56/` (the caption files, the reference words, the table, the chosen constants in `constants.json`); the copied contract fixtures; `dist-link` built at B1's last commit (rebuilt in B2 only when page code changed, which it will); `$KIT/handoff.md` with five lines a prompt; push 1's CI run to be read at B2's start.

**B2 leaves:** `$KIT/te57/`, `$KIT/te58/` (the real runs' shorts and measurements); `$KIT/cp-key.json`; the checkpoint page at `C:/Users/Mayan/link-review/cp/index.html`; push 2's CI run to be read at the Close.

**The Close leaves:** the tag; Entry "Link closed"; the build plan's row; the memory notes updated; this release's runner moved to `sh2clips/archive/`.
