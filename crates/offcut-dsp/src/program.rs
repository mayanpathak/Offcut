//! [ONLY place that changes duration] The program's audio: the cleaned voice
//! laid out on the time map, with music under it (TS §40.6, seam S-6). This
//! is the one function of `offcut-dsp` that may return another length than it
//! is given (INV-10). In V4 it never does: the only map is the identity and
//! there is no music, and anything else is refused (D-164).

pub use offcut_types::VoiceMode;
use offcut_types::{CUT_XFADE, Segment, Span};
use offcut_types::{Lufs, OutSpan, TimeMap};

use crate::DspError;
use crate::config::ChainConfig;
use crate::loudness::integrated;

/// How a program is put together. Empty in V4: V6.3 adds the cross-fade at a
/// join, V6.7 the ducking of music under speech.
/// V6.2 (D-487): which voice the program is built on. `Clean` (the default,
/// V5's) is `run_chain`'s `out48`; `Level` is `level_only`'s `lvl48`.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct ProgramConfig {
    pub voice: VoiceMode,
}

/// A music bed (V6.7): mono 48 kHz, with its measured loudness.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct MusicInput<'a> {
    pub pcm48: &'a [f32],
    pub loudness: Lufs,
}

/// The program's audio, mono 48 kHz, and its loudness by the chain's meter.
#[derive(Clone, Debug, PartialEq)]
pub struct ProgramAudio {
    pub samples: Vec<f32>,
    pub loudness: Lufs,
}

/// `out48` played as `map` says, with `music` under the `speech` spans. V4
/// takes the identity map and no music only, and returns `out48` unchanged,
/// with its loudness; any other map or a music input is `Unsupported`. The
/// map's length is not compared with `out48`'s: the identity plays the
/// recording as it is, whatever its length.
///
/// V6.2 (D-487): `out48` is the voice `cfg.voice` names, `out48` for
/// `Clean` and `lvl48` for `Level`. Both are as long as the recording and
/// are read the same way, so the program is that voice on the map.
pub fn assemble(
    out48: &[f32],
    map: &TimeMap,
    speech: &[OutSpan],
    music: Option<MusicInput<'_>>,
    cfg: &ProgramConfig,
) -> Result<ProgramAudio, DspError> {
    // Where music ducks (V6.7), and how a join is smoothed (V6.3).
    let _ = (speech, cfg);
    if !map.is_identity() || music.is_some() {
        return Err(DspError::Unsupported);
    }
    if out48.is_empty() {
        return Err(DspError::Empty);
    }
    // The chain's meter, and its reading for a programme it cannot measure.
    let loudness = integrated(out48).unwrap_or(ChainConfig::default().absolute_silence);
    Ok(ProgramAudio {
        samples: out48.to_vec(),
        loudness,
    })
}

/// V6.3 (v6.3 plan §9, D-510): the program on a map with cuts. On the
/// identity map it is `assemble`, unchanged. On a map of `Source` segments
/// only, the kept spans of `out48` are laid end to end, and each join is an
/// equal-power cross-fade of `CUT_XFADE` centred on it whose extra half on
/// each side is removed audio: the outgoing span plays d/2 past its end, the
/// incoming one starts d/2 before its start. `samples.len()` is
/// `out_duration × 48` exactly (missing samples past `out48`'s end read 0).
/// A `Hold` (V6.6) or music (V6.7) is `Unsupported`.
///
/// Why not `assemble` itself: `program_identity.rs` (frozen, §2.7) holds
/// `assemble` to refusing every map that is not the identity, and no row of
/// TS §41 lets that proof change; a new entry point leaves it as it is, as
/// D-544 did for `validate`.
pub fn assemble_cuts(
    out48: &[f32],
    map: &TimeMap,
    speech: &[OutSpan],
    music: Option<MusicInput<'_>>,
    cfg: &ProgramConfig,
) -> Result<ProgramAudio, DspError> {
    if map.is_identity() || music.is_some() {
        return assemble(out48, map, speech, music, cfg);
    }
    if out48.is_empty() {
        return Err(DspError::Empty);
    }
    let mut spans = Vec::with_capacity(map.segments().len());
    for segment in map.segments() {
        match segment {
            Segment::Source { src } => spans.push(*src),
            Segment::Hold { .. } => return Err(DspError::Unsupported),
        }
    }
    let samples = splice(out48, &spans);
    let loudness = integrated(&samples).unwrap_or(ChainConfig::default().absolute_silence);
    Ok(ProgramAudio { samples, loudness })
}

/// Samples per millisecond at 48 kHz.
const PER_MS: usize = 48;

