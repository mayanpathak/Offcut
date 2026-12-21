//! V6.8 (v6.8implementation §6.2, DC-59; Prompt 410): the sounds of the
//! layers. A soft whoosh at each B-roll's start, of the lowest rank, so it
//! never pushes out the sound of anything the scene draws; thinned with the
//! scene's own cues (`thin`, D-744), so every gap of the table holds among all
//! of them. Without a B-roll the cues are the scene's own, as before. (The
//! join zoom's cue went with the zoom, rejected at CP 1: P412.)
//!
//! The sound switch and the sound effects' switch need nothing here: the page
//! takes every cue from one call and silences them all as it did (D-745).

use offcut_types::{Align, CueSound, OutMs, SoundCue};

use super::place::Placed;
use crate::Scene;
use crate::sound_cues::{Candidate, CueRule, thin};

/// A B-roll's start: the soft whoosh, its peak on the first frame, at the
/// level of a card's entry; under every rank of the table (2 to 6).
pub const BROLL: CueRule = CueRule {
    sound: CueSound::WhooshSoft,
    align: Align::Peak,
    rel_db: -9.0,
    priority: 1,
};

/// The cues of `scene` with those of its B-rolls (`placed`); the scene's own
/// without one.
pub(crate) fn cues(scene: &Scene, placed: &[Placed]) -> Vec<SoundCue> {
    if placed.is_empty() {
        return scene.sound_cues();
    }
    with_ours(scene.drawn_cues(), placed.iter().map(|b| b.span.start))
}

/// `own` (the scene's cues before thinning) with a B-roll's cue at each of
/// `starts`, thinned together.
fn with_ours(mut own: Vec<Candidate>, starts: impl Iterator<Item = OutMs>) -> Vec<SoundCue> {
    own.extend(starts.map(|at| Candidate::new(BROLL, at)));
    thin(own)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sound_cues::TEXT_CARD;

    fn ms(at: u32) -> OutMs {
        OutMs::new(at)
    }

    #[test]
    fn a_b_roll_s_cue_never_pushes_out_an_item_s() {
        // A card's whoosh at 5 s, a B-roll starting 0.5 s later: the card's kept, the B-roll's dropped.
        let card = Candidate::new(TEXT_CARD, ms(5_000));
        let kept = with_ours(vec![card], [ms(5_500)].into_iter());
        assert_eq!(kept, [card.cue]);
        // A B-roll alone is heard, at its start, at the lowest rank.
        let alone = with_ours(Vec::new(), [ms(5_500)].into_iter());
        assert_eq!(alone, [Candidate::new(BROLL, ms(5_500)).cue]);
        assert_eq!(BROLL.priority, 1);
        // Two of ours 1 s apart: the earlier one (the same rank), then the gaps of D-744.
        let two = with_ours(Vec::new(), [ms(2_000), ms(3_000)].into_iter());
        assert_eq!(two.iter().map(|c| c.at).collect::<Vec<_>>(), [ms(2_000)]);
    }

    #[test]
    fn the_rule_is_a_soft_whoosh_under_the_voice() {
        assert_eq!(
            (BROLL.sound, BROLL.align),
            (CueSound::WhooshSoft, Align::Peak)
        );
        const { assert!(BROLL.rel_db < 0.0) };
    }
}
