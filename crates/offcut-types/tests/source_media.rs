//! `SourceMedia`, `PartFile` and the grouping (TS §44.8; v6.3 plan §11.3):
//! `whole` is the identity; `file_at` at every boundary; parts that overlap
//! once widened share a file, parts far apart do not, the widening clamps to
//! the source, touching merges; `from_files` refuses files that miss a part's
//! widened range; the checks that need no assembly also run on read.

use offcut_types::{
    Assembly, AssemblyError, DurMs, OpfsPath, PART_COPY_HANDLE, Part, PartFile, PartRole,
    SourceMedia, SourceMs, SourceSpan, plan_part_files,
};

fn span(start: u32, end: u32) -> SourceSpan {
    SourceSpan {
        start: SourceMs::new(start),
        end: SourceMs::new(end),
    }
}

fn body(start: u32, end: u32) -> Part {
    Part {
        src: span(start, end),
        role: PartRole::Body,
    }
}

fn path(n: u32) -> Result<OpfsPath, AssemblyError> {
    OpfsPath::new(&format!("clips/short1/parts/{n}.mp4"))
}

/// A file covering `covers`, its first sample at `starts_at`.
fn file(n: u32, covers: SourceSpan, starts_at: u32) -> Result<PartFile, AssemblyError> {
    Ok(PartFile {
        covers,
        starts_at: SourceMs::new(starts_at),
        path: path(n)?,
    })
}

const SOURCE: DurMs = DurMs::new(600_000);
const HANDLE: DurMs = PART_COPY_HANDLE;

#[test]
fn the_handle_is_one_second() {
    assert_eq!(PART_COPY_HANDLE, DurMs::new(1_000));
}

#[test]
fn whole_is_the_identity() {
    for d in [0, 1, 60_000, 90_000] {
        let media = SourceMedia::whole(path(0).unwrap(), DurMs::new(d));
        let files: Vec<&PartFile> = media.files().collect();
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].covers, span(0, d));
        assert_eq!(files[0].starts_at, SourceMs::new(0));
        for s in 0..=d {
            let (at, into) = media.file_at(SourceMs::new(s));
            assert_eq!(at, files[0], "d = {d}, s = {s}");
            assert_eq!(into, DurMs::new(s), "d = {d}, s = {s}");
        }
    }
}

#[test]
fn a_whole_clip_needs_its_own_file_only() {
    let assembly = Assembly::whole(DurMs::new(60_000));
    assert_eq!(plan_part_files(&assembly, HANDLE), vec![span(0, 60_000)]);
    let media = SourceMedia::whole(path(0).unwrap(), DurMs::new(60_000));
    let files: Vec<PartFile> = media.files().cloned().collect();
    assert_eq!(SourceMedia::from_files(files, &assembly, HANDLE), Ok(media));
}

#[test]
fn parts_that_overlap_once_widened_share_a_file() {
    // 1.5 s apart in the source: widened by 1 s each, they overlap.
    let assembly =
        Assembly::from_parts(vec![body(100_000, 110_000), body(111_500, 120_000)], SOURCE).unwrap();
    assert_eq!(
        plan_part_files(&assembly, HANDLE),
        vec![span(99_000, 121_000)]
    );
}

#[test]
fn parts_whose_widened_spans_touch_share_a_file() {
    // Exactly 2 s apart: the widened spans touch at 112 000.
    let assembly =
        Assembly::from_parts(vec![body(100_000, 111_000), body(113_000, 120_000)], SOURCE).unwrap();
    assert_eq!(
        plan_part_files(&assembly, HANDLE),
        vec![span(99_000, 121_000)]
    );
    // Touching parts, too.
    let touching =
        Assembly::from_parts(vec![body(5_000, 6_000), body(6_000, 9_000)], SOURCE).unwrap();
    assert_eq!(
        plan_part_files(&touching, HANDLE),
        vec![span(4_000, 10_000)]
    );
}

