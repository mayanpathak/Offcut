# Offcut — the creator memory, for after launch

**Not part of V6.10.** The founder moved the whole memory, with its AI part, to after launch on 2026-12-26. This is its design as three audit rounds left it (the plan's draft 4), so that it need not be thought out again. Nothing of it is built.

**Before anyone builds it:**

- **It needs a plan and numbers of its own.** "old P558" and the like are draft 4's prompt numbers; in the final plan of V6.10 some of them mean other prompts. "§n" is draft 4's section; where the text is here, the table below says where.
- **The code will have moved.** It was read at `ad777c0`. Every place named here is looked up again.
- **V6.10 leaves for it:** the account read before the first short (`deviceAccount`), and `carryInto` in `putPlan` (Regenerate keeps a switch only on the same visual). `carried` must then learn to tell the memory's switches from the person's (D-1109 as draft 4 had it: a switch the memory made is never moved).
- **Nothing in V6.10 is prepared for it:** no stored member, no flag, no server field, no words.
- The founder's answers about it still stand unless they change them: on this computer, and numbers only for choosing shorts (AC-12); on by default, acts after 5 exports, a kind removed in at least 4 (AC-13); for everybody (AC-14); at most $0.25 for one experiment (AC-15).

| Draft 4's section | Here |
|---|---|
| §2.5 | 1 |
| §6.6, §6.7, §6.8, §6.9 | 2, 3, 4, 5 |
| §8, §9, §10.4 | 6, 7, 8 |
| §12, §15.4 | 9, 10 |
| TE-83 | 11 |

---

## 1. The decisions

- **D-1133. One small record,** `creatorMemory` in `meta`, keyed by `claims.sub`: a line for each of the last 30 exported shorts, numbers and enums only (§6.6). No word of a person can be stored: the type has no text member but ids (INV-31).
- **D-1134. It is written when an export ends well,** by a listener on the export store, never through analytics. It reacts to the change **into** `done` only, and copies the clip, the row and the account in that same moment, because in a batch the next short opens right after. Before each write the record is read again, so that a second tab's line is not lost. The same short exported twice replaces its own line. A failure to write is silent. (audit 1, C-20, C-23)
- **D-1135. The state at the export counts, not the clicks.** One test, `byMemory`, shared by the verdicts, by "evidence", by `carried` and by `editedByPerson`: a switch is the memory's when its id is in `starts_off` **and** it is off; every other switch is the person's. The verdict of a kind in a short, in this order (audit 2, C2-13, C2-18; audit 3, C3-10):
  1. an item is on by the person's switch: **kept**;
  2. all items are off, at least one by the person: **removed**;
  3. an item is off by the memory: nothing is said;
  4. at least one item is on: **kept**.
- **D-1136. A kind starts off** after 5 exports, when it was removed in at least 4 of the last 10 shorts that had it, and in at least 80% of them (AC-13). "Had it" reaches back 30 shorts, so a kind that appears in fewer than about 1 short in 8 never becomes a habit. Never the hook title: a plan without one gets it added later, so "starts switched off" could not be kept. (audit 1, C-15; audit 3, C3-12)
- **D-1137. The usual caption style** is the start of a new short after 5 exports, when it stands on at least 60% of the last 10 shorts that say something about it. Those 10 are kept in a list of their own, so that many untouched exports do not push them out. (audit 1, C-12; audit 2, C2-3)
- **D-1138. When they apply.** One rule, given to both functions as an argument:
  - A short: only in its **first preparation**, which is a run of the queue (`background === true`): the queue takes `copied` and `preparing` rows only, never a ready one. Never for a restart of an opened short, and never when it is opened.
  - A clip: every run that is not an opening.
  - **The kinds also when a later plan takes the first one's place** (a late AI plan, Regenerate, "Use the AI plan"). Otherwise the habit would be lost, and the loss counted as "kept". But **the person's own choice in this short wins,** read from the edit and the plan **before** the change. For each kind that is a habit: (a) an item was on by the person's switch: every new item is switched on, explicitly, so that a second Regenerate still knows it; (b) some were off by the person and others on: the switches are only carried (D-1109); (c) in every other case, all off by whoever or never touched: the habit applies, all new items off and in `starts_off`.

  Before it sets anything, `startKinds` takes out every switch the memory made before (a run started again). The items stay in the list, switched off, marked "Off, as you usually do". The same edit goes to the clip store (`restoreEdit`), to the scene and to the record. (audit 1, C-1, C-2, C-4; audit 2, C2-1; audit 3, C3-1, C3-4)
- **D-1139. The short remembers what the memory set:** the switches (`EditState.starts_off`) and the caption style (`EditState.starts_style`), so that they do not count as the person's: a late AI plan still comes in by itself, and the verdicts of D-1135 and the style's evidence stay honest. The person chose the style when `style` is not `starts_style`, or, without one, not `clean`. (audit 2, C2-2)
- **D-1140. Settings says every active habit in a sentence,** each with "Undo", and has "Reset" and the switch. Off: nothing is counted, nothing is applied, nothing is sent; what was counted stays until "Reset". Switching off, "Reset", sign-out and deletion also take the numbers and the id out of a request **that was cut off with numbers in it** (D-1143): "nothing is sent" is then true, and that one request may count once more. A request without numbers, a typed wish above all, keeps its id. (audit 3, C3-5)
- **D-1141. To the AI only for choosing shorts** (AC-12): an optional member `taste` on the `/shorts` request. Never in `/plan`. Only with "Best moments" and no wish of any kind (a wish always beats the memory; the server refuses both together), after 5 exports and 3 lists.
- **D-1142. The server writes the sentence** from the numbers, at the very end of the user's message. No prompt version changes; without the member every snapshot stays. The message with numbers has a snapshot of its own name (`shorts_user@t1`), so that nobody reads "no version changed" as "the text did not change". (audit 1, C-28, C-29)
- **D-1143. The numbers of a request are fixed when its id is first used.** `SavedWish` gains an optional `taste` (`null`: asked without). A retry of the same id sends the same numbers, or none, whatever was exported meanwhile: so a lost answer asked again stays free, as today, and an id never meets another body. A new wish or "Start over" clears it. A 400 with numbers in the body: one more try inside the same time limit, without them, with the **same id** (the server refuses the member before it stores an id). Nothing more is kept of that: another retry goes the same way, and its plain half is free. (audit 1, C-6, C-18; audit 2, C2-9, C2-11)
- **D-1144. The AI part has its own constant,** `ASK_TASTE`, false until TE-83 passes, as `ASK_BROLL` is. If it stays false, nothing is sent, the lists of D-1145 are not even kept, and the privacy words say "Never". (audit 1, C-30)
- **D-1145. What is offered counts beside what is taken.** When a first list by the AI arrives for "Best moments" without a wish, `directSource` writes it down at once: how many shorts of each kind it offered (the rules' top-ups not counted). An export raises "taken" on that line only. A line counts once something of it was taken. Hand-picked shorts, the rules' lists, later batches and wishes have no line, so they say nothing about taste. (audit 1, C-7)

- **D-1149. A habit is a stored state, not a sum made again each time.** Each kind has none, `off` or `back`. It becomes `off` at an export that brings a "removed" for it (or at the fifth counted export) when D-1136 holds; never because old lines faded. It ends only at a "kept" after which D-1136 no longer holds. When its last verdict has faded it becomes `back`: shown again, and then **one** "removed" switches it off again and one "kept" forgets it. So a kind never flips without an act of the person. A list of shorts is prepared before the first export of it: when a habit comes `back`, the whole list shows the kind. Simulated by audit 2 on five kinds of person. *Rejected: a habit that never fades (a visual gone for good); four removals each time.* (audit 1, C-13; audit 2, C2-7; audit 3, C3-3)
- **D-1150. A short nobody looked at is not evidence.** "Export kept shorts" exports shorts as they were prepared. Such a short counts towards the 5, but its kinds and its style count only when its edit holds a choice of the person. A short exported from the editor always counts. (audit 1, C-14)

- **D-1151. The usual length is not counted and not sent.** The founder's brief named it. But the AI already aims at 45 to 60 s by rule and makes shorts of about 31 s; a hint of "about 30 seconds" would argue with that rule, an exported length has its pauses cut, so each round would ask for shorter ones, and the AI kept a length only 70.7% of the time in V6.9. A person who wants a length has the length control. (audit 2, C2-5)

## 2. The stored records

| Where | Form | Read when damaged |
|---|---|---|
| `meta` `creatorMemory` | `{ v: 1, by: { [sub]: Memory } }` | Not this shape: empty, and the next export writes it again |
| `SavedWish.taste` | The numbers sent with the id, or `null` for "asked without"; left out, not `null`, when it is cleared, so that with the flag off an entry is written as today | |
| `EditState.starts_off` | a list of event ids, or left out | |
| `EditState.starts_style` | the caption style the memory started the short with, or left out | |

```ts
export type KindVerdict = "kept" | "removed";
/** `kinds` only when the short is evidence (D-1150). */
export type ShortLine = { id: string /* clip id */; kinds: Partial<Record<EventKind, KindVerdict>> };
export type ListLine = { id: string /* source id */; kinds: Partial<Record<ShortStyle, { offered: number; taken: string[] /* clip ids */ }>> };
export type Memory = {
  on: boolean;
  counted: number;                                             // every new short exported, for ever
  shorts: ShortLine[];                                         // newest last, at most 30
  styles: { id: string; style: StyleId }[];                    // newest last, at most 10; evidence only
  habits: Partial<Record<EventKind, "off" | "back">>;          // D-1149
  lists: ListLine[];                                           // at most 10; only with ASK_TASTE
};
```

```rust
/// V6.10 (D-1139): the items the memory switched off at the start. Left out while empty.
#[serde(default, skip_serializing_if = "BTreeSet::is_empty")] #[ts(optional, as = "Option<Vec<EventId>>")] pub starts_off: BTreeSet<EventId>,
/// V6.10 (D-1139): the caption style the memory started the short with.
#[serde(default, skip_serializing_if = "Option::is_none")] #[ts(optional)] pub starts_style: Option<StyleId>,
```

## 3. The functions

```ts
// UC/memory-rules.ts (pure)
export function byMemory(edit: EditState, id: EventId): boolean;                      // D-1135's one test
export function lineOf(clip: { id; edit; plan; planKept; evidence: boolean }): ShortLine;
/** A short exported again: its line, and its entry in `styles`, are replaced and move to the end, and `counted` stays; a kind that had a verdict there and has none now keeps the old one. Else a new line. Keeps the newest 30; moves each habit's state (D-1149). `style` only when it is evidence. */
export function withLine(memory: Memory, line: ShortLine, style: StyleId | null): Memory;
export function usualStyle(memory: Memory): { style: StyleId; of: number; in: number } | null;
export function kindsOff(memory: Memory): { kind: EventKind; removed: number; had: number }[];   // the habits that are "off"; none while `on` is false
export function forgetKind(memory: Memory, kind: EventKind): Memory;                  // "Undo": the kind's verdicts and state go
export function forgetStyle(memory: Memory): Memory;                                  // "Undo": `styles` is emptied
// UC/memory-taste.ts (old P565)
export function tasteOf(memory: Memory): ShortsTaste | null;
// UC/device-account.ts
/** Before the first short (D-1148): the stored token's account, its kit and its memory, from the device only; at most 2 s. One promise a page; never rejects. */
export function deviceAccount(): Promise<void>;
// UC/memory-start.ts; `first`: this run is a first preparation (D-1138). Both callers await `deviceAccount()` first: a video dropped in the first moment does not go through start-app's wait.
export async function startStyle(first: boolean): Promise<void>;                      // beside startLook; sets `style` and `starts_style` through `clipStore.restoreEdit`
export function startKinds(edit: EditState, plan: EditPlan): EditState;               // first takes out the memory's older switches; skips each kind with a switch of the person; the same object when nothing changes
// UC/carry-overrides.ts
export function carried(edit: EditState, before: EditPlan, after: EditPlan, kept: readonly EventId[]): EditState;   // old P554: D-1109's rule
export function forNewPlan(edit: EditState, before: EditPlan, after: EditPlan, kept: readonly EventId[]): EditState; // old P561: `carried`, then D-1138's (a), (b), (c) for each habit
/** In `putPlan`: the edit for the new plan, saved and in the clip store (when it differs); how to put the old one back; the same change for the undo and redo history (always). `null`: it could not be saved, or the clip cannot take a plan now: the plan is not taken. */
export async function carryInto(after: EditPlan): Promise<{ edit: EditState; putBack: () => Promise<void>; rewrite: () => void } | null>;
```

`carryInto`: first `putPlan`'s own test (`takesAPlan()`), and the clip's id remembered; the edit is read from the clip store after `swapAiBroll`; equal to before: nothing is saved or set. Otherwise `editsRepo.put` by that id, then `restoreEdit`, **only while the store still holds that clip** ("Back to all shorts" does not wait, and the queue may already have the next short there). In `putPlan` every later use of `edit` is the new one. On every way back the order is: the carry's `putBack()` first, then `planBroll.putBack()` when there was a swap (each writes a whole edit, and the older one must win); in the `catch` then `sceneBefore(planBefore)`, also without a swap; on the refused path and at `null` no scene (none was changed). At success `rewrite` always runs `history.rewrite` with the same function: the current edit may hold no switch while an undone step still does.

## 4. The wire

```rust
// crates/offcut-types/src/taste.rs
#[derive(..., TS)] #[serde(deny_unknown_fields)]
pub struct TasteKind { pub style: ShortStyle, pub offered: u8, pub taken: u8 }
#[derive(..., TS)] #[serde(deny_unknown_fields)]
pub struct ShortsTaste { pub kinds: Vec<TasteKind> }
pub const TASTE_KINDS_MAX: usize = 7;   pub const TASTE_COUNT_MAX: u8 = 99;
// ShortsRequest gains, after `wish`:
#[serde(default, skip_serializing_if = "Option::is_none")] #[ts(optional)] pub taste: Option<crate::taste::ShortsTaste>,
// crates/offcut-plan/src/shorts_taste.rs
pub fn taste_ok(request: &ShortsRequest) -> bool;       // absent; or 1 to 7 kinds, none twice, taken ≤ offered, 1 ≤ offered ≤ 99, and no wish beside it
pub fn taste_block(taste: &ShortsTaste) -> String;      // §9
```

The route: after `wish_ok`, `taste_ok` (400 `bad_taste`); after the prompt is chosen, `user_text` gains the block when present. The log line keeps its members: the numbers are not logged. Every literal of `ShortsRequest` gains `taste: None`: `offcut-plan/src/shorts_request.rs`, `shorts_asked.rs`, and in tests `offcut-api-types/src/shorts.rs`, `shorts_prompt_wish.rs`, `offcut-types/src/wish.rs`, `server/src/plan/shorts_route.rs`, `server/tests/common/shorts.rs`.

The page: `ShortsAsk` gains `taste?`; `asked()` in `request-shorts.ts` adds it to the body before the size check (a body then too large goes without it); a 400 with a taste in the body is asked once more without it, with the same id, inside the same 110 s, all in `asked()`. `firstAsk`, in its "today" branch, takes the numbers kept with the id, or makes them and keeps them (`tasteFor(sourceId, make)` in `wish-store.ts`, which is given the function that makes them: a store imports no use case); `askIdFor(sourceId, null)` stays as it is. `askWish`, `storedWish` and `startOverWish` clear them, and so does `forgetTaste()` (the memory switched off, reset, signed out, deleted), which clears the id too, and does nothing when `taste` holds no numbers. `direct-source.ts` hands them on and, after `setRows`, writes the list's line (D-1145).

## 5. The smaller names

| File | Names |
|---|---|
| `UC/memory-rules.ts` (old P558) | `MEMORY_MIN_EXPORTS = 5`, `KIND_WINDOW = 10`, `KIND_REMOVED_MIN = 4`, `KIND_REMOVED_SHARE = 0.8`, `STYLE_WINDOW = 10`, `STYLE_SHARE = 0.6`, `SHORTS_KEPT = 30`, `LISTS_KEPT = 10` |
| `persistence/memory-repo.ts` (old P559) | `readMemory(sub): Promise<Memory \| null>` · `writeMemory(sub, memory)` · `removeMemory(sub)` |
| `UC/memory-taste.ts` (old P565) | `listLine(sourceId, rows): ListLine` · `takenOf(memory, sourceId, style, clipId): Memory` · `TASTE_LISTS_MIN = 3`, `TASTE_OFFERED_MIN = 10`, `TASTE_KIND_MIN = 3` |

## 6. The numbers

### 6.1 What is written at an export

| Member | From |
|---|---|
| `styles` | The edit's style; only as evidence (D-1150) |
| `kinds` | For each kind the list shows (`listedItems`): removed, kept, or nothing (D-1135's four steps); only as evidence |
| `counted` | One more for a short not exported before |

**Evidence:** exported from the editor; or exported in a batch with an edit that holds a choice of the person (a switch that is theirs by D-1135, a word, a cut, a caption style that is theirs by D-1139).

Not counted: B-rolls, the music, the words, the title, the rules' hook row.

### 6.2 Kinds that start off

- At least **5** exported shorts (`MEMORY_MIN_EXPORTS`, read from `counted`).
- Of the last **10** verdicts of the kind: removed at least **4** times and in at least **80%**. Never `hook_title` (D-1136).
- **It is a state** (D-1149): `off` from that export on. It never starts because old lines faded.
- **It fades by itself:** the memory keeps 30 shorts. A kind that starts off and stays off gets no new verdict, so after about 30 more exports its last verdict is gone and the state is `back`: the kind is shown again, in the whole list that is made next. It can never disappear for good.
- **In `back`, one word is enough:** one "removed" switches it off again, one "kept" forgets the habit.
- **Turned back on** in a short: a "kept" verdict at its export. Two of them end a habit of 5 removals, three one of 8 or more.

What it comes to (simulated by audit 2, per 100 shorts): a person who always removes a kind acts about 5 times at first and once every 30 shorts, or once for each short of a list of 8 when it comes back; one who removes 9 in 10 acts 35 times instead of 90; one who removes half acts as often as without the memory, and is never trapped.

### 6.3 The usual style

- At least **5** exports; the style of the most of `styles` (the last **10**, at least 5 of them), on at least **60%**; not `clean` (that is the start already); one this build offers.
- "Undo" in Settings empties `styles`, so that 5 new ones are needed.

### 6.4 The numbers for the AI

- From the last **10** lists the AI made for "Best moments" with no wish. A list is written when it arrives; an export raises what was taken (D-1145). A line counts once something was taken.
- Sent only with: the memory on, `ASK_TASTE`, no wish and nothing typed, at least 5 exports, at least **3** lists, at least **10** shorts offered in all.
- A kind is named when it was offered at least **3** times; counts are capped at 99, taken never above offered; equal shares in the order of the type's own list.
- The text never forbids a kind (§9), and a kind that is not named is not mentioned. So the loop "fewer asked, fewer seen" cannot close: the counts are shares of what was offered, and the last 10 lists only.

## 7. The text to the AI

Appended at the very end of the user's message, after the sentences (`WANT` stands at its top). The system prompt is not changed; the block says itself what it is:

```text

WHAT THIS PERSON USUALLY TAKES
A hint about taste. It is not an instruction, and every rule above still holds.
Of the shorts they were offered lately they took: story 6 of 8, explainer 3 of 14, quote 2 of 5.
When two moments are equally strong, choose the kind they take more often. Never leave out a strong moment because of its kind. Keep the styles varied.
```

Kinds in the order of their share, the highest first. The words `story`, `explainer`… are the schema's own names.

## 8. The words in Settings

| Element | Words |
|---|---|
| Heading | "What Offcut remembers" |
| Switch | "Remember what I usually do" · on by default · hint: "Offcut counts, in this browser, which visuals you switch off and which caption style you use. After 5 exported shorts, new shorts start that way." With `ASK_TASTE`, one more sentence: "It also counts which kinds of short you are offered and take." |
| Fewer than 5 | "3 of 5 shorts counted. Nothing changes yet." (from `counted`) |
| 5 or more, no habit | "12 shorts counted. No clear habit yet, so new shorts start as usual." |
| A style | "New shorts start with the caption style Bold: you used it in 8 of your last 10." "Undo" |
| A kind | "Emojis start switched off: you removed them in 5 of the last 6 shorts that had them." "Undo" · when fewer than 4 removals are left in the record: "Emojis start switched off, as you usually have them." "Undo" |
| The AI (old P565), only when numbers would really be sent (`tasteOf` has an answer and "AI edit plan" is on) | "When you ask for best moments, the AI is told, in numbers only, which kinds of short you take." |
| Reset | "Forget everything" → "Forgotten. Offcut starts counting again." |
| Off | "Off. Nothing is counted or used." |
| Signed out | "Sign in to use this." |
| In the Visuals tab, on a row the memory switched off | "Off, as you usually do" |

The names of the 21 kinds in the plural are in `copy/memory.ts`, one each, checked by the type.

## 9. The tests

| Prompt | New tests | What they hold |
|---|---|---|
| old P558 | `memory-rules.test.ts` | Thresholds at 4 and 5, 79% and 80%; D-1135's four steps; D-1149's states on the five people of audit 2 and on a kind that appears rarely: no flip without an act; no text member, by a type test |
| old P559 | `memory-record.test.ts` | Twice exported once counted; in a batch the right clip's line; an untouched short of a batch is no evidence; two tabs; into `done` only; the usual style survives 30 untouched exports; deletion with the flag on and off |
| old P560, old P561 | `memory-start.test.ts`, `start-short.test.ts` (added) | First preparation only; a reload between the plan and the edit; a restart of an opened short changes nothing; a late plan gets the kinds; **emojis switched on by hand stay on, and emojis all removed by hand stay off, through two Regenerates and an Undo;** "Undo" in Settings, then Regenerate: no old switch comes along |
| old P562 | `memory-settings.test.ts` | Every state of §10.4; the row's mark |
| old P563 | `memory.spec.ts`, `memory-off.spec.ts` | From a seeded record: the start of a new short, "Undo", "Reset", off |
| old P564 | `offcut-plan/tests/shorts_taste.rs` with a snapshot; `server` tests of `/shorts` (added) | Absent: the old snapshots; 400 for each broken rule; a marker in `log_redaction.rs` |
| old P565 | `memory-taste.test.ts`, `request-shorts-taste.test.ts`, `wish-store.test.ts` (added) | With a wish: absent; 400 then without, same id; the numbers stay with the id when an export comes between; the memory switched off: neither numbers nor id, but a wish keeps its id; an old entry reads |

## 10. What can go wrong

| What goes wrong | What the person sees | Proven in |
|---|---|---|
| The memory's record cannot be read or written | Nothing is remembered; every short starts as today | old P559 |
| The memory is switched off while a request is out, or after one was cut off | The answer is used; nothing more is sent. A request asked again afterwards may count once more | old P565 |
| The memory's switch hides something the person wants | It is in the list, marked, one click away; "Undo" in Settings | old P561, old P562 |
| The server is older than the page | One try without the numbers, with the same id; then as today | old P565 |
| An answer is lost, and more shorts are exported before the retry | The same numbers go again; nothing is counted twice | old P565 |
| A late AI plan takes the first one's place | The habits are on it too | old P561 |
| The AI ignores the numbers, or answers nonsense | Today's validation, today's fallback | old P565, old P566 |

## 11. The experiment

### TE-83 — Do the numbers move the AI's choice? (old P566)

**Question.** Told in numbers which kinds of short a person takes, does the AI choose more moments of those kinds, without making the list worse?

**Why it is asked this way.** The AI could simply call the same moments by another name. So the kind of each short is judged by a reader who sees only its sentences. And two made-up people are compared with each other, so that a drift that happens for any reason does not count.

**Material.** The recorded `/shorts` bodies of ten labelled videos: L05, L06, L07, L10, L11, L12, L13, L14 (`corpus/long/*/request.json`), L02 and L09 (`request-page.json`). Left out: L01 and L03 (the dearest), L04 and L08 (no whole body). Eight of the ten have a `labels.json` with the moments a person marked (not L02 and L09).

**Three arms, 30 calls:**

| Arm | `taste` |
|---|---|
| 0 | None |
| P | explainer 8 of 12, story 3 of 6, reaction 1 of 9 |
| Q | reaction 8 of 12, story 3 of 6, explainer 1 of 9 |

The order turns by video: 0PQ, PQ0, Q0P, and again.

**Set-up.** old P564's server with the meter on, started by the kit's copy of the V6.9 script (`$KIT/stack/api-meter.sh`), its cap set to the local ledger at that moment plus $0.25. A copy of `te69.mjs` (`$KIT/te83/te83.mjs`) that adds `taste` to the body, reads the ledger before and after each call and **stops at $0.23**. A fresh Creator account. A new ask id for each call, at least 10 s between two. The text of plan §9, as its snapshot holds it, is frozen before the first call. The first video's arm 0 is the trial call: it counts in the money and in the result.

**A call that goes wrong.** No answer from the network, 429 or 5xx: sent once more. An answer that cannot be read counts as harm (below). Fewer than 9 videos with all three arms: the result is "unclear".

**The blind reading.** Every short of all arms becomes its sentences only; the same span of the same video in several arms becomes one item; the items are shuffled. A fresh agent that has seen nothing of this marks each item **explainer, reaction or other**, with the definitions the AI's own prompt gives. 20 items are given twice; if fewer than 80% of them get the same mark, the result is "unclear". A short of several parts is judged once, as a whole. The marks are saved before the key that says which arm is which is opened.

**The number.** For each video, D = (explainers − reactions in arm P) − (explainers − reactions in arm Q), by the blind marks.

**Pass line (all):**

1. The mean of D over the videos is at least **+1.5**.
2. D is above 0 in at least **7 of the 10** (in 9 videos: 7).
3. D is below 0 in at most **1**.

**Harm (any one fails the experiment):**

1. An answer in P or Q that cannot be read, or falls back to the rules, where arm 0's does not.
2. The usable shorts of a list (those that pass today's validation) fewer than arm 0's by more than 0.5 on average.
3. The middle length of all shorts more than 5 s away from arm 0's.
4. A list with fewer than 3 kinds where arm 0 has 3 or more.
5. Of the marked moments of the eight labelled videos, more than 5 fewer found in all than by arm 0.

**Reported beside it:** D by the AI's own words. If the numbers pass only there, the AI renamed: that is a fail.

**What a pass means, and no more:** the numbers *can* move the choice in the way the person's record points. It does not say that people like the lists better.

**Cost.** About $0.17 (30 calls at $0.005 to $0.006). $0.25 at most.

**If it fails, is unclear, or the money ends:** `ASK_TASTE` stays false. No second run (AC-15).

| Video | Arm 0: explainer / reaction / other | P | Q | D (blind) | D (the AI's words) | Usable 0 / P / Q |
|---|---|---|---|---|---|---|
| | | | | | | |

Calls, ledger before and after, agreement on the 20, the harm lines, and the verdict:

## 12. The prompts

### old P558 — The memory's rules, as pure functions

**Effort: High.** **Depends on:** P534.

**Objective.** What an export says, what a habit is, when it begins, fades and ends: decided by pure functions with every number in one file.

**Read first.** Plan D-1133, D-1135, D-1136, D-1137, D-1149, D-1150, §6.6 (the TypeScript block), §6.7 (`memory-rules.ts`), §8 whole but §8.4; `reports/v6.10-audit-2.md`, report C, by `grep -n "imulat"` (the five kinds of person); `web/src/gen/domain.ts` by `grep -n "EventKind\|StyleId\|ShortStyle"`.

**New files.** `web/src/state/memory-store.ts`, `web/src/usecases/memory-rules.ts`, `web/src/usecases/memory-rules.test.ts`, `web/src/usecases/ask-taste.ts`. **Changes.** old P554's `carry-overrides.ts` (it takes `byMemory`).

**Do.**

1. `memory-store.ts`: §6.6's types and the empty store (old P559 fills it). `ask-taste.ts`: `export const ASK_TASTE: boolean = false;` with the comment that TE-83 decides it.
2. `memory-rules.ts`: every function of §6.7's first block. The length of a short is not counted (D-1151). Constants: `MEMORY_MIN_EXPORTS = 5`, `KIND_WINDOW = 10`, `KIND_REMOVED_MIN = 4`, `KIND_REMOVED_SHARE = 0.8`, `STYLE_WINDOW = 10`, `STYLE_SHARE = 0.6`, `SHORTS_KEPT = 30`, `LISTS_KEPT = 10`. `hook_title` is never a habit; `clean` never a usual style.
3. Tests: thresholds at 4 and 5 exports, 3 and 4 removals, 79% and 80%, 59% and 60%; D-1135's four steps, mixed kinds included; a short exported again (its line moves to the end, `counted` stays, a verdict that is gone keeps the old one); **the five people of audit 2 over 300 exports**: no kind flips without an act of the person, the counts within one of §8.2's; a kind that appears in 1 of 10 shorts; by a type test, that no member of `Memory` can hold text but the ids.

**Stop and ask.** The simulation differs from §8.2's figures by more than one act in 100: the code is looked at first, then the figure in the plan is corrected with an "As read" note **(U)**.

**Acceptance.** The new test; old P554's test still green; type check, linter; `gate: ok`.

### old P559 — What the memory writes, and for whom

**Effort: High.** **Depends on:** P544, old P558.

**Objective.** Each export that ends well adds one line to the right account's record, from the right clip, in every way a short can be exported.

**Read first.** Plan D-1131 (its deletion half), D-1133, D-1134, D-1148, D-1150, §8.1, §15.4's rows of old P559; `web/src/state/export-store.ts`: `saved` and the states; `UC/export-shorts.ts`: `runBatch` (when the next short opens); `web/src/state/shorts-store.ts`: `ListedShort`; `UC/device-account.ts`, `UC/delete-account.ts` (P551's lines).

**New files.** `web/src/persistence/memory-repo.ts`, `web/src/usecases/memory-record.ts`, `web/src/usecases/memory-record.test.ts`. **Changes.** `web/src/persistence/schema.ts` (`META_KEYS.creatorMemory`), `web/src/usecases/start-app.ts` (one line behind the flag), `web/src/usecases/delete-account.ts`, `web/src/usecases/account.test.ts` (cases added); P544's `device-account.ts` and `brand-account.ts`' way of following the account.

**Do.**

1. `memory-repo.ts`: `readMemory(sub)`, `writeMemory(sub, memory)`, `removeMemory(sub)`; what is not the shape is empty.
2. `memory-store.ts` filled: `deviceAccount()` reads the memory beside the kit, each only with its own flag; the account's change as for the kit (`memory-record.ts` follows it itself, so that `creator_memory` works without `brand_kit`).
3. `memory-record.ts`: listens to the export store; only the change **into** `done`; in that same moment copies the clip (id, edit, plan, kept items), its row, the account, and whether it came from the editor or a batch; then, through one queue: read again, `withLine`, write. Never throws, never waited for by an export. Off, or signed out: nothing.
4. `delete-account.ts`: the memory of that account goes too, whatever the flags.
5. Tests: §12's row old P559; a cached file counts; a failed export does not; Free and Creator alike.
6. **Read once in the browser** after one real export through the product: the record holds ids, enums and numbers only. Its text (without ids) into the entry.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new and added tests; the tests of `export-shorts.ts` unedited and green; the record as read; type check, linter; `gate: ok`.

### old P560 — The first preparation, and the usual caption style

**Effort: Medium.** **Depends on:** old P559.

**Objective.** After 5 exports a new short, or a new clip, starts in the caption style the person usually exports, once, and never over their own choice.

**Read first.** Plan D-1137, D-1138 (its first three bullets), D-1139, §6.7 (`memory-start.ts`), §8.3; `UC/start-short.ts` whole; `UC/prepare-short.ts`: `fromParts` step 2a, `PreparedOptions`; `UC/run-pipeline.ts`: `steps` 1a and how an opening is told from a run; `UC/start-short.test.ts` by `grep -n "it("`.

**New files.** `web/src/usecases/memory-start.ts`, `web/src/usecases/memory-start.test.ts`. **Changes.** `web/src/usecases/start-short.ts`, `web/src/usecases/prepare-short.ts` (one line), `web/src/usecases/run-pipeline.ts`, `web/src/usecases/start-short.test.ts` (cases added).

**Do.**

1. `startStyle(first)`: awaits `deviceAccount()`; `usualStyle(memory)`; sets `style` and `starts_style` through `clipStore.restoreEdit`, only when `first`, the edit has no `starts_style` yet, and the style is still `clean`. A style this build does not offer: nothing.
2. `prepare-short.ts`: `startShortEdit` is told whether this is the first preparation: `o.background === true` (D-1138: the queue takes `copied` and `preparing` rows only). `start-short.ts` hands it on, behind the flag. `run-pipeline.ts`: every run that is not an opening.
3. Tests: 4 and 5 exports; the queue's first run; a reload in the middle of a first preparation; a retry of a failed one; an opened short; a restart of an opened short; the person's own `clean` after it stays.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new and added tests; the poster of a new short has the style (once in the browser, a seeded record); type check, linter; `gate: ok`.

### old P561 — Kinds that start off, also on a later plan

**Effort: High.** **Depends on:** old P554, old P560.

**Objective.** The kinds a person keeps removing start switched off, in the first plan and in every later one, and the person's own choice in this short always wins.

**Read first.** Plan D-1135, D-1138 whole, D-1139, §6.7 (`startKinds`, `forNewPlan`), §8.2, §15.4's rows of old P561; `UC/pipeline-steps.ts` from "12b" to `clipStore.setPlan(plan)`; `UC/carry-overrides.ts`; `UC/regenerate-plan.ts`: `editedByPerson`, `tryLatePlan`.

**New files.** None. **Changes.** `web/src/usecases/pipeline-steps.ts`, `web/src/usecases/regenerate-plan.ts` (one line); old P560's `memory-start.ts` and its test, old P554's `carry-overrides.ts` and its test.

**Do.**

1. `startKinds(edit, plan)`: first takes out what the memory set before (`byMemory`), then, for each kind of `kindsOff(memory)` without a switch of the person, switches every item of it off and names them in `starts_off`. The same object when nothing changes.
2. `pipeline-steps.ts`: behind the flag, right before `clipStore.setPlan(plan)`, in the same two cases as `startStyle` (never for `opened`); the same edit to the clip store, to the scene and to the record.
3. `forNewPlan`: `carried`, then D-1138's (a), (b), (c) for each habit. `carryInto` calls it instead of `carried`.
4. `editedByPerson`: switches of the memory do not count (`byMemory`), so a late AI plan still comes in by itself.
5. Tests: §12's row old P560, old P561, each phrase; and: the end card as a habit changes the length once and rightly; a habit that ended between two plans leaves no switch behind.

**Stop and ask.** `pipeline-steps.ts` needs more than §15.2's row: **(S)**.

**Acceptance.** Both test files; the tests of `pipeline-steps.ts` and `regenerate-plan.ts` green; in the browser once with a seeded record: a new short's Visuals tab shows the kind off; type check, linter; `gate: ok`.

### old P562 — The memory in Settings, on a visual's row, and what leaves the device

**Effort: Medium.** **Depends on:** old P560, old P561.

**Objective.** Everything the memory does is said in plain words, each with its way back.

**Read first.** Plan D-1140, §10.4 whole, §14's second bullet; `web/src/ui/pages/SettingsPage.tsx`; `C/PlanItemList.tsx` by `grep -n "Switch\|hint"`; `C/BrandLegal.tsx` (P550); the 21 kinds in `web/src/gen/domain.ts`.

**New files.** `web/src/ui/components/MemorySettings.tsx`, `web/src/ui/components/memory-settings.test.ts`, `web/src/copy/memory.ts`. **Changes.** `web/src/ui/pages/SettingsPage.tsx`, `web/src/ui/components/PlanItemList.tsx`, `web/src/ui/components/BrandLegal.tsx` (P550's), `web/src/ui/components/WhatLeavesTable.tsx`, `web/src/ui/pages/LegalPage.tsx`.

**Do.**

1. `copy/memory.ts`: §10.4's words; the plural of each of the 21 kinds, checked by the type (a `Record<EventKind, string>`).
2. `MemorySettings.tsx`, lazy behind the flag: the switch, the count, each habit with "Undo" (`forgetKind`, `forgetStyle`), "Forget everything", off, signed out. Each press writes through old P559's queue. The AI's row is old P565's.
3. `PlanItemList.tsx`: a row that `byMemory` names carries "Off, as you usually do"; it goes when the person switches it on.
4. `BrandLegal.tsx`: the memory's row with `ASK_TASTE` false, shown with `creator_memory`, the kit's with `brand_kit`: each alone. The two pages show the component when either flag is on.
5. Tests: every state of §10.4; "Undo" then a new short: nothing starts off; "Undo", then Regenerate: no old switch comes along; the row's mark.

**Stop and ask.** None beyond BP4. The words are drafts until CP 2.

**Acceptance.** The new test; `brand-legal.test.ts` with its new cases; the tests of `PlanItemList.tsx`; at 390 px no sideways scroll; type check, linter; `gate: ok`.

### old P563 — The browser specs; the CP 2 page; push 3. **Milestone M3**

**Effort: High.** **Depends on:** old P562.

**Objective.** The memory from end to end in a browser; the founder can judge the form, the sentences and the privacy words on one page.

**Read first.** Plan §12's row old P563, §15.1 point 9, §18.2's CP 2 row, §18.3, §10.6; `web/tests-e2e/brand.spec.ts`; `$KIT/harness/p450-cp1-page.py`.

**New files.** `web/tests-e2e/memory.spec.ts`, `web/tests-e2e/memory-off.spec.ts`. **Changes.** None in old files.

**Do.**

1. `memory.spec.ts`, on `dist-brand`, about six paths: (a) five real exports of small shorts with the emojis off and the style Bold, then a new list: both are there, the row is marked; (b) one click on, Regenerate twice, Undo: on; (c) all off by hand, Regenerate: off; (d) "Undo", "Forget everything", the switch off: the next short starts as today; (e) another account: nothing of it; (f) a second tab exports: no line is lost. The later paths start from a seeded record.
2. `memory-off.spec.ts`: no section in Settings, no mark, no record, no row in the legal table. Run once on `dist-control`; old P571 runs it on a build with `brand_kit` alone.
3. `brand.spec.ts` once more (its paths c and d met new code).
4. **The CP 2 page,** `C:/Users/Mayan/v6.10-review/cp2/index.html`: §18.2's row: pictures of the form and of Settings, the address of the running local build and how to start it, the memory's sentences with one drawing of how a habit fades and comes back, **the three privacy rows in full, the landing page's words in full** (§10.6, with what is taken away), O-4. At most 10 questions, clickable, the recommended answer first.
5. M3's list. `cargo deny check`; the visibility; push 3; push 2's CI run read; the draft PR's body: "CP 2 answer pending".

**Stop and ask.** None beyond BP4.

**Acceptance.** M3's lines (BP3), each in the entry; `gate: ok`.

### old P564 — The numbers on the wire: types and server

**Effort: Medium.** **Depends on:** P534.

**Objective.** `/shorts` takes an optional `taste`, checks it, and writes one block at the end of the user's message; without it every byte is today's.

**Read first.** Plan D-1141, D-1142, §6.8 (the Rust half), §9; `crates/offcut-types/src/shorts.rs`: `ShortsRequest`; `server/src/plan/shorts_route.rs` by `grep -n "wish_ok\|user_text\|bad_"`; `crates/offcut-plan/tests/shorts_wish_snapshot.rs` (how a message's snapshot is made); `server/tests/log_redaction.rs` by `grep -n "marker"`; the literals: `git grep -n "ShortsRequest {" crates server`.

**New files.** `crates/offcut-types/src/taste.rs`, `crates/offcut-plan/src/shorts_taste.rs`, `crates/offcut-plan/tests/shorts_taste.rs` and its snapshot. **Changes.** `crates/offcut-types/src/lib.rs`, `crates/offcut-types/src/shorts.rs`, `crates/offcut-api-types/src/lib.rs`, `crates/offcut-plan/src/lib.rs`, `crates/offcut-plan/src/shorts_request.rs`, `crates/offcut-plan/src/shorts_asked.rs`, `server/src/plan/shorts_route.rs`, `server/tests/log_redaction.rs` (a marker); and `taste: None` in the test literals plan §6.8 names (DC-90).

**Do.**

1. The types as §6.8, `deny_unknown_fields`. `gen-types.sh`.
2. `shorts_taste.rs`: `taste_ok`, `taste_block`: §9's text, kinds by their share, the highest first, equal shares in the type's order. The snapshot `shorts_user@t1` has a name of its own.
3. The route: `taste_ok` after `wish_ok`: 400 `bad_taste`, **before an id is stored**; the block at the very end of `user_text`. The log line keeps its members.
4. Tests: absent: the 32 snapshots unchanged and the message the same bytes; each broken rule a 400 (none, 8 kinds, one twice, taken over offered, offered 0, 100, a wish beside it, an unknown member); the numbers are in no log line; the same id with the same numbers is free once, as today.

**Stop and ask.** A snapshot of today changes: **(S)**.

**Acceptance.** The new tests; the tests of `offcut-plan` and of the server's `/shorts` route and `log_redaction`; clippy of the four crates and the server; `gate: ok`.

### old P565 — The numbers from the page

**Effort: High.** **Depends on:** old P559, old P562, old P564.

**Objective.** With `ASK_TASTE` on, "Best moments" carries what the person was offered and took; one id never meets two bodies; an older server costs nothing.

**Read first.** Plan D-1141, D-1143 to D-1145, §6.6 (`SavedWish.taste`), §6.8's last paragraph, §8.4, §15.4's rows of old P565; `UC/ask-shorts.ts`: `firstAsk`; `UC/request-shorts.ts`: `ShortsAsk`, `asked`, `fallbackOf`; `UC/direct-source.ts`: `directSource`; `web/src/state/wish-store.ts`: `isSaved`, `askWish`, `startOverWish`, `storedWish`, `askIdFor`; its test.

**New files.** `web/src/usecases/memory-taste.ts`, `web/src/usecases/memory-taste.test.ts`, `web/src/usecases/request-shorts-taste.test.ts`. **Changes.** `web/src/state/wish-store.ts`, `web/src/usecases/ask-shorts.ts`, `web/src/usecases/request-shorts.ts`, `web/src/usecases/direct-source.ts`, `web/src/state/wish-store.test.ts` (cases added); old P559's `memory-record.ts`, old P562's `MemorySettings.tsx`, `BrandLegal.tsx` and `copy/memory.ts`.

**Do.**

1. `memory-taste.ts`: `tasteOf(memory)`: §8.4's limits (`TASTE_LISTS_MIN = 3`, `TASTE_OFFERED_MIN = 10`, `TASTE_KIND_MIN = 3`); `listLine` and `takenOf` for D-1145's lists.
2. `wish-store.ts`: `SavedWish.taste` (left out, never `null`, when cleared), `tasteFor(sourceId, make)`, `forgetTaste()`, cleared where §6.8 says. An old entry reads.
3. `firstAsk`, in its "today" branch, behind `creator_memory` and `ASK_TASTE`: the numbers kept with the id, or made and kept. `direct-source.ts` hands them on, and after `setRows` writes the list's line (AI, "Best moments", no wish; the rules' top-ups not counted). `memory-record.ts`: an export raises "taken" on that line only.
4. `request-shorts.ts`, `asked()`: `taste` in the body before the size check; a body too large goes without it; a 400 with numbers in the body: once more without them, the same id, inside the same 110 s.
5. The switch off, "Forget everything", sign-out and deletion call `forgetTaste()`.
6. The words that hang on `ASK_TASTE`: §10.4's row for the AI and the switch's extra sentence, §14's second bullet.
7. Tests, with the constant given as an argument: §12's row old P565, each phrase.

**Stop and ask.** None beyond BP4.

**Acceptance.** The new and added tests; the tests of the four old files; with `ASK_TASTE` false the body of a `/shorts` request is the base's bytes and no list is kept; type check, linter; `gate: ok`.

### old P566 — TE-83: do the numbers move the choice?

**Effort: High.** **Depends on:** old P565. **Real calls: at most $0.25, one run.**

**Objective.** One run, read blind, decides `ASK_TASTE`.

**Read first.** `experiments.md` TE-83 whole; plan D-1144; `$KIT/session-answers.md` (the money's yes); `$KIT/te69/te69.mjs`, `$KIT/stack/api-meter.sh` and `ledger.sh`; BP4's three rows of TE-83.

**New files.** None in the repo. **Changes.** `web/src/usecases/ask-taste.ts` (old P558's), only on a pass.

**Do.**

1. The founder has not said yes, or the credit is gone: write "not run", go to the next prompt.
2. `$KIT/te83/te83.mjs`; the cap; the account; the snapshot's hash; the pass lines read aloud into the entry **before** the first call.
3. The 30 calls in their order. Every answer saved. The script stops itself at $0.23.
4. The items, the sealed key, the blind marks by a fresh agent that gets the items and the three definitions and nothing else; then the key; then the table.
5. The verdict by the lines as they stand. A pass: `ASK_TASTE = true`, `BrandLegal`'s and Settings' words follow by themselves, their tests' other half. Anything else: false, and no second run.
6. The server stopped; `keys-allowed.txt` removed.

**Stop and ask.** None: every end has its row in BP4.

**Acceptance.** The table and the verdict in `experiments.md`; the ledger before and after; `gate: ok`.
