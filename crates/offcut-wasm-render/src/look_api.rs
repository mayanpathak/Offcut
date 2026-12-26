//! V6.6b (v6.6bimplementation D-664, D-691): the worker validates a plan at
//! the catalog its input names. `validate_plan`'s, `set_scene`'s,
//! `validate_clip`'s and `build_time_map`'s inputs carry an optional
//! `catalog`; absent, it is catalog 2, and the plan is validated exactly as
//! before V6.6b. A build with `finished_look` names catalog 4.
//!
//! Whatever the catalog, a stored plan stamped 4 is read (`admit`): at catalog
//! 2 it keeps its old kinds and loses the rest (TS §41.3 rule 7), so a clip
//! made with the look opens in a build without it. A plan stamped 3, or 5 and
//! above, is refused as before.

use std::borrow::Cow;
use std::collections::BTreeMap;

use offcut_plan::catalog_look::known_catalog;
use offcut_plan::validate_look::{admit, quotes_as_edited, wipes_kept};
use offcut_plan::validate_moment::{anchors_mended, moments_kept, moments_kept_on_map_with};
use offcut_plan::validate_shape::{frames_kept, frames_kept_on_map};
use offcut_plan::validate_wipes::wipes_varied;
use offcut_plan::{
    CATALOG_LOOK, CATALOG_VERSION, Dropped, PlanConfig, PlanRejected, ValidItem, ValidPlan,
    validate_clip,
};
use offcut_render::scene::events::kinetic_moment::refused_on_scene;
use offcut_types::{DurMs, EditPlan, OutMs, TimeMap, Transcript, Unit, WordIdx};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::scene_api::refused_name;
use crate::session::RenderSession;
use crate::to_plain;

/// The catalog a worker input names: absent, catalog 2; a number that is no
/// catalog reads as catalog 2.
fn catalog_of(input: Option<u32>) -> u32 {
    known_catalog(input.unwrap_or(CATALOG_VERSION))
}

/// What `validate` answers.
type Validated = Result<(ValidPlan, Vec<Dropped>), PlanRejected>;

/// `validate` at the catalog of a worker input. `before` is `validate`, as
/// the call below it is written: it is given the plan through `admit`, and
/// the call's own config read at that catalog (at catalog 2, that config as
/// it is).
pub(crate) fn validate_at<F>(
    catalog: Option<u32>,
    before: F,
) -> impl Fn(EditPlan, &Transcript, &BTreeMap<WordIdx, String>, &PlanConfig) -> Validated
where
    F: Fn(EditPlan, &Transcript, &BTreeMap<WordIdx, String>, &PlanConfig) -> Validated,
{
    let catalog = catalog_of(catalog);
    move |plan, t, edits, cfg| {
        // P325 (B5-Q4): at catalog 4, a moment whose anchors end one word before
        // its key, or before its sentence's end, is mended first; at catalog 2 the
        // plan is given as it is.
        let plan = if catalog == CATALOG_VERSION {
            plan
        } else {
            anchors_mended(plan, t)
        };
        let validated = before(admit(plan), t, edits, &cfg.at_catalog(catalog));
        // P300 (D-667): a quote's text is the person's own words, exactly as
        // edited; a plan without a quote (every plan at catalog 2) is as it was.
        // P321c (D-711): then the text moment's rule; a plan without a moment
        // (every plan at catalog 2) is as it was, and nothing more is dropped.
        // P324 (D-684): between the two, no transition within 2.5 s of a card's
        // start; a plan without a transition (every plan at catalog 2) is as it was.
        // P327c (CP 3): then no shape frame under 2 s, before the moment's rule; a
        // plan without a shape frame (every plan at catalog 2) is as it was.
        // QT10: last, the transitions that are kept take the five shapes in turn; a
        // plan without a transition (every plan at catalog 2) is as it was.
        validated.map(|(valid, mut dropped)| {
            let (valid, wiped) = wipes_kept(quotes_as_edited(valid, t, edits));
            let (valid, short) = frames_kept(valid);
            let (valid, refused) = moments_kept(valid, t);
            dropped.extend(wiped);
            dropped.extend(short);
            dropped.extend(refused);
            (wipes_varied(valid), dropped)
        })
    }
}

