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

// --- P339 (D-743, D-744, M3 line 2): CP 0's five plans in the real scene ---

/// CP 0's five shorts: their name, their source's folder and the short's id.
const CP0: [(&str, &str, u64); 5] = [
    ("1-sleep-podcast", "us-f1NNmiz547U", 0),
    ("2-alcohol-rem", "us-f1NNmiz547U", 1),
    ("3-battle-war", "mov-RFxIm7fcB7c", 0),
    ("4-marriage", "mov-RFxIm7fcB7c", 1),
    ("5-youtube-views", "us-v-U35n9L3h4", 0),
];

/// One frame of the 30 fps export: CP 0 measured each wipe's covered frame.
const FRAME_MS: f64 = 1_000.0 / 30.0;

fn read_json(path: &std::path::Path) -> serde_json::Value {
    let text = std::fs::read_to_string(path).unwrap_or_else(|e| panic!("{path:?}: {e}"));
    serde_json::from_str(&text).unwrap()
}

fn record(list: &serde_json::Value, id: u64) -> &serde_json::Value {
    let records = list.as_array().unwrap();
    records
        .iter()
        .find(|r| r["shortId"].as_u64() == Some(id))
        .unwrap()
}

fn typed<T: serde::de::DeserializeOwned>(value: &serde_json::Value) -> T {
    serde_json::from_value(value.clone()).unwrap()
}

/// The short's scene as the render worker's `set_scene` keeps it for the
/// export (`scene_of`, then the joins, the path and the opening), at the build's
/// catalog (4, `finished_look`): on the heard transcript, as the page runs plan,
/// cuts and captions (`heard_words` on the clip's silence profile,
/// `heard/<src>-<id>.silence.f32`: the clip's parts decoded from the source and
/// measured as `silence_profile` measures, the voice chain not run); the plan
/// validated as `validate_on_map_at` validates it; the stored map; the stored
/// path. Left out: the captions' years (`years_for_look`, the words' text only)
/// and the applied cuts (the summary's count only); neither moves a drawn
/// instant.
fn cp0_scene(dir: &std::path::Path, src: &str, id: u64) -> Scene {
    use offcut_plan::heard::heard_words;
    use offcut_plan::validate_look::{admit, quotes_as_edited, wipes_kept};
    use offcut_plan::validate_moment::{anchors_mended, moments_kept, moments_kept_on_map_with};
    use offcut_plan::validate_shape::{frames_kept, frames_kept_on_map};
    use offcut_plan::validate_wipes::wipes_varied;
    use offcut_plan::{CATALOG_LOOK, PlanConfig, ValidItem, validate};
    use offcut_scene::events::kinetic_moment::refused_on_scene;
    use offcut_scene::{FontSet, SceneInput, Theme, build_scene};
    use offcut_types::{
        Assembly, BitsPerSec, ClipInfo, EditPlan, EditState, ExportProfile, FrameKey, FramePath,
        ProfileKind, Px, SilenceProfile, TimeMap, Transcript,
    };
    let folder = dir.join("round2").join(src);
    let short = read_json(&folder.join("shorts.json"));
    let short = record(&short, id);
    let opened = read_json(&folder.join("opened.json"));
    let map: TimeMap = typed(&record(&opened, id)["timeMap"]);
    let recognised: Transcript = typed(&short["transcript"]["value"]["transcript"]);
    let plan: EditPlan = typed(&short["plan"]["value"]["plan"]);
    let edit: EditState = typed(&short["edit"]["value"]["editState"]);
    let clip: ClipInfo = typed(&short["clip"]["value"]["clipInfo"]);
    let silence = std::fs::read(dir.join("heard").join(format!("{src}-{id}.silence.f32"))).unwrap();
    let rms_db_10ms = silence
        .as_chunks::<4>()
        .0
        .iter()
        .map(|b| f32::from_le_bytes(*b))
        .collect();
    let t = heard_words(&recognised, &SilenceProfile { rms_db_10ms }, clip.duration);
    let assembly: Assembly = typed(&short["clip"]["value"]["short"]["assembly"]);
    let keys: Vec<FrameKey> = typed(&short["path"]["keys"]);
    let edits = &edit.word_edits;
    let cfg = PlanConfig::default().at_catalog(CATALOG_LOOK);
    let (valid, _) = validate(admit(anchors_mended(plan, &t)), &t, edits, &cfg).unwrap();
    let (valid, _) = wipes_kept(quotes_as_edited(valid, &t, edits));
    let (valid, _) = frames_kept(valid);
    let (valid, _) = moments_kept(valid, &t);
    let (valid, _) = frames_kept_on_map(wipes_varied(valid), &map);
    let on_scene = |moment: &ValidItem| refused_on_scene(moment, &t, &map);
    let (valid, _) = moments_kept_on_map_with(valid, &t, &map, &on_scene);
    let profile = ExportProfile {
        kind: ProfileKind::Creator,
        width: Px::new(1080),
        height: Px::new(1920),
        watermark: false,
        video_bitrate: BitsPerSec::new(8_000_000),
        audio_bitrate: BitsPerSec::new(160_000),
    };
    build_scene(SceneInput {
        transcript: &t,
        plan: &valid,
        edit: &edit,
        clip: &clip,
        profile: &profile,
        time_map: &map,
        theme: &Theme::default_for(edit.style),
        fonts: &FontSet::embedded(),
    })
    .unwrap()
    .with_look(edit.look)
    .with_join_points(&assembly.joins())
    .with_frame_path(&FramePath::from_stored(keys), &clip, edit.crop_offset)
    .with_reveal(edit.look, edit.enhance.motion)
}

