//! Kinetic entrances (V6.6b, v6.6bimplementation D-676): three more ways a
//! caption comes in, beside `None`, `Fade` and `Pop`, whose arithmetic is
//! `motion.rs`' and is not touched.
//!
//! - `Slam`: the page lands, from `SLAM_FROM` of its size to its size over
//!   `SLAM_MS`, from the moment it is shown.
//! - `Rise`: the page comes up `RISE_LP` and fades in over `RISE_MS`, from
//!   the moment it is shown.
//! - `Cascade`: each word comes in as it is spoken, glyph by glyph: every
//!   glyph is a `Rise` of its own, `stagger_ms` after the glyph before it.
//!   A word not yet spoken is not drawn. This is the only motion drawn per
//!   glyph (`MotionUnit::Glyph`): one `GlyphRun` a glyph while a word comes
//!   in, and the word's own runs, whole, once it is in.
//!
//! A child of `captions_draw`: `entered` is given the words `lay_out` made
//! and changes how they are drawn at `t`, never a layout box. For a style of
//! `None`, `Fade` or `Pop` it hands the words back as they came.

use offcut_types::OutMs;

use super::{Drawn, glyph_run};
use crate::captions::Chunk;
use crate::display_list::{Affine, DrawCmd, Rect, Rgba, Stroke};
use crate::easing::{Easing, ease};
use crate::layout::ShapedRun;
use crate::motion::{MotionPreset, ShadowSpec, scaled_about};
use crate::safe_area::SAFE_AREA;
use crate::styles::StyleSpec;
use crate::theme::Theme;

/// A `Slam`: the scale it lands from, and how long it takes (D-676).
pub const SLAM_FROM: f32 = 1.35;
pub const SLAM_MS: u32 = 90;
/// A `Rise`: how far below its place it starts, in logical pixels, and how
/// long it takes to come up and fade in (D-676).
pub const RISE_LP: f32 = 18.0;
pub const RISE_MS: u32 = 140;
/// Both land fast and settle: most of the move is in its first third.
const KINETIC_EASING: Easing = Easing::EaseOutCubic;

/// A `Slam` `since_ms` after its start: opacity, scale, and how far below
/// its place, in logical pixels. Exactly at rest from `SLAM_MS` on.
pub(crate) fn slam(since_ms: u32) -> (f32, f32, f32) {
    let e = ease(KINETIC_EASING, since_ms as f32 / SLAM_MS as f32);
    (1.0, SLAM_FROM * (1.0 - e) + e, 0.0)
}

/// A `Rise` `since_ms` after its start: opacity, scale, and how far below
/// its place, in logical pixels. Exactly at rest from `RISE_MS` on.
pub(crate) fn rise(since_ms: u32) -> (f32, f32, f32) {
    let e = ease(KINETIC_EASING, since_ms as f32 / RISE_MS as f32);
    (e, 1.0, RISE_LP * (1.0 - e))
}

/// The glyph `index` of a `Cascade` word, `since_ms` after the word's start:
/// a `Rise` that starts `stagger_ms` after the glyph before it. Opacity 0
/// until its own start.
pub(crate) fn glyph_enter(index: u32, since_ms: u32, stagger_ms: u32) -> (f32, f32, f32) {
    rise(since_ms.saturating_sub(index.saturating_mul(stagger_ms)))
}

/// How long a `Cascade` word of `glyphs` glyphs takes to come in: its last
/// glyph's start, and that glyph's `Rise`.
pub(crate) fn cascade_ms(glyphs: usize, stagger_ms: u32) -> u32 {
    let after_first = u32::try_from(glyphs.saturating_sub(1)).unwrap_or(u32::MAX);
    after_first
        .saturating_mul(stagger_ms)
        .saturating_add(RISE_MS)
}

/// A `Cascade` word on its way in: its runs, taken out of its `Drawn` so
/// that nothing draws them whole, and what `draw_entering` needs of it.
pub(crate) struct Entering<'a> {
    runs: Vec<(&'a ShapedRun, Affine)>,
    fill: Rgba,
    /// On a highlight (D-481): ink, no outline, no shadow, no glow.
    plain: bool,
    since_ms: u32,
    /// Its layers' clip: its box with all a glyph of it may draw around it.
    clip: Rect,
}

/// How far past a word's box a glyph of it may draw, as a part of the
/// style's size: an overhang, an accent above the line. Generous: the clip
/// is there to keep a layer small, never to cut.
const INK_SLACK: f32 = 0.25;

