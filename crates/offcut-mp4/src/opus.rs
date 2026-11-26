//! V6.4 (v6.4implementation §7.1, D-561, D-563, D-564): Opus in MP4. The
//! `dOps` box of an `Opus` sample entry (the Opus-in-ISOBMFF mapping, §4.3.2),
//! and where an Opus track starts when the file has no edit list.
//!
//! `dOps` is kept beside the sample entry's `config`, never in it: `config` is
//! what the demuxer hands the audio decoder as its description, and Opus is
//! decoded with none (D-563, measured by TE-33 in P243).

use crate::boxes::SampleEntry;
use crate::sample_table::TrackTable;

/// The rate an Opus decoder always outputs, whatever `dOps` says the input
/// was: the codec's own clock (RFC 7845 §4.2). Pre-skip counts at this rate.
pub const OPUS_RATE: u32 = 48_000;

/// The fields of a `dOps` box, version 0. Multi-byte fields are big-endian in
/// the box. `input_rate` is informational only and never the decode rate.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct OpusConfig {
    /// Output channel count.
    pub channels: u8,
    /// Samples at 48 kHz to discard from the decoder's first output.
    pub pre_skip: u16,
    pub input_rate: u32,
    /// Output gain, Q7.8 dB.
    pub gain: i16,
    /// Channel mapping family: 0 is mono or stereo with no table.
    pub family: u8,
}

impl OpusConfig {
    /// What V6.4 decodes: mapping family 0, one or two channels (D-561).
    /// Anything else is read but refused (`AudioCodec::Other`).
    pub fn is_supported(&self) -> bool {
        self.family == 0 && (1..=2).contains(&self.channels)
    }
}

/// The fixed part of `dOps`, before any channel mapping table.
const DOPS_FIXED_LEN: usize = 11;

/// A `dOps` payload as `OpusConfig`, or `None` when it is not a well-formed
/// version 0 box: shorter than its fixed part, another version, no channels,
/// or (family other than 0) a mapping table that does not fit the box or
/// whose counts do not agree. A family other than 0 is read only so that it
/// can be refused by name.
pub fn parse_dops(bytes: &[u8]) -> Option<OpusConfig> {
    let fixed = bytes.get(..DOPS_FIXED_LEN)?;
    let &[version, channels, p0, p1, r0, r1, r2, r3, g0, g1, family] = fixed else {
        return None;
    };
    if version != 0 || channels == 0 {
        return None;
    }
    if family != 0 {
        // StreamCount, CoupledCount, then one mapping byte per output channel.
        let table = bytes.get(DOPS_FIXED_LEN..)?;
        let (&streams, rest) = table.split_first()?;
        let (&coupled, mapping) = rest.split_first()?;
        if streams == 0 || coupled > streams || mapping.len() < usize::from(channels) {
            return None;
        }
    }
    Some(OpusConfig {
        channels,
        pre_skip: u16::from_be_bytes([p0, p1]),
        input_rate: u32::from_be_bytes([r0, r1, r2, r3]),
        gain: i16::from_be_bytes([g0, g1]),
        family,
    })
}

