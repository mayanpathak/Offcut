//! Golden frames (v4implementation D-134, D-135, §9.4): display lists drawn
//! by the renderer on a software adapter, from a synthetic source, compared
//! with the committed images in `fixtures/golden/` by SSIM. A golden's source
//! is drawn here, never read from a recording.
//!
//! Sixteen goldens: the two whose list is one `Video` command (V4 Prompt 101);
//! each style with each kind's visual, at the instant `offcut-scene`'s
//! snapshots call "during" (a caption word is spoken, so Clean's pill shows),
//! one of them on a source turned 90 degrees; Clean's NumberReveal with and
//! without the watermark (V4 Prompt 107). And the parity case (D-172): each
//! style at 1080, box-filtered to 540, against the same frame drawn at 540.
//! `OFFCUT_GOLDEN_UPDATE=1` writes the images (CI never sets it); a golden
//! that differs writes what was drawn to `target/golden-out/`.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "../../offcut-scene/tests/common/inputs.rs"]
mod inputs;
#[path = "../../offcut-scene/tests/common/scenes.rs"]
mod scenes;
// V6.2 (P200): a model's plan for the zoom goldens.
#[path = "../../offcut-scene/tests/common/model.rs"]
mod model;
#[path = "common/ssim.rs"]
mod ssim;
// V6.6b (P298): the look's kinds as scene inputs.
#[allow(dead_code)]
#[path = "../../offcut-scene/tests/common/look.rs"]
mod look;

use std::collections::BTreeMap;

use std::fs::File;
use std::future::Future;
use std::io::BufWriter;
use std::path::PathBuf;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use offcut_render::scene::{
    CropRect, DisplayList, DrawCmd, FontSet, Rect, SceneInput, Theme, VideoSlot, build_scene,
};
use offcut_render::scene::{ImageKey, ImageSet};
use offcut_render::{Renderer, RgbaImage};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, EventKind, ExportProfile, Hz, Orientation, OutMs, ProfileKind, Px,
    Rotation, StyleId, TimeMap,
};
use offcut_types::{EmojiId, IconId};

use inputs::{INPUTS, Input, STYLES, case, style_name};

/// The least similarity a frame may have to its golden (assumption, M1.4),
const GOLDEN_SSIM_MIN: f64 = 0.98;
/// and a frame drawn at 1080 and box-filtered to 540 to the same frame drawn
/// at 540 (D-172). Never lowered (§21.1).
const PARITY_SSIM_MIN: f64 = 0.99;
/// The preview's size: every golden is drawn at it (D-135).
const WIDTH: u32 = 540;
const HEIGHT: u32 = 960;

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

