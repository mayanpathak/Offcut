//! §8's table, row by row, on screens written by hand; then on scenes.

use offcut_types::{
    AssetRef, Broll, BrollAt, BrollFit, Confidence, DurMs, OutMs, PlacedBy, Px, Rotation, Segment,
    Span, TimeMap, TimeMs, Word, WordIdx,
};

use super::config;
use super::place::{self, Placed, Refusal};
use super::screen::Screen;

/// A word each 500 ms, 400 ms long: word `i` is said from `500 * i`.
fn words(count: u32) -> Vec<Word> {
    (0..count)
        .map(|i| Word {
            text: "word".to_owned(),
            start_ms: TimeMs::new(i * 500),
            end_ms: TimeMs::new(i * 500 + 400),
            confidence: Confidence::new(1.0).unwrap(),
        })
        .collect()
}

fn at(start: u32, end: u32) -> BrollAt {
    BrollAt::Words {
        start: WordIdx::new(start),
        end: WordIdx::new(end),
    }
}

/// A row on the words `start..end`, of a clip of its own that lasts 60 s.
fn row(n: u32, by: PlacedBy, (start, end): (u32, u32)) -> Broll {
    Broll {
        id: format!("{n:016x}"),
        at: at(start, end),
        asset: AssetRef {
            id: format!("{:016x}", n + 1000),
            picture: false,
            width: Px::new(1080),
            height: Px::new(1920),
            rotation: Rotation::R0,
            duration: DurMs::new(60_000),
            start: DurMs::new(0),
        },
        fit: BrollFit::Cover,
        by,
        off: false,
    }
}

fn ai(n: u32, range: (u32, u32)) -> Broll {
    row(n, PlacedBy::Ai, range)
}

fn person(n: u32, range: (u32, u32)) -> Broll {
    row(n, PlacedBy::Person, range)
}

/// A short of 60 s with nothing on screen.
fn empty() -> Screen {
    Screen {
        duration: 60_000,
        until: 60_000,
        ..Screen::default()
    }
}

fn placed(screen: &Screen, rows: &[Broll]) -> place::Placement {
    let map = TimeMap::identity(DurMs::new(screen.duration));
    place::place(screen, &map, &words(screen.duration / 500), rows)
}

/// The one row's place, or why it has none.
fn one(screen: &Screen, row: Broll) -> Result<(u32, u32), Refusal> {
    let (placed, refused) = placed(screen, &[row]);
    match (placed.as_slice(), refused.as_slice()) {
        ([b], []) => Ok((b.span.start.get(), b.span.end.get())),
        ([], [(_, reason)]) => Err(*reason),
        other => panic!("{other:?}"),
    }
}

#[test]
fn it_starts_80_ms_early_and_ends_with_its_last_word() {
    // Words 20 to 24: 10.0 s to 12.4 s.
    assert_eq!(one(&empty(), ai(1, (20, 25))), Ok((9_920, 12_400)));
    assert_eq!(one(&empty(), person(1, (20, 25))), Ok((9_920, 12_400)));
}

#[test]
fn one_word_is_stretched_to_the_shortest_when_there_is_room() {
    assert_eq!(one(&empty(), ai(1, (20, 21))), Ok((9_920, 11_120)));
    assert_eq!(one(&empty(), person(1, (20, 21))), Ok((9_920, 10_720)));
    // A join right after the word leaves no room to stretch in.
    let screen = Screen {
        joins: vec![10_450],
        ..empty()
    };
    assert_eq!(one(&screen, person(1, (20, 21))), Err(Refusal::AtJoin));
}

#[test]
fn the_longest_is_4_s_for_the_ai_and_8_s_by_hand() {
    assert_eq!(one(&empty(), ai(1, (20, 60))), Ok((9_920, 13_920)));
    assert_eq!(one(&empty(), person(1, (20, 60))), Ok((9_920, 17_920)));
}

#[test]
fn the_earliest_is_2_5_s_for_the_ai_and_0_5_s_by_hand_or_after_the_hook_title() {
    // Words 0 to 9: from the first instant to 4.9 s.
    assert_eq!(one(&empty(), ai(1, (0, 10))), Ok((2_500, 4_900)));
    assert_eq!(one(&empty(), person(1, (0, 10))), Ok((500, 4_900)));
    // Words that are all in the opening.
    assert_eq!(one(&empty(), ai(1, (0, 4))), Err(Refusal::TooEarly));
    let hooked = Screen {
        hook_until: 2_000,
        ..empty()
    };
    assert_eq!(one(&hooked, person(1, (0, 10))), Ok((2_000, 4_900)));
    assert_eq!(one(&hooked, person(1, (0, 4))), Err(Refusal::TooEarly));
    // The AI's stays 200 ms away from a hook title that is longer.
    let long = Screen {
        hook_until: 2_600,
        ..empty()
    };
    assert_eq!(one(&long, ai(1, (0, 10))), Ok((2_800, 4_900)));
}

