#![cfg(feature = "stems")]
//! TE-52 offline (v6.7 P337, plan §16, M2 line 1): the product's mix of CP 0's
//! five shorts. Each short's voice is its as-made export (CP 0's round 2), its
//! track the library's own take (`library/tracks/<id>.m4a`, the takes CP 0
//! played) with its measured timing, and its sounds CP 0's kept cues
//! (`work/<name>.mix.json`) from the library's pack. Writes each mix and its
//! stems for `te52.py`, which applies `verify.py`'s measure; the levels are
//! judged there, against CP 0's own readings plus 3 dB (F-9).
//!
//! Not part of the suite: behind the `stems` feature and `#[ignore]`, reading
//! files outside the repository and decoding with `ffmpeg`. Run with
//! `OFFCUT_CP0_DIR=<kit>/cp0 OFFCUT_LIBRARY_DIR=<kit>/library
//! OFFCUT_TE52_OUT=<kit>/te52 cargo test -p offcut-dsp --features stems
//! --test cp0_mix -- --ignored`.

use std::path::{Path, PathBuf};
use std::process::Command;

use offcut_dsp::mix::{music_eq, speech_mask};
use offcut_dsp::{MixConfig, MusicBed, PlacedSound, TrackTiming, fit_library, mix_program_stems};
use offcut_types::Align;
use serde_json::Value;

/// CP 0's five shorts (`shorts.py`): name, source, short, the library track.
const SHORTS: [(&str, &str, u32, &str); 5] = [
    ("1-sleep-podcast", "us-f1NNmiz547U", 0, "calm-lofi"),
    ("2-alcohol-rem", "us-f1NNmiz547U", 1, "steady-podcast"),
    ("3-battle-war", "mov-RFxIm7fcB7c", 0, "upbeat-drive"),
    ("4-marriage", "mov-RFxIm7fcB7c", 1, "calm-acoustic"),
    ("5-youtube-views", "us-v-U35n9L3h4", 0, "upbeat-electro"),
];

fn dir(var: &str) -> Option<PathBuf> {
    std::env::var(var).ok().map(PathBuf::from)
}

/// `ffmpeg`'s decode at 48 kHz in `channels` channels, as CP 0's `decode`.
fn decode(path: &Path, channels: u32) -> Option<Vec<f32>> {
    let out = Command::new("ffmpeg")
        .args(["-nostdin", "-v", "error", "-i"])
        .arg(path)
        .args([
            "-vn",
            "-ac",
            &channels.to_string(),
            "-ar",
            "48000",
            "-f",
            "f32le",
            "-",
        ])
        .output()
        .ok()?;
    out.status.success().then(|| {
        out.stdout
            .as_chunks::<4>()
            .0
            .iter()
            .map(|b| f32::from_le_bytes(*b))
            .collect()
    })
}

fn planes(interleaved: &[f32]) -> [Vec<f32>; 2] {
    [
        interleaved.iter().step_by(2).copied().collect(),
        interleaved.iter().skip(1).step_by(2).copied().collect(),
    ]
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()
}

fn write_f32(path: &Path, planes: &[&[f32]]) -> std::io::Result<()> {
    let mut bytes = Vec::new();
    for p in planes {
        for s in *p {
            bytes.extend_from_slice(&s.to_le_bytes());
        }
    }
    std::fs::write(path, bytes)
}

