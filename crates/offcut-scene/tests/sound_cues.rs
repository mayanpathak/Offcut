//! V6.7 (D-743, D-744, Prompt 338): the scene's sound cues. Each kind of
//! plan §9, drawn, gives its cue at the instant it is drawn; switched off or
//! not drawn, none. Then the thinning: each gap, the priorities, a list's rows
//! and its card, and a list of six rows.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/model.rs"]
mod model;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::Scene;
use offcut_scene::sound_cues::{
    CUE_MIN_GAP_MS, Candidate, CueRule, DING_GAP_MS, EMOJI, END_CARD, KINETIC_MOMENT, LIST_CARD,
    LIST_GAP_MS, LIST_ROW, NUMBER, OPEN, OPEN_AFTER_MS, POP_SOFT, SAME_SOUND_GAP_MS, STEP,
    STEP_CARD, SWISH, TEXT_CARD, TRANSITION, VERSUS, thin,
};
use offcut_types::{
    CueSound, EmojiId, EmojiPlace, EventId, EventKind, IconId, ItemParams, Look, OutMs, PlanItem,
    SoundCue, StyleId, WordIdx, WordRange,
};

use inputs::INPUTS;
use look::LookInput;
use scenes::Case;

/// A cue as the tests read it: its sound and its instant.
fn heard(cues: &[Candidate]) -> Vec<(CueSound, u32)> {
    cues.iter().map(|c| (c.cue.sound, c.cue.at.get())).collect()
}

fn kept(cues: &[SoundCue]) -> Vec<(CueSound, u32)> {
    cues.iter().map(|c| (c.sound, c.at.get())).collect()
}

/// The program start of word `i` (the identity map).
fn word_start(case: &Case, i: u32) -> u32 {
    case.transcript.words[i as usize].start_ms.get()
}

/// The case's one item's program start.
fn item_start(case: &Case) -> u32 {
    case.plan.items()[0].span.start.get()
}

/// The marks of a list-like item's params: its rows', steps', points', ticks'.
fn marks(params: &ItemParams) -> Vec<u32> {
    let points =
        if let ItemParams::ListBuilder { items, .. } | ItemParams::Checklist { items } = params {
            items
        } else if let ItemParams::StepTracker { steps } = params {
            steps
        } else if let ItemParams::Timeline { points } = params {
            points
        } else {
            panic!("not a list: {params:?}")
        };
    points.iter().map(|point| point.at.get()).collect()
}

/// The look case of `input` and the same with its item switched off: their
/// cues before thinning.
fn on_and_off(input: &LookInput, build: fn(&Case) -> Scene) -> (Case, Vec<Candidate>) {
    let case = look::look_case(input, StyleId::Clean);
    let off = look::switched_off(&case);
    assert_eq!(build(&off).drawn_cues(), [], "{}: switched off", case.name);
    let cues = build(&case).drawn_cues();
    (case, cues)
}

fn plain(case: &Case) -> Scene {
    scenes::build(case, 1080)
}

/// The cue's rule matches the candidate's every number.
fn is(c: &Candidate, rule: CueRule) -> bool {
    c.cue.sound == rule.sound
        && c.cue.align == rule.align
        && c.cue.rel_db == rule.rel_db
        && c.cue.priority == rule.priority
}

#[test]
fn a_card_has_one_cue_at_its_entry_and_none_switched_off() {
    let cards: [(&LookInput, CueRule); 6] = [
        (&look::NUMBER_MOMENT, NUMBER),
        (&look::NUMBER_MOMENT_BAR, NUMBER),
        (&look::QUOTE_CARD, TEXT_CARD),
        (&look::DEFINITION_CARD, TEXT_CARD),
        (&look::VERSUS, VERSUS),
        (&look::KINETIC_MOMENT, KINETIC_MOMENT),
    ];
    for (input, rule) in cards {
        let (case, cues) = on_and_off(input, plain);
        assert_eq!(cues.len(), 1, "{}: {cues:?}", case.name);
        assert!(is(&cues[0], rule), "{}: {cues:?}", case.name);
        assert_eq!(cues[0].cue.at.get(), item_start(&case), "{}", case.name);
        assert_eq!((cues[0].list, cues[0].row), (None, false), "{}", case.name);
    }
}

