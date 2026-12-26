//! V6.10 (v6.10implementation D-1117 to D-1120, §7.4, §7.5): where the
//! person's logo stands, and when it steps aside. Both are read from what
//! the scene draws, not from a rule for each kind of card: the frame's list
//! is looked at every `LOGO_STEP_MS`, and while anything but the speaker's
//! own picture reaches the logo's box the logo is not there. A new kind of
//! card needs no rule here. Known by name are only three things that may lie
//! under it: the speaker's picture, a wipe, and an end hold's dimming.
//! Since checkpoint 1 (D-1153) the logo stands in the corner itself, above
//! the 250 lp every card, title and caption keeps free, so of today's visuals
//! only a text moment, which dims the whole picture, still reaches it.
//! Everything is in output pixels.

use offcut_types::OutMs;
use serde::Deserialize;

use crate::Scene;
use crate::display_list::{DrawCmd, ImageKey, Rect};
use crate::events::EventTrack;
use crate::reveal::REVEAL_MS;
use crate::safe_area::CANVAS_WIDTH;
use crate::zone_panel::extent;

/// The logo's picture in the renderer, beside the bundle's (D-1117).
pub const LOGO_KEY: ImageKey = ImageKey(3000);
/// The most room a logo takes, in logical pixels (D-1153).
pub const LOGO_BOX: (f32, f32) = (200.0, 72.0);
/// Its distance from the frame's top and from the side it stands at.
const EDGE: f32 = 48.0;

/// How often the frame is looked at (TE-84), and how many times at most.
pub const LOGO_STEP_MS: u32 = 250;
const LOGO_SAMPLES: u32 = 400;
/// How long it takes to come and to go.
pub const LOGO_FADE_MS: u32 = 200;
/// The room kept free round it, in logical pixels.
pub const LOGO_GAP: f32 = 12.0;
/// It does not come back for less than this between two things it avoids.
pub const LOGO_MIN_SHOWN_MS: u32 = 1_500;
/// Two edges that touch do not cross, whatever a scale rounds them to.
const TOUCH: f32 = 0.01;

/// The end of a span that lasts as long as the program: no fade.
const TO_THE_END: OutMs = OutMs::new(u32::MAX);

/// The corner the person chose.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Corner {
    TopLeft,
    TopRight,
}

/// Where the logo stands in the scene, and the spans it is on screen, their
/// fades included, in order.
#[derive(Clone, Debug, PartialEq)]
pub struct Placed {
    rect: Rect,
    shown: Vec<(OutMs, OutMs)>,
}

impl Placed {
    /// The logo at `t`, to be drawn last; `None` while it is not there.
    pub fn at(&self, t: OutMs) -> Option<DrawCmd> {
        let (start, end) = self.shown.iter().find(|(a, b)| *a <= t && t < *b)?;
        let share = |ms: u32| (ms as f32 / LOGO_FADE_MS as f32).min(1.0);
        // There from the first frame, or to the last one: no fade at that end.
        let coming = match start.get() {
            0 => 1.0,
            start => share(t.get() - start),
        };
        let going = if *end == TO_THE_END {
            1.0
        } else {
            share(end.get() - t.get())
        };
        let opacity = coming.min(going);
        (opacity > 0.0).then_some(DrawCmd::Image {
            image: LOGO_KEY,
            rect: self.rect,
            opacity,
        })
    }

    pub fn rect(&self) -> Rect {
        self.rect
    }

    pub fn shown(&self) -> &[(OutMs, OutMs)] {
        &self.shown
    }
}

/// The place of a logo of `size` (the stored picture's, as it is drawn at
/// 1080 wide) in `scene`, and when it is there. With `still`, a picture of
/// one instant: only that one is asked, and the logo is there or it is not.
pub fn place(scene: &Scene, size: (u32, u32), corner: Corner, still: Option<OutMs>) -> Placed {
    place_in(scene, standing(scene.scale, size, corner), still)
}

/// When a picture in `rect`, in output pixels, is there: the rule itself,
/// wherever the logo stands. Its tests hand it a box that cards do reach.
pub fn place_in(scene: &Scene, rect: Rect, still: Option<OutMs>) -> Placed {
    let end = scene.duration().get();
    let opening = opening(scene);
    let always = || vec![(OutMs::new(0), TO_THE_END)];
    let shown = match still {
        Some(t) if t.get() < opening || met(scene, rect, t) => Vec::new(),
        Some(_) => always(),
        None => {
            let step = step(opening, end);
            let hidden: Vec<(u32, u32)> = asked(opening, end)
                .into_iter()
                .filter(|t| met(scene, rect, OutMs::new(*t)))
                .map(|t| (t.saturating_sub(step), t.saturating_add(step)))
                .collect();
            between(opening, &hidden, end)
        }
    };
    Placed { rect, shown }
}

