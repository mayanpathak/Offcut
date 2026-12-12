//! The text moment (V6.6b, v6.6bimplementation D-712 to D-714; Prompts
//! 321d and 321e): for one key sentence of a short the picture is dimmed and
//! the sentence's words land one at a time, large, in a block of lines of
//! mixed sizes, then the block clears with the dim.
//!
//! The block (D-713): the shown words packed in order into lines of one to
//! `MOMENT_LINE_WORDS` words; a key word, or a word of `MOMENT_LONG_CHARS`
//! characters or more, stands on a line of its own; otherwise a line takes
//! the next word while its characters stay within `MOMENT_LINE_CHARS`. Each
//! line is set in the theme's heavy face at the size that makes it
//! `MOMENT_WIDTH` of the canvas wide, `MOMENT_SIZE_MAX` at most; the lines
//! are `MOMENT_LEADING` of their size apart; a block taller than the safe
//! area is made smaller as a whole; the full block is centred in it.
//!
//! The pull-back (D-714): the lines said so far stand centred in the safe
//! area; when a line starts, the lines before it move up to their new places
//! over `MOMENT_SHIFT_MS`, so the full block ends centred.
//!
//! The draw (D-712, D-714, D-715): one `FillRect` over the canvas in
//! `MOMENT_INK` at `MOMENT_DIM`, faded in and out over `MOMENT_FADE_MS` by
//! its alpha; each word said so far, from its own start, landing from
//! `MOMENT_FROM` of its size and `MOMENT_SLIDE_LP` below its place over
//! `MOMENT_IN_MS`, behind it TE-48's trail of `MOMENT_TRAIL` faint copies
//! where it was; the words fade out with the scrim. Fade and trail by the
//! fill's alpha and the run's transform: no layer.
//!
//! The frame (D-711, D-712): from the first word's start to the last word's
//! end, then `MOMENT_HOLD_MS` and the fade-out (QT1: `MOMENT_FLOOR_MS` at
//! least), as the plan crate measures it (`validate_moment`); a moment whose
//! frame starts before `MOMENT_START_MS` of the program, ends after its
//! spoken end less the end card's room (`moment_tail`), or is said faster or
//! lasts longer than the plan allows after the cuts is not laid out, and the
//! captions are drawn as on any frame (plan §15.5).

use offcut_plan::ValidItem;
use offcut_plan::validate_moment::{
    MOMENT_FADE_MS, MOMENT_MAX_MS, MOMENT_MIN_MS, MOMENT_MIN_SAID_MS, MOMENT_MIN_WORDS,
    MOMENT_START_MS, moment_frame, moment_tail,
};
use offcut_types::{DropReason, EventParams, OutMs, OutSpan, TimeMap, TimeMs, Transcript};

use crate::SceneError;
use crate::display_list::{Affine, DrawCmd, Rect, Rgba};
use crate::easing::{self, bezier};
use crate::events::end_card::hold_of;
use crate::events::{Text, text};
use crate::fonts::FontSet;
use crate::safe_area::{CANVAS_HEIGHT, CANVAS_WIDTH, SAFE_AREA};
use crate::theme::{FontRole, MOMENT_INK, Theme};

/// The most words on a line; a word this long or longer stands alone; the
/// most characters (spaces counted) a line of more than one word holds.
pub const MOMENT_LINE_WORDS: usize = 3;
pub const MOMENT_LONG_CHARS: usize = 7;
pub const MOMENT_LINE_CHARS: usize = 14;
/// Every line is this share of the canvas's width, at this size at most (lp).
pub const MOMENT_WIDTH: f32 = 0.80;
pub const MOMENT_SIZE_MAX: f32 = 300.0;
/// A line takes this share of its size down the block; its baseline is this
/// share of its size below its top (the heavy face's tall letters).
pub const MOMENT_LEADING: f32 = 0.90;
pub const MOMENT_CAP: f32 = 0.74;
/// The lines move up to their new places over this long (D-714).
pub const MOMENT_SHIFT_MS: u32 = 160;
/// The scrim: the theme's ink (`theme::MOMENT_INK`) over the whole canvas, at this
/// opacity (D-712).
pub const MOMENT_DIM: f32 = 0.72;
/// A word lands from this share of its size and this far below its place,
/// over this long, eased out (D-714).
pub const MOMENT_FROM: f32 = 1.30;
pub const MOMENT_SLIDE_LP: f32 = 48.0;
pub const MOMENT_IN_MS: u32 = 140;
/// TE-48's trail (D-715): while a word lands, copies of it where it was this
/// long, twice and three times as long before, at these opacities.
pub const MOMENT_TRAIL: usize = 3;
pub const MOMENT_TRAIL_ALPHAS: [f32; MOMENT_TRAIL] = [0.30, 0.18, 0.08];
pub const MOMENT_TRAIL_MS: u32 = 20;
/// The size a line is first set at, to measure it.
const PROBE: f32 = 100.0;

