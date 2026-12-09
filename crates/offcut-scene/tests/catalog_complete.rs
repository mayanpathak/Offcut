//! INV-23 (D-123, §7.8): the kinds of `offcut-plan`'s catalog and the kinds
//! the scene draws are one set. Every catalog kind is laid out and drawn in
//! the zone the catalog names for it, which is a `ZoneId`; every kind the
//! scene can draw is in the catalog. That each kind also has a golden frame
//! is `golden_frames.rs`' (V4 Prompt 107).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::BTreeSet;

use offcut_plan::ValidItem;
use offcut_plan::catalog::{CAPTION_ZONE, EVENT_ZONE, catalog};
// V6.6b (P298, D-662): catalog 4's rows, and the room of a card.
use offcut_plan::catalog_look::catalog_look;
// V6.6b (P316): the end card's zone and place, and its held map.
use offcut_plan::catalog_look::END_ZONE;
// V6.6b (P321e, D-712): the text moment's zone: the whole canvas, its words in the safe area.
use offcut_plan::catalog_look::MOMENT_ZONE;
// V6.6b (P323, D-684): the shape frame's zone is the video's.
use offcut_plan::catalog::VIDEO_ZONE;
use offcut_scene::card;
use offcut_scene::events::end_card;
use offcut_scene::events::shape_frame;
// V6.6b (P324, D-684): the transition's zone and its own draw.
use offcut_plan::catalog_look::WIPE_ZONE;
use offcut_scene::events::transition;
use offcut_scene::events::{self, EventTrack};
use offcut_scene::placement::{SNAP_BOTTOM, SNAP_MIDDLE, SNAP_TOP};
use offcut_scene::safe_area::{CANVAS_HEIGHT, CANVAS_WIDTH, SAFE_AREA};
use offcut_scene::safe_area::{ZoneId, zone};
use offcut_scene::styles::spec;
use offcut_scene::{DrawCmd, FontSet, PathEl, Rect, Theme};
use offcut_types::Segment;
use offcut_types::{
    CaptionPlacement, Confidence, DurMs, EventId, EventKind, EventParams, ListItem, OutMs, OutSpan,
    Quantity, Span, StyleId, TimeMap, TimeMs, Transcript, Unit, WordIdx, WordRange,
};
// V6.2 (P206, D-440 (9)): the params of the five kinds.
use offcut_types::{EmojiId, EmojiPlace, EmphasisSize, IconId, Treatment, ZoomMotion, ZoomScale};

/// Every kind there is. The match in `item` has no wildcard: a new kind
/// does not compile until it is given an item here.
const KINDS: [EventKind; 9] = [
    EventKind::NumberReveal,
    EventKind::ListReveal,
    EventKind::FromTo,
    EventKind::KeywordPop,
    // V6.2 (P206, D-440 (9)).
    EventKind::Emphasis,
    EventKind::IconPop,
    EventKind::PunchIn,
    EventKind::Emoji,
    EventKind::HookTitle,
];

fn quantity(value: f64, display: &str) -> Quantity {
    Quantity {
        value,
        unit: Unit::Minutes,
        display: display.to_owned(),
    }
}

