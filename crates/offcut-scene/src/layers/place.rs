//! Where each B-roll stands, or why it does not (V6.8; D-845, D-848 to
//! D-852, §8). Pure: the same words, map, screen and rows give the same
//! answer. The page never works out a time; what is refused here is named.
//!
//! A B-roll's time is its words' time through the time map, a little early.
//! What the program cut out of them is not waited for. Then, in this order,
//! each taking away from where it may stand: the short's start and end, the
//! joins between two moments, what is on screen, and the B-rolls placed
//! before it. The longest stretch left of its words is its place; one that
//! is too short grows at its end while there is room. The first of these
//! that leaves too little is the reason it is refused.

use offcut_types::{AssetRef, Broll, BrollAt, BrollFit, OutMs, OutSpan, PlacedBy, TimeMap, Word};
use serde::Serialize;

use super::config::{self, Rules};
use super::screen::Screen;

/// Why a B-roll is not shown.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Refusal {
    /// Its words, or what is left of its clip, last less than the shortest.
    TooShort,
    /// The short's opening, its hook title included, has its words.
    TooEarly,
    /// Something on screen there wins (D-849).
    OverVisual,
    /// It would have to cross a join between two moments (D-850).
    AtJoin,
    /// Enough are placed, one stands there or near, or the AI used this clip already.
    TooMany,
    /// The cuts removed every one of its words.
    NotPlayed,
}

/// A B-roll that is shown, and when.
#[derive(Clone, Debug, PartialEq)]
pub struct Placed {
    pub id: String,
    pub span: OutSpan,
    pub fit: BrollFit,
    pub asset: AssetRef,
    pub by: PlacedBy,
}

/// The rows that are shown, in time order, and the rows that are refused.
pub type Placement = (Vec<Placed>, Vec<(String, Refusal)>);

/// A stretch of the program: from `.0`, up to `.1`.
type Stretch = (u32, u32);

/// The program time of the words of `at`, from the first that is played to
/// the last; `None` when none is.
fn spoken(words: &[Word], map: &TimeMap, at: BrollAt) -> Option<Stretch> {
    let BrollAt::Words { start, end } = at;
    let said = words.get(start.get() as usize..(end.get() as usize).min(words.len()))?;
    let from = said.iter().find_map(|word| map.to_out(word.start_ms))?;
    let until = said.iter().rev().find_map(|word| map.to_out(word.end_ms))?;
    (from < until).then_some((from.get(), until.get()))
}

/// What is left of `(from, until)` without `blocked`. A stretch of no length
/// (a join) only divides.
fn free((from, until): Stretch, blocked: &[Stretch]) -> Vec<Stretch> {
    let mut blocked = blocked.to_vec();
    blocked.sort_unstable();
    let (mut left, mut at) = (Vec::new(), from);
    for (start, end) in blocked {
        if end < at {
            continue;
        }
        if start >= until {
            break;
        }
        if start > at {
            left.push((at, start));
        }
        at = at.max(end);
    }
    if at < until {
        left.push((at, until));
    }
    left
}

/// The place for `wanted` in `window` beside `blocked`: in the free stretch
/// that has the most of it (the earlier of two alike), no longer than `most`,
/// and grown at its end to `rules.shortest` where there is room.
fn fitted(
    wanted: Stretch,
    window: Stretch,
    blocked: &[Stretch],
    rules: &Rules,
    most: u32,
) -> Option<Stretch> {
    let mut best: Option<(u32, Stretch, Stretch)> = None;
    for room in free(window, blocked) {
        let part = (wanted.0.max(room.0), wanted.1.min(room.1));
        let length = part.1.saturating_sub(part.0);
        if length > best.map_or(0, |(longest, ..)| longest) {
            best = Some((length, part, room));
        }
    }
    let (length, (start, _), room) = best?;
    let length = length
        .max(rules.shortest)
        .min(room.1 - start)
        .min(rules.longest)
        .min(most);
    (length >= rules.shortest).then_some((start, start + length))
}

/// `span` gone on to `end` where hardly anything of the short is left after it,
/// so that the speaker does not come back for a blink (D-890); as it is where
/// something stands in between or the clip has no more.
fn to_the_end(span: Stretch, end: u32, blocked: &[Stretch], rules: &Rules, most: u32) -> Stretch {
    let left = end.saturating_sub(span.1);
    let clear = blocked.iter().all(|b| b.1 < span.1 || b.0 >= end);
    let fits = end.saturating_sub(span.0) <= rules.longest.min(most);
    if left > 0 && left <= rules.to_end && clear && fits {
        (span.0, end)
    } else {
        span
    }
}

fn widened(stretches: &[Stretch], by: u32) -> impl Iterator<Item = Stretch> + '_ {
    stretches
        .iter()
        .map(move |(start, end)| (start.saturating_sub(by), end.saturating_add(by)))
}