/// V6.6b (P321f, D-711 as run): `validate_at` where the scene's map is known
/// (`set_scene` and the list of kept items it answers): then the text
/// moment's rule again in program time, on `map`; before it (P327c, CP 3) the
/// shape frame's 2 s, in program time too. A plan without a moment or a shape
/// frame (every plan at catalog 2) is as `validate_at` answers it.
pub(crate) fn validate_on_map_at<'m, F>(
    catalog: Option<u32>,
    before: F,
    map: &'m TimeMap,
) -> impl Fn(EditPlan, &Transcript, &BTreeMap<WordIdx, String>, &PlanConfig) -> Validated + 'm
where
    F: Fn(EditPlan, &Transcript, &BTreeMap<WordIdx, String>, &PlanConfig) -> Validated + 'm,
{
    let at = validate_at(catalog, before);
    move |plan, t, edits, cfg| {
        at(plan, t, edits, cfg).map(|(valid, mut dropped)| {
            // P327c (CP 3): the shape frame's 2 s again in program time, first.
            let (valid, short) = frames_kept_on_map(valid, map);
            // QT19 (Entry 306): and the scene's own refusal of a moment, so the list and the
            // picture keep the same moments.
            let scene = |moment: &ValidItem| refused_on_scene(moment, t, map);
            let (valid, refused) = moments_kept_on_map_with(valid, t, map, &scene);
            dropped.extend(short);
            dropped.extend(refused);
            (valid, dropped)
        })
    }
}

/// What `cuts_api.rs`' `valid_on_clip` answers.
type OnClip = Result<(ValidPlan, Vec<Dropped>), &'static str>;

/// `cuts_api.rs`' `valid_on_clip` at the catalog of a worker input. At
/// catalog 2 it is `before`, the function of before V6.6b, on the admitted
/// plan; at catalog 4 it is `validate_clip` with that catalog's config, and a
/// refusal is named as `before` names it.
pub(crate) fn valid_on_clip_at<F>(
    catalog: Option<u32>,
    before: F,
) -> impl Fn(EditPlan, &Transcript, &BTreeMap<WordIdx, String>, DurMs) -> OnClip
where
    F: Fn(EditPlan, &Transcript, &BTreeMap<WordIdx, String>, DurMs) -> OnClip,
{
    let catalog = catalog_of(catalog);
    move |plan, t, edits, duration| {
        let plan = admit(plan);
        if catalog == CATALOG_VERSION {
            return before(plan, t, edits, duration);
        }
        // P325 (B5-Q4): the moment's anchors mended, as in `validate_at`.
        let plan = anchors_mended(plan, t);
        validate_clip(plan, t, edits, &PlanConfig::for_catalog(catalog), duration)
            .map(|(valid, mut dropped)| {
                // P321c (D-711): the text moment's rule, after the quotes; P324
                // (D-684): the transition's rule between the two; P327c (CP 3):
                // then the shape frame's 2 s. QT10: last, the transitions' shapes in turn.
                let (valid, wiped) = wipes_kept(quotes_as_edited(valid, t, edits));
                let (valid, short) = frames_kept(valid);
                let (valid, refused) = moments_kept(valid, t);
                dropped.extend(wiped);
                dropped.extend(short);
                dropped.extend(refused);
                (wipes_varied(valid), dropped)
            })
            .map_err(|rejected| refused_name(rejected.reason))
    }
}

/// V6.6b (Entry 305, known issue 5): the word before a number that says it is
/// a year ("after 1947", "in 2000", "since 1990"), lower case, no closing mark.
const YEAR_CUES: [&str; 13] = [
    "in", "since", "after", "before", "by", "until", "till", "from", "around", "circa", "year",
    "during", "between",
];

/// V6.6b (Entry 305): whether a spoken number is a year as the captions show
/// one: a whole number from 1000 to 2100 with no unit (no currency, no
/// counting word), that is not a round hundred, or that follows a year cue.
fn is_year(value: f64, unit: &Unit, before: Option<&str>) -> bool {
    let whole = value.is_finite() && value.fract() == 0.0 && (1000.0..=2100.0).contains(&value);
    let cued = before.is_some_and(|word| {
        let bare = word
            .trim_end_matches([',', '.', ';', ':', '!', '?'])
            .to_lowercase();
        YEAR_CUES.contains(&bare.as_str())
    });
    whole && *unit == Unit::None && (value % 100.0 != 0.0 || cued)
}

