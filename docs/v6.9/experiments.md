# Offcut V6.9 — experiments.md

Four experiments, two trials and one speed line, each with its question, method, pass line and the fallback agreed in advance (`v6.9buildplan.md` §4). The prompt that runs one writes the result here. Real calls stay within the budgets of plan §16 (requirement 9: **$0.75 in all,** transcription included); each call is listed in the prompt's changelog entry with the running total.

`$KIT` is `C:/Users/Mayan/v6.9-review/kit/`. `$KIT/inventory.md` (Setup) says which videos, transcripts and recorded request bodies it holds. "Short 1" to "short 11" are the 11 recorded test shorts (`$KIT/te50/`). "Video A, B, C" are the founder's three (`C:/Users/Mayan/v6.9-review/videos/`). No real video's link, ID, title or words are written here: a topic is written as "topic 1 of video A".

TE-68 and TE-71 were the chat editing's and are retired with it (AB-31).

**The spend so far** (the local ledger at the prices P432 prints; transcription as hours × $0.012):

| Experiment | Budget | Spent | Owed |
|---|---|---|---|
| TE-69 (P432) | $0.24 | | |
| TE-70 (P443) | $0.35 | | |
| TE-72 (P448) | $0.07 | | |
| Transcription (P432, P443) | $0.09 | | |
| **Total** | **$0.75** | | |

---

## TE-67 — Does the fix show every frame once? (P420 measured; P421 on the built product)

**Question.** Today every third output frame of a 30 fps source is shown twice and the next one never (plan §9). Does asking the source for the output frame's exact time (D-908) show each frame once, on real files, in the preview and in the export, without moving anything else?

**The sources** (made with ffmpeg from the test clips, into `$KIT/te67/`; each frame carries its own number as a block pattern in the picture, never as drawn text): 24, 25, 29.97 (100 s), 30 and 60 fps; a phone's variable-rate clip; a clip with one cut in each of the 9 alignments; a short of three parts; three shorts with an end card, whose last parts end in different thirds of a millisecond.

**Method.** A scratch spec and a scratch call in the render worker (`zz-` files, deleted before the gate, copies in `$KIT/te67/scratch/`). For every output frame the source frame's number is read from the picture: in a play of the preview, at a paused still, and from the exported file. Two arms: today's code, and D-908 tried in the working tree (P420), then the built product (P421). The export's time: five runs an arm, taking turns, the middle one read.

**Pass line** (plan §9), in the preview and in the export:

1. 24, 25, 30 and 60 fps: no frame repeats or is skipped beyond what the two rates force (24 to 30: one in five twice; 25 to 30: one in six; 60 to 30: every second one).
2. 29.97 fps over 100 s: no more repeats than the two rates force, and no skip.
3. The variable-rate clip: no frame twice in a row where the source has a new one within the output frame.
4. The 9 alignments and the three-part short: the same after every cut and join.
5. The three end cards: every frame of the hold is one source frame; it is not earlier than the last moving frame, and may be the one after it.
6. The first frame after every cut and join is the frame of that place, with one frame of slack at a cut.
7. The first frame of the export is the source's first.
8. A paused still at a frame is the export's frame there.
9. The single white frames the verifier counts are all still there, each within one frame.
10. The export takes no longer (within 1%).

What must not move: the scene's time, the sound, the cut points, which file is read, and every B-roll frame.

**Fallback (U).** It does not pass: no fix is kept, and the founder is told at CP 0. The release goes on.

**Result.**

| Source | Today: repeats, skips | D-908 tried (P420) | The built product (P421) | Forced by the rates |
|---|---|---|---|---|
| 24 fps | | | | |
| 25 fps | | | | |
| 29.97 fps, 100 s | | | | 3, 0 |
| 30 fps | | | | 0, 0 |
| 60 fps | | | | |
| Variable rate | | | | |
| 9 alignments (stutter in how many) | | | | 0 |
| Three parts | | | | |
| End card 1, 2, 3 (frames in the hold) | | | | 1 each |

Pass line, 1 to 10: . The export's time: today  s, with the fix  s. The search for a stored expectation that pins a source frame (P420): .

---

## TE-69 — What does each call cost? (P432)

**Question.** The limits of plan §7.1 rest on unit costs that are not pinned (plan §7.2). What does a request for shorts cost at 10, 45 and 90 minutes, what does a styling cost, how high does the ledger count against the provider's own balance, and how many bytes is a token?

