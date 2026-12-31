//! The Assembly (TS §44.2; v6.3 plan D-532, D-536, D-537, D-538): every
//! refusal, also on read; touching and out-of-order parts; the round trip;
//! the time conversions; INV-26 for `whole`; `OpfsPath`.

use offcut_types::ONE_VIDEO_MAX;
use offcut_types::{
    Assembly, AssemblyError, AssemblyPos, DurMs, MAX_PARTS_PER_SHORT, MAX_SHORT_DURATION, OpfsPath,
    Part, PartRole, SourceMs, SourceSpan, TimeMs,
};

fn part(start: u32, end: u32, role: PartRole) -> Part {
    Part {
        src: SourceSpan {
            start: SourceMs::new(start),
            end: SourceMs::new(end),
        },
        role,
    }
}

fn body(start: u32, end: u32) -> Part {
    part(start, end, PartRole::Body)
}

const SOURCE: DurMs = DurMs::new(600_000);

/// Three parts out of source order: a hook from late in the source first,
/// then the setup, then the body, with gaps between them in the source.
fn three_out_of_order() -> Result<Assembly, AssemblyError> {
    Assembly::from_parts(
        vec![
            part(400_000, 407_250, PartRole::Hook),
            part(100_000, 112_500, PartRole::Setup),
            part(250_000, 271_125, PartRole::Body),
        ],
        SOURCE,
    )
}

fn read(json: &str) -> Result<Assembly, String> {
    serde_json::from_str::<Assembly>(json).map_err(|e| e.to_string())
}

#[test]
fn refuses_no_parts() {
    assert_eq!(
        Assembly::from_parts(vec![], SOURCE),
        Err(AssemblyError::NoParts)
    );
}

#[test]
fn refuses_an_empty_or_reversed_part() {
    for bad in [body(5_000, 5_000), body(6_000, 5_000)] {
        assert_eq!(
            Assembly::from_parts(vec![body(0, 1_000), bad], SOURCE),
            Err(AssemblyError::EmptyPart { part: 1 })
        );
    }
}

#[test]
fn refuses_a_part_outside_the_source() {
    let source = DurMs::new(60_000);
    assert_eq!(
        Assembly::from_parts(vec![body(0, 1_000), body(59_000, 60_001)], source),
        Err(AssemblyError::OutsideSource { part: 1 })
    );
    assert_eq!(
        Assembly::from_parts(vec![body(70_000, 71_000)], source),
        Err(AssemblyError::OutsideSource { part: 0 })
    );
    // Ending exactly at the source's end is inside.
    assert!(Assembly::from_parts(vec![body(59_000, 60_000)], source).is_ok());
}

#[test]
fn refuses_overlapping_parts_in_either_order() {
    let a = body(10_000, 20_000);
    let b = body(19_999, 30_000);
    assert_eq!(
        Assembly::from_parts(vec![a, b], SOURCE),
        Err(AssemblyError::Overlap { a: 0, b: 1 })
    );
    assert_eq!(
        Assembly::from_parts(vec![b, a], SOURCE),
        Err(AssemblyError::Overlap { a: 0, b: 1 })
    );
    // One part inside another, and two equal parts, also overlap.
    let inner = body(12_000, 13_000);
    assert_eq!(
        Assembly::from_parts(vec![body(0, 1_000), inner, a], SOURCE),
        Err(AssemblyError::Overlap { a: 1, b: 2 })
    );
    assert_eq!(
        Assembly::from_parts(vec![a, a], SOURCE),
        Err(AssemblyError::Overlap { a: 0, b: 1 })
    );
}

#[test]
fn refuses_too_many_parts() {
    let parts = |n: u32| (0..n).map(|i| body(i * 1_000, i * 1_000 + 500)).collect();
    assert!(Assembly::from_parts(parts(MAX_PARTS_PER_SHORT), SOURCE).is_ok());
    assert_eq!(
        Assembly::from_parts(parts(MAX_PARTS_PER_SHORT + 1), SOURCE),
        Err(AssemblyError::TooManyParts)
    );
}

#[test]
fn refuses_a_short_longer_than_the_limit() {
    let max = MAX_SHORT_DURATION.get();
    let exactly = vec![body(0, max / 2), body(300_000, 300_000 + max - max / 2)];
    assert_eq!(
        Assembly::from_parts(exactly, SOURCE).map(|a| a.duration()),
        Ok(MAX_SHORT_DURATION)
    );
    let over = vec![body(0, max / 2), body(300_000, 300_001 + max - max / 2)];
    assert_eq!(
        Assembly::from_parts(over, SOURCE),
        Err(AssemblyError::TooLong)
    );
}

