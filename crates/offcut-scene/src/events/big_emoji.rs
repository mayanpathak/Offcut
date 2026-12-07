//! Big emoji (v6.6bimplementation D-679, P310): an emoji of the model's, at
//! the place `big`, drawn large in the event zone while its sentence lasts.
//! An emoji under or beside its word is `emoji.rs`'s, untouched: this file
//! is reached only for `EmojiPlace::Big`, which only catalog 4 offers.
//!
//! - **Where:** a square in the middle of the event zone, `BIG_EMOJI_CAPS`
//!   capitals' heights of the style a side, never larger than its picture
//!   (`EMOJI_BIG_PX`, as the small emoji is never larger than its own) nor
//!   than the zone holds with the bob. It is an `EventTrack` of the zone, so the staged looks
//!   and the face zones move it as they move an icon (D-670).
//! - **When:** from its word's program start to the end of its sentence (the
//!   last word of that sentence the captions show), at least `BIG_MIN_MS`
//!   and at most `BIG_MAX_MS`. `settle` then keeps it off the hook and ends
//!   it where the next visual of the zone starts. Where the picture cuts to
//!   another shot inside its stay it ends at that cut (the founder's CP 2
//!   answer, P311a): `end_at_cut`, `shot_cuts`.
//! - **How:** `image_pop` in, a bob of `BIG_BOB_LP` up and down every
//!   `BIG_BOB_MS`, and a scale-and-fade over its last `BIG_OUT_MS`.
//!
//! The bob is a parabola each half period, not a sine: the scene uses no
//! function whose value differs between the browser and the native build.

use offcut_types::{EmojiId, FramePath, OutMs, Sentence, SrcPos, TimeMap, WordIdx};

use crate::SceneError;
use crate::captions::CaptionWord;
use crate::display_list::{DrawCmd, ImageKey, Rect};
use crate::events::{EventTrack, IMAGE_POP_FROM, about_centre, after, image_pop};
use crate::face_zones::in_zone;
use crate::fonts::FontSet;
use crate::images::EMOJI_BIG_PX;
use crate::layout::cap_height;
use crate::styles::StyleSpec;
use crate::theme::Theme;

/// The emoji's side in capitals' heights of the style (assumption, CP 2).
pub const BIG_EMOJI_CAPS: f32 = 4.5;
/// The shortest and the longest it is shown (assumptions, CP 2).
pub const BIG_MIN_MS: u32 = 1_500;
pub const BIG_MAX_MS: u32 = 4_000;
/// The bob: this far up, then this far down, once every `BIG_BOB_MS`.
pub const BIG_BOB_LP: f32 = 6.0;
pub const BIG_BOB_MS: u32 = 1_600;
/// The exit: a scale-and-fade over its last milliseconds.
pub const BIG_OUT_MS: u32 = 150;
/// The least a cut of the picture may leave of a stay: an emoji with less
/// before the cut is not shown (the founder's CP 2 answer, P311a; assumption).
pub const BIG_CUT_MIN_MS: u32 = 800;

/// The word, its emoji's big picture, the square at rest, and when it is
/// shown.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Track {
    pub word: WordIdx,
    pub image: ImageKey,
    pub rect: Rect,
    pub start: OutMs,
    pub until: OutMs,
}

/// The side of a big emoji for capitals `cap` high, in `zone`: with its bob
/// it stays inside the zone.
pub fn side(cap: f32, zone: Rect) -> f32 {
    (BIG_EMOJI_CAPS * cap)
        .min(EMOJI_BIG_PX as f32)
        .min(zone.w)
        .min(zone.h - 2.0 * BIG_BOB_LP)
        .max(0.0)
}

/// When an emoji that starts at `start`, in a sentence that ends at
/// `sentence_end`, leaves: the sentence's end, no sooner than `BIG_MIN_MS`
/// and no later than `BIG_MAX_MS` after it starts.
pub fn until(start: OutMs, sentence_end: OutMs) -> OutMs {
    let lasts = sentence_end.get().saturating_sub(start.get());
    after(start, lasts.clamp(BIG_MIN_MS, BIG_MAX_MS))
}

