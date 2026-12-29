//! App (D-1257, the founder 2026-12-28: "make it really cut … don't go overboard"): the filler
//! words that leave a clip whose switch "Remove filler words" is on. Beside `validate_cuts` the
//! only maker of a `ValidCut`, and only of `Words` cuts: V-7 has read the plan, and its `Lead`,
//! `Trail` and `Gap` cuts are taken as it kept them. With the switch off nothing here runs.
//!
//! Which words: those the plan's producer named (`Cut::Words`), and those that are fillers by how
//! they are written, whoever made the plan: "um", "uh", "er", "hmm" and their spellings; "you know"
//! and "I mean" only where the transcript sets them apart on both sides ("…, you know, …"), so
//! "as you know" and "do you know" stay.
//!
//! How gently: a breath of `BREATH_MS` stays where the filler was; two joins are never nearer than
//! V-7 allows; and `timemap::build` still needs quiet at both edges, so no word is clipped.

use std::collections::BTreeSet;

use offcut_types::{
    Cut, CutKey, CutWhy, DurMs, EventKind, Span, TimeMs, Transcript, WordIdx, WordRange,
};

use crate::config::PlanConfig;
use crate::validate::ValidPlan;
use crate::validate_cuts::ValidCut;

/// What stays of the pauses either side of a removed filler, together.
const BREATH_MS: u32 = 350;
/// The fillers take at most this share of a clip, in thousandths.
const FILLER_SHARE_PERMILLE: u64 = 100;

const SOUNDS: &[&str] = &[
    "um", "umm", "uhm", "uh", "uhh", "er", "erm", "hm", "hmm", "hmmm",
];
const PAIRS: &[(&str, &str)] = &[("you", "know"), ("i", "mean")];

fn bare(text: &str) -> String {
    text.trim_matches(|c: char| !c.is_alphanumeric())
        .to_lowercase()
}

fn ends_with_any(text: &str, marks: &[char]) -> bool {
    text.trim_end().ends_with(marks)
}

/// A sound of thinking, as it is written. "ER" is a room, "5 um" a length, "Hmm?" an answer.
fn is_sound(text: &str, before: Option<&str>) -> bool {
    let letters: String = text.chars().filter(|c| c.is_alphabetic()).collect();
    let shouted = letters.chars().count() > 1 && letters.chars().all(char::is_uppercase);
    let after_number = before.is_some_and(|b| b.chars().any(|c| c.is_ascii_digit()));
    SOUNDS.contains(&bare(text).as_str())
        && !shouted
        && !after_number
        && !ends_with_any(text, &['?', '!'])
}

/// The fillers of `t` by how they are written, ascending; sounds side by side are one.
pub fn written_fillers(t: &Transcript) -> Vec<WordRange> {
    let text = |i: usize| t.words.get(i).map(|w| w.text.as_str());
    let range = |a: usize, b: usize| {
        let (a, b) = (u32::try_from(a).ok()?, u32::try_from(b).ok()?);
        Some(WordRange {
            start: WordIdx::new(a),
            end: WordIdx::new(b),
        })
    };
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(word) = text(i) {
        let before = i.checked_sub(1).and_then(text);
        let mut end = i;
        while text(end).is_some_and(|w| is_sound(w, if end == i { before } else { None })) {
            end += 1;
        }
        if end == i
            && let Some(next) = text(i + 1)
            && PAIRS.contains(&(bare(word).as_str(), bare(next).as_str()))
            && ends_with_any(next, &[','])
            && before.is_none_or(|b| ends_with_any(b, &[',', '.', '?', '!', ';', ':', '…']))
        {
            end = i + 2;
        }
        out.extend((end > i).then(|| range(i, end)).flatten());
        i = end.max(i + 1);
    }
    out
}

fn overlap(a: WordRange, b: WordRange) -> bool {
    a.start < b.end && b.start < a.end
}

fn distance(a: Span, b: Span) -> u32 {
    if a.end <= b.start {
        b.start.get() - a.end.get()
    } else {
        a.start.get().saturating_sub(b.end.get())
    }
}

fn len(s: Span) -> u64 {
    u64::from(s.end.get().saturating_sub(s.start.get()))
}

