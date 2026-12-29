//! HookTitle: the plan's hook over the clip's first 2 s, as a lockup that
//! fills the width (v6.2implementation D-484, TS §47.3). It is laid out in
//! the safe area above the watermark's band (the catalog's zone "hook"),
//! at its top (V6.3 quality drills, QD-1: off the speaker's eyes), each line
//! centred across it, in the theme's text colour with the accent word in
//! the accent, over a soft drop shadow grown with the size. It enters at
//! 0.9 of its size and reaches all of it in 150 ms on `OUT`, and is shown
//! over `[0, HOOK_DUR_MS)` of program time, or the whole of a shorter clip;
//! the captions of that time are not drawn (`Scene::frame_at`). A hook that
//! cannot fit has no track: it is not drawn and not counted.

use offcut_types::OutMs;

use crate::SceneError;
use crate::display_list::{Affine, DrawCmd, Rect, Rgba};
use crate::easing::{OUT, bezier};
use crate::fonts::FontSet;
use crate::layout::ShapedRun;
use crate::lockup::lay_out;
use crate::placement::WATERMARK_BAND;
use crate::safe_area::SAFE_AREA;
use crate::theme::{Role, Theme};

/// How long the hook is shown from the start of the program (D-484).
pub const HOOK_DUR_MS: u32 = 2_000;
/// Its entry: from this share of its size to all of it, over this long.
pub const HOOK_ENTER_FROM: f32 = 0.9;
pub const HOOK_ENTER_MS: u32 = 150;
/// The drop shadow's fall, per lp of a word's size: Clean's 4 lp at its
/// 72 lp (D-170), at 45% (assumption, read at CP 3).
pub const HOOK_SHADOW_EM: f32 = 4.0 / 72.0;
pub const HOOK_SHADOW_OPACITY: f32 = 0.45;

/// The room the lockup is laid out in, at its top and centred across it: the
/// safe area above the watermark's band.
pub fn room() -> Rect {
    Rect {
        h: SAFE_AREA.h - WATERMARK_BAND,
        ..SAFE_AREA
    }
}

/// A run of the lockup on the canvas: where its baseline starts, its fill,
/// and how far its shadow falls.
#[derive(Clone, Debug, PartialEq)]
pub struct Piece {
    pub run: ShapedRun,
    pub x: f32,
    pub baseline: f32,
    pub fill: Rgba,
    pub drop: f32,
    /// V6.11 (D-1201): which word of the title it is of, from 0.
    pub word: usize,
}

/// The lockup placed, the point it enters about, and when it ends.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    pub pieces: Vec<Piece>,
    pub shadow: Rgba,
    pub centre: (f32, f32),
    pub until: OutMs,
    /// V6.7 part T (P359b, F8b): the colour of a panel drawn under the lockup
    /// (`Scene::with_hook_panel`, under a look); `None`: none, as before.
    pub panel: Option<Rgba>,
    /// V6.11 (D-1200): it stands behind the person (`title_behind.rs`).
    pub behind: bool,
}

impl Track {
    /// The strength of the lockup's shadow: more where no panel can hold it.
    fn shadow_opacity(&self) -> f32 {
        if self.behind {
            super::title_behind::SHADOW_OPACITY
        } else {
            HOOK_SHADOW_OPACITY
        }
    }
}