#[test]
fn parts_far_apart_get_a_file_each_in_source_order() {
    // Played hook first, from late in the source; 1 ms more than 2 s apart.
    let assembly = Assembly::from_parts(
        vec![
            body(400_000, 407_000),
            body(100_000, 110_000),
            body(112_001, 120_000),
        ],
        SOURCE,
    )
    .unwrap();
    assert_eq!(
        plan_part_files(&assembly, HANDLE),
        vec![
            span(99_000, 111_000),
            span(111_001, 121_000),
            span(399_000, 408_000)
        ]
    );
}

#[test]
fn the_widening_clamps_at_zero_and_at_the_source_end() {
    let source = DurMs::new(60_000);
    let assembly = Assembly::from_parts(
        vec![body(59_500, 60_000), body(300, 5_000), body(20_000, 21_000)],
        source,
    )
    .unwrap();
    assert_eq!(
        plan_part_files(&assembly, HANDLE),
        vec![span(0, 6_000), span(19_000, 22_000), span(58_500, 60_000)]
    );
    // A handle of 0 copies the parts as they are.
    assert_eq!(
        plan_part_files(&assembly, DurMs::new(0)),
        vec![span(300, 5_000), span(20_000, 21_000), span(59_500, 60_000)]
    );
}

/// Three parts out of order and the files `plan_part_files` asks for, each
/// file starting at a keyframe 700 ms before its range.
fn short_with_files() -> Result<(Assembly, Vec<PartFile>), AssemblyError> {
    let assembly = Assembly::from_parts(
        vec![
            body(400_000, 407_000),
            body(100_000, 110_000),
            body(111_500, 120_000),
        ],
        SOURCE,
    )?;
    let files = vec![
        file(0, span(98_300, 121_000), 98_300)?,
        file(1, span(398_300, 408_000), 398_300)?,
    ];
    Ok((assembly, files))
}

#[test]
fn from_files_accepts_files_that_hold_every_widened_part() {
    let (assembly, files) = short_with_files().unwrap();
    let media = SourceMedia::from_files(files.clone(), &assembly, HANDLE).unwrap();
    assert_eq!(media.files().cloned().collect::<Vec<_>>(), files);
    // Given in any order, kept in source order.
    let reversed: Vec<PartFile> = files.iter().rev().cloned().collect();
    assert_eq!(
        SourceMedia::from_files(reversed, &assembly, HANDLE),
        Ok(media)
    );
}

#[test]
fn from_files_refuses_files_that_miss_a_widened_part() {
    let (assembly, files) = short_with_files().unwrap();
    let refuse = |files: Vec<PartFile>| SourceMedia::from_files(files, &assembly, HANDLE);
    // One ms short at the start of the first group's widened range.
    let mut late = files.clone();
    late[0].covers.start = SourceMs::new(99_001);
    late[0].starts_at = SourceMs::new(99_001);
    assert_eq!(refuse(late), Err(AssemblyError::BadFiles));
    // One ms short at the end of the hook's widened range.
    let mut early = files.clone();
    early[1].covers.end = SourceMs::new(407_999);
    assert_eq!(refuse(early), Err(AssemblyError::BadFiles));
    // A part missing altogether.
    assert_eq!(refuse(vec![files[0].clone()]), Err(AssemblyError::BadFiles));
    // No file.
    assert_eq!(refuse(vec![]), Err(AssemblyError::BadFiles));
    // Two files that together cover a group but neither alone does.
    let split = vec![
        file(0, span(98_300, 110_500), 98_300).unwrap(),
        file(2, span(110_500, 121_000), 110_500).unwrap(),
        files[1].clone(),
    ];
    assert_eq!(refuse(split), Err(AssemblyError::BadFiles));
}

#[test]
fn from_files_refuses_a_malformed_file() {
    let (assembly, files) = short_with_files().unwrap();
    let mut empty = files.clone();
    empty[1].covers = span(408_000, 408_000);
    assert_eq!(
        SourceMedia::from_files(empty, &assembly, HANDLE),
        Err(AssemblyError::BadFiles)
    );
    // Its first sample after the start of what it covers.
    let mut starts_late = files.clone();
    starts_late[0].starts_at = SourceMs::new(98_301);
    assert_eq!(
        SourceMedia::from_files(starts_late, &assembly, HANDLE),
        Err(AssemblyError::BadFiles)
    );
}

