//! (V6.4) `shorts_request_of` and `sentence_energy` (v6.4implementation §8.1,
//! D-572, D-602) on a fixture transcript, and the size proof (D-574, AQ-4):
//! the route's maximum and the first draft's worst case serialize, untrimmed,
//! under `SHORTS_BODY_LIMIT`.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

#[path = "common/talk.rs"]
mod talk;

use offcut_plan::{sentence_energy, shorts_request_of};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{
    SHORTS_BODY_LIMIT, SHORTS_MAX_SENTENCES, SHORTS_WANT, ShortsRequest, SilenceProfile, Transcript,
};
use talk::{PACE, plain, talk};

/// `t`'s profile with each sentence's time at one level, cycling `levels`.
fn levelled(t: &Transcript, ms: u32, levels: &[f32]) -> SilenceProfile {
    let mut rms = vec![-90.0f32; (ms / 10) as usize];
    for (i, s) in t.sentences.iter().enumerate() {
        for k in (s.start_ms.get() / 10)..s.end_ms.get().div_ceil(10) {
            rms[k as usize] = levels[i % levels.len()];
        }
    }
    SilenceProfile { rms_db_10ms: rms }
}

#[test]
fn one_sentence_each_with_its_text_times_pause_and_energy() {
    let talk = talk(&plain(6, 4));
    let profile = levelled(&talk.t, talk.duration.get(), &[-20.0, -25.0, -30.0]);
    let r = shorts_request_of(&talk.t, &profile);
    assert_eq!(r.want, SHORTS_WANT);
    assert_eq!(r.duration, talk.duration);
    assert_eq!(r.sentences.len(), 6);
    for (i, s) in r.sentences.iter().enumerate() {
        let sentence = &talk.t.sentences[i];
        let words =
            &talk.t.words[sentence.words.start.get() as usize..sentence.words.end.get() as usize];
        let text: Vec<&str> = words.iter().map(|w| w.text.as_str()).collect();
        assert_eq!(s.text, text.join(" "));
        assert_eq!(s.start.get(), words[0].start_ms.get());
        assert_eq!(s.end.get(), words[words.len() - 1].end_ms.get());
        let pause = if i == 0 { 0 } else { PACE.pause };
        assert_eq!(s.pause_before.get(), pause);
    }
    // −20, −25, −30 dB: mean −25, deviation 4.08 dB: +1.22, 0, −1.22.
    let z: Vec<f32> = r.sentences.iter().map(|s| s.energy_z).collect();
    assert_eq!(z, vec![1.22, 0.0, -1.22, 1.22, 0.0, -1.22]);
    let raw = sentence_energy(&talk.t, &profile);
    assert!((raw[0] - 1.224_745).abs() < 1e-4, "{raw:?}");
    // Integers for times; two decimals for energy.
    let json = serde_json::to_string(&r).unwrap();
    assert!(json.contains("\"energy_z\":1.22,"), "{json}");
    assert!(json.contains(&format!("\"start\":{},", r.sentences[1].start.get())));
}

#[test]
fn a_flat_source_and_an_empty_transcript_give_zero_energy() {
    let talk = talk(&plain(4, 5));
    let flat = levelled(&talk.t, talk.duration.get(), &[-30.0]);
    assert!(sentence_energy(&talk.t, &flat).iter().all(|z| *z == 0.0));
    let empty = normalize_transcript(Vec::new(), "test");
    let r = shorts_request_of(&empty, &flat);
    assert!(r.sentences.is_empty());
    assert!(sentence_energy(&empty, &flat).is_empty());
}

/// A transcript of `sentences` sentences and `words` words of `chars`
/// characters each (the last of a sentence carries its full stop), spread over
/// 45 minutes, with a profile whose sentences sit at varied levels.
fn worst(sentences: usize, words: usize, chars: usize) -> (Transcript, SilenceProfile) {
    let total_ms = 2_700_000u32;
    let per_word = total_ms / words as u32;
    let mut raw = Vec::with_capacity(words);
    for w in 0..words {
        // Sentence of word w: words spread evenly over the sentences.
        let sentence = w * sentences / words;
        let last = (w + 1) * sentences / words != sentence || w + 1 == words;
        let letters: String = (0..chars - usize::from(last))
            .map(|k| char::from(b'a' + ((w * 7 + k * 3) % 26) as u8))
            .collect();
        let text = if last { format!("{letters}.") } else { letters };
        let start = w as u32 * per_word;
        raw.push(RawWord {
            text,
            start_ms: start,
            end_ms: start + per_word - 37,
            confidence: 1.0,
        });
    }
    let t = normalize_transcript(raw, "size");
    let levels: Vec<f32> = (0..97)
        .map(|i| -18.0 - (i * 13 % 29) as f32 * 0.7)
        .collect();
    let profile = levelled(&t, total_ms, &levels);
    (t, profile)
}

fn bytes_of(r: &ShortsRequest) -> usize {
    serde_json::to_vec(r).unwrap().len()
}

#[test]
fn the_routes_maximum_fits_under_256_kb_untrimmed() {
    // 2,000 sentences, 11,250 words of English length (5 characters with punctuation).
    let (t, profile) = worst(SHORTS_MAX_SENTENCES, 11_250, 5);
    assert_eq!(t.sentences.len(), SHORTS_MAX_SENTENCES);
    let r = shorts_request_of(&t, &profile);
    assert_eq!(r.sentences.len(), SHORTS_MAX_SENTENCES);
    assert_eq!(
        r.sentences
            .iter()
            .map(|s| s.text.split(' ').count())
            .sum::<usize>(),
        11_250
    );
    assert!(r.sentences.iter().any(|s| s.energy_z < -1.0));
    let bytes = bytes_of(&r);
    println!(
        "size proof: 2,000 sentences, 11,250 words of 5: {bytes} bytes, {:.1} a sentence ({:.1}% of the limit)",
        bytes as f64 / 2_000.0,
        100.0 * bytes as f64 / SHORTS_BODY_LIMIT.get() as f64
    );
    assert!(bytes < SHORTS_BODY_LIMIT.get() as usize, "{bytes}");
}

#[test]
fn the_first_drafts_worst_case_fits_under_256_kb_untrimmed() {
    // 1,000 sentences, 9,000 words of 9 characters.
    let (t, profile) = worst(1_000, 9_000, 9);
    assert_eq!(t.sentences.len(), 1_000);
    let r = shorts_request_of(&t, &profile);
    assert_eq!(r.sentences.len(), 1_000);
    let bytes = bytes_of(&r);
    println!(
        "size proof: 1,000 sentences, 9,000 words of 9: {bytes} bytes, {:.1} a sentence ({:.1}% of the limit)",
        bytes as f64 / 1_000.0,
        100.0 * bytes as f64 / SHORTS_BODY_LIMIT.get() as f64
    );
    assert!(bytes < SHORTS_BODY_LIMIT.get() as usize, "{bytes}");
}