/// The kept `spans` (ascending, recording time) end to end, an equal-power
/// cross-fade of `CUT_XFADE` centred on every join (D-510).
fn splice(out48: &[f32], spans: &[Span]) -> Vec<f32> {
    let at = |i: usize| out48.get(i).copied().unwrap_or(0.0);
    let half = CUT_XFADE.get() as usize * PER_MS / 2;
    // 1. The kept spans laid end to end; each join's program sample and the
    //    recording samples either side of it.
    let mut samples = Vec::new();
    let mut joins = Vec::with_capacity(spans.len());
    for (n, span) in spans.iter().enumerate() {
        let start = span.start.get() as usize * PER_MS;
        let end = span.end.get() as usize * PER_MS;
        samples.extend((start..end).map(at));
        if let Some(next) = spans.get(n + 1) {
            joins.push((samples.len(), end, next.start.get() as usize * PER_MS));
        }
    }
    // 2. Each join's window [join - half, join + half): the outgoing span
    //    reads on past its end into the removed audio, the incoming one from
    //    the removed audio before its start; sin/cos gains.
    for (join, end, next_start) in joins {
        for i in 0..2 * half {
            let Some(sample) = (join + i)
                .checked_sub(half)
                .and_then(|p| samples.get_mut(p))
            else {
                continue;
            };
            let outgoing = at((end + i).saturating_sub(half));
            let incoming = at((next_start + i).saturating_sub(half));
            let theta = std::f32::consts::FRAC_PI_2 * (i as f32 + 0.5) / (2 * half) as f32;
            *sample = outgoing * theta.cos() + incoming * theta.sin();
        }
    }
    samples
}

/// V6.6b (D-686, DC-31): the program of a map whose only hold is its last
/// segment (`offcut-plan::timemap::with_end_hold`, the end card): the map's
/// `Source` segments as `assemble_cuts` lays them out (a single segment from
/// 0 is `assemble`'s voice, read to the map's length), the last
/// `HELD_FADE_MS` of it faded to nothing so the voice does not stop on a
/// click, then `dur × 48` zero samples. `samples.len()` is
/// `out_duration × 48` exactly. A map with no hold, a hold anywhere else, or
/// nothing played before the hold is `Unsupported`.
///
/// Why the splice is called here rather than `assemble_cuts` on a second
/// map: only `offcut-plan` may build a map from segments (its grep test), and
/// `assemble_cuts` on a map of `Source` segments is that splice and the
/// loudness of its result; `program_held.rs` holds the two equal.
/// `assemble` and `assemble_cuts` are not changed and still refuse a `Hold`
/// (`program_identity.rs`, frozen).
pub fn assemble_held(
    out48: &[f32],
    map: &TimeMap,
    speech: &[OutSpan],
    cfg: &ProgramConfig,
) -> Result<ProgramAudio, DspError> {
    // Where music ducks (V6.7); the voice is the one `cfg` names, as in `assemble`.
    let _ = (speech, cfg);
    let Some((Segment::Hold { dur, .. }, played)) = map.segments().split_last() else {
        return Err(DspError::Unsupported);
    };
    let mut spans = Vec::with_capacity(played.len());
    for segment in played {
        match segment {
            Segment::Source { src } => spans.push(*src),
            Segment::Hold { .. } => return Err(DspError::Unsupported),
        }
    }
    if spans.is_empty() {
        return Err(DspError::Unsupported);
    }
    if out48.is_empty() {
        return Err(DspError::Empty);
    }
    let mut samples = splice(out48, &spans);
    let fade = (HELD_FADE_MS * PER_MS).min(samples.len());
    let from = samples.len() - fade;
    for (k, sample) in samples.iter_mut().skip(from).enumerate() {
        *sample *= (fade - k) as f32 / fade as f32;
    }
    samples.resize(samples.len() + dur.get() as usize * PER_MS, 0.0);
    let loudness = integrated(&samples).unwrap_or(ChainConfig::default().absolute_silence);
    Ok(ProgramAudio { samples, loudness })
}

/// V6.6b (D-686): how long the voice fades out before an end card's hold.
pub const HELD_FADE_MS: usize = 10;

#[cfg(test)]
mod tests {
    use offcut_types::DurMs;

    use super::*;

    #[test]
    fn the_identity_gives_the_voice_back_and_nothing_else_is_done() {
        let voice: Vec<f32> = (0..48_000).map(|i| (i as f32 * 0.01).sin() * 0.3).collect();
        let identity = TimeMap::identity(DurMs::new(1_000));
        let program = assemble(&voice, &identity, &[], None, &ProgramConfig::default()).unwrap();
        assert_eq!(program.samples, voice);
        assert_eq!(program.loudness, integrated(&voice).unwrap());
        // Silence cannot be measured: the chain's floor.
        let quiet = assemble(
            &[0.0; 48_000],
            &identity,
            &[],
            None,
            &ProgramConfig::default(),
        );
        assert_eq!(
            quiet.unwrap().loudness,
            ChainConfig::default().absolute_silence
        );
        assert_eq!(
            assemble(&[], &identity, &[], None, &ProgramConfig::default()),
            Err(DspError::Empty)
        );
        let bed = MusicInput {
            pcm48: &voice,
            loudness: Lufs::new(-20.0).unwrap(),
        };
        assert_eq!(
            assemble(&voice, &identity, &[], Some(bed), &ProgramConfig::default()),
            Err(DspError::Unsupported)
        );
    }
}
