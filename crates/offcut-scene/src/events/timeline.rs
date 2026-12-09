//! Timeline (V6.6b, v6.6bimplementation section 8, D-666; Prompt 319): the
//! moments the speaker goes through in time, on a card. A vertical line with
//! 2 to 5 points, each a dot and a label beside it; a point appears at its
//! word and the line grows down to it in the accent. The card holds
//! `TL_HOLD_MS` after the item's last word.
//!
//! The points' times are the list's (`list_builder::point_times`: each at its
//! mark, the first with the card), and a point comes in as a list's row does
//! (`list_builder::entrance`, over `TL_IN_MS`): its dot and its label under
//! one layer; the points before it give way to `LIST_EARLIER` as it comes in.
//! The labels share one size, the largest of the ladder at which each fits
//! beside the line on one line; a timeline that cannot fit is not laid out
//! (D-672).

use offcut_types::{ListItem, Look, OutMs, OutSpan, TimeMap, TimeMs};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::list_builder::{LIST_EARLIER, entrance, point_times};
use crate::events::{Text, text};
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// A point's dot, the line's thickness, and how strong the part of the line
/// not yet reached is (assumptions, CP 1).
pub const TL_DOT: f32 = 28.0;
pub const TL_LINE_W: f32 = 6.0;
pub const TL_TRACK_ALPHA: f32 = 0.30;
/// The labels' sizes, the largest first; the room between the line and a
/// label, and between two points.
pub const TL_LABEL_MAX: f32 = 40.0;
pub const TL_LABEL_MIN: f32 = 24.0;
pub const TL_LABEL_GAP: f32 = 24.0;
pub const TL_ROW_GAP: f32 = 28.0;
/// A point comes in over this long (its dot and its label); the line grows
/// down to its dot over `TL_GROW_MS`.
pub const TL_IN_MS: u32 = 140;
pub const TL_GROW_MS: u32 = 300;
/// The card stays this long after the item's last word, then fades.
pub const TL_HOLD_MS: u32 = 1_500;

/// One point at rest: its dot, its label, and when it comes in.
#[derive(Clone, Debug, PartialEq)]
struct Point {
    dot: Rect,
    label: (Text, f32, f32),
    at: OutMs,
}

/// A Timeline laid out: its card, its line and its points.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    line: Rect,
    points: Vec<Point>,
    ink: Rgba,
    accent: Rgba,
}

impl Track {
    /// The card the timeline is drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// When each point comes in, in order.
    pub fn point_times(&self) -> Vec<OutMs> {
        self.points.iter().map(|point| point.at).collect()
    }

    /// The labels' size.
    pub fn label_size(&self) -> f32 {
        self.points
            .first()
            .and_then(|point| point.label.0.runs.first())
            .map_or(0.0, |run| run.size)
    }
}

