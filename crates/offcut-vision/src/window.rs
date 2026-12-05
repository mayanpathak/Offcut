//! (P288a) A Split's screen without its speaker's window. The founder, at
//! CP 2 (2026-12-05): "Cut the side that holds less content. Remove either
//! the strip to the window's side or the strip above or below it, whichever
//! has fewer edges and less text. Usually that's empty margin, and the slide
//! gets bigger. If both choices would cut real content, don't blur. Fill the
//! window's spot with the slide's own background colour, taken from the
//! pixels around it." And: a general rule, for any slide show or screen
//! recording, not for one video.
//!
//! What it reads: each sample's cell map (`CELL_COLS` by `CELL_ROWS` cells:
//! edges, change since the sample before, mean colour). A screen holds still
//! and a camera's picture never does, so the window is the block of cells
//! that keeps changing round the speaker's face, wherever it sits and
//! however many people are in it. Its border found, the screen is cut on the
//! side whose strip holds the fewest cells of text (at the shot's fullest:
//! a bullet that comes late still counts); when every cut would lose text,
//! the whole screen is kept and the window's place is painted the colour of
//! the still, plain cells round it. A window is a camera's only when it is
//! a rectangle that changes all through (`CAMERA_FILL`, `CAMERA_SHARE`)
//! and no larger than a window (`SPAN_MAX`); a face over cells that never
//! change (a photo on a slide, a still or slow film frame), a patch that
//! changes now and then (a person moving in a still shot) or a picture that
//! moves far beyond any window is not, and the shot is shown whole (Fit:
//! the founder's F-5, any doubt). With no maps at all (an older caller) the
//! Split is as before.

use offcut_types::{CELL_COLS, CELL_MAP_BYTES, CELL_ROWS, Cover, NormRect};

use crate::layout::{Decision, WINDOW_GROW};

const CELLS: usize = CELL_COLS * CELL_ROWS;
/// A cell changed in a sample when at least this share of its points did
/// (of 255): one point in twelve. A camera's picture changes so in nearly
/// every sample, a screen almost never.
pub const MOVED_MIN: u8 = 20;
/// A cell is the camera's when it changed in at least this share of the
/// shot's samples.
pub const LIVE_SHARE: f32 = 0.25;
/// A camera's window changes all through, noise and all: the cells of the
/// block round the face change, at the median, in at least this share of
/// the shot's samples. A person who moves in a still film shot changes a
/// person-shaped patch, a third of the time (P288a's measure on the 14
/// videos: camera windows 0.88 to 1.00, `tar-CPD`'s film scene 0.28).
pub const CAMERA_SHARE: f32 = 0.6;
/// And the block fills at least this share of its box (camera windows
/// 0.75 to 1.00, the film scene 0.55).
pub const CAMERA_FILL: f32 = 0.7;
/// The fewest samples with a map that can tell a window's border.
pub const MAPS_MIN: usize = 3;
/// A block of changing cells round the face larger than this share of the
/// width or the height is not a window: the picture moves as a camera's
/// does, and the shot is shown whole (Fit). A camera window can be half the frame's height and more
/// (`hk-0v1`'s is 52%), and its cells overshoot its border by up to one.
pub const SPAN_MAX: f32 = 0.65;
/// A cell holds text when its edge share, at the shot's fullest, is at
/// least this (of 255): about one point in seventeen.
pub const INK_TEXT: u8 = 15;
/// The share of a shot's samples above which a cell's edges count as its
/// fullest: a line that shows through the last tenth of the shot counts.
pub const FULLEST: f32 = 0.9;
/// A cut may lose at most this many cells of text: a page number, a logo.
pub const CUT_SPARE: usize = 2;
/// A cut keeps at least this share of the frame's width or height.
pub const KEEP_MIN: f32 = 0.4;

/// One sample's cell map, as the worker measured it.
#[derive(Clone, Copy)]
pub struct CellMap<'a>(&'a [u8]);

impl<'a> CellMap<'a> {
    /// A map of exactly `CELL_MAP_BYTES`; anything else is none.
    pub fn of(bytes: &'a [u8]) -> Option<CellMap<'a>> {
        (bytes.len() == CELL_MAP_BYTES).then_some(CellMap(bytes))
    }

    fn ink(&self, cell: usize) -> u8 {
        self.0.get(cell).copied().unwrap_or(0)
    }

    fn moved(&self, cell: usize) -> u8 {
        self.0.get(CELLS + cell).copied().unwrap_or(0)
    }

    fn rgb(&self, cell: usize) -> [u8; 3] {
        let at = 2 * CELLS + 3 * cell;
        let get = |i: usize| self.0.get(at + i).copied().unwrap_or(0);
        [get(0), get(1), get(2)]
    }
}

/// A box in cells: columns `c0..c1`, rows `r0..r1`.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Cells {
    c0: usize,
    r0: usize,
    c1: usize,
    r1: usize,
}

