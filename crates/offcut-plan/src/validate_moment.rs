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
//! QT1 (the founder: more transitions and more text moments; with four
//! transitions a clip, 4 of 12 real moments met one): a transition is the
//! one exception. It no longer refuses a moment; the transition whose wipe
//! would sweep a kept moment's frame is dropped instead (`swept`, `Density`).
//!
//! Called where `quotes_as_edited` is: the worker's `validate_at` and
//! `valid_on_clip_at` at catalog 4 (`offcut-wasm-render/src/look_api.rs`)
//! and the scene tests' helper. P321f: where the scene's map is known (the
//! worker's scene and the list of kept items), `moments_kept_on_map` then
//! asks the same in program time.

use offcut_types::{
    DropReason, Dropped, EditPlan, EventKind, ItemParams, Segment, TimeMap, TimeMs, Transcript,
    WordIdx,
};

use crate::validate::{EVENT_HOLD_MS, ValidItem, ValidPlan};

/// The fewest and the most words a moment shows (D-710).
pub const MOMENT_MIN_WORDS: u32 = 4;
/// The most: 6 since P327d (the founder at CP 3, 2026-12-10; 9 until then).
pub const MOMENT_MAX_WORDS: u32 = 6;
/// How long the block stays after its last word ends (D-711).
pub const MOMENT_HOLD_MS: u32 = 400;
/// The scrim's fade, in and out (D-712).
pub const MOMENT_FADE_MS: u32 = 160;
/// The shortest and the longest frame (span, hold and fade) a moment takes.
pub const MOMENT_MIN_MS: u32 = 1_600;
pub const MOMENT_MAX_MS: u32 = 4_500;
/// QT1 (2026-12-11): a moment's frame lasts at least this long: a line said
/// faster is held longer after its last word, not dropped (3 of 8 moments of
/// 12 real plans were dropped as too short, one by 20 ms).
pub const MOMENT_FLOOR_MS: u32 = 1_800;
/// QT1: and its words take at least this long to say; a line said faster
/// than that is not one a viewer can read word by word.
pub const MOMENT_MIN_SAID_MS: u32 = 600;
/// The opening reveal's and the hook's room: no moment starts before this
/// after the first word's start.
pub const MOMENT_START_MS: u32 = 3_000;
/// The end card's room: a moment's frame ends this much before the last
/// word's end, at the latest.
pub const MOMENT_TAIL_MS: u32 = 2_500;
/// What a card stays on the screen after its hold, fading: the scene's
/// `CARD_OUT_MS` (`offcut-scene/src/card.rs`; its tests hold the two equal).
pub const MOMENT_CARD_OUT_MS: u32 = 200;
/// QT1: a wipe covers the canvas for 200 ms each side of its word's start.
/// None sweeps from this long before a kept moment's frame to this long
/// after it: that transition is dropped (`Density`) and the moment stays.
pub const MOMENT_WIPE_MS: u32 = 500;

/// The frame a moment takes from its words' span `(start, end)`: from its
/// first word's start to its last word's end, then the hold and the scrim's
/// fade-out; QT1: `MOMENT_FLOOR_MS` at least, the hold made longer for a line
/// said fast. The scene measures the same frame in program time.
pub fn moment_frame((start, end): (u32, u32)) -> (u32, u32) {
    let until = end
        .saturating_add(MOMENT_HOLD_MS)
        .saturating_add(MOMENT_FADE_MS);
    (start, until.max(start.saturating_add(MOMENT_FLOOR_MS)))
}

/// QT1: the room a moment's frame leaves before the last word's end:
/// `MOMENT_TAIL_MS` for the end card when the short has one (`end_card`),
/// none without one (a moment near the end of 12 real plans was dropped for
/// an end card its plan did not have).
pub fn moment_tail(end_card: bool) -> u32 {
    if end_card { MOMENT_TAIL_MS } else { 0 }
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
        | EventKind::ShapeFrame => true,
        // QT1: a transition gives way to the moment (`swept`), not the moment to it.
        EventKind::Transition
        | EventKind::KeywordPop
        | EventKind::Emphasis
        | EventKind::PunchIn
        | EventKind::HookTitle
        | EventKind::EndCard
        | EventKind::KineticMoment => false,
    }
}

