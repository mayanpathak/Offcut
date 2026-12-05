//! V6.5 (v6.5implementation D-637; Prompt 284): the stage of a shot shown
//! whole or split, for sources of 16:9, 4:3, 2:1 and 1:1. Every picture is
//! inside the canvas, none overlaps another or the caption block, the caption
//! block is inside the safe area, and the speaker's window is enlarged at
//! most `MAX_UPSCALE`.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_scene::frame_layout::{
    BAND_MIN_SCALE, FIT_BOTTOM, MAX_UPSCALE, Picture, SPLIT_BOTTOM, STAGE_TOP, Stage, WINDOW_MIN,
    fitted, stage,
};
use offcut_scene::safe_area::{CANVAS_HEIGHT, CANVAS_WIDTH, SAFE_AREA};
use offcut_scene::{CropRect, Rect};
use offcut_types::{ClipInfo, Cover, DurMs, FrameLayout, Hz, NormRect, Orientation, Px, Rotation};

/// A name, the source's display size, and where its whole frame is fitted.
const SHAPES: [(&str, (u32, u32), Rect); 4] = [
    ("16:9", (1920, 1080), rect(0.0, 536.5, 1080.0, 607.5)),
    ("4:3", (1440, 1080), rect(0.0, 334.0, 1080.0, 810.0)),
    ("2:1", (2160, 1080), rect(0.0, 604.0, 1080.0, 540.0)),
    ("1:1", (1080, 1080), rect(93.0, 250.0, 894.0, 894.0)),
];

const fn rect(x: f32, y: f32, w: f32, h: f32) -> Rect {
    Rect { x, y, w, h }
}

