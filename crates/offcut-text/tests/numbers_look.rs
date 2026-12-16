//! V6.7 part T (P362, F7; the founder's yes, B6-Q1): a number a recognizer
//! split with no comma ("4" "000") is one number under the look; V3's
//! `normalize_transcript` reads it as before. QT13 (D-775): only "000" joins;
//! two numbers side by side stay two.

use offcut_text::normalize::numbers_look;
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{Transcript, Unit};

fn said(words: &[(&str, u32)]) -> Transcript {
    let raw = words
        .iter()
        .map(|&(text, start_ms)| RawWord {
            text: text.to_owned(),
            start_ms,
            end_ms: start_ms + 200,
            confidence: 1.0,
        })
        .collect();
    normalize_transcript(raw, "test")
}

fn shown(t: &Transcript, numbers: &[offcut_types::NormalizedSpan]) -> Vec<(u32, u32, String)> {
    let _ = t;
    numbers
        .iter()
        .map(|n| {
            (
                n.words.start.get(),
                n.words.end.get(),
                n.quantity.display.clone(),
            )
        })
        .collect()
}

/// `0026` at 3.1 s: "4000 rupees", given as "4" and "000".
fn rupees() -> Transcript {
    said(&[
        ("I", 0),
        ("spend", 250),
        ("4", 500),
        ("000", 700),
        ("rupees", 900),
        ("a", 1_150),
        ("month.", 1_300),
    ])
}

#[test]
fn v3_reads_the_split_number_as_two_and_its_numbers_are_unchanged() {
    let t = rupees();
    assert_eq!(
        shown(&t, &t.numbers),
        [(2, 3, "4".to_owned()), (3, 5, "₹0".to_owned())]
    );
}

#[test]
fn under_the_look_the_group_continues_the_number() {
    let t = rupees();
    let joined = numbers_look(&t).expect("the split number joins");
    // Shown in the product's own format (v3implementation §8.5), as "4,000 rupees" in one word is.
    assert_eq!(shown(&t, &joined), [(2, 5, "₹4k".to_owned())]);
    let whole = said(&[
        ("I", 0),
        ("spend", 250),
        ("₹4,000", 500),
        ("a", 750),
        ("month.", 900),
    ]);
    assert_eq!(whole.numbers[0].quantity.display, "₹4k");
    let q = &joined[0].quantity;
    assert_eq!((q.value, &q.unit), (4_000.0, &Unit::Inr));
    // The transcript itself is as it was.
    assert_eq!(t, rupees());
}

#[test]
fn two_groups_and_a_currency_sign_join_too() {
    let t = said(&[
        ("a", 0),
        ("1", 200),
        ("000", 400),
        ("000", 600),
        ("views.", 800),
    ]);
    let joined = numbers_look(&t).expect("joins");
    assert_eq!(joined.len(), 1);
    assert_eq!(joined[0].quantity.value, 1_000_000.0);
    assert_eq!(
        (joined[0].words.start.get(), joined[0].words.end.get()),
        (1, 5)
    );

    let t = said(&[("about", 0), ("₹4", 200), ("000.", 400)]);
    let joined = numbers_look(&t).expect("joins");
    assert_eq!(joined.len(), 1);
    assert_eq!(joined[0].quantity.value, 4_000.0);
}

/// QT13 (D-775): three digits that are not "000" are a number of their own,
/// shown as V6.6b shows them (QT-A's cases, `$KIT/qt/zz_qta_numbers.rs`).
#[test]
fn two_numbers_side_by_side_stay_two() {
    for words in [
        &["top", "5", "100", "percent", "free"][..],
        &["open", "24", "7", "365", "days", "a", "year"],
        &["the", "iphone", "15", "256", "gb", "model"],
        &["rows", "100", "200", "300", "done"],
        &["in", "2", "500", "people", "came"],
        &["page", "4", "100", "words", "long"],
        &["about", "₹4", "500."],
    ] {
        let timed: Vec<(&str, u32)> = words.iter().copied().zip((0..).step_by(250)).collect();
        assert_eq!(numbers_look(&said(&timed)), None, "{words:?}");
    }
    // The percentage is the 100's, not a 5,100's.
    let t = said(&[("top", 0), ("5", 250), ("100", 500), ("percent", 750)]);
    let shown: Vec<&str> = t
        .numbers
        .iter()
        .map(|n| n.quantity.display.as_str())
        .collect();
    assert_eq!(shown, ["5", "100%"]);
    // "000" still joins beside them.
    let t = said(&[
        ("top", 0),
        ("5", 250),
        ("100", 500),
        ("000", 750),
        ("views", 1_000),
    ]);
    let joined = numbers_look(&t).expect("joins");
    let shown: Vec<f64> = joined.iter().map(|n| n.quantity.value).collect();
    assert_eq!(shown, [5.0, 100_000.0]);
}

#[test]
fn nothing_joins_across_a_sentence_after_a_year_or_without_three_zeros() {
    // A pause of 900 ms is a sentence (D-104).
    let t = said(&[
        ("it", 0),
        ("was", 250),
        ("4", 500),
        ("000", 1_600),
        ("rupees.", 1_850),
    ]);
    assert_eq!(t.sentences.len(), 2);
    assert_eq!(numbers_look(&t), None);
    // A year, or any number of four digits, is not a head.
    assert_eq!(
        numbers_look(&said(&[
            ("in", 0),
            ("2019", 200),
            ("000", 400),
            ("people", 600)
        ])),
        None
    );
    // A percentage, two digits, a word: no group.
    assert_eq!(numbers_look(&said(&[("3", 0), ("100%", 200)])), None);
    assert_eq!(
        numbers_look(&said(&[("3", 0), ("10", 200), ("days", 400)])),
        None
    );
    assert_eq!(
        numbers_look(&said(&[("we", 0), ("made", 200), ("$12,000.", 400)])),
        None
    );
}

/// The founder's PhonePe source (`two-80lpa`, words 1196 to 1205 of its
/// transcript, from 384.7 s): the recognizer's own split, "4" "000" "rupees".
#[test]
fn the_phonepe_source_s_split_rupees_are_one_number_under_the_look() {
    let words = [
        ("which", 383_900),
        ("costs", 384_700),
        ("about", 385_040),
        ("4", 385_260),
        ("000", 385_560),
        ("rupees", 385_760),
        ("you", 386_000),
        ("have", 386_400),
        ("100", 386_620),
        ("problems", 386_900),
    ];
    let t = said(&words);
    // V3: "4", then "₹0" over "000 rupees".
    assert_eq!(
        shown(&t, &t.numbers),
        [
            (3, 4, "4".to_owned()),
            (4, 6, "₹0".to_owned()),
            (8, 9, "100".to_owned())
        ]
    );
    let joined = numbers_look(&t).expect("joins");
    assert_eq!(
        shown(&t, &joined),
        [(3, 6, "₹4k".to_owned()), (8, 9, "100".to_owned())]
    );
}