/// One of CP 0's cues read again in the export: short, sound, CP 0's ms, shown.
type Reading = (&'static str, &'static str, Option<u32>, Option<(u32, u32)>);

/// CP 0's cues that V6.6b's export contradicts (P339's (U): the scene's time
/// wins), each read in the export's own frames: the short, the sound, CP 0's
/// ms (`None`: CP 0 dropped the cue), and the frames between which the export
/// shows the item (`None`: it never draws it; V6.6b's own kept list agrees).
const CP0_READINGS: [Reading; 10] = [
    // The brain, a big emoji under the hook: no emoji from 1.9 s to 3.2 s.
    ("1-sleep-podcast", "pop", Some(1_900), None),
    // The hourglass: not on screen at 25.9 s, on at 26.1 s (CP 0's Whisper word: 25.58 s).
    (
        "1-sleep-podcast",
        "pop",
        Some(25_580),
        Some((25_900, 26_100)),
    ),
    // A number card V6.6b did not keep: none at 5.5 s or 6.2 s.
    ("2-alcohol-rem", "ding", Some(5_600), None),
    // An emoji V6.6b did not keep: none at 28.2 s or 28.8 s.
    ("2-alcohol-rem", "pop", Some(28_280), None),
    // The money bag: off at 33.15 s, on at 33.3 s, 1.29 s after the wipe, so kept
    // (CP 0 timed its word at 32.92 s and dropped it for the wipe).
    ("2-alcohol-rem", "pop", None, Some((33_150, 33_300))),
    // The hourglass: off at 22.3 s, on at 22.4 s (CP 0: 22.56 s).
    ("3-battle-war", "pop", Some(22_560), Some((22_300, 22_400))),
    // The list's second row: one row at 20.15 s, two at 20.35 s (CP 0: 20.0 s).
    ("4-marriage", "click", Some(20_000), Some((20_150, 20_350))),
    // Its fourth row: three rows at 23.5 s, four at 23.95 s (CP 0: 22.58 s).
    ("4-marriage", "click", Some(22_580), Some((23_500, 23_950))),
    // A text moment V6.6b did not keep: the picture is not dimmed at 23.1 s or 23.5 s.
    ("5-youtube-views", "punch-hit", Some(23_071), None),
    // The money bag: off at 29.92 s, on at 29.99 s (CP 0: 30.055 s).
    (
        "5-youtube-views",
        "pop",
        Some(30_055),
        Some((29_920, 29_990)),
    ),
];

