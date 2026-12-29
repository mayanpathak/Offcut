//! V6.11 (v6.11implementation D-1200, D-1201, D-1210, §8; P599): the opening
//! title behind the person. A coarse grid says how much of the picture the
//! person covers at a few moments of the title's time; here the lockup that
//! exists is scaled and moved as one block to the place where a part of it is
//! hidden and all of it still reads. It is not laid out again. Without such a
//! place, and without a grid, the scene is the one it was, value for value.
//!
//! What is hidden is drawn by the renderer (`offcut-render::Hide`), inside
//! the box that `Scene::behind_at` answers and nowhere else. The whole text
//! layer is cut there, so no place is taken that touches anything else the
//! layer shows before the title ends; what that is, is read from the frames
//! themselves and not from a list of names.

use offcut_types::{ClipInfo, OutMs, TimeMs};
use thiserror::Error;

use super::EventTrack;
use super::hook_title::{self, Piece, enter_scale};
use crate::Scene;
use crate::display_list::{CropRect, DisplayList, DrawCmd, PathEl, Rect, Rgba, Stroke};
use crate::layout::cap_height;
use crate::safe_area::{CANVAS_WIDTH, SAFE_AREA};
use crate::staged::lockup_box;

/// The sizes tried, of the lockup's own, the largest first.
pub const SCALES: [f32; 4] = [1.1, 1.0, 0.9, 0.8];
/// The rows its first letters may begin at, and the row its last must end
/// over, in logical pixels.
pub const TOP_FIRST: f32 = 170.0;
pub const TOP_LAST: f32 = 900.0;
pub const TOP_STEP: f32 = 20.0;
pub const BOTTOM_MOST: f32 = 1_250.0;
/// So far over the safe area's sides it may reach when it is made larger.
pub const SIDE_OVER: f32 = 45.0;
/// How much of the letters may be hidden, on average over the moments; at
/// the worst of them; of any one word; of a word with a digit in it, which
/// nobody can guess (D-1227); and what is aimed at.
pub const HIDDEN_LEAST: f32 = 0.06;
pub const HIDDEN_MOST: f32 = 0.35;
pub const WORST_MOST: f32 = 0.50;
pub const WORD_MOST: f32 = 0.40;
pub const NUMBER_MOST: f32 = 0.10;
pub const HIDDEN_AIM: f32 = 0.22;
/// The shadow of a title without a panel to hold it.
pub const SHADOW_OPACITY: f32 = 0.7;
/// The shadow's edge around each letter, both sides together, per lp of its
/// size: white letters on a white wall (D-1227).
pub const SHADOW_EDGE_EM: f32 = 0.12;
/// Around the lockup's box: what a letter and its edge reach over its own
/// width.
const BOX_PAD: f32 = 20.0;
/// How often the frames under the title are read for what else they show.
const LOOK_EVERY_MS: usize = 40;
/// Places that hide so nearly the same count as alike: the grid knows no
/// better, and a title is not made smaller for a hundredth (P599).
const ALIKE: f32 = 0.03;
/// A grid's longest side.
const SIDE_MOST: u32 = 256;

/// Why the title stays in front.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WhyInFront {
    /// Everywhere too much of it would be hidden.
    TooClose,
    /// Nowhere enough of it.
    NoReach,
    /// The picture is split, shown whole or in a shape while it shows.
    OtherShot,
    /// Every moment that was looked at has been trimmed away.
    OtherSeconds,
    /// Where it could stand, something else is shown: the progress bar, a card.
    InTheWay,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Error)]
#[error("the grid is not one of its sides")]
pub struct GridError;

/// How much of each cell of the picture the person covers, at some moments
/// of the clip's own clock (D-1210).
#[derive(Clone, Debug, PartialEq)]
pub struct Grid {
    w: usize,
    h: usize,
    moments: Vec<Moment>,
}

#[derive(Clone, Debug, PartialEq)]
struct Moment {
    at: TimeMs,
    /// The cells above and to the left of each corner, added up, by rows of
    /// `w + 1`.
    sums: Vec<f32>,
}

