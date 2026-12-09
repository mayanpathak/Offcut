//! NumberMoment (V6.6b, v6.6bimplementation section 8, D-667, D-668; Prompt
//! 299): a spoken number given a moment of its own on a card. `Count`: the
//! number with its unit, as large as the card takes it (up to
//! `NUMBER_VALUE_MAX`), a label under it; a whole number of at least 10
//! counts up from 0 over `NUMBER_COUNT_MS`, any other scales in as
//! NumberReveal's does. `Bar`: the label, a track, a fill in the accent to
//! the percentage over `NUMBER_BAR_MS`, the number at the track's end.
//!
//! A bar needs a whole to be a share of: it is drawn only for a percentage
//! from 0 to 100, and any other quantity asked as a bar is drawn as a count
//! (`form_drawn`, D-668). The number's texts are NumberReveal's
//! (`count_up_over`, `format_quantity`): never a text the model wrote.
//! Every text is shaped at layout; a number that cannot fit the card at its
//! smallest size is not laid out (D-672).

use offcut_types::{Look, NumberForm, OUTPUT_FPS, OutMs, OutSpan, Quantity, Unit};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, FontKey, Rect, Rgba};
use crate::easing::{Easing, ease};
use crate::events::number_reveal::{SCALE_IN_FROM, SCALE_IN_MS, count_up_over};
use crate::events::{Text, text};
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// The number's sizes as a count, the largest first (section 8: up to 180 lp;
/// assumption, CP 1).
pub const NUMBER_VALUE_MAX: f32 = 180.0;
pub const NUMBER_VALUE_MIN: f32 = 72.0;
/// The label's sizes, in both forms.
pub const NUMBER_LABEL_MAX: f32 = 40.0;
pub const NUMBER_LABEL_MIN: f32 = 24.0;
/// The room between a count and the label under it.
pub const NUMBER_LABEL_GAP: f32 = 4.0;
/// How long a count takes, and how long a bar takes to fill.
pub const NUMBER_COUNT_MS: u32 = 600;
pub const NUMBER_BAR_MS: u32 = 700;
/// A bar's track: as long as this when the card has the room, this tall, in
/// the text colour at this strength.
pub const NUMBER_BAR_WIDTH: f32 = 560.0;
pub const NUMBER_BAR_MIN_WIDTH: f32 = 240.0;
pub const NUMBER_BAR_HEIGHT: f32 = 36.0;
pub const NUMBER_TRACK_ALPHA: f32 = 0.22;
/// The size of the number at a bar's end, and the room on both sides of the
/// track: to the number, and to the label above.
pub const NUMBER_BAR_VALUE: f32 = 72.0;
pub const NUMBER_BAR_GAP: f32 = 20.0;
/// The card stays this long after the item's last word, then fades.
pub const NUMBER_HOLD_MS: u32 = 1_200;

/// How a count and a bar move: no overshoot, so a bar never passes its
/// track and a count never passes its number.
const MOTION: Easing = Easing::EaseOutCubic;

/// Where the number is, and what is drawn with it.
#[derive(Clone, Debug, PartialEq)]
enum Shape {
    /// The number centred on `centre_x`, on `baseline`.
    Count { centre_x: f32, baseline: f32 },
    /// The track, the share of it that fills, and the number from `x` on
    /// `baseline`.
    Bar {
        track: Rect,
        share: f32,
        x: f32,
        baseline: f32,
    },
}

/// A NumberMoment laid out: its card, its number as it is at each frame of
/// its window, and its label.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    shape: Shape,
    /// The number at each output frame of its count; empty when it does not
    /// count.
    counting: Vec<Text>,
    value: Text,
    /// The label, its left and its baseline.
    label: Option<(Text, f32, f32)>,
    ink: Rgba,
    accent: Rgba,
}

impl Track {
    /// The card the number is drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// The form it is drawn in (`form_drawn`).
    pub fn form(&self) -> NumberForm {
        match self.shape {
            Shape::Count { .. } => NumberForm::Count,
            Shape::Bar { .. } => NumberForm::Bar,
        }
    }

    /// Whether the number counts up (a whole number of at least 10).
    pub fn counts(&self) -> bool {
        !self.counting.is_empty()
    }
}

/// The form `value` is drawn in when `form` is asked (D-668): a bar only for
/// a percentage from 0 to 100, a count for everything else.
pub fn form_drawn(value: &Quantity, form: NumberForm) -> NumberForm {
    let share = value.unit == Unit::Percent && (0.0..=100.0).contains(&value.value);
    match form {
        NumberForm::Bar if share => NumberForm::Bar,
        NumberForm::Bar | NumberForm::Count => NumberForm::Count,
    }
}

