//! Which path a file takes (TS §43.1, v6.1implementation §6.2, D-395). With
//! both flags off, `route_probe` is `validate_probe`: rule 1 calls it and
//! returns what it returns. Every later rule runs only with a flag on.
//!
//! As read (P172): the signature carries a `VideoDetail` beside the
//! `ProbeInfo` (HDR and the HEVC string, which `ProbeInfo` cannot hold without
//! changing V5's literals) and refuses with a `RouteReject` (`REJECT_HDR` is
//! not a `RejectReason`, whose list V5's tests pin). See `offcut-types/src/source.rs`.
//!
//! V6.4 (D-562, DC-23): `route_probe_with` adds the browser's answer for an
//! Opus track and the build's acceptance (`opus_audio`); `route_probe` is it
//! with Opus refused, so every V6.1 caller and test is unchanged.

use offcut_types::limits::{INPUT_FPS_TOLERANCE, MAX_CLIP_DURATION, MAX_INPUT_FPS, MAX_LONG_SIDE};
use offcut_types::{
    AudioCodec, ClipInfo, ContainerKind, Entry, MAX_INPUT_LONG_SIDE, MAX_SOURCE_DURATION,
    Orientation, ProbeInfo, Px, RejectReason, Rotation, Route, RouteFlags, RouteReject, SourceInfo,
    SourceReject, VideoCodec, VideoDetail, VideoTrackInfo,
};

use offcut_types::Assembly;

use crate::validate::validate_probe;

fn reject(reason: RejectReason) -> Result<Route, RouteReject> {
    Err(RouteReject::Clip(reason))
}

/// The display size, after the rotation.
fn display_size(video: &VideoTrackInfo) -> (Px, Px) {
    match video.rotation {
        Rotation::R0 | Rotation::R180 => (video.coded_width, video.coded_height),
        Rotation::R90 | Rotation::R270 => (video.coded_height, video.coded_width),
    }
}

/// The codec string the browser is given: for HEVC the one built from `hvcC`
/// when there is one; otherwise the probe's, as V5 has it.
fn video_codec_string(video: &VideoTrackInfo, detail: &VideoDetail) -> String {
    match (video.codec, &detail.hevc_codec_string) {
        (VideoCodec::Hevc, Some(built)) => built.clone(),
        _ => video.codec_string.clone(),
    }
}

/// A `ClipInfo` built as `validate_probe` builds it (a property test over
/// every fixture proves the two equal); `validate_probe` keeps its own body.
fn clip_info(p: &ProbeInfo, detail: &VideoDetail) -> Option<ClipInfo> {
    let video = p.video.as_ref()?;
    let audio = p.audio.as_ref()?;
    let (display_width, display_height) = display_size(video);
    // A square clip is landscape (TS §10.3).
    let portrait = display_height > display_width;
    Some(ClipInfo {
        duration: p.duration,
        display_width,
        display_height,
        rotation: video.rotation,
        orientation: if portrait {
            Orientation::Portrait
        } else {
            Orientation::Landscape
        },
        is_vfr: video.is_vfr,
        video_codec_string: video_codec_string(video, detail),
        audio_codec_string: audio.codec_string.clone(),
        audio_sample_rate: audio.sample_rate,
        audio_channels: audio.channels,
    })
}

/// A `SourceInfo` for a probed file of any length (V6.3, D-539: made `pub`
/// so the dev driver can describe a source; V6.4 gets it from the long path).
pub fn source_info(p: &ProbeInfo, detail: &VideoDetail) -> Option<SourceInfo> {
    let clip = clip_info(p, detail)?;
    let video = p.video.as_ref()?;
    Some(SourceInfo {
        duration: clip.duration,
        display_width: clip.display_width,
        display_height: clip.display_height,
        rotation: clip.rotation,
        orientation: clip.orientation,
        is_vfr: clip.is_vfr,
        is_hdr: detail.is_hdr,
        avg_fps: video.avg_fps,
        video_codec: video.codec,
        video_codec_string: clip.video_codec_string,
        audio_codec_string: clip.audio_codec_string,
        audio_sample_rate: clip.audio_sample_rate,
        audio_channels: clip.audio_channels,
        // The demuxer reads the first audio track in file order (P171).
        audio_track: 0,
        audio_tracks: p.audio_tracks,
    })
}

/// The `ClipInfo` of a short (TS §10.8, §44; D-539): its duration is the
/// assembly's, and everything else is the source's, since every part is a
/// stretch of the same file.
pub fn short_clip_info(source: &SourceInfo, assembly: &Assembly) -> ClipInfo {
    ClipInfo {
        duration: assembly.duration(),
        display_width: source.display_width,
        display_height: source.display_height,
        rotation: source.rotation,
        orientation: source.orientation,
        is_vfr: source.is_vfr,
        video_codec_string: source.video_codec_string.clone(),
        audio_codec_string: source.audio_codec_string.clone(),
        audio_sample_rate: source.audio_sample_rate,
        audio_channels: source.audio_channels,
    }
}