impl Grid {
    /// `moments`: when, and two hex digits a cell, by rows from the top left.
    pub fn new<S: AsRef<str>>(w: u32, h: u32, moments: &[(u32, S)]) -> Result<Grid, GridError> {
        let fits = |side: u32| (1..=SIDE_MOST).contains(&side);
        if !fits(w) || !fits(h) || moments.is_empty() {
            return Err(GridError);
        }
        let (w, h) = (w as usize, h as usize);
        let moments = moments
            .iter()
            .map(|(at, cells)| {
                let sums = summed(&shares(cells.as_ref())?, w, h)?;
                Some(Moment {
                    at: TimeMs::new(*at),
                    sums,
                })
            })
            .collect::<Option<Vec<_>>>()
            .ok_or(GridError)?;
        Ok(Grid { w, h, moments })
    }

    /// How much of `part`, in shares of the picture, the person covers.
    fn covered(&self, moment: &Moment, part: Rect) -> f32 {
        let corner = |x: f32, y: f32| {
            let (x, left, right) = between(x, self.w);
            let (y, top, bottom) = between(y, self.h);
            let sum = |row: usize, column: usize| {
                let at = row * (self.w + 1) + column;
                moment.sums.get(at).copied().unwrap_or(0.0)
            };
            let along = |row| sum(row, left) * (1.0 - x) + sum(row, right) * x;
            along(top) * (1.0 - y) + along(bottom) * y
        };
        let (x0, x1) = (part.x, part.x + part.w);
        let (y0, y1) = (part.y, part.y + part.h);
        let area = part.w * self.w as f32 * part.h * self.h as f32;
        if area <= 0.0 {
            return 0.0;
        }
        (corner(x1, y1) - corner(x0, y1) - corner(x1, y0) + corner(x0, y0)) / area
    }
}

/// `share` of `cells` cells: how far past the corner before it, that corner
/// and the next.
fn between(share: f32, cells: usize) -> (f32, usize, usize) {
    let at = (share * cells as f32).clamp(0.0, cells as f32);
    let low = at.floor();
    (at - low, low as usize, (low as usize + 1).min(cells))
}

/// Two hex digits a cell, as shares; none for anything else.
fn shares(cells: &str) -> Option<Vec<f32>> {
    let digit = |byte: &u8| char::from(*byte).to_digit(16);
    let (pairs, rest) = cells.as_bytes().as_chunks::<2>();
    if !rest.is_empty() {
        return None;
    }
    pairs
        .iter()
        .map(|[high, low]| Some((digit(high)? * 16 + digit(low)?) as f32 / 255.0))
        .collect()
}

fn summed(cells: &[f32], w: usize, h: usize) -> Option<Vec<f32>> {
    if cells.len() != w * h {
        return None;
    }
    let mut above = vec![0.0; w + 1];
    let mut sums = above.clone();
    for row in cells.chunks_exact(w) {
        let mut line = 0.0;
        let mut next = vec![0.0];
        for (cell, up) in row.iter().zip(above.iter().skip(1)) {
            line += cell;
            next.push(up + line);
        }
        sums.extend(&next);
        above = next;
    }
    Some(sums)
}

/// The letters of a run, from its first to its last and as high as its
/// capitals, with its word's number.
struct Letters {
    at: Rect,
    word: usize,
    has_digit: bool,
}

/// The lockup's own letters, and the box around them.
struct Block {
    letters: Vec<Letters>,
    edges: Rect,
}

/// Where the block stands: its size, and what moves its own point `(x, y)`
/// to `(to.0 + (x - from.0) * k, to.1 + (y - from.1) * k)`.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Place {
    k: f32,
    from: (f32, f32),
    to: (f32, f32),
}

impl Place {
    fn point(&self, x: f32, y: f32) -> (f32, f32) {
        (
            self.to.0 + (x - self.from.0) * self.k,
            self.to.1 + (y - self.from.1) * self.k,
        )
    }

    fn rect(&self, r: Rect) -> Rect {
        let (x, y) = self.point(r.x, r.y);
        Rect {
            x,
            y,
            w: r.w * self.k,
            h: r.h * self.k,
        }
    }
}

/// What a place hides: of all letters on average, at the worst moment, and of
/// the worst word on average, among all of them and among those with a digit.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Hidden {
    middle: f32,
    most: f32,
    word: f32,
    number: f32,
}