#[test]
fn a_list_has_its_card_then_a_click_at_each_mark() {
    let lists: [(&LookInput, CueRule, CueRule); 4] = [
        (&look::LIST_BUILDER, LIST_CARD, LIST_ROW),
        (&look::STEP_TRACKER, STEP_CARD, STEP),
        (&look::TIMELINE, STEP_CARD, STEP),
        (&look::CHECKLIST, STEP_CARD, STEP),
    ];
    for (input, card, row) in lists {
        let (case, cues) = on_and_off(input, plain);
        let rows: Vec<u32> = marks(&(input.params)())
            .into_iter()
            .map(|i| word_start(&case, i))
            .collect();
        assert_eq!(cues.len(), rows.len() + 1, "{}: {cues:?}", case.name);
        assert!(is(&cues[0], card), "{}: {cues:?}", case.name);
        assert_eq!(cues[0].cue.at.get(), item_start(&case), "{}", case.name);
        assert!(!cues[0].row, "{}", case.name);
        let list = cues[0].list.expect("the card is its list's");
        for (cue, at) in cues[1..].iter().zip(&rows) {
            assert!(is(cue, row), "{}: {cue:?}", case.name);
            assert_eq!(cue.cue.at.get(), *at, "{}", case.name);
            assert_eq!((cue.list, cue.row), (Some(list), true), "{}", case.name);
        }
    }
}

#[test]
fn a_wipe_is_cued_at_its_word_and_not_under_the_hook() {
    let (case, cues) = on_and_off(&look::TRANSITION, plain);
    assert_eq!(heard(&cues), [(CueSound::WhooshFast, word_start(&case, 9))]);
    assert!(is(&cues[0], TRANSITION));
    // Under the hook (the program's first 2 s) the wipe is not drawn: no cue.
    use offcut_scene::events::hook_title::HOOK_DUR_MS;
    let starts: Vec<u32> = case
        .transcript
        .words
        .iter()
        .map(|w| w.start_ms.get())
        .collect();
    let early = starts
        .iter()
        .rposition(|s| *s > 300 && *s < HOOK_DUR_MS + 200)
        .unwrap();
    let late = starts.iter().position(|s| *s >= HOOK_DUR_MS + 200).unwrap();
    for (word, drawn) in [(early, false), (late, true)] {
        let hooked = look::hooked_case(&look::TRANSITION, "How I plan a week", word as u32);
        let wipes: Vec<(CueSound, u32)> = heard(&plain(&hooked).drawn_cues());
        let expected = if drawn {
            vec![(CueSound::WhooshFast, starts[word])]
        } else {
            vec![]
        };
        assert_eq!(wipes, expected, "word {word}");
    }
}

#[test]
fn a_shape_frame_is_cued_as_it_first_holds_the_frame() {
    let (case, cues) = on_and_off(&look::SHAPE_FRAME, plain);
    assert_eq!(cues.len(), 1, "{cues:?}");
    assert!(is(&cues[0], SWISH));
    let (start, at) = (item_start(&case), cues[0].cue.at.get());
    assert!(start <= at && at < start + 40, "{start} {at}");
}

#[test]
fn the_end_card_is_cued_at_its_hold() {
    let case = look::look_case(&look::END_CARD, StyleId::Clean);
    let held = |case: &Case| look::build_held(case, 1080, false);
    let cues = held(&case).drawn_cues();
    assert_eq!(cues.len(), 1, "{cues:?}");
    assert!(is(&cues[0], END_CARD));
    // The hold starts where the played clip ends.
    assert_eq!(cues[0].cue.at.get(), case.length);
    assert_eq!(held(&look::switched_off(&case)).drawn_cues(), []);
}

#[test]
fn a_big_emoji_pops_at_its_word() {
    let (case, cues) = on_and_off(&look::BIG_EMOJI, plain);
    assert_eq!(heard(&cues), [(CueSound::Pop, item_start(&case))]);
    assert!(is(&cues[0], EMOJI));
}

#[test]
fn the_rules_kinds_are_cued_when_drawn() {
    for input in &INPUTS {
        let case = inputs::case(input, StyleId::Clean, BTreeMap::new());
        let start = item_start(&case);
        let cues = plain(&case).drawn_cues();
        let one = [
            (EventKind::NumberReveal, NUMBER),
            (EventKind::FromTo, SWISH),
            (EventKind::KeywordPop, POP_SOFT),
        ];
        if input.kind == EventKind::ListReveal {
            // "3 REASONS" from 1,215 ms, its items at 2,965, 4,670 and 6,465.
            let at: Vec<u32> = cues.iter().map(|c| c.cue.at.get()).collect();
            assert_eq!(at, [1_215, 2_965, 4_670, 6_465], "{cues:?}");
            assert!(
                cues.iter()
                    .all(|c| is(c, LIST_ROW) && c.row && c.list.is_some())
            );
        } else {
            let (_, rule) = one.iter().find(|(kind, _)| *kind == input.kind).unwrap();
            assert_eq!(heard(&cues), [(rule.sound, start)], "{}", input.name);
            assert!(is(&cues[0], *rule), "{}", input.name);
        }
        let off = scenes::written(
            input.name,
            input.sentences,
            BTreeMap::new(),
            |edit, plan| {
                for item in plan.items() {
                    edit.event_overrides.insert(item.id, false);
                }
            },
        );
        assert_eq!(plain(&off).drawn_cues(), [], "{}: switched off", input.name);
    }
}