fn clip((width, height): (u32, u32)) -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(10_000),
        display_width: Px::new(width),
        display_height: Px::new(height),
        rotation: Rotation::R0,
        orientation: if width > height {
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

fn norm(x: f32, y: f32, w: f32, h: f32) -> NormRect {
    NormRect { x, y, w, h }
}

/// A screen that is the whole frame and a window low on its right.
fn split_layout() -> FrameLayout {
    FrameLayout::Split {
        top: norm(0.0, 0.0, 1.0, 1.0),
        bottom: norm(0.70, 0.60, 0.25, 0.35),
        cover: None,
    }
}

fn close(a: f32, b: f32) -> bool {
    (a - b).abs() < 0.01
}

fn same(a: Rect, b: Rect) -> bool {
    close(a.x, b.x) && close(a.y, b.y) && close(a.w, b.w) && close(a.h, b.h)
}

fn inside(inner: Rect, outer: Rect) -> bool {
    inner.w > 0.0
        && inner.h > 0.0
        && inner.x >= outer.x - 0.01
        && inner.y >= outer.y - 0.01
        && inner.x + inner.w <= outer.x + outer.w + 0.01
        && inner.y + inner.h <= outer.y + outer.h + 0.01
}

fn overlap(a: Rect, b: Rect) -> bool {
    a.x + 0.01 < b.x + b.w
        && b.x + 0.01 < a.x + a.w
        && a.y + 0.01 < b.y + b.h
        && b.y + 0.01 < a.y + a.h
}

const CANVAS: Rect = rect(0.0, 0.0, CANVAS_WIDTH, CANVAS_HEIGHT);

fn in_frame(src: CropRect, (width, height): (u32, u32)) -> bool {
    src.w > 0.0
        && src.h > 0.0
        && src.x >= 0.0
        && src.y >= 0.0
        && src.x + src.w <= width as f32 + 0.01
        && src.y + src.h <= height as f32 + 0.01
}

/// What holds for any stage: D-637's rules, and Prompt 284's.
fn check(name: &str, stage: &Stage, frame: (u32, u32)) {
    for (i, Picture { src, dst }) in stage.pictures.iter().enumerate() {
        assert!(
            inside(*dst, CANVAS),
            "{name}: picture {i} is on the canvas: {dst:?}"
        );
        assert!(
            in_frame(*src, frame),
            "{name}: picture {i} is a part of the frame: {src:?}"
        );
        assert!(
            !overlap(*dst, stage.captions),
            "{name}: picture {i} is clear of the captions"
        );
        // One scale both ways: the picture is not stretched.
        assert!(
            close(dst.w / src.w, dst.h / src.h),
            "{name}: picture {i} keeps its shape"
        );
        for other in stage.pictures.iter().skip(i + 1) {
            assert!(
                !overlap(*dst, other.dst),
                "{name}: no picture overlaps another"
            );
        }
    }
    assert!(
        inside(stage.captions, SAFE_AREA),
        "{name}: the caption block is in the safe area: {:?}",
        stage.captions
    );
    assert!(
        in_frame(stage.fill, frame),
        "{name}: the fill is a part of the frame"
    );
    assert!(
        close(stage.fill.w / stage.fill.h, 9.0 / 16.0),
        "{name}: the fill is 9:16"
    );
    assert!(
        close(stage.fill.x + stage.fill.w / 2.0, frame.0 as f32 / 2.0),
        "{name}: the fill is the frame's centre"
    );
    for band in [stage.hook, stage.events].into_iter().flatten() {
        assert!(
            inside(band, SAFE_AREA),
            "{name}: a text band is in the safe area"
        );
    }
}

#[test]
fn a_whole_frame_rests_above_the_captions_of_the_bottom_placement() {
    for (name, frame, want) in SHAPES {
        let stage = stage(&FrameLayout::Fit, &clip(frame)).unwrap();
        check(name, &stage, frame);
        let [picture] = stage.pictures[..] else {
            panic!("{name}: one picture");
        };
        assert!(same(picture.dst, want), "{name}: {:?}", picture.dst);
        assert_eq!(
            picture.src,
            CropRect {
                x: 0.0,
                y: 0.0,
                w: frame.0 as f32,
                h: frame.1 as f32
            },
            "{name}: the whole frame"
        );
        assert!(close(picture.dst.y + picture.dst.h, FIT_BOTTOM));
        assert!(picture.dst.y >= STAGE_TOP - 0.01);
        // The caption block of the default placement: nothing moves.
        assert!(
            same(stage.captions, rect(60.0, 1_164.0, 900.0, 280.0)),
            "{name}"
        );
        // V6.5.1: the event zone is fitted into the band, not drawn in the screen.
        assert!(!stage.zone_in_screen);
        // The band above the picture, for the hook title and the event zone.
        let above = picture.dst.y - STAGE_TOP;
        if above > 0.01 {
            let band = rect(60.0, STAGE_TOP, 900.0, above);
            assert!(same(stage.hook.unwrap(), band), "{name}");
            assert!(same(stage.events.unwrap(), band), "{name}");
        } else {
            assert_eq!((stage.hook, stage.events), (None, None), "{name}");
        }
    }
}

#[test]
fn a_split_has_the_screen_the_captions_and_the_window_one_under_another() {
    // The caption block's top for each shape: under a screen fitted to the
    // canvas's width, or one made smaller to leave the window its least box.
    let tops = [858.0, 1_060.0, 790.0, 1_061.0];
    for ((name, frame, _), top) in SHAPES.into_iter().zip(tops) {
        let stage = stage(&split_layout(), &clip(frame)).unwrap();
        check(name, &stage, frame);
        let [screen, window] = stage.pictures[..] else {
            panic!("{name}: two pictures");
        };
        assert!(
            same(stage.captions, rect(60.0, top, 900.0, 280.0)),
            "{name}: {:?}",
            stage.captions
        );
        // The screen from the stage's top down to the captions at most.
        assert!(close(screen.dst.y, STAGE_TOP), "{name}");
        assert!(screen.dst.y + screen.dst.h <= top + 0.01, "{name}");
        assert!(
            top - (screen.dst.y + screen.dst.h) < 1.0,
            "{name}: the screen ends at the captions"
        );
        // The window's box: from under the captions to the stage's bottom.
        let room = rect(0.0, top + 280.0, CANVAS_WIDTH, SPLIT_BOTTOM - top - 280.0);
        assert!(
            room.h >= WINDOW_MIN - 0.01,
            "{name}: the window's least box"
        );
        assert!(inside(window.dst, room), "{name}: {:?}", window.dst);
        // P288a: the window drawn whole (never widened past its part of the frame, which took in
        // the screen beside the camera), as large as the box allows, centred in it.
        let src = (0.25 * frame.0 as f32, 0.35 * frame.1 as f32);
        assert!(
            close(window.src.w, src.0) && close(window.src.h, src.1),
            "{name}"
        );
        assert!(
            close(window.dst.w, room.w) || close(window.dst.h, room.h),
            "{name}: the window touches two sides of its box: {:?}",
            window.dst
        );
        assert!(
            close(
                window.dst.x - room.x,
                room.x + room.w - (window.dst.x + window.dst.w)
            ),
            "{name}: centred"
        );
        assert!(window.dst.w / window.src.w <= MAX_UPSCALE + 0.001, "{name}");
        // Round the window the layout named: its centre is the crop's.
        let centre = (
            (0.70 + 0.125) * frame.0 as f32,
            (0.60 + 0.175) * frame.1 as f32,
        );
        assert!(
            window.src.x <= centre.0 && centre.0 <= window.src.x + window.src.w,
            "{name}"
        );
        assert!(
            window.src.y <= centre.1 && centre.1 <= window.src.y + window.src.h,
            "{name}"
        );
        // The hook title takes the caption block; V6.5.1 (D-637 as changed):
        // the event zone's visuals are drawn over the screen, across the safe
        // area.
        assert_eq!(stage.hook, Some(stage.captions), "{name}");
        let rows = rect(60.0, screen.dst.y, 900.0, screen.dst.h);
        assert_eq!(
            (stage.events, stage.zone_in_screen),
            (Some(rows), true),
            "{name}"
        );
    }
}

#[test]
fn the_sixteen_by_nine_split_is_the_plans() {
    let stage = stage(&split_layout(), &clip((1920, 1080))).unwrap();
    let [screen, window] = stage.pictures[..] else {
        panic!("two pictures");
    };
    // D-637: the screen at y 250 to 858, the captions 858 to 1,138, the
    // window 1,138 to 1,746.
    assert!(
        same(screen.dst, rect(0.0, 250.0, 1080.0, 607.5)),
        "{:?}",
        screen.dst
    );
    assert!(same(stage.captions, rect(60.0, 858.0, 900.0, 280.0)));
    // P288a: the window (480 x 378 at 1,344, 648) drawn whole, 608 high, centred across the box:
    // nothing of the screen beside it is taken in.
    let w = 480.0 * 608.0 / 378.0;
    assert!(
        same(window.dst, rect((1080.0 - w) / 2.0, 1_138.0, w, 608.0)),
        "{:?}",
        window.dst
    );
    assert!(same(
        Rect {
            x: window.src.x,
            y: window.src.y,
            w: window.src.w,
            h: window.src.h
        },
        rect(1_344.0, 648.0, 480.0, 378.0)
    ));
}

#[test]
fn a_small_window_is_enlarged_four_times_at_most_and_centred_in_its_box() {
    for (name, frame, _) in SHAPES {
        let layout = FrameLayout::Split {
            top: norm(0.0, 0.0, 1.0, 1.0),
            bottom: norm(0.45, 0.45, 0.05, 0.08),
            cover: None,
        };
        let stage = stage(&layout, &clip(frame)).unwrap();
        check(name, &stage, frame);
        let [_, window] = stage.pictures[..] else {
            panic!("{name}: two pictures");
        };
        assert!(
            close(window.dst.w / window.src.w, MAX_UPSCALE),
            "{name}: at 4 times"
        );
        assert!(close(window.dst.h / window.src.h, MAX_UPSCALE), "{name}");
        let top = stage.captions.y + stage.captions.h;
        let room = rect(0.0, top, CANVAS_WIDTH, SPLIT_BOTTOM - top);
        assert!(inside(window.dst, room), "{name}");
        assert!(
            window.dst.w < room.w && window.dst.h < room.h,
            "{name}: smaller than its box"
        );
        assert!(
            close(window.dst.x + window.dst.w / 2.0, room.x + room.w / 2.0)
                && close(window.dst.y + window.dst.h / 2.0, room.y + room.h / 2.0),
            "{name}: centred"
        );
    }
}

#[test]
fn a_window_at_the_frames_edge_and_a_screen_that_is_a_part_stay_inside_the_frame() {
    for (name, frame, _) in SHAPES {
        for bottom in [
            norm(0.0, 0.0, 0.2, 0.3),
            norm(0.8, 0.7, 0.2, 0.3),
            norm(0.0, 0.0, 1.0, 1.0),
            norm(0.4, 0.0, 0.1, 1.0),
        ] {
            let layout = FrameLayout::Split {
                top: norm(0.0, 0.0, 0.75, 1.0),
                bottom,
                cover: None,
            };
            let stage = stage(&layout, &clip(frame)).unwrap();
            check(name, &stage, frame);
            let screen = stage.pictures[0];
            assert!(
                close(screen.src.w, 0.75 * frame.0 as f32),
                "{name}: the screen's part"
            );
        }
    }
}

#[test]
fn a_single_shot_a_frame_with_no_sides_to_lose_and_an_empty_part_have_no_stage() {
    let wide = clip((1920, 1080));
    assert_eq!(stage(&FrameLayout::Single, &wide), None);
    // Not wider than 9:16: never Fit or Split (D-636).
    for frame in [(1080, 1920), (720, 1280), (1080, 2400)] {
        assert_eq!(stage(&FrameLayout::Fit, &clip(frame)), None);
        assert_eq!(stage(&split_layout(), &clip(frame)), None);
    }
    for (top, bottom) in [
        (norm(0.0, 0.0, 0.0, 1.0), norm(0.7, 0.6, 0.25, 0.35)),
        (norm(0.0, 0.0, 1.0, 1.0), norm(0.7, 0.6, 0.25, 0.0)),
        (norm(1.0, 0.0, 0.5, 1.0), norm(0.7, 0.6, 0.25, 0.35)),
    ] {
        assert_eq!(
            stage(
                &FrameLayout::Split {
                    top,
                    bottom,
                    cover: None
                },
                &wide
            ),
            None
        );
    }
}

#[test]
fn a_text_is_fitted_into_a_band_whole_or_smaller_or_keeps_its_place() {
    let content = rect(60.0, 804.0, 900.0, 320.0);
    // A band with room: as it is, centred.
    let (k, dx, dy) = fitted(content, rect(60.0, 250.0, 900.0, 400.0)).unwrap();
    assert_eq!(k, 1.0);
    assert!(close(dx, 0.0) && close(content.y + dy, 250.0 + 40.0));
    // The 16:9 Fit band, 286.5 high: smaller, centred across, filling its height.
    let band = rect(60.0, 250.0, 900.0, 286.5);
    let (k, dx, dy) = fitted(content, band).unwrap();
    assert!(close(k, 286.5 / 320.0));
    assert!(close(content.y * k + dy, 250.0));
    assert!(close(content.x * k + dx + content.w * k / 2.0, 510.0));
    // Under `BAND_MIN_SCALE`: it keeps its place.
    let least = 320.0 * BAND_MIN_SCALE;
    assert!(fitted(content, rect(60.0, 250.0, 900.0, least + 0.5)).is_some());
    assert_eq!(fitted(content, rect(60.0, 250.0, 900.0, least - 0.5)), None);
    assert_eq!(fitted(rect(0.0, 0.0, 0.0, 10.0), band), None);
}

fn split_with_cover(top: NormRect, cover: NormRect) -> Stage {
    let layout = FrameLayout::Split {
        top,
        bottom: norm(0.70, 0.60, 0.25, 0.35),
        cover: Some(Cover {
            rect: cover,
            rgb: [14, 18, 32],
        }),
    };
    stage(&layout, &clip((1920, 1080))).unwrap()
}

#[test]
fn a_cover_paints_the_windows_place_in_the_screen_and_nothing_else() {
    // P288a: the window's place (with its margin) painted the colour round it, where the screen
    // is drawn: the 1,920 x 1,080 screen is drawn at 0.5625 from y 250.
    let whole = split_with_cover(norm(0.0, 0.0, 1.0, 1.0), norm(0.70, 0.60, 0.30, 0.40));
    let painted = whole.cover.expect("a cover");
    assert!(
        same(painted.dst, rect(756.0, 250.0 + 364.5, 324.0, 243.0)),
        "{:?}",
        painted.dst
    );
    let c = painted.color;
    assert_eq!((c.r, c.g, c.b, c.a), (14, 18, 32, 255));
    // A cover outside the screen's part is not drawn; one across its edge is cut to it.
    let left = norm(0.0, 0.0, 0.5, 1.0);
    assert_eq!(split_with_cover(left, norm(0.6, 0.0, 0.2, 0.2)).cover, None);
    let across = split_with_cover(left, norm(0.4, 0.0, 0.2, 0.2));
    let (painted, screen) = (across.cover.unwrap().dst, across.pictures[0].dst);
    assert!(
        close(painted.x + painted.w, screen.x + screen.w),
        "{painted:?} {screen:?}"
    );
    assert!(close(painted.w, screen.w * 0.2), "{painted:?}");
    // Without a cover, nothing is painted.
    assert_eq!(
        stage(&split_layout(), &clip((1920, 1080))).unwrap().cover,
        None
    );
}
