//! ListBuilder (V6.6b, v6.6bimplementation section 8, D-669, D-672; Prompt
//! 298): a list that builds on a card as it is said. An optional header (the
//! card's title), then up to six rows, each a numbered badge in the accent
//! and a label. A row comes in at its own time (it rises `LIST_ROW_RISE` and
//! fades in over `LIST_ROW_IN_MS`); the row being said is at full strength
//! and the rows before it at `LIST_EARLIER`. The card holds `LIST_HOLD_MS`
//! after the item's last word.
//!
//! Every text is shaped here, at layout: the rows share one size, the
//! largest of the ladder at which every row fits the card's width and the
//! rows fit its room; a list that cannot fit at the smallest is not laid out
//! (D-672). `draw` only places what was shaped.

use offcut_types::{ListItem, Look, OutMs, OutSpan, TimeMap, TimeMs};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::{Text, text};
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// A label's sizes, the largest first (section 8: 40 lp; assumption, CP 1).
pub const LIST_LABEL_MAX: f32 = 40.0;
pub const LIST_LABEL_MIN: f32 = 24.0;
/// The badge's diameter, its number's size, the room between the badge and
/// the label, and the room between two rows: each a share of the label's
/// size (assumptions, CP 1).
pub const LIST_BADGE: f32 = 1.1;
pub const LIST_NUMBER: f32 = 0.6;
pub const LIST_GAP: f32 = 0.4;
pub const LIST_ROW_GAP: f32 = 0.3;
/// A row's entrance: this long, from this far below its place.
pub const LIST_ROW_IN_MS: u32 = 140;
pub const LIST_ROW_RISE: f32 = 12.0;
/// How strong the label of a row said before the current one is.
pub const LIST_EARLIER: f32 = 0.7;
/// The card stays this long after the item's last word, then fades.
pub const LIST_HOLD_MS: u32 = 1_500;

/// One row at rest: its badge, the number in it and its label, and when it
/// comes in.
#[derive(Clone, Debug, PartialEq)]
struct Row {
    badge: Rect,
    number: (Text, f32, f32),
    label: (Text, f32, f32),
    at: OutMs,
}

/// A ListBuilder laid out: its card and its rows.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    rows: Vec<Row>,
    ink: Rgba,
    accent: Rgba,
    on_accent: Rgba,
}

impl Track {
    /// The card the list is drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// When each row comes in, in order.
    pub fn row_times(&self) -> Vec<OutMs> {
        self.rows.iter().map(|row| row.at).collect()
    }
}

/// The rows' texts at one size, and what they measure together.
struct Shaped {
    size: f32,
    rows: Vec<(Text, Text)>,
    row_height: f32,
    width: f32,
    height: f32,
}

