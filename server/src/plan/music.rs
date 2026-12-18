//! V6.7 (v6.7implementation D-750, D-746, P348): the music answer in the same
//! `/plan` call. A request that carries `music` (catalog 4 and this server's
//! library only) gets prompt 4m and the "Speech signals" block, computed from
//! its own words and loudness range; the model's `music` is taken out of the
//! answer before today's parse, which reads the rest as it always has. The
//! music parse is lenient: a missing, null or malformed `music` gives `None`,
//! never a retry note, a second call or `PlanInvalid`. A request without
//! `music` never reaches anything here but `accepts`: its texts and its
//! answer are today's, byte for byte. Nothing here logs a word or the
//! model's text (D-464).

use offcut_api_types::{MusicAsk, PlanWord};
use offcut_plan::prompt_music::{output_schema_v4m, signals_block, system_prompt_v4m};
use offcut_plan::signals::{SignalWord, speech_signals};
use offcut_plan::{CATALOG_LOOK, MUSIC_LIBRARY, library};
use offcut_types::{DurMs, MUSIC_TRACKS_MAX, MusicAnswer, MusicEnergy, MusicTrackId};
use serde_json::Value;

/// The system text, the schema and the user message of a request.
pub type Texts = (String, Value, String);

/// Whether the request's `music` may be answered: none, or catalog 4 with
/// this server's library. Anything else is the route's 409 `PlanCatalog`.
pub fn accepts(catalog: u32, music: Option<&MusicAsk>) -> bool {
    music.is_none_or(|ask| catalog == CATALOG_LOOK && ask.library == MUSIC_LIBRARY)
}

/// The words as the signals read them.
fn signal_words(words: &[PlanWord]) -> Vec<SignalWord> {
    words
        .iter()
        .map(|w| SignalWord {
            start: w.start,
            end: w.end,
            energy_z: w.energy_z,
            pitch_z: w.pitch_z,
        })
        .collect()
}

/// The texts of a request: with `music` (at catalog 4), prompt 4m, its schema
/// and the user message followed by the signals block; otherwise `before`,
/// as it is. The route calls it only when the request carries `music`.
pub fn texts_for(
    catalog: u32,
    cuts: bool,
    music: Option<&MusicAsk>,
    words: &[PlanWord],
    duration: DurMs,
    before: Texts,
) -> Texts {
    match music {
        Some(ask) if catalog == CATALOG_LOOK => {
            let signals = speech_signals(&signal_words(words), duration, ask.loudness_range_lu);
            let (_, _, user) = before;
            (
                system_prompt_v4m(cuts),
                output_schema_v4m(cuts),
                format!("{user}{}", signals_block(&signals)),
            )
        }
        Some(_) | None => before,
    }
}

/// The answer's `music`, read leniently: an object with a known `energy` and
/// a list of ids; the ids this server's library knows are kept in order,
/// duplicates dropped, at most `MUSIC_TRACKS_MAX`. Anything else, or no id
/// left, is `None`.
pub fn music_answer(value: Option<&Value>) -> Option<MusicAnswer> {
    let fields = value?.as_object()?;
    let energy: MusicEnergy = serde_json::from_value(fields.get("energy")?.clone()).ok()?;
    let known = library(MUSIC_LIBRARY).unwrap_or_default();
    let mut tracks: Vec<MusicTrackId> = Vec::new();
    for written in fields.get("tracks")?.as_array()? {
        let Some(id) = written.as_str().and_then(|id| MusicTrackId::new(id).ok()) else {
            continue;
        };
        let in_library = known.iter().any(|t| t.id == id.as_str());
        if in_library && !tracks.contains(&id) && tracks.len() < MUSIC_TRACKS_MAX {
            tracks.push(id);
        }
    }
    MusicAnswer::new(energy, tracks).ok()
}

