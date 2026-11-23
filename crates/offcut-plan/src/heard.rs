//! V6.3 (P236a, the founder's CP 2b answer): the transcript's word edges
//! as the voice has them. A recogniser's word times can run late and stretch
//! over pauses (on-device, by 0.3 s and more), so cuts placed by them cut into
//! words and miss pauses. `heard_words` moves each word's start and end to
//! the edges of the quiet stretches the silence profile measures between
//! words; `quiet_db` is the level under which a 10 ms window is quiet, which
//! `timemap::build` also requires at every join. On the cuts path only: the
//! page runs plan, cuts and captions on the heard transcript and stores the
//! recogniser's.

use offcut_types::{DurMs, SilenceProfile, TimeMs, Transcript};

/// The shortest quiet stretch that is a pause between two words (assumption,
/// read at CP 2b's re-run).
pub const HEARD_PAUSE_MIN_MS: u32 = 150;

/// The least a word keeps of its own start when its end moves earlier.
const HEARD_WORD_MIN_MS: u32 = 50;

/// The level of a 10 ms window, in dBFS.
fn levels(silence: &SilenceProfile) -> Vec<f32> {
    let mut v: Vec<f32> = silence
        .rms_db_10ms
        .iter()
        .copied()
        .filter(|x| x.is_finite())
        .collect();
    v.sort_by(f32::total_cmp);
    v
}

/// The value at `percent` of sorted levels (nearest rank, rounded down).
fn quantile(sorted: &[f32], percent: usize) -> Option<f32> {
    let last = sorted.len().checked_sub(1)?;
    sorted.get(last * percent / 100).copied()
}

/// The level under which a window is quiet: 30 dB under the speech (the 95th
/// percentile), but at least 6 dB over the room's floor (the 10th) and at
/// least 12 dB under the speech, so a noisy room still has pauses. A profile
/// whose speech is less than 12 dB over its floor tells no speech from room:
/// every window is quiet, and the transcript alone places the cuts. A
/// profile with nothing measured has no quiet window.
pub fn quiet_db(silence: &SilenceProfile) -> f32 {
    let sorted = levels(silence);
    match (quantile(&sorted, 95), quantile(&sorted, 10)) {
        (Some(speech), Some(floor)) if speech - floor < 12.0 => speech,
        (Some(speech), Some(floor)) => (speech - 30.0).max(floor + 6.0).min(speech - 12.0),
        _ => f32::NEG_INFINITY,
    }
}

/// Whether the 10 ms window holding `at` is quiet; a time past the profile is not.
pub fn is_quiet(silence: &SilenceProfile, threshold: f32, at: u32) -> bool {
    silence
        .rms_db_10ms
        .get((at / 10) as usize)
        .is_some_and(|db| *db <= threshold)
}

/// The quiet stretches of at least `HEARD_PAUSE_MIN_MS`, as `[start, end)` ms, ascending.
fn quiet_runs(silence: &SilenceProfile, threshold: f32) -> Vec<(u32, u32)> {
    let mut runs = Vec::new();
    let mut from: Option<u32> = None;
    let mut at = 0u32;
    for db in &silence.rms_db_10ms {
        let quiet = *db <= threshold;
        match (quiet, from) {
            (true, None) => from = Some(at),
            (false, Some(s)) => {
                if at - s >= HEARD_PAUSE_MIN_MS {
                    runs.push((s, at));
                }
                from = None;
            }
            _ => {}
        }
        at = at.saturating_add(10);
    }
    if let Some(s) = from
        && at - s >= HEARD_PAUSE_MIN_MS
    {
        runs.push((s, at));
    }
    runs
}

/// How far a quiet stretch may lie from a boundary between two words and
/// still be the pause there (assumption, read at CP 2b's re-run).
const HEARD_ASSIGN_MAX_MS: u32 = 600;

/// The distance from `p` to `[s, e)`: 0 inside it.
fn distance(p: u32, (s, e): (u32, u32)) -> u32 {
    s.saturating_sub(p).max(p.saturating_sub(e))
}

/// The middle of `[a, b]`.
fn mid(a: TimeMs, b: TimeMs) -> u32 {
    a.get() + b.get().saturating_sub(a.get()) / 2
}

