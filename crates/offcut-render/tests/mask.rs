//! V6.6b (v6.6bimplementation D-683, DC-33; Prompt 322): a list of a fill
//! and one video with a mask, drawn on a software adapter. A list without a
//! mask takes the path it took and is the same bytes, before the mask's pass
//! is made, after it, and after a masked frame; under a circle the video is
//! itself inside the circle and the fill outside it, pixel for pixel; the
//! mask is drawn into its texture once for a run of frames with one path;
//! a renderer without the pass draws the video without its mask; a frost
//! over a masked video is its plain panel. One golden, `mask_circle`.
//! `OFFCUT_GOLDEN_UPDATE=1` writes a golden that does not exist yet.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/ssim.rs"]
mod ssim;

use std::fs::File;
use std::future::Future;
use std::io::BufWriter;
use std::path::PathBuf;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use offcut_render::check::{CANVAS, pattern};
use offcut_render::scene::{
    CropRect, DisplayList, DrawCmd, FontSet, ImageSet, PathEl, Rect, Rgba, VideoSlot,
};
use offcut_render::{DrawPath, Renderer, RgbaImage, path_of};
use offcut_types::{Px, Rotation};

/// As `golden_frames.rs`: the least similarity a frame may have to its golden.
const GOLDEN_SSIM_MIN: f64 = 0.98;
const WIDTH: u32 = CANVAS.0;
const HEIGHT: u32 = CANVAS.1;
/// The portrait source every frame here is drawn from, as the goldens'.
const SOURCE: (u32, u32) = (1080, 1920);
/// Clean's panel (`#101014` at 82%): a fill's plain colour.
const PANEL: Rgba = Rgba {
    r: 16,
    g: 16,
    b: 20,
    a: 209,
};
/// The square a shape frame's video is drawn in on the preview's canvas: 86%
/// of the width, centred at 40% of the height (D-684).
const SQUARE: Rect = Rect {
    x: 38.0,
    y: 152.0,
    w: 464.0,
    h: 464.0,
};
/// The circle inside `SQUARE`: its centre and its radius.
const CENTRE: (f32, f32) = (270.0, 384.0);
const RADIUS: f32 = 232.0;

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

/// A renderer as every golden's: the blur's passes made, the mask's not.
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

/// `software`, with the mask's pass made as a scene with a shape frame asks.
fn masking(name: &str) -> Renderer {
    let mut renderer = software(name);
    assert!(renderer.mask_pending() && !renderer.has_mask());
    block_on(renderer.ready_mask());
    assert!(!renderer.mask_pending());
    assert!(renderer.has_mask(), "{name}: the device refused the mask");
    renderer
}

fn draw(renderer: &mut Renderer, list: &DisplayList) -> RgbaImage {
    let source = pattern(SOURCE.0, SOURCE.1);
    let fonts = FontSet::embedded();
    renderer
        .render_to_image(&source, Rotation::R0, list, &fonts)
        .unwrap()
}

/// Compares `drawn` with the golden `name`; under `OFFCUT_GOLDEN_UPDATE=1`
/// a golden that does not exist yet is written.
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

fn whole_source() -> CropRect {
    CropRect {
        x: 0.0,
        y: 0.0,
        w: SOURCE.0 as f32,
        h: SOURCE.1 as f32,
    }
}

/// The square middle of the source: what a shape frame shows of a speaker.
fn middle() -> CropRect {
    CropRect {
        x: 0.0,
        y: 420.0,
        w: 1080.0,
        h: 1080.0,
    }
}

fn whole_canvas() -> Rect {
    Rect {
        x: 0.0,
        y: 0.0,
        w: WIDTH as f32,
        h: HEIGHT as f32,
    }
}

fn fill(blur: bool) -> DrawCmd {
    DrawCmd::Backdrop {
        src: whole_source(),
        blur,
        plain: PANEL,
    }
}

fn video(dst: Rect, mask: Option<Vec<PathEl>>) -> DrawCmd {
    DrawCmd::Video {
        slot: VideoSlot::Main,
        src: middle(),
        dst,
        opacity: 1.0,
        mask,
    }
}

/// A circle as four curves, as a scene draws one.
fn circle((cx, cy): (f32, f32), r: f32) -> Vec<PathEl> {
    let k = r * 0.552_284_8;
    vec![
        PathEl::MoveTo(cx + r, cy),
        PathEl::CurveTo(cx + r, cy + k, cx + k, cy + r, cx, cy + r),
        PathEl::CurveTo(cx - k, cy + r, cx - r, cy + k, cx - r, cy),
        PathEl::CurveTo(cx - r, cy - k, cx - k, cy - r, cx, cy - r),
        PathEl::CurveTo(cx + k, cy - r, cx + r, cy - k, cx + r, cy),
        PathEl::Close,
    ]
}

