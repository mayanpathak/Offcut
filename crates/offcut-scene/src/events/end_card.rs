//! EndCard (V6.6b, F-1, D-685, D-688; Prompt 316): the short ends on a card
//! over its last frame. The plan's end card makes the time map end in a hold
//! of `END_CARD_DUR` (`offcut-plan::timemap::with_end_hold`, applied by the
//! render worker); this kind draws over that hold only: the held picture
//! dimmed by `END_CARD_DIM`, and a card low in the safe area (the caption
//! block's place at the default placement: no caption is shown in the hold)
//! with the request, `cta`, in the speaker's own words.
//!
//! The card comes in as the hold starts, over `CARD_IN_MS` (the card frame's
//! entrance), and stays to the program's end. The frame the hold shows is
//! the scene's (`Scene::end_frame`): the picture of the last played instant,
//! with no caption and no other item, then this, the progress bar (full) and
//! the watermark. A map without a hold lays out no card (D-685: a card
//! without its hold is never drawn).

use offcut_types::{CaptionPlacement, Look, OutMs, OutSpan, Segment, TimeMap};

use crate::SceneError;
use crate::card::{self, CARD_IN_MS, Frame};
use crate::display_list::{DrawCmd, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::Text;
use crate::fonts::FontSet;
use crate::safe_area::{CANVAS_HEIGHT, CANVAS_WIDTH, ZoneId, zone};
use crate::theme::{FontRole, Theme};

/// How much the held picture is darkened under the card (D-688: 25%).
pub const END_CARD_DIM: f32 = 0.25;
/// The font the request is set in.
pub const CTA_FONT: FontRole = FontRole::Display;
/// The request's sizes, the largest first (D-688: up to 64 lp; assumption, CP 3).
pub const CTA_SIZE_MAX: f32 = 64.0;
pub const CTA_SIZE_MIN: f32 = 36.0;
/// The most lines the request is set on.
pub const CTA_MAX_LINES: usize = 2;
/// The room between two lines, as a share of the request's size.
pub const CTA_LINE_GAP: f32 = 0.15;

/// The black the held picture is dimmed with.
const DIM: Rgba = Rgba::opaque([0, 0, 0]);

/// An EndCard laid out: its card and its lines, each with its left and its
/// baseline, and the program time its hold starts.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    lines: Vec<(Text, f32, f32)>,
    ink: Rgba,
    from: OutMs,
}

impl Track {
    /// The card the request is drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// The program time the hold starts: the first instant the card is drawn.
    pub fn from(&self) -> OutMs {
        self.from
    }

    /// The request as it is set: each line's words.
    pub fn lines(&self) -> Vec<String> {
        let words = |text: &Text| -> String { text.runs.iter().map(|r| r.text.as_str()).collect() };
        self.lines.iter().map(|(line, _, _)| words(line)).collect()
    }
}

/// Where the card stands: the caption block's place at the default
/// placement, low in the safe area, whatever the clip's captions do (none is
/// shown in the hold).
pub fn end_zone() -> Rect {
    zone(ZoneId::Caption, CaptionPlacement::bottom())
}

/// The program span of the hold that ends `map`; `None` when it ends
/// otherwise.
pub fn hold_of(map: &TimeMap) -> Option<OutSpan> {
    let Some(Segment::Hold { dur, .. }) = map.segments().last() else {
        return None;
    };
    let end = map.out_duration().get();
    OutSpan::new(OutMs::new(end.saturating_sub(dur.get())), OutMs::new(end))
}

/// `cta` on a card over the hold that ends `map`. `None` when the map ends
/// in no hold, the request has no word, or it cannot be set on
/// `CTA_MAX_LINES` lines inside the card's zone at its smallest size.
pub fn layout(
    cta: &str,
    map: &TimeMap,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let Some(span) = hold_of(map) else {
        return Ok(None);
    };
    let words: Vec<&str> = cta.split_whitespace().collect();
    if words.is_empty() {
        return Ok(None);
    }
    let place = end_zone();
    let face = (theme.font(CTA_FONT), fonts);
    let width = card::inner_width(place);
    let room = place.h - 2.0 * card::CARD_PAD;
    let mut chosen = None;
    for size in card::ladder(CTA_SIZE_MAX, CTA_SIZE_MIN) {
        let Some(lines) = card::broken(&words, face, size, width)? else {
            continue;
        };
        let line = lines.iter().map(Text::height).fold(0.0, f32::max);
        let gap = size * CTA_LINE_GAP;
        let height = line * lines.len() as f32 + gap * lines.len().saturating_sub(1) as f32;
        if lines.len() <= CTA_MAX_LINES && height <= room + 0.01 {
            chosen = Some((lines, line, gap, height));
            break;
        }
    }
    let Some((lines, line, gap, height)) = chosen else {
        return Ok(None);
    };
    let widest = lines.iter().map(|line| line.width).fold(0.0, f32::max);
    // To the program's end: the card never fades out before the short ends.
    let Some(frame) = card::frame(
        place,
        (widest, height),
        None,
        span,
        0,
        (theme, Look::none()),
    ) else {
        return Ok(None);
    };
    let body = frame.body();
    // Each line centred across the body.
    let placed = lines
        .into_iter()
        .enumerate()
        .map(|(i, text)| {
            let left = body.x + (body.w - text.width) / 2.0;
            let baseline = body.y + (line + gap) * i as f32 + text.ascent;
            (text, left, baseline)
        })
        .collect();
    Ok(Some(Track {
        frame,
        lines: placed,
        ink: theme.text,
        from: span.start,
    }))
}

