//! Every number of the layers (V6.8; v6.8implementation D-851): §8's table,
//! which says where a B-roll may stand, and §9's, the join zoom's. Nothing
//! else in the workspace holds one of them. Each is an assumption until
//! TE-59 and CP 1 have been read. Times are milliseconds of the program.

/// §8's two columns: what the AI placed, and what a person placed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rules {
    /// "Shortest": less than this is no B-roll.
    pub shortest: u32,
    /// "Longest".
    pub longest: u32,
    /// "Earliest": into the short; a hook title moves it on.
    pub earliest: u32,
    /// "Latest end": this long before the end card or the end.
    pub before_end: u32,
    /// "Ends": with this much or less left before the latest end, it goes on to it (D-890).
    pub to_end: u32,
    /// "Between two".
    pub between: u32,
    /// "The hook title, a text moment, a shape, a wipe": kept this far away.
    pub from_visuals: u32,
    /// "A card": kept this far away; `None` lies under it.
    pub from_cards: Option<u32>,
}

/// §8, "Placed by the AI".
pub const AI: Rules = Rules {
    shortest: 1_200,
    longest: 4_000,
    earliest: 2_500,
    before_end: 1_500,
    to_end: 0,
    between: 5_000,
    from_visuals: 200,
    from_cards: Some(100),
};

/// §8, "Placed by hand".
pub const PERSON: Rules = Rules {
    shortest: 800,
    longest: 8_000,
    earliest: 500,
    before_end: 0,
    to_end: 500,
    between: 0,
    from_visuals: 0,
    from_cards: None,
};

/// "Starts": on its first word, this much early. For both.
pub const LEAD_MS: u32 = 80;

/// "How many" of the AI's: one for every this much of the short, rounded down (W-4).
pub const AI_ONE_EVERY_MS: u32 = 12_000;
/// And at least 1 from this length on.
pub const AI_ONE_FROM_MS: u32 = 10_000;
/// And never more than this.
pub const AI_MOST: usize = 4;
/// "How many" in all, the person's and the AI's together.
pub const MOST_IN_ALL: usize = 12;

/// (App, docs/app D-1017, D-1019) "How many" in all of a program whose end card, or end, comes at
/// `until`: 12 up to a short's 90 seconds, as ever, and 12 more for every further 90 of one video.
pub fn most_in_all(until: u32) -> usize {
    let nineties = until.saturating_sub(1) / offcut_types::MAX_SHORT_DURATION.get() + 1;
    MOST_IN_ALL.saturating_mul(nineties as usize)
}

/// How many B-rolls of the AI's a short of `duration` may hold (W-4).
pub fn ai_most(duration: u32) -> usize {
    let at_least = usize::from(duration >= AI_ONE_FROM_MS);
    ((duration / AI_ONE_EVERY_MS) as usize).clamp(at_least, AI_MOST)
}

/// §9, "Before the cut": the picture grows over this long.
pub const ZOOM_BEFORE_MS: u32 = 130;
/// §9, "After the cut": and comes back over this long.
pub const ZOOM_AFTER_MS: u32 = 170;
/// §9: the size at the cut.
pub const ZOOM_PEAK: f32 = 1.18;
/// §9, "Blur": its strength at the cut.
pub const ZOOM_BLUR: f32 = 0.9;
/// §9: none where a B-roll, a wipe, a shape, the hook or the end card is this near.
pub const ZOOM_CLEAR_MS: u32 = 200;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_ai_has_one_for_every_12_s_at_least_1_from_10_s_and_at_most_4() {
        let rows = [
            (0, 0),
            (9_999, 0),
            (10_000, 1),
            (23_999, 1),
            (24_000, 2),
            (36_000, 3),
            (48_000, 4),
            (180_000, 4),
        ];
        for (duration, most) in rows {
            assert_eq!(ai_most(duration), most, "{duration}");
        }
    }

    /// P404: prompt 4b asks for as many as these rules place, at every length.
    #[test]
    fn the_prompt_asks_for_as_many_as_the_rules_place() {
        for duration in (0..=200_000).step_by(250).chain([9_999, 23_999, u32::MAX]) {
            assert_eq!(
                offcut_plan::prompt_broll::moments(duration),
                ai_most(duration),
                "{duration}"
            );
        }
    }

    /// (App, docs/app P512) 14 clips by hand on words 5 s apart, on a program whose end card, or end, comes at `until`:
    /// how many stand, how many are refused, and whether a fifteenth would find room.
    fn fourteen(until: u32, duration: u32) -> (usize, usize, bool) {
        use super::super::{place, screen::Screen};
        use offcut_types::{
            AssetRef, Broll, BrollAt, BrollFit, Confidence, DurMs, PlacedBy, Px, Rotation, TimeMap,
            TimeMs, Word, WordIdx,
        };
        let screen = Screen {
            duration,
            until,
            ..Screen::default()
        };
        let words: Vec<Word> = (0..duration / 500)
            .map(|i| Word {
                text: "word".to_owned(),
                start_ms: TimeMs::new(i * 500),
                end_ms: TimeMs::new(i * 500 + 400),
                confidence: Confidence::new(1.0).unwrap(),
            })
            .collect();
        let at = |n: u32| BrollAt::Words {
            start: WordIdx::new(10 + n * 10),
            end: WordIdx::new(14 + n * 10),
        };
        let rows: Vec<Broll> = (0..14)
            .map(|n| Broll {
                id: format!("{n:016x}"),
                at: at(n),
                asset: AssetRef {
                    id: format!("{:016x}", n + 1_000),
                    picture: false,
                    width: Px::new(1080),
                    height: Px::new(1920),
                    rotation: Rotation::R0,
                    duration: DurMs::new(60_000),
                    start: DurMs::new(0),
                },
                fit: BrollFit::Cover,
                by: PlacedBy::Person,
                off: false,
            })
            .collect();
        let map = TimeMap::identity(DurMs::new(duration));
        let (kept, refused) = place::place(&screen, &map, &words, &rows);
        let room = place::room(&screen, &map, &words, at(15), &kept).is_ok();
        (kept.len(), refused.len(), room)
    }

    /// Engine lines 7 and 8: written and green on the unchanged lines. With an end card the
    /// program is 92.5 s long and still counts as 90.
    #[test]
    fn a_short_up_to_90_seconds_holds_12_with_or_without_an_end_card() {
        for (until, duration) in [
            (88_000, 88_000),
            (88_000, 90_500),
            (90_000, 90_000),
            (90_000, 92_500),
        ] {
            assert_eq!(
                fourteen(until, duration),
                (12, 2, false),
                "{until} of {duration}"
            );
        }
    }

    /// Engine lines 7 and 8, the other side of the edge.
    #[test]
    fn one_video_holds_12_for_every_90_seconds() {
        assert_eq!(fourteen(90_001, 92_501), (14, 0, true));
        let counts = [0, 1, 90_000, 90_001, 180_000, 180_001, 270_001, 300_000].map(most_in_all);
        assert_eq!(counts, [12, 12, 12, 24, 24, 36, 48, 48]);
        assert!(most_in_all(u32::MAX) > 48);
    }
}