/// One item of `kind`, spoken from 1,000 to 3,000 ms.
fn item(kind: EventKind) -> ValidItem {
    let (params, marks) = match kind {
        EventKind::NumberReveal => (
            EventParams::NumberReveal {
                value: quantity(90.0, "90 minutes"),
                label: None,
            },
            Vec::new(),
        ),
        EventKind::ListReveal => (
            EventParams::ListReveal {
                count: 2,
                header: "2 STEPS".to_owned(),
                items: (1u8..=2)
                    .map(|ordinal| ListItem {
                        ordinal,
                        text: "write it down".to_owned(),
                        at: TimeMs::new(1_000 * u32::from(ordinal) + 500),
                    })
                    .collect(),
            },
            Vec::new(),
        ),
        EventKind::FromTo => (
            EventParams::FromTo {
                from: quantity(90.0, "90 minutes"),
                to: quantity(10.0, "10 minutes"),
                label: None,
            },
            vec![TimeMs::new(2_000)],
        ),
        EventKind::KeywordPop => (
            EventParams::KeywordPop {
                word: WordIdx::new(0),
            },
            Vec::new(),
        ),
        // V6.2's kinds (D-446), drawn from P202 to P205 (P206).
        EventKind::Emphasis => (
            EventParams::Emphasis {
                word: WordIdx::new(0),
                treatment: Treatment::Colour,
                size: EmphasisSize::Normal,
            },
            Vec::new(),
        ),
        EventKind::IconPop => (
            EventParams::IconPop {
                word: WordIdx::new(0),
                icon: IconId::Lightbulb,
            },
            Vec::new(),
        ),
        EventKind::PunchIn => (
            EventParams::PunchIn {
                scale: ZoomScale::Mild,
                motion: ZoomMotion::Snap,
            },
            Vec::new(),
        ),
        EventKind::Emoji => (
            EventParams::Emoji {
                word: WordIdx::new(0),
                emoji: EmojiId::Fire,
                place: EmojiPlace::Under,
            },
            Vec::new(),
        ),
        EventKind::HookTitle => (
            EventParams::HookTitle {
                text: "The one thing nobody tells you".to_owned(),
                accent: 3,
            },
            Vec::new(),
        ),
        // V6.6b (P298): a list of two rows on a card, said at 1,500 and 2,500 ms.
        EventKind::ListBuilder => (
            EventParams::ListBuilder {
                header: "2 steps".to_owned(),
                items: (1u8..=2)
                    .map(|ordinal| ListItem {
                        ordinal,
                        text: "Write it down".to_owned(),
                        at: TimeMs::new(1_000 * u32::from(ordinal) + 500),
                    })
                    .collect(),
            },
            vec![TimeMs::new(1_500), TimeMs::new(2_500)],
        ),
        // V6.6b (P299): "90 minutes" counting up on a card, a label under it.
        EventKind::NumberMoment => (
            EventParams::NumberMoment {
                value: quantity(90.0, "90 minutes"),
                form: offcut_types::NumberForm::Count,
                label: Some("every day".to_owned()),
            },
            Vec::new(),
        ),
        // V6.6b (P300): a quote of five words on a card.
        EventKind::QuoteCard => (
            EventParams::QuoteCard {
                text: "Nobody tells you this part".to_owned(),
            },
            Vec::new(),
        ),
        // V6.6b (P301): two sides with their numbers; the right one at its mark.
        EventKind::Versus => (
            EventParams::Versus {
                left: "By hand".to_owned(),
                right: "In a batch".to_owned(),
                left_value: Some(quantity(90.0, "90 minutes")),
                right_value: Some(quantity(10.0, "10 minutes")),
            },
            vec![TimeMs::new(2_500)],
        ),
        // V6.6b (P317): a term over its gloss.
        EventKind::DefinitionCard => (
            EventParams::DefinitionCard {
                term: "Batching".to_owned(),
                gloss: "Doing every edit of one kind at once".to_owned(),
            },
            Vec::new(),
        ),
        // V6.6b (P318): two steps on a row of dots, each at its mark.
        EventKind::StepTracker => (
            EventParams::StepTracker {
                steps: (1u8..=2)
                    .map(|ordinal| ListItem {
                        ordinal,
                        text: "Record".to_owned(),
                        at: TimeMs::new(1_000 * u32::from(ordinal) + 500),
                    })
                    .collect(),
            },
            vec![TimeMs::new(1_500), TimeMs::new(2_500)],
        ),
        // V6.6b (P319): two points down a line, each at its mark.
        EventKind::Timeline => (
            EventParams::Timeline {
                points: (1u8..=2)
                    .map(|ordinal| ListItem {
                        ordinal,
                        text: "Spring".to_owned(),
                        at: TimeMs::new(1_000 * u32::from(ordinal) + 500),
                    })
                    .collect(),
            },
            vec![TimeMs::new(1_500), TimeMs::new(2_500)],
        ),
        // V6.6b (P320): two rows, each ticked at its mark.
        EventKind::Checklist => (
            EventParams::Checklist {
                items: (1u8..=2)
                    .map(|ordinal| ListItem {
                        ordinal,
                        text: "Hook works".to_owned(),
                        at: TimeMs::new(1_000 * u32::from(ordinal) + 500),
                    })
                    .collect(),
            },
            vec![TimeMs::new(1_500), TimeMs::new(2_500)],
        ),
        // V6.6b (P316): the request on the card over the end's hold.
        EventKind::EndCard => (
            EventParams::EndCard {
                cta: "Follow for more".to_owned(),
            },
            Vec::new(),
        ),
        // V6.6b (P323, D-684): the speaker in a circle.
        EventKind::ShapeFrame => (
            EventParams::ShapeFrame {
                shape: offcut_types::ShapeId::Circle,
            },
            Vec::new(),
        ),
        // V6.6b (P324, D-684): a circle wipe on the word that starts at 2,000 ms.
        EventKind::Transition => (
            EventParams::Transition {
                at: TimeMs::new(2_000),
                wipe: offcut_types::TransitionId::CircleWipe,
            },
            vec![TimeMs::new(2_000)],
        ),
        // V6.6b (P321e): four words, the last the key, each at its mark from 4,000 ms.
        EventKind::KineticMoment => (
            EventParams::KineticMoment {
                words: ["nobody", "tells", "you", "this"]
                    .map(str::to_owned)
                    .to_vec(),
                keys: vec![3],
            },
            (0u32..4).map(|i| TimeMs::new(4_000 + 300 * i)).collect(),
        ),
    };
    ValidItem {
        id: EventId::new(1),
        kind,
        anchors: WordRange {
            start: WordIdx::new(0),
            end: WordIdx::new(1),
        },
        span: Span::new(TimeMs::new(1_000), TimeMs::new(3_000)).unwrap(),
        params,
        marks,
        confidence: Some(Confidence::new(1.0).unwrap()),
    }
}

