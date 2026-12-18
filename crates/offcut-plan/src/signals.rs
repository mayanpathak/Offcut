//! V6.7 (P346, D-746, D-747): the speech signals measured by rules, the mood
//! they suggest, the rules' track, and the suggestion a clip keeps. One
//! function, two callers: the server computes the signals for prompt 4m from
//! the request's words and loudness range; the page computes the same through
//! the render module for the rules, and stores them (D-751). Every number is
//! plan §8's (assumption, TE-50).

use offcut_types::{
    DurMs, MUSIC_TRACKS_MAX, MusicAnswer, MusicEnergy, MusicSuggestion, MusicTrackId,
    SpeechSignals, SuggestedBy, TimeMs,
};

use crate::music_library::{MUSIC_LIBRARY, library};

/// A gap between words of this length or more is a pause.
pub const PAUSE_MIN_MS: u32 = 300;
/// A word with `energy_z` of this or more is emphasised.
pub const EMPHASIS_Z: f32 = 1.5;
/// A word with `|pitch_z|` of this or more moves the pitch.
pub const PITCH_Z: f32 = 1.5;
/// The loudness range a request may carry is clamped to 0 to this, in LU.
pub const LRA_MAX_LU: f32 = 40.0;

/// Upbeat: a pace of this or more, in words a minute of speaking time.
/// Plan §8's 170, 150 and 135 were tuned once in P346 (TE-50: 5 of 11
/// before, 7 after): +50 each, as the pace is read over speaking time, its
/// pauses taken out (articulation rate), where §8's bands read overall pace.
pub const UPBEAT_PACE_WPM: f32 = 220.0;
/// Upbeat also: a pace of this or more with an emphasis share of `UPBEAT_EMPHASIS_SHARE`.
pub const UPBEAT_LIVELY_PACE_WPM: f32 = 200.0;
pub const UPBEAT_EMPHASIS_SHARE: f32 = 0.10;
/// Calm: a pace of this or less with a pause share of `CALM_PAUSE_SHARE` or more.
pub const CALM_PACE_WPM: f32 = 185.0;
pub const CALM_PAUSE_SHARE: f32 = 0.12;

/// The words the signals block uses for each band (§11). A pace of
/// `CALM_PACE_WPM` or less is slow; of `UPBEAT_LIVELY_PACE_WPM` or more, fast.
pub const PACE_SLOW: &str = "slow";
pub const PACE_MEDIUM: &str = "medium";
pub const PACE_FAST: &str = "fast";
/// A pause share of `CALM_PAUSE_SHARE` or more is many pauses.
pub const PAUSES_FEW: &str = "few";
pub const PAUSES_MANY: &str = "many";
/// A loudness range over `LRA_STEADY_MAX_LU` varies.
pub const LRA_STEADY_MAX_LU: f32 = 8.0;
pub const RANGE_STEADY: &str = "steady";
pub const RANGE_VARIED: &str = "varied";
/// An emphasis share of `UPBEAT_EMPHASIS_SHARE` or more is lively.
pub const EMPHASIS_EVEN: &str = "even";
pub const EMPHASIS_LIVELY: &str = "lively";
/// A pitch share of `PITCH_LIVELY_SHARE` or more is expressive.
pub const PITCH_LIVELY_SHARE: f32 = 0.10;
pub const PITCH_LEVEL: &str = "level";
pub const PITCH_EXPRESSIVE: &str = "expressive";

/// One word as the signals read it: the server maps `PlanWord`, the page its
/// transcript and prosody.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SignalWord {
    pub start: TimeMs,
    pub end: TimeMs,
    pub energy_z: f32,
    pub pitch_z: f32,
}