**Set-up.** The kit's server through `$KIT/stack/api-meter.sh`, which exports `AI_METER_ENABLED=true` and `LINK_SOURCE_ENABLED=true` itself; the kit's account is a Creator (Setup). **First the two prices the server holds are printed.** A topic request is a recorded body of `$KIT/replay` with the `wish` member added, sent by a script with the kit's token and its own ask id. The 90-minute body is recorded bodies joined by a script (sentences renumbered, times moved on); it needs no transcription. A 10-minute transcript the kit lacks is made here, inside the transcription line.

**Method.** For each of the three lengths: the default request, one topic request, and 4 stylings from recorded `/plan` bodies. Then a second topic request on the same whole video, for the cached tokens (the only pair that shares a beginning, plan §11). After each call: the answer's usage, the local ledger, the running total. The provider's balance is read before and after with the key the server already has; only the two numbers are printed. Bytes ÷ input tokens for one call of each kind (the deposit's constant, plan §6.5). Haiku 5.5's list price is read from the provider's own page on that day. Answers are saved in `$KIT/te69/` for replay. Dropped calls are not measured: the deposit of D-951 counts them at their worst.

**Pass line.** A reading, not a mark. **If a full request costs more than $0.10, or the person who uses every request more than $10, CP 1 leads with it.** If the 90-minute request is too large to send (413, or over 2,000 sentences), that is the result; a 400 is a fault of the set-up and is fixed.

**Budget.** $0.24, by the ledger. At it the experiment stops and writes "real calls owed".

**Result.** The two prices the kit's server holds:  and  USD per million tokens. Haiku 5.5's list price on :  in,  out.

| Call | Tokens in | Of them cached | Tokens out | Cost by the ledger | Bytes a token |
|---|---|---|---|---|---|
| `/shorts`, 10 min, default | | | | | |
| `/shorts`, 10 min, a topic | | | | | |
| `/shorts`, 45 min, default | | | | | |
| `/shorts`, 45 min, a topic | | | | | |
| `/shorts`, 45 min, a second topic | | | | | |
| `/shorts`, 90 min, default | | | | | |
| `/shorts`, 90 min, a topic | | | | | |
| `/plan`, one short (the middle of 12) | | | | | |

The ledger moved by $ ; the provider's balance by $ ; so the ledger counts  times the provider. The deposit's constant: 2.9 kept, or set to . `docs/v6.9/margins.md` holds the four people of plan §7.3 with these numbers.

---

## TE-70 — Does the AI obey the wish? (P443; the founder at CP 1)

**Question.** With `@w1`, does the Director keep to a topic and a length, and does it say honestly that a topic is not there?

**Method.** Through the card on `dist-control`, against the kit's server, with the AI's styling switched off (each short is styled by the rules; no `/plan` call is paid). On the kit's videos and the founder's three, with the topics of `topics.txt`:

- **13 topic requests,** 3 shorts asked each: 10 where the topic is there, 3 where it is not.
- **6 length requests:** 3 with a length choice, and 3 for one short of an exact length on a topic ("a 90-second short about …").

Each request's body, answer and note are saved in `$KIT/te70/`. The shorts are exported for CP 1, named by request.

**Pass line.**

- **On topic:** the founder says yes to at least 80% of the shorts (at CP 1).
- **"Not there":** right in 3 of 3, and never claimed for a topic that is there.
- **Length:** of all the shorts the AI returns that are inside the transcript, at least 85% are inside plan §8.2 after the lengthening. A short that step 2 of plan §6.2 drops for its length counts as outside.

**Fallback (U).** One revision of the prompt's text; the second round asks again only what failed, inside the same budget. Still failing: the build goes on, CP 1 leads with it, and the topic box ships with the line "The AI may miss places", or stays off, as the founder says.

**Budget.** $0.35, by the ledger. The founder's three videos are transcribed inside the transcription line.

**Result.** The videos used: . The founder's three were there: .

| Request | Video | Asked | Returned | Inside the transcript | Inside the length | Started inside the part | "Not there" right | The agent's reading: on topic |
|---|---|---|---|---|---|---|---|---|
| T1 | | | | | | | | |

Length: of , inside  (%). "Not there":  of 3; claimed wrongly for a topic that is there:  times. The revision:  (none, or what changed and what the second round gave). On topic, the founder's mark at CP 1:  of  (%).

---

## TE-72 — Would the founder post a summary short? (P448; the founder at CP 1)

**Question.** Can one short of 45 to 90 s tell a whole video well enough to post?

**Method.** Five summaries from five videos (the kit's and the founder's), made with the variant `@w1s` on a test build that offers the summary, styled by the rules, exported into `$KIT/te72/`. Measured here: the number of parts (at most 6), the length (45 to 90 s), whether each part is a whole sentence run.

**Pass line.** The founder would post at least 3 of 5 (asked at CP 1).

**Fallback (U).** `ASK_SUMMARY` stays false; the rest ships (AB-2).

**Budget.** $0.07.

**Result.**

| Summary | Video's length | Parts | Length | Inside 45 to 90 s | The founder would post |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | |

---

## Trial: added rows (P434)

**Question.** "Ask for more" rests on one idea: rows added to a ready list as `queued` are copied and prepared by the code that exists (plan D-927, D-938). Does that hold while other work runs, and is a worker ever asked twice?

**Method.** A throwaway hook on `dist-control` (kept in `$KIT/trial-rows/`). It adds three rows after the highest stored id, then copies and prepares them in D-938's order. Before its first call to a worker it pauses the queue; it calls one real door (`shortsFromRules`) while the first list is still preparing; it counts every worker error that says "Busy". The cases: a batch asked for during the first copy; one started while the framing pass runs; a cancel during the copy; a reload in the middle, after which the hook itself calls `resumeShorts()`; the ids and the posters. Also read: how long `pauseShorts()` takes when a short is in hand.

**Passes when.** During the first copy the batch does not start. The three rows reach `ready` and none ends `failed`. The hook counts no "Busy". The old rows are equal before and after. The ids follow the highest stored id. After the reload, copied rows are prepared, and queued rows stay `queued` with nothing copied. A cancel during the copy leaves no row, poster or folder of the batch.

**Fallback (S).** It fails: the release stops; "Ask for more" rests on it.

**Result.**

| Case | What happened | Passes |
|---|---|---|
| Asked for during the first copy | | |
| Started while the framing pass runs | | |
| A real door called while the first list prepares ("Busy" count) | | |
| Three rows to `ready`; old rows equal | | |
| The ids and the posters | | |
| A cancel during the copy | | |
| A reload in the middle | | |

The pause before a later batch took  s,  s and  s with a short in hand.

---

## Trial: a pick (P435)

**Question.** A hand-picked short starts and ends on any word, with its edges placed by the sound (plan D-931). Does it keep exactly the picked words, and does it start and end as cleanly as the rules' own shorts?

**Method.** A throwaway Rust test (kept in `$KIT/trial-pick/`): six spans from the middle of one sentence to the middle of another on a kit transcript; `last_part_span` called on a copy of the transcript that keeps the whole word list and has one sentence, the picked words; both edges clamped between the middles of the words they stand between. Four of the six are put in as rows by the rows' trial's hook, prepared and exported, with four of the rules' own shorts from the same video. Offcut Lab reads all eight for clipped words at their edges. About half an hour of machine time.

**Passes when.** 6 of 6 keep exactly the picked words after the rebase, and the Lab counts no more clipped words at the picks' 8 edges than at the 8 edges of the rules' shorts.

**Fallback (S).** It fails: the release stops; the word-level pick rests on it.

**Result.**

| Span | Words picked | Words after the rebase | Equal | Placed span less the word times (ms): start, end |
|---|---|---|---|---|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |

Clipped words at the edges: the picks  of 8, the rules' shorts  of 8.

---

## G-14 — The speed line (P446 first reading of the picker; P452 final)

**Question.** Did this release make anything slower?

**Method.** Five runs an arm, taking turns, the middle one read, the machine otherwise idle, on d1. The arms: `$KIT/base/` (the tree after P421), and this code. The 90-minute transcript is the kit's masters joined by a script.

**Pass line** (plan §15.1). The export takes no longer than the base (within 1%). With the flag off, the long page reaches its list in the same time as the base (within noise). The picker opens on a 90-minute transcript within 500 ms (assumption), and typing in its search box does not stutter. The render module grows by less than 25 kB compressed (assumption).

**Fallback.** The export or the flag-off page is slower after one honest look: **(S)**. The picker or the size is outside: reported **(U)**.

**Result.**

| Line | Base | This code | Inside |
|---|---|---|---|
| Export, a clip | | | |
| Export, a stitched short | | | |
| Flag off: the long page to its list | | | |
| The picker opens, 90 minutes | — | | |
| The longest task while typing in the search box | — | | |
| The main bundle, compressed | | | |
| The render module, compressed | | | |
