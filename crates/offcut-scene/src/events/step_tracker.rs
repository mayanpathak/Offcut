//! StepTracker (V6.6b, v6.6bimplementation section 8, D-666; Prompt 318):
//! the steps the speaker walks through, on a card. A row of 2 to 5 numbered
//! dots on a line; a dot fills in the accent at its step's word and the
//! line grows in the accent to it; the current step's label is under the
//! row. The card holds `STEP_HOLD_MS` after the item's last word.
//!
//! The steps' times are the list's (`list_builder::point_times`: each at its
//! mark, the first with the card), and a step comes in as a list's row does
//! (`list_builder::entrance`, over `STEP_IN_MS`): its filled dot and its
//! label under one layer. The labels share one size, the largest of the
//! ladder at which each fits the card's width on one line; a tracker that
//! cannot fit is not laid out (D-672).

use offcut_types::{ListItem, Look, OutMs, OutSpan, TimeMap, TimeMs};

use crate::SceneError;
use crate::card::{self, Frame};
use crate::display_list::{DrawCmd, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::list_builder::{entrance, point_times};
use crate::events::{Text, text};
use crate::fonts::FontSet;
use crate::theme::{FontRole, Theme};

/// A dot's diameter, its number's size (a share of it), and the room
/// between two dots (a share of it) (assumptions, CP 1).
pub const STEP_DOT: f32 = 56.0;
pub const STEP_NUMBER: f32 = 0.5;
pub const STEP_SPACE: f32 = 1.6;
/// The line the dots sit on: its thickness, and how strong the part not yet
/// reached is.
pub const STEP_LINE_H: f32 = 6.0;
pub const STEP_TRACK_ALPHA: f32 = 0.30;
/// The label's sizes, the largest first, and the room between the row and it.
pub const STEP_LABEL_MAX: f32 = 36.0;
pub const STEP_LABEL_MIN: f32 = 24.0;
pub const STEP_LABEL_GAP: f32 = 20.0;
/// A step comes in over this long (its dot and its label); the line grows to
/// its dot over `STEP_GROW_MS`.
pub const STEP_IN_MS: u32 = 140;
pub const STEP_GROW_MS: u32 = 300;
/// The card stays this long after the item's last word, then fades.
pub const STEP_HOLD_MS: u32 = 1_500;

/// One step at rest: its dot, the number in it, its label, and when it
/// comes in.
#[derive(Clone, Debug, PartialEq)]
struct Step {
    dot: Rect,
    number: (Text, f32, f32),
    label: (Text, f32, f32),
    at: OutMs,
}

/// A StepTracker laid out: its card, its line and its steps.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    frame: Frame,
    line: Rect,
    steps: Vec<Step>,
    ink: Rgba,
    accent: Rgba,
    on_accent: Rgba,
}

impl Track {
    /// The card the steps are drawn in.
    pub fn frame(&self) -> &Frame {
        &self.frame
    }

    /// The card, for the scene's look to set (`Scene::with_look`).
    pub(crate) fn frame_mut(&mut self) -> &mut Frame {
        &mut self.frame
    }

    /// When each step comes in, in order.
    pub fn step_times(&self) -> Vec<OutMs> {
        self.steps.iter().map(|step| step.at).collect()
    }

    /// The labels' size.
    pub fn label_size(&self) -> f32 {
        self.steps
            .first()
            .and_then(|step| step.label.0.runs.first())
            .map_or(0.0, |run| run.size)
    }
}

