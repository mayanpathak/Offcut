//! V6.10 P548 (v6.10implementation §10.1): the names of the brand form's
//! five fonts, each written in its own face, as the form shows them:
//! `web/src/ui/assets/brand/<name>.png`, white on nothing, at twice the size
//! they are shown. A page loads no caption font, so the names are pictures.
//! Run once by hand (`cargo test -p offcut-render --test brand_words --
//! --ignored`); it writes the five files and checks nothing but their size.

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

use std::collections::BTreeMap;
use std::fs::File;
use std::future::Future;
use std::io::BufWriter;
use std::path::PathBuf;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use offcut_render::Renderer;
use offcut_render::RgbaImage;
use offcut_render::scene::brand::{BrandFont, build, fonts, theme};
use offcut_render::scene::{Affine, DisplayList, DrawCmd, Rect, Rgba, Scene, SceneInput};
use offcut_types::{
    BitsPerSec, ClipInfo, DurMs, ExportProfile, Hz, Orientation, OutMs, ProfileKind, Px, Rotation,
    StyleId, TimeMap,
};

const WIDTH: u32 = 540;
const HEIGHT: u32 = 960;
/// The letters' size, and the picture's height with the line the letters
/// stand on, all at twice what the form shows.
const SIZE: f32 = 36.0;
const TALL: u32 = 48;
const LINE: f32 = 35.0;
const MAX_BYTES: u64 = 6_000;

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

/// A short in which `name` is said, in `font`.
fn scene(name: &str, font: Option<BrandFont>) -> (Scene, u32) {
    let said = [format!("{name} is said here.")];
    let said: Vec<&str> = said.iter().map(String::as_str).collect();
    let case = scenes::written("word", &said, BTreeMap::new(), |_, _| ());
    let scene = build(SceneInput {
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
        theme: &theme(StyleId::Clean, None, None),
        fonts: &fonts(font),
    });
    (scene.unwrap(), case.length)
}

/// The word `name` as the scene lays it out, alone, white on black, `SIZE` high.
fn word(scene: &Scene, length: u32, name: &str) -> DisplayList {
    // A list begins with its video; the ground covers it.
    let video = scene.frame_at(OutMs::new(0)).cmds.swap_remove(0);
    let run = (0..length)
        .step_by(50)
        .flat_map(|t| scene.frame_at(OutMs::new(t)).cmds)
        .find(|cmd| matches!(cmd, DrawCmd::GlyphRun { text, .. } if text.trim() == name));
    let Some(DrawCmd::GlyphRun {
        font, size, glyphs, ..
    }) = run
    else {
        panic!("{name} is not drawn as one word");
    };
    let white = Rgba::opaque([255, 255, 255]);
    let k = SIZE / size;
    let ground = DrawCmd::FillRect {
        rect: Rect {
            x: 0.0,
            y: 0.0,
            w: 540.0,
            h: 960.0,
        },
        radius: 0.0,
        color: Rgba::opaque([0, 0, 0]),
    };
    let letters = DrawCmd::GlyphRun {
        font,
        size,
        glyphs,
        fill: white,
        stroke: None,
        transform: Affine {
            m: [k, 0.0, 0.0, k, 20.0, LINE],
        },
        text: name.to_owned(),
    };
    DisplayList {
        cmds: vec![video, ground, letters],
    }
}

/// White with the picture's brightness as its alpha, cut to the letters' width.
fn cut(drawn: &RgbaImage) -> RgbaImage {
    let at = |x: u32, y: u32| drawn.data[((y * drawn.width + x) * 4) as usize];
    let filled = |x: &u32| (0..TALL).any(|y| at(*x, y) > 8);
    let left = (0..drawn.width).find(filled).unwrap();
    let right = (0..drawn.width).rev().find(filled).unwrap();
    let mut data = Vec::new();
    for y in 0..TALL {
        for x in left..=right {
            data.extend_from_slice(&[255, 255, 255, at(x, y)]);
        }
    }
    RgbaImage {
        width: right - left + 1,
        height: TALL,
        data,
    }
}

#[test]
#[ignore = "writes the form's five pictures; run once by hand"]
fn the_forms_five_font_names() {
    let mut renderer = block_on(Renderer::new_headless(Px::new(WIDTH), Px::new(HEIGHT))).unwrap();
    let video = RgbaImage {
        width: 1080,
        height: 1920,
        data: vec![0; 1080 * 1920 * 4],
    };
    for (name, font) in [
        ("Modern", None),
        ("Heavy", Some(BrandFont::Heavy)),
        ("Narrow", Some(BrandFont::Narrow)),
        ("Comic", Some(BrandFont::Comic)),
        ("Slanted", Some(BrandFont::Slanted)),
    ] {
        let (scene, length) = scene(name, font);
        let list = word(&scene, length, name);
        let drawn = renderer
            .render_to_image(&video, Rotation::R0, &list, scene.fonts())
            .unwrap();
        let picture = cut(&drawn);
        let path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../web/src/ui/assets/brand")
            .join(format!("{}.png", name.to_lowercase()));
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let mut encoder = png::Encoder::new(
            BufWriter::new(File::create(&path).unwrap()),
            picture.width,
            picture.height,
        );
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::High);
        let mut writer = encoder.write_header().unwrap();
        writer.write_image_data(&picture.data).unwrap();
        writer.finish().unwrap();
        let bytes = std::fs::metadata(&path).unwrap().len();
        println!("{name}: {} x {TALL}, {bytes} bytes", picture.width);
        assert!(bytes < MAX_BYTES, "{name}: {bytes} bytes");
    }
}
