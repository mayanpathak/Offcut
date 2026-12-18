//! The sound of one clip, and the types the choice of track and the cues
//! carry (V6.7; v6.7implementation §6, D-748, DC-35).
//!
//! `Sound::none()` is the sound of before V6.7: the voice alone, as V6.6b
//! made it. `EditState` leaves the field out of its JSON when it is `none()`,
//! so every stored record, hash and render-cache key stays as it was (DC-35,
//! the rule `look` follows, DC-29). Every field of these types that has an
//! identity value is left out of the JSON while it holds it, and is optional
//! in the generated TypeScript, so no record or request gains `null`.

use std::fmt;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::plan::MusicEnergy;
use crate::units::OutMs;

/// The longest library track id (`[a-z0-9-]{1,32}`, D-732).
pub const MUSIC_TRACK_ID_MAX: usize = 32;
/// The digits of an own track's id: the first 16 hex digits of its PCM's SHA-256 (D-761).
pub const OWN_TRACK_ID_DIGITS: usize = 16;
/// The most tracks an answer or a suggestion holds (D-749, D-751).
pub const MUSIC_TRACKS_MAX: usize = 3;

/// A clip's two switches and its track. `track: None` means the suggestion's
/// first track (F-1, D-753).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Sound {
    pub effects: bool,
    pub music: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub track: Option<TrackRef>,
}

impl Sound {
    /// Before V6.7: no music, no sound effects, no track.
    pub const fn none() -> Sound {
        Sound {
            effects: false,
            music: false,
            track: None,
        }
    }

    pub fn is_none(&self) -> bool {
        *self == Sound::none()
    }

    /// A new clip's sound (F-2: each switch remembered): the suggestion's track.
    pub const fn defaults(effects: bool, music: bool) -> Sound {
        Sound {
            effects,
            music,
            track: None,
        }
    }
}

impl Default for Sound {
    fn default() -> Self {
        Sound::none()
    }
}

/// The track a person picked: one of the library's, or their own file's.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum TrackRef {
    Library { id: MusicTrackId },
    Own { id: OwnTrackId },
}

/// Why an id was refused on read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SoundIdError {
    /// Not 1 to 32 of `a-z`, `0-9` and `-`.
    MusicTrackId,
    /// Not 16 lower-case hex digits.
    OwnTrackId,
}

impl fmt::Display for SoundIdError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SoundIdError::MusicTrackId => {
                f.write_str("a music track id is 1 to 32 of a-z, 0-9 and -")
            }
            SoundIdError::OwnTrackId => f.write_str("an own track id is 16 lower-case hex digits"),
        }
    }
}

impl std::error::Error for SoundIdError {}

/// A library track's id, checked on read (`[a-z0-9-]{1,32}`).
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(try_from = "String", into = "String")]
pub struct MusicTrackId(String);

impl MusicTrackId {
    pub fn new(id: &str) -> Result<MusicTrackId, SoundIdError> {
        let ok = !id.is_empty()
            && id.len() <= MUSIC_TRACK_ID_MAX
            && id
                .bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        if ok {
            Ok(MusicTrackId(id.to_owned()))
        } else {
            Err(SoundIdError::MusicTrackId)
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for MusicTrackId {
    type Error = SoundIdError;
    fn try_from(id: String) -> Result<Self, Self::Error> {
        MusicTrackId::new(&id)
    }
}

impl From<MusicTrackId> for String {
    fn from(id: MusicTrackId) -> String {
        id.0
    }
}

/// An own file's id: the first 16 hex digits of its kept PCM's SHA-256 (D-761).
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize, TS)]
#[serde(try_from = "String", into = "String")]
pub struct OwnTrackId(String);

impl OwnTrackId {
    pub fn new(id: &str) -> Result<OwnTrackId, SoundIdError> {
        let ok = id.len() == OWN_TRACK_ID_DIGITS
            && id
                .bytes()
                .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b));
        if ok {
            Ok(OwnTrackId(id.to_owned()))
        } else {
            Err(SoundIdError::OwnTrackId)
        }
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for OwnTrackId {
    type Error = SoundIdError;
    fn try_from(id: String) -> Result<Self, Self::Error> {
        OwnTrackId::new(&id)
    }
}

impl From<OwnTrackId> for String {
    fn from(id: OwnTrackId) -> String {
        id.0
    }
}

/// Whether a clip's source already has music under the voice (F-6, D-763).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum SoundBed {
    Music,
    Quiet,
}

