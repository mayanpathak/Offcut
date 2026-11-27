//! `CutKey` (v6.3 plan D-540): a cut named by what it removes. Every kind;
//! `KeepGap` has none; the string form and its check on read; the order,
//! which is the strings' byte order, as the web sorts them.

use std::collections::BTreeSet;

use offcut_types::{Cut, CutKey, CutWhy, DurMs, WordIdx, WordRange};

fn key(cut: &Cut) -> Option<String> {
    CutKey::of(cut).map(|k| k.as_str().to_owned())
}

fn words(start: u32, end: u32) -> Cut {
    Cut::Words {
        range: WordRange {
            start: WordIdx::new(start),
            end: WordIdx::new(end),
        },
        why: CutWhy::Filler,
    }
}

fn gap(after: u32, keep: u32) -> Cut {
    Cut::Gap {
        after: WordIdx::new(after),
        keep: DurMs::new(keep),
    }
}

fn read(json: &str) -> Result<CutKey, String> {
    serde_json::from_str::<CutKey>(json).map_err(|e| e.to_string())
}

#[test]
fn every_kind_has_its_key() {
    let keep = DurMs::new(150);
    assert_eq!(key(&Cut::Lead { keep }).as_deref(), Some("lead"));
    assert_eq!(key(&Cut::Trail { keep }).as_deref(), Some("trail"));
    assert_eq!(key(&gap(0, 200)).as_deref(), Some("gap:0"));
    assert_eq!(key(&gap(41, 200)).as_deref(), Some("gap:41"));
    assert_eq!(key(&words(7, 9)).as_deref(), Some("words:7"));
    assert_eq!(key(&gap(u32::MAX, 0)).as_deref(), Some("gap:4294967295"));
}

#[test]
fn keep_gap_has_no_key() {
    assert_eq!(
        CutKey::of(&Cut::KeepGap {
            after: WordIdx::new(3)
        }),
        None
    );
}

#[test]
fn a_key_names_what_is_removed_not_how_much() {
    // The same pause shortened to another length, the same words cut for
    // another reason or to another end: the same key, so a restore holds.
    assert_eq!(CutKey::of(&gap(5, 120)), CutKey::of(&gap(5, 400)));
    assert_eq!(CutKey::of(&words(3, 4)), CutKey::of(&words(3, 6)));
    let false_start = Cut::Words {
        range: WordRange {
            start: WordIdx::new(3),
            end: WordIdx::new(4),
        },
        why: CutWhy::FalseStart,
    };
    assert_eq!(CutKey::of(&false_start), CutKey::of(&words(3, 4)));
    assert_eq!(
        CutKey::of(&Cut::Lead {
            keep: DurMs::new(0)
        }),
        CutKey::of(&Cut::Lead {
            keep: DurMs::new(900)
        })
    );
    // Different things removed: different keys.
    assert_ne!(CutKey::of(&gap(5, 120)), CutKey::of(&gap(6, 120)));
    assert_ne!(CutKey::of(&gap(5, 120)), CutKey::of(&words(5, 5)));
}

#[test]
fn a_key_is_a_string_and_round_trips() {
    for cut in [
        Cut::Lead {
            keep: DurMs::new(1),
        },
        Cut::Trail {
            keep: DurMs::new(1),
        },
        gap(12, 1),
        words(0, 0),
        words(305, 310),
    ] {
        let k = CutKey::of(&cut).unwrap();
        let json = serde_json::to_string(&k).unwrap();
        assert_eq!(json, format!("\"{}\"", k.as_str()));
        assert_eq!(read(&json).unwrap(), k);
    }
}

#[test]
fn a_string_no_cut_makes_is_refused_on_read() {
    for bad in [
        r#""""#,
        r#""Lead""#,
        r#""lead ""#,
        r#""leads""#,
        r#""gap""#,
        r#""gap:""#,
        r#""gap:01""#,
        r#""gap:-1""#,
        r#""gap:+1""#,
        r#""gap:1.0""#,
        r#""gap: 1""#,
        r#""gap:4294967296""#,
        r#""words:""#,
        r#""words:007""#,
        r#""words:3:5""#,
        r#""keep_gap:3""#,
        r#""keepgap:3""#,
        r#""trail:1""#,
        r#""gap:１""#,
        "3",
        "null",
    ] {
        assert!(read(bad).is_err(), "{bad}");
    }
    assert!(read(r#""gap:01""#).unwrap_err().contains("not a cut key"));
}

#[test]
fn keys_order_as_their_strings() {
    let cuts = [
        words(3, 3),
        gap(10, 0),
        Cut::Trail {
            keep: DurMs::new(0),
        },
        gap(9, 0),
        words(20, 21),
        Cut::Lead {
            keep: DurMs::new(0),
        },
        gap(100, 0),
    ];
    let set: BTreeSet<CutKey> = cuts.iter().filter_map(CutKey::of).collect();
    let in_set: Vec<&str> = set.iter().map(CutKey::as_str).collect();
    // The web sorts with `a < b` on the strings: byte order, as here.
    let mut strings: Vec<String> = cuts.iter().filter_map(key).collect();
    strings.sort();
    assert_eq!(in_set, strings);
    assert_eq!(
        in_set,
        [
            "gap:10", "gap:100", "gap:9", "lead", "trail", "words:20", "words:3"
        ]
    );
}

#[test]
fn a_set_of_keys_serializes_sorted_without_duplicates() {
    let set: BTreeSet<CutKey> = [gap(9, 0), gap(10, 0), gap(9, 300)]
        .iter()
        .filter_map(CutKey::of)
        .collect();
    assert_eq!(
        serde_json::to_string(&set).unwrap(),
        r#"["gap:10","gap:9"]"#
    );
}

/// V6.4 (D-587, the founder's B6 Q9): a short's removed part is named
/// `part:<index>`; it reads back, and a malformed one is refused like any key.
#[test]
fn a_removed_part_has_its_own_key() {
    assert_eq!(CutKey::part(0).as_str(), "part:0");
    assert_eq!(CutKey::part(12).as_str(), "part:12");
    assert_eq!(read(r#""part:3""#).unwrap(), CutKey::part(3));
    for bad in [r#""part:""#, r#""part:01""#, r#""part:-1""#, r#""parts:1""#] {
        assert!(read(bad).is_err(), "{bad}");
    }
}