impl Cells {
    fn holds(&self, c: usize, r: usize) -> bool {
        (self.c0..self.c1).contains(&c) && (self.r0..self.r1).contains(&r)
    }

    fn rect(&self) -> NormRect {
        let (cols, rows) = (CELL_COLS as f32, CELL_ROWS as f32);
        NormRect {
            x: self.c0 as f32 / cols,
            y: self.r0 as f32 / rows,
            w: (self.c1 - self.c0) as f32 / cols,
            h: (self.r1 - self.r0) as f32 / rows,
        }
    }

    /// The cells a rectangle touches.
    fn round(rect: &NormRect) -> Cells {
        let col = |v: f32| ((v * CELL_COLS as f32).max(0.0) as usize).min(CELL_COLS);
        let row = |v: f32| ((v * CELL_ROWS as f32).max(0.0) as usize).min(CELL_ROWS);
        let up = |v: f32, n: usize| ((v * n as f32).ceil().max(0.0) as usize).min(n);
        Cells {
            c0: col(rect.x),
            r0: row(rect.y),
            c1: up(rect.x + rect.w, CELL_COLS)
                .max(col(rect.x) + 1)
                .min(CELL_COLS),
            r1: up(rect.y + rect.h, CELL_ROWS)
                .max(row(rect.y) + 1)
                .min(CELL_ROWS),
        }
    }

    fn grown(&self, by: usize) -> Cells {
        Cells {
            c0: self.c0.saturating_sub(by),
            r0: self.r0.saturating_sub(by),
            c1: (self.c1 + by).min(CELL_COLS),
            r1: (self.r1 + by).min(CELL_ROWS),
        }
    }

    fn union(&self, other: &Cells) -> Cells {
        Cells {
            c0: self.c0.min(other.c0),
            r0: self.r0.min(other.r0),
            c1: self.c1.max(other.c1),
            r1: self.r1.max(other.r1),
        }
    }
}

/// The rectangle `r` with its sides moved in by `dx` and `dy`, if any of it is left.
fn inset(r: NormRect, dx: f32, dy: f32) -> Option<NormRect> {
    let out = NormRect {
        x: r.x + dx,
        y: r.y + dy,
        w: r.w - 2.0 * dx,
        h: r.h - 2.0 * dy,
    };
    out.has_area().then_some(out)
}

fn clamp_rect(left: f32, top: f32, right: f32, bottom: f32) -> NormRect {
    let (l, t) = (left.clamp(0.0, 1.0), top.clamp(0.0, 1.0));
    let (r, b) = (right.clamp(l, 1.0), bottom.clamp(t, 1.0));
    NormRect {
        x: l,
        y: t,
        w: r - l,
        h: b - t,
    }
}

/// Each cell's share of the maps after the shot's first in which it
/// changed; a cell is live (the camera's) at `LIVE_SHARE` or more.
fn change_shares(maps: &[CellMap]) -> Vec<f32> {
    let later = maps.get(1..).unwrap_or_default();
    (0..CELLS)
        .map(|cell| {
            let moved = later.iter().filter(|m| m.moved(cell) >= MOVED_MIN).count();
            if later.is_empty() {
                0.0
            } else {
                moved as f32 / later.len() as f32
            }
        })
        .collect()
}

/// Each cell's edges at the shot's fullest (`FULLEST` of its maps).
fn fullest_ink(maps: &[CellMap]) -> Vec<u8> {
    (0..CELLS)
        .map(|cell| {
            let mut v: Vec<u8> = maps.iter().map(|m| m.ink(cell)).collect();
            v.sort_unstable();
            let i = ((v.len() as f32 - 1.0) * FULLEST).round() as usize;
            v.get(i).copied().unwrap_or(0)
        })
        .collect()
}

/// What the live cells round the face say.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Border {
    /// The camera's window: the block of live cells joined to those under
    /// the face, as one box, with the face's box inside it.
    Found(Cells),
    /// Nothing under the face changes: no camera's window.
    Unseen,
    /// The block is not a camera's window: larger than any window, or a
    /// patch that changes now and then (a person in a still film shot), not
    /// a rectangle that changes all through. The picture is a camera's, not
    /// a screen's (the founder's F-5: any doubt, the whole frame).
    Moving,
}

