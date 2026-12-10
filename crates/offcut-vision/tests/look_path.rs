//! V6.6b (QT2) `build_path_look`: a clip has one speaker's window. Each
//! fault read on `hk-QcuoOgv2LI0`'s shorts, made to measure: the speaker
//! shown twice in a part read at too few points, the corner crop of a part
//! whose screen scrolls, the cover and the speaker's picture jumping at a
//! join; and what must not change: a clip without a window, and a camera's
//! part beside the screen's.
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use offcut_types::{
    CELL_COLS, CELL_MAP_BYTES, CELL_ROWS, ClipInfo, Cover, DurMs, FaceBox, FaceSample, FrameKey,
    FrameLayout, Hz, LUMA_BINS, NormRect, Orientation, Px, Rotation, TimeMs,
};
use offcut_vision::{MAPS_MIN, WINDOW_SAME, build_path_look, build_path_with};

const CELLS: usize = CELL_COLS * CELL_ROWS;
const BG: [u8; 3] = [14, 18, 32];
const PAPER: [u8; 3] = [236, 232, 220];

/// Columns `c0..c1`, rows `r0..r1`.
#[derive(Clone, Copy)]
struct Block(usize, usize, usize, usize);

impl Block {
    fn holds(&self, c: usize, r: usize) -> bool {
        (self.0..self.1).contains(&c) && (self.2..self.3).contains(&r)
    }
}

/// The speaker's window low on the right, and text on every side of it:
/// the base paints a cover (`tests/window.rs`).
const CAMERA: Block = Block(25, 32, 13, 18);
const TEXT: [Block; 3] = [
    Block(0, 32, 0, 2),
    Block(26, 32, 5, 12),
    Block(0, 20, 14, 18),
];

/// One sample's map (`tests/window.rs`): the camera's cells change (but in
/// the first sample) and are full of edges; text cells are full of edges
/// and light; the rest is `bg`.
fn map(camera: Block, bg: [u8; 3], first: bool) -> Vec<u8> {
    let mut out = vec![0_u8; CELL_MAP_BYTES];
    for r in 0..CELL_ROWS {
        for c in 0..CELL_COLS {
            let cell = r * CELL_COLS + c;
            let (ink, moved, rgb) = if camera.holds(c, r) {
                (60, if first { 0 } else { 200 }, [190, 90, 80])
            } else if TEXT.iter().any(|t| t.holds(c, r)) {
                (120, 0, [210, 210, 220])
            } else {
                (0, 0, bg)
            };
            out[cell] = ink;
            out[CELLS + cell] = moved;
            out[2 * CELLS + 3 * cell..2 * CELLS + 3 * cell + 3].copy_from_slice(&rgb);
        }
    }
    out
}

fn rect(x: f32, y: f32, w: f32, h: f32) -> NormRect {
    NormRect { x, y, w, h }
}

fn sample(at: u32, face: Option<NormRect>, still: f32) -> FaceSample {
    let mut luma = [0_u8; LUMA_BINS];
    luma[1] = 255;
    FaceSample {
        at: TimeMs::new(at),
        faces: face
            .map(|rect| FaceBox {
                rect,
                eyes_y: rect.y + 0.35 * rect.h,
                mouth_y: rect.y + 0.75 * rect.h,
                score: 0.9,
            })
            .into_iter()
            .collect(),
        luma,
        still,
        edges: 0.12,
    }
}

/// The speaker's face in the window, a hair to the side every third sample.
fn in_window(i: u32) -> NormRect {
    rect(0.84 + 0.004 * (i % 3) as f32, 0.80, 0.07, 0.14)
}

/// A part of a clip: its samples and their maps.
#[derive(Default)]
struct Part {
    samples: Vec<FaceSample>,
    maps: Vec<u8>,
}

impl Part {
    fn then(mut self, other: Part) -> Part {
        self.samples.extend(other.samples);
        self.maps.extend(other.maps);
        self
    }
}

/// A screen with the speaker's window, held still: `n` samples every
/// `step` ms from `from`, the window `camera` on a page of `bg`.
fn screen(from: u32, n: u32, step: u32, camera: Block, bg: [u8; 3]) -> Part {
    Part {
        samples: (0..n)
            .map(|i| sample(from + i * step, Some(in_window(i)), 0.97))
            .collect(),
        maps: (0..n).flat_map(|i| map(camera, bg, i == 0)).collect(),
    }
}

