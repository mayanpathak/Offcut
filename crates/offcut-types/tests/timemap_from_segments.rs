//! `TimeMap::from_segments` (v6.3 plan §6, §8, D-511): the deserializer's
//! checks, with its words; a map built from segments equals the one read
//! from the same JSON, and both refuse the same lists.

use offcut_types::{DurMs, OutMs, Segment, Span, SrcPos, TimeMap, TimeMapError, TimeMs};

fn src(start: u32, end: u32) -> Segment {
    Segment::Source {
        src: Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        },
    }
}

fn hold(at: u32, dur: u32) -> Segment {
    Segment::Hold {
        at: TimeMs::new(at),
        dur: DurMs::new(dur),
    }
}

/// The deserializer's verdict on the same list: the map, or its message.
fn read(segments: &[Segment]) -> Result<TimeMap, String> {
    let json = serde_json::json!({ "segments": segments });
    serde_json::from_value::<TimeMap>(json).map_err(|e| e.to_string())
}

#[test]
fn a_good_list_builds_the_map_the_deserializer_reads() {
    let segments = vec![src(0, 1_000), src(1_600, 3_000), hold(2_999, 500)];
    let built = TimeMap::from_segments(segments.clone()).unwrap();
    assert_eq!(Ok(built.clone()), read(&segments));
    assert_eq!(built.segments(), segments.as_slice());
    assert_eq!(built.out_duration(), DurMs::new(2_900));
    assert_eq!(built.joins(), [OutMs::new(1_000), OutMs::new(2_400)]);
    assert_eq!(built.to_out(TimeMs::new(1_600)), Some(OutMs::new(1_000)));
    assert_eq!(built.to_out(TimeMs::new(1_200)), None);
    assert_eq!(
        built.to_src(OutMs::new(1_000)),
        SrcPos::At(TimeMs::new(1_600))
    );
    assert!(!built.is_identity());
    let one = TimeMap::from_segments(vec![src(0, 5_000)]).unwrap();
    assert_eq!(one, TimeMap::identity(DurMs::new(5_000)));
}

#[test]
fn each_refusal_is_the_deserializers_with_its_words() {
    let cases = [
        (vec![], TimeMapError::Empty),
        (
            vec![src(0, 1_000), src(1_000, 1_000)],
            TimeMapError::EmptySource,
        ),
        (
            vec![src(0, 1_000), src(900, 2_000)],
            TimeMapError::OutOfOrder,
        ),
        (vec![src(0, 1_000), hold(999, 0)], TimeMapError::EmptyHold),
    ];
    for (segments, want) in cases {
        assert_eq!(TimeMap::from_segments(segments.clone()), Err(want));
        let message = read(&segments).unwrap_err();
        assert!(message.contains(&want.to_string()), "{message} / {want}");
    }
}

#[test]
fn both_agree_on_every_short_list() {
    // Every list of up to three segments drawn from a small set.
    let pieces = [
        src(0, 500),
        src(500, 900),
        src(400, 800),
        src(700, 700),
        hold(100, 0),
        hold(100, 300),
    ];
    let mut lists: Vec<Vec<Segment>> = vec![vec![]];
    for _ in 0..3 {
        let longer: Vec<Vec<Segment>> = lists
            .iter()
            .filter(|l| l.len() < 3)
            .flat_map(|l| {
                pieces.iter().map(move |p| {
                    let mut next = l.clone();
                    next.push(p.clone());
                    next
                })
            })
            .collect();
        lists.extend(longer);
        lists.dedup();
    }
    assert!(lists.len() > 200);
    for list in &lists {
        let built = TimeMap::from_segments(list.clone()).map_err(|e| e.to_string());
        match (built, read(list)) {
            (Ok(a), Ok(b)) => assert_eq!(a, b),
            (Err(a), Err(b)) => assert!(b.contains(&a), "{list:?}: {a} / {b}"),
            (a, b) => panic!("{list:?}: from_segments {a:?}, deserializer {b:?}"),
        }
    }
}