/// `items` as a timeline in the event zone `zone`, shown over `span` and held
/// `TL_HOLD_MS`; a point comes in at its time (`point_times`). `None` when
/// there are fewer than two, a label is blank, or the points or a label
/// cannot fit the card's room at the smallest size.
pub fn layout(
    (items, marks): (&[ListItem], &[TimeMs]),
    (span, zone): (OutSpan, Rect),
    map: &TimeMap,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    if items.len() < 2 || items.iter().any(|item| item.text.trim().is_empty()) {
        return Ok(None);
    }
    let beside = card::inner_width(zone) - TL_DOT - TL_LABEL_GAP;
    let room = card::body_room(zone, None);
    let count = items.len() as f32;
    // The labels at one size: the largest at which each fits on one line and
    // the points fit the card's room.
    let face = (theme.font(FontRole::Body), fonts);
    let mut chosen = None;
    for size in card::ladder(TL_LABEL_MAX, TL_LABEL_MIN) {
        let mut labels = Vec::with_capacity(items.len());
        for item in items {
            labels.push(text(item.text.trim(), face, size)?);
        }
        let row_h = labels.iter().map(Text::height).fold(TL_DOT, f32::max);
        let height = row_h * count + TL_ROW_GAP * (count - 1.0);
        if labels.iter().all(|label| label.width <= beside + 0.01) && height <= room + 0.01 {
            chosen = Some((labels, row_h, height));
            break;
        }
    }
    let Some((labels, row_h, height)) = chosen else {
        return Ok(None);
    };
    let widest = labels.iter().map(|l| l.width).fold(0.0, f32::max);
    let width = TL_DOT + TL_LABEL_GAP + widest;
    let look = (theme, Look::none());
    let Some(frame) = card::frame(zone, (width, height), None, span, TL_HOLD_MS, look) else {
        return Ok(None);
    };
    let body = frame.body();
    let centre_x = body.x + TL_DOT / 2.0;
    let label_x = body.x + TL_DOT + TL_LABEL_GAP;
    let times = point_times(items, marks, span, map);
    let mut points = Vec::with_capacity(items.len());
    for (i, (label, at)) in labels.into_iter().zip(times).enumerate() {
        let middle = body.y + (row_h + TL_ROW_GAP) * i as f32 + row_h / 2.0;
        let baseline = middle + (label.ascent - label.descent) / 2.0;
        points.push(Point {
            dot: Rect {
                x: centre_x - TL_DOT / 2.0,
                y: middle - TL_DOT / 2.0,
                w: TL_DOT,
                h: TL_DOT,
            },
            label: (label, label_x, baseline),
            at,
        });
    }
    // The line runs from the first dot's centre down to the last's.
    let (first, last) = (body.y + row_h / 2.0, body.y + height - row_h / 2.0);
    let line = Rect {
        x: centre_x - TL_LINE_W / 2.0,
        y: first,
        w: TL_LINE_W,
        h: last - first,
    };
    Ok(Some(Track {
        frame,
        line,
        points,
        ink: theme.text,
        accent: theme.accent,
    }))
}

/// How far down the line the accent has grown at `t`, in logical pixels from
/// the first dot's centre: to the centre of the latest point that has come
/// in, easing over `TL_GROW_MS` from the one before.
fn grown(track: &Track, t: OutMs) -> f32 {
    let centre = |point: &Point| point.dot.y + point.dot.h / 2.0 - track.line.y;
    let mut reached = 0.0;
    for pair in track.points.windows(2) {
        let [from, to] = pair else {
            continue;
        };
        if t < to.at {
            break;
        }
        let since = t.get().saturating_sub(to.at.get());
        let e = if since >= TL_GROW_MS {
            1.0
        } else {
            bezier(easing::OUT, since as f32 / TL_GROW_MS as f32)
        };
        reached = centre(from) + (centre(to) - centre(from)) * e;
    }
    reached
}