/// The big emoji of `word`, which starts at `start`, in a sentence that ends
/// at `sentence_end`: centred in `zone`, sized by the capitals' height `cap`.
pub fn layout(
    emoji: EmojiId,
    (word, start): (WordIdx, OutMs),
    sentence_end: OutMs,
    zone: Rect,
    cap: f32,
) -> Track {
    let side = side(cap, zone);
    Track {
        word,
        image: ImageKey::of_big_emoji(emoji),
        rect: Rect {
            x: zone.x + (zone.w - side) / 2.0,
            y: zone.y + (zone.h - side) / 2.0,
            w: side,
            h: side,
        },
        start,
        until: until(start, sentence_end),
    }
}

/// The program end of the sentence of `word`: the end of the last word of
/// that sentence the captions show. `None` when the captions do not show
/// `word` itself (an edit hid it, or a cut removed it): it has no emoji then.
pub fn sentence_end(words: &[CaptionWord], sentences: &[Sentence], word: WordIdx) -> Option<OutMs> {
    let own = words.iter().find(|shown| shown.word == word)?;
    let range = sentences
        .iter()
        .map(|sentence| sentence.words)
        .find(|range| range.start <= word && word < range.end);
    let Some(range) = range else {
        return Some(own.end);
    };
    words
        .iter()
        .filter(|shown| range.start <= shown.word && shown.word < range.end)
        .map(|shown| shown.end)
        .max()
}