/// The hook `text`, its word `accent` the accent, over the first
/// `HOOK_DUR_MS` of a program `duration` long; `None` when its lockup
/// cannot fit `room()`.
pub fn layout(
    text: &str,
    accent: u8,
    duration: OutMs,
    theme: &Theme,
    fonts: &FontSet,
) -> Result<Option<Track>, SceneError> {
    let room = room();
    let Some(lockup) = lay_out(text, usize::from(accent), (room.w, room.h), fonts)? else {
        return Ok(None);
    };
    // V6.3 quality drills (QD-1, V6 CL Entry 126): at the top of the room,
    // not its middle, so the lockup sits above a talking head's eyes.
    let top = room.y;
    let mut pieces = Vec::new();
    let mut count = 0;
    for line in &lockup.lines {
        let left = room.x + (room.w - line.width) / 2.0;
        for word in &line.words {
            let fill = theme.color(if word.accent {
                Role::Accent
            } else {
                Role::Text
            });
            let mut x = left + word.x;
            for run in &word.runs {
                pieces.push(Piece {
                    run: run.clone(),
                    x,
                    baseline: top + line.baseline,
                    fill,
                    drop: HOOK_SHADOW_EM * word.size,
                    word: count,
                });
                x += run.width;
            }
            count += 1;
        }
    }
    Ok(Some(Track {
        pieces,
        shadow: theme.color(Role::Shadow),
        centre: (room.x + room.w / 2.0, top + lockup.height / 2.0),
        until: OutMs::new(duration.get().min(HOOK_DUR_MS)),
        panel: None,
        behind: false,
    }))
}

/// The lockup's scale `since_ms` after the program starts.
pub fn enter_scale(since_ms: u32) -> f32 {
    let share = (since_ms as f32 / HOOK_ENTER_MS as f32).min(1.0);
    HOOK_ENTER_FROM + (1.0 - HOOK_ENTER_FROM) * bezier(OUT, share)
}

/// The shadow, in one layer, then the lockup, while it is shown.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    if t >= track.until {
        return;
    }
    let k = enter_scale(t.get());
    let (cx, cy) = track.centre;
    // V6.7 part T (P359b, F8b): the panel, under the shadow and the lockup, entering with them.
    if let Some(color) = track.panel {
        out.extend(panel(track, color, k));
    }
    let at = |piece: &Piece, fall: f32| {
        let x = cx + (piece.x - cx) * k;
        let y = cy + (piece.baseline + fall - cy) * k;
        Affine::scale_then_translate(k, x, y)
    };
    let run = |piece: &Piece, fill: Rgba, transform: Affine| DrawCmd::GlyphRun {
        font: piece.run.font,
        size: piece.run.size,
        glyphs: piece.run.glyphs.clone(),
        fill,
        stroke: None,
        transform,
        text: piece.run.text.clone(),
    };
    out.push(DrawCmd::PushLayer {
        opacity: track.shadow_opacity(),
        clip: None,
    });
    let first = out.len();
    for piece in &track.pieces {
        out.push(run(piece, track.shadow, at(piece, piece.drop)));
    }
    if track.behind {
        super::title_behind::edge(track.shadow, out.iter_mut().skip(first));
    }
    out.push(DrawCmd::PopLayer);
    for piece in &track.pieces {
        out.push(run(piece, piece.fill, at(piece, 0.0)));
    }
}

/// V6.7 part T (P359b, F8b of 14 December; v6.7implementation §13): `0016-6`'s
/// white title over a white page could not be read. Under a look the title
/// has a dark panel: black at `PANEL_ALPHA` over white leaves a grey that a
/// white title reads on at more than 4.5:1 (WCAG); over a dark frame it is
/// dark on dark. The scene has no pixel to tell a light frame from a dark
/// one (the path's keys hold none), so the panel is there on every frame of
/// the title.
pub const PANEL_ALPHA: u8 = 179;
/// The panel's room around the lockup, its shadow included, and its corners,
/// in logical pixels (assumption).
pub const PANEL_PAD_X: f32 = 28.0;
pub const PANEL_PAD_Y: f32 = 18.0;
pub const PANEL_RADIUS: f32 = 22.0;

/// The panel under `track`'s lockup at the scale `k` about its centre; none
/// for a lockup with no run.
fn panel(track: &Track, color: Rgba, k: f32) -> Option<DrawCmd> {
    let edges = crate::staged::lockup_box(track)?;
    let (cx, cy) = track.centre;
    let (x, y) = (edges.x - PANEL_PAD_X, edges.y - PANEL_PAD_Y);
    let (w, h) = (edges.w + 2.0 * PANEL_PAD_X, edges.h + 2.0 * PANEL_PAD_Y);
    Some(DrawCmd::FillRect {
        rect: Rect {
            x: cx + (x - cx) * k,
            y: cy + (y - cy) * k,
            w: w * k,
            h: h * k,
        },
        radius: PANEL_RADIUS * k,
        color,
    })
}

