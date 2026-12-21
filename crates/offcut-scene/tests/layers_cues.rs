//! V6.8 (v6.8implementation §6.2, DC-59; Prompt 410): the sound cues of a
//! scene with its layers. Without a B-roll and a zoom they are the scene's
//! own, cue for cue; a switched-off B-roll and a join without Motion add
//! none. A B-roll adds a soft whoosh at its start, of the lowest rank, and
//! every cue of the scene stays; a join that zooms adds one on its cut, with a
//! wipe's rank. All of them keep D-744's gaps.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[allow(dead_code)]
#[path = "common/layers.rs"]
mod layers;
#[allow(dead_code)]
#[path = "common/look.rs"]
mod look;
#[allow(dead_code)]
#[path = "common/scenes.rs"]
mod scenes;

use offcut_scene::Scene;
use offcut_scene::layers::SceneLayers;
use offcut_scene::layers::cues::{BROLL, JOIN};
use offcut_scene::sound_cues::{CUE_MIN_GAP_MS, Candidate};
use offcut_types::{BrollFit, OutMs, SoundCue, StyleId, TimeMs};

use layers::{row, scene};
use look::{TRANSITION, look_case};
use scenes::Case;

/// Where the `nth` sentence of `case` starts, in ms.
fn sentence_start(case: &Case, nth: usize) -> u32 {
    let first = case.transcript.sentences[nth].words.start.get() as usize;
    case.transcript.words[first].start_ms.get()
}

/// The look case with a wipe; its scene with one join at the third sentence's start.
fn joined() -> (Case, Scene, u32) {
    let case = look_case(&TRANSITION, StyleId::Clean);
    let join = sentence_start(&case, 2);
    let scene = scene(&case, "plain").with_join_points(&[TimeMs::new(join)]);
    (case, scene, join)
}

fn cue(rule: offcut_scene::sound_cues::CueRule, at: u32) -> SoundCue {
    Candidate::new(rule, OutMs::new(at)).cue
}

/// No two kept cues closer than D-744's gap.
fn apart(cues: &[SoundCue]) -> bool {
    cues.windows(2)
        .all(|w| w[1].at.get() - w[0].at.get() >= CUE_MIN_GAP_MS)
}

#[test]
fn without_a_b_roll_and_a_zoom_the_cues_are_the_scene_s_own() {
    let (case, scene, _) = joined();
    let words = &case.transcript.words;
    let own = scene.sound_cues();
    assert!(!own.is_empty(), "the wipe and the opening are heard");
    let last = case.transcript.words.len() as u32;
    let off = [row((last - 6, last - 2), (1_920, 1_080), BrollFit::Cover)].map(|mut b| {
        b.off = true;
        b
    });
    for layers in [
        SceneLayers::none(),
        SceneLayers::of(&scene, words, &[], false, true),
        SceneLayers::of(&scene, words, &[], true, false),
        SceneLayers::of(&scene, words, &off, false, true),
    ] {
        assert_eq!(layers.cues(&scene), own);
    }
}

#[test]
fn a_join_that_zooms_is_heard_on_its_cut_with_a_wipe_s_rank() {
    let (case, scene, join) = joined();
    let layers = SceneLayers::of(&scene, &case.transcript.words, &[], true, true);
    assert_eq!(layers.joins(), [OutMs::new(join)]);
    let cues = layers.cues(&scene);
    assert!(cues.contains(&cue(JOIN, join)), "{cues:?}");
    for own in scene.sound_cues() {
        assert!(cues.contains(&own), "{own:?} kept");
    }
    assert!(apart(&cues));
}

#[test]
fn a_b_roll_is_heard_at_its_start_and_every_cue_of_the_scene_stays() {
    let (case, scene, _) = joined();
    let words = &case.transcript.words;
    let own = scene.sound_cues();
    // Every placeable B-roll of four words: its cue, or none where a cue of the scene is within the gaps.
    let mut heard = 0;
    for start in (0..words.len() as u32 - 4).step_by(2) {
        let broll = [row((start, start + 4), (1_920, 1_080), BrollFit::Cover)];
        let layers = SceneLayers::of(&scene, words, &broll, false, true);
        let Some(placed) = layers.placed().first() else {
            continue;
        };
        let cues = layers.cues(&scene);
        for kept in &own {
            assert!(
                cues.contains(kept),
                "{kept:?} kept beside a B-roll at {start}"
            );
        }
        assert!(apart(&cues));
        let ours = cue(BROLL, placed.span.start.get());
        if cues.contains(&ours) {
            heard += 1;
            assert_eq!(cues.len(), own.len() + 1);
        } else {
            assert_eq!(cues, own, "dropped, never pushing one out");
        }
    }
    assert!(heard > 0, "some B-roll is heard");
}
