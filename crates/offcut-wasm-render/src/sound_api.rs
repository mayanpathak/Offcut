//! V6.7 (v6.7implementation D-732, §6): the render worker's sound entries.
//! P332 adds the first: the music library's ids as `offcut-plan` holds them,
//! so a page test can hold them equal to the page's manifest
//! (`web/src/config/sound/library-v1.json`). Later prompts add the cue list
//! (P339) and the choice of track (P346) here. P339: `sound_cues`, the kept
//! cues of the session's scene (D-745).

use offcut_plan::signals::{SignalWord, music_of as suggestion_of, speech_signals as signals_of};
use offcut_render::scene::Scene;
use offcut_types::{DurMs, MusicAnswer, SoundCue, SpeechSignals, TimeMs};
use serde::Deserialize;
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::session::RenderSession;
use crate::{from_js, to_js};

/// The ids of the library this code ships (`MUSIC_LIBRARY`), in its order.
#[wasm_bindgen]
pub fn music_library_ids() -> Result<JsValue, JsValue> {
    to_js(&offcut_plan::music_library::music_library_ids())
}

/// V6.7 (P346): one word as the page gives it: its times and prosody. Other
/// fields (a `PlanWord`'s text) are ignored, so the page may pass its plan
/// words as they are.
#[derive(Deserialize)]
struct SignalWordIn {
    start: TimeMs,
    end: TimeMs,
    energy_z: f32,
    pitch_z: f32,
}

fn signal_words(words: Vec<SignalWordIn>) -> Vec<SignalWord> {
    words
        .into_iter()
        .map(|w| SignalWord {
            start: w.start,
            end: w.end,
            energy_z: w.energy_z,
            pitch_z: w.pitch_z,
        })
        .collect()
}

/// V6.7 (P346, D-746): the speech signals of `words` over a clip of
/// `duration_ms`, with the loudness range the audio worker measured
/// (`offcut_plan::speech_signals`, the server's own function).
#[wasm_bindgen]
pub fn speech_signals(
    words: JsValue,
    duration_ms: u32,
    loudness_range_lu: Option<f32>,
) -> Result<JsValue, JsValue> {
    let words: Vec<SignalWordIn> = from_js(words, "words")?;
    to_js(&signals_of(
        &signal_words(words),
        DurMs::new(duration_ms),
        loudness_range_lu,
    ))
}

/// V6.7 (P346, D-751, D-753): the clip's suggestion: the AI's known ids, else
/// the rules' track for the signals' mood (`offcut_plan::music_of`). `answer`
/// is the plan's `music`, `null` or `undefined` when none is held.
#[wasm_bindgen]
pub fn music_of(answer: JsValue, signals: JsValue, clip: &str) -> Result<JsValue, JsValue> {
    let answer: Option<MusicAnswer> = from_js(answer, "answer")?;
    let signals: SpeechSignals = from_js(signals, "signals")?;
    to_js(&suggestion_of(answer.as_ref(), &signals, clip))
}

