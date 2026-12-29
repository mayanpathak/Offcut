//! V6.11 (v6.11implementation D-1196, §6.7; P598): letters behind a person,
//! on a software adapter. The person is drawn here, a head on shoulders, and
//! so is their cutout, smaller than the picture. Inside the box the overlay
//! is hidden where the cutout says "person", outside it never; a half hidden
//! edge keeps its colour; the picture's crop, its rotation and a frost change
//! nothing of that. With nothing to hide every list is the frame it was
//! before, before the pass is made, after it, and after a hidden frame: a
//! plain, a frosted, a split and a masked one. A device that refuses the pass
//! hides nothing. Three goldens; `OFFCUT_GOLDEN_UPDATE=1` writes one that
//! does not exist yet.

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

use offcut_render::check::CANVAS;
use offcut_render::scene::events::hook_title;
use offcut_render::scene::{
    CropRect, DisplayList, DrawCmd, FontSet, ImageSet, PathEl, Rect, Rgba, Theme, VideoSlot,
};
use offcut_render::{Hide, RenderError, Renderer, RgbaImage};
use offcut_types::{OutMs, Px, Rotation, StyleId};

/// As `golden_frames.rs`: the least similarity a frame may have to its golden.
const GOLDEN_SSIM_MIN: f64 = 0.98;
const WIDTH: u32 = CANVAS.0;
const HEIGHT: u32 = CANVAS.1;
/// The picture as it is shown, and its cutout.
const SHOWN: (u32, u32) = (1080, 1920);
const CUTOUT: (u32, u32) = (360, 640);
const WHITE: Rgba = Rgba {
    r: 255,
    g: 255,
    b: 255,
    a: 255,
};
const PANEL: Rgba = Rgba {
    r: 16,
    g: 16,
    b: 20,
    a: 209,
};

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
    let mut writer = encoder.write_header().unwrap();
    writer.write_image_data(&image.data).unwrap();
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

fn golden(name: &str, drawn: &RgbaImage) {
    assert_eq!((drawn.width, drawn.height), (WIDTH, HEIGHT));
    let path = root().join("fixtures/golden").join(format!("{name}.png"));
    let update = std::env::var("OFFCUT_GOLDEN_UPDATE").is_ok_and(|v| v == "1");
    if update && read_png(&path).is_none() {
        write_png(&path, drawn);
        println!("wrote {}", path.display());
        return;
    }
    let want = read_png(&path).unwrap_or_else(|| {
        panic!("{name}: no golden: run with OFFCUT_GOLDEN_UPDATE=1 and review the image")
    });
    let similarity = ssim::ssim(&want, drawn);
    println!("ssim {name} = {similarity:.4}");
    if similarity < GOLDEN_SSIM_MIN {
        let out = root().join("target/golden-out").join(format!("{name}.png"));
        write_png(&out, drawn);
        panic!("{name}: ssim {similarity:.4}; drawn: {}", out.display());
    }
}

/// A renderer as every golden's; the pass is not made yet.
fn software() -> Renderer {
    let mut renderer = block_on(Renderer::new_headless(Px::new(WIDTH), Px::new(HEIGHT))).unwrap();
    renderer.set_images(&ImageSet::embedded()).unwrap();
    block_on(renderer.ready_mask());
    renderer
}

fn hiding() -> Renderer {
    let mut renderer = software();
    assert!(renderer.behind_pending() && !renderer.has_behind());
    block_on(renderer.ready_behind());
    assert!(!renderer.behind_pending() && renderer.has_behind());
    renderer
}

// ── The drawn person ────────────────────────────────────────────────────────

/// How much of the person is at a share of the picture: 1 inside, 0 outside,
/// soft over `soft` between.
fn person((u, v): (f32, f32), soft: f32) -> f32 {
    let ellipse = |cx: f32, cy: f32, rx: f32, ry: f32| {
        let from = (((u - cx) / rx).powi(2) + ((v - cy) / ry).powi(2)).sqrt();
        ((1.0 - from) * ry / soft + 0.5).clamp(0.0, 1.0)
    };
    ellipse(0.5, 0.42, 0.17, 0.12).max(ellipse(0.5, 0.86, 0.42, 0.28))
}