fn item(id: u64, word: u32, kind: EventKind, params: ItemParams) -> PlanItem {
    PlanItem {
        id: EventId::new(id),
        kind,
        anchors: WordRange {
            start: WordIdx::new(word),
            end: WordIdx::new(word + 1),
        },
        params,
        confidence: None,
    }
}

/// An emoji by its word ("money", word 4) and an icon ("idea", word 11).
fn emoji_and_icon() -> Case {
    let sentences = [
        "I saved so much money this year.",
        "Here is the one idea that did it.",
        "Thanks for watching.",
    ];
    let case = scenes::written("emoji", &sentences, BTreeMap::new(), |_, _| {});
    let emoji = ItemParams::Emoji {
        word: WordIdx::new(4),
        emoji: EmojiId::Fire,
        place: EmojiPlace::Beside,
    };
    let icon = ItemParams::IconPop {
        word: WordIdx::new(11),
        icon: IconId::Lightbulb,
    };
    let items = vec![
        item(1, 4, EventKind::Emoji, emoji),
        item(2, 11, EventKind::IconPop, icon),
    ];
    let case = model::with_model_items(case, items);
    assert_eq!(case.plan.items().len(), 2, "both kept");
    case
}

#[test]
fn an_emoji_and_an_icon_pop_at_their_words() {
    let case = emoji_and_icon();
    let cues = plain(&case).drawn_cues();
    assert_eq!(
        heard(&cues),
        [
            (CueSound::Pop, word_start(&case, 4)),
            (CueSound::PopSoft, word_start(&case, 11))
        ]
    );
    assert!(is(&cues[0], EMOJI) && is(&cues[1], POP_SOFT));
    let mut off = emoji_and_icon();
    for item in case.plan.items() {
        off.edit.event_overrides.insert(item.id, false);
    }
    assert_eq!(plain(&off).drawn_cues(), []);
}

const REVEAL: Look = Look {
    progress_bar: false,
    reveal: true,
    glass: false,
};

#[test]
fn the_opening_is_cued_with_the_reveal_and_motion_only() {
    let case = look::look_case(&look::QUOTE_CARD, StyleId::Clean);
    let opened = plain(&case).with_reveal(REVEAL, true).drawn_cues();
    assert!(is(&opened[0], OPEN), "{opened:?}");
    assert_eq!(opened[0].cue.at.get(), OPEN_AFTER_MS);
    assert_eq!(opened.len(), 2, "the opening and the card: {opened:?}");
    // Motion off, or a look with no reveal: no reveal, so no opening.
    for (look, motion) in [(REVEAL, false), (Look::none(), true)] {
        let cues = plain(&case).with_reveal(look, motion).drawn_cues();
        assert!(!cues.iter().any(|c| is(c, OPEN)), "{cues:?}");
    }
}

fn at(rule: CueRule, ms: u32) -> Candidate {
    Candidate::new(rule, OutMs::new(ms))
}

#[test]
fn cues_keep_the_minimum_gap_by_priority_then_the_earlier() {
    // 1,199 ms apart: the higher priority one is kept, wherever it is.
    let kept_ = thin(vec![
        at(POP_SOFT, 1_000),
        at(TRANSITION, 1_000 + CUE_MIN_GAP_MS - 1),
    ]);
    assert_eq!(kept(&kept_), [(CueSound::WhooshFast, 2_199)]);
    // 1,200 ms apart: both.
    let both = thin(vec![
        at(POP_SOFT, 1_000),
        at(TRANSITION, 1_000 + CUE_MIN_GAP_MS),
    ]);
    assert_eq!(both.len(), 2);
    // Equal priorities: the earlier one.
    let first = thin(vec![at(VERSUS, 3_000), at(LIST_CARD, 2_500)]);
    assert_eq!(kept(&first), [(CueSound::WhooshSoft, 2_500)]);
    // Priority 6 over 5 over 4 over 3 over 2, in one crowd.
    let crowd = thin(vec![
        at(TEXT_CARD, 10_000),
        at(POP_SOFT, 10_100),
        at(EMOJI, 10_200),
        at(TRANSITION, 10_300),
        at(KINETIC_MOMENT, 10_400),
    ]);
    assert_eq!(kept(&crowd), [(CueSound::PunchHit, 10_400)]);
}

