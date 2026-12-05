//! (V6.5, P274) `FramePath` (v6.5implementation §6, D-632): it cannot hold a
//! wrong value (`from_stored` gives `none()` for unsorted keys, too many,
//! any value out of range or not finite, a Split rectangle with no area);
//! `cx_at` eases between two keys of one shot, never past a key's value,
//! and holds up to a key whose `cut` is set; the layout and the zone are the
//! last key's; a key round-trips through serde in its stored form.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{FaceZone, FrameKey, FrameLayout, FramePath, MAX_FRAME_KEYS, NormRect, TimeMs};

fn key(at: u32, cx: f32, cut: bool) -> FrameKey {
    FrameKey {
        at: TimeMs::new(at),
        cx,
        cut,
        layout: FrameLayout::Single,
        zone: None,
    }
}

fn at(path: &FramePath, t: u32) -> f32 {
    path.cx_at(TimeMs::new(t)).unwrap()
}

const RECT: NormRect = NormRect {
    x: 0.1,
    y: 0.2,
    w: 0.5,
    h: 0.4,
};

#[test]
fn no_path_is_empty_and_answers_as_before_v6_5() {
    let none = FramePath::none();
    assert!(none.is_none());
    assert!(none.keys().is_empty());
    assert_eq!(none.cx_at(TimeMs::new(0)), None);
    assert_eq!(none.layout_at(TimeMs::new(5_000)), &FrameLayout::Single);
    assert_eq!(none.zone_at(TimeMs::new(5_000)), None);
    assert_eq!(FramePath::from_stored(Vec::new()), none);
    assert_eq!(FramePath::default(), none);
}

#[test]
fn from_stored_refuses_keys_out_of_order_or_at_one_time() {
    assert!(FramePath::from_stored(vec![key(1_000, 0.5, true), key(500, 0.5, false)]).is_none());
    assert!(FramePath::from_stored(vec![key(1_000, 0.5, true), key(1_000, 0.6, false)]).is_none());
    assert!(!FramePath::from_stored(vec![key(500, 0.5, true), key(1_000, 0.6, false)]).is_none());
}

#[test]
fn from_stored_takes_600_keys_and_refuses_601() {
    let keys = |n: usize| {
        (0..n)
            .map(|i| key(i as u32 * 100, 0.5, i == 0))
            .collect::<Vec<_>>()
    };
    assert_eq!(
        FramePath::from_stored(keys(MAX_FRAME_KEYS)).keys().len(),
        600
    );
    assert!(FramePath::from_stored(keys(MAX_FRAME_KEYS + 1)).is_none());
}

#[test]
fn from_stored_refuses_a_centre_that_is_not_a_finite_share() {
    for cx in [-0.01, 1.01, f32::NAN, f32::INFINITY, f32::NEG_INFINITY] {
        assert!(
            FramePath::from_stored(vec![key(0, cx, true)]).is_none(),
            "{cx}"
        );
    }
    for cx in [0.0, 0.5, 1.0] {
        assert!(
            !FramePath::from_stored(vec![key(0, cx, true)]).is_none(),
            "{cx}"
        );
    }
}

#[test]
fn from_stored_refuses_a_split_rectangle_with_no_area_or_outside_the_frame() {
    let split = |top: NormRect, bottom: NormRect| {
        FramePath::from_stored(vec![FrameKey {
            layout: FrameLayout::Split {
                top,
                bottom,
                cover: None,
            },
            ..key(0, 0.5, true)
        }])
    };
    assert!(!split(RECT, RECT).is_none());
    assert!(!split(NormRect::FULL, RECT).is_none());
    for bad in [
        NormRect { w: 0.0, ..RECT },
        NormRect { h: 0.0, ..RECT },
        NormRect { x: 0.7, ..RECT },
        NormRect { y: 0.7, ..RECT },
        NormRect { x: -0.1, ..RECT },
        NormRect { w: 1.2, ..RECT },
        NormRect {
            h: f32::NAN,
            ..RECT
        },
        NormRect {
            y: f32::INFINITY,
            ..RECT
        },
    ] {
        assert!(split(bad, RECT).is_none(), "top {bad:?}");
        assert!(split(RECT, bad).is_none(), "bottom {bad:?}");
    }
}