/// The person before a light wall, as they are shown.
fn picture() -> RgbaImage {
    let mut data = Vec::new();
    for y in 0..SHOWN.1 {
        for x in 0..SHOWN.0 {
            let at = (x as f32 / SHOWN.0 as f32, y as f32 / SHOWN.1 as f32);
            let is = person(at, 0.002);
            let wall = [
                205.0 - 40.0 * at.1,
                196.0 - 40.0 * at.1,
                180.0 - 30.0 * at.0,
            ];
            let body = if at.1 < 0.54 {
                [150.0, 104.0, 82.0]
            } else {
                [44.0, 70.0, 104.0]
            };
            data.extend((0..3).map(|c| (wall[c] * (1.0 - is) + body[c] * is) as u8));
            data.push(255);
        }
    }
    RgbaImage {
        width: SHOWN.0,
        height: SHOWN.1,
        data,
    }
}

/// `picture` as a phone stores it: a quarter turn back, shown by `R90`.
fn stored_turned(shown: &RgbaImage) -> RgbaImage {
    let (width, height) = (shown.height, shown.width);
    let mut data = vec![0; shown.data.len()];
    for y in 0..shown.height {
        for x in 0..shown.width {
            let from = ((y * shown.width + x) * 4) as usize;
            let to = (((height - 1 - x) * width + y) * 4) as usize;
            data[to..to + 4].copy_from_slice(&shown.data[from..from + 4]);
        }
    }
    RgbaImage {
        width,
        height,
        data,
    }
}

fn cutout() -> Vec<u8> {
    let at = |x: u32, y: u32| {
        let (u, v) = (x as f32 + 0.5, y as f32 + 0.5);
        person((u / CUTOUT.0 as f32, v / CUTOUT.1 as f32), 0.006)
    };
    (0..CUTOUT.1)
        .flat_map(|y| (0..CUTOUT.0).map(move |x| (at(x, y) * 255.0) as u8))
        .collect()
}

/// A cutout of the picture's left half, sharp at its middle.
fn left_half(value: u8) -> Vec<u8> {
    (0..CUTOUT.0 * CUTOUT.1)
        .map(|i| {
            if i % CUTOUT.0 < CUTOUT.0 / 2 {
                value
            } else {
                0
            }
        })
        .collect()
}

fn hide(cutout: &[u8], within: Rect) -> Option<Hide<'_>> {
    Some(Hide {
        cutout,
        size: CUTOUT,
        shown: SHOWN,
        within,
    })
}

// ── The lists ───────────────────────────────────────────────────────────────

fn rect(x: f32, y: f32, w: f32, h: f32) -> Rect {
    Rect { x, y, w, h }
}

fn canvas() -> Rect {
    rect(0.0, 0.0, WIDTH as f32, HEIGHT as f32)
}

fn part(x: f32, y: f32, w: f32, h: f32) -> CropRect {
    CropRect { x, y, w, h }
}

fn whole() -> CropRect {
    part(0.0, 0.0, SHOWN.0 as f32, SHOWN.1 as f32)
}

fn video(src: CropRect, dst: Rect, mask: Option<Vec<PathEl>>) -> DrawCmd {
    DrawCmd::Video {
        slot: VideoSlot::Main,
        src,
        dst,
        opacity: 1.0,
        mask,
    }
}

fn block(rect: Rect, color: Rgba) -> DrawCmd {
    DrawCmd::FillRect {
        rect,
        radius: 0.0,
        color,
    }
}

fn fill() -> DrawCmd {
    DrawCmd::Backdrop {
        src: whole(),
        blur: true,
        plain: PANEL,
    }
}

fn frost(dst: Rect, plain: Rgba) -> DrawCmd {
    DrawCmd::Frost {
        rect: dst,
        radius: 0.0,
        opacity: 1.0,
        dim: 0.0,
        plain,
    }
}

fn list(cmds: Vec<DrawCmd>) -> DisplayList {
    DisplayList { cmds }
}

