//! V6.10 (v6.10implementation D-1106, DC-86; Prompt 535): a picture never
//! vanishes. vello keeps one atlas and uploads a picture only while it is
//! marked dirty; a render with no text and no picture frees the atlas while
//! the pictures stay marked as uploaded, and the next frame drew them clear,
//! with no error, for the rest of the session. Here: on one renderer, a
//! frame with a picture, a frame of shapes only, and the first again, pixel
//! for pixel; the same with a new mask (`render_mask`) in the middle, whose
//! own frame holds the picture; all of it twice, so that a second loss is
//! seen; and a wipe's one colour over the whole frame.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::future::Future;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

use offcut_render::scene::{
    CropRect, DisplayList, DrawCmd, FontSet, ImageKey, ImageSet, PathEl, Rect, Rgba, VideoSlot,
};
use offcut_render::{Renderer, RgbaImage};
use offcut_types::{Px, Rotation};

const WIDTH: u32 = 540;
const HEIGHT: u32 = 960;
/// Where the picture stands: over the video, outside every other shape.
const PICTURE: Rect = Rect {
    x: 40.0,
    y: 600.0,
    w: 160.0,
    h: 160.0,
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

/// A renderer that holds the bundle's pictures and draws masks.
fn renderer() -> Renderer {
    let mut renderer = block_on(Renderer::new_headless(Px::new(WIDTH), Px::new(HEIGHT)))
        .unwrap_or_else(|error| panic!("no software adapter: {error}"));
    assert_eq!(renderer.adapter_info().device_type, wgpu::DeviceType::Cpu);
    renderer.set_images(&ImageSet::embedded()).unwrap();
    block_on(renderer.ready_mask());
    assert!(renderer.has_mask(), "the device refused the mask");
    renderer
}

fn draw(renderer: &mut Renderer, list: &DisplayList) -> RgbaImage {
    let source = RgbaImage {
        width: WIDTH,
        height: HEIGHT,
        data: [40, 60, 80, 255].repeat((WIDTH * HEIGHT) as usize),
    };
    renderer
        .render_to_image(&source, Rotation::R0, list, &FontSet::embedded())
        .unwrap()
}

fn whole() -> Rect {
    Rect {
        x: 0.0,
        y: 0.0,
        w: WIDTH as f32,
        h: HEIGHT as f32,
    }
}

fn video(mask: Option<Vec<PathEl>>) -> DrawCmd {
    DrawCmd::Video {
        slot: VideoSlot::Main,
        src: CropRect {
            x: 0.0,
            y: 0.0,
            w: WIDTH as f32,
            h: HEIGHT as f32,
        },
        dst: whole(),
        opacity: 1.0,
        mask,
    }
}

/// A square cut out of the video's upper half; each `side` is another path,
/// so the renderer draws its mask again and not the one it kept.
fn square(side: f32) -> Vec<PathEl> {
    vec![
        PathEl::MoveTo(60.0, 60.0),
        PathEl::LineTo(60.0 + side, 60.0),
        PathEl::LineTo(60.0 + side, 60.0 + side),
        PathEl::LineTo(60.0, 60.0 + side),
        PathEl::Close,
    ]
}

fn colour(rect: Rect) -> DrawCmd {
    DrawCmd::FillRect {
        rect,
        radius: 0.0,
        color: Rgba {
            r: 255,
            g: 214,
            b: 10,
            a: 255,
        },
    }
}

/// The bundle's first picture, as an emoji is drawn.
fn picture() -> DrawCmd {
    let (key, _): (ImageKey, _) = ImageSet::embedded().iter().next().unwrap();
    DrawCmd::Image {
        image: key,
        rect: PICTURE,
        opacity: 1.0,
    }
}

fn list(cmds: Vec<DrawCmd>) -> DisplayList {
    DisplayList { cmds }
}

/// How many pixels of the two frames differ.
fn differing(a: &RgbaImage, b: &RgbaImage) -> usize {
    let (a, b) = (a.data.as_chunks::<4>().0, b.data.as_chunks::<4>().0);
    a.iter().zip(b).filter(|(a, b)| a != b).count()
}

/// Fails with the number of pixels that differ: a whole frame is no message.
fn same(want: &RgbaImage, got: &RgbaImage, what: &str) {
    assert_eq!((want.width, want.height), (got.width, got.height), "{what}");
    let differ = differing(want, got);
    assert_eq!(differ, 0, "{what}: {differ} pixels differ");
}

/// The first frame shows the picture at all: else every comparison is empty.
fn shows_the_picture(frame: &RgbaImage, without: &RgbaImage) {
    let differ = differing(frame, without);
    assert!(differ > 1_000, "the picture is not in the first frame");
}

#[test]
fn a_picture_is_there_again_after_a_frame_of_shapes_only() {
    let mut r = renderer();
    let with = list(vec![video(None), picture()]);
    // A wipe with no caption on screen, then the progress bar alone.
    let wipe = list(vec![video(None), colour(whole())]);
    let bar = list(vec![video(None), colour(Rect { h: 8.0, ..whole() })]);
    let first = draw(&mut r, &with);
    let bare = draw(&mut r, &list(vec![video(None)]));
    shows_the_picture(&first, &bare);
    let mut lost = Vec::new();
    for (round, between) in [&wipe, &bar, &wipe, &bar].into_iter().enumerate() {
        draw(&mut r, between);
        if draw(&mut r, &with) != first {
            lost.push(round);
        }
    }
    assert!(
        lost.is_empty(),
        "the picture was lost after rounds {lost:?}"
    );
}

#[test]
fn a_picture_is_there_in_the_frame_of_a_new_mask_and_after_it() {
    let mut r = renderer();
    let with = list(vec![video(None), picture()]);
    let first = draw(&mut r, &with);
    for side in [300.0, 320.0] {
        let masked = list(vec![
            DrawCmd::Backdrop {
                src: CropRect {
                    x: 0.0,
                    y: 0.0,
                    w: WIDTH as f32,
                    h: HEIGHT as f32,
                },
                blur: false,
                plain: Rgba {
                    r: 16,
                    g: 16,
                    b: 20,
                    a: 255,
                },
            },
            video(Some(square(side))),
            picture(),
        ]);
        // The same frame on a renderer that never held an atlas before.
        let fresh = draw(&mut renderer(), &masked);
        let drawn = draw(&mut r, &masked);
        same(&fresh, &drawn, &format!("the frame of mask {side}"));
        same(&first, &draw(&mut r, &with), &format!("after mask {side}"));
    }
}

#[test]
fn a_run_of_frames_with_the_picture_stays_equal() {
    let mut r = renderer();
    let with = list(vec![video(None), picture()]);
    let first = draw(&mut r, &with);
    for frame in 0..3 {
        same(&first, &draw(&mut r, &with), &format!("frame {frame}"));
    }
}
