//! Versus (V6.6b, v6.6bimplementation section 8, D-666, D-667; Prompt 301):
//! two sides compared on a card, a panel a side with "VS" between them.
//! Each side is its label and, when both numbers were spoken, its number
//! over a bar. The left side and the mark are there from the card's start;
//! the right side comes in at the item's mark (the first word of the right
//! number), else at the middle of the span.
//!
//! The bars are in proportion to the larger number, which is full; the
//! larger number pulses once when the right bar has filled. A bar says that
//! the two numbers measure the same thing: bars are drawn only when the two
//! have the same unit and neither is below zero (`bars_drawn`), and without
//! bars nothing pulses. The numbers are the `Quantity`s `validate` read
//! from the words (D-667): never a text the model wrote. Every text is
//! shaped at layout; a comparison that cannot fit the zone at its smallest
//! sizes is not laid out (D-672).

use offcut_types::{Look, OutMs, OutSpan, Quantity};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, FontKey, Rect, Rgba};
use crate::easing::{self, Easing, bezier, ease};
use crate::events::number_moment::NUMBER_TRACK_ALPHA;
use crate::events::{Text, after, text};
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// What stands between the two sides, its size, and the room on each side
/// of it.
pub const VERSUS_MARK: &str = "VS";
pub const VERSUS_MARK_SIZE: f32 = 44.0;
pub const VERSUS_MARK_GAP: f32 = 24.0;
/// A side's own panel: its padding, its corner radius, the strength of the
/// text colour it is filled with, and the narrowest it is drawn.
pub const VERSUS_SIDE_PAD: f32 = 16.0;
pub const VERSUS_SIDE_RADIUS: f32 = 16.0;
pub const VERSUS_SIDE_ALPHA: f32 = 0.10;
pub const VERSUS_SIDE_MIN_WIDTH: f32 = 240.0;
/// A label's sizes, the largest first, the most lines it is set on, and
/// the room between two lines as a share of its size (assumptions, CP 1).
pub const VERSUS_LABEL_MAX: f32 = 36.0;
pub const VERSUS_LABEL_MIN: f32 = 24.0;
pub const VERSUS_LABEL_LINES: usize = 3;
pub const VERSUS_LINE_GAP: f32 = 0.12;
/// A number's sizes, and the room between it and the label above.
pub const VERSUS_VALUE_MAX: f32 = 72.0;
pub const VERSUS_VALUE_MIN: f32 = 40.0;
pub const VERSUS_VALUE_GAP: f32 = 8.0;
/// A bar: its height, the room between it and the number above, the share
/// the smaller is drawn at at least, and how long it takes to fill.
pub const VERSUS_BAR_HEIGHT: f32 = 16.0;
pub const VERSUS_BAR_GAP: f32 = 10.0;
pub const VERSUS_BAR_MIN_SHARE: f32 = 0.08;
pub const VERSUS_BAR_MS: u32 = 500;
/// The right side fades in over this long, rising this far.
pub const VERSUS_SIDE_IN_MS: u32 = 200;
pub const VERSUS_SIDE_RISE: f32 = 12.0;
/// The larger number's pulse: to this share of its size and back, over
/// this long.
pub const VERSUS_PULSE: f32 = 1.12;
pub const VERSUS_PULSE_MS: u32 = 320;
/// The card stays this long after the item's last word, then fades
/// (section 8).
pub const VERSUS_HOLD_MS: u32 = 1_500;

/// How a bar fills: no overshoot, so it never passes its share.
const MOTION: Easing = Easing::EaseOutCubic;

/// A side's number: its text, the centre it is drawn about, its baseline,
/// and under it the bar's track with the share of it that fills.
#[derive(Clone, Debug, PartialEq)]
struct Value {
    text: Text,
    centre_x: f32,
    baseline: f32,
    bar: Option<(Rect, f32)>,
}

/// One side: its panel, its label's lines (each with its left and its
/// baseline), its number, and when it comes in.
#[derive(Clone, Debug, PartialEq)]
struct Side {
    panel: Rect,
    label: Vec<(Text, f32, f32)>,
    value: Option<Value>,
    at: OutMs,
}

/// A Versus laid out: its card, the mark between its sides, and each side.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    mark: (Text, f32, f32),
    left: Side,
    right: Side,
    /// Whether the right side's number is the one that pulses (else the
    /// left's), and when; none when no number is the larger.
    pulse: Option<(bool, OutMs)>,
    ink: Rgba,
    accent: Rgba,
}

