//! (V6.5, P281) The layout decision's tables (v6.5implementation §9, D-636;
//! the founder's F-5, AQ-2 and S2-A2; numbers only, no video): what each
//! kind of shot is framed as, and the keys `build_path` gives it. Every
//! doubt shows the whole frame.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{
    ClipInfo, DurMs, FaceBox, FaceSample, FrameKey, FrameLayout, Hz, LUMA_BINS, NormRect,
    Orientation, Px, Rotation, ShotKind, TimeMs,
};
use offcut_vision::{
    Decision, GROUP_FIT, MIN_LAYOUT_MS, PHOTO_STILL, SCREEN_EDGES, SCREEN_STILL,
    SCREEN_STILL_EMPTY, SCREEN_STILL_PLAIN, SCREEN_TEXT, WINDOW_FACE_MAX, WINDOW_GROW, WINDOW_MAX,
    build_path, decide,
};

fn clip(width: u32, height: u32) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(60_000),
        display_width: Px::new(width),
        display_height: Px::new(height),
        rotation: Rotation::R0,
        orientation: if width >= height {
            Orientation::Landscape
        } else {
            Orientation::Portrait
        },
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    }
}

/// 16:9: the 9:16 crop is 31.640625% of the width.
const CROP: f32 = 9.0 / 16.0 * 1080.0 / 1920.0;

/// What the picture around the faces is like: how much of it is exactly
/// unchanged from one sample to the next, and how full of edges it is. The
/// values are those of the real videos (TE-39).
#[derive(Clone, Copy)]
struct Picture {
    still: f32,
    edges: f32,
}

/// A person in front of a camera: the picture lives (0.60 to 0.88).
const LIVE: Picture = Picture {
    still: 0.80,
    edges: 0.15,
};
/// A page of text, a slide, an editor, with a speaker's window that lives
/// (0.93 to 0.99).
const SCREEN: Picture = Picture {
    still: 0.97,
    edges: 0.12,
};
/// A dark stage seen wide by a camera that does not move: as still as a
/// screen, and plain.
const STAGE: Picture = Picture {
    still: 0.97,
    edges: 0.06,
};
/// Footage in motion.
const FOOTAGE: Picture = Picture {
    still: 0.40,
    edges: 0.10,
};
/// A photo held on screen: nothing changes, and it is no page of text.
const PHOTO: Picture = Picture {
    still: 1.0,
    edges: 0.03,
};

const DARK: [u8; LUMA_BINS] = [60, 60, 60, 60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const LIGHT: [u8; LUMA_BINS] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 60, 60, 60, 60, 0, 0];

/// A face of a full-frame shot: 12% of the width, 30% of the height.
fn face(cx: f32, score: f32) -> FaceBox {
    boxed(cx - 0.06, 0.2, 0.12, 0.3, score)
}

fn boxed(x: f32, y: f32, w: f32, h: f32, score: f32) -> FaceBox {
    FaceBox {
        rect: NormRect { x, y, w, h },
        eyes_y: y + h * 0.35,
        mouth_y: y + h * 0.75,
        score,
    }
}

/// A face in a speaker's window at the frame's bottom right: 7% by 14%.
fn windowed(dx: f32) -> FaceBox {
    boxed(0.84 + dx, 0.80, 0.07, 0.14, 0.9)
}

fn seen(at: u32, picture: Picture, luma: [u8; LUMA_BINS], faces: &[FaceBox]) -> FaceSample {
    FaceSample {
        at: TimeMs::new(at),
        faces: faces.to_vec(),
        luma,
        still: picture.still,
        edges: picture.edges,
    }
}

/// A shot of 10 s read five times a second, the faces of sample `i` given by `faces`.
fn shot(picture: Picture, faces: impl Fn(u32) -> Vec<FaceBox>) -> Vec<FaceSample> {
    (0..50)
        .map(|i| seen(i * 200, picture, DARK, &faces(i)))
        .collect()
}