fn border(shares: &[f32], face: &Cells) -> Border {
    let live: Vec<bool> = shares.iter().map(|share| *share >= LIVE_SHARE).collect();
    let Some((joined, cells)) = block(&live, face) else {
        return Border::Unseen;
    };
    let span = joined.rect();
    let area = (joined.c1 - joined.c0) * (joined.r1 - joined.r0);
    let fill = cells.len() as f32 / area.max(1) as f32;
    let mut changed: Vec<f32> = cells
        .iter()
        .filter_map(|cell| shares.get(*cell).copied())
        .collect();
    changed.sort_by(f32::total_cmp);
    let median = changed.get(changed.len() / 2).copied().unwrap_or(0.0);
    if span.w <= SPAN_MAX && span.h <= SPAN_MAX && fill >= CAMERA_FILL && median >= CAMERA_SHARE {
        Border::Found(joined.union(face))
    } else {
        Border::Moving
    }
}

/// The block of live cells joined to the live cells under `face`: its box
/// and its cells; none when no cell under the face is live.
fn block(live: &[bool], face: &Cells) -> Option<(Cells, Vec<usize>)> {
    let mut seen = vec![false; CELLS];
    let mut stack: Vec<(usize, usize)> = Vec::new();
    for r in face.r0..face.r1 {
        for c in face.c0..face.c1 {
            if live.get(r * CELL_COLS + c) == Some(&true) {
                stack.push((c, r));
            }
        }
    }
    let mut found: Option<Cells> = None;
    let mut cells: Vec<usize> = Vec::new();
    while let Some((c, r)) = stack.pop() {
        let Some(slot) = seen.get_mut(r * CELL_COLS + c) else {
            continue;
        };
        if *slot {
            continue;
        }
        *slot = true;
        cells.push(r * CELL_COLS + c);
        let one = Cells {
            c0: c,
            r0: r,
            c1: c + 1,
            r1: r + 1,
        };
        found = Some(found.map_or(one, |f| f.union(&one)));
        for (dc, dr) in [
            (-1, -1),
            (0, -1),
            (1, -1),
            (-1, 0),
            (1, 0),
            (-1, 1),
            (0, 1),
            (1, 1),
        ] {
            let (nc, nr) = (c as i64 + dc, r as i64 + dr);
            if nc < 0 || nr < 0 || nc >= CELL_COLS as i64 || nr >= CELL_ROWS as i64 {
                continue;
            }
            let (nc, nr) = (nc as usize, nr as usize);
            if live.get(nr * CELL_COLS + nc) == Some(&true)
                && seen.get(nr * CELL_COLS + nc) == Some(&false)
            {
                stack.push((nc, nr));
            }
        }
    }
    Some((found?, cells))
}

/// The four cuts round `keep_out`, each the part of the frame on one side of it.
fn cuts(keep_out: &NormRect) -> [NormRect; 4] {
    let (left, top) = (keep_out.x, keep_out.y);
    let (right, bottom) = (keep_out.x + keep_out.w, keep_out.y + keep_out.h);
    [
        clamp_rect(right, 0.0, 1.0, 1.0),
        clamp_rect(0.0, 0.0, left, 1.0),
        clamp_rect(0.0, bottom, 1.0, 1.0),
        clamp_rect(0.0, 0.0, 1.0, top),
    ]
}

/// The cells of text that keeping only `kept` would lose: those outside it
/// and outside the window.
fn lost(kept: &NormRect, window: &Cells, ink: &[u8]) -> usize {
    let (cols, rows) = (CELL_COLS as f32, CELL_ROWS as f32);
    let mut n = 0;
    for r in 0..CELL_ROWS {
        for c in 0..CELL_COLS {
            let (mx, my) = ((c as f32 + 0.5) / cols, (r as f32 + 0.5) / rows);
            let in_kept =
                mx >= kept.x && mx <= kept.x + kept.w && my >= kept.y && my <= kept.y + kept.h;
            if in_kept || window.holds(c, r) {
                continue;
            }
            if ink.get(r * CELL_COLS + c).is_some_and(|v| *v >= INK_TEXT) {
                n += 1;
            }
        }
    }
    n
}

fn median_u8(mut v: Vec<u8>) -> Option<u8> {
    v.sort_unstable();
    v.get(v.len() / 2).copied()
}

