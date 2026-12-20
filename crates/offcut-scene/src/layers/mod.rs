//! The layers over a finished scene (V6.8; v6.8implementation §6.2): B-roll,
//! and later the join zoom. A `SceneLayers` is made from a scene, its words
//! and the edit's rows, and is asked beside it. The scene knows nothing of
//! it: without a B-roll and a join zoom every answer is the scene's own.

pub mod config;
pub mod place;
mod screen;
#[cfg(test)]
mod tests;

use offcut_types::{AssetRef, Broll, BrollAt, DurMs, OutMs, OutSpan, Word};

pub use self::place::{Placed, Refusal};
use self::screen::Screen;
use crate::Scene;

/// What a frame shows in the place of the speaker.
#[derive(Clone, Debug, PartialEq)]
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
}

impl SceneLayers {
    /// No B-roll.
    pub fn none() -> SceneLayers {
        SceneLayers::default()
    }

    /// The rows `broll` of an edit on the finished `scene`, whose transcript
    /// has `words`.
    pub fn of(scene: &Scene, words: &[Word], broll: &[Broll]) -> SceneLayers {
        if broll.is_empty() {
            return SceneLayers::none();
        }
        let screen = Screen::of(scene);
        let (placed, refused) = place::place(&screen, &scene.time_map, words, broll);
        SceneLayers { placed, refused }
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

    /// The B-roll on screen at `t`.
    pub fn at(&self, t: OutMs) -> Option<Shown> {
        let placed = self
            .placed
            .iter()
            .find(|b| b.span.start <= t && t < b.span.end)?;
        Some(shown(placed, t))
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
