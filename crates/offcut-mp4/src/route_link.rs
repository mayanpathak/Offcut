//! The route of a file that the Offcut Helper fetched from a pasted link
//! (docs/link D-810): `route_probe_with` from the long page, which is called
//! and not repeated here, with its last limit moved to 90 minutes. Since
//! 2026-12-30 a dropped file has that limit too, and the two answer alike.

use offcut_types::{
    Entry, MAX_LINK_SOURCE_DURATION, MAX_SOURCE_DURATION, ProbeInfo, RejectReason, Route,
    RouteFlags, RouteReject, VideoDetail,
};

use crate::route::{AudioAccept, DecodeAnswers, route_probe_with, source_info};

/// `route_probe_with` with `Entry::Long`, whose limit is
/// `MAX_LINK_SOURCE_DURATION`. The length is that function's last rule on the
/// long page, so a file refused for it has passed every other one.
pub fn route_probe_link(
    p: &ProbeInfo,
    detail: &VideoDetail,
    answers: DecodeAnswers,
    flags: RouteFlags,
    accept: AudioAccept,
) -> Result<Route, RouteReject> {
    let routed = route_probe_with(p, detail, answers, Entry::Long, flags, accept);
    let only_too_long = routed == Err(RouteReject::Clip(RejectReason::Duration))
        // With the long page's flag off that is the clip page's answer, and it stands.
        && flags.long_video
        && p.duration > MAX_SOURCE_DURATION
        && p.duration <= MAX_LINK_SOURCE_DURATION;
    if !only_too_long {
        return routed;
    }
    source_info(p, detail)
        .map(Route::Long)
        .ok_or(RouteReject::Clip(RejectReason::NoAudio))
}
