//! V6.8 (v6.8implementation D-846 to D-848; Prompt 389): the frame of a
//! B-roll. Its first commands are the B-roll's picture, in either fit, with
//! its drift; every command after them is the speaker's own list, value for
//! value, on a plain, a moved, a whole and a split shot. The one exception is
//! stated by its own test: over a fill a glass panel is its plain panel.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/layers.rs"]
mod layers;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use offcut_scene::layers::{Placed, SceneLayers, default_fit};
use offcut_scene::{CropRect, DrawCmd, Rect, Scene, VideoSlot};
use offcut_types::{BrollFit, Look, OutMs, StyleId};

use layers::{SHOTS, asset, row, scene};
use look::{LIST_BUILDER, look_case};
use scenes::Case;

/// A person's B-roll over the words that stand under the list's card.
fn placed(
    case: &Case,
    scene: &Scene,
    size: (u32, u32),
    fit: BrollFit,
    motion: bool,
) -> SceneLayers {
    let layers = SceneLayers::of(
        scene,
        &case.transcript.words,
        &[row((2, 14), size, fit)],
        false,
        motion,
    );
    assert_eq!(layers.refused(), []);
    layers
}

/// The start, the middle and the last instant of the one B-roll.
fn instants(layers: &SceneLayers) -> [OutMs; 3] {
    let [Placed { span, .. }] = layers.placed() else {
        panic!("one B-roll");
    };
    let (start, end) = (span.start.get(), span.end.get());
    [start, start + (end - start) / 2, end - 1].map(OutMs::new)
}

const CANVAS: Rect = Rect {
    x: 0.0,
    y: 0.0,
    w: 1_080.0,
    h: 1_920.0,
};

fn video(src: CropRect, dst: Rect) -> DrawCmd {
    DrawCmd::Video {
        slot: VideoSlot::Main,
        src,
        dst,
        opacity: 1.0,
        mask: None,
    }
}

/// How many commands of the speaker's list are pictures: they lead it.
fn pictures(cmds: &[DrawCmd], shot: &str) -> usize {
    let leading = cmds
        .iter()
        .take_while(|cmd| matches!(cmd, DrawCmd::Backdrop { .. } | DrawCmd::Video { .. }))
        .count();
    let expected = match shot {
        "whole" => 2,
        "split" | "covered" => 3,
        _ => 1,
    };
    assert_eq!(leading, expected, "{shot}");
    // The cover is painted last, under every text.
    if shot == "covered" {
        assert!(matches!(cmds[leading], DrawCmd::FillRect { .. }), "{shot}");
        return leading + 1;
    }
    leading
}

#[test]
fn after_its_pictures_the_list_is_the_speaker_s_on_every_kind_of_shot() {
    let case = look_case(&LIST_BUILDER, StyleId::Clean);
    for shot in SHOTS {
        let scene = scene(&case, shot);
        for (fit, own) in [(BrollFit::Cover, 1), (BrollFit::Whole, 2)] {
            let layers = placed(&case, &scene, (1080, 1920), fit, true);
            for t in instants(&layers) {
                let speaker = scene.frame_at(t).cmds;
                let broll = layers.broll_list(&scene, t).unwrap().cmds;
                let skip = pictures(&speaker, shot);
                assert!(speaker.len() > skip, "{shot}: something is drawn at {t:?}");
                assert_eq!(broll[own..], speaker[skip..], "{shot}, {fit:?}, {t:?}");
                assert_eq!(
                    pictures(&broll, if own == 2 { "whole" } else { "plain" }),
                    own
                );
            }
        }
    }
}

#[test]
fn outside_its_time_there_is_no_list_and_without_a_broll_none_at_all() {
    let case = look_case(&LIST_BUILDER, StyleId::Clean);
    let scene = scene(&case, "plain");
    let layers = placed(&case, &scene, (1080, 1920), BrollFit::Cover, true);
    let span = layers.placed()[0].span;
    let before = OutMs::new(span.start.get() - 1);
    assert!(layers.broll_list(&scene, before).is_none());
    assert!(layers.broll_list(&scene, span.end).is_none());
    assert!(layers.at(span.start).is_some() && layers.at(span.end).is_none());
    assert_eq!(layers.next(before).unwrap().span, span);
    assert_eq!(layers.next(span.start), None);
    let none = SceneLayers::of(&scene, &case.transcript.words, &[], false, true);
    assert_eq!(none, SceneLayers::none());
    assert!(none.broll_list(&scene, span.start).is_none());
}