/// The number's texts at `size`: each frame of its count over `ms`, and the
/// number itself. Also the widest of them.
fn shaped(
    value: &Quantity,
    ms: u32,
    face: (FontKey, &FontSet),
    size: f32,
) -> Result<(Vec<Text>, Text, f32), SceneError> {
    let shown = text(&value.display, face, size)?;
    let mut widest = shown.width;
    let mut counting = Vec::new();
    for string in count_up_over(value, MOTION, ms) {
        let frame = text(&string, face, size)?;
        widest = widest.max(frame.width);
        counting.push(frame);
    }
    Ok((counting, shown, widest))
}

/// The label at the largest size of its ladder no wider than `width`; `None`
/// inside for no label (or a blank one), `None` outside when it cannot fit.
fn label_in(
    label: Option<&str>,
    width: f32,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Option<Text>>, SceneError> {
    let Some(label) = label.map(str::trim).filter(|label| !label.is_empty()) else {
        return Ok(Some(None));
    };
    let face = (theme.font(FontRole::Body), fonts);
    let sizes = card::ladder(NUMBER_LABEL_MAX, NUMBER_LABEL_MIN);
    Ok(card::fit(label, face, sizes, width)?.map(Some))
}

/// `value` as `form_drawn(value, form)`, with `label` (none when blank), in
/// the event zone `zone`, shown over `span` and held `NUMBER_HOLD_MS`. The
/// card keeps to the zone: a count is the largest size of its ladder at
/// which the widest text it shows fits the card's width and the zone's
/// height. `None` when there is nothing to show, or it cannot fit at its
/// smallest size.
pub fn layout(
    value: &Quantity,
    form: NumberForm,
    label: Option<&str>,
    (span, zone): (OutSpan, Rect),
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let look = (theme, fonts);
    let track = match form_drawn(value, form) {
        NumberForm::Count => count(value, label, (span, zone), look)?,
        NumberForm::Bar => bar(value, label, (span, zone), look)?,
    };
    Ok(track)
}

fn count(
    value: &Quantity,
    label: Option<&str>,
    (span, zone): (OutSpan, Rect),
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let inner = card::inner_width(zone);
    let Some(label) = label_in(label, inner, (theme, fonts))? else {
        return Ok(None);
    };
    let under = label
        .as_ref()
        .map_or(0.0, |label| NUMBER_LABEL_GAP + label.height());
    let room = zone.h - 2.0 * card::CARD_PAD - under;

    // A text's width and height follow its size: from the largest size's
    // measures, no size above `reach` can fit, so none is shaped.
    let face = (theme.font(FontRole::Display), fonts);
    let (_, largest, widest) = shaped(value, NUMBER_COUNT_MS, face, NUMBER_VALUE_MAX)?;
    if widest <= 0.0 || largest.height() <= 0.0 || room <= 0.0 {
        return Ok(None);
    }
    let share = (inner / widest).min(room / largest.height());
    let reach = NUMBER_VALUE_MAX * share + card::CARD_STEP;
    let mut chosen = None;
    let sizes = card::ladder(NUMBER_VALUE_MAX, NUMBER_VALUE_MIN);
    for size in sizes.filter(|size| *size <= reach) {
        let (counting, shown, widest) = shaped(value, NUMBER_COUNT_MS, face, size)?;
        if widest <= inner + 0.01 && shown.height() <= room + 0.01 {
            chosen = Some((counting, shown, widest));
            break;
        }
    }
    let Some((counting, shown, widest)) = chosen else {
        return Ok(None);
    };

    let width = label.as_ref().map_or(widest, |l| l.width.max(widest));
    let body = (width, shown.height() + under);
    let Some(frame) = card::frame(
        zone,
        body,
        None,
        span,
        NUMBER_HOLD_MS,
        (theme, Look::none()),
    ) else {
        return Ok(None);
    };
    let body = frame.body();
    let centre_x = body.x + body.w / 2.0;
    let baseline = body.y + shown.ascent;
    let label = label.map(|label| {
        let x = centre_x - label.width / 2.0;
        let baseline = body.y + shown.height() + NUMBER_LABEL_GAP + label.ascent;
        (label, x, baseline)
    });
    Ok(Some(Track {
        frame,
        shape: Shape::Count { centre_x, baseline },
        counting,
        value: shown,
        label,
        ink: theme.text,
        accent: theme.accent,
    }))
}

fn bar(
    value: &Quantity,
    label: Option<&str>,
    (span, zone): (OutSpan, Rect),
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let inner = card::inner_width(zone);
    let face = (theme.font(FontRole::Display), fonts);
    let (counting, shown, widest) = shaped(value, NUMBER_BAR_MS, face, NUMBER_BAR_VALUE)?;
    if widest <= 0.0 {
        return Ok(None);
    }
    let length = NUMBER_BAR_WIDTH.min(inner - NUMBER_BAR_GAP - widest);
    if length < NUMBER_BAR_MIN_WIDTH {
        return Ok(None);
    }
    let width = length + NUMBER_BAR_GAP + widest;
    let Some(label) = label_in(label, width, (theme, fonts))? else {
        return Ok(None);
    };
    let above = label
        .as_ref()
        .map_or(0.0, |label| label.height() + NUMBER_BAR_GAP);
    let row = shown.height().max(NUMBER_BAR_HEIGHT);
    if above + row > zone.h - 2.0 * card::CARD_PAD {
        return Ok(None);
    }
    let body = (width, above + row);
    let Some(frame) = card::frame(
        zone,
        body,
        None,
        span,
        NUMBER_HOLD_MS,
        (theme, Look::none()),
    ) else {
        return Ok(None);
    };
    let body = frame.body();
    let middle = body.y + above + row / 2.0;
    let track = Rect {
        x: body.x,
        y: middle - NUMBER_BAR_HEIGHT / 2.0,
        w: length,
        h: NUMBER_BAR_HEIGHT,
    };
    let label = label.map(|label| {
        let baseline = body.y + label.ascent;
        (label, body.x, baseline)
    });
    Ok(Some(Track {
        frame,
        shape: Shape::Bar {
            track,
            share: (value.value / 100.0).clamp(0.0, 1.0) as f32,
            x: track.x + track.w + NUMBER_BAR_GAP,
            baseline: middle + (shown.ascent - shown.descent) / 2.0,
        },
        counting,
        value: shown,
        label,
        ink: theme.text,
        accent: theme.accent,
    }))
}

/// The number as it is `since` ms after the card came in, in a window of
/// `ms`: a frame of its count, then the number itself.
fn shown(track: &Track, since: u32, ms: u32) -> &Text {
    if since >= ms {
        return &track.value;
    }
    let frame = (u64::from(since) * u64::from(OUTPUT_FPS) / 1_000) as usize;
    track.counting.get(frame).unwrap_or(&track.value)
}

/// Adds the number as it looks at `t`: its card, the number as far as it
/// has counted (or the bar as far as it has filled), and its label; nothing
/// outside the card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    let since = t.get().saturating_sub(track.frame.enters().get());
    card::draw_frame(&track.frame, t, glass, out, |out| {
        match &track.shape {
            Shape::Count { centre_x, baseline } => {
                let number = shown(track, since, NUMBER_COUNT_MS);
                let first = out.len();
                let x = centre_x - number.width / 2.0;
                card::push_text(number, (x, *baseline), track.ink, out);
                // A number that does not count scales in, about its middle.
                if !track.counts() && since < SCALE_IN_MS {
                    let x = ease(MOTION, since as f32 / SCALE_IN_MS as f32);
                    let k = SCALE_IN_FROM + (1.0 - SCALE_IN_FROM) * x;
                    let middle = baseline - (number.ascent - number.descent) / 2.0;
                    for cmd in out.iter_mut().skip(first) {
                        cmd.scale(k);
                        cmd.shift(centre_x * (1.0 - k), middle * (1.0 - k));
                    }
                }
            }
            Shape::Bar {
                track: rail,
                share,
                x,
                baseline,
            } => {
                let alpha = (f32::from(track.ink.a) * NUMBER_TRACK_ALPHA).round() as u8;
                out.push(DrawCmd::FillRect {
                    rect: *rail,
                    radius: rail.h / 2.0,
                    color: track.ink.with_alpha(alpha),
                });
                let filled = ease(MOTION, since as f32 / NUMBER_BAR_MS as f32);
                let w = (rail.w * share * filled).min(rail.w);
                if w > 0.0 {
                    out.push(DrawCmd::FillRect {
                        rect: Rect { w, ..*rail },
                        radius: (rail.h / 2.0).min(w / 2.0),
                        color: track.accent,
                    });
                }
                let number = shown(track, since, NUMBER_BAR_MS);
                card::push_text(number, (*x, *baseline), track.ink, out);
            }
        }
        if let Some((label, x, baseline)) = &track.label {
            card::push_text(label, (*x, *baseline), track.ink, out);
        }
    });
}