/// `items` as steps in the event zone `zone`, shown over `span` and held
/// `STEP_HOLD_MS`; a step comes in at its point's time (`point_times`).
/// `None` when there are fewer than two, or the row or a label cannot fit
/// the card at the smallest size.
pub fn layout(
    (items, marks): (&[ListItem], &[TimeMs]),
    (span, zone): (OutSpan, Rect),
    map: &TimeMap,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    if items.len() < 2 || items.iter().any(|item| item.text.trim().is_empty()) {
        return Ok(None);
    }
    let inner = card::inner_width(zone);
    let count = items.len() as f32;
    let row_w = STEP_DOT * count + STEP_DOT * STEP_SPACE * (count - 1.0);
    if row_w > inner + 0.01 {
        return Ok(None);
    }
    // The labels at one size: the largest at which each fits on one line.
    let body_face = (theme.font(FontRole::Body), fonts);
    let mut chosen = None;
    for size in card::ladder(STEP_LABEL_MAX, STEP_LABEL_MIN) {
        let mut labels = Vec::with_capacity(items.len());
        for item in items {
            labels.push(text(item.text.trim(), body_face, size)?);
        }
        if labels.iter().all(|label| label.width <= inner + 0.01) {
            chosen = Some(labels);
            break;
        }
    }
    let Some(labels) = chosen else {
        return Ok(None);
    };
    let label_h = labels.iter().map(Text::height).fold(0.0, f32::max);
    let widest = labels.iter().map(|l| l.width).fold(row_w, f32::max);
    let height = STEP_DOT + STEP_LABEL_GAP + label_h;
    if height > card::body_room(zone, None) + 0.01 {
        return Ok(None);
    }
    let look = (theme, Look::none());
    let Some(frame) = card::frame(zone, (widest, height), None, span, STEP_HOLD_MS, look) else {
        return Ok(None);
    };
    let body = frame.body();
    let left = body.x + (body.w - row_w) / 2.0;
    let middle = body.y + STEP_DOT / 2.0;
    let label_top = body.y + STEP_DOT + STEP_LABEL_GAP;
    let number_face = (theme.font(FontRole::Display), fonts);
    let times = point_times(items, marks, span, map);
    let mut steps = Vec::with_capacity(items.len());
    for (i, ((item, label), at)) in items.iter().zip(labels).zip(times).enumerate() {
        let x = left + STEP_DOT * (1.0 + STEP_SPACE) * i as f32;
        let number = text(
            &item.ordinal.to_string(),
            number_face,
            STEP_DOT * STEP_NUMBER,
        )?;
        let number_at = (
            x + (STEP_DOT - number.width) / 2.0,
            middle + (number.ascent - number.descent) / 2.0,
        );
        let label_at = (
            body.x + (body.w - label.width) / 2.0,
            label_top + label.ascent,
        );
        steps.push(Step {
            dot: Rect {
                x,
                y: middle - STEP_DOT / 2.0,
                w: STEP_DOT,
                h: STEP_DOT,
            },
            number: (number, number_at.0, number_at.1),
            label: (label, label_at.0, label_at.1),
            at,
        });
    }
    // The line runs from the first dot's centre to the last's.
    let first = left + STEP_DOT / 2.0;
    let line = Rect {
        x: first,
        y: middle - STEP_LINE_H / 2.0,
        w: row_w - STEP_DOT,
        h: STEP_LINE_H,
    };
    Ok(Some(Track {
        frame,
        line,
        steps,
        ink: theme.text,
        accent: theme.accent,
        on_accent: theme.on_accent,
    }))
}

/// How far along the line the accent has grown at `t`, in logical pixels
/// from the first dot's centre: to the centre of the latest step that has
/// come in, easing over `STEP_GROW_MS` from the one before.
fn grown(track: &Track, t: OutMs) -> f32 {
    let centre = |step: &Step| step.dot.x + step.dot.w / 2.0 - track.line.x;
    let mut reached = 0.0;
    for pair in track.steps.windows(2) {
        let [from, to] = pair else {
            continue;
        };
        if t < to.at {
            break;
        }
        let since = t.get().saturating_sub(to.at.get());
        let e = if since >= STEP_GROW_MS {
            1.0
        } else {
            bezier(easing::OUT, since as f32 / STEP_GROW_MS as f32)
        };
        reached = centre(from) + (centre(to) - centre(from)) * e;
    }
    reached
}

/// Adds the tracker as it looks at `t`: the card, the line (the part
/// reached in the accent), every dot, each step's filled dot and number from
/// its own time, and the label of the latest step in; nothing outside the
/// card's time.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    draw_as(track, t, track.frame.glass(), out);
}

