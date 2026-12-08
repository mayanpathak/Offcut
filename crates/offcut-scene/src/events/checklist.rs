//! Checklist (V6.6b, v6.6bimplementation section 8, D-666; Prompt 320): the
//! things the speaker ticks off, on a card. 2 to 6 rows, each a box and a
//! label, all shown with the card; a box ticks at its word: it fills in the
//! accent and its tick is drawn over `CHECK_TICK_MS` as a `FillPath`. The
//! card holds `CHECK_HOLD_MS` after the item's last word.
//!
//! The rows' times are the list's (`list_builder::point_times`: each at its
//! mark, the first with the card), and a tick comes in as a list's row does
//! (`list_builder::entrance`, over `CHECK_TICK_MS`): the filled box and its
//! tick under one layer. The labels share one size, the largest of the
//! ladder at which each fits beside its box on one line and the rows fit the
//! card's room; a checklist that cannot fit is not laid out (D-672).

use offcut_types::{ListItem, Look, OutMs, OutSpan, TimeMap, TimeMs};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, PathEl, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::list_builder::{entrance, point_times};
use crate::events::{Text, text};
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// A box's side and its corners' radius, and how strong an empty box is
/// (assumptions, CP 1).
pub const CHECK_BOX: f32 = 44.0;
pub const CHECK_BOX_RADIUS: f32 = 10.0;
pub const CHECK_BOX_ALPHA: f32 = 0.30;
/// The tick's thickness, and its three points as shares of the box's side.
pub const CHECK_TICK_W: f32 = 6.0;
const TICK: [(f32, f32); 3] = [(0.24, 0.52), (0.42, 0.70), (0.76, 0.32)];
/// The labels' sizes, the largest first; the room between a box and its
/// label, and between two rows.
pub const CHECK_LABEL_MAX: f32 = 40.0;
pub const CHECK_LABEL_MIN: f32 = 24.0;
pub const CHECK_GAP: f32 = 24.0;
pub const CHECK_ROW_GAP: f32 = 24.0;
/// A tick is drawn over this long (section 8: 120 ms).
pub const CHECK_TICK_MS: u32 = 120;
/// The card stays this long after the item's last word, then fades.
pub const CHECK_HOLD_MS: u32 = 1_500;

/// One row at rest: its box, its label, and when it ticks.
#[derive(Clone, Debug, PartialEq)]
struct Row {
    tick_box: Rect,
    label: (Text, f32, f32),
    at: OutMs,
}

/// A Checklist laid out: its card and its rows.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    rows: Vec<Row>,
    ink: Rgba,
    accent: Rgba,
    on_accent: Rgba,
}

impl Track {
    /// The card the rows are drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// When each row ticks, in order.
    pub fn tick_times(&self) -> Vec<OutMs> {
        self.rows.iter().map(|row| row.at).collect()
    }

    /// The labels' size.
    pub fn label_size(&self) -> f32 {
        self.rows
            .first()
            .and_then(|row| row.label.0.runs.first())
            .map_or(0.0, |run| run.size)
    }
}

