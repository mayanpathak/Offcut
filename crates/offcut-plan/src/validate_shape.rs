//! V6.6b (P327c; the founder at CP 3, 2026-12-10): a shape frame is never on
//! the screen for less than 2 seconds. One of the six shape frames of 12 real
//! shorts lasted 1.4 s (TE-44's second reading); the founder keeps the kind
//! and asked that a shorter one is dropped, not stretched: the speaker stays
//! in the full picture for that line.
//!
//! A rule of its own after `validate`, which is not edited (plan §15.2), as
//! `wipes_kept` and `moments_kept` are: a pass over its answer. A plan
//! without a shape frame comes back as it is: every plan of catalog 2, which
//! has no row for the kind. What `validate` decided beside the frame stands
//! (a punch-in it dropped under the frame is not brought back).
//!
//! Called where `wipes_kept` is, before the text moment's rule (a moment
//! gives way only to a frame that is kept): the worker's `validate_at` and
//! `valid_on_clip_at` at catalog 4 (`offcut-wasm-render/src/look_api.rs`), in
//! the recording's time; and, where the scene's map is known, again in
//! program time (`frames_kept_on_map`): the cuts shorten a pause, so a line
//! of 2 seconds in the recording may be shorter in the short.

use offcut_types::{DropReason, Dropped, EventKind, TimeMap, TimeMs};

use crate::validate::{ValidItem, ValidPlan};
use crate::validate_moment::program_at;

/// The least time a shape frame is on the screen (the founder, CP 3).
pub const SHAPE_MIN_MS: u32 = 2_000;

/// The opening reveal's length (`offcut-scene`'s `REVEAL_MS`, held equal by
/// `offcut-scene/tests/reveal.rs`): a frame starts no earlier in the
/// program, so its time before that is not on the screen and not counted.
pub const SHAPE_OPEN_MS: u32 = 500;

/// Whether `item` is a shape frame on the screen for less than
/// `SHAPE_MIN_MS` on the clock `at`, counted from `open` at the earliest.
fn too_short(item: &ValidItem, at: &dyn Fn(TimeMs) -> u32, open: u32) -> bool {
    let from = at(item.span.start).max(open);
    item.kind == EventKind::ShapeFrame && at(item.span.end).saturating_sub(from) < SHAPE_MIN_MS
}

/// `plan` without the shape frames `short` names, each dropped as `AnchorRule`.
fn without(plan: ValidPlan, short: &dyn Fn(&ValidItem) -> bool) -> (ValidPlan, Vec<Dropped>) {
    let dropped: Vec<Dropped> = plan
        .items()
        .iter()
        .filter(|item| short(item))
        .map(|item| Dropped {
            kind: Some(item.kind),
            reason: DropReason::AnchorRule,
        })
        .collect();
    if dropped.is_empty() {
        return (plan, dropped);
    }
    let mut plan = plan;
    plan.retain_items(|item| !short(item));
    (plan, dropped)
}

/// `plan` without a shape frame whose words take less than `SHAPE_MIN_MS` in
/// the recording, and what was dropped.
pub fn frames_kept(plan: ValidPlan) -> (ValidPlan, Vec<Dropped>) {
    without(plan, &|item| too_short(item, &|ms: TimeMs| ms.get(), 0))
}

/// The same rule in program time, on `map`, the map the scene is built on,
/// after `frames_kept`: the frame's time from `SHAPE_OPEN_MS` on.
pub fn frames_kept_on_map(plan: ValidPlan, map: &TimeMap) -> (ValidPlan, Vec<Dropped>) {
    let at = |ms: TimeMs| program_at(map, ms);
    without(plan, &|item| too_short(item, &at, SHAPE_OPEN_MS))
}

#[cfg(test)]
mod tests {
    use offcut_types::{EventId, EventParams, Segment, ShapeId, Span, WordIdx, WordRange};
    use serde_json::json;

    use super::*;

    fn item(kind: EventKind, (start, end): (u32, u32)) -> ValidItem {
        let params = if kind == EventKind::ShapeFrame {
            EventParams::ShapeFrame {
                shape: ShapeId::Circle,
            }
        } else {
            EventParams::DefinitionCard {
                term: "term".to_owned(),
                gloss: "gloss".to_owned(),
            }
        };
        ValidItem {
            id: EventId::new(u64::from(start)),
            kind,
            anchors: WordRange {
                start: WordIdx::new(start / 500),
                end: WordIdx::new(end / 500 + 1),
            },
            span: Span {
                start: TimeMs::new(start),
                end: TimeMs::new(end),
            },
            params,
            marks: Vec::new(),
            confidence: None,
        }
    }

    /// The recording to 30,000 without `cut`, through the map's checked
    /// deserializer (`timemap.rs` stays the only caller of its constructor).
    fn map(cut: Option<(u32, u32)>) -> TimeMap {
        let source = |start: u32, end: u32| Segment::Source {
            src: Span {
                start: TimeMs::new(start),
                end: TimeMs::new(end),
            },
        };
        let segments = match cut {
            Some((start, end)) => vec![source(0, start), source(end, 30_000)],
            None => vec![source(0, 30_000)],
        };
        serde_json::from_value(json!({ "segments": segments })).unwrap()
    }

    fn recorded(item: &ValidItem) -> bool {
        too_short(item, &|ms: TimeMs| ms.get(), 0)
    }

    fn played(item: &ValidItem, map: &TimeMap) -> bool {
        too_short(item, &|ms: TimeMs| program_at(map, ms), SHAPE_OPEN_MS)
    }

    #[test]
    fn a_frame_of_two_seconds_is_kept_and_one_a_millisecond_shorter_is_not() {
        assert!(!recorded(&item(EventKind::ShapeFrame, (10_000, 12_000))));
        assert!(recorded(&item(EventKind::ShapeFrame, (10_000, 11_999))));
        // The 1.4 s of the real short.
        assert!(recorded(&item(EventKind::ShapeFrame, (10_000, 11_400))));
        assert!(!recorded(&item(EventKind::ShapeFrame, (10_000, 16_000))));
    }

    #[test]
    fn only_a_shape_frame_is_asked() {
        assert!(!recorded(&item(
            EventKind::DefinitionCard,
            (10_000, 10_500)
        )));
        assert!(!played(
            &item(EventKind::DefinitionCard, (10_000, 10_500)),
            &map(None)
        ));
    }

    #[test]
    fn a_cut_inside_the_frame_shortens_it_in_the_program() {
        // 2.6 s in the recording; a cut of 800 ms inside it leaves 1.8 s.
        let frame = item(EventKind::ShapeFrame, (10_000, 12_600));
        assert!(!recorded(&frame));
        assert!(!played(&frame, &map(None)));
        assert!(played(&frame, &map(Some((11_000, 11_800)))));
        // A cut of 600 ms leaves 2.0 s; a cut outside it changes nothing.
        assert!(!played(&frame, &map(Some((11_000, 11_600)))));
        assert!(!played(&frame, &map(Some((2_000, 6_000)))));
    }

    #[test]
    fn the_time_under_the_opening_is_not_counted() {
        // From 0 to 2,300: 1.8 s on the screen after the opening's 500 ms.
        assert!(!recorded(&item(EventKind::ShapeFrame, (0, 2_300))));
        assert!(played(&item(EventKind::ShapeFrame, (0, 2_300)), &map(None)));
        assert!(!played(
            &item(EventKind::ShapeFrame, (0, 2_500)),
            &map(None)
        ));
        assert!(!played(
            &item(EventKind::ShapeFrame, (500, 2_500)),
            &map(None)
        ));
    }
}