/// Something of the overlay: a white bar low on the canvas, clear of `SQUARE`.
fn bar() -> DrawCmd {
    DrawCmd::FillRect {
        rect: Rect {
            x: 60.0,
            y: 800.0,
            w: 420.0,
            h: 24.0,
        },
        radius: 12.0,
        color: Rgba {
            r: 255,
            g: 255,
            b: 255,
            a: 255,
        },
    }
}

fn list(cmds: Vec<DrawCmd>) -> DisplayList {
    DisplayList { cmds }
}

/// The shape frame's list: the fill, the video in `SQUARE` under a circle,
/// the bar.
fn shape_frame(blur: bool) -> DisplayList {
    list(vec![
        fill(blur),
        video(SQUARE, Some(circle(CENTRE, RADIUS))),
        bar(),
    ])
}

/// The same list without its mask: V6.5's.
fn unmasked(blur: bool) -> DisplayList {
    list(vec![fill(blur), video(SQUARE, None), bar()])
}

/// The fill with its video out of the way (a corner at the bottom): what
/// lies behind `SQUARE`.
fn fill_alone(blur: bool) -> DisplayList {
    let away = Rect {
        x: 0.0,
        y: 950.0,
        w: 10.0,
        h: 10.0,
    };
    list(vec![fill(blur), video(away, None), bar()])
}

/// How far the centre of the pixel `(x, y)` is from the circle's centre.
fn from_centre(x: u32, y: u32) -> f32 {
    let (dx, dy) = (x as f32 + 0.5 - CENTRE.0, y as f32 + 0.5 - CENTRE.1);
    (dx * dx + dy * dy).sqrt()
}

/// The acceptance's first line: a list with `mask: None` takes the path it
/// took before, and is drawn to the same bytes whether the mask's pass
/// exists or not and whatever was drawn before it.
#[test]
fn a_list_without_a_mask_is_drawn_as_it_was() {
    let v4 = list(vec![video(whole_canvas(), None), bar()]);
    let frosted = list(vec![
        video(whole_canvas(), None),
        DrawCmd::Frost {
            rect: SQUARE,
            radius: 14.0,
            opacity: 1.0,
            dim: 0.2,
            plain: PANEL,
        },
        bar(),
    ]);
    let old = [
        ("V4's", v4, DrawPath::Simple),
        ("layered, plain", unmasked(false), DrawPath::Layered),
        ("layered, blurred", unmasked(true), DrawPath::Layered),
        ("frosted", frosted, DrawPath::Layered),
    ];
    let mut renderer = software("unmasked");
    let before: Vec<RgbaImage> = old
        .iter()
        .map(|(name, list, path)| {
            assert_eq!(path_of(list, CANVAS), Ok(*path), "{name}");
            draw(&mut renderer, list)
        })
        .collect();
    // The pass made: nothing of an unmasked list reads it.
    block_on(renderer.ready_mask());
    assert!(renderer.has_mask());
    for ((name, list, _), was) in old.iter().zip(&before) {
        assert!(draw(&mut renderer, list) == *was, "{name}: with the pass");
    }
    assert_eq!(renderer.mask_draws(), 0, "no unmasked list draws a mask");
    // And after a masked frame, which drew with the same Vello renderer.
    for blur in [false, true] {
        let masked = shape_frame(blur);
        assert_eq!(path_of(&masked, CANVAS), Ok(DrawPath::Layered));
        draw(&mut renderer, &masked);
        for ((name, list, _), was) in old.iter().zip(&before) {
            assert!(draw(&mut renderer, list) == *was, "{name}: after a mask");
        }
    }
}

/// The acceptance's second line: under a circle the corners of the video's
/// square are the fill and its centre is the video. Checked at every pixel:
/// inside the circle the frame is the unmasked list's, outside it the
/// fill's, byte for byte; only the ring the circle's edge crosses is
/// between the two.
#[test]
fn a_circle_mask_leaves_the_corners_the_fill_and_the_centre_the_video() {
    let mut renderer = masking("circle");
    for blur in [false, true] {
        let masked = draw(&mut renderer, &shape_frame(blur));
        let video = draw(&mut renderer, &unmasked(blur));
        let behind = draw(&mut renderer, &fill_alone(blur));
        // The named pixels: the square's four corners and its centre.
        let (left, top) = (SQUARE.x as u32, SQUARE.y as u32);
        let (right, bottom) = (left + SQUARE.w as u32 - 1, top + SQUARE.h as u32 - 1);
        for (x, y) in [(left, top), (right, top), (left, bottom), (right, bottom)] {
            assert_eq!(pixel(&masked, x, y), pixel(&behind, x, y), "corner {x},{y}");
            assert_ne!(pixel(&video, x, y), pixel(&behind, x, y), "corner {x},{y}");
        }
        let (cx, cy) = (CENTRE.0 as u32, CENTRE.1 as u32);
        assert_eq!(pixel(&masked, cx, cy), pixel(&video, cx, cy), "centre");
        // Every pixel above the reference's own small video.
        let mut edge = 0u32;
        for y in 0..940 {
            for x in 0..WIDTH {
                let (got, far) = (pixel(&masked, x, y), from_centre(x, y));
                if far <= RADIUS - 1.5 {
                    assert_eq!(got, pixel(&video, x, y), "inside at {x},{y} blur {blur}");
                } else if far >= RADIUS + 1.5 {
                    assert_eq!(got, pixel(&behind, x, y), "outside at {x},{y} blur {blur}");
                } else if got != pixel(&video, x, y) && got != pixel(&behind, x, y) {
                    edge += 1;
                }
            }
        }
        assert!(edge > 500, "blur {blur}: the edge is soft ({edge} pixels)");
        // The overlay is over both: the bar is white.
        assert_eq!(pixel(&masked, 270, 812), [255, 255, 255]);
    }
}

