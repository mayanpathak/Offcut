//! V6.3 (P236a, the founder's CP 2b answer): cuts placed by the sound. The
//! reference recording's case, in small: the recogniser puts the first word
//! 290 ms late and stretches words over a 1.34 s pause. On the recogniser's
//! times a join lands in a word or not at all, and the pause is missed; on
//! the heard words (`heard_words`) the start trim ends before the voice, the
//! pause is shortened to `RULES_GAP_KEEP_MS`, and every join is quiet over
//! the whole `CUT_XFADE`.

use std::collections::{BTreeMap, BTreeSet};

use offcut_plan::heard::{heard_words, is_quiet, quiet_db};
use offcut_plan::timemap::{BuildInput, BuiltMap, CutKind, Unplaced, build};
use offcut_plan::{PlanConfig, from_rules_cuts, validate_clip};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{CUT_XFADE, Cut, DurMs, SilenceProfile, Transcript};

const D: u32 = 9_000;

/// The voice: "Last year" 1,270-2,000, "I almost" 3,340-4,600, "quit." 4,650-5,300.
const VOICED: [(u32, u32); 3] = [(1_270, 2_000), (3_340, 4_600), (4_650, 5_300)];

fn words(list: &[(&str, u32, u32)]) -> Transcript {
    let raw = list
        .iter()
        .map(|(text, start, end)| RawWord {
            text: (*text).to_owned(),
            start_ms: *start,
            end_ms: *end,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "test")
}

/// What the recogniser said: late, and stretched over the pause (its gap is 360 ms).
fn recognised() -> Transcript {
    words(&[
        ("Last", 1_560, 1_860),
        ("year,", 1_860, 2_980),
        ("I", 3_340, 3_600),
        ("almost", 3_600, 4_600),
        ("quit.", 4_650, 5_300),
    ])
}

/// −18 dB where the voice is, −75 dB (room) elsewhere.
fn profile() -> SilenceProfile {
    let rms = (0..D / 10)
        .map(|i| {
            let at = i * 10;
            if VOICED.iter().any(|&(s, e)| at >= s && at < e) {
                -18.0
            } else {
                -75.0
            }
        })
        .collect();
    SilenceProfile { rms_db_10ms: rms }
}

fn cut_on(t: &Transcript, silence: &SilenceProfile) -> Option<BuiltMap> {
    let plan = from_rules_cuts(&[], t, DurMs::new(D));
    let (valid, _) = validate_clip(
        plan,
        t,
        &BTreeMap::new(),
        &PlanConfig::default(),
        DurMs::new(D),
    )
    .ok()?;
    Some(build(&BuildInput {
        cuts: valid.cuts(),
        restores: &BTreeSet::new(),
        fillers: false,
        transcript: t,
        silence,
        duration: DurMs::new(D),
    }))
}

/// Every join of `built` (each removed span's edges that are not the clip's ends).
fn joins(built: &BuiltMap) -> Vec<u32> {
    built
        .applied
        .iter()
        .flat_map(|a| [a.removed.start.get(), a.removed.end.get()])
        .filter(|x| *x != 0 && *x != D)
        .collect()
}

#[test]
fn on_the_recognisers_times_a_join_never_lands_in_the_voice() {
    // The start trim's end would be 1,560 − 250 = 1,310: inside "Last" (1,270).
    // No quiet grid point is near it, so the trim is not made at all.
    let silence = profile();
    let built = cut_on(&recognised(), &silence).unwrap();
    assert!(
        built
            .unplaced
            .iter()
            .any(|(k, why)| k.as_str() == "lead" && *why == Unplaced::NoQuietJoin),
        "{:?}",
        built.unplaced
    );
    let quiet = quiet_db(&silence);
    for j in joins(&built) {
        assert!(is_quiet(&silence, quiet, j), "join at {j}");
    }
    // And the 1.34 s pause is missed: the recogniser's gap is 360 ms.
    assert!(!built.applied.iter().any(|a| a.kind == CutKind::Gap));
}

#[test]
fn on_the_heard_words_the_trim_ends_before_the_voice_and_the_pause_is_shortened() {
    let silence = profile();
    let heard = heard_words(&recognised(), &silence, DurMs::new(D));
    let built = cut_on(&heard, &silence).unwrap();
    assert_eq!(built.unplaced, []);
    let lead = built
        .applied
        .iter()
        .find(|a| a.kind == CutKind::Lead)
        .unwrap();
    // The voice starts at 1,270; the trim keeps 250 ms before it, and its join
    // is quiet over the whole fade.
    assert!(
        lead.removed.end.get() + CUT_XFADE.get() / 2 <= 1_270,
        "{lead:?}"
    );
    assert!(lead.removed.end.get() >= 1_270 - 250 - 40, "{lead:?}");
    let gap = built
        .applied
        .iter()
        .find(|a| a.kind == CutKind::Gap)
        .unwrap();
    // The heard pause is 2,000-3,340 (1.34 s); about 600 ms of it stays.
    let kept = (3_340 - 2_000) - (gap.removed.end.get() - gap.removed.start.get());
    assert!(
        (600 - 40..=600 + 80).contains(&kept),
        "{kept} kept of {gap:?}"
    );
    let quiet = quiet_db(&silence);
    for j in joins(&built) {
        let half = CUT_XFADE.get() / 2;
        assert!(
            (j - half..j + half)
                .step_by(10)
                .all(|x| is_quiet(&silence, quiet, x)),
            "join at {j}"
        );
    }
    // The heard words keep the recogniser's text and order.
    assert_eq!(heard.words.len(), 5);
    assert_eq!(heard.words.first().map(|w| w.start_ms.get()), Some(1_270));
    assert!(matches!(
        from_rules_cuts(&[], &heard, DurMs::new(D)).cuts.get(1),
        Some(Cut::Gap { .. })
    ));
}