#[test]
fn the_latest_end_is_1_5_s_before_the_end_or_the_end_card_for_the_ai_and_the_end_by_hand() {
    // Words 110 to 119: 55.0 s to 59.9 s.
    assert_eq!(one(&empty(), ai(1, (112, 120))), Ok((55_920, 58_500)));
    assert_eq!(one(&empty(), person(1, (110, 120))), Ok((54_920, 60_000)));
    let carded = Screen {
        until: 57_000,
        ..empty()
    };
    assert_eq!(one(&carded, ai(1, (105, 120))), Ok((52_420, 55_500)));
    assert_eq!(one(&carded, person(1, (105, 120))), Ok((52_420, 57_000)));
    assert_eq!(one(&carded, ai(1, (112, 120))), Err(Refusal::TooShort));
}

#[test]
fn by_hand_it_goes_on_to_the_end_when_half_a_second_or_less_is_left() {
    // The last word shown ends 500 ms before the end, then 501 ms before it.
    let ends = |until: u32| Screen { until, ..empty() };
    let row = || person(1, (106, 110)); // 52.92 s to 54.9 s
    assert_eq!(one(&ends(55_400), row()), Ok((52_920, 55_400)));
    assert_eq!(one(&ends(55_401), row()), Ok((52_920, 54_900)));
    // Never over a join, a moment or a B-roll that stands in between, nor up to one.
    let joined = Screen {
        joins: vec![54_900],
        ..ends(55_000)
    };
    assert_eq!(one(&joined, row()), Ok((52_920, 54_900)));
    let moment = Screen {
        visuals: vec![(54_950, 55_000)],
        ..ends(55_000)
    };
    assert_eq!(one(&moment, row()), Ok((52_920, 54_900)));
    // Nor past what its clip has, nor past the longest.
    let mut short = row();
    short.asset.duration = DurMs::new(2_050);
    assert_eq!(one(&ends(55_000), short), Ok((52_920, 54_900)));
    let long = person(1, (94, 110)); // 46.92 s: 7.98 s of it, and 8 s is the longest
    assert_eq!(one(&ends(55_000), long), Ok((46_920, 54_900)));
    // The AI's keeps its distance from the end.
    assert_eq!(one(&ends(56_800), ai(1, (106, 110))), Ok((52_920, 54_900)));
}

#[test]
fn a_moment_a_shape_and_a_wipe_are_kept_200_ms_away_by_the_ai_and_touched_by_hand() {
    let screen = Screen {
        visuals: vec![(12_000, 14_000)],
        ..empty()
    };
    // Words 18 to 25: 9.0 s to 12.9 s.
    assert_eq!(one(&screen, ai(1, (18, 26))), Ok((8_920, 11_800)));
    assert_eq!(one(&screen, person(1, (18, 26))), Ok((8_920, 12_000)));
    // On it whole: refused for both.
    assert_eq!(one(&screen, ai(1, (24, 28))), Err(Refusal::OverVisual));
    assert_eq!(one(&screen, person(1, (24, 28))), Err(Refusal::OverVisual));
}

#[test]
fn the_ai_s_keeps_100_ms_from_a_card_and_the_person_s_lies_under_it() {
    let screen = Screen {
        cards: vec![(12_000, 14_000)],
        ..empty()
    };
    assert_eq!(one(&screen, ai(1, (18, 26))), Ok((8_920, 11_900)));
    // After it: from 100 ms after its end.
    assert_eq!(one(&screen, ai(1, (26, 32))), Ok((14_100, 15_900)));
    assert_eq!(one(&screen, person(1, (18, 26))), Ok((8_920, 12_900)));
    assert_eq!(one(&screen, ai(1, (24, 28))), Err(Refusal::OverVisual));
}

#[test]
fn it_is_trimmed_at_a_join_to_its_longer_side() {
    let screen = Screen {
        joins: vec![11_000],
        ..empty()
    };
    // 9.92 s to 13.4 s: the longer side is after the join.
    assert_eq!(one(&screen, ai(1, (20, 27))), Ok((11_000, 13_400)));
    assert_eq!(one(&screen, person(1, (16, 23))), Ok((7_920, 11_000)));
    // 10.42 s to 11.4 s about it: too little on either side, and what follows is not its words'.
    let both = Screen {
        joins: vec![10_900, 11_300],
        ..empty()
    };
    assert_eq!(one(&both, ai(1, (21, 23))), Err(Refusal::AtJoin));
}

