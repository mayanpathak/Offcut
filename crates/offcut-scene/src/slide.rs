//! A stack page as it is drawn (V6.6b, v6.6bimplementation D-705, D-706):
//! the draw of a style whose `StyleSpec.paging` is `Paging::Stack`, and the
//! entrance `MotionPreset::Slide` of its lines.
//!
//! - **Which lines, where:** a line is drawn from its own word's start, as
//!   far under its resting place as `stack::drop_at` says, so the page
//!   builds up from its bottom edge.
//! - **The entrance (`Slide`):** over `SILK_IN_MS`, eased out, a line comes
//!   `SILK_SLIDE_LP` from one side to its place, the first of a page from
//!   the left, the next from the right, alternating; the key word comes up
//!   from below. Its opacity goes from 0 to 1 with it.
//! - **The trail:** while a line comes in, up to `SILK_TRAIL` faint copies
//!   of it stand where it was `SILK_TRAIL_MS` and twice that long before, at
//!   `SILK_TRAIL_ALPHAS`. None once it is in. (QT26: two copies, fainter;
//!   was three, at 0.30, 0.18 and 0.08.)
//! - **The exit (`Slide`):** the whole page fades over the last
//!   `SILK_OUT_MS` it is shown, never before its last line is in: a page
//!   whose last word is that short is swapped at once.
//! - **What sets a line off:** every line casts the style's shadow, one
//!   copy under itself. A style with a glow gives the key word a glow of its
//!   own colour (Neon's pattern) and every other line the same strokes in
//!   the shadow's colour at `SILK_EDGE_ALPHA`: a soft dark edge, so thin
//!   letters read on a bright or busy picture.
//! - **Colours:** the key word in the style's `pop`, a number in the accent
//!   when numbers are highlighted, every other line in the style's fill.
//!   The spoken word has no look of its own: the newest line is the spoken
//!   word. The plan's underline and highlight are not drawn on a stack
//!   page: the word they mark is the key word.
//!
//! **No layer** (TE-45): every opacity here is the alpha of a fill or of a
//! stroke, so the display list of a stack page holds no `PushLayer` at all.
//! With another entrance than `Slide` the lines of a stack page are drawn at
//! once at their word's start, with no trail and no fade out.

use offcut_types::OutMs;

use super::{Drawn, Emphasis, Mark, fill_role, glyph_run};
use crate::captions::Chunk;
use crate::display_list::{Affine, DrawCmd, Rect, Rgba, Stroke};
use crate::easing::{Easing, ease};
use crate::hit::word_box;
use crate::motion::MotionPreset;
use crate::paging::stack::drop_at;
use crate::styles::StyleSpec;
use crate::theme::Theme;

/// A line comes in over this long (D-706; assumption, the Silk page).
pub const SILK_IN_MS: u32 = 160;
/// From this far to one side, or below, in logical pixels (D-706).
pub const SILK_SLIDE_LP: f32 = 36.0;
/// The most copies of a line behind it while it comes in (D-706; QT26, the
/// founder's Q7, 2026-12-12: "lighter trail": two, was three; in a still
/// frame three copies read as doubled letters).
pub const SILK_TRAIL: usize = 2;
/// Their opacities, the nearest to the line first (QT26: was 0.30, 0.18 and
/// 0.08).
pub const SILK_TRAIL_ALPHAS: [f32; SILK_TRAIL] = [0.18, 0.06];
/// The opacity of the dark edge every line but the key word has: the glow's
/// strokes in the shadow's colour (QT26, the founder's Q7: "a soft shadow",
/// so a thin word reads over a busy picture; was the glow's own 0.16, which
/// the key word keeps).
pub const SILK_EDGE_ALPHA: f32 = 0.28;
/// Each copy stands where the line was this long before the copy nearer to
/// it (assumption, the Silk page): at 30 frames a second a line comes in
/// over five frames, and its copies are spread over the two before.
pub const SILK_TRAIL_MS: u32 = 20;
/// The page fades out over this long (D-706).
pub const SILK_OUT_MS: u32 = 120;

const SLIDE_EASING: Easing = Easing::EaseOutCubic;

/// A line `since_ms` after it starts to come in: the share of its way
/// still to go, from 1 to 0, and its opacity, from 0 to 1.
pub(crate) fn slide(since_ms: u32) -> (f32, f32) {
    let come = ease(SLIDE_EASING, since_ms as f32 / SILK_IN_MS as f32);
    (1.0 - come, come)
}

/// Where a line comes from.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Side {
    Left,
    Right,
    Below,
}

impl Side {
    /// The key word comes from below; of the others the first line of a page
    /// from the left, the next from the right, alternating.
    pub(crate) fn of(line: usize, key: bool) -> Side {
        if key {
            Side::Below
        } else if line.is_multiple_of(2) {
            Side::Left
        } else {
            Side::Right
        }
    }