/// `t` with each word's edges moved to the voice. Each quiet stretch of the
/// profile is the pause at the boundary between two words it holds (where
/// the recogniser's gap or touch point is), or else at the nearest one within
/// `HEARD_ASSIGN_MAX_MS`; the longest wins a boundary. A stretch before the
/// first word's middle sets the first word's start; one after the last
/// word's middle, the last word's end. A boundary with no quiet stretch is
/// left as the recogniser put it, and a word keeps at least
/// `HEARD_WORD_MIN_MS`. Sentences take their words' new edges. The words,
/// their order, their text and their indexes do not change.
pub fn heard_words(t: &Transcript, silence: &SilenceProfile, duration: DurMs) -> Transcript {
    let threshold = quiet_db(silence);
    let runs = quiet_runs(silence, threshold);
    let mut heard = t.clone();
    let (Some(first), Some(last)) = (t.words.first(), t.words.last()) else {
        return heard;
    };
    let (first_mid, last_mid) = (
        mid(first.start_ms, first.end_ms),
        mid(last.start_ms, last.end_ms),
    );
    // Where the recogniser puts each boundary: the middle of its gap.
    let points: Vec<u32> = t
        .words
        .windows(2)
        .filter_map(|pair| match (pair.first(), pair.get(1)) {
            (Some(a), Some(b)) => Some(mid(a.end_ms, b.start_ms.max(a.end_ms))),
            _ => None,
        })
        .collect();
    let mut pauses: Vec<Option<(u32, u32)>> = vec![None; points.len()];
    let mut lead: Option<(u32, u32)> = None;
    let mut trail: Option<(u32, u32)> = None;
    for &run in &runs {
        if run.1 <= first_mid {
            lead = Some(run);
            continue;
        }
        if run.0 >= last_mid {
            trail = trail.or(Some(run));
            continue;
        }
        let nearest = points
            .iter()
            .enumerate()
            .map(|(i, p)| (distance(*p, run), i))
            .min();
        if let Some((d, i)) = nearest
            && d <= HEARD_ASSIGN_MAX_MS
            && let Some(slot) = pauses.get_mut(i)
            && slot.is_none_or(|(s, e)| e - s < run.1 - run.0)
        {
            *slot = Some(run);
        }
    }
    for (i, pause) in pauses.iter().enumerate() {
        let Some((s, e)) = *pause else {
            continue;
        };
        if let Some(w) = heard.words.get_mut(i) {
            w.end_ms = TimeMs::new(s.max(w.start_ms.get().saturating_add(HEARD_WORD_MIN_MS)));
        }
        if let Some(w) = heard.words.get_mut(i + 1) {
            w.start_ms = TimeMs::new(e.min(w.end_ms.get().saturating_sub(HEARD_WORD_MIN_MS)));
        }
    }
    if let Some((_, e)) = lead
        && let Some(w) = heard.words.first_mut()
    {
        w.start_ms = TimeMs::new(e.min(w.end_ms.get().saturating_sub(HEARD_WORD_MIN_MS)));
    }
    if let Some((s, _)) = trail
        && let Some(w) = heard.words.last_mut()
    {
        let end = s.max(w.start_ms.get().saturating_add(HEARD_WORD_MIN_MS));
        w.end_ms = TimeMs::new(end.min(duration.get()));
    }
    for sentence in &mut heard.sentences {
        let first = heard.words.get(sentence.words.start.get() as usize);
        let last = sentence
            .words
            .end
            .get()
            .checked_sub(1)
            .and_then(|i| heard.words.get(i as usize));
        if let (Some(first), Some(last)) = (first, last) {
            sentence.start_ms = first.start_ms;
            sentence.end_ms = last.end_ms;
        }
    }
    heard
}

#[cfg(test)]
mod tests {
    use super::*;
    use offcut_types::{Confidence, Sentence, Word, WordIdx, WordRange};

