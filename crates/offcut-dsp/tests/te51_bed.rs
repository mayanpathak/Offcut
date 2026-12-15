//! TE-51 (v6.7 P350, plan §16, M7 line 2): `bed_of` on the labelled sources'
//! sound as the pipeline decodes it (mono, 48 kHz, before the chain), three
//! 90 s windows a source with their words, made by the kit's
//! `te51/prepare.py`, and their cleaned voice from the product's chain
//! (`run_chain`, the default config, as the audio worker runs it). Each window's reading (the speech's level, the gaps,
//! those holding a bed, the verdict) is printed and written to
//! `<dir>/te51.json`. Every label was not reachable (P350), so the test
//! holds B4's pre-flight fallback: every `two-80lpa` window reads `Music`;
//! the other windows read against their labels are listed, not failed.
//!
//! Not part of the suite: `#[ignore]`, reading the PCM outside the repository
//! (`<name>.f32`, f32le; `<name>.words.json`, `[[start_ms, end_ms], …]`;
//! `labels.json`). Run with `OFFCUT_TE51_DIR=<kit>/te51 cargo test -p
//! offcut-dsp --test te51_bed -- --ignored --nocapture`.

use std::collections::BTreeMap;
use std::path::PathBuf;

use offcut_dsp::bed::{BED_FLATNESS, BED_NEAR_DB, BED_SHARE, VOICE_GONE_DB, bed_reading};
use offcut_dsp::{ChainConfig, Flow, run_chain};
use offcut_types::SoundBed;
use serde_json::{Value, json};

fn dir() -> Result<PathBuf, String> {
    std::env::var("OFFCUT_TE51_DIR")
        .map(PathBuf::from)
        .map_err(|_| "set OFFCUT_TE51_DIR".to_owned())
}

fn read_pcm(path: &PathBuf) -> Result<Vec<f32>, String> {
    let bytes = std::fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(bytes
        .as_chunks::<4>()
        .0
        .iter()
        .map(|b| f32::from_le_bytes(*b))
        .collect())
}

fn read_json(path: &PathBuf) -> Result<Value, String> {
    let text = std::fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?;
    serde_json::from_str(&text).map_err(|e| format!("{}: {e}", path.display()))
}