impl Hidden {
    fn is_good(&self) -> bool {
        (HIDDEN_LEAST..=HIDDEN_MOST).contains(&self.middle)
            && self.most <= WORST_MOST
            && self.word <= WORD_MOST
            && self.number <= NUMBER_MOST
    }
}

fn touches(a: Rect, b: Rect) -> bool {
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

fn around(points: impl Iterator<Item = (f32, f32)>) -> Option<Rect> {
    let start = (f32::MAX, f32::MAX, f32::MIN, f32::MIN);
    let (left, top, right, bottom) = points.fold(start, |edges, (x, y)| {
        (
            edges.0.min(x),
            edges.1.min(y),
            edges.2.max(x),
            edges.3.max(y),
        )
    });
    (left <= right).then_some(Rect {
        x: left,
        y: top,
        w: right - left,
        h: bottom - top,
    })
}

fn corners(r: Rect) -> [(f32, f32); 2] {
    [(r.x, r.y), (r.x + r.w, r.y + r.h)]
}

/// The box a command of the text layer draws in; none for the pictures, for
/// a layer's bounds and for a frost that has no panel (the opening's, over
/// the whole canvas: its blur is in the picture, not in the layer).
fn drawn_in(cmd: &DrawCmd) -> Option<Rect> {
    match cmd {
        DrawCmd::FillRect { rect, .. } | DrawCmd::Image { rect, .. } => Some(*rect),
        DrawCmd::Frost { rect, plain, .. } => (plain.a > 0).then_some(*rect),
        DrawCmd::FillPath { path, .. } => around(path.iter().flat_map(|el| match *el {
            PathEl::MoveTo(x, y) | PathEl::LineTo(x, y) => vec![(x, y)],
            PathEl::QuadTo(a, b, x, y) => vec![(a, b), (x, y)],
            PathEl::CurveTo(a, b, c, d, x, y) => vec![(a, b), (c, d), (x, y)],
            PathEl::Close => Vec::new(),
        })),
        // By its size: no letter is wider or higher than it.
        DrawCmd::GlyphRun {
            size,
            glyphs,
            transform,
            ..
        } => around(glyphs.iter().flat_map(|glyph| {
            [
                transform.apply(glyph.x, glyph.y - size),
                transform.apply(glyph.x + size, glyph.y + size * 0.3),
            ]
        })),
        DrawCmd::PushLayer { .. }
        | DrawCmd::PopLayer
        | DrawCmd::Video { .. }
        | DrawCmd::Backdrop { .. } => None,
    }
}

/// The part of the source a frame shows, when the frame is one video on the
/// whole canvas and nothing else holds a picture.
fn shown(list: &DisplayList, canvas: (f32, f32)) -> Option<CropRect> {
    let Some(DrawCmd::Video {
        src,
        dst,
        mask: None,
        ..
    }) = list.cmds.first()
    else {
        return None;
    };
    (dst.x == 0.0 && dst.y == 0.0 && dst.w == canvas.0 && dst.h == canvas.1).then_some(*src)
}

/// `src` above the source's own captions, as the session cuts it
/// (`offcut-wasm-render`'s `text_crop.rs`): enlarged about its top centre.
fn above(src: CropRect, cut: Option<f32>) -> CropRect {
    let Some(cut) = cut.filter(|cut| src.y < *cut && src.y + src.h > *cut) else {
        return src;
    };
    let k = (cut - src.y) / src.h;
    let w = src.w * k;
    CropRect {
        x: src.x + (src.w - w) / 2.0,
        y: src.y,
        w,
        h: src.h * k,
    }
}

impl Scene {
    fn hook(&self) -> Option<&hook_title::Track> {
        self.tracks.iter().find_map(|track| {
            if let EventTrack::HookTitle(hook) = track {
                Some(hook)
            } else {
                None
            }
        })
    }

    fn block(&self, hook: &hook_title::Track) -> Option<Block> {
        let letters: Vec<Letters> = hook
            .pieces
            .iter()
            .map(|piece| {
                let high = cap_height(piece.run.font, piece.run.size, &self.fonts)
                    .unwrap_or(piece.run.ascent);
                Letters {
                    at: Rect {
                        x: piece.x,
                        y: piece.baseline - high,
                        w: piece.run.width,
                        h: high,
                    },
                    word: piece.word,
                    has_digit: piece.run.text.contains(|c: char| c.is_ascii_digit()),
                }
            })
            .collect();
        let edges = around(letters.iter().flat_map(|one| corners(one.at)))?;
        Some(Block { letters, edges })
    }

    /// The hook title at the place §8 finds for it behind the person of
    /// `grid`, without a panel; the reason when there is none. A scene
    /// without a title is given back as it is. `text_top`: the share of the
    /// source's height that the drawn picture is cut at.
    pub fn title_behind(
        &self,
        grid: &Grid,
        clip: &ClipInfo,
        text_top: Option<f32>,
    ) -> Result<Scene, WhyInFront> {
        let Some((hook, block)) = self.hook().and_then(|hook| Some((hook, self.block(hook)?)))
        else {
            return Ok(self.clone());
        };
        // Everything else that the frames show while the title does.
        let mut bare = self.clone();
        bare.tracks
            .retain(|track| !matches!(track, EventTrack::HookTitle(_)));
        let mut taken = Vec::new();
        for t in (0..hook.until.get()).step_by(LOOK_EVERY_MS) {
            let list = bare.frame_at(OutMs::new(t));
            shown(&list, self.canvas).ok_or(WhyInFront::OtherShot)?;
            taken.extend(list.cmds.iter().filter_map(drawn_in).map(|r| Rect {
                x: r.x / self.scale,
                y: r.y / self.scale,
                w: r.w / self.scale,
                h: r.h / self.scale,
            }));
        }
        let (wide, high) = (
            clip.display_width.get() as f32,
            clip.display_height.get() as f32,
        );
        // Each moment that is still in the title's time, with the part of
        // the picture it shows, in shares.
        let views: Vec<(&Moment, Rect)> = grid
            .moments
            .iter()
            .filter_map(|moment| {
                let t = self
                    .time_map
                    .to_out(moment.at)
                    .filter(|t| *t < hook.until)?;
                let src = shown(&bare.frame_at(t), self.canvas)?;
                let src = above(src, text_top.map(|top| top * high));
                let part = Rect {
                    x: src.x / wide,
                    y: src.y / high,
                    w: src.w / wide,
                    h: src.h / high,
                };
                Some((moment, part))
            })
            .collect();
        if views.is_empty() {
            return Err(WhyInFront::OtherSeconds);
        }
        let around = lockup_box(hook).unwrap_or(block.edges);
        let mut good: Vec<(f32, Place)> = Vec::new();
        let (mut is_too_much, mut is_in_the_way) = (false, false);
        for place in places(block.edges) {
            let whole = padded(place.rect(around));
            let hidden = hidden(grid, &views, &block.letters, place);
            if taken.iter().any(|other| touches(whole, *other)) {
                is_in_the_way |= hidden.is_good();
                continue;
            }
            is_too_much |= hidden.middle >= HIDDEN_LEAST;
            if hidden.is_good() {
                good.push(((hidden.middle - HIDDEN_AIM).abs(), place));
            }
        }
        // In the order of `places`: of those alike the larger, then the higher.
        let least = good.iter().map(|(off, _)| *off).fold(f32::MAX, f32::min);
        let best = good.iter().find(|(off, _)| *off <= least + ALIKE);
        let Some((_, place)) = best else {
            return Err(if is_in_the_way {
                WhyInFront::InTheWay
            } else if is_too_much {
                WhyInFront::TooClose
            } else {
                WhyInFront::NoReach
            });
        };
        let mut scene = self.clone();
        for track in &mut scene.tracks {
            if let EventTrack::HookTitle(hook) = track {
                stand(hook, *place);
            }
        }
        Ok(scene)
    }

    /// The box of the title behind the person at `t`, its shadow and its
    /// entry included, in logical pixels; none when it stands in front or is
    /// not shown.
    pub fn behind_at(&self, t: OutMs) -> Option<Rect> {
        let hook = self.hook().filter(|hook| hook.behind && t < hook.until)?;
        let entering = Place {
            k: enter_scale(t.get()),
            from: hook.centre,
            to: hook.centre,
        };
        Some(padded(entering.rect(lockup_box(hook)?)))
    }
}

fn padded(r: Rect) -> Rect {
    Rect {
        x: r.x - BOX_PAD,
        y: r.y - BOX_PAD,
        w: r.w + 2.0 * BOX_PAD,
        h: r.h + 2.0 * BOX_PAD,
    }
}

/// Every place of §8 for letters in `edges`: by size, the largest first, then
/// from the top.
fn places(edges: Rect) -> impl Iterator<Item = Place> {
    let middle = edges.x + edges.w / 2.0;
    let rows = ((TOP_LAST - TOP_FIRST) / TOP_STEP) as u32;
    SCALES.into_iter().flat_map(move |k| {
        let over = if k > 1.0 { SIDE_OVER } else { 0.0 };
        let half = edges.w * k / 2.0;
        // The lockup fills the room to a fraction of a pixel.
        let fits = middle - half >= SAFE_AREA.x - over - 1.0
            && middle + half <= SAFE_AREA.x + SAFE_AREA.w + over + 1.0;
        (0..=rows)
            .map(move |n| TOP_FIRST + TOP_STEP * n as f32)
            .filter(move |top| fits && top + edges.h * k <= BOTTOM_MOST)
            .map(move |top| Place {
                k,
                from: (middle, edges.y),
                to: (middle, top),
            })
    })
}

fn hidden(grid: &Grid, views: &[(&Moment, Rect)], letters: &[Letters], place: Place) -> Hidden {
    let count = views.len().max(1) as f32;
    let words = letters.iter().map(|one| one.word + 1).max().unwrap_or(0);
    // Of each word, its letters' area and what is hidden of it, over all moments.
    let mut of_word = vec![(0.0_f32, 0.0_f32); words];
    let (mut middle, mut most) = (0.0, 0.0_f32);
    for (moment, view) in views {
        let (mut area, mut gone) = (0.0, 0.0);
        for one in letters {
            let at = place.rect(one.at);
            // The video fills the canvas: a share of the one is a share of the other.
            let across = view.w / CANVAS_WIDTH;
            let down = view.h / crate::safe_area::CANVAS_HEIGHT;
            let part = Rect {
                x: view.x + at.x * across,
                y: view.y + at.y * down,
                w: at.w * across,
                h: at.h * down,
            };
            let size = at.w * at.h;
            let lost = size * grid.covered(moment, part);
            area += size;
            gone += lost;
            if let Some(word) = of_word.get_mut(one.word) {
                *word = (word.0 + size, word.1 + lost);
            }
        }
        let share = if area > 0.0 { gone / area } else { 0.0 };
        middle += share / count;
        most = most.max(share);
    }
    let worst = |only_numbers: bool| {
        of_word
            .iter()
            .enumerate()
            .filter(|(n, (size, _))| {
                let is_number = || letters.iter().any(|one| one.word == *n && one.has_digit);
                *size > 0.0 && (!only_numbers || is_number())
            })
            .map(|(_, (size, lost))| lost / size)
            .fold(0.0, f32::max)
    };
    Hidden {
        middle,
        most,
        word: worst(false),
        number: worst(true),
    }
}

/// The shadow's runs with an edge of `color` around their letters.
pub(super) fn edge<'a>(color: Rgba, shadow: impl Iterator<Item = &'a mut DrawCmd>) {
    for cmd in shadow {
        if let DrawCmd::GlyphRun { size, stroke, .. } = cmd {
            *stroke = Some(Stroke {
                width: SHADOW_EDGE_EM * *size,
                color,
            });
        }
    }
}

/// The lockup scaled and moved as one block, behind the person.
fn stand(hook: &mut hook_title::Track, place: Place) {
    for piece in &mut hook.pieces {
        let Piece {
            run,
            x,
            baseline,
            drop,
            ..
        } = piece;
        (*x, *baseline) = place.point(*x, *baseline);
        *drop *= place.k;
        run.size *= place.k;
        run.width *= place.k;
        run.ascent *= place.k;
        run.descent *= place.k;
        for glyph in &mut run.glyphs {
            glyph.x *= place.k;
            glyph.y *= place.k;
        }
    }
    hook.centre = place.point(hook.centre.0, hook.centre.1);
    hook.panel = None;
    hook.behind = true;
}