/// The track of `kind`'s item in the event zone of `placement`.
fn track(kind: EventKind, placement: f32) -> Option<EventTrack> {
    let item = item(kind);
    let span = OutSpan::new(OutMs::new(1_000), OutMs::new(3_000)).unwrap();
    let event_zone = zone(ZoneId::Event, CaptionPlacement::new(placement).unwrap());
    let transcript = Transcript {
        words: Vec::new(),
        sentences: Vec::new(),
        numbers: Vec::new(),
        model_version: "catalog".to_owned(),
    };
    let (style, theme) = (spec(StyleId::Clean), Theme::default_for(StyleId::Clean));
    let map = TimeMap::identity(DurMs::new(10_000));
    // V6.6b (P316): an end card is laid out over the hold that ends its map.
    let map = if kind == EventKind::EndCard {
        held_map()
    } else {
        map
    };
    // V6.6b (P321e, D-711): a text moment needs its room, after the program's first 3 s.
    let span = if kind == EventKind::KineticMoment {
        OutSpan::new(OutMs::new(4_000), OutMs::new(5_500)).unwrap()
    } else {
        span
    };
    let fonts = FontSet::embedded();
    events::layout(
        &item,
        (span, event_zone),
        &transcript,
        &map,
        &style,
        &theme,
        &fonts,
    )
    .unwrap()
}

/// V6.6b (P316): 10 s played, then the end card's hold of 2.5 s.
fn held_map() -> TimeMap {
    TimeMap::from_segments(vec![
        Segment::Source {
            src: Span::new(TimeMs::new(0), TimeMs::new(10_000)).unwrap(),
        },
        Segment::Hold {
            at: TimeMs::new(9_999),
            dur: DurMs::new(2_500),
        },
    ])
    .unwrap()
}