/// `build_scene`'s big emoji for an item at `word`, starting at `start`:
/// `None` when the captions do not show the word.
pub(crate) fn place(
    (word, emoji): (WordIdx, EmojiId),
    start: OutMs,
    (words, sentences, zone): (&[CaptionWord], &[Sentence], Rect),
    (style, theme, fonts): (&StyleSpec, &Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let Some(end) = sentence_end(words, sentences, word) else {
        return Ok(None);
    };
    let cap = cap_height(theme.font(style.font), style.size, fonts)?;
    Ok(Some(layout(emoji, (word, start), end, zone, cap)))
}

/// The scene's tracks with each big emoji settled against the others:
/// `starts` is each track's item's program start, in the tracks' order.
///
/// - Never under the hook: an emoji whose word is said while the hook is
///   shown starts when the hook leaves.
/// - One visual in the zone at a time: it ends where the next track of the
///   event zone starts (V-9 keeps their starts 2.5 s apart in a model's
///   plan; a cut can bring them closer).
/// - Never shorter than `BIG_MIN_MS`: an emoji left with less is not shown.
///
/// A list with no big emoji comes back as it is.
pub(crate) fn settle(tracks: Vec<EventTrack>, starts: &[OutMs]) -> Vec<EventTrack> {
    if !tracks.iter().any(|t| matches!(t, EventTrack::BigEmoji(_))) {
        return tracks;
    }
    let hook = tracks.iter().find_map(|track| {
        if let EventTrack::HookTitle(hook) = track {
            Some(hook.until)
        } else {
            None
        }
    });
    // First, off the hook; then every start of the zone as it now is.
    let mut tracks = tracks;
    for track in &mut tracks {
        if let (EventTrack::BigEmoji(big), Some(hook)) = (track, hook)
            && big.start < hook
        {
            big.start = hook;
            big.until = big
                .until
                .clamp(after(hook, BIG_MIN_MS), after(hook, BIG_MAX_MS));
        }
    }
    let zone: Vec<OutMs> = tracks
        .iter()
        .zip(starts)
        .filter(|(track, _)| in_zone(track))
        .map(|(track, &start)| {
            if let EventTrack::BigEmoji(big) = track {
                big.start
            } else {
                start
            }
        })
        .collect();
    tracks
        .into_iter()
        .filter_map(|track| {
            let EventTrack::BigEmoji(mut big) = track else {
                return Some(track);
            };
            let next = zone.iter().copied().filter(|&at| at > big.start).min();
            big.until = next.map_or(big.until, |next| big.until.min(next));
            (big.until >= after(big.start, BIG_MIN_MS)).then_some(EventTrack::BigEmoji(big))
        })
        .collect()
}

/// The program times where the picture of `map` cuts to another shot of
/// `path` (V6.5: a key marked `cut` starts a shot), ascending: where the
/// program plays such a key's instant, and where one of `jumps` (the map's
/// joins and a short's join points) lands in another shot. A join inside one
/// shot is not one: the picture jumps, and shows the same shot. None with no
/// path: the scene then knows of one shot only.
pub fn shot_cuts(path: &FramePath, map: &TimeMap, jumps: &[OutMs]) -> Vec<OutMs> {
    let keys = path.keys();
    // The shot of the frame at `t`: the last key marked `cut` at or before
    // its recording time, and the path's first key before any (`shot_at`).
    let shot = |t: OutMs| {
        let (SrcPos::At(at) | SrcPos::Held(at)) = map.to_src(t);
        keys.iter()
            .rposition(|key| key.cut && key.at <= at)
            .unwrap_or(0)
    };
    let mut cuts: Vec<OutMs> = keys
        .iter()
        .filter(|key| key.cut)
        .filter_map(|key| map.to_out(key.at))
        .chain(jumps.iter().copied())
        .collect();
    cuts.sort_unstable();
    cuts.dedup();
    cuts.retain(|&cut| cut.get() > 0 && shot(OutMs::new(cut.get() - 1)) != shot(cut));
    cuts
}

/// A big emoji the picture cuts under (P311a): its stay ends at the first of
/// `cuts` inside it, so its scale-and-fade is over by the cut; with less
/// than `BIG_CUT_MIN_MS` before that cut it is not shown. With no cut inside
/// its stay it comes back as it is.
pub fn end_at_cut(track: Track, cuts: &[OutMs]) -> Option<Track> {
    let inside = |cut: &OutMs| track.start < *cut && *cut < track.until;
    let Some(cut) = cuts.iter().copied().filter(inside).min() else {
        return Some(track);
    };
    (cut >= after(track.start, BIG_CUT_MIN_MS)).then_some(Track {
        until: cut,
        ..track
    })
}

/// How far down the canvas the bob has the emoji `since_ms` after it
/// enters: up `BIG_BOB_LP` over the first half of `BIG_BOB_MS`, down as far
/// over the second, a parabola each way, at rest at 0.
pub fn bob(since_ms: u32) -> f32 {
    let phase = (since_ms % BIG_BOB_MS) as f32 / BIG_BOB_MS as f32;
    let (half, way) = if phase < 0.5 {
        (phase * 2.0, -1.0)
    } else {
        (phase * 2.0 - 1.0, 1.0)
    };
    way * BIG_BOB_LP * 4.0 * half * (1.0 - half)
}

/// While shown: the picture, popping in, bobbing, and over its last
/// `BIG_OUT_MS` shrinking back to the pop's first size as it fades.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    if t < track.start || t >= track.until {
        return;
    }
    let since = t.get() - track.start.get();
    let left = track.until.get() - t.get();
    let leaving = (left as f32 / BIG_OUT_MS as f32).min(1.0);
    let k = image_pop(since) * (IMAGE_POP_FROM + (1.0 - IMAGE_POP_FROM) * leaving);
    let rect = Rect {
        y: track.rect.y + bob(since),
        ..track.rect
    };
    out.push(DrawCmd::Image {
        image: track.image,
        rect: about_centre(rect, k),
        opacity: leaving,
    });
}

impl crate::Scene {
    /// Whether the scene draws a big emoji. Their pictures are a set apart
    /// (`ImageSet::embedded_big`): a renderer must hold them before it draws
    /// such a scene, and needs them for no other.
    pub fn draws_big_emoji(&self) -> bool {
        self.tracks
            .iter()
            .any(|t| matches!(t, EventTrack::BigEmoji(_)))
    }

