# Offcut V6.9 — experiments.md

Four experiments, two trials and one speed line, each with its question, method, pass line and the fallback agreed in advance (`v6.9buildplan.md` §4). The prompt that runs one writes the result here. Real calls stay within the budgets of plan §16 (requirement 9: **$0.75 in all,** transcription included); each call is listed in the prompt's changelog entry with the running total.

`$KIT` is `C:/Users/Mayan/v6.9-review/kit/`. `$KIT/inventory.md` (Setup) says which videos, transcripts and recorded request bodies it holds. "Short 1" to "short 11" are the 11 recorded test shorts (`$KIT/te50/`). "Video A, B, C" are the founder's three (`C:/Users/Mayan/v6.9-review/videos/`). No real video's link, ID, title or words are written here: a topic is written as "topic 1 of video A".

TE-68 and TE-71 were the chat editing's and are retired with it (AB-31).

**The spend so far** (the local ledger at the prices P432 prints; transcription as hours × $0.012):

| Experiment | Budget | Spent | Owed |
|---|---|---|---|
| TE-69 (P432) | $0.24 | $0.1155 by the ledger (the provider's balance moved $0.10) | Nothing of the AI's |
| TE-70 (P443) | $0.35 | $0.0994 by the ledger, 28 real requests (the provider's balance moved $0.02: 1.57 to 1.55) | The same requests on the founder's own three videos: their folder was not there |
| TE-72 (P448) | $0.07 | $0.0324 by the ledger, 9 real requests (5 in the first round, 4 asked again after the one change of the text) | The same on the founder's own videos: their folder was not there. "Would post" is the founder's, at CP 1 |
| Transcription (P432, P443) | $0.09 | About $0.0022: P432's owed 10 minutes were sent in P443 with the founder's new key (8 windows, each answered, about 11.2 minutes of audio with the overlaps). TE-70 itself transcribed nothing: the kit's three videos used their stored transcripts | The founder's three videos |
| **Total** | **$0.75** | **$0.2495** (after P448: $0.1155 + $0.0994 + $0.0324 + $0.0022) | |

**As the build closes (P456, 2026-12-25).** The total is **$0.2495 of $0.75**; B6 (P451 to P456) made no real call. **Owed:** TE-70 and TE-72 on the founder's own three videos, about $0.15, which fits in the $0.5005 left; the live check after the two switches asks the same question on a video of the founder's. "Would post" was answered at CP 1: 4 of the 5 summaries.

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
| 24 fps | 180, 0 (120 of 900 frames one frame early) | 180, 0 (every frame the right one) | 180, 0 | 180, 0 |
| 25 fps | 150, 0 | 150, 0 | 150, 0 | 150, 0 |
| 29.97 fps, 88 s (as read below) | 15, 12 | 3, 0 | 3, 0 | 3, 0 |
| 30 fps | **300, 299** of 900 | **0, 0** | **0, 0** | 0, 0 |
| 60 fps | 0, 898 (600 of 900 one frame early) | 0, 899 | 0, 899 | 0, 899 |
| Variable rate | 184, 52 | 184, 52 | 184, 52 | 184, 52 |
| 9 alignments (stutter in how many) | **5** (the offsets 0 and 67, as the plan's arithmetic said) | **0** | **0** | 0 |
| Three parts | 115, 112 of 345 | 0, 0 | 0, 0 | 0, 0 |
| End card 1, 2, 3 (frames in the hold) | 1, 1, 1 (frames 269, 270, 271) | 1, 1, 1 (frames 270, 270, 271) | 1, 1, 1 (frames 270, 270, 271) | 1 each |

The numbers are the export's (every frame of the file read). The play of the preview gave the same picture on the frames it drew: 30 fps 127 repeats and 126 skips of 384 frames today, 0 and 0 of 386 with D-908; 29.97 fps 15 and 12 today, 3 and 0 with D-908; three parts 117 and 114 today, 0 and 0 with D-908.

**Pass line, 1 to 10, with D-908 tried (P420): all ten pass.**

1. Pass. 24, 25, 30 and 60 fps: the export shows the right frame at every one of 900 output frames; repeats and skips are exactly what the rates force. The play: the same, but for one frame on the 24 fps source, the third frame of the play, drawn while the decoder caught up (the start of a play does this in both arms).
2. Pass. 3 repeats, no skip, over 2,643 output frames.
3. Pass. The export and the play show the right frame at every output frame, in both arms: today's code has no fault on this file.
4. Pass. No repeat and no skip after any of the 9 joins, nor in the three-part short. Today 5 of the 9 stutter.
5. Pass. Each hold is one source frame. End card 1 (the part ends at 9,000 ms) holds frame 270, the frame after the last moving one (269): the case the plan allows. End cards 2 and 3 hold their last moving frame.
6. Pass. After the rules' cuts (the pause clip) and after 7 of the 9 joins the first frame is the frame of that place. After the 2 joins whose part starts a third of a millisecond before a frame (offset 33) the part starts on that frame, one later than the exact time gives: the one frame of slack. Today those two parts start one frame before it.
7. Pass. Frame 0 on the seven whole clips; the first part's first frame on the shorts (600, 150, 0, 405).
8. Pass. Every paused still read (35 to 134 a source) is the export's frame at the same output frame; one frame of the 29.97 fps export could not be read by the reader, in both arms.
9. Pass. The pause fixture's two white frames are at output frames 60 and 299 in both arms.
10. Pass. The export of the 30 s clip, the middle of five runs an arm, taking turns: **today 16.82 s, with D-908 16.25 s** (the runs spread 15.8 to 17.1 s and 16.1 to 16.5 s; the encoder is 12 of the 16 s).

What did not move between the arms, on all 14 exports: the time map, the cuts applied, the program's length and the count of frames are equal. The sound's packets are byte-equal on 4; on the other 10 they differ, and they differ the same way between two runs of one arm on the same source (the same 30 s of speech gave three different sounds in today's arm alone), so the fix is not the cause.

**The built product (P421): all ten lines pass, as with the tried change.** A keyed control build of the fixed tree with the same probe, every item once (24 of 24 runs passed): every exported frame is the same source frame as with the patch, the first frames after the joins, the holds (270, 270, 271) and the white frames (output frames 60 and 299) too. Every paused still is the export's frame. The export's time, a second set of five runs an arm taking turns with today's build: **today 16.43 s, the built product 16.28 s** (line 10: no longer).

**As read (P420).** The clip page takes at most 90 s, so the 29.97 fps source is read over its first 88 s, not 100. A short takes at most 8 parts, so the nine joins are read on two shorts (5 and 4 joins). The end card's hold exists only where the cuts are on, so the three end-card shorts were read with them on. A paused seek through the scrub bar reaches two frames in three (its step is 33.33 ms and the value is rounded down to the frame grid, in both arms), so the stills cover those.

**The search for a stored expectation that pins a source frame (P420): it found one place.** Three tests of the frozen `web/src/workers/render/export-loop.test.ts` ("the export on part files": a stitch, a cut, a held tail) drive the real export over the real `VideoSource` and expect, for every output frame, the frame at or before the time rounded down to the millisecond: today's stutter, written down as the expectation. With D-908 applied they are red (3 of 157 tests of the render worker; the other 154 green). **(S), plan §18.4: the founder decides.** Nothing else pins one: the list is in changelog Entry 464. **The founder's answer (2026-12-24, D-954):** the three expectations change to the frames the fix shows; P421 changed them, and nothing else in that file.

---

## TE-69 — What does each call cost? (P432)

**Question.** The limits of plan §7.1 rest on unit costs that are not pinned (plan §7.2). What does a request for shorts cost at 10, 45 and 90 minutes, what does a styling cost, how high does the ledger count against the provider's own balance, and how many bytes is a token?

**Set-up.** The kit's server through `$KIT/stack/api-meter.sh`, which exports `AI_METER_ENABLED=true` and `LINK_SOURCE_ENABLED=true` itself; the kit's account is a Creator (Setup). **First the two prices the server holds are printed.** A topic request is a recorded body of `$KIT/replay` with the `wish` member added, sent by a script with the kit's token and its own ask id. The 90-minute body is recorded bodies joined by a script (sentences renumbered, times moved on); it needs no transcription. A 10-minute transcript the kit lacks is made here, inside the transcription line.

**Method.** For each of the three lengths: the default request, one topic request, and 4 stylings from recorded `/plan` bodies. Then a second topic request on the same whole video, for the cached tokens (the only pair that shares a beginning, plan §11). After each call: the answer's usage, the local ledger, the running total. The provider's balance is read before and after with the key the server already has; only the two numbers are printed. Bytes ÷ input tokens for one call of each kind (the deposit's constant, plan §6.5). Haiku 5.5's list price is read from the provider's own page on that day. Answers are saved in `$KIT/te69/` for replay. Dropped calls are not measured: the deposit of D-951 counts them at their worst.

**Pass line.** A reading, not a mark. **If a full request costs more than $0.10, or the person who uses every request more than $10, CP 1 leads with it.** If the 90-minute request is too large to send (413, or over 2,000 sentences), that is the result; a 400 is a fault of the set-up and is fixed.

**Budget.** $0.24, by the ledger. At it the experiment stops and writes "real calls owed".

**Result (P432, 2026-12-24).** The two prices the kit's server holds: **0.28 and 0.42** USD per million tokens (in, out). Haiku 5.5's list price on 2026-12-24, from the provider's own page: **$0.10 in, $0.50 out** per million tokens for prompts up to 100,000 tokens ($0.50 and $2.50 above that; every call here is under it).

| Call | Tokens in | Of them cached | Tokens out | Cost by the ledger | Bytes a token |
|---|---|---|---|---|---|
| `/shorts`, 10 min, default | 5,921 | 768 | 796 | $0.0020 | 3.02 |
| `/shorts`, 10 min, a topic | 6,087 | 0 | 214 | $0.0018 | 3.06 |
| `/shorts`, 45 min, default | 30,172 | 768 | 735 | $0.0088 | 2.79 |
| `/shorts`, 45 min, a topic | 30,337 | 896 | 248 | $0.0086 | 2.80 |
| `/shorts`, 45 min, a second topic | 30,336 | 30,080 | 230 | $0.0086 | 2.80 |
| `/shorts`, 90 min, default | 56,312 | 768 | 853 | $0.0161 | 2.79 |
| `/shorts`, 90 min, a topic | 56,477 | 896 | 317 | $0.0159 | 2.80 |
| `/plan`, one short (the middle of 12) | 12,656 | 9,728 | 1,731 | $0.0043 | 3.30 (2.96 to 3.45) |

The ledger moved by $0.1155 (19 answered calls: 7 requests, $0.0618; 12 stylings, $0.0537); the provider's balance by $0.10 ($1.67 to $1.57, shown to the cent, settled about six minutes after the last call); so the ledger counts about 1.15 times the provider (1.05 to 1.3 by the cent's rounding). The deposit's constant: 2.9 was above the lowest reading (2.79), so `DEPOSIT_BYTES_PER_TOKEN_X10` is set to 27 (2.7), with its test. `docs/v6.9/margins.md` holds the four people of plan §7.3 with these numbers.

**The pass line's two questions.** A full request (a 90-minute video and its 10 stylings) costs $0.061 by the mean styling and $0.074 by the dearest: **not over $0.10.** The person who uses every request costs $6.15 (to $7.58), and the heaviest honest use $8.06 (to $9.75): **not over $10.** CP 1 does not have to lead with either. The 90-minute request was sent whole (1,280 sentences, 188 kB) and answered in 3 to 6 seconds.

**As read (P432).**
- **The bodies.** 45 minutes: two recorded bodies joined and cut at 45:00 (689 sentences, 99 kB). 90 minutes: four joined and cut at 90:00. **10 minutes: the first ten minutes of one recorded body** (114 sentences, 17 kB), not a fresh transcript: the transcription provider answered 401 to the kit's key (the key in `.env.deploy` is another provider's than the address beside it), at no cost. By the build plan's row for a provider that cannot be reached, the call is owed; for a token count the cut body serves as well.
- **A topic** is the most frequent long word of the body, chosen by the script and never written here; "a second topic" is the second most frequent.
- **The stylings** are the 11 recorded `/plan` bodies of the test shorts and one of a replay folder, each sent once.
- **The kit's first account could not style:** it holds 692 stylings of earlier releases in this month, over the styling line with the meter on (300 and the requests' own shorts), so `/plan` answered its quota code four times, at no cost. A fresh Creator account made in the local database sent the rest. This is the meter working, not a fault.
- **Bytes a token** are read from the deposit the server wrote while each call ran (the call's own bytes ÷ 2.9), against the provider's count of input tokens.
- **Cached tokens:** the second topic request on the same 45-minute video had 99% of its input cached; a first request of a video has only the system text cached (768 to 896 tokens).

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

**Result (P443, 2026-12-25). The length line fails, also after the one revision. The other two lines measured here pass.** The videos used: the kit's L03 (29 min), L08 (17 min) and L13 (22 min). The founder's three were there: **no** (the folder did not exist at P443's start; decided unattended, BP4). The topics were chosen by the agent from the three transcripts and stay in `$KIT/te70/requests.json`; the three "not there" topics were checked by a word count of 0 in the transcript. Every request went through the card on `dist-control` against the kit's server with the meter on; the counter moved by one for each (95 left before the first, 67 after the last).

The table is the final state: the nine requests that had a short outside the length were asked again in round 2 with the revised text, and their second answer stands.

| Request | Video | Asked | Returned | Inside the transcript | Inside the length | Started inside the part | "Not there" right | The agent's reading: on topic |
|---|---|---|---|---|---|---|---|---|
| T1 (round 2) | L08 | 3, topic there | 3 | 3 | 2 of 3 (one of 8 s) | no part | | 3 of 3 |
| T2 (round 2) | L08 | 3, topic there | 3 | 3 | 2 of 3 (one of 13 s) | no part | | 2 of 3 |
| T3 | L08 | 3, topic there | 2 | 2 | 1 of 2 (one shared sentences) | no part | | 2 of 2 |
| T4 | L03 | 3, topic there | 3 | 3 | 3 of 3 | no part | | 3 of 3 |
| T5 (round 2) | L03 | 3, topic there | 3 | 3 | 1 of 3 (two shared sentences) | no part | | 3 of 3 |
| T6 (round 2) | L03 | 3, topic there | 3 | 3 | 2 of 3 (one of 14 s) | no part | | 3 of 3 |
| T7 | L03 | 3, topic there | 3 | 3 | 2 of 3 (one shared sentences) | no part | | 3 of 3 |
| T8 | L13 | 3, topic there | 3 | 3 | 2 of 3 (one whose own parts shared a sentence) | no part | | 3 of 3 |
| T9 | L13 | 3, topic there | 3 | 3 | 3 of 3 | no part | | 1 of 3 |
| T10 | L13 | 3, topic there | 3 | 3 | 3 of 3 | no part | | 3 of 3 |
| T11 | L08 | 3, topic not there | 0 | 0 | | no part | yes | |
| T12 | L03 | 3, topic not there | 0 | 0 | | no part | yes | |
| T13 | L13 | 3, topic not there | 0 | 0 | | no part | yes | |
| Len 1 (round 2) | L08 | 3, "Under 30" (15 to 33 s kept), a part of 7 min | 3 | 3 | 2 of 3 (one of 43 s) | 2 of 2 | | |
| Len 2 (round 2) | L03 | 4, "30 to 60" (27 to 66 s), a part of 10 min | 4 | 4 | 4 of 4 | 4 of 4 | | |
| Len 3 (round 2) | L13 | 2, "60 to 90" (54 to 90 s), a part of 10 min | 2 | 2 | 0 of 2 (95 s and 50 s) | none kept | | |
| Len 4 (round 2) | L03 | one of 90 s on a topic (72 to 90 s), typed | 1 | 1 | 1 of 1 (79 s) | no part | | 1 of 1 |
| Len 5 (round 2) | L08 | one of 40 s on a topic (32 to 48 s), typed | 1 | 1 | 0 of 1 (13 s) | no part | | 1 of 1 |
| Len 6 | L13 | one of 60 s on a topic (48 to 72 s), typed | 1 | 1 | 1 of 1 (64 s) | no part | | 1 of 1 |

**Length: of 41 returned and inside the transcript, 29 inside (70.7%). The line is 85%: it fails.** Seven of the twelve were outside the length; five were left out because they shared sentences with another short of the same answer, which is not a length fault but is counted as outside here, the stricter way. Counting only the seven: 34 of 41 (82.9%), still under the line. **Round 1 (the text as P431 wrote it): 27 of 41 (65.9%)**; on the nine requests asked again, 12 of 23 before and 14 of 23 after.

**"Not there": 3 of 3; claimed wrongly for a topic that is there: 0 times** (round 1; these three and the requests without a fault were not asked again, so their readings are with the first text).

**The revision** (the one allowed): the sentence the length rule gains in `shorts_prompt_wish.rs` now says that every short must last inside the `LENGTH` line, what "about" means, to aim for the middle, how a short is counted from the sentence lines, and that a short that cannot fit is not returned; its snapshot is rewritten, the version stays `@w1` (nothing of it had been released). It repaired "30 to 60" in a part (3 of 4 to 4 of 4) and the 90-second short (63 s to 79 s). It did not repair the third short of 8 to 14 s that the AI adds on a topic, "60 to 90" (95 s both times) and the 40-second short (23 s, then 13 s). **The AI does not count seconds reliably; words alone did not fix it.**

**What a person gets, whatever the AI returns:** every short that was kept is inside the length asked (29 of 29), never more than the count asked, and with a part every kept short started inside it (6 of 6). The cost of the AI's miss is fewer shorts: the ten topic requests asked for 30 and kept 21; the six length requests asked for 12 and kept 8, two of them none; the card then says how many it left out for their length.

**The agent's reading, not a mark:** on topic 29 of the 32 shorts returned on a topic (26 of 29 for the ten topic requests, 3 of 3 for the typed ones). The three misses are places where the topic's subject is near but not what is spoken about. **On topic, the founder's mark at CP 1 (2026-12-25, blind, on the 21 shorts of the topic requests shown on the page): 10 of the 13 shorts marked are the asked topic (77%), under the 80% line on the part marked; 8 were not marked.** For the three others the founder chose "None of these". **What ships (the founder at CP 1, after the failed length line):** the control as built, with the line "The AI may miss places." under way 2's controls and in the "Ask for more" form (P451); `@w1` is not revised again. The 29 kept shorts are exported in `$KIT/te70/shorts/`, named by request (round 1's shorts of the nine requests asked again are beside them in `shorts-r1/`).

**Found beside it, for CP 1.** A typed "a 90-second short about …" (this experiment's own example) is read as a length only, so it asks for 8 shorts; "one 90-second short about …" sets the count, as plan §8.3 says. The requests here were typed with "one".

**Still failing after the revision (U):** the build goes on; CP 1 leads with the length line.

---

## TE-72 — Would the founder post a summary short? (P448; the founder at CP 1)

**Question.** Can one short of 45 to 90 s tell a whole video well enough to post?

**Method.** Five summaries from five videos (the kit's and the founder's), made with the variant `@w1s` on a test build that offers the summary, styled by the rules, exported into `$KIT/te72/`. Measured here: the number of parts (at most 6), the length (45 to 90 s), whether each part is a whole sentence run.

**Pass line.** The founder would post at least 3 of 5 (asked at CP 1).

**Fallback (U).** `ASK_SUMMARY` stays false; the rest ships (AB-2).

**Budget.** $0.07.

**Result (P448, 2026-12-25).** Five summaries from five of the kit's videos (the founder's folder was not there), each asked through the wish card on a test build that offers the summary (`ASK_SUMMARY` true in the working tree only), on the kit's server with the meter on. Three were asked by the card's choice, two by typing ("summary", "the whole video in one short"): both were read on the device and showed the label "Summary". The transcripts were the stored ones (no transcription paid); the AI's styling was off (the rules styled each short). The files are `$KIT/te72/summary-1.mp4` to `summary-5.mp4`; each request's body, answer and note are in `$KIT/te72/req/`.

| Summary | Video's length | Parts | Length as kept (the exported file) | Inside 45 to 90 s | Each part a run of whole sentences | The founder would post |
|---|---|---|---|---|---|---|
| 1 (L08) | 17:27 | 4 | 60.1 s (60.2 s) | yes | yes | yes |
| 2 (L03) | 29:28 | 6 | 80.0 s (75.5 s) | yes | yes | yes |
| 3 (L13) | 22:28 | 5 | 71.8 s (71.0 s) | yes | yes | not answered |
| 4 (L06) | 24:45 | 5 | 55.1 s (55.1 s) | yes | yes | yes |
| 5 (L07) | 20:17 | 6 | 69.0 s (69.0 s) | yes | yes | yes |

**The founder at CP 1 (2026-12-25): would post 4 of 5; one was not answered. The line is 3, so the summary is offered: `ASK_SUMMARY` is true since P451.** With it chosen and the meter on, the card says "If the AI cannot make one that fits, the request is still used."

**What is measured: 5 of 5 are one short inside the band, of 4 to 6 parts, each part a run of whole sentences.** The exported file is a little shorter where the rules shortened pauses. Each request cost $0.0030 to $0.0049.

**The first round failed, and the text was changed once (the prompt's own allowance).** With the first text (the rule and the `LENGTH` line both said 45 to 90 s) **1 of 5 came back inside the band** (summary 2, 80.0 s). The AI's other four, by the transcript's own times: 93.8 s, 97.0 s and 93.2 s (over 90 s, dropped by the validator) and 40.8 s (under 45 s, left out); each was one short of 4 to 6 parts. The person saw an empty list each time, and the request was counted. **The change:** the summary's rule names no number any more, and its `LENGTH` line says **55 to 75 s**, less than the 45 to 90 s that is kept, as §8.2's rows already do for the other lengths. The four that failed were asked again (a call already answered inside the band was not made again): 60.1, 71.8, 55.1 and 69.0 s, all kept. The version stays `@w1s` (not released); its snapshot files hold the changed text.

**What this does not say.** Whether a summary is worth posting: that is the founder's, at CP 1, and `ASK_SUMMARY` stays false until then (at least 3 of 5). Five requests are few: TE-70's length line failed at 29 of 41 with the same AI, so a summary left out for its length will still happen, and it costs the person one request.

---

## Trial: added rows (P434)

**Question.** "Ask for more" rests on one idea: rows added to a ready list as `queued` are copied and prepared by the code that exists (plan D-927, D-938). Does that hold while other work runs, and is a worker ever asked twice?

**Method.** A throwaway hook on `dist-control` (kept in `$KIT/trial-rows/`). It adds three rows after the highest stored id, then copies and prepares them in D-938's order. Before its first call to a worker it pauses the queue; it calls one real door (`shortsFromRules`) while the first list is still preparing; it counts every worker error that says "Busy". The cases: a batch asked for during the first copy; one started while the framing pass runs; a cancel during the copy; a reload in the middle, after which the hook itself calls `resumeShorts()`; the ids and the posters. Also read: how long `pauseShorts()` takes when a short is in hand.

**Passes when.** During the first copy the batch does not start. The three rows reach `ready` and none ends `failed`. The hook counts no "Busy". The old rows are equal before and after. The ids follow the highest stored id. After the reload, copied rows are prepared, and queued rows stay `queued` with nothing copied. A cancel during the copy leaves no row, poster or folder of the batch.

**Fallback (S).** It fails: the release stops; "Ask for more" rests on it.

**Result.**

| Case | What happened | Passes |
|---|---|---|
| Asked for during the first copy | Asked while the source was `copying_parts`: the batch did not start (D-938's rule, kept by the hook), and the rows stayed 0, 1, 2 | yes |
| Started while the framing pass runs | Run 3, on a ready list shown again after a reload: the batch started 6 ms after a framing job (`frameClipLook`) was asked of the vision worker. The pause took 0 ms: it does not wait for the framing. The copy ran beside the open job: 3 copied, none failed, no "Busy". The framing job was stopped 1.5 s later, when the queue started again, and the framing went on once the rows were ready (four more jobs, each answered) | yes |
| A real door called while the first list prepares ("Busy" count) | After the pause, with short 0 just prepared and two more of the first list still to prepare: `sourceSilence`, `sourceEvents`, `shortsFromRules` and P433's `validateShortsAsked` all answered. "Busy": 0 counted by the hook, and 0 in the answers of all 394 worker jobs of run 2 (219 in run 3) | yes |
| Three rows to `ready`; old rows equal | The rules drafted 5; the new door left 2 out as places already owned and kept 3. Rows 3, 4, 5 were copied (3 of 3, in 0.15 s) by `copySourceShorts` and prepared by the queue that exists; none failed. In run 2 all 12 rows ended `ready` (the first 3 and three batches of 3). The first list's rows (id, clip, spec) were equal before and after | yes |
| The ids and the posters | 3, 4, 5 after the highest stored id 2. The ids of the cancelled batch (6, 7, 8) came back in the next one and held nothing old; then 9, 10, 11. Every ready row has its poster file (12 of 12), and the page shows 12 ready cards | yes |
| A cancel during the copy | Cancelled at the moment the first row of the batch was copied, in D-938's order (rows, posters and folders, then the media worker). Left: no row in the database or the store, no poster, no folder. **Found:** the folder of the row whose copy was in flight could not be removed at first (the storage refuses a folder with an open file; one file stayed). It was removed once the media worker had stopped. So a cancel removes the folders once more after the worker stops | yes, with the second removal |
| A reload in the middle | Reloaded at the moment the first of three rows added to a **ready** list was copied (6 copied; 7 and 8 queued). The page showed the ready list again and started nothing by itself (today's `continue-source.ts`). The hook called `resumeShorts()`: row 6 was prepared (ready, with its poster); 7 and 8 stayed `queued` and nothing was copied for them. **Noted:** row 7's folder held one file, left by the copy the reload interrupted; the next batch, with the file chosen again, copied 7 and 8 over it and both became ready | yes |

The pause before a later batch took 11.8 s, 10.7 s and 8.5 s with a short in hand (run 2; 11.7 s and 9.4 s in run 1). On this video a short takes about 10 s to prepare on d1, and the pause waits for the rest of the short in hand; with nothing in hand it took 0 ms.

**As read (P434, 2026-12-24).** Three runs of the real product (`dist-control` with a throwaway hook, the local API with the meter off, behind the proxy) on the kit's video L08 (17:27). `/transcribe`, `/shorts` and `/plan` were answered in the browser (the stored master, the kit's recorded answer, and 503 so that the rules' plan is used): no call reached a provider. Run 1 passed cases A to C and then missed the reload: a copy takes about 0.1 s a short here, faster than a driver outside the page can see. The hook was changed to act inside the page at the moment a row is copied; run 2 then passed every case in 2.8 minutes, and run 3 was added for the framing case, which no batch of run 2 had overlapped. The hook, the drivers and the three runs' logs are in `$KIT/trial-rows/`.

**What the later prompts take from it.** (1) A cancel removes the batch's folders again after the media worker has stopped. (2) A row left `queued` by a reload can hold a file of an interrupted copy; the next copy writes over it. (3) A copy of three shorts takes well under a second, so "it waits" on the card is the pause (about 10 s here, up to a short's whole preparation), not the copy. (4) After a reload of a ready list, rows that are `copied` need the one line of plan §6.4 (`resumeShorts()`); without it they stay as they are.

---

## Trial: a pick (P435)

**Question.** A hand-picked short starts and ends on any word, with its edges placed by the sound (plan D-931). Does it keep exactly the picked words, and does it start and end as cleanly as the rules' own shorts?

**Method.** A throwaway Rust test (kept in `$KIT/trial-pick/`): six spans from the middle of one sentence to the middle of another on a kit transcript; `last_part_span` called on a copy of the transcript that keeps the whole word list and has one sentence, the picked words; both edges clamped between the middles of the words they stand between. Four of the six are put in as rows by the rows' trial's hook, prepared and exported, with four of the rules' own shorts from the same video. Offcut Lab reads all eight for clipped words at their edges. About half an hour of machine time.

**Passes when.** 6 of 6 keep exactly the picked words after the rebase, and the Lab counts no more clipped words at the picks' 8 edges than at the 8 edges of the rules' shorts.

**Fallback (S).** It fails: the release stops; the word-level pick rests on it.

**Result.**

| Span | Words picked | Words after the rebase | Equal | Placed span less the word times (ms): start, end |
|---|---|---|---|---|
| 1 | 64 (words 244 to 307) | 64 | yes | +125, +45 |
| 2 | 94 (words 789 to 882) | 94 | yes | +70, +230 |
| 3 | 120 (words 1347 to 1466) | 120 | yes | -105, 0 |
| 4 | 76 (words 1793 to 1868) | 76 | yes | +75, +85 |
| 5 | 142 (words 2202 to 2343) | 142 | yes | +15, +15 |
| 6 | 59 (words 2666 to 2724) | 59 | yes | +105, -5 |

Clipped words at the edges: the picks 6 of 8, the rules' shorts 3 of 8.

**As read (P435, 2026-12-24, d1). The first line passes: 6 of 6. The second line fails: 6 against 3. This is the (S) the plan names; the word-level pick waits for the founder's answer.**

- **The set-up.** The kit's video L08 (17 min 27 s; a fast speaker: 216 words a minute inside the picks, the middle pause between two words 40 ms). The page ran from `dist-control` with the rows' trial's hook; `/shorts` answered 503, so the first list was the rules' own (five shorts, each one part). The product's own sound profile and its master transcript were written out by the hook, and the throwaway test placed the six spans on them (`last_part_span` on the copy with one sentence, then the clamp). The clamp was needed once: pick 2 does not hold exactly its words without it. No real call; $0.
- **The eight exports.** Picks 1, 2, 4 and 6 (the four shortest, chosen before any result) went in as rows 5 to 8 by the hook (copied 4, failed 0, no "Busy"), were prepared and exported, with the rules' shorts 0 to 3 of the same list. Run time 9.5 minutes.
- **The Lab's measure.** `analyze.py` with the source, `--no-screen`, the small model; 1.5 to 2.5 minutes an export. A clipped word is its `cut_clips_word` at a short's first or last edge: the source's level in the 10 ms the cut removed is above the speech level less 25 dB (here -38.1 dB), with at least 15 ms of continuous sound. "Soft" is its `cut_near_sound` (between -48.1 and -38.1 dB), which the trial does not count.

| Short | Start: level removed, the Lab's class | End: level removed, the Lab's class |
|---|---|---|
| Pick 1 | -20 dB, clipped | -24 dB, clipped |
| Pick 2 | -16 dB, clipped | -38 dB, soft |
| Pick 4 | -33 dB, clipped | -38 dB, soft |
| Pick 6 | -17 dB, clipped | -26 dB, clipped |
| Rules' short 0 | -41 dB, soft | clean |
| Rules' short 1 | clean | -38 dB, clipped (at the line: -38.0 against -38.1) |
| Rules' short 2 | -13 dB, clipped | -40 dB, soft |
| Rules' short 3 | -33 dB, clipped | -43 dB, soft |

- **Checked against the audio itself** (the kit's `edge_audio.py` and `lag_by_time.py`, reading only): each export's sound sits at its placed start in the source to the millisecond, all the way through (correlation 0.7 to 0.9 under the music), and the source's level beside each edge is within 2 dB of the Lab's. The "cuts" the Lab reports inside picks 4 and 6 and rules' short 0 are pairs that add to zero in a one-part short: matching artifacts, no edge of the trial. Rules' short 1 has one real inner cut, a pause of 0.97 s its styling removed.
- **Why the picks lose.** A pick that starts or ends in the middle of a sentence stands between two words the speaker does not separate. At five of the picks' six clipped edges the source is at speech level (-12 to -26 dB) for 100 ms on both sides: there is no quiet place between the two words' middles, wherever the edge is put. The words are exact; the sound of the neighbour word is cut. The rules' shorts start and end at sentence edges, where this speaker does pause. The export fades its first 10 ms in.
- **The rules' own three.** Short 2 starts in loud sound (-13 dB) after its styling trimmed the lead; short 3 starts in a soft sound (-33 dB); short 1 ends at the line. They are today's behaviour, recorded, not changed.
- **A finding beside the trial (today's code, this one video, cause not looked for).** The sound profile the product places edges by runs 40 ms ahead of the audio the export copies: a rise the profile has at +30 ms is at +70 ms in the audio, at each of three edges read. This video's picture starts 40 ms after its sound. So an edge the rules put into a short quiet dip lands 40 ms before it (pick 4's start: a dip of 10 ms, missed). With the two on one clock the picks' count would be an estimated 5 of 8, not 6; the trial would fail all the same. Nothing was changed for it.
- **To listen.** `C:/Users/Mayan/v6.9-review/pick-trial/index.html` plays the first and the last three seconds of all eight. The test's copy, the profile, the transcript, the eight exports and the Lab's output are in `$KIT/trial-pick/`.
- **What rests on the answer.** P436 (the rules of a pick) and the picker's prompts. The Lab cannot say whether a start in running speech, which the person chose, is acceptable: that is the founder's ear.
- **The founder's answer (2026-12-24, asked at the (S) with the question tool): "Any word, as built."** D-931 stands as written and P436 is built on it. The reading stays as it is: the second line fails by the Lab's count and is accepted by the founder. CP 1 gets one listening question on a hand-picked short that starts and ends in the middle of a sentence.

**P450 (2026-12-25): six shorts picked in the real picker, for CP 1.** Made on `dist-control` in the picker itself (the kit's `zz-p450-picks.spec.ts`; the repo's fake API, so no server, no key and no paid call), two on each of the kit's L08, L03 and L13, each from the middle word of a sentence of six words or more to the middle word of another, then kept and exported. The Lab's reading, as in the trial above:

| Short | Video | Length | Start: the Lab's class, level removed | End: the Lab's class, level removed |
|---|---|---|---|---|
| 1 | L08 | 22 s | clipped, -13 dB | clipped, -16 dB |
| 2 | L08 | 37 s | soft, -41 dB | clipped, -22 dB |
| 3 | L03 | 25 s | clipped, -31 dB | soft, -45 dB |
| 4 | L03 | 52 s | clean | clipped, -30 dB |
| 5 | L13 | 25 s | clipped, -25 dB | clipped, -23 dB |
| 6 | L13 | 57 s | soft, -39 dB | clipped, -20 dB |

**Clipped words at the edges: 8 of 12** (three soft, one clean); the trial's four picks had 6 of 8. The speech line was -38.1, -41.0 and -36.8 dB on the three videos. Each export's source span, as the Lab finds it, is the picked span to within 41 ms at either edge (L08's 40 ms at the start was read in the trial too, on the same video). It is the trial's picture on three speakers: an edge in the middle of a sentence stands in running speech. Whether that is acceptable is the founder's ear: CP 1's Q3 plays the first and the last three seconds of each.

**Requests while a pick is made.** The fake counted every request from the click on "Pick a short yourself" until the short was ready, the page's queued analytics sent at the end: **no `/shorts`, no `/plan`, nothing but one `POST /events`** holding one event, `source_stage_timing` (`stage: "preparing_shorts"`, a time bucket, `resumed: false`) with the browser's anonymous id. It is today's event, sent after every preparation of shorts (`prepare-shorts.ts`), and says nothing of the pick. The row of plan §12 says "Never" for a short picked by hand, so CP 1's Q10 asks what to do with it. Nothing was changed.

---

## G-14 — The speed line (P446 first reading of the picker; P452 final)

**Question.** Did this release make anything slower?

**Method.** Five runs an arm, taking turns, the middle one read, the machine otherwise idle, on d1. The arms: `$KIT/base/` (the tree after P421), and this code. The 90-minute transcript is the kit's masters joined by a script.

**Pass line** (plan §15.1). The export takes no longer than the base (within 1%). With the flag off, the long page reaches its list in the same time as the base (within noise). The picker opens on a 90-minute transcript within 500 ms (assumption), and typing in its search box does not stutter. The render module grows by less than 25 kB compressed (assumption).

**Fallback.** The export or the flag-off page is slower after one honest look: **(S)**. The picker or the size is outside: reported **(U)**.

**Result.**

**P452, 2026-12-25, on d1.** The base arm is a flag-off build (`build:e2e:layers`) of the tree after P421, made again for this reading; its files and sizes are the baselines' own, byte for byte (`$KIT/base/sizes.txt`). This code is the flag-off build of P451's tree. The arms took turns, the order turned each round; every export and every long page ran in a fresh page; nothing else ran on the machine. The middle of the runs is read.

| Line | Base | This code | Inside |
|---|---|---|---|
| Export, a clip (60 s, 1,853 frames; five rounds) | 30.80 s | 30.82 s (+0.07%) | Yes |
| Export, a stitched short (806 frames; fifteen rounds) | 13.90 s | 13.83 s (−0.5%) | Yes. The first five rounds alone read 13.60 s and 13.93 s (+2.5%); one arm's own runs spread by 2% (13.50 to 14.30 s), so ten more rounds were run: in those this code was the faster by 1.1% |
| Flag off: the long page to its list (12 minutes, six cards; five rounds) | 15.74 s | 15.74 s (−0.01%) | Yes |
| The picker opens, 90 minutes (4,412 sentences, 18,471 words; eleven page loads) | — | 320 to 399 ms the first time, the middle 379 ms; 77 to 117 ms again | Yes (the line is 500 ms) |
| The longest task while typing in the search box | — | None over 50 ms. The search's own work is 1 to 7 ms a key, and a key is on screen in 10 to 45 ms (one of 66 ms). **In about the first second after the picker opens the page's frames are late** (the browser is still painting the long list): three keys typed at once after the open waited 304 to 367 ms, 454 to 495 ms and 88 to 113 ms for their frame, the same in each of three runs | Typing does not stutter; the first second after the open does. Reported (U): the founder decides at the Close |
| The main bundle, compressed (gzip -9) | 230,718 bytes (`pnpm build`); 233,963 (the flag-off test build) | 232,849 (+2,131); 236,088 (+2,125) | No line. It is what the old files gained by added lines (the lazy doors to the control, the meter's words) |
| The render module, compressed (gzip -9) | 5,982,418 bytes | 5,998,905 (+16,487) | Yes (the line is 25 kB): the three new doors (a wish's request, its check, a pick) |

**The one honest look (the short's first five rounds).** No line an export runs through changed since the base: `git diff` of the worker, the module's loader and the render crate's glue shows only three new functions, which an export never calls. A slowdown of every frame would show on the clip, which has 2.3 times the frames and reads +0.07%. Ten more rounds settled it.

**What did not work, and was thrown away.** The first try opened each item once on each arm and exported it five times in the same page: only the first export is an encode, a repeat comes back in under 0.1 s (the page hands back the file it has). Those readings are not in the table.

**Not measured.** The picker's first second is seen in a browser without a window on d1; a person's hand takes longer than that to reach the search box, and what they would feel was not judged here.
