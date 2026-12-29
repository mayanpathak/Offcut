//! V6.11 (P570, D-1172): an MP4 of pictures only, written while it is
//! encoded: the part of a short with its new background, and the cutout it
//! was made with.
//!
//! `ftyp` and the header of `mdat` go out first, each sample as it comes, and
//! `finish` writes the length of `mdat` and the `moov` behind it. Until then
//! the file has no `moov` and no reader opens it, so a file whose making was
//! stopped can never be taken for a whole one. No sample is held in memory,
//! only its size and its times.
//!
//! Every picture keeps its own time and length: the media timescale is the
//! microsecond, the unit WebCodecs gives, so nothing is rounded. The first
//! picture shown is at time 0. There is no sound track, no rotation, no title
//! and no location, and every time stamp is 0.

use offcut_types::{Bytes, Micros, Px};

use crate::MuxError;
use crate::mux::MuxSink;
use crate::mux_boxes::{boxed, ftyp, mdat_header, stsd_video};
use crate::remux_boxes::{TrackOut, moov};

/// Microseconds.
const TIMESCALE: u32 = 1_000_000;
const MICROS_PER_MS: i64 = 1_000;
/// Upright, whatever the recording was: the pictures were turned before.
const IDENTITY: [i32; 9] = [0x1_0000, 0, 0, 0, 0x1_0000, 0, 0, 0, 0x4000_0000];
/// An `stsd` box up to the body of its one entry: its own header, version,
/// count, and the entry's header.
const STSD_HEAD: usize = 24;

/// Which formula turned the pictures into YUV.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PictureMatrix {
    Bt709,
    Bt601,
}

impl PictureMatrix {
    /// Primaries, transfer and matrix as H.273 numbers them: 1 for BT.709, 6
    /// for BT.601 (SMPTE 170M).
    fn code(self) -> u16 {
        match self {
            PictureMatrix::Bt709 => 1,
            PictureMatrix::Bt601 => 6,
        }
    }
}

/// What the file says of its pictures.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PictureSpec {
    pub width: Px,
    pub height: Px,
    /// The encoder's `avcC`.
    pub avcc: Vec<u8>,
    pub matrix: PictureMatrix,
    pub full_range: bool,
}

/// When one picture is shown and decoded, for how long it is shown, and
/// whether it can be decoded on its own.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PictureTime {
    pub pts: Micros,
    pub dts: Micros,
    pub duration: Micros,
    pub key: bool,
}

/// The file `finish` closed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PictureFile {
    pub frames: u32,
    /// From the first picture shown to the end of the last.
    pub duration: Micros,
    pub bytes: Bytes,
}

pub struct PicturePart<S> {
    sink: S,
    size: (u16, u16),
    stsd: Vec<u8>,
    mdat_at: u64,
    /// The first byte after everything written so far.
    end: u64,
    sizes: Vec<u32>,
    times: Vec<PictureTime>,
}

/// The colour box of `spec`.
fn colr(spec: &PictureSpec) -> Vec<u8> {
    let mut body = b"nclx".to_vec();
    for _ in 0..3 {
        body.extend_from_slice(&spec.matrix.code().to_be_bytes());
    }
    body.push(if spec.full_range { 0x80 } else { 0 });
    boxed(b"colr", &body)
}

/// The muxer's `avc1` entry with a colour box behind its `avcC`.
fn stsd(spec: &PictureSpec, width: u16, height: u16) -> Result<Vec<u8>, MuxError> {
    let plain = stsd_video(width, height, &spec.avcc);
    let mut entry = plain
        .get(STSD_HEAD..)
        .ok_or(MuxError::BadConfig("avcc"))?
        .to_vec();
    entry.extend_from_slice(&colr(spec));
    // Version and flags, then a count of one.
    let mut body = vec![0, 0, 0, 0, 0, 0, 0, 1];
    body.extend_from_slice(&boxed(b"avc1", &entry));
    Ok(boxed(b"stsd", &body))
}

fn ticks(micros: i64) -> Result<u32, MuxError> {
    u32::try_from(micros).map_err(|_| MuxError::BadConfig("times"))
}

impl<S: MuxSink> PicturePart<S> {
    /// Writes `ftyp` and the header of `mdat`.
    pub fn new(sink: S, spec: &PictureSpec) -> Result<PicturePart<S>, MuxError> {
        if spec.avcc.is_empty() {
            return Err(MuxError::BadConfig("avcc"));
        }
        let side = |px: Px| u16::try_from(px.get()).ok().filter(|&px| px > 0);
        let (Some(width), Some(height)) = (side(spec.width), side(spec.height)) else {
            return Err(MuxError::BadConfig("size"));
        };
        let head = ftyp();
        let mut part = PicturePart {
            sink,
            size: (width, height),
            stsd: stsd(spec, width, height)?,
            mdat_at: head.len() as u64,
            end: 0,
            sizes: Vec::new(),
            times: Vec::new(),
        };
        part.append(&head)?;
        part.append(&mdat_header(16))?;
        Ok(part)
    }

