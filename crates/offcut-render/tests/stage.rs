//! V6.5 (v6.5implementation D-637; Prompt 284): the frames `offcut-scene`
//! makes for a shot shown whole (Fit) or split, drawn on a software adapter
//! from a 16:9 and a 2:1 source: the blurred fill, the picture or the two
//! pictures where the stage has them, each showing its own part of the
//! source, and the texts in the free bands. Four goldens: `stage_fit_16x9`,
//! `stage_split_16x9`, `stage_fit_2x1`, `stage_split_2x1`.
//! `OFFCUT_GOLDEN_UPDATE=1` writes a golden that does not exist yet.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/scenes.rs"]
mod scenes;
#[path = "common/ssim.rs"]
mod ssim;

use std::collections::BTreeMap;
use std::fs::File;
use std::future::Future;
use std::io::BufWriter;
use std::path::PathBuf;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use offcut_render::check::{CANVAS, pattern};
use offcut_render::scene::{
    CropRect, DisplayList, DrawCmd, FontSet, ImageSet, Rect, SceneInput, Theme, build_scene_framed,
};
use offcut_render::{DrawPath, Renderer, RgbaImage, path_of};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, FrameKey, FrameLayout, FramePath, Hz, NormRect,
    Orientation, OutMs, ProfileKind, Px, Rotation, StyleId, TimeMap, TimeMs,
};

use inputs::{INPUTS, case};

/// As `golden_frames.rs`: the least similarity a frame may have to its golden.
const GOLDEN_SSIM_MIN: f64 = 0.98;
const WIDTH: u32 = CANVAS.0;
const HEIGHT: u32 = CANVAS.1;
/// Clean's panel over black: the fill where the blur cannot be made.
const PANEL_DRAWN: [u8; 3] = [14, 14, 17];
/// "3,000 users" counted up and held, under its caption.
const AT: u32 = 1_905;

fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let mut cx = Context::from_waker(Waker::noop());
    loop {
        if let Poll::Ready(value) = future.as_mut().poll(&mut cx) {
            return value;
        }
        std::thread::yield_now();
    }
}

fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn write_png(path: &PathBuf, image: &RgbaImage) {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    let file = BufWriter::new(File::create(path).unwrap());
    let mut encoder = png::Encoder::new(file, image.width, image.height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    encoder
        .write_header()
        .unwrap()
        .write_image_data(&image.data)
        .unwrap();
}

fn read_png(path: &PathBuf) -> Option<RgbaImage> {
    let file = std::io::BufReader::new(File::open(path).ok()?);
    let mut reader = png::Decoder::new(file).read_info().unwrap();
    let mut data = vec![0; reader.output_buffer_size().unwrap()];
    let info = reader.next_frame(&mut data).unwrap();
    data.truncate(info.buffer_size());
    Some(RgbaImage {
        width: info.width,
        height: info.height,
        data,
    })
}

fn software(name: &str) -> Renderer {
    let mut renderer = block_on(Renderer::new_headless(Px::new(WIDTH), Px::new(HEIGHT)))
        .unwrap_or_else(|error| panic!("{name}: no software adapter: {error}"));
    assert_eq!(
        renderer.adapter_info().device_type,
        wgpu::DeviceType::Cpu,
        "{name}: not a software adapter"
    );
    renderer.set_images(&ImageSet::embedded()).unwrap();
    renderer
}

/// Compares `drawn` with the golden `name`; under `OFFCUT_GOLDEN_UPDATE=1`
/// a golden that does not exist yet is written, and one that exists is
/// compared all the same.
fn golden(name: &str, drawn: &RgbaImage) {
    assert_eq!((drawn.width, drawn.height), (WIDTH, HEIGHT));
    let path = root().join("fixtures/golden").join(format!("{name}.png"));
    let update = std::env::var("OFFCUT_GOLDEN_UPDATE").is_ok_and(|v| v == "1");
    if update && read_png(&path).is_none() {
        write_png(&path, drawn);
        println!("wrote {}", path.display());
        return;
    }
    let Some(want) = read_png(&path) else {
        panic!(
            "{name}: no {}: run with OFFCUT_GOLDEN_UPDATE=1 and review the image",
            path.display()
        );
    };
    let similarity = ssim::ssim(&want, drawn);
    println!("ssim {name} = {similarity:.4}");
    if similarity < GOLDEN_SSIM_MIN {
        let out = root().join("target/golden-out").join(format!("{name}.png"));
        write_png(&out, drawn);
        panic!(
            "{name}: ssim {similarity:.4} < {GOLDEN_SSIM_MIN}; what was drawn is in {}",
            out.display()
        );
    }
}

fn pixel(image: &RgbaImage, x: u32, y: u32) -> [u8; 3] {
    let at = ((y * image.width + x) * 4) as usize;
    [image.data[at], image.data[at + 1], image.data[at + 2]]
}

fn near(a: [u8; 3], b: [u8; 3], by: u8) -> bool {
    a.iter().zip(b).all(|(a, b)| a.abs_diff(b) <= by)
}

/// The screen is the whole frame; the window is low on its right.
fn split() -> FrameLayout {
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
    }
}

