//! V6.6b (v6.6bimplementation D-680, DC-30; Prompt 302): a list of one
//! video and an overlay with frosts, drawn on a software adapter. A frost
//! that is clear or empty leaves the frame as it is without it, byte for
//! byte; a frost over the whole canvas is the blur of the frame (the picture
//! V6.5's blurred fill is, pixel for pixel within one step, and far smoother
//! than the frame); a frost is drawn inside its rounded rectangle only, at
//! its opacity, darkened by its dim; any number of frosts read one blur; a
//! renderer without the pass draws each frost's plain colour, and nothing
//! for a frost without one. One golden, `frost_rounded`.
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
    CropRect, DisplayList, DrawCmd, FontSet, ImageSet, Rect, Rgba, VideoSlot,
};
use offcut_render::{BACKDROP_DIM, DrawPath, Renderer, RgbaImage, path_of};
use offcut_types::{Px, Rotation};

/// As `golden_frames.rs`: the least similarity a frame may have to its golden.
const GOLDEN_SSIM_MIN: f64 = 0.98;
const WIDTH: u32 = CANVAS.0;
const HEIGHT: u32 = CANVAS.1;
/// The portrait source every frame here is drawn from, as the goldens'.
const SOURCE: (u32, u32) = (1080, 1920);
/// Clean's panel (`#101014` at 82%): a card's plain colour.
const PANEL: Rgba = Rgba {
    r: 16,
    g: 16,
    b: 20,
    a: 209,
};
/// A card's place on the preview's canvas, and its corners.
const CARD: Rect = Rect {
    x: 30.0,
    y: 402.0,
    w: 480.0,
    h: 160.0,
};
const RADIUS: f32 = 14.0;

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

fn near(a: [u8; 3], b: [u8; 3], by: u8) -> bool {
    a.iter().zip(b).all(|(a, b)| a.abs_diff(b) <= by)
}