#[test]
fn from_stored_refuses_a_zone_value_that_is_not_a_finite_share() {
    let zoned = |zone: FaceZone| {
        FramePath::from_stored(vec![FrameKey {
            zone: Some(zone),
            ..key(0, 0.5, true)
        }])
    };
    let good = FaceZone {
        eyes_y: 0.3,
        mouth_y: 0.45,
        height: 0.25,
    };
    assert!(!zoned(good).is_none());
    for bad in [
        FaceZone {
            eyes_y: 1.2,
            ..good
        },
        FaceZone {
            mouth_y: -0.1,
            ..good
        },
        FaceZone {
            height: f32::NAN,
            ..good
        },
    ] {
        assert!(zoned(bad).is_none(), "{bad:?}");
    }
}

#[test]
fn one_key_holds_its_centre_at_every_time() {
    let path = FramePath::from_stored(vec![key(2_000, 0.37, true)]);
    for t in [0, 1_999, 2_000, 2_001, 90_000] {
        assert_eq!(at(&path, t), 0.37, "{t}");
    }
}

#[test]
fn between_two_keys_of_a_shot_the_centre_eases_and_never_passes_a_key() {
    let path = FramePath::from_stored(vec![key(1_000, 0.3, true), key(2_000, 0.7, false)]);
    assert_eq!(at(&path, 0), 0.3);
    assert_eq!(at(&path, 1_000), 0.3);
    assert_eq!(at(&path, 2_000), 0.7);
    assert_eq!(at(&path, 9_000), 0.7);
    assert!((at(&path, 1_500) - 0.5).abs() < 1e-5, "the middle");
    // Eased: slow at both ends, never backwards, never outside the two values.
    assert!(at(&path, 1_100) - 0.3 < 0.1 * 0.4 * 0.5, "a slow start");
    assert!(0.7 - at(&path, 1_900) < 0.1 * 0.4 * 0.5, "a slow stop");
    let mut before = 0.3;
    for t in (1_000..=2_000).step_by(10) {
        let cx = at(&path, t);
        assert!(cx >= before && (0.3..=0.7).contains(&cx), "{t}: {cx}");
        before = cx;
    }
}

#[test]
fn the_centre_is_held_up_to_a_cut_key_and_jumps_there() {
    let path = FramePath::from_stored(vec![key(0, 0.3, true), key(1_000, 0.7, true)]);
    for t in [0, 1, 500, 999] {
        assert_eq!(at(&path, t), 0.3, "{t}");
    }
    assert_eq!(at(&path, 1_000), 0.7);
    assert_eq!(at(&path, 1_001), 0.7);
}

#[test]
fn a_hold_is_flat_and_a_walk_through_three_keys_is_smooth_and_does_not_overshoot() {
    // Held from 0 to 1 s, then a walk through 0.45 to 0.6, then held.
    let path = FramePath::from_stored(vec![
        key(0, 0.3, true),
        key(1_000, 0.3, false),
        key(2_000, 0.45, false),
        key(3_000, 0.6, false),
        key(4_000, 0.6, false),
    ]);
    for t in [0, 250, 500, 999, 1_000] {
        assert_eq!(at(&path, t), 0.3, "held at {t}");
    }
    for t in [3_000, 3_500, 4_000, 8_000] {
        assert_eq!(at(&path, t), 0.6, "held at {t}");
    }
    let mut before = 0.3;
    for t in (1_000..=3_000).step_by(10) {
        let cx = at(&path, t);
        assert!(
            cx >= before - 1e-6 && (0.3..=0.6).contains(&cx),
            "{t}: {cx}"
        );
        before = cx;
    }
    assert!((at(&path, 2_000) - 0.45).abs() < 1e-6);
    // Through the middle key the centre keeps moving: no stop and start again.
    let step_in = at(&path, 2_000) - at(&path, 1_950);
    let step_out = at(&path, 2_050) - at(&path, 2_000);
    assert!(step_in > 0.004 && step_out > 0.004, "{step_in} {step_out}");
    assert!(
        (step_in - step_out).abs() < 0.002,
        "the speed is the same on both sides"
    );
}