impl Track {
    /// The card the comparison is drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// When the right side comes in.
    pub fn right_at(&self) -> OutMs {
        self.right.at
    }

    /// Whether the two numbers are drawn with bars (`bars_drawn`).
    pub fn has_bars(&self) -> bool {
        let bar = |side: &Side| side.value.as_ref().is_some_and(|value| value.bar.is_some());
        bar(&self.left) && bar(&self.right)
    }

    /// When the larger number's pulse starts; none when nothing pulses.
    pub fn pulse_at(&self) -> Option<OutMs> {
        self.pulse.map(|(_, at)| at)
    }
}

/// Whether two numbers are drawn with bars in proportion: they have the
/// same unit, neither is below zero, and the larger is above it.
pub fn bars_drawn(left: &Quantity, right: &Quantity) -> bool {
    let whole = |q: &Quantity| q.value.is_finite() && q.value >= 0.0;
    left.unit == right.unit && whole(left) && whole(right) && left.value.max(right.value) > 0.0
}

/// A label on lines no wider than `width` at the largest size of its ladder
/// from `from` down at which it takes `VERSUS_LABEL_LINES` at most.
fn label_lines(
    words: &[&str],
    face: (FontKey, &FontSet),
    from: f32,
    width: f32,
) -> Result<Option<(f32, Vec<Text>)>, SceneError> {
    for size in card::ladder(from, VERSUS_LABEL_MIN) {
        if let Some(lines) = card::broken(words, face, size, width)?
            && lines.len() <= VERSUS_LABEL_LINES
        {
            return Ok(Some((size, lines)));
        }
    }
    Ok(None)
}

/// Two labels set at one size: the size, the left's lines, the right's.
type Labels = (f32, Vec<Text>, Vec<Text>);

/// Both labels at one size, the largest from `from` down at which each
/// takes its lines inside `width`.
fn labels(
    (left, right): (&[&str], &[&str]),
    face: (FontKey, &FontSet),
    from: f32,
    width: f32,
) -> Result<Option<Labels>, SceneError> {
    let mut from = from;
    // One side's size is the other's most: at most two passes a side.
    loop {
        let Some((a, first)) = label_lines(left, face, from, width)? else {
            return Ok(None);
        };
        let Some((b, second)) = label_lines(right, face, a, width)? else {
            return Ok(None);
        };
        if (a - b).abs() < 0.01 {
            return Ok(Some((b, first, second)));
        }
        from = b;
    }
}

/// How tall `count` lines of height `line` are at `size`, with their gaps.
fn block(count: usize, line: f32, size: f32) -> f32 {
    line * count as f32 + size * VERSUS_LINE_GAP * count.saturating_sub(1) as f32
}

/// The widest of `lines`.
fn widest(lines: &[Text]) -> f32 {
    lines.iter().map(|line| line.width).fold(0.0, f32::max)
}

/// What both sides share: the labels' lines and their measures, and the
/// numbers' texts.
struct Set {
    size: f32,
    line: f32,
    lines: (Vec<Text>, Vec<Text>),
    values: Option<(Text, Text)>,
}

impl Set {
    /// How tall the labels' room is: the taller label's.
    fn label_room(&self) -> f32 {
        let most = self.lines.0.len().max(self.lines.1.len());
        block(most, self.line, self.size)
    }

    /// How tall the numbers' room is, with a bar's when they have bars.
    fn value_room(&self, bars: bool) -> f32 {
        let Some((left, right)) = &self.values else {
            return 0.0;
        };
        let bar = if bars {
            VERSUS_BAR_GAP + VERSUS_BAR_HEIGHT
        } else {
            0.0
        };
        VERSUS_VALUE_GAP + left.height().max(right.height()) + bar
    }
}

