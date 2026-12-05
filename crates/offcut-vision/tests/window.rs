//! (P288a) A Split's screen without its speaker's window: the founder's
//! rule at CP 2 ("cut the side that holds less content ... if both choices
//! would cut real content ... fill the window's spot with the slide's own
//! background colour"), on cell maps made to measure.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{
    CELL_COLS, CELL_MAP_BYTES, CELL_ROWS, ClipInfo, Cover, DurMs, FaceBox, FaceSample, FrameLayout,
    Hz, LUMA_BINS, NormRect, Orientation, Px, Rotation, TimeMs,
};
use offcut_vision::{
    CAMERA_FILL, CAMERA_SHARE, CellMap, Decision, INK_TEXT, MAPS_MIN, MOVED_MIN, WINDOW_GROW,
    build_path, build_path_with, without_window,
};

const CELLS: usize = CELL_COLS * CELL_ROWS;
const BG: [u8; 3] = [14, 18, 32];

/// Columns `c0..c1`, rows `r0..r1`.
#[derive(Clone, Copy)]
struct Block(usize, usize, usize, usize);

impl Block {
    fn holds(&self, c: usize, r: usize) -> bool {
        (self.0..self.1).contains(&c) && (self.2..self.3).contains(&r)
    }
}

/// One sample's map: the camera's cells change (but in the first sample)
/// and are full of edges; text cells are full of edges and light; the rest
/// is the plain background.
fn map(camera: Block, text: &[Block], first: bool) -> Vec<u8> {
    let mut out = vec![0_u8; CELL_MAP_BYTES];
    for r in 0..CELL_ROWS {
        for c in 0..CELL_COLS {
            let cell = r * CELL_COLS + c;
            let (ink, moved, rgb) = if camera.holds(c, r) {
                (60, if first { 0 } else { 200 }, [190, 90, 80])
            } else if text.iter().any(|t| t.holds(c, r)) {
                (120, 0, [210, 210, 220])
            } else {
                (0, 0, BG)
            };
            out[cell] = ink;
            out[CELLS + cell] = moved;
            out[2 * CELLS + 3 * cell..2 * CELLS + 3 * cell + 3].copy_from_slice(&rgb);
        }
    }
    out
}

fn maps(n: usize, camera: Block, text: impl Fn(usize) -> Vec<Block>) -> Vec<Vec<u8>> {
    (0..n).map(|i| map(camera, &text(i), i == 0)).collect()
}

fn read(maps: &[Vec<u8>]) -> Vec<CellMap<'_>> {
    maps.iter().map(|m| CellMap::of(m).unwrap()).collect()
}

fn rect(x: f32, y: f32, w: f32, h: f32) -> NormRect {
    NormRect { x, y, w, h }
}

/// A Split as `decide` gives it: the whole screen, and the face's box grown.
fn split(face: NormRect) -> Decision {
    Decision::Split {
        top: NormRect::FULL,
        bottom: rect(
            face.x - WINDOW_GROW,
            face.y - WINDOW_GROW,
            face.w + 2.0 * WINDOW_GROW,
            face.h + 2.0 * WINDOW_GROW,
        ),
        cover: None,
    }
}

fn close(a: f32, b: f32) -> bool {
    (a - b).abs() < 1e-5
}

/// A camera window on the left, text only to its right (`hk-0v1`'s kind).
const LEFT_WINDOW: Block = Block(1, 10, 4, 14);
const LEFT_FACE: NormRect = NormRect {
    x: 0.12,
    y: 0.30,
    w: 0.10,
    h: 0.20,
};

#[test]
fn a_window_beside_empty_margin_is_cut_away_and_the_screen_keeps_the_rest() {
    let m = maps(20, LEFT_WINDOW, |_| vec![Block(12, 28, 2, 15)]);
    let Decision::Split { top, bottom, cover } = without_window(split(LEFT_FACE), &read(&m)) else {
        panic!("not a split");
    };
    assert_eq!(cover, None);
    // Kept: right of the window and one cell of margin (columns 11 on), the whole height.
    assert!(close(top.x, 11.0 / 32.0), "{top:?}");
    assert!(close(top.x + top.w, 1.0) && close(top.y, 0.0) && close(top.h, 1.0));
    // The speaker's picture stays inside the camera's window, half a cell in from its border,
    // and holds the face.
    assert!(
        bottom.x >= 1.0 / 32.0 && bottom.x + bottom.w <= 10.0 / 32.0,
        "{bottom:?}"
    );
    assert!(bottom.y >= 4.0 / 18.0 && bottom.y + bottom.h <= 14.0 / 18.0);
    assert!(bottom.x <= LEFT_FACE.x && bottom.x + bottom.w >= LEFT_FACE.x + LEFT_FACE.w);
    assert!(bottom.y <= LEFT_FACE.y && bottom.y + bottom.h >= LEFT_FACE.y + LEFT_FACE.h);
}

