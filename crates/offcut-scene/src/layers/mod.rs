//! The layers over a finished scene (V6.8; v6.8implementation §6.2): B-roll.
//! A `SceneLayers` is made from a scene, its words and the edit's rows, and is
//! asked beside it. The scene knows nothing of it: without a B-roll every
//! answer is the scene's own. (P409's join zoom was rejected at CP 1 and
//! removed in P412.)

mod broll;
pub mod config;
pub mod cues;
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
}

impl SceneLayers {
    /// No B-roll.
    pub fn none() -> SceneLayers {
        SceneLayers::default()
    }

    /// The rows `broll` of an edit on the finished `scene`, whose transcript
    /// has `words`; they drift when its `motion` is on.
    pub fn of(scene: &Scene, words: &[Word], broll: &[Broll], motion: bool) -> SceneLayers {
        if broll.is_empty() {
            return SceneLayers::none();
        }
        let screen = Screen::of(scene);
        let (placed, refused) = place::place(&screen, &scene.time_map, words, broll);
        SceneLayers {
            placed,
            refused,
            motion,
        }
    }

    /// P410 (§6.2, DC-59): the sound cues of `scene` with a soft whoosh at
    /// each B-roll's start; the scene's own (`Scene::sound_cues`) without one.
    pub fn cues(&self, scene: &Scene) -> Vec<SoundCue> {
        cues::cues(scene, &self.placed)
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