/// V6.6b (Entry 305, known issue 5): the transcript the scene is built from.
/// At catalog 4 (every scene of a build with `finished_look`, the preview's and
/// the export's alike: `wasm/look-catalog.ts`), a year said or written as a
/// number is shown as a year ("1947", not "1,947"); every other number keeps
/// its display. At any other catalog, or none (every build without the flag),
/// the transcript as it is, borrowed: the scene of before, value for value.
/// Only the scene reads it; the plan's check and the stored transcript are
/// unchanged. Not the clip's `Look`: the preview sends it with the reveal off,
/// so with the glass and the bar off (their defaults) it reads as none there.
pub fn years_for_look(transcript: &Transcript, catalog: Option<u32>) -> Cow<'_, Transcript> {
    if catalog != Some(CATALOG_LOOK) {
        return Cow::Borrowed(transcript);
    }
    // V6.7 part T (P362, F7; the founder's yes, B6-Q1): a number a recognizer
    // split with no comma ("4" "000" rupees) is one number under the look
    // (`numbers_look`); the years below are read on those numbers. Read again,
    // the joined numbers join nothing more, so this happens once.
    if let Some(numbers) = offcut_plan::numbers_look(transcript) {
        let joined = Transcript {
            numbers,
            ..transcript.clone()
        };
        return Cow::Owned(years_for_look(&joined, catalog).into_owned());
    }
    let years: Vec<usize> = transcript
        .numbers
        .iter()
        .enumerate()
        .filter(|(_, span)| {
            let at = span.words.start.get() as usize;
            let before = at
                .checked_sub(1)
                .and_then(|i| transcript.words.get(i))
                .map(|w| w.text.as_str());
            let q = &span.quantity;
            is_year(q.value, &q.unit, before) && q.display.contains(',')
        })
        .map(|(i, _)| i)
        .collect();
    if years.is_empty() {
        return Cow::Borrowed(transcript);
    }
    let mut shown = transcript.clone();
    for i in years {
        if let Some(span) = shown.numbers.get_mut(i) {
            span.quantity.display = format!("{}", span.quantity.value as u32);
        }
    }
    Cow::Owned(shown)
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.6b (P296, v6.6bimplementation §15.1): the display list of the
    /// frame at `t_out_ms`, as the preview and the export draw it; `null`
    /// before a scene is set. Only development and test builds of the page
    /// ask (D-155): `look-identity.spec.ts` compares two builds' lists.
    pub fn frame_list(&self, t_out_ms: u32) -> JsValue {
        self.scene
            .as_ref()
            .map(|scene| scene.frame_at(OutMs::new(t_out_ms)))
            .map(|list| self.logo.over(list, OutMs::new(t_out_ms)))
            .and_then(|list| to_plain(&list).ok())
            .unwrap_or(JsValue::NULL)
    }
}

#[cfg(test)]
mod tests {
    use offcut_plan::{CATALOG_LOOK, DropReason, RejectReason, from_rules, validate};
    use offcut_types::{EventKind, PlanItem, PlanSource};
    use serde_json::json;

    use super::*;