fn decided(samples: &[FaceSample]) -> Decision {
    decide(&samples.iter().collect::<Vec<_>>(), CROP)
}

fn keys(samples: &[FaceSample]) -> Vec<FrameKey> {
    build_path(samples, &[], &clip(1920, 1080)).keys().to_vec()
}

/// The one key of a shot that is not followed.
fn one_key(samples: &[FaceSample]) -> FrameKey {
    let keys = keys(samples);
    assert_eq!(keys.len(), 1, "{keys:?}");
    assert!(keys[0].cut && keys[0].zone.is_none());
    assert_eq!((keys[0].at, keys[0].cx), (TimeMs::new(0), 0.5));
    keys[0]
}

#[test]
fn two_faces_far_apart_show_the_whole_frame() {
    let samples = shot(LIVE, |_| vec![face(0.25, 0.9), face(0.75, 0.9)]);
    assert_eq!(decided(&samples), Decision::Fit);
    assert_eq!(one_key(&samples).layout, FrameLayout::Fit);
}

#[test]
fn a_tight_pair_is_framed_together_on_its_middle() {
    // Two faces of 7% of the width, their middles 12% apart: a span of 19%, and the crop
    // gives a group 70% of its 31.6% (22.1%).
    let pair = |shift: f32| {
        vec![
            boxed(0.385 + shift, 0.3, 0.07, 0.16, 0.9),
            boxed(0.505 + shift, 0.34, 0.07, 0.16, 0.85),
        ]
    };
    let samples = shot(LIVE, |_| pair(0.0));
    assert_eq!(decided(&samples), Decision::Group);
    assert_eq!(decided(&samples).kind(), ShotKind::Single);
    let still = keys(&samples);
    assert_eq!(still.len(), 1, "{still:?}");
    assert_eq!((still[0].cut, still[0].layout), (true, FrameLayout::Single));
    assert!((still[0].cx - 0.48).abs() < 1e-5, "{}", still[0].cx);
    // The zone is the group's: the higher eyes, the lower mouth, the height of both.
    let zone = still[0].zone.unwrap();
    assert!((zone.eyes_y - (0.3 + 0.16 * 0.35)).abs() < 1e-5);
    assert!((zone.mouth_y - (0.34 + 0.16 * 0.75)).abs() < 1e-5);
    assert!((zone.height - 0.2).abs() < 1e-5);
    // A pair that walks is followed as one speaker is: the crop ends on its middle.
    let walking = shot(LIVE, |i| pair(0.004 * i as f32));
    let path = build_path(&walking, &[], &clip(1920, 1080));
    assert!(path.keys().len() > 1);
    assert!((path.cx_at(TimeMs::new(9_800)).unwrap() - (0.48 + 0.196)).abs() < 0.04);
    // One of the two missed in a sample or two: still the pair, and the crop does not go to
    // the one that is left.
    let flicker = shot(LIVE, |i| {
        if i == 7 {
            vec![pair(0.0)[0]]
        } else {
            pair(0.0)
        }
    });
    assert_eq!(decided(&flicker), Decision::Group);
    assert_eq!(keys(&flicker).len(), 1);
}

#[test]
fn a_pair_that_fits_in_some_samples_only_shows_the_whole_frame() {
    // Half the shot the two are 12% apart, half of it 30%.
    let samples = shot(LIVE, |i| {
        let apart = if i < 25 { 0.12 } else { 0.30 };
        vec![
            boxed(0.385, 0.3, 0.07, 0.16, 0.9),
            boxed(0.385 + apart, 0.3, 0.07, 0.16, 0.9),
        ]
    });
    assert_eq!(decided(&samples), Decision::Fit);
    // A span right at the line fits; a hair over does not.
    let span = |width: f32| {
        shot(LIVE, move |_| {
            vec![
                boxed(0.3, 0.3, 0.05, 0.12, 0.9),
                boxed(0.3 + width - 0.05, 0.3, 0.05, 0.12, 0.9),
            ]
        })
    };
    assert_eq!(decided(&span(GROUP_FIT * CROP - 0.002)), Decision::Group);
    assert_eq!(decided(&span(GROUP_FIT * CROP + 0.002)), Decision::Fit);
}