#[test]
fn a_window_with_text_on_every_side_is_painted_the_colour_round_it() {
    // A window low on the right; text above it, beside it and along the bottom.
    let camera = Block(25, 32, 13, 18);
    let text = vec![
        Block(0, 32, 0, 2),
        Block(26, 32, 5, 12),
        Block(0, 20, 14, 18),
    ];
    let m = maps(20, camera, |_| text.clone());
    let face = rect(0.83, 0.78, 0.08, 0.14);
    let Decision::Split { top, cover, .. } = without_window(split(face), &read(&m)) else {
        panic!("not a split");
    };
    assert_eq!(top, NormRect::FULL);
    let Cover { rect: painted, rgb } = cover.expect("a cover");
    assert_eq!(rgb, BG);
    // The window and one cell round it: columns 24 on, rows 12 on.
    assert!(
        close(painted.x, 24.0 / 32.0) && close(painted.y, 12.0 / 18.0),
        "{painted:?}"
    );
    assert!(close(painted.x + painted.w, 1.0) && close(painted.y + painted.h, 1.0));
}

#[test]
fn text_that_comes_late_in_the_shot_still_counts() {
    // A line along the bottom, shown only in the last fifth of the shot: cutting to the right of
    // the window would lose it, so the window is painted instead.
    let line = Block(0, 32, 16, 18);
    let m = maps(20, LEFT_WINDOW, |i| {
        let mut t = vec![Block(12, 28, 2, 15)];
        if i >= 16 {
            t.push(line);
        }
        t
    });
    let Decision::Split { top, cover, .. } = without_window(split(LEFT_FACE), &read(&m)) else {
        panic!("not a split");
    };
    assert_eq!(top, NormRect::FULL);
    assert!(cover.is_some());
}

#[test]
fn a_page_number_or_a_logo_does_not_stop_a_cut() {
    let logo = Block(0, 2, 16, 17);
    let m = maps(20, LEFT_WINDOW, |_| vec![Block(12, 28, 2, 15), logo]);
    let Decision::Split { top, cover, .. } = without_window(split(LEFT_FACE), &read(&m)) else {
        panic!("not a split");
    };
    assert_eq!(cover, None);
    assert!(close(top.x, 11.0 / 32.0), "{top:?}");
}

#[test]
fn a_picture_that_moves_everywhere_is_a_cameras_and_is_shown_whole() {
    // Every cell changes: no screen holds still round this face. F-5: the whole frame.
    let m = maps(20, Block(0, 32, 0, 18), |_| Vec::new());
    assert_eq!(without_window(split(LEFT_FACE), &read(&m)), Decision::Fit);
}

#[test]
fn a_face_over_cells_that_never_change_is_no_window_and_is_shown_whole() {
    // A photo on a slide, a still or slow film frame: no camera's window holds it. F-5: the whole
    // frame.
    let still = maps(20, LEFT_WINDOW, |_| vec![Block(12, 28, 2, 15)])
        .into_iter()
        .map(|mut m| {
            m[CELLS..2 * CELLS].fill(0);
            m
        })
        .collect::<Vec<_>>();
    assert_eq!(
        without_window(split(LEFT_FACE), &read(&still)),
        Decision::Fit
    );
}

#[test]
fn too_few_maps_or_none_leave_the_split_as_it_was() {
    let m = maps(MAPS_MIN - 1, LEFT_WINDOW, |_| Vec::new());
    assert_eq!(
        without_window(split(LEFT_FACE), &read(&m)),
        split(LEFT_FACE)
    );
    assert_eq!(without_window(split(LEFT_FACE), &[]), split(LEFT_FACE));
    // Other layouts are never touched.
    let m = maps(20, LEFT_WINDOW, |_| Vec::new());
    assert_eq!(without_window(Decision::Fit, &read(&m)), Decision::Fit);
    // A map of another length is none.
    assert!(CellMap::of(&[0_u8; 10]).is_none());
}