/// The `ZoneId` a catalog zone name names: its name in lower case.
fn zone_id(name: &str) -> ZoneId {
    // V6.2 (D-448): and the zones "video" and "hook".
    let ids = [
        ZoneId::Event,
        ZoneId::Caption,
        ZoneId::Full,
        ZoneId::Video,
        ZoneId::Hook,
    ];
    let found = ids
        .into_iter()
        .find(|id| format!("{id:?}").to_lowercase() == name);
    found.unwrap_or_else(|| panic!("no ZoneId is named {name:?}"))
}

/// The points a command reaches: each glyph run's baseline start, each
/// rectangle's corners, each path's points.
fn points(cmd: &DrawCmd) -> Vec<(f32, f32)> {
    match cmd {
        DrawCmd::GlyphRun { transform, .. } => vec![(transform.m[4], transform.m[5])],
        DrawCmd::FillRect { rect, .. } => {
            vec![(rect.x, rect.y), (rect.x + rect.w, rect.y + rect.h)]
        }
        DrawCmd::FillPath { path, .. } => path
            .iter()
            .filter_map(|el| match *el {
                PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => Some((x, y)),
                PathEl::QuadTo(_, _, x, y) | PathEl::CurveTo(_, _, _, _, x, y) => Some((x, y)),
                PathEl::Close => None,
            })
            .collect(),
        // V6.2 (P206): an emoji's or an icon's rectangle.
        DrawCmd::Image { rect, .. } => {
            vec![(rect.x, rect.y), (rect.x + rect.w, rect.y + rect.h)]
        }
        DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Frost { .. }
        | DrawCmd::Backdrop { .. } => Vec::new(),
    }
}

fn within(r: Rect, (x, y): (f32, f32)) -> bool {
    x >= r.x - 0.01 && x <= r.x + r.w + 0.01 && y >= r.y - 0.01 && y <= r.y + r.h + 0.01
}

#[test]
fn the_catalog_kinds_are_the_kinds_the_scene_draws() {
    let catalogued: BTreeSet<EventKind> = catalog().iter().map(|row| row.kind).collect();
    let drawn: BTreeSet<EventKind> = KINDS
        .into_iter()
        .filter_map(|kind| track(kind, SNAP_BOTTOM))
        .map(|track| track.kind())
        .collect();
    assert_eq!(catalogued, drawn);
    // Each item is laid out as its own kind.
    for kind in KINDS {
        assert_eq!(track(kind, SNAP_BOTTOM).map(|t| t.kind()), Some(kind));
    }
}

#[test]
fn the_catalogs_zone_names_are_zone_ids() {
    assert_eq!(zone_id(EVENT_ZONE), ZoneId::Event);
    assert_eq!(zone_id(CAPTION_ZONE), ZoneId::Caption);
    for row in catalog() {
        zone_id(row.zone);
    }
}

#[test]
fn each_kind_is_drawn_in_the_zone_the_catalog_names() {
    for row in catalog() {
        for placement in [SNAP_TOP, SNAP_MIDDLE, SNAP_BOTTOM] {
            let track = track(row.kind, placement).unwrap();
            let mut out = Vec::new();
            // Every step in and resting: before the hold ends. V6.2 (P206,
            // D-440 (9)): and at 1,500 ms, while the hook (the program's
            // first 2 s) and an icon (its span, here) are shown.
            events::draw(&track, OutMs::new(1_500), &mut out);
            events::draw(&track, OutMs::new(3_300), &mut out);
            let id = zone_id(row.zone);
            match id {
                // The captions draw it: nothing of its own. V6.2: the video
                // track draws a zoom (D-478): nothing of its own either.
                ZoneId::Caption | ZoneId::Video => assert!(out.is_empty(), "{:?}", row.kind),
                ZoneId::Event | ZoneId::Full | ZoneId::Hook => {
                    let area = zone(id, CaptionPlacement::new(placement).unwrap());
                    assert!(!out.is_empty(), "{:?}", row.kind);
                    for point in out.iter().flat_map(points) {
                        assert!(
                            within(area, point),
                            "{:?} at {placement}: {point:?} outside {area:?}",
                            row.kind
                        );
                    }
                }
            }
        }
    }
}

