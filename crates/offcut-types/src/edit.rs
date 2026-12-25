//! The user's choices for one clip. No field changes audio, duration or timing.
//! V6.3 (v6.3 plan D-541): except `cut_restores` and `filler_cuts`, which
//! choose which of the plan's cuts the time map applies.
//! V6.4 (D-587): and `part_removals`, the parts of a short the map removes.

use std::collections::BTreeMap;
use std::collections::BTreeSet;

use serde::de::Error as _;
use serde::{Deserialize, Deserializer, Serialize};
use ts_rs::TS;

use crate::broll::{Broll, BrollIdea};
use crate::enhance::Enhance;
use crate::ids::{EventId, WordIdx};
use crate::look::Look;
use crate::plan::CutKey;
use crate::sound::Sound;

/// Caption style (PS §12.2).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum StyleId {
    #[default]
    Clean,
    Bold,
    Tech,
    /// V6.2 (v6.2implementation D-480, F-3): white Inter 800 with a soft
    /// glow, the keyword in the accent colour. After Mono in the picker; the
    /// default stays Clean.
    Glow,
    /// V6.6b (v6.6bimplementation D-678): six presets, appended; the default
    /// stays Clean. The page offers them only on a build with the
    /// `finished_look` flag; a clip stored with one is drawn with it by any
    /// build of this code. Their rows are `offcut-scene`'s `styles.rs`.
    Punch,
    Solo,
    Comic,
    Editorial,
    Neon,
    Type,
    /// V6.6b (v6.6bimplementation D-701): "Silk", appended; the default
    /// stays Clean. Offered as the six presets are, only on a build with
    /// `finished_look`; a clip stored with it is drawn with it by any build
    /// of this code.
    Silk,
}

/// Horizontal crop position: -1.0 (left) ..= 1.0 (right); 0.0 is the centre.
/// Checked in `new` and when deserializing.
#[derive(Clone, Copy, Debug, PartialEq, PartialOrd, Serialize, TS)]
pub struct CropOffset(f32);

impl CropOffset {
    /// `None` when `v` is not finite or is outside `-1.0..=1.0`.
    pub fn new(v: f32) -> Option<Self> {
        (-1.0..=1.0).contains(&v).then_some(Self(v))
    }

    pub const fn get(self) -> f32 {
        self.0
    }
}

impl<'de> Deserialize<'de> for CropOffset {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let v = f32::deserialize(deserializer)?;
        Self::new(v)
            .ok_or_else(|| D::Error::custom("a crop offset must be a finite number in -1.0..=1.0"))
    }
}

/// Where the caption block's centre sits: 0.0 at the top of the band captions
/// may use, 1.0 at its bottom (v4implementation D-171). Checked in `new` and
/// when deserializing.
#[derive(Clone, Copy, Debug, PartialEq, PartialOrd, Serialize, TS)]
pub struct CaptionPlacement(f32);

impl CaptionPlacement {
    /// `None` when `v` is not finite or is outside `0.0..=1.0`.
    pub fn new(v: f32) -> Option<Self> {
        (0.0..=1.0).contains(&v).then_some(Self(v))
    }

    pub const fn get(self) -> f32 {
        self.0
    }

    /// The default: the bottom of the band, V3's caption zone.
    pub const fn bottom() -> Self {
        Self(1.0)
    }
}

impl<'de> Deserialize<'de> for CaptionPlacement {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let v = f32::deserialize(deserializer)?;
        Self::new(v).ok_or_else(|| {
            D::Error::custom("a caption placement must be a finite number in 0.0..=1.0")
        })
    }
}

/// The serde default of `highlight_numbers`.
fn yes() -> bool {
    true
}

