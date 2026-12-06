//! QuoteCard (V6.6b, v6.6bimplementation section 8, D-667, D-671; Prompt
//! 300): a line worth quoting on a card, in the speaker's own words. A large
//! quotation mark in the accent, and the quote beside it on up to
//! `QUOTE_MAX_LINES` lines, each line fading in `QUOTE_LINE_STAGGER_MS`
//! after the one above it. The card holds `QUOTE_HOLD_MS` after the quote's
//! last word. The captions keep running under it (D-671): nothing here
//! touches them.
//!
//! The text is the validated item's (`validate_look`: the transcript's
//! words as the person has them, never a text the model wrote). It is shaped
//! here, at layout: the largest size of the ladder at which it breaks into
//! no more lines than a quote may have and the card keeps to the event zone;
//! a quote that cannot fit at the smallest size is not laid out (D-672).

use offcut_types::{Look, OutMs, OutSpan};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, FontKey, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::{Text, text};
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// The font a quote is set in. The italic serif arrives with P305; until
/// then no italic is embedded, and a quote is in the display font. P305
/// changes this one line.
pub const QUOTE_FONT: FontRole = FontRole::Display;
/// The quote's sizes, the largest first (assumption, CP 1).
pub const QUOTE_SIZE_MAX: f32 = 56.0;
pub const QUOTE_SIZE_MIN: f32 = 32.0;
/// The most lines a quote is set on (section 8).
pub const QUOTE_MAX_LINES: usize = 4;
/// The room between two lines, as a share of the quote's size.
pub const QUOTE_LINE_GAP: f32 = 0.18;
/// The opening mark: its glyph, its size, and the room between it and the
/// quote.
pub const QUOTE_MARK: &str = "\u{201C}";
pub const QUOTE_MARK_SIZE: f32 = 120.0;
pub const QUOTE_MARK_GAP: f32 = 20.0;
/// A line fades in over this long, this long after the line above it.
pub const QUOTE_LINE_IN_MS: u32 = 160;
pub const QUOTE_LINE_STAGGER_MS: u32 = 80;
/// The card stays this long after the quote's last word, then fades.
pub const QUOTE_HOLD_MS: u32 = 1_000;

/// A QuoteCard laid out: its card, its mark and its lines, each with its
/// left and its baseline.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    mark: (Text, f32, f32),
    lines: Vec<(Text, f32, f32)>,
    ink: Rgba,
    accent: Rgba,
}

impl Track {
    /// The card the quote is drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The quote as it is set: each line's words.
    pub fn lines(&self) -> Vec<String> {
        let words = |text: &Text| -> String { text.runs.iter().map(|r| r.text.as_str()).collect() };
        self.lines.iter().map(|(line, _, _)| words(line)).collect()
    }

    /// How long after the card comes in its last line has faded in.
    pub fn settles_ms(&self) -> u32 {
        let after = u32::try_from(self.lines.len().saturating_sub(1)).unwrap_or(0);
        after * QUOTE_LINE_STAGGER_MS + QUOTE_LINE_IN_MS
    }
}

