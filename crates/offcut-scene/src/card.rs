//! V6.6b (v6.6bimplementation D-669, D-672; Prompt 297): the frame every
//! card is drawn in. A rounded panel in the style's panel colour, laid out in
//! the clip's event zone, with an optional title line and a body the kind
//! fills. It comes in over `CARD_IN_MS` (from `CARD_SCALE_FROM` of its size
//! to all of it, fading in, on `easing::OUT`), stays `hold_ms` after the
//! item's span, and fades over `CARD_OUT_MS`. Every text is shaped at layout
//! (`fit`, on a size ladder): drawing a frame shapes nothing. A card that
//! cannot fit is not laid out, so it is not drawn and not counted (D-672).
//!
//! A card taller than the event zone grows past the zone's top by at most
//! `CARD_GROW` (P297's (U), the founder's B2-Q5), inside the safe area.
//!
//! Glass (D-669, D-680, D-681; Prompt 303): with the look's `glass` a card
//! sits on the frosted picture: a `Frost` in the card's rectangle, the panel
//! at `GLASS_ALPHA` and a light border. The scene sets it
//! (`Scene::with_look`); a frame on a stage draws the solid panel
//! (`events::draw_solid`).

use offcut_types::{Look, OutMs, OutSpan};

use crate::SceneError;
use crate::display_list::{Affine, DrawCmd, FontKey, PathEl, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::{Text, after, text};
use crate::fonts::FontSet;
use crate::frame_layout;
use crate::safe_area::SAFE_AREA;
use crate::theme::{FontRole, Theme};
use crate::zone_panel;

/// The panel's corner radius and the room between its edge and what is in
/// it: `zone_panel.rs`' values, so a card and a panel over a Split's screen
/// are one look (D-669).
pub const CARD_RADIUS: f32 = zone_panel::RADIUS;
pub const CARD_PAD: f32 = zone_panel::PAD;
/// The solid panel's opacity (assumption, CP 1).
pub const CARD_ALPHA: f32 = 0.82;
/// Glass: the panel's opacity over the frosted picture (D-669; assumption,
/// CP 1),
pub const GLASS_ALPHA: f32 = 0.38;
/// how much the frosted picture is darkened under it, so that the card's
/// text is read over a white picture too (assumption, CP 1),
pub const GLASS_DIM: f32 = 0.40;
/// and its light border: this wide, in the text's colour at this opacity.
pub const GLASS_BORDER: f32 = 2.0;
pub const GLASS_BORDER_ALPHA: f32 = 0.25;
/// The entrance: this long, from this share of the card's size,
pub const CARD_IN_MS: u32 = 160;
pub const CARD_SCALE_FROM: f32 = 0.94;
/// and the exit's fade, after the hold.
pub const CARD_OUT_MS: u32 = 200;
/// How far past the event zone's top a card may grow (assumption, CP 1).
pub const CARD_GROW: f32 = 160.0;
/// The title's sizes, the largest first (§8: a header is 44 lp),
pub const CARD_TITLE_MAX: f32 = 44.0;
pub const CARD_TITLE_MIN: f32 = 28.0;
/// and the room between the title and the body.
pub const CARD_TITLE_GAP: f32 = 16.0;
/// The step of every card's size ladder (as `lockup.rs`' 4 lp).
pub const CARD_STEP: f32 = 4.0;

/// A width or a height may be over its room by this much and still fit:
/// the sums of a layout are not exact.
const SLACK: f32 = 0.01;

/// The title line as it is drawn: left in the card, at the theme's text
/// colour.
#[derive(Clone, Debug, PartialEq)]
struct Title {
    text: Text,
    x: f32,
    baseline: f32,
    fill: Rgba,
}

/// A card's frame laid out: where its panel is, where its body goes, and
/// when it is shown.
#[derive(Clone, Debug, PartialEq)]
pub struct Frame {
    rect: Rect,
    body: Rect,
    title: Option<Title>,
    enters: OutMs,
    leaves: OutMs,
    glass: bool,
    panel: Rgba,
    /// The panel and the border of a card on glass.
    glaze: Rgba,
    edge: Rgba,
    /// Where the scene's look put the card (`fit_into`): scaled about the
    /// canvas's origin, then moved. `None`: where it was laid out.
    fit: Option<(f32, f32, f32)>,
}

impl Frame {
    /// The panel, in logical pixels, where it is drawn.
    pub fn rect(&self) -> Rect {
        match self.fit {
            Some((k, dx, dy)) => Rect {
                x: self.rect.x * k + dx,
                y: self.rect.y * k + dy,
                w: self.rect.w * k,
                h: self.rect.h * k,
            },
            None => self.rect,
        }
    }

    /// Where the kind draws: the panel less its padding and the title.
    pub fn body(&self) -> Rect {
        self.body
    }

    /// When the card starts to come in: the item's start.
    pub fn enters(&self) -> OutMs {
        self.enters
    }

    /// When the card starts to fade: the item's end and its hold.
    pub fn leaves(&self) -> OutMs {
        self.leaves
    }

    /// The first instant at which nothing of the card is drawn.
    pub fn gone(&self) -> OutMs {
        after(self.leaves, CARD_OUT_MS)
    }

    /// Whether the look asks for glass behind the card.
    pub fn glass(&self) -> bool {
        self.glass
    }

    /// The look's glass, on or off (`Scene::with_look`).
    pub(crate) fn set_glass(&mut self, glass: bool) {
        self.glass = glass;
    }

    /// Whether the card, as it was laid out, reaches above `zone`: it grew
    /// past the zone's top (`CARD_GROW`).
    pub(crate) fn grew_above(&self, zone: Rect) -> bool {
        self.rect.y < zone.y - SLACK
    }

    /// Draws the card fitted into `zone` at one scale, all of it; with
    /// `None`, where it was laid out. Whether that moved it.
    pub(crate) fn fit_into(&mut self, zone: Option<Rect>) -> bool {
        let fit = zone.and_then(|zone| frame_layout::squeezed(self.rect, zone));
        let moved = fit != self.fit;
        self.fit = fit;
        moved
    }
}

/// `alpha`, a share, as a colour's byte.
fn byte(alpha: f32) -> u8 {
    (alpha * 255.0).round().clamp(0.0, 255.0) as u8
}

/// Adds the outline of `rect` with corners of `radius` to `path`, clockwise,
/// or the other way round: the same shape, mirrored about its middle.
fn rounded(rect: Rect, radius: f32, clockwise: bool, path: &mut Vec<PathEl>) {
    // A quarter circle as one cubic: its handles are this share of the radius.
    const ARC: f32 = 0.552_284_8;
    let r = radius.min(rect.w / 2.0).min(rect.h / 2.0).max(0.0);
    let c = r * (1.0 - ARC);
    let (left, top) = (rect.x, rect.y);
    let (right, bottom) = (rect.x + rect.w, rect.y + rect.h);
    let x = |x: f32| if clockwise { x } else { left + right - x };
    path.extend([
        PathEl::MoveTo(x(left + r), top),
        PathEl::LineTo(x(right - r), top),
        PathEl::CurveTo(x(right - c), top, x(right), top + c, x(right), top + r),
        PathEl::LineTo(x(right), bottom - r),
        PathEl::CurveTo(
            x(right),
            bottom - c,
            x(right - c),
            bottom,
            x(right - r),
            bottom,
        ),
        PathEl::LineTo(x(left + r), bottom),
        PathEl::CurveTo(
            x(left + c),
            bottom,
            x(left),
            bottom - c,
            x(left),
            bottom - r,
        ),
        PathEl::LineTo(x(left), top + r),
        PathEl::CurveTo(x(left), top + c, x(left + c), top, x(left + r), top),
        PathEl::Close,
    ]);
}

/// The border of a card on glass: a ring `GLASS_BORDER` wide just inside
/// `rect`, as one path (its inner outline runs the other way round, so the
/// middle is not filled).
fn border(rect: Rect) -> Vec<PathEl> {
    let inner = Rect {
        x: rect.x + GLASS_BORDER,
        y: rect.y + GLASS_BORDER,
        w: (rect.w - 2.0 * GLASS_BORDER).max(0.0),
        h: (rect.h - 2.0 * GLASS_BORDER).max(0.0),
    };
    let mut path = Vec::new();
    rounded(rect, CARD_RADIUS, true, &mut path);
    rounded(
        inner,
        (CARD_RADIUS - GLASS_BORDER).max(0.0),
        false,
        &mut path,
    );
    path
}

/// The sizes from `max` down to `min` in steps of `CARD_STEP`, the largest
/// first; `max` alone when `min` is above it.
pub fn ladder(max: f32, min: f32) -> impl Iterator<Item = f32> {
    let count = ((max - min) / CARD_STEP).floor().max(0.0) as u32;
    (0..=count).map(move |i| max - CARD_STEP * i as f32)
}

/// The room a card has: the event zone, and `CARD_GROW` above it, inside the
/// safe area.
pub fn room(zone: Rect) -> Rect {
    let top = (zone.y - CARD_GROW).max(SAFE_AREA.y).min(zone.y);
    Rect {
        y: top,
        h: zone.y + zone.h - top,
        ..zone
    }
}

/// The widest a card's title or body may be in `zone`.
pub fn inner_width(zone: Rect) -> f32 {
    (zone.w - 2.0 * CARD_PAD).max(0.0)
}

/// The tallest a card's body may be in `zone`, under `title` when it has one;
/// under zero when the title alone is too tall.
pub(crate) fn body_room(zone: Rect, title: Option<&Text>) -> f32 {
    let title = title.map_or(0.0, |title| title.height() + CARD_TITLE_GAP);
    room(zone).h - 2.0 * CARD_PAD - title
}

/// `string` at the largest of `sizes` at which it is no wider than `width`;
/// `None` when it is wider at every size, or when there is no size. `sizes`
/// are given the largest first.
pub(crate) fn fit(
    string: &str,
    face: (FontKey, &FontSet),
    sizes: impl Iterator<Item = f32>,
    width: f32,
) -> Result<Option<Text>, SceneError> {
    let mut sizes = sizes;
    let Some(top) = sizes.next() else {
        return Ok(None);
    };
    let largest = text(string, face, top)?;
    if largest.width <= width + SLACK {
        return Ok(Some(largest));
    }
    // A text's width follows its size: no size above this one can fit, so
    // none of them is shaped.
    let reach = top * width / largest.width + CARD_STEP;
    for size in sizes.filter(|size| *size <= reach) {
        let shaped = text(string, face, size)?;
        if shaped.width <= width + SLACK {
            return Ok(Some(shaped));
        }
    }
    Ok(None)
}

/// `words` on lines no wider than `width` at `size`, each line as full as
/// it can be; `None` when a word alone is wider than a line.
pub(crate) fn broken(
    words: &[&str],
    face: (FontKey, &FontSet),
    size: f32,
    width: f32,
) -> Result<Option<Vec<Text>>, SceneError> {
    let mut lines: Vec<Text> = Vec::new();
    let mut current = String::new();
    let mut shaped: Option<Text> = None;
    for word in words {
        let longer = if current.is_empty() {
            (*word).to_owned()
        } else {
            format!("{current} {word}")
        };
        let wider = text(&longer, face, size)?;
        if wider.width <= width + 0.01 {
            current = longer;
            shaped = Some(wider);
            continue;
        }
        // The word starts a line of its own.
        let Some(full) = shaped.take() else {
            return Ok(None);
        };
        lines.push(full);
        let alone = text(word, face, size)?;
        if alone.width > width + 0.01 {
            return Ok(None);
        }
        current = (*word).to_owned();
        shaped = Some(alone);
    }
    lines.extend(shaped);
    Ok(Some(lines))
}

/// A card for a body `body` (its width and height) under `title`, shown
/// from `span`'s start until `hold_ms` after its end, then fading. It is as
/// wide as what it holds and centred across `zone`; down the zone it is
/// centred when it fits it, and else rests on the zone's bottom and grows
/// past its top, by `CARD_GROW` at most. `None` when the body or the title
/// is wider than `inner_width(zone)`, or the card is taller than
/// `room(zone)`.
pub(crate) fn frame(
    zone: Rect,
    body: (f32, f32),
    title: Option<Text>,
    span: OutSpan,
    hold_ms: u32,
    (theme, look): (&Theme, Look),
) -> Option<Frame> {
    let (body_w, body_h) = body;
    let held = title
        .as_ref()
        .map_or(body_w, |title| title.width.max(body_w));
    let above = title
        .as_ref()
        .map_or(0.0, |title| title.height() + CARD_TITLE_GAP);
    let (w, h) = (held + 2.0 * CARD_PAD, above + body_h + 2.0 * CARD_PAD);
    let fits = held >= 0.0
        && body_h >= 0.0
        && held <= inner_width(zone) + SLACK
        && body_h <= body_room(zone, title.as_ref()) + SLACK;
    if !fits {
        return None;
    }
    let y = if h <= zone.h {
        zone.y + (zone.h - h) / 2.0
    } else {
        zone.y + zone.h - h
    };
    let rect = Rect {
        x: zone.x + (zone.w - w) / 2.0,
        y,
        w,
        h,
    };
    let inside = (rect.x + CARD_PAD, rect.y + CARD_PAD);
    Some(Frame {
        rect,
        body: Rect {
            x: inside.0,
            y: inside.1 + above,
            w: held,
            h: body_h,
        },
        title: title.map(|text| Title {
            x: inside.0,
            baseline: inside.1 + text.ascent,
            fill: theme.text,
            text,
        }),
        enters: span.start,
        leaves: after(span.end, hold_ms),
        glass: look.glass,
        panel: theme.panel.with_alpha(byte(CARD_ALPHA)),
        glaze: theme.panel.with_alpha(byte(GLASS_ALPHA)),
        edge: theme.text.with_alpha(byte(GLASS_BORDER_ALPHA)),
        fit: None,
    })
}

/// Shown from the item's start until the fade has ended.
pub fn visible_at(frame: &Frame, t: OutMs) -> bool {
    frame.enters <= t && t < frame.gone()
}

/// How much of the entrance has passed at `t`, eased: 0 at the card's start,
/// 1 from `CARD_IN_MS` on.
fn entered(frame: &Frame, t: OutMs) -> f32 {
    let since = t.get().saturating_sub(frame.enters.get());
    if since >= CARD_IN_MS {
        return 1.0;
    }
    bezier(easing::OUT, since as f32 / CARD_IN_MS as f32)
}

/// What is left of the card at `t`: 1 until it leaves, then down to 0 over
/// `CARD_OUT_MS`.
fn remaining(frame: &Frame, t: OutMs) -> f32 {
    let since = t.get().saturating_sub(frame.leaves.get());
    (1.0 - since as f32 / CARD_OUT_MS as f32).clamp(0.0, 1.0)
}

/// Adds `text` as it was shaped, its first glyph's origin at `at` (its left
/// and its baseline), in `fill`, with no stroke: how every text of a card is
/// drawn.
pub(crate) fn push_text(text: &Text, at: (f32, f32), fill: Rgba, out: &mut Vec<DrawCmd>) {
    let mut x = at.0;
    for run in &text.runs {
        out.push(DrawCmd::GlyphRun {
            font: run.font,
            size: run.size,
            glyphs: run.glyphs.clone(),
            fill,
            stroke: None,
            transform: Affine::scale_then_translate(1.0, x, at.1),
            text: run.text.clone(),
        });
        x += run.width;
    }
}

/// Adds the card as it looks at `t`: the panel, the title, then what `body`
/// adds, in one layer while the card comes in or fades, and made smaller
/// about the panel's centre while it comes in. Nothing outside its time,
/// and then `body` is not called.
///
/// With `glass` the card's first command is a `Frost` in its rectangle, at
/// the card's opacity and before its layer (the renderer draws a frost under
/// the whole overlay, and only its own opacity fades it); then the panel at
/// `GLASS_ALPHA` and the border. Only a list whose first command is its one
/// video may hold a frost (D-681): a stage passes `false`.
pub(crate) fn draw_frame(
    frame: &Frame,
    t: OutMs,
    glass: bool,
    out: &mut Vec<DrawCmd>,
    body: impl FnOnce(&mut Vec<DrawCmd>),
) {
    if !visible_at(frame, t) {
        return;
    }
    let e = entered(frame, t);
    let opacity = e * remaining(frame, t);
    let first = out.len();
    if glass {
        out.push(DrawCmd::Frost {
            rect: frame.rect,
            radius: CARD_RADIUS,
            opacity,
            dim: GLASS_DIM,
            plain: frame.panel,
        });
    }
    let layered = opacity < 1.0;
    if layered {
        out.push(DrawCmd::PushLayer {
            opacity,
            clip: None,
        });
    }
    out.push(DrawCmd::FillRect {
        rect: frame.rect,
        radius: CARD_RADIUS,
        color: if glass { frame.glaze } else { frame.panel },
    });
    if glass {
        out.push(DrawCmd::FillPath {
            path: border(frame.rect),
            color: frame.edge,
        });
    }
    if let Some(title) = &frame.title {
        push_text(&title.text, (title.x, title.baseline), title.fill, out);
    }
    body(out);
    if layered {
        out.push(DrawCmd::PopLayer);
    }
    // Where the scene's look put the card, then the entrance about the
    // panel's centre there.
    if let Some((k, dx, dy)) = frame.fit {
        for cmd in out.iter_mut().skip(first) {
            cmd.scale(k);
            cmd.shift(dx, dy);
        }
    }
    let k = CARD_SCALE_FROM + (1.0 - CARD_SCALE_FROM) * e;
    if k < 1.0 {
        let placed = frame.rect();
        let centre = (placed.x + placed.w / 2.0, placed.y + placed.h / 2.0);
        for cmd in out.iter_mut().skip(first) {
            cmd.scale(k);
            cmd.shift(centre.0 * (1.0 - k), centre.1 * (1.0 - k));
        }
    }
}

/// The frame alone, its body `body_height` tall, as wide as the zone lets
/// it be, and empty, under `title` at the largest size of the title's ladder
/// that fits: what `tests/cards.rs` and the frame's snapshot draw, and what
/// every kind's card is drawn in. `None` when it cannot fit, as `frame`, or
/// when the title is too wide at its smallest size.
pub fn bare(
    zone: Rect,
    body_height: f32,
    title: Option<&str>,
    (span, hold_ms): (OutSpan, u32),
    (theme, fonts, look): (&Theme, &FontSet, Look),
) -> Result<Option<Frame>, SceneError> {
    let width = inner_width(zone);
    let title = match title {
        Some(title) => {
            let face = (theme.font(FontRole::Display), fonts);
            let sizes = ladder(CARD_TITLE_MAX, CARD_TITLE_MIN);
            let Some(shaped) = fit(title, face, sizes, width)? else {
                return Ok(None);
            };
            Some(shaped)
        }
        None => None,
    };
    let body = (width, body_height);
    Ok(frame(zone, body, title, span, hold_ms, (theme, look)))
}

/// Adds the frame alone as it looks at `t`: `draw_frame` with nothing in the
/// body, on glass when the frame's look asks.
pub fn draw_bare(frame: &Frame, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_frame(frame, t, frame.glass, out, |_| {});
}

#[cfg(test)]
mod tests {
    use offcut_types::{CaptionPlacement, StyleId};

    use super::*;
    use crate::safe_area::{ZoneId, zone};

    fn event_zone() -> Rect {
        zone(ZoneId::Event, CaptionPlacement::bottom())
    }

    fn span() -> OutSpan {
        OutSpan::new(OutMs::new(1_000), OutMs::new(3_000)).unwrap()
    }

    fn theme() -> Theme {
        Theme::default_for(StyleId::Clean)
    }

    #[test]
    fn a_ladder_steps_down_by_four_and_never_under_its_floor() {
        let sizes: Vec<f32> = ladder(44.0, 28.0).collect();
        assert_eq!(sizes, [44.0, 40.0, 36.0, 32.0, 28.0]);
        // A floor that is not a whole step below: the last size is above it.
        assert_eq!(ladder(40.0, 30.0).collect::<Vec<f32>>(), [40.0, 36.0, 32.0]);
        assert_eq!(ladder(40.0, 48.0).collect::<Vec<f32>>(), [40.0]);
    }

    #[test]
    fn fit_takes_the_largest_size_that_is_not_too_wide() {
        let fonts = FontSet::embedded();
        let face = (theme().font(FontRole::Display), &fonts);
        let words = "Seven reasons to ship today";
        let at_44 = text(words, face, 44.0).unwrap();
        let fits = |width: f32| {
            fit(words, face, ladder(44.0, 28.0), width)
                .unwrap()
                .map(|text| text.runs[0].size)
        };
        assert_eq!(fits(at_44.width), Some(44.0));
        // A little too narrow for 44: the next size down, and so on.
        assert_eq!(fits(at_44.width - 1.0), Some(40.0));
        assert_eq!(fits(at_44.width * 32.0 / 44.0 + 0.5), Some(32.0));
        assert_eq!(fits(at_44.width * 28.0 / 44.0 + 0.5), Some(28.0));
        // Too narrow for the smallest: no text.
        assert_eq!(fits(at_44.width * 27.0 / 44.0), None);
        assert_eq!(fit(words, face, std::iter::empty(), 900.0).unwrap(), None);
    }

    #[test]
    fn a_card_is_centred_in_the_zone_until_it_is_taller_then_it_grows_up() {
        let (zone, theme) = (event_zone(), theme());
        let look = (&theme, Look::none());
        let lay = |body: (f32, f32)| frame(zone, body, None, span(), 1_000, look);
        // 200 lp of body: a card of 256, centred in the zone's 320.
        let small = lay((400.0, 200.0)).unwrap();
        assert_eq!(small.rect().h, 200.0 + 2.0 * CARD_PAD);
        assert_eq!(small.rect().y, zone.y + (320.0 - 256.0) / 2.0);
        assert_eq!(small.rect().x, zone.x + (zone.w - 456.0) / 2.0);
        assert_eq!(small.body().w, 400.0);
        // 400 lp of body: 456 tall, on the zone's bottom, 136 past its top.
        let tall = lay((400.0, 400.0)).unwrap();
        assert_eq!(tall.rect().y + tall.rect().h, zone.y + zone.h);
        assert_eq!(tall.rect().y, zone.y - 136.0);
        // The most a body may be: the zone, the growth, less the padding.
        let most = zone.h + CARD_GROW - 2.0 * CARD_PAD;
        assert_eq!(body_room(zone, None), most);
        assert!(lay((400.0, most)).is_some());
        assert_eq!(lay((400.0, most + 1.0)), None);
        // Wider than the zone lets a body be: no card.
        assert!(lay((inner_width(zone), 100.0)).is_some());
        assert_eq!(lay((inner_width(zone) + 1.0, 100.0)), None);
    }

    #[test]
    fn the_room_never_leaves_the_safe_area() {
        let zone = event_zone();
        assert_eq!(room(zone).y, zone.y - CARD_GROW);
        assert_eq!(room(zone).y + room(zone).h, zone.y + zone.h);
        // A zone near the safe area's top grows only as far as the area.
        let high = Rect {
            y: SAFE_AREA.y + 50.0,
            ..zone
        };
        assert_eq!(room(high).y, SAFE_AREA.y);
        assert_eq!(room(high).h, 370.0);
    }

    fn glass() -> Look {
        Look {
            glass: true,
            ..Look::none()
        }
    }

    fn drawn(frame: &Frame, t: u32) -> Vec<DrawCmd> {
        let mut out = Vec::new();
        draw_bare(frame, OutMs::new(t), &mut out);
        out
    }

    #[test]
    fn a_card_on_glass_is_a_frost_then_its_panel_and_its_border() {
        let (zone, theme) = (event_zone(), theme());
        let lay = |look: Look| frame(zone, (300.0, 100.0), None, span(), 500, (&theme, look));
        let (plain, glazed) = (lay(Look::none()).unwrap(), lay(glass()).unwrap());
        assert!(!plain.glass() && glazed.glass());
        // Without glass: the solid panel of P297, and nothing else.
        let solid = DrawCmd::FillRect {
            rect: plain.rect(),
            radius: 28.0,
            color: theme.panel.with_alpha(209),
        };
        assert_eq!(drawn(&plain, 2_000), std::slice::from_ref(&solid));
        // On glass: the frost at the card's opacity, with the solid panel's
        // colour for a device that cannot blur; the panel at `GLASS_ALPHA`;
        // the border in the text's colour at a quarter.
        let held = drawn(&glazed, 2_000);
        assert_eq!(
            held[..2],
            [
                DrawCmd::Frost {
                    rect: glazed.rect(),
                    radius: 28.0,
                    opacity: 1.0,
                    dim: GLASS_DIM,
                    plain: theme.panel.with_alpha(209),
                },
                DrawCmd::FillRect {
                    rect: glazed.rect(),
                    radius: 28.0,
                    color: theme.panel.with_alpha(97),
                },
            ]
        );
        assert!(
            matches!(&held[2], DrawCmd::FillPath { color, .. } if *color == theme.text.with_alpha(64))
        );
        assert_eq!(held.len(), 3);
        // The same frame drawn solid (a stage's): the solid panel.
        let mut on_a_stage = Vec::new();
        draw_frame(&glazed, OutMs::new(2_000), false, &mut on_a_stage, |_| {});
        assert_eq!(on_a_stage, [solid]);
    }

    #[test]
    fn a_frost_fades_and_grows_with_its_card_and_stands_before_its_layer() {
        let (zone, theme) = (event_zone(), theme());
        let card = frame(zone, (300.0, 100.0), None, span(), 500, (&theme, glass())).unwrap();
        // Half way in, and half way out (the span ends at 3,000; the hold is 500).
        for t in [1_000 + CARD_IN_MS / 2, 3_500 + CARD_OUT_MS / 2] {
            let cmds = drawn(&card, t);
            let [
                DrawCmd::Frost { rect, opacity, .. },
                DrawCmd::PushLayer { opacity: layer, .. },
                DrawCmd::FillRect { rect: panel, .. },
                ..,
            ] = cmds.as_slice()
            else {
                panic!("at {t}: {cmds:?}");
            };
            assert!(0.0 < *opacity && *opacity < 1.0, "at {t}: {opacity}");
            assert_eq!(opacity, layer, "at {t}: one opacity");
            assert_eq!(rect, panel, "at {t}: the frost is the panel's rectangle");
            assert_eq!(cmds.last(), Some(&DrawCmd::PopLayer));
        }
        let coming_in = drawn(&card, 1_000 + CARD_IN_MS / 2);
        let DrawCmd::Frost { rect, radius, .. } = &coming_in[0] else {
            panic!("{coming_in:?}");
        };
        assert!(
            rect.w < card.rect().w && *radius < CARD_RADIUS,
            "smaller on its way in"
        );
        let centre = |r: &Rect| (r.x + r.w / 2.0, r.y + r.h / 2.0);
        let (a, b) = (centre(rect), centre(&card.rect()));
        assert!((a.0 - b.0).abs() < 0.01 && (a.1 - b.1).abs() < 0.01);
    }

    /// The corners of a path's lines and the ends of its curves.
    fn ends(path: &[PathEl]) -> Vec<(f32, f32)> {
        path.iter()
            .filter_map(|el| match *el {
                PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => Some((x, y)),
                PathEl::QuadTo(_, _, x, y) | PathEl::CurveTo(_, _, _, _, x, y) => Some((x, y)),
                PathEl::Close => None,
            })
            .collect()
    }

    /// Twice the area inside `points`, signed by the way round they run.
    fn turn(points: &[(f32, f32)]) -> f32 {
        let next = points.iter().cycle().skip(1);
        points
            .iter()
            .zip(next)
            .map(|(a, b)| a.0 * b.1 - b.0 * a.1)
            .sum()
    }

    #[test]
    fn the_border_is_a_ring_two_wide_just_inside_the_panel() {
        let rect = Rect {
            x: 100.0,
            y: 200.0,
            w: 400.0,
            h: 300.0,
        };
        let path = border(rect);
        let closes: Vec<usize> = (0..path.len())
            .filter(|i| path[*i] == PathEl::Close)
            .collect();
        assert_eq!(closes.len(), 2, "two outlines");
        let (outer, inner) = path.split_at(closes[0] + 1);
        let reach = |points: &[(f32, f32)]| {
            let xs = points.iter().map(|p| p.0);
            let ys = points.iter().map(|p| p.1);
            (
                xs.clone().fold(f32::MAX, f32::min),
                ys.clone().fold(f32::MAX, f32::min),
                xs.fold(f32::MIN, f32::max),
                ys.fold(f32::MIN, f32::max),
            )
        };
        let (outer, inner) = (ends(outer), ends(inner));
        assert_eq!(reach(&outer), (100.0, 200.0, 500.0, 500.0));
        assert_eq!(reach(&inner), (102.0, 202.0, 498.0, 498.0));
        // They run opposite ways, so the fill is the ring between them.
        assert!(turn(&outer) > 0.0 && turn(&inner) < 0.0);
        // A corner's curve starts a radius from the corner.
        assert!(outer.contains(&(128.0, 200.0)) && inner.contains(&(128.0, 202.0)));
    }

    /// A colour's channel as light (sRGB's curve).
    fn light(channel: f32) -> f32 {
        let c = channel / 255.0;
        if c <= 0.040_45 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    }

    fn luminance([r, g, b]: [f32; 3]) -> f32 {
        0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b)
    }

    #[test]
    fn a_card_s_text_is_read_on_glass_over_a_white_picture() {
        // The lightest a card's ground can be: a white picture, darkened by
        // `GLASS_DIM`, under the panel at `GLASS_ALPHA`. The text's contrast
        // on it is at least 4.5 to 1 in every style.
        for style in [StyleId::Clean, StyleId::Bold, StyleId::Tech] {
            let theme = Theme::default_for(style);
            let under = 255.0 * (1.0 - GLASS_DIM);
            let ground = [theme.panel.r, theme.panel.g, theme.panel.b]
                .map(|panel| under * (1.0 - GLASS_ALPHA) + f32::from(panel) * GLASS_ALPHA);
            let text = [theme.text.r, theme.text.g, theme.text.b].map(f32::from);
            let contrast = (luminance(text) + 0.05) / (luminance(ground) + 0.05);
            assert!(contrast >= 4.5, "{style:?}: {contrast}");
        }
    }

    #[test]
    fn a_card_fitted_into_a_zone_is_drawn_there_whole() {
        let (zone, theme) = (event_zone(), theme());
        // Taller than the zone: it grew past the zone's top.
        let tall = (300.0, zone.h + 40.0 - 2.0 * CARD_PAD);
        let mut card = frame(zone, tall, None, span(), 500, (&theme, glass())).unwrap();
        let laid = card.rect();
        assert!(card.grew_above(zone) && laid.h > zone.h);
        assert!(card.fit_into(Some(zone)), "it moves");
        assert!(!card.fit_into(Some(zone)), "and not twice");
        let placed = card.rect();
        assert!((placed.h - zone.h).abs() < 0.01 && (placed.y - zone.y).abs() < 0.01);
        assert!(
            (placed.w / laid.w - placed.h / laid.h).abs() < 1e-4,
            "one scale"
        );
        // Everything of it is drawn there: the frost, the panel, the border.
        let held = drawn(&card, 2_000);
        let (DrawCmd::Frost { rect: frost, .. }, DrawCmd::FillRect { rect: panel, .. }) =
            (&held[0], &held[1])
        else {
            panic!("{held:?}");
        };
        assert_eq!((*frost, *panel), (placed, placed));
        let DrawCmd::FillPath { path, .. } = &held[2] else {
            panic!("{held:?}");
        };
        for (x, y) in ends(path) {
            let across = placed.x - 0.01 <= x && x <= placed.x + placed.w + 0.01;
            assert!(across && placed.y - 0.01 <= y && y <= placed.y + placed.h + 0.01);
        }
        // Where it was laid out again.
        assert!(card.fit_into(None));
        assert_eq!(card.rect(), laid);
        // A card that fits the zone never grew.
        let short = frame(zone, (300.0, 100.0), None, span(), 500, (&theme, glass())).unwrap();
        assert!(!short.grew_above(zone));
    }
}
