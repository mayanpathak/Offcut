#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! `route_probe_link` (docs/link D-810): between 45 and 90 minutes a link's
//! file is a long source; everywhere else, and whenever an earlier rule
//! refuses, the answer is `route_probe_with`'s from the long page.

use offcut_mp4::route::{AudioAccept, DecodeAnswers, route_probe_with, source_info};
use offcut_mp4::route_link::route_probe_link;
use offcut_types::{
    AudioCodec, AudioTrackInfo, Bytes, ContainerKind, DurMs, Entry, FpsMilli, Hz,
    MAX_LINK_SOURCE_DURATION, MAX_SOURCE_DURATION, ProbeInfo, Px, RejectReason, Rotation, Route,
    RouteFlags, RouteReject, SourceReject, VideoCodec, VideoDetail, VideoTrackInfo,
};

const MINUTE: u32 = 60_000;
const YES: DecodeAnswers = DecodeAnswers {
    video: true,
    opus: true,
};

fn flags(long_video: bool, high_res: bool) -> RouteFlags {
    RouteFlags {
        long_video,
        high_res,
        hdr_ok: false,
    }
}

/// 1920x1080 H.264 at 30 fps with one AAC track, as the helper's files are.
fn of(duration: u32) -> ProbeInfo {
    ProbeInfo {
        container: ContainerKind::Mp4,
        file_size: Bytes::new(1_200_000_000),
        duration: DurMs::new(duration),
        video_tracks: 1,
        audio_tracks: 1,
        video: Some(VideoTrackInfo {
            codec: VideoCodec::H264,
            codec_string: "avc1.640028".to_owned(),
            coded_width: Px::new(1920),
            coded_height: Px::new(1080),
            rotation: Rotation::R0,
            avg_fps: FpsMilli::new(30_000),
            max_fps: FpsMilli::new(30_000),
            is_vfr: false,
            frame_count: 18_000,
        }),
        audio: Some(AudioTrackInfo {
            codec: AudioCodec::Aac,
            codec_string: "mp4a.40.2".to_owned(),
            sample_rate: Hz::new(48_000),
            channels: 2,
        }),
    }
}

fn link(p: &ProbeInfo, flags: RouteFlags) -> Result<Route, RouteReject> {
    let accept = AudioAccept { opus: false };
    route_probe_link(p, &VideoDetail::default(), YES, flags, accept)
}

fn rejected(reason: RejectReason) -> Result<Route, RouteReject> {
    Err(RouteReject::Clip(reason))
}

/// A name, a change that breaks one rule, the detail and the browser's answer.
type Broken = (
    &'static str,
    fn(&mut ProbeInfo),
    VideoDetail,
    DecodeAnswers,
    RouteReject,
);

/// The cases of `route_probe.rs`' table, less the length itself.
fn broken() -> Vec<Broken> {
    let sdr = VideoDetail::default;
    let clip = RouteReject::Clip;
    vec![
        (
            "container",
            |p| p.container = ContainerKind::Other,
            sdr(),
            YES,
            clip(RejectReason::Container),
        ),
        (
            "no video",
            |p| (p.video_tracks, p.video) = (0, None),
            sdr(),
            YES,
            clip(RejectReason::NoVideo),
        ),
        (
            "hevc",
            |p| p.video.as_mut().unwrap().codec = VideoCodec::Hevc,
            sdr(),
            YES,
            clip(RejectReason::Hevc),
        ),
        (
            "vp9",
            |p| p.video.as_mut().unwrap().codec = VideoCodec::Vp9,
            sdr(),
            YES,
            clip(RejectReason::VideoCodec),
        ),
        (
            "no audio",
            |p| (p.audio_tracks, p.audio) = (0, None),
            sdr(),
            YES,
            clip(RejectReason::NoAudio),
        ),
        (
            "mp3",
            |p| p.audio.as_mut().unwrap().codec = AudioCodec::Mp3,
            sdr(),
            YES,
            clip(RejectReason::AudioCodec),
        ),
        (
            "opus",
            |p| p.audio.as_mut().unwrap().codec = AudioCodec::Opus,
            sdr(),
            YES,
            clip(RejectReason::AudioCodec),
        ),
        (
            "size",
            |p| p.video.as_mut().unwrap().coded_width = Px::new(1_921),
            sdr(),
            YES,
            clip(RejectReason::Resolution),
        ),
        (
            "rate",
            |p| p.video.as_mut().unwrap().avg_fps = FpsMilli::new(60_501),
            sdr(),
            YES,
            clip(RejectReason::FrameRate),
        ),
        (
            "hdr",
            |_| (),
            VideoDetail {
                is_hdr: true,
                hevc_codec_string: None,
            },
            YES,
            RouteReject::Source(SourceReject::Hdr),
        ),
        (
            "decoder",
            |_| (),
            sdr(),
            DecodeAnswers::default(),
            clip(RejectReason::DecodeUnsupported),
        ),
    ]
}