#[test]
fn the_same_sound_waits_four_seconds_and_a_ding_eight() {
    let swish = |ms| at(SWISH, ms);
    let near = thin(vec![swish(0), swish(SAME_SOUND_GAP_MS - 1)]);
    assert_eq!(kept(&near), [(CueSound::SwishTiny, 0)]);
    assert_eq!(thin(vec![swish(0), swish(SAME_SOUND_GAP_MS)]).len(), 2);
    let ding = |ms| at(NUMBER, ms);
    assert_eq!(thin(vec![ding(0), ding(DING_GAP_MS - 1)]).len(), 1);
    assert_eq!(thin(vec![ding(0), ding(DING_GAP_MS)]).len(), 2);
}

#[test]
fn a_list_s_own_cues_keep_450_ms_and_others_1_2_s() {
    let card = at(LIST_CARD, 1_000).of_list(3, false);
    let row = |ms| at(LIST_ROW, ms).of_list(3, true);
    // Among the list's own cues: 450 ms.
    let close = thin(vec![card, row(1_000 + LIST_GAP_MS)]);
    assert_eq!(
        kept(&close),
        [(CueSound::WhooshSoft, 1_000), (CueSound::Click, 1_450)]
    );
    // 449 ms: the row (priority 4) is kept over its card (3).
    let closer = thin(vec![card, row(1_000 + LIST_GAP_MS - 1)]);
    assert_eq!(kept(&closer), [(CueSound::Click, 1_449)]);
    let rows = thin(vec![row(0), row(LIST_GAP_MS - 1), row(LIST_GAP_MS)]);
    assert_eq!(kept(&rows), [(CueSound::Click, 0), (CueSound::Click, 450)]);
    // A row of another list, or any other cue: 1.2 s.
    let other = at(LIST_ROW, 1_000 + LIST_GAP_MS).of_list(4, true);
    assert_eq!(kept(&thin(vec![card, other])), [(CueSound::Click, 1_450)]);
    let pop = at(POP_SOFT, 1_000 + CUE_MIN_GAP_MS - 1);
    assert_eq!(
        kept(&thin(vec![card, pop])),
        [(CueSound::WhooshSoft, 1_000)]
    );
}

#[test]
fn a_list_s_rows_skip_the_same_sound_gap_its_card_does_not() {
    // Rows 1.2 s and more from a click of another list, within 4 s: kept.
    let rows = thin(vec![
        at(LIST_ROW, 0).of_list(1, true),
        at(LIST_ROW, 1_300).of_list(2, true),
    ]);
    assert_eq!(rows.len(), 2);
    // A list's card 2 s after another whoosh-soft: dropped (same sound, 4 s).
    let cards = thin(vec![at(VERSUS, 0), at(LIST_CARD, 2_000).of_list(1, false)]);
    assert_eq!(kept(&cards), [(CueSound::WhooshSoft, 0)]);
}

#[test]
fn a_list_of_six_rows_keeps_450_ms_between_its_cues() {
    let (case, cues) = on_and_off(&look::LIST_BUILDER_SIX, plain);
    assert_eq!(cues.len(), 7, "the card and six rows: {cues:?}");
    let rows: Vec<u32> = marks(&(look::LIST_BUILDER_SIX.params)())
        .into_iter()
        .map(|i| word_start(&case, i))
        .collect();
    let drawn: Vec<u32> = cues[1..].iter().map(|c| c.cue.at.get()).collect();
    assert_eq!(drawn, rows);
    let thinned = thin(cues.clone());
    let times: Vec<u32> = thinned.iter().map(|c| c.at.get()).collect();
    assert!(
        times.windows(2).all(|w| w[1] - w[0] >= LIST_GAP_MS),
        "{times:?}"
    );
    // Every row closer than 450 ms to a kept cue was dropped, and only those:
    // a row's priority (4) is over its card's (3), so rows go first, in order.
    let mut expected: Vec<u32> = Vec::new();
    for at in &rows {
        if expected.iter().all(|k| k.abs_diff(*at) >= LIST_GAP_MS) {
            expected.push(*at);
        }
    }
    let card = item_start(&case);
    if expected.iter().all(|k| k.abs_diff(card) >= LIST_GAP_MS) {
        expected.push(card);
    }
    expected.sort_unstable();
    assert_eq!(times, expected);
    assert_eq!(plain(&case).sound_cues(), thinned);
}
