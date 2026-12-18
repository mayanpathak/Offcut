//! Placing the sounds (v6.7 D-740, plan §9; CP 0's `mix.py` and `cues.py`).
//! Each cue's sound sits on its time, its peak there (`Align::Peak`) or its
//! first sample (`Align::Onset`; the pack's sounds start at their onset, their
//! lead cut in P332), at `rel_db` from the voice's loudness, measured against
//! the sound's body loudness (the part within 20 dB of its peak). The sounds
//! are summed into their own bus, after the music's duck, and are not ducked.
//! A sound that would start before 0 or end after the program is trimmed there
//! with a 5 ms fade; one whose time is past the program is moved, whole, to
//! end on its last sample;
//! none is dropped, and the count of those trimmed or moved is returned.

use offcut_types::Align;

use crate::mix::PlacedSound;

const RATE: f64 = 48_000.0;
/// The fade on a sound cut at the program's start or end.
pub const SOUND_EDGE_FADE_MS: u32 = 5;
/// `sfx_loudness`: the body is the 20 ms frames within this of the loudest.
const BODY_BELOW_PEAK_DB: f64 = 20.0;
const BODY_FRAME: usize = 960;

/// The sounds placed on a program of `n` samples.
#[derive(Clone, Debug, PartialEq)]
pub struct SoundBus {
    pub planes: [Vec<f32>; 2],
    /// How many sounds were trimmed at an edge or moved to the end.
    pub trimmed: usize,
}

/// The sounds on a program of `n` samples whose voice reads `reference` LUFS
/// (two loudspeakers). `None` for no sound.
pub fn place_sounds(sounds: &[PlacedSound<'_>], reference: f32, n: usize) -> Option<SoundBus> {
    if sounds.is_empty() || n == 0 {
        return None;
    }
    let mut planes = [vec![0.0_f32; n], vec![0.0_f32; n]];
    let mut trimmed = 0;
    for s in sounds {
        trimmed += usize::from(place_one(&mut planes, s, reference, n));
    }
    Some(SoundBus { planes, trimmed })
}

/// Adds one sound; true when it was trimmed or moved.
fn place_one(bus: &mut [Vec<f32>; 2], s: &PlacedSound<'_>, reference: f32, n: usize) -> bool {
    let [l, r] = s.pcm;
    let len = l.len().min(r.len());
    if len == 0 {
        return false;
    }
    let dur = n as f64 / RATE;
    let anchor = s.at_s.max(0.0);
    let mut moved = s.at_s < 0.0;
    let off = match s.align {
        Align::Peak => s.peak_offset_s.max(0.0),
        Align::Onset => 0.0,
    };
    let start = ((anchor - off) * RATE).round() as i64;
    let mut head = usize::try_from(-start).unwrap_or(0);
    let mut at = usize::try_from(start).unwrap_or(0);
    let mut take = len.saturating_sub(head).min(n.saturating_sub(at));
    if anchor > dur || take == 0 {
        // Its time is past the program: the whole sound is moved so that it
        // ends on the program's last sample.
        head = 0;
        take = len.min(n);
        at = n - take;
        moved = true;
    }
    let cut_head = head > 0;
    let cut_tail = head + take < len;
    let gain = 10_f64.powf(f64::from(reference + s.rel_db - s.body_lufs) / 20.0);
    let fade = (SOUND_EDGE_FADE_MS as usize * 48).min(take);
    for (plane, src) in bus.iter_mut().zip([l, r]) {
        let dst = plane.iter_mut().skip(at).take(take);
        for (k, (o, x)) in dst.zip(src.iter().skip(head)).enumerate() {
            let mut w = gain;
            if cut_head && k < fade {
                w *= k as f64 / fade as f64;
            }
            if cut_tail && k + fade >= take {
                w *= (take - 1 - k) as f64 / fade as f64;
            }
            *o = (f64::from(*o) + f64::from(*x) * w) as f32;
        }
    }
    moved || cut_head || cut_tail
}

/// A sound's body loudness (`sfx_loudness` in CP 0's `mix.py`): K-weighted,
/// in 20 ms frames summed over both channels, the mean power of the frames
/// within 20 dB of the loudest, as LUFS. `None` for silence.
pub fn sound_body_lufs(pcm: [&[f32]; 2]) -> Option<f32> {
    let powers: Vec<f64> = {
        let [l, r] = pcm;
        let (kl, kr) = (k_weight(l), k_weight(r));
        kl.as_chunks::<BODY_FRAME>()
            .0
            .iter()
            .zip(kr.as_chunks::<BODY_FRAME>().0.iter())
            .map(|(a, b)| {
                let ms = |x: &[f64]| x.iter().map(|v| v * v).sum::<f64>() / BODY_FRAME as f64;
                ms(a) + ms(b)
            })
            .collect()
    };
    let db = |p: f64| 10.0 * (p + 1e-20).log10();
    let top = powers
        .iter()
        .copied()
        .map(db)
        .fold(f64::NEG_INFINITY, f64::max);
    let body: Vec<f64> = powers
        .iter()
        .copied()
        .filter(|&p| db(p) > top - BODY_BELOW_PEAK_DB)
        .collect();
    if body.is_empty() || top <= -200.0 {
        return None;
    }
    let mean = body.iter().sum::<f64>() / body.len() as f64;
    Some((-0.691 + 10.0 * mean.log10()) as f32)
}

/// BS.1770's pre-filter then its RLB high-pass, coefficients for 48 kHz (CP 0's
/// `audio.py`), in `f64` from rest.
fn k_weight(x: &[f32]) -> Vec<f64> {
    const B1: [f64; 3] = [
        1.535_124_859_586_97,
        -2.691_696_189_406_38,
        1.198_392_810_852_85,
    ];
    const A1: [f64; 2] = [-1.690_659_293_182_41, 0.732_480_774_215_85];
    const B2: [f64; 3] = [1.0, -2.0, 1.0];
    const A2: [f64; 2] = [-1.990_047_454_833_98, 0.990_072_250_366_21];
    let mut s1 = [0.0_f64; 2];
    let mut s2 = [0.0_f64; 2];
    let section = |b: [f64; 3], a: [f64; 2], z: &mut [f64; 2], v: f64| {
        let [b0, b1, b2] = b;
        let [a1, a2] = a;
        let [z1, z2] = *z;
        let y = b0 * v + z1;
        *z = [b1 * v - a1 * y + z2, b2 * v - a2 * y];
        y
    };
    x.iter()
        .map(|&v| {
            let y = section(B1, A1, &mut s1, f64::from(v));
            section(B2, A2, &mut s2, y)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn silence_has_no_body() {
        let z = vec![0.0_f32; 9_600];
        assert_eq!(sound_body_lufs([&z, &z]), None);
    }

    #[test]
    fn a_sound_past_the_end_is_moved_not_dropped() {
        let x = vec![0.5_f32; 4_800];
        let s = PlacedSound {
            pcm: [&x, &x],
            at_s: 9.0,
            align: Align::Onset,
            rel_db: 0.0,
            body_lufs: -14.0,
            peak_offset_s: 0.0,
        };
        let bus = place_sounds(&[s], -14.0, 48_000);
        let bus = bus.unwrap_or(SoundBus {
            planes: [Vec::new(), Vec::new()],
            trimmed: 0,
        });
        assert_eq!(bus.trimmed, 1);
        assert!(bus.planes[0].iter().skip(48_000 - 4_800).all(|&v| v > 0.4));
    }
}