/// The speech measured by rules (F-1, D-746). `loudness_range_lu` is `None`
/// under 3 s of audio, and is then left out of the JSON.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct SpeechSignals {
    /// Words a minute of speaking time.
    pub pace_wpm: f32,
    /// Gaps of 300 ms or more, over the duration.
    pub pause_share: f32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub loudness_range_lu: Option<f32>,
    /// Words with `energy_z` of 1.5 or more.
    pub emphasis_share: f32,
    /// Words with `|pitch_z|` of 1.5 or more.
    pub pitch_share: f32,
}

/// Why a music answer was refused on read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MusicAnswerError;

impl fmt::Display for MusicAnswerError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("a music answer holds 1 to 3 different track ids")
    }
}

impl std::error::Error for MusicAnswerError {}

/// The AI's music answer (D-749, D-750): a mood and 1 to 3 different ids.
/// The server's parse is lenient and builds it only from a clean list; this
/// type holds the invariant.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(try_from = "MusicAnswerRaw")]
pub struct MusicAnswer {
    pub energy: MusicEnergy,
    pub tracks: Vec<MusicTrackId>,
}

impl MusicAnswer {
    pub fn new(
        energy: MusicEnergy,
        tracks: Vec<MusicTrackId>,
    ) -> Result<MusicAnswer, MusicAnswerError> {
        let distinct = tracks
            .iter()
            .enumerate()
            .all(|(i, id)| !tracks.iter().take(i).any(|before| before == id));
        if !tracks.is_empty() && tracks.len() <= MUSIC_TRACKS_MAX && distinct {
            Ok(MusicAnswer { energy, tracks })
        } else {
            Err(MusicAnswerError)
        }
    }
}

/// `MusicAnswer` as read, before its check.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct MusicAnswerRaw {
    energy: MusicEnergy,
    tracks: Vec<MusicTrackId>,
}

impl TryFrom<MusicAnswerRaw> for MusicAnswer {
    type Error = MusicAnswerError;
    fn try_from(raw: MusicAnswerRaw) -> Result<Self, Self::Error> {
        MusicAnswer::new(raw.energy, raw.tracks)
    }
}

/// Whose suggestion a clip's tracks are (D-751).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum SuggestedBy {
    Ai,
    Rules,
}

/// The suggested tracks, first the default (F-1, D-753).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct MusicSuggestion {
    pub tracks: Vec<MusicTrackId>,
    pub from: SuggestedBy,
}

/// The pack's sounds (D-729, §9); each is named as its id in the pack.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "kebab-case")]
pub enum CueSound {
    WhooshSoft,
    WhooshFast,
    PunchHit,
    Pop,
    PopSoft,
    Click,
    Ding,
    SwishTiny,
}

/// How a cue's sound meets its time: by its peak, or by its onset (D-740).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum Align {
    Peak,
    Onset,
}