/// REOPENED in V4 (D-169, D-171): the last two fields. Their serde defaults
/// make a record V3 wrote read as V4's default.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
pub struct EditState {
    /// Replacement text; "" hides the word; timing never changes.
    pub word_edits: BTreeMap<WordIdx, String>,
    /// The enabled flag chosen by the user.
    pub event_overrides: BTreeMap<EventId, bool>,
    pub style: StyleId,
    pub crop_offset: CropOffset,
    #[serde(default = "CaptionPlacement::bottom")]
    pub caption_position: CaptionPlacement,
    /// Numbers in the captions in the accent colour (D-169).
    #[serde(default = "yes")]
    pub highlight_numbers: bool,
    /// REOPENED in V6.2 (v6.2implementation D-485, DC-16): the Enhance
    /// settings. Left out of the JSON when it is `Enhance::v5()`, so a state
    /// without a choice serializes as V6.1 wrote it, and a record without the
    /// field reads as `v5()`.
    #[serde(default = "Enhance::v5", skip_serializing_if = "Enhance::is_v5")]
    #[ts(optional, as = "Option<Enhance>")]
    pub enhance: Enhance,
    /// V6.3 (D-541, DC-21): the cuts the user put back, by key. Left out of
    /// the JSON while empty, so a V5 state serializes, hashes and caches as
    /// it did; a record without it reads as empty.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    #[ts(optional, as = "Option<BTreeSet<CutKey>>")]
    pub cut_restores: BTreeSet<CutKey>,
    /// V6.3 (D-541): filler-word cuts switched on. Left out while `false`.
    #[serde(default, skip_serializing_if = "is_off")]
    #[ts(optional, as = "Option<bool>")]
    pub filler_cuts: bool,
    /// V6.4 (D-587, F-10; DECLARED CHANGE): the parts of a short the user
    /// removed, by their index in the short's fixed assembly (play order).
    /// Each becomes a forced removal through `timemap::build_with_removals`,
    /// so no word index moves. Left out of the JSON while empty, so a V5 and
    /// a V6.3 state serialize, hash and cache as they did; a record without
    /// it reads as empty.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    #[ts(optional, as = "Option<BTreeSet<u32>>")]
    pub part_removals: BTreeSet<u32>,
    /// V6.6b (v6.6bimplementation D-673, DC-29): the finished look's
    /// switches. Left out of the JSON while it is `Look::none()`, so a state
    /// of before V6.6b serializes, hashes and caches as it did; a record
    /// without the field reads as `none()`.
    #[serde(default = "Look::none", skip_serializing_if = "Look::is_none")]
    #[ts(optional, as = "Option<Look>")]
    pub look: Look,
    /// V6.7 (v6.7implementation D-748, DC-35): the clip's music and sound
    /// effects switches and its track. Left out of the JSON while it is
    /// `Sound::none()`, so a state of before V6.7 serializes, hashes and
    /// caches as it did; a record without the field reads as `none()`.
    #[serde(default = "Sound::none", skip_serializing_if = "Sound::is_none")]
    #[ts(optional, as = "Option<Sound>")]
    pub sound: Sound,
    /// V6.8 (v6.8implementation D-845, D-854, DC-46): the clip's B-rolls, the
    /// AI's and the person's. Left out of the JSON while empty, as are the two
    /// members below, so a state of before V6.8 serializes, hashes and caches
    /// as it did; a record without them reads as none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<Broll>>")]
    pub broll: Vec<Broll>,
    /// V6.8 (D-880, DC-46): the AI's suggestions, words and a search. Kept
    /// with the edit, never drawn.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<BrollIdea>>")]
    pub broll_ideas: Vec<BrollIdea>,
    /// V6.8 (D-855, DC-46): the short zoom at a short's joins.
    #[serde(default, skip_serializing_if = "is_off")]
    #[ts(optional, as = "Option<bool>")]
    pub join_zoom: bool,
    /// V6.10 (D-1125): this short is drawn without the person's brand. Left out while false.
    #[serde(default, skip_serializing_if = "is_off")]
    #[ts(optional, as = "Option<bool>")]
    pub brand_off: bool,
}

/// The serde skip of `filler_cuts`: `false` is not written.
fn is_off(on: &bool) -> bool {
    !*on
}

