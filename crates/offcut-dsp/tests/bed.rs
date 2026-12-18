//! V6.7 (P350, D-763): `bed_of` tells a music bed from a quiet or noisy room.
//! Synthetic sources: a voice of words (a buzz with harmonics) and gaps
//! holding nothing, room noise, a fan's noise near the voice, or a chord near
//! the voice; the cleaned voice is the words alone (what the chain keeps).
//! TE-51 (the real sources) is `te51_bed.rs`.

#![allow(clippy::unwrap_used, clippy::indexing_slicing)]

use offcut_dsp::bed::{BED_MIN_GAPS, bed_of, bed_reading};
use offcut_types::SoundBed;

const RATE: f64 = 48_000.0;
const WORD_MS: u32 = 300;

/// A deterministic noise in [-1, 1].
fn noise(seed: &mut u64) -> f64 {
    *seed = seed
        .wrapping_mul(6_364_136_223_846_793_005)
        .wrapping_add(1_442_695_040_888_963_407);
    ((*seed >> 33) as f64 / f64::from(u32::MAX >> 1)) - 1.0
}

/// `n` words of a 140 Hz buzz, each followed by a gap of `gap_ms` filled by
/// `gap(t)`: the source, the cleaned voice (the words, the gaps silent), the words.
fn source(
    n: u32,
    gap_ms: u32,
    gap: impl Fn(f64, &mut u64) -> f64,
) -> (Vec<f32>, Vec<f32>, Vec<(u32, u32)>) {
    let (mut pcm, mut clean, mut words) = (Vec::new(), Vec::new(), Vec::new());
    let mut seed = 7_u64;
    let ms = |m: u32| (f64::from(m) * RATE / 1000.0) as usize;
    for k in 0..n {
        let start = k * (WORD_MS + gap_ms);
        words.push((start, start + WORD_MS));
        for i in 0..ms(WORD_MS) {
            let t = i as f64 / RATE;
            let v: f64 = (1..8)
                .map(|h| {
                    (2.0 * std::f64::consts::PI * 140.0 * f64::from(h) * t).sin() / f64::from(h)
                })
                .sum();
            pcm.push((0.15 * v) as f32);
            clean.push((0.15 * v) as f32);
        }
        for i in 0..ms(gap_ms) {
            let t = (pcm.len() + i) as f64 / RATE;
            pcm.push(gap(t, &mut seed) as f32);
            clean.push(0.0);
        }
    }
    (pcm, clean, words)
}

fn chord(t: f64, level: f64) -> f64 {
    [220.0, 277.18, 329.63, 440.0]
        .iter()
        .map(|f| level * (2.0 * std::f64::consts::PI * f * t).sin())
        .sum()
}

#[test]
fn a_chord_near_the_voice_is_music() {
    let (pcm, clean, words) = source(12, 600, |t, _| chord(t, 0.03));
    let reading = bed_reading(&pcm, &clean, &words);
    assert_eq!(reading.bed, SoundBed::Music, "{reading:?}");
    assert_eq!(reading.bed_gaps, reading.gaps.len());
}

#[test]
fn a_quiet_room_is_quiet() {
    let (pcm, clean, words) = source(12, 600, |_, seed| 0.0005 * noise(seed));
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
    let (silent, clean, words) = source(12, 600, |_, _| 0.0);
    assert_eq!(bed_of(&silent, &clean, &words), SoundBed::Quiet);
}

#[test]
fn a_fan_near_the_voice_is_not_music_it_is_flat() {
    let (pcm, clean, words) = source(12, 600, |_, seed| 0.05 * noise(seed));
    let reading = bed_reading(&pcm, &clean, &words);
    assert_eq!(reading.bed, SoundBed::Quiet, "{reading:?}");
    assert!(reading.gaps.iter().all(|g| g.flatness > 0.5), "{reading:?}");
}

#[test]
fn a_chord_far_under_the_voice_is_quiet() {
    let (pcm, clean, words) = source(12, 600, |t, _| chord(t, 0.000_05));
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
}

#[test]
fn too_few_gaps_to_tell_is_quiet() {
    // n words leave at most n gaps (the last one after the last word): one short of the minimum.
    let n = u32::try_from(BED_MIN_GAPS - 1).unwrap();
    let (pcm, clean, words) = source(n, 600, |t, _| chord(t, 0.03));
    assert!(bed_reading(&pcm, &clean, &words).gaps.len() < BED_MIN_GAPS);
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
}

#[test]
fn gaps_under_200_ms_and_no_sound_are_not_read() {
    let (pcm, clean, words) = source(24, 150, |t, _| chord(t, 0.03));
    assert!(bed_reading(&pcm, &clean, &words).gaps.is_empty());
    assert_eq!(
        bed_of(&[], &[], &[(0, 300), (900, 1200), (1800, 2100)]),
        SoundBed::Quiet
    );
}

#[test]
fn speech_left_in_a_gap_by_coarse_word_times_is_not_read() {
    // The "gaps" between the words' times hold voice (as the recogniser's coarse times leave
    // them): the cleaned voice keeps it, so no gap is found and nothing is read.
    let voice = |t: f64, _: &mut u64| 0.1 * (2.0 * std::f64::consts::PI * 150.0 * t).sin();
    let (pcm, _, words) = source(12, 600, voice);
    let clean = pcm.clone();
    assert!(bed_reading(&pcm, &clean, &words).gaps.is_empty());
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
}