/// `draw`, its card on glass when `glass` and else on its solid panel: a
/// stage draws every card solid (D-681).
pub(crate) fn draw_as(track: &Track, t: OutMs, glass: bool, out: &mut Vec<DrawCmd>) {
    let alpha = (f32::from(track.ink.a) * STEP_TRACK_ALPHA).round() as u8;
    let faint = track.ink.with_alpha(alpha);
    card::draw_frame(&track.frame, t, glass, out, |out| {
        let line = track.line;
        out.push(DrawCmd::FillRect {
            rect: line,
            radius: line.h / 2.0,
            color: faint,
        });
        out.push(DrawCmd::FillRect {
            rect: Rect {
                w: grown(track, t),
                ..line
            },
            radius: line.h / 2.0,
            color: track.accent,
        });
        for step in &track.steps {
            out.push(DrawCmd::FillRect {
                rect: step.dot,
                radius: step.dot.w / 2.0,
                color: faint,
            });
            let (number, x, baseline) = &step.number;
            card::push_text(number, (*x, *baseline), track.ink, out);
        }
        let latest = track.steps.iter().rposition(|step| t >= step.at);
        for (i, step) in track.steps.iter().enumerate() {
            if t < step.at {
                continue;
            }
            let e = entrance(step.at, t, STEP_IN_MS);
            let entering = e < 1.0;
            if entering {
                out.push(DrawCmd::PushLayer {
                    opacity: e,
                    clip: None,
                });
            }
            out.push(DrawCmd::FillRect {
                rect: step.dot,
                radius: step.dot.w / 2.0,
                color: track.accent,
            });
            let (number, x, baseline) = &step.number;
            card::push_text(number, (*x, *baseline), track.on_accent, out);
            if latest == Some(i) {
                let (label, x, baseline) = &step.label;
                card::push_text(label, (*x, *baseline), track.ink, out);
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

    #[test]
    fn two_to_five_steps_are_laid_out_at_their_times_and_one_is_not() {
        assert_eq!(lay(&items(&["Record"])), None);
        let track = lay(&items(&["Record", "Cut", "Post"])).unwrap();
        assert_eq!(
            track.step_times(),
            [OutMs::new(1_000), OutMs::new(2_000), OutMs::new(3_000)]
        );
        assert_eq!(track.label_size(), STEP_LABEL_MAX);
        let five = lay(&items(&["One", "Two", "Three", "Four", "Five"])).unwrap();
        assert_eq!(five.steps.len(), 5);
        assert!(lay(&items(&["Record", "  "])).is_none(), "a blank label");
    }

    #[test]
    fn the_line_grows_to_each_step_and_holds_there() {
        let track = lay(&items(&["Record", "Cut", "Post"])).unwrap();
        let centre = |i: usize| track.steps[i].dot.x + STEP_DOT / 2.0 - track.line.x;
        assert_eq!(grown(&track, OutMs::new(1_500)), 0.0);
        let half = grown(&track, OutMs::new(2_000 + STEP_GROW_MS / 2));
        assert!(half > 0.0 && half < centre(1));
        assert_eq!(grown(&track, OutMs::new(2_000 + STEP_GROW_MS)), centre(1));
        assert_eq!(grown(&track, OutMs::new(5_000)), centre(2));
        assert!(
            (centre(2) - track.line.w).abs() < 1e-3,
            "the line ends at the last dot"
        );
    }

    #[test]
    fn only_the_latest_step_s_label_is_drawn() {
        let track = lay(&items(&["Record", "Cut", "Post"])).unwrap();
        let labels = |ms: u32| {
            let mut out = Vec::new();
            draw(&track, OutMs::new(ms), &mut out);
            out.iter()
                .filter_map(|cmd| {
                    if let DrawCmd::GlyphRun { text, .. } = cmd {
                        Some(text.clone())
                    } else {
                        None
                    }
                })
                .filter(|text| text.parse::<u32>().is_err())
                .collect::<Vec<String>>()
        };
        assert_eq!(labels(1_500), ["Record"]);
        assert_eq!(labels(2_500), ["Cut"]);
        assert_eq!(labels(4_000), ["Post"]);
    }
}