impl Default for EditState {
    /// No edits, no overrides, `StyleId::Clean`, offset `0.0`, captions at
    /// the bottom, numbers highlighted.
    fn default() -> Self {
        Self {
            word_edits: BTreeMap::new(),
            event_overrides: BTreeMap::new(),
            style: StyleId::Clean,
            crop_offset: CropOffset(0.0),
            caption_position: CaptionPlacement::bottom(),
            highlight_numbers: true,
            enhance: Enhance::v5(),
            cut_restores: BTreeSet::new(),
            filler_cuts: false,
            part_removals: BTreeSet::new(),
            look: Look::none(),
            sound: Sound::none(),
            broll: Vec::new(),
            broll_ideas: Vec::new(),
            join_zoom: false,
            brand_off: false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crop_offset_accepts_only_minus_one_to_one() {
        for ok in [-1.0, -0.5, 0.0, 0.25, 1.0] {
            assert_eq!(CropOffset::new(ok).map(CropOffset::get), Some(ok));
        }
        for bad in [
            -1.001,
            1.001,
            2.0,
            f32::NAN,
            f32::INFINITY,
            f32::NEG_INFINITY,
        ] {
            assert_eq!(CropOffset::new(bad), None, "{bad} was accepted");
        }
    }

    #[test]
    fn crop_offset_deserializes_through_new() {
        let offset = CropOffset::new(-0.5).unwrap();
        assert_eq!(serde_json::to_string(&offset).unwrap(), "-0.5");
        assert_eq!(serde_json::from_str::<CropOffset>("-0.5").unwrap(), offset);
        assert!(serde_json::from_str::<CropOffset>("1.5").is_err());
        assert!(serde_json::from_str::<CropOffset>("-1.01").is_err());
    }

    #[test]
    fn style_id_serializes_as_snake_case_and_defaults_to_clean() {
        let cases = [
            (StyleId::Clean, "clean"),
            (StyleId::Bold, "bold"),
            (StyleId::Tech, "tech"),
        ];
        for (style, name) in cases {
            let json = serde_json::to_string(&style).unwrap();
            assert_eq!(json, format!("\"{name}\""));
            assert_eq!(serde_json::from_str::<StyleId>(&json).unwrap(), style);
        }
        assert_eq!(StyleId::default(), StyleId::Clean);
    }

    #[test]
    fn glow_is_the_fourth_style_and_serializes_as_glow() {
        let json = serde_json::to_string(&StyleId::Glow).unwrap();
        assert_eq!(json, "\"glow\"");
        assert_eq!(
            serde_json::from_str::<StyleId>(&json).unwrap(),
            StyleId::Glow
        );
        // Appended: the default is still Clean.
        assert_eq!(StyleId::default(), StyleId::Clean);
    }

    #[test]
    fn the_six_presets_are_appended_and_serialize_by_their_names() {
        // V6.6b (D-678): after Glow, in this order; the default is still Clean.
        let cases = [
            (StyleId::Punch, "punch"),
            (StyleId::Solo, "solo"),
            (StyleId::Comic, "comic"),
            (StyleId::Editorial, "editorial"),
            (StyleId::Neon, "neon"),
            (StyleId::Type, "type"),
        ];
        for (style, name) in cases {
            let json = serde_json::to_string(&style).unwrap();
            assert_eq!(json, format!("\"{name}\""));
            assert_eq!(serde_json::from_str::<StyleId>(&json).unwrap(), style);
        }
        assert_eq!(StyleId::default(), StyleId::Clean);
        // A name no build knows is refused, as before.
        assert!(serde_json::from_str::<StyleId>("\"sparkle\"").is_err());
    }

    #[test]
    fn silk_is_appended_after_type_and_serializes_by_its_name() {
        // V6.6b (D-701): the eleventh style; the default is still Clean.
        let json = serde_json::to_string(&StyleId::Silk).unwrap();
        assert_eq!(json, "\"silk\"");
        assert_eq!(
            serde_json::from_str::<StyleId>(&json).unwrap(),
            StyleId::Silk
        );
        assert_eq!(StyleId::default(), StyleId::Clean);
        // The names of before are read as before.
        let type_on = serde_json::from_str::<StyleId>("\"type\"").unwrap();
        assert_eq!(type_on, StyleId::Type);
        assert!(serde_json::from_str::<StyleId>("\"Silk\"").is_err());
    }

    #[test]
    fn default_edit_state_has_no_edits() {
        let state = EditState::default();
        assert!(state.word_edits.is_empty());
        assert!(state.event_overrides.is_empty());
        assert_eq!(state.style, StyleId::Clean);
        assert_eq!(state.crop_offset.get(), 0.0);
        assert_eq!(
            serde_json::to_string(&state).unwrap(),
            r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0.0,"caption_position":1.0,"highlight_numbers":true}"#
        );
    }

    #[test]
    fn edit_state_round_trips_with_ids_as_map_keys() {
        let mut state = EditState::default();
        state
            .word_edits
            .insert(WordIdx::new(3), "ten thousand".to_owned());
        state.word_edits.insert(WordIdx::new(9), String::new());
        state.event_overrides.insert(EventId::new(u64::MAX), false);
        state.style = StyleId::Tech;
        state.crop_offset = CropOffset::new(0.25).unwrap();

        let value = serde_json::to_value(&state).unwrap();
        assert_eq!(
            value,
            serde_json::json!({
                "word_edits": { "3": "ten thousand", "9": "" },
                "event_overrides": { "18446744073709551615": false },
                "style": "tech",
                "crop_offset": 0.25,
                "caption_position": 1.0,
                "highlight_numbers": true,
            })
        );
        assert_eq!(serde_json::from_value::<EditState>(value).unwrap(), state);
    }

    #[test]
    fn a_v3_record_reads_with_the_two_v4_defaults() {
        let v3 = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0}"#;
        let state: EditState = serde_json::from_str(v3).unwrap();
        assert_eq!(state.caption_position.get(), 1.0);
        assert!(state.highlight_numbers);
        assert_eq!(state, EditState::default());
    }