#[test]
fn two_of_the_ai_s_are_5_s_apart_and_two_by_hand_may_touch() {
    // 9.92 to 12.4 s, then words from 13.0 s to 18.9 s.
    let (two, refused) = placed(&empty(), &[ai(1, (20, 25)), ai(2, (26, 38))]);
    assert!(refused.is_empty(), "{refused:?}");
    assert_eq!(two[1].span.start, OutMs::new(17_400));
    let (two, refused) = placed(&empty(), &[person(1, (20, 25)), person(2, (24, 30))]);
    assert!(refused.is_empty(), "{refused:?}");
    assert_eq!(two[0].span.end, two[1].span.start);
    // One whose words another has.
    let (_, refused) = placed(&empty(), &[person(1, (20, 30)), person(2, (22, 25))]);
    assert_eq!(refused, [(format!("{:016x}", 2), Refusal::TooMany)]);
}

#[test]
fn the_person_s_come_first_whatever_the_order() {
    let rows = [ai(1, (20, 25)), person(2, (22, 27))];
    let (placed, refused) = placed(&empty(), &rows);
    assert_eq!(placed.len(), 1);
    assert_eq!(placed[0].by, PlacedBy::Person);
    assert_eq!(refused, [(format!("{:016x}", 1), Refusal::TooMany)]);
}

#[test]
fn the_ai_has_4_at_most_and_the_person_12_in_all() {
    let rows: Vec<Broll> = (0..6).map(|n| ai(n, (10 + n * 18, 14 + n * 18))).collect();
    let (kept, refused) = placed(&empty(), &rows);
    assert_eq!(kept.len(), config::AI_MOST);
    assert_eq!(refused.len(), 2);
    assert!(refused.iter().all(|(_, why)| *why == Refusal::TooMany));
    let rows: Vec<Broll> = (0..14)
        .map(|n| person(n, (10 + n * 7, 12 + n * 7)))
        .collect();
    let (kept, refused) = placed(&empty(), &rows);
    assert_eq!((kept.len(), refused.len()), (config::MOST_IN_ALL, 2));
}

#[test]
fn the_ai_never_shows_one_clip_twice_and_the_person_may() {
    let same = |mut b: Broll| {
        b.asset.id = format!("{:016x}", 7);
        b
    };
    let (kept, refused) = placed(&empty(), &[same(ai(1, (20, 25))), same(ai(2, (60, 65)))]);
    assert_eq!((kept.len(), refused[0].1), (1, Refusal::TooMany));
    let (kept, _) = placed(
        &empty(),
        &[same(person(1, (20, 25))), same(person(2, (60, 65)))],
    );
    assert_eq!(kept.len(), 2);
}

#[test]
fn a_clip_that_ends_sooner_shortens_the_span_and_a_picture_does_not() {
    let mut short = ai(1, (20, 28));
    short.asset.duration = DurMs::new(5_000);
    short.asset.start = DurMs::new(3_000);
    assert_eq!(one(&empty(), short.clone()), Ok((9_920, 11_920)));
    short.asset.start = DurMs::new(4_000);
    assert_eq!(one(&empty(), short.clone()), Err(Refusal::TooShort));
    short.asset.picture = true;
    short.asset.duration = DurMs::new(0);
    short.asset.start = DurMs::new(0);
    // As long as its words last.
    assert_eq!(one(&empty(), short), Ok((9_920, 13_900)));
}

/// The recording with `cut` taken out.
fn without(cut: (u32, u32), duration: u32) -> TimeMap {
    let source = |start, end| Segment::Source {
        src: Span {
            start: TimeMs::new(start),
            end: TimeMs::new(end),
        },
    };
    let segments = vec![source(0, cut.0), source(cut.1, duration)];
    serde_json::from_value(serde_json::json!({ "segments": segments })).unwrap()
}