/// A list of one `Video` command: `src` of the source on the whole canvas.
fn video_only(src: CropRect) -> DisplayList {
    DisplayList {
        cmds: vec![DrawCmd::Video {
            slot: VideoSlot::Main,
            src,
            dst: Rect {
                x: 0.0,
                y: 0.0,
                w: WIDTH as f32,
                h: HEIGHT as f32,
            },
            opacity: 1.0,
            mask: None,
        }],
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

/// A renderer of `width` x `height` on a software adapter: WARP or lavapipe
/// (D-134).
fn software(name: &str, width: u32, height: u32) -> Renderer {
    let renderer = block_on(Renderer::new_headless(Px::new(width), Px::new(height)))
        .unwrap_or_else(|error| panic!("{name}: no software adapter: {error}"));
    let adapter = renderer.adapter_info();
    assert_eq!(
        adapter.device_type,
        wgpu::DeviceType::Cpu,
        "{name}: not a software adapter: {adapter:?}"
    );
    renderer
}

/// Draws `list` over `source`, turned by `rotation`, on a software adapter
/// and compares it with the golden `name`, or writes the golden under
/// `OFFCUT_GOLDEN_UPDATE=1`.
fn golden(name: &str, (source, rotation): (&RgbaImage, Rotation), list: &DisplayList) {
    let mut renderer = software(name, WIDTH, HEIGHT);
    // Every golden is drawn with the bundle's images held (V6.2, D-472): a
    // list that names none draws as it did before them.
    renderer.set_images(&ImageSet::embedded()).unwrap();
    let adapter = renderer.adapter_info();
    let drawn = renderer
        .render_to_image(source, rotation, list, &FontSet::embedded())
        .unwrap();
    assert_eq!((drawn.width, drawn.height), (WIDTH, HEIGHT));

    let path = root().join("fixtures/golden").join(format!("{name}.png"));
    if std::env::var("OFFCUT_GOLDEN_UPDATE").is_ok_and(|v| v == "1") {
        write_png(&path, &drawn);
        println!(
            "wrote {} on {} ({:?})",
            path.display(),
            adapter.name,
            adapter.backend
        );
        return;
    }
    let Some(want) = read_png(&path) else {
        panic!(
            "{name}: no {}: run with OFFCUT_GOLDEN_UPDATE=1 and review the image",
            path.display()
        );
    };
    let similarity = ssim::ssim(&want, &drawn);
    println!(
        "ssim {name} = {similarity:.4} on {} ({:?})",
        adapter.name, adapter.backend
    );
    if similarity < GOLDEN_SSIM_MIN {
        let out = root().join("target/golden-out").join(format!("{name}.png"));
        write_png(&out, &drawn);
        panic!(
            "{name}: ssim {similarity:.4} < {GOLDEN_SSIM_MIN} on {}; what was drawn is in {}",
            adapter.name,
            out.display()
        );
    }
}

/// A landscape clip at a crop offset of 0.5 (TS §19.3): the strip right of
/// the centre, `x = (1920 - 607.5) / 2 x 1.5`.
#[test]
fn crop_landscape_050() {
    let source = pattern(1920, 1080);
    let crop = CropRect {
        x: 984.375,
        y: 0.0,
        w: 607.5,
        h: 1080.0,
    };
    golden(
        "crop_landscape_050",
        (&source, Rotation::R0),
        &video_only(crop),
    );
}

/// A punch-in of 1.1 on a portrait clip (D-135): the centre 1/1.1 of the frame.
#[test]
fn punch_in_110() {
    let source = pattern(1080, 1920);
    let (w, h) = (1080.0 / 1.1, 1920.0 / 1.1);
    let crop = CropRect {
        x: (1080.0 - w) / 2.0,
        y: (1920.0 - h) / 2.0,
        w,
        h,
    };
    golden("punch_in_110", (&source, Rotation::R0), &video_only(crop));
}

/// A kind's short name in a golden's name: `<style>_<kind>.png` (D-135).
fn kind_name(input: &Input) -> &'static str {
    match input.kind {
        EventKind::NumberReveal => "number",
        EventKind::ListReveal => "list",
        EventKind::FromTo => "from_to",
        EventKind::KeywordPop => "keyword",
        // V6.2's kinds (D-446): their goldens are new files, named by their prompts.
        EventKind::Emphasis => "emphasis",
        EventKind::IconPop => "icon_pop",
        EventKind::PunchIn => "punch_in",
        EventKind::Emoji => "emoji",
        EventKind::HookTitle => "hook_title",
        // V6.6b (D-661): catalog 4's kinds.
        EventKind::ListBuilder => "list_builder",
        EventKind::NumberMoment => "number_moment",
        EventKind::QuoteCard => "quote_card",
        EventKind::Versus => "versus",
        EventKind::DefinitionCard => "definition_card",
        EventKind::StepTracker => "step_tracker",
        EventKind::Timeline => "timeline",
        EventKind::Checklist => "checklist",
        EventKind::ShapeFrame => "shape_frame",
        EventKind::Transition => "transition",
        EventKind::EndCard => "end_card",
        EventKind::KineticMoment => "kinetic_moment",
    }
}

/// The frame of `input` in `style` at its middle instant, at the preview's
/// size, with the watermark when `watermark`, over a portrait pattern.
fn scene_frame(style: StyleId, input: &Input, watermark: bool) -> (RgbaImage, DisplayList) {
    let case = case(input, style, BTreeMap::new());
    let scene = scenes::build_with(&case, WIDTH, watermark);
    let list = scene.frame_at(OutMs::new(input.at[1]));
    (pattern(1080, 1920), list)
}

/// `<style>_<kind>`: the frame inside the visual, a caption word spoken.
fn kind_golden(style: StyleId, input: &Input) {
    let (source, list) = scene_frame(style, input, false);
    let name = format!("{}_{}", style_name(style), kind_name(input));
    golden(&name, (&source, Rotation::R0), &list);
}

#[test]
fn clean_number() {
    kind_golden(StyleId::Clean, &INPUTS[0]);
}

#[test]
fn clean_list() {
    kind_golden(StyleId::Clean, &INPUTS[1]);
}

#[test]
fn clean_from_to() {
    kind_golden(StyleId::Clean, &INPUTS[2]);
}

#[test]
fn clean_keyword() {
    kind_golden(StyleId::Clean, &INPUTS[3]);
}

#[test]
fn bold_number() {
    kind_golden(StyleId::Bold, &INPUTS[0]);
}

#[test]
fn bold_list() {
    kind_golden(StyleId::Bold, &INPUTS[1]);
}

#[test]
fn bold_from_to() {
    kind_golden(StyleId::Bold, &INPUTS[2]);
}

#[test]
fn bold_keyword() {
    kind_golden(StyleId::Bold, &INPUTS[3]);
}

#[test]
fn tech_number() {
    kind_golden(StyleId::Tech, &INPUTS[0]);
}

/// Tech's list on a clip recorded 1280 x 720 and turned 90 degrees, shown
/// 720 x 1280 as `ok_rotated_90.mov` is (§18): the pattern drawn in its
/// coded orientation, turned by the video pass.
#[test]
fn tech_list() {
    let input = &INPUTS[1];
    let case = case(input, StyleId::Tech, BTreeMap::new());
    let turned = ClipInfo {
        duration: DurMs::new(case.length),
        display_width: Px::new(720),
        display_height: Px::new(1280),
        rotation: Rotation::R90,
        orientation: Orientation::Portrait,
        is_vfr: false,
        video_codec_string: "avc1.640028".to_owned(),
        audio_codec_string: "mp4a.40.2".to_owned(),
        audio_sample_rate: Hz::new(48_000),
        audio_channels: 2,
    };
    let scene = build_scene(SceneInput {
        transcript: &case.transcript,
        plan: &case.plan,
        edit: &case.edit,
        clip: &turned,
        profile: &ExportProfile {
            kind: ProfileKind::Creator,
            width: Px::new(WIDTH),
            height: Px::new(HEIGHT),
            watermark: false,
            video_bitrate: BitsPerSec::new(8_000_000),
            audio_bitrate: BitsPerSec::new(160_000),
        },
        time_map: &TimeMap::identity(DurMs::new(case.length)),
        theme: &Theme::default_for(StyleId::Tech),
        fonts: &FontSet::embedded(),
    })
    .unwrap();
    let list = scene.frame_at(OutMs::new(input.at[1]));
    // The whole turned frame, from its display size.
    let DrawCmd::Video { src, .. } = &list.cmds[0] else {
        panic!("{}: the video first", case.name);
    };
    assert_eq!((src.x, src.y, src.w, src.h), (0.0, 0.0, 720.0, 1_280.0));
    golden("tech_list", (&pattern(1280, 720), Rotation::R90), &list);
}

#[test]
fn tech_from_to() {
    kind_golden(StyleId::Tech, &INPUTS[2]);
}

#[test]
fn tech_keyword() {
    kind_golden(StyleId::Tech, &INPUTS[3]);
}

/// Clean's NumberReveal with the watermark of a Free export (INV-9).
#[test]
fn clean_number_watermark() {
    let (source, list) = scene_frame(StyleId::Clean, &INPUTS[0], true);
    golden("clean_number_watermark", (&source, Rotation::R0), &list);
}

/// The same frame without it: what a Creator export and the preview draw.
#[test]
fn clean_number_nowatermark() {
    let (source, list) = scene_frame(StyleId::Clean, &INPUTS[0], false);
    golden("clean_number_nowatermark", (&source, Rotation::R0), &list);
}

/// `image` at half its size: each output pixel the mean of a 2 x 2 block,
/// channel by channel, rounded.
fn box_filter(image: &RgbaImage) -> RgbaImage {
    let (width, height) = (image.width / 2, image.height / 2);
    let mut data = Vec::with_capacity((width * height * 4) as usize);
    for y in 0..height {
        for x in 0..width {
            for channel in 0..4 {
                let at = |dx: u32, dy: u32| {
                    let i = (((2 * y + dy) * image.width + 2 * x + dx) * 4 + channel) as usize;
                    u32::from(image.data[i])
                };
                let sum = at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1);
                data.push(((sum + 2) / 4) as u8);
            }
        }
    }
    RgbaImage {
        width,
        height,
        data,
    }
}

/// The preview is the export (D-172): each style's from-to frame, drawn at
/// 1080 x 1920 and box-filtered to 540 x 960, against the same frame drawn
/// at 540 x 960.
#[test]
fn parity_1080_box_filtered_is_540() {
    let input = &INPUTS[2];
    let source = pattern(1080, 1920);
    let mut full = software("parity", 1080, 1920);
    let mut half = software("parity", WIDTH, HEIGHT);
    let adapter = half.adapter_info();
    for style in STYLES {
        let case = case(input, style, BTreeMap::new());
        let at = OutMs::new(input.at[1]);
        let fonts = FontSet::embedded();
        let large = scenes::build(&case, 1080).frame_at(at);
        let small = scenes::build(&case, WIDTH).frame_at(at);
        let large = full
            .render_to_image(&source, Rotation::R0, &large, &fonts)
            .unwrap();
        let small = half
            .render_to_image(&source, Rotation::R0, &small, &fonts)
            .unwrap();
        let similarity = ssim::ssim(&box_filter(&large), &small);
        println!(
            "ssim parity {} {} = {similarity:.4} on {} ({:?})",
            style_name(style),
            case.name,
            adapter.name,
            adapter.backend
        );
        assert!(
            similarity >= PARITY_SSIM_MIN,
            "{} in {style:?}: ssim {similarity:.4} < {PARITY_SSIM_MIN}",
            case.name
        );
    }
}

/// An image of the bundle at `rect` (x, y, side) and `opacity`.
fn image(image: ImageKey, (x, y, side): (f32, f32, f32), opacity: f32) -> DrawCmd {
    DrawCmd::Image {
        image,
        rect: Rect {
            x,
            y,
            w: side,
            h: side,
        },
        opacity,
    }
}

