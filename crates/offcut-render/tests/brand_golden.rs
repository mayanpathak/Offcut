//! V6.10 P541 (v6.10implementation D-1117, D-1121, §12): the person's brand
//! in pixels. Six golden pictures, drawn and compared as `golden_frames.rs`
//! draws and compares its own (`OFFCUT_GOLDEN_UPDATE=1` writes them, only
//! with `--test brand_golden`), of made-up colours and the two made-up logos
//! of `fixtures/brand/`. And the logo in the renderer: no other picture call
//! drops it, another file takes its place, a damaged one changes nothing,
//! and it is there again after a frame of shapes only (`picture_store.rs`).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/hook.rs"]
mod hook;
#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/inputs.rs"]
mod inputs;
#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/look.rs"]
mod look;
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

use offcut_render::scene::brand::logo::{Corner, LOGO_KEY, place};
use offcut_render::scene::brand::{BrandFont, build, fonts, hex, theme};
use offcut_render::scene::{
    CropRect, DisplayList, DrawCmd, ImageSet, Rect, Scene, SceneInput, VideoSlot,
};
use offcut_render::{RenderError, Renderer, RgbaImage};
use offcut_types::{
    BitsPerSec, CaptionPlacement, ClipInfo, DurMs, ExportProfile, Hz, Orientation, OutMs,
    ProfileKind, Px, Rotation, StyleId, TimeMap,
};

use scenes::Case;

const GOLDEN_SSIM_MIN: f64 = 0.98;
/// The mean over a whole frame hardly moves for a small logo, or for a word in
/// another colour: so many pixels may be far from the golden's, and no more
/// (P562). The square logo alone has 1,296.
const GOLDEN_FAR_MAX: usize = 400;
/// "Far": one channel this much away.
const FAR: u8 = 64;
const WIDTH: u32 = 540;
const HEIGHT: u32 = 960;
/// The two made-up logos.
const WIDE: (&str, (u32, u32)) = ("logo-wide", (200, 60));
const SQUARE: (&str, (u32, u32)) = ("logo-square", (72, 72));
/// A made-up brand: a green and a sky blue.
const MAIN: &str = "#3ddc84";
const SECOND: &str = "#7cc4ff";

/// Runs a future to its end on this thread. wgpu's native futures are ready
/// at once or after a poll; nothing here needs a runtime.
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

