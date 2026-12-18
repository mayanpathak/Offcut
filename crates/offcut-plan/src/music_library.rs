//! V6.7 (v6.7implementation D-732, §10): the music library as the model and
//! the rules read it. Each track's id, energy, label and one-line description
//! (its generation brief, at most 120 characters). The files, their timing
//! and their levels are the page's manifest's
//! (`web/src/config/sound/library-v1.json`); a test on the page holds the two
//! lists of ids equal, through the render module's `music_library_ids()`.
//!
//! Adding or removing an id is a new library version (D-734): a new
//! `MUSIC_LIBRARY`, and with it the prompt's snapshots. A new take of an
//! existing id changes only the page's manifest.

use offcut_types::MusicEnergy;

/// The library this code ships. A plan request names it; another is refused.
pub const MUSIC_LIBRARY: u32 = 1;

/// The longest description a track gives the model.
pub const TRACK_ABOUT_MAX_CHARS: usize = 120;

/// One track, as the model and the rules see it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LibraryTrack {
    /// The id a `TrackRef::Library` and a `MusicAnswer` name.
    pub id: &'static str,
    /// The mood it suits.
    pub energy: MusicEnergy,
    /// What the panel calls it.
    pub label: &'static str,
    /// One line for the model: its generation brief, shortened.
    pub about: &'static str,
}

const fn track(
    id: &'static str,
    energy: MusicEnergy,
    label: &'static str,
    about: &'static str,
) -> LibraryTrack {
    LibraryTrack {
        id,
        energy,
        label,
        about,
    }
}

/// Library version 1 (§10): 11 tracks, in the order of the plan's table.
const LIBRARY_V1: [LibraryTrack; 11] = [
    track(
        "calm-acoustic",
        MusicEnergy::Calm,
        "Calm acoustic",
        "Gentle acoustic guitar fingerpicking at 90 bpm with soft shaker and warm upright bass, honest and friendly.",
    ),
    track(
        "calm-ambient",
        MusicEnergy::Calm,
        "Calm ambient",
        "Soft ambient underscore at 70 bpm, warm evolving synth pads, sparse felt piano notes, very light pulse.",
    ),
    track(
        "calm-lofi",
        MusicEnergy::Calm,
        "Calm lo-fi",
        "Warm lo-fi chill beat at 80 bpm, soft dusty drums, mellow electric piano chords, round sub bass, gentle vinyl texture.",
    ),
    track(
        "steady-explainer",
        MusicEnergy::Steady,
        "Steady explainer",
        "Clean modern tech explainer bed at 100 bpm, muted plucked synth pattern, soft kick and claps, warm bass.",
    ),
    track(
        "steady-groove",
        MusicEnergy::Steady,
        "Steady groove",
        "Laid-back hip hop groove at 92 bpm, tight drums, deep smooth bass, jazzy muted keys in the background.",
    ),
    track(
        "steady-podcast",
        MusicEnergy::Steady,
        "Steady podcast",
        "Minimal podcast bed at 96 bpm, simple muted guitar riff, soft drums with brushes, warm bass.",
    ),
    track(
        "upbeat-drive",
        MusicEnergy::Upbeat,
        "Upbeat drive",
        "Motivational driving track at 128 bpm, big punchy drums, pulsing synth bass, rising string stabs.",
    ),
    track(
        "upbeat-electro",
        MusicEnergy::Upbeat,
        "Upbeat electro",
        "Uplifting electronic pop at 124 bpm, four-on-the-floor kick, bright side-chained synth chords, driving bass.",
    ),
    track(
        "upbeat-funk",
        MusicEnergy::Upbeat,
        "Upbeat funk",
        "Funky upbeat groove at 112 bpm, slap bass, tight rhythm guitar chops, hand claps and a crisp drum kit, playful and fun.",
    ),
    track(
        "upbeat-happy",
        MusicEnergy::Upbeat,
        "Upbeat happy",
        "Happy bright pop at 118 bpm, ukulele strums, hand claps, glockenspiel accents in the background, bouncy bass.",
    ),
    track(
        "upbeat-hype",
        MusicEnergy::Upbeat,
        "Upbeat hype",
        "Hard-hitting trap style hype beat at 140 bpm, booming 808 bass, crisp hi-hat rolls, dark brass stabs, bold and intense.",
    ),
];

/// The tracks of library `version`; `None` for a version this code does not ship.
pub fn library(version: u32) -> Option<&'static [LibraryTrack]> {
    match version {
        1 => Some(&LIBRARY_V1),
        _ => None,
    }
}

/// The ids of this code's library, in its order: what the page's manifest must hold.
pub fn music_library_ids() -> Vec<&'static str> {
    library(MUSIC_LIBRARY)
        .unwrap_or_default()
        .iter()
        .map(|t| t.id)
        .collect()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::indexing_slicing)]

    use std::collections::BTreeSet;

    use offcut_types::{MUSIC_TRACK_ID_MAX, MusicTrackId};

    use super::*;

    #[test]
    fn version_1_is_the_one_shipped_and_holds_11_tracks() {
        assert_eq!(MUSIC_LIBRARY, 1);
        assert_eq!(library(MUSIC_LIBRARY).unwrap().len(), 11);
        assert!(library(0).is_none());
        assert!(library(2).is_none());
        assert_eq!(music_library_ids().len(), 11);
    }

    #[test]
    fn every_id_is_a_music_track_id_and_unique() {
        let ids = music_library_ids();
        let unique: BTreeSet<&str> = ids.iter().copied().collect();
        assert_eq!(unique.len(), ids.len());
        for id in ids {
            assert!(id.len() <= MUSIC_TRACK_ID_MAX, "{id}");
            assert_eq!(MusicTrackId::new(id).expect(id).as_str(), id);
        }
        // steady-doc is not in version 1 (D-729: both takes grow louder and are quiet).
        assert!(!music_library_ids().contains(&"steady-doc"));
    }

    #[test]
    fn each_energy_has_tracks_and_each_id_starts_with_its_energy() {
        let tracks = library(1).unwrap();
        for (energy, word, count) in [
            (MusicEnergy::Calm, "calm-", 3),
            (MusicEnergy::Steady, "steady-", 3),
            (MusicEnergy::Upbeat, "upbeat-", 5),
        ] {
            let of: Vec<_> = tracks.iter().filter(|t| t.energy == energy).collect();
            assert_eq!(of.len(), count, "{word}");
            assert!(of.iter().all(|t| t.id.starts_with(word)), "{word}");
        }
    }

    #[test]
    fn each_description_is_one_line_of_at_most_120_characters_and_each_label_is_set() {
        for t in library(1).unwrap() {
            assert!(
                !t.about.is_empty() && t.about.chars().count() <= TRACK_ABOUT_MAX_CHARS,
                "{}",
                t.id
            );
            assert!(!t.about.contains('\n'), "{}", t.id);
            assert!(!t.label.is_empty(), "{}", t.id);
        }
    }
}
