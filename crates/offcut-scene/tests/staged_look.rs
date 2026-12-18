//! V6.6b (v6.6bimplementation D-670, section 14; Prompt 297): where each
//! kind of the look is drawn when the frame is not the plain 9:16 crop, one
//! table. A row is a kind's case and the place its visual gets on a Fit
//! stage, on a Split stage and on a Single frame whose texts are moved off a
//! close face; the checker reads the place from the display lists (the
//! visual of the plain frame, kept, moved, fitted, or fitted on a panel)
//! and checks that every command lies inside it: the band above a Fit's
//! picture, the screen's rows of a Split, clear of the eyes off a face.
//!
//! Each kind's prompt adds its rows to the look's table (P298: the list, at
//! three rows and at six, a card taller than the event zone). A card has a
//! panel of its own, so it is never `Backed`: it is placed by its own
//! rectangle. The checker itself is proven on two kinds of before V6.6b,
//! whose places V6.5.1's own tests pin (`staged.rs`, `face_zones.rs`).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/boxes.rs"]
mod boxes;
#[allow(dead_code)]
#[path = "common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use std::collections::BTreeMap;

use offcut_scene::face_zones::bands;
use offcut_scene::safe_area::{CANVAS_HEIGHT, CANVAS_WIDTH, SAFE_AREA};
use offcut_scene::zone_panel::is_panel;
use offcut_scene::{
    DrawCmd, FontSet, Rect, Scene, SceneInput, Theme, build_scene, build_scene_framed,
};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, FaceZone, FrameKey, FrameLayout, FramePath, Hz,
    NormRect, Orientation, OutMs, ProfileKind, Px, Rotation, StyleId, TimeMap, TimeMs,
};

use boxes::{bounds, describe, extent, inside};
use inputs::{INPUTS, case};
use look::{LIST_BUILDER, LIST_BUILDER_SIX, NUMBER_MOMENT, QUOTE_CARD, VERSUS, look_case};
use scenes::Case;

/// The place a visual gets in a frame, as the lists show it.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Place {
    /// Where the plain frame has it.
    Kept,
    /// Lower or higher, at its size: off a face.
    Moved,
    /// Made smaller, or moved, into a band of a stage.
    Fitted,
    /// `Fitted`, on a panel of its own (`zone_panel`): over a Split's screen.
    Backed,
}

/// The three frames every row is drawn in.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Stage {
    Fit,
    Split,
    /// A Single frame with a close face: the texts move off it.
    Face,
}

/// A kind's case (one item of the kind, shown at `at`) and the place its
/// visual gets on each stage.
struct Row {
    kind: &'static str,
    case: fn() -> Case,
    at: fn(&Case) -> u32,
    places: [(Stage, Place); 3],
}