/// The product's own title, `down` logical pixels lower than it stands.
fn title(text: &str, accent: u8, down: f32) -> (Vec<DrawCmd>, Rect) {
    let mut track = hook_title::layout(
        text,
        accent,
        OutMs::new(20_000),
        &Theme::default_for(StyleId::Clean),
        &FontSet::embedded(),
    )
    .unwrap()
    .unwrap();
    for piece in &mut track.pieces {
        piece.baseline += down;
    }
    track.centre.1 += down;
    let mut cmds = Vec::new();
    hook_title::draw(&track, OutMs::new(1_000), &mut cmds);
    for cmd in &mut cmds {
        cmd.scale(WIDTH as f32 / 1080.0);
    }
    let top = (hook_title::room().y + down) / 2.0;
    (cmds, rect(0.0, top, WIDTH as f32, 320.0))
}

fn draw(
    renderer: &mut Renderer,
    (source, rotation): (&RgbaImage, Rotation),
    list: &DisplayList,
    hidden: Option<Hide<'_>>,
) -> RgbaImage {
    renderer.hide_next(hidden).unwrap();
    let drawn = renderer
        .render_to_image(source, rotation, list, &FontSet::embedded())
        .unwrap();
    renderer.hide_next(None).unwrap();
    drawn
}

fn pixel(image: &RgbaImage, x: u32, y: u32) -> [u8; 3] {
    let at = ((y * image.width + x) * 4) as usize;
    [image.data[at], image.data[at + 1], image.data[at + 2]]
}

/// The same frame. Two draws of one list by one renderer, without any of this
/// file's pass, were seen to differ in 3 of 2 million bytes, by 1, while other
/// tests drew beside them (P598): so much the software adapter rounds.
fn same(a: &RgbaImage, b: &RgbaImage) -> bool {
    let apart = a.data.iter().zip(&b.data).filter(|(a, b)| a != b);
    a.data.len() == b.data.len()
        && apart.clone().count() <= 20
        && apart.clone().all(|(a, b)| a.abs_diff(*b) <= 1)
}

fn near(a: [u8; 3], b: [u8; 3], most: u8) -> bool {
    a.iter().zip(b).all(|(a, b)| a.abs_diff(b) <= most)
}

/// One of each kind of list the renderer draws.
fn every_kind() -> Vec<(&'static str, DisplayList)> {
    let bar = || block(rect(60.0, 700.0, 420.0, 40.0), WHITE);
    let diamond = vec![
        PathEl::MoveTo(270.0, 152.0),
        PathEl::LineTo(502.0, 384.0),
        PathEl::LineTo(270.0, 616.0),
        PathEl::LineTo(38.0, 384.0),
        PathEl::Close,
    ];
    let square = part(0.0, 420.0, 1080.0, 1080.0);
    let mut plain = vec![video(whole(), canvas(), None)];
    plain.extend(title("Stop scrolling right now", 1, 200.0).0);
    vec![
        ("plain", list(plain)),
        ("bare", list(vec![video(whole(), canvas(), None)])),
        (
            "frosted",
            list(vec![
                video(whole(), canvas(), None),
                frost(rect(60.0, 300.0, 420.0, 200.0), PANEL),
                bar(),
            ]),
        ),
        (
            "split",
            list(vec![
                fill(),
                video(
                    part(0.0, 300.0, 1080.0, 600.0),
                    rect(0.0, 120.0, 540.0, 300.0),
                    None,
                ),
                video(
                    part(0.0, 900.0, 1080.0, 600.0),
                    rect(0.0, 560.0, 540.0, 300.0),
                    None,
                ),
                bar(),
            ]),
        ),
        (
            "masked",
            list(vec![
                fill(),
                video(square, rect(38.0, 152.0, 464.0, 464.0), Some(diamond)),
                bar(),
            ]),
        ),
    ]
}

// ── The tests ───────────────────────────────────────────────────────────────