/// D-564: an Opus track with no edit list starts `pre_skip` samples before
/// time 0, so the decoder's first `pre_skip` samples fall before the start.
/// With an edit list the list places the track, as for AAC (the tester's file
/// says 336 against a pre-skip of 312, and follows its list). Applied to the
/// resolved table of an audio track; anything but an Opus entry with a `dOps`
/// is left as it is.
pub(crate) fn place_without_edit_list(table: &mut TrackTable, entry: &SampleEntry, has_elst: bool) {
    let Some(config) = entry.opus else {
        return;
    };
    if has_elst || &entry.fourcc != b"Opus" {
        return;
    }
    let ticks = u64::from(config.pre_skip) * u64::from(table.timescale) / u64::from(OPUS_RATE);
    let ticks = i64::try_from(ticks).unwrap_or(i64::MAX);
    table.edit_offset = table.edit_offset.saturating_add(ticks);
    table.presented = table.presented.saturating_sub(ticks).max(0);
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The tester's `dOps`: version 0, 2 channels, pre-skip 312, 48000, gain 0, family 0.
    const TESTER: [u8; 11] = [0, 2, 0x01, 0x38, 0, 0, 0xBB, 0x80, 0, 0, 0];

    #[test]
    fn the_testers_dops_reads_as_written() {
        assert_eq!(
            parse_dops(&TESTER),
            Some(OpusConfig {
                channels: 2,
                pre_skip: 312,
                input_rate: 48_000,
                gain: 0,
                family: 0,
            })
        );
        assert_eq!(parse_dops(&TESTER).map(|c| c.is_supported()), Some(true));
    }

    #[test]
    fn gain_is_signed_big_endian() {
        let mut bytes = TESTER;
        bytes[8] = 0xFF;
        bytes[9] = 0x00;
        assert_eq!(parse_dops(&bytes).map(|c| c.gain), Some(-256));
    }

    #[test]
    fn a_short_box_another_version_or_no_channels_is_none() {
        assert_eq!(parse_dops(&TESTER[..10]), None);
        assert_eq!(parse_dops(&[]), None);
        let mut v1 = TESTER;
        v1[0] = 1;
        assert_eq!(parse_dops(&v1), None);
        let mut none = TESTER;
        none[1] = 0;
        assert_eq!(parse_dops(&none), None);
    }

    #[test]
    fn family_1_is_read_with_its_table_and_refused() {
        // 6 channels, family 1: 4 streams, 2 coupled, mapping 0 4 1 2 3 5.
        let mut bytes = vec![0, 6, 0x01, 0x38, 0, 0, 0xBB, 0x80, 0, 0, 1];
        bytes.extend_from_slice(&[4, 2, 0, 4, 1, 2, 3, 5]);
        let config = parse_dops(&bytes);
        assert_eq!(config.map(|c| (c.channels, c.family)), Some((6, 1)));
        assert_eq!(config.map(|c| c.is_supported()), Some(false));
    }

    #[test]
    fn a_family_1_table_cut_short_or_inconsistent_is_none() {
        let head = [0u8, 6, 0x01, 0x38, 0, 0, 0xBB, 0x80, 0, 0, 1];
        let cut = [head.as_slice(), &[4, 2, 0, 4, 1]].concat();
        assert_eq!(parse_dops(&cut), None);
        let no_table = head.to_vec();
        assert_eq!(parse_dops(&no_table), None);
        let coupled_over = [head.as_slice(), &[2, 3, 0, 1, 2, 3, 4, 5]].concat();
        assert_eq!(parse_dops(&coupled_over), None);
    }

    #[test]
    fn three_channels_on_family_0_is_read_and_refused() {
        let mut bytes = TESTER;
        bytes[1] = 3;
        assert_eq!(parse_dops(&bytes).map(|c| c.is_supported()), Some(false));
    }

    fn table(timescale: u32) -> TrackTable {
        TrackTable {
            timescale,
            sample_count: 0,
            resolved: true,
            samples: Vec::new(),
            edit_offset: 0,
            presented: 48_000,
        }
    }

    fn opus_entry() -> SampleEntry {
        SampleEntry {
            fourcc: *b"Opus",
            opus: parse_dops(&TESTER),
            ..SampleEntry::default()
        }
    }

    #[test]
    fn with_no_edit_list_the_track_starts_pre_skip_before_zero() {
        let mut t = table(48_000);
        place_without_edit_list(&mut t, &opus_entry(), false);
        assert_eq!((t.edit_offset, t.presented), (312, 48_000 - 312));
    }

    #[test]
    fn the_pre_skip_is_converted_to_the_media_timescale() {
        let mut t = table(96_000);
        place_without_edit_list(&mut t, &opus_entry(), false);
        assert_eq!(t.edit_offset, 624);
    }

    #[test]
    fn an_edit_list_or_another_codec_is_left_alone() {
        let mut t = table(48_000);
        place_without_edit_list(&mut t, &opus_entry(), true);
        assert_eq!((t.edit_offset, t.presented), (0, 48_000));
        let aac = SampleEntry {
            fourcc: *b"mp4a",
            ..SampleEntry::default()
        };
        place_without_edit_list(&mut t, &aac, false);
        assert_eq!((t.edit_offset, t.presented), (0, 48_000));
    }
}