/// Adds the timeline as it looks at `t`: the card, the line (the part
/// reached in the accent), and each point from its own time, the ones before
/// the latest at `LIST_EARLIER`; nothing outside the card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    let alpha = (f32::from(track.ink.a) * TL_TRACK_ALPHA).round() as u8;
    let faint = track.ink.with_alpha(alpha);
    card::draw_frame(&track.frame, t, glass, out, |out| {
        let line = track.line;
        out.push(DrawCmd::FillRect {
            rect: line,
            radius: line.w / 2.0,
            color: faint,
        });
        out.push(DrawCmd::FillRect {
            rect: Rect {
                h: grown(track, t),
                ..line
            },
            radius: line.w / 2.0,
            color: track.accent,
        });
        for (i, point) in track.points.iter().enumerate() {
            if t < point.at {
                continue;
            }
            let e = entrance(point.at, t, TL_IN_MS);
            // A point gives way as the next one comes in.
            let next = track
                .points
                .get(i + 1)
                .map_or(0.0, |next| entrance(next.at, t, TL_IN_MS));
            let strength = 1.0 - (1.0 - LIST_EARLIER) * next;
            let ink = track
                .ink
                .with_alpha((f32::from(track.ink.a) * strength).round() as u8);
            let entering = e < 1.0;
            if entering {
                out.push(DrawCmd::PushLayer {
                    opacity: e,
                    clip: None,
                });
            }
            out.push(DrawCmd::FillRect {
                rect: point.dot,
                radius: point.dot.w / 2.0,
                color: track.accent,
            });
            let (label, x, baseline) = &point.label;
            card::push_text(label, (*x, *baseline), ink, out);
            if entering {
                out.push(DrawCmd::PopLayer);
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use offcut_types::{CaptionPlacement, DurMs, StyleId};

    use super::*;
    use crate::safe_area::{ZoneId, zone};

    fn items(labels: &[&str]) -> Vec<ListItem> {
        (1u8..)
            .zip(labels)
            .map(|(ordinal, label)| ListItem {
                ordinal,
                text: (*label).to_owned(),
                at: TimeMs::new(1_000 * u32::from(ordinal)),
            })
            .collect()
    }

    fn lay(list: &[ListItem]) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        let span = OutSpan::new(OutMs::new(1_000), OutMs::new(6_000)).unwrap();
        let event = zone(ZoneId::Event, CaptionPlacement::bottom());
        let map = TimeMap::identity(DurMs::new(20_000));
        layout(
            (list, &[]),
            (span, event),
            &map,
            (&theme, &FontSet::embedded()),
        )
        .unwrap()
    }

    #[test]
    fn two_to_five_points_are_laid_out_down_the_line_and_one_is_not() {
        assert_eq!(lay(&items(&["2019"])), None);
        let track = lay(&items(&["Started", "Quit", "Came back"])).unwrap();
        assert_eq!(
            track.point_times(),
            [OutMs::new(1_000), OutMs::new(2_000), OutMs::new(3_000)]
        );
        assert_eq!(track.label_size(), TL_LABEL_MAX);
        // Each point under the one before, every dot on the line.
        for pair in track.points.windows(2) {
            assert!(pair[1].dot.y > pair[0].dot.y + TL_DOT);
            assert_eq!(pair[1].dot.x, pair[0].dot.x);
        }
        let five = lay(&items(&["One", "Two", "Three", "Four", "Five"])).unwrap();
        assert_eq!(five.points.len(), 5);
        assert!(lay(&items(&["Started", "  "])).is_none(), "a blank label");
    }

    #[test]
    fn the_line_grows_down_to_each_point_and_holds_there() {
        let track = lay(&items(&["Started", "Quit", "Came back"])).unwrap();
        let centre = |i: usize| track.points[i].dot.y + TL_DOT / 2.0 - track.line.y;
        assert_eq!(grown(&track, OutMs::new(1_500)), 0.0);
        let half = grown(&track, OutMs::new(2_000 + TL_GROW_MS / 2));
        assert!(half > 0.0 && half < centre(1));
        assert_eq!(grown(&track, OutMs::new(2_000 + TL_GROW_MS)), centre(1));
        assert_eq!(grown(&track, OutMs::new(5_000)), centre(2));
        assert!(
            (centre(2) - track.line.h).abs() < 1e-3,
            "the line ends at the last dot"
        );
    }

    #[test]
    fn a_point_appears_at_its_time_and_the_ones_before_give_way() {
        let track = lay(&items(&["Started", "Quit", "Came back"])).unwrap();
        let labels = |ms: u32| {
            let mut out = Vec::new();
            draw(&track, OutMs::new(ms), &mut out);
            out.iter()
                .filter_map(|cmd| {
                    if let DrawCmd::GlyphRun { text, fill, .. } = cmd {
                        Some((text.clone(), fill.a))
                    } else {
                        None
                    }
                })
                .collect::<Vec<(String, u8)>>()
        };
        let full = track.ink.a;
        let earlier = (f32::from(full) * LIST_EARLIER).round() as u8;
        assert_eq!(labels(1_500), [("Started".to_owned(), full)]);
        assert_eq!(
            labels(4_000),
            [
                ("Started".to_owned(), earlier),
                ("Quit".to_owned(), earlier),
                ("Came back".to_owned(), full),
            ]
        );
    }
}
