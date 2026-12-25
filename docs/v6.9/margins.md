# Offcut V6.9 — margins.md (the margin report)

First version: P432, 2026-12-24, from TE-69's real calls (`experiments.md`). **Final: P456, 2026-12-25,** with the founder's decisions on the limits at CP 1 (section 10) and the paid money stop at $10 (section 7). Numbers only: no video's words, no key, no person.

**In one line.** At today's provider and the ledger's prices, a request for shorts on a 90-minute video costs **$0.016**, one styling **$0.0045**, and the heaviest honest person of a month **about $8.10** (up to $9.80 if every styling were the dearest one measured). Neither of the two lines the plan set is crossed: a full request stays under $0.10 and the person who uses every request under $10.

## 1. The two prices the ledger uses

| | USD per million tokens |
|---|---|
| Input (every input token, also the ones the provider bills cheaper as a repeated beginning) | 0.28 |
| Output | 0.42 |

These are the kit's server's values (`PLAN_PRICE_IN_USD_PER_MTOK`, `PLAN_PRICE_OUT_USD_PER_MTOK`), printed before the first call. Production's two values are the founder's on Render and were not read: the deploy sheet (P456) names what they must be for these tables to hold. Transcription is priced by the provider's list: **$0.012 an hour of video**; it is not in the token ledger.

## 2. What one call costs (measured, TE-69)

19 answered calls on 2026-12-24, the meter on. The cost is the local ledger's.

| Call | Tokens in | Of them cached | Tokens out | Cost by the ledger |
|---|---|---|---|---|
| `/shorts`, 10 minutes, default (8 shorts back) | 5,921 | 768 | 796 | $0.0020 |
| `/shorts`, 10 minutes, a topic (3 asked, 3 back) | 6,087 | 0 | 214 | $0.0018 |
| `/shorts`, 45 minutes, default | 30,172 | 768 | 735 | $0.0088 |
| `/shorts`, 45 minutes, a topic | 30,337 | 896 | 248 | $0.0086 |
| `/shorts`, 45 minutes, a second topic on the same video | 30,336 | **30,080** | 230 | $0.0086 |
| `/shorts`, 90 minutes, default (1,280 sentences, 188 kB: sent whole) | 56,312 | 768 | 853 | $0.0161 |
| `/shorts`, 90 minutes, a topic | 56,477 | 896 | 317 | $0.0159 |
| `/plan`, one short: the middle of 12 | 12,656 | 9,728 | 1,731 | $0.0043 |
| `/plan`, one short: the mean, and the range of 12 | 13,245 | 9,728 on 11 of 12 | 1,820 | $0.0045 ($0.0037 to $0.0058) |

