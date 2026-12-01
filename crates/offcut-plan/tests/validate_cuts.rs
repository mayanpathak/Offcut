//! V-7 (v6.3 plan §7.1-§7.2, D-517, D-543, D-544): one case per step and
//! reason, the order case (a density drop is not counted in the share), a
//! `Words` cut never dropping a `Gap`, `Lead` and `Trail` exempt from density,
//! and `validate` (no duration) still dropping every cut as `NotInThisBuild`.

use std::collections::BTreeMap;

use offcut_plan::{
    CATALOG_VERSION, DropReason, Dropped, PlanConfig, PlanRejected, ValidPlan, validate,
    validate_clip,
};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    Cut, CutWhy, DurMs, EditPlan, EventId, EventKind, ItemParams, PlanItem, PlanSource, Span,
    TimeMs, Transcript, WordIdx, WordRange,
};

const WORDS: [&str; 8] = [
    "alpha", "brutal", "cosmic", "delta", "eagle", "fabric", "garden", "harbour.",
];

/// Eight words, the first at `first`, one every `every` ms, each `len` long.
fn transcript(first: u32, every: u32, len: u32) -> Transcript {
    let raw = (0u32..)
        .zip(WORDS)
        .map(|(i, text)| RawWord {
            text: text.to_owned(),
            start_ms: first + every * i,
            end_ms: first + every * i + len,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "test")
}

/// Words of 1,500 ms every 3,500 ms from 1 s: every pause is 2,000 ms and two
/// neighbouring `Gap { keep: 400 }` cuts are 1,900 ms apart; last end 27 s.
fn spaced() -> Transcript {
    transcript(1_000, 3_500, 1_500)
}
const SPACED_D: u32 = 30_000;

/// Words of 500 ms every 2,500 ms from 1 s: neighbouring `Gap { keep: 400 }`
/// cuts are 900 ms apart, under `min_join_gap`; last end 19 s.
fn tight() -> Transcript {
    transcript(1_000, 2_500, 500)
}
const TIGHT_D: u32 = 20_000;

fn model(cuts: Vec<Cut>) -> EditPlan {
    EditPlan {
        source: PlanSource::Model {
            provider: "test".to_owned(),
            model: "test".to_owned(),
        },
        cuts,
        ..EditPlan::empty_rules(CATALOG_VERSION)
    }
}

fn rules(cuts: Vec<Cut>) -> EditPlan {
    EditPlan {
        cuts,
        ..EditPlan::empty_rules(CATALOG_VERSION)
    }
}

fn run_with(
    plan: EditPlan,
    t: &Transcript,
    d: u32,
    cfg: &PlanConfig,
) -> Result<(ValidPlan, Vec<Dropped>), PlanRejected> {
    validate_clip(plan, t, &BTreeMap::new(), cfg, DurMs::new(d))
}

fn run(plan: EditPlan, t: &Transcript, d: u32) -> Result<(ValidPlan, Vec<Dropped>), PlanRejected> {
    run_with(plan, t, d, &PlanConfig::default())
}

fn keys(valid: &ValidPlan) -> Vec<&str> {
    valid.cuts().iter().map(|c| c.key.as_str()).collect()
}

fn reasons(dropped: &[Dropped]) -> Vec<DropReason> {
    dropped
        .iter()
        .inspect(|d| assert_eq!(d.kind, None, "a cut's drop has no kind"))
        .map(|d| d.reason)
        .collect()
}

fn span(start: u32, end: u32) -> Option<Span> {
    Span::new(TimeMs::new(start), TimeMs::new(end))
}

fn lead(keep: u32) -> Cut {
    Cut::Lead {
        keep: DurMs::new(keep),
    }
}

fn trail(keep: u32) -> Cut {
    Cut::Trail {
        keep: DurMs::new(keep),
    }
}

fn gap(after: u32, keep: u32) -> Cut {
    Cut::Gap {
        after: WordIdx::new(after),
        keep: DurMs::new(keep),
    }
}

fn keep_gap(after: u32) -> Cut {
    Cut::KeepGap {
        after: WordIdx::new(after),
    }
}

fn words(start: u32, end: u32) -> Cut {
    Cut::Words {
        range: WordRange {
            start: WordIdx::new(start),
            end: WordIdx::new(end),
        },
        why: CutWhy::Filler,
    }
}

fn keyword(id: u64, at: u32) -> PlanItem {
    PlanItem {
        id: EventId::new(id),
        kind: EventKind::KeywordPop,
        anchors: WordRange {
            start: WordIdx::new(at),
            end: WordIdx::new(at + 1),
        },
        params: ItemParams::KeywordPop {
            word: WordIdx::new(at),
        },
        confidence: None,
    }
}

#[test]
fn each_kind_is_kept_with_what_it_removes() {
    let plan = model(vec![trail(400), gap(0, 400), lead(250)]);
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(dropped, []);
    assert_eq!(keys(&valid), ["lead", "gap:0", "trail"]);
    let removes: Vec<Option<Span>> = valid.cuts().iter().map(|c| Some(c.removes)).collect();
    // Lead: [0, 1000 − 250); Gap: [2500 + 200, 4500 − 200); Trail: [27000 + 400, D).
    assert_eq!(
        removes,
        [span(0, 750), span(2_700, 4_300), span(27_400, 30_000)]
    );
    assert_eq!(valid.cuts().get(1).map(|c| &c.cut), Some(&gap(0, 400)));
}

#[test]
fn an_odd_keep_is_kept_exactly() {
    let (valid, _) = run(model(vec![gap(0, 401)]), &spaced(), SPACED_D).unwrap();
    let removes = valid.cuts().first().map(|c| c.removes);
    assert_eq!(removes, span(2_700, 4_299));
}

#[test]
fn step_1_words_from_the_rules_is_the_wrong_producer() {
    let plan = rules(vec![words(2, 3), gap(0, 400)]);
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::WrongProducer]);
    assert_eq!(keys(&valid), ["gap:0"]);
}

