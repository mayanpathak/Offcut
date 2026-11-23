//! The labelled set as the plan tests read it (v3implementation §17.5): a
//! written file timed by the labelled tests' rule, an ASR file with its own
//! words and prosody, and the file's word edits. Shared by `rules_cuts.rs`
//! and `timemap_build.rs` (`#[path]`).

use std::collections::BTreeMap;
use std::path::PathBuf;

use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{Prosody, Transcript, WordIdx, WordProsody};
use serde_json::Value;

pub fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

pub struct Labelled {
    pub name: String,
    pub t: Transcript,
    pub p: Prosody,
    pub edits: BTreeMap<WordIdx, String>,
}

/// A written file timed as the labelled tests time it (v3implementation
/// §17.5): words of 150-700 ms by letters, 80 ms apart, 400 ms after a stop.
fn written(sentences: &[Value]) -> Option<(Vec<RawWord>, Prosody)> {
    let (mut raw, mut per_word, mut at) = (Vec::new(), Vec::new(), 500u32);
    for text in sentences {
        for piece in text.as_str()?.split_whitespace() {
            let stressed = piece.starts_with('*')
                && piece.trim_end_matches(['.', ',', '?', '!']).ends_with('*');
            let word = piece.replace('*', "");
            let letters =
                u32::try_from(word.chars().filter(|c| c.is_alphanumeric()).count()).ok()?;
            let length = (120 + 45 * letters).clamp(150, 700);
            let z = if stressed { 2.0 } else { 0.0 };
            per_word.push(WordProsody {
                energy_z: z,
                pitch_z: z,
            });
            at += length;
            let pause = if word.ends_with(['.', '?', '!']) {
                400
            } else {
                80
            };
            raw.push(RawWord {
                text: word,
                start_ms: at - length,
                end_ms: at,
                confidence: 1.0,
            });
            at += pause;
        }
    }
    Some((raw, Prosody { per_word }))
}

fn recognized(json: &Value) -> Option<(Vec<RawWord>, Prosody)> {
    let raw = json
        .get("words")?
        .as_array()?
        .iter()
        .map(|w| {
            Some(RawWord {
                text: w.get("text")?.as_str()?.to_owned(),
                start_ms: u32::try_from(w.get("startMs")?.as_u64()?).ok()?,
                end_ms: u32::try_from(w.get("endMs")?.as_u64()?).ok()?,
                confidence: w.get("confidence")?.as_f64()? as f32,
            })
        })
        .collect::<Option<Vec<_>>>()?;
    Some((
        raw,
        serde_json::from_value(json.get("prosody")?.clone()).ok()?,
    ))
}

fn labelled_file(path: &PathBuf) -> Option<Labelled> {
    let json: Value = serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()?;
    let (raw, p) = match json.get("source")?.as_str()? {
        "written" => written(json.get("sentences")?.as_array()?)?,
        "asr" => recognized(&json)?,
        _ => return None,
    };
    let mut edits = BTreeMap::new();
    if let Some(map) = json.get("edits").and_then(Value::as_object) {
        for (word, text) in map {
            edits.insert(WordIdx::new(word.parse().ok()?), text.as_str()?.to_owned());
        }
    }
    Some(Labelled {
        name: path.file_stem()?.to_string_lossy().into_owned(),
        t: normalize_transcript(raw, "labelled"),
        p,
        edits,
    })
}

pub fn labelled() -> Option<Vec<Labelled>> {
    let mut paths: Vec<PathBuf> = std::fs::read_dir(root().join("fixtures/labeled"))
        .ok()?
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|path| path.extension().is_some_and(|ext| ext == "json"))
        .collect();
    paths.sort();
    paths.iter().map(labelled_file).collect()
}