/// The acceptance's third line: the mask's texture is drawn once over ten
/// frames of one path, and again only for another path.
#[test]
fn the_mask_is_drawn_once_for_a_run_of_frames_with_one_path() {
    let mut renderer = masking("once");
    assert_eq!(renderer.mask_draws(), 0);
    let masked = shape_frame(true);
    let first = draw(&mut renderer, &masked);
    for frame in 1..10 {
        assert!(draw(&mut renderer, &masked) == first, "frame {frame}");
    }
    assert_eq!(renderer.mask_draws(), 1, "ten frames of one path");
    // An unmasked frame between two of them draws none.
    draw(&mut renderer, &unmasked(true));
    assert!(draw(&mut renderer, &masked) == first);
    assert_eq!(renderer.mask_draws(), 1);
    // The same path made again, value for value, is the same path; so is
    // one whose video is another part of the frame or stands elsewhere.
    let again = shape_frame(true);
    draw(&mut renderer, &again);
    let moved = list(vec![
        fill(true),
        video(
            Rect {
                y: SQUARE.y + 10.0,
                ..SQUARE
            },
            Some(circle(CENTRE, RADIUS)),
        ),
    ]);
    draw(&mut renderer, &moved);
    assert_eq!(renderer.mask_draws(), 1);
    // Another path is drawn once, and the first again once when it is back:
    // the entrance of a shape frame, a path a frame.
    let smaller = list(vec![
        fill(true),
        video(SQUARE, Some(circle(CENTRE, RADIUS - 40.0))),
        bar(),
    ]);
    let small = draw(&mut renderer, &smaller);
    draw(&mut renderer, &smaller);
    assert_eq!(renderer.mask_draws(), 2);
    assert!(small != first);
    assert!(
        draw(&mut renderer, &masked) == first,
        "the first path again"
    );
    assert_eq!(renderer.mask_draws(), 3);
}

/// Plan §15.5: where the device has no mask's pass, or it was never asked
/// for, a masked list is still drawn: its video in its rectangle without
/// the mask, the same bytes as V6.5's list.
#[test]
fn without_the_pass_a_masked_video_is_drawn_without_its_mask() {
    let mut never = software("never asked");
    assert!(!never.has_mask());
    let mut refused = masking("refused");
    refused.without_mask();
    assert!(!refused.has_mask() && !refused.mask_pending());
    for blur in [false, true] {
        let want = draw(&mut never, &unmasked(blur));
        assert!(draw(&mut never, &shape_frame(blur)) == want, "never asked");
        assert!(draw(&mut refused, &shape_frame(blur)) == want, "refused");
    }
    assert_eq!(never.mask_draws() + refused.mask_draws(), 0);
}

/// A frost among the overlay's commands of a masked list is its plain
/// colour at its opacity, as the overlay draws a rounded rectangle.
#[test]
fn a_frost_over_a_masked_video_is_its_plain_panel() {
    let mut renderer = masking("frost");
    let card = Rect {
        x: 30.0,
        y: 640.0,
        w: 480.0,
        h: 120.0,
    };
    let frost = DrawCmd::Frost {
        rect: card,
        radius: 14.0,
        opacity: 0.5,
        dim: 0.2,
        plain: PANEL,
    };
    let panel = DrawCmd::FillRect {
        rect: card,
        radius: 14.0,
        color: PANEL.with_alpha(105),
    };
    let mask = || video(SQUARE, Some(circle(CENTRE, RADIUS)));
    let frosted = list(vec![fill(true), mask(), frost, bar()]);
    assert_eq!(path_of(&frosted, CANVAS), Ok(DrawPath::Layered));
    let drawn = draw(&mut renderer, &frosted);
    let want = draw(&mut renderer, &list(vec![fill(true), mask(), panel, bar()]));
    assert!(drawn == want);
    assert!(drawn != draw(&mut renderer, &shape_frame(true)));
}

/// The golden: a speaker's square under a circle over the blurred fill,
/// with a bar of the overlay, on the goldens' pattern.
#[test]
fn mask_circle() {
    let mut renderer = masking("mask_circle");
    golden("mask_circle", &draw(&mut renderer, &shape_frame(true)));
}