    fn word(text: &str, start: u32, end: u32) -> Result<Word, &'static str> {
        Ok(Word {
            text: text.to_owned(),
            start_ms: TimeMs::new(start),
            end_ms: TimeMs::new(end),
            confidence: Confidence::new(1.0).ok_or("confidence")?,
        })
    }

    /// −20 dB where the voice is, −90 dB elsewhere, over `duration` ms.
    fn profile(duration: u32, voiced: &[(u32, u32)]) -> SilenceProfile {
        let mut rms = vec![-90.0f32; (duration / 10) as usize];
        for &(s, e) in voiced {
            for (i, db) in rms.iter_mut().enumerate() {
                let at = (i as u32) * 10;
                if at >= s && at < e {
                    *db = -20.0;
                }
            }
        }
        SilenceProfile { rms_db_10ms: rms }
    }

    fn transcript(words: Vec<Word>) -> Transcript {
        let n = u32::try_from(words.len()).unwrap_or(0);
        let (start, end) = match (words.first(), words.last()) {
            (Some(f), Some(l)) => (f.start_ms, l.end_ms),
            _ => (TimeMs::new(0), TimeMs::new(0)),
        };
        Transcript {
            sentences: vec![Sentence {
                words: WordRange {
                    start: WordIdx::new(0),
                    end: WordIdx::new(n),
                },
                start_ms: start,
                end_ms: end,
            }],
            words,
            numbers: Vec::new(),
            model_version: "test".to_owned(),
        }
    }

    fn edges(t: &Transcript) -> Vec<(u32, u32)> {
        t.words
            .iter()
            .map(|w| (w.start_ms.get(), w.end_ms.get()))
            .collect()
    }

    #[test]
    fn late_words_move_to_the_voice_and_the_pause_appears() -> Result<(), &'static str> {
        // Heard: 1,270-2,000 and 3,300-4,000 (a 1.3 s pause). The recogniser
        // says 1,560-2,900 and 3,100-4,300: late, and stretched over the pause.
        let silence = profile(6_000, &[(1_270, 2_000), (3_300, 4_000)]);
        let t = transcript(vec![
            word("Last", 1_560, 2_900)?,
            word("year", 3_100, 4_300)?,
        ]);
        let heard = heard_words(&t, &silence, DurMs::new(6_000));
        assert_eq!(edges(&heard), vec![(1_270, 2_000), (3_300, 4_000)]);
        assert_eq!(
            heard
                .sentences
                .first()
                .map(|s| (s.start_ms.get(), s.end_ms.get())),
            Some((1_270, 4_000))
        );
        // Text, order and count are the recogniser's.
        assert_eq!(
            heard
                .words
                .iter()
                .map(|w| w.text.as_str())
                .collect::<Vec<_>>(),
            vec!["Last", "year"]
        );
        Ok(())
    }

    #[test]
    fn words_with_no_quiet_between_them_keep_their_boundary() -> Result<(), &'static str> {
        let silence = profile(4_000, &[(500, 3_000)]);
        let t = transcript(vec![word("one", 500, 1_400)?, word("two", 1_450, 3_000)?]);
        let heard = heard_words(&t, &silence, DurMs::new(4_000));
        assert_eq!(edges(&heard), vec![(500, 1_400), (1_450, 3_000)]);
        Ok(())
    }

    #[test]
    fn a_short_dip_is_not_a_pause() -> Result<(), &'static str> {
        // A 100 ms dip inside the speech is under `HEARD_PAUSE_MIN_MS`.
        let silence = profile(4_000, &[(500, 1_500), (1_600, 3_000)]);
        let t = transcript(vec![word("one", 500, 1_550)?, word("two", 1_550, 3_000)?]);
        let heard = heard_words(&t, &silence, DurMs::new(4_000));
        assert_eq!(edges(&heard), vec![(500, 1_550), (1_550, 3_000)]);
        Ok(())
    }

    #[test]
    fn quiet_follows_the_speech_and_the_room() {
        let clean = profile(4_000, &[(500, 3_000)]);
        assert!((quiet_db(&clean) - (-50.0)).abs() < 1e-3);
        // A noisy room at −40 dB: quiet is 6 dB over it, still 12 dB under the voice.
        let mut noisy = profile(4_000, &[(500, 3_000)]);
        for db in &mut noisy.rms_db_10ms {
            if *db < -50.0 {
                *db = -40.0;
            }
        }
        assert!((quiet_db(&noisy) - (-34.0)).abs() < 1e-3);
        assert!(is_quiet(&noisy, quiet_db(&noisy), 3_500));
        assert!(!is_quiet(&noisy, quiet_db(&noisy), 1_000));
        assert_eq!(
            quiet_db(&SilenceProfile {
                rms_db_10ms: Vec::new()
            }),
            f32::NEG_INFINITY
        );
        // A flat profile tells no speech from room: every window is quiet.
        let flat = SilenceProfile {
            rms_db_10ms: vec![-60.0; 100],
        };
        assert!(is_quiet(&flat, quiet_db(&flat), 500));
    }
}