#[test]
#[ignore]
fn te52_the_product_mixes_cp0s_five_shorts() {
    let cp0 = dir("OFFCUT_CP0_DIR").unwrap();
    let lib = dir("OFFCUT_LIBRARY_DIR").unwrap();
    let out = dir("OFFCUT_TE52_OUT").unwrap();
    std::fs::create_dir_all(&out).unwrap();
    let measured = read_json(&lib.join("measured.json")).unwrap();
    let pack = planes(&decode(&lib.join("sfx-v1.wav"), 2).unwrap());
    let cfg = MixConfig::default();

    for (name, src, short, track_id) in SHORTS {
        // Two channels and their mean, as CP 0 read the voice (`voice.mean(1)`):
        // `ffmpeg -ac 1` would fold the export's two equal channels 3 dB hot.
        let [vl, vr] = planes(
            &decode(
                &cp0.join(format!("round2/{src}/short-{short}-asmade.mp4")),
                2,
            )
            .unwrap(),
        );
        let voice: Vec<f32> = vl.iter().zip(&vr).map(|(a, b)| (a + b) / 2.0).collect();
        let track = planes(&decode(&lib.join(format!("tracks/{track_id}.m4a")), 2).unwrap());
        let t = measured["tracks"]
            .as_array()
            .unwrap()
            .iter()
            .find(|t| t["id"] == track_id)
            .unwrap();
        let timing = TrackTiming {
            bpm: t["timing"]["bpm"].as_f64().unwrap(),
            first_downbeat_s: t["timing"]["first_downbeat_s"].as_f64().unwrap(),
            natural_end_s: t["timing"]["natural_end_s"].as_f64().unwrap(),
            body_lufs: t["levels"]["body_lufs"].as_f64().unwrap() as f32,
        };

        let info = read_json(&cp0.join(format!("work/{name}.mix.json"))).unwrap();
        let items = measured["sounds"]["items"].as_array().unwrap();
        let mut cues = Vec::new();
        for c in info["kept"].as_array().unwrap() {
            let item = items.iter().find(|i| i["id"] == c["sound"]).unwrap();
            let from = item["offset_samples"].as_u64().unwrap() as usize;
            let len = item["length_samples"].as_u64().unwrap() as usize;
            cues.push((
                [&pack[0][from..from + len], &pack[1][from..from + len]],
                c["t"].as_f64().unwrap(),
                if c["align"] == "peak" {
                    Align::Peak
                } else {
                    Align::Onset
                },
                c["rel_db"].as_f64().unwrap() as f32,
                item["body_lufs"].as_f64().unwrap() as f32,
                item["peak_offset_s"].as_f64().unwrap(),
            ));
        }
        let placed: Vec<PlacedSound<'_>> = cues
            .iter()
            .map(
                |&(pcm, at_s, align, rel_db, body_lufs, peak_offset_s)| PlacedSound {
                    pcm,
                    at_s,
                    align,
                    rel_db,
                    body_lufs,
                    peak_offset_s,
                },
            )
            .collect();
        let bed = MusicBed::Library {
            pcm: [&track[0], &track[1]],
            timing,
        };
        let (mix, stems) = mix_program_stems(&voice, Some(bed), &placed, &cfg).unwrap();
        assert_eq!(mix.left.len(), voice.len(), "{name}");
        assert_eq!(mix.right.len(), voice.len(), "{name}");

        // The fit, read again on its own for the record (the mix made the same one).
        let eq = [music_eq(&track[0], &cfg), music_eq(&track[1], &cfg)];
        let fit = fit_library(
            [&eq[0], &eq[1]],
            &timing,
            voice.len(),
            &speech_mask(&voice, &cfg),
            &cfg,
        );

        let interleaved: Vec<f32> = mix
            .left
            .iter()
            .zip(&mix.right)
            .flat_map(|(l, r)| [*l, *r])
            .collect();
        write_f32(&out.join(format!("{name}.mix.f32")), &[&interleaved]).unwrap();
        // CP 0's stems: the voice as it came, the music and the sounds after
        // the match's gain, each the mean of its two channels.
        let mean = |[l, r]: &[Vec<f32>; 2]| -> Vec<f32> {
            l.iter().zip(r).map(|(a, b)| (a + b) / 2.0).collect()
        };
        write_f32(
            &out.join(format!("{name}.stems.f32")),
            &[&voice, &mean(&stems.music), &mean(&stems.sounds)],
        )
        .unwrap();
        let record = serde_json::json!({
            "name": name,
            "track": track_id,
            "samples": voice.len(),
            "loudness": mix.loudness.get(),
            "gain_db": stems.gain_db,
            "trimmed": stems.trimmed,
            "cues": placed.len(),
            "fit": {
                "step": format!("{:?}", fit.step),
                "start_s": fit.start_s,
                "jumps": fit.jumps.iter().map(|j| [j.at_s, j.by_s]).collect::<Vec<_>>(),
                "end_in_track_s": fit.end_in_track_s,
            },
        });
        std::fs::write(out.join(format!("{name}.json")), record.to_string()).unwrap();
        println!(
            "{name}: {} samples, {} cues, fit {:?}",
            voice.len(),
            placed.len(),
            fit.step
        );
    }
}