#[test]
fn step_1_an_index_outside_the_transcript() {
    let plan = model(vec![
        gap(7, 400),
        keep_gap(7),
        words(6, 9),
        words(3, 3),
        gap(1, 400),
    ]);
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::AnchorsOutOfRange; 4]);
    assert_eq!(keys(&valid), ["gap:1"]);
    let empty = Transcript {
        words: Vec::new(),
        sentences: Vec::new(),
        numbers: Vec::new(),
        model_version: "test".to_owned(),
    };
    let (valid, dropped) = run(model(vec![lead(250), trail(400)]), &empty, 5_000).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::AnchorsOutOfRange; 2]);
    assert!(valid.cuts().is_empty());
}

#[test]
fn step_1_a_second_cut_of_one_key_or_overlapping_words() {
    let plan = model(vec![
        gap(0, 400),
        gap(0, 500),
        words(4, 6),
        words(5, 7),
        words(4, 5),
    ]);
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::CutDuplicate; 3]);
    assert_eq!(keys(&valid), ["gap:0", "words:4"]);
    // The first of a key is the one kept.
    assert_eq!(valid.cuts().first().map(|c| &c.cut), Some(&gap(0, 400)));
}

#[test]
fn step_2_a_keep_under_its_minimum_or_an_empty_span() {
    let t = spaced();
    let cases = [
        gap(0, 149),   // under MIN_KEEP_GAP
        gap(1, 2_000), // not shorter than the real pause
        lead(99),      // under LEAD_KEEP_MIN (100 since QD-2)
        trail(199),    // under TRAIL_KEEP_MIN (200 since QD-3)
        lead(1_000),   // nothing before the first word left to remove
        trail(3_000),  // nothing after the last word left to remove
    ];
    for cut in cases {
        let (valid, dropped) = run(model(vec![cut.clone()]), &t, SPACED_D).unwrap();
        assert_eq!(reasons(&dropped), [DropReason::CutKeep], "{cut:?}");
        assert!(valid.cuts().is_empty());
    }
    // At the minimums, kept.
    let plan = model(vec![gap(0, 150), gap(2, 1_999), lead(250), trail(400)]);
    let (valid, dropped) = run(plan, &t, SPACED_D).unwrap();
    assert_eq!(dropped, []);
    assert_eq!(valid.cuts().len(), 4);
    // Words that touch remove nothing between them: a `Gap` there keeps nothing.
    let touching = transcript(1_000, 500, 500);
    let (_, dropped) = run(model(vec![gap(3, 150)]), &touching, 6_000).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::CutKeep]);
}

#[test]
fn step_3_no_gap_where_the_plan_keeps_the_pause() {
    let plan = model(vec![keep_gap(0), gap(0, 400), gap(2, 400)]);
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::CutAtKeepGap]);
    // The `KeepGap` is consumed: never a cut, never a drop.
    assert_eq!(keys(&valid), ["gap:2"]);
    let (valid, dropped) = run(model(vec![keep_gap(3)]), &spaced(), SPACED_D).unwrap();
    assert_eq!((valid.cuts().len(), dropped.len()), (0, 0));
}

#[test]
fn step_4_no_words_cut_over_a_kept_item() {
    let mut plan = model(vec![words(2, 4), words(6, 7)]);
    plan.items = vec![keyword(1, 3)];
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(valid.items().len(), 1, "the item is kept: {dropped:?}");
    assert_eq!(reasons(&dropped), [DropReason::CutOverItem]);
    assert_eq!(keys(&valid), ["words:6"]);
}