/// Where words said over `wanted` may show a picture of at most `most` ms,
/// beside the B-rolls that stand already; or the first rule that leaves too
/// little.
pub(crate) fn place_one(
    screen: &Screen,
    wanted: Option<Stretch>,
    rules: &Rules,
    most: u32,
    standing: &[Placed],
) -> Result<OutSpan, Refusal> {
    let (from, until) = wanted.ok_or(Refusal::NotPlayed)?;
    let wanted = (from.saturating_sub(config::LEAD_MS), until);
    if most < rules.shortest {
        return Err(Refusal::TooShort);
    }
    let hook = screen.hook_until.saturating_add(rules.from_visuals);
    let earliest = match screen.hook_until {
        0 => rules.earliest,
        _ => rules.earliest.max(hook),
    };
    let window = (earliest, screen.until.saturating_sub(rules.before_end));
    let too_early = wanted.0 < earliest;

    let mut blocked: Vec<Stretch> = Vec::new();
    let mut span = fitted(wanted, window, &blocked, rules, most).ok_or(if too_early {
        Refusal::TooEarly
    } else {
        Refusal::TooShort
    })?;
    let others: Vec<Stretch> = standing
        .iter()
        .map(|b| (b.span.start.get(), b.span.end.get()))
        .collect();
    let joins = screen.joins.iter().map(|at| (*at, *at)).collect();
    let mut visuals: Vec<Stretch> = widened(&screen.visuals, rules.from_visuals).collect();
    if let Some(away) = rules.from_cards {
        visuals.extend(widened(&screen.cards, away));
    }
    let others = widened(&others, rules.between).collect();
    for (stretches, reason) in [
        (joins, Refusal::AtJoin),
        (visuals, Refusal::OverVisual),
        (others, Refusal::TooMany),
    ] {
        blocked.extend::<Vec<Stretch>>(stretches);
        span = fitted(wanted, window, &blocked, rules, most).ok_or(reason)?;
    }
    let span = to_the_end(span, window.1, &blocked, rules, most);
    OutSpan::new(OutMs::new(span.0), OutMs::new(span.1)).ok_or(Refusal::TooShort)
}

/// How long the clip of `asset` can be shown: a picture, as long as it is wanted.
fn available(asset: &AssetRef) -> u32 {
    if asset.picture {
        u32::MAX
    } else {
        asset.duration.get().saturating_sub(asset.start.get())
    }
}

/// Places the rows of an edit: the person's first, in the list's order, then
/// the AI's by the time of their words (§6.2). A row switched off is neither
/// placed nor refused.
pub(crate) fn place(screen: &Screen, map: &TimeMap, words: &[Word], rows: &[Broll]) -> Placement {
    let shown = rows.iter().filter(|row| !row.off);
    let (person, mut ai): (Vec<&Broll>, Vec<&Broll>) =
        shown.partition(|row| row.by == PlacedBy::Person);
    ai.sort_by_key(|row| spoken(words, map, row.at).map_or(u32::MAX, |(from, _)| from));
    let ai_most = config::ai_most(screen.duration);

    let (mut placed, mut refused): Placement = (Vec::new(), Vec::new());
    for row in person.into_iter().chain(ai) {
        let by_ai = row.by == PlacedBy::Ai;
        let full = placed.len() >= config::most_in_all(screen.until)
            || (by_ai
                && (placed.iter().filter(|b| b.by == PlacedBy::Ai).count() >= ai_most
                    || placed.iter().any(|b| b.asset.id == row.asset.id)));
        let rules = if by_ai { &config::AI } else { &config::PERSON };
        let place = if full {
            Err(Refusal::TooMany)
        } else {
            let wanted = spoken(words, map, row.at);
            place_one(screen, wanted, rules, available(&row.asset), &placed)
        };
        match place {
            Ok(span) => placed.push(Placed {
                id: row.id.clone(),
                span,
                fit: row.fit,
                asset: row.asset.clone(),
                by: row.by,
            }),
            Err(reason) => refused.push((row.id.clone(), reason)),
        }
    }
    placed.sort_by_key(|b| b.span.start);
    (placed, refused)
}

/// Where a person's B-roll on the words of `at` would stand, whatever it
/// shows, beside the ones that stand: asked before they choose a clip.
pub(crate) fn room(
    screen: &Screen,
    map: &TimeMap,
    words: &[Word],
    at: BrollAt,
    standing: &[Placed],
) -> Result<OutSpan, Refusal> {
    if standing.len() >= config::most_in_all(screen.until) {
        return Err(Refusal::TooMany);
    }
    let wanted = spoken(words, map, at);
    place_one(screen, wanted, &config::PERSON, u32::MAX, standing)
}