/// How far a cue CP 0 timed by its Whisper reading of the export may be from
/// it: two frames (its readings run 20 to 40 ms from the heard words the scene
/// is built on). A wipe CP 0 measured in the picture: one frame.
const WHISPER_FRAMES: f64 = 2.0;

/// What a kept cue must be: its sound, and the window its instant must be in.
#[derive(Debug)]
struct Expected {
    sound: String,
    window: (f64, f64),
}

/// CP 0's kept cues of `name`, each wipe to one frame and each other cue to
/// `WHISPER_FRAMES`, with `CP0_READINGS` applied; in time order.
fn cp0_expected(dir: &std::path::Path, name: &str) -> Vec<Expected> {
    let mix = read_json(&dir.join("work").join(format!("{name}.mix.json")));
    let mut expected = Vec::new();
    for cue in mix["kept"].as_array().unwrap() {
        let sound = cue["sound"].as_str().unwrap().to_owned();
        let t = (cue["t"].as_f64().unwrap() * 1_000.0).round();
        let wipe = cue["kind"].as_str() == Some("transition");
        let near = if wipe {
            FRAME_MS
        } else {
            WHISPER_FRAMES * FRAME_MS
        };
        let reading = CP0_READINGS.iter().find(|(short, s, ms, _)| {
            *short == name && *s == sound && ms.is_some_and(|ms| f64::from(ms) == t)
        });
        let window = match reading {
            Some((_, _, _, shown)) => shown.map(|(lo, hi)| (f64::from(lo), f64::from(hi))),
            None => Some((t - near, t + near)),
        };
        expected.extend(window.map(|window| Expected { sound, window }));
    }
    for (short, sound, ms, shown) in CP0_READINGS {
        if let (true, None, Some((lo, hi))) = (short == name, ms, shown) {
            let window = (f64::from(lo), f64::from(hi));
            expected.push(Expected {
                sound: sound.to_owned(),
                window,
            });
        }
    }
    expected.sort_by(|a, b| a.window.0.total_cmp(&b.window.0));
    expected
}

fn sound_id(sound: CueSound) -> String {
    serde_json::to_value(sound)
        .unwrap()
        .as_str()
        .unwrap()
        .to_owned()
}

/// M3 line 2: CP 0's five plans, built into the real scene, give CP 0's kept
/// cues, in order and sound for sound, each at CP 0's instant to one frame
/// (each wipe at the frame CP 0 measured in the picture), but where the
/// export's own frames show CP 0's reading off (`CP0_READINGS`). Reads
/// `OFFCUT_CP0_DIR` (`$KIT/cp0`: the stored shorts and maps of `round2/`, the
/// clips' silence of `heard/`, the kept cues of `work/`): private recordings,
/// so no fixture.
#[test]
#[ignore = "reads CP 0's recordings from OFFCUT_CP0_DIR (P339, run once)"]
fn cp0_s_five_plans_give_cp0_s_kept_cues() {
    let dir = std::path::PathBuf::from(std::env::var("OFFCUT_CP0_DIR").unwrap());
    let mut wrong = Vec::new();
    for (name, src, id) in CP0 {
        let ours = cp0_scene(&dir, src, id).sound_cues();
        let expected = cp0_expected(&dir, name);
        let sounds: Vec<String> = ours.iter().map(|c| sound_id(c.sound)).collect();
        let wanted: Vec<&String> = expected.iter().map(|e| &e.sound).collect();
        if sounds.iter().collect::<Vec<_>>() != wanted {
            wrong.push(format!("{name}: ours {sounds:?}, CP 0's {wanted:?}"));
            continue;
        }
        for (cue, e) in ours.iter().zip(&expected) {
            let at = f64::from(cue.at.get());
            eprintln!("{name}: {} at {at} in {:?}", e.sound, e.window);
            if at < e.window.0 || at > e.window.1 {
                wrong.push(format!(
                    "{name}: {} at {at}, not in {:?}",
                    e.sound, e.window
                ));
            }
        }
    }
    assert_eq!(wrong, Vec::<String>::new());
}