/// The largest texts that fit a side `width` wide and `room` tall: the
/// numbers first (the largest size both fit), then the labels under what is
/// left.
fn fitted(
    (left, right): (&str, &str),
    values: Option<(&Quantity, &Quantity)>,
    (width, room, bars): (f32, f32, bool),
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Set>, SceneError> {
    let left: Vec<&str> = left.split_whitespace().collect();
    let right: Vec<&str> = right.split_whitespace().collect();
    if left.is_empty() || right.is_empty() {
        return Ok(None);
    }
    let body = (theme.font(FontRole::Body), fonts);
    let display = (theme.font(FontRole::Display), fonts);
    // Without numbers there is one pass, with no number in it.
    let sizes: Vec<Option<f32>> = match values {
        Some(_) => card::ladder(VERSUS_VALUE_MAX, VERSUS_VALUE_MIN)
            .map(Some)
            .collect(),
        None => vec![None],
    };
    for value_size in sizes {
        let shaped = match (values, value_size) {
            (Some((a, b)), Some(size)) => {
                let pair = (
                    text(&a.display, display, size)?,
                    text(&b.display, display, size)?,
                );
                if pair.0.width > width + 0.01 || pair.1.width > width + 0.01 {
                    continue;
                }
                Some(pair)
            }
            (Some(_), None) | (None, Some(_)) | (None, None) => None,
        };
        let mut from = VERSUS_LABEL_MAX;
        while let Some((size, first, second)) = labels((&left, &right), body, from, width)? {
            let line = first
                .iter()
                .chain(&second)
                .map(Text::height)
                .fold(0.0, f32::max);
            let set = Set {
                size,
                line,
                lines: (first, second),
                values: shaped.clone(),
            };
            if set.label_room() + set.value_room(bars) <= room + 0.01 {
                return Ok(Some(set));
            }
            from = size - card::CARD_STEP;
            if from < VERSUS_LABEL_MIN {
                break;
            }
        }
    }
    Ok(None)
}

/// `left` against `right` in the event zone `zone`, with their numbers when
/// both are given, shown over `span` and held `VERSUS_HOLD_MS`. The right
/// side comes in at `at` (kept inside the span), else at the span's middle.
/// The card keeps to the zone. `None` when a label is blank, or the two
/// sides cannot fit at their smallest sizes.
pub fn layout(
    sides: (&str, &str),
    values: Option<(&Quantity, &Quantity)>,
    (span, at): (OutSpan, Option<OutMs>),
    zone: Rect,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let display = (theme.font(FontRole::Display), fonts);
    let mark = text(VERSUS_MARK, display, VERSUS_MARK_SIZE)?;
    let between = mark.width + 2.0 * VERSUS_MARK_GAP;
    let side_most = (card::inner_width(zone) - between) / 2.0;
    let width = side_most - 2.0 * VERSUS_SIDE_PAD;
    let room = zone.h - 2.0 * card::CARD_PAD - 2.0 * VERSUS_SIDE_PAD;
    if width <= 0.0 || room <= 0.0 || mark.height() > room {
        return Ok(None);
    }
    let bars = values.is_some_and(|(left, right)| bars_drawn(left, right));
    let Some(set) = fitted(sides, values, (width, room, bars), (theme, fonts))? else {
        return Ok(None);
    };

    // Both sides are as wide as the widest thing either holds.
    let mut held = widest(&set.lines.0).max(widest(&set.lines.1));
    if let Some((left, right)) = &set.values {
        held = held.max(left.width).max(right.width);
    }
    let side_w = (held + 2.0 * VERSUS_SIDE_PAD)
        .max(VERSUS_SIDE_MIN_WIDTH)
        .min(side_most);
    let (label_room, value_room) = (set.label_room(), set.value_room(bars));
    let body = (
        2.0 * side_w + between,
        label_room + value_room + 2.0 * VERSUS_SIDE_PAD,
    );
    let look = (theme, Look::none());
    let Some(frame) = card::frame(zone, body, None, span, VERSUS_HOLD_MS, look) else {
        return Ok(None);
    };
    let body = frame.body();

    let middle = span.start.get() + (span.end.get() - span.start.get()) / 2;
    let right_at = at.map_or(middle, |at| {
        at.get().clamp(span.start.get(), span.end.get())
    });
    let shares = values.filter(|_| bars).map(|(left, right)| {
        let larger = left.value.max(right.value);
        let share = |q: &Quantity| ((q.value / larger) as f32).clamp(VERSUS_BAR_MIN_SHARE, 1.0);
        (share(left), share(right))
    });
    let Set {
        size,
        line,
        lines,
        values: texts,
    } = set;
    let (left_text, right_text) = match texts {
        Some((left, right)) => (Some(left), Some(right)),
        None => (None, None),
    };
    let side = |x: f32, lines: Vec<Text>, value: Option<Text>, share: Option<f32>, at: OutMs| {
        let panel = Rect {
            x,
            y: body.y,
            w: side_w,
            h: body.h,
        };
        let centre_x = x + side_w / 2.0;
        let top = panel.y + VERSUS_SIDE_PAD;
        // A label of fewer lines is centred down the labels' room.
        let own = block(lines.len(), line, size);
        let first = top + (label_room - own) / 2.0;
        let label = lines
            .into_iter()
            .enumerate()
            .map(|(i, text)| {
                let baseline = first + (line + size * VERSUS_LINE_GAP) * i as f32 + text.ascent;
                let left = centre_x - text.width / 2.0;
                (text, left, baseline)
            })
            .collect();
        let value = value.map(|text| {
            let under = top + label_room + VERSUS_VALUE_GAP;
            let bar = share.map(|share| {
                let rail = Rect {
                    x: x + VERSUS_SIDE_PAD,
                    y: panel.y + panel.h - VERSUS_SIDE_PAD - VERSUS_BAR_HEIGHT,
                    w: side_w - 2.0 * VERSUS_SIDE_PAD,
                    h: VERSUS_BAR_HEIGHT,
                };
                (rail, share)
            });
            Value {
                baseline: under + text.ascent,
                centre_x,
                text,
                bar,
            }
        });
        Side {
            panel,
            label,
            value,
            at,
        }
    };
    let left = side(
        body.x,
        lines.0,
        left_text,
        shares.map(|shares| shares.0),
        frame.enters(),
    );
    let right = side(
        body.x + side_w + between,
        lines.1,
        right_text,
        shares.map(|shares| shares.1),
        OutMs::new(right_at),
    );
    // The larger pulses once the right bar has filled; equal numbers do not.
    let pulse = values.filter(|_| bars).and_then(|(a, b)| {
        let at = after(OutMs::new(right_at), VERSUS_BAR_MS);
        (a.value != b.value).then_some((b.value > a.value, at))
    });
    let mark_x = body.x + side_w + (between - mark.width) / 2.0;
    let mark_baseline = body.y + body.h / 2.0 + (mark.ascent - mark.descent) / 2.0;
    Ok(Some(Track {
        frame,
        mark: (mark, mark_x, mark_baseline),
        left,
        right,
        pulse,
        ink: theme.text,
        accent: theme.accent,
    }))
}

/// How large the pulsing number is `since` ms after its pulse began: 1,
/// up to `VERSUS_PULSE` half way, and 1 again.
fn pulse(since: u32) -> f32 {
    if since >= VERSUS_PULSE_MS {
        return 1.0;
    }
    let x = since as f32 / VERSUS_PULSE_MS as f32;
    1.0 + (VERSUS_PULSE - 1.0) * 4.0 * x * (1.0 - x)
}

/// Adds one side as it looks `since` ms after it came in: `entered` of the
/// way in, its number `k` times its size.
fn draw_side(
    track: &Track,
    side: &Side,
    (since, entered, k): (u32, f32, f32),
    out: &mut Vec<DrawCmd>,
) {
    let entering = entered < 1.0;
    if entering {
        out.push(DrawCmd::PushLayer {
            opacity: entered,
            clip: None,
        });
    }
    let first = out.len();
    let faint = |strength: f32| {
        track
            .ink
            .with_alpha((f32::from(track.ink.a) * strength).round() as u8)
    };
    out.push(DrawCmd::FillRect {
        rect: side.panel,
        radius: VERSUS_SIDE_RADIUS,
        color: faint(VERSUS_SIDE_ALPHA),
    });
    for (line, x, baseline) in &side.label {
        card::push_text(line, (*x, *baseline), track.ink, out);
    }
    if let Some(value) = &side.value {
        let from = out.len();
        let x = value.centre_x - value.text.width / 2.0;
        card::push_text(&value.text, (x, value.baseline), track.ink, out);
        if k != 1.0 {
            // About the number's own middle.
            let middle = value.baseline - (value.text.ascent - value.text.descent) / 2.0;
            for cmd in out.iter_mut().skip(from) {
                cmd.scale(k);
                cmd.shift(value.centre_x * (1.0 - k), middle * (1.0 - k));
            }
        }
        if let Some((rail, share)) = value.bar {
            out.push(DrawCmd::FillRect {
                rect: rail,
                radius: rail.h / 2.0,
                color: faint(NUMBER_TRACK_ALPHA),
            });
            let filled = ease(MOTION, since as f32 / VERSUS_BAR_MS as f32);
            let w = (rail.w * share * filled).min(rail.w);
            if w > 0.0 {
                out.push(DrawCmd::FillRect {
                    rect: Rect { w, ..rail },
                    radius: (rail.h / 2.0).min(w / 2.0),
                    color: track.accent,
                });
            }
        }
    }
    let dy = VERSUS_SIDE_RISE * (1.0 - entered);
    if dy != 0.0 {
        for cmd in out.iter_mut().skip(first) {
            cmd.shift(0.0, dy);
        }
    }
    if entering {
        out.push(DrawCmd::PopLayer);
    }
}

/// Adds the comparison as it looks at `t`: its card, the left side, the
/// mark, and the right side from its time; nothing outside the card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    let since = |from: OutMs| t.get().checked_sub(from.get());
    let size = |right: bool| match track.pulse {
        Some((side, at)) if side == right => since(at).map_or(1.0, pulse),
        Some(_) | None => 1.0,
    };
    card::draw_frame(&track.frame, t, glass, out, |out| {
        // The left side comes in with the card: no entrance of its own.
        if let Some(into) = since(track.left.at) {
            draw_side(track, &track.left, (into, 1.0, size(false)), out);
        }
        let (mark, x, baseline) = &track.mark;
        card::push_text(mark, (*x, *baseline), track.accent, out);
        if let Some(into) = since(track.right.at) {
            let entered = if into >= VERSUS_SIDE_IN_MS {
                1.0
            } else {
                bezier(easing::OUT, into as f32 / VERSUS_SIDE_IN_MS as f32)
            };
            draw_side(track, &track.right, (into, entered, size(true)), out);
        }
    });
}