/// The time between two looks at a program shown from `opening` to `end`.
fn step(opening: u32, end: u32) -> u32 {
    end.saturating_sub(opening)
        .div_ceil(LOGO_SAMPLES - 1)
        .max(LOGO_STEP_MS)
}

/// The instants looked at: every step, and the program's last one.
fn asked(opening: u32, end: u32) -> Vec<u32> {
    (opening..end)
        .step_by(step(opening, end) as usize)
        .chain((end > opening).then(|| end - 1))
        .collect()
}

/// Until when the opening has the frame: the title, the soft zoom (D-1120).
fn opening(scene: &Scene) -> u32 {
    let title = scene.hook_until.map_or(0, OutMs::get);
    title.max(if scene.reveals() { REVEAL_MS } else { 0 })
}

/// The logo's rectangle in a frame `k` times the logical one: its own shape
/// inside `LOGO_BOX`, never enlarged, `EDGE` from the corner's two sides.
fn standing(k: f32, size: (u32, u32), corner: Corner) -> Rect {
    let (w, h) = (size.0 as f32, size.1 as f32);
    let fit = (LOGO_BOX.0 / w).min(LOGO_BOX.1 / h).min(1.0);
    let (w, h) = (w * fit, h * fit);
    let x = match corner {
        Corner::TopLeft => EDGE,
        Corner::TopRight => CANVAS_WIDTH - EDGE - w,
    };
    Rect {
        x: x * k,
        y: EDGE * k,
        w: w * k,
        h: h * k,
    }
}

/// Whether anything but what may lie under the logo reaches it at `t`.
fn met(scene: &Scene, logo: Rect, t: OutMs) -> bool {
    let cmds = scene.frame_at(t).cmds;
    let held = scene.in_end_hold(t);
    let over = cmds
        .get(scene.pictures_at(played(scene, t))..)
        .unwrap_or_default();
    let wipe = wipe_in(scene, t, over);
    let gap = LOGO_GAP * scene.scale;
    over.iter()
        .enumerate()
        .filter(|(i, _)| !wipe.contains(i))
        .filter(|(_, cmd)| !(held && is_whole(cmd, scene.canvas)))
        .filter_map(|(_, cmd)| drawn_in(cmd, scene.canvas))
        .any(|r| {
            r.x - gap < logo.x + logo.w - TOUCH
                && r.x + r.w + gap > logo.x + TOUCH
                && r.y - gap < logo.y + logo.h - TOUCH
                && r.y + r.h + gap > logo.y + TOUCH
        })
}

/// The instant whose picture the frame at `t` shows: in an end hold, the last
/// one played (`end_hold.rs`).
fn played(scene: &Scene, t: OutMs) -> OutMs {
    let hold = scene.tracks.iter().find_map(|track| {
        if let EventTrack::EndCard(card) = track {
            Some(card.from())
        } else {
            None
        }
    });
    match hold {
        Some(from) if t >= from => OutMs::new(from.get().saturating_sub(1)),
        Some(_) | None => t,
    }
}

/// Which of `cmds` are the wipe of the instant: `Scene::wipes`' own, in
/// output pixels as `frame_at` has them, one after another.
fn wipe_in(scene: &Scene, t: OutMs, cmds: &[DrawCmd]) -> std::ops::Range<usize> {
    let mut wipe = Vec::new();
    scene.wipes(t, &mut wipe);
    for cmd in &mut wipe {
        cmd.scale(scene.scale);
    }
    if wipe.is_empty() {
        return 0..0;
    }
    cmds.windows(wipe.len())
        .position(|run| run == wipe)
        .map_or(0..0, |at| at..at + wipe.len())
}

/// Whether `cmd` is a plain rectangle over the whole canvas.
fn is_whole(cmd: &DrawCmd, canvas: (f32, f32)) -> bool {
    matches!(cmd, DrawCmd::FillRect { rect, .. } if fills(*rect, canvas))
}

fn fills(rect: Rect, canvas: (f32, f32)) -> bool {
    rect.x <= TOUCH
        && rect.y <= TOUCH
        && rect.x + rect.w >= canvas.0 - TOUCH
        && rect.y + rect.h >= canvas.1 - TOUCH
}

/// Where `cmd` draws. None for the speaker's picture and what fills the
/// frame behind it, for a layer, and for a blur over the whole canvas.
fn drawn_in(cmd: &DrawCmd, canvas: (f32, f32)) -> Option<Rect> {
    match cmd {
        DrawCmd::Frost { rect, .. } => (!fills(*rect, canvas)).then_some(*rect),
        DrawCmd::FillRect { .. }
        | DrawCmd::FillPath { .. }
        | DrawCmd::GlyphRun { .. }
        | DrawCmd::Image { .. }
        | DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Backdrop { .. } => extent(std::slice::from_ref(cmd)),
    }
}