#[test]
#[ignore = "TE-51: reads the kit's decoded sources (OFFCUT_TE51_DIR)"]
fn te51_every_labelled_window_is_classified_right() -> Result<(), String> {
    let dir = dir()?;
    let labels: BTreeMap<String, String> =
        serde_json::from_value(read_json(&dir.join("labels.json"))?).map_err(|e| e.to_string())?;
    let mut rows = Vec::new();
    let mut wrong = Vec::new();
    println!(
        "VOICE_GONE_DB {VOICE_GONE_DB}, BED_NEAR_DB {BED_NEAR_DB}, BED_SHARE {BED_SHARE}, BED_FLATNESS {BED_FLATNESS}"
    );
    for (name, label) in &labels {
        let pcm = read_pcm(&dir.join(format!("{name}.f32")))?;
        let words: Vec<(u32, u32)> =
            serde_json::from_value(read_json(&dir.join(format!("{name}.words.json")))?)
                .map_err(|e| e.to_string())?;
        let clean = run_chain(&pcm, &ChainConfig::default(), &mut |_| Flow::Continue)
            .map_err(|e| format!("{name}: {e}"))?
            .ok_or_else(|| format!("{name}: cancelled"))?
            .samples;
        let r = bed_reading(&pcm, &clean, &words);
        let near: Vec<f64> = r.gaps.iter().map(|g| g.near_db).collect();
        let flat: Vec<f64> = r.gaps.iter().map(|g| g.flatness).collect();
        let median = |mut v: Vec<f64>| {
            v.sort_by(f64::total_cmp);
            v.get(v.len() / 2).copied().unwrap_or(f64::NAN)
        };
        let got = if r.bed == SoundBed::Music {
            "music"
        } else {
            "quiet"
        };
        let share = if r.gaps.is_empty() {
            0.0
        } else {
            r.bed_gaps as f64 / r.gaps.len() as f64
        };
        println!(
            "{name:24} {label:5} -> {got:5} gaps {:3} bed {:3} share {share:.2} gap-speech median {:6.1} dB flatness median {:.3}",
            r.gaps.len(),
            r.bed_gaps,
            median(near.clone()),
            median(flat.clone()),
        );
        if got != label {
            wrong.push(name.clone());
        }
        rows.push(json!({
            "window": name, "label": label, "bed": got, "speech_db": r.speech_db, "gaps": r.gaps.len(),
            "bed_gaps": r.bed_gaps, "share": share, "gap_minus_speech_db": near, "flatness": flat,
        }));
    }
    let out = json!({ "voice_gone_db": VOICE_GONE_DB, "near_db": BED_NEAR_DB, "share": BED_SHARE, "flatness": BED_FLATNESS, "windows": rows });
    std::fs::write(
        dir.join("te51.json"),
        serde_json::to_string_pretty(&out).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    println!("read against their labels: {wrong:?}");
    let missed: Vec<&String> = wrong
        .iter()
        .filter(|w| w.starts_with("two-80lpa"))
        .collect();
    if missed.is_empty() {
        Ok(())
    } else {
        Err(format!("the fallback misses two-80lpa: {missed:?}"))
    }
}

/// V6.7 (P354a, CP 1 Q9): each source's bed read once (`source_bed`) on its
/// three windows as the source keeps its sound (`pcm16.f32`): each window
/// brought to 16 kHz here, then to 48 kHz and cleaned by `source_bed`. Each
/// source's reading is printed and written to `<dir>/te51-source.json`;
/// `two-80lpa` must read `Music`. Run as the test above, with
/// `te51_each_source_read_once_at_16_khz`.
#[test]
#[ignore = "TE-51: reads the kit's decoded sources (OFFCUT_TE51_DIR)"]
fn te51_each_source_read_once_at_16_khz() -> Result<(), String> {
    use offcut_dsp::bed::source_bed;
    use offcut_dsp::resample::resample_mono;
    use offcut_types::Hz;
    let dir = dir()?;
    let labels: BTreeMap<String, String> =
        serde_json::from_value(read_json(&dir.join("labels.json"))?).map_err(|e| e.to_string())?;
    type Kept = (Vec<f32>, Vec<(u32, u32)>);
    let mut sources: BTreeMap<String, Vec<Kept>> = BTreeMap::new();
    for name in labels.keys() {
        let source = name.rsplit_once('-').map_or(name.as_str(), |(s, _)| s);
        let pcm = read_pcm(&dir.join(format!("{name}.f32")))?;
        let words: Vec<(u32, u32)> =
            serde_json::from_value(read_json(&dir.join(format!("{name}.words.json")))?)
                .map_err(|e| e.to_string())?;
        let pcm16 = resample_mono(&pcm, Hz::new(48_000), Hz::new(16_000));
        sources
            .entry(source.to_owned())
            .or_default()
            .push((pcm16, words));
    }
    let mut rows = Vec::new();
    let mut two = None;
    for (source, windows) in &sources {
        let read: Vec<offcut_dsp::bed::SourceWindow<'_>> = windows
            .iter()
            .map(|(p, w)| (p.as_slice(), w.clone()))
            .collect();
        let r = source_bed(&read);
        let got = if r.bed == SoundBed::Music {
            "music"
        } else {
            "quiet"
        };
        println!(
            "{source:20} -> {got:5} windows {} gaps {:3} bed {:3}",
            r.windows, r.gaps, r.bed_gaps
        );
        if source == "two-80lpa" {
            two = Some(r.bed);
        }
        rows.push(json!({ "source": source, "bed": got, "windows": r.windows, "gaps": r.gaps, "bed_gaps": r.bed_gaps }));
    }
    std::fs::write(
        dir.join("te51-source.json"),
        serde_json::to_string_pretty(&json!({ "sources": rows })).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    if two == Some(SoundBed::Music) {
        Ok(())
    } else {
        Err(format!("two-80lpa read {two:?}"))
    }
}