#[cfg(test)]
mod tests {
    use offcut_types::{CaptionPlacement, StyleId};

    use super::*;
    use crate::safe_area::{ZoneId, zone};

    fn quantity(value: f64, unit: Unit, display: &str) -> Quantity {
        Quantity {
            value,
            unit,
            display: display.to_owned(),
        }
    }

    fn event() -> Rect {
        zone(ZoneId::Event, CaptionPlacement::bottom())
    }

    fn lay(value: &Quantity, form: NumberForm, label: Option<&str>) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        let span = OutSpan::new(OutMs::new(1_000), OutMs::new(2_000)).unwrap();
        let look = (&theme, &FontSet::embedded());
        layout(value, form, label, (span, event()), look).unwrap()
    }

    fn texts(track: &Track, t: u32) -> Vec<String> {
        let mut out = Vec::new();
        draw(track, OutMs::new(t), &mut out);
        out.iter()
            .filter_map(|cmd| {
                if let DrawCmd::GlyphRun { text, .. } = cmd {
                    Some(text.clone())
                } else {
                    None
                }
            })
            .collect()
    }

    fn rects(track: &Track, t: u32) -> Vec<(Rect, Rgba)> {
        let mut out = Vec::new();
        draw(track, OutMs::new(t), &mut out);
        out.iter()
            .filter_map(|cmd| {
                if let DrawCmd::FillRect { rect, color, .. } = cmd {
                    Some((*rect, *color))
                } else {
                    None
                }
            })
            .collect()
    }

    #[test]
    fn a_bar_is_drawn_only_for_a_percentage_from_0_to_100() {
        let percent = |value: f64| quantity(value, Unit::Percent, "x");
        for value in [0.0, 12.5, 72.0, 100.0] {
            assert_eq!(
                form_drawn(&percent(value), NumberForm::Bar),
                NumberForm::Bar
            );
        }
        for value in [-1.0, 100.5, 250.0, f64::NAN] {
            let drawn = form_drawn(&percent(value), NumberForm::Bar);
            assert_eq!(drawn, NumberForm::Count, "{value}");
        }
        // Not a share of anything: dollars, hours, a bare number.
        for unit in [Unit::Usd, Unit::Hours, Unit::None] {
            let drawn = form_drawn(&quantity(50.0, unit, "50"), NumberForm::Bar);
            assert_eq!(drawn, NumberForm::Count);
        }
        // A count is a count, a percentage too.
        assert_eq!(
            form_drawn(&percent(72.0), NumberForm::Count),
            NumberForm::Count
        );
    }

    #[test]
    fn a_whole_number_of_at_least_10_counts_up_to_itself_over_its_window() {
        let hours = quantity(3_000.0, Unit::Hours, "3,000 hours");
        let track = lay(&hours, NumberForm::Count, Some("editing by hand")).unwrap();
        assert!(track.counts());
        assert_eq!(track.form(), NumberForm::Count);
        // It starts at nothing, never passes its number, and ends on it.
        let number = |t: u32| -> f64 {
            let shown = &texts(&track, t)[0];
            let digits: String = shown.chars().filter(char::is_ascii_digit).collect();
            digits.parse().unwrap()
        };
        assert_eq!(number(1_000), 0.0);
        let mut before = 0.0;
        for t in (1_000..1_000 + NUMBER_COUNT_MS).step_by(20) {
            let now = number(t);
            assert!(now >= before && now <= 3_000.0, "{now} at {t}");
            before = now;
        }
        assert!(before > 2_000.0, "nearly there at the window's end");
        let rested = texts(&track, 1_000 + NUMBER_COUNT_MS);
        assert_eq!(rested, ["3,000 hours", "editing by hand"]);
        assert_eq!(texts(&track, 3_000), rested, "held");
    }

    #[test]
    fn a_number_that_does_not_count_scales_in_about_its_middle() {
        let small = quantity(7.0, Unit::Days, "7 days");
        let track = lay(&small, NumberForm::Count, None).unwrap();
        assert!(!track.counts());
        // A scaled run carries its scale in its size.
        let full = track.value.runs[0].size;
        let scale = |t: u32| -> f32 {
            let mut out = Vec::new();
            draw(&track, OutMs::new(t), &mut out);
            let size = out.iter().find_map(|cmd| {
                if let DrawCmd::GlyphRun { size, .. } = cmd {
                    Some(*size)
                } else {
                    None
                }
            });
            size.unwrap() / full
        };
        // With the card's own entrance at the start: under both scales.
        assert!(scale(1_000) < SCALE_IN_FROM);
        assert!(scale(1_100) > scale(1_000));
        assert_eq!(scale(1_000 + SCALE_IN_MS), 1.0);
        assert_eq!(
            texts(&track, 1_000),
            ["7 days"],
            "its own text from the start"
        );
    }

    #[test]
    fn a_count_is_as_large_as_the_card_takes_it_and_keeps_to_the_zone() {
        let size = |track: &Track| track.value.runs[0].size;
        // Alone, a short number is at the full size.
        let short = lay(&quantity(90.0, Unit::None, "90"), NumberForm::Count, None).unwrap();
        assert_eq!(size(&short), NUMBER_VALUE_MAX);
        // With a label under it, it gives the label its room.
        let labelled = quantity(90.0, Unit::None, "90");
        let labelled = lay(&labelled, NumberForm::Count, Some("minutes a day")).unwrap();
        assert!(size(&labelled) < NUMBER_VALUE_MAX);
        // A long one is smaller, and as wide as the card lets it be.
        let long = quantity(1_250_000.0, Unit::Usd, "$1,250,000");
        let long = lay(&long, NumberForm::Count, None).unwrap();
        assert!(size(&long) < NUMBER_VALUE_MAX && size(&long) >= NUMBER_VALUE_MIN);
        for track in [&short, &labelled, &long] {
            let rect = track.frame().rect();
            assert!(rect.h <= event().h + 0.01, "{rect:?}");
            assert!(rect.y >= event().y - 0.01);
            assert!(rect.x >= event().x - 0.01 && rect.w <= event().w + 0.01);
        }
        // Nothing to show, and a number too long for the smallest size.
        assert_eq!(
            lay(&quantity(1.0, Unit::None, ""), NumberForm::Count, None),
            None
        );
        let endless = quantity(1.0, Unit::None, "1,000,000,000,000,000,000,000,000");
        assert_eq!(lay(&endless, NumberForm::Count, None), None);
    }

    #[test]
    fn a_bar_fills_to_its_percentage_and_shows_the_number_at_its_end() {
        let share = quantity(72.0, Unit::Percent, "72%");
        let track = lay(&share, NumberForm::Bar, Some("of viewers stay")).unwrap();
        assert_eq!(track.form(), NumberForm::Bar);
        let theme = Theme::default_for(StyleId::Clean);
        // At rest: the panel, the track, the fill at 72% of it in the accent.
        let rested = rects(&track, 1_000 + NUMBER_BAR_MS);
        let [(_, _), (rail, _), (fill, colour)] = rested[..] else {
            panic!("the panel, the track and the fill: {rested:?}");
        };
        assert_eq!(colour, theme.accent);
        assert_eq!(rail.h, NUMBER_BAR_HEIGHT);
        assert!(
            (fill.w - rail.w * 0.72).abs() < 0.01,
            "{fill:?} of {rail:?}"
        );
        assert_eq!((fill.x, fill.y, fill.h), (rail.x, rail.y, rail.h));
        // The number is right of the track; the label is above it.
        assert_eq!(
            texts(&track, 1_000 + NUMBER_BAR_MS),
            ["72%", "of viewers stay"]
        );
        // It fills from nothing, and only grows.
        assert_eq!(rects(&track, 1_000).len(), 2, "no fill at the start");
        let mut before = 0.0;
        for t in (1_020..=1_000 + NUMBER_BAR_MS).step_by(20) {
            let now = rects(&track, t)[2].0.w;
            assert!(now >= before && now <= rail.w * 0.72 + 0.01, "{now} at {t}");
            before = now;
        }
        // 0% has no fill; 100% fills the track and no more.
        let none = lay(&quantity(0.0, Unit::Percent, "0%"), NumberForm::Bar, None).unwrap();
        assert_eq!(rects(&none, 3_000).len(), 2);
        let all = lay(
            &quantity(100.0, Unit::Percent, "100%"),
            NumberForm::Bar,
            None,
        )
        .unwrap();
        let rested = rects(&all, 3_000);
        assert_eq!(rested[2].0, rested[1].0);
    }

    #[test]
    fn a_bar_asked_of_dollars_is_drawn_as_a_count() {
        let dollars = quantity(50.0, Unit::Usd, "$50");
        let as_bar = lay(&dollars, NumberForm::Bar, Some("to make")).unwrap();
        let as_count = lay(&dollars, NumberForm::Count, Some("to make")).unwrap();
        assert_eq!(as_bar, as_count);
        assert_eq!(as_bar.form(), NumberForm::Count);
        assert_eq!(rects(&as_bar, 3_000).len(), 1, "the panel alone: no track");
    }
}