    /// How far from its place a line with the share `left` of its way to go
    /// is drawn.
    pub(crate) fn offset(self, left: f32) -> (f32, f32) {
        let away = SILK_SLIDE_LP * left;
        match self {
            Side::Left => (-away, 0.0),
            Side::Right => (away, 0.0),
            Side::Below => (0.0, away),
        }
    }
}

/// When line `line` of the page starts to come in: at its word's start, or
/// when the page is shown if that is later.
fn comes_at(chunk: &Chunk, line: usize) -> Option<OutMs> {
    let placed = chunk.lines.get(line)?.words.first()?;
    let word = chunk.words.get(placed.word)?;
    Some(word.start.max(chunk.show.start))
}

/// The page's opacity at `t` on its way out: 1.0 until the last
/// `SILK_OUT_MS` it is shown, then down to 0.0 at its end. The fade never
/// starts before the page's last line is in.
pub(crate) fn leaving(chunk: &Chunk, t: OutMs) -> f32 {
    let end = chunk.show.end.get();
    let last_in = chunk
        .lines
        .len()
        .checked_sub(1)
        .and_then(|last| comes_at(chunk, last))
        .map_or(0, |at| at.get().saturating_add(SILK_IN_MS));
    let from = end.saturating_sub(SILK_OUT_MS).max(last_in);
    if from >= end || t.get() <= from {
        return 1.0;
    }
    let gone = (t.get() - from) as f32 / (end - from) as f32;
    (1.0 - gone).clamp(0.0, 1.0)
}

/// A line of the page as it stands at a time.
struct Standing<'a> {
    drawn: Drawn<'a>,
    /// Its entrance's opacity times the page's exit's.
    alpha: f32,
    /// The page's key word.
    key: bool,
    /// Its trail, the nearest copy first: where each stands from where the
    /// line is drawn, and its opacity.
    trail: Vec<((f32, f32), f32)>,
}

/// The lines of the stack page `chunk` that are drawn at `t`, in the order
/// of its lines.
fn standing<'a>(
    chunk: &'a Chunk,
    t: OutMs,
    (style, theme): (&StyleSpec, &Theme),
    emphasis: &Emphasis,
    marks: &[Mark],
) -> Vec<Standing<'a>> {
    let sliding = style.motion.enter == MotionPreset::Slide;
    let out = if sliding { leaving(chunk, t) } else { 1.0 };
    let key_face = style.keyword_font.map(|role| theme.font(role));
    let mut lines = Vec::with_capacity(chunk.lines.len());
    for (at, line) in chunk.lines.iter().enumerate() {
        let (Some(down), Some(from)) = (drop_at(chunk, at, t), comes_at(chunk, at)) else {
            continue;
        };
        let Some((placed, word)) = line
            .words
            .first()
            .and_then(|placed| Some((placed, chunk.words.get(placed.word)?)))
        else {
            continue;
        };
        // The key word: the line set in the keyword face, or the word the
        // plan pops or marks (a style with no keyword face, a word that
        // face cannot set).
        let key = placed.runs.iter().any(|run| Some(run.font) == key_face)
            || emphasis.pops.iter().any(|(at, _)| *at == word.word)
            || marks.iter().any(|mark| mark.word == word.word);
        let side = Side::of(at, key);
        let since = t.get().saturating_sub(from.get());
        let (left, come) = if sliding { slide(since) } else { (0.0, 1.0) };
        let (dx, dy) = side.offset(left);
        let mut trail = Vec::new();
        if sliding && since < SILK_IN_MS {
            for (copy, alpha) in (1u32..).zip(SILK_TRAIL_ALPHAS) {
                // A copy stands where the line was; before the line started
                // to come in there is none.
                let Some(then) = since.checked_sub(copy * SILK_TRAIL_MS) else {
                    break;
                };
                let (was_x, was_y) = side.offset(slide(then).0);
                trail.push(((was_x - dx, was_y - dy), alpha * out));
            }
        }
        let baseline = line.baseline + down + dy;
        let mut runs = Vec::with_capacity(placed.runs.len());
        let mut x = placed.x;
        for run in &placed.runs {
            let left = line.x + x * line.scale + dx;
            runs.push((
                run,
                Affine::scale_then_translate(line.scale, left, baseline),
            ));
            x += run.width;
        }
        let rest = word_box(line, placed);
        let role = fill_role(style, false, key, word.number, emphasis.numbers);
        let fill = theme.marked_color(role, false);
        lines.push(Standing {
            drawn: Drawn {
                index: placed.word,
                rect: Rect {
                    x: rest.x + dx,
                    y: rest.y + down + dy,
                    ..rest
                },
                scale: line.scale,
                runs,
                fill,
                quiet: fill,
                // The newest line is the spoken word: no look of its own.
                active: false,
                baseline,
                mark: None,
            },
            alpha: come * out,
            key,
            trail,
        });
    }
    lines
}