/// Why `moment` is dropped beside `items`, or `None` to keep it: its words
/// said in under `MOMENT_MIN_SAID_MS`, or its frame longer than
/// `MOMENT_MAX_MS` (`AnchorRule`; QT1: a frame is `MOMENT_FLOOR_MS` at
/// least, so none is too short); before the first word's start and
/// `MOMENT_START_MS`, or after the last word's end less `moment_tail`
/// (`ZoneTaken`); over any visual but a transition, its span and the event
/// zone's hold (`ZoneTaken`). In the recording's time, as D-711 reads it.
fn refused(moment: &ValidItem, items: &[ValidItem], t: &Transcript) -> Option<DropReason> {
    refused_on(moment, items, t, (&|ms: TimeMs| ms.get(), 0))
}

/// `refused` on a clock: `at` the time of a recording instant, and `out`
/// what a card stays after its hold, fading.
fn refused_on(
    moment: &ValidItem,
    items: &[ValidItem],
    t: &Transcript,
    (at, out): (&dyn Fn(TimeMs) -> u32, u32),
) -> Option<DropReason> {
    let said = (at(moment.span.start), at(moment.span.end));
    let (from, until) = moment_frame(said);
    if said.1.saturating_sub(said.0) < MOMENT_MIN_SAID_MS
        || !(MOMENT_MIN_MS..=MOMENT_MAX_MS).contains(&until.saturating_sub(from))
    {
        return Some(DropReason::AnchorRule);
    }
    let first = t.words.first().map_or(0, |word| at(word.start_ms));
    let last = t.words.last().map_or(0, |word| at(word.end_ms));
    let tail = moment_tail(items.iter().any(|item| item.kind == EventKind::EndCard));
    if from < first.saturating_add(MOMENT_START_MS) || until > last.saturating_sub(tail) {
        return Some(DropReason::ZoneTaken);
    }
    let over = items.iter().filter(|item| covers(item.kind)).any(|item| {
        let held = at(item.span.end)
            .saturating_add(EVENT_HOLD_MS)
            .saturating_add(out);
        at(item.span.start) < until && from < held
    });
    over.then_some(DropReason::ZoneTaken)
}

/// The program time of recording time `t` on `map`; where `t` is not played,
/// the program time of the next instant that is (past the last, the
/// program's end).
pub(crate) fn program_at(map: &TimeMap, t: TimeMs) -> u32 {
    if let Some(out) = map.to_out(t) {
        return out.get();
    }
    let mut out = 0_u32;
    for segment in map.segments() {
        let len = match segment {
            Segment::Source { src } if src.start > t => return out,
            Segment::Source { src } => src.end.get().saturating_sub(src.start.get()),
            Segment::Hold { dur, .. } => dur.get(),
        };
        out = out.saturating_add(len);
    }
    out
}

/// `plan` without the moments D-711 refuses, and what was dropped; a plan
/// without a moment comes back as it is, with nothing dropped.
pub fn moments_kept(plan: ValidPlan, t: &Transcript) -> (ValidPlan, Vec<Dropped>) {
    without_refused(
        plan,
        &|moment, items| refused(moment, items, t),
        &|ms: TimeMs| ms.get(),
    )
}

/// V6.6b (P321f, D-711 as run): the same rule again in program time, on
/// `map`, the map the scene is built on, after `moments_kept`. The cuts
/// shorten a pause, so a moment clear of a card in the recording may meet it
/// in the program; and a card stays on the screen after its hold while it
/// fades (`MOMENT_CARD_OUT_MS`). A plan without a moment comes back as it is.
pub fn moments_kept_on_map(
    plan: ValidPlan,
    t: &Transcript,
    map: &TimeMap,
) -> (ValidPlan, Vec<Dropped>) {
    let at = |ms: TimeMs| program_at(map, ms);
    without_refused(
        plan,
        &|moment, items| refused_on(moment, items, t, (&at, MOMENT_CARD_OUT_MS)),
        &at,
    )
}

/// QT19 (Entry 306, known issue 9): `moments_kept_on_map` with one more
/// refusal, `also`, asked of each moment the rule keeps: the scene's own
/// (`offcut-scene`'s `refused_on_scene`, on the same map). A moment the
/// picture would not draw is then dropped here, where the Visuals list reads
/// the plan, and a wipe only it swept is kept. `also` answering `None` for
/// every moment is `moments_kept_on_map`.
pub fn moments_kept_on_map_with(
    plan: ValidPlan,
    t: &Transcript,
    map: &TimeMap,
    also: &dyn Fn(&ValidItem) -> Option<DropReason>,
) -> (ValidPlan, Vec<Dropped>) {
    let at = |ms: TimeMs| program_at(map, ms);
    without_refused(
        plan,
        &|moment, items| {
            refused_on(moment, items, t, (&at, MOMENT_CARD_OUT_MS)).or_else(|| also(moment))
        },
        &at,
    )
}