/// V6.6b (D-662; the founder's answer B2-Q7): the kinds catalog 4 adds to
/// catalog 2's nine, each from its own prompt (P298 on). `KINDS` and the
/// three tests above stay as they are: they prove catalog 2. The two tests
/// below prove the same of catalog 4's own rows.
const LOOK_KINDS: [EventKind; 12] = [
    EventKind::ListBuilder,
    EventKind::NumberMoment,
    EventKind::QuoteCard,
    EventKind::Versus,
    EventKind::DefinitionCard,
    EventKind::StepTracker,
    EventKind::Timeline,
    EventKind::Checklist,
    EventKind::ShapeFrame,
    EventKind::Transition,
    EventKind::EndCard,
    EventKind::KineticMoment,
];

/// The rows catalog 4 adds to catalog 2's.
fn look_rows() -> Vec<&'static offcut_plan::ItemSpec> {
    let older: BTreeSet<EventKind> = catalog().iter().map(|row| row.kind).collect();
    catalog_look()
        .iter()
        .filter(|row| !older.contains(&row.kind))
        .collect()
}

#[test]
fn the_kinds_catalog_4_adds_are_the_kinds_of_the_look_the_scene_draws() {
    // Catalog 4 is catalog 2's rows, then its own.
    assert_eq!(catalog_look().len(), catalog().len() + LOOK_KINDS.len());
    let added: Vec<EventKind> = look_rows().iter().map(|row| row.kind).collect();
    assert_eq!(added, LOOK_KINDS);
    // Each is laid out as its own kind, on a card of its own.
    for kind in LOOK_KINDS {
        let track = track(kind, SNAP_BOTTOM).unwrap_or_else(|| panic!("{kind:?} is laid out"));
        assert_eq!(track.kind(), kind);
        assert!(
            !KINDS.contains(&kind),
            "{kind:?} is not a kind of catalog 2"
        );
    }
}