/// The delivery of `words` over a clip of `duration`. Pace is words a minute
/// of speaking time: the span from the first word's start to the last word's
/// end, less its pauses. The pause share is the pauses (gaps between words of
/// `PAUSE_MIN_MS` or more) over `duration`. The emphasis and pitch shares are
/// over the words. Every share is clamped to 0 to 1; the loudness range to 0
/// to `LRA_MAX_LU`, and dropped when it is not finite. No words give zeros.
pub fn speech_signals(
    words: &[SignalWord],
    duration: DurMs,
    loudness_range_lu: Option<f32>,
) -> SpeechSignals {
    let loudness_range_lu = loudness_range_lu
        .filter(|lra| lra.is_finite())
        .map(|lra| lra.clamp(0.0, LRA_MAX_LU));
    let (Some(first), Some(last)) = (words.first(), words.last()) else {
        return SpeechSignals {
            pace_wpm: 0.0,
            pause_share: 0.0,
            loudness_range_lu,
            emphasis_share: 0.0,
            pitch_share: 0.0,
        };
    };
    let pause_ms: u64 = words
        .windows(2)
        .filter_map(|pair| match pair {
            [a, b] => b.start.duration_since(a.end).map(DurMs::get),
            _ => None,
        })
        .filter(|gap| *gap >= PAUSE_MIN_MS)
        .map(u64::from)
        .sum();
    let span_ms = last
        .end
        .duration_since(first.start)
        .map_or(0, |d| u64::from(d.get()));
    let speaking_ms = span_ms.saturating_sub(pause_ms);
    let count = words.len() as f32;
    let pace_wpm = if speaking_ms > 0 {
        count * 60_000.0 / speaking_ms as f32
    } else {
        0.0
    };
    let pause_share = if duration.get() > 0 {
        (pause_ms as f32 / duration.get() as f32).clamp(0.0, 1.0)
    } else {
        0.0
    };
    let share = |hit: &dyn Fn(&SignalWord) -> bool| {
        (words.iter().filter(|w| hit(w)).count() as f32 / count).clamp(0.0, 1.0)
    };
    SpeechSignals {
        pace_wpm,
        pause_share,
        loudness_range_lu,
        emphasis_share: share(&|w| w.energy_z >= EMPHASIS_Z),
        pitch_share: share(&|w| w.pitch_z.abs() >= PITCH_Z),
    }
}

/// The mood the signals suggest by themselves (§8): upbeat if the pace is
/// `UPBEAT_PACE_WPM` or more, or `UPBEAT_LIVELY_PACE_WPM` or more with an
/// emphasis share of `UPBEAT_EMPHASIS_SHARE`; calm if the pace is
/// `CALM_PACE_WPM` or less with a pause share of `CALM_PAUSE_SHARE` or more;
/// otherwise steady. The loudness range is not read.
pub fn mood_by_rules(s: &SpeechSignals) -> MusicEnergy {
    let upbeat = s.pace_wpm >= UPBEAT_PACE_WPM
        || (s.pace_wpm >= UPBEAT_LIVELY_PACE_WPM && s.emphasis_share >= UPBEAT_EMPHASIS_SHARE);
    let calm = s.pace_wpm <= CALM_PACE_WPM && s.pause_share >= CALM_PAUSE_SHARE;
    if upbeat {
        MusicEnergy::Upbeat
    } else if calm {
        MusicEnergy::Calm
    } else {
        MusicEnergy::Steady
    }
}

/// FNV-1a, 32 bits: stable across builds and platforms.
fn stable_hash(text: &str) -> u32 {
    text.bytes().fold(0x811c_9dc5_u32, |h, b| {
        (h ^ u32::from(b)).wrapping_mul(0x0100_0193)
    })
}

/// The rules' track for `mood`: a stable hash of the clip id over that mood's
/// tracks in library order, so the shorts of one video vary (D-747). `None`
/// only if this code's library held no valid id (a test holds that it does).
pub fn rules_track(mood: MusicEnergy, clip: &str) -> Option<MusicTrackId> {
    let tracks = library(MUSIC_LIBRARY).unwrap_or_default();
    let of_mood: Vec<MusicTrackId> = tracks
        .iter()
        .filter(|t| t.energy == mood)
        .filter_map(|t| MusicTrackId::new(t.id).ok())
        .collect();
    let len = u32::try_from(of_mood.len()).ok().filter(|n| *n > 0)?;
    let at = usize::try_from(stable_hash(clip) % len).ok()?;
    of_mood.into_iter().nth(at)
}