/// Images in the overlay (V6.2, D-472, §9.1 step 2): over the portrait
/// pattern, three emoji at 0.5x, 1x and 1.5x (the last between pixels, over
/// the disc), one at opacity 0.5, one across the right edge, a white icon,
/// and a half-dark rectangle after one emoji, which list order puts over it.
#[test]
fn image_basic() {
    let source = pattern(1080, 1920);
    let mut list = video_only(CropRect {
        x: 0.0,
        y: 0.0,
        w: 1080.0,
        h: 1920.0,
    });
    let emoji = ImageKey::of_emoji;
    list.cmds.extend([
        image(emoji(EmojiId::Fire), (40.0, 60.0, 80.0), 1.0),
        image(emoji(EmojiId::Laughing), (170.0, 40.0, 160.0), 1.0),
        image(emoji(EmojiId::Rocket), (100.5, 330.25, 240.0), 1.0),
        image(emoji(EmojiId::HeartEyes), (360.0, 260.0, 160.0), 0.5),
        image(emoji(EmojiId::Trophy), (460.0, 700.0, 160.0), 1.0),
        image(ImageKey::of_icon(IconId::Check), (60.0, 700.0, 120.0), 1.0),
        DrawCmd::FillRect {
            rect: Rect {
                x: 250.0,
                y: 120.0,
                w: 120.0,
                h: 40.0,
            },
            radius: 0.0,
            color: offcut_render::scene::Rgba {
                r: 0,
                g: 0,
                b: 0,
                a: 128,
            },
        },
    ]);
    // The browser's check draws this frame from `offcut_render::check` (P197, TE-30).
    assert_eq!(list, offcut_render::check::image_basic());
    golden("image_basic", (&source, Rotation::R0), &list);
}

/// TE-30's frame is one definition (P197, D-474): the source and the list
/// the browser's check draws are this file's own.
#[test]
fn the_browser_checks_source_and_list_are_the_goldens() {
    let (w, h) = offcut_render::check::SOURCE;
    assert_eq!(offcut_render::check::pattern(w, h), pattern(w, h));
    assert_eq!(
        offcut_render::check::pattern(1920, 1080),
        pattern(1920, 1080)
    );
    assert_eq!(offcut_render::check::CANVAS, (WIDTH, HEIGHT));
}

/// The camera drift (V6.2, D-476, D-477, §10.1): Clean's NumberReveal with
/// `Enhance.motion` on, at the middle of the first drift segment, where the
/// crop is zoomed about its centre by about half the drift.
#[test]
fn motion_mid() {
    let input = &INPUTS[0];
    let mut case = case(input, StyleId::Clean, BTreeMap::new());
    case.edit.enhance.motion = true;
    let map = TimeMap::identity(DurMs::new(case.length));
    let camera = offcut_render::scene::camera::for_clip(&case.transcript, &map);
    let first = camera.segs()[0];
    let mid = OutMs::new((first.start.get() + first.end.get()) / 2);
    let scale = camera.scale_at(mid);
    assert!(scale > 1.02 && scale < 1.04, "{scale} at {mid:?}");
    let scene = scenes::build_with(&case, WIDTH, false);
    let list = scene.frame_at(mid);
    let DrawCmd::Video { src, .. } = &list.cmds[0] else {
        panic!("the video first");
    };
    assert!((src.w - 1080.0 / scale).abs() < 1e-2, "{src:?} at {scale}");
    golden("motion_mid", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// A zoom of the plan (V6.2, D-478): the NumberReveal input's sentences with
/// a model's plan of one Strong `PunchIn` on "3,000 users", motion off, at
/// the middle of its anchors.
fn punch_golden(name: &str, motion: offcut_types::ZoomMotion, want: f32) {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let words = &case.transcript.words;
    let three = words.iter().position(|w| w.text == "3,000").unwrap() as u32;
    let zoom = offcut_types::PlanItem {
        id: offcut_types::EventId::new(9_100),
        kind: EventKind::PunchIn,
        anchors: offcut_types::WordRange {
            start: offcut_types::WordIdx::new(three),
            end: offcut_types::WordIdx::new(three + 2),
        },
        params: offcut_types::ItemParams::PunchIn {
            scale: offcut_types::ZoomScale::Strong,
            motion,
        },
        confidence: None,
    };
    let case = model::with_model_items(case, vec![zoom]);
    let span = case.plan.items()[0].span;
    let mid = OutMs::new((span.start.get() + span.end.get()) / 2);
    let scene = scenes::build_with(&case, WIDTH, false);
    let list = scene.frame_at(mid);
    let DrawCmd::Video { src, .. } = &list.cmds[0] else {
        panic!("the video first");
    };
    assert!((1080.0 / src.w - want).abs() < 1e-3, "{name}: {src:?}");
    golden(name, (&pattern(1080, 1920), Rotation::R0), &list);
}

/// `Snap`: at the scale for the whole of its anchors.
#[test]
fn punch_snap() {
    punch_golden("punch_snap", offcut_types::ZoomMotion::Snap, 1.25);
}

/// `Push`: half way up at half its anchors (`IN_OUT` is symmetric).
#[test]
fn punch_push() {
    punch_golden("punch_push", offcut_types::ZoomMotion::Push, 1.125);
}

/// The Glow style (V6.2, D-479, D-480): the KeywordPop input during its pop,
/// the spoken word and the keyword in the accent, every word glowing in its
/// own colour over Clean's drop shadow.
#[test]
fn glow_style() {
    let (source, list) = scene_frame(StyleId::Glow, &INPUTS[3], false);
    let glowing = list
        .cmds
        .iter()
        .any(|cmd| matches!(cmd, DrawCmd::GlyphRun { fill, stroke: Some(_), .. } if fill.a == 0));
    assert!(glowing, "the glow's strokes are drawn");
    golden("glow_style", (&source, Rotation::R0), &list);
}

/// Emphasis (V6.2, D-481): the KeywordPop input's sentences in Bold with a
/// model's plan of one `Emphasis` on "brutal" in `treatment`, at the input's
/// "after" instant (2,600 ms): "brutal" said, its chunk shown, "FOR" spoken.
fn emphasis_golden(name: &str, treatment: offcut_types::Treatment) {
    let input = &INPUTS[3];
    let case = case(input, StyleId::Bold, BTreeMap::new());
    let words = &case.transcript.words;
    let brutal = words.iter().position(|w| w.text == "brutal").unwrap() as u32;
    let item = offcut_types::PlanItem {
        id: offcut_types::EventId::new(9_200),
        kind: EventKind::Emphasis,
        anchors: offcut_types::WordRange {
            start: offcut_types::WordIdx::new(brutal),
            end: offcut_types::WordIdx::new(brutal + 1),
        },
        params: offcut_types::ItemParams::Emphasis {
            word: offcut_types::WordIdx::new(brutal),
            treatment,
            size: offcut_types::EmphasisSize::Normal,
        },
        confidence: None,
    };
    let case = model::with_model_items(case, vec![item]);
    assert_eq!(
        case.plan.items().len(),
        1,
        "{name}: the emphasis passed validation"
    );
    let scene = scenes::build_with(&case, WIDTH, false);
    let list = scene.frame_at(OutMs::new(input.at[2]));
    // What the list says before it is drawn: "BRUTAL"'s fill and the marks.
    let theme = Theme::default_for(StyleId::Bold);
    let fill = list
        .cmds
        .iter()
        .rev()
        .find_map(|cmd| {
            if let DrawCmd::GlyphRun { text, fill, .. } = cmd
                && text == "BRUTAL"
            {
                Some(*fill)
            } else {
                None
            }
        })
        .unwrap();
    let marks = list
        .cmds
        .iter()
        .filter(|cmd| matches!(cmd, DrawCmd::FillRect { color, .. } if *color == theme.accent))
        .count();
    let want = match treatment {
        offcut_types::Treatment::Colour => (theme.accent, 0),
        offcut_types::Treatment::Underline => (theme.text, 1),
        offcut_types::Treatment::Highlight => (theme.on_accent, 1),
    };
    assert_eq!((fill, marks), want, "{name}");
    golden(name, (&pattern(1080, 1920), Rotation::R0), &list);
}

/// `Colour`: "BRUTAL" in the accent after it is said.
#[test]
fn emphasis_colour() {
    emphasis_golden("emphasis_colour", offcut_types::Treatment::Colour);
}

/// `Underline`: a bar in the accent under "BRUTAL".
#[test]
fn emphasis_underline() {
    emphasis_golden("emphasis_underline", offcut_types::Treatment::Underline);
}

/// `Highlight`: "BRUTAL" in ink on a rounded fill in the accent.
#[test]
fn emphasis_highlight() {
    emphasis_golden("emphasis_highlight", offcut_types::Treatment::Highlight);
}

/// A punch word (V6.2, D-482): the KeywordPop input's sentences in Clean,
/// the default style, with a model's plan of one punch word on "brutal"
/// (colour), while it is said: alone, in capitals, at 1.9 times the style's
/// size, in ink on the pill.
#[test]
fn punch_word() {
    let input = &INPUTS[3];
    let case = case(input, StyleId::Clean, BTreeMap::new());
    let words = &case.transcript.words;
    let brutal = words.iter().position(|w| w.text == "brutal").unwrap() as u32;
    let item = offcut_types::PlanItem {
        id: offcut_types::EventId::new(9_200),
        kind: EventKind::Emphasis,
        anchors: offcut_types::WordRange {
            start: offcut_types::WordIdx::new(brutal),
            end: offcut_types::WordIdx::new(brutal + 1),
        },
        params: offcut_types::ItemParams::Emphasis {
            word: offcut_types::WordIdx::new(brutal),
            treatment: offcut_types::Treatment::Colour,
            size: offcut_types::EmphasisSize::Punch,
        },
        confidence: None,
    };
    let case = model::with_model_items(case, vec![item]);
    assert_eq!(
        case.plan.items().len(),
        1,
        "the punch word passed validation"
    );
    let scene = scenes::build_with(&case, WIDTH, false);
    let list = scene.frame_at(OutMs::new(input.at[1]));
    // The list before the pixels: one caption run, "BRUTAL", at 1.9.
    let runs: Vec<(String, f32)> = list
        .cmds
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::GlyphRun {
                text, transform, ..
            } = cmd
            {
                Some((text.clone(), transform.m[0]))
            } else {
                None
            }
        })
        .collect();
    assert_eq!(runs.len(), 1, "{runs:?}");
    assert_eq!(runs[0].0, "BRUTAL");
    // The frame's own scale (540 of 1080) goes into the run's size, not its
    // transform: the transform is the punch word's 1.9.
    assert!((runs[0].1 - 1.9).abs() < 1e-4, "{runs:?}");
    golden("punch_word", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// The KeywordPop input in `style` at `place`, with a model's plan of one
/// item on "brutal", 300 ms after it starts (its image at rest).
fn image_frame(style: StyleId, place: f32, params: offcut_types::ItemParams) -> DisplayList {
    let input = &INPUTS[3];
    let mut case = case(input, style, BTreeMap::new());
    case.edit.caption_position = offcut_types::CaptionPlacement::new(place).unwrap();
    let words = &case.transcript.words;
    let brutal = words.iter().position(|w| w.text == "brutal").unwrap();
    let start = words[brutal].start_ms.get();
    let kind = if let offcut_types::ItemParams::Emoji { .. } = params {
        EventKind::Emoji
    } else {
        EventKind::IconPop
    };
    let item = offcut_types::PlanItem {
        id: offcut_types::EventId::new(9_300),
        kind,
        anchors: offcut_types::WordRange {
            start: offcut_types::WordIdx::new(brutal as u32),
            end: offcut_types::WordIdx::new(brutal as u32 + 1),
        },
        params,
        confidence: None,
    };
    let case = model::with_model_items(case, vec![item]);
    assert_eq!(case.plan.items().len(), 1, "the item passed validation");
    let scene = scenes::build_with(&case, WIDTH, false);
    scene.frame_at(OutMs::new(start + 300))
}

/// The images of a list, and the rectangles drawn after its last glyph run.
fn images_of(list: &DisplayList) -> Vec<Rect> {
    list.cmds
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::Image { rect, .. } = cmd {
                Some(*rect)
            } else {
                None
            }
        })
        .collect()
}