    /// P311a (the founder's CP 2 answer): each big emoji ended where the
    /// picture cuts to another shot of `path` inside its stay (`shot_cuts`,
    /// `end_at_cut`). A scene with no big emoji, a path with no second shot
    /// and no path at all leave the scene as it is.
    pub(crate) fn end_big_emojis_at_cuts(&mut self, path: &FramePath) {
        if path.is_none() || !self.draws_big_emoji() {
            return;
        }
        let mut jumps = self.time_map.joins();
        jumps.extend(self.join_points.iter().copied());
        let cuts = shot_cuts(path, &self.time_map, &jumps);
        if cuts.is_empty() {
            return;
        }
        self.tracks = std::mem::take(&mut self.tracks)
            .into_iter()
            .filter_map(|track| {
                let EventTrack::BigEmoji(big) = track else {
                    return Some(track);
                };
                end_at_cut(big, &cuts).map(EventTrack::BigEmoji)
            })
            .collect();
    }
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
mod tests {
    use offcut_types::{DurMs, FrameKey, FrameLayout, Segment, Span, TimeMs, WordRange};

    use super::*;
    use crate::images::BIG_BASE;
    use crate::placement::{EVENT_ZONE_HEIGHT, event_zone};

    const ZONE: Rect = Rect {
        x: 90.0,
        y: 600.0,
        w: 900.0,
        h: EVENT_ZONE_HEIGHT,
    };

    fn track(start: u32, sentence_end: u32) -> Track {
        layout(
            EmojiId::Fire,
            (WordIdx::new(3), OutMs::new(start)),
            OutMs::new(sentence_end),
            ZONE,
            50.0,
        )
    }

    fn drawn(track: &Track, t: u32) -> Option<(Rect, f32)> {
        let mut out = Vec::new();
        draw(track, OutMs::new(t), &mut out);
        assert!(out.len() <= 1);
        out.first().map(|cmd| {
            let DrawCmd::Image {
                image,
                rect,
                opacity,
            } = cmd
            else {
                panic!("not an image: {cmd:?}");
            };
            assert_eq!(*image, track.image);
            (*rect, *opacity)
        })
    }

    #[test]
    fn the_numbers_are_d_679_s() {
        assert_eq!(BIG_EMOJI_CAPS, 4.5);
        assert_eq!((BIG_MIN_MS, BIG_MAX_MS), (1_500, 4_000));
        assert_eq!((BIG_BOB_LP, BIG_BOB_MS, BIG_OUT_MS), (6.0, 1_600, 150));
    }

    #[test]
    fn it_is_a_square_of_4_5_capitals_in_the_middle_of_the_zone() {
        let big = track(1_000, 3_000);
        assert_eq!((big.rect.w, big.rect.h), (225.0, 225.0));
        assert_eq!(big.rect.x + big.rect.w / 2.0, ZONE.x + ZONE.w / 2.0);
        assert_eq!(big.rect.y + big.rect.h / 2.0, ZONE.y + ZONE.h / 2.0);
        assert_eq!(big.image, ImageKey::of_big_emoji(EmojiId::Fire));
        assert!(big.image.0 >= BIG_BASE);
        assert_eq!(big.word, WordIdx::new(3));
    }

    #[test]
    fn it_is_never_larger_than_its_picture_or_than_the_zone() {
        // Solo's capitals (about 113 lp) ask for 511 lp: the picture's 256.
        assert_eq!(side(113.6, ZONE), EMOJI_BIG_PX as f32);
        let low = Rect { h: 200.0, ..ZONE };
        assert_eq!(side(113.6, low), 200.0 - 2.0 * BIG_BOB_LP);
        assert_eq!(side(113.6, Rect { h: 5.0, ..ZONE }), 0.0);
        let narrow = Rect { w: 120.0, ..ZONE };
        assert_eq!(side(113.6, narrow), 120.0);
        // Small capitals: 4.5 of them.
        assert_eq!(side(40.0, ZONE), 180.0);
        // The real zone holds the largest emoji whole.
        let zone = event_zone(Rect {
            x: 90.0,
            y: 1_200.0,
            w: 900.0,
            h: 300.0,
        });
        assert!(zone.h >= EMOJI_BIG_PX as f32 && zone.w >= EMOJI_BIG_PX as f32);
    }