/// V6.6b (P325, the founder's B5-Q4): a model often writes a moment's last
/// word where the anchors' end belongs, one word early (TE-49: 4 of 15 real
/// plans had the `key` right after the anchors; P325's 12 real plans: 6 of
/// their 11 moments end one word before their sentence does, "America didn't
/// lose the" before "war."). `plan` with each such moment's anchors extended
/// by that one word: a moment whose `key` or `also` is the word right after
/// its anchors, and a moment whose anchors end one word before the end of
/// the sentence of `t` their last word is in. Nothing is decided here: every
/// rule is then asked of the mended item as of any other, so a moment the
/// word takes out of its sentence, or past 6 words, or past its frame's
/// room, is dropped as it would be had the model written it so. Any other
/// item, and a plan without such a moment, comes back as it is.
///
/// QT1 (24 real plans: 2 of 27 moments named an `also` outside their line):
/// `also` is the optional second word. One that is not a word of the mended
/// line, or is the key again, is left out, and the line is judged without
/// it. The `key` is never mended: a line without its key is dropped.
///
/// `validate` is not edited (plan section 15.2): the worker calls this
/// before it, where `admit` is called, at catalog 4 only.
pub fn anchors_mended(mut plan: EditPlan, t: &Transcript) -> EditPlan {
    for item in &mut plan.items {
        let ItemParams::KineticMoment { key, also } = &item.params else {
            continue;
        };
        let end = item.anchors.end;
        if item.kind != EventKind::KineticMoment || item.anchors.start >= end {
            continue;
        }
        let next = WordIdx::new(end.get().saturating_add(1));
        let keyed = *key == end || *also == Some(end);
        let short = t
            .sentences
            .iter()
            .any(|sentence| sentence.words.start < end && sentence.words.end == next);
        if keyed || short {
            item.anchors.end = next;
        }
        let (first, last) = (item.anchors.start, item.anchors.end);
        if let ItemParams::KineticMoment { key, also } = &mut item.params
            && also.is_some_and(|word| word < first || word >= last || word == *key)
        {
            *also = None;
        }
    }
    plan
}

/// Whether `item` is a transition whose wipe would sweep over `moment`'s
/// frame on the clock `at`, or within `MOMENT_WIPE_MS` of it.
fn swept(item: &ValidItem, moment: &ValidItem, at: &dyn Fn(TimeMs) -> u32) -> bool {
    let (from, until) = moment_frame((at(moment.span.start), at(moment.span.end)));
    let wipe = at(item.span.start);
    item.kind == EventKind::Transition
        && wipe.saturating_add(MOMENT_WIPE_MS) > from
        && wipe < until.saturating_add(MOMENT_WIPE_MS)
}

/// What goes of `items`, by its place: each moment `refuse` names a reason
/// for, then (QT1) each transition a kept moment's frame leaves no room for.
fn gone(
    items: &[ValidItem],
    refuse: &dyn Fn(&ValidItem, &[ValidItem]) -> Option<DropReason>,
    at: &dyn Fn(TimeMs) -> u32,
) -> Vec<(usize, EventKind, DropReason)> {
    let mut out: Vec<(usize, EventKind, DropReason)> = items
        .iter()
        .enumerate()
        .filter(|(_, item)| item.kind == EventKind::KineticMoment)
        .filter_map(|(i, item)| refuse(item, items).map(|reason| (i, item.kind, reason)))
        .collect();
    let kept: Vec<&ValidItem> = items
        .iter()
        .enumerate()
        .filter(|(i, item)| {
            item.kind == EventKind::KineticMoment && !out.iter().any(|&(j, _, _)| j == *i)
        })
        .map(|(_, item)| item)
        .collect();
    let wipes: Vec<(usize, EventKind, DropReason)> = items
        .iter()
        .enumerate()
        .filter(|(_, item)| kept.iter().any(|moment| swept(item, moment, at)))
        .map(|(i, item)| (i, item.kind, DropReason::Density))
        .collect();
    out.extend(wipes);
    out
}