/// The frame at `AT` of Clean's number reveal, from a recording of `frame`
/// display pixels whose only shot has `layout`, for the preview's canvas.
fn list(frame: (u32, u32), layout: FrameLayout) -> DisplayList {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let path = FramePath::from_stored(vec![FrameKey {
        at: TimeMs::new(0),
        cx: 0.5,
        cut: true,
        layout,
        zone: None,
    }]);
    assert_eq!(path.keys().len(), 1, "the key is a valid path");
    let scene = build_scene_framed(
        SceneInput {
            transcript: &case.transcript,
            plan: &case.plan,
            edit: &case.edit,
            clip: &ClipInfo {
                duration: DurMs::new(case.length),
                display_width: Px::new(frame.0),
                display_height: Px::new(frame.1),
                rotation: Rotation::R0,
                orientation: Orientation::Landscape,
                is_vfr: false,
                video_codec_string: "avc1.640028".to_owned(),
                audio_codec_string: "mp4a.40.2".to_owned(),
                audio_sample_rate: Hz::new(48_000),
                audio_channels: 2,
            },
            profile: &ExportProfile {
                kind: ProfileKind::Creator,
                width: Px::new(WIDTH),
                height: Px::new(HEIGHT),
                watermark: false,
                video_bitrate: BitsPerSec::new(8_000_000),
                audio_bitrate: BitsPerSec::new(160_000),
            },
            time_map: &TimeMap::identity(DurMs::new(case.length)),
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &FontSet::embedded(),
        },
        &path,
    )
    .unwrap();
    scene.frame_at(OutMs::new(AT))
}

/// The pictures of a staged list: each video's `src` and `dst`.
fn pictures(list: &DisplayList) -> Vec<(CropRect, Rect)> {
    assert!(
        matches!(list.cmds[0], DrawCmd::Backdrop { blur: true, .. }),
        "the fill is first, and blurred"
    );
    list.cmds
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::Video { src, dst, .. } = cmd {
                Some((*src, *dst))
            } else {
                None
            }
        })
        .collect()
}

/// V6.5.1: the rectangles drawn over the pictures: each `FillRect` or
/// `Image` after the first video (a visual's panel over a Split's screen,
/// P288a's cover). What they cover is the product's, not the source.
fn over_pictures(list: &DisplayList) -> Vec<Rect> {
    let first = list
        .cmds
        .iter()
        .position(|cmd| matches!(cmd, DrawCmd::Video { .. }))
        .unwrap_or(list.cmds.len());
    list.cmds[first..]
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::FillRect { rect, .. } | DrawCmd::Image { rect, .. } = cmd {
                Some(*rect)
            } else {
                None
            }
        })
        .collect()
}

