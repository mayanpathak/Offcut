//! V6.6b (v6.6bimplementation D-711, P321c): the text moment's own rule, a
//! pass over what `validate` answers. `validate` is not edited (plan §15.2):
//! V-6 there lets the earlier anchor win a zone and V-9 the earlier visual,
//! and the moment must be the one dropped whichever is earlier (D-709: the
//! cards are proven, this is new). So the moment takes a zone of its own
//! (`MOMENT_ZONE`), V-9 does not count it, and this pass drops it where it
//! would stand over another visual, too near the short's start or end, or
//! for too short or too long a time. A plan without a moment comes back as
//! it is: every plan of catalog 2, which has no row for the kind.
//!
//! Called where `quotes_as_edited` is: the worker's `validate_at` and
//! `valid_on_clip_at` at catalog 4 (`offcut-wasm-render/src/look_api.rs`)
//! and the scene tests' helper.

use offcut_types::{DropReason, Dropped, EventKind, Transcript};

use crate::validate::{EVENT_HOLD_MS, ValidItem, ValidPlan};

/// The fewest and the most words a moment shows (D-710).
pub const MOMENT_MIN_WORDS: u32 = 4;
pub const MOMENT_MAX_WORDS: u32 = 9;
/// How long the block stays after its last word ends (D-711).
pub const MOMENT_HOLD_MS: u32 = 400;
/// The scrim's fade, in and out (D-712).
pub const MOMENT_FADE_MS: u32 = 160;
/// The shortest and the longest frame (span, hold and fade) a moment takes.
pub const MOMENT_MIN_MS: u32 = 1_600;
pub const MOMENT_MAX_MS: u32 = 4_500;
/// The opening reveal's and the hook's room: no moment starts before this
/// after the first word's start.
pub const MOMENT_START_MS: u32 = 3_000;
/// The end card's room: a moment's frame ends this much before the last
/// word's end, at the latest.
pub const MOMENT_TAIL_MS: u32 = 2_500;

/// The frame a moment takes from its words' span `(start, end)`: from its
/// first word's start to its last word's end, then the hold and the scrim's
/// fade-out. The scene measures the same frame in program time.
pub fn moment_frame((start, end): (u32, u32)) -> (u32, u32) {
    let until = end
        .saturating_add(MOMENT_HOLD_MS)
        .saturating_add(MOMENT_FADE_MS);
    (start, until)
}

/// Whether a kept item of `kind` stands on the screen as a visual a moment
/// may not cover. The hook and the end card are items of the whole clip:
/// their rooms are `MOMENT_START_MS` and `MOMENT_TAIL_MS`. The captions' own
/// marks and the camera are under the moment's scrim, not beside it.
fn covers(kind: EventKind) -> bool {
    match kind {
        EventKind::NumberReveal
        | EventKind::ListReveal
        | EventKind::FromTo
        | EventKind::IconPop
        | EventKind::Emoji
        | EventKind::ListBuilder
        | EventKind::NumberMoment
        | EventKind::QuoteCard
        | EventKind::Versus
        | EventKind::DefinitionCard
        | EventKind::StepTracker
        | EventKind::Timeline
        | EventKind::Checklist
        | EventKind::ShapeFrame
        | EventKind::Transition => true,
        EventKind::KeywordPop
        | EventKind::Emphasis
        | EventKind::PunchIn
        | EventKind::HookTitle
        | EventKind::EndCard
        | EventKind::KineticMoment => false,
    }
}

/// Why `moment` is dropped beside `items`, or `None` to keep it: its frame
/// shorter than `MOMENT_MIN_MS` or longer than `MOMENT_MAX_MS`
/// (`AnchorRule`); before the first word's start and `MOMENT_START_MS`, or
/// after the last word's end less `MOMENT_TAIL_MS` (`ZoneTaken`); over any
/// visual, its span and the event zone's hold (`ZoneTaken`).
fn refused(moment: &ValidItem, items: &[ValidItem], t: &Transcript) -> Option<DropReason> {
    let (from, until) = moment_frame((moment.span.start.get(), moment.span.end.get()));
    if !(MOMENT_MIN_MS..=MOMENT_MAX_MS).contains(&until.saturating_sub(from)) {
        return Some(DropReason::AnchorRule);
    }
    let first = t.words.first().map_or(0, |word| word.start_ms.get());
    let last = t.words.last().map_or(0, |word| word.end_ms.get());
    if from < first.saturating_add(MOMENT_START_MS) || until > last.saturating_sub(MOMENT_TAIL_MS) {
        return Some(DropReason::ZoneTaken);
    }
    let over = items.iter().filter(|item| covers(item.kind)).any(|item| {
        let held = item.span.end.get().saturating_add(EVENT_HOLD_MS);
        item.span.start.get() < until && from < held
    });
    over.then_some(DropReason::ZoneTaken)
}

/// `plan` without the moments D-711 refuses, and what was dropped; a plan
/// without a moment comes back as it is, with nothing dropped.
pub fn moments_kept(mut plan: ValidPlan, t: &Transcript) -> (ValidPlan, Vec<Dropped>) {
    let items = plan.items();
    let refusals: Vec<(usize, DropReason)> = items
        .iter()
        .enumerate()
        .filter(|(_, item)| item.kind == EventKind::KineticMoment)
        .filter_map(|(at, item)| refused(item, items, t).map(|reason| (at, reason)))
        .collect();
    if refusals.is_empty() {
        return (plan, Vec::new());
    }
    let dropped = refusals
        .iter()
        .map(|&(_, reason)| Dropped {
            kind: Some(EventKind::KineticMoment),
            reason,
        })
        .collect();
    let mut at = 0_usize;
    plan.retain_items(|_| {
        let keep = !refusals.iter().any(|&(i, _)| i == at);
        at = at.saturating_add(1);
        keep
    });
    (plan, dropped)
}

