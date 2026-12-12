//! V6.6b (QT10; the founder, 2026-12-11: "vary the transitions"). The model
//! chooses where a transition goes and was also asked to choose its shape,
//! and it chose the same few: of 21 transitions kept in 12 real plans, 7
//! were the circle, 7 the diagonal, 6 the slide, 1 the blinds and none the
//! shutter. So the shape is no longer the model's: the transitions a plan
//! keeps take the five shapes in turn, in the order of `TransitionId::ALL`,
//! and the turn starts at a shape that follows from the plan's own first
//! transition (the second it lands on), so one clip does not open with the
//! same shape as the next.
//!
//! A rule of its own after `validate`, which is not edited (plan §15.2), as
//! `wipes_kept`, `frames_kept` and `moments_kept` are: a pass over their
//! answer, called after them (`offcut-wasm-render/src/look_api.rs`), so the
//! turn is over the transitions that are drawn. Where a transition lands is
//! not touched, and nothing is dropped. A plan without a transition comes
//! back as it is: every plan of catalog 2, which has no row for the kind.
//! The same plan gives the same shapes every time it is read.

use offcut_types::{EventParams, TransitionId};

use crate::validate::{ValidItem, ValidPlan};

/// The shape the turn starts at, for a first transition that lands at
/// `at_ms`: the whole second it lands on, over the five shapes.
fn first_shape(at_ms: u32) -> usize {
    (at_ms / 1000) as usize % TransitionId::ALL.len()
}

/// The transitions among `items` (in the plan's order, by start) given the
/// five shapes in turn.
fn vary(items: &mut [ValidItem]) {
    let mut next: Option<usize> = None;
    for item in items {
        if let EventParams::Transition { at, .. } = item.params {
            let turn = next.unwrap_or_else(|| first_shape(at.get()));
            if let Some(wipe) = TransitionId::ALL.get(turn % TransitionId::ALL.len()) {
                item.params = EventParams::Transition { at, wipe: *wipe };
            }
            next = Some(turn + 1);
        }
    }
}

/// `plan` with its transitions' shapes taken in turn. Nothing else of the
/// plan is changed, and a plan with no transition is returned as it came.
pub fn wipes_varied(mut plan: ValidPlan) -> ValidPlan {
    vary(plan.items_mut());
    plan
}

#[cfg(test)]
mod tests {
    use offcut_types::{EventId, EventKind, Span, TimeMs, WordIdx, WordRange};

    use super::*;

    fn item(kind: EventKind, start: u32, params: EventParams) -> ValidItem {
        ValidItem {
            id: EventId::new(u64::from(start)),
            kind,
            anchors: WordRange {
                start: WordIdx::new(start / 500),
                end: WordIdx::new(start / 500 + 1),
            },
            span: Span {
                start: TimeMs::new(start),
                end: TimeMs::new(start + 600),
            },
            params,
            marks: vec![TimeMs::new(start)],
            confidence: None,
        }
    }

    fn wipe(start: u32, wipe: TransitionId) -> ValidItem {
        let params = EventParams::Transition {
            at: TimeMs::new(start),
            wipe,
        };
        item(EventKind::Transition, start, params)
    }

    fn card(start: u32) -> ValidItem {
        let params = EventParams::DefinitionCard {
            term: "term".to_owned(),
            gloss: "gloss".to_owned(),
        };
        item(EventKind::DefinitionCard, start, params)
    }

    fn shapes(items: &[ValidItem]) -> Vec<TransitionId> {
        items
            .iter()
            .filter_map(|item| {
                if let EventParams::Transition { wipe, .. } = item.params {
                    Some(wipe)
                } else {
                    None
                }
            })
            .collect()
    }

    #[test]
    fn a_plans_transitions_take_the_five_shapes_in_turn_whatever_the_model_named() {
        // The model named the circle every time; the first lands in second 7: the slide (7 mod 5 is 2).
        let mut items: Vec<ValidItem> = [7_400, 15_000, 24_100, 33_000, 41_000, 50_500]
            .into_iter()
            .map(|at| wipe(at, TransitionId::CircleWipe))
            .collect();
        vary(&mut items);
        assert_eq!(
            shapes(&items),
            [
                TransitionId::SlideWipe,
                TransitionId::BlindsWipe,
                TransitionId::ShutterWipe,
                TransitionId::CircleWipe,
                TransitionId::DiagonalWipe,
                TransitionId::SlideWipe,
            ]
        );
    }

    #[test]
    fn the_turn_starts_at_the_shape_of_the_second_the_first_transition_lands_on() {
        for (at, first) in [
            (5_000, TransitionId::CircleWipe),
            (6_999, TransitionId::DiagonalWipe),
            (12_300, TransitionId::SlideWipe),
            (3_000, TransitionId::BlindsWipe),
            (44_900, TransitionId::ShutterWipe),
        ] {
            let mut items = vec![
                wipe(at, TransitionId::DiagonalWipe),
                wipe(at + 9_000, TransitionId::DiagonalWipe),
            ];
            vary(&mut items);
            let got = shapes(&items);
            assert_eq!(got[0], first, "{at}");
            assert_ne!(got[0], got[1], "{at}");
        }
    }

    #[test]
    fn only_a_transitions_shape_changes_and_the_same_plan_gives_the_same_shapes() {
        let before = vec![
            card(2_000),
            wipe(9_000, TransitionId::CircleWipe),
            card(14_000),
            wipe(21_000, TransitionId::CircleWipe),
        ];
        let mut once = before.clone();
        vary(&mut once);
        // The cards are as they were; a transition keeps its word, its time and its place in the plan.
        assert_eq!(once[0], before[0]);
        assert_eq!(once[2], before[2]);
        for i in [1, 3] {
            assert_eq!(
                (
                    once[i].id,
                    once[i].kind,
                    once[i].anchors,
                    once[i].span,
                    &once[i].marks
                ),
                (
                    before[i].id,
                    before[i].kind,
                    before[i].anchors,
                    before[i].span,
                    &before[i].marks
                )
            );
            let (EventParams::Transition { at: is, .. }, EventParams::Transition { at: was, .. }) =
                (&once[i].params, &before[i].params)
            else {
                panic!("a transition");
            };
            assert_eq!(is, was);
        }
        let mut twice = once.clone();
        vary(&mut twice);
        assert_eq!(twice, once);
    }

    #[test]
    fn a_plan_without_a_transition_is_as_it_came() {
        let before = vec![card(2_000), card(14_000)];
        let mut after = before.clone();
        vary(&mut after);
        assert_eq!(after, before);
        let mut none: Vec<ValidItem> = Vec::new();
        vary(&mut none);
        assert!(none.is_empty());
    }
}