/// `words` on lines no wider than `width` at `size`, each line as full as
/// it can be; `None` when a word alone is wider than a line.
fn broken(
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

/// `quote` beside its mark in the event zone `zone`, shown over `span` and
/// held `QUOTE_HOLD_MS`. `None` when there is no word, or the quote cannot be
/// set on `QUOTE_MAX_LINES` lines inside the zone at its smallest size.
pub fn layout(
    quote: &str,
    (span, zone): (OutSpan, Rect),
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let words: Vec<&str> = quote.split_whitespace().collect();
    if words.is_empty() {
        return Ok(None);
    }
    let face = (theme.font(QUOTE_FONT), fonts);
    let mark = text(QUOTE_MARK, face, QUOTE_MARK_SIZE)?;
    let beside = mark.width + QUOTE_MARK_GAP;
    let width = card::inner_width(zone) - beside;
    let room = zone.h - 2.0 * card::CARD_PAD;
    if width <= 0.0 || mark.height() > room {
        return Ok(None);
    }

    let mut chosen = None;
    for size in card::ladder(QUOTE_SIZE_MAX, QUOTE_SIZE_MIN) {
        let Some(lines) = broken(&words, face, size, width)? else {
            continue;
        };
        let line = lines.iter().map(Text::height).fold(0.0, f32::max);
        let gap = size * QUOTE_LINE_GAP;
        let height = line * lines.len() as f32 + gap * lines.len().saturating_sub(1) as f32;
        if lines.len() <= QUOTE_MAX_LINES && height <= room + 0.01 {
            chosen = Some((lines, line, gap, height));
            break;
        }
    }
    let Some((lines, line, gap, height)) = chosen else {
        return Ok(None);
    };

    let widest = lines.iter().map(|line| line.width).fold(0.0, f32::max);
    let body = (beside + widest, height.max(mark.height()));
    let look = (theme, Look::none());
    let Some(frame) = card::frame(zone, body, None, span, QUOTE_HOLD_MS, look) else {
        return Ok(None);
    };
    let body = frame.body();
    // The lines are centred down the body, beside the mark at its top.
    let top = body.y + (body.h - height) / 2.0;
    let left = body.x + beside;
    let placed = lines
        .into_iter()
        .enumerate()
        .map(|(i, text)| {
            let baseline = top + (line + gap) * i as f32 + text.ascent;
            (text, left, baseline)
        })
        .collect();
    let mark_baseline = body.y + mark.ascent;
    Ok(Some(Track {
        frame,
        mark: (mark, body.x, mark_baseline),
        lines: placed,
        ink: theme.text,
        accent: theme.accent,
    }))
}

/// How far line `i` has faded in `since` ms after the card came in, eased:
/// 0 before its turn, 1 from `QUOTE_LINE_IN_MS` after it.
fn entered(i: usize, since: u32) -> f32 {
    let turn = u32::try_from(i)
        .unwrap_or(u32::MAX)
        .saturating_mul(QUOTE_LINE_STAGGER_MS);
    let Some(into) = since.checked_sub(turn) else {
        return 0.0;
    };
    if into >= QUOTE_LINE_IN_MS {
        return 1.0;
    }
    bezier(easing::OUT, into as f32 / QUOTE_LINE_IN_MS as f32)
}

/// Adds the quote as it looks at `t`: its card, its mark, and each line as
/// far as it has faded in; nothing outside the card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    let since = t.get().saturating_sub(track.frame.enters().get());
    card::draw_frame(&track.frame, t, out, |out| {
        let (mark, x, baseline) = &track.mark;
        card::push_text(mark, (*x, *baseline), track.accent, out);
        for (i, (line, x, baseline)) in track.lines.iter().enumerate() {
            let e = entered(i, since);
            if e <= 0.0 {
                continue;
            }
            let entering = e < 1.0;
            if entering {
                out.push(DrawCmd::PushLayer {
                    opacity: e,
                    clip: None,
                });
            }
            card::push_text(line, (*x, *baseline), track.ink, out);
            if entering {
                out.push(DrawCmd::PopLayer);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use offcut_types::{CaptionPlacement, StyleId};

    use super::*;
    use crate::safe_area::{ZoneId, zone};

    fn event() -> Rect {
        zone(ZoneId::Event, CaptionPlacement::bottom())
    }

    fn lay(quote: &str) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        let span = OutSpan::new(OutMs::new(1_000), OutMs::new(4_000)).unwrap();
        layout(quote, (span, event()), (&theme, &FontSet::embedded())).unwrap()
    }

    fn size(track: &Track) -> f32 {
        track.lines[0].0.runs[0].size
    }

    /// The texts drawn at `t` and the opacity of the layer each is in (1
    /// when it is in none of its own).
    fn drawn(track: &Track, t: u32) -> Vec<(String, f32)> {
        let mut out = Vec::new();
        draw(track, OutMs::new(t), &mut out);
        let (mut texts, mut layers) = (Vec::new(), Vec::new());
        for cmd in &out {
            if let DrawCmd::PushLayer { opacity, .. } = cmd {
                layers.push(*opacity);
            } else if matches!(cmd, DrawCmd::PopLayer) {
                layers.pop();
            } else if let DrawCmd::GlyphRun { text, .. } = cmd {
                texts.push((text.clone(), layers.last().copied().unwrap_or(1.0)));
            }
        }
        texts
    }

    #[test]
    fn a_short_quote_is_one_line_at_the_full_size_beside_its_mark() {
        let track = lay("Keep showing up").unwrap();
        assert_eq!(track.lines(), ["Keep showing up"]);
        assert_eq!(size(&track), QUOTE_SIZE_MAX);
        let theme = Theme::default_for(StyleId::Clean);
        // The mark is first, in the accent, left of the quote.
        let mut out = Vec::new();
        draw(&track, OutMs::new(3_000), &mut out);
        let marks: Vec<(&str, Rgba, f32)> = out
            .iter()
            .filter_map(|cmd| {
                if let DrawCmd::GlyphRun {
                    text,
                    fill,
                    transform,
                    ..
                } = cmd
                {
                    Some((text.as_str(), *fill, transform.m[4]))
                } else {
                    None
                }
            })
            .collect();
        assert_eq!(marks[0].0, QUOTE_MARK);
        assert_eq!(marks[0].1, theme.accent);
        assert_eq!((marks[1].0, marks[1].1), ("Keep showing up", theme.text));
        assert!(marks[0].2 < marks[1].2, "the mark is left of the quote");
    }

    #[test]
    fn a_long_quote_breaks_into_at_most_four_lines_and_keeps_its_words_in_order() {
        let quote = "The work only pays when you keep showing up long after \
                     everyone else has gone home";
        let track = lay(quote).unwrap();
        let lines = track.lines();
        assert!(
            lines.len() > 1 && lines.len() <= QUOTE_MAX_LINES,
            "{lines:?}"
        );
        assert_eq!(lines.join(" "), quote, "every word, once, in order");
        assert!(size(&track) >= QUOTE_SIZE_MIN && size(&track) <= QUOTE_SIZE_MAX);
        // It keeps to the zone, and each line is under the one before it.
        let (rect, zone) = (track.frame().rect(), event());
        assert!(rect.y >= zone.y - 0.01 && rect.y + rect.h <= zone.y + zone.h + 0.01);
        assert!(rect.x >= zone.x - 0.01 && rect.x + rect.w <= zone.x + zone.w + 0.01);
        for pair in track.lines.windows(2) {
            assert!(pair[1].2 > pair[0].2);
            assert_eq!(pair[1].1, pair[0].1, "one left edge");
        }
    }

    #[test]
    fn a_quote_that_cannot_be_set_on_four_lines_is_not_laid_out() {
        assert_eq!(lay(""), None);
        assert_eq!(lay("   "), None);
        // Sixteen words of sixteen wide letters each.
        let long = ["WWWWWWWWWWWWWWWW"; 16].join(" ");
        assert_eq!(lay(&long), None);
        // One word wider than a line at the smallest size.
        assert_eq!(lay(&"W".repeat(60)), None);
    }

    #[test]
    fn the_lines_fade_in_one_after_the_other() {
        let quote = "The work only pays when you keep showing up long after \
                     everyone else has gone home";
        let track = lay(quote).unwrap();
        let count = track.lines().len();
        assert!(count >= 2);
        // At the card's start only the mark is there; then a line each 80 ms.
        assert_eq!(drawn(&track, 1_000).len(), 1, "the mark alone");
        for i in 0..count {
            let turn = 1_000 + u32::try_from(i).unwrap() * QUOTE_LINE_STAGGER_MS;
            let shown = drawn(&track, turn + 10);
            assert_eq!(shown.len(), 1 + i + 1, "line {i} has started");
            let (_, opacity) = shown[1 + i];
            assert!(opacity > 0.0 && opacity < 1.0, "line {i} is fading in");
        }
        // Settled: every line at full strength, in no layer of its own.
        let rested = drawn(&track, 1_000 + track.settles_ms());
        assert_eq!(rested.len(), 1 + count);
        assert!(rested.iter().all(|(_, opacity)| *opacity == 1.0));
        assert_eq!(drawn(&track, 4_500), rested, "held");
    }
}