#[cfg(test)]
mod tests {
    use offcut_types::{EventId, EventParams, Span, TimeMs, WordIdx, WordRange};
    use serde_json::json;

    use super::*;

    /// 60 words, one every 500 ms from 0: the clip's words end at 29,800.
    fn transcript() -> Transcript {
        let words: Vec<_> = (0u32..60)
            .map(|i| json!({ "text": "word", "start_ms": i * 500, "end_ms": i * 500 + 300, "confidence": 1.0 }))
            .collect();
        serde_json::from_value(json!({
            "words": words, "sentences": [], "numbers": [], "model_version": "t"
        }))
        .unwrap()
    }

    fn item(kind: EventKind, (start, end): (u32, u32), params: EventParams) -> ValidItem {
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

    fn moment((start, end): (u32, u32)) -> ValidItem {
        let words = vec!["edit".to_owned(); 5];
        let params = EventParams::KineticMoment {
            words,
            keys: vec![0],
        };
        item(EventKind::KineticMoment, (start, end), params)
    }

    fn card((start, end): (u32, u32)) -> ValidItem {
        let params = EventParams::DefinitionCard {
            term: "term".to_owned(),
            gloss: "gloss".to_owned(),
        };
        item(EventKind::DefinitionCard, (start, end), params)
    }

    #[test]
    fn the_frame_is_the_words_then_the_hold_and_the_fade() {
        assert_eq!(moment_frame((10_000, 12_300)), (10_000, 12_860));
    }

    #[test]
    fn a_moment_in_its_room_and_clear_of_every_visual_is_kept() {
        let t = transcript();
        let m = moment((10_000, 12_300));
        assert_eq!(refused(&m, std::slice::from_ref(&m), &t), None);
    }

    #[test]
    fn a_frame_too_short_or_too_long_is_refused() {
        let t = transcript();
        // 1,000 + 560 = 1,560 ms < 1,600; 4,000 + 560 = 4,560 ms > 4,500.
        for span in [(10_000, 11_000), (10_000, 14_000)] {
            assert_eq!(
                refused(&moment(span), &[], &t),
                Some(DropReason::AnchorRule),
                "{span:?}"
            );
        }
        // Both bounds are allowed.
        for span in [(10_000, 11_040), (10_000, 13_940)] {
            assert_eq!(refused(&moment(span), &[], &t), None, "{span:?}");
        }
    }

    #[test]
    fn the_first_3_s_and_the_last_2_5_s_are_not_the_moment_s() {
        let t = transcript();
        assert_eq!(
            refused(&moment((2_999, 5_000)), &[], &t),
            Some(DropReason::ZoneTaken)
        );
        assert_eq!(refused(&moment((3_000, 5_000)), &[], &t), None);
        // The last word ends at 29,800: the frame may end at 27,300.
        assert_eq!(refused(&moment((24_000, 26_740)), &[], &t), None);
        assert_eq!(
            refused(&moment((24_000, 26_741)), &[], &t),
            Some(DropReason::ZoneTaken)
        );
    }

    #[test]
    fn a_moment_over_a_visual_is_the_one_refused_whichever_comes_first() {
        let t = transcript();
        let m = moment((10_000, 12_300));
        // A card before it, still held (its end + 1,500 ms) at the moment's start.
        let before = card((7_000, 8_600));
        assert_eq!(
            refused(&m, &[before, m.clone()], &t),
            Some(DropReason::ZoneTaken)
        );
        // One after it, starting inside the moment's frame.
        let after = card((12_800, 14_000));
        assert_eq!(
            refused(&m, &[m.clone(), after], &t),
            Some(DropReason::ZoneTaken)
        );
        // Clear on both sides: the card's hold ends at the moment's start; the next starts at its frame's end.
        let clear = [card((7_000, 8_500)), m.clone(), card((12_860, 14_000))];
        assert_eq!(refused(&m, &clear, &t), None);
    }

    #[test]
    fn the_caption_marks_the_camera_the_hook_and_the_end_card_do_not_refuse_it() {
        let t = transcript();
        let m = moment((10_000, 12_300));
        let whole = (0, 29_500);
        let others = [
            item(
                EventKind::KeywordPop,
                (10_500, 10_500),
                EventParams::KeywordPop {
                    word: WordIdx::new(21),
                },
            ),
            item(
                EventKind::HookTitle,
                whole,
                EventParams::HookTitle {
                    text: "hook".to_owned(),
                    accent: 0,
                },
            ),
            item(
                EventKind::EndCard,
                whole,
                EventParams::EndCard {
                    cta: "Follow".to_owned(),
                },
            ),
        ];
        assert_eq!(refused(&m, &others, &t), None);
    }

    #[test]
    fn every_kind_is_named_once_by_the_cover_list() {
        // The arms are exhaustive (no wildcard): a kind added later must be placed.
        assert!(covers(EventKind::Checklist) && covers(EventKind::Emoji));
        assert!(!covers(EventKind::KineticMoment) && !covers(EventKind::EndCard));
    }
}
