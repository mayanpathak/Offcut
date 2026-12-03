//! V6.5's second path (v6.5implementation D-638, DC-8; Prompt 282): a list of
//! a fill, then one or two videos from the one frame, then the overlay,
//! drawn on a software adapter. Every list V4 drew still takes V4's code:
//! asserted here by the path taken for the lists the goldens are made of
//! (their bytes are `golden_frames.rs`' to hold), and by drawing a V4 list
//! before and after a layered one on the same renderer. Two goldens,
//! `fit_plain` and `split_plain`, with the fill as its plain colour (the
//! blur is Prompt 283's). `OFFCUT_GOLDEN_UPDATE=1` writes them.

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

use offcut_render::check::{CANVAS, image_basic, pattern};
use offcut_render::scene::{
    CropRect, DisplayList, DrawCmd, FontSet, ImageSet, Rect, Rgba, VideoSlot,
};
use offcut_render::{DrawPath, MAX_VIDEOS, RenderError, Renderer, RgbaImage, path_of};
use offcut_types::{OutMs, Px, Rotation};

use inputs::{INPUTS, STYLES, case};

/// As `golden_frames.rs`: the least similarity a frame may have to its golden.
const GOLDEN_SSIM_MIN: f64 = 0.98;
const WIDTH: u32 = CANVAS.0;
const HEIGHT: u32 = CANVAS.1;
/// The landscape source every layered frame here is drawn from.
const SOURCE: (u32, u32) = (1920, 1080);
/// Clean's panel (`#101014` at 85%): the plain fill.
const PANEL: Rgba = Rgba {
    r: 16,
    g: 16,
    b: 20,
    a: 217,
};
/// The panel over black, as the target stores it.
const PANEL_DRAWN: [u8; 3] = [14, 14, 17];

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

fn draw(renderer: &mut Renderer, source: &RgbaImage, list: &DisplayList) -> RgbaImage {
    renderer
        .render_to_image(source, Rotation::R0, list, &FontSet::embedded())
        .unwrap()
}