#[test]
fn a_face_found_in_60_percent_of_the_samples_is_a_doubt() {
    let samples = shot(LIVE, |i| {
        if i % 5 < 3 {
            vec![face(0.7, 0.9)]
        } else {
            vec![]
        }
    });
    assert_eq!(decided(&samples), Decision::Fit);
    assert_eq!(one_key(&samples).layout, FrameLayout::Fit);
    // In 80% of them it is one speaker's shot.
    let sure = shot(LIVE, |i| {
        if i % 5 < 4 {
            vec![face(0.7, 0.9)]
        } else {
            vec![]
        }
    });
    assert_eq!(decided(&sure), Decision::Single);
}

#[test]
fn a_speaker_half_hidden_in_some_samples_is_still_one_speaker() {
    // A hand or a microphone in front of the face: the detector is not sure of it in three
    // samples of ten, and finds it where the sure face sits.
    let hidden = shot(LIVE, |i| {
        if i % 10 < 7 {
            vec![face(0.7, 0.9)]
        } else {
            vec![face(0.72, 0.4)]
        }
    });
    assert_eq!(decided(&hidden), Decision::Single);
    assert!((keys(&hidden)[0].cx - 0.7).abs() < 1e-5);
    // An unsure find anywhere else is nobody: the doubt stays.
    let elsewhere = shot(LIVE, |i| {
        if i % 10 < 7 {
            vec![face(0.7, 0.9)]
        } else {
            vec![face(0.3, 0.4)]
        }
    });
    assert_eq!(decided(&elsewhere), Decision::Fit);
    // And the sure face must be there most of the time: in half the samples it is a doubt.
    let seldom = shot(LIVE, |i| {
        if i % 2 == 0 {
            vec![face(0.7, 0.9)]
        } else {
            vec![face(0.7, 0.4)]
        }
    });
    assert_eq!(decided(&seldom), Decision::Fit);
}

#[test]
fn a_face_the_detector_is_not_sure_of_is_a_doubt() {
    let samples = shot(LIVE, |_| vec![face(0.7, 0.4)]);
    assert_eq!(decided(&samples), Decision::Fit);
    // Beside a sure face it is not counted: the sure one is followed.
    let beside = shot(LIVE, |_| vec![face(0.7, 0.9), face(0.2, 0.3)]);
    assert_eq!(decided(&beside), Decision::Single);
    assert!((keys(&beside)[0].cx - 0.7).abs() < 1e-5);
}

#[test]
fn the_number_of_faces_changing_inside_a_shot_is_a_doubt() {
    // One face for half the shot, then a second beside it.
    let samples = shot(LIVE, |i| {
        if i < 25 {
            vec![boxed(0.385, 0.3, 0.07, 0.16, 0.9)]
        } else {
            vec![
                boxed(0.385, 0.3, 0.07, 0.16, 0.9),
                boxed(0.505, 0.3, 0.07, 0.16, 0.9),
            ]
        }
    });
    assert_eq!(decided(&samples), Decision::Fit);
}

#[test]
fn a_small_still_face_on_a_screen_is_split_with_its_window() {
    // The head moves a little inside its window, as heads do.
    let samples = shot(SCREEN, |i| vec![windowed(0.004 * (i % 3) as f32)]);
    let Decision::Split { top, bottom, cover } = decided(&samples) else {
        panic!("{:?}", decided(&samples));
    };
    assert_eq!(top, NormRect::FULL);
    // Without cell maps nothing is cut or painted (P288a).
    assert_eq!(cover, None);
    // The median box round the face (0.844 to 0.914 by 0.80 to 0.94), grown 8% of the frame on
    // every side and kept inside it.
    assert!(
        (bottom.x - (0.844 - WINDOW_GROW)).abs() < 1e-5,
        "{bottom:?}"
    );
    assert!((bottom.y - (0.80 - WINDOW_GROW)).abs() < 1e-5);
    assert!((bottom.x + bottom.w - (0.914 + WINDOW_GROW)).abs() < 1e-5);
    assert!((bottom.y + bottom.h - 1.0).abs() < 1e-6);
    assert!(bottom.is_inside());
    let key = one_key(&samples);
    assert_eq!(key.layout, FrameLayout::Split { top, bottom, cover });
    assert_eq!(decided(&samples).kind(), ShotKind::Split);
}