fn whole_source() -> CropRect {
    CropRect {
        x: 0.0,
        y: 0.0,
        w: SOURCE.0 as f32,
        h: SOURCE.1 as f32,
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

/// The whole source on the whole canvas: a plain frame's video.
fn video() -> DrawCmd {
    DrawCmd::Video {
        slot: VideoSlot::Main,
        src: whole_source(),
        dst: whole_canvas(),
        opacity: 1.0,
        mask: None,
    }
}

fn frost(rect: Rect, radius: f32, opacity: f32, dim: f32) -> DrawCmd {
    DrawCmd::Frost {
        rect,
        radius,
        opacity,
        dim,
        plain: PANEL,
    }
}

/// Something of the overlay: a white bar low on the canvas, clear of `CARD`.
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

/// The frame with nothing over it but the bar: V4's own list.
fn plain_frame(renderer: &mut Renderer) -> RgbaImage {
    let plain = list(vec![video(), bar()]);
    assert_eq!(path_of(&plain, CANVAS), Ok(DrawPath::Simple));
    draw(renderer, &plain)
}

/// The frame under a frost over the whole canvas, undimmed: its blur.
fn blurred_frame(renderer: &mut Renderer) -> RgbaImage {
    let whole = list(vec![video(), frost(whole_canvas(), 0.0, 1.0, 0.0)]);
    assert_eq!(path_of(&whole, CANVAS), Ok(DrawPath::Layered));
    draw(renderer, &whole)
}

/// How rough a picture is: the mean step between a pixel and the next one
/// along its row, over every channel.
fn roughness(image: &RgbaImage) -> f64 {
    let mut sum = 0u64;
    let mut count = 0u64;
    for y in 0..image.height {
        for x in 1..image.width {
            let (a, b) = (pixel(image, x - 1, y), pixel(image, x, y));
            for (a, b) in a.iter().zip(b) {
                sum += u64::from(a.abs_diff(b));
                count += 1;
            }
        }
    }
    sum as f64 / count as f64
}

/// The acceptance's first line: a frost at opacity 0, or with an empty
/// rectangle, draws the frame without it. Not only SSIM 1.0: the same bytes
/// as the list without the frost, which takes V4's path.
#[test]
fn a_clear_or_an_empty_frost_is_the_frame_without_it() {
    let mut renderer = software("clear");
    let without = plain_frame(&mut renderer);
    let empty = Rect { w: 0.0, ..CARD };
    let cases = [
        ("opacity 0", frost(CARD, RADIUS, 0.0, 0.2)),
        ("no width", frost(empty, RADIUS, 1.0, 0.2)),
        ("off the canvas", {
            let away = Rect { x: 900.0, ..CARD };
            frost(away, RADIUS, 1.0, 0.2)
        }),
    ];
    for (name, frost) in cases {
        // Before the bar and after it: its place among the overlay's commands is free.
        for cmds in [
            vec![video(), frost.clone(), bar()],
            vec![video(), bar(), frost.clone()],
        ] {
            let frosted = list(cmds);
            assert_eq!(path_of(&frosted, CANVAS), Ok(DrawPath::Layered), "{name}");
            let drawn = draw(&mut renderer, &frosted);
            assert!(drawn == without, "{name}: the frame without the frost");
            assert_eq!(ssim::ssim(&without, &drawn), 1.0, "{name}");
        }
    }
    // A frost alone, clear: the video and nothing else, with no overlay to draw.
    let alone = draw(
        &mut renderer,
        &list(vec![video(), frost(CARD, RADIUS, 0.0, 0.2)]),
    );
    let bare = draw(&mut renderer, &list(vec![video()]));
    assert!(alone == bare);
    // And a V4 list drawn after a frosted one is drawn as it was before it.
    assert!(plain_frame(&mut renderer) == without);
}

/// The acceptance's second line: a frost over the whole canvas at opacity 1
/// is the blur of the frame. The blur V6.5 makes for a fill is the measure:
/// a layered list whose fill is blurred from the same part of the frame
/// shows it around its video, dimmed by `BACKDROP_DIM`; the frost, dimmed
/// the same, is that picture, pixel for pixel within one step.
#[test]
fn a_whole_canvas_frost_is_the_blur_of_the_frame() {
    let mut renderer = software("whole");
    assert!(renderer.has_blur(), "the software adapter makes the pass");
    let frosted = list(vec![video(), frost(whole_canvas(), 0.0, 1.0, BACKDROP_DIM)]);
    assert_eq!(path_of(&frosted, CANVAS), Ok(DrawPath::Layered));
    let drawn = draw(&mut renderer, &frosted);
    // V6.5's fill of the same part, with a video of 8 pixels in a corner.
    let corner = Rect {
        x: 0.0,
        y: 0.0,
        w: 8.0,
        h: 8.0,
    };
    let fill = list(vec![
        DrawCmd::Backdrop {
            src: whole_source(),
            blur: true,
            plain: PANEL,
        },
        DrawCmd::Video {
            slot: VideoSlot::Main,
            src: whole_source(),
            dst: corner,
            opacity: 1.0,
            mask: None,
        },
    ]);
    let filled = draw(&mut renderer, &fill);
    let mut worst = 0u8;
    for y in 0..HEIGHT {
        for x in 0..WIDTH {
            if x < 8 && y < 8 {
                continue;
            }
            let (a, b) = (pixel(&drawn, x, y), pixel(&filled, x, y));
            let step = a.iter().zip(b).map(|(a, b)| a.abs_diff(b)).max().unwrap();
            worst = worst.max(step);
        }
    }
    assert!(worst <= 1, "the frost is the fill's blur: off by {worst}");

    // It is a blur: far smoother than the frame, and no darker when it is
    // not dimmed.
    let plain = draw(&mut renderer, &list(vec![video()]));
    let soft = blurred_frame(&mut renderer);
    let (sharp, smooth) = (roughness(&plain), roughness(&soft));
    assert!(
        smooth < sharp / 4.0,
        "rough {sharp:.3}, blurred {smooth:.3}"
    );
    let mean = |image: &RgbaImage| {
        let sum: u64 = image
            .data
            .chunks(4)
            .map(|p| u64::from(p[0]) + u64::from(p[1]) + u64::from(p[2]))
            .sum();
        sum as f64 / (f64::from(WIDTH * HEIGHT) * 3.0)
    };
    assert!(
        (mean(&plain) - mean(&soft)).abs() < 3.0,
        "the blur keeps the light"
    );
    // Dimmed, it is that much darker.
    let dimmed = mean(&drawn) / mean(&soft);
    assert!(
        (dimmed - f64::from(1.0 - BACKDROP_DIM)).abs() < 0.01,
        "{dimmed}"
    );
}

/// A frost is drawn inside its rounded rectangle and nowhere else: the
/// blurred frame in its middle, the frame itself around it and in the
/// corners its radius cuts off.
#[test]
fn a_frost_is_the_blur_inside_its_rounded_rectangle_only() {
    let mut renderer = software("rounded");
    let plain = plain_frame(&mut renderer);
    let soft = blurred_frame(&mut renderer);
    let radius = 40.0;
    let drawn = draw(
        &mut renderer,
        &list(vec![video(), frost(CARD, radius, 1.0, 0.0), bar()]),
    );
    let (left, top) = (CARD.x as u32, CARD.y as u32);
    let (right, bottom) = ((CARD.x + CARD.w) as u32 - 1, (CARD.y + CARD.h) as u32 - 1);
    for y in 0..HEIGHT {
        for x in 0..WIDTH {
            let inside = x >= left && x <= right && y >= top && y <= bottom;
            if !inside {
                assert_eq!(
                    pixel(&drawn, x, y),
                    pixel(&plain, x, y),
                    "outside at {x},{y}"
                );
            }
        }
    }
    // Well inside: the blur (the bar is elsewhere).
    for (x, y) in [
        (270, 482),
        (left + 60, top + 60),
        (right - 60, bottom - 60),
        (270, top + 2),
    ] {
        assert!(
            near(pixel(&drawn, x, y), pixel(&soft, x, y), 1),
            "inside at {x},{y}"
        );
    }
    // The four corners of the rectangle are outside its rounded shape.
    for (x, y) in [
        (left + 2, top + 2),
        (right - 2, top + 2),
        (left + 2, bottom - 2),
        (right - 2, bottom - 2),
    ] {
        assert_eq!(
            pixel(&drawn, x, y),
            pixel(&plain, x, y),
            "corner at {x},{y}"
        );
    }
    // With square corners they are the blur's.
    let square = draw(
        &mut renderer,
        &list(vec![video(), frost(CARD, 0.0, 1.0, 0.0), bar()]),
    );
    assert!(near(
        pixel(&square, left + 2, top + 2),
        pixel(&soft, left + 2, top + 2),
        1
    ));
    // The frost is under the overlay: the bar is drawn as it was.
    assert_eq!(pixel(&drawn, 270, 812), [255, 255, 255]);
}

/// Opacity and dim: half shown, the frame is half way between itself and
/// its blur; dimmed, the blur is that much darker.
#[test]
fn a_frost_s_opacity_and_dim_are_what_they_say() {
    let mut renderer = software("opacity");
    let plain = plain_frame(&mut renderer);
    let soft = blurred_frame(&mut renderer);
    let half = draw(
        &mut renderer,
        &list(vec![video(), frost(CARD, RADIUS, 0.5, 0.0), bar()]),
    );
    let dark = draw(
        &mut renderer,
        &list(vec![video(), frost(CARD, RADIUS, 1.0, 0.4), bar()]),
    );
    for (x, y) in [(270, 482), (100, 440), (440, 520), (60, 500)] {
        let (a, b) = (pixel(&plain, x, y), pixel(&soft, x, y));
        let mixed = [0, 1, 2].map(|c| ((u16::from(a[c]) + u16::from(b[c])) / 2) as u8);
        assert!(near(pixel(&half, x, y), mixed, 2), "half at {x},{y}");
        let dimmed = b.map(|v| (f32::from(v) * 0.6).round() as u8);
        assert!(near(pixel(&dark, x, y), dimmed, 2), "dimmed at {x},{y}");
    }
}

/// One blur a frame however many frosts: two frosts in one list each show
/// the same blurred frame a single whole-canvas frost shows, in their own
/// places, and the frame is itself between them.
#[test]
fn two_frosts_read_one_blur() {
    let mut renderer = software("two");
    let plain = plain_frame(&mut renderer);
    let soft = blurred_frame(&mut renderer);
    let upper = Rect { y: 120.0, ..CARD };
    let drawn = draw(
        &mut renderer,
        &list(vec![
            video(),
            frost(upper, RADIUS, 1.0, 0.0),
            bar(),
            frost(CARD, RADIUS, 1.0, 0.0),
        ]),
    );
    for (x, y) in [(270, 200), (100, 160), (270, 482), (440, 520)] {
        assert!(
            near(pixel(&drawn, x, y), pixel(&soft, x, y), 1),
            "in a frost at {x},{y}"
        );
    }
    for (x, y) in [(270, 340), (270, 60), (270, 700), (10, 482)] {
        assert_eq!(
            pixel(&drawn, x, y),
            pixel(&plain, x, y),
            "between at {x},{y}"
        );
    }
}

/// The acceptance's third line: without the blur's pass a frost is its
/// plain colour at its opacity, as the overlay draws a rounded rectangle of
/// it; a frost without a plain colour draws nothing. The same on a renderer
/// whose passes were never asked for.
#[test]
fn without_the_blur_pass_a_frost_is_its_plain_colour() {
    let lazy = block_on(Renderer::new_headless_lazy(Px::new(WIDTH), Px::new(HEIGHT))).unwrap();
    let mut without = software("plain");
    without.without_blur();
    assert!(!without.has_blur());
    for (name, mut renderer) in [("no pass", without), ("never asked", lazy)] {
        renderer.set_images(&ImageSet::embedded()).unwrap();
        let frosted = list(vec![video(), frost(CARD, RADIUS, 0.8, 0.2), bar()]);
        assert_eq!(path_of(&frosted, CANVAS), Ok(DrawPath::Layered));
        let drawn = draw(&mut renderer, &frosted);
        // V4's own list with the panel as a rounded rectangle: 209 x 0.8 = 167.
        let panel = DrawCmd::FillRect {
            rect: CARD,
            radius: RADIUS,
            color: PANEL.with_alpha(167),
        };
        let solid = list(vec![video(), panel, bar()]);
        assert_eq!(path_of(&solid, CANVAS), Ok(DrawPath::Simple));
        assert!(
            drawn == draw(&mut renderer, &solid),
            "{name}: the solid panel"
        );
        // The panel is there: its middle is neither the frame nor black.
        let plain = plain_frame(&mut renderer);
        assert_ne!(pixel(&drawn, 270, 482), pixel(&plain, 270, 482), "{name}");
        // A reveal's frost has no plain colour: the frame as it is.
        let clear = DrawCmd::Frost {
            rect: whole_canvas(),
            radius: 0.0,
            opacity: 1.0,
            dim: 0.0,
            plain: PANEL.with_alpha(0),
        };
        let revealed = draw(&mut renderer, &list(vec![video(), clear, bar()]));
        assert!(
            revealed == plain,
            "{name}: nothing for a frost with no plain colour"
        );
    }
}

/// The golden: a card's frost (rounded, dimmed) under a panel at a glass
/// card's strength and a bar of the overlay, on the goldens' pattern.
#[test]
fn frost_rounded() {
    let mut renderer = software("frost_rounded");
    assert!(renderer.has_blur());
    let panel = DrawCmd::FillRect {
        rect: CARD,
        radius: RADIUS,
        color: PANEL.with_alpha(97),
    };
    let glass = list(vec![video(), frost(CARD, RADIUS, 1.0, 0.2), panel, bar()]);
    assert_eq!(path_of(&glass, CANVAS), Ok(DrawPath::Layered));
    golden("frost_rounded", &draw(&mut renderer, &glass));
}
