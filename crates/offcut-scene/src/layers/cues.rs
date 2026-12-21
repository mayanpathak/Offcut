//! V6.8 (v6.8implementation §6.2, DC-59; Prompt 410): the sounds of the
//! layers. A soft whoosh at each B-roll's start, of the lowest rank, so it
//! never pushes out the sound of anything the scene draws; and one at each
//! join that zooms, with a wipe's rank. Both thinned with the scene's own
//! cues (`thin`, D-744), so every gap of the table holds among all of them.
//! Without a B-roll and a zoom the cues are the scene's own, as before.
//!
//! The sound switch and the sound effects' switch need nothing here: the page
//! takes every cue from one call and silences them all as it did (D-745).

use offcut_types::{Align, CueSound, OutMs, SoundCue};

use super::place::Placed;
use crate::Scene;
use crate::sound_cues::{Candidate, CueRule, TRANSITION, thin};

/// A B-roll's start: the soft whoosh, its peak on the first frame, at the
/// level of a card's entry; under every rank of the table (2 to 6).
pub const BROLL: CueRule = CueRule {
    sound: CueSound::WhooshSoft,
    align: Align::Peak,
    rel_db: -9.0,
    priority: 1,
};

/// A join that zooms: the soft whoosh, its peak on the cut, with a wipe's rank.
pub const JOIN: CueRule = CueRule {
    sound: CueSound::WhooshSoft,
    align: Align::Peak,
    rel_db: -9.0,
    priority: TRANSITION.priority,
};

/// The cues of `scene` with those of its B-rolls (`placed`) and of its joins
/// that zoom (`joins`); the scene's own without either.
pub(crate) fn cues(scene: &Scene, placed: &[Placed], joins: &[OutMs]) -> Vec<SoundCue> {
    if placed.is_empty() && joins.is_empty() {
        return scene.sound_cues();
    }
    with_ours(
        scene.drawn_cues(),
        placed.iter().map(|b| b.span.start),
        joins,
    )
}

/// `own` (the scene's cues before thinning) with a B-roll's cue at each of
/// `starts` and a join's at each of `joins`, thinned together.
fn with_ours(
    mut own: Vec<Candidate>,
    starts: impl Iterator<Item = OutMs>,
    joins: &[OutMs],
) -> Vec<SoundCue> {
    own.extend(starts.map(|at| Candidate::new(BROLL, at)));
    own.extend(joins.iter().map(|&at| Candidate::new(JOIN, at)));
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
    fn a_b_roll_s_cue_never_pushes_out_an_item_s_and_a_join_s_does_as_a_wipe_s() {
        // A card's whoosh at 5 s, a B-roll starting 0.5 s later: the card's kept, the B-roll's dropped.
        let card = Candidate::new(TEXT_CARD, ms(5_000));
        let kept = with_ours(vec![card], [ms(5_500)].into_iter(), &[]);
        assert_eq!(kept, [card.cue]);
        // A B-roll alone is heard, at its start, at the lowest rank.
        let alone = with_ours(Vec::new(), [ms(5_500)].into_iter(), &[]);
        assert_eq!(alone, [Candidate::new(BROLL, ms(5_500)).cue]);
        assert_eq!(BROLL.priority, 1);
        // A join 0.3 s before a card's entry: the join's kept, as a wipe's would be.
        let card = Candidate::new(TEXT_CARD, ms(9_300));
        let join = with_ours(vec![card], std::iter::empty(), &[ms(9_000)]);
        let wipe = thin(vec![card, Candidate::new(TRANSITION, ms(9_000))]);
        assert_eq!(join, [Candidate::new(JOIN, ms(9_000)).cue]);
        assert_eq!(wipe, [Candidate::new(TRANSITION, ms(9_000)).cue]);
        // Two of ours 1 s apart: the earlier one (the same rank), then the gaps of D-744.
        let two = with_ours(Vec::new(), [ms(2_000), ms(3_000)].into_iter(), &[]);
        assert_eq!(two.iter().map(|c| c.at).collect::<Vec<_>>(), [ms(2_000)]);
    }

    #[test]
    fn the_rules_are_soft_whooshes_under_the_voice() {
        for rule in [BROLL, JOIN] {
            assert_eq!(
                (rule.sound, rule.align),
                (CueSound::WhooshSoft, Align::Peak)
            );
            assert!(rule.rel_db < 0.0);
        }
        assert_eq!(JOIN.priority, TRANSITION.priority);
    }
}