/// `items` as a checklist in the event zone `zone`, shown over `span` and
/// held `CHECK_HOLD_MS`; a row ticks at its time (`point_times`). `None` when
/// there are fewer than two, a label is blank, or the rows or a label cannot
/// fit the card's room at the smallest size.
pub fn layout(
    (items, marks): (&[ListItem], &[TimeMs]),
    (span, zone): (OutSpan, Rect),
    map: &TimeMap,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    if items.len() < 2 || items.iter().any(|item| item.text.trim().is_empty()) {
        return Ok(None);
    }
    let beside = card::inner_width(zone) - CHECK_BOX - CHECK_GAP;
    let room = card::body_room(zone, None);
    let count = items.len() as f32;
    // The labels at one size: the largest at which each fits on one line and
    // the rows fit the card's room.
    let face = (theme.font(FontRole::Body), fonts);
    let mut chosen = None;
    for size in card::ladder(CHECK_LABEL_MAX, CHECK_LABEL_MIN) {
        let mut labels = Vec::with_capacity(items.len());
        for item in items {
            labels.push(text(item.text.trim(), face, size)?);
        }
        let row_h = labels.iter().map(Text::height).fold(CHECK_BOX, f32::max);
        let height = row_h * count + CHECK_ROW_GAP * (count - 1.0);
        if labels.iter().all(|label| label.width <= beside + 0.01) && height <= room + 0.01 {
            chosen = Some((labels, row_h, height));
            break;
        }
    }
    let Some((labels, row_h, height)) = chosen else {
        return Ok(None);
    };
    let widest = labels.iter().map(|l| l.width).fold(0.0, f32::max);
    let width = CHECK_BOX + CHECK_GAP + widest;
    let look = (theme, Look::none());
    let Some(frame) = card::frame(zone, (width, height), None, span, CHECK_HOLD_MS, look) else {
        return Ok(None);
    };
    let body = frame.body();
    let label_x = body.x + CHECK_BOX + CHECK_GAP;
    let times = point_times(items, marks, span, map);
    let mut rows = Vec::with_capacity(items.len());
    for (i, (label, at)) in labels.into_iter().zip(times).enumerate() {
        let middle = body.y + (row_h + CHECK_ROW_GAP) * i as f32 + row_h / 2.0;
        let baseline = middle + (label.ascent - label.descent) / 2.0;
        rows.push(Row {
            tick_box: Rect {
                x: body.x,
                y: middle - CHECK_BOX / 2.0,
                w: CHECK_BOX,
                h: CHECK_BOX,
            },
            label: (label, label_x, baseline),
            at,
        });
    }
    Ok(Some(Track {
        frame,
        rows,
        ink: theme.text,
        accent: theme.accent,
        on_accent: theme.on_accent,
    }))
}

/// The tick in `tick_box`, drawn to the share `p` (0 to 1) of its length: a
/// thick line from its first point to its second, then on to its third, each
/// segment a quadrilateral `CHECK_TICK_W` wide. Empty at 0.
fn tick_path(tick_box: Rect, p: f32) -> Vec<PathEl> {
    let at = |(u, v): (f32, f32)| (tick_box.x + u * tick_box.w, tick_box.y + v * tick_box.h);
    let [a, b, c] = TICK.map(at);
    let length = |from: (f32, f32), to: (f32, f32)| (to.0 - from.0).hypot(to.1 - from.1);
    let (first, second) = (length(a, b), length(b, c));
    let mut drawn = (first + second) * p.clamp(0.0, 1.0);
    let mut path = Vec::new();
    for (from, to, long) in [(a, b, first), (b, c, second)] {
        if drawn <= 0.0 || long <= 0.0 {
            break;
        }
        let part = drawn.min(long);
        drawn -= part;
        let (dx, dy) = ((to.0 - from.0) / long, (to.1 - from.1) / long);
        // The first segment runs half the thickness past the corner, so the
        // two meet without a notch.
        let past = if part >= long {
            CHECK_TICK_W / 2.0
        } else {
            0.0
        };
        let end = (from.0 + dx * (part + past), from.1 + dy * (part + past));
        let (nx, ny) = (-dy * CHECK_TICK_W / 2.0, dx * CHECK_TICK_W / 2.0);
        path.extend([
            PathEl::MoveTo(from.0 + nx, from.1 + ny),
            PathEl::LineTo(end.0 + nx, end.1 + ny),
            PathEl::LineTo(end.0 - nx, end.1 - ny),
            PathEl::LineTo(from.0 - nx, from.1 - ny),
            PathEl::Close,
        ]);
    }
    path
}

