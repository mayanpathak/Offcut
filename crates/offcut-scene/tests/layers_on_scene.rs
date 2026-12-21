//! V6.8 (v6.8implementation §8, D-849; Prompt 388): a B-roll's place against
//! what is really drawn. Each kind of the look is drawn with its item and
//! without it; where the two frames differ, the item is on screen. Placement,
//! which asks the items for their times, must agree with the pictures: the
//! AI's B-roll is never over a difference, a person's only over a card's.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use offcut_scene::Scene;
use offcut_scene::layers::{Refusal, SceneLayers};
use offcut_types::{
    AssetRef, Broll, BrollAt, BrollFit, DurMs, EventKind, OutMs, PlacedBy, Px, Rotation, StyleId,
    WordIdx,
};

use look::{LookInput, build_held, build_on, held_map, look_case, with_look_items};
use scenes::{Case, written};

const INPUTS: [LookInput; 14] = [
    look::LIST_BUILDER,
    look::LIST_BUILDER_SIX,
    look::NUMBER_MOMENT,
    look::NUMBER_MOMENT_BAR,
    look::QUOTE_CARD,
    look::VERSUS,
    look::DEFINITION_CARD,
    look::STEP_TRACKER,
    look::TIMELINE,
    look::CHECKLIST,
    look::KINETIC_MOMENT,
    look::SHAPE_FRAME,
    look::TRANSITION,
    look::END_CARD,
];

/// The kinds nothing may lie over or under (§8, the visuals' row).
const VISUALS: [EventKind; 3] = [
    EventKind::KineticMoment,
    EventKind::ShapeFrame,
    EventKind::Transition,
];

fn row(by: PlacedBy, start: u32, end: u32) -> Broll {
    Broll {
        id: "00000000000000aa".to_owned(),
        at: BrollAt::Words {
            start: WordIdx::new(start),
            end: WordIdx::new(end),
        },
        asset: AssetRef {
            id: "00000000000000bb".to_owned(),
            picture: true,
            width: Px::new(1080),
            height: Px::new(1920),
            rotation: Rotation::R0,
            duration: DurMs::new(0),
            start: DurMs::new(0),
        },
        fit: BrollFit::Cover,
        by,
        off: false,
    }
}

/// The scene of `input` with its item, and the same without it.
fn pair(input: &LookInput) -> (Case, Scene, Scene) {
    let mut case = look_case(input, StyleId::Clean);
    // Quiet at the end: below 10 s the AI has no B-roll at all.
    case.length += 12_000;
    let mut bare = with_look_items(
        written(
            input.name,
            input.sentences,
            Default::default(),
            |edit, _| {
                edit.style = StyleId::Clean;
            },
        ),
        Vec::new(),
    );
    bare.length = case.length;
    // The end card's program has its hold; the other keeps the same one.
    if input.kind == EventKind::EndCard {
        let with = build_held(&case, 1080, false);
        let without = build_on(&bare, &held_map(&case), 1080, false);
        return (case, with, without);
    }
    let with = scenes::build(&case, 1080);
    let without = scenes::build(&bare, 1080);
    (case, with, without)
}

#[test]
fn no_b_roll_stands_where_the_drawn_frame_shows_an_item_it_must_keep_clear_of() {
    let mut ai_placed = 0;
    for input in &INPUTS {
        let (case, scene, bare) = pair(input);
        let words = &case.transcript.words;
        let end = scene.duration().get();
        let on_screen: Vec<u32> = (0..end)
            .step_by(10)
            .filter(|t| scene.frame_at(OutMs::new(*t)) != bare.frame_at(OutMs::new(*t)))
            .collect();
        assert!(!on_screen.is_empty(), "{}: the item is drawn", input.name);
        let mut refused = 0;
        let count = u32::try_from(words.len()).unwrap();
        for by in [PlacedBy::Ai, PlacedBy::Person] {
            for start in 0..count {
                for to in start + 1..=count.min(start + 12) {
                    let layers =
                        SceneLayers::of(&scene, words, &[row(by, start, to)], false, false);
                    for (_, why) in layers.refused() {
                        refused += usize::from(*why == Refusal::OverVisual);
                    }
                    let Some(b) = layers.placed().first() else {
                        continue;
                    };
                    // Under a card, which stays on top, a person's may lie.
                    if by == PlacedBy::Person && !VISUALS.contains(&input.kind) {
                        if input.kind == EventKind::EndCard {
                            assert!(b.span.end.get() <= on_screen[0], "{}", input.name);
                        }
                        continue;
                    }
                    ai_placed += usize::from(by == PlacedBy::Ai);
                    let (from, until) = (b.span.start.get(), b.span.end.get());
                    let over = on_screen.iter().find(|t| from <= **t && **t < until);
                    assert_eq!(
                        over, None,
                        "{}: {by:?} {start}..{to} at {from}..{until}",
                        input.name
                    );
                }
            }
        }
        if input.kind != EventKind::EndCard {
            assert!(refused > 0, "{}: some words are the item's", input.name);
        }
    }
    assert!(ai_placed > 100, "the AI's were tried: {ai_placed}");
}

#[test]
fn the_hook_title_has_the_opening() {
    let case = look::hooked_case(&look::TRANSITION, "Plan a week in an hour", 9);
    let scene = scenes::build(&case, 1080);
    // The same clip and wipe without the hook: the last frame that differs is its last.
    let bare = scenes::build(&look_case(&look::TRANSITION, StyleId::Clean), 1080);
    let last = (0..scene.duration().get())
        .rev()
        .find(|t| scene.frame_at(OutMs::new(*t)) != bare.frame_at(OutMs::new(*t)))
        .unwrap();
    assert!((1_500..3_000).contains(&last), "a hook title: {last}");
    let words = &case.transcript.words;
    let stands =
        |to: u32| SceneLayers::of(&scene, words, &[row(PlacedBy::Person, 0, to)], false, false);
    assert_eq!(stands(2).refused()[0].1, Refusal::TooEarly);
    for to in 1..=9 {
        for b in stands(to).placed() {
            assert_eq!(b.span.start, OutMs::new(last + 1), "0..{to}");
        }
    }
}