/// An emoji under its word (V6.2, D-483): fire under "BRUTAL" in Bold, at
/// the Middle snap point, where there is room under the lines.
#[test]
fn emoji_under() {
    let word = offcut_types::WordIdx::new(4);
    let list = image_frame(
        StyleId::Bold,
        0.55,
        offcut_types::ItemParams::Emoji {
            word,
            emoji: offcut_types::EmojiId::Fire,
            place: offcut_types::EmojiPlace::Under,
        },
    );
    // The list before the pixels: one image, below every caption run, at
    // 1.6 times Bold's capitals (half of it at the preview's 540).
    let found = images_of(&list);
    assert_eq!(found.len(), 1);
    let lowest = list
        .cmds
        .iter()
        .filter_map(|cmd| {
            if let DrawCmd::GlyphRun { transform, .. } = cmd {
                Some(transform.m[5])
            } else {
                None
            }
        })
        .fold(f32::MIN, f32::max);
    assert!(found[0].y > lowest, "{found:?} under {lowest}");
    assert!((found[0].w - 97.75 / 2.0).abs() < 0.1, "{found:?}");
    golden("emoji_under", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// An icon on its disc (V6.2, D-483): a light bulb for "brutal" in Clean at
/// Bottom, the default placement, on a dark disc ringed in the accent in the
/// event zone (D-502, P206b; D-440 (22): the check widened from one disc to
/// the ring and the disc inside it).
#[test]
fn icon_pop() {
    let list = image_frame(
        StyleId::Clean,
        1.0,
        offcut_types::ItemParams::IconPop {
            word: offcut_types::WordIdx::new(4),
            icon: offcut_types::IconId::Lightbulb,
        },
    );
    let found = images_of(&list);
    assert_eq!(found.len(), 1);
    let mut circles = list.cmds.iter().rev().filter_map(|cmd| {
        if let DrawCmd::FillRect { rect, radius, .. } = cmd {
            Some((*rect, *radius))
        } else {
            None
        }
    });
    let (inner, inner_radius) = circles.next().unwrap();
    let (disc, radius) = circles.next().unwrap();
    assert!((radius - disc.w / 2.0).abs() < 1e-3 && (disc.w - 84.0).abs() < 1e-3);
    assert!((inner_radius - inner.w / 2.0).abs() < 1e-3 && (inner.w - 76.0).abs() < 1e-3);
    assert!((inner.x + inner.w / 2.0 - (disc.x + disc.w / 2.0)).abs() < 1e-3);
    assert!(found[0].x > inner.x && found[0].x + found[0].w < inner.x + inner.w);
    golden("icon_pop", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// The hook (V6.2, D-484): `text` with its word `accent` the accent, in
/// Clean, at 1,000 ms (at rest), over the KeywordPop input's video. While the
/// hook is shown a scene draws its video and the hook alone, the hook as
/// `hook_title::draw` adds it scaled to the canvas: `offcut-scene`'s
/// `hook_title.rs` proves that frame equal to this list at 540 wide. (The
/// list is made here, not by a scene, as a hook plan's text is a `Label`,
/// which this crate's tests cannot build without a new dependency.)
fn hook_golden(name: &str, text: &str, accent: u8, lines: usize) {
    use offcut_render::scene::events::hook_title;
    let input = &INPUTS[3];
    let case = case(input, StyleId::Clean, BTreeMap::new());
    let scene = scenes::build_with(&case, WIDTH, false);
    let t = OutMs::new(1_000);
    let theme = Theme::default_for(StyleId::Clean);
    let track = hook_title::layout(
        text,
        accent,
        OutMs::new(case.length),
        &theme,
        &FontSet::embedded(),
    )
    .unwrap()
    .unwrap_or_else(|| panic!("{name}: the hook fits"));
    let room = offcut_render::scene::lockup::lay_out(
        text,
        usize::from(accent),
        (hook_title::room().w, hook_title::room().h),
        &FontSet::embedded(),
    )
    .unwrap()
    .unwrap();
    assert_eq!(room.lines.len(), lines, "{name}");
    let mut cmds = vec![scene.frame_at(t).cmds[0].clone()];
    let mut hook = Vec::new();
    hook_title::draw(&track, t, &mut hook);
    for cmd in &mut hook {
        cmd.scale(WIDTH as f32 / 1080.0);
    }
    cmds.extend(hook);
    golden(
        name,
        (&pattern(1080, 1920), Rotation::R0),
        &DisplayList { cmds },
    );
}

/// Two short words, the second the accent.
#[test]
fn hook_short() {
    hook_golden("hook_short", "Stop scrolling", 1, 2);
}

/// Eight words, 43 characters, in three lines.
#[test]
fn hook_long() {
    hook_golden(
        "hook_long",
        "The one thing nobody tells you about saving",
        3,
        3,
    );
}

/// V6.6b (P298): a kind of the look in Clean, all of its card shown (300 ms
/// after its last word). Before the pixels: the list takes the renderer's
/// old path (it holds one video and nothing layered).
fn look_golden(name: &str, input: &look::LookInput) {
    let case = look::look_case(input, StyleId::Clean);
    let scene = scenes::build_with(&case, WIDTH, false);
    let list = scene.frame_at(OutMs::new(look::instants(&case, input)[1]));
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Simple),
        "{name}: the old path"
    );
    golden(name, (&pattern(1080, 1920), Rotation::R0), &list);
}

/// `list_builder`: "3 reasons" and its three rows on the card, the third
/// said last and at full strength, the two before it at 70%.
#[test]
fn list_builder() {
    look_golden("list_builder", &look::LIST_BUILDER);
}

/// `number_moment`: "3,000 hours" at rest after its count, "editing by
/// hand" under it.
#[test]
fn number_moment() {
    look_golden("number_moment", &look::NUMBER_MOMENT);
}

/// `number_moment_bar`: "of viewers stay", the track filled to 72% in the
/// accent, "72%" at its end.
#[test]
fn number_moment_bar() {
    look_golden("number_moment_bar", &look::NUMBER_MOMENT_BAR);
}

/// `quote_card`: the mark in the accent, and "The work only pays when you
/// keep showing up" beside it, as it was said.
#[test]
fn quote_card() {
    look_golden("quote_card", &look::QUOTE_CARD);
}

/// V6.6b (P301): two sides compared, each with its number over its bar.
#[test]
fn versus() {
    look_golden("versus", &look::VERSUS);
}

/// V6.6b (P317): `definition_card`: "Batching" over its accent underline,
/// "Doing every edit of one kind at once" under it.
#[test]
fn definition_card() {
    look_golden("definition_card", &look::DEFINITION_CARD);
}

/// V6.6b (P318): `step_tracker`: three numbered dots on a line, the
/// accent grown to the step said last, its label "Post" under the row.
#[test]
fn step_tracker() {
    look_golden("step_tracker", &look::STEP_TRACKER);
}

/// V6.6b (P319): `timeline`: three points down a line grown to the last,
/// "Autumn: came back" at full strength, the two before it at 70%.
#[test]
fn timeline() {
    look_golden("timeline", &look::TIMELINE);
}

/// V6.6b (P320): `checklist`: three rows, each box filled in the accent
/// with its tick, the labels beside them.
#[test]
fn checklist() {
    look_golden("checklist", &look::CHECKLIST);
}

/// V6.6b (P316, D-688): `end_card`: the last picture dimmed by a quarter,
/// and "Follow for more" on its card low in the safe area, at rest in the
/// hold that ends the short. The old path too: one video, nothing layered.
#[test]
fn end_card() {
    let case = look::look_case(&look::END_CARD, StyleId::Clean);
    let scene = look::build_held(&case, WIDTH, false);
    let list = scene.frame_at(OutMs::new(case.length + 1_000));
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Simple),
        "the old path"
    );
    golden("end_card", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// V6.6b (P321e, D-712, D-713): `kinetic_moment`: the picture under the ink
/// at 72%, and "nobody", "tells you this", "part" in the heavy face, each line
/// 0.80 of the width (300 lp at most), the key words in the accent, at rest.
/// The old path: one video, nothing layered.
#[test]
fn kinetic_moment() {
    look_golden("kinetic_moment", &look::KINETIC_MOMENT);
}

/// V6.6b (P321e, D-714): every frame of a text moment takes the old path:
/// its fades and its trail are fills' alphas, never a layer.
#[test]
fn every_frame_of_a_text_moment_takes_the_old_path() {
    let input = &look::KINETIC_MOMENT;
    let case = look::look_case(input, StyleId::Clean);
    let scene = scenes::build_with(&case, WIDTH, false);
    let [before, _, after] = look::instants(&case, input);
    for t in (before..=after).step_by(10) {
        let list = scene.frame_at(OutMs::new(t));
        assert_eq!(
            offcut_render::path_of(&list, (WIDTH, HEIGHT)),
            Ok(offcut_render::DrawPath::Simple),
            "at {t}"
        );
    }
}

/// V6.6b (P301, milestone M2): every list a card's case emits takes the
/// renderer's old path, not only the frame its golden shows: each frame from
/// before the card to after its fade, so its entrance, its steps, its hold
/// and its exit.
#[test]
fn every_frame_of_a_card_takes_the_old_path() {
    let inputs = [
        &look::LIST_BUILDER,
        &look::LIST_BUILDER_SIX,
        &look::NUMBER_MOMENT,
        &look::NUMBER_MOMENT_BAR,
        &look::QUOTE_CARD,
        &look::VERSUS,
    ];
    for input in inputs {
        let case = look::look_case(input, StyleId::Clean);
        let scene = scenes::build_with(&case, WIDTH, false);
        let [before, _, after] = look::instants(&case, input);
        let mut frames = 0;
        for t in (before..=after).step_by(33) {
            let list = scene.frame_at(OutMs::new(t));
            assert_eq!(
                offcut_render::path_of(&list, (WIDTH, HEIGHT)),
                Ok(offcut_render::DrawPath::Simple),
                "{} at {t}",
                input.name
            );
            frames += 1;
        }
        assert!(frames > 30, "{}: {frames} frames", input.name);
    }
}

/// V6.6b (P303, D-669): `list_builder_glass`: the list's card on glass. The
/// pattern behind it is frosted (blurred, and darkened by `GLASS_DIM`)
/// inside the card's rounded rectangle, under the panel at `GLASS_ALPHA` and
/// its light border; the text is as on the solid card. Before the pixels:
/// the list takes the renderer's second path (it holds a `Frost`).
#[test]
fn list_builder_glass() {
    let input = &look::LIST_BUILDER;
    let case = look::look_case(input, StyleId::Clean);
    let scene = scenes::build_with(&case, WIDTH, false).with_look(look::GLASS);
    let list = scene.frame_at(OutMs::new(look::instants(&case, input)[1]));
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Layered),
        "the frosted path"
    );
    golden(
        "list_builder_glass",
        (&pattern(1080, 1920), Rotation::R0),
        &list,
    );
}