/// `plan` without the moments `refuse` names a reason for and without the
/// transitions a kept moment leaves no room for (`gone`), and the drops.
fn without_refused(
    mut plan: ValidPlan,
    refuse: &dyn Fn(&ValidItem, &[ValidItem]) -> Option<DropReason>,
    at: &dyn Fn(TimeMs) -> u32,
) -> (ValidPlan, Vec<Dropped>) {
    let out = gone(plan.items(), refuse, at);
    if out.is_empty() {
        return (plan, Vec::new());
    }
    let dropped = out
        .iter()
        .map(|&(_, kind, reason)| Dropped {
            kind: Some(kind),
            reason,
        })
        .collect();
    let mut place = 0_usize;
    plan.retain_items(|_| {
        let keep = !out.iter().any(|&(i, _, _)| i == place);
        place = place.saturating_add(1);
        keep
    });
    (plan, dropped)
}

#[cfg(test)]
mod tests {
    use offcut_types::{EventId, EventParams, Span, TimeMs, TransitionId, WordIdx, WordRange};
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

    /// QT1: a line said in under 1,240 ms is held until its frame is 1,800 ms.
    #[test]
    fn a_line_said_fast_is_held_to_the_floor() {
        assert_eq!(moment_frame((10_000, 11_000)), (10_000, 11_800));
        assert_eq!(moment_frame((10_000, 10_600)), (10_000, 11_800));
        // From 1,240 ms said, the frame is the words, the hold and the fade.
        assert_eq!(moment_frame((10_000, 11_240)), (10_000, 11_800));
        assert_eq!(moment_frame((10_000, 11_241)), (10_000, 11_801));
    }

    #[test]
    fn a_moment_in_its_room_and_clear_of_every_visual_is_kept() {
        let t = transcript();
        let m = moment((10_000, 12_300));
        assert_eq!(refused(&m, std::slice::from_ref(&m), &t), None);
    }

    /// QT1: was "a frame too short": a line of 1,000 ms (1,560 ms with its hold
    /// and fade, under 1,600) was refused; it is held to the floor and kept.
    #[test]
    fn a_line_said_too_fast_or_a_frame_too_long_is_refused() {
        let t = transcript();
        // Said in 599 ms; 4,000 + 560 = 4,560 ms > 4,500.
        for span in [(10_000, 10_599), (10_000, 14_000)] {
            assert_eq!(
                refused(&moment(span), &[], &t),
                Some(DropReason::AnchorRule),
                "{span:?}"
            );
        }
        // Both bounds are allowed, and so is the line the old least refused.
        for span in [(10_000, 10_600), (10_000, 11_000), (10_000, 13_940)] {
            assert_eq!(refused(&moment(span), &[], &t), None, "{span:?}");
        }
    }