/// What removing `range` takes: its words, and of the pauses beside them all but `BREATH_MS`.
/// A pause the plan marks as meant (`KeepGap`) is not touched, nor the clip's lead and trail.
fn taken(t: &Transcript, range: WordRange, meant: &BTreeSet<u32>) -> Option<Span> {
    let (first, end) = (range.start.get(), range.end.get());
    let last = end.checked_sub(1)?;
    let word = |i: u32| t.words.get(i as usize);
    let (from, to) = (word(first)?.start_ms.get(), word(last)?.end_ms.get());
    let before = first.checked_sub(1).and_then(word).map(|w| w.end_ms.get());
    let after = word(end).map(|w| w.start_ms.get());
    let whole = Span::new(TimeMs::new(from), TimeMs::new(to));
    let (Some(before), Some(after)) = (before, after) else {
        return whole;
    };
    if first.checked_sub(1).is_some_and(|k| meant.contains(&k)) || meant.contains(&last) {
        return whole;
    }
    let (lead, trail) = (from.saturating_sub(before), after.saturating_sub(to));
    let half = lead.min(BREATH_MS / 2);
    let keep_after = trail.min(BREATH_MS - half);
    let keep_before = lead.min(BREATH_MS - keep_after);
    Span::new(
        TimeMs::new(before + keep_before),
        TimeMs::new(after.saturating_sub(keep_after)),
    )
}

/// The cuts of a clip with its fillers taken out: V-7's `Lead`, `Trail` and `Gap` cuts, and the
/// fillers that fit between them. `given` is the plan's own cuts, before V-7. A `Gap` right beside
/// a filler gives way to it: the filler's cut shortens that pause itself. `without`: the keys that
/// stay in (the person kept them, or they had no quiet edge). Ascending by what they remove.
pub fn with_fillers(
    plan: &ValidPlan,
    given: &[Cut],
    t: &Transcript,
    duration: DurMs,
    without: &BTreeSet<CutKey>,
) -> Vec<ValidCut> {
    let cfg = PlanConfig::default();
    let clip = u64::from(duration.get());
    let mut out: Vec<ValidCut> = Vec::new();
    for c in plan.cuts() {
        if !matches!(c.cut, Cut::Words { .. }) {
            out.push(c.clone());
        }
    }
    let meant: BTreeSet<u32> = given
        .iter()
        .filter_map(|c| match c {
            Cut::KeepGap { after } => Some(after.get()),
            Cut::Lead { .. } | Cut::Trail { .. } | Cut::Gap { .. } | Cut::Words { .. } => None,
        })
        .collect();
    let mut wanted: Vec<(WordRange, CutWhy)> = given
        .iter()
        .filter_map(|c| match c {
            Cut::Words { range, why } => Some((*range, *why)),
            Cut::Lead { .. } | Cut::Trail { .. } | Cut::Gap { .. } | Cut::KeepGap { .. } => None,
        })
        .collect();
    let written = written_fillers(t);
    wanted.extend(written.into_iter().map(|range| (range, CutWhy::Filler)));
    // The plan's own come first at the same word: `sort_by_key` keeps the order of equals.
    wanted.sort_by_key(|(range, _)| range.start);

    let mut done: Vec<WordRange> = Vec::new();
    let mut total: u64 = out.iter().map(|c| len(c.removes)).sum();
    let mut fillers: u64 = 0;
    for (range, why) in wanted {
        let cut = Cut::Words { range, why };
        let whole_clip = range.start.get() == 0 && range.end.get() as usize >= t.words.len();
        let Some(key) = CutKey::of(&cut) else {
            continue;
        };
        // The title and the end card have the whole clip for their words, and show none of them.
        let shown = plan.items().iter().any(|i| {
            !matches!(i.kind, EventKind::HookTitle | EventKind::EndCard)
                && overlap(i.anchors, range)
        });
        if range.start >= range.end
            || whole_clip
            || shown
            || without.contains(&key)
            || done.iter().any(|d| overlap(*d, range))
        {
            continue;
        }
        let Some(removes) = taken(t, range, &meant) else {
            continue;
        };
        let beside = |c: &ValidCut| {
            matches!(c.cut, Cut::Gap { after, .. }
                if after.get() + 1 == range.start.get() || after.get() + 1 == range.end.get())
        };
        let near = out.iter().any(|c| {
            matches!(c.cut, Cut::Gap { .. } | Cut::Words { .. })
                && !beside(c)
                && distance(c.removes, removes) < cfg.min_join_gap.get()
        });
        let given_back: u64 = out
            .iter()
            .filter(|c| beside(c))
            .map(|c| len(c.removes))
            .sum();
        let after = total - given_back + len(removes);
        if near
            || after * 1_000 > u64::from(cfg.max_cut_share_permille) * clip
            || (fillers + len(removes)) * 1_000 > FILLER_SHARE_PERMILLE * clip
        {
            continue;
        }
        out.retain(|c| !beside(c));
        total = after;
        fillers += len(removes);
        done.push(range);
        out.push(ValidCut { key, cut, removes });
    }
    out.sort_by(|a, b| (a.removes.start, &a.key).cmp(&(b.removes.start, &b.key)));
    out
}