/// The synthetic source (§9.4): a diagonal gradient, an 8 x 8 grid of lines
/// two pixels wide, and a filled disc at a third of the width.
fn pattern(width: u32, height: u32) -> RgbaImage {
    let (cell_w, cell_h) = (width / 8, height / 8);
    let (cx, cy) = (f64::from(width) / 3.0, f64::from(height) / 2.0);
    let radius = f64::from(width.min(height)) / 6.0;
    let mut data = Vec::with_capacity((width * height * 4) as usize);
    for y in 0..height {
        for x in 0..width {
            let t = (f64::from(x) / f64::from(width) + f64::from(y) / f64::from(height)) / 2.0;
            let mut pixel = [(255.0 * t) as u8, (255.0 * (1.0 - t)) as u8, 128, 255];
            if x % cell_w < 2 || y % cell_h < 2 {
                pixel = [240, 240, 240, 255];
            }
            let (dx, dy) = (f64::from(x) + 0.5 - cx, f64::from(y) + 0.5 - cy);
            if dx * dx + dy * dy <= radius * radius {
                pixel = [230, 57, 70, 255];
            }
            data.extend_from_slice(&pixel);
        }
    }
    RgbaImage {
        width,
        height,
        data,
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
    assert_eq!(
        (info.color_type, info.bit_depth),
        (png::ColorType::Rgba, png::BitDepth::Eight),
        "{}",
        path.display()
    );
    data.truncate(info.buffer_size());
    Some(RgbaImage {
        width: info.width,
        height: info.height,
        data,
    })
}

fn logo_file(name: &str) -> Vec<u8> {
    std::fs::read(root().join("fixtures/brand").join(format!("{name}.png"))).unwrap()
}

/// The scene of `case` in a kit of `colours` and `font`, as `scene_api.rs`
/// builds one.
fn branded(case: &Case, colours: [Option<&str>; 2], font: Option<BrandFont>) -> Scene {
    let [main, second] = colours.map(|value| value.map(|value| hex(value).unwrap()));
    build(SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &ClipInfo {
            duration: DurMs::new(case.length),
            display_width: Px::new(1080),
            display_height: Px::new(1920),
            rotation: Rotation::R0,
            orientation: Orientation::Portrait,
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
        theme: &theme(case.edit.style, main, second),
        fonts: &fonts(font),
    })
    .unwrap()
}

/// The frame of `scene` at `t` with the logo `size` in `corner`, last.
fn with_logo(scene: &Scene, t: u32, size: (u32, u32), corner: Corner) -> DisplayList {
    let mut list = scene.frame_at(OutMs::new(t));
    let logo = place(scene, size, corner, None).at(OutMs::new(t));
    list.cmds.push(logo.expect("the logo is there"));
    list
}

/// A renderer with the bundle's pictures, a mask and the logo `logo`.
fn renderer(logo: &str) -> Renderer {
    let mut renderer = block_on(Renderer::new_headless(Px::new(WIDTH), Px::new(HEIGHT)))
        .unwrap_or_else(|error| panic!("no software adapter: {error}"));
    assert_eq!(renderer.adapter_info().device_type, wgpu::DeviceType::Cpu);
    renderer.set_images(&ImageSet::embedded()).unwrap();
    renderer.set_own_image(LOGO_KEY, &logo_file(logo)).unwrap();
    block_on(renderer.ready_mask());
    assert!(renderer.has_mask(), "the device refused the mask");
    renderer
}

/// Draws `list` of `scene` and compares it with the golden `name`, or writes it.
fn golden(name: &str, scene: &Scene, list: &DisplayList, logo: &str) {
    let mut renderer = renderer(logo);
    let drawn = renderer
        .render_to_image(&pattern(1080, 1920), Rotation::R0, list, scene.fonts())
        .unwrap();
    let path = root().join("fixtures/golden").join(format!("{name}.png"));
    if std::env::var("OFFCUT_GOLDEN_UPDATE").is_ok_and(|v| v == "1") {
        write_png(&path, &drawn);
        println!("wrote {}", path.display());
        return;
    }
    let want = read_png(&path).unwrap_or_else(|| panic!("{name}: no {}", path.display()));
    let similarity = ssim::ssim(&want, &drawn);
    let far = far_pixels(&want, &drawn);
    println!("ssim {name} = {similarity:.4}, far pixels {far}");
    if similarity < GOLDEN_SSIM_MIN || far > GOLDEN_FAR_MAX {
        let out = root().join("target/golden-out").join(format!("{name}.png"));
        write_png(&out, &drawn);
        panic!(
            "{name}: ssim {similarity:.4}, far pixels {far}; what was drawn is in {}",
            out.display()
        );
    }
}

/// Clean, a card with all its rows, the wide logo in its corner.
#[test]
fn brand_clean_logo_card() {
    let case = look::look_case(&look::LIST_BUILDER, StyleId::Clean);
    let scene = branded(&case, [Some(MAIN), None], None);
    let t = look::instants(&case, &look::LIST_BUILDER)[1];
    let list = with_logo(&scene, t, WIDE.1, Corner::TopLeft);
    golden("brand_clean_logo_card", &scene, &list, WIDE.0);
}

/// Both colours in one frame: a key word that was said, in the second, while
/// a word after it is said, in the first. The `first` sentence is one whose
/// key word the style does not end a page on.
fn two_colours(name: &str, style: StyleId, first: &str) {
    let said = [first, "I nearly gave up twice before it worked."];
    let case = scenes::written("said", &said, BTreeMap::new(), |edit, _| edit.style = style);
    let scene = branded(&case, [Some(MAIN), Some(SECOND)], None);
    let both = |t: &u32| {
        let cmds = scene.frame_at(OutMs::new(*t)).cmds;
        [MAIN, SECOND].iter().all(|colour| {
            let want = hex(colour).unwrap();
            cmds.iter().any(|cmd| {
                matches!(cmd, DrawCmd::GlyphRun { fill, .. }
                    if (fill.r, fill.g, fill.b) == (want.r, want.g, want.b))
            })
        })
    };
    // In the middle of the frames that show both.
    let shown: Vec<u32> = (0..case.length).step_by(10).filter(both).collect();
    assert!(
        !shown.is_empty(),
        "{name}: the two are never shown together"
    );
    let list = scene.frame_at(OutMs::new(shown[shown.len() / 2]));
    golden(name, &scene, &list, WIDE.0);
}

#[test]
fn brand_bold_two_colours() {
    two_colours(
        "brand_bold_two_colours",
        StyleId::Bold,
        "My *best* idea is so easy.",
    );
}

#[test]
fn brand_neon_two_colours() {
    two_colours(
        "brand_neon_two_colours",
        StyleId::Neon,
        "A *brutal* week taught me this.",
    );
}

/// The opening title in Heavy: no logo while it stands.
#[test]
fn brand_hook_heavy() {
    let said = ["The one thing nobody tells you is to start before you are ready."];
    let case = scenes::written("hook", &said, BTreeMap::new(), |_, _| ());
    let case = hook::with_hook(case, "The one thing nobody tells you", 3, Vec::new());
    let scene = branded(&case, [Some(MAIN), None], Some(BrandFont::Heavy));
    let logo = place(&scene, WIDE.1, Corner::TopLeft, None);
    assert_eq!(logo.at(OutMs::new(1_000)), None);
    golden(
        "brand_hook_heavy",
        &scene,
        &scene.frame_at(OutMs::new(1_000)),
        WIDE.0,
    );
}

/// Captions at the top: the square logo in its corner, above them (D-1153).
#[test]
fn brand_captions_top_logo() {
    let mut case = inputs::case(&inputs::INPUTS[3], StyleId::Clean, BTreeMap::new());
    case.edit.caption_position = CaptionPlacement::new(0.0).unwrap();
    let scene = branded(&case, [Some(MAIN), None], None);
    let list = with_logo(&scene, 1_500, SQUARE.1, Corner::TopRight);
    golden("brand_captions_top_logo", &scene, &list, SQUARE.0);
}

/// The speaker in a circle: the logo stays in its corner, over the fill.
#[test]
fn brand_shape_frame_logo() {
    let case = look::look_case(&look::SHAPE_FRAME, StyleId::Clean);
    let scene = branded(&case, [Some(MAIN), None], None);
    let t = case.plan.items()[0].span.start.get() + 500;
    let list = with_logo(&scene, t, SQUARE.1, Corner::TopRight);
    golden("brand_shape_frame_logo", &scene, &list, SQUARE.0);
}

// --- The logo in the renderer.

fn cmds(more: Vec<DrawCmd>) -> DisplayList {
    let video = DrawCmd::Video {
        slot: VideoSlot::Main,
        src: CropRect {
            x: 0.0,
            y: 0.0,
            w: 1080.0,
            h: 1920.0,
        },
        dst: whole(),
        opacity: 1.0,
        mask: None,
    };
    DisplayList {
        cmds: std::iter::once(video).chain(more).collect(),
    }
}

fn whole() -> Rect {
    Rect {
        x: 0.0,
        y: 0.0,
        w: WIDTH as f32,
        h: HEIGHT as f32,
    }
}

/// A logo in its corner, `(w, h)` as large as the frame has it.
fn logo((w, h): (f32, f32)) -> DrawCmd {
    DrawCmd::Image {
        image: LOGO_KEY,
        rect: Rect {
            x: 24.0,
            y: 24.0,
            w,
            h,
        },
        opacity: 1.0,
    }
}

fn draw(renderer: &mut Renderer, list: &DisplayList) -> RgbaImage {
    renderer
        .render_to_image(&pattern(1080, 1920), Rotation::R0, list, &fonts(None))
        .unwrap()
}

fn differing(a: &RgbaImage, b: &RgbaImage) -> usize {
    let (a, b) = (a.data.as_chunks::<4>().0, b.data.as_chunks::<4>().0);
    a.iter().zip(b).filter(|(a, b)| a != b).count()
}

/// How many pixels of the two are far apart in one channel or more.
fn far_pixels(a: &RgbaImage, b: &RgbaImage) -> usize {
    let (a, b) = (a.data.as_chunks::<4>().0, b.data.as_chunks::<4>().0);
    a.iter()
        .zip(b)
        .filter(|(a, b)| a.iter().zip(*b).any(|(a, b)| a.abs_diff(*b) > FAR))
        .count()
}

/// The comparison itself: without its logo, or in another colour, a frame is
/// not the golden's, though its likeness as a whole says it is.
#[test]
fn a_missing_logo_and_another_colour_are_seen() {
    let mut case = inputs::case(&inputs::INPUTS[3], StyleId::Clean, BTreeMap::new());
    case.edit.caption_position = CaptionPlacement::new(0.0).unwrap();
    let scene = branded(&case, [Some(MAIN), None], None);
    let mut r = renderer(SQUARE.0);
    let mut drawn = |scene: &Scene, list: &DisplayList| {
        r.render_to_image(&pattern(1080, 1920), Rotation::R0, list, scene.fonts())
            .unwrap()
    };
    let list = with_logo(&scene, 1_500, SQUARE.1, Corner::TopRight);
    let whole = drawn(&scene, &list);
    let bare = drawn(&scene, &scene.frame_at(OutMs::new(1_500)));
    let other = branded(&case, [Some(SECOND), None], None);
    let list = with_logo(&other, 1_500, SQUARE.1, Corner::TopRight);
    let other = drawn(&other, &list);
    for (what, image) in [("no logo", bare), ("another colour", other)] {
        let (like, far) = (ssim::ssim(&whole, &image), far_pixels(&whole, &image));
        println!("{what}: ssim {like:.4}, far pixels {far}");
        assert!(far > GOLDEN_FAR_MAX, "{what}: {far}");
    }
}

#[test]
fn the_logo_stays_when_the_bundles_pictures_are_set_again_and_after_shapes_only() {
    let mut r = renderer(WIDE.0);
    let (with, bare) = (cmds(vec![logo((100.0, 30.0))]), cmds(Vec::new()));
    let first = draw(&mut r, &with);
    assert!(
        differing(&first, &draw(&mut r, &bare)) > 1_000,
        "it is drawn"
    );
    // The session's three calls: the bundle, and twice both sets.
    let both = ImageSet::embedded().with(&ImageSet::embedded_big());
    for set in [ImageSet::embedded(), both.clone(), both] {
        r.set_images(&set).unwrap();
        assert_eq!(differing(&first, &draw(&mut r, &with)), 0);
    }
    // A wipe, which frees vello's atlas (D-1106), then the logo again; twice.
    let wipe = cmds(vec![DrawCmd::FillRect {
        rect: whole(),
        radius: 0.0,
        color: hex(MAIN).unwrap(),
    }]);
    for round in 0..2 {
        draw(&mut r, &wipe);
        assert_eq!(differing(&first, &draw(&mut r, &with)), 0, "{round}");
    }
}

#[test]
fn another_file_takes_its_place_and_a_damaged_one_changes_nothing() {
    let mut r = renderer(WIDE.0);
    let with = cmds(vec![logo((100.0, 30.0))]);
    let wide = draw(&mut r, &with);
    for damaged in [b"not a png".as_slice(), &logo_file(SQUARE.0)[..200]] {
        assert_eq!(
            r.set_own_image(LOGO_KEY, damaged),
            Err(RenderError::Overlay)
        );
        assert_eq!(differing(&wide, &draw(&mut r, &with)), 0);
    }
    r.set_own_image(LOGO_KEY, &logo_file(SQUARE.0)).unwrap();
    let with = cmds(vec![logo((36.0, 36.0))]);
    let square = draw(&mut r, &with);
    assert!(differing(&wide, &square) > 500, "the other file is drawn");
    let mut fresh = renderer(SQUARE.0);
    assert_eq!(differing(&square, &draw(&mut fresh, &with)), 0);
}

#[test]
fn a_list_that_names_a_logo_nobody_handed_over_is_refused() {
    let mut r = block_on(Renderer::new_headless(Px::new(WIDTH), Px::new(HEIGHT))).unwrap();
    let got = r.render_to_image(
        &pattern(1080, 1920),
        Rotation::R0,
        &cmds(vec![logo((100.0, 30.0))]),
        &fonts(None),
    );
    assert!(matches!(got, Err(RenderError::Unsupported)));
}