#[cfg(test)]
mod tests {
    use offcut_types::StyleId;

    use super::*;

    fn track(text: &str, accent: u8, duration: u32) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        layout(
            text,
            accent,
            OutMs::new(duration),
            &theme,
            &FontSet::embedded(),
        )
        .unwrap()
    }

    #[test]
    fn the_hook_is_at_the_top_of_the_room_in_its_colours_for_2_s_or_a_shorter_clip() {
        let hook = track("The one thing nobody tells you", 3, 30_000).unwrap();
        let theme = Theme::default_for(StyleId::Clean);
        assert_eq!(hook.until, OutMs::new(HOOK_DUR_MS));
        assert_eq!(
            track("The one thing nobody tells you", 3, 1_500)
                .unwrap()
                .until,
            OutMs::new(1_500)
        );
        // The accent word, "NOBODY", in the accent; the rest in the text colour.
        for piece in &hook.pieces {
            let want = if piece.run.text == "NOBODY" {
                theme.accent
            } else {
                theme.text
            };
            assert_eq!(piece.fill, want, "{}", piece.run.text);
        }
        let room = room();
        assert!((hook.centre.0 - (room.x + room.w / 2.0)).abs() < 1e-3);
        // QD-1: the lockup's top on the room's top, so its centre is half its
        // height below it, in the room's upper half.
        let lockup = crate::lockup::lay_out(
            "The one thing nobody tells you",
            3,
            (room.w, room.h),
            &FontSet::embedded(),
        )
        .unwrap()
        .unwrap();
        assert!((hook.centre.1 - (room.y + lockup.height / 2.0)).abs() < 1e-3);
        assert!(hook.centre.1 < room.y + room.h / 2.0);
    }

    #[test]
    fn it_enters_from_0_9_on_out_with_its_shadow_first_and_is_gone_at_its_end() {
        assert_eq!(enter_scale(0), HOOK_ENTER_FROM);
        assert!((enter_scale(HOOK_ENTER_MS) - 1.0).abs() < 1e-6);
        assert_eq!(enter_scale(1_900), 1.0);
        let mut was = enter_scale(0);
        for t in 1..=HOOK_ENTER_MS {
            assert!(enter_scale(t) >= was, "{t}");
            was = enter_scale(t);
        }
        let hook = track("Stop scrolling right now", 0, 30_000).unwrap();
        let n = hook.pieces.len();
        let mut out = Vec::new();
        draw(&hook, OutMs::new(500), &mut out);
        assert_eq!(out.len(), 2 * n + 2);
        assert_eq!(
            out[0],
            DrawCmd::PushLayer {
                opacity: HOOK_SHADOW_OPACITY,
                clip: None
            }
        );
        assert_eq!(out[n + 1], DrawCmd::PopLayer);
        // At rest, each run where the lockup put it; its shadow below it.
        if let (
            DrawCmd::GlyphRun {
                transform: s,
                fill: sf,
                ..
            },
            DrawCmd::GlyphRun { transform: w, .. },
        ) = (&out[1], &out[n + 2])
        {
            let piece = &hook.pieces[0];
            assert_eq!(w.m, [1.0, 0.0, 0.0, 1.0, piece.x, piece.baseline]);
            assert_eq!(s.m[5], piece.baseline + piece.drop);
            assert_eq!(*sf, hook.shadow);
        } else {
            panic!("{out:?}");
        }
        for t in [HOOK_DUR_MS, 9_000] {
            let mut none = Vec::new();
            draw(&hook, OutMs::new(t), &mut none);
            assert!(none.is_empty(), "{t}");
        }
    }

    #[test]
    fn a_hook_that_cannot_fit_has_no_track() {
        // One word is no lockup; nor is a word too wide at 48 lp.
        assert!(track("Hello", 0, 30_000).is_none());
        assert!(
            track(
                "Pneumonoultramicroscopicsilicovolcanoconiosis now",
                1,
                30_000
            )
            .is_none()
        );
    }
}
