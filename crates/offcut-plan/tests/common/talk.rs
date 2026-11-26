//! (V6.4) A synthetic talk for the Director's tests (`shorts.rs`,
//! `shorts_rules.rs`): sentences of letter-only words, each word sounding
//! (−20 dB) exactly over its recogniser times, quiet (−90 dB) elsewhere, so a
//! part span's edges are the words' own.

#![allow(dead_code)]

use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{DurMs, SentenceIdx, SentenceRange, SilenceProfile, Transcript};

/// A talk: the transcript, its whole-source profile and its duration.
pub struct Talk {
    pub t: Transcript,
    pub profile: SilenceProfile,
    pub duration: DurMs,
}

/// How a talk is laid out, in ms.
#[derive(Clone, Copy)]
pub struct Pace {
    pub word: u32,
    pub gap: u32,
    pub pause: u32,
}

pub const PACE: Pace = Pace {
    word: 250,
    gap: 50,
    pause: 400,
};

/// A word of letters only (no digit reaches S-7's check), unique to `n`.
pub fn token(n: u32) -> String {
    let mut out = String::from("w");
    let mut n = n;
    loop {
        let letter = char::from(b'a' + u8::try_from(n % 26).unwrap_or(0));
        out.push(letter);
        n /= 26;
        if n == 0 {
            break;
        }
    }
    out
}

/// `count` sentences of `words` unique words each.
pub fn plain(count: u32, words: u32) -> Vec<Vec<String>> {
    (0..count)
        .map(|s| (0..words).map(|k| token(s * 1000 + k)).collect())
        .collect()
}

/// The talk of `sentences` (each a list of words; the last word of each gets
/// a full stop) at `pace`, starting 1 s in and ending 1 s after the last word.
pub fn talk_at(sentences: &[Vec<String>], pace: Pace) -> Talk {
    let mut raw = Vec::new();
    let mut at = 1_000u32;
    for sentence in sentences {
        for (k, word) in sentence.iter().enumerate() {
            let last = k + 1 == sentence.len();
            let text = if last {
                format!("{word}.")
            } else {
                word.clone()
            };
            raw.push(RawWord {
                text,
                start_ms: at,
                end_ms: at + pace.word,
                confidence: 1.0,
            });
            at += pace.word + if last { pace.pause } else { pace.gap };
        }
    }
    let duration = at + 1_000;
    let mut rms = vec![-90.0f32; (duration / 10) as usize];
    for w in &raw {
        for k in (w.start_ms / 10)..(w.end_ms / 10) {
            if let Some(v) = rms.get_mut(k as usize) {
                *v = -20.0;
            }
        }
    }
    Talk {
        t: normalize_transcript(raw, "test"),
        profile: SilenceProfile { rms_db_10ms: rms },
        duration: DurMs::new(duration),
    }
}

pub fn talk(sentences: &[Vec<String>]) -> Talk {
    talk_at(sentences, PACE)
}

pub fn range(start: u32, end: u32) -> SentenceRange {
    SentenceRange {
        start: SentenceIdx::new(start),
        end: SentenceIdx::new(end),
    }
}

/// The words of sentences `r`, as texts.
pub fn words_in(t: &Transcript, r: SentenceRange) -> Vec<String> {
    let a = t.sentences[r.start.get() as usize].words.start.get() as usize;
    let b = t.sentences[r.end.get() as usize - 1].words.end.get() as usize;
    t.words[a..b].iter().map(|w| w.text.clone()).collect()
}