/// A word of the block at rest: its text, its left edge, its line, when it
/// lands, and whether it is a key word.
#[derive(Clone, Debug, PartialEq)]
pub(crate) struct Word {
    pub(crate) text: Text,
    pub(crate) x: f32,
    pub(crate) line: usize,
    pub(crate) at: OutMs,
    pub(crate) key: bool,
}

/// A line of the block: its top below the block's top, its baseline below
/// the block's top, its size, and when it starts (its first word's time).
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Line {
    pub(crate) top: f32,
    pub(crate) baseline: f32,
    pub(crate) size: f32,
    pub(crate) at: OutMs,
}

/// A moment laid out.
#[derive(Clone, Debug, PartialEq)]
pub struct Track {
    from: OutMs,
    until: OutMs,
    pub(crate) words: Vec<Word>,
    pub(crate) lines: Vec<Line>,
    /// The block's top when its first `n` lines are said: `tops[n - 1]`.
    tops: Vec<f32>,
    /// The words' colour, and the key words' (D-713).
    ink: Rgba,
    accent: Rgba,
}

impl Track {
    /// The frame's first instant: the first word's start.
    pub fn from(&self) -> OutMs {
        self.from
    }

    /// The first instant after the frame: the fade-out is over.
    pub fn until(&self) -> OutMs {
        self.until
    }

    /// Whether `t` is inside the frame (D-712: no caption then).
    pub fn holds(&self, t: OutMs) -> bool {
        self.from <= t && t < self.until
    }

    /// The indexes of the key words among the shown words.
    pub fn keys(&self) -> Vec<usize> {
        let keyed = self.words.iter().enumerate().filter(|(_, word)| word.key);
        keyed.map(|(i, _)| i).collect()
    }

    /// The lines' sizes, top to bottom.
    pub fn sizes(&self) -> Vec<f32> {
        self.lines.iter().map(|line| line.size).collect()
    }

    /// The words of each line, top to bottom.
    pub fn line_words(&self) -> Vec<Vec<String>> {
        let mut out: Vec<Vec<String>> = vec![Vec::new(); self.lines.len()];
        for word in &self.words {
            if let Some(line) = out.get_mut(word.line) {
                line.push(word.text.runs.iter().map(|run| run.text.as_str()).collect());
            }
        }
        out
    }

    /// How many lines have started at `t`; 1 from the frame's start on.
    fn said(&self, t: OutMs) -> usize {
        self.lines.iter().filter(|line| line.at <= t).count().max(1)
    }

    /// The block's top at `t`: where the lines said so far stand centred,
    /// moving up from the place they had over `MOMENT_SHIFT_MS` after a line
    /// starts.
    pub fn top_at(&self, t: OutMs) -> f32 {
        let n = self.said(t);
        let last = n.saturating_sub(1);
        let now = self.tops.get(last).copied().unwrap_or(SAFE_AREA.y);
        let before = last.checked_sub(1).and_then(|i| self.tops.get(i));
        let Some((line, before)) = self.lines.get(last).zip(before) else {
            return now;
        };
        let since = t.get().saturating_sub(line.at.get());
        if since >= MOMENT_SHIFT_MS {
            return now;
        }
        let p = bezier(easing::OUT, since as f32 / MOMENT_SHIFT_MS as f32);
        before + (now - before) * p
    }

    /// Each word said at `t`, at rest where it stands then: its index, its
    /// left edge and its baseline (lp).
    pub fn placed(&self, t: OutMs) -> Vec<(usize, f32, f32)> {
        let top = self.top_at(t);
        self.words
            .iter()
            .enumerate()
            .filter(|(_, word)| word.at <= t)
            .filter_map(|(i, word)| {
                let line = self.lines.get(word.line)?;
                Some((i, word.x, top + line.baseline))
            })
            .collect()
    }
}