/// The look's rows, each looked at while all of its card is shown.
const LOOK: [Row; 9] = [
    // Three rows fit the event zone: the card is fitted into a Fit's band,
    // moves with the captions into a Split's screen, and moves off a face.
    Row {
        kind: "list_builder",
        case: || look_case(&LIST_BUILDER, StyleId::Clean),
        at: |case| look::instants(case, &LIST_BUILDER)[1],
        places: [
            (Stage::Fit, Place::Fitted),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
    // Six rows are taller than the zone. A Fit's band would take the card
    // only under `BAND_MIN_SCALE`, so it stays over the picture (V6.5.1's
    // rule for a visual too large for the band); off a face it is made
    // smaller, into the zone.
    Row {
        kind: "list_builder_six",
        case: || look_case(&LIST_BUILDER_SIX, StyleId::Clean),
        at: |case| look::instants(case, &LIST_BUILDER_SIX)[1],
        places: [
            (Stage::Fit, Place::Kept),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Fitted),
        ],
    },
    // P299: a number's card keeps to the zone. It is lower than the
    // three-row list's, so a Fit's band takes it at its size: it is moved
    // into the band, not made smaller (the checker reads that as `Moved`).
    Row {
        kind: "number_moment",
        case: || look_case(&NUMBER_MOMENT, StyleId::Clean),
        at: |case| look::instants(case, &NUMBER_MOMENT)[1],
        places: [
            (Stage::Fit, Place::Moved),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
    // P300: a quote on two lines is a low card: a Fit's band takes it at its
    // size, as it takes the number's.
    Row {
        kind: "quote_card",
        case: || look_case(&QUOTE_CARD, StyleId::Clean),
        at: |case| look::instants(case, &QUOTE_CARD)[1],
        places: [
            (Stage::Fit, Place::Moved),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
    // P301: a comparison with its numbers and bars.
    Row {
        kind: "versus",
        case: || look_case(&VERSUS, StyleId::Clean),
        at: |case| look::instants(case, &VERSUS)[1],
        places: [
            (Stage::Fit, Place::Moved),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
    // P317: a definition, a low card as the quote's.
    Row {
        kind: "definition_card",
        case: || look_case(&look::DEFINITION_CARD, StyleId::Clean),
        at: |case| look::instants(case, &look::DEFINITION_CARD)[1],
        places: [
            (Stage::Fit, Place::Moved),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
    // P318: three steps, a low card as the definition's.
    Row {
        kind: "step_tracker",
        case: || look_case(&look::STEP_TRACKER, StyleId::Clean),
        at: |case| look::instants(case, &look::STEP_TRACKER)[1],
        places: [
            (Stage::Fit, Place::Moved),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
    // P319: three points down a line, a card as the steps'.
    Row {
        kind: "timeline",
        case: || look_case(&look::TIMELINE, StyleId::Clean),
        at: |case| look::instants(case, &look::TIMELINE)[1],
        places: [
            (Stage::Fit, Place::Moved),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
    // P320: three rows ticked, a card as the timeline's.
    Row {
        kind: "checklist",
        case: || look_case(&look::CHECKLIST, StyleId::Clean),
        at: |case| look::instants(case, &look::CHECKLIST)[1],
        places: [
            (Stage::Fit, Place::Moved),
            (Stage::Split, Place::Moved),
            (Stage::Face, Place::Moved),
        ],
    },
];

/// Two kinds of V6.5.1, whose places its own tests pin: the checker reads
/// them as those tests do.
const BEFORE: [Row; 2] = [
    Row {
        kind: "number_reveal",
        case: || case(&INPUTS[0], StyleId::Clean, BTreeMap::new()),
        at: |_| 1_905,
        places: [
            (Stage::Fit, Place::Fitted),
            (Stage::Split, Place::Backed),
            (Stage::Face, Place::Moved),
        ],
    },
    Row {
        kind: "list_reveal",
        case: || case(&INPUTS[1], StyleId::Clean, BTreeMap::new()),
        at: |_| 6_800,
        places: [
            (Stage::Fit, Place::Fitted),
            (Stage::Split, Place::Backed),
            (Stage::Face, Place::Moved),
        ],
    },
];

fn clip(length: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(length),
        display_width: Px::new(1920),
        display_height: Px::new(1080),
        rotation: Rotation::R0,
        orientation: Orientation::Landscape,
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

/// The scene of `case` on a 1920 x 1080 recording, 1080 wide, following
/// `frame` (none: the frozen entry's scene).
fn scene(case: &Case, frame: Option<&FramePath>) -> Scene {
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &clip(case.length),
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    match frame {
        Some(frame) => build_scene_framed(input, frame).unwrap(),
        None => build_scene(input).unwrap(),
    }
}

/// The drills' framing (`face_zones.rs`): a face 0.55 of the frame's height.
const CLOSE: FaceZone = FaceZone {
    eyes_y: 0.42,
    mouth_y: 0.62,
    height: 0.55,
};

/// One shot over the whole clip, in the layout of `stage`.
fn path(stage: Stage) -> FramePath {
    let (layout, zone) = match stage {
        Stage::Fit => (FrameLayout::Fit, None),
        // The screen is the whole frame; the window is low on its right.
        Stage::Split => (
            FrameLayout::Split {
                top: NormRect {
                    x: 0.0,
                    y: 0.0,
                    w: 1.0,
                    h: 1.0,
                },
                bottom: NormRect {
                    x: 0.70,
                    y: 0.60,
                    w: 0.25,
                    h: 0.35,
                },
                cover: None,
            },
            None,
        ),
        Stage::Face => (FrameLayout::Single, Some(CLOSE)),
    };
    let keys = vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout,
        zone,
    }];
    let path = FramePath::from_stored(keys);
    assert_eq!(path.keys().len(), 1, "the key is a valid path");
    path
}

/// `case` with its one item switched off: the frame without the visual.
fn without_the_item(case: &Case) -> Case {
    let mut edit = case.edit.clone();
    let items = case.plan.items();
    assert_eq!(items.len(), 1, "{}: one item", case.name);
    edit.event_overrides.insert(items[0].id, false);
    Case {
        name: case.name.clone(),
        transcript: case.transcript.clone(),
        plan: case.plan.clone(),
        edit,
        length: case.length,
    }
}

/// What the item of `case` adds to the frame at `t` with `frame`: the
/// commands after those of the same frame with the item switched off (a
/// visual is drawn after the captions, and these scenes have no watermark).
fn visual(case: &Case, frame: Option<&FramePath>, t: u32) -> Vec<DrawCmd> {
    let with = scene(case, frame).frame_at(OutMs::new(t)).cmds;
    let without = scene(&without_the_item(case), frame)
        .frame_at(OutMs::new(t))
        .cmds;
    assert!(
        with.starts_with(&without),
        "{} at {t}: the visual is what the item adds, after everything else",
        case.name
    );
    with[without.len()..].to_vec()
}

fn near(a: Rect, b: Rect) -> bool {
    let close = |a: f32, b: f32| (a - b).abs() < 0.05;
    close(a.x, b.x) && close(a.y, b.y) && close(a.w, b.w) && close(a.h, b.h)
}

/// The place `now` has, as against `plain` (the same visual on the plain
/// frame), and `now` without the panel a `Backed` place puts under it.
fn read(plain: &[DrawCmd], now: &[DrawCmd], name: &str) -> (Place, Vec<DrawCmd>) {
    if now == plain {
        return (Place::Kept, now.to_vec());
    }
    let panels = |cmds: &[DrawCmd]| cmds.iter().filter(|cmd| is_panel(cmd)).count();
    let backed = panels(now) == panels(plain) + 1;
    let mut own = now.to_vec();
    if backed {
        // The panel is first, or first in the visual's opening layer.
        let at = own.iter().position(is_panel).unwrap();
        assert!(at <= 1, "{name}: the panel is under the visual");
        own.remove(at);
    }
    assert_eq!(own.len(), plain.len(), "{name}: the same commands");
    // One scale about the canvas's origin and one move take every command
    // of the plain frame to its place here.
    let (was, is) = (extent(plain).unwrap(), extent(&own).unwrap());
    let k = is.w / was.w;
    let (dx, dy) = (is.x - was.x * k, is.y - was.y * k);
    for (a, b) in plain.iter().zip(&own) {
        let (Some(a), Some(b)) = (bounds(a), bounds(b)) else {
            continue;
        };
        let want = Rect {
            x: a.x * k + dx,
            y: a.y * k + dy,
            w: a.w * k,
            h: a.h * k,
        };
        assert!(near(b, want), "{name}: {b:?} is {want:?}");
    }
    let place = if backed {
        Place::Backed
    } else if (k - 1.0).abs() < 1e-4 && dx.abs() < 0.05 {
        Place::Moved
    } else {
        Place::Fitted
    };
    (place, own)
}

/// Checks one row: on each stage its visual has the place the row gives,
/// and every command of it lies inside that place.
fn check(row: &Row) {
    let case = (row.case)();
    let at = (row.at)(&case);
    let plain = visual(&case, None, at);
    assert!(!plain.is_empty(), "{}: a visual is shown at {at}", row.kind);
    for (stage, expected) in row.places {
        let name = format!("{} on {stage:?}", row.kind);
        let frame = path(stage);
        let now = visual(&case, Some(&frame), at);
        assert!(!now.is_empty(), "{name}: every visual is drawn (V6.5.1)");
        let (place, own) = read(&plain, &now, &name);
        assert_eq!(place, expected, "{name}");

        let staged = scene(&case, Some(&frame)).stage_at(OutMs::new(at));
        let boxes = |cmds: &[DrawCmd]| -> Vec<(Rect, String)> {
            cmds.iter()
                .filter_map(|cmd| bounds(cmd).map(|r| (r, describe(cmd))))
                .collect()
        };
        match stage {
            Stage::Fit | Stage::Split => {
                let staged = staged.unwrap_or_else(|| panic!("{name}: a stage"));
                assert_eq!(staged.zone_in_screen, stage == Stage::Split, "{name}");
                if place == Place::Kept {
                    // Over the picture, where the plain frame has it.
                    continue;
                }
                let room = staged.events.unwrap_or_else(|| panic!("{name}: a room"));
                for (r, what) in boxes(&own) {
                    assert!(inside(r, room), "{name}: {what} at {r:?} leaves {room:?}");
                }
                // The panel a `Backed` place puts under it is V6.5.1's: a
                // rough box round the visual (`zone_panel`), on the canvas.
                let canvas = Rect {
                    x: 0.0,
                    y: 0.0,
                    w: CANVAS_WIDTH,
                    h: CANVAS_HEIGHT,
                };
                for (r, what) in boxes(&now) {
                    assert!(inside(r, canvas), "{name}: {what} at {r:?}");
                }
            }
            Stage::Face => {
                assert_eq!(staged, None, "{name}: a Single frame");
                let face = bands(CLOSE, &clip(case.length), 1.0);
                for (r, what) in boxes(&now) {
                    assert!(inside(r, SAFE_AREA), "{name}: {what} at {r:?}");
                    assert!(face.eyes.over(r) == 0.0, "{name}: {what} is over the eyes");
                }
            }
        }
    }
}

#[test]
fn each_kind_of_the_look_has_its_place_on_every_stage() {
    for row in &LOOK {
        check(row);
    }
}

#[test]
fn the_checker_reads_the_places_of_two_kinds_of_before() {
    for row in &BEFORE {
        check(row);
    }
}

#[test]
fn a_visual_kept_on_the_plain_frame_reads_as_kept_and_a_wrong_place_fails() {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let plain = visual(&case, None, 1_905);
    assert_eq!(read(&plain, &plain, "plain").0, Place::Kept);
    // Moved down 100 lp: read as moved, not as fitted.
    let mut lower = plain.clone();
    for cmd in &mut lower {
        cmd.shift(0.0, 100.0);
    }
    assert_eq!(read(&plain, &lower, "lower").0, Place::Moved);
    // Half the size: fitted.
    let mut half = plain.clone();
    for cmd in &mut half {
        cmd.scale(0.5);
    }
    assert_eq!(read(&plain, &half, "half").0, Place::Fitted);
    // A row that names the wrong place does not pass.
    let wrong = Row {
        kind: "number_reveal",
        case: || case_of_number(),
        at: |_| 1_905,
        places: [
            (Stage::Fit, Place::Kept),
            (Stage::Split, Place::Backed),
            (Stage::Face, Place::Moved),
        ],
    };
    let failed = std::panic::catch_unwind(|| check(&wrong));
    assert!(failed.is_err(), "a wrong place is caught");
}

fn case_of_number() -> Case {
    case(&INPUTS[0], StyleId::Clean, BTreeMap::new())
}

/// P303 (D-681): on glass, a card on a Fit or a Split is the card without
/// glass, command for command (its solid panel); on a Single frame whose
/// texts move off a face it has its frost, moved and scaled with it.
#[test]
fn on_glass_a_stage_s_card_is_solid_and_a_moved_single_frame_s_has_its_frost() {
    let frosts = |cmds: &[DrawCmd]| {
        let rects = cmds.iter().filter_map(|cmd| match cmd {
            DrawCmd::Frost { rect, .. } => Some(*rect),
            DrawCmd::FillRect { .. }
            | DrawCmd::FillPath { .. }
            | DrawCmd::GlyphRun { .. }
            | DrawCmd::PushLayer { .. }
            | DrawCmd::PopLayer
            | DrawCmd::Video { .. }
            | DrawCmd::Image { .. }
            | DrawCmd::Backdrop { .. } => None,
        });
        rects.collect::<Vec<Rect>>()
    };
    for row in &LOOK {
        let case = (row.case)();
        let at = OutMs::new((row.at)(&case));
        for stage in [Stage::Fit, Stage::Split, Stage::Face] {
            let name = format!("{} on {stage:?}", row.kind);
            let frame = path(stage);
            let solid = scene(&case, Some(&frame)).frame_at(at).cmds;
            let glazed = scene(&case, Some(&frame)).with_look(look::GLASS);
            let cmds = glazed.frame_at(at).cmds;
            assert!(frosts(&solid).is_empty(), "{name}");
            match stage {
                Stage::Fit | Stage::Split => assert_eq!(cmds, solid, "{name}"),
                Stage::Face => {
                    assert!(
                        matches!(cmds.first(), Some(DrawCmd::Video { .. })),
                        "{name}"
                    );
                    let [frost] = frosts(&cmds)[..] else {
                        panic!("{name}: one frost, not {:?}", frosts(&cmds));
                    };
                    // The frost is where the card's panel is in this frame:
                    // the panel is the command after it.
                    let after = cmds
                        .iter()
                        .skip_while(|cmd| !matches!(cmd, DrawCmd::Frost { .. }))
                        .nth(1);
                    let Some(DrawCmd::FillRect { rect, .. }) = after else {
                        panic!("{name}: the panel follows its frost: {after:?}");
                    };
                    assert_eq!(frost, *rect, "{name}");
                }
            }
        }
    }
}

// --- P310 (D-679): the big emoji, placed as an icon is placed.

/// The big emoji while it is at rest in its bob. It is no card, so it has a
/// row of its own: the test of glass above reads `LOOK`'s cards. Its places
/// are the event zone's own (`zone_place`, an icon's): the zone made smaller
/// into a Fit's band, moved with the captions into a Split's screen, and
/// moved off a face.
const BIG: Row = Row {
    kind: "big_emoji",
    case: || look_case(&look::BIG_EMOJI, StyleId::Clean),
    at: |case| look::instants(case, &look::BIG_EMOJI)[1],
    places: [
        (Stage::Fit, Place::Fitted),
        (Stage::Split, Place::Moved),
        (Stage::Face, Place::Moved),
    ],
};

#[test]
fn a_big_emoji_has_its_place_on_every_stage() {
    check(&BIG);
}

/// A look with no glass and no bar: since QT25 any look keeps captions under
/// the lips under the mouth, so a switch is measured against it on a face.
const NO_GLASS: offcut_types::Look = offcut_types::Look {
    reveal: true,
    ..offcut_types::Look::none()
};

/// Glass changes nothing of a big emoji: it has no panel.
#[test]
fn glass_changes_nothing_of_a_big_emoji() {
    let case = (BIG.case)();
    let at = OutMs::new((BIG.at)(&case));
    for stage in [Stage::Fit, Stage::Split, Stage::Face] {
        let frame = path(stage);
        let solid = scene(&case, Some(&frame))
            .with_look(NO_GLASS)
            .frame_at(at)
            .cmds;
        let glazed = scene(&case, Some(&frame)).with_look(look::GLASS);
        assert_eq!(glazed.frame_at(at).cmds, solid, "{stage:?}");
    }
    let plain = scene(&case, None);
    assert_eq!(
        scene(&case, None).with_look(look::GLASS).frame_at(at).cmds,
        plain.frame_at(at).cmds
    );
}

/// P313 (D-673): the progress bar is drawn at one place in every frame
/// shape, moved by nothing: on a Fit stage, on a Split stage and in a frame
/// whose texts are moved off a face it is the line a plain frame has, and
/// the rest of the list is the frame's own.
#[test]
fn the_progress_bar_is_where_a_plain_frame_has_it_on_every_stage() {
    use offcut_scene::progress_bar::PROGRESS_HEIGHT;
    use offcut_types::Look;
    let bar = Look {
        progress_bar: true,
        reveal: false,
        glass: false,
    };
    let is_bar = |cmd: &DrawCmd| {
        matches!(cmd, DrawCmd::FillRect { rect, .. }
            if rect.y == SAFE_AREA.y && rect.h == PROGRESS_HEIGHT)
    };
    let case = look_case(&LIST_BUILDER, StyleId::Clean);
    let at = OutMs::new(look::instants(&case, &LIST_BUILDER)[1]);
    let plain = scene(&case, None).with_look(bar).frame_at(at);
    let want: Vec<&DrawCmd> = plain.cmds.iter().filter(|cmd| is_bar(cmd)).collect();
    assert_eq!(want.len(), 2, "the line and the part played");
    for stage in [Stage::Fit, Stage::Split, Stage::Face] {
        let frame = path(stage);
        let was = scene(&case, Some(&frame)).with_look(NO_GLASS).frame_at(at);
        let now = scene(&case, Some(&frame)).with_look(bar).frame_at(at);
        let drawn: Vec<&DrawCmd> = now.cmds.iter().filter(|cmd| is_bar(cmd)).collect();
        assert_eq!(drawn, want, "{stage:?}");
        let rest: Vec<DrawCmd> = now.cmds.iter().filter(|c| !is_bar(c)).cloned().collect();
        assert_eq!(rest, was.cmds, "{stage:?}: nothing else moves");
        // The bar ends the list: this scene has no watermark.
        assert!(now.cmds.iter().rev().take(2).all(is_bar), "{stage:?}");
    }
}

// --- P316 (D-688): the end card, on every stage. The hold draws its own
// frame (`Scene::end_frame`): the pictures of the last played instant as
// that frame drew them, then the dim and the card in the card's own place,
// kept on every stage; a stage's card on its solid panel (D-681), a Single
// frame's on glass when the look asks.

/// The scene of `case` as `scene` makes it, on the map that ends in the end
/// card's hold.
fn held_scene(case: &Case, frame: Option<&FramePath>) -> Scene {
    let map = look::held_map(case);
    let input = SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &clip(case.length),
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(1080),
            height: Px::new(1920),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: &map,
        theme: &Theme::default_for(case.edit.style),
        fonts: &FontSet::embedded(),
    };
    match frame {
        Some(frame) => build_scene_framed(input, frame).unwrap(),
        None => build_scene(input).unwrap(),
    }
}

/// How many commands a frame opens with that draw its pictures: the video,
/// or a stage's fill and pictures.
fn pictures(cmds: &[DrawCmd]) -> usize {
    cmds.iter()
        .take_while(|cmd| matches!(cmd, DrawCmd::Video { .. } | DrawCmd::Backdrop { .. }))
        .count()
}

#[test]
fn an_end_card_is_kept_in_its_place_over_the_last_picture_on_every_stage() {
    use offcut_scene::card::CARD_IN_MS;
    let case = look_case(&look::END_CARD, StyleId::Clean);
    let rest = OutMs::new(case.length + CARD_IN_MS);
    let plain = held_scene(&case, None).frame_at(rest).cmds;
    let card = &plain[pictures(&plain)..];
    assert!(!card.is_empty());
    for stage in [Stage::Fit, Stage::Split, Stage::Face] {
        let frame = path(stage);
        let last = held_scene(&case, Some(&frame))
            .frame_at(OutMs::new(case.length - 1))
            .cmds;
        for look in [offcut_types::Look::none(), look::GLASS] {
            let held = held_scene(&case, Some(&frame))
                .with_look(look)
                .frame_at(rest)
                .cmds;
            let n = pictures(&held);
            assert!(n > 0, "{stage:?}");
            // The pictures of the last played instant.
            assert_eq!(held[..n], last[..n], "{stage:?}");
            let over = &held[n..];
            let frosted = over.iter().any(|c| matches!(c, DrawCmd::Frost { .. }));
            match stage {
                // A stage's card: solid, and where a plain frame has it.
                Stage::Fit | Stage::Split => {
                    assert!(!frosted, "{stage:?}");
                    // A Split's cover of the speaker's window is a picture's.
                    let over: Vec<DrawCmd> =
                        over.iter().skip_while(|c| !is_dim(c)).cloned().collect();
                    assert_eq!(over, card, "{stage:?}");
                }
                // A Single frame's: kept, and on glass when the look asks.
                Stage::Face => {
                    assert_eq!(frosted, look.glass, "{stage:?}");
                    if !look.glass {
                        assert_eq!(over, card, "{stage:?}");
                    }
                }
            }
        }
    }
}

/// The end card's dim: a fill of the whole canvas.
fn is_dim(cmd: &DrawCmd) -> bool {
    matches!(cmd, DrawCmd::FillRect { rect, .. }
        if rect.x == 0.0 && rect.y == 0.0 && rect.w == CANVAS_WIDTH && rect.h == CANVAS_HEIGHT)
}

// --- P321e (D-712): the text moment, over the whole canvas on every stage. It
// hides the captions, so it is not read as what it adds to a frame (`check`):
// on each stage the frame is its pictures, then the scrim and the words as the
// plain frame has them (kept), and no caption under them.

#[test]
fn a_text_moment_is_kept_over_the_whole_canvas_on_every_stage() {
    let case = look_case(&look::KINETIC_MOMENT, StyleId::Clean);
    // Its fourth word at rest, while the line is said: a caption shows then without it.
    let mark = case.plan.items()[0].marks[3].get();
    let at = OutMs::new(mark + offcut_scene::events::kinetic_moment::MOMENT_IN_MS);
    let plain = scene(&case, None).frame_at(at).cmds;
    let from = plain.iter().position(is_dim).expect("the scrim");
    let moment = &plain[from..];
    assert!(moment.len() > 1, "the scrim and the words");
    let caption = |cmds: &[DrawCmd]| cmds.iter().any(|c| matches!(c, DrawCmd::GlyphRun { .. }));
    assert!(!caption(&plain[..from]));
    for stage in [Stage::Fit, Stage::Split, Stage::Face] {
        let frame = path(stage);
        let now = scene(&case, Some(&frame)).frame_at(at).cmds;
        let dim = now.iter().position(is_dim);
        let dim = dim.unwrap_or_else(|| panic!("{stage:?}: the scrim"));
        // Kept: the scrim on the whole canvas and the words, as on the plain frame.
        assert_eq!(&now[dim..], moment, "{stage:?}");
        // Under it the pictures, and no caption; the stage has one without the moment.
        assert!(!caption(&now[..dim]), "{stage:?}");
        let bare = scene(&without_the_item(&case), Some(&frame))
            .frame_at(at)
            .cmds;
        assert!(caption(&bare), "{stage:?}: a caption is hidden");
    }
}

// --- P323 (D-684): the shape frame, only inside one Single shot. On a shot
// shown whole or split it is neither drawn nor counted; nor when its span
// crosses a cut of the path, or touches a staged shot. On a Single shot whose
// face is known it holds the video as on the plain frame.

/// Whether the frame's list is the shape's: the fill, then the one video masked.
fn in_shape(cmds: &[DrawCmd]) -> bool {
    matches!(
        cmds,
        [
            DrawCmd::Backdrop { blur: true, .. },
            DrawCmd::Video { mask: Some(_), .. },
            ..
        ]
    )
}

/// A path of shots that start at `keys`' times in their layouts, each a cut.
fn shots(keys: &[(u32, FrameLayout)]) -> FramePath {
    let stored = keys
        .iter()
        .map(|(at, layout)| FrameKey {
            at: TimeMs::new(*at),
            cx: 0.5,
            cut: true,
            layout: *layout,
            // V6.7 P356: a Single shot follows a face, as the vision pass makes one.
            zone: (*layout == FrameLayout::Single).then_some(CLOSE),
        })
        .collect();
    let path = FramePath::from_stored(stored);
    assert_eq!(path.keys().len(), keys.len(), "the keys are a valid path");
    path
}

#[test]
fn a_shape_frame_is_not_drawn_on_a_fit_or_a_split_and_is_on_a_single_shot() {
    let case = look_case(&look::SHAPE_FRAME, StyleId::Clean);
    let span = case.plan.items()[0].span;
    let (start, end) = (span.start.get(), span.end.get());
    let bare = without_the_item(&case);
    for stage in [Stage::Fit, Stage::Split] {
        let frame = path(stage);
        let staged = scene(&case, Some(&frame));
        let plain = scene(&bare, Some(&frame));
        assert!(!staged.masked(), "{stage:?}: not counted");
        assert_eq!(staged.summary(), plain.summary(), "{stage:?}");
        for t in (start.saturating_sub(100)..end + 100).step_by(20) {
            let t = OutMs::new(t);
            assert_eq!(staged.frame_at(t), plain.frame_at(t), "{stage:?} {t:?}");
        }
    }
    // A Single shot, its face known (its texts are moved off the face): held in the shape.
    for frame in [None, Some(path(Stage::Face))] {
        let single = scene(&case, frame.as_ref());
        let plain = scene(&bare, frame.as_ref());
        assert!(single.masked(), "{frame:?}");
        for t in (start + 1..end).step_by(20) {
            let at = OutMs::new(t);
            let (now, was) = (single.frame_at(at).cmds, plain.frame_at(at).cmds);
            assert!(in_shape(&now), "{t}");
            assert_eq!(now[2..], was[1..], "{t}: the rest as on any frame");
        }
        for t in [start, end, end + 200] {
            let t = OutMs::new(t);
            assert_eq!(single.frame_at(t), plain.frame_at(t), "{t:?}");
        }
    }
}

#[test]
fn a_shape_frame_that_crosses_a_cut_or_touches_a_staged_shot_is_not_drawn() {
    let case = look_case(&look::SHAPE_FRAME, StyleId::Clean);
    let span = case.plan.items()[0].span;
    let (start, end) = (span.start.get(), span.end.get());
    let middle = (start + end) / 2;
    let bare = without_the_item(&case);
    let single = FrameLayout::Single;
    // Each path, and whether the shape frame stays.
    let paths = [
        // One Single shot, and shots that change outside the span: it stays.
        (vec![(0, single)], true),
        (vec![(0, single), (start - 100, single)], true),
        (vec![(0, FrameLayout::Fit), (start - 100, single)], true),
        (vec![(0, single), (end + 100, FrameLayout::Fit)], true),
        // A cut to another Single shot inside the span: it does not.
        (vec![(0, single), (middle, single)], false),
        (vec![(0, single), (end - 20, single)], false),
        // A shot shown whole under its first words, or its last: it does not.
        (vec![(0, FrameLayout::Fit), (start + 300, single)], false),
        (vec![(0, single), (end - 300, FrameLayout::Fit)], false),
    ];
    for (keys, stays) in paths {
        let frame = shots(&keys);
        let framed = scene(&case, Some(&frame));
        let plain = scene(&bare, Some(&frame));
        assert_eq!(framed.masked(), stays, "{keys:?}");
        let mut held = 0;
        for t in (0..case.length).step_by(20) {
            let at = OutMs::new(t);
            let now = framed.frame_at(at).cmds;
            if in_shape(&now) {
                held += 1;
                assert!(stays && t > start && t < end, "{keys:?} at {t}");
            } else {
                assert_eq!(now, plain.frame_at(at).cmds, "{keys:?} at {t}");
            }
        }
        assert_eq!(held > 0, stays, "{keys:?}");
    }
    // V6.7 P356 (F2): a Single shot whose crop holds no face (the centre crop of footage, a
    // wall between two people): the frame is neither drawn nor counted.
    let mut no_face = shots(&[(0, single)]).keys().to_vec();
    for key in &mut no_face {
        key.zone = None;
    }
    let frame = FramePath::from_stored(no_face);
    let framed = scene(&case, Some(&frame));
    let plain = scene(&bare, Some(&frame));
    assert!(!framed.masked());
    for t in (0..case.length).step_by(20) {
        let at = OutMs::new(t);
        assert_eq!(framed.frame_at(at).cmds, plain.frame_at(at).cmds, "at {t}");
    }
}

// --- P324 (D-684): the transition, over the whole canvas on every stage: the
// same filled path as on the plain frame, after everything else of the frame.

#[test]
fn a_transition_covers_the_canvas_on_every_stage() {
    let case = look_case(&look::TRANSITION, StyleId::Clean);
    let at = case.plan.items()[0].span.start.get();
    let bare = without_the_item(&case);
    let canvas = Rect {
        x: 0.0,
        y: 0.0,
        w: CANVAS_WIDTH,
        h: CANVAS_HEIGHT,
    };
    for t in [at - 110, at, at + 110] {
        let now = OutMs::new(t);
        let plain = scene(&case, None).frame_at(now).cmds;
        let Some(wipe @ DrawCmd::FillPath { .. }) = plain.last() else {
            panic!("{t}: the plain frame ends with its wipe");
        };
        if t == at {
            assert_eq!(bounds(wipe), Some(canvas));
        }
        for stage in [Stage::Fit, Stage::Split, Stage::Face] {
            let frame = path(stage);
            let staged = scene(&case, Some(&frame)).frame_at(now).cmds;
            let without = scene(&bare, Some(&frame)).frame_at(now).cmds;
            // The stage's own frame, then the wipe as the plain frame has it.
            assert_eq!(staged.len(), without.len() + 1, "{stage:?} at {t}");
            assert_eq!(staged[..without.len()], without[..], "{stage:?} at {t}");
            assert_eq!(staged.last(), Some(wipe), "{stage:?} at {t}");
        }
    }
    // Gone 220 ms after its word's start, on every stage.
    for stage in [Stage::Fit, Stage::Split, Stage::Face] {
        let frame = path(stage);
        let t = OutMs::new(at + 220);
        assert_eq!(
            scene(&case, Some(&frame)).frame_at(t),
            scene(&bare, Some(&frame)).frame_at(t),
            "{stage:?}"
        );
    }
}