#[test]
fn two_faces_in_one_small_window_on_a_screen_are_split_not_fit() {
    // `hk-JVhiHjqQNwc`: two people share the window, and move in it as living people do.
    let samples = shot(SCREEN, |i| {
        let sway = 0.004 * (i % 3) as f32;
        vec![
            boxed(0.83 + sway, 0.80, 0.045, 0.09, 0.9),
            boxed(0.90 - sway, 0.81, 0.045, 0.09, 0.88),
        ]
    });
    let Decision::Split { bottom, .. } = decided(&samples) else {
        panic!("{:?}", decided(&samples));
    };
    // Both faces are inside the window's rectangle.
    assert!(bottom.x <= 0.83 && bottom.x + bottom.w >= 0.945);
    // The same two faces on a living picture are a pair in a full-frame shot.
    let live = shot(LIVE, |_| {
        vec![
            boxed(0.83, 0.80, 0.045, 0.09, 0.9),
            boxed(0.90, 0.81, 0.045, 0.09, 0.88),
        ]
    });
    assert_eq!(decided(&live), Decision::Group);
}

#[test]
fn a_window_that_moves_or_faces_all_over_a_screen_show_it_whole() {
    // The window is dragged across the screen through the shot.
    let dragged = shot(SCREEN, |i| vec![windowed(-0.012 * i as f32)]);
    assert_eq!(decided(&dragged), Decision::Fit);
    // Faces in the window and, half the time, somewhere else on the screen.
    let elsewhere = shot(SCREEN, |i| {
        if i % 2 == 0 {
            vec![windowed(0.0), boxed(0.2, 0.2, 0.07, 0.14, 0.9)]
        } else {
            vec![windowed(0.0)]
        }
    });
    assert_eq!(decided(&elsewhere), Decision::Fit);
    // A window's face found in too few samples.
    let seldom = shot(SCREEN, |i| {
        if i % 2 == 0 {
            vec![windowed(0.0)]
        } else {
            vec![]
        }
    });
    assert_eq!(decided(&seldom), Decision::Fit);
    // Small faces whose box is too large for a window: people all over a screen.
    let wide = shot(SCREEN, |_| {
        vec![
            boxed(0.1, 0.5, 0.07, 0.14, 0.9),
            boxed(0.1 + WINDOW_MAX, 0.5, 0.07, 0.14, 0.9),
        ]
    });
    assert_eq!(decided(&wide), Decision::Fit);
}

/// Stillness alone does not make a screen (TE-39): a calm speaker, and a
/// speaker on a dark stage, are followed.
#[test]
fn a_person_in_front_of_the_camera_is_followed_however_still_the_picture() {
    // A face higher than a window's, in a picture as still as a screen's.
    let calm = shot(SCREEN, |i| vec![face(0.62 + 0.001 * (i % 4) as f32, 0.9)]);
    assert!(calm[0].faces[0].rect.h > WINDOW_FACE_MAX);
    assert_eq!(decided(&calm), Decision::Single);
    assert!((keys(&calm)[0].cx - 0.62).abs() < 0.01);
    // A small face that walks across a still, plain picture: a stage seen wide (the founder's
    // walking speaker). On a picture full of edges the same walk is a window that moves.
    let walker = |i: u32| vec![boxed(0.3 + 0.006 * i as f32, 0.4, 0.03, 0.07, 0.9)];
    const { assert!(SCREEN_TEXT > STAGE.edges && SCREEN_TEXT < SCREEN.edges) };
    assert_eq!(decided(&shot(STAGE, walker)), Decision::Single);
    assert_eq!(decided(&shot(SCREEN, walker)), Decision::Fit);
    // The speaker at a lectern, never moving, in that wide shot: the stage whole and the speaker
    // enlarged below, as a screen and its window are.
    let lectern = shot(STAGE, |i| {
        vec![boxed(0.5 + 0.002 * (i % 3) as f32, 0.4, 0.03, 0.07, 0.9)]
    });
    assert!(matches!(decided(&lectern), Decision::Split { .. }));
    // The stage with nobody found on it is shown whole; a black frame is no screen.
    assert_eq!(decided(&shot(STAGE, |_| vec![])), Decision::Fit);
    let black = Picture {
        still: 1.0,
        edges: 0.0,
    };
    assert_eq!(decided(&shot(black, |_| vec![])), Decision::Centre);
}