// --- V6.7 (P354a, CP 1 Q9): the bed read once on the whole source ---

/// `source`'s sound brought to 16 kHz, as the source keeps it (`pcm16.f32`).
fn at16(pcm48: &[f32]) -> Vec<f32> {
    offcut_dsp::resample::resample_mono(
        pcm48,
        offcut_types::Hz::new(48_000),
        offcut_types::Hz::new(16_000),
    )
}

#[test]
fn the_source_is_read_at_a_fifth_a_half_and_four_fifths() {
    use offcut_dsp::bed::source_bed_windows;
    assert_eq!(source_bed_windows(30), vec![6, 15, 24]);
    assert_eq!(source_bed_windows(10), vec![2, 5, 8]);
    assert_eq!(source_bed_windows(2), vec![0, 1]);
    assert_eq!(source_bed_windows(1), vec![0]);
    assert!(source_bed_windows(0).is_empty());
}

#[test]
fn windows_too_sparse_alone_are_read_together() {
    use offcut_dsp::bed::source_bed_read;
    // Each window: one gap short of the minimum, every gap holding a chord near the voice.
    let n = u32::try_from(BED_MIN_GAPS - 1).unwrap();
    let (pcm, clean, words) = source(n, 600, |t, _| chord(t, 0.03));
    assert_eq!(bed_of(&pcm, &clean, &words), SoundBed::Quiet);
    let one = (pcm.as_slice(), clean.as_slice(), words.as_slice());
    let reading = source_bed_read(&[one, one, one]);
    assert_eq!(reading.windows, 3, "{reading:?}");
    assert!(reading.gaps >= BED_MIN_GAPS, "{reading:?}");
    assert_eq!(reading.bed_gaps, reading.gaps, "{reading:?}");
    assert_eq!(reading.bed, SoundBed::Music, "{reading:?}");
}

#[test]
fn a_bed_in_one_window_of_three_is_not_the_source_s() {
    use offcut_dsp::bed::source_bed_read;
    // An intro with music, the rest a quiet room: the gaps together are under BED_SHARE.
    let (music, mclean, mwords) = source(12, 600, |t, _| chord(t, 0.03));
    let (room, rclean, rwords) = source(12, 600, |_, seed| 0.0005 * noise(seed));
    let reading = source_bed_read(&[
        (music.as_slice(), mclean.as_slice(), mwords.as_slice()),
        (room.as_slice(), rclean.as_slice(), rwords.as_slice()),
        (room.as_slice(), rclean.as_slice(), rwords.as_slice()),
    ]);
    assert!(
        reading.bed_gaps > 0 && reading.bed_gaps < reading.gaps,
        "{reading:?}"
    );
    assert_eq!(reading.bed, SoundBed::Quiet, "{reading:?}");
}

#[test]
fn a_quiet_source_read_together_is_quiet() {
    use offcut_dsp::bed::source_bed;
    let (pcm, _, words) = source(12, 600, |_, seed| 0.0005 * noise(seed));
    let pcm16 = at16(&pcm);
    let windows: Vec<offcut_dsp::bed::SourceWindow<'_>> =
        (0..3).map(|_| (pcm16.as_slice(), words.clone())).collect();
    assert_eq!(source_bed(&windows).bed, SoundBed::Quiet);
}

#[test]
fn no_window_or_an_empty_one_reads_quiet() {
    use offcut_dsp::bed::source_bed;
    assert_eq!(source_bed(&[]).bed, SoundBed::Quiet);
    let reading = source_bed(&[(&[][..], vec![(0, 300)])]);
    assert_eq!(reading.windows, 0);
    assert_eq!(reading.bed, SoundBed::Quiet);
}

#[test]
fn the_source_s_gaps_are_judged_as_one_sound() {
    use offcut_dsp::bed::{SOURCE_BED_SHARE, source_bed_verdict};
    let min = BED_MIN_GAPS;
    let share = (SOURCE_BED_SHARE * min as f64).ceil() as usize;
    assert_eq!(source_bed_verdict(min, share), SoundBed::Music);
    assert_eq!(source_bed_verdict(min, share - 1), SoundBed::Quiet);
    assert_eq!(source_bed_verdict(min - 1, min - 1), SoundBed::Quiet);
    assert_eq!(source_bed_verdict(0, 0), SoundBed::Quiet);
}

#[test]
fn a_source_holds_music_only_well_past_half_its_gaps() {
    // P354c, TE-51's readings at the source: a talk without music reads up to
    // half its gaps as bed (`us-f1NNmiz547U`: 16 of 32 from the browser's
    // decode, 12 of 28 from ffmpeg's; `us-EF3R5tkxrwo` 7 of 15); the sources
    // with music read 50 of 62 (`two-80lpa`) and 21 of 21.
    use offcut_dsp::bed::{BED_SHARE, SOURCE_BED_SHARE, source_bed_verdict};
    const { assert!(SOURCE_BED_SHARE > BED_SHARE) };
    for (gaps, bed_gaps) in [(32, 16), (28, 12), (15, 7), (62, 26), (75, 27)] {
        assert_eq!(
            source_bed_verdict(gaps, bed_gaps),
            SoundBed::Quiet,
            "{bed_gaps}/{gaps}"
        );
    }
    for (gaps, bed_gaps) in [(62, 50), (21, 21), (20, 13)] {
        assert_eq!(
            source_bed_verdict(gaps, bed_gaps),
            SoundBed::Music,
            "{bed_gaps}/{gaps}"
        );
    }
}