    #[test]
    fn the_first_3_s_and_with_an_end_card_the_last_2_5_s_are_not_the_moment_s() {
        let t = transcript();
        assert_eq!(
            refused(&moment((2_999, 5_000)), &[], &t),
            Some(DropReason::ZoneTaken)
        );
        assert_eq!(refused(&moment((3_000, 5_000)), &[], &t), None);
        // The last word ends at 29,800. With an end card the frame may end at 27,300.
        let end_card = [item(
            EventKind::EndCard,
            (0, 29_500),
            EventParams::EndCard {
                cta: "Follow".to_owned(),
            },
        )];
        assert_eq!(moment_tail(true), MOMENT_TAIL_MS);
        assert_eq!(refused(&moment((24_000, 26_740)), &end_card, &t), None);
        assert_eq!(
            refused(&moment((24_000, 26_741)), &end_card, &t),
            Some(DropReason::ZoneTaken)
        );
        // QT1: without one the room is not kept: the frame may end with the last word.
        assert_eq!(moment_tail(false), 0);
        assert_eq!(refused(&moment((24_000, 26_741)), &[], &t), None);
        assert_eq!(refused(&moment((26_000, 29_240)), &[], &t), None);
        assert_eq!(
            refused(&moment((26_000, 29_241)), &[], &t),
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

    /// The recording to 30,000 without `cut`, one cut (none for `None`),
    /// through the map's checked deserializer: `timemap.rs` stays the only
    /// caller of its constructor (`timemap_build`'s guard).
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

    /// `refused` on the program's clock of `map`, as `moments_kept_on_map` asks.
    fn refused_in(m: &ValidItem, items: &[ValidItem], map: &TimeMap) -> Option<DropReason> {
        let at = |ms: TimeMs| program_at(map, ms);
        refused_on(m, items, &transcript(), (&at, MOMENT_CARD_OUT_MS))
    }

    #[test]
    fn an_instant_cut_away_is_at_the_next_one_played() {
        let cut = map(Some((9_000, 9_400)));
        assert_eq!(program_at(&cut, TimeMs::new(8_000)), 8_000);
        assert_eq!(program_at(&cut, TimeMs::new(9_200)), 9_000);
        assert_eq!(program_at(&cut, TimeMs::new(10_000)), 9_600);
        assert_eq!(program_at(&cut, TimeMs::new(31_000)), 29_600);
    }

    #[test]
    fn in_the_program_a_card_s_fade_counts_too() {
        let t = transcript();
        let m = moment((10_000, 12_300));
        // Held until 10,000, the moment's start: the recording's rule keeps it ...
        let held = [card((7_000, 8_500)), m.clone()];
        assert_eq!(refused(&m, &held, &t), None);
        // ... but the card still fades for 200 ms: the program's rule refuses it.
        assert_eq!(
            refused_in(&m, &held, &map(None)),
            Some(DropReason::ZoneTaken)
        );
        // Faded out at 10,000: kept.
        let faded = [card((7_000, 8_300)), m.clone()];
        assert_eq!(refused_in(&m, &faded, &map(None)), None);
    }

    #[test]
    fn a_cut_between_a_card_and_the_moment_brings_them_together() {
        let m = moment((10_000, 12_300));
        // Clear by its fade with nothing cut; 400 ms cut from the pause before the moment: over it.
        let before = [card((7_000, 8_300)), m.clone()];
        assert_eq!(refused_in(&m, &before, &map(None)), None);
        assert_eq!(
            refused_in(&m, &before, &map(Some((9_000, 9_400)))),
            Some(DropReason::ZoneTaken)
        );
        // After it: the next card starts at 13,200, 340 ms after the frame; a 400 ms cut ends that.
        let after = [m.clone(), card((13_200, 14_000))];
        assert_eq!(refused_in(&m, &after, &map(None)), None);
        assert_eq!(
            refused_in(&m, &after, &map(Some((12_500, 12_900)))),
            Some(DropReason::ZoneTaken)
        );
    }

    #[test]
    fn every_kind_is_named_once_by_the_cover_list() {
        // The arms are exhaustive (no wildcard): a kind added later must be placed.
        assert!(covers(EventKind::Checklist) && covers(EventKind::Emoji));
        assert!(!covers(EventKind::KineticMoment) && !covers(EventKind::EndCard));
        // QT1: the transition gives way to the moment.
        assert!(!covers(EventKind::Transition));
    }

    fn wipe(at: u32) -> ValidItem {
        let params = EventParams::Transition {
            at: TimeMs::new(at),
            wipe: TransitionId::CircleWipe,
        };
        item(EventKind::Transition, (at, at), params)
    }

    fn gone_in(items: &[ValidItem], t: &Transcript) -> Vec<(usize, EventKind, DropReason)> {
        gone(items, &|m, all| refused(m, all, t), &|ms: TimeMs| ms.get())
    }

    #[test]
    fn a_transition_gives_way_to_a_kept_moment_and_never_refuses_it() {
        let t = transcript();
        // The frame: 10,000 to 12,860. A wipe 1 s before it, one inside it, one 1 s after.
        let m = moment((10_000, 12_300));
        assert_eq!(refused(&m, &[wipe(9_000), m.clone()], &t), None);
        let items = [wipe(9_000), m.clone(), wipe(11_000), wipe(13_860)];
        assert_eq!(
            gone_in(&items, &t),
            [(2, EventKind::Transition, DropReason::Density)]
        );
        // `MOMENT_WIPE_MS` each side: 9,500 is clear, 9,501 is not; 13,359 is not, 13,360 is.
        for (at, goes) in [
            (9_500, false),
            (9_501, true),
            (13_359, true),
            (13_360, false),
        ] {
            let swept = !gone_in(&[m.clone(), wipe(at)], &t).is_empty();
            assert_eq!(swept, goes, "{at}");
        }
        assert_eq!(MOMENT_WIPE_MS, 500);
    }

    #[test]
    fn a_refused_moment_takes_no_transition_with_it() {
        let t = transcript();
        // The moment stands on a card and goes; the wipe inside its frame stays.
        let m = moment((10_000, 12_300));
        let items = [card((9_000, 10_500)), m, wipe(11_000)];
        assert_eq!(
            gone_in(&items, &t),
            [(1, EventKind::KineticMoment, DropReason::ZoneTaken)]
        );
        // No moment: nothing goes.
        assert!(gone_in(&[card((9_000, 10_500)), wipe(11_000)], &t).is_empty());
    }
}
