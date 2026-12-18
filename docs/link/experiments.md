# Offcut "Link" — experiments.md

Three experiments, each with its question, method, pass line and the fallback agreed in advance (`linkbuildplan.md` §4). The results are written here by the prompt that runs each. Real calls stay within the caps of B1's pre-flight; every call is listed in the prompt's changelog entry.

`$KIT` is `C:/Users/Mayan/link-review/kit/`. `$HK` is the helper's kit, `C:/Users/Mayan/offcut-helper-kit/` (read and run, never edited).

---

## TE-56 — YouTube's captions against our own transcription (P367)

**Question.** How far are YouTube's automatic English captions from our own transcription of the same sound, in words and in time? Which tracks are good enough to use, and what numbers must the judge and the words carry (plan §8)?

**The set.** Eight English episodes from `$HK/captions-check/candidates.tsv` (the seven English automatic tracks measured on 2026-12-16, three of them without punctuation, plus one more English talk), each for ten minutes starting at minute 5. One of them must be at least 100 minutes long: its whole caption track is also kept for the 90-minute estimate.

**Method.**

1. Start the helper's debug build with no tray on a port of its own. For each episode, through its API with `Origin: http://localhost:4179` and `X-Offcut-Helper: 1`: `POST /v1/probe`; `GET …/captions?language=en` (saved to `$KIT/te56/<n>/captions.json`, the exact shape the page will get); `POST /v1/jobs` with `height: 720` and `part` minute 5 to minute 15; the file to `$KIT/te56/<n>/part.mp4`; `received`. One captions call and one part per episode.
2. The reference: the part's sound as 16 kHz mono; cut into pieces of 25 s that overlap by 5 s; each sent to the transcription provider with `TRANSCRIBE_TRIAL_KEY` (read by name, never printed), model `openai/whisper-large-v3-turbo`, word times on; the pieces merged at the middle of each overlap. 25 s, because the provider drops words at the ends of its own 30-second pieces (Entry 388). One episode's part is also sent to the local `.env` key's provider (ten minutes of its free allowance) as a cross-check of the reference.
3. The captions' words inside the part (by the file's real `start_ms` and `end_ms`), aligned to the reference by word (lower case, punctuation off): matched, substituted, missing, extra.
4. Per episode: **word difference** = (substituted + missing + extra) ÷ reference words; **start offset** = YouTube's start − our start over matched words (median, 10th and 90th percentile); **our word lengths** against letter counts (for `CAPTION_WORD_MIN_MS` and `CAPTION_MS_PER_LETTER`: the least-squares fit, clamped to 150 to 300 and 50 to 110); the helper's own measures (`sentence_ends_per_100_words`, words a minute, cover); the silence guard's drop rate on the reference words, computed by the same rule as `dropSilentWords` (read it first).
5. The 90-minute estimate: for the long episode, the caption words of its first 90 minutes cut into sentences by Offcut's rule (a sentence ends on `.`, `?`, `!`; over 40 words it is split), counted, and the `/shorts` body's size estimated as text bytes plus 60 bytes a sentence.

**Pass line for an episode.** Word difference at most 15%; the middle 80% of start offsets inside ±200 ms after the shift; at least 2.0 sentence ends per 100 words.

**Decides.** The seven constants of plan §8. `CAPTION_SHIFT_MS` is the median of the episodes' medians when every episode's median has the same sign and they lie within 60 ms of each other; otherwise 0. `CAPTION_MIN_SENTENCE_ENDS` is set between the highest failing and the lowest passing episode.

**Fallbacks (U).** Fewer than 3 of 8 episodes pass: `CAPTIONS_SHORTCUT = false`. Fewer than 5 episodes could be measured: first values kept, "measurement owed". No reference key: the local key, three parts an hour, the rest owed.

**Result.** Pending.

| # | Episode (length) | Punctuation / 100 | Words / min | Word difference | Start offset median (p10, p90) | Guard drop | Pass |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | |
| … | | | | | | | |