/// The model's text with its `music` taken out and `music: null` in its
/// place, and the music answer read from it. A request that did not ask
/// (`asked` false), and a text that is not one JSON object, come back as they
/// are with no answer: today's parse reads them, and fails them, as before.
pub fn take_music(text: String, asked: bool) -> (String, Option<MusicAnswer>) {
    if !asked {
        return (text, None);
    }
    let Ok(Value::Object(mut fields)) = serde_json::from_str::<Value>(&text) else {
        return (text, None);
    };
    let answer = music_answer(fields.get("music"));
    fields.insert("music".to_owned(), Value::Null);
    match serde_json::to_string(&Value::Object(fields)) {
        Ok(rest) => (rest, answer),
        Err(_) => (text, None),
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::indexing_slicing)]

    use offcut_plan::prompt::{output_schema_v4, system_prompt_v4};
    use offcut_types::TimeMs;
    use serde_json::json;

    use super::*;

    fn ask(library: u32) -> MusicAsk {
        MusicAsk {
            library,
            loudness_range_lu: Some(6.5),
        }
    }

    fn word(start: u32, end: u32) -> PlanWord {
        PlanWord {
            text: "w".to_owned(),
            start: TimeMs::new(start),
            end: TimeMs::new(end),
            energy_z: 0.0,
            pitch_z: 0.0,
        }
    }

    #[test]
    fn music_is_accepted_only_at_catalog_4_with_this_library() {
        assert!(accepts(2, None));
        assert!(accepts(4, None));
        assert!(accepts(4, Some(&ask(MUSIC_LIBRARY))));
        assert!(!accepts(2, Some(&ask(MUSIC_LIBRARY))));
        assert!(!accepts(4, Some(&ask(MUSIC_LIBRARY + 1))));
        assert!(!accepts(4, Some(&ask(0))));
    }

    #[test]
    fn a_music_request_gets_prompt_4m_and_the_signals_block() {
        let before = (
            "system".to_owned(),
            json!({}),
            "DURATION 1000\n\n".to_owned(),
        );
        let words = [word(0, 200), word(250, 400)];
        for cuts in [false, true] {
            let (system, schema, user) = texts_for(
                4,
                cuts,
                Some(&ask(1)),
                &words,
                DurMs::new(1000),
                before.clone(),
            );
            assert_eq!(system, system_prompt_v4m(cuts));
            assert_eq!(schema, output_schema_v4m(cuts));
            assert!(
                user.starts_with("DURATION 1000\n\nSpeech signals: "),
                "{user}"
            );
            assert!(user.contains("loudness range 6.5 LU (steady)"), "{user}");
            assert!(user.ends_with(".\n"));
            assert!(system.starts_with(&system_prompt_v4(cuts)));
            assert_ne!(schema, output_schema_v4(cuts));
        }
        // Without `music`, or at another catalog, `before` as it is.
        let words = [word(0, 200)];
        assert_eq!(
            texts_for(4, false, None, &words, DurMs::new(1000), before.clone()),
            before
        );
        assert_eq!(
            texts_for(
                2,
                false,
                Some(&ask(1)),
                &words,
                DurMs::new(1000),
                before.clone()
            ),
            before
        );
    }

    #[test]
    fn the_music_answer_keeps_known_ids_in_order() {
        let value = json!({ "energy": "calm", "tracks": ["calm-lofi", "nope", "calm-lofi", 3, "Bad Id", "steady-podcast", "upbeat-hype", "calm-ambient"] });
        let answer = music_answer(Some(&value)).unwrap();
        assert_eq!(answer.energy, MusicEnergy::Calm);
        let ids: Vec<&str> = answer.tracks.iter().map(MusicTrackId::as_str).collect();
        assert_eq!(ids, ["calm-lofi", "steady-podcast", "upbeat-hype"]);
    }

    #[test]
    fn a_missing_null_or_malformed_music_is_none() {
        for value in [
            None,
            Some(json!(null)),
            Some(json!("calm-lofi")),
            Some(json!(["calm-lofi"])),
            Some(json!({ "energy": "loud", "tracks": ["calm-lofi"] })),
            Some(json!({ "tracks": ["calm-lofi"] })),
            Some(json!({ "energy": "calm" })),
            Some(json!({ "energy": "calm", "tracks": "calm-lofi" })),
            Some(json!({ "energy": "calm", "tracks": [] })),
            Some(json!({ "energy": "calm", "tracks": ["gone", 7] })),
        ] {
            assert_eq!(music_answer(value.as_ref()), None, "{value:?}");
        }
    }

    #[test]
    fn take_music_leaves_null_in_its_place() {
        let text = r#"{"cuts":[],"items":[],"music":{"energy":"upbeat","tracks":["upbeat-funk"]}}"#;
        let (rest, answer) = take_music(text.to_owned(), true);
        let rest: Value = serde_json::from_str(&rest).unwrap();
        assert_eq!(rest, json!({ "cuts": [], "items": [], "music": null }));
        assert_eq!(
            answer.unwrap().tracks,
            [MusicTrackId::new("upbeat-funk").unwrap()]
        );
        // Garbage music: null in its place, no answer.
        let (rest, answer) = take_music(r#"{"items":[],"music":"lots"}"#.to_owned(), true);
        assert_eq!(
            serde_json::from_str::<Value>(&rest).unwrap(),
            json!({ "items": [], "music": null })
        );
        assert_eq!(answer, None);
    }

    #[test]
    fn a_request_that_did_not_ask_and_a_text_that_is_not_an_object_are_untouched() {
        let text = r#"{"items":[],"music":{"energy":"calm","tracks":["calm-lofi"]}}"#;
        assert_eq!(take_music(text.to_owned(), false), (text.to_owned(), None));
        for odd in ["", "  ", "not json", "[1,2]", "3"] {
            assert_eq!(take_music(odd.to_owned(), true), (odd.to_owned(), None));
        }
    }
}