/// The words in order, in lines of D-713's rule: the indexes of `shown`.
fn packed(shown: &[(&str, bool)]) -> Vec<Vec<usize>> {
    let mut lines = Vec::new();
    let mut line: Vec<usize> = Vec::new();
    let mut chars = 0_usize;
    for (i, (word, key)) in shown.iter().enumerate() {
        let long = word.chars().count();
        if *key || long >= MOMENT_LONG_CHARS {
            if !line.is_empty() {
                lines.push(std::mem::take(&mut line));
            }
            lines.push(vec![i]);
            chars = 0;
            continue;
        }
        let with = if line.is_empty() {
            long
        } else {
            chars + 1 + long
        };
        if line.len() >= MOMENT_LINE_WORDS || with > MOMENT_LINE_CHARS {
            lines.push(std::mem::take(&mut line));
            line.push(i);
            chars = long;
        } else {
            line.push(i);
            chars = with;
        }
    }
    if !line.is_empty() {
        lines.push(line);
    }
    lines
}

/// QT19 (Entry 306, known issue 9): why a moment's track is not laid out on
/// `span` before a word is measured: its frame starts before
/// `MOMENT_START_MS` of the program or ends after its spoken end less the end
/// card's room (`ZoneTaken`); its words are said faster than
/// `MOMENT_MIN_SAID_MS`, or its frame is outside `MOMENT_MIN_MS` to
/// `MOMENT_MAX_MS` (`AnchorRule`). `None` when it has its room.
fn out_of_room(span: OutSpan, map: &TimeMap) -> Option<DropReason> {
    let (from, until) = moment_frame((span.start.get(), span.end.get()));
    // QT1: the end card's room only where the map ends in its hold.
    let held = hold_of(map);
    let tail = moment_tail(held.is_some());
    let spoken = held.map_or(map.out_duration().get(), |hold| hold.start.get());
    let long = until.saturating_sub(from);
    let said = span.end.get().saturating_sub(span.start.get());
    if from < MOMENT_START_MS || until > spoken.saturating_sub(tail) {
        return Some(DropReason::ZoneTaken);
    }
    let timed = said >= MOMENT_MIN_SAID_MS && (MOMENT_MIN_MS..=MOMENT_MAX_MS).contains(&long);
    (!timed).then_some(DropReason::AnchorRule)
}

/// The shown words of a moment: those whose mark the program plays, each
/// with whether it is a key and its program time, from the frame's start.
fn shown_words<'w>(
    (words, keys): (&'w [String], &[u8]),
    marks: &[TimeMs],
    span: OutSpan,
    map: &TimeMap,
) -> Vec<(&'w str, bool, OutMs)> {
    let mut shown = Vec::new();
    for (i, word) in words.iter().enumerate() {
        let Some(at) = marks.get(i).and_then(|mark| map.to_out(*mark)) else {
            continue;
        };
        let word = word.trim();
        if word.is_empty() {
            continue;
        }
        let key = u8::try_from(i).is_ok_and(|i| keys.contains(&i));
        shown.push((word, key, at.max(span.start)));
    }
    shown
}

/// QT19 (Entry 306, known issue 9): why the scene lays out no track for
/// `item`, a moment its validation kept, on `map`: its program span as
/// `build_scene` maps it (`program_span`), then `layout`'s own refusals
/// before a word is measured (`out_of_room`, fewer than `MOMENT_MIN_WORDS`
/// words played: `AnchorRule`). `None` when the scene draws it, and for any
/// other kind. The plan's check asks it on the scene's map
/// (`offcut-wasm-render`'s `validate_on_map_at`), so the Visuals list and the
/// picture keep the same moments.
pub fn refused_on_scene(item: &ValidItem, t: &Transcript, map: &TimeMap) -> Option<DropReason> {
    let EventParams::KineticMoment { words, keys } = &item.params else {
        return None;
    };
    // An error is the scene's own failure (D-164), not a drop: the scene then fails as before.
    let span = match crate::program_span(item, t, map) {
        Ok(Some(span)) => span,
        Ok(None) => return Some(DropReason::AnchorRule),
        Err(_) => return None,
    };
    if let Some(reason) = out_of_room(span, map) {
        return Some(reason);
    }
    let shown = shown_words((words, keys), &item.marks, span, map);
    let few = u32::try_from(shown.len()).unwrap_or(u32::MAX) < MOMENT_MIN_WORDS;
    few.then_some(DropReason::AnchorRule)
}