/// Routes a probed file. `decode_supported` is the browser's answer for the
/// video config (for HEVC, asked with the `hvcC` description, D-398). The
/// file-size rule is not here: the import checks it before any copy, as V5.
pub fn route_probe(
    p: &ProbeInfo,
    detail: &VideoDetail,
    decode_supported: bool,
    entry: Entry,
    flags: RouteFlags,
) -> Result<Route, RouteReject> {
    route_probe_with(
        p,
        detail,
        DecodeAnswers {
            video: decode_supported,
            opus: false,
        },
        entry,
        flags,
        AudioAccept { opus: false },
    )
}

/// V6.4 (D-562): the browser's answers for one file. `video` is what
/// `route_probe` calls `decode_supported`; `opus` is `AudioDecoder`'s answer
/// for the file's Opus track (D-567), `false` for any other track.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct DecodeAnswers {
    pub video: bool,
    pub opus: bool,
}

/// V6.4 (D-562): the audio the build accepts beyond AAC; `opus` is
/// `FEATURES.opus_audio` (off by default).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct AudioAccept {
    pub opus: bool,
}

/// V6.4 (D-562): `route_probe` with the Opus answer and the build's
/// acceptance. Rule 8 reads "the first audio track is AAC, or it is Opus and
/// both `accept.opus` and `answers.opus` hold"; every other rule, and their
/// order, is `route_probe`'s. Rule 1 (`validate_probe`, `high_res` off) still
/// refuses Opus.
pub fn route_probe_with(
    p: &ProbeInfo,
    detail: &VideoDetail,
    answers: DecodeAnswers,
    entry: Entry,
    flags: RouteFlags,
    accept: AudioAccept,
) -> Result<Route, RouteReject> {
    let decode_supported = answers.video;
    // The long page does not exist with its flag off; a call from it is a clip's.
    let entry = if flags.long_video { entry } else { Entry::Clip };
    // 1: exact V5.
    if entry == Entry::Clip && !flags.high_res {
        return validate_probe(p, decode_supported)
            .map(Route::Clip)
            .map_err(RouteReject::Clip);
    }
    // 2
    if p.container == ContainerKind::Other {
        return reject(RejectReason::Container);
    }
    // 3
    let Some(video) = p.video.as_ref().filter(|_| p.video_tracks > 0) else {
        return reject(RejectReason::NoVideo);
    };
    // 4: V5's rule while `high_res` is off.
    if video.codec == VideoCodec::Hevc && !flags.high_res {
        return reject(RejectReason::Hevc);
    }
    // 5
    if !matches!(video.codec, VideoCodec::H264 | VideoCodec::Hevc) {
        return reject(RejectReason::VideoCodec);
    }
    // 6: HEVC is refused only when the browser cannot decode it (DC-2).
    if video.codec == VideoCodec::Hevc && !decode_supported {
        return reject(RejectReason::Hevc);
    }
    // 7
    let Some(audio) = p.audio.as_ref().filter(|_| p.audio_tracks > 0) else {
        return reject(RejectReason::NoAudio);
    };
    // 8: the first audio track's codec.
    // V6.4 (D-562): Opus only with the build's acceptance and the browser's answer.
    let opus = audio.codec == AudioCodec::Opus && accept.opus && answers.opus;
    if audio.codec != AudioCodec::Aac && !opus {
        return reject(RejectReason::AudioCodec);
    }
    // 9: the size as shown, after the rotation.
    let (width, height) = display_size(video);
    let max_side = if flags.high_res {
        MAX_INPUT_LONG_SIDE
    } else {
        MAX_LONG_SIDE
    };
    if width.max(height) > max_side {
        return reject(RejectReason::Resolution);
    }
    // 10
    if video.avg_fps.get()
        > MAX_INPUT_FPS
            .get()
            .saturating_add(INPUT_FPS_TOLERANCE.get())
    {
        return reject(RejectReason::FrameRate);
    }
    // 11
    if detail.is_hdr && !flags.hdr_ok {
        return Err(RouteReject::Source(SourceReject::Hdr));
    }
    // 12
    if !decode_supported {
        return reject(RejectReason::DecodeUnsupported);
    }
    // 13: a short file is a clip, from either page.
    if p.duration <= MAX_CLIP_DURATION && p.audio_tracks == 1 {
        return clip_info(p, detail)
            .map(Route::Clip)
            .ok_or(RouteReject::Clip(RejectReason::NoAudio));
    }
    // 14: the clip path keeps its rule.
    if p.duration <= MAX_CLIP_DURATION {
        return reject(RejectReason::MultiAudioTrack);
    }
    // 15: the clip page keeps V5's limit.
    if entry == Entry::Clip {
        return reject(RejectReason::Duration);
    }
    // 16: the long page's limit.
    if p.duration > MAX_SOURCE_DURATION {
        return reject(RejectReason::Duration);
    }
    // 17
    source_info(p, detail)
        .map(Route::Long)
        .ok_or(RouteReject::Clip(RejectReason::NoAudio))
}