/// V6.6b (P303): every list a card on glass emits is one the renderer
/// draws: the second path while the card is shown (its entrance, its steps,
/// its hold and its exit), the old path before and after it, and never a
/// list it refuses.
#[test]
fn every_frame_of_a_card_on_glass_is_a_list_the_renderer_draws() {
    let inputs = [
        &look::LIST_BUILDER,
        &look::LIST_BUILDER_SIX,
        &look::NUMBER_MOMENT,
        &look::NUMBER_MOMENT_BAR,
        &look::QUOTE_CARD,
        &look::VERSUS,
    ];
    for input in inputs {
        let case = look::look_case(input, StyleId::Clean);
        let scene = scenes::build_with(&case, WIDTH, false).with_look(look::GLASS);
        let [before, _, after] = look::instants(&case, input);
        let (mut frosted, mut plain) = (0, 0);
        for t in (before..=after).step_by(33) {
            let list = scene.frame_at(OutMs::new(t));
            let frost = |cmd: &DrawCmd| matches!(cmd, DrawCmd::Frost { .. });
            let want = if list.cmds.iter().any(frost) {
                frosted += 1;
                offcut_render::DrawPath::Layered
            } else {
                plain += 1;
                offcut_render::DrawPath::Simple
            };
            assert_eq!(
                offcut_render::path_of(&list, (WIDTH, HEIGHT)),
                Ok(want),
                "{} at {t}",
                input.name
            );
        }
        assert!(
            frosted > 30 && plain > 2,
            "{}: {frosted} and {plain} frames",
            input.name
        );
    }
}