#[test]
fn a_turn_back_stops_at_the_key_it_turns_at() {
    let path = FramePath::from_stored(vec![
        key(0, 0.3, true),
        key(1_000, 0.6, false),
        key(2_000, 0.4, false),
    ]);
    for t in (0..=2_000).step_by(10) {
        assert!((0.3..=0.6).contains(&at(&path, t)), "{t}");
    }
    assert!((at(&path, 1_000) - 0.6).abs() < 1e-6);
}

#[test]
fn the_layout_and_the_zone_are_those_of_the_last_key_at_or_before_a_time() {
    let zone = FaceZone {
        eyes_y: 0.3,
        mouth_y: 0.45,
        height: 0.25,
    };
    let split = FrameLayout::Split {
        top: NormRect::FULL,
        bottom: RECT,
        cover: None,
    };
    let path = FramePath::from_stored(vec![
        FrameKey {
            zone: Some(zone),
            ..key(1_000, 0.4, true)
        },
        FrameKey {
            layout: FrameLayout::Fit,
            ..key(5_000, 0.5, true)
        },
        FrameKey {
            layout: split,
            ..key(9_000, 0.5, true)
        },
    ]);
    assert_eq!(path.layout_at(TimeMs::new(0)), &FrameLayout::Single);
    assert_eq!(
        path.zone_at(TimeMs::new(0)),
        Some(zone),
        "before the first key: the first key's"
    );
    assert_eq!(path.zone_at(TimeMs::new(4_999)), Some(zone));
    assert_eq!(path.layout_at(TimeMs::new(5_000)), &FrameLayout::Fit);
    assert_eq!(path.zone_at(TimeMs::new(5_000)), None);
    assert_eq!(path.layout_at(TimeMs::new(8_999)), &FrameLayout::Fit);
    assert_eq!(path.layout_at(TimeMs::new(60_000)), &split);
}

#[test]
fn a_key_round_trips_in_its_stored_form_and_reads_without_its_optional_members() {
    let zone = FaceZone {
        eyes_y: 0.25,
        mouth_y: 0.5,
        height: 0.25,
    };
    let keys = vec![
        FrameKey {
            zone: Some(zone),
            ..key(0, 0.5, true)
        },
        FrameKey {
            layout: FrameLayout::Fit,
            ..key(4_000, 0.5, true)
        },
        FrameKey {
            layout: FrameLayout::Split {
                top: NormRect::FULL,
                bottom: NormRect {
                    x: 0.5,
                    y: 0.5,
                    w: 0.25,
                    h: 0.25,
                },
                cover: None,
            },
            ..key(8_000, 0.5, true)
        },
    ];
    let text = serde_json::to_string(&keys).unwrap();
    assert_eq!(
        text,
        concat!(
            r#"[{"at":0,"cx":0.5,"cut":true,"layout":{"kind":"single"},"zone":{"eyes_y":0.25,"mouth_y":0.5,"height":0.25}},"#,
            r#"{"at":4000,"cx":0.5,"cut":true,"layout":{"kind":"fit"},"zone":null},"#,
            r#"{"at":8000,"cx":0.5,"cut":true,"layout":{"kind":"split","top":{"x":0.0,"y":0.0,"w":1.0,"h":1.0},"bottom":{"x":0.5,"y":0.5,"w":0.25,"h":0.25}},"zone":null}]"#
        )
    );
    let back: Vec<FrameKey> = serde_json::from_str(&text).unwrap();
    assert_eq!(back, keys);
    assert_eq!(FramePath::from_stored(back).keys(), keys.as_slice());

    let bare: FrameKey = serde_json::from_str(r#"{"at":10,"cx":0.25,"cut":false}"#).unwrap();
    assert_eq!(bare, key(10, 0.25, false));
    assert!(
        serde_json::from_str::<FrameKey>(r#"{"at":10,"cut":false}"#).is_err(),
        "no centre"
    );
    assert!(
        serde_json::from_str::<FrameKey>(
            r#"{"at":10,"cx":0.5,"cut":false,"layout":{"kind":"wide"}}"#
        )
        .is_err()
    );
}