/// The colour of the still, plain cells in the ring round `window`: each
/// channel's median over the ring and the maps. Without such cells, the
/// still ones; without those, none.
fn ring_colour(window: &Cells, live: &[bool], ink: &[u8], maps: &[CellMap]) -> Option<[u8; 3]> {
    let ring = window.grown(1);
    let still: Vec<usize> = (ring.r0..ring.r1)
        .flat_map(|r| (ring.c0..ring.c1).map(move |c| (c, r)))
        .filter(|(c, r)| !window.holds(*c, *r))
        .map(|(c, r)| r * CELL_COLS + c)
        .filter(|cell| live.get(*cell) == Some(&false))
        .collect();
    let plain: Vec<usize> = still
        .iter()
        .copied()
        .filter(|cell| ink.get(*cell).is_some_and(|v| *v < INK_TEXT))
        .collect();
    let cells = if plain.is_empty() { still } else { plain };
    if cells.is_empty() {
        return None;
    }
    let channel = |i: usize| {
        median_u8(
            maps.iter()
                .flat_map(|m| {
                    cells
                        .iter()
                        .filter_map(move |cell| m.rgb(*cell).get(i).copied())
                })
                .collect(),
        )
    };
    Some([channel(0)?, channel(1)?, channel(2)?])
}

/// A Split whose screen leaves its speaker's window out (P288a). Any other
/// decision, and a Split without maps enough, is returned as it was.
/// `maps` are the shot's samples' maps, in order of time.
pub fn without_window(decision: Decision, maps: &[CellMap]) -> Decision {
    let Decision::Split { top, bottom, .. } = decision else {
        return decision;
    };
    if maps.len() < MAPS_MIN {
        return decision;
    }
    let shares = change_shares(maps);
    let live: Vec<bool> = shares.iter().map(|share| *share >= LIVE_SHARE).collect();
    let ink = fullest_ink(maps);
    // The face's own box: `bottom` is it grown by `WINDOW_GROW`.
    let face = inset(bottom, WINDOW_GROW, WINDOW_GROW).unwrap_or(bottom);
    let found = border(&shares, &Cells::round(&face));
    let (window, speaker) = match found {
        Border::Moving => return Decision::Fit,
        Border::Found(cells) => {
            let w = cells.rect();
            // Half a cell in from the border: the border's cells hold some of the screen.
            let (dx, dy) = (0.5 / CELL_COLS as f32, 0.5 / CELL_ROWS as f32);
            let inner = inset(w, dx, dy).unwrap_or(w);
            // The speaker's picture: the face's band, never past the window.
            let speaker = clamp_rect(
                inner.x,
                bottom.y.max(inner.y),
                inner.x + inner.w,
                (bottom.y + bottom.h).min(inner.y + inner.h),
            );
            (
                cells.grown(1),
                if speaker.has_area() { speaker } else { bottom },
            )
        }
        // Nothing under the face changes: a photo on a slide, a still film
        // frame, a picture in slow motion; a camera's window always does
        // (`tar-CPD`'s film shot at CP 2). Doubt: the whole frame (F-5).
        Border::Unseen => return Decision::Fit,
    };
    let keep_out = window.rect();
    let best = cuts(&keep_out)
        .into_iter()
        .filter(|kept| kept.w >= KEEP_MIN && kept.h >= KEEP_MIN && kept.has_area())
        .map(|kept| (lost(&kept, &window, &ink), kept))
        .min_by(|a, b| {
            a.0.cmp(&b.0)
                .then((b.1.w * b.1.h).total_cmp(&(a.1.w * a.1.h)))
        });
    match best {
        Some((lost, kept)) if lost <= CUT_SPARE => Decision::Split {
            top: kept,
            bottom: speaker,
            cover: None,
        },
        _ => match ring_colour(&window, &live, &ink, maps) {
            Some(rgb) => Decision::Split {
                top,
                bottom: speaker,
                cover: Some(Cover {
                    rect: keep_out,
                    rgb,
                }),
            },
            // No colour to paint with: the cut that loses least, if any.
            None => best.map_or(
                Decision::Split {
                    top,
                    bottom: speaker,
                    cover: None,
                },
                |(_, kept)| Decision::Split {
                    top: kept,
                    bottom: speaker,
                    cover: None,
                },
            ),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_rectangle_is_rounded_out_to_the_cells_it_touches() {
        let cells = Cells::round(&NormRect {
            x: 0.05,
            y: 0.24,
            w: 0.26,
            h: 0.52,
        });
        assert_eq!((cells.c0, cells.r0, cells.c1, cells.r1), (1, 4, 10, 14));
    }
}