/// The six presets (V6.6b, v6.6bimplementation D-678): the KeywordPop input
/// during its pop, the frame `offcut-scene`'s `presets.rs` holds exactly.
fn preset_golden(style: StyleId) {
    let (source, list) = scene_frame(style, &INPUTS[3], false);
    let name = format!("preset_{}", style_name(style));
    golden(&name, (&source, Rotation::R0), &list);
}

#[test]
fn preset_punch() {
    preset_golden(StyleId::Punch);
}

#[test]
fn preset_solo() {
    preset_golden(StyleId::Solo);
}

#[test]
fn preset_comic() {
    preset_golden(StyleId::Comic);
}

#[test]
fn preset_editorial() {
    preset_golden(StyleId::Editorial);
}

#[test]
fn preset_neon() {
    preset_golden(StyleId::Neon);
}

#[test]
fn preset_type() {
    preset_golden(StyleId::Type);
}

/// Silk (V6.6b, D-701 to D-706; P311h): the same frame in the eleventh
/// style, a stack page as its key word comes in.
#[test]
fn preset_silk() {
    preset_golden(StyleId::Silk);
}

/// The opening reveal (V6.6b, v6.6bimplementation D-682; TS §47.4; P312):
/// the NumberReveal input's scene, opening with the reveal, at `ms`. While
/// it lasts the list holds the frost of the whole canvas and takes the
/// renderer's second path: the picture soft and zoomed about its centre. At
/// `REVEAL_MS` the list is the scene's own, value for value, on the old path.
fn reveal_golden(name: &str, ms: u32) {
    let case = case(&INPUTS[0], StyleId::Clean, BTreeMap::new());
    let plain = scenes::build_with(&case, WIDTH, false);
    let asked = offcut_types::Look {
        progress_bar: false,
        reveal: true,
        glass: false,
    };
    let list = plain
        .clone()
        .with_reveal(asked, true)
        .frame_at(OutMs::new(ms));
    let frosted = list
        .cmds
        .iter()
        .any(|cmd| matches!(cmd, DrawCmd::Frost { .. }));
    let lasts = ms < offcut_render::scene::reveal::REVEAL_MS;
    assert_eq!(frosted, lasts, "{name}");
    let want = if lasts {
        offcut_render::DrawPath::Layered
    } else {
        assert_eq!(list, plain.frame_at(OutMs::new(ms)), "{name}");
        offcut_render::DrawPath::Simple
    };
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(want),
        "{name}"
    );
    golden(name, (&pattern(1080, 1920), Rotation::R0), &list);
}

#[test]
fn reveal_000() {
    reveal_golden("reveal_000", 0);
}

#[test]
fn reveal_250() {
    reveal_golden("reveal_250", 250);
}

#[test]
fn reveal_500() {
    reveal_golden("reveal_500", 500);
}

/// The progress bar (V6.6b, v6.6bimplementation F-2, D-673; P313): the
/// NumberReveal input's frame at its middle instant with the look's bar on:
/// the line along the safe area's top edge, filled in the accent as far as
/// the program has played, over the items. Nothing else differs.
#[test]
fn progress_bar() {
    let input = &INPUTS[0];
    let case = case(input, StyleId::Clean, BTreeMap::new());
    let plain = scenes::build_with(&case, WIDTH, false);
    let bar = offcut_types::Look {
        progress_bar: true,
        reveal: false,
        glass: false,
    };
    let at = OutMs::new(input.at[1]);
    let list = plain.clone().with_look(bar).frame_at(at);
    assert_eq!(list.cmds.len(), plain.frame_at(at).cmds.len() + 2);
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Simple),
        "the old path"
    );
    golden("progress_bar", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// V6.6b (P310): `golden`'s work for a list that names a big emoji: the
/// renderer holds `images` (the bundle's set joined to the big emoji's, as
/// the render session hands them over for such a scene). The drawing, the
/// golden's place and the comparison are `golden`'s, line for line.
fn golden_holding(
    name: &str,
    (source, rotation): (&RgbaImage, Rotation),
    list: &DisplayList,
    images: &ImageSet,
) {
    let mut renderer = software(name, WIDTH, HEIGHT);
    renderer.set_images(images).unwrap();
    let adapter = renderer.adapter_info();
    let drawn = renderer
        .render_to_image(source, rotation, list, &FontSet::embedded())
        .unwrap();
    assert_eq!((drawn.width, drawn.height), (WIDTH, HEIGHT));

    let path = root().join("fixtures/golden").join(format!("{name}.png"));
    if std::env::var("OFFCUT_GOLDEN_UPDATE").is_ok_and(|v| v == "1") {
        write_png(&path, &drawn);
        println!(
            "wrote {} on {} ({:?})",
            path.display(),
            adapter.name,
            adapter.backend
        );
        return;
    }
    let Some(want) = read_png(&path) else {
        panic!(
            "{name}: no {}: run with OFFCUT_GOLDEN_UPDATE=1 and review the image",
            path.display()
        );
    };
    let similarity = ssim::ssim(&want, &drawn);
    println!(
        "ssim {name} = {similarity:.4} on {} ({:?})",
        adapter.name, adapter.backend
    );
    if similarity < GOLDEN_SSIM_MIN {
        let out = root().join("target/golden-out").join(format!("{name}.png"));
        write_png(&out, &drawn);
        panic!(
            "{name}: ssim {similarity:.4} < {GOLDEN_SSIM_MIN} on {}; what was drawn is in {}",
            adapter.name,
            out.display()
        );
    }
}

/// `big_emoji` (P310, D-679): the fire at its size in the event zone, over
/// the captions' sentence, 300 ms after "fire" is said. Before the pixels:
/// the list takes the renderer's old path, its picture is one of the big
/// set's, and a renderer that holds only the bundle's own set refuses the
/// list (which is why the session hands both over for such a scene).
#[test]
fn big_emoji() {
    let input = &look::BIG_EMOJI;
    let case = look::look_case(input, StyleId::Clean);
    let scene = scenes::build_with(&case, WIDTH, false);
    assert!(scene.draws_big_emoji());
    let list = scene.frame_at(OutMs::new(look::instants(&case, input)[1]));
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Simple),
        "the old path"
    );
    let big = ImageKey::of_big_emoji(EmojiId::Fire);
    let named = list
        .cmds
        .iter()
        .filter(|cmd| matches!(cmd, DrawCmd::Image { image, .. } if *image == big))
        .count();
    assert_eq!(named, 1, "the list names the big fire once");
    let source = pattern(1080, 1920);
    let mut small = software("big_emoji_small", WIDTH, HEIGHT);
    small.set_images(&ImageSet::embedded()).unwrap();
    assert!(
        small
            .render_to_image(&source, Rotation::R0, &list, &FontSet::embedded())
            .is_err(),
        "the bundle's own set does not hold the big pictures"
    );
    // The scene without the item names none, and is drawn with the bundle's set as before.
    let bare = scenes::build_with(&look::switched_off(&case), WIDTH, false);
    assert!(!bare.draws_big_emoji());
    let both = ImageSet::embedded().with(&ImageSet::embedded_big());
    golden_holding("big_emoji", (&source, Rotation::R0), &list, &both);
}

