//! V6.5.1 (the founder's V651-A7, 2026-12-05): the panel a visual of the
//! event zone sits on over a Split's screen, so that its words never read
//! into the screen's own: a rounded rectangle in the style's panel colour
//! round what the visual draws, `PAD` wider on every side. Inside the
//! visual's first layer when it opens with one (its fade, or its first
//! line's entrance), so the panel comes and goes with it.

use crate::display_list::{DrawCmd, PathEl, Rect, Rgba};

/// The room between what the visual draws and the panel's edge (assumption).
pub const PAD: f32 = 28.0;
/// The panel's corner radius (assumption).
pub const RADIUS: f32 = 28.0;

/// A glyph run's box from its glyphs' origins: from the first origin to
/// the last plus this share of the size, and this share above and below
/// the baseline (a cap's height and a descender, roughly).
const ADVANCE: f32 = 0.62;
const ABOVE: f32 = 0.78;
const BELOW: f32 = 0.26;

/// The points a command draws within, on the canvas.
fn corners(cmd: &DrawCmd) -> Vec<(f32, f32)> {
    match cmd {
        DrawCmd::GlyphRun {
            size,
            glyphs,
            stroke,
            transform,
            ..
        } => {
            let pad = stroke.map_or(0.0, |stroke| stroke.width / 2.0);
            glyphs
                .iter()
                .flat_map(|g| {
                    [
                        (g.x - pad, g.y - size * ABOVE - pad),
                        (g.x + size * ADVANCE + pad, g.y + size * BELOW + pad),
                    ]
                })
                .map(|(x, y)| transform.apply(x, y))
                .collect()
        }
        DrawCmd::FillRect { rect, .. } | DrawCmd::Image { rect, .. } => {
            vec![(rect.x, rect.y), (rect.x + rect.w, rect.y + rect.h)]
        }
        DrawCmd::FillPath { path, .. } => path
            .iter()
            .flat_map(|el| match *el {
                PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => vec![(x, y)],
                PathEl::QuadTo(a, b, x, y) => vec![(a, b), (x, y)],
                PathEl::CurveTo(a, b, c, d, x, y) => vec![(a, b), (c, d), (x, y)],
                PathEl::Close => Vec::new(),
            })
            .collect(),
        DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Frost { .. }
        | DrawCmd::Backdrop { .. } => Vec::new(),
    }
}

/// The box round everything `cmds` draw; None when they draw nothing.
pub fn extent(cmds: &[DrawCmd]) -> Option<Rect> {
    let points: Vec<(f32, f32)> = cmds.iter().flat_map(corners).collect();
    let first = points.first()?;
    let (mut left, mut top, mut right, mut bottom) = (first.0, first.1, first.0, first.1);
    for (x, y) in &points {
        left = left.min(*x);
        top = top.min(*y);
        right = right.max(*x);
        bottom = bottom.max(*y);
    }
    Some(Rect {
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
    })
}

/// Whether `cmd` is a visual's panel (no visual draws a rectangle of this
/// radius).
pub fn is_panel(cmd: &DrawCmd) -> bool {
    matches!(cmd, DrawCmd::FillRect { radius, .. } if *radius == RADIUS)
}

/// `drawn`, a visual's commands, on a panel of `color`: the panel `PAD`
/// round their extent, first in the visual's opening layer or else first.
pub(crate) fn backed(drawn: &mut Vec<DrawCmd>, color: Rgba) {
    let Some(around) = extent(drawn) else {
        return;
    };
    let panel = DrawCmd::FillRect {
        rect: Rect {
            x: around.x - PAD,
            y: around.y - PAD,
            w: around.w + 2.0 * PAD,
            h: around.h + 2.0 * PAD,
        },
        radius: RADIUS,
        color,
    };
    let at = usize::from(matches!(drawn.first(), Some(DrawCmd::PushLayer { .. })));
    drawn.insert(at, panel);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_panel_is_round_what_is_drawn_and_inside_its_opening_layer() {
        let grey = crate::Theme::default_for(offcut_types::StyleId::Clean).panel;
        let rect = |x, y, w, h| Rect { x, y, w, h };
        let mut drawn = vec![
            DrawCmd::PushLayer {
                opacity: 0.5,
                clip: None,
            },
            DrawCmd::FillRect {
                rect: rect(100.0, 500.0, 200.0, 50.0),
                radius: 0.0,
                color: grey,
            },
            DrawCmd::FillPath {
                path: vec![
                    PathEl::MoveTo(400.0, 520.0),
                    PathEl::LineTo(450.0, 600.0),
                    PathEl::Close,
                ],
                color: grey,
            },
            DrawCmd::PopLayer,
        ];
        backed(&mut drawn, grey);
        assert!(matches!(drawn[0], DrawCmd::PushLayer { .. }));
        let DrawCmd::FillRect {
            rect: panel,
            radius,
            color,
        } = drawn[1]
        else {
            panic!("the panel second, in the layer");
        };
        assert_eq!((radius, color), (RADIUS, grey));
        assert_eq!(
            panel,
            rect(
                100.0 - PAD,
                500.0 - PAD,
                350.0 + 2.0 * PAD,
                100.0 + 2.0 * PAD
            )
        );
        // Nothing drawn: no panel.
        let mut none: Vec<DrawCmd> = Vec::new();
        backed(&mut none, grey);
        assert!(none.is_empty());
        // No opening layer: the panel first.
        let mut plain = vec![drawn[2].clone()];
        backed(&mut plain, grey);
        assert!(matches!(plain[0], DrawCmd::FillRect { radius: RADIUS, .. }));
    }
}