/// The spans from `opening` to `end` outside `hidden`, which is in order. One
/// too short to be worth its fades is left out, so the logo never blinks.
fn between(opening: u32, hidden: &[(u32, u32)], end: u32) -> Vec<(OutMs, OutMs)> {
    let mut shown = Vec::new();
    let mut from = opening;
    let mut keep = |from: u32, to: Option<u32>| {
        // The first frame and the last one have no fade.
        let fades = u32::from(from > 0) + u32::from(to.is_some());
        if to.unwrap_or(end).saturating_sub(from) >= LOGO_MIN_SHOWN_MS + fades * LOGO_FADE_MS {
            shown.push((OutMs::new(from), to.map_or(TO_THE_END, OutMs::new)));
        }
    };
    for (start, until) in hidden {
        keep(from, Some(*start));
        from = from.max(*until);
    }
    keep(from, None);
    shown
}

#[cfg(test)]
mod tests {
    use super::*;

    fn spans(opening: u32, hidden: &[(u32, u32)], end: u32) -> Vec<(u32, u32)> {
        between(opening, hidden, end)
            .iter()
            .map(|(a, b)| (a.get(), b.get()))
            .collect()
    }

    #[test]
    fn no_program_is_looked_at_more_than_400_times() {
        for end in [1, 250, 60_000, 99_750, 99_751, 180_000, 10_800_000] {
            for opening in [0, 1, 2_300] {
                let asked = asked(opening, end);
                assert!(asked.len() <= 400, "{opening}..{end}: {}", asked.len());
                assert!(
                    asked
                        .windows(2)
                        .all(|two| two[1] - two[0] <= step(opening, end))
                );
                assert_eq!(asked.last().copied(), (end > opening).then(|| end - 1));
            }
        }
        // A short is looked at every 250 ms; 180 s, every 452 ms.
        assert_eq!((step(0, 60_000), step(0, 180_000)), (250, 452));
    }

    #[test]
    fn a_span_too_short_for_its_fades_is_not_shown() {
        const END: u32 = u32::MAX;
        // Between two hidden spans: 1.5 s and both fades, or nothing.
        let two = |gap: u32| [(4_000, 5_000), (5_000 + gap, 8_000 + gap)];
        assert_eq!(
            spans(0, &two(1_899), 20_000),
            [(0, 4_000), (9_899, END)],
            "closed"
        );
        assert_eq!(
            spans(0, &two(1_900), 20_000),
            [(0, 4_000), (5_000, 6_900), (9_900, END)]
        );
        // At the start and at the end of the program, as between two.
        assert_eq!(spans(0, &[(1_699, 5_000)], 6_699), []);
        assert_eq!(
            spans(0, &[(1_700, 5_000)], 6_700),
            [(0, 1_700), (5_000, END)]
        );
        // Spans that run into each other are one.
        assert_eq!(
            spans(0, &[(3_000, 3_500), (3_250, 3_750)], 9_000),
            [(0, 3_000), (3_750, END)]
        );
    }

    #[test]
    fn a_blur_counts_by_its_own_rectangle_and_not_over_the_whole_canvas() {
        let canvas = (540.0, 960.0);
        let frost = |rect: Rect| DrawCmd::Frost {
            rect,
            radius: 0.0,
            opacity: 1.0,
            dim: 0.0,
            plain: crate::display_list::Rgba::opaque([0, 0, 0]),
        };
        let rect = |x: f32, y: f32, w: f32, h: f32| Rect { x, y, w, h };
        let card = rect(20.0, 100.0, 500.0, 160.0);
        assert_eq!(drawn_in(&frost(card), canvas), Some(card));
        let all = rect(0.0, 0.0, 540.0, 960.0);
        assert_eq!(drawn_in(&frost(all), canvas), None);
        // A layer is not a drawing.
        assert_eq!(drawn_in(&DrawCmd::PopLayer, canvas), None);
    }

    #[test]
    fn it_comes_and_goes_in_200_ms_and_is_whole_at_the_programs_ends() {
        let rect = Rect {
            x: 48.0,
            y: 48.0,
            w: 72.0,
            h: 72.0,
        };
        let placed = Placed {
            rect,
            shown: vec![
                (OutMs::new(0), OutMs::new(3_000)),
                (OutMs::new(5_000), TO_THE_END),
            ],
        };
        let opacity = |t: u32| match placed.at(OutMs::new(t)) {
            Some(DrawCmd::Image {
                image,
                rect: at,
                opacity,
            }) => {
                assert_eq!((image, at), (LOGO_KEY, rect));
                Some(opacity)
            }
            Some(other) => panic!("{other:?}"),
            None => None,
        };
        let read = [0, 2_800, 2_900, 3_000, 5_000, 5_100, 5_200, 900_000].map(opacity);
        assert_eq!(
            read,
            [
                Some(1.0),
                Some(1.0),
                Some(0.5),
                None,
                None,
                Some(0.5),
                Some(1.0),
                Some(1.0)
            ]
        );
    }
}