#[test]
fn the_rules_thresholds_are_what_the_entry_says() {
    assert_eq!((MOVED_MIN, INK_TEXT, MAPS_MIN), (20, 15, 3));
    assert!(close(CAMERA_SHARE, 0.6) && close(CAMERA_FILL, 0.7));
}

/// A person in a still film shot: a head over a body with one arm out, on a
/// background that never changes (`tar-CPD`'s first short at CP 2): the
/// block fills 58 of its box's 108 cells.
fn person(c: usize, r: usize) -> bool {
    Block(14, 16, 3, 5).holds(c, r)
        || Block(12, 18, 5, 12).holds(c, r)
        || Block(18, 24, 6, 8).holds(c, r)
}

/// Maps where the cells `inside` change in the samples `when` picks.
fn changing(inside: impl Fn(usize, usize) -> bool, when: impl Fn(usize) -> bool) -> Vec<Vec<u8>> {
    (0..20)
        .map(|i| {
            let mut m = map(Block(0, 0, 0, 0), &[Block(0, 32, 0, 2)], true);
            for r in 0..CELL_ROWS {
                for c in 0..CELL_COLS {
                    if inside(c, r) {
                        let cell = r * CELL_COLS + c;
                        m[cell] = 60;
                        m[CELLS + cell] = if i > 0 && when(i) { 200 } else { 0 };
                    }
                }
            }
            m
        })
        .collect()
}

#[test]
fn a_person_moving_in_a_still_film_shot_is_no_window_and_is_shown_whole() {
    let face = rect(0.44, 0.17, 0.06, 0.15);
    // Changes in every sample, but person-shaped: the block fills well under 0.7 of its box.
    let m = changing(person, |_| true);
    assert_eq!(without_window(split(face), &read(&m)), Decision::Fit);
    // A rectangle that changes only a third of the time: a gesture, not a camera's noise.
    let m = changing(|c, r| Block(10, 19, 3, 12).holds(c, r), |i| i % 3 == 0);
    assert_eq!(without_window(split(face), &read(&m)), Decision::Fit);
    // The head holds still and the body under it moves: nothing under the face is live.
    let m = changing(|c, r| Block(12, 18, 9, 14).holds(c, r), |_| true);
    assert_eq!(without_window(split(face), &read(&m)), Decision::Fit);
    // The same rectangle changing all through is a camera's window, and is cut away.
    let m = changing(|c, r| Block(10, 19, 3, 12).holds(c, r), |_| true);
    assert!(matches!(
        without_window(split(face), &read(&m)),
        Decision::Split { .. }
    ));
}

fn clip() -> ClipInfo {
    ClipInfo {
        duration: DurMs::new(60_000),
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

/// A screen recording's shot: 10 s read five times a second, the face in a
/// window low on the right.
fn screen_shot() -> Vec<FaceSample> {
    let mut luma = [0_u8; LUMA_BINS];
    luma[1] = 255;
    (0..50)
        .map(|i| FaceSample {
            at: TimeMs::new(i * 200),
            faces: vec![FaceBox {
                rect: rect(0.84 + 0.004 * (i % 3) as f32, 0.80, 0.07, 0.14),
                eyes_y: 0.85,
                mouth_y: 0.9,
                score: 0.9,
            }],
            luma,
            still: 0.97,
            edges: 0.12,
        })
        .collect()
}

#[test]
fn the_path_of_a_screen_recording_cuts_its_screen_with_the_maps_and_not_without() {
    let samples = screen_shot();
    let camera = Block(25, 32, 13, 18);
    let flat: Vec<u8> = maps(samples.len(), camera, |_| vec![Block(2, 20, 2, 10)]).concat();
    let with = build_path_with(&samples, &flat, &[], &clip());
    let FrameLayout::Split { top, cover, .. } = with.keys()[0].layout else {
        panic!("{:?}", with.keys());
    };
    // Left of the window and its margin (column 24), the whole height: it loses no text and keeps
    // more than the part above the window would.
    assert_eq!(cover, None);
    assert!(
        close(top.x, 0.0) && close(top.w, 24.0 / 32.0) && close(top.h, 1.0),
        "{top:?}"
    );
    // Maps of the wrong length are none: the path is the one without maps.
    let short = build_path_with(&samples, &flat[..flat.len() - 1], &[], &clip());
    assert_eq!(short.keys(), build_path(&samples, &[], &clip()).keys());
    let FrameLayout::Split { top, .. } = short.keys()[0].layout else {
        panic!("{:?}", short.keys());
    };
    assert_eq!(top, NormRect::FULL);
}