/// V6.6b (P311, TE-45): a `Cascade` glyph's layers are clipped to its word
/// (`offcut-scene`'s `kinetic.rs`); without a clip a layer is the whole
/// canvas. The clip keeps a layer small and cuts nothing: each 80 ms of the
/// KeywordPop input in `Type`, a frame with a glyph coming in is drawn as the
/// same list with those clips taken off.
#[test]
fn the_clip_of_a_cascade_glyphs_layers_cuts_nothing() {
    let input = &INPUTS[3];
    let case = case(input, StyleId::Type, BTreeMap::new());
    let scene = scenes::build_with(&case, WIDTH, false);
    let source = pattern(1080, 1920);
    let mut renderer = software("cascade_clip", WIDTH, HEIGHT);
    renderer.set_images(&ImageSet::embedded()).unwrap();
    let fonts = FontSet::embedded();
    let mut compared = 0;
    for t in (input.at[0]..=input.at[2]).step_by(80) {
        let list = scene.frame_at(OutMs::new(t));
        let mut open = list.clone();
        let mut clipped = false;
        for cmd in &mut open.cmds {
            if let DrawCmd::PushLayer { clip, .. } = cmd
                && clip.is_some()
            {
                *clip = None;
                clipped = true;
            }
        }
        if !clipped {
            continue;
        }
        compared += 1;
        let with = renderer
            .render_to_image(&source, Rotation::R0, &list, &fonts)
            .unwrap();
        let without = renderer
            .render_to_image(&source, Rotation::R0, &open, &fonts)
            .unwrap();
        // A layer over the whole canvas rounds what is under it by one step
        // of 255 at most (what the lists differ by, outside the clip); ink
        // that a clip cut would differ by far more.
        let most = with
            .data
            .iter()
            .zip(&without.data)
            .map(|(a, b)| a.abs_diff(*b))
            .max()
            .unwrap_or(0);
        assert!(most <= 1, "the frame at {t} ms differs by {most}");
    }
    assert!(compared >= 4, "{compared} frames with a glyph coming in");
}

// --- V6.6b (P323, D-684): the shape frame. Its frames hold a masked video, the
// renderer's fourth shape (`mask.rs`), drawn on the second path by a renderer
// whose mask was made ready, as the session makes it for such a scene.

/// `golden`'s work on a renderer with the mask's pass made (`ready_mask`,
/// which `new_headless` does not make). The drawing, the golden's place and
/// the comparison are `golden`'s, line for line.
fn golden_masked(name: &str, (source, rotation): (&RgbaImage, Rotation), list: &DisplayList) {
    let mut renderer = software(name, WIDTH, HEIGHT);
    renderer.set_images(&ImageSet::embedded()).unwrap();
    block_on(renderer.ready_mask());
    assert!(renderer.has_mask(), "{name}: the device refused the mask");
    let adapter = renderer.adapter_info();
    let drawn = renderer
        .render_to_image(source, rotation, list, &FontSet::embedded())
        .unwrap();
    assert_eq!((drawn.width, drawn.height), (WIDTH, HEIGHT));

    let path = root().join("fixtures/golden").join(format!("{name}.png"));
    if std::env::var("OFFCUT_GOLDEN_UPDATE").is_ok_and(|v| v == "1") {
        write_png(&path, &drawn);
        println!(
            "wrote {} on {} ({:?})",
            path.display(),
            adapter.name,
            adapter.backend
        );
        return;
    }
    let Some(want) = read_png(&path) else {
        panic!(
            "{name}: no {}: run with OFFCUT_GOLDEN_UPDATE=1 and review the image",
            path.display()
        );
    };
    let similarity = ssim::ssim(&want, &drawn);
    println!(
        "ssim {name} = {similarity:.4} on {} ({:?})",
        adapter.name, adapter.backend
    );
    if similarity < GOLDEN_SSIM_MIN {
        let out = root().join("target/golden-out").join(format!("{name}.png"));
        write_png(&out, &drawn);
        panic!(
            "{name}: ssim {similarity:.4} < {GOLDEN_SSIM_MIN} on {}; what was drawn is in {}",
            adapter.name,
            out.display()
        );
    }
}

/// Whether the list holds a video under a mask.
fn masked(list: &DisplayList) -> bool {
    let masked = |cmd: &DrawCmd| matches!(cmd, DrawCmd::Video { mask: Some(_), .. });
    list.cmds.iter().any(masked)
}