    #[test]
    fn it_lasts_to_its_sentence_s_end_between_1_5_s_and_4_s() {
        let lasts = |start: u32, end: u32| {
            let big = track(start, end);
            assert_eq!(big.start, OutMs::new(start));
            big.until.get() - start
        };
        assert_eq!(lasts(1_000, 3_200), 2_200);
        // A sentence that ends at once, or before the word (a cut): 1.5 s.
        assert_eq!(lasts(1_000, 1_300), BIG_MIN_MS);
        assert_eq!(lasts(1_000, 400), BIG_MIN_MS);
        assert_eq!(lasts(1_000, 2_500), 1_500);
        // A long sentence: 4 s.
        assert_eq!(lasts(1_000, 9_000), BIG_MAX_MS);
        assert_eq!(lasts(1_000, 5_000), 4_000);
    }

    fn caption(word: u32, start: u32, end: u32) -> CaptionWord {
        CaptionWord {
            text: "word".to_owned(),
            start: OutMs::new(start),
            end: OutMs::new(end),
            word: WordIdx::new(word),
            number: false,
        }
    }

    fn sentence(start: u32, end: u32) -> Sentence {
        Sentence {
            words: WordRange {
                start: WordIdx::new(start),
                end: WordIdx::new(end),
            },
            start_ms: TimeMs::new(0),
            end_ms: TimeMs::new(0),
        }
    }

    #[test]
    fn a_sentence_ends_at_its_last_word_the_captions_show() {
        let sentences = [sentence(0, 3), sentence(3, 7)];
        let words: Vec<CaptionWord> = (0..7)
            .map(|i| caption(i, 500 + i * 400, 800 + i * 400))
            .collect();
        let end = |word: u32| sentence_end(&words, &sentences, WordIdx::new(word));
        assert_eq!(end(0), Some(OutMs::new(1_600)));
        assert_eq!(end(2), Some(OutMs::new(1_600)));
        assert_eq!(end(3), Some(OutMs::new(3_200)));
        // The sentence's last words hidden: it ends at the last one shown.
        let fewer: Vec<CaptionWord> = words.iter().take(5).cloned().collect();
        assert_eq!(
            sentence_end(&fewer, &sentences, WordIdx::new(3)),
            Some(OutMs::new(2_400))
        );
        // The word itself not shown: no emoji.
        assert_eq!(sentence_end(&fewer, &sentences, WordIdx::new(6)), None);
        // A word outside every sentence ends with itself.
        let stray = [caption(9, 5_000, 5_300)];
        assert_eq!(
            sentence_end(&stray, &sentences, WordIdx::new(9)),
            Some(OutMs::new(5_300))
        );
    }

    fn big(start: u32, until: u32) -> EventTrack {
        EventTrack::BigEmoji(Track {
            until: OutMs::new(until),
            ..track(start, until)
        })
    }

    fn times(tracks: &[EventTrack]) -> Vec<(u32, u32)> {
        tracks
            .iter()
            .filter_map(|track| {
                if let EventTrack::BigEmoji(big) = track {
                    Some((big.start.get(), big.until.get()))
                } else {
                    None
                }
            })
            .collect()
    }

    /// An icon of the event zone, and a keyword pop, which is the captions'.
    fn icon(start: u32) -> EventTrack {
        let span = offcut_types::OutSpan {
            start: OutMs::new(start),
            end: OutMs::new(start + 300),
        };
        let theme = Theme::default_for(offcut_types::StyleId::Clean);
        EventTrack::IconPop(crate::events::icon_pop::layout(
            WordIdx::new(9),
            offcut_types::IconId::Lightbulb,
            span,
            ZONE,
            &theme,
        ))
    }

    fn hook() -> EventTrack {
        let theme = Theme::default_for(offcut_types::StyleId::Clean);
        let hook = crate::events::hook_title::layout(
            "The one thing nobody tells you",
            3,
            OutMs::new(30_000),
            &theme,
            &FontSet::embedded(),
        );
        let hook = hook.unwrap().unwrap();
        assert_eq!(hook.until, OutMs::new(2_000));
        EventTrack::HookTitle(hook)
    }

    fn starts(of: &[u32]) -> Vec<OutMs> {
        of.iter().map(|&t| OutMs::new(t)).collect()
    }