/// The suggestion a clip keeps (D-751, D-753): the AI's ids this code's
/// library knows, in its order, duplicates dropped, at most
/// `MUSIC_TRACKS_MAX`; when none is left (no answer, or only unknown ids),
/// the rules' track for the signals' mood.
pub fn music_of(
    answer: Option<&MusicAnswer>,
    signals: &SpeechSignals,
    clip: &str,
) -> MusicSuggestion {
    let known = library(MUSIC_LIBRARY).unwrap_or_default();
    let mut tracks: Vec<MusicTrackId> = Vec::new();
    for id in answer.map(|a| a.tracks.as_slice()).unwrap_or_default() {
        let in_library = known.iter().any(|t| t.id == id.as_str());
        if in_library && !tracks.contains(id) && tracks.len() < MUSIC_TRACKS_MAX {
            tracks.push(id.clone());
        }
    }
    if tracks.is_empty() {
        MusicSuggestion {
            tracks: rules_track(mood_by_rules(signals), clip)
                .into_iter()
                .collect(),
            from: SuggestedBy::Rules,
        }
    } else {
        MusicSuggestion {
            tracks,
            from: SuggestedBy::Ai,
        }
    }
}

/// The band word of a pace.
pub fn pace_word(pace_wpm: f32) -> &'static str {
    if pace_wpm <= CALM_PACE_WPM {
        PACE_SLOW
    } else if pace_wpm >= UPBEAT_LIVELY_PACE_WPM {
        PACE_FAST
    } else {
        PACE_MEDIUM
    }
}

/// The band word of a pause share.
pub fn pauses_word(pause_share: f32) -> &'static str {
    if pause_share >= CALM_PAUSE_SHARE {
        PAUSES_MANY
    } else {
        PAUSES_FEW
    }
}

/// The band word of a loudness range.
pub fn range_word(loudness_range_lu: f32) -> &'static str {
    if loudness_range_lu > LRA_STEADY_MAX_LU {
        RANGE_VARIED
    } else {
        RANGE_STEADY
    }
}

/// The band word of an emphasis share.
pub fn emphasis_word(emphasis_share: f32) -> &'static str {
    if emphasis_share >= UPBEAT_EMPHASIS_SHARE {
        EMPHASIS_LIVELY
    } else {
        EMPHASIS_EVEN
    }
}