    #[test]
    fn caption_placement_accepts_only_zero_to_one() {
        for ok in [0.0, 0.15, 0.55, 1.0] {
            assert_eq!(
                CaptionPlacement::new(ok).map(CaptionPlacement::get),
                Some(ok)
            );
        }
        for bad in [f32::NAN, f32::INFINITY, f32::NEG_INFINITY, -0.01, 1.01] {
            assert_eq!(CaptionPlacement::new(bad), None, "{bad} was accepted");
        }
        assert_eq!(CaptionPlacement::bottom().get(), 1.0);
    }

    #[test]
    fn caption_placement_deserializes_through_new() {
        let at = CaptionPlacement::new(0.55).unwrap();
        assert_eq!(serde_json::to_string(&at).unwrap(), "0.55");
        assert_eq!(
            serde_json::from_str::<CaptionPlacement>("0.55").unwrap(),
            at
        );
        // JSON has no NaN or infinity; the nearest a record can come is a
        // number outside the range, or a value that is not a number.
        for bad in ["-0.01", "1.01", "1e39", "null", "\"1\""] {
            assert!(
                serde_json::from_str::<CaptionPlacement>(bad).is_err(),
                "{bad}"
            );
        }
        let json = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0,"caption_position":1.5}"#;
        let error = serde_json::from_str::<EditState>(json)
            .unwrap_err()
            .to_string();
        assert!(error.contains("caption placement"), "{error}");
        let off = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0,"caption_position":0.15,"highlight_numbers":false}"#;
        let state: EditState = serde_json::from_str(off).unwrap();
        assert_eq!(
            (state.caption_position.get(), state.highlight_numbers),
            (0.15, false)
        );
    }

    // V6.2 (D-485, DC-16): `enhance`.

    /// `default_edit_state_has_no_edits`' literal at `b73fea5`.
    const V61_DEFAULT: &str = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0.0,"caption_position":1.0,"highlight_numbers":true}"#;

    #[test]
    fn a_v5_state_serializes_as_v6_1_wrote_it() {
        let state = EditState::default();
        assert!(state.enhance.is_v5());
        assert_eq!(serde_json::to_string(&state).unwrap(), V61_DEFAULT);
        let edited = EditState {
            style: StyleId::Bold,
            enhance: Enhance::v5(),
            ..EditState::default()
        };
        let json = serde_json::to_string(&edited).unwrap();
        assert!(!json.contains("enhance"), "{json}");
    }

    #[test]
    fn a_record_without_the_field_reads_v5() {
        let state: EditState = serde_json::from_str(V61_DEFAULT).unwrap();
        assert_eq!(state.enhance, Enhance::v5());
        assert_eq!(state, EditState::default());
        let v3 = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0}"#;
        let state: EditState = serde_json::from_str(v3).unwrap();
        assert_eq!(state.enhance, Enhance::v5());
    }

    #[test]
    fn motion_on_round_trips() {
        let mut state = EditState {
            enhance: Enhance::defaults(true),
            ..EditState::default()
        };
        let value = serde_json::to_value(&state).unwrap();
        assert_eq!(
            value["enhance"],
            serde_json::json!({ "voice": "clean", "motion": true })
        );
        assert_eq!(serde_json::from_value::<EditState>(value).unwrap(), state);
        state.enhance = Enhance {
            voice: crate::enhance::VoiceMode::Level,
            motion: false,
        };
        let json = serde_json::to_string(&state).unwrap();
        assert_eq!(serde_json::from_str::<EditState>(&json).unwrap(), state);
    }

    /// A V6.1 build (rollback, §14.4) reads a V6.2 record that carries the
    /// field: `EditState` at `b73fea5` does not deny unknown fields.
    #[test]
    fn a_v6_1_reader_accepts_a_v6_2_record() {
        #[derive(Deserialize)]
        struct EditStateV61 {
            word_edits: BTreeMap<WordIdx, String>,
            event_overrides: BTreeMap<EventId, bool>,
            style: StyleId,
            crop_offset: CropOffset,
            #[serde(default = "CaptionPlacement::bottom")]
            caption_position: CaptionPlacement,
            #[serde(default = "yes")]
            highlight_numbers: bool,
        }
        let state = EditState {
            style: StyleId::Tech,
            enhance: Enhance::defaults(true),
            ..EditState::default()
        };
        let json = serde_json::to_string(&state).unwrap();
        assert!(
            json.contains(r#""enhance":{"voice":"clean","motion":true}"#),
            "{json}"
        );
        let old: EditStateV61 = serde_json::from_str(&json).unwrap();
        assert_eq!(
            (
                old.word_edits.len(),
                old.event_overrides.len(),
                old.style,
                old.crop_offset.get(),
                old.caption_position.get(),
                old.highlight_numbers,
            ),
            (0, 0, StyleId::Tech, 0.0, 1.0, true)
        );
    }

    #[test]
    fn the_typescript_field_is_optional() {
        let ts = EditState::decl(&ts_rs::Config::default());
        assert!(ts.contains("enhance?: Enhance"), "{ts}");
    }

    #[test]
    fn edit_state_with_a_bad_crop_offset_is_rejected() {
        let json = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":3.0}"#;
        assert!(serde_json::from_str::<EditState>(json).is_err());
    }

    // V6.3 (v6.3 plan D-541): `cut_restores` and `filler_cuts`.

    fn key(cut: &crate::plan::Cut) -> CutKey {
        CutKey::of(cut).unwrap()
    }

    #[test]
    fn a_v5_state_still_serializes_as_v6_1_wrote_it() {
        let state = EditState::default();
        assert!(state.cut_restores.is_empty() && !state.filler_cuts);
        assert_eq!(serde_json::to_string(&state).unwrap(), V61_DEFAULT);
    }

    #[test]
    fn a_record_without_the_cut_fields_reads_them_empty() {
        for json in [
            V61_DEFAULT,
            r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0}"#,
        ] {
            let state: EditState = serde_json::from_str(json).unwrap();
            assert!(state.cut_restores.is_empty(), "{json}");
            assert!(!state.filler_cuts, "{json}");
        }
        assert_eq!(
            serde_json::from_str::<EditState>(V61_DEFAULT).unwrap(),
            EditState::default()
        );
    }

    #[test]
    fn a_state_with_one_restore_round_trips() {
        let gap = crate::plan::Cut::Gap {
            after: WordIdx::new(12),
            keep: crate::units::DurMs::new(200),
        };
        let state = EditState {
            cut_restores: BTreeSet::from([key(&gap)]),
            ..EditState::default()
        };
        let json = serde_json::to_string(&state).unwrap();
        assert_eq!(
            json,
            r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0.0,"caption_position":1.0,"highlight_numbers":true,"cut_restores":["gap:12"]}"#
        );
        assert_eq!(serde_json::from_str::<EditState>(&json).unwrap(), state);
    }

    #[test]
    fn filler_cuts_on_round_trips_and_off_is_left_out() {
        let on = EditState {
            filler_cuts: true,
            ..EditState::default()
        };
        let json = serde_json::to_string(&on).unwrap();
        assert!(json.ends_with(r#","filler_cuts":true}"#), "{json}");
        assert_eq!(serde_json::from_str::<EditState>(&json).unwrap(), on);
        let off = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0.0,"caption_position":1.0,"highlight_numbers":true,"filler_cuts":false}"#;
        let read: EditState = serde_json::from_str(off).unwrap();
        assert_eq!(serde_json::to_string(&read).unwrap(), V61_DEFAULT);
    }

    #[test]
    fn restores_are_kept_sorted_and_a_bad_key_is_refused_on_read() {
        let json = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0,"cut_restores":["words:3","lead","gap:9","gap:10"]}"#;
        let state: EditState = serde_json::from_str(json).unwrap();
        let keys: Vec<&str> = state.cut_restores.iter().map(CutKey::as_str).collect();
        assert_eq!(keys, ["gap:10", "gap:9", "lead", "words:3"]);
        let bad = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0,"cut_restores":["keep_gap:3"]}"#;
        assert!(serde_json::from_str::<EditState>(bad).is_err());
    }

    #[test]
    fn the_typescript_cut_fields_are_optional() {
        let ts = EditState::decl(&ts_rs::Config::default());
        assert!(ts.contains("cut_restores?: Array<CutKey>"), "{ts}");
        assert!(ts.contains("filler_cuts?: boolean"), "{ts}");
    }

    // V6.4 (D-587): `part_removals`.

    /// A V6.3 state with a restore and the filler switch, as V6.3 wrote it.
    const V63_EDIT: &str = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0.0,"caption_position":1.0,"highlight_numbers":true,"cut_restores":["gap:12"],"filler_cuts":true}"#;

    #[test]
    fn a_v5_and_a_v6_3_edit_serialize_and_hash_unchanged() {
        assert!(EditState::default().part_removals.is_empty());
        assert_eq!(
            serde_json::to_string(&EditState::default()).unwrap(),
            V61_DEFAULT
        );
        let v63: EditState = serde_json::from_str(V63_EDIT).unwrap();
        assert!(v63.part_removals.is_empty());
        assert_eq!(serde_json::to_string(&v63).unwrap(), V63_EDIT);
    }

    #[test]
    fn part_removals_round_trip_sorted_and_empty_is_left_out() {
        let state = EditState {
            part_removals: BTreeSet::from([2, 0]),
            ..EditState::default()
        };
        let json = serde_json::to_string(&state).unwrap();
        assert!(json.ends_with(r#","part_removals":[0,2]}"#), "{json}");
        assert_eq!(serde_json::from_str::<EditState>(&json).unwrap(), state);
        let empty = r#"{"word_edits":{},"event_overrides":{},"style":"clean","crop_offset":0.0,"caption_position":1.0,"highlight_numbers":true,"part_removals":[]}"#;
        let read: EditState = serde_json::from_str(empty).unwrap();
        assert_eq!(serde_json::to_string(&read).unwrap(), V61_DEFAULT);
        let ts = EditState::decl(&ts_rs::Config::default());
        assert!(ts.contains("part_removals?: Array<number>"), "{ts}");
    }
    // V6.10 (D-1125): `brand_off`.

    /// An edit as V6.9 stores it: a sound, a B-roll, the short zoom at the joins.
    const V69_EDIT: &str = r#"{"word_edits":{"3":"ten"},"event_overrides":{"9":false},"style":"bold","crop_offset":0.25,"caption_position":0.5,"highlight_numbers":true,"look":{"progress_bar":true,"reveal":true,"glass":false},"broll":[{"id":"00ff00ff00ff00ff","at":{"kind":"words","start":4,"end":9},"asset":{"id":"0123456789abcdef","picture":false,"width":1080,"height":1920,"rotation":"r90","duration":6000,"start":700},"fit":"cover","by":"person"}],"join_zoom":true}"#;

    #[test]
    fn an_edit_of_v6_9_is_written_back_byte_for_byte() {
        for stored in [V61_DEFAULT, V63_EDIT, V69_EDIT] {
            let read: EditState = serde_json::from_str(stored).unwrap();
            assert!(!read.brand_off);
            assert_eq!(serde_json::to_string(&read).unwrap(), stored);
        }
    }

    #[test]
    fn brand_off_is_written_last_and_only_when_on() {
        let mut state: EditState = serde_json::from_str(V69_EDIT).unwrap();
        state.brand_off = true;
        let json = serde_json::to_string(&state).unwrap();
        let (before, _) = V69_EDIT.rsplit_once('}').unwrap();
        assert_eq!(json, format!(r#"{before},"brand_off":true}}"#));
        assert_eq!(serde_json::from_str::<EditState>(&json).unwrap(), state);
        // Written out as off, it is left out again.
        let off: EditState =
            serde_json::from_str(&json.replace("off\":true", "off\":false")).unwrap();
        assert_eq!(serde_json::to_string(&off).unwrap(), V69_EDIT);
        let ts = EditState::decl(&ts_rs::Config::default());
        assert!(ts.contains("brand_off?: boolean"), "{ts}");
    }
}