    #[test]
    fn a_list_without_a_big_emoji_is_settled_as_it_is() {
        let tracks = vec![hook(), icon(3_000), icon(6_000)];
        let settled = settle(tracks.clone(), &starts(&[0, 3_000, 6_000]));
        assert_eq!(settled, tracks);
        assert_eq!(settle(Vec::new(), &[]), Vec::new());
    }

    #[test]
    fn a_big_emoji_alone_keeps_its_times() {
        let tracks = vec![big(5_000, 7_200)];
        assert_eq!(settle(tracks.clone(), &starts(&[5_000])), tracks);
    }

    #[test]
    fn it_is_never_under_the_hook() {
        // Its word is said at 1.2 s, under the hook (2 s): it starts as the hook leaves, and
        // still lasts 1.5 s at least.
        let settled = settle(vec![hook(), big(1_200, 3_400)], &starts(&[0, 1_200]));
        assert_eq!(times(&settled), [(2_000, 3_500)]);
        // A long sentence: to its own end.
        let settled = settle(vec![big(1_200, 5_200), hook()], &starts(&[1_200, 0]));
        assert_eq!(times(&settled), [(2_000, 5_200)]);
        // After the hook: as laid out.
        let settled = settle(vec![hook(), big(2_600, 4_800)], &starts(&[0, 2_600]));
        assert_eq!(times(&settled), [(2_600, 4_800)]);
        assert_eq!(settled.len(), 2);
    }

    #[test]
    fn it_ends_where_the_zone_s_next_visual_starts() {
        // An icon 2.6 s after it: the emoji leaves as the icon comes.
        let settled = settle(
            vec![big(5_000, 9_000), icon(7_600)],
            &starts(&[5_000, 7_600]),
        );
        assert_eq!(times(&settled), [(5_000, 7_600)]);
        assert_eq!(settled.len(), 2);
        // An icon before it, or after it has left: nothing changes.
        let tracks = vec![icon(1_000), big(5_000, 7_000), icon(7_000)];
        let settled = settle(tracks.clone(), &starts(&[1_000, 5_000, 7_000]));
        assert_eq!(settled, tracks);
        // The next of several.
        let tracks = vec![icon(8_500), big(5_000, 9_000), icon(7_000)];
        let settled = settle(tracks, &starts(&[8_500, 5_000, 7_000]));
        assert_eq!(times(&settled), [(5_000, 7_000)]);
        // Two big emoji: the first gives way to the second.
        let tracks = vec![big(5_000, 9_000), big(7_500, 11_500)];
        let settled = settle(tracks, &starts(&[5_000, 7_500]));
        assert_eq!(times(&settled), [(5_000, 7_500), (7_500, 11_500)]);
    }

    #[test]
    fn a_visual_of_the_captions_does_not_end_it() {
        let pop = EventTrack::KeywordPop(crate::events::keyword_pop::layout(
            WordIdx::new(4),
            offcut_types::OutSpan {
                start: OutMs::new(6_000),
                end: OutMs::new(6_300),
            },
        ));
        let tracks = vec![big(5_000, 9_000), pop];
        let settled = settle(tracks.clone(), &starts(&[5_000, 6_000]));
        assert_eq!(settled, tracks);
    }

    #[test]
    fn one_left_with_less_than_1_5_s_is_not_shown() {
        // The zone's next visual 1.4 s after it (a cut brought them together).
        let tracks = vec![big(5_000, 9_000), icon(6_400)];
        let settled = settle(tracks, &starts(&[5_000, 6_400]));
        assert_eq!(times(&settled), []);
        assert_eq!(settled.len(), 1);
        // 1.5 s exactly: shown.
        let tracks = vec![big(5_000, 9_000), icon(6_500)];
        let settled = settle(tracks, &starts(&[5_000, 6_500]));
        assert_eq!(times(&settled), [(5_000, 6_500)]);
        // Pushed off the hook into the next visual: not shown.
        let tracks = vec![hook(), big(1_000, 3_000), icon(3_200)];
        let settled = settle(tracks, &starts(&[0, 1_000, 3_200]));
        assert_eq!(times(&settled), []);
    }