/// Asserts that `drawn` shows, at the points of a 5 x 3 grid over `dst`, the
/// pixel of `source` that `src` puts there. A point is read only where the
/// source is plain for 8 pixels around: a line of the pattern, or the
/// disc's edge, is smoothed by the smaller picture. V6.5.1: a point under
/// one of `over` (with 2 px for its smoothed edge) is not read.
fn shows(
    name: &str,
    drawn: &RgbaImage,
    source: &RgbaImage,
    (src, dst): (CropRect, Rect),
    over: &[Rect],
) {
    let covered = |x: u32, y: u32| {
        let (x, y) = (x as f32, y as f32);
        over.iter().any(|r| {
            x >= r.x - 2.0 && x <= r.x + r.w + 2.0 && y >= r.y - 2.0 && y <= r.y + r.h + 2.0
        })
    };
    let plain_round = |sx: u32, sy: u32, want: [u8; 3]| {
        (-8i32..=8).all(|dy| {
            (-8i32..=8).all(|dx| {
                let (px, py) = (sx as i32 + dx, sy as i32 + dy);
                px >= 0
                    && py >= 0
                    && (px as u32) < source.width
                    && (py as u32) < source.height
                    && near(pixel(source, px as u32, py as u32), want, 6)
            })
        })
    };
    let mut checked = 0;
    for row in 0..3 {
        for column in 0..5 {
            // Off the pattern's own 8 x 8 grid, whatever the part shown.
            let x = (dst.x + dst.w * (column as f32 + 0.3) / 5.0) as u32;
            let y = (dst.y + dst.h * (row as f32 + 0.3) / 3.0) as u32;
            let u = (x as f32 + 0.5 - dst.x) / dst.w;
            let v = (y as f32 + 0.5 - dst.y) / dst.h;
            let (sx, sy) = ((src.x + u * src.w) as u32, (src.y + v * src.h) as u32);
            let want = pixel(source, sx, sy);
            if !plain_round(sx, sy, want) || covered(x, y) {
                continue;
            }
            checked += 1;
            let got = pixel(drawn, x, y);
            assert!(
                near(got, want, 6),
                "{name}: ({x}, {y}) shows the source's ({sx}, {sy}): {got:?}, not {want:?}"
            );
        }
    }
    assert!(
        checked >= 4,
        "{name}: {checked} points of the picture were read"
    );
}

/// Draws the staged frame of `frame` and `layout`, holds it to the golden
/// `name`, and reads the pictures and the fill from its pixels.
fn stage(name: &str, frame: (u32, u32), layout: FrameLayout, want: &[Rect]) {
    let list = list(frame, layout);
    assert_eq!(path_of(&list, CANVAS).unwrap(), DrawPath::Layered);
    let found = pictures(&list);
    let over = over_pictures(&list);
    let places: Vec<Rect> = found.iter().map(|(_, dst)| *dst).collect();
    assert_eq!(places, want, "{name}: where the pictures are");
    let source = pattern(frame.0, frame.1);
    let mut renderer = software(name);
    assert!(
        renderer.has_blur(),
        "{name}: the software adapter makes the blur"
    );
    let drawn = renderer
        .render_to_image(&source, Rotation::R0, &list, &FontSet::embedded())
        .unwrap();
    golden(name, &drawn);
    for picture in &found {
        shows(name, &drawn, &source, *picture, &over);
    }
    // Under the last picture the canvas is the fill: blurred from the
    // frame, so not the plain panel, and with no edge across a row.
    let last = found.last().unwrap().1;
    let y = (last.y + last.h) as u32 + 40;
    assert!(y < HEIGHT);
    let row: Vec<[u8; 3]> = (0..WIDTH).map(|x| pixel(&drawn, x, y)).collect();
    assert!(
        row.iter().all(|p| !near(*p, PANEL_DRAWN, 2)),
        "{name}: row {y} is the blurred fill"
    );
    let step = row
        .windows(2)
        .map(|w| (0..3).map(|i| w[0][i].abs_diff(w[1][i])).max().unwrap())
        .max()
        .unwrap();
    assert!(
        step <= 12,
        "{name}: the fill has no edge in row {y}: a step of {step}"
    );
}