Chosen: `CAPTION_SHIFT_MS` = · `CAPTION_WORD_MIN_MS` = · `CAPTION_MS_PER_LETTER` = · `CAPTION_MIN_SENTENCE_ENDS` = · `CAPTION_MIN_WORDS_PER_MIN` = · `CAPTION_MAX_GUARD_DROP_PERMILLE` = · `CAPTIONS_SHORTCUT` = . The 90-minute estimate: sentences, bytes.

---

## TE-57 — A real 90-minute video, end to end (P381)

**Question.** Does a real video of 80 to 100 minutes go from a pasted link to exported shorts on this machine, with one Director call?

**Method.** The link build (`dist-link`) served locally; the local API with the real plan provider and `LINK_SOURCE_ENABLED=true`; the helper's debug build (it answers `http://localhost:4179`). One English talk of 80 to 100 minutes with passing captions (from TE-56's set), at 720p. The page is driven by Playwright (the harness in `$KIT/harness/`), the network recorded.

**Measured.** Probe, download, copy into the browser's storage (seconds, and the disk's peak against the file's size); the sound's extraction (seconds; the tab's memory peak); the captions' verdict and the time of the prefill; the `/shorts` request (sentences, bytes) and its answer (seconds, valid or not, the chosen moments' starts); the shorts prepared; two shorts exported and checked with `verify_mp4.py`. The Director is asked three times in all (the run's own call and two repeats of the same body through the local API), for the 3-of-3 line.

**Pass line.** The request within 2,000 sentences and 262,144 bytes; 3 of 3 answers valid within `SHORTS_DEADLINE`; at least one moment starting in each third of the video in at least 2 of the 3 answers; the tab's memory peak under 2.5 GB; both exports 11 of 11.

**Also run once:** a video of at least 100 minutes (the trim: the job asks for a part, the file is under the limit, the page says so) up to the hand-over only; and a video of about 50 minutes whose captions fail the judge (one of TE-56's tracks without punctuation), on the cloud path up to the transcript. For this run the local API is started with the live site's provider in its shell only (`TRANSCRIBE_API_BASE_URL`, `TRANSCRIBE_API_KEY` from `TRANSCRIBE_TRIAL_KEY`, `TRANSCRIBE_MODEL`, `TRANSCRIBE_BUDGET_HOUR_S=36000`; exported, never written to a file, never printed), since the local key's free tier holds only 30 minutes of sound an hour. Recorded: the windows' count, their times, any retry or pause.

**Fallback (U).** A failed line at 90 minutes: the same run cut to 75 minutes (the page's constant, a scratch change), then 60, then 45; the longest that passes becomes `MAX_LINK_SOURCE_DURATION` (with its window count), in P381's own commit.

**Result.** Pending.

---

## TE-58 — Shorts from YouTube's captions against shorts from our transcription (P381)

**Question.** Is a finished short made from YouTube's words close enough to one made from our own transcription?

**Method.** One video of 20 to 40 minutes from TE-56's passing episodes, run twice on the link build: once with the shortcut, once on today's cloud path (the harness removes `link/captions.json` from the browser's storage right after the download, so no product code is added to force it; the local API runs with the live site's provider, as in TE-57). From each run the first four shorts are exported. With the lab's tools (`sh2clips/offcut-lab`, on the voice-only export where the tool needs it: music mixed in gives false alarms):

- caption timing: for each shown word, the frame it lights up against the voice's onset; the share more than 150 ms off;
- cuts: clipped words at part edges and joins; clicks;
- the first second: speech within 150 ms; no black frame;
- pauses kept longer than 700 ms inside a short.

**Pass line (L-6: 10 to 15% worse is accepted).** Words more than 150 ms off: at most 15 percentage points above the transcription run's share. Clipped words: at most one more per short. The first second: the same rule as today, no failure. Kept pauses: at most two more per short.

**Fallbacks (U).** One measure outside its line: one tuning of the constant that governs it (`CAPTION_SHIFT_MS` for timing; the word-length pair for pauses and clipped ends), one re-export of the captions run, re-measured. Still outside: `CAPTIONS_SHORTCUT = false`, reported first.

**For the checkpoint.** Three pairs (the nearest moments of the two runs, by start time) are kept for the blind questions, with the key in `$KIT/cp-key.json`.

**Result.** Pending.
