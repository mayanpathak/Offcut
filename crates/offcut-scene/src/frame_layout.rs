//! The stage of a shot shown whole or split (v6.5implementation D-637): from
//! a key's layout and the clip's shape, where each picture goes on the canvas
//! and which bands are left for the text. Pure, in logical pixels of the
//! 1080 x 1920 canvas; `staged.rs` draws it. All values are (assumption,
//! tuned at CP 2).

use offcut_types::{ClipInfo, Cover, FrameLayout, NormRect};

use crate::display_list::{CropRect, Rect, Rgba};
use crate::framing;
use crate::placement::{CAPTION_BLOCK_HEIGHT, CAPTION_BOTTOM};
use crate::safe_area::{CANVAS_WIDTH, SAFE_AREA};

/// Where the pictures of a stage start: the safe area's top.
pub const STAGE_TOP: f32 = SAFE_AREA.y;
/// The room between a whole frame and the caption block under it.
pub const FIT_GAP: f32 = 20.0;
/// Where a whole frame rests: just above the caption block at Bottom
/// (1,164 to 1,444), so captions never touch the picture.
pub const FIT_BOTTOM: f32 = CAPTION_BOTTOM - CAPTION_BLOCK_HEIGHT / 2.0 - FIT_GAP;
/// Where the speaker's window ends in a split.
pub const SPLIT_BOTTOM: f32 = 1_746.0;
/// The most the speaker's window is enlarged: a smaller window is drawn at
/// this and centred in its box.
pub const MAX_UPSCALE: f32 = 4.0;
/// The least height of the speaker's box: a tall screen is fitted smaller
/// to leave it.
pub const WINDOW_MIN: f32 = 405.0;
/// A text is fitted into a free band at no less than this share of its
/// size; where the band is smaller it keeps its place (P284's (U): the hook
/// title on 4:3 and 1:1).
pub const BAND_MIN_SCALE: f32 = 0.75;

/// A part of the source frame and where it is drawn.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Picture {
    /// In source display pixels.
    pub src: CropRect,
    /// In logical pixels of the canvas.
    pub dst: Rect,
}

/// (P288a) A rectangle of the canvas painted one colour, over a picture.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Painted {
    /// In logical pixels of the canvas.
    pub dst: Rect,
    pub color: Rgba,
}

/// What a Fit or a Split shot puts on the canvas.
#[derive(Clone, Debug, PartialEq)]
pub struct Stage {
    /// The part of the frame the fill is made of: its 9:16 centre crop.
    pub fill: CropRect,
    /// One picture (Fit) or two (Split: the screen, then the window), none
    /// overlapping another.
    pub pictures: Vec<Picture>,
    /// (P288a) The speaker's window painted over in the screen of a Split.
    pub cover: Option<Painted>,
    /// The caption block while the stage shows.
    pub captions: Rect,
    /// The band the hook title is fitted into. None: it keeps its place.
    pub hook: Option<Rect>,
    /// The room of the event zone's visuals. Fit: the band above the
    /// picture, which they are fitted into (None, or a band too small: they
    /// keep their place, over the picture). Split (V6.5.1, D-637 as
    /// changed): the screen's rows across the safe area, where they go
    /// beside the captions as on any frame, or fitted into it when they do
    /// not fit there (`zone_in_screen`).
    pub events: Option<Rect>,
    /// V6.5.1: the event zone is drawn in the screen of a Split (`events`).
    /// Was (V6.5, `draws_events`): no event visual in a Split.
    pub zone_in_screen: bool,
}

/// `src` fitted inside `room` at one scale, centred across it and resting on
/// its bottom (`rest_on_bottom`) or its top.
fn fit_in(src: CropRect, room: Rect, rest_on_bottom: bool) -> Rect {
    let scale = (room.w / src.w).min(room.h / src.h);
    let (w, h) = (src.w * scale, src.h * scale);
    Rect {
        x: room.x + (room.w - w) / 2.0,
        y: if rest_on_bottom {
            room.y + room.h - h
        } else {
            room.y
        },
        w,
        h,
    }
}

fn whole(frame: (f32, f32)) -> CropRect {
    CropRect {
        x: 0.0,
        y: 0.0,
        w: frame.0,
        h: frame.1,
    }
}

/// `part` of a frame of `frame` display pixels, kept inside it.
fn part_of(part: NormRect, frame: (f32, f32)) -> CropRect {
    let x = (part.x * frame.0).clamp(0.0, frame.0);
    let y = (part.y * frame.1).clamp(0.0, frame.1);
    CropRect {
        x,
        y,
        w: (part.w * frame.0).min(frame.0 - x),
        h: (part.h * frame.1).min(frame.1 - y),
    }
}

fn band(y: f32, height: f32) -> Rect {
    Rect {
        x: SAFE_AREA.x,
        y,
        w: SAFE_AREA.w,
        h: height,
    }
}

/// The whole frame over the fill, resting on `FIT_BOTTOM`; the captions at
/// Bottom; the hook title and the event zone in the band above the picture.
fn fit(frame: (f32, f32), fill: CropRect) -> Stage {
    let room = Rect {
        x: 0.0,
        y: STAGE_TOP,
        w: CANVAS_WIDTH,
        h: FIT_BOTTOM - STAGE_TOP,
    };
    let src = whole(frame);
    let dst = fit_in(src, room, true);
    let above = (dst.y - STAGE_TOP > 0.0).then(|| band(STAGE_TOP, dst.y - STAGE_TOP));
    Stage {
        fill,
        pictures: vec![Picture { src, dst }],
        cover: None,
        captions: band(FIT_BOTTOM + FIT_GAP, CAPTION_BLOCK_HEIGHT),
        hook: above,
        events: above,
        zone_in_screen: false,
    }
}