/// One sound at one time of the program (D-743 to D-745).
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct SoundCue {
    pub at: OutMs,
    pub sound: CueSound,
    pub align: Align,
    /// Its level from the voice's loudness, in dB.
    pub rel_db: f32,
    /// Higher is kept first when two cues are too close (D-744).
    pub priority: u8,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::edit::EditState;

    fn id(s: &str) -> MusicTrackId {
        MusicTrackId::new(s).unwrap()
    }

    #[test]
    fn none_is_both_switches_off_and_no_track() {
        assert_eq!(
            Sound::none(),
            Sound {
                effects: false,
                music: false,
                track: None
            }
        );
        assert!(Sound::none().is_none());
        assert!(Sound::default().is_none());
        assert!(!Sound::defaults(true, false).is_none());
        assert!(!Sound::defaults(false, true).is_none());
        assert_eq!(Sound::defaults(true, true).track, None);
    }

    #[test]
    fn an_edit_without_sound_leaves_the_field_out_and_a_record_without_it_reads_none() {
        let json = serde_json::to_string(&EditState::default()).unwrap();
        assert!(!json.contains("sound"), "{json}");
        let mut value = serde_json::to_value(EditState::default()).unwrap();
        assert!(value.get("sound").is_none());
        let back: EditState = serde_json::from_value(value.clone()).unwrap();
        assert!(back.sound.is_none());
        assert_eq!(back, EditState::default());
        // A record that names a sound reads it, and writes it back.
        value["sound"] = serde_json::json!({ "effects": true, "music": true, "track": { "kind": "library", "id": "calm-lofi" } });
        let with: EditState = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(
            with.sound.track,
            Some(TrackRef::Library {
                id: id("calm-lofi")
            })
        );
        assert_eq!(serde_json::to_value(&with).unwrap(), value);
    }

    #[test]
    fn a_sound_without_a_track_leaves_the_track_out() {
        let json = serde_json::to_string(&Sound::defaults(true, false)).unwrap();
        assert_eq!(json, r#"{"effects":true,"music":false}"#);
        let own = Sound {
            track: Some(TrackRef::Own {
                id: OwnTrackId::new("0123456789abcdef").unwrap(),
            }),
            ..Sound::defaults(false, true)
        };
        let json = serde_json::to_string(&own).unwrap();
        assert_eq!(
            json,
            r#"{"effects":false,"music":true,"track":{"kind":"own","id":"0123456789abcdef"}}"#
        );
        assert_eq!(serde_json::from_str::<Sound>(&json).unwrap(), own);
    }

    #[test]
    fn a_music_track_id_is_checked_on_read() {
        for good in ["calm-lofi", "a", "upbeat-drive-2", "x".repeat(32).as_str()] {
            assert!(MusicTrackId::new(good).is_ok(), "{good}");
            assert!(
                serde_json::from_str::<MusicTrackId>(&format!("\"{good}\"")).is_ok(),
                "{good}"
            );
        }
        for bad in [
            "",
            "Calm-Lofi",
            "calm_lofi",
            "calm lofi",
            "calm/lofi",
            "café",
            "x".repeat(33).as_str(),
        ] {
            assert_eq!(
                MusicTrackId::new(bad),
                Err(SoundIdError::MusicTrackId),
                "{bad}"
            );
            assert!(
                serde_json::from_str::<MusicTrackId>(&format!("\"{bad}\"")).is_err(),
                "{bad}"
            );
        }
        assert_eq!(
            serde_json::to_string(&id("calm-lofi")).unwrap(),
            "\"calm-lofi\""
        );
    }

    #[test]
    fn an_own_track_id_is_sixteen_lower_case_hex_digits() {
        assert!(OwnTrackId::new("0123456789abcdef").is_ok());
        for bad in [
            "",
            "0123456789abcde",
            "0123456789abcdef0",
            "0123456789ABCDEF",
            "0123456789abcdeg",
        ] {
            assert_eq!(OwnTrackId::new(bad), Err(SoundIdError::OwnTrackId), "{bad}");
            assert!(
                serde_json::from_str::<OwnTrackId>(&format!("\"{bad}\"")).is_err(),
                "{bad}"
            );
        }
    }

    #[test]
    fn a_music_answer_holds_one_to_three_different_ids() {
        let ok = MusicAnswer::new(
            MusicEnergy::Calm,
            vec![id("calm-lofi"), id("calm-acoustic")],
        )
        .unwrap();
        let json = serde_json::to_string(&ok).unwrap();
        assert_eq!(
            json,
            r#"{"energy":"calm","tracks":["calm-lofi","calm-acoustic"]}"#
        );
        assert_eq!(serde_json::from_str::<MusicAnswer>(&json).unwrap(), ok);
        assert_eq!(
            MusicAnswer::new(MusicEnergy::Calm, vec![]),
            Err(MusicAnswerError)
        );
        assert_eq!(
            MusicAnswer::new(MusicEnergy::Calm, vec![id("a"), id("b"), id("c"), id("d")]),
            Err(MusicAnswerError)
        );
        assert_eq!(
            MusicAnswer::new(MusicEnergy::Calm, vec![id("a"), id("a")]),
            Err(MusicAnswerError)
        );
        for bad in [
            r#"{"energy":"calm","tracks":[]}"#,
            r#"{"energy":"calm","tracks":["a","a"]}"#,
            r#"{"energy":"calm","tracks":["a"],"x":1}"#,
        ] {
            assert!(serde_json::from_str::<MusicAnswer>(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn signals_leave_an_unmeasured_loudness_range_out() {
        let s = SpeechSignals {
            pace_wpm: 160.0,
            pause_share: 0.25,
            loudness_range_lu: None,
            emphasis_share: 0.1,
            pitch_share: 0.05,
        };
        let json = serde_json::to_string(&s).unwrap();
        assert!(!json.contains("loudness_range_lu"), "{json}");
        assert_eq!(serde_json::from_str::<SpeechSignals>(&json).unwrap(), s);
        let measured = SpeechSignals {
            loudness_range_lu: Some(6.5),
            ..s
        };
        assert!(
            serde_json::to_string(&measured)
                .unwrap()
                .contains("\"loudness_range_lu\":6.5")
        );
    }

    #[test]
    fn the_small_enums_read_as_their_ids() {
        assert_eq!(
            serde_json::to_string(&SoundBed::Music).unwrap(),
            "\"music\""
        );
        assert_eq!(
            serde_json::to_string(&SoundBed::Quiet).unwrap(),
            "\"quiet\""
        );
        assert_eq!(serde_json::to_string(&SuggestedBy::Ai).unwrap(), "\"ai\"");
        assert_eq!(serde_json::to_string(&Align::Onset).unwrap(), "\"onset\"");
        let sounds = [
            (CueSound::WhooshSoft, "whoosh-soft"),
            (CueSound::WhooshFast, "whoosh-fast"),
            (CueSound::PunchHit, "punch-hit"),
            (CueSound::Pop, "pop"),
            (CueSound::PopSoft, "pop-soft"),
            (CueSound::Click, "click"),
            (CueSound::Ding, "ding"),
            (CueSound::SwishTiny, "swish-tiny"),
        ];
        for (sound, name) in sounds {
            assert_eq!(
                serde_json::to_string(&sound).unwrap(),
                format!("\"{name}\"")
            );
        }
        let cue = SoundCue {
            at: OutMs::new(1_500),
            sound: CueSound::Pop,
            align: Align::Peak,
            rel_db: -9.0,
            priority: 3,
        };
        let json = serde_json::to_string(&cue).unwrap();
        assert_eq!(
            json,
            r#"{"at":1500,"sound":"pop","align":"peak","rel_db":-9.0,"priority":3}"#
        );
        assert_eq!(serde_json::from_str::<SoundCue>(&json).unwrap(), cue);
        let suggestion = MusicSuggestion {
            tracks: vec![id("calm-lofi")],
            from: SuggestedBy::Rules,
        };
        assert_eq!(
            serde_json::to_string(&suggestion).unwrap(),
            r#"{"tracks":["calm-lofi"],"from":"rules"}"#
        );
    }
}