/// `rect`, a word's box, with all a `Cascade` glyph of it may draw around
/// it: the outline, the glow, the shadow, the `Rise` it comes in by, and the
/// ink's slack. P311 (TE-45): a layer without a clip is the whole canvas to
/// the renderer, and a word coming in has two a glyph.
fn layer_clip(rect: Rect, style: &StyleSpec) -> Rect {
    let shadow = style.shadow.map_or(
        0.0,
        |ShadowSpec {
             offset: (dx, dy), ..
         }| dx.abs().max(dy.abs()),
    );
    let around = style.decoration_height()
        + style.stroke_width.max(0.0)
        + shadow
        + RISE_LP
        + style.size * INK_SLACK;
    Rect {
        x: rect.x - around,
        y: rect.y - around,
        w: rect.w + 2.0 * around,
        h: rect.h + 2.0 * around,
    }
}

/// `words`, as `lay_out` made them for `chunk` at `t`, with the style's
/// kinetic entrance applied. `None`, `Fade` and `Pop`: the words as they
/// came, and nothing else. `Slam` and `Rise`: every word moved with its
/// page. `Cascade`: a word not yet spoken is left out; a word coming in
/// keeps its box and hands its glyphs over, to be drawn one by one
/// (`draw_entering`); a word that is in is as it came.
pub(crate) fn entered<'a>(
    mut words: Vec<Drawn<'a>>,
    chunk: &Chunk,
    t: OutMs,
    style: &StyleSpec,
) -> (Vec<Drawn<'a>>, Vec<Entering<'a>>) {
    let since_shown = t.get().saturating_sub(chunk.show.start.get());
    let mut entering = Vec::new();
    match style.motion.enter {
        MotionPreset::None | MotionPreset::Fade | MotionPreset::Pop => {}
        // V6.6b (D-706): a stack page never comes here (`slide.rs` draws
        // it); on any other page `Slide` is `None`.
        MotionPreset::Slide => {}
        MotionPreset::Slam => {
            let (_, scale, _) = slam(since_shown);
            move_page(&mut words, scale, 0.0, style);
        }
        MotionPreset::Rise => {
            let (_, _, down) = rise(since_shown);
            move_page(&mut words, 1.0, down, style);
        }
        MotionPreset::Cascade => {
            let mut started = Vec::with_capacity(words.len());
            for mut word in words {
                let Some(spoken) = chunk.words.get(word.index) else {
                    continue;
                };
                // Not spoken yet: not there at all, with what marks it.
                if t < spoken.start {
                    continue;
                }
                let since_ms = t.get() - spoken.start.get();
                let glyphs: usize = word.runs.iter().map(|(run, _)| run.glyphs.len()).sum();
                if since_ms < cascade_ms(glyphs, style.motion.stagger_ms) {
                    // Coming in: its box stays (what marks it is drawn), its
                    // glyphs are `draw_entering`'s.
                    entering.push(Entering {
                        runs: std::mem::take(&mut word.runs),
                        fill: word.fill,
                        plain: word.highlighted(),
                        since_ms,
                        clip: layer_clip(word.rect, style),
                    });
                }
                started.push(word);
            }
            words = started;
        }
    }
    (words, entering)
}