#[test]
fn with_nothing_to_hide_every_list_is_the_frame_it_was_also_after_a_hidden_frame() {
    let source = picture();
    let upright = (&source, Rotation::R0);
    let mut before = software();
    let was: Vec<_> = every_kind()
        .iter()
        .map(|(_, list)| draw(&mut before, upright, list, None))
        .collect();
    let mut renderer = hiding();
    let person = cutout();
    let hidden = every_kind().remove(0).1;
    for ((name, list), was) in every_kind().iter().zip(&was) {
        assert!(
            same(&draw(&mut renderer, upright, list, None), was),
            "{name}: the pass made"
        );
        let behind = draw(&mut renderer, upright, &hidden, hide(&person, canvas()));
        assert!(
            !same(&behind, &draw(&mut before, upright, &hidden, None)),
            "{name}: not hidden"
        );
        assert!(
            same(&draw(&mut renderer, upright, list, None), was),
            "{name}: after a hidden frame"
        );
    }
}

#[test]
fn the_overlay_is_hidden_where_the_person_is_and_only_inside_the_box() {
    let source = picture();
    let upright = (&source, Rotation::R0);
    let mut renderer = hiding();
    let card = list(vec![
        video(whole(), canvas(), None),
        block(rect(20.0, 40.0, 500.0, 400.0), WHITE),
    ]);
    let bare = draw(
        &mut renderer,
        upright,
        &list(vec![video(whole(), canvas(), None)]),
        None,
    );
    let left = left_half(255);
    let within = rect(0.0, 100.0, 540.0, 200.0);
    let drawn = draw(&mut renderer, upright, &card, hide(&left, within));
    for y in [101, 200, 298] {
        assert_eq!(
            pixel(&drawn, 100, y),
            pixel(&bare, 100, y),
            "the person at row {y}"
        );
        assert_eq!(pixel(&drawn, 400, y), [255; 3], "nobody at row {y}");
    }
    for y in [60, 98, 301, 400] {
        assert_eq!(pixel(&drawn, 100, y), [255; 3], "outside the box, row {y}");
    }
}

#[test]
fn a_half_hidden_letter_keeps_its_colour() {
    // White over white: any darker value is a fringe around the hair.
    let source = RgbaImage {
        width: SHOWN.0,
        height: SHOWN.1,
        data: vec![255; (SHOWN.0 * SHOWN.1 * 4) as usize],
    };
    let mut renderer = hiding();
    let card = |alpha: u8| {
        list(vec![
            video(whole(), canvas(), None),
            block(canvas(), WHITE.with_alpha(alpha)),
        ])
    };
    let half = left_half(128);
    for alpha in [255, 120] {
        let drawn = draw(
            &mut renderer,
            (&source, Rotation::R0),
            &card(alpha),
            hide(&half, canvas()),
        );
        assert!(
            near(pixel(&drawn, 100, 500), [255; 3], 1),
            "{:?}",
            pixel(&drawn, 100, 500)
        );
    }
    // And half of it is really gone: white over black.
    let black = RgbaImage {
        data: [0, 0, 0, 255].repeat((SHOWN.0 * SHOWN.1) as usize),
        ..source
    };
    let drawn = draw(
        &mut renderer,
        (&black, Rotation::R0),
        &card(255),
        hide(&half, canvas()),
    );
    assert!(
        near(pixel(&drawn, 100, 500), [127; 3], 1),
        "{:?}",
        pixel(&drawn, 100, 500)
    );
}

#[test]
fn the_cutout_goes_through_the_pictures_crop_and_not_through_its_rotation() {
    let source = picture();
    let mut renderer = hiding();
    let left = left_half(255);
    // The right two thirds of the picture: its middle is a quarter in.
    let near_ = part(360.0, 400.0, 720.0, 1280.0);
    let card = list(vec![video(near_, canvas(), None), block(canvas(), WHITE)]);
    let edge = |drawn: &RgbaImage| (0..WIDTH).find(|&x| pixel(drawn, x, 480) == [255; 3]);
    let upright = draw(
        &mut renderer,
        (&source, Rotation::R0),
        &card,
        hide(&left, canvas()),
    );
    let at = edge(&upright).unwrap();
    assert!((134..=138).contains(&at), "the middle is at {at}");
    let turned = stored_turned(&source);
    let drawn = draw(
        &mut renderer,
        (&turned, Rotation::R90),
        &card,
        hide(&left, canvas()),
    );
    assert_eq!(edge(&drawn), Some(at));
    assert!(near(pixel(&drawn, 60, 300), pixel(&upright, 60, 300), 2));
}

