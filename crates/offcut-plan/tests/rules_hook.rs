//! V6.7 part T (P359, F8b of 14 December; v6.7implementation §13): a plan of
//! the rules shows the hook the page gave it (a short's title, under the
//! look): `ValidPlan::with_rules_hook` adds the `HookTitle` D-503 adds to a
//! model's plan, and nothing else of the plan changes.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::BTreeMap;

use offcut_plan::{CATALOG_VERSION, PlanConfig, ValidPlan, validate};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{EditPlan, EventKind, EventParams, Label, PlanSource, Transcript};

/// "Without code there is no cyber security." and a second sentence.
fn transcript() -> Transcript {
    let words = [
        "Without",
        "code",
        "there",
        "is",
        "no",
        "cyber",
        "security.",
        "Learn",
        "it",
        "first.",
    ];
    let words = (0u32..)
        .zip(words)
        .map(|(i, text)| RawWord {
            text: text.to_owned(),
            start_ms: 300 + i * 400,
            end_ms: 600 + i * 400,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(words, "test")
}

fn valid(plan: EditPlan) -> ValidPlan {
    validate(
        plan,
        &transcript(),
        &BTreeMap::new(),
        &PlanConfig::default(),
    )
    .unwrap()
    .0
}

fn rules(hook: Option<&str>) -> EditPlan {
    let mut plan = EditPlan::empty_rules(CATALOG_VERSION);
    plan.extras.hook =
        hook.map(|text| serde_json::from_value::<Label>(serde_json::json!(text)).unwrap());
    plan
}

#[test]
fn a_rules_plan_with_a_hook_gains_its_hook_title_over_the_whole_clip() {
    let t = transcript();
    let before = valid(rules(Some("Without code, there is no cyber")));
    assert!(
        before.items().is_empty(),
        "the rules plan has no hook title of its own"
    );
    let after = before.clone().with_rules_hook(&t);
    let [hook] = after.items() else {
        panic!("{:?}", after.items());
    };
    assert_eq!(hook.kind, EventKind::HookTitle);
    // The longest word ("Without", 7 letters) is the accent, as D-503's.
    assert_eq!(
        hook.params,
        EventParams::HookTitle {
            text: "Without code, there is no cyber".to_owned(),
            accent: 0,
        }
    );
    assert_eq!((hook.anchors.start.get(), hook.anchors.end.get()), (0, 10));
    assert_eq!((hook.span.start.get(), hook.span.end.get()), (300, 4_200));
    // Nothing else changes.
    assert_eq!(after.source(), before.source());
    assert_eq!(after.extras(), before.extras());
    assert_eq!(after.cuts(), before.cuts());
    // Asked again, it adds no second one.
    assert_eq!(after.clone().with_rules_hook(&t), after);
}

#[test]
fn a_model_plan_a_plan_with_no_hook_or_a_refused_hook_is_left_as_it_is() {
    let t = transcript();
    let mut model = rules(None);
    model.source = PlanSource::Model {
        provider: "deepseek".to_owned(),
        model: "test".to_owned(),
    };
    // A model's plan with no hook item and no hook: D-503's, never this one's.
    let plan = valid(model);
    assert_eq!(plan.clone().with_rules_hook(&t), plan);
    // A plan of the rules with no hook.
    let plan = valid(rules(None));
    assert_eq!(plan.clone().with_rules_hook(&t), plan);
    // A hook D-454 refused (a digit not said) is no hook.
    let plan = valid(rules(Some("Learn 10 things first")));
    assert_eq!(plan.extras().hook, None);
    assert_eq!(plan.clone().with_rules_hook(&t), plan);
}
