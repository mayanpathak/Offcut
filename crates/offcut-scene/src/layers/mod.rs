//! The layers over a finished scene (V6.8; v6.8implementation §6.2): B-roll,
//! and the join zoom (P409, `join_zoom.rs`). A `SceneLayers` is made from a
//! scene, its words and the edit's rows, and is asked beside it. The scene
//! knows nothing of it: without a B-roll and a join zoom every answer is the
//! scene's own.

mod broll;
pub mod config;
pub mod cues;
pub mod join_zoom;
pub mod place;
mod screen;
#[cfg(test)]
mod tests;

use offcut_types::{AssetRef, Broll, BrollAt, DurMs, OutMs, OutSpan, SoundCue, Word};
use serde::Serialize;

pub use self::broll::default_fit;
pub use self::place::{Placed, Refusal};
use self::screen::Screen;
use crate::Scene;
use crate::display_list::DisplayList;

/// What a frame shows in the place of the speaker.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Shown {
    /// The B-roll's id.
    pub id: String,
    pub asset: AssetRef,
    /// The asset's own time: 0 for a picture.
    pub at: DurMs,
    pub span: OutSpan,
}

/// The B-rolls of one scene, placed.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct SceneLayers {
    placed: Vec<Placed>,
    refused: Vec<(String, Refusal)>,
    /// The edit's Motion: a B-roll drifts with it, and stands still without (D-847).
    motion: bool,
    /// P409 (D-874): the joins that zoom, in time order; none without the edit's
    /// `join_zoom` and Motion.
    joins: Vec<OutMs>,
}

impl SceneLayers {
    /// No B-roll.
    pub fn none() -> SceneLayers {
        SceneLayers::default()
    }

    /// The rows `broll` of an edit on the finished `scene`, whose transcript
    /// has `words`; they drift when its `motion` is on. With `join_zoom` and
    /// `motion` (D-874: it belongs to the Motion switch) its joins zoom where
    /// nothing else is near.
    pub fn of(
        scene: &Scene,
        words: &[Word],
        broll: &[Broll],
        join_zoom: bool,
        motion: bool,
    ) -> SceneLayers {
        let zooms = join_zoom && motion;
        if broll.is_empty() && !zooms {
            return SceneLayers::none();
        }
        let (placed, refused) = if broll.is_empty() {
            (Vec::new(), Vec::new())
        } else {
            place::place(&Screen::of(scene), &scene.time_map, words, broll)
        };
        let joins = if zooms {
            join_zoom::joins(scene, &placed)
        } else {
            Vec::new()
        };
        SceneLayers {
            placed,
            refused,
            motion,
            joins,
        }
    }

    /// Whether a join zooms: its frames may hold a `Frost`, which the
    /// renderer's blur is made ready for before the first frame.
    pub fn zooms(&self) -> bool {
        !self.joins.is_empty()
    }

    /// The joins that zoom.
    pub fn joins(&self) -> &[OutMs] {
        &self.joins
    }

    /// The finished `list` of `scene`'s frame at `t` with the join zoom on
    /// it; the list it was given outside a zoom and without one.
    pub fn over(&self, scene: &Scene, list: DisplayList, t: OutMs) -> DisplayList {
        if self.joins.is_empty() {
            return list;
        }
        join_zoom::over(scene, &self.joins, join_zoom::JOIN_ZOOM, list, t)
    }

    /// P410 (§6.2, DC-59): the sound cues of `scene` with a soft whoosh at
    /// each B-roll's start and at each join that zooms; the scene's own
    /// (`Scene::sound_cues`) without either.
    pub fn cues(&self, scene: &Scene) -> Vec<SoundCue> {
        cues::cues(scene, &self.placed, &self.joins)
    }

    /// Where a person's B-roll on the words of `at` would stand, beside the
    /// ones that stand already: asked before a clip is chosen (§8).
    pub fn room(&self, scene: &Scene, words: &[Word], at: BrollAt) -> Result<OutSpan, Refusal> {
        let screen = Screen::of(scene);
        place::room(&screen, &scene.time_map, words, at, &self.placed)
    }

    /// The B-rolls that are shown, in time order; no two at once.
    pub fn placed(&self) -> &[Placed] {
        &self.placed
    }

    /// The B-rolls that are not, and why: the person's in their order, then
    /// the AI's by time.
    pub fn refused(&self) -> &[(String, Refusal)] {
        &self.refused
    }

    fn placed_at(&self, t: OutMs) -> Option<&Placed> {
        self.placed
            .iter()
            .find(|b| b.span.start <= t && t < b.span.end)
    }

    /// The B-roll on screen at `t`.
    pub fn at(&self, t: OutMs) -> Option<Shown> {
        self.placed_at(t).map(|placed| shown(placed, t))
    }

    /// The frame at `t` with its B-roll in the speaker's place; `None` where
    /// there is none. The scene's own frame otherwise, command for command.
    pub fn broll_list(&self, scene: &Scene, t: OutMs) -> Option<DisplayList> {
        let placed = self.placed_at(t)?;
        Some(broll::list(scene, placed, self.motion, t))
    }

    /// The next B-roll that starts after `t`, at its first instant: its file
    /// is opened ahead.
    pub fn next(&self, t: OutMs) -> Option<Shown> {
        let placed = self.placed.iter().find(|b| b.span.start > t)?;
        Some(shown(placed, placed.span.start))
    }
}

fn shown(placed: &Placed, t: OutMs) -> Shown {
    let into = t.get().saturating_sub(placed.span.start.get());
    let asset = placed.asset.clone();
    let at = if asset.picture {
        DurMs::new(0)
    } else {
        DurMs::new(asset.start.get().saturating_add(into))
    };
    Shown {
        id: placed.id.clone(),
        asset,
        at,
        span: placed.span,
    }
}