#[test]
fn file_at_every_boundary() {
    let (assembly, files) = short_with_files().unwrap();
    let media = SourceMedia::from_files(files.clone(), &assembly, HANDLE).unwrap();
    let at = |s: u32| {
        let (file, into) = media.file_at(SourceMs::new(s));
        (file.path.as_str().to_owned(), into.get())
    };
    let first = files[0].path.as_str().to_owned();
    let second = files[1].path.as_str().to_owned();
    // The first file, from its first instant to its last, both ends included.
    assert_eq!(at(98_300), (first.clone(), 0));
    assert_eq!(at(100_000), (first.clone(), 1_700));
    assert_eq!(at(120_000), (first.clone(), 21_700));
    assert_eq!(at(121_000), (first.clone(), 22_700));
    // The second file.
    assert_eq!(at(398_300), (second.clone(), 0));
    assert_eq!(at(400_000), (second.clone(), 1_700));
    assert_eq!(at(408_000), (second.clone(), 9_700));
    // Between the files, and past the last: the last file starting before.
    assert_eq!(at(121_001), (first.clone(), 22_701));
    assert_eq!(at(398_299), (first.clone(), 300_000 - 1));
    assert_eq!(at(408_001), (second.clone(), 9_701));
    // Before the first file: the first file, at its start.
    assert_eq!(at(0), (first.clone(), 0));
    assert_eq!(at(98_299), (first, 0));
}

#[test]
fn file_at_every_part_time_of_the_short_lands_in_its_file() {
    let (assembly, files) = short_with_files().unwrap();
    let media = SourceMedia::from_files(files, &assembly, HANDLE).unwrap();
    for t in 0..assembly.duration().get() {
        let pos = assembly.to_source(offcut_types::TimeMs::new(t));
        let (file, into) = media.file_at(pos.at);
        assert!(
            file.covers.start <= pos.at && pos.at < file.covers.end,
            "t = {t}"
        );
        assert_eq!(file.starts_at.get() + into.get(), pos.at.get(), "t = {t}");
    }
}

#[test]
fn round_trips_as_its_files() {
    let (assembly, files) = short_with_files().unwrap();
    let media = SourceMedia::from_files(files, &assembly, HANDLE).unwrap();
    let json = serde_json::to_string(&media).unwrap();
    assert_eq!(
        json,
        concat!(
            r#"{"files":["#,
            r#"{"covers":{"start":98300,"end":121000},"starts_at":98300,"path":"clips/short1/parts/0.mp4"},"#,
            r#"{"covers":{"start":398300,"end":408000},"starts_at":398300,"path":"clips/short1/parts/1.mp4"}]}"#
        )
    );
    assert_eq!(serde_json::from_str::<SourceMedia>(&json).unwrap(), media);
}

#[test]
fn the_checks_that_need_no_assembly_run_on_read() {
    let read = |json: &str| serde_json::from_str::<SourceMedia>(json).map_err(|e| e.to_string());
    let one = |covers: &str, starts: u32, path: &str| {
        format!(r#"{{"files":[{{"covers":{covers},"starts_at":{starts},"path":"{path}"}}]}}"#)
    };
    assert!(read(&one(r#"{"start":0,"end":10}"#, 0, "a/0.mp4")).is_ok());
    let bad = [
        r#"{"files":[]}"#.to_owned(),
        one(r#"{"start":10,"end":10}"#, 10, "a/0.mp4"),
        one(r#"{"start":10,"end":20}"#, 11, "a/0.mp4"),
        one(r#"{"start":0,"end":10}"#, 0, "../0.mp4"),
        r#"{"files":[],"extra":1}"#.to_owned(),
    ];
    for json in bad {
        assert!(read(&json).is_err(), "{json}");
    }
    assert!(
        read(r#"{"files":[]}"#)
            .unwrap_err()
            .contains("do not cover")
    );
}