/// The band word of a pitch share.
pub fn pitch_word(pitch_share: f32) -> &'static str {
    if pitch_share >= PITCH_LIVELY_SHARE {
        PITCH_EXPRESSIVE
    } else {
        PITCH_LEVEL
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::indexing_slicing)]

    use std::collections::BTreeSet;

    use super::*;

    fn word(start: u32, end: u32, energy_z: f32, pitch_z: f32) -> SignalWord {
        SignalWord {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
            energy_z,
            pitch_z,
        }
    }

    fn signals(pace_wpm: f32, pause_share: f32, emphasis_share: f32) -> SpeechSignals {
        SpeechSignals {
            pace_wpm,
            pause_share,
            loudness_range_lu: None,
            emphasis_share,
            pitch_share: 0.0,
        }
    }

    /// Ten words of 250 ms, 50 ms apart, one 500 ms pause after the fifth;
    /// two emphasised, one with a falling pitch.
    fn ten_words() -> Vec<SignalWord> {
        let mut words = Vec::new();
        let mut at = 1000;
        for i in 0..10 {
            let energy = if i == 2 || i == 7 { 1.5 } else { 0.2 };
            let pitch = if i == 4 { -1.6 } else { 1.49 };
            words.push(word(at, at + 250, energy, pitch));
            at += if i == 4 { 750 } else { 300 };
        }
        words
    }

    #[test]
    fn fixed_words_give_their_pace_pauses_and_shares() {
        let s = speech_signals(&ten_words(), DurMs::new(10_000), None);
        // Span 1000..4400 = 3400 ms, less the one 500 ms pause = 2900 ms.
        let pace = 10.0 * 60_000.0 / 2900.0;
        assert!((s.pace_wpm - pace).abs() < 1e-3, "{}", s.pace_wpm);
        assert!((s.pause_share - 0.05).abs() < 1e-6, "{}", s.pause_share);
        assert!((s.emphasis_share - 0.2).abs() < 1e-6);
        assert!((s.pitch_share - 0.1).abs() < 1e-6);
        assert_eq!(s.loudness_range_lu, None);
    }

    #[test]
    fn the_loudness_range_is_kept_clamped_or_dropped() {
        let words = ten_words();
        let d = DurMs::new(10_000);
        assert_eq!(
            speech_signals(&words, d, Some(6.5)).loudness_range_lu,
            Some(6.5)
        );
        assert_eq!(
            speech_signals(&words, d, Some(55.0)).loudness_range_lu,
            Some(40.0)
        );
        assert_eq!(
            speech_signals(&words, d, Some(-2.0)).loudness_range_lu,
            Some(0.0)
        );
        assert_eq!(
            speech_signals(&words, d, Some(f32::NAN)).loudness_range_lu,
            None
        );
    }

    #[test]
    fn a_gap_just_under_300_ms_is_not_a_pause() {
        let words = [word(0, 200, 0.0, 0.0), word(499, 700, 0.0, 0.0)];
        assert_eq!(
            speech_signals(&words, DurMs::new(1000), None).pause_share,
            0.0
        );
        let words = [word(0, 200, 0.0, 0.0), word(500, 700, 0.0, 0.0)];
        let s = speech_signals(&words, DurMs::new(1000), None);
        assert!((s.pause_share - 0.3).abs() < 1e-6);
    }

    #[test]
    fn no_words_or_no_length_give_zeros() {
        let s = speech_signals(&[], DurMs::new(5000), Some(3.0));
        assert_eq!(
            (s.pace_wpm, s.pause_share, s.emphasis_share),
            (0.0, 0.0, 0.0)
        );
        assert_eq!(s.loudness_range_lu, Some(3.0));
        let one = [word(100, 100, 2.0, 2.0)];
        let s = speech_signals(&one, DurMs::new(0), None);
        assert_eq!((s.pace_wpm, s.pause_share), (0.0, 0.0));
        assert_eq!((s.emphasis_share, s.pitch_share), (1.0, 1.0));
    }

    #[test]
    fn the_mood_bands_edges() {
        use MusicEnergy::{Calm, Steady, Upbeat};
        assert_eq!(mood_by_rules(&signals(220.0, 0.0, 0.0)), Upbeat);
        assert_eq!(mood_by_rules(&signals(219.9, 0.0, 0.0)), Steady);
        assert_eq!(mood_by_rules(&signals(200.0, 0.0, 0.10)), Upbeat);
        assert_eq!(mood_by_rules(&signals(199.9, 0.0, 0.10)), Steady);
        assert_eq!(mood_by_rules(&signals(200.0, 0.0, 0.099)), Steady);
        assert_eq!(mood_by_rules(&signals(185.0, 0.12, 0.0)), Calm);
        assert_eq!(mood_by_rules(&signals(185.1, 0.12, 0.0)), Steady);
        assert_eq!(mood_by_rules(&signals(185.0, 0.119, 0.0)), Steady);
        // A slow speaker with lively emphasis and many pauses is calm.
        assert_eq!(mood_by_rules(&signals(170.0, 0.3, 0.5)), Calm);
        // A fast speaker with many pauses is upbeat: upbeat is read first.
        assert_eq!(mood_by_rules(&signals(230.0, 0.3, 0.0)), Upbeat);
    }

    #[test]
    fn the_rules_track_is_stable_of_its_mood_and_spread() {
        for mood in [MusicEnergy::Calm, MusicEnergy::Steady, MusicEnergy::Upbeat] {
            let one = rules_track(mood, "clip-a").unwrap();
            assert_eq!(rules_track(mood, "clip-a").unwrap(), one);
            let track = library(MUSIC_LIBRARY)
                .unwrap()
                .iter()
                .find(|t| t.id == one.as_str())
                .unwrap();
            assert_eq!(track.energy, mood);
        }
        // Pinned: a change of the hash or the library's order shows here.
        assert_eq!(
            rules_track(MusicEnergy::Upbeat, "clip-a").unwrap().as_str(),
            {
                let n = stable_hash("clip-a") % 5;
                [
                    "upbeat-drive",
                    "upbeat-electro",
                    "upbeat-funk",
                    "upbeat-happy",
                    "upbeat-hype",
                ][n as usize]
            }
        );
        let ten: BTreeSet<String> = (0..10)
            .map(|i| {
                rules_track(MusicEnergy::Upbeat, &format!("01JF{i:02}SHORT"))
                    .unwrap()
                    .as_str()
                    .to_owned()
            })
            .collect();
        assert!(ten.len() >= 3, "{ten:?}");
    }

    #[test]
    fn the_hash_is_fnv_1a() {
        assert_eq!(stable_hash(""), 0x811c_9dc5);
        assert_eq!(stable_hash("a"), 0xe40c_292c);
    }

    fn id(s: &str) -> MusicTrackId {
        MusicTrackId::new(s).unwrap()
    }

    #[test]
    fn music_of_keeps_the_ais_known_ids_in_order() {
        let answer = MusicAnswer::new(
            MusicEnergy::Calm,
            vec![id("calm-lofi"), id("not-in-library"), id("steady-podcast")],
        )
        .unwrap();
        let s = signals(230.0, 0.0, 0.0);
        let got = music_of(Some(&answer), &s, "clip");
        assert_eq!(got.from, SuggestedBy::Ai);
        assert_eq!(got.tracks, vec![id("calm-lofi"), id("steady-podcast")]);
    }

    #[test]
    fn music_of_falls_back_to_the_rules() {
        let s = signals(230.0, 0.0, 0.0);
        let rules = vec![rules_track(MusicEnergy::Upbeat, "clip").unwrap()];
        let none = music_of(None, &s, "clip");
        assert_eq!(
            (none.tracks, none.from),
            (rules.clone(), SuggestedBy::Rules)
        );
        let unknown =
            MusicAnswer::new(MusicEnergy::Calm, vec![id("gone-1"), id("gone-2")]).unwrap();
        let got = music_of(Some(&unknown), &s, "clip");
        assert_eq!((got.tracks, got.from), (rules, SuggestedBy::Rules));
    }

    #[test]
    fn the_band_words() {
        assert_eq!(
            [pace_word(185.0), pace_word(190.0), pace_word(200.0)],
            [PACE_SLOW, PACE_MEDIUM, PACE_FAST]
        );
        assert_eq!(
            [pauses_word(0.119), pauses_word(0.12)],
            [PAUSES_FEW, PAUSES_MANY]
        );
        assert_eq!(
            [range_word(8.0), range_word(8.1)],
            [RANGE_STEADY, RANGE_VARIED]
        );
        assert_eq!(
            [emphasis_word(0.099), emphasis_word(0.1)],
            [EMPHASIS_EVEN, EMPHASIS_LIVELY]
        );
        assert_eq!(
            [pitch_word(0.099), pitch_word(0.1)],
            [PITCH_LEVEL, PITCH_EXPRESSIVE]
        );
    }
}