/// `lay_out` for a stack page: each word of the lines drawn at `t`, where
/// it is drawn, with its fill (opaque: its opacity is `draw`'s).
pub(crate) fn laid_out<'a>(
    chunk: &'a Chunk,
    t: OutMs,
    look: (&StyleSpec, &Theme),
    emphasis: &Emphasis,
    marks: &[Mark],
) -> Vec<Drawn<'a>> {
    let lines = standing(chunk, t, look, emphasis, marks);
    lines.into_iter().map(|line| line.drawn).collect()
}

/// `alpha` of `color`'s own opacity, as `Rgba::with_alpha` takes it.
fn dim(color: Rgba, alpha: f32) -> u8 {
    (f32::from(color.a) * alpha.clamp(0.0, 1.0)).round() as u8
}

/// `transform`, moved by `(dx, dy)`.
fn moved(transform: Affine, (dx, dy): (f32, f32)) -> Affine {
    let [a, b, c, d, e, f] = transform.m;
    Affine {
        m: [a, b, c, d, e + dx, f + dy],
    }
}

/// `draw_marked` for a stack page: under every line its shadow and its
/// glow, then each line's trail and the line, in the order of the lines, so
/// the key word is over the line above it. Glyph runs only, and no layer.
pub(crate) fn draw(
    chunk: &Chunk,
    t: OutMs,
    (style, theme): (&StyleSpec, &Theme),
    emphasis: &Emphasis,
    marks: &[Mark],
    out: &mut Vec<DrawCmd>,
) {
    let lines = standing(chunk, t, (style, theme), emphasis, marks);
    // V6.7 part T (P360, F6): the trail on the newest line only.
    let lines = newest_trail_only(lines);
    let outline = style.stroke_width.max(0.0);
    let shadow = style
        .shadow
        .map(|shadow| (shadow.offset, theme.color(shadow.role), shadow.opacity));
    for line in &lines {
        if let Some((offset, color, opacity)) = shadow {
            let color = color.with_alpha(dim(color, opacity * line.alpha));
            let stroke = (outline > 0.0).then_some(Stroke {
                width: outline,
                color,
            });
            for &(run, transform) in &line.drawn.runs {
                out.push(glyph_run(run, color, stroke, moved(transform, offset)));
            }
        }
        let Some(glow) = style.glow else {
            continue;
        };
        // The key word glows in its own colour; every other line has the
        // same strokes in the shadow's colour, a soft dark edge.
        let (own, edge) = match shadow {
            Some((_, color, _)) if !line.key => (color, SILK_EDGE_ALPHA),
            _ => (line.drawn.fill, glow.alpha),
        };
        for layer in (1..=glow.layers).rev() {
            let stroke = Some(Stroke {
                width: outline + glow.spread * f32::from(layer),
                color: own.with_alpha(dim(own, edge * line.alpha)),
            });
            for &(run, transform) in &line.drawn.runs {
                out.push(glyph_run(run, own.with_alpha(0), stroke, transform));
            }
        }
    }
    for line in &lines {
        // The farthest copy first, the line itself last.
        for &(offset, alpha) in line.trail.iter().rev() {
            let color = line.drawn.fill.with_alpha(dim(line.drawn.fill, alpha));
            for &(run, transform) in &line.drawn.runs {
                out.push(glyph_run(run, color, None, moved(transform, offset)));
            }
        }
        let edge = theme.color(style.stroke);
        let stroke = (outline > 0.0).then(|| Stroke {
            width: outline,
            color: edge.with_alpha(dim(edge, line.alpha)),
        });
        let fill = line.drawn.fill.with_alpha(dim(line.drawn.fill, line.alpha));
        // V6.7 part T (P360, F6): a line with no outline of its own is drawn heavier.
        let stroke = stroke.or(Some(Stroke {
            width: SILK_BODY_STROKE,
            color: fill,
        }));
        for &(run, transform) in &line.drawn.runs {
            out.push(glyph_run(run, fill, stroke, transform));
        }
    }
}

/// V6.7 part T (P360, F6 of 14 December; D-765, DC-39): Silk's thin
/// capitals (Inter 400) were hard to read over a busy picture. Every line is
/// drawn with a stroke of its own fill this wide (in logical pixels at the
/// style's size, scaled with its line; assumption): its letters' stems grow
/// by about a third, as a heavier weight's. A style with an outline keeps it.
pub const SILK_BODY_STROKE: f32 = 3.0;

