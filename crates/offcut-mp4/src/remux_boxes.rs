//! V6.3 (D-512, P227): the `moov` of a part file. Each track keeps the
//! source's `stsd` byte for byte (its codec configuration, `colr`, `pasp`,
//! `btrt`) and its `tkhd` matrix; the sample tables are rebuilt for the
//! copied samples, in the source's own media timescale, with `ctts` when the
//! samples are shown out of decode order and an edit list that starts the
//! track at the part's first presented instant. No `udta`, zero creation
//! times (P-13). The box writers are the muxer's (`mux_boxes.rs`).

use crate::mux_boxes::{Chunk, container, edts, mdhd, mdia, mvhd, stbl, tkhd_with_matrix, trak};

/// The movie timescale of a part file: milliseconds, as the muxer's.
pub(crate) const MOVIE_TIMESCALE: u32 = 1_000;

/// One track of a part file, as its tables will say it.
pub(crate) struct TrackOut {
    pub(crate) handler: [u8; 4],
    /// The source's `stsd` box, header included.
    pub(crate) stsd: Vec<u8>,
    pub(crate) matrix: [i32; 9],
    /// The display size, for a video track.
    pub(crate) size: Option<(u16, u16)>,
    pub(crate) timescale: u32,
    /// Each sample's duration, in decode order, in `timescale` ticks.
    pub(crate) durations: Vec<u32>,
    /// Each sample's composition offset, never negative; `None` when every
    /// sample is shown in decode order.
    pub(crate) offsets: Option<Vec<u32>>,
    /// The numbers, from 1, of the sync samples; `None` when all are.
    pub(crate) sync: Option<Vec<u32>>,
    pub(crate) sizes: Vec<u32>,
    /// Where the track's one chunk starts in the file.
    pub(crate) chunk: u64,
    /// The edit: shown from `media_time` ticks for `shown` milliseconds.
    pub(crate) media_time: u32,
    pub(crate) shown: u32,
}

/// Runs of equal values, as `stts` and `ctts` store them.
fn runs(values: &[u32]) -> Vec<(u32, u32)> {
    let mut out: Vec<(u32, u32)> = Vec::new();
    for value in values {
        match out.last_mut() {
            Some((run, last)) if last == value => *run = run.saturating_add(1),
            _ => out.push((1, *value)),
        }
    }
    out
}

fn track_box(id: u32, track: &TrackOut) -> Vec<u8> {
    let durations = runs(&track.durations);
    let offsets = track.offsets.as_deref().map(runs);
    let count = u32::try_from(track.sizes.len()).unwrap_or(u32::MAX);
    let chunks = [Chunk {
        offset: track.chunk,
        samples: count,
    }];
    let tables = stbl(
        track.stsd.clone(),
        &durations,
        offsets.as_deref(),
        track.sync.as_deref(),
        &track.sizes,
        if count == 0 { &[] } else { &chunks },
    );
    let total: u64 = track.durations.iter().map(|d| u64::from(*d)).sum();
    let media = mdhd(track.timescale, u32::try_from(total).unwrap_or(u32::MAX));
    let header = tkhd_with_matrix(id, track.shown, track.size, &track.matrix);
    let edit = edts(track.shown, track.media_time);
    trak(header, Some(edit), mdia(media, &track.handler, tables))
}

/// The `moov` of a part file of `shown` milliseconds: the video track (id 1)
/// and the audio track (id 2), in that order.
pub(crate) fn moov(tracks: &[&TrackOut], shown: u32) -> Vec<u8> {
    let next = u32::try_from(tracks.len())
        .unwrap_or(u32::MAX)
        .saturating_add(1);
    let mut children = vec![mvhd(MOVIE_TIMESCALE, shown, next)];
    children.extend((1u32..).zip(tracks).map(|(id, t)| track_box(id, t)));
    container(b"moov", &children)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn runs_group_equal_neighbours_only() {
        assert_eq!(runs(&[]), []);
        assert_eq!(runs(&[3, 3, 3, 1, 3]), [(3, 3), (1, 1), (1, 3)]);
    }
}