#[test]
fn a_screen_with_no_face_is_shown_whole_and_footage_keeps_the_centre_crop() {
    let screen = shot(SCREEN, |_| vec![]);
    assert_eq!(decided(&screen), Decision::Fit);
    assert_eq!(one_key(&screen).layout, FrameLayout::Fit);
    let footage = shot(FOOTAGE, |_| vec![]);
    assert_eq!(decided(&footage), Decision::Centre);
    assert_eq!(one_key(&footage).layout, FrameLayout::Single);
    assert_eq!(decided(&footage).kind(), ShotKind::Centre);
    // The line between them: both measures must say "screen". A picture full of edges at
    // the stillness of a screen; a plain one only when it is stiller yet, and not blank.
    let at = |still: f32, edges: f32| decided(&shot(Picture { still, edges }, |_| vec![]));
    // With no face at all, a picture full of edges is shown whole from a lower stillness (a
    // chart being drawn); with a face in it, the same picture is a person's shot.
    assert_eq!(at(SCREEN_STILL_EMPTY, SCREEN_TEXT + 0.01), Decision::Fit);
    assert_eq!(
        at(SCREEN_STILL_EMPTY - 0.01, SCREEN_TEXT + 0.01),
        Decision::Centre
    );
    assert_eq!(at(SCREEN_STILL, SCREEN_TEXT), Decision::Centre);
    let drawn = Picture {
        still: SCREEN_STILL_EMPTY + 0.05,
        edges: SCREEN_TEXT + 0.01,
    };
    assert_eq!(
        decided(&shot(drawn, |_| vec![face(0.7, 0.9)])),
        Decision::Single
    );
    assert_eq!(at(SCREEN_STILL_PLAIN, SCREEN_EDGES + 0.01), Decision::Fit);
    assert_eq!(
        at(SCREEN_STILL_PLAIN - 0.01, SCREEN_EDGES + 0.01),
        Decision::Centre
    );
    assert_eq!(at(SCREEN_STILL_PLAIN, SCREEN_EDGES), Decision::Centre);
}

#[test]
fn one_stray_find_in_a_hundred_changes_nothing() {
    let hundred = |picture: Picture, faces: &dyn Fn(u32) -> Vec<FaceBox>| -> Vec<FaceSample> {
        (0..100)
            .map(|i| seen(i * 200, picture, DARK, &faces(i)))
            .collect()
    };
    let stray = |i: u32| {
        if i == 40 {
            vec![face(0.3, 0.8)]
        } else {
            vec![]
        }
    };
    assert_eq!(decided(&hundred(FOOTAGE, &stray)), Decision::Centre);
    assert_eq!(decided(&hundred(SCREEN, &stray)), Decision::Fit);
    // A face somewhere on the screen in two samples of a hundred: still the window.
    let split = hundred(SCREEN, &|i| {
        if i == 40 || i == 70 {
            vec![windowed(0.0), boxed(0.2, 0.2, 0.07, 0.14, 0.9)]
        } else {
            vec![windowed(0.0)]
        }
    });
    assert!(matches!(decided(&split), Decision::Split { .. }));
    // A face in one sample of eight is no stray: a doubt.
    let eighth = shot(FOOTAGE, |i| {
        if i % 8 == 0 {
            vec![face(0.3, 0.8)]
        } else {
            vec![]
        }
    });
    assert_eq!(decided(&eighth), Decision::Fit);
}

