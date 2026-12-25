//! (V6.4) The one builder of `POST /shorts`' body (v6.4implementation §8.1,
//! D-572, D-574, D-602): the product (through WASM, P254) and P253's real
//! calls send the same bytes. Called only with the AI switch on (D-595).

use offcut_types::{
    DurMs, SHORTS_WANT, ShortsRequest, ShortsSentence, SilenceProfile, SourceMs, Transcript,
};

/// One window of the profile: 10 ms.
const WINDOW_MS: u32 = 10;

/// The request for the master transcript `master` (source time) of a source
/// whose whole-source profile is `profile`: one `ShortsSentence` per
/// sentence, in order, its words' text joined with single spaces, `start`
/// and `end` from its first and last word, `energy_z` (`sentence_energy`,
/// to 2 decimals) and `pause_before` (from the previous sentence's last
/// word's end; 0 for the first). `duration` is the profile's length (10 ms
/// windows); `want` is `SHORTS_WANT`. A sentence holding no word is left out.
pub fn shorts_request_of(master: &Transcript, profile: &SilenceProfile) -> ShortsRequest {
    let energy = sentence_energy(master, profile);
    let mut sentences = Vec::with_capacity(master.sentences.len());
    let mut previous_end: Option<u32> = None;
    for (i, sentence) in master.sentences.iter().enumerate() {
        let (a, b) = (
            sentence.words.start.get() as usize,
            sentence.words.end.get() as usize,
        );
        let Some(words) = master.words.get(a..b).filter(|w| !w.is_empty()) else {
            continue;
        };
        let (Some(first), Some(last)) = (words.first(), words.last()) else {
            continue;
        };
        let text = words
            .iter()
            .map(|w| w.text.as_str())
            .collect::<Vec<_>>()
            .join(" ");
        let start = first.start_ms.get();
        let pause = previous_end.map_or(0, |end| start.saturating_sub(end));
        previous_end = Some(last.end_ms.get());
        sentences.push(ShortsSentence {
            text,
            start: SourceMs::new(start),
            end: SourceMs::new(last.end_ms.get()),
            energy_z: two_decimals(energy.get(i).copied().unwrap_or(0.0)),
            pause_before: DurMs::new(pause),
        });
    }
    let windows = u32::try_from(profile.rms_db_10ms.len()).unwrap_or(u32::MAX);
    ShortsRequest {
        duration: DurMs::new(windows.saturating_mul(WINDOW_MS)),
        sentences,
        want: SHORTS_WANT,
        wish: None,
    }
}

/// Each sentence's `energy_z` (D-572): the mean of the profile's 10 ms RMS
/// levels (dB) over its words' time, z-scored over all the source's
/// sentences (population deviation). A sentence with no window inside the
/// profile counts as the mean (0); all zeros when every sentence is alike.
pub fn sentence_energy(master: &Transcript, profile: &SilenceProfile) -> Vec<f32> {
    let means: Vec<Option<f64>> = master
        .sentences
        .iter()
        .map(|s| mean_db(profile, s.start_ms.get(), s.end_ms.get()))
        .collect();
    let known: Vec<f64> = means.iter().flatten().copied().collect();
    if known.is_empty() {
        return vec![0.0; means.len()];
    }
    let n = known.len() as f64;
    let mean = known.iter().sum::<f64>() / n;
    let deviation = (known.iter().map(|m| (m - mean).powi(2)).sum::<f64>() / n).sqrt();
    means
        .iter()
        .map(|m| match m {
            Some(m) if deviation > 1e-9 => ((m - mean) / deviation) as f32,
            _ => 0.0,
        })
        .collect()
}

/// The mean level of the windows starting in `[from, to)`; `None` if none is.
fn mean_db(profile: &SilenceProfile, from: u32, to: u32) -> Option<f64> {
    let a = (from / WINDOW_MS) as usize;
    let b = (to.div_ceil(WINDOW_MS) as usize).max(a + 1);
    let windows = profile
        .rms_db_10ms
        .get(a..b.min(profile.rms_db_10ms.len()))?;
    let finite: Vec<f64> = windows
        .iter()
        .filter(|v| v.is_finite())
        .map(|v| f64::from(*v))
        .collect();
    (!finite.is_empty()).then(|| finite.iter().sum::<f64>() / finite.len() as f64)
}

/// `z` to 2 decimals (D-574); not a finite number is 0.
fn two_decimals(z: f32) -> f32 {
    if z.is_finite() {
        (z * 100.0).round() / 100.0
    } else {
        0.0
    }
}