    /// "We grew ten times." and "Then we rested.": seven words, 700 ms apart.
    fn transcript() -> Transcript {
        let words = ["We", "grew", "ten", "times.", "Then", "we", "rested."];
        let words: Vec<_> = (0u32..)
            .zip(words)
            .map(|(i, text)| {
                json!({ "text": text, "start_ms": 500 + i * 700, "end_ms": 800 + i * 700, "confidence": 1.0 })
            })
            .collect();
        serde_json::from_value(json!({
            "words": words,
            "sentences": [
                { "words": { "start": 0, "end": 4 }, "start_ms": 500, "end_ms": 2_900 },
                { "words": { "start": 4, "end": 7 }, "start_ms": 3_300, "end_ms": 5_000 },
            ],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap()
    }

    fn item(id: u64, kind: &str, anchors: (u32, u32), params: serde_json::Value) -> PlanItem {
        serde_json::from_value(json!({
            "id": id.to_string(), "kind": kind,
            "anchors": { "start": anchors.0, "end": anchors.1 },
            "params": { "kind": kind, "params": params },
            "confidence": null,
        }))
        .unwrap()
    }

    /// A model's plan: an emphasis, an emphasis past the last word, and a
    /// quote card (a kind of catalog 4).
    fn plan(stamp: u32) -> EditPlan {
        let mut plan = from_rules(&[], &transcript());
        plan.catalog = stamp;
        plan.source = PlanSource::Model {
            provider: "deepseek".to_owned(),
            model: "test".to_owned(),
        };
        let emphasis = json!({ "word": 1, "treatment": "colour", "size": "normal" });
        let late = json!({ "word": 30, "treatment": "colour", "size": "normal" });
        let quote = json!({ "quote": { "start": 4, "end": 7 } });
        plan.items = vec![
            item(1, "emphasis", (1, 2), emphasis),
            item(2, "emphasis", (30, 31), late),
            item(3, "quote_card", (4, 7), quote),
        ];
        plan
    }

    fn before(stamp: u32) -> Result<(ValidPlan, Vec<Dropped>), PlanRejected> {
        validate(
            plan(stamp),
            &transcript(),
            &BTreeMap::new(),
            &PlanConfig::default(),
        )
    }

    #[test]
    fn without_a_catalog_and_at_catalog_2_validation_is_the_one_of_before() {
        let (t, edits, cfg) = (transcript(), BTreeMap::new(), PlanConfig::default());
        let was = before(CATALOG_VERSION).unwrap();
        for catalog in [None, Some(CATALOG_VERSION), Some(0), Some(3), Some(9)] {
            let now =
                validate_at(catalog, validate)(plan(CATALOG_VERSION), &t, &edits, &cfg).unwrap();
            assert_eq!(now, was, "{catalog:?}");
        }
        // One kept, and two dropped: one past the transcript, one a kind catalog 2 does not hold.
        assert_eq!(was.0.items().len(), 1);
        let reasons: Vec<_> = was.1.iter().map(|d| (d.kind, d.reason)).collect();
        assert_eq!(
            reasons,
            [
                (Some(EventKind::Emphasis), DropReason::AnchorsOutOfRange),
                (Some(EventKind::QuoteCard), DropReason::UnknownKind),
            ]
        );
    }

    fn kinds(valid: &ValidPlan) -> Vec<EventKind> {
        valid.items().iter().map(|item| item.kind).collect()
    }

    /// P300 (replaces P293's "catalog 4 keeps what catalog 2 keeps until a
    /// kind has its row"): at catalog 4 a kind with a row is kept beside what
    /// catalog 2 keeps, and a quote's text is the person's words as edited.
    #[test]
    fn at_catalog_4_a_kind_with_a_row_is_kept_beside_what_catalog_2_keeps() {
        let (t, cfg) = (transcript(), PlanConfig::default());
        let at_4 = validate_at(Some(CATALOG_LOOK), validate);
        let look = at_4(plan(CATALOG_VERSION), &t, &BTreeMap::new(), &cfg).unwrap();
        let was = before(CATALOG_VERSION).unwrap();
        for item in was.0.items() {
            assert!(look.0.items().contains(item), "{:?}", item.kind);
        }
        assert_eq!(kinds(&look.0), [EventKind::Emphasis, EventKind::QuoteCard]);
        // Only the emphasis past the transcript is dropped now.
        let reasons: Vec<_> = look.1.iter().map(|d| (d.kind, d.reason)).collect();
        assert_eq!(
            reasons,
            [(Some(EventKind::Emphasis), DropReason::AnchorsOutOfRange)]
        );
        let quote = |plan: &ValidPlan| {
            let found = plan.items().iter().find_map(|item| {
                if let offcut_types::EventParams::QuoteCard { text } = &item.params {
                    Some(text.clone())
                } else {
                    None
                }
            });
            found.unwrap()
        };
        assert_eq!(quote(&look.0), "Then we rested");
        // "rested." edited to "RESTED.": the card's text is what was typed.
        let edits = BTreeMap::from([(WordIdx::new(6), "RESTED.".to_owned())]);
        let edited = at_4(plan(CATALOG_VERSION), &t, &edits, &cfg).unwrap();
        assert_eq!(quote(&edited.0), "Then we RESTED");
    }

    #[test]
    fn a_stored_plan_stamped_4_is_read_at_either_catalog() {
        let (t, edits, cfg) = (transcript(), BTreeMap::new(), PlanConfig::default());
        // Before V6.6b, and still without `admit`: refused.
        assert_eq!(
            before(CATALOG_LOOK).unwrap_err().reason,
            RejectReason::Catalog
        );
        // At catalog 2 it keeps its old kinds and loses the rest.
        for catalog in [None, Some(CATALOG_VERSION)] {
            let read =
                validate_at(catalog, validate)(plan(CATALOG_LOOK), &t, &edits, &cfg).unwrap();
            assert_eq!(read, before(CATALOG_VERSION).unwrap(), "{catalog:?}");
        }
        // At catalog 4 its stamp does not matter: it is read as one stamped 2 is.
        let at_4 = validate_at(Some(CATALOG_LOOK), validate);
        assert_eq!(
            at_4(plan(CATALOG_LOOK), &t, &edits, &cfg).unwrap(),
            at_4(plan(CATALOG_VERSION), &t, &edits, &cfg).unwrap()
        );
    }

    #[test]
    fn a_plan_stamped_3_or_above_4_is_refused_at_either_catalog() {
        let (t, edits, cfg) = (transcript(), BTreeMap::new(), PlanConfig::default());
        for stamp in [3, 5, 6] {
            for catalog in [None, Some(CATALOG_VERSION), Some(CATALOG_LOOK)] {
                let refused =
                    validate_at(catalog, validate)(plan(stamp), &t, &edits, &cfg).unwrap_err();
                assert_eq!(refused.reason, RejectReason::Catalog, "{stamp} {catalog:?}");
            }
        }
    }

    /// `cuts_api.rs`' own function, as it is there.
    fn on_clip_before(
        plan: EditPlan,
        t: &Transcript,
        edits: &BTreeMap<WordIdx, String>,
        duration: DurMs,
    ) -> OnClip {
        validate_clip(plan, t, edits, &PlanConfig::default(), duration)
            .map_err(|rejected| refused_name(rejected.reason))
    }

    #[test]
    fn on_a_clip_the_same_holds() {
        let (t, edits, duration) = (transcript(), BTreeMap::new(), DurMs::new(6_000));
        let was = on_clip_before(plan(CATALOG_VERSION), &t, &edits, duration).unwrap();
        for catalog in [None, Some(CATALOG_VERSION), Some(CATALOG_LOOK), Some(7)] {
            let at = valid_on_clip_at(catalog, on_clip_before);
            let read = at(plan(CATALOG_VERSION), &t, &edits, duration).unwrap();
            if catalog == Some(CATALOG_LOOK) {
                // P300: the quote has its row at catalog 4, and is kept there.
                for item in was.0.items() {
                    assert!(read.0.items().contains(item), "{:?}", item.kind);
                }
                assert_eq!(kinds(&read.0), [EventKind::Emphasis, EventKind::QuoteCard]);
            } else {
                assert_eq!(read, was, "{catalog:?}");
            }
            // A stored plan stamped 4 is read as one stamped 2 is; one stamped 3 or 5 is
            // refused by its name.
            assert_eq!(
                at(plan(CATALOG_LOOK), &t, &edits, duration).unwrap(),
                read,
                "{catalog:?}"
            );
            for stamp in [3, 5] {
                assert_eq!(
                    at(plan(stamp), &t, &edits, duration).unwrap_err(),
                    "PlanCatalog",
                    "{stamp} {catalog:?}"
                );
            }
        }
        assert_eq!(
            on_clip_before(plan(CATALOG_LOOK), &t, &edits, duration).unwrap_err(),
            "PlanCatalog"
        );
    }

    /// P324 (D-684): the worker's validation runs the transition's rule after
    /// `validate`: a wipe within 2.5 s of a card's start is dropped, on a clip
    /// too; without the card it is kept.
    #[test]
    fn at_catalog_4_a_transition_beside_a_card_s_start_is_dropped() {
        let (t, edits, cfg) = (transcript(), BTreeMap::new(), PlanConfig::default());
        let mut with_wipe = plan(CATALOG_VERSION);
        // "we" starts 700 ms after the quote card does.
        let wipe = json!({ "at": 5, "kind": "circle_wipe" });
        with_wipe.items.push(item(4, "transition", (5, 6), wipe));
        let crowded = (Some(EventKind::Transition), DropReason::Density);
        let at_4 = validate_at(Some(CATALOG_LOOK), validate);
        let read = at_4(with_wipe.clone(), &t, &edits, &cfg).unwrap();
        assert_eq!(kinds(&read.0), [EventKind::Emphasis, EventKind::QuoteCard]);
        assert!(read.1.iter().any(|d| (d.kind, d.reason) == crowded));
        let on_clip = valid_on_clip_at(Some(CATALOG_LOOK), on_clip_before);
        let read = on_clip(with_wipe.clone(), &t, &edits, DurMs::new(6_000)).unwrap();
        assert_eq!(kinds(&read.0), [EventKind::Emphasis, EventKind::QuoteCard]);
        assert!(read.1.iter().any(|d| (d.kind, d.reason) == crowded));
        // Without the card the same wipe is kept, and nothing is dropped for it.
        with_wipe.items.remove(2);
        let read = at_4(with_wipe, &t, &edits, &cfg).unwrap();
        assert_eq!(kinds(&read.0), [EventKind::Emphasis, EventKind::Transition]);
        assert!(!read.1.iter().any(|d| d.kind == crowded.0));
    }

    /// P327c (the founder at CP 3): the worker's validation runs the shape
    /// frame's rule after `validate`: a frame on its words for under 2 s is
    /// dropped, on a clip too; one of 2 s or more is kept, and dropped where
    /// the scene's map is known and its cuts leave it under 2 s in the program.
    #[test]
    fn at_catalog_4_a_shape_frame_under_2_seconds_is_dropped() {
        use offcut_types::{Segment, Span, TimeMs};

        let (t, edits, cfg) = (transcript(), BTreeMap::new(), PlanConfig::default());
        let with_frame = |words: (u32, u32)| {
            let mut plan = plan(CATALOG_VERSION);
            let frame = json!({ "shape": "circle" });
            plan.items.push(item(4, "shape_frame", words, frame));
            plan
        };
        let short = (Some(EventKind::ShapeFrame), DropReason::AnchorRule);
        let kept = [
            EventKind::ShapeFrame,
            EventKind::Emphasis,
            EventKind::QuoteCard,
        ];
        let at_4 = validate_at(Some(CATALOG_LOOK), validate);
        let on_clip = valid_on_clip_at(Some(CATALOG_LOOK), on_clip_before);
        // "We grew ten": 500 to 2,200, 1.7 s.
        let read = at_4(with_frame((0, 3)), &t, &edits, &cfg).unwrap();
        assert_eq!(kinds(&read.0), [EventKind::Emphasis, EventKind::QuoteCard]);
        assert!(read.1.iter().any(|d| (d.kind, d.reason) == short));
        let read = on_clip(with_frame((0, 3)), &t, &edits, DurMs::new(6_000)).unwrap();
        assert_eq!(kinds(&read.0), [EventKind::Emphasis, EventKind::QuoteCard]);
        assert!(read.1.iter().any(|d| (d.kind, d.reason) == short));
        // "We grew ten times.": 500 to 2,900, 2.4 s.
        let read = at_4(with_frame((0, 4)), &t, &edits, &cfg).unwrap();
        assert_eq!(kinds(&read.0), kept);
        assert!(!read.1.iter().any(|d| d.kind == short.0));
        let read = on_clip(with_frame((0, 4)), &t, &edits, DurMs::new(6_000)).unwrap();
        assert_eq!(kinds(&read.0), kept);
        // The same frame on the scene's map: whole, it is kept; with 800 ms cut
        // between "grew" and "ten" it is 1.6 s of the program, and dropped.
        let source = |start: u32, end: u32| Segment::Source {
            src: Span {
                start: TimeMs::new(start),
                end: TimeMs::new(end),
            },
        };
        let map_of = |segments: Vec<Segment>| -> TimeMap {
            serde_json::from_value(json!({ "segments": segments })).unwrap()
        };
        let whole = map_of(vec![source(0, 6_000)]);
        let read = validate_on_map_at(Some(CATALOG_LOOK), validate, &whole)(
            with_frame((0, 4)),
            &t,
            &edits,
            &cfg,
        )
        .unwrap();
        assert_eq!(kinds(&read.0), kept);
        let cut = map_of(vec![source(0, 1_050), source(1_850, 6_000)]);
        let read = validate_on_map_at(Some(CATALOG_LOOK), validate, &cut)(
            with_frame((0, 4)),
            &t,
            &edits,
            &cfg,
        )
        .unwrap();
        assert_eq!(kinds(&read.0), [EventKind::Emphasis, EventKind::QuoteCard]);
        assert!(read.1.iter().any(|d| (d.kind, d.reason) == short));
        // At catalog 2 there is no such kind, and the validation is the one of before.
        let at_2 = validate_on_map_at(None, validate, &cut);
        assert_eq!(
            at_2(plan(CATALOG_VERSION), &t, &edits, &cfg),
            before(CATALOG_VERSION)
        );
    }

    /// P325 (the founder's B5-Q4): at catalog 4 the worker mends a moment whose
    /// anchors end one word before its key, before `validate` reads the plan:
    /// the plan is read as if the model had written the whole sentence. At
    /// catalog 2 the plan is given as it is.
    #[test]
    fn at_catalog_4_a_moment_s_anchors_are_mended_before_validation() {
        use std::cell::RefCell;
        let (t, edits, cfg) = (transcript(), BTreeMap::new(), PlanConfig::default());
        let with = |anchors: (u32, u32)| {
            let mut plan = plan(CATALOG_VERSION);
            let params = json!({ "key": 3, "also": null });
            plan.items = vec![item(1, "kinetic_moment", anchors, params)];
            plan
        };
        // "We grew ten" with the key "times.", the word after the anchors; and the whole sentence.
        let (early, whole) = (with((0, 3)), with((0, 4)));
        let ends = RefCell::new(Vec::new());
        let before = |plan: EditPlan,
                      t: &Transcript,
                      edits: &BTreeMap<WordIdx, String>,
                      cfg: &PlanConfig| {
            let given = plan.items.iter().map(|item| item.anchors.end.get());
            ends.borrow_mut().extend(given);
            validate(plan, t, edits, cfg)
        };
        for (catalog, end) in [
            (Some(CATALOG_LOOK), 4),
            (Some(CATALOG_VERSION), 3),
            (None, 3),
        ] {
            ends.borrow_mut().clear();
            let read = validate_at(catalog, &before)(early.clone(), &t, &edits, &cfg).unwrap();
            assert_eq!(*ends.borrow(), [end], "{catalog:?}");
            let as_whole = validate_at(catalog, validate)(whole.clone(), &t, &edits, &cfg).unwrap();
            if catalog == Some(CATALOG_LOOK) {
                assert_eq!(read, as_whole);
            }
        }
        // On a clip the same: the early plan is read as the whole one is.
        let on_clip = valid_on_clip_at(Some(CATALOG_LOOK), on_clip_before);
        let duration = DurMs::new(6_000);
        assert_eq!(
            on_clip(early, &t, &edits, duration).unwrap(),
            on_clip(whole, &t, &edits, duration).unwrap()
        );
    }

    /// V6.6b (Entry 305): "Rule after 1947 and 1500 then 2000 in 2000 we had 1947 people."
    /// with each number a span as the transcript's normalization writes it.
    fn with_numbers() -> Transcript {
        use offcut_types::{NormalizedSpan, Quantity, WordRange};
        let text = [
            "Rule", "after", "1947", "and", "1500", "then", "2000", "in", "2000", "we", "had",
            "1947", "people.",
        ];
        let mut t = transcript();
        t.words = (0u32..)
            .zip(text)
            .map(|(i, text)| {
                serde_json::from_value(json!({ "text": text, "start_ms": 500 + i * 400, "end_ms": 800 + i * 400, "confidence": 1.0 }))
                    .unwrap()
            })
            .collect();
        let span = |start: u32, end: u32, value: f64, unit: Unit, display: &str| NormalizedSpan {
            words: WordRange {
                start: WordIdx::new(start),
                end: WordIdx::new(end),
            },
            quantity: Quantity {
                value,
                unit,
                display: display.to_owned(),
            },
        };
        t.numbers = vec![
            span(2, 3, 1947.0, Unit::None, "1,947"),
            span(4, 5, 1500.0, Unit::None, "1,500"),
            span(6, 7, 2000.0, Unit::None, "2,000"),
            span(8, 9, 2000.0, Unit::None, "2,000"),
            span(
                11,
                13,
                1947.0,
                Unit::Count {
                    noun: "people".to_owned(),
                },
                "1,947 people",
            ),
        ];
        t
    }

    fn displays(t: &Transcript) -> Vec<&str> {
        t.numbers
            .iter()
            .map(|span| span.quantity.display.as_str())
            .collect()
    }

    #[test]
    fn with_the_look_a_year_is_shown_as_a_year_and_every_other_number_as_before() {
        let t = with_numbers();
        let shown = years_for_look(&t, Some(CATALOG_LOOK));
        // "after 1947" and "in 2000" are years; a round 1,500 or 2,000 with no
        // cue, and a count of people, keep their display.
        assert_eq!(
            displays(&shown),
            ["1947", "1,500", "2,000", "2000", "1,947 people"]
        );
        // Only the displays change: the words, the spans and their values are the transcript's.
        assert_eq!(shown.words, t.words);
        let values: Vec<f64> = shown
            .numbers
            .iter()
            .map(|span| span.quantity.value)
            .collect();
        assert_eq!(values, [1947.0, 1500.0, 2000.0, 2000.0, 1947.0]);
    }

    /// V6.7 part T (P362, F7): `0026`'s "4" "000" rupees, one sentence, with
    /// the numbers V3's normalization gives it: "4" and "₹0".
    #[test]
    fn with_the_look_a_number_split_with_no_comma_is_one_number() {
        use offcut_types::{NormalizedSpan, Quantity, WordRange};
        let text = ["I", "spend", "4", "000", "rupees", "a", "month."];
        let mut t = transcript();
        t.words = (0u32..)
            .zip(text)
            .map(|(i, text)| {
                serde_json::from_value(json!({ "text": text, "start_ms": 500 + i * 300, "end_ms": 750 + i * 300, "confidence": 1.0 }))
                    .unwrap()
            })
            .collect();
        t.sentences = vec![
            serde_json::from_value(
                json!({ "words": { "start": 0, "end": 7 }, "start_ms": 500, "end_ms": 2_550 }),
            )
            .unwrap(),
        ];
        let span = |start: u32, end: u32, value: f64, unit: Unit, display: &str| NormalizedSpan {
            words: WordRange {
                start: WordIdx::new(start),
                end: WordIdx::new(end),
            },
            quantity: Quantity {
                value,
                unit,
                display: display.to_owned(),
            },
        };
        t.numbers = vec![
            span(2, 3, 4.0, Unit::None, "4"),
            span(3, 5, 0.0, Unit::Inr, "₹0"),
        ];
        let shown = years_for_look(&t, Some(CATALOG_LOOK));
        assert_eq!(displays(&shown), ["₹4k"]);
        assert_eq!(
            (
                shown.numbers[0].words.start.get(),
                shown.numbers[0].words.end.get()
            ),
            (2, 5)
        );
        assert_eq!(shown.words, t.words);
        // Without the look: the transcript as given, "4" and "₹0".
        let plain = years_for_look(&t, None);
        assert!(matches!(plain, Cow::Borrowed(_)));
        assert_eq!(displays(&plain), ["4", "₹0"]);
    }

    #[test]
    fn without_the_look_the_transcript_is_the_one_given() {
        let t = with_numbers();
        for catalog in [None, Some(CATALOG_VERSION), Some(7)] {
            let shown = years_for_look(&t, catalog);
            assert!(matches!(shown, Cow::Borrowed(_)), "{catalog:?}");
            assert_eq!(*shown, t);
        }
    }

    #[test]
    fn a_year_is_a_whole_number_from_1000_to_2100_with_no_unit() {
        assert!(
            is_year(1990.0, &Unit::None, None),
            "not a round hundred: a year with no cue"
        );
        assert!(is_year(1900.0, &Unit::None, Some("Since")));
        assert!(
            is_year(2027.0, &Unit::None, Some("in,")) && is_year(2100.0, &Unit::None, Some("by"))
        );
        assert!(
            !is_year(1900.0, &Unit::None, Some("about")),
            "a round hundred needs a cue"
        );
        assert!(!is_year(2101.0, &Unit::None, None) && !is_year(999.0, &Unit::None, Some("in")));
        assert!(!is_year(1947.5, &Unit::None, None), "not whole");
        assert!(!is_year(1947.0, &Unit::Usd, None), "money keeps its comma");
        assert!(!is_year(
            1947.0,
            &Unit::Count {
                noun: "people".to_owned()
            },
            Some("in")
        ));
        assert!(!is_year(f64::NAN, &Unit::None, None));
    }

    #[test]
    fn a_year_already_written_without_a_comma_is_left_alone() {
        let mut t = with_numbers();
        t.numbers.truncate(1);
        t.numbers[0].quantity.display = "1947".to_owned();
        assert!(matches!(
            years_for_look(&t, Some(CATALOG_LOOK)),
            Cow::Borrowed(_)
        ));
    }
}