    #[test]
    fn it_pops_in_bobs_and_leaves_with_a_scale_and_a_fade() {
        let big = track(1_000, 3_000);
        assert_eq!(drawn(&big, 999), None);
        assert_eq!(drawn(&big, 3_000), None);
        // The pop's first frame: 0.6 of its size, whole.
        let (first, opacity) = drawn(&big, 1_000).unwrap();
        assert!((first.w - big.rect.w * IMAGE_POP_FROM).abs() < 1e-3);
        assert_eq!(opacity, 1.0);
        // At rest between the pop and the exit: its size, moved by the bob only.
        for t in [1_200u32, 1_400, 1_800, 2_200, 2_600, 2_849] {
            let (rect, opacity) = drawn(&big, t).unwrap();
            assert_eq!(
                (rect.w, rect.h, rect.x),
                (big.rect.w, big.rect.h, big.rect.x)
            );
            assert_eq!(opacity, 1.0);
            assert!((rect.y - big.rect.y - bob(t - 1_000)).abs() < 1e-3, "{t}");
            assert!((rect.y - big.rect.y).abs() <= BIG_BOB_LP + 1e-3);
        }
        // The exit: smaller and fainter each frame, never gone before its end.
        let mut last = (big.rect.w, 1.0f32);
        for t in [2_860u32, 2_900, 2_950, 2_999] {
            let (rect, opacity) = drawn(&big, t).unwrap();
            assert!(rect.w < last.0 && opacity < last.1, "{t}");
            assert!(opacity > 0.0 && rect.w >= big.rect.w * IMAGE_POP_FROM);
            // About its (bobbing) centre.
            assert!((rect.x + rect.w / 2.0 - (big.rect.x + big.rect.w / 2.0)).abs() < 1e-3);
            last = (rect.w, opacity);
        }
    }

    #[test]
    fn the_bob_is_six_up_then_six_down_every_1_6_s_and_starts_at_rest() {
        assert_eq!(bob(0), 0.0);
        assert_eq!(bob(400), -BIG_BOB_LP);
        assert_eq!(bob(800), 0.0);
        assert_eq!(bob(1_200), BIG_BOB_LP);
        assert_eq!(bob(1_600), 0.0);
        assert_eq!(bob(2_000), bob(400));
        // Smooth: no step between two frames (33 ms) is more than a pixel.
        let mut before = bob(0);
        for t in (33..6_400).step_by(33) {
            let now = bob(t);
            assert!((now - before).abs() < 1.0, "{t}");
            assert!(now.abs() <= BIG_BOB_LP);
            before = now;
        }
    }

    // --- P311a (CP 2): the stay ends where the picture cuts to another shot.

    /// A path of keys at these recording times; `true` starts a shot.
    fn shots(keys: &[(u32, bool)]) -> FramePath {
        let keys: Vec<FrameKey> = keys
            .iter()
            .map(|&(at, cut)| FrameKey {
                at: TimeMs::new(at),
                cx: 0.5,
                cut,
                layout: FrameLayout::Single,
                zone: None,
            })
            .collect();
        let count = keys.len();
        let path = FramePath::from_stored(keys);
        assert_eq!(path.keys().len(), count, "a valid path");
        path
    }

    /// A program that plays these parts of the recording, one after another.
    fn played(parts: &[(u32, u32)]) -> TimeMap {
        let segments = parts
            .iter()
            .map(|&(start, end)| Segment::Source {
                src: Span {
                    start: TimeMs::new(start),
                    end: TimeMs::new(end),
                },
            })
            .collect();
        TimeMap::from_segments(segments).unwrap()
    }

    fn ms(times: &[u32]) -> Vec<OutMs> {
        times.iter().map(|&t| OutMs::new(t)).collect()
    }

