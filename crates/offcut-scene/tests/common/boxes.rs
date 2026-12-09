//! V6.6b (Prompt 297): the box each command of a display list draws in, for
//! the table-driven tests of the look (`cards.rs`, `staged_look.rs`): a
//! glyph run measured by shaping its text again, a rectangle, a path, an
//! image and a frost as they are. At 1080 wide a logical pixel is an output
//! pixel.

use offcut_scene::layout::shape;
use offcut_scene::{DrawCmd, FontSet, PathEl, Rect};

pub fn rect_of(points: &[(f32, f32)]) -> Option<Rect> {
    let (mut left, mut top) = (f32::MAX, f32::MAX);
    let (mut right, mut bottom) = (f32::MIN, f32::MIN);
    for &(x, y) in points {
        (left, top) = (left.min(x), top.min(y));
        (right, bottom) = (right.max(x), bottom.max(y));
    }
    (left <= right).then_some(Rect {
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
    })
}

/// The box `cmd` draws in; `None` for a layer, a video and a backdrop.
pub fn bounds(cmd: &DrawCmd) -> Option<Rect> {
    match cmd {
        DrawCmd::GlyphRun {
            font,
            size,
            stroke,
            transform,
            text,
            ..
        } => {
            let runs = shape(text, *font, *size, &FontSet::embedded()).unwrap();
            let width: f32 = runs.iter().map(|run| run.width).sum();
            let ascent = runs.iter().map(|run| run.ascent).fold(0.0, f32::max);
            let descent = runs.iter().map(|run| run.descent).fold(0.0, f32::max);
            let pad = stroke.map_or(0.0, |stroke| stroke.width / 2.0);
            let corners = [(-pad, -ascent - pad), (width + pad, descent + pad)];
            rect_of(&corners.map(|(x, y)| transform.apply(x, y)))
        }
        DrawCmd::FillRect { rect, .. }
        | DrawCmd::Image { rect, .. }
        | DrawCmd::Frost { rect, .. } => Some(*rect),
        DrawCmd::FillPath { path, .. } => {
            let points: Vec<(f32, f32)> = path
                .iter()
                .flat_map(|el| match *el {
                    PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => vec![(x, y)],
                    PathEl::QuadTo(a, b, x, y) => vec![(a, b), (x, y)],
                    PathEl::CurveTo(a, b, c, d, x, y) => vec![(a, b), (c, d), (x, y)],
                    PathEl::Close => Vec::new(),
                })
                .collect();
            rect_of(&points)
        }
        DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Backdrop { .. } => None,
    }
}

/// The box round everything `cmds` draw; `None` when they draw nothing.
pub fn extent(cmds: &[DrawCmd]) -> Option<Rect> {
    let corners: Vec<(f32, f32)> = cmds
        .iter()
        .filter_map(bounds)
        .flat_map(|r| [(r.x, r.y), (r.x + r.w, r.y + r.h)])
        .collect();
    rect_of(&corners)
}

/// Whether `r` lies in `area`, to a hundredth of a pixel.
pub fn inside(r: Rect, area: Rect) -> bool {
    r.x >= area.x - 0.01
        && r.y >= area.y - 0.01
        && r.x + r.w <= area.x + area.w + 0.01
        && r.y + r.h <= area.y + area.h + 0.01
}

/// What a command is, in a few words: its text, or its kind.
pub fn describe(cmd: &DrawCmd) -> String {
    match cmd {
        DrawCmd::GlyphRun { text, size, .. } => format!("{text:?} at {size}"),
        DrawCmd::FillRect { radius, .. } => format!("a rectangle (radius {radius})"),
        DrawCmd::FillPath { .. } => "a path".to_owned(),
        DrawCmd::PushLayer { .. } | DrawCmd::PopLayer => "a layer".to_owned(),
        DrawCmd::Frost { .. } => "a frost".to_owned(),
        DrawCmd::Video { .. } | DrawCmd::Backdrop { .. } | DrawCmd::Image { .. } => {
            "a picture".to_owned()
        }
    }
}