/// Every word scaled by `scale` about the middle of the page and moved
/// `down` logical pixels: its runs, its box, its baseline. The scale is cut
/// to what keeps the page, with what is drawn around its glyphs, inside the
/// safe area (TS §19.6), and is never under 1. At rest (1 and 0) no word is
/// touched, so a page that is in is drawn as a page that never moved.
fn move_page(words: &mut [Drawn<'_>], scale: f32, down: f32, style: &StyleSpec) {
    if scale == 1.0 && down == 0.0 {
        return;
    }
    let mut edges: Option<(f32, f32, f32, f32)> = None;
    for word in words.iter() {
        let r = word.rect;
        let (left, top, right, bottom) = edges.unwrap_or((r.x, r.y, r.x + r.w, r.y + r.h));
        edges = Some((
            left.min(r.x),
            top.min(r.y),
            right.max(r.x + r.w),
            bottom.max(r.y + r.h),
        ));
    }
    let Some((left, top, right, bottom)) = edges else {
        return;
    };
    let (cx, cy) = ((left + right) / 2.0, (top + bottom) / 2.0);
    let area = SAFE_AREA;
    let most = |room: f32, half: f32, around: f32| {
        if half > 0.0 {
            ((room - around) / half).max(1.0)
        } else {
            f32::INFINITY
        }
    };
    let across = most(
        (cx - area.x).min(area.x + area.w - cx),
        (right - left) / 2.0,
        style.decoration_width() / 2.0,
    );
    let up_and_down = most(
        (cy - area.y).min(area.y + area.h - cy),
        (bottom - top) / 2.0,
        style.decoration_height(),
    );
    let k = scale.min(across).min(up_and_down).max(1.0);
    for word in words.iter_mut() {
        for (_, transform) in &mut word.runs {
            let [a, b, c, d, e, f] = transform.m;
            *transform = Affine {
                m: [
                    a * k,
                    b * k,
                    c * k,
                    d * k,
                    cx + (e - cx) * k,
                    cy + (f - cy) * k + down,
                ],
            };
        }
        let mut rect = scaled_about(word.rect, (cx, cy), k);
        rect.y += down;
        word.rect = rect;
        word.scale *= k;
        word.baseline = cy + (word.baseline - cy) * k + down;
    }
}

/// The text a run of the one glyph `at` of `run` carries (the Canvas2D
/// seam's): its character when the run has a glyph a character; else the
/// run's whole text on its first glyph and none on the others.
fn text_of(run: &ShapedRun, at: usize) -> String {
    if run.text.chars().count() == run.glyphs.len() {
        run.text
            .chars()
            .nth(at)
            .map(String::from)
            .unwrap_or_default()
    } else if at == 0 {
        run.text.clone()
    } else {
        String::new()
    }
}

/// The words of a `Cascade` style that are coming in, glyph by glyph, after
/// the words that are in: each glyph that has started is one `GlyphRun` at
/// its place in the word, lowered by its `Rise`, with the style's shadow and
/// glow of its own, all inside one layer at the glyph's opacity while that
/// is under 1. A glyph that has come in is drawn where the whole word draws
/// it. Nothing for any other style: `entering` is empty.
pub(crate) fn draw_entering(
    entering: &[Entering<'_>],
    (style, theme): (&StyleSpec, &Theme),
    stroke: Option<Stroke>,
    out: &mut Vec<DrawCmd>,
) {
    for word in entering {
        let mut index = 0u32;
        for &(run, transform) in &word.runs {
            for (at, glyph) in run.glyphs.iter().enumerate() {
                let (opacity, _, down) = glyph_enter(index, word.since_ms, style.motion.stagger_ms);
                index = index.saturating_add(1);
                if opacity <= 0.0 {
                    continue;
                }
                let one = ShapedRun {
                    font: run.font,
                    size: run.size,
                    glyphs: vec![*glyph],
                    width: run.width,
                    ascent: run.ascent,
                    descent: run.descent,
                    text: text_of(run, at),
                };
                let [a, b, c, d, e, f] = transform.m;
                let moved = |dx: f32, dy: f32| Affine {
                    m: [a, b, c, d, e + dx, f + down + dy],
                };
                let fading = opacity < 1.0;
                if fading {
                    out.push(DrawCmd::PushLayer {
                        opacity,
                        clip: Some(word.clip),
                    });
                }
                if !word.plain {
                    if let Some(ShadowSpec {
                        offset: (dx, dy),
                        role,
                        opacity,
                    }) = style.shadow
                    {
                        let color = theme.color(role);
                        let outline = (style.stroke_width > 0.0).then_some(Stroke {
                            width: style.stroke_width,
                            color,
                        });
                        out.push(DrawCmd::PushLayer {
                            opacity,
                            clip: Some(word.clip),
                        });
                        out.push(glyph_run(&one, color, outline, moved(dx, dy)));
                        out.push(DrawCmd::PopLayer);
                    }
                    if let Some(glow) = style.glow {
                        let alpha = (glow.alpha.clamp(0.0, 1.0) * 255.0).round() as u8;
                        for layer in (1..=glow.layers).rev() {
                            let halo = Some(Stroke {
                                width: style.stroke_width.max(0.0) + glow.spread * f32::from(layer),
                                color: word.fill.with_alpha(alpha),
                            });
                            out.push(glyph_run(
                                &one,
                                word.fill.with_alpha(0),
                                halo,
                                moved(0.0, 0.0),
                            ));
                        }
                    }
                }
                let outline = if word.plain { None } else { stroke };
                out.push(glyph_run(&one, word.fill, outline, moved(0.0, 0.0)));
                if fading {
                    out.push(DrawCmd::PopLayer);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use offcut_types::{CaptionPlacement, DurMs, StyleId, TimeMap};

    use super::*;
    use crate::captions::{chunk, words};
    use crate::captions_draw::{Emphasis, draw_marked, lay_out};
    use crate::display_list::PositionedGlyph;
    use crate::fonts::FontSet;
    use crate::motion::{CaptionMotion, MotionUnit};
    use crate::safe_area::{ZoneId, zone};
    use crate::styles::spec;
    use crate::testing::{transcript, word};

    /// One chunk in Bold: "WE MADE IT", shown from 920 ms.
    const WE_MADE_IT: [(&str, u32, u32); 3] = [
        ("we", 1_000, 1_200),
        ("made", 1_250, 1_500),
        ("it", 1_600, 1_800),
    ];
    const SHOWN: u32 = 920;
    const STAGGER: u32 = 20;

    /// Bold's row (capitals, an outline, a drop shadow, the spoken word in
    /// the accent) coming in as `enter`.
    fn style(enter: MotionPreset) -> StyleSpec {
        let base = spec(StyleId::Bold);
        let (unit, stagger_ms) = match enter {
            MotionPreset::Cascade => (MotionUnit::Glyph, STAGGER),
            MotionPreset::None
            | MotionPreset::Fade
            | MotionPreset::Pop
            | MotionPreset::Slam
            | MotionPreset::Rise
            | MotionPreset::Slide => (MotionUnit::Word, 0),
        };
        StyleSpec {
            motion: CaptionMotion {
                unit,
                enter,
                stagger_ms,
                ..base.motion
            },
            ..base
        }
    }

    fn theme() -> Theme {
        Theme::default_for(StyleId::Bold)
    }

    fn chunk_of(timed: &[(&str, u32, u32)], style: &StyleSpec) -> Chunk {
        let spoken: Vec<_> = timed.iter().map(|w| word(w.0, w.1, w.2)).collect();
        let t = transcript(&spoken);
        let map = TimeMap::identity(DurMs::new(10_000));
        let shown = words(&t, &BTreeMap::new(), &map);
        let block = zone(ZoneId::Caption, CaptionPlacement::bottom());
        let mut chunks = chunk(
            &shown,
            &t.sentences,
            style,
            &theme(),
            &FontSet::embedded(),
            block,
        )
        .unwrap();
        assert_eq!(chunks.len(), 1);
        chunks.remove(0)
    }

    fn drawn(chunk: &Chunk, t: u32, style: &StyleSpec) -> Vec<DrawCmd> {
        let mut out = Vec::new();
        let look = (style, &theme());
        draw_marked(
            chunk,
            OutMs::new(t),
            look,
            &Emphasis::default(),
            &[],
            &mut out,
        );
        out
    }

    /// The glyph runs of a list that are a word's own letters (not its
    /// shadow): glyphs, fill, transform.
    fn letters(cmds: &[DrawCmd]) -> Vec<(Vec<PositionedGlyph>, Rgba, Affine)> {
        let shadow = theme().color(crate::theme::Role::Shadow);
        cmds.iter()
            .filter_map(|cmd| match cmd {
                DrawCmd::GlyphRun {
                    glyphs,
                    fill,
                    transform,
                    ..
                } if *fill != shadow => Some((glyphs.clone(), *fill, *transform)),
                DrawCmd::GlyphRun { .. }
                | DrawCmd::FillRect { .. }
                | DrawCmd::FillPath { .. }
                | DrawCmd::PushLayer { .. }
                | DrawCmd::PopLayer
                | DrawCmd::Video { .. }
                | DrawCmd::Backdrop { .. }
                | DrawCmd::Frost { .. }
                | DrawCmd::Image { .. } => None,
            })
            .collect()
    }

    fn layers(cmds: &[DrawCmd]) -> Vec<f32> {
        cmds.iter()
            .filter_map(|cmd| match cmd {
                DrawCmd::PushLayer { opacity, .. } => Some(*opacity),
                DrawCmd::GlyphRun { .. }
                | DrawCmd::FillRect { .. }
                | DrawCmd::FillPath { .. }
                | DrawCmd::PopLayer
                | DrawCmd::Video { .. }
                | DrawCmd::Backdrop { .. }
                | DrawCmd::Frost { .. }
                | DrawCmd::Image { .. } => None,
            })
            .collect()
    }

    /// What `entered` may change of a word: its box, scale, baseline, runs.
    fn shape_of(words: &[Drawn<'_>]) -> Vec<(Rect, f32, f32, Vec<Affine>)> {
        words
            .iter()
            .map(|w| {
                let transforms = w.runs.iter().map(|(_, transform)| *transform).collect();
                (w.rect, w.scale, w.baseline, transforms)
            })
            .collect()
    }

    fn page_of(words: &[Drawn<'_>]) -> (f32, f32, f32, f32) {
        let left = words.iter().map(|w| w.rect.x).fold(f32::MAX, f32::min);
        let top = words.iter().map(|w| w.rect.y).fold(f32::MAX, f32::min);
        let right = words
            .iter()
            .map(|w| w.rect.x + w.rect.w)
            .fold(f32::MIN, f32::max);
        let bottom = words
            .iter()
            .map(|w| w.rect.y + w.rect.h)
            .fold(f32::MIN, f32::max);
        (left, top, right, bottom)
    }

    #[test]
    fn a_slam_lands_from_its_scale_to_rest_and_stays_there() {
        assert_eq!(slam(0), (1.0, SLAM_FROM, 0.0));
        // Half-way in time it is most of the way: ease-out, 87.5%.
        let (opacity, scale, down) = slam(SLAM_MS / 2);
        assert_eq!((opacity, down), (1.0, 0.0));
        assert!(
            (scale - (SLAM_FROM * 0.125 + 0.875)).abs() < 1e-6,
            "{scale}"
        );
        assert!(scale > 1.0 && scale < 1.0 + (SLAM_FROM - 1.0) / 2.0);
        assert_eq!(slam(SLAM_MS), (1.0, 1.0, 0.0));
        assert_eq!(slam(SLAM_MS + 1), (1.0, 1.0, 0.0));
        assert_eq!(slam(60_000), (1.0, 1.0, 0.0));
        // Only ever smaller, towards 1.
        let scales: Vec<f32> = (0..=SLAM_MS).map(|ms| slam(ms).1).collect();
        assert!(
            scales.windows(2).all(|pair| pair[1] <= pair[0]),
            "{scales:?}"
        );
        assert_eq!((SLAM_FROM, SLAM_MS), (1.35, 90));
    }

    #[test]
    fn a_rise_comes_up_and_fades_in_to_rest_and_stays_there() {
        assert_eq!(rise(0), (0.0, 1.0, RISE_LP));
        let (opacity, scale, down) = rise(RISE_MS / 2);
        assert_eq!(scale, 1.0);
        assert!((opacity - 0.875).abs() < 1e-6, "{opacity}");
        assert!((down - RISE_LP * 0.125).abs() < 1e-5, "{down}");
        assert_eq!(rise(RISE_MS), (1.0, 1.0, 0.0));
        assert_eq!(rise(RISE_MS + 1), (1.0, 1.0, 0.0));
        assert_eq!(rise(60_000), (1.0, 1.0, 0.0));
        let steps: Vec<(f32, f32, f32)> = (0..=RISE_MS).map(rise).collect();
        assert!(
            steps
                .windows(2)
                .all(|pair| pair[1].0 >= pair[0].0 && pair[1].2 <= pair[0].2)
        );
        assert_eq!((RISE_LP, RISE_MS), (18.0, 140));
    }

    #[test]
    fn each_glyph_of_a_cascade_is_a_rise_that_starts_a_stagger_after_the_one_before() {
        // The first glyph is the word's rise.
        for since in [0, 1, 70, 140, 900] {
            assert_eq!(glyph_enter(0, since, STAGGER), rise(since));
        }
        // The fourth starts 60 ms in: not drawn before, at its middle 70 ms
        // later, at rest 140 ms later.
        assert_eq!(glyph_enter(3, 0, STAGGER), rise(0));
        assert_eq!(glyph_enter(3, 60, STAGGER), rise(0));
        assert_eq!(glyph_enter(3, 60, STAGGER).0, 0.0);
        assert_eq!(glyph_enter(3, 130, STAGGER), rise(70));
        assert_eq!(glyph_enter(3, 200, STAGGER), (1.0, 1.0, 0.0));
        // No stagger: every glyph with the first.
        assert_eq!(glyph_enter(7, 70, 0), rise(70));
        // A word is in when its last glyph is.
        assert_eq!(cascade_ms(1, STAGGER), RISE_MS);
        assert_eq!(cascade_ms(4, STAGGER), 3 * STAGGER + RISE_MS);
        assert_eq!(cascade_ms(0, STAGGER), RISE_MS);
        assert_eq!(
            glyph_enter(3, cascade_ms(4, STAGGER), STAGGER),
            (1.0, 1.0, 0.0)
        );
        assert!(glyph_enter(3, cascade_ms(4, STAGGER) - 1, STAGGER).0 < 1.0);
    }

    #[test]
    fn the_styles_of_before_get_their_words_back_as_they_are() {
        for id in [StyleId::Clean, StyleId::Bold, StyleId::Tech, StyleId::Glow] {
            let (row, theme) = (spec(id), Theme::default_for(id));
            assert_eq!(row.motion.stagger_ms, 0, "{id:?}");
            let chunk = chunk_of(&WE_MADE_IT, &row);
            for t in [SHOWN, 950, 1_000, 1_060, 1_300, 1_449, 1_700, 1_900] {
                let at = OutMs::new(t);
                let laid = lay_out(&chunk, at, (&row, &theme), &Emphasis::default(), &[]);
                let before = shape_of(&laid);
                let (after, entering) = entered(laid, &chunk, at, &row);
                assert_eq!(shape_of(&after), before, "{id:?} at {t}");
                assert!(entering.is_empty(), "{id:?} at {t}");
            }
        }
    }

    #[test]
    fn a_slammed_page_is_scaled_about_its_middle_then_drawn_as_a_page_at_rest() {
        let (slammed, still) = (style(MotionPreset::Slam), style(MotionPreset::None));
        let chunk = chunk_of(&WE_MADE_IT, &slammed);
        let look = (&slammed, &theme());
        let at = OutMs::new(SHOWN);
        let rest = lay_out(&chunk, at, look, &Emphasis::default(), &[]);
        let (was, rest_shape) = (page_of(&rest), shape_of(&rest));
        let (landing, entering) = entered(rest, &chunk, at, &slammed);
        assert!(entering.is_empty());
        // A short page has the room: at its show start it is `SLAM_FROM` of
        // its size, about its own middle.
        let now = page_of(&landing);
        let width = |p: (f32, f32, f32, f32)| p.2 - p.0;
        let height = |p: (f32, f32, f32, f32)| p.3 - p.1;
        assert!((width(now) / width(was) - SLAM_FROM).abs() < 1e-4);
        assert!((height(now) / height(was) - SLAM_FROM).abs() < 1e-4);
        assert!(((now.0 + now.2) - (was.0 + was.2)).abs() < 1e-3);
        assert!(((now.1 + now.3) - (was.1 + was.3)).abs() < 1e-3);
        for (word, (_, scale, _, transforms)) in landing.iter().zip(&rest_shape) {
            assert!((word.scale / scale - SLAM_FROM).abs() < 1e-5);
            for ((_, moved), still) in word.runs.iter().zip(transforms) {
                assert!((moved.m[0] / still.m[0] - SLAM_FROM).abs() < 1e-5);
                assert!((moved.m[3] / still.m[3] - SLAM_FROM).abs() < 1e-5);
            }
        }
        // Opaque all the way; smaller at each step; and from `SLAM_MS` on the
        // very list a style that does not move draws.
        assert!(
            layers(&drawn(&chunk, SHOWN, &slammed))
                .iter()
                .all(|o| *o != 0.0)
        );
        let a = |t: u32| letters(&drawn(&chunk, t, &slammed))[0].2.m[0];
        assert!(a(SHOWN) > a(SHOWN + 30) && a(SHOWN + 30) > a(SHOWN + SLAM_MS));
        for t in [SHOWN + SLAM_MS, SHOWN + SLAM_MS + 1, 1_300, 1_700] {
            assert_eq!(drawn(&chunk, t, &slammed), drawn(&chunk, t, &still), "{t}");
        }
        assert_ne!(drawn(&chunk, SHOWN, &slammed), drawn(&chunk, SHOWN, &still));
    }

    #[test]
    fn a_slam_is_cut_to_what_keeps_a_wide_page_in_the_safe_area() {
        let slammed = style(MotionPreset::Slam);
        // Two lines that fill the block from side to side.
        let wide = [
            ("extraordinarily", 1_000, 1_300),
            ("complicated", 1_300, 1_600),
        ];
        let chunk = chunk_of(&wide, &slammed);
        let look = (&slammed, &theme());
        let at = OutMs::new(chunk.show.start.get());
        let rest = lay_out(&chunk, at, look, &Emphasis::default(), &[]);
        let was = page_of(&rest);
        let (landing, _) = entered(rest, &chunk, at, &slammed);
        let now = page_of(&landing);
        let grown = (now.2 - now.0) / (was.2 - was.0);
        assert!((1.0..SLAM_FROM - 0.05).contains(&grown), "{grown}");
        let area = SAFE_AREA;
        let around = slammed.decoration_width() / 2.0;
        assert!(now.0 - around >= area.x - 0.01, "{now:?}");
        assert!(now.2 + around <= area.x + area.w + 0.01, "{now:?}");
        assert!(now.1 >= area.y && now.3 <= area.y + area.h, "{now:?}");
    }

    #[test]
    fn a_risen_page_starts_below_its_place_unseen_then_is_a_page_at_rest() {
        let (risen, still) = (style(MotionPreset::Rise), style(MotionPreset::None));
        let chunk = chunk_of(&WE_MADE_IT, &risen);
        let rest = letters(&drawn(&chunk, SHOWN, &still));
        // At its show start: one layer round the page at opacity 0, every
        // run `RISE_LP` lower, nothing scaled.
        let start = drawn(&chunk, SHOWN, &risen);
        assert_eq!(layers(&start).first(), Some(&0.0));
        let low = letters(&start);
        assert_eq!(low.len(), rest.len());
        for ((glyphs, fill, moved), (rest_glyphs, rest_fill, at_rest)) in low.iter().zip(&rest) {
            assert_eq!((glyphs, fill), (rest_glyphs, rest_fill));
            assert_eq!(moved.m[..5], at_rest.m[..5]);
            assert!((moved.m[5] - at_rest.m[5] - RISE_LP).abs() < 1e-3);
        }
        // Half-way: 87.5% opaque, an eighth of the way still to come up.
        let half = drawn(&chunk, SHOWN + RISE_MS / 2, &risen);
        assert!((layers(&half)[0] - 0.875).abs() < 1e-6);
        let still_half = letters(&drawn(&chunk, SHOWN + RISE_MS / 2, &still));
        let down = letters(&half)[0].2.m[5] - still_half[0].2.m[5];
        assert!((down - RISE_LP * 0.125).abs() < 1e-3, "{down}");
        for t in [SHOWN + RISE_MS, SHOWN + RISE_MS + 1, 1_300, 1_700] {
            assert_eq!(drawn(&chunk, t, &risen), drawn(&chunk, t, &still), "{t}");
        }
    }

    #[test]
    fn a_cascade_word_is_not_drawn_before_it_is_spoken_and_comes_in_glyph_by_glyph() {
        let cascade = style(MotionPreset::Cascade);
        let chunk = chunk_of(&WE_MADE_IT, &cascade);
        // Shown from 920 ms; "WE" is spoken from 1,000 ms. Until then, and at
        // its very start (its first glyph at opacity 0), nothing is drawn.
        for t in [SHOWN, 950, 999] {
            assert_eq!(drawn(&chunk, t, &cascade), [], "{t}");
        }
        assert_eq!(letters(&drawn(&chunk, 1_000, &cascade)), []);
        // 30 ms in: both glyphs of "WE" have started (0 and 20 ms), each its
        // own run of one glyph inside its own layer; the words after it are
        // not drawn.
        let early = drawn(&chunk, 1_030, &cascade);
        let own = letters(&early);
        assert_eq!(own.len(), 2);
        assert!(own.iter().all(|(glyphs, ..)| glyphs.len() == 1));
        let (first, second) = (glyph_enter(0, 30, STAGGER), glyph_enter(1, 30, STAGGER));
        // The page's own shadow layer (Bold's, 45%), empty while its only
        // word is coming in; then each glyph's layer, its shadow's inside it.
        assert_eq!(layers(&early), [0.45, first.0, 0.45, second.0, 0.45]);
        assert!(first.0 > second.0 && second.0 > 0.0);
        // 10 ms in, the second glyph has not started: one run.
        assert_eq!(letters(&drawn(&chunk, 1_010, &cascade)).len(), 1);
    }

    #[test]
    fn a_cascade_glyph_that_is_in_stands_where_the_whole_word_draws_it() {
        let (cascade, still) = (style(MotionPreset::Cascade), style(MotionPreset::None));
        let chunk = chunk_of(&WE_MADE_IT, &cascade);
        // "MADE" from 1,250 ms: four glyphs, in after 3 x 20 + 140 = 200 ms.
        // Ten milliseconds before that its first three are at rest and its
        // fourth is a moment from it. "WE" has been in for a while.
        assert_eq!(cascade_ms(4, STAGGER), 200);
        let t = 1_250 + 190;
        let whole = letters(&drawn(&chunk, t, &still));
        // At rest the style draws "WE", "MADE", "IT": a run each.
        assert_eq!(whole.len(), 3);
        let (made_glyphs, made_fill, made_at) = &whole[1];
        assert_eq!(made_glyphs.len(), 4);
        let coming = drawn(&chunk, t, &cascade);
        let own = letters(&coming);
        // "WE" whole, then "MADE" as four runs of one glyph. "IT" is not
        // spoken yet.
        assert_eq!(own.len(), 5);
        assert_eq!(own[0], whole[0]);
        for (index, (glyphs, fill, at)) in own[1..].iter().enumerate() {
            assert_eq!(glyphs.as_slice(), [made_glyphs[index]]);
            assert_eq!(fill, made_fill);
            if index < 3 {
                assert_eq!(at, made_at, "glyph {index}");
            } else {
                // The last one: the same place across, a hair lower.
                assert_eq!(at.m[..5], made_at.m[..5]);
                let down = at.m[5] - made_at.m[5];
                assert!(down > 0.0 && down < 0.01, "{down}");
            }
        }
        // A layer only round the glyph that is still fading (and each
        // glyph's shadow, and the one shadow layer of the word that is in).
        let fading: Vec<f32> = layers(&coming).into_iter().filter(|o| *o != 0.45).collect();
        assert_eq!(fading.len(), 1);
        assert!(fading[0] > 0.99 && fading[0] < 1.0, "{fading:?}");
        // At its end, and after: "MADE" is drawn whole, as "WE" is.
        for t in [1_250 + 200, 1_250 + 201, 1_250 + 240] {
            let done = letters(&drawn(&chunk, t, &cascade));
            assert_eq!(done, letters(&drawn(&chunk, t, &still))[..2], "{t}");
        }
        // When every word is in, the list is the list of a style at rest.
        let last = 1_600 + cascade_ms(2, STAGGER);
        for t in [last, last + 1, 1_850] {
            assert_eq!(drawn(&chunk, t, &cascade), drawn(&chunk, t, &still), "{t}");
        }
        assert_ne!(
            drawn(&chunk, last - 1, &cascade),
            drawn(&chunk, last - 1, &still)
        );
    }

    /// P311 (TE-45): a layer without a clip is the whole canvas to the
    /// renderer. A glyph's two layers are its word's box and what a glyph
    /// may draw around it, far less than the canvas.
    #[test]
    fn the_layers_of_a_cascade_glyph_are_clipped_to_its_word_and_what_it_draws_around_it() {
        let cascade = style(MotionPreset::Cascade);
        let chunk = chunk_of(&WE_MADE_IT, &cascade);
        let look = (&cascade, &theme());
        let laid = lay_out(&chunk, OutMs::new(1_030), look, &Emphasis::default(), &[]);
        let we = laid.first().map(|word| word.rect).unwrap();
        let clips: Vec<Option<Rect>> = drawn(&chunk, 1_030, &cascade)
            .iter()
            .filter_map(|cmd| {
                if let DrawCmd::PushLayer { clip, .. } = cmd {
                    Some(*clip)
                } else {
                    None
                }
            })
            .collect();
        // The page's own shadow layer is as it was; then two layers a glyph.
        let clip = layer_clip(we, &cascade);
        assert_eq!(
            clips,
            [None, Some(clip), Some(clip), Some(clip), Some(clip)]
        );
        // It holds the box with the outline, the shadow, the rise and the slack, on every side.
        let shadow = cascade.shadow.map_or(0.0, |s| s.offset.1.abs());
        let around = cascade.stroke_width / 2.0 + shadow + RISE_LP + cascade.size * INK_SLACK;
        assert!(clip.x <= we.x - around && clip.y <= we.y - around);
        assert!(clip.x + clip.w >= we.x + we.w + around);
        assert!(clip.y + clip.h >= we.y + we.h + around);
        assert!(
            clip.w * clip.h
                < 0.1 * crate::safe_area::CANVAS_WIDTH * crate::safe_area::CANVAS_HEIGHT
        );
    }
}
