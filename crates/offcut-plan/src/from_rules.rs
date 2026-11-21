//! The rules producer (TS §40.2, v4implementation §7.7): the detector's
//! events as a plan. Each event becomes one item carrying the detector's own
//! reading (`ItemParams::Detected`, D-120); no value is changed.

use offcut_types::{DetectedEvent, EditPlan, ItemParams, PlanItem, Transcript};

use crate::catalog::CATALOG_VERSION;
use crate::config::PlanConfig;
use crate::validate_cuts::producer_cuts;
use offcut_types::{Cut, CutKey, DurMs, WordIdx};
use std::collections::BTreeSet;

/// D-518 (§7.3; assumptions, read at CP 1): a pause between two words of at
/// least this long is shortened, to `RULES_GAP_KEEP_MS`. `Lead` and `Trail`
/// keep `PlanConfig`'s minimums (250 and 400 ms).
const RULES_GAP_MIN_MS: u32 = 1_200;
/// V6.3 (P236a, the founder's CP 2b answer CP2b-6): 600 ms, from 400.
const RULES_GAP_KEEP_MS: u32 = 600;
/// V6.3 quality drills (V6 CL Entry 127): the rules keep D-518's lead and trail
/// (250 and 400 ms) while the AI plan's minimums are lowered (QD-2, QD-3).
const RULES_LEAD_KEEP_MS: u32 = 250;
const RULES_TRAIL_KEEP_MS: u32 = 400;

/// One item per event, in the detector's order. `enabled` is not copied:
/// every item of V4 starts enabled, and the user's toggles stay in
/// `EditState.event_overrides` (D-145). `t` is unused in V4; V6.6 maps the
/// rules' kinds onto new ones with it (D-163).
pub fn from_rules(events: &[DetectedEvent], t: &Transcript) -> EditPlan {
    let _ = t;
    let mut plan = EditPlan::empty_rules(CATALOG_VERSION);
    plan.items = events
        .iter()
        .map(|event| PlanItem {
            id: event.id,
            kind: event.kind,
            anchors: event.anchors,
            params: ItemParams::Detected(event.params.clone()),
            confidence: Some(event.confidence),
        })
        .collect();
    plan
}

/// `from_rules` plus D-518's conservative cuts (§7.3, DC-21): `Lead { 250 }`
/// when the first word starts after 250 ms, `Trail { 400 }` when more than
/// 400 ms follow the last word, and `Gap { after: k, keep: 400 }` at every
/// pause of 1,200 ms or more; never `Words`. V-7's steps 2, 5 and 6 are
/// applied here (`producer_cuts`), so `validate_clip` drops none of them.
/// `duration` is the clip's (`ClipInfo.duration`, D-544).
pub fn from_rules_cuts(events: &[DetectedEvent], t: &Transcript, duration: DurMs) -> EditPlan {
    let cfg = PlanConfig::default();
    let cfg = PlanConfig {
        lead_keep_min: DurMs::new(RULES_LEAD_KEEP_MS),
        trail_keep_min: DurMs::new(RULES_TRAIL_KEEP_MS),
        ..cfg
    };
    let mut plan = from_rules(events, t);
    let mut cuts = Vec::new();
    if let (Some(first), Some(last)) = (t.words.first(), t.words.last()) {
        if first.start_ms.get() > cfg.lead_keep_min.get() {
            cuts.push(Cut::Lead {
                keep: cfg.lead_keep_min,
            });
        }
        if duration.get().saturating_sub(last.end_ms.get()) > cfg.trail_keep_min.get() {
            cuts.push(Cut::Trail {
                keep: cfg.trail_keep_min,
            });
        }
    }
    for (k, pair) in (0u32..).zip(t.words.windows(2)) {
        if let [word, next] = pair
            && next.start_ms.get().saturating_sub(word.end_ms.get()) >= RULES_GAP_MIN_MS
        {
            cuts.push(Cut::Gap {
                after: WordIdx::new(k),
                keep: DurMs::new(RULES_GAP_KEEP_MS),
            });
        }
    }
    plan.cuts = producer_cuts(cuts, t, &cfg, duration);
    plan
}

/// F-11 (D-535, §7.4): `model` with each of the rules plan's `Lead`, `Trail`
/// and `Gap` cuts appended when `model` has no cut of that key and no
/// `KeepGap` at that pause. The model's cuts come first and win at a key.
/// Applied before the plan is stored (P235: `choose-plan.ts`,
/// `regenerate-plan.ts`), so every later `validate_clip`, restore, reload and
/// cache key sees the merged cuts; density and share are `validate_clip`'s,
/// over the union. `rules` is `from_rules_cuts`'s plan: its gaps are 1.2 s or
/// more by construction.
pub fn backfill_rules_cuts(mut model: EditPlan, rules: &EditPlan) -> EditPlan {
    let keys: BTreeSet<CutKey> = model.cuts.iter().filter_map(CutKey::of).collect();
    let kept_pauses: BTreeSet<WordIdx> = model
        .cuts
        .iter()
        .filter_map(|cut| {
            if let Cut::KeepGap { after } = cut {
                Some(*after)
            } else {
                None
            }
        })
        .collect();
    for cut in &rules.cuts {
        let kind_backfills = matches!(cut, Cut::Lead { .. } | Cut::Trail { .. } | Cut::Gap { .. });
        let vetoed = matches!(cut, Cut::Gap { after, .. } if kept_pauses.contains(after));
        let free = CutKey::of(cut).is_some_and(|key| !keys.contains(&key));
        if kind_backfills && !vetoed && free {
            model.cuts.push(cut.clone());
        }
    }
    model
}

#[cfg(test)]
mod tests {
    use offcut_types::{
        Confidence, EventId, EventKind, EventParams, PLAN_FORMAT, PlanSource, Quantity, Span,
        TimeMs, Unit, WordIdx, WordRange,
    };

    use super::*;

    fn transcript() -> Transcript {
        Transcript {
            words: Vec::new(),
            sentences: Vec::new(),
            numbers: Vec::new(),
            model_version: "test".to_owned(),
        }
    }

    #[test]
    fn one_event_is_one_item_with_the_detectors_params() {
        let params = EventParams::NumberReveal {
            value: Quantity {
                value: 12_000.0,
                unit: Unit::Usd,
                display: "$12k".to_owned(),
            },
            label: Some("in sales".to_owned()),
        };
        let event = DetectedEvent {
            id: EventId::new(7),
            kind: EventKind::NumberReveal,
            span: Span::new(TimeMs::new(62_660), TimeMs::new(63_540)).unwrap(),
            anchors: WordRange {
                start: WordIdx::new(132),
                end: WordIdx::new(134),
            },
            params: params.clone(),
            confidence: Confidence::new(0.9).unwrap(),
            // A disabled event is still an item: the toggle is not the plan's.
            enabled: false,
        };
        let plan = from_rules(std::slice::from_ref(&event), &transcript());
        assert_eq!((plan.format, plan.catalog), (PLAN_FORMAT, CATALOG_VERSION));
        assert_eq!(plan.source, PlanSource::Rules);
        assert!(plan.cuts.is_empty() && plan.chapters.is_empty() && plan.music.is_none());
        assert_eq!(
            plan.items,
            [PlanItem {
                id: event.id,
                kind: event.kind,
                anchors: event.anchors,
                params: ItemParams::Detected(params),
                confidence: Some(event.confidence),
            }]
        );
        assert_eq!(
            from_rules(&[], &transcript()),
            EditPlan::empty_rules(CATALOG_VERSION)
        );
    }
}