/// How far the card has come in at `t`, eased as the card frame's entrance:
/// 0 before the hold, 1 from `CARD_IN_MS` into it.
fn entered(track: &Track, t: OutMs) -> f32 {
    let Some(since) = t.get().checked_sub(track.from.get()) else {
        return 0.0;
    };
    if since >= CARD_IN_MS {
        return 1.0;
    }
    bezier(easing::OUT, since as f32 / CARD_IN_MS as f32)
}

/// The held picture's dimming at `t`: the whole canvas in black at
/// `END_CARD_DIM`, coming in with the card; nothing before the hold.
pub fn dim(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    let e = entered(track, t);
    if e <= 0.0 {
        return;
    }
    let alpha = (END_CARD_DIM * e * 255.0).round().clamp(0.0, 255.0) as u8;
    out.push(DrawCmd::FillRect {
        rect: Rect {
            x: 0.0,
            y: 0.0,
            w: CANVAS_WIDTH,
            h: CANVAS_HEIGHT,
        },
        radius: 0.0,
        color: DIM.with_alpha(alpha),
    });
}

/// Adds the card as it looks at `t`; nothing outside the hold.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    card::draw_frame(&track.frame, t, glass, out, |out| {
        for (line, x, baseline) in &track.lines {
            card::push_text(line, (*x, *baseline), track.ink, out);
        }
    });
}

#[cfg(test)]
mod tests {
    use offcut_types::{DurMs, Span, StyleId, TimeMs};

    use super::*;

    fn src(start: u32, end: u32) -> Segment {
        Segment::Source {
            src: Span {
                start: TimeMs::new(start),
                end: TimeMs::new(end),
            },
        }
    }

    /// 10 s played, then the hold of 2.5 s.
    fn held() -> TimeMap {
        let segments = vec![
            src(0, 10_000),
            Segment::Hold {
                at: TimeMs::new(9_999),
                dur: DurMs::new(2_500),
            },
        ];
        serde_json::from_value(serde_json::json!({ "segments": segments })).unwrap()
    }

    fn lay(cta: &str, map: &TimeMap) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        layout(cta, map, (&theme, &FontSet::embedded())).unwrap()
    }

    #[test]
    fn the_card_is_laid_out_over_the_hold_only() {
        let track = lay("Fix the word and move on", &held()).unwrap();
        assert_eq!(track.from(), OutMs::new(10_000));
        assert_eq!(track.frame().enters(), OutMs::new(10_000));
        assert_eq!(track.frame().leaves(), OutMs::new(12_500));
        // Without a hold, or without a word: no card.
        assert_eq!(
            lay("Fix the word", &TimeMap::identity(DurMs::new(10_000))),
            None
        );
        assert_eq!(lay("   ", &held()), None);
    }

    #[test]
    fn the_request_is_at_its_largest_size_and_centred_low_in_the_safe_area() {
        let track = lay("Follow for more", &held()).unwrap();
        assert_eq!(track.lines(), ["Follow for more"]);
        let (line, x, _) = &track.lines[0];
        assert_eq!(line.runs[0].size, CTA_SIZE_MAX);
        let body = track.frame().body();
        assert!((x + line.width / 2.0 - (body.x + body.w / 2.0)).abs() < 0.01);
        let rect = track.frame().rect();
        let place = end_zone();
        assert!(rect.y >= place.y && rect.y + rect.h <= place.y + place.h + 0.01);
        // 32 characters break onto two lines at most, inside the zone.
        let long = lay("Comment the word you fix the most", &held()).unwrap();
        assert!(long.lines().len() <= CTA_MAX_LINES);
    }

    #[test]
    fn the_card_and_the_dim_come_in_over_card_in_ms() {
        let track = lay("Follow for more", &held()).unwrap();
        let dims = |t: u32| {
            let mut out = Vec::new();
            dim(&track, OutMs::new(t), &mut out);
            out
        };
        assert!(dims(9_999).is_empty());
        let alpha = |cmds: &[DrawCmd]| match cmds.first() {
            Some(DrawCmd::FillRect { color, .. }) => color.a,
            other => panic!("a fill: {other:?}"),
        };
        assert!(alpha(&dims(10_040)) < alpha(&dims(10_160)));
        assert_eq!(alpha(&dims(10_160)), 64);
        assert_eq!(alpha(&dims(12_499)), 64);
        let drawn = |t: u32| {
            let mut out = Vec::new();
            draw(&track, OutMs::new(t), &mut out);
            out
        };
        assert!(drawn(9_999).is_empty());
        assert!(!drawn(10_000 + CARD_IN_MS).is_empty());
        // Settled: the same list to the end.
        assert_eq!(drawn(10_000 + CARD_IN_MS), drawn(12_499));
    }
}