/// The founder's S2-A2 (CP 1's pair 3): a face in a photo is not followed.
#[test]
fn a_still_photo_with_a_face_keeps_the_centre_crop() {
    let photo = shot(PHOTO, |_| vec![face(0.7, 0.9)]);
    assert_eq!(decided(&photo), Decision::Centre);
    assert_eq!(one_key(&photo).layout, FrameLayout::Single);
    // A photo of several people, too.
    let group = shot(PHOTO, |_| {
        vec![face(0.2, 0.9), face(0.5, 0.9), face(0.8, 0.9)]
    });
    assert_eq!(decided(&group), Decision::Centre);
    // The same face where the picture lives is a speaker, and is followed.
    let speaker = shot(LIVE, |_| vec![face(0.7, 0.9)]);
    assert_eq!(decided(&speaker), Decision::Single);
    assert!((keys(&speaker)[0].cx - 0.7).abs() < 1e-5);
    // So is a face that moves in a picture that hardly changes: nobody in a photo moves.
    let moving = shot(PHOTO, |i| vec![face(0.6 + 0.002 * i as f32, 0.9)]);
    assert_eq!(decided(&moving), Decision::Single);
    // A still picture with small faces in it cannot be told from a slide or a screenshot that
    // holds a portrait: shown whole, never cropped (no screen may keep the centre crop).
    let slide = shot(PHOTO, |_| vec![boxed(0.7, 0.2, 0.06, 0.12, 0.9)]);
    assert_eq!(decided(&slide), Decision::Fit);
    let poster = shot(PHOTO, |_| {
        vec![
            boxed(0.2, 0.2, 0.06, 0.12, 0.9),
            boxed(0.7, 0.5, 0.06, 0.12, 0.9),
        ]
    });
    assert_eq!(decided(&poster), Decision::Fit);
    // A sample or two that changed (a fade in, the encoder) and it is still a still picture:
    // its face has not moved a hair.
    let mut faded = shot(PHOTO, |_| vec![face(0.7, 0.9)]);
    faded[1].still = 0.5;
    faded[20].still = PHOTO_STILL - 0.05;
    assert_eq!(decided(&faded), Decision::Centre);
    // The calmest listener's face still strays more than a picture's, in a picture as still.
    let listener = shot(PHOTO, |i| vec![face(0.7 + 0.003 * (i % 3) as f32, 0.9)]);
    assert_eq!(decided(&listener), Decision::Single);
    // Two samples cannot say: a face seen twice at one place is a speaker.
    let twice: Vec<FaceSample> = (0..2)
        .map(|i| seen(i * 200, PHOTO, DARK, &[face(0.7, 0.9)]))
        .collect();
    assert_eq!(decided(&twice), Decision::Single);
}