/// The same screen while it scrolls: under `SCREEN_STILL`, so no "screen"
/// to `decide`.
fn scrolling(from: u32, n: u32) -> Part {
    Part {
        samples: (0..n)
            .map(|i| sample(from + i * 200, Some(in_window(i)), 0.5))
            .collect(),
        maps: (0..n).flat_map(|i| map(CAMERA, BG, i == 0)).collect(),
    }
}

/// A camera's shot: one large face near the middle, the picture moving.
fn camera(from: u32, n: u32) -> Part {
    Part {
        samples: (0..n)
            .map(|i| {
                let face = rect(0.40 + 0.002 * (i % 4) as f32, 0.22, 0.20, 0.36);
                sample(from + i * 200, Some(face), 0.4)
            })
            .collect(),
        maps: (0..n)
            .flat_map(|i| map(Block(0, 32, 0, 18), BG, i == 0))
            .collect(),
    }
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

fn joins(at: &[u32]) -> Vec<TimeMs> {
    at.iter().copied().map(TimeMs::new).collect()
}

fn both(part: &Part, at: &[u32]) -> (Vec<FrameKey>, Vec<FrameKey>) {
    let base = build_path_with(&part.samples, &part.maps, &joins(at), &clip());
    let look = build_path_look(&part.samples, &part.maps, &joins(at), &clip());
    (base.keys().to_vec(), look.keys().to_vec())
}

/// The keys from `from` up to `until`.
fn between(keys: &[FrameKey], from: u32, until: u32) -> Vec<FrameKey> {
    keys.iter()
        .copied()
        .filter(|key| (from..until).contains(&key.at.get()))
        .collect()
}

fn split_of(key: &FrameKey) -> (NormRect, NormRect, Option<Cover>) {
    let FrameLayout::Split { top, bottom, cover } = key.layout else {
        panic!("not a split: {key:?}");
    };
    (top, bottom, cover)
}

/// The first part of every case: 10 s of the screen read five times a
/// second, which the base frames as a Split with a cover of `BG`.
fn read_well() -> Part {
    screen(0, 50, 200, CAMERA, BG)
}

#[test]
fn a_clip_without_a_window_keeps_the_bases_path() {
    // A camera's clip.
    let (base, look) = both(&camera(0, 60), &[]);
    assert!(!base.is_empty());
    assert_eq!(look, base);
    // A screen recording in one shot: its own Split is the clip's window.
    let (base, look) = both(&read_well(), &[]);
    assert!(split_of(&base[0]).2.is_some(), "{base:?}");
    assert_eq!(look, base);
    // A screen recording no part of which was read at `MAPS_MIN` points: no window is known.
    let thin = screen(0, 2, 2_500, CAMERA, BG).then(screen(10_000, 2, 2_500, CAMERA, BG));
    let (base, look) = both(&thin, &[10_000]);
    assert_eq!(split_of(&base[0]), split_of(&base[1]));
    assert_eq!(split_of(&base[0]).2, None);
    assert_eq!(look, base);
    // No samples, and a clip with no size.
    assert!(build_path_look(&[], &[], &[], &clip()).keys().is_empty());
    assert_eq!(MAPS_MIN, 3);
}

#[test]
fn a_part_read_at_too_few_points_does_not_show_the_speaker_twice() {
    // The second part: 3 s, read twice. The base leaves the window in its screen.
    let clip = read_well().then(screen(10_500, 2, 2_500, CAMERA, BG));
    let (base, look) = both(&clip, &[10_000]);
    let first = split_of(&base[0]);
    assert!(first.2.is_some(), "{base:?}");
    let second = split_of(&base[1]);
    assert_eq!((second.0, second.2), (NormRect::FULL, None), "{base:?}");
    // Under the look it is framed as the first: the same screen, picture and cover.
    assert_eq!(look.len(), 2);
    assert_eq!(look[0], base[0]);
    assert_eq!(look[1].at, TimeMs::new(10_000));
    assert!(look[1].cut);
    assert_eq!(split_of(&look[1]), first);
}

#[test]
fn a_part_whose_screen_scrolls_is_not_a_crop_of_the_corner() {
    let clip = read_well().then(scrolling(10_000, 20));
    let (base, look) = both(&clip, &[10_000]);
    // The base follows the small face: a Single, its crop at the frame's right edge.
    let followed = between(&base, 10_000, u32::MAX);
    assert!(!followed.is_empty());
    assert!(
        followed
            .iter()
            .all(|key| key.layout == FrameLayout::Single && key.cx > 0.7),
        "{followed:?}"
    );
    // Under the look: one key, the clip's Split.
    let framed = between(&look, 10_000, u32::MAX);
    assert_eq!(framed.len(), 1, "{framed:?}");
    assert_eq!(split_of(&framed[0]), split_of(&base[0]));
    assert_eq!(between(&look, 0, 10_000), between(&base, 0, 10_000));
}

#[test]
fn the_cover_and_the_speakers_picture_hold_their_place_at_a_join() {
    // The second part finds its window a cell in, on a page of another colour.
    let other = Block(26, 32, 14, 18);
    let clip = read_well().then(screen(10_000, 20, 200, other, PAPER));
    let (base, look) = both(&clip, &[10_000]);
    let (first, second) = (split_of(&base[0]), split_of(&base[1]));
    let (cover_1, cover_2) = (first.2.unwrap(), second.2.unwrap());
    assert_ne!(cover_1.rect, cover_2.rect);
    assert_eq!((cover_1.rgb, cover_2.rgb), (BG, PAPER));
    // Under the look both parts have the first's (50 maps to 20), each its own page's colour.
    let (a, b) = (split_of(&look[0]), split_of(&look[1]));
    assert_eq!(a, first);
    assert_eq!((b.0, b.1), (first.0, first.1));
    assert_eq!(
        b.2,
        Some(Cover {
            rect: cover_1.rect,
            rgb: PAPER
        })
    );
}

#[test]
fn a_part_nothing_was_read_in_goes_with_the_parts_beside_it() {
    // 10 to 13 s: no sample. The base has nothing to frame it by: the centre crop.
    let clip = read_well().then(screen(13_000, 30, 200, CAMERA, BG));
    let (base, look) = both(&clip, &[10_000, 13_000]);
    let gap = between(&base, 10_000, 13_000);
    assert_eq!(gap.len(), 1);
    assert_eq!(gap[0].layout, FrameLayout::Single);
    let framed = between(&look, 10_000, 13_000);
    assert_eq!(framed.len(), 1);
    assert_eq!(split_of(&framed[0]), split_of(&base[0]));
    // Beside a camera's part it is not the window's: the base's key stays.
    let clip = read_well().then(camera(13_000, 30));
    let (base, look) = both(&clip, &[10_000, 13_000]);
    assert_eq!(
        between(&look, 10_000, 13_000),
        between(&base, 10_000, 13_000)
    );
}

#[test]
fn a_cameras_part_beside_the_screen_keeps_its_own_framing() {
    let clip = read_well().then(camera(10_000, 40));
    let (base, look) = both(&clip, &[10_000]);
    assert!(
        between(&base, 10_000, u32::MAX)
            .iter()
            .all(|key| key.layout == FrameLayout::Single)
    );
    assert_eq!(look, base);
}

#[test]
fn a_window_of_another_size_or_place_is_another_layout() {
    // The speaker's window on the left in the second part: its own Split stays.
    let left = Block(1, 8, 13, 18);
    let moved = Part {
        samples: (0..20)
            .map(|i| {
                sample(
                    10_000 + i * 200,
                    Some(rect(0.09 + 0.004 * (i % 3) as f32, 0.80, 0.07, 0.14)),
                    0.97,
                )
            })
            .collect(),
        maps: (0..20).flat_map(|i| map(left, BG, i == 0)).collect(),
    };
    let (base, look) = both(&read_well().then(moved), &[10_000]);
    assert!(matches!(base[1].layout, FrameLayout::Split { .. }));
    assert_eq!(look, base);
    assert_eq!(WINDOW_SAME, 2.0);
}

#[test]
fn a_shot_too_short_for_its_own_layout_goes_with_its_longer_neighbour() {
    // 1 s of the scrolling screen between two read parts: under `MIN_LAYOUT_MS` (1,500 ms).
    let clip = read_well()
        .then(scrolling(10_000, 5))
        .then(screen(11_000, 30, 200, CAMERA, BG));
    let (base, look) = both(&clip, &[10_000, 11_000]);
    let short = between(&look, 10_000, 11_000);
    assert_eq!(short.len(), 1);
    assert_eq!(split_of(&short[0]), split_of(&base[0]));
}