#[test]
fn what_cannot_be_hidden_is_an_error_and_hides_nothing() {
    let source = picture();
    let upright = (&source, Rotation::R0);
    let list = every_kind().remove(0).1;
    let person = cutout();
    let mut renderer = software();
    let was = draw(&mut renderer, upright, &list, None);
    let mut refused = software();
    refused.without_behind();
    assert!(!refused.behind_pending() && !refused.has_behind());
    let mut ready = hiding();
    let short = person.split_last().unwrap().1;
    for (name, renderer, cutout) in [
        ("not made", &mut renderer, person.as_slice()),
        ("refused", &mut refused, person.as_slice()),
        ("too short", &mut ready, short),
    ] {
        assert_eq!(
            renderer.hide_next(hide(cutout, canvas())),
            Err(RenderError::Overlay),
            "{name}"
        );
        let drawn = renderer
            .render_to_image(&source, Rotation::R0, &list, &FontSet::embedded())
            .unwrap();
        assert!(same(&drawn, &was), "{name}");
    }
}

#[test]
fn another_size_of_the_output_or_of_the_cutout_is_followed() {
    let source = picture();
    let upright = (&source, Rotation::R0);
    let mut renderer = hiding();
    let left = left_half(255);
    let card = |w: f32, h: f32| {
        list(vec![
            video(whole(), rect(0.0, 0.0, w, h), None),
            block(rect(0.0, 0.0, w, h), WHITE),
        ])
    };
    draw(
        &mut renderer,
        upright,
        &card(540.0, 960.0),
        hide(&left, canvas()),
    );
    renderer.resize(Px::new(270), Px::new(480)).unwrap();
    let within = rect(0.0, 0.0, 270.0, 480.0);
    let small = Hide {
        cutout: &[255, 0],
        size: (2, 1),
        shown: SHOWN,
        within,
    };
    let drawn = draw(&mut renderer, upright, &card(270.0, 480.0), Some(small));
    assert_eq!((drawn.width, drawn.height), (270, 480));
    assert_ne!(pixel(&drawn, 20, 200), [255; 3]);
    assert_eq!(pixel(&drawn, 250, 200), [255; 3]);
}

/// A title of two lines behind the head.
#[test]
fn behind_title() {
    let (cmds, within) = title("Stop scrolling right now", 1, 230.0);
    let mut all = vec![video(whole(), canvas(), None)];
    all.extend(cmds);
    let (source, person) = (picture(), cutout());
    let drawn = draw(
        &mut hiding(),
        (&source, Rotation::R0),
        &list(all),
        hide(&person, within),
    );
    golden("behind_title", &drawn);
}

/// The same while the opening's blur is over the picture: the letters are
/// hidden by the sharp cutout, and nothing else is.
#[test]
fn behind_frosted() {
    let (cmds, within) = title("Stop scrolling right now", 1, 230.0);
    let mut all = vec![
        video(whole(), canvas(), None),
        frost(canvas(), PANEL.with_alpha(0)),
    ];
    all.extend(cmds);
    let (source, person) = (picture(), cutout());
    let drawn = draw(
        &mut hiding(),
        (&source, Rotation::R0),
        &list(all),
        hide(&person, within),
    );
    golden("behind_frosted", &drawn);
}

/// A turned recording, a little nearer, under a long title.
#[test]
fn behind_turned() {
    let (cmds, within) = title("The one thing nobody tells you", 3, 170.0);
    let mut all = vec![video(part(90.0, 160.0, 900.0, 1600.0), canvas(), None)];
    all.extend(cmds);
    let (source, person) = (stored_turned(&picture()), cutout());
    let drawn = draw(
        &mut hiding(),
        (&source, Rotation::R90),
        &list(all),
        hide(&person, within),
    );
    golden("behind_turned", &drawn);
}