#[test]
fn cover_fills_the_frame_with_the_middle_of_a_wide_a_tall_and_a_square_source() {
    let case = look_case(&LIST_BUILDER, StyleId::Clean);
    let scene = scene(&case, "plain");
    let rows = [
        ((1920, 1080), (656.25, 0.0, 607.5, 1_080.0)),
        ((1080, 3000), (0.0, 540.0, 1_080.0, 1_920.0)),
        ((1200, 1200), (262.5, 0.0, 675.0, 1_200.0)),
    ];
    for (size, (x, y, w, h)) in rows {
        let layers = placed(&case, &scene, size, BrollFit::Cover, false);
        for t in instants(&layers) {
            let first = &layers.broll_list(&scene, t).unwrap().cmds[0];
            assert_eq!(*first, video(CropRect { x, y, w, h }, CANVAS), "{size:?}");
        }
    }
}

#[test]
fn whole_shows_all_of_it_in_the_middle_over_its_own_blur() {
    let case = look_case(&LIST_BUILDER, StyleId::Clean);
    let scene = scene(&case, "plain");
    let rows = [
        ((1920, 1080), (0.0, 656.0, 1_080.0, 608.0)),
        ((1080, 3000), (194.0, 0.0, 691.0, 1_920.0)),
        ((1200, 1200), (0.0, 420.0, 1_080.0, 1_080.0)),
    ];
    for (size, (x, y, w, h)) in rows {
        let layers = placed(&case, &scene, size, BrollFit::Whole, false);
        let all = CropRect {
            x: 0.0,
            y: 0.0,
            w: size.0 as f32,
            h: size.1 as f32,
        };
        for t in instants(&layers) {
            let cmds = layers.broll_list(&scene, t).unwrap().cmds;
            assert!(matches!(cmds[0], DrawCmd::Backdrop { blur: true, .. }));
            assert_eq!(cmds[1], video(all, Rect { x, y, w, h }), "{size:?}");
        }
    }
}

/// The width of the source the B-roll's picture shows.
fn shown_width(cmds: &[DrawCmd]) -> f32 {
    cmds.iter()
        .find_map(|cmd| {
            let DrawCmd::Video { src, .. } = cmd else {
                return None;
            };
            Some(src.w)
        })
        .unwrap()
}

#[test]
fn it_drifts_by_the_camera_s_5_percent_with_motion_and_stands_still_without() {
    let case = look_case(&LIST_BUILDER, StyleId::Clean);
    let scene = scene(&case, "plain");
    for fit in [BrollFit::Cover, BrollFit::Whole] {
        let widths = |motion| {
            let layers = placed(&case, &scene, (1080, 1920), fit, motion);
            instants(&layers).map(|t| shown_width(&layers.broll_list(&scene, t).unwrap().cmds))
        };
        assert_eq!(widths(false), [1_080.0; 3]);
        let [first, middle, last] = widths(true);
        assert_eq!(first, 1_080.0);
        assert!(first > middle && middle > last);
        assert!((first / last - 1.05).abs() < 0.001, "{first} / {last}");
    }
}

#[test]
fn over_a_fill_a_glass_panel_is_its_plain_panel_and_nothing_else_changes() {
    let case = look_case(&LIST_BUILDER, StyleId::Clean);
    let glass = Look {
        glass: true,
        ..Look::none()
    };
    let scene = scene(&case, "plain").with_look(glass);
    let frosts = |cmds: &[DrawCmd]| {
        let frost = |cmd: &&DrawCmd| matches!(cmd, DrawCmd::Frost { .. });
        cmds.iter().filter(frost).count()
    };
    let mut glazed = 0;
    for (fit, own) in [(BrollFit::Cover, 1), (BrollFit::Whole, 2)] {
        let layers = placed(&case, &scene, (1920, 1080), fit, true);
        for t in instants(&layers) {
            let speaker = scene.frame_at(t).cmds;
            let broll = layers.broll_list(&scene, t).unwrap().cmds;
            assert_eq!(broll.len() - own, speaker.len() - 1);
            if fit == BrollFit::Cover {
                assert_eq!(broll[1..], speaker[1..]);
                continue;
            }
            glazed += frosts(&speaker);
            assert_eq!(frosts(&broll), 0);
            for (now, was) in broll[own..].iter().zip(&speaker[1..]) {
                if let DrawCmd::Frost { rect, radius, .. } = was {
                    let plain = |cmd: &DrawCmd| matches!(cmd, DrawCmd::FillRect { rect: r, radius: c, .. } if r == rect && c == radius);
                    assert!(plain(now), "{now:?}");
                } else {
                    assert_eq!(now, was);
                }
            }
        }
    }
    assert!(glazed > 0, "the card on glass was under the B-roll's time");
}

#[test]
fn a_wide_picture_is_whole_when_nobody_chose_and_the_rest_fills_the_frame() {
    let rows = [
        ((1920, 1080), true, BrollFit::Whole),
        ((1080, 1080), true, BrollFit::Cover),
        ((1080, 1920), true, BrollFit::Cover),
        ((1920, 1080), false, BrollFit::Cover),
    ];
    for (size, picture, fit) in rows {
        assert_eq!(default_fit(&asset(size, picture)), fit, "{size:?}");
    }
}