/// `words` as a moment over `span` (its keys the places `keys` names, each
/// word landing at its mark), or `None` when it is out of its room, too short
/// or too long in the program, or shows fewer than `MOMENT_MIN_WORDS` words.
/// A word whose mark the cuts removed is not shown.
pub fn layout(
    (words, keys): (&[String], &[u8]),
    marks: &[TimeMs],
    span: OutSpan,
    map: &TimeMap,
    (theme, fonts): (&Theme, &FontSet),
) -> Result<Option<Track>, SceneError> {
    let (from, until) = moment_frame((span.start.get(), span.end.get()));
    // QT19: the room and the times, as `refused_on_scene` reads them for the list.
    if out_of_room(span, map).is_some() {
        return Ok(None);
    }
    let shown = shown_words((words, keys), marks, span, map);
    if u32::try_from(shown.len()).unwrap_or(u32::MAX) < MOMENT_MIN_WORDS {
        return Ok(None);
    }
    let pairs: Vec<(&str, bool)> = shown.iter().map(|&(word, key, _)| (word, key)).collect();
    let groups = packed(&pairs);
    let face = (theme.font(FontRole::Heavy), fonts);
    let joined = |group: &[usize]| -> String {
        let parts: Vec<&str> = group
            .iter()
            .filter_map(|&i| pairs.get(i).map(|&(word, _)| word))
            .collect();
        parts.join(" ")
    };
    // Each line at the size that makes it MOMENT_WIDTH of the canvas wide.
    let target = CANVAS_WIDTH * MOMENT_WIDTH;
    let mut sizes = Vec::with_capacity(groups.len());
    for group in &groups {
        let probe = text(&joined(group), face, PROBE)?;
        if probe.width <= 0.0 {
            return Ok(None);
        }
        sizes.push((PROBE * target / probe.width).min(MOMENT_SIZE_MAX));
    }
    // A block taller than the safe area is made smaller as a whole.
    let height: f32 = sizes.iter().map(|size| size * MOMENT_LEADING).sum();
    if height > SAFE_AREA.h {
        let k = SAFE_AREA.h / height;
        for size in &mut sizes {
            *size *= k;
        }
    }
    let centre = (
        SAFE_AREA.x + SAFE_AREA.w / 2.0,
        SAFE_AREA.y + SAFE_AREA.h / 2.0,
    );
    let (mut lines, mut placed) = (Vec::with_capacity(groups.len()), Vec::new());
    let mut top = 0.0_f32;
    for (n, (group, &size)) in groups.iter().zip(&sizes).enumerate() {
        let whole = text(&joined(group), face, size)?;
        let left = centre.0 - whole.width / 2.0;
        let mut first_at = None;
        for (j, &i) in group.iter().enumerate() {
            let Some(&(word, key, at)) = shown.get(i) else {
                continue;
            };
            // The word's left edge: the width of the words before it and a space.
            let before = group.get(..j).unwrap_or(&[]);
            let x = if before.is_empty() {
                left
            } else {
                left + text(&format!("{} ", joined(before)), face, size)?.width
            };
            first_at.get_or_insert(at);
            placed.push(Word {
                text: text(word, face, size)?,
                x,
                line: n,
                at,
                key,
            });
        }
        lines.push(Line {
            top,
            baseline: top + size * MOMENT_CAP,
            size,
            at: first_at.unwrap_or(span.start),
        });
        top += size * MOMENT_LEADING;
    }
    // The block's top with its first n lines said, centred in the safe area.
    let tops = lines
        .iter()
        .map(|line| centre.1 - (line.top + line.size * MOMENT_LEADING) / 2.0)
        .collect();
    Ok(Some(Track {
        from: OutMs::new(from),
        until: OutMs::new(until),
        words: placed,
        lines,
        tops,
        ink: theme.text,
        accent: theme.accent,
    }))
}

/// A word's scale, its drop below its place and its opacity `since` ms after
/// it starts to land.
fn landing(since: u32) -> (f32, f32, f32) {
    if since >= MOMENT_IN_MS {
        return (1.0, 0.0, 1.0);
    }
    let e = bezier(easing::OUT, since as f32 / MOMENT_IN_MS as f32);
    let scale = MOMENT_FROM + (1.0 - MOMENT_FROM) * e;
    (scale, MOMENT_SLIDE_LP * (1.0 - e), e)
}

/// The opacity `a` made `k` times as strong.
fn times(a: u8, k: f32) -> u8 {
    (f32::from(a) * k).round().clamp(0.0, 255.0) as u8
}