/// V6.7 (P339, D-745): the cues of `scene`, kept (`Scene::sound_cues`); none
/// without a scene.
fn cues_of(scene: Option<&Scene>) -> Vec<SoundCue> {
    scene.map(Scene::sound_cues).unwrap_or_default()
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.7 (P339, D-745): the kept sound cues of the scene the session holds,
    /// in time order: numbers and ids only (`at`, `sound`, `align`, `rel_db`,
    /// `priority`), no word of the clip. `[]` before a scene is set. The page
    /// gives them to the audio worker's `mixProgram`.
    pub fn sound_cues(&self) -> Result<JsValue, JsValue> {
        // V6.8 (P410, plan 6.2, DC-59): with the layers' own cues, thinned together.
        to_js(
            &self
                .scene
                .as_ref()
                .map_or_else(|| cues_of(None), |scene| self.layers.cues(scene)),
        )
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used)]

    use offcut_plan::{MUSIC_LIBRARY, library};

    #[test]
    fn the_ids_are_the_shipped_library_s_in_its_order() {
        let ids = offcut_plan::music_library::music_library_ids();
        let tracks = library(MUSIC_LIBRARY).unwrap();
        assert_eq!(ids.len(), tracks.len());
        assert!(ids.iter().zip(tracks).all(|(id, t)| *id == t.id));
    }

    #[test]
    fn no_scene_has_no_cue() {
        assert_eq!(super::cues_of(None), []);
    }

    /// QT12: the scene of a 10 s portrait clip whose rules plan draws one
    /// number, "3,000", at its word (1,180 ms).
    fn a_number_s_scene() -> super::Scene {
        use std::collections::BTreeMap;

        use offcut_plan::{PlanConfig, from_rules, validate};
        use offcut_render::scene::{FontSet, SceneInput, Theme, build_scene};
        use offcut_types::{
            BitsPerSec, ClipInfo, Confidence, DetectedEvent, DurMs, EditState, EventId, EventKind,
            EventParams, ExportProfile, Hz, Orientation, ProfileKind, Px, Quantity, Rotation, Span,
            StyleId, TimeMap, TimeMs, Transcript, Unit, WordIdx, WordRange,
        };

        let word = |text: &str, start: u32, end: u32| serde_json::json!({ "text": text, "start_ms": start, "end_ms": end, "confidence": 1.0 });
        let transcript: Transcript = serde_json::from_value(serde_json::json!({
            "words": [
                word("We", 500, 700),
                word("crossed", 780, 1_100),
                word("3000", 1_180, 1_600),
                word("users.", 1_680, 2_000),
            ],
            "sentences": [{ "words": { "start": 0, "end": 4 }, "start_ms": 500, "end_ms": 2_000 }],
            "numbers": [],
            "model_version": "test",
        }))
        .unwrap();
        let number = DetectedEvent {
            id: EventId::new(1),
            kind: EventKind::NumberReveal,
            span: Span::new(TimeMs::new(1_180), TimeMs::new(1_600)).unwrap(),
            anchors: WordRange {
                start: WordIdx::new(2),
                end: WordIdx::new(3),
            },
            params: EventParams::NumberReveal {
                value: Quantity {
                    value: 3_000.0,
                    unit: Unit::None,
                    display: "3,000".to_owned(),
                },
                label: None,
            },
            confidence: Confidence::new(1.0).unwrap(),
            enabled: true,
        };
        let rules = from_rules(&[number], &transcript);
        let (plan, dropped) =
            validate(rules, &transcript, &BTreeMap::new(), &PlanConfig::default()).unwrap();
        assert_eq!(dropped, [], "the number is kept");
        build_scene(SceneInput {
            transcript: &transcript,
            plan: &plan,
            edit: &EditState::default(),
            clip: &ClipInfo {
                duration: DurMs::new(10_000),
                display_width: Px::new(1080),
                display_height: Px::new(1920),
                rotation: Rotation::R0,
                orientation: Orientation::Portrait,
                is_vfr: false,
                video_codec_string: "avc1.640028".to_owned(),
                audio_codec_string: "mp4a.40.2".to_owned(),
                audio_sample_rate: Hz::new(48_000),
                audio_channels: 2,
            },
            profile: &ExportProfile {
                kind: ProfileKind::Preview,
                width: Px::new(540),
                height: Px::new(960),
                watermark: false,
                video_bitrate: BitsPerSec::new(4_000_000),
                audio_bitrate: BitsPerSec::new(128_000),
            },
            time_map: &TimeMap::identity(DurMs::new(10_000)),
            theme: &Theme::default_for(StyleId::Clean),
            fonts: &FontSet::embedded(),
        })
        .unwrap()
    }

    /// QT12 (D-745): what the page asks the session for is the scene's own
    /// kept list: a scene that draws a number gives its one ding.
    #[test]
    fn a_scene_gives_its_own_kept_cues() {
        let scene = a_number_s_scene();
        let cues = super::cues_of(Some(&scene));
        assert_eq!(cues, scene.sound_cues());
        assert_eq!(cues.len(), 1, "{cues:?}");
        let ding = cues.first().unwrap();
        assert_eq!(ding.sound, offcut_types::CueSound::Ding);
        assert!((1_180..1_600).contains(&ding.at.get()), "{ding:?}");
    }

    #[test]
    fn a_plan_word_is_read_as_a_signal_word() {
        let json = r#"[{"text":"hi","start":100,"end":400,"energy_z":1.6,"pitch_z":-0.2}]"#;
        let words: Vec<super::SignalWordIn> = serde_json::from_str(json).unwrap();
        let words = super::signal_words(words);
        assert_eq!(words.len(), 1);
        let word = words.first().unwrap();
        assert_eq!((word.start.get(), word.end.get()), (100, 400));
        assert!((word.energy_z - 1.6).abs() < 1e-6);
    }
}