- **A request costs by the video's length:** about 630 input tokens a minute of video, so about $0.00018 a minute, plus about $0.0003 of output. About $0.005 to $0.006 for a video of 25 to 30 minutes.
- **A topic costs no more than the default:** the wish adds about 165 input tokens and the answer is shorter.
- **The provider does bill a repeated beginning cheaper:** the second topic request on the same video had 30,080 of its 30,336 input tokens cached. The ledger does not count that discount (it prices every input token at one price).
- **The ledger against the provider's balance:** the ledger moved by **$0.1155**; the provider's balance moved from $1.67 to $1.57, **$0.10** (it is shown to the cent, and it settled about six minutes after the last call). So the ledger counts about **1.15 times** what the provider bills (between 1.05 and 1.3, by the cent's rounding). Every number below is the ledger's, so it is a little high.
- **Bytes a token** (the deposit's constant): 2.79 to 2.80 on `/shorts` at 45 and 90 minutes, 3.02 to 3.06 at 10 minutes, 2.96 to 3.45 on `/plan`. The planned 2.9 was above the lowest reading, so `DEPOSIT_BYTES_PER_TOKEN_X10` is now 27 (2.7).
- **Not measured:** transcription (the provider refused the kit's key on this day; the price above is its list price, and the real call is owed); a dropped call (the deposit counts it at its worst: about $0.029 for a 90-minute request, about $0.0075 for a styling).

## 3. What a person can cost in a month (plan §7.3, with the measured numbers)

A request is priced by its video (30 minutes: $0.006; 90 minutes: $0.016). A styling is $0.0045, the mean; the second figure prices every styling at the dearest one measured ($0.0058).

| Person | Requests | Shorts styled | Other styling | Video | Total by the ledger | Before TE-69 |
|---|---|---|---|---|---|---|
| Typical | 20 | 160 | 10 | 10 h | **$1.00** (to $1.23) | $1.13 to $1.30 |
| Uses every request, 8 shorts each | 100 | 800 | 300 | 50 h | **$6.15** (to $7.58) | $6.90 to $8.00 |
| The heaviest honest use: 10 shorts each, 90-minute videos | 100 | 1,000 | 300 | 50 h | **$8.06** (to $9.75) | $9.60 to $11.40 |
| Free, the heaviest | 3 | 30 | 40 | 5 h | **$0.42** (to $0.51) | $0.49 to $0.57 |

**Styling is the cost.** Of the heaviest person's $8.06, the stylings are $5.85, the requests $1.61 and the video $0.60. One full request (a 90-minute video and its 10 stylings) is **$0.061** (to $0.074).

Not in these sums, and bounded by the money stop (plan §7.3's second table, unchanged): the free repeat of an ask id, the second provider call after an answer that could not be read, answers that fail twice, dropped calls at their deposit.

## 4. What is kept on each way of paying

What a sale keeps after the merchant's fee (PS §13.6): $13.75 of a monthly $15; $11.36 a month of a yearly $144. With an affiliate's $5 of a monthly sale (the founding offer): $8.75. **The yearly sale with an affiliate:** the same third of the price ($48 of $144, $4 a month), which leaves $7.36 a month. The founder confirmed a third at CP 1 (2026-12-25).

What is left after the AI's cost, a month (the mean; in brackets with every styling at the dearest):

| Person | Monthly ($13.75) | Yearly ($11.36) | Monthly with an affiliate ($8.75) | Yearly with an affiliate ($7.36, confirmed at CP 1) |
|---|---|---|---|---|
| Typical ($1.00) | $12.75, 93% | $10.36, 91% | $7.75, 89% | $6.36, 86% |
| Uses every request ($6.15) | $7.60, 55% ($6.17, 45%) | $5.21, 46% ($3.78, 33%) | $2.60, 30% ($1.17, 13%) | $1.21, 16% (−$0.22) |
| The heaviest honest use ($8.06) | $5.69, 41% ($4.00, 29%) | $3.30, 29% ($1.61, 14%) | $0.69, 8% (−$1.00) | −$0.70 (−$2.39) |

Read plainly:

- A typical person leaves about 90% on every way of paying.
- A person who uses every request leaves about half on the monthly and the yearly price, and little after an affiliate's share.
- **The heaviest honest use costs more than a sale keeps only where an affiliate takes a share**: about break-even on the monthly, a loss of $0.70 to $2.40 a month on the yearly.
- A free account's worst case is $0.42 to $0.51 a month (about $0.25 today), and accounts are free to make.

## 5. The same with Haiku 5.5 (arithmetic only, AB-23)

List price read on 2026-12-24 from the provider's own page (`platform.claude.com/docs/en/about-claude/pricing`): **$0.10 in and $0.50 out per million tokens for prompts up to 100,000 tokens** (cache hits $0.01); $0.50 in and $2.50 out for prompts over 100,000 tokens. Every call measured here is under 100,000 tokens (the largest is 56,477). Not measured: the same tokens are assumed, and another model writes a different number of them. No cache discount is counted, as in the ledger.

| | Today's provider, by the ledger | Haiku 5.5, at its list price |
|---|---|---|
| One styling (13,245 in, 1,820 out) | $0.0045 | $0.0022 |
| A request, 90 minutes | $0.0161 | $0.0061 |
| Typical | $1.00 | $0.55 |
| Uses every request | $6.15 | $3.29 |
| The heaviest honest use | $8.06 | $4.11 |
| Free, the heaviest | $0.42 | $0.23 |

The plan's own guess (§7.3, "about four and a half times DeepSeek's") was made from an older model's price and does not hold at this one: by list price, Haiku 5.5 would be about half. That is arithmetic on a price list, not a reading of quality or of real bills.

## 6. The levers (each one constant in `server/src/plan/meter.rs`)

| Lever | The heaviest use falls by about |
|---|---|
| Requests 100 → 60 | $2.44 (to $2.96) |
| At most 8 shorts a request, not 10 | $0.90 (to $1.16) |
| Styling line 300 → 150 | $0.67 (to $0.87) |
| Free: styling line 40 → 20 | $0.09 (to $0.12) of the free worst case |

## 7. The two money-stop values that follow

Plan D-951's draft set the stop at about twice the honest worst case for paid ($20) and about three times for Free. **At CP 1 (2026-12-25) the founder set the paid stop at $10** and kept Free's (P451: one constant in `meter.rs`).

| | The honest worst case | The stop | Reading |
|---|---|---|---|
| Paid | $8.06 (to $9.75) | **$10** (the draft was $20) | 1.24 times the mean worst case, 1.03 times the dearest: **the founder's value** |
| Free | $0.42 (to $0.51) | $1.50 | 3.6 times the mean, 2.9 times the dearest: **confirmed at CP 1** |

A person's month counts every call at its deposit first (a 90-minute request: $0.029; a styling: about $0.0075), then at its real cost. A call cut by the deadline or dropped by the page keeps its deposit.

Said plainly, what the $10 stop means:

- **The paid stop is now close to the heaviest honest month.** Above the mean heaviest month ($8.06) there is room for about $1.94: about 67 dropped 90-minute requests, or about 260 dropped stylings. Above the dearest ($9.75) there is room for $0.25: about 8 dropped requests, or about 33 dropped stylings.
- **So a heavy honest month with failed calls can meet the stop.** That person's AI is then paused until the 1st; picking shorts by hand, editing and exporting go on. The founder accepted this at CP 1.
- A typical person ($1.00 a month) and a person who uses every request at 8 shorts each ($6.15, to $7.58) stay well under it.
- The most a paid account's AI calls can cost in a month is now about $10, not $20 (the calls in flight when the stop is reached are still paid; transcription is counted in hours, not here: 50 hours are about $0.60). That is less than the $13.75 a monthly sale keeps and the $11.36 a month a yearly one keeps.

## 8. Reading real people after launch

One query on the production database, a month at a time (run by the founder; it names no person):

```sql
SELECT count(*)                                              AS people,
       round(avg(micro_usd) / 1e6, 2)                        AS mean_usd,
       round(percentile_cont(0.5) WITHIN GROUP (ORDER BY micro_usd)::numeric / 1e6, 2)  AS middle_usd,
       round(percentile_cont(0.95) WITHIN GROUP (ORDER BY micro_usd)::numeric / 1e6, 2) AS p95_usd,
       round(max(micro_usd) / 1e6, 2)                        AS heaviest_usd,
       sum(calls)                                            AS calls,
       sum(input_tokens)                                     AS input_tokens,
       sum(cached_tokens)                                    AS cached_tokens,
       sum(output_tokens)                                    AS output_tokens,
       round(sum(audio_ms) / 3.6e6, 1)                       AS hours_of_video
FROM ai_user_spend
WHERE month = date_trunc('month', now())::date;
```

- `micro_usd` is the ledger's number at the server's two prices, so about 1.15 times the provider's bill.
- **A dropped call** (cut by the deadline, or cancelled by the page) is in a person's `micro_usd` at its deposit and in **no token column**: `micro_usd` can be higher than the tokens explain, and that difference is the dropped calls.
- `audio_ms` is video time, not dollars: hours × $0.012 is the transcription's cost.

## 9. Owed

As the release closes its build (P456, 2026-12-25):

- **Paid:** the real transcription call that P432 owed was made in P443 with the founder's new key (8 windows, about 11.2 minutes of audio, about $0.0022).
- **Owed:** TE-70 and TE-72 on the founder's own three videos (about $0.15). They ran on the test videos; the folder of the founder's own was never there. The live check after the two switches asks the same question on a video of the founder's.
- **For the founder at the Close:** production's two prices must read 0.28 and 0.42 for the tables of this report to hold, since the money stop, the deposit and each person's ledger are counted with them; and `AI_MONTHLY_CAP_USD` is sized as the people who pay × $10 for the safe value, or the typical month ($1.00) × the people for the expected one. Both are on the Close's sheet, which is kept outside the repository. Neither was read or changed by the build.
- **The release's own spend:** $0.2495 of the $0.75 allowed (TE-69 $0.1155, TE-70 $0.0994, TE-72 $0.0324, transcription $0.0022). B6 made no real call.

## 10. The founder's decisions at CP 1 (2026-12-25)

- **The limits stay:** 100 requests a month, at most 10 shorts a request, 300 stylings beyond them (Free: 3 requests, 40 stylings, 5 hours of video). No lever of section 6 is pulled.
- **The money stop:** Free $1.50; paid $10, not the draft's $20 (section 7).
- **The yearly sale with an affiliate:** a third of the price (section 4).
- **The price cards** gain the AI limits when the plan is offered for sale, not in V6.9.