#[test]
fn each_kind_of_the_look_is_drawn_in_the_zone_catalog_4_names() {
    for row in look_rows() {
        for placement in [SNAP_TOP, SNAP_MIDDLE, SNAP_BOTTOM] {
            let track = track(row.kind, placement).unwrap();
            let mut out = Vec::new();
            // As its second part comes in, and resting after its span. V6.6b
            // (P316): an end card as it comes in and resting, in its hold.
            let times = if row.kind == EventKind::EndCard {
                [10_040, 12_400]
            } else {
                [2_550, 3_300]
            };
            // V6.6b (P321e): a text moment as its second word lands, and resting, in its frame.
            let times = if row.kind == EventKind::KineticMoment {
                [4_350, 5_800]
            } else {
                times
            };
            for t in times {
                events::draw(&track, OutMs::new(t), &mut out);
            }
            // V6.6b (P323, D-684): the zone "video": a shape frame holds the picture (on the
            // frame's list, `shape_frame::apply`) and draws nothing of its own; the picture's
            // place is inside the canvas all the way in, at rest and all the way out.
            if row.zone == VIDEO_ZONE {
                assert!(out.is_empty(), "{:?}", row.kind);
                let EventTrack::ShapeFrame(shape) = &track else {
                    panic!("{:?} is in the video's zone", row.kind);
                };
                let mut held = 0;
                for t in (900..3_100).step_by(10) {
                    let share = shape.share_at(OutMs::new(t));
                    let place = shape_frame::placed(share, (CANVAS_WIDTH, CANVAS_HEIGHT));
                    assert!(place.x >= 0.0 && place.y >= 0.0, "{t}: {place:?}");
                    assert!(place.x + place.w <= CANVAS_WIDTH, "{t}: {place:?}");
                    assert!(place.y + place.h <= CANVAS_HEIGHT, "{t}: {place:?}");
                    held += u32::from(shape.holds(OutMs::new(t)));
                }
                // Held inside its span (1,000 to 3,000 ms) and nowhere else.
                assert_eq!(held, 199);
                continue;
            }
            // V6.6b (P324, D-684): the zone "wipe": drawn by the scene over the bar
            // (`Scene::wipes`), not among the items; at its word's start (2,000 ms) its one
            // path is the whole canvas, and 220 ms later nothing is drawn.
            if row.zone == WIPE_ZONE {
                assert!(out.is_empty(), "{:?}", row.kind);
                let EventTrack::Transition(wipe) = &track else {
                    panic!("{:?} is in the wipe's zone", row.kind);
                };
                let mut held = Vec::new();
                transition::draw(wipe, OutMs::new(2_000), &mut held);
                let [cover @ DrawCmd::FillPath { .. }] = held.as_slice() else {
                    panic!("one filled path: {held:?}");
                };
                let corners: Vec<(f32, f32)> = points(cover);
                for corner in [
                    (0.0, 0.0),
                    (CANVAS_WIDTH, 0.0),
                    (CANVAS_WIDTH, CANVAS_HEIGHT),
                    (0.0, CANVAS_HEIGHT),
                ] {
                    assert!(corners.contains(&corner), "{corner:?}");
                }
                let mut gone = Vec::new();
                transition::draw(wipe, OutMs::new(2_220), &mut gone);
                transition::draw(wipe, OutMs::new(1_780), &mut gone);
                assert!(gone.is_empty());
                continue;
            }
            assert!(!out.is_empty(), "{:?}", row.kind);
            // V6.6b (P316): the zone "end" is the end card's own place.
            if row.zone == END_ZONE {
                let area = end_card::end_zone();
                for point in out.iter().flat_map(points) {
                    assert!(within(area, point), "{point:?} outside {area:?}");
                }
                continue;
            }
            // V6.6b (P321e, D-712): the zone "moment": the scrim is the whole canvas, and the
            // words at rest stand in the safe area.
            if row.zone == MOMENT_ZONE {
                let canvas = Rect {
                    x: 0.0,
                    y: 0.0,
                    w: CANVAS_WIDTH,
                    h: CANVAS_HEIGHT,
                };
                assert!(
                    matches!(out.first(), Some(DrawCmd::FillRect { rect, .. }) if *rect == canvas)
                );
                let mut resting = Vec::new();
                events::draw(&track, OutMs::new(5_800), &mut resting);
                let words = resting
                    .iter()
                    .filter(|cmd| matches!(cmd, DrawCmd::GlyphRun { .. }));
                assert_eq!(words.clone().count(), 4);
                for point in words.flat_map(points) {
                    assert!(within(SAFE_AREA, point), "{point:?} outside {SAFE_AREA:?}");
                }
                continue;
            }
            let id = zone_id(row.zone);
            let area = zone(id, CaptionPlacement::new(placement).unwrap());
            // A card is drawn in its zone, and may grow past the zone's top
            // (D-672): the card's room. Any other kind stays in the zone.
            let area = match (id, track.card()) {
                (ZoneId::Event, Some(frame)) => {
                    let room = card::room(area);
                    let rect = frame.rect();
                    assert!(within(room, (rect.x, rect.y)), "{:?}", row.kind);
                    assert!(within(room, (rect.x + rect.w, rect.y + rect.h)));
                    room
                }
                _ => area,
            };
            for point in out.iter().flat_map(points) {
                assert!(
                    within(area, point),
                    "{:?} at {placement}: {point:?} outside {area:?}",
                    row.kind
                );
            }
        }
    }
}
