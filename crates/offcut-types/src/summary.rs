//! "What we changed" (PS §10 J11). Lists only transformations that are
//! performed. Nothing is cut, so nothing about cuts is reported.
//! V6.3 (v6.3 plan D-542): cuts are, and their two counts are left out of the
//! JSON while zero, so a summary with no cut serializes as before.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::units::DurMs;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct ChangeSummary {
    /// The enhancement chain ran (TS §18).
    pub voice_cleaned: bool,
    /// Enabled KeywordPop events.
    pub captions_emphasized: u32,
    /// Enabled NumberReveal + ListReveal + FromTo events.
    pub visual_moments: u32,
    /// V6.3 (D-542): the `Gap` cuts applied. Left out while 0.
    #[serde(default, skip_serializing_if = "is_zero")]
    #[ts(optional, as = "Option<u32>")]
    pub pauses_shortened: u32,
    /// V6.3 (D-542): everything the time map removed. Left out while 0.
    #[serde(default = "no_time", skip_serializing_if = "is_no_time")]
    #[ts(optional, as = "Option<DurMs>")]
    pub time_removed: DurMs,
    /// V6.7 (v6.7implementation D-759): the music under the voice: the
    /// library track's id (the words are the page's, `copy/sound.ts`).
    /// Left out while none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub music_label: Option<String>,
    /// V6.7 (D-759): the sound effects placed. Left out while none.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub effects_count: Option<u32>,
    /// V6.7 (D-759, D-772): why a short with sound went out with the voice
    /// alone (the page's `SoundFallback`: `no_track`, `own_track`,
    /// `download`, `decode`, `cues` or `mix`). Left out when it did not.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub sound_fallback: Option<String>,
}

fn is_zero(n: &u32) -> bool {
    *n == 0
}

fn no_time() -> DurMs {
    DurMs::new(0)
}

fn is_no_time(d: &DurMs) -> bool {
    d.get() == 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn change_summary_keeps_rust_field_names() {
        let summary = ChangeSummary {
            voice_cleaned: true,
            captions_emphasized: 4,
            visual_moments: 3,
            pauses_shortened: 0,
            time_removed: DurMs::new(0),
            music_label: None,
            effects_count: None,
            sound_fallback: None,
        };
        let json = serde_json::to_string(&summary).unwrap();
        assert_eq!(
            json,
            r#"{"voice_cleaned":true,"captions_emphasized":4,"visual_moments":3}"#
        );
        assert_eq!(
            serde_json::from_str::<ChangeSummary>(&json).unwrap(),
            summary
        );
    }

    // V6.3 (v6.3 plan D-542): the two cut counts.

    /// The summary of a clip with no cut, as V6.2 wrote it.
    const V62: &str = r#"{"voice_cleaned":true,"captions_emphasized":2,"visual_moments":5}"#;

    fn no_cut() -> ChangeSummary {
        ChangeSummary {
            voice_cleaned: true,
            captions_emphasized: 2,
            visual_moments: 5,
            pauses_shortened: 0,
            time_removed: DurMs::new(0),
            music_label: None,
            effects_count: None,
            sound_fallback: None,
        }
    }

    #[test]
    fn a_summary_with_no_cut_serializes_as_v6_2_wrote_it() {
        assert_eq!(serde_json::to_string(&no_cut()).unwrap(), V62);
    }

    #[test]
    fn a_stored_summary_without_the_counts_reads_them_zero() {
        assert_eq!(
            serde_json::from_str::<ChangeSummary>(V62).unwrap(),
            no_cut()
        );
    }

    #[test]
    fn a_summary_with_cuts_round_trips() {
        let cut = ChangeSummary {
            pauses_shortened: 7,
            time_removed: DurMs::new(4_380),
            ..no_cut()
        };
        let json = serde_json::to_string(&cut).unwrap();
        assert_eq!(
            json,
            r#"{"voice_cleaned":true,"captions_emphasized":2,"visual_moments":5,"pauses_shortened":7,"time_removed":4380}"#
        );
        assert_eq!(serde_json::from_str::<ChangeSummary>(&json).unwrap(), cut);
        // Only the counts that are not zero are written.
        let words_only = ChangeSummary {
            time_removed: DurMs::new(900),
            ..no_cut()
        };
        let json = serde_json::to_string(&words_only).unwrap();
        assert!(
            json.ends_with(r#""visual_moments":5,"time_removed":900}"#),
            "{json}"
        );
    }

    #[test]
    fn the_typescript_counts_are_optional() {
        let ts = ChangeSummary::decl(&ts_rs::Config::default());
        assert!(ts.contains("pauses_shortened?: number"), "{ts}");
        assert!(ts.contains("time_removed?: DurMs"), "{ts}");
    }

    // V6.7 (v6.7implementation D-759): the sound's three fields.

    #[test]
    fn the_sound_fields_left_out_while_none_and_round_trip_when_set() {
        // None of the three: the JSON of before, and it reads back as none.
        assert_eq!(serde_json::to_string(&no_cut()).unwrap(), V62);
        let mixed = ChangeSummary {
            music_label: Some("calm-lofi".to_owned()),
            effects_count: Some(12),
            ..no_cut()
        };
        let json = serde_json::to_string(&mixed).unwrap();
        assert_eq!(
            json,
            r#"{"voice_cleaned":true,"captions_emphasized":2,"visual_moments":5,"music_label":"calm-lofi","effects_count":12}"#
        );
        assert_eq!(serde_json::from_str::<ChangeSummary>(&json).unwrap(), mixed);
        let voice_alone = ChangeSummary {
            sound_fallback: Some("download".to_owned()),
            ..no_cut()
        };
        let json = serde_json::to_string(&voice_alone).unwrap();
        assert!(
            json.ends_with(r#""visual_moments":5,"sound_fallback":"download"}"#),
            "{json}"
        );
        assert_eq!(
            serde_json::from_str::<ChangeSummary>(&json).unwrap(),
            voice_alone
        );
        let ts = ChangeSummary::decl(&ts_rs::Config::default());
        assert!(ts.contains("music_label?: string"), "{ts}");
        assert!(ts.contains("effects_count?: number"), "{ts}");
        assert!(ts.contains("sound_fallback?: string"), "{ts}");
    }
}
