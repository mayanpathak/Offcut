//! V6.7 part T (P360, F6 of 14 December; v6.7implementation §13, DC-39):
//! Silk reads at a glance. Roadmap short 5's top lines ("AI", "IS", "A",
//! "IT'S") were thin capitals too small to read. In the caption block every
//! line of every Silk page now has its capitals at 28 px or more at 720p
//! (`STACK_MIN_SCALE` 0.78; a page that would be smaller is split), and the
//! letters are drawn heavier (`slide::SILK_BODY_STROKE`).

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::collections::BTreeMap;

use offcut_scene::captions::words;
use offcut_scene::layout::cap_height;
use offcut_scene::paging::stack::{STACK_MIN_SCALE, chunk_stack};
use offcut_scene::safe_area::{ZoneId, zone};
use offcut_scene::styles::spec;
use offcut_scene::{FontSet, Theme};
use offcut_text::{RawWord, normalize_transcript};
use offcut_types::{CaptionPlacement, DurMs, StyleId, TimeMap, WordIdx};

/// The output is 720 wide; the canvas is 1080 logical pixels wide.
const AT_720P: f32 = 720.0 / 1080.0;

/// The roadmap's lines of short 5, and others of one to four words a page.
const SAID: [(&str, &[u32]); 6] = [
    ("AI is a tool that helps you.", &[]),
    ("It's a line that is integrated to the system.", &[]),
    ("We moved everything today.", &[]),
    ("This is the secret", &[3]),
    ("So brutal", &[1]),
    ("Today.", &[]),
];

#[test]
fn every_line_of_every_silk_page_has_its_capitals_at_28_px_or_more_at_720p() {
    assert_eq!(STACK_MIN_SCALE, 0.78);
    let (style, theme, fonts) = (
        spec(StyleId::Silk),
        Theme::default_for(StyleId::Silk),
        FontSet::embedded(),
    );
    let block = zone(ZoneId::Caption, CaptionPlacement::bottom());
    let cap = cap_height(theme.font(style.font), 1.0, &fonts).unwrap();
    let mut smallest = f32::MAX;
    for (text, keys) in SAID {
        let raw: Vec<RawWord> = (0u32..)
            .zip(text.split_whitespace())
            .map(|(i, word)| RawWord {
                text: word.to_owned(),
                start_ms: i * 300,
                end_ms: i * 300 + 280,
                confidence: 1.0,
            })
            .collect();
        let t = normalize_transcript(raw, "silk");
        let map = TimeMap::identity(DurMs::new(20_000));
        let shown = words(&t, &BTreeMap::new(), &map);
        let keys: Vec<WordIdx> = keys.iter().map(|i| WordIdx::new(*i)).collect();
        let pages = chunk_stack(
            &shown,
            &t.sentences,
            (&style, &theme, &fonts),
            block,
            (&[], &[]),
            &keys,
            4,
        )
        .unwrap();
        let shown_words: usize = pages.iter().map(|page| page.lines.len()).sum();
        assert_eq!(shown_words, text.split_whitespace().count(), "{text}");
        for page in &pages {
            for line in &page.lines {
                let px = line.scale * style.size * cap * AT_720P;
                assert!(px >= 28.0, "{text}: a line's capitals at {px:.1} px");
                smallest = smallest.min(px);
            }
        }
    }
    // The smallest of all is a top line of a full page: 28 px or more, as F6 asks.
    assert!((28.0..40.0).contains(&smallest), "{smallest}");
}
