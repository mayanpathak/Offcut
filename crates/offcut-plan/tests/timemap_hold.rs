#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.6b (P314, D-685, D-686, DC-31): `with_end_hold` appends the end card's
//! hold to a map that `build` made: the program grows by the hold, the hold
//! shows the last millisecond played, and every boundary of the map before it
//! stays where it was. `timemap_build.rs` (unedited) holds `build` itself.

use offcut_plan::config::END_CARD_DUR;
use offcut_plan::timemap::with_end_hold;
use offcut_types::{DurMs, OutMs, Segment, Span, SrcPos, TimeMap, TimeMapError, TimeMs};

fn src(start: u32, end: u32) -> Segment {
    Segment::Source {
        src: Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        },
    }
}

/// A map with two cuts, as `build` makes them.
fn cut_map() -> TimeMap {
    TimeMap::from_segments(vec![src(0, 4_000), src(4_600, 9_000), src(9_500, 12_000)]).unwrap()
}

#[test]
fn the_end_card_lasts_two_and_a_half_seconds() {
    assert_eq!(END_CARD_DUR, DurMs::new(2_500));
}

#[test]
fn the_held_map_is_the_map_then_the_hold_on_its_last_played_millisecond() {
    for map in [TimeMap::identity(DurMs::new(30_000)), cut_map()] {
        let held = with_end_hold(&map, END_CARD_DUR).unwrap();
        let before = map.out_duration().get();
        let last = match map.segments().last() {
            Some(Segment::Source { src }) => src.end.get() - 1,
            other => panic!("a built map ends in a source segment: {other:?}"),
        };
        // The duration is the old one plus the hold.
        assert_eq!(held.out_duration(), DurMs::new(before + 2_500));
        // The map's own segments are kept as they were, the hold after them.
        let (hold, kept) = held.segments().split_last().unwrap();
        assert_eq!(kept, map.segments());
        assert_eq!(
            *hold,
            Segment::Hold {
                at: TimeMs::new(last),
                dur: END_CARD_DUR
            }
        );
        // Inside the hold, and past it, the recording is held on that millisecond.
        for t in [before, before + 1_250, before + 2_499, before + 9_000] {
            assert_eq!(held.to_src(OutMs::new(t)), SrcPos::Held(TimeMs::new(last)));
        }
        // Before it, every program time reads the recording as the map did.
        for t in (0..before).step_by(250) {
            assert_eq!(held.to_src(OutMs::new(t)), map.to_src(OutMs::new(t)));
        }
        for t in (0..=last + 1).step_by(250) {
            assert_eq!(held.to_out(TimeMs::new(t)), map.to_out(TimeMs::new(t)));
        }
        // `joins()` is unchanged: the map's joins, then the hold's boundary.
        let mut joins = map.joins();
        joins.push(OutMs::new(before));
        assert_eq!(held.joins(), joins);
    }
}

#[test]
fn an_empty_hold_is_refused_by_the_checked_constructor() {
    assert_eq!(
        with_end_hold(&cut_map(), DurMs::new(0)),
        Err(TimeMapError::EmptyHold)
    );
}