/// V6.7 part T (P360, F6): roadmap short 5's ghost of a word behind the next
/// ("INTEGRATED" over "TO", "THAT" behind "LINE IS"): words said faster
/// than `SILK_IN_MS` apart came in together, each with its trail. Only the
/// newest line, the last drawn, keeps its trail; it is the spoken word.
fn newest_trail_only(mut lines: Vec<Standing<'_>>) -> Vec<Standing<'_>> {
    let newest = lines.len().saturating_sub(1);
    for line in lines.iter_mut().take(newest) {
        line.trail.clear();
    }
    lines
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use std::collections::BTreeMap;

    use offcut_types::{CaptionPlacement, DurMs, StyleId, TimeMap, WordIdx};

    use super::*;
    use crate::captions::{chunk, words};
    use crate::captions_draw::{draw_marked, lay_out};
    use crate::fonts::FontSet;
    use crate::motion::{CaptionMotion, ShadowSpec};
    use crate::paging::stack::chunk_stack;
    use crate::safe_area::{ZoneId, zone};
    use crate::styles::{Glow, Paging, spec};
    use crate::testing::{transcript, word};
    use crate::theme::FontRole;

    /// One page of four lines, a word every 300 ms from 1 s; the last is
    /// the key word.
    const SAID: [(&str, u32, u32); 4] = [
        ("we", 1_000, 1_300),
        ("moved", 1_300, 1_600),
        ("everything", 1_600, 1_900),
        ("today", 1_900, 2_200),
    ];
    const KEY: u32 = 3;
    const GLOW: Glow = Glow {
        layers: 3,
        spread: 6.0,
        alpha: 0.2,
    };

    /// Bold's row as a style of stack pages coming in as `enter`, its key
    /// word in the script face, with no outline; bare, with no shadow and no
    /// glow: its page is its lines and their trails.
    fn style(enter: MotionPreset, bare: bool) -> StyleSpec {
        let base = spec(StyleId::Bold);
        StyleSpec {
            paging: Paging::Stack { max: 4 },
            keyword_font: Some(FontRole::Script),
            stroke_width: 0.0,
            shadow: if bare { None } else { base.shadow },
            glow: (!bare).then_some(GLOW),
            motion: CaptionMotion {
                enter,
                ..base.motion
            },
            ..base
        }
    }

    fn silk() -> StyleSpec {
        style(MotionPreset::Slide, true)
    }

    fn theme() -> Theme {
        Theme::default_for(StyleId::Bold)
    }

    fn page(style: &StyleSpec) -> Chunk {
        let spoken: Vec<_> = SAID.iter().map(|w| word(w.0, w.1, w.2)).collect();
        let t = transcript(&spoken);
        let map = TimeMap::identity(DurMs::new(10_000));
        let shown = words(&t, &BTreeMap::new(), &map);
        let block = zone(ZoneId::Caption, CaptionPlacement::bottom());
        let look = (style, &theme(), &FontSet::embedded());
        let keys = [WordIdx::new(KEY)];
        let mut pages =
            chunk_stack(&shown, &t.sentences, look, block, (&[], &[]), &keys, 4).unwrap();
        assert_eq!(pages.len(), 1);
        assert_eq!(pages[0].lines.len(), 4);
        pages.remove(0)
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

    /// A glyph run of a list: its text, its fill, its stroke, where it is.
    type Run = (String, Rgba, Option<Stroke>, (f32, f32));

    fn runs(cmds: &[DrawCmd]) -> Vec<Run> {
        cmds.iter()
            .map(|cmd| match cmd {
                DrawCmd::GlyphRun {
                    text,
                    fill,
                    stroke,
                    transform,
                    ..
                } => (
                    text.clone(),
                    *fill,
                    *stroke,
                    (transform.m[4], transform.m[5]),
                ),
                DrawCmd::FillRect { .. }
                | DrawCmd::FillPath { .. }
                | DrawCmd::PushLayer { .. }
                | DrawCmd::PopLayer
                | DrawCmd::Video { .. }
                | DrawCmd::Image { .. }
                | DrawCmd::Backdrop { .. }
                | DrawCmd::Frost { .. } => panic!("a stack page draws glyph runs only: {cmd:?}"),
            })
            .collect()
    }

    fn alpha(share: f32) -> u8 {
        (255.0 * share).round() as u8
    }

    fn close(a: f32, b: f32) -> bool {
        (a - b).abs() < 0.01
    }

    #[test]
    fn the_numbers_are_d_706_s() {
        assert_eq!((SILK_IN_MS, SILK_OUT_MS), (160, 120));
        assert_eq!(SILK_SLIDE_LP, 36.0);
        // QT26 (the founder's Q7): a lighter trail and a darker edge.
        assert_eq!(SILK_TRAIL, 2);
        assert_eq!(SILK_TRAIL_ALPHAS, [0.18, 0.06]);
        assert_eq!(SILK_EDGE_ALPHA, 0.28);
        assert_eq!(SILK_TRAIL_MS, 20);
    }

    #[test]
    fn a_line_comes_in_eased_out_from_its_side() {
        // The start, the middle and the end of the entrance: the share of
        // the way to go and the opacity. Ease-out cubic: 7/8 at half time.
        assert_eq!(slide(0), (1.0, 0.0));
        assert_eq!(slide(SILK_IN_MS / 2), (0.125, 0.875));
        assert_eq!(slide(SILK_IN_MS), (0.0, 1.0));
        assert_eq!(slide(60_000), (0.0, 1.0));
        // The first line from the left, the next from the right, and so on;
        // the key word from below, whatever its line.
        let sides = [0, 1, 2, 3].map(|line| Side::of(line, false));
        assert_eq!(sides, [Side::Left, Side::Right, Side::Left, Side::Right]);
        assert_eq!(Side::of(0, true), Side::Below);
        assert_eq!(Side::of(3, true), Side::Below);
        assert_eq!(Side::Left.offset(1.0), (-SILK_SLIDE_LP, 0.0));
        assert_eq!(Side::Right.offset(1.0), (SILK_SLIDE_LP, 0.0));
        assert_eq!(Side::Below.offset(1.0), (0.0, SILK_SLIDE_LP));
        assert_eq!(Side::Right.offset(0.125), (4.5, 0.0));
        assert_eq!(Side::Below.offset(0.0), (0.0, 0.0));
    }

    #[test]
    fn a_line_s_place_and_opacity_are_the_constants_at_its_start_middle_and_end() {
        let silk = silk();
        let page = page(&silk);
        let rest: Vec<(f32, f32)> = page.lines.iter().map(|l| (l.x, l.baseline)).collect();
        let last = rest[3].1;
        let text = theme().color(silk.fill);

        // The second line ("MOVED", from the right) as its word starts: 36 lp
        // to the right of its place, on the last line's baseline, clear. The
        // first line is in, on the same baseline still (it has not moved).
        let at = runs(&drawn(&page, 1_300, &silk));
        assert_eq!(at.len(), 2, "{at:?}");
        assert_eq!((at[0].0.as_str(), at[0].1), ("WE", text));
        assert!(close(at[0].3.0, rest[0].0) && close(at[0].3.1, last));
        assert_eq!((at[1].0.as_str(), at[1].1), ("MOVED", text.with_alpha(0)));
        assert!(close(at[1].3.0, rest[1].0 + SILK_SLIDE_LP), "{at:?}");
        assert!(close(at[1].3.1, last));

        // Half way in (80 ms): an eighth of the way to go, 7/8 opaque, its
        // two copies behind it (QT26); the line above is already up by a step.
        let at = runs(&drawn(&page, 1_380, &silk));
        assert_eq!(at.len(), 2 + SILK_TRAIL, "{at:?}");
        let (line, copies) = (&at[3], &at[1..3]);
        assert_eq!(
            (line.0.as_str(), line.1),
            ("MOVED", text.with_alpha(alpha(0.875)))
        );
        assert!(close(line.3.0, rest[1].0 + 4.5) && close(line.3.1, last));
        // The farthest copy is drawn first: where the line was 40 and 20 ms
        // before, at 0.06 and 0.18.
        for (copy, (before, opacity)) in copies.iter().zip([(40, 0.06), (20, 0.18)]) {
            let was = SILK_SLIDE_LP * slide(80 - before).0;
            assert_eq!(copy.0, "MOVED");
            assert_eq!(copy.1, text.with_alpha(alpha(opacity)));
            assert!(close(copy.3.0, rest[1].0 + was), "{before}: {copy:?}");
            assert!(close(copy.3.1, last));
            assert!(copy.3.0 > line.3.0, "behind the line, on its way");
        }

        // In (160 ms): at its place across, opaque, with no copy; it stays
        // so until the next line lands.
        for t in [1_300 + SILK_IN_MS, 1_599] {
            let at = runs(&drawn(&page, t, &silk));
            assert_eq!(at.len(), 2, "{t}: {at:?}");
            assert_eq!((at[1].0.as_str(), at[1].1), ("MOVED", text));
            assert!(close(at[1].3.0, rest[1].0) && close(at[1].3.1, last));
        }

        // The third line comes from the left.
        let at = runs(&drawn(&page, 1_600, &silk));
        assert!(close(at[2].3.0, rest[2].0 - SILK_SLIDE_LP), "{at:?}");

        // The key word comes up from below, at its place across: 36 lp
        // under its baseline at its start, 4.5 at the middle, on it at the end.
        let pop = theme().color(silk.pop);
        for (since, down, opacity) in [(0, SILK_SLIDE_LP, 0.0), (80, 4.5, 0.875), (160, 0.0, 1.0)] {
            let at = runs(&drawn(&page, 1_900 + since, &silk));
            let key = at.last().unwrap();
            assert_eq!(
                (key.0.as_str(), key.1),
                ("Today", pop.with_alpha(alpha(opacity)))
            );
            assert!(close(key.3.0, rest[3].0), "{since}: {key:?}");
            assert!(close(key.3.1, last + down), "{since}: {key:?}");
        }
    }

    #[test]
    fn the_trail_is_there_while_a_line_comes_in_and_never_after() {
        let silk = silk();
        let page = page(&silk);
        // What is drawn besides the lines themselves, at each time since the
        // second line's start.
        let copies = |since: u32| runs(&drawn(&page, 1_300 + since, &silk)).len() - 2;
        // A copy stands where the line was: none before the line has been
        // on its way for `SILK_TRAIL_MS`, then one more each 20 ms.
        assert_eq!([0, 19].map(copies), [0, 0]);
        assert_eq!([20, 39].map(copies), [1, 1]);
        // Both of them (QT26) from 40 ms to the end of the entrance, never
        // more.
        for since in (40..SILK_IN_MS).step_by(10) {
            assert_eq!(copies(since), SILK_TRAIL, "{since}");
        }
        // None once the line is in.
        for since in [SILK_IN_MS, SILK_IN_MS + 1, 299] {
            assert_eq!(copies(since), 0, "{since}");
        }
        // No copy has an outline, a shadow or a glow, in the full look too.
        let full = style(MotionPreset::Slide, false);
        let full_page = self::page(&full);
        let at = runs(&drawn(&full_page, 1_380, &full));
        let faint: Vec<&Run> = at
            .iter()
            .filter(|run| run.0 == "MOVED" && run.2.is_none() && run.1.a > 0 && run.1.a < 100)
            .collect();
        // Its two copies (QT26: 0.06 and 0.18 of the line's opacity); its
        // shadow is the third.
        let text = theme().color(full.fill);
        let trail: Vec<&&Run> = faint
            .iter()
            .filter(|run| run.1.with_alpha(255) == text)
            .collect();
        assert_eq!(trail.len(), SILK_TRAIL, "{at:?}");
    }

    #[test]
    fn a_stack_page_s_list_holds_no_layer() {
        // TE-45: a layer with no clip is the whole canvas to the renderer.
        // A stack page has none, clipped or not, at any time it is shown, in
        // the bare look and in the full one (a shadow, a glow), coming in
        // as `Slide` or at once.
        for (enter, bare) in [
            (MotionPreset::Slide, true),
            (MotionPreset::Slide, false),
            (MotionPreset::Pop, false),
            (MotionPreset::Fade, false),
        ] {
            let style = style(enter, bare);
            let page = page(&style);
            let (from, to) = (page.show.start.get(), page.show.end.get());
            for t in (from..=to).step_by(10) {
                let cmds = drawn(&page, t, &style);
                let layered = cmds.iter().any(|cmd| {
                    matches!(cmd, DrawCmd::PushLayer { clip: None, .. })
                        || matches!(cmd, DrawCmd::PushLayer { .. } | DrawCmd::PopLayer)
                });
                assert!(!layered, "{enter:?} at {t}: {cmds:?}");
                // Glyph runs only.
                assert_eq!(runs(&cmds).len(), cmds.len());
            }
        }
    }

    #[test]
    fn the_page_fades_out_at_its_end_and_never_before_its_last_line_is_in() {
        let silk = silk();
        let page = page(&silk);
        let end = page.show.end.get();
        // The last word ends at 2.2 s and the page is shown past it: the
        // fade is the last 120 ms it is shown.
        assert!(end >= 2_200 + SILK_OUT_MS, "{end}");
        let at = |t: u32| leaving(&page, OutMs::new(t));
        assert_eq!(at(1_000), 1.0);
        assert_eq!(at(end - SILK_OUT_MS), 1.0);
        assert_eq!(at(end - SILK_OUT_MS / 2), 0.5);
        assert_eq!(at(end), 0.0);
        // Every line fades together, by its fill's alpha.
        let half = runs(&drawn(&page, end - SILK_OUT_MS / 2, &silk));
        assert_eq!(half.len(), 4);
        assert!(half.iter().all(|run| run.1.a == alpha(0.5)), "{half:?}");
        let before = runs(&drawn(&page, end - SILK_OUT_MS, &silk));
        assert!(before.iter().all(|run| run.1.a == 255));

        // A page swapped for the next as its last word ends: the key word
        // is in at 1.9 s + 160 ms, and only then does the page fade.
        let mut swapped = page.clone();
        swapped.show.end = OutMs::new(2_160);
        let at = |t: u32| leaving(&swapped, OutMs::new(t));
        assert_eq!(at(2_060), 1.0);
        assert_eq!(at(2_110), 0.5);
        // A last word shorter than its entrance: no fade at all.
        swapped.show.end = OutMs::new(2_050);
        for t in [1_900, 2_000, 2_049] {
            assert_eq!(leaving(&swapped, OutMs::new(t)), 1.0);
        }
    }

    #[test]
    fn under_the_lines_a_shadow_and_a_dark_edge_and_the_key_word_glows() {
        let full = style(MotionPreset::Slide, false);
        let page = page(&full);
        let ShadowSpec {
            offset,
            role,
            opacity,
        } = full.shadow.unwrap();
        let (dark, text, pop) = (
            theme().color(role),
            theme().color(full.fill),
            theme().color(full.pop),
        );
        // Every line in and at rest: nothing is on its way.
        let at = runs(&drawn(&page, 2_200, &full));
        let per_line = 1 + usize::from(GLOW.layers);
        assert_eq!(at.len(), 4 * per_line + 4, "{at:?}");
        let (under, over) = at.split_at(4 * per_line);
        // Under: for each line its shadow, moved by the shadow's offset, at
        // its opacity; then the glow's strokes, the widest first, with a
        // clear fill.
        for (line, part) in under.chunks(per_line).enumerate() {
            let rest = (page.lines[line].x, page.lines[line].baseline);
            let shadow = &part[0];
            assert_eq!(shadow.1, dark.with_alpha(alpha(opacity)));
            assert_eq!(shadow.2, None);
            assert!(close(shadow.3.0, rest.0 + offset.0) && close(shadow.3.1, rest.1 + offset.1));
            // The key word glows in its own colour; the other lines have a
            // dark edge.
            let (own, edge) = if line == 3 {
                (pop, GLOW.alpha)
            } else {
                (dark, SILK_EDGE_ALPHA)
            };
            let widths: Vec<f32> = part[1..].iter().map(|run| run.2.unwrap().width).collect();
            assert_eq!(widths, [18.0, 12.0, 6.0], "line {line}");
            for stroked in &part[1..] {
                assert_eq!(stroked.1, own.with_alpha(0));
                assert_eq!(stroked.2.unwrap().color, own.with_alpha(alpha(edge)));
                assert!(close(stroked.3.0, rest.0) && close(stroked.3.1, rest.1));
            }
        }
        // Over: the lines in their order, the key word last, so it is over
        // the line above it; no outline (the style has none). V6.7 part T (P360, F6): each
        // line heavier, a stroke of its own fill.
        let words: Vec<(&str, Rgba)> = over.iter().map(|run| (run.0.as_str(), run.1)).collect();
        assert_eq!(
            words,
            [
                ("WE", text),
                ("MOVED", text),
                ("EVERYTHING", text),
                ("Today", pop)
            ]
        );
        assert!(over.iter().all(|run| {
            run.2
                .is_some_and(|stroke| stroke.width == SILK_BODY_STROKE && stroke.color == run.1)
        }));
        // A line coming in: its shadow and its edge are as faint as it is.
        let at = runs(&drawn(&page, 1_380, &full));
        let coming: Vec<&Run> = at.iter().filter(|run| run.0 == "MOVED").collect();
        assert_eq!(coming[0].1, dark.with_alpha(alpha(opacity * 0.875)));
        let edge = coming[1].2.unwrap().color;
        assert_eq!(edge, dark.with_alpha(alpha(SILK_EDGE_ALPHA * 0.875)));
    }

    #[test]
    fn the_words_of_a_stack_page_are_the_lines_that_stand_and_none_is_spoken() {
        let silk = silk();
        let page = page(&silk);
        let look = (&silk, &theme());
        let laid = |t: u32| lay_out(&page, OutMs::new(t), look, &Emphasis::default(), &[]);
        let texts = |t: u32| -> Vec<String> {
            let text =
                |word: &Drawn<'_>| word.runs.iter().map(|(run, _)| run.text.as_str()).collect();
            laid(t).iter().map(text).collect()
        };
        // Shown a little before its first word: no line yet.
        assert!(page.show.start.get() < 1_000);
        assert!(texts(page.show.start.get()).is_empty());
        assert!(drawn(&page, 999, &silk).is_empty());
        // One more line each time a word starts.
        assert_eq!(texts(1_150), ["WE"]);
        assert_eq!(texts(1_450), ["WE", "MOVED"]);
        assert_eq!(texts(1_750), ["WE", "MOVED", "EVERYTHING"]);
        assert_eq!(texts(2_050), ["WE", "MOVED", "EVERYTHING", "Today"]);
        // Their fills are opaque (the opacity is the draw's): the lines in
        // the style's fill, the key word in its `pop`; no word has the
        // spoken word's look.
        let (text, pop) = (theme().color(silk.fill), theme().color(silk.pop));
        let fills: Vec<Rgba> = laid(1_900).iter().map(|word| word.fill).collect();
        assert_eq!(fills, [text, text, text, pop]);
        assert!(laid(2_050).iter().all(|word| !word.active));
        // A word's box is where the line is drawn: the newest line's is on
        // the last line's baseline.
        let newest = &laid(1_450)[1];
        assert!(close(newest.baseline, page.lines[3].baseline));
        let rest = word_box(&page.lines[1], &page.lines[1].words[0]);
        assert!(close(
            newest.rect.y - rest.y,
            page.lines[3].baseline - page.lines[1].baseline
        ));
        // A number is in the accent when numbers are highlighted; the plan's
        // pop makes a word of a style with no keyword face the key word.
        let plain = StyleSpec {
            keyword_font: None,
            ..silk.clone()
        };
        let plain_page = self::page(&plain);
        let popped = Emphasis {
            pops: vec![(WordIdx::new(KEY), OutMs::new(1_900))],
            numbers: false,
        };
        let look = (&plain, &theme());
        let fills: Vec<Rgba> = lay_out(&plain_page, OutMs::new(2_100), look, &popped, &[])
            .iter()
            .map(|word| word.fill)
            .collect();
        assert_eq!(fills, [text, text, text, pop]);
    }

    #[test]
    fn with_another_entrance_a_stack_page_s_lines_are_there_at_once() {
        let still = style(MotionPreset::None, true);
        let page = page(&still);
        let text = theme().color(still.fill);
        // The second line at its word's start: at its place across, opaque,
        // with no copy; and the page does not fade out.
        let at = runs(&drawn(&page, 1_300, &still));
        assert_eq!(at.len(), 2);
        assert_eq!(at[1].1, text);
        assert!(close(at[1].3.0, page.lines[1].x));
        let end = page.show.end.get();
        let last = runs(&drawn(&page, end - 1, &still));
        assert!(last.iter().all(|run| run.1.a == 255), "{last:?}");
    }

    #[test]
    fn on_a_page_of_lines_slide_is_none() {
        // No row has `Slide` on a page of lines; were one given it, its
        // page is drawn as `None` draws it, at every time.
        let with = |enter: MotionPreset| StyleSpec {
            motion: CaptionMotion {
                enter,
                ..spec(StyleId::Bold).motion
            },
            ..spec(StyleId::Bold)
        };
        let (slid, still) = (with(MotionPreset::Slide), with(MotionPreset::None));
        let spoken: Vec<_> = SAID.iter().map(|w| word(w.0, w.1, w.2)).collect();
        let t = transcript(&spoken);
        let map = TimeMap::identity(DurMs::new(10_000));
        let shown = words(&t, &BTreeMap::new(), &map);
        let block = zone(ZoneId::Caption, CaptionPlacement::bottom());
        let fonts = FontSet::embedded();
        let lines = chunk(&shown, &t.sentences, &slid, &theme(), &fonts, block).unwrap();
        for page in &lines {
            for t in (page.show.start.get()..page.show.end.get()).step_by(40) {
                assert_eq!(drawn(page, t, &slid), drawn(page, t, &still), "{t}");
            }
        }
    }

    /// V6.7 part T (P360, F6): two words said 80 ms apart come in together; only the newer
    /// line keeps its trail, so no ghost of one word stands behind the next.
    #[test]
    fn only_the_newest_line_has_a_trail() {
        let said = [
            ("We", 1_000, 1_070),
            ("moved", 1_080, 1_300),
            ("it", 1_600, 1_800),
        ];
        let spoken: Vec<_> = said.iter().map(|w| word(w.0, w.1, w.2)).collect();
        let t = transcript(&spoken);
        let map = TimeMap::identity(DurMs::new(10_000));
        let shown = words(&t, &BTreeMap::new(), &map);
        let block = zone(ZoneId::Caption, CaptionPlacement::bottom());
        let style = silk();
        let look = (&style, &theme(), &FontSet::embedded());
        let pages = chunk_stack(&shown, &t.sentences, look, block, (&[], &[]), &[], 4).unwrap();
        let page = &pages[0];
        let text = theme().color(style.fill);
        // A copy of a line: its own colour, fainter, with no stroke.
        let copies = |at: &[Run], word: &str| {
            at.iter()
                .filter(|run| run.0 == word && run.2.is_none())
                .filter(|run| (run.1.r, run.1.g, run.1.b) == (text.r, text.g, text.b))
                .filter(|run| run.1.a > 0 && run.1.a < 255)
                .count()
        };
        // At 1 120 ms "WE" came in 120 ms ago and "MOVED" 40 ms ago: both are coming in.
        let at = runs(&drawn(page, 1_120, &style));
        assert_eq!(copies(&at, "WE"), 0, "{at:?}");
        assert_eq!(copies(&at, "MOVED"), SILK_TRAIL);
        // A line coming in alone keeps its trail, as before.
        let at = runs(&drawn(page, 1_050, &style));
        assert_eq!(copies(&at, "WE"), SILK_TRAIL);
    }
}