    /// One sample, in the order they are decoded. The first is a key; a
    /// decode time is after the one before it, and a length is not empty.
    /// `finish` finds two pictures shown at one time.
    pub fn add(&mut self, data: &[u8], time: PictureTime) -> Result<(), MuxError> {
        match self.times.last() {
            None if !time.key => return Err(MuxError::BadConfig("first frame")),
            Some(last) if time.dts <= last.dts => return Err(MuxError::OutOfOrder),
            _ => {}
        }
        if time.duration.get() <= 0 {
            return Err(MuxError::BadConfig("duration"));
        }
        let size = u32::try_from(data.len())
            .ok()
            .filter(|&size| size > 0)
            .ok_or(MuxError::BadConfig("sample"))?;
        self.append(data)?;
        self.sizes.push(size);
        self.times.push(time);
        Ok(())
    }

    /// Writes the length of `mdat`, then `moov` behind it. From here on the
    /// file can be read.
    pub fn finish(mut self) -> Result<PictureFile, MuxError> {
        let (track, duration) = self.track()?;
        // Rounded up, so that the edit never cuts the last picture's end.
        let shown = ticks(duration.saturating_add(MICROS_PER_MS - 1) / MICROS_PER_MS)?;
        let head = moov(&[&TrackOut { shown, ..track }], shown);
        let mdat = self.end.saturating_sub(self.mdat_at);
        self.append(&head)?;
        self.sink
            .write_at(Bytes::new(self.mdat_at), &mdat_header(mdat))?;
        Ok(PictureFile {
            frames: u32::try_from(self.sizes.len()).unwrap_or(u32::MAX),
            duration: Micros::new(duration),
            bytes: Bytes::new(self.end),
        })
    }

    /// The track's tables, and how long the pictures are shown, in
    /// microseconds.
    ///
    /// A sample lasts, in the tables, until the next one is decoded; for
    /// pictures decoded in the order they are shown that is the distance to
    /// the next picture. The last one lasts as long as it was given.
    fn track(&self) -> Result<(TrackOut, i64), MuxError> {
        let mut shown: Vec<(i64, i64)> = self
            .times
            .iter()
            .map(|t| (t.pts.get(), t.pts.get().saturating_add(t.duration.get())))
            .collect();
        shown.sort_unstable();
        if shown.windows(2).any(|w| matches!(w, [a, b] if a.0 == b.0)) {
            return Err(MuxError::OutOfOrder);
        }
        let empty = MuxError::BadConfig("no frame");
        let (first, _) = *shown.first().ok_or(empty)?;
        let end = shown.iter().map(|&(_, end)| end).max().ok_or(empty)?;

        let dts = || self.times.iter().map(|t| t.dts.get());
        let mut durations = Vec::with_capacity(self.times.len());
        for (at, next) in dts().zip(dts().skip(1)) {
            durations.push(ticks(next.saturating_sub(at))?);
        }
        if let Some(last) = self.times.last() {
            durations.push(ticks(last.duration.get())?);
        }
        // The media's own clock holds 32 bits: 71 minutes.
        ticks(durations.iter().map(|&d| i64::from(d)).sum())?;

        // How far a picture is behind its decode time at the most: every one
        // is moved by it, and the edit takes it out again.
        let ahead = |t: &PictureTime| t.dts.get().saturating_sub(t.pts.get());
        let delay = self.times.iter().map(ahead).max().unwrap_or(0);
        let offsets = self
            .times
            .iter()
            .map(|t| ticks(delay.saturating_sub(ahead(t))))
            .collect::<Result<Vec<u32>, _>>()?;
        let start = dts().next().ok_or(empty)?;
        let media_time = ticks(first.saturating_add(delay).saturating_sub(start))?;

        let sync: Vec<u32> = (1u32..)
            .zip(&self.times)
            .filter(|(_, t)| t.key)
            .map(|(number, _)| number)
            .collect();
        let track = TrackOut {
            handler: *b"vide",
            stsd: self.stsd.clone(),
            matrix: IDENTITY,
            size: Some(self.size),
            timescale: TIMESCALE,
            durations,
            offsets: offsets.iter().any(|&o| o != 0).then_some(offsets),
            sync: (sync.len() != self.times.len()).then_some(sync),
            sizes: self.sizes.clone(),
            chunk: self.mdat_at.saturating_add(16),
            media_time,
            shown: 0,
        };
        Ok((track, end.saturating_sub(first)))
    }

    fn append(&mut self, data: &[u8]) -> Result<(), MuxError> {
        self.sink.write_at(Bytes::new(self.end), data)?;
        self.end = self.end.saturating_add(data.len() as u64);
        Ok(())
    }
}