fn shaped(
    items: &[ListItem],
    size: f32,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Shaped, SceneError> {
    let (display, body) = (theme.font(FontRole::Display), theme.font(FontRole::Body));
    let badge = size * LIST_BADGE;
    let mut rows = Vec::with_capacity(items.len());
    let (mut row_height, mut width) = (badge, 0.0f32);
    for item in items {
        let number = text(
            &item.ordinal.to_string(),
            (display, fonts),
            size * LIST_NUMBER,
        )?;
        let label = text(item.text.trim(), (body, fonts), size)?;
        row_height = row_height.max(label.height());
        width = width.max(badge + size * LIST_GAP + label.width);
        rows.push((number, label));
    }
    let gaps = size * LIST_ROW_GAP * rows.len().saturating_sub(1) as f32;
    Ok(Shaped {
        size,
        height: row_height * rows.len() as f32 + gaps,
        rows,
        row_height,
        width,
    })
}

/// The header as the card's title (none when `header` is blank) and each
/// item as a row, in the event zone `zone`, shown over `span` and held
/// `LIST_HOLD_MS`. A row comes in at its mark's program time (`marks`, in
/// the items' order; an item's own `at` without one), and with the card when
/// that is before the card or where the program does not play. `None` when
/// there is no item, or when the header or the rows cannot fit the card at
/// their smallest sizes.
pub fn layout(
    header: &str,
    (items, marks): (&[ListItem], &[TimeMs]),
    (span, zone): (OutSpan, Rect),
    map: &TimeMap,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    if items.is_empty() {
        return Ok(None);
    }
    let inner = card::inner_width(zone);
    let header = header.trim();
    let title = if header.is_empty() {
        None
    } else {
        let face = (theme.font(FontRole::Display), fonts);
        let sizes = card::ladder(card::CARD_TITLE_MAX, card::CARD_TITLE_MIN);
        let Some(title) = card::fit(header, face, sizes, inner)? else {
            return Ok(None);
        };
        Some(title)
    };
    let room = card::body_room(zone, title.as_ref());

    // A row's width and the rows' height follow the size: from the largest
    // size's measures, no size above `reach` can fit, so none is shaped.
    let largest = shaped(items, LIST_LABEL_MAX, (theme, fonts))?;
    if largest.width <= 0.0 || largest.height <= 0.0 {
        return Ok(None);
    }
    let share = (inner / largest.width).min(room / largest.height);
    let reach = LIST_LABEL_MAX * share + card::CARD_STEP;
    let fits = |rows: &Shaped| rows.width <= inner + 0.01 && rows.height <= room + 0.01;
    let mut chosen = fits(&largest).then_some(largest);
    if chosen.is_none() {
        let smaller = card::ladder(LIST_LABEL_MAX, LIST_LABEL_MIN).skip(1);
        for size in smaller.filter(|size| *size <= reach) {
            let rows = shaped(items, size, (theme, fonts))?;
            if fits(&rows) {
                chosen = Some(rows);
                break;
            }
        }
    }
    let Some(rows) = chosen else {
        return Ok(None);
    };

    let body = (rows.width, rows.height);
    let look = (theme, Look::none());
    let Some(frame) = card::frame(zone, body, title, span, LIST_HOLD_MS, look) else {
        return Ok(None);
    };
    let (left, top) = (frame.body().x, frame.body().y);
    let badge = rows.size * LIST_BADGE;
    let step = rows.row_height + rows.size * LIST_ROW_GAP;
    let times = point_times(items, marks, span, map);
    let mut placed = Vec::with_capacity(rows.rows.len());
    for (i, ((number, label), at)) in rows.rows.into_iter().zip(times).enumerate() {
        let middle = top + step * i as f32 + rows.row_height / 2.0;
        let baseline = |text: &Text| middle + (text.ascent - text.descent) / 2.0;
        let number_at = (left + (badge - number.width) / 2.0, baseline(&number));
        let label_at = (left + badge + rows.size * LIST_GAP, baseline(&label));
        placed.push(Row {
            badge: Rect {
                x: left,
                y: middle - badge / 2.0,
                w: badge,
                h: badge,
            },
            at,
            number: (number, number_at.0, number_at.1),
            label: (label, label_at.0, label_at.1),
        });
    }
    Ok(Some(Track {
        frame,
        rows: placed,
        ink: theme.text,
        accent: theme.accent,
        on_accent: theme.on_accent,
    }))
}

/// When each point of `items` comes in (P318: shared by the kinds of
/// points): at its mark's program time (`marks`, in the items' order; an
/// item's own `at` without one), and with the card when that is before the
/// card (`span`'s start) or where the program does not play.
pub(crate) fn point_times(
    items: &[ListItem],
    marks: &[TimeMs],
    span: OutSpan,
    map: &TimeMap,
) -> Vec<OutMs> {
    items
        .iter()
        .enumerate()
        .map(|(i, item)| {
            let at = marks.get(i).copied().unwrap_or(item.at);
            map.to_out(at).map_or(span.start, |at| at.max(span.start))
        })
        .collect()
}

/// How much of an entrance at `at` lasting `ms` has passed at `t`, eased: 0
/// before it, 1 from `ms` after it on (P318: shared by the kinds of points).
pub(crate) fn entrance(at: OutMs, t: OutMs, ms: u32) -> f32 {
    if t < at {
        return 0.0;
    }
    let since = t.get().saturating_sub(at.get());
    if since >= ms {
        return 1.0;
    }
    bezier(easing::OUT, since as f32 / ms as f32)
}

/// How much of a row's entrance has passed at `t`: 0 before it, 1 from
/// `LIST_ROW_IN_MS` after its time on.
fn entered(row: &Row, t: OutMs) -> f32 {
    entrance(row.at, t, LIST_ROW_IN_MS)
}

/// Adds the list as it looks at `t`: the card, and each row from its own
/// time; nothing outside the card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    card::draw_frame(&track.frame, t, glass, out, |out| {
        for (i, row) in track.rows.iter().enumerate() {
            if t < row.at {
                continue;
            }
            let e = entered(row, t);
            // A row gives way as the next one comes in.
            let next = track.rows.get(i + 1).map_or(0.0, |next| entered(next, t));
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
            let dy = LIST_ROW_RISE * (1.0 - e);
            out.push(DrawCmd::FillRect {
                rect: Rect {
                    y: row.badge.y + dy,
                    ..row.badge
                },
                radius: row.badge.w / 2.0,
                color: track.accent,
            });
            let (number, x, baseline) = &row.number;
            card::push_text(number, (*x, baseline + dy), track.on_accent, out);
            let (label, x, baseline) = &row.label;
            card::push_text(label, (*x, baseline + dy), ink, out);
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
                at: TimeMs::new(1_000 + 1_000 * u32::from(ordinal)),
            })
            .collect()
    }

    fn lay(header: &str, list: &[ListItem]) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        let span = OutSpan::new(OutMs::new(1_000), OutMs::new(9_000)).unwrap();
        let event = zone(ZoneId::Event, CaptionPlacement::bottom());
        let map = TimeMap::identity(DurMs::new(20_000));
        let look = (&theme, &FontSet::embedded());
        layout(header, (list, &[]), (span, event), &map, look).unwrap()
    }

    fn size(track: &Track) -> f32 {
        track.rows[0].label.0.runs[0].size
    }

    #[test]
    fn three_rows_and_a_header_are_at_their_full_sizes_inside_the_zone() {
        let track = lay(
            "3 reasons",
            &items(&["It is fast", "It is cheap", "It is simple"]),
        )
        .unwrap();
        assert_eq!(size(&track), LIST_LABEL_MAX);
        let event = zone(ZoneId::Event, CaptionPlacement::bottom());
        assert!(track.frame().rect().h <= event.h, "three rows fit the zone");
        assert_eq!(track.rows.len(), 3);
        // Numbered in order, each row under the last, the badge left of its label.
        let numbers: Vec<&str> = track
            .rows
            .iter()
            .map(|row| row.number.0.runs[0].text.as_str())
            .collect();
        assert_eq!(numbers, ["1", "2", "3"]);
        for pair in track.rows.windows(2) {
            assert!(pair[1].badge.y > pair[0].badge.y + pair[0].badge.h);
        }
        for row in &track.rows {
            assert_eq!(row.badge.w, LIST_LABEL_MAX * LIST_BADGE);
            assert!(row.label.1 > row.badge.x + row.badge.w);
        }
        assert_eq!(
            track.row_times(),
            [OutMs::new(2_000), OutMs::new(3_000), OutMs::new(4_000)]
        );
    }

    #[test]
    fn six_rows_of_the_longest_label_fit_the_cards_room() {
        // 32 characters, the longest label the catalog's row takes, in
        // capitals, under the longest header (24): six rows fit the room.
        let longest = "CHECK EVERY CAPTION BEFORE POST.";
        assert_eq!(longest.chars().count(), 32);
        let labels = [longest; 6];
        let track = lay("THE SIX THINGS I CHECK..", &items(&labels)).unwrap();
        assert_eq!(track.rows.len(), 6);
        assert!(size(&track) >= LIST_LABEL_MIN);
        let event = zone(ZoneId::Event, CaptionPlacement::bottom());
        let (rect, room) = (track.frame().rect(), card::room(event));
        assert!(rect.y >= room.y - 0.01 && rect.y + rect.h <= room.y + room.h + 0.01);
        assert!(rect.x >= room.x - 0.01 && rect.x + rect.w <= room.x + room.w + 0.01);
        // Six rows of ordinary labels are at the full size, in the grown room.
        let ordinary = items(&["Write", "Record", "Cut", "Caption", "Post", "Rest"]);
        let six = lay("6 steps", &ordinary).unwrap();
        assert_eq!(size(&six), LIST_LABEL_MAX);
        assert!(six.frame().rect().h > event.h, "taller than the zone");
        assert!(six.frame().rect().h <= room.h + 0.01);
        // 32 of the widest letter are wider than the card at the smallest
        // size: the list is not laid out (D-672), so nothing of it is drawn.
        let widest = "W".repeat(32);
        assert_eq!(lay("", &items(&[widest.as_str(), "Rest"])), None);
    }

    #[test]
    fn a_list_with_no_item_is_not_laid_out_and_a_blank_header_is_no_title() {
        assert_eq!(lay("3 reasons", &[]), None);
        let with = lay("3 reasons", &items(&["It is fast", "It is cheap"])).unwrap();
        let bare = lay("   ", &items(&["It is fast", "It is cheap"])).unwrap();
        assert!(bare.frame().rect().h < with.frame().rect().h);
    }

    #[test]
    fn a_row_said_where_the_program_does_not_play_comes_in_with_the_card() {
        let theme = Theme::default_for(StyleId::Clean);
        let span = OutSpan::new(OutMs::new(1_000), OutMs::new(9_000)).unwrap();
        let event = zone(ZoneId::Event, CaptionPlacement::bottom());
        // The recording is 20 s; a mark at 30 s is not on the program.
        let map = TimeMap::identity(DurMs::new(20_000));
        let list = items(&["It is fast", "It is cheap"]);
        let marks = [TimeMs::new(500), TimeMs::new(30_000)];
        let look = (&theme, &FontSet::embedded());
        let track = layout("", (&list, &marks), (span, event), &map, look)
            .unwrap()
            .unwrap();
        // Before the card: with the card. Off the program: with the card.
        assert_eq!(track.row_times(), [OutMs::new(1_000), OutMs::new(1_000)]);
    }

    #[test]
    fn the_row_being_said_is_full_and_the_one_before_it_gives_way() {
        let track = lay("", &items(&["It is fast", "It is cheap"])).unwrap();
        let labels = |t: u32| -> Vec<(String, u8)> {
            let mut out = Vec::new();
            draw(&track, OutMs::new(t), &mut out);
            out.iter()
                .filter_map(|cmd| {
                    if let DrawCmd::GlyphRun { text, fill, .. } = cmd {
                        (text.len() > 1).then(|| (text.clone(), fill.a))
                    } else {
                        None
                    }
                })
                .collect()
        };
        // 2,500 ms: the first row alone, full.
        assert_eq!(labels(2_500), [("It is fast".to_owned(), 255)]);
        // 3,500 ms: the second is in; the first is at 70%.
        assert_eq!(
            labels(3_500),
            [
                ("It is fast".to_owned(), 179),
                ("It is cheap".to_owned(), 255)
            ]
        );
        // Half way through the second's entrance the first is between.
        let part = labels(3_000 + LIST_ROW_IN_MS / 2);
        assert!(part[0].1 < 255 && part[0].1 > 179, "{part:?}");
    }
}