#[test]
fn every_refusal_runs_on_read() {
    let cases = [
        (
            r#"{"source_duration":60000,"parts":[]}"#,
            "at least one part",
        ),
        (
            r#"{"source_duration":60000,"parts":[{"src":{"start":5,"end":5},"role":"body"}]}"#,
            "part 0 is empty",
        ),
        (
            r#"{"source_duration":60000,"parts":[{"src":{"start":59000,"end":60001},"role":"body"}]}"#,
            "part 0 ends after the source",
        ),
        (
            r#"{"source_duration":60000,"parts":[{"src":{"start":0,"end":10},"role":"hook"},{"src":{"start":5,"end":20},"role":"body"}]}"#,
            "parts 0 and 1 overlap",
        ),
        (
            r#"{"source_duration":600000,"parts":[{"src":{"start":0,"end":300001},"role":"body"}]}"#,
            "at most 90000 ms",
        ),
    ];
    for (json, why) in cases {
        let err = read(json).unwrap_err();
        assert!(err.contains(why), "{json}: {err}");
    }
    let nine: Vec<String> = (0..9)
        .map(|i| {
            format!(
                r#"{{"src":{{"start":{},"end":{}}},"role":"body"}}"#,
                i * 10,
                i * 10 + 5
            )
        })
        .collect();
    let json = format!(
        r#"{{"source_duration":60000,"parts":[{}]}}"#,
        nine.join(",")
    );
    assert!(read(&json).unwrap_err().contains("at most 8 parts"));
    // A field missing or unknown is refused too.
    assert!(read(r#"{"parts":[{"src":{"start":0,"end":10},"role":"body"}]}"#).is_err());
    assert!(read(r#"{"source_duration":60,"parts":[],"extra":1}"#).is_err());
}

/// (App, docs/app D-1017, engine line 1; written and green on the unchanged
/// line) At and below a short's limit, reading gives what `from_parts` made.
#[test]
fn a_short_is_read_as_it_was_made_up_to_90_seconds() {
    for len in [2, 15_000, 60_000, 89_999, 90_000] {
        let half = len / 2;
        let lists = [
            vec![body(0, len)],
            vec![body(300_000, 300_000 + len - half), body(0, half)],
        ];
        for parts in lists {
            let made = Assembly::from_parts(parts, SOURCE).unwrap();
            assert_eq!(made.duration(), DurMs::new(len));
            let json = serde_json::to_string(&made).unwrap();
            assert_eq!(read(&json).as_ref(), Ok(&made), "{json}");
        }
    }
}

/// (App, docs/app D-1016, D-1017) The read door takes one video of up to 5
/// minutes; the making door keeps a short's 90 seconds.
#[test]
fn one_video_is_read_up_to_5_minutes_and_still_not_made_by_from_parts() {
    assert_eq!(ONE_VIDEO_MAX, DurMs::new(300_000));
    let one = |end: u32| {
        format!(
            r#"{{"source_duration":600000,"parts":[{{"src":{{"start":0,"end":{end}}},"role":"body"}}]}}"#
        )
    };
    for end in [90_001, 300_000] {
        let assembly = read(&one(end)).unwrap();
        assert_eq!(assembly.duration(), DurMs::new(end));
        let written = serde_json::to_string(&assembly).unwrap();
        assert_eq!(read(&written), Ok(assembly));
        let parts = vec![body(0, end)];
        assert_eq!(
            Assembly::from_parts(parts.clone(), SOURCE),
            Err(AssemblyError::TooLong)
        );
        assert!(Assembly::with_limit(parts, SOURCE, ONE_VIDEO_MAX).is_ok());
    }
    assert!(
        read(&one(300_001))
            .unwrap_err()
            .contains("at most 90000 ms")
    );
}

/// (App, docs/app D-1017) `with_limit` is `from_parts` with the limit as a
/// value: at a short's limit both answer the same, refusal by refusal.
#[test]
fn with_limit_at_a_shorts_limit_is_from_parts() {
    let max = MAX_SHORT_DURATION.get();
    let many = |n: u32| {
        (0..n)
            .map(|i| body(i * 1_000, i * 1_000 + 500))
            .collect::<Vec<Part>>()
    };
    let cases = [
        vec![],
        many(MAX_PARTS_PER_SHORT),
        many(MAX_PARTS_PER_SHORT + 1),
        vec![body(0, 1_000), body(5_000, 5_000)],
        vec![body(0, 1_000), body(6_000, 5_000)],
        vec![body(0, 1_000), body(599_000, 600_001)],
        vec![body(599_000, 600_000)],
        vec![body(700_000, 701_000)],
        vec![body(10_000, 20_000), body(19_999, 30_000)],
        vec![body(19_999, 30_000), body(10_000, 20_000)],
        vec![body(0, 1_000), body(12_000, 13_000), body(10_000, 20_000)],
        vec![body(10_000, 20_000), body(20_000, 30_000)],
        vec![body(0, max)],
        vec![body(0, max + 1)],
        vec![body(0, max / 2), body(300_000, 300_001 + max - max / 2)],
        vec![body(0, 300_000), body(300_000, 600_000)],
    ];
    let mut refusals = Vec::new();
    for parts in cases {
        let made = Assembly::from_parts(parts.clone(), SOURCE);
        assert_eq!(
            Assembly::with_limit(parts.clone(), SOURCE, MAX_SHORT_DURATION),
            made,
            "{parts:?}"
        );
        refusals.extend(made.err());
    }
    // Every kind of refusal was among them.
    for kind in [
        AssemblyError::NoParts,
        AssemblyError::TooManyParts,
        AssemblyError::EmptyPart { part: 1 },
        AssemblyError::OutsideSource { part: 1 },
        AssemblyError::Overlap { a: 0, b: 1 },
        AssemblyError::TooLong,
    ] {
        assert!(refusals.contains(&kind), "{kind:?}");
    }
}

#[test]
fn outside_source_is_refused_on_read_although_the_parts_alone_are_valid() {
    let assembly = three_out_of_order().unwrap();
    let json = serde_json::to_string(&assembly).unwrap();
    let shrunk = json.replace(r#""source_duration":600000"#, r#""source_duration":407000"#);
    assert_ne!(json, shrunk);
    assert!(
        read(&shrunk)
            .unwrap_err()
            .contains("part 0 ends after the source")
    );
}

#[test]
fn touching_parts_are_allowed_in_either_order() {
    let forward = Assembly::from_parts(vec![body(0, 10_000), body(10_000, 20_000)], SOURCE);
    assert!(forward.is_ok());
    let backward = Assembly::from_parts(vec![body(10_000, 20_000), body(0, 10_000)], SOURCE);
    let backward = backward.unwrap();
    assert_eq!(backward.duration(), DurMs::new(20_000));
    // The source instant both touch (10 000) belongs to the part it starts.
    assert_eq!(
        backward.to_recording(SourceMs::new(10_000)),
        Some(TimeMs::new(0))
    );
    assert_eq!(
        backward.to_source(TimeMs::new(10_000)),
        AssemblyPos {
            at: SourceMs::new(0),
            part: 1
        }
    );
}

#[test]
fn out_of_order_parts_keep_their_order() {
    let assembly = three_out_of_order().unwrap();
    let roles: Vec<PartRole> = assembly.parts().iter().map(|p| p.role).collect();
    assert_eq!(roles, [PartRole::Hook, PartRole::Setup, PartRole::Body]);
    assert_eq!(assembly.duration(), DurMs::new(7_250 + 12_500 + 21_125));
    assert_eq!(assembly.source_duration(), SOURCE);
    assert!(!assembly.is_whole());
}

#[test]
fn round_trips_with_its_source_duration() {
    let assembly = three_out_of_order().unwrap();
    let json = serde_json::to_string(&assembly).unwrap();
    assert_eq!(
        json,
        concat!(
            r#"{"source_duration":600000,"parts":["#,
            r#"{"src":{"start":400000,"end":407250},"role":"hook"},"#,
            r#"{"src":{"start":100000,"end":112500},"role":"setup"},"#,
            r#"{"src":{"start":250000,"end":271125},"role":"body"}]}"#
        )
    );
    assert_eq!(read(&json).unwrap(), assembly);
    let whole = Assembly::whole(DurMs::new(74_705));
    let json = serde_json::to_string(&whole).unwrap();
    assert_eq!(
        json,
        r#"{"source_duration":74705,"parts":[{"src":{"start":0,"end":74705},"role":"whole"}]}"#
    );
    assert_eq!(read(&json).unwrap(), whole);
}

#[test]
fn to_source_then_to_recording_is_the_identity_over_the_clip() {
    let assembly = three_out_of_order().unwrap();
    let duration = assembly.duration().get();
    for t in 0..duration {
        let pos = assembly.to_source(TimeMs::new(t));
        assert_eq!(
            assembly.to_recording(pos.at),
            Some(TimeMs::new(t)),
            "t = {t}"
        );
    }
    // The clip's end maps to the last part's end, and back.
    let end = assembly.to_source(TimeMs::new(duration));
    assert_eq!(
        end,
        AssemblyPos {
            at: SourceMs::new(271_125),
            part: 2
        }
    );
    assert_eq!(assembly.to_recording(end.at), Some(TimeMs::new(duration)));
}

#[test]
fn to_source_names_the_part_and_clamps_past_the_end() {
    let assembly = three_out_of_order().unwrap();
    let at = |t: u32| assembly.to_source(TimeMs::new(t));
    let pos = |at: u32, part: u32| AssemblyPos {
        at: SourceMs::new(at),
        part,
    };
    assert_eq!(at(0), pos(400_000, 0));
    assert_eq!(at(7_249), pos(407_249, 0));
    // A join belongs to the part after it.
    assert_eq!(at(7_250), pos(100_000, 1));
    assert_eq!(at(19_749), pos(112_499, 1));
    assert_eq!(at(19_750), pos(250_000, 2));
    assert_eq!(at(40_875), pos(271_125, 2));
    assert_eq!(at(u32::MAX), pos(271_125, 2));
}

#[test]
fn to_recording_is_none_outside_every_part() {
    let assembly = three_out_of_order().unwrap();
    for s in [
        0, 99_999, 112_501, 249_999, 271_126, 399_999, 407_251, 600_000,
    ] {
        assert_eq!(assembly.to_recording(SourceMs::new(s)), None, "s = {s}");
    }
    // A part's end, where no other part starts, maps to the end of its stretch.
    assert_eq!(
        assembly.to_recording(SourceMs::new(112_500)),
        Some(TimeMs::new(19_750))
    );
    assert_eq!(
        assembly.to_recording(SourceMs::new(407_250)),
        Some(TimeMs::new(7_250))
    );
}

#[test]
fn joins_are_the_part_boundaries_ascending() {
    let assembly = three_out_of_order().unwrap();
    assert_eq!(
        assembly.joins(),
        vec![TimeMs::new(7_250), TimeMs::new(19_750)]
    );
    assert!(assembly.joins().windows(2).all(|w| w[0] < w[1]));
    assert!(Assembly::whole(DurMs::new(60_000)).joins().is_empty());
    let touching = Assembly::from_parts(vec![body(0, 1_000), body(1_000, 3_000)], SOURCE).unwrap();
    assert_eq!(touching.joins(), vec![TimeMs::new(1_000)]);
}

/// INV-26: a dropped clip's assembly is the identity at every millisecond,
/// both ends included.
#[test]
fn whole_is_the_identity_at_every_millisecond() {
    for d in [0, 1, 1_000, 74_705, 90_000] {
        let whole = Assembly::whole(DurMs::new(d));
        assert!(whole.is_whole());
        assert_eq!(whole.duration(), DurMs::new(d));
        assert_eq!(whole.source_duration(), DurMs::new(d));
        assert!(whole.joins().is_empty());
        assert_eq!(whole.parts().len(), 1);
        for t in 0..=d {
            assert_eq!(
                whole.to_source(TimeMs::new(t)),
                AssemblyPos {
                    at: SourceMs::new(t),
                    part: 0
                },
                "d = {d}, t = {t}"
            );
            assert_eq!(
                whole.to_recording(SourceMs::new(t)),
                Some(TimeMs::new(t)),
                "d = {d}, t = {t}"
            );
        }
        assert_eq!(whole.to_recording(SourceMs::new(d + 1)), None);
    }
}

#[test]
fn is_whole_is_about_the_mapping_only() {
    let one_body = Assembly::from_parts(vec![body(0, 60_000)], DurMs::new(60_000)).unwrap();
    assert!(one_body.is_whole());
    let shorter = Assembly::from_parts(vec![body(0, 59_999)], DurMs::new(60_000)).unwrap();
    assert!(!shorter.is_whole());
    let later = Assembly::from_parts(vec![body(1, 60_000)], DurMs::new(60_000)).unwrap();
    assert!(!later.is_whole());
}

#[test]
fn opfs_path_accepts_only_plain_relative_paths() {
    for good in [
        "clips/abc/parts/0.mp4",
        "a",
        "a-b_c.d/E9",
        "clips/0123-ab/parts/7.mp4",
    ] {
        assert_eq!(
            OpfsPath::new(good).map(|p| p.as_str().to_owned()),
            Ok(good.to_owned())
        );
    }
    for bad in [
        "/x",
        "a//b",
        "../x",
        "a/./b",
        "a b",
        "",
        "a/",
        "a/..",
        ".",
        "a\\b",
        "clips/ä.mp4",
    ] {
        assert_eq!(OpfsPath::new(bad), Err(AssemblyError::BadPath), "{bad:?}");
    }
}

#[test]
fn opfs_path_is_a_string_checked_on_read() {
    let path = OpfsPath::new("clips/abc/parts/0.mp4").unwrap();
    let json = serde_json::to_string(&path).unwrap();
    assert_eq!(json, r#""clips/abc/parts/0.mp4""#);
    assert_eq!(serde_json::from_str::<OpfsPath>(&json).unwrap(), path);
    for bad in [
        r#""/x""#,
        r#""a//b""#,
        r#""../x""#,
        r#""a/./b""#,
        r#""a b""#,
    ] {
        assert!(serde_json::from_str::<OpfsPath>(bad).is_err(), "{bad}");
    }
}