#[test]
fn a_shot_under_the_shortest_layout_takes_its_longer_neighbours() {
    assert_eq!(MIN_LAYOUT_MS, 1_500);
    // 10 s of two people far apart, 1 s of one face on another picture, 10 s of the two again.
    let two = |at: u32| seen(at, LIVE, DARK, &[face(0.25, 0.9), face(0.75, 0.9)]);
    let one = |at: u32| seen(at, LIVE, LIGHT, &[face(0.6, 0.9)]);
    let mut samples: Vec<FaceSample> = (0..50).map(|i| two(i * 200)).collect();
    samples.extend((50..55).map(|i| one(i * 200)));
    samples.extend((55..105).map(|i| two(i * 200)));
    let all = keys(&samples);
    assert_eq!(all.len(), 3, "{all:?}");
    assert!(
        all.iter()
            .all(|key| key.cut && key.layout == FrameLayout::Fit)
    );
    assert_eq!(all[1].at, TimeMs::new(10_000));
    // The same second of one face, 1.6 s long, is its own shot: followed.
    let mut longer: Vec<FaceSample> = (0..50).map(|i| two(i * 200)).collect();
    longer.extend((50..58).map(|i| one(i * 200)));
    longer.extend((58..108).map(|i| two(i * 200)));
    let all = keys(&longer);
    assert_eq!(all[1].layout, FrameLayout::Single);
    assert!((all[1].cx - 0.6).abs() < 1e-5 && all[1].zone.is_some());
    // Between a short Fit shot and a long speaker's, a flash takes the speaker's: followed if it
    // holds a face, the centre crop if it holds none.
    let speaker = |at: u32| seen(at, LIVE, DARK, &[face(0.6, 0.9)]);
    let mut mixed: Vec<FaceSample> = (0..10)
        .map(|i| seen(i * 200, LIVE, LIGHT, &[face(0.25, 0.9), face(0.75, 0.9)]))
        .collect();
    mixed.extend((10..14).map(|i| seen(i * 200, FOOTAGE, DARK, &[])));
    mixed.extend((14..64).map(|i| speaker(i * 200).with_luma(LIGHT)));
    let all = keys(&mixed);
    assert_eq!(all[0].layout, FrameLayout::Fit);
    assert_eq!(
        (all[1].at, all[1].layout, all[1].cx),
        (TimeMs::new(2_000), FrameLayout::Single, 0.5)
    );
    // A clip that is one short shot keeps its own.
    let alone: Vec<FaceSample> = (0..4).map(|i| two(i * 200)).collect();
    assert_eq!(one_key(&alone).layout, FrameLayout::Fit);
}

trait WithLuma {
    fn with_luma(self, luma: [u8; LUMA_BINS]) -> Self;
}

impl WithLuma for FaceSample {
    fn with_luma(mut self, luma: [u8; LUMA_BINS]) -> Self {
        self.luma = luma;
        self
    }
}

#[test]
fn a_portrait_clip_is_never_fit_or_split() {
    let portrait =
        |samples: &[FaceSample]| build_path(samples, &[], &clip(1080, 1920)).keys().to_vec();
    for samples in [
        shot(LIVE, |_| vec![face(0.25, 0.9), face(0.75, 0.9)]),
        shot(SCREEN, |_| vec![windowed(0.0)]),
        shot(SCREEN, |_| vec![]),
        shot(LIVE, |i| {
            if i % 5 < 3 {
                vec![face(0.7, 0.9)]
            } else {
                vec![]
            }
        }),
    ] {
        let keys = portrait(&samples);
        assert!(
            keys.iter().all(|key| key.layout == FrameLayout::Single),
            "{keys:?}"
        );
        assert!(keys.iter().all(|key| key.cx == 0.5));
        // The same shot in a wide clip is shown whole or split.
        assert_ne!(one_key(&samples).layout, FrameLayout::Single);
    }
    let refs = shot(SCREEN, |_| vec![windowed(0.0)]);
    let refs: Vec<&FaceSample> = refs.iter().collect();
    assert_eq!(decide(&refs, 1.0), Decision::Single);
    assert_eq!(decide(&[], CROP), Decision::Centre);
}

#[test]
fn the_same_samples_give_the_same_decision_and_every_layout_is_stored_as_given() {
    let samples = shot(SCREEN, |i| vec![windowed(0.004 * (i % 3) as f32)]);
    assert_eq!(decided(&samples), decided(&samples));
    let path = build_path(&samples, &[], &clip(1920, 1080));
    assert_eq!(path, build_path(&samples, &[], &clip(1920, 1080)));
    // What `build_path` gives is what `from_stored` reads back: a Split's rectangles are valid.
    let again = offcut_types::FramePath::from_stored(path.keys().to_vec());
    assert_eq!(again, path);
    assert!(!path.is_none());
}