    #[test]
    fn a_cut_inside_the_stay_ends_it_at_the_cut_with_its_exit_over() {
        assert_eq!(BIG_CUT_MIN_MS, 800);
        let big = track(1_000, 4_000);
        assert_eq!(big.until, OutMs::new(4_000));
        // The first cut inside the stay; the one before it is not its.
        let cut = end_at_cut(big, &ms(&[500, 2_600, 3_200])).unwrap();
        assert_eq!(cut.until, OutMs::new(2_600));
        // Nothing but its end moves: its start, its place, its size, its picture.
        assert_eq!(
            Track {
                until: big.until,
                ..cut
            },
            big
        );
        // Whole until its last 150 ms, nearly gone a millisecond before the
        // cut, and not drawn on the cut's own frame.
        assert_eq!(drawn(&cut, 2_600 - BIG_OUT_MS).unwrap().1, 1.0);
        let (_, last) = drawn(&cut, 2_599).unwrap();
        assert!(last > 0.0 && last < 0.01, "{last}");
        assert_eq!(drawn(&cut, 2_600), None);
    }

    #[test]
    fn no_cut_inside_the_stay_leaves_it_as_it_was() {
        let big = track(1_000, 4_000);
        // None; before it; on its first instant; on its end; after it.
        let outside: [&[u32]; 6] = [
            &[],
            &[999],
            &[1_000],
            &[4_000],
            &[4_001, 9_000],
            &[0, 1_000, 4_000],
        ];
        for cuts in outside {
            assert_eq!(end_at_cut(big, &ms(cuts)), Some(big), "{cuts:?}");
        }
    }

    #[test]
    fn an_emoji_with_under_0_8_s_before_the_cut_is_not_shown() {
        let big = track(1_000, 4_000);
        assert_eq!(end_at_cut(big, &ms(&[1_001])), None);
        assert_eq!(end_at_cut(big, &ms(&[1_799])), None);
        let kept = end_at_cut(big, &ms(&[1_800])).unwrap();
        assert_eq!(kept.until, OutMs::new(1_800));
        // The first cut inside decides, also when a later one would leave enough.
        assert_eq!(end_at_cut(big, &ms(&[1_300, 3_000])), None);
    }

    #[test]
    fn the_picture_cuts_where_a_key_starts_a_shot_not_where_the_crop_only_moves() {
        let whole = TimeMap::identity(DurMs::new(20_000));
        let path = shots(&[
            (0, true),
            (3_000, false),
            (6_000, true),
            (9_000, false),
            (12_000, true),
        ]);
        assert_eq!(shot_cuts(&path, &whole, &[]), ms(&[6_000, 12_000]));
        // A first key that is not marked starts the first shot all the same.
        let path = shots(&[(500, false), (6_000, true)]);
        assert_eq!(shot_cuts(&path, &whole, &[]), ms(&[6_000]));
        // One shot, and no path: no cut, whatever the joins.
        let one = shots(&[(0, true), (5_000, false)]);
        assert_eq!(shot_cuts(&one, &whole, &ms(&[4_000])), Vec::new());
        assert_eq!(
            shot_cuts(&FramePath::none(), &whole, &ms(&[4_000])),
            Vec::new()
        );
    }

    #[test]
    fn a_join_is_a_cut_only_when_it_lands_in_another_shot() {
        // The recording's shots start at 0 and at 10 s.
        let path = shots(&[(0, true), (10_000, true)]);
        // A pause taken out of the first shot (the join at 4 s), then a join
        // at 7 s into the second shot: the key's own instant is not played.
        let map = played(&[(0, 4_000), (5_000, 8_000), (12_000, 15_000)]);
        assert_eq!(map.joins(), ms(&[4_000, 7_000]));
        assert_eq!(shot_cuts(&path, &map, &map.joins()), ms(&[7_000]));
        // The key's instant is played: the cut is at its program time (5 s),
        // not at the join before it (4 s).
        let map = played(&[(0, 4_000), (9_000, 15_000)]);
        assert_eq!(shot_cuts(&path, &map, &map.joins()), ms(&[5_000]));
        // A short's join points count as joins do: the one inside a shot is
        // no cut, the one on the key is one cut, not two.
        let whole = TimeMap::identity(DurMs::new(20_000));
        assert_eq!(
            shot_cuts(&path, &whole, &ms(&[3_000, 10_000])),
            ms(&[10_000])
        );
    }
}