/// Where `part` of the source, inside `src` drawn at `dst`, lands on the
/// canvas. None when it is outside `src`.
pub(crate) fn mapped(part: CropRect, src: CropRect, dst: Rect) -> Option<Rect> {
    let (sx, sy) = (dst.w / src.w, dst.h / src.h);
    let left = part.x.max(src.x);
    let top = part.y.max(src.y);
    let right = (part.x + part.w).min(src.x + src.w);
    let bottom = (part.y + part.h).min(src.y + src.h);
    (right > left && bottom > top).then_some(Rect {
        x: dst.x + (left - src.x) * sx,
        y: dst.y + (top - src.y) * sy,
        w: (right - left) * sx,
        h: (bottom - top) * sy,
    })
}

/// The screen fitted at the top, the caption block under it, the speaker's
/// window in the box under that, fitted whole, centred and enlarged at most
/// `MAX_UPSCALE`: never widened past its part of the frame, so nothing of
/// the screen beside the camera comes into the box (P288a). The window's
/// place in the screen painted over where `cover` says.
fn split(
    frame: (f32, f32),
    fill: CropRect,
    top: NormRect,
    bottom: NormRect,
    cover: Option<Cover>,
) -> Stage {
    let pictures_room = SPLIT_BOTTOM - STAGE_TOP - CAPTION_BLOCK_HEIGHT;
    let screen = part_of(top, frame);
    let wanted = (CANVAS_WIDTH * screen.h / screen.w).round();
    let screen_height = wanted.min(pictures_room - WINDOW_MIN);
    let screen_room = Rect {
        x: 0.0,
        y: STAGE_TOP,
        w: CANVAS_WIDTH,
        h: screen_height,
    };
    let captions = band(STAGE_TOP + screen_height, CAPTION_BLOCK_HEIGHT);
    let window_room = Rect {
        x: 0.0,
        y: captions.y + captions.h,
        w: CANVAS_WIDTH,
        h: SPLIT_BOTTOM - (captions.y + captions.h),
    };
    let window = part_of(bottom, frame);
    let scale = (window_room.w / window.w)
        .min(window_room.h / window.h)
        .min(MAX_UPSCALE);
    let (w, h) = (window.w * scale, window.h * scale);
    let window_dst = Rect {
        x: window_room.x + (window_room.w - w) / 2.0,
        y: window_room.y + (window_room.h - h) / 2.0,
        w,
        h,
    };
    let screen_dst = fit_in(screen, screen_room, false);
    let cover = cover.and_then(|c| {
        Some(Painted {
            dst: mapped(part_of(c.rect, frame), screen, screen_dst)?,
            color: Rgba::opaque(c.rgb),
        })
    });
    Stage {
        fill,
        pictures: vec![
            Picture {
                src: screen,
                dst: screen_dst,
            },
            Picture {
                src: window,
                dst: window_dst,
            },
        ],
        cover,
        captions,
        // The hook title takes the caption block while it shows.
        hook: Some(captions),
        // V6.5.1: the event zone's visuals over the screen, as over the
        // video of any frame.
        events: Some(band(screen_dst.y, screen_dst.h)),
        zone_in_screen: true,
    }
}

/// The stage of `layout` for `clip`: none for a Single key, for a clip that
/// is not wider than 9:16 (never Fit or Split, D-636), and for a rectangle
/// with no area.
pub fn stage(layout: &FrameLayout, clip: &ClipInfo) -> Option<Stage> {
    if !framing::loses_sides(clip) {
        return None;
    }
    let frame = (
        clip.display_width.get() as f32,
        clip.display_height.get() as f32,
    );
    // The frame's 9:16 centre strip: the frame is wider than that.
    let strip = frame.1 * 9.0 / 16.0;
    let fill = CropRect {
        x: (frame.0 - strip) / 2.0,
        y: 0.0,
        w: strip,
        h: frame.1,
    };
    match layout {
        FrameLayout::Single => None,
        FrameLayout::Fit => Some(fit(frame, fill)),
        FrameLayout::Split { top, bottom, cover } => {
            let drawable = |r: &NormRect| {
                let part = part_of(*r, frame);
                part.w >= 1.0 && part.h >= 1.0
            };
            (drawable(top) && drawable(bottom)).then(|| split(frame, fill, *top, *bottom, *cover))
        }
    }
}

/// How a text laid out in `content` goes into `band`: the scale (at most 1)
/// and, after scaling about the canvas's origin, the move that centres it in
/// the band. None when the band would take it under `BAND_MIN_SCALE`.
pub fn fitted(content: Rect, band: Rect) -> Option<(f32, f32, f32)> {
    squeezed(content, band).filter(|(k, _, _)| *k >= BAND_MIN_SCALE)
}

/// V6.5.1: `fitted` at whatever scale the band takes it to. None only for
/// a content with no area.
pub fn squeezed(content: Rect, band: Rect) -> Option<(f32, f32, f32)> {
    if content.w <= 0.0 || content.h <= 0.0 {
        return None;
    }
    let k = (band.h / content.h).min(band.w / content.w).min(1.0);
    let dx = band.x + (band.w - content.w * k) / 2.0 - content.x * k;
    let dy = band.y + (band.h - content.h * k) / 2.0 - content.y * k;
    Some((k, dx, dy))
}