/// Compares `drawn` with the golden `name`, or writes it under
/// `OFFCUT_GOLDEN_UPDATE=1`.
fn golden(name: &str, drawn: &RgbaImage) {
    assert_eq!((drawn.width, drawn.height), (WIDTH, HEIGHT));
    let path = root().join("fixtures/golden").join(format!("{name}.png"));
    if std::env::var("OFFCUT_GOLDEN_UPDATE").is_ok_and(|v| v == "1") {
        assert!(
            read_png(&path).is_none(),
            "{name}: the golden exists; a golden is never written over"
        );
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

/// The fill: the frame's 9:16 centre strip (what the blur will be made of),
/// drawn plain.
fn fill() -> DrawCmd {
    DrawCmd::Backdrop {
        src: CropRect {
            x: 656.25,
            y: 0.0,
            w: 607.5,
            h: 1080.0,
        },
        blur: false,
        plain: PANEL,
    }
}

fn video(src: CropRect, y: f32) -> DrawCmd {
    DrawCmd::Video {
        slot: VideoSlot::Main,
        src,
        dst: Rect {
            x: 0.0,
            y,
            w: WIDTH as f32,
            h: 303.75,
        },
        opacity: 1.0,
        mask: None,
    }
}

fn whole() -> CropRect {
    CropRect {
        x: 0.0,
        y: 0.0,
        w: SOURCE.0 as f32,
        h: SOURCE.1 as f32,
    }
}

/// The frame's bottom-right ninth, as a speaker's window would be cut.
fn window() -> CropRect {
    CropRect {
        x: 1280.0,
        y: 720.0,
        w: 640.0,
        h: 360.0,
    }
}

/// A bar of the overlay, in the band above the pictures.
fn bar() -> DrawCmd {
    DrawCmd::FillRect {
        rect: Rect {
            x: 60.0,
            y: 40.0,
            w: 420.0,
            h: 24.0,
        },
        radius: 0.0,
        color: Rgba {
            r: 255,
            g: 214,
            b: 10,
            a: 255,
        },
    }
}

/// D-637's Fit at the preview's size: the whole 16:9 frame resting on y 572.
fn fit() -> DisplayList {
    DisplayList {
        cmds: vec![fill(), video(whole(), 268.25), bar()],
    }
}

/// D-637's Split at the preview's size: the screen at y 125, the window
/// fitted to the width at y 569.
fn split() -> DisplayList {
    DisplayList {
        cmds: vec![fill(), video(whole(), 125.0), video(window(), 569.0), bar()],
    }
}

fn simple() -> DisplayList {
    DisplayList {
        cmds: vec![
            DrawCmd::Video {
                slot: VideoSlot::Main,
                src: CropRect {
                    x: 656.25,
                    y: 0.0,
                    w: 607.5,
                    h: 1080.0,
                },
                dst: Rect {
                    x: 0.0,
                    y: 0.0,
                    w: WIDTH as f32,
                    h: HEIGHT as f32,
                },
                opacity: 1.0,
                mask: None,
            },
            bar(),
        ],
    }
}

/// The pixel of the source that the middle of the canvas pixel `(x, y)`
/// shows, for a video of `src` drawn at `dst_y`.
fn shown(source: &RgbaImage, src: CropRect, dst_y: f32, (x, y): (u32, u32)) -> [u8; 3] {
    let u = (x as f32 + 0.5) / WIDTH as f32;
    let v = (y as f32 + 0.5 - dst_y) / 303.75;
    pixel(
        source,
        (src.x + u * src.w) as u32,
        (src.y + v * src.h) as u32,
    )
}

#[test]
fn every_list_the_goldens_are_made_of_takes_v4s_path() {
    // The scenes of `golden_frames.rs`' style-and-kind goldens, with the watermark and
    // without, at each of their three instants (the goldens draw the middle one).
    let mut seen = 0;
    for style in STYLES {
        for input in &INPUTS {
            let case = case(input, style, BTreeMap::new());
            for watermark in [false, true] {
                let scene = scenes::build_with(&case, WIDTH, watermark);
                for at in input.at {
                    let list = scene.frame_at(OutMs::new(at));
                    assert_eq!(
                        path_of(&list, CANVAS),
                        Ok(DrawPath::Simple),
                        "{} at {at}",
                        case.name
                    );
                    assert!(
                        !list
                            .cmds
                            .iter()
                            .any(|cmd| matches!(cmd, DrawCmd::Backdrop { .. })),
                        "{}: no scene has a fill before the layouts (P284)",
                        case.name
                    );
                    seen += 1;
                }
            }
        }
    }
    assert_eq!(seen, STYLES.len() * INPUTS.len() * 2 * 3);
    // The lists made by hand: one video on the whole canvas (`crop_landscape_050`,
    // `punch_in_110`), and the images after the video (`image_basic`).
    assert_eq!(path_of(&simple(), CANVAS), Ok(DrawPath::Simple));
    assert_eq!(path_of(&image_basic(), CANVAS), Ok(DrawPath::Simple));
}

#[test]
fn v65s_shapes_are_layered_and_every_other_list_is_unsupported() {
    assert_eq!(path_of(&fit(), CANVAS), Ok(DrawPath::Layered));
    assert_eq!(path_of(&split(), CANVAS), Ok(DrawPath::Layered));
    assert_eq!(MAX_VIDEOS, 2);
    let three = DisplayList {
        cmds: vec![
            fill(),
            video(whole(), 0.0),
            video(whole(), 320.0),
            video(window(), 640.0),
        ],
    };
    let overlapping = DisplayList {
        cmds: vec![fill(), video(whole(), 125.0), video(window(), 428.0)],
    };
    let fill_not_first = DisplayList {
        cmds: vec![video(whole(), 268.25), fill()],
    };
    let fill_alone = DisplayList {
        cmds: vec![fill(), bar()],
    };
    let source = pattern(SOURCE.0, SOURCE.1);
    let mut renderer = software("unsupported");
    for (name, list) in [
        ("three videos", three),
        ("an overlapping pair", overlapping),
        ("a fill that is not first", fill_not_first),
        ("a fill and no video", fill_alone),
    ] {
        assert_eq!(
            path_of(&list, CANVAS),
            Err(RenderError::Unsupported),
            "{name}"
        );
        assert_eq!(
            renderer.render_to_image(&source, Rotation::R0, &list, &FontSet::embedded()),
            Err(RenderError::Unsupported),
            "{name}"
        );
    }
}

#[test]
fn fit_plain() {
    let source = pattern(SOURCE.0, SOURCE.1);
    let drawn = draw(&mut software("fit_plain"), &source, &fit());
    // The fill above and below the picture, and at the canvas's corners.
    for at in [
        (0, 0),
        (539, 0),
        (270, 200),
        (270, 267),
        (270, 573),
        (539, 959),
    ] {
        assert!(
            near(pixel(&drawn, at.0, at.1), PANEL_DRAWN, 1),
            "the fill at {at:?}: {:?}",
            pixel(&drawn, at.0, at.1)
        );
    }
    // The whole frame inside its rectangle (rows 268 to 571), edge to edge.
    for at in [
        (2, 270),
        (537, 270),
        (100, 420),
        (400, 300),
        (2, 569),
        (537, 569),
    ] {
        assert!(
            near(
                pixel(&drawn, at.0, at.1),
                shown(&source, whole(), 268.25, at),
                40
            ),
            "the picture at {at:?}"
        );
    }
    assert!(!near(pixel(&drawn, 270, 268), PANEL_DRAWN, 1));
    assert!(!near(pixel(&drawn, 270, 571), PANEL_DRAWN, 1));
    // The overlay over the fill.
    assert!(near(pixel(&drawn, 270, 52), [255, 214, 10], 2));
    golden("fit_plain", &drawn);
}

#[test]
fn split_plain() {
    let source = pattern(SOURCE.0, SOURCE.1);
    let drawn = draw(&mut software("split_plain"), &source, &split());
    // The screen at rows 125 to 428, the fill between, the window at rows 569 to 872.
    for at in [
        (270, 100),
        (270, 124),
        (270, 429),
        (270, 500),
        (270, 568),
        (270, 873),
    ] {
        assert!(
            near(pixel(&drawn, at.0, at.1), PANEL_DRAWN, 1),
            "the fill at {at:?}: {:?}",
            pixel(&drawn, at.0, at.1)
        );
    }
    for at in [(100, 280), (400, 160), (537, 426)] {
        assert!(
            near(
                pixel(&drawn, at.0, at.1),
                shown(&source, whole(), 125.0, at),
                40
            ),
            "the screen at {at:?}"
        );
    }
    // The second video is its own part of the same frame, not the first drawn again.
    for at in [(100, 720), (400, 600), (537, 870)] {
        assert!(
            near(
                pixel(&drawn, at.0, at.1),
                shown(&source, window(), 569.0, at),
                40
            ),
            "the window at {at:?}"
        );
    }
    assert!(near(pixel(&drawn, 270, 52), [255, 214, 10], 2));
    golden("split_plain", &drawn);
}

#[test]
fn a_v4_list_draws_the_same_bytes_before_and_after_a_layered_one() {
    let source = pattern(SOURCE.0, SOURCE.1);
    let mut renderer = software("before and after");
    let before = draw(&mut renderer, &source, &simple());
    let layered = draw(&mut renderer, &source, &split());
    assert_ne!(before, layered);
    let after = draw(&mut renderer, &source, &simple());
    assert_eq!(before, after);
    // And a renderer that never drew a layered list draws them too.
    assert_eq!(draw(&mut software("fresh"), &source, &simple()), before);
    // A layered list again, after the simple one: the second video is still its own.
    assert_eq!(draw(&mut renderer, &source, &split()), layered);
}

#[test]
fn a_frame_of_another_size_is_drawn_twice_from_its_own_texture() {
    let mut renderer = software("another size");
    let large = pattern(SOURCE.0, SOURCE.1);
    let first = draw(&mut renderer, &large, &split());
    // 1280 x 720: the same picture at two thirds, so each part is two thirds of itself.
    let small = pattern(1280, 720);
    let part = |src: CropRect| CropRect {
        x: src.x * 2.0 / 3.0,
        y: src.y * 2.0 / 3.0,
        w: src.w * 2.0 / 3.0,
        h: src.h * 2.0 / 3.0,
    };
    let list = DisplayList {
        cmds: vec![
            fill(),
            video(part(whole()), 125.0),
            video(part(window()), 569.0),
            bar(),
        ],
    };
    let second = draw(&mut renderer, &small, &list);
    for at in [(100, 720), (400, 600)] {
        assert!(
            near(
                pixel(&second, at.0, at.1),
                shown(&small, part(window()), 569.0, at),
                40
            ),
            "the window at {at:?} from the smaller frame"
        );
    }
    assert!(ssim::ssim(&first, &second) > 0.9);
}