/// Adds `word` made `k` times its size about its middle and its baseline,
/// `dy` below its place at `(x, baseline)`, in `fill`.
fn push_word(
    word: &Word,
    (x, baseline): (f32, f32),
    (k, dy): (f32, f32),
    fill: Rgba,
    out: &mut Vec<DrawCmd>,
) {
    let width = word.text.width;
    let mut left = x + (width - width * k) / 2.0;
    for run in &word.text.runs {
        out.push(DrawCmd::GlyphRun {
            font: run.font,
            size: run.size,
            glyphs: run.glyphs.clone(),
            fill,
            stroke: None,
            transform: Affine::scale_then_translate(k, left, baseline + dy),
            text: run.text.clone(),
        });
        left += run.width * k;
    }
}

impl Track {
    /// The frame's opacity at `t`: 0 outside it, in over `MOMENT_FADE_MS` from
    /// its start, out over its last `MOMENT_FADE_MS`.
    fn opacity(&self, t: OutMs) -> f32 {
        if !self.holds(t) {
            return 0.0;
        }
        let since = t.get() - self.from.get();
        let left = self.until.get() - t.get();
        (since.min(left) as f32 / MOMENT_FADE_MS as f32).min(1.0)
    }
}

/// Adds the moment as it looks at `t`: the scrim, then each word said so far
/// (its trail first while it lands); nothing outside its frame.
pub fn draw(track: &Track, t: OutMs, out: &mut Vec<DrawCmd>) {
    if !track.holds(t) {
        return;
    }
    let fade = track.opacity(t);
    out.push(DrawCmd::FillRect {
        rect: Rect {
            x: 0.0,
            y: 0.0,
            w: CANVAS_WIDTH,
            h: CANVAS_HEIGHT,
        },
        radius: 0.0,
        color: MOMENT_INK.with_alpha(times(MOMENT_INK.a, MOMENT_DIM * fade)),
    });
    for (i, x, baseline) in track.placed(t) {
        let Some(word) = track.words.get(i) else {
            continue;
        };
        let color = if word.key { track.accent } else { track.ink };
        let since = t.get().saturating_sub(word.at.get());
        let (k, dy, alpha) = landing(since);
        if since < MOMENT_IN_MS {
            for (copy, trail) in (1u32..).zip(MOMENT_TRAIL_ALPHAS) {
                // A copy stands where the word was; before it started to land there is none.
                let Some(then) = since.checked_sub(copy * MOMENT_TRAIL_MS) else {
                    break;
                };
                let (was_k, was_dy, _) = landing(then);
                let fill = color.with_alpha(times(color.a, trail * alpha * fade));
                push_word(word, (x, baseline), (was_k, was_dy), fill, out);
            }
        }
        let fill = color.with_alpha(times(color.a, alpha * fade));
        push_word(word, (x, baseline), (k, dy), fill, out);
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{DurMs, Segment, Span, StyleId};

    use super::*;

    fn lay_on(said: &[&str], keys: &[u8], map: &TimeMap) -> Option<Track> {
        let theme = Theme::default_for(StyleId::Clean);
        let words: Vec<String> = said.iter().map(|w| (*w).to_owned()).collect();
        // Words 400 ms apart from 10 s; the span ends 300 ms after the last starts.
        let marks: Vec<TimeMs> = (0u32..)
            .take(said.len())
            .map(|i| TimeMs::new(10_000 + 400 * i))
            .collect();
        let last = 10_000 + 400 * (said.len() as u32 - 1) + 300;
        let span = OutSpan::new(OutMs::new(10_000), OutMs::new(last)).unwrap();
        layout(
            (&words, keys),
            &marks,
            span,
            map,
            (&theme, &FontSet::embedded()),
        )
        .unwrap()
    }

    fn lay(said: &[&str], keys: &[u8]) -> Option<Track> {
        lay_on(said, keys, &TimeMap::identity(DurMs::new(30_000)))
    }

    const SAID: [&str; 8] = [
        "the", "slow", "part", "is", "where", "every", "video", "wins",
    ];

    #[test]
    fn a_key_word_and_a_long_word_stand_alone_and_lines_hold_one_to_three_words() {
        let words = [
            "the",
            "edit",
            "is",
            "everything",
            "you",
            "do",
            "after",
            "it",
        ];
        let track = lay(&words, &[1]).unwrap();
        let lines = track.line_words();
        assert_eq!(
            lines,
            [
                vec!["the"],
                vec!["edit"],
                vec!["is"],
                vec!["everything"],
                vec!["you", "do", "after"],
                vec!["it"]
            ]
        );
        assert!(
            lines
                .iter()
                .all(|line| (1..=MOMENT_LINE_WORDS).contains(&line.len()))
        );
        assert_eq!(track.keys(), [1], "the key word is marked");
        // A line of more than one word stays within MOMENT_LINE_CHARS.
        for line in lines.iter().filter(|line| line.len() > 1) {
            assert!(
                line.join(" ").chars().count() <= MOMENT_LINE_CHARS,
                "{line:?}"
            );
        }
    }

    #[test]
    fn every_line_is_the_same_width_unless_its_size_is_capped() {
        let track = lay(&SAID, &[]).unwrap();
        let theme = Theme::default_for(StyleId::Clean);
        let face = (theme.font(FontRole::Heavy), &FontSet::embedded());
        for (line, size) in track.line_words().iter().zip(track.sizes()) {
            let width = text(&line.join(" "), face, size).unwrap().width;
            if size < MOMENT_SIZE_MAX {
                assert!(
                    (width - CANVAS_WIDTH * MOMENT_WIDTH).abs() < 8.0,
                    "{line:?}: {width}"
                );
            } else {
                assert!(width <= CANVAS_WIDTH * MOMENT_WIDTH, "{line:?}: {width}");
            }
        }
        // The sizes are mixed by the rule: not all lines are one size.
        let sizes = track.sizes();
        assert!(
            sizes.iter().any(|size| (size - sizes[0]).abs() > 1.0),
            "{sizes:?}"
        );
    }

    #[test]
    fn a_block_too_tall_is_made_smaller_and_stays_in_the_safe_area() {
        // Nine words of seven letters: nine lines at their full size are too tall.
        let long = [
            "editing", "capture", "picture", "morning", "talking", "started", "quickly", "because",
            "another",
        ];
        let track = lay(&long, &[]).unwrap();
        assert_eq!(track.lines.len(), 9);
        let height: f32 = track.sizes().iter().map(|size| size * MOMENT_LEADING).sum();
        assert!((height - SAFE_AREA.h).abs() < 0.5, "{height}");
        let end = OutMs::new(track.until().get() - 1);
        let top = track.top_at(end);
        assert!(top >= SAFE_AREA.y - 0.5 && top + height <= SAFE_AREA.y + SAFE_AREA.h + 0.5);
        for (_, x, _) in track.placed(end) {
            assert!(x >= SAFE_AREA.x, "{x}");
        }
    }

    #[test]
    fn the_full_block_is_centred_in_the_safe_area() {
        let track = lay(&SAID, &[2]).unwrap();
        let end = OutMs::new(track.until().get() - 1);
        let height: f32 = track.sizes().iter().map(|size| size * MOMENT_LEADING).sum();
        let middle = track.top_at(end) + height / 2.0;
        assert!(
            (middle - (SAFE_AREA.y + SAFE_AREA.h / 2.0)).abs() < 0.5,
            "{middle}"
        );
    }

    #[test]
    fn the_lines_move_up_only_while_a_new_line_enters() {
        let track = lay(&SAID, &[]).unwrap();
        assert!(track.lines.len() >= 3);
        let second = track.lines[1].at;
        let ms = |t: u32| OutMs::new(t);
        // Before the second line: still; from its start, moving up over MOMENT_SHIFT_MS; then still.
        let before = track.top_at(ms(second.get() - 1));
        assert_eq!(track.top_at(ms(track.from().get())), before);
        assert_eq!(track.top_at(second), before);
        let middle = track.top_at(ms(second.get() + MOMENT_SHIFT_MS / 2));
        let after = track.top_at(ms(second.get() + MOMENT_SHIFT_MS));
        assert!(
            after < middle && middle < before,
            "{before} {middle} {after}"
        );
        assert_eq!(track.top_at(ms(track.lines[2].at.get() - 1)), after);
    }

    #[test]
    fn a_word_is_placed_from_its_own_start_and_the_said_lines_hold_their_order() {
        let track = lay(&SAID, &[]).unwrap();
        let at = |i: usize| track.words[i].at;
        assert_eq!(track.placed(OutMs::new(at(2).get() - 1)).len(), 2);
        assert_eq!(track.placed(at(2)).len(), 3);
        let end = OutMs::new(track.until().get() - 1);
        let placed = track.placed(end);
        assert_eq!(placed.len(), SAID.len());
        // Baselines go down the lines in order.
        let baselines: Vec<f32> = placed.iter().map(|&(_, _, y)| y).collect();
        assert!(
            baselines.windows(2).all(|pair| pair[0] <= pair[1]),
            "{baselines:?}"
        );
    }

    #[test]
    fn the_frame_is_the_span_the_hold_and_the_fade_and_holds_answers_inside_it() {
        let track = lay(&SAID, &[]).unwrap();
        // The span 10,000 to 13,100; then 400 and 160.
        assert_eq!(
            (track.from(), track.until()),
            (OutMs::new(10_000), OutMs::new(13_660))
        );
        assert!(!track.holds(OutMs::new(9_999)));
        assert!(track.holds(OutMs::new(10_000)) && track.holds(OutMs::new(13_659)));
        assert!(!track.holds(OutMs::new(13_660)));
    }

    #[test]
    fn out_of_its_room_or_too_long_it_is_not_laid_out() {
        let theme = Theme::default_for(StyleId::Clean);
        let words: Vec<String> = SAID.iter().map(|w| (*w).to_owned()).collect();
        let marks: Vec<TimeMs> = (0u32..8).map(|i| TimeMs::new(1_000 + 400 * i)).collect();
        let map = TimeMap::identity(DurMs::new(30_000));
        let at = |from: u32, to: u32| {
            let marks: Vec<TimeMs> = marks
                .iter()
                .map(|m| TimeMs::new(m.get() - 1_000 + from))
                .collect();
            let span = OutSpan::new(OutMs::new(from), OutMs::new(to)).unwrap();
            layout(
                (&words, &[]),
                &marks,
                span,
                &map,
                (&theme, &FontSet::embedded()),
            )
            .unwrap()
        };
        assert!(at(2_999, 6_000).is_none(), "the first 3 s");
        assert!(at(3_000, 6_000).is_some());
        // QT1: the program ends at 30,000 with no end card's hold: the last 2.5 s are
        // not kept for one (was: the frame ends by 27,500), and the frame ends by 30,000.
        assert!(at(24_000, 26_940).is_some());
        assert!(at(24_000, 26_941).is_some());
        assert!(at(26_000, 29_440).is_some());
        assert!(at(26_000, 29_441).is_none(), "past the program's end");
        assert!(at(10_000, 14_000).is_none(), "4,560 ms is too long");
        // QT1: a line said fast is held to the floor (was: not laid out under 1,600 ms);
        // one said in under 600 ms is not laid out.
        assert_eq!(
            at(10_000, 11_000).map(|track| track.until),
            Some(OutMs::new(11_800))
        );
        assert!(at(10_000, 10_600).is_some());
        assert!(at(10_000, 10_599).is_none(), "said in under 600 ms");
        // Before an end card's hold, the room is counted from the hold's start.
        let held: TimeMap = serde_json::from_value(serde_json::json!({ "segments": [
            Segment::Source { src: Span { start: TimeMs::new(0), end: TimeMs::new(30_000) } },
            Segment::Hold { at: TimeMs::new(29_999), dur: DurMs::new(2_500) },
        ] }))
        .unwrap();
        let moved: Vec<TimeMs> = marks
            .iter()
            .map(|m| TimeMs::new(m.get() + 23_000))
            .collect();
        let on_held = |to: u32| {
            let span = OutSpan::new(OutMs::new(24_000), OutMs::new(to)).unwrap();
            let look = (&theme, &FontSet::embedded());
            layout((&words, &[]), &moved, span, &held, look).unwrap()
        };
        assert!(on_held(26_940).is_some());
        // The program is 32,500 long, but the spoken end is the hold's start (30,000).
        assert!(on_held(26_941).is_none(), "the last 2.5 s before the hold");
    }

    #[test]
    fn a_word_the_cuts_removed_is_not_shown_and_too_few_words_are_no_moment() {
        // 10,700 to 11,100 is cut (a segment's end maps, so the cut holds the
        // mark strictly): the third word (10,800) has no program time.
        let cut: TimeMap = serde_json::from_value(serde_json::json!({ "segments": [
            Segment::Source { src: Span { start: TimeMs::new(0), end: TimeMs::new(10_700) } },
            Segment::Source { src: Span { start: TimeMs::new(11_100), end: TimeMs::new(40_000) } },
        ] }))
        .unwrap();
        let track = lay_on(&SAID, &[], &cut).unwrap();
        assert_eq!(track.words.len(), SAID.len() - 1);
        assert!(!track.line_words().concat().contains(&"part".to_owned()));
        assert!(lay(&SAID[..3], &[]).is_none(), "three words are no moment");
    }

    /// QT19 (Entry 306, known issue 9): `refused_on_scene` answers what
    /// `layout` does on the span `build_scene` maps (`program_span`): on the
    /// identity map, a map with a cut and one ending in an end card's hold,
    /// for moments of 3, 4 and 8 words from the program's start to past its
    /// end; and it says why.
    #[test]
    fn the_scene_s_refusal_is_layout_s_on_the_mapped_span() {
        use offcut_types::{EventId, EventKind, WordIdx, WordRange};
        let theme = Theme::default_for(StyleId::Clean);
        let maps: [TimeMap; 3] = [
            TimeMap::identity(DurMs::new(30_000)),
            serde_json::from_value(serde_json::json!({ "segments": [
                Segment::Source { src: Span { start: TimeMs::new(0), end: TimeMs::new(10_700) } },
                Segment::Source { src: Span { start: TimeMs::new(11_100), end: TimeMs::new(30_000) } },
            ] }))
            .unwrap(),
            serde_json::from_value(serde_json::json!({ "segments": [
                Segment::Source { src: Span { start: TimeMs::new(0), end: TimeMs::new(30_000) } },
                Segment::Hold { at: TimeMs::new(29_999), dur: DurMs::new(2_500) },
            ] }))
            .unwrap(),
        ];
        let moment = |start: u32, n: usize| {
            let words: Vec<String> = SAID[..n].iter().map(|w| (*w).to_owned()).collect();
            let marks: Vec<TimeMs> = (0u32..)
                .take(n)
                .map(|i| TimeMs::new(start + 400 * i))
                .collect();
            let end = start + 400 * (n as u32 - 1) + 300;
            let said: Vec<serde_json::Value> = words
                .iter()
                .zip(&marks)
                .map(|(w, m)| serde_json::json!({ "text": w, "start_ms": m.get(), "end_ms": m.get() + 300, "confidence": 1.0 }))
                .collect();
            let t: Transcript = serde_json::from_value(serde_json::json!({
                "words": said, "sentences": [], "numbers": [], "model_version": "test",
            }))
            .unwrap();
            let item = ValidItem {
                id: EventId::new(1),
                kind: EventKind::KineticMoment,
                anchors: WordRange {
                    start: WordIdx::new(0),
                    end: WordIdx::new(n as u32),
                },
                span: Span {
                    start: TimeMs::new(start),
                    end: TimeMs::new(end),
                },
                params: EventParams::KineticMoment {
                    words,
                    keys: Vec::new(),
                },
                marks,
                confidence: None,
            };
            (item, t)
        };
        let mut cases = 0;
        for map in &maps {
            for start in [
                1_000, 2_700, 3_000, 9_600, 10_000, 24_000, 26_400, 27_000, 29_000,
            ] {
                for n in [3, 4, 8] {
                    let (item, t) = moment(start, n);
                    let refused = refused_on_scene(&item, &t, map);
                    let Ok(Some(span)) = crate::program_span(&item, &t, map) else {
                        assert_eq!(refused, None, "the scene fails or skips it as before");
                        continue;
                    };
                    let EventParams::KineticMoment { words, keys } = &item.params else {
                        unreachable!()
                    };
                    let look = (&theme, &FontSet::embedded());
                    let laid = layout((words, keys), &item.marks, span, map, look).unwrap();
                    assert_eq!(refused.is_none(), laid.is_some(), "{start} {n} {map:?}");
                    cases += 1;
                }
            }
        }
        assert!(cases > 60, "{cases}");
        // Why: the first 3 s are the hook's (zone), three words are no moment.
        assert_eq!(
            refused_on_scene(&moment(1_000, 4).0, &moment(1_000, 4).1, &maps[0]),
            Some(DropReason::ZoneTaken)
        );
        assert_eq!(
            refused_on_scene(&moment(10_000, 3).0, &moment(10_000, 3).1, &maps[0]),
            Some(DropReason::AnchorRule)
        );
        // Four words, one of them cut: three are shown, no moment; uncut, it is drawn.
        let (four, t) = moment(9_600, 4);
        assert_eq!(
            refused_on_scene(&four, &t, &maps[1]),
            Some(DropReason::AnchorRule)
        );
        assert_eq!(refused_on_scene(&four, &t, &maps[0]), None);
        // Any other kind is not the moment's to refuse.
        let other = ValidItem {
            kind: EventKind::ShapeFrame,
            params: EventParams::ShapeFrame {
                shape: offcut_types::ShapeId::Rounded,
            },
            ..four
        };
        assert_eq!(refused_on_scene(&other, &t, &maps[1]), None);
    }
}