#[cfg(test)]
mod tests {
    use offcut_types::{CaptionPlacement, StyleId, Unit};

    use super::*;
    use crate::safe_area::{ZoneId, zone};

    fn q(value: f64, unit: Unit, display: &str) -> Quantity {
        Quantity {
            value,
            unit,
            display: display.to_owned(),
        }
    }

    fn lay(
        sides: (&str, &str),
        values: Option<(&Quantity, &Quantity)>,
        at: Option<u32>,
    ) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        let span = OutSpan::new(OutMs::new(1_000), OutMs::new(5_000)).unwrap();
        let zone = zone(ZoneId::Event, CaptionPlacement::bottom());
        let at = at.map(OutMs::new);
        layout(
            sides,
            values,
            (span, at),
            zone,
            (&theme, &FontSet::embedded()),
        )
        .unwrap()
    }

    fn rects(track: &Track, t: u32) -> Vec<Rect> {
        let mut out = Vec::new();
        draw(track, OutMs::new(t), &mut out);
        out.iter()
            .filter_map(|cmd| {
                if let DrawCmd::FillRect { rect, .. } = cmd {
                    Some(*rect)
                } else {
                    None
                }
            })
            .collect()
    }

    #[test]
    fn the_right_side_comes_in_at_its_mark_else_at_the_span_s_middle() {
        let sides = ("By hand", "In a batch");
        assert_eq!(
            lay(sides, None, None).unwrap().right_at(),
            OutMs::new(3_000)
        );
        assert_eq!(
            lay(sides, None, Some(4_200)).unwrap().right_at(),
            OutMs::new(4_200)
        );
        // A mark outside the span is kept inside it.
        assert_eq!(
            lay(sides, None, Some(200)).unwrap().right_at(),
            OutMs::new(1_000)
        );
        assert_eq!(
            lay(sides, None, Some(9_000)).unwrap().right_at(),
            OutMs::new(5_000)
        );
        // The card and the left panel before it; the right panel from it.
        let track = lay(sides, None, Some(4_200)).unwrap();
        assert_eq!(rects(&track, 4_199).len(), 2);
        assert_eq!(rects(&track, 4_200).len(), 3);
    }

    #[test]
    fn the_two_panels_are_the_same_size_on_each_side_of_the_mark() {
        let track = lay(("By hand", "In one long batch on a Sunday"), None, None).unwrap();
        let (left, right) = (track.left.panel, track.right.panel);
        assert_eq!((left.w, left.h, left.y), (right.w, right.h, right.y));
        let body = track.frame.body();
        assert!((left.x - body.x).abs() < 0.01);
        assert!((right.x + right.w - (body.x + body.w)).abs() < 0.01);
        let (mark, x, _) = &track.mark;
        let centre = x + mark.width / 2.0;
        assert!(
            (centre - (body.x + body.w / 2.0)).abs() < 0.01,
            "VS in the middle"
        );
        assert!(track.right.label.len() > 1, "a long label takes lines");
    }

    #[test]
    fn bars_are_in_proportion_to_the_larger_which_is_full() {
        let (a, b) = (
            q(3.0, Unit::Hours, "3 hours"),
            q(12.0, Unit::Hours, "12 hours"),
        );
        let track = lay(("By hand", "In a batch"), Some((&a, &b)), None).unwrap();
        assert!(track.has_bars());
        let share = |side: &Side| side.value.as_ref().unwrap().bar.unwrap().1;
        assert_eq!((share(&track.left), share(&track.right)), (0.25, 1.0));
        // Filled: each side's panel, track and fill, under the card's panel.
        let held = rects(&track, 5_000);
        assert_eq!(held.len(), 7);
        let (rail, fill) = (held[2], held[3]);
        assert!((fill.w - rail.w * 0.25).abs() < 0.01);
        assert!((held[6].w - held[5].w).abs() < 0.01, "the larger is full");
        // A number far smaller still shows a sliver.
        let tiny = q(0.0, Unit::Hours, "0 hours");
        let track = lay(("By hand", "In a batch"), Some((&tiny, &b)), None).unwrap();
        assert_eq!(share(&track.left), VERSUS_BAR_MIN_SHARE);
    }

    #[test]
    fn numbers_that_do_not_measure_the_same_thing_have_no_bars() {
        let hours = q(3.0, Unit::Hours, "3 hours");
        let minutes = q(90.0, Unit::Minutes, "90 minutes");
        assert!(!bars_drawn(&hours, &minutes));
        let below = q(-4.0, Unit::Hours, "-4 hours");
        assert!(!bars_drawn(&hours, &below));
        let none = q(0.0, Unit::Hours, "0 hours");
        assert!(!bars_drawn(&none, &none), "nothing to be a share of");
        assert!(bars_drawn(&hours, &hours));
        let track = lay(("By hand", "In a batch"), Some((&hours, &minutes)), None).unwrap();
        assert!(!track.has_bars());
        assert_eq!(track.pulse_at(), None, "and nothing pulses");
        // The numbers themselves are still drawn: the panels only.
        assert_eq!(rects(&track, 5_000).len(), 3);
        assert!(track.left.value.is_some() && track.right.value.is_some());
    }

    #[test]
    fn the_larger_number_pulses_once_after_the_right_bar_has_filled() {
        let (a, b) = (
            q(3.0, Unit::Hours, "3 hours"),
            q(12.0, Unit::Hours, "12 hours"),
        );
        let track = lay(("By hand", "In a batch"), Some((&a, &b)), Some(2_000)).unwrap();
        assert_eq!(track.pulse, Some((true, OutMs::new(2_000 + VERSUS_BAR_MS))));
        let sizes = |t: u32| -> Vec<f32> {
            let mut out = Vec::new();
            draw(&track, OutMs::new(t), &mut out);
            out.iter()
                .filter_map(|cmd| {
                    if let DrawCmd::GlyphRun { size, text, .. } = cmd {
                        text.contains("hours").then_some(*size)
                    } else {
                        None
                    }
                })
                .collect()
        };
        let start = 2_000 + VERSUS_BAR_MS;
        let rest = sizes(start);
        assert_eq!(rest.len(), 2);
        assert_eq!(rest[0], rest[1], "both numbers at one size");
        let peak = sizes(start + VERSUS_PULSE_MS / 2);
        assert_eq!(peak[0], rest[0], "the smaller does not move");
        assert!((peak[1] - rest[1] * VERSUS_PULSE).abs() < 0.01);
        assert_eq!(sizes(start + VERSUS_PULSE_MS), rest, "and back, once");
        assert_eq!(sizes(start + 2 * VERSUS_PULSE_MS), rest);
        // The left is the larger: it is the left that pulses. Equal: neither.
        let track = lay(("By hand", "In a batch"), Some((&b, &a)), None).unwrap();
        assert_eq!(track.pulse.map(|(right, _)| right), Some(false));
        let track = lay(("By hand", "In a batch"), Some((&a, &a)), None).unwrap();
        assert_eq!(track.pulse, None);
    }

    #[test]
    fn a_blank_label_or_a_word_wider_than_a_side_is_not_laid_out() {
        assert!(lay(("", "In a batch"), None, None).is_none());
        assert!(lay(("By hand", "   "), None, None).is_none());
        let wide = "W".repeat(36);
        assert!(lay((&wide, "In a batch"), None, None).is_none());
        // A number wider than a side at its smallest size.
        let long = q(1.0, Unit::None, "1,000,000,000,000,000");
        assert!(lay(("By hand", "In a batch"), Some((&long, &long)), None).is_none());
    }
}