#[test]
fn step_4_a_hook_title_never_blocks_a_words_cut() {
    // D-503 gives a model plan with a hook a `HookTitle` over every word;
    // step 4 skips it (founder, B3-Q2: P218a), and still checks other items.
    let mut plan = model(vec![words(2, 4), words(6, 7)]);
    plan.extras.hook =
        Some(serde_json::from_value(serde_json::json!("A brutal cosmic hook")).unwrap());
    let (valid, dropped) = run(plan.clone(), &spaced(), SPACED_D).unwrap();
    let kinds: Vec<EventKind> = valid.items().iter().map(|i| i.kind).collect();
    assert_eq!(
        kinds,
        [EventKind::HookTitle],
        "the hook is kept: {dropped:?}"
    );
    assert_eq!(dropped, []);
    assert_eq!(keys(&valid), ["words:2", "words:6"]);
    plan.items = vec![keyword(1, 3)];
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(valid.items().len(), 2, "hook and keyword kept: {dropped:?}");
    assert_eq!(reasons(&dropped), [DropReason::CutOverItem]);
    assert_eq!(keys(&valid), ["words:6"]);
}

#[test]
fn step_5_gap_density_from_the_previous_kept_gap_lead_and_trail_exempt() {
    // Given in reverse: density runs in ascending `removes.start`.
    let mut cuts = vec![trail(400)];
    cuts.extend((0..7).rev().map(|k| gap(k, 400)));
    cuts.push(lead(250));
    let (valid, dropped) = run(model(cuts), &tight(), TIGHT_D).unwrap();
    // gap:1 is 900 ms after gap:0; gap:2 is measured from gap:0 (kept), not
    // gap:1 (dropped): 3,400 ms. Lead ends 950 ms before gap:0 and Trail
    // starts 1,100 ms after gap:6, both under 1,500, both kept.
    assert_eq!(reasons(&dropped), [DropReason::TooClose; 3]);
    assert_eq!(
        keys(&valid),
        ["lead", "gap:0", "gap:2", "gap:4", "gap:6", "trail"]
    );
}

/// V6.4 (QT2, QT-1's us-f1N first short): a `Gap` that removes less than
/// `CUT_XFADE` never blocks the real pause beside it; it is kept only at
/// least `min_join_gap` from every kept `Gap`.
#[test]
fn step_5_a_gap_under_the_crossfade_never_blocks_a_real_pause() {
    // Pauses of 400 ms: gap:0 and gap:6 remove 30 ms each, gap:1 removes
    // 200 ms, 785 ms after gap:0 (it was dropped `TooClose` behind it).
    let t = transcript(1_000, 900, 500);
    let cuts = vec![gap(0, 370), gap(1, 200), gap(6, 370)];
    let (valid, dropped) = run(model(cuts), &t, 9_000).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::TooClose]);
    assert_eq!(keys(&valid), ["gap:1", "gap:6"]);
    assert_eq!(Some(valid.cuts()[0].removes), span(2_500, 2_700));
    assert_eq!(Some(valid.cuts()[1].removes), span(7_085, 7_115));
}

#[test]
fn a_density_drop_is_not_counted_in_the_share() {
    // Kept: 750 + 4 × 1,600 + 600 = 7,750 ms of the 8,000 allowed (40% of
    // 20 s). Counting the three density drops would make it 12,550.
    let mut cuts: Vec<Cut> = (0..7).map(|k| gap(k, 400)).collect();
    cuts.extend([lead(250), trail(400)]);
    let (valid, dropped) = run(model(cuts), &tight(), TIGHT_D).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::TooClose; 3]);
    assert_eq!(valid.cuts().len(), 6);
}

#[test]
fn step_6_over_the_share_every_cut_goes() {
    // 7 × 1,600 + 750 = 11,950 ms: under 12,000 (40% of 30 s), kept.
    let mut cuts: Vec<Cut> = (0..7).map(|k| gap(k, 400)).collect();
    cuts.push(lead(250));
    let (valid, dropped) = run(model(cuts.clone()), &spaced(), SPACED_D).unwrap();
    assert_eq!((valid.cuts().len(), dropped.len()), (8, 0));
    // Plus the trail's 2,600 ms: over, and every cut goes; the `Words` cut
    // too, not left for steps 7 and 8.
    cuts.extend([trail(400), words(3, 4)]);
    let (valid, dropped) = run(model(cuts), &spaced(), SPACED_D).unwrap();
    assert!(valid.cuts().is_empty());
    assert_eq!(reasons(&dropped), [DropReason::OverLimit; 10]);
}