/// Adds the checklist as it looks at `t`: the card, every row's box and
/// label, and each row's filled box and tick from its own time; nothing
/// outside the card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    let alpha = (f32::from(track.ink.a) * CHECK_BOX_ALPHA).round() as u8;
    let faint = track.ink.with_alpha(alpha);
    card::draw_frame(&track.frame, t, glass, out, |out| {
        for row in &track.rows {
            out.push(DrawCmd::FillRect {
                rect: row.tick_box,
                radius: CHECK_BOX_RADIUS,
                color: faint,
            });
            let (label, x, baseline) = &row.label;
            card::push_text(label, (*x, *baseline), track.ink, out);
        }
        for row in &track.rows {
            if t < row.at {
                continue;
            }
            let e = entrance(row.at, t, CHECK_TICK_MS);
            let entering = e < 1.0;
            if entering {
                out.push(DrawCmd::PushLayer {
                    opacity: e,
                    clip: None,
                });
            }
            out.push(DrawCmd::FillRect {
                rect: row.tick_box,
                radius: CHECK_BOX_RADIUS,
                color: track.accent,
            });
            let since = t.get().saturating_sub(row.at.get());
            let p = if since >= CHECK_TICK_MS {
                1.0
            } else {
                bezier(easing::OUT, since as f32 / CHECK_TICK_MS as f32)
            };
            let path = tick_path(row.tick_box, p);
            if !path.is_empty() {
                out.push(DrawCmd::FillPath {
                    path,
                    color: track.on_accent,
                });
            }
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

    fn paths(track: &Track, ms: u32) -> Vec<Vec<PathEl>> {
        let mut out = Vec::new();
        draw(track, OutMs::new(ms), &mut out);
        out.into_iter()
            .filter_map(|cmd| {
                if let DrawCmd::FillPath { path, .. } = cmd {
                    Some(path)
                } else {
                    None
                }
            })
            .collect()
    }

    #[test]
    fn two_to_six_rows_are_laid_out_at_their_times_and_one_is_not() {
        assert_eq!(lay(&items(&["Hook"])), None);
        let track = lay(&items(&["Hook", "Captions", "Music"])).unwrap();
        assert_eq!(
            track.tick_times(),
            [OutMs::new(1_000), OutMs::new(2_000), OutMs::new(3_000)]
        );
        assert_eq!(track.label_size(), CHECK_LABEL_MAX);
        for pair in track.rows.windows(2) {
            assert!(pair[1].tick_box.y > pair[0].tick_box.y + CHECK_BOX);
        }
        let six = lay(&items(&["One", "Two", "Three", "Four", "Five", "Six"])).unwrap();
        assert_eq!(six.rows.len(), 6);
        assert!(lay(&items(&["Hook", "  "])).is_none(), "a blank label");
    }

    #[test]
    fn a_box_ticks_at_its_time_the_tick_drawn_over_120_ms() {
        let track = lay(&items(&["Hook", "Captions", "Music"])).unwrap();
        // The first row ticks with the card; the second not before its time.
        assert_eq!(paths(&track, 1_999).len(), 1);
        // At its instant its tick is not drawn yet; it grows over 120 ms, its
        // first segment then its second, and is whole from then on.
        assert_eq!(paths(&track, 2_000).len(), 1);
        let part = paths(&track, 2_010);
        assert_eq!(part.len(), 2);
        assert_eq!(part[1].len(), 5, "the first segment only");
        let whole = paths(&track, 2_000 + CHECK_TICK_MS);
        assert_eq!(whole[1].len(), 10, "both segments");
        assert_eq!(paths(&track, 5_000)[1], whole[1]);
        assert_eq!(paths(&track, 5_000).len(), 3);
    }

    #[test]
    fn the_tick_stays_inside_its_box() {
        let b = Rect {
            x: 100.0,
            y: 200.0,
            w: CHECK_BOX,
            h: CHECK_BOX,
        };
        for el in tick_path(b, 1.0) {
            if let PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) = el {
                assert!(x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h);
            }
        }
        assert!(tick_path(b, 0.0).is_empty());
    }
}