/// `shape_frame`: the speaker's aside held in a circle, at rest: the pattern
/// inside a circle of 86% of the width centred at 40% of the height, over the
/// pattern soft and dimmed, the caption over both as on any frame. Before
/// the pixels: the list takes the renderer's second path.
#[test]
fn shape_frame() {
    use offcut_render::scene::events::shape_frame::SHAPE_IN_MS;
    let case = look::look_case(&look::SHAPE_FRAME, StyleId::Clean);
    let scene = scenes::build_with(&case, WIDTH, false);
    assert!(scene.masked());
    let start = case.plan.items()[0].span.start.get();
    let list = scene.frame_at(OutMs::new(start + SHAPE_IN_MS + 300));
    assert!(masked(&list));
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Layered),
        "the masked path"
    );
    golden_masked("shape_frame", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// V6.6b (P323): every list a shape frame's case emits is one the renderer
/// draws: the second path while the video is in its shape (every
/// millisecond of the way in and of the way out, and the frames between),
/// the old path before and after it, never a list it refuses. In both
/// shapes, with the watermark and the progress bar over it, and with the
/// opening reveal before it.
#[test]
fn every_frame_of_a_shape_frame_is_a_list_the_renderer_draws() {
    use offcut_render::scene::events::shape_frame::SHAPE_IN_MS;
    let rounded = look::LookInput {
        params: || offcut_types::ItemParams::ShapeFrame {
            shape: offcut_types::ShapeId::Rounded,
        },
        ..look::SHAPE_FRAME
    };
    let everything = offcut_types::Look {
        progress_bar: true,
        reveal: true,
        glass: true,
    };
    for (input, dressed) in [
        (&look::SHAPE_FRAME, false),
        (&rounded, false),
        (&look::SHAPE_FRAME, true),
    ] {
        let case = look::look_case(input, StyleId::Clean);
        let scene = scenes::build_with(&case, WIDTH, dressed);
        let scene = if dressed {
            scene.with_look(everything).with_reveal(everything, true)
        } else {
            scene
        };
        let span = case.plan.items()[0].span;
        let (start, end) = (span.start.get(), span.end.get());
        let around = (0..start).step_by(33).chain((end..case.length).step_by(33));
        let entering = start..=start + SHAPE_IN_MS;
        let held = (start + SHAPE_IN_MS..end - SHAPE_IN_MS).step_by(33);
        let leaving = end - SHAPE_IN_MS..=end;
        let (mut in_shape, mut plain) = (0, 0);
        for t in around.chain(entering).chain(held).chain(leaving) {
            let list = scene.frame_at(OutMs::new(t));
            let frost = |cmd: &DrawCmd| matches!(cmd, DrawCmd::Frost { .. });
            let want = if masked(&list) {
                in_shape += 1;
                assert!(t > start && t < end, "{dressed} at {t}");
                offcut_render::DrawPath::Layered
            } else if list.cmds.iter().any(frost) {
                // The opening reveal's frames, before the shape.
                assert!(dressed && t < start, "{dressed} at {t}");
                offcut_render::DrawPath::Layered
            } else {
                plain += 1;
                offcut_render::DrawPath::Simple
            };
            assert_eq!(
                offcut_render::path_of(&list, (WIDTH, HEIGHT)),
                Ok(want),
                "{} ({dressed}) at {t}",
                input.name
            );
        }
        assert!(
            in_shape > 2 * SHAPE_IN_MS && plain > 2,
            "{}: {in_shape} and {plain} frames",
            input.name
        );
    }
}

/// V6.6b (P323, plan section 15.5): a frame half way into its shape is drawn
/// by a renderer with the mask, and by one whose device refused it (the
/// session then takes the shape frame out of the scene; a frame drawn before
/// that has the video in its square, unmasked): neither fails.
#[test]
fn a_frame_going_into_its_shape_is_drawn_with_the_mask_and_without_it() {
    use offcut_render::scene::events::shape_frame::SHAPE_IN_MS;
    let case = look::look_case(&look::SHAPE_FRAME, StyleId::Clean);
    let scene = scenes::build_with(&case, WIDTH, true);
    let start = case.plan.items()[0].span.start.get();
    let list = scene.frame_at(OutMs::new(start + SHAPE_IN_MS / 2));
    assert!(masked(&list));
    let (source, fonts) = (pattern(1080, 1920), FontSet::embedded());
    let name = "shape_frame_going_in";
    let mut with = software(name, WIDTH, HEIGHT);
    with.set_images(&ImageSet::embedded()).unwrap();
    block_on(with.ready_mask());
    assert!(with.has_mask());
    let drawn = with
        .render_to_image(&source, Rotation::R0, &list, &fonts)
        .unwrap();
    let mut without = software(name, WIDTH, HEIGHT);
    without.without_mask();
    without.set_images(&ImageSet::embedded()).unwrap();
    assert!(!without.has_mask());
    let square = without
        .render_to_image(&source, Rotation::R0, &list, &fonts)
        .unwrap();
    assert_eq!((drawn.width, drawn.height), (square.width, square.height));
    // The mask cuts the square's corners: the two frames differ.
    assert_ne!(drawn.data, square.data);
    // The scene the session keeps on that device draws the old path, as without the item.
    let stripped = scene.clone().without_mask();
    let plain = stripped.frame_at(OutMs::new(start + SHAPE_IN_MS / 2));
    assert_eq!(
        offcut_render::path_of(&plain, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Simple)
    );
}

// --- V6.6b (P324, D-684): the transition. One filled path over the frame, on
// the renderer's old path at every instant.

/// The circle wipe's case and the program time its word starts.
fn wipe_case() -> (scenes::Case, u32) {
    let case = look::look_case(&look::TRANSITION, StyleId::Clean);
    let at = case.plan.items()[0].span.start.get();
    (case, at)
}

/// `transition`: the circle wipe 110 ms before its word: a disc in the accent
/// colour about the canvas' centre, half way to the corners, over the
/// picture and the caption.
#[test]
fn transition() {
    let (case, at) = wipe_case();
    let scene = scenes::build_with(&case, WIDTH, false);
    let list = scene.frame_at(OutMs::new(at - 110));
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Simple),
        "the old path"
    );
    golden("transition", (&pattern(1080, 1920), Rotation::R0), &list);
}

/// `transition_out`: the same wipe 110 ms after its word: the colour leaves
/// by the corners, the picture back inside a hole about the centre (the
/// path's second contour, wound the other way).
#[test]
fn transition_out() {
    let (case, at) = wipe_case();
    let scene = scenes::build_with(&case, WIDTH, false);
    let list = scene.frame_at(OutMs::new(at + 110));
    assert_eq!(
        offcut_render::path_of(&list, (WIDTH, HEIGHT)),
        Ok(offcut_render::DrawPath::Simple),
        "the old path"
    );
    golden(
        "transition_out",
        (&pattern(1080, 1920), Rotation::R0),
        &list,
    );
}

/// V6.6b (P324, milestone M9): every list a transition's case emits takes
/// the renderer's old path: each millisecond from before the wipe to after
/// it, for both wipes, with the watermark and the progress bar.
#[test]
fn every_frame_of_a_transition_takes_the_old_path() {
    let diagonal = look::LookInput {
        params: || offcut_types::ItemParams::Transition {
            at: offcut_types::WordIdx::new(9),
            kind: offcut_types::TransitionId::DiagonalWipe,
        },
        ..look::TRANSITION
    };
    let bar = offcut_types::Look {
        progress_bar: true,
        reveal: false,
        glass: false,
    };
    for input in [&look::TRANSITION, &diagonal] {
        let case = look::look_case(input, StyleId::Clean);
        let at = case.plan.items()[0].span.start.get();
        let scene = scenes::build_with(&case, WIDTH, true).with_look(bar);
        let mut wiped = 0;
        for t in at - 260..=at + 260 {
            let list = scene.frame_at(OutMs::new(t));
            let fills = |cmd: &&DrawCmd| matches!(cmd, DrawCmd::FillPath { .. });
            wiped += u32::from(list.cmds.iter().filter(fills).count() > 0);
            assert_eq!(
                offcut_render::path_of(&list, (WIDTH, HEIGHT)),
                Ok(offcut_render::DrawPath::Simple),
                "{} at {t}",
                input.name
            );
        }
        assert!(wiped >= 399, "{}: {wiped} frames with the wipe", input.name);
    }
}