#[test]
fn step_7_words_density_against_kept_gaps_and_words() {
    // A `Words` cut 200 ms after a kept `Gap`: dropped, the `Gap` kept, even
    // when the `Words` cut comes first in the plan.
    let plan = model(vec![words(1, 2), gap(0, 400), words(4, 5)]);
    let (valid, dropped) = run(plan, &spaced(), SPACED_D).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::TooClose]);
    assert_eq!(keys(&valid), ["gap:0", "words:4"]);
    // Two `Words` cuts 700 ms apart: the later one goes.
    let close = transcript(1_000, 600, 500);
    let (valid, dropped) = run(model(vec![words(4, 5), words(2, 3)]), &close, 9_000).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::TooClose]);
    assert_eq!(keys(&valid), ["words:2"]);
    // `Lead` is no join: a `Words` cut 250 ms after it is kept.
    let (valid, dropped) = run(model(vec![lead(250), words(0, 1)]), &spaced(), SPACED_D).unwrap();
    assert_eq!(dropped, []);
    assert_eq!(keys(&valid), ["lead", "words:0"]);
}

#[test]
fn step_8_words_share_one_at_a_time_later_ones_tried() {
    // A 10% share of 30 s: 3,000 ms.
    let cfg = PlanConfig {
        max_cut_share_permille: 100,
        ..PlanConfig::default()
    };
    // 1,500 kept; 5,000 more would be 6,500: dropped; 1,500 more is 3,000: kept.
    let plan = model(vec![words(0, 1), words(2, 4), words(6, 7)]);
    let (valid, dropped) = run_with(plan, &spaced(), SPACED_D, &cfg).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::OverLimit]);
    assert_eq!(keys(&valid), ["words:0", "words:6"]);
}

#[test]
fn a_words_cut_never_drops_a_gap() {
    let cfg = PlanConfig {
        max_cut_share_permille: 100,
        ..PlanConfig::default()
    };
    // Gap 1,600 then a `Words` cut of 1,500: 3,100 > 3,000. The `Words` cut
    // goes, though it comes first in the plan; the `Gap` stays.
    let plan = model(vec![words(6, 7), gap(0, 400)]);
    let (valid, dropped) = run_with(plan, &spaced(), SPACED_D, &cfg).unwrap();
    assert_eq!(reasons(&dropped), [DropReason::OverLimit]);
    assert_eq!(keys(&valid), ["gap:0"]);
}

#[test]
fn the_items_are_as_validate_gives_them() {
    let mut plan = model(vec![gap(0, 400)]);
    plan.items = vec![keyword(1, 3), keyword(2, 4)];
    let mut without = plan.clone();
    without.cuts.clear();
    let t = spaced();
    let (clip, clip_dropped) = run(plan, &t, SPACED_D).unwrap();
    let (plain, plain_dropped) =
        validate(without, &t, &BTreeMap::new(), &PlanConfig::default()).unwrap();
    assert_eq!(clip.items(), plain.items());
    assert_eq!(clip.extras(), plain.extras());
    assert_eq!(clip_dropped, plain_dropped);
    assert_eq!(keys(&clip), ["gap:0"]);
}

#[test]
fn validate_without_a_duration_still_drops_every_cut() {
    let plan = model(vec![lead(250), gap(0, 400), words(4, 5), keep_gap(2)]);
    let (valid, dropped) =
        validate(plan, &spaced(), &BTreeMap::new(), &PlanConfig::default()).unwrap();
    assert!(valid.cuts().is_empty());
    assert_eq!(reasons(&dropped), [DropReason::NotInThisBuild; 4]);
}

#[test]
fn the_same_input_gives_the_same_cuts_and_drops() {
    let make = || {
        let mut cuts = vec![trail(400), words(3, 4), keep_gap(5)];
        cuts.extend((0..7).map(|k| gap(k, 400)));
        cuts.push(lead(250));
        model(cuts)
    };
    let first = run(make(), &tight(), TIGHT_D).unwrap();
    let second = run(make(), &tight(), TIGHT_D).unwrap();
    assert_eq!(first, second);
}

#[test]
fn the_new_reasons_serialize_in_snake_case() {
    let names: Vec<String> = [
        DropReason::CutDuplicate,
        DropReason::CutKeep,
        DropReason::CutAtKeepGap,
        DropReason::CutOverItem,
    ]
    .iter()
    .map(|r| serde_json::to_string(r).unwrap())
    .collect();
    assert_eq!(
        names,
        [
            "\"cut_duplicate\"",
            "\"cut_keep\"",
            "\"cut_at_keep_gap\"",
            "\"cut_over_item\""
        ]
    );
}