#[test]
fn from_45_to_90_minutes_a_link_and_a_dropped_file_are_a_long_source() {
    for duration in [45 * MINUTE + 1, 60 * MINUTE, MAX_LINK_SOURCE_DURATION.get()] {
        for high_res in [false, true] {
            let p = of(duration);
            let info = source_info(&p, &VideoDetail::default()).unwrap();
            assert_eq!(info.duration.get(), duration);
            assert_eq!(
                link(&p, flags(true, high_res)),
                Ok(Route::Long(info.clone()))
            );
            // The same file dropped.
            assert_eq!(
                route_probe_with(
                    &p,
                    &VideoDetail::default(),
                    YES,
                    Entry::Long,
                    flags(true, high_res),
                    AudioAccept::default()
                ),
                Ok(Route::Long(info))
            );
        }
    }
    let over = of(MAX_LINK_SOURCE_DURATION.get() + 1);
    assert_eq!(
        link(&over, flags(true, true)),
        rejected(RejectReason::Duration)
    );
}

#[test]
fn with_the_long_page_off_it_is_refused_as_before() {
    for high_res in [false, true] {
        assert_eq!(
            link(&of(60 * MINUTE), flags(false, high_res)),
            rejected(RejectReason::Duration)
        );
    }
}

#[test]
fn a_file_that_breaks_an_earlier_rule_keeps_that_rules_refusal() {
    for (name, change, detail, answers, reason) in broken() {
        let mut p = of(60 * MINUTE);
        change(&mut p);
        let got = route_probe_link(
            &p,
            &detail,
            answers,
            flags(true, false),
            AudioAccept::default(),
        );
        assert_eq!(got, Err(reason), "{name}");
    }
}

#[test]
fn every_other_length_is_route_probe_with_from_the_long_page() {
    let mut compared = 0;
    let lengths = [
        0,
        1,
        60_000,
        90_000,
        90_001,
        600_000,
        MAX_SOURCE_DURATION.get(),
        MAX_LINK_SOURCE_DURATION.get() + 1,
        u32::MAX,
    ];
    for duration in lengths {
        let mut cases = broken();
        cases.push((
            "whole",
            |_| (),
            VideoDetail::default(),
            YES,
            RouteReject::Clip(RejectReason::Duration),
        ));
        cases.push((
            "two tracks",
            |p| p.audio_tracks = 2,
            VideoDetail::default(),
            YES,
            RouteReject::Clip(RejectReason::Duration),
        ));
        for (name, change, detail, answers, _) in cases {
            let mut p = of(duration);
            change(&mut p);
            for flags in [
                flags(false, false),
                flags(true, false),
                flags(false, true),
                flags(true, true),
            ] {
                for opus in [false, true] {
                    let accept = AudioAccept { opus };
                    assert_eq!(
                        route_probe_link(&p, &detail, answers, flags, accept),
                        route_probe_with(&p, &detail, answers, Entry::Long, flags, accept),
                        "{name}, {duration} ms, {flags:?}"
                    );
                    compared += 1;
                }
            }
        }
    }
    assert_eq!(compared, 9 * 13 * 8);
}