const fn rect(x: f32, y: f32, w: f32, h: f32) -> Rect {
    Rect { x, y, w, h }
}

#[test]
fn stage_fit_16x9() {
    // D-637 at half size: the whole frame at y 268.25 to 572, on pixels.
    let want = [rect(0.0, 268.0, 540.0, 304.0)];
    stage("stage_fit_16x9", (1920, 1080), FrameLayout::Fit, &want);
}

#[test]
fn stage_split_16x9() {
    // The screen at y 125 to 429, the window at 569 to 873: drawn whole (P288a), 480 x 378 of the
    // frame at 304 high, centred across the box.
    let want = [
        rect(0.0, 125.0, 540.0, 304.0),
        rect(77.0, 569.0, 386.0, 304.0),
    ];
    stage("stage_split_16x9", (1920, 1080), split(), &want);
}

#[test]
fn stage_fit_2x1() {
    // 540 x 270 resting on y 572.
    let want = [rect(0.0, 302.0, 540.0, 270.0)];
    stage("stage_fit_2x1", (2160, 1080), FrameLayout::Fit, &want);
}

#[test]
fn stage_split_2x1() {
    // The screen 270 high at y 125, the captions under it (395 to 535), the
    // window in the box from 535 to 873, drawn whole (P288a) and centred across it.
    let want = [
        rect(0.0, 125.0, 540.0, 270.0),
        rect(29.0, 535.0, 482.0, 338.0),
    ];
    stage("stage_split_2x1", (2160, 1080), split(), &want);
}

/// V6.5 (P288, TE-38): the browser's renderer makes the blur's passes when
/// a scene has a shot that draws a fill (`ready_blur`), not with every
/// renderer. Before it has, the fill is the plain colour, as on a device
/// that cannot make them; after, the frame is the one a renderer that made
/// them at once draws.
#[test]
fn the_blurs_passes_are_made_when_asked_for_and_the_frame_is_then_the_same() {
    let frame = (1920, 1080);
    let source = pattern(frame.0, frame.1);
    let list = list(frame, FrameLayout::Fit);
    let draw = |renderer: &mut Renderer| {
        renderer
            .render_to_image(&source, Rotation::R0, &list, &FontSet::embedded())
            .unwrap()
    };
    let mut at_once = software("at once");
    assert!(at_once.has_blur() && !at_once.blur_pending());
    let blurred = draw(&mut at_once);
    at_once.without_blur();
    let plain = draw(&mut at_once);
    assert_ne!(blurred, plain);

    let mut lazy = block_on(Renderer::new_headless_lazy(Px::new(WIDTH), Px::new(HEIGHT))).unwrap();
    lazy.set_images(&ImageSet::embedded()).unwrap();
    assert!(lazy.blur_pending() && !lazy.has_blur());
    assert_eq!(draw(&mut lazy), plain);
    block_on(lazy.ready_blur());
    assert!(lazy.has_blur() && !lazy.blur_pending());
    same("after ready_blur", &draw(&mut lazy), &blurred);
    // Asked for once: a second call changes nothing.
    block_on(lazy.ready_blur());
    same("after a second ready_blur", &draw(&mut lazy), &blurred);
}

/// The two frames are the same bytes; if not, how many differ and by how
/// much, which a dump of two frames does not say.
fn same(what: &str, drawn: &RgbaImage, want: &RgbaImage) {
    if drawn == want {
        return;
    }
    assert_eq!(
        (drawn.width, drawn.height),
        (want.width, want.height),
        "{what}: the size"
    );
    let deltas: Vec<u8> = drawn
        .data
        .iter()
        .zip(&want.data)
        .map(|(a, b)| a.abs_diff(*b))
        .filter(|delta| *delta > 0)
        .collect();
    panic!(
        "{what}: {} of {} bytes differ, by at most {}",
        deltas.len(),
        drawn.data.len(),
        deltas.iter().max().copied().unwrap_or(0)
    );
}