#[test]
fn it_follows_the_cuts_and_is_not_played_when_they_have_its_words() {
    // Words 10 to 13 (5.0 s to 7.0 s) are cut: 2 s.
    let map = without((4_950, 6_950), 60_000);
    let screen = Screen {
        duration: 58_000,
        until: 58_000,
        ..empty()
    };
    let run = |row: Broll| place::place(&screen, &map, &words(120), &[row]);
    let (kept, _) = run(ai(1, (20, 25)));
    assert_eq!(kept[0].span.start, OutMs::new(7_920));
    // Half of its words are cut: the others carry it, over the ordinary cut.
    let (kept, _) = run(ai(1, (8, 18)));
    assert_eq!(kept[0].span.start, OutMs::new(3_920));
    assert_eq!(kept[0].span.end, OutMs::new(6_900));
    let (_, refused) = run(ai(1, (10, 14)));
    assert_eq!(refused[0].1, Refusal::NotPlayed);
    // Words the transcript does not have.
    let (_, refused) = run(person(1, (500, 505)));
    assert_eq!(refused[0].1, Refusal::NotPlayed);
}

#[test]
fn a_row_switched_off_is_neither_placed_nor_refused() {
    let mut off = ai(1, (20, 25));
    off.off = true;
    assert_eq!(placed(&empty(), &[off]), (vec![], vec![]));
}

#[test]
fn a_short_of_two_sentences_may_hold_none_and_that_is_no_error() {
    let screen = Screen {
        duration: 6_000,
        until: 6_000,
        hook_until: 2_000,
        ..Screen::default()
    };
    let (kept, refused) = placed(&screen, &[ai(1, (4, 10))]);
    assert!(kept.is_empty());
    assert_eq!(refused[0].1, Refusal::TooMany);
}

#[test]
fn the_room_is_a_person_s_place_before_a_clip_is_chosen() {
    let map = TimeMap::identity(DurMs::new(60_000));
    let words = words(120);
    let room = |standing: &[Placed], range: (u32, u32)| {
        place::room(&empty(), &map, &words, at(range.0, range.1), standing)
    };
    let (standing, _) = placed(&empty(), &[person(1, (20, 25))]);
    assert_eq!(room(&standing, (22, 24)), Err(Refusal::TooMany));
    let span = room(&standing, (40, 44)).unwrap();
    let (kept, _) = placed(&empty(), &[person(1, (20, 25)), person(2, (40, 44))]);
    assert_eq!(kept[1].span, span);
}

/// A number from a seed, the same on every machine (an LCG).
struct Seeded(u64);

impl Seeded {
    fn below(&mut self, most: u32) -> u32 {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        ((self.0 >> 33) % u64::from(most)) as u32
    }
}

#[test]
fn never_two_at_once_always_inside_and_the_same_twice() {
    let mut n = Seeded(68);
    for round in 0..400 {
        let duration = 5_000 + n.below(70_000);
        let mut stretches = |count: u32| -> Vec<(u32, u32)> {
            (0..n.below(count + 1))
                .map(|_| {
                    let start = n.below(duration);
                    (start, start + 300 + n.below(4_000))
                })
                .collect()
        };
        let (visuals, cards) = (stretches(4), stretches(6));
        let joins: Vec<u32> = stretches(3).iter().map(|(at, _)| *at).collect();
        let screen = Screen {
            duration,
            until: duration - n.below(3_000),
            hook_until: n.below(2) * 2_000,
            visuals,
            cards,
            joins,
        };
        let rows: Vec<Broll> = (0..n.below(20))
            .map(|i| {
                let start = n.below(duration / 500 + 4);
                let range = (start, start + 1 + n.below(14));
                if n.below(2) == 0 {
                    ai(i, range)
                } else {
                    person(i, range)
                }
            })
            .collect();
        let (kept, refused) = placed(&screen, &rows);
        assert_eq!((kept.clone(), refused.clone()), placed(&screen, &rows));
        assert_eq!(kept.len() + refused.len(), rows.len(), "round {round}");
        for pair in kept.windows(2) {
            assert!(pair[0].span.end <= pair[1].span.start, "round {round}");
        }
        for b in &kept {
            let rules = if b.by == PlacedBy::Ai {
                config::AI
            } else {
                config::PERSON
            };
            let (start, end) = (b.span.start.get(), b.span.end.get());
            assert!(
                start >= rules.earliest && end <= screen.until,
                "round {round}"
            );
            assert!((rules.shortest..=rules.longest).contains(&(end - start)));
            let crosses = |at: &u32| start < *at && *at < end;
            assert!(!screen.joins.iter().any(crosses), "round {round}");
            let over = |(from, to): &(u32, u32)| start < *to && *from < end;
            assert!(!screen.visuals.iter().any(over), "round {round}");
            assert!(b.by == PlacedBy::Person || !screen.cards.iter().any(over));
        }
    }
}
