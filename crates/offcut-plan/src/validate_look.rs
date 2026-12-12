//! V6.6b (v6.6bimplementation D-662, D-664): what validation gains for
//! catalog 4, beside `validate.rs`, which is not edited.
//!
//! - `admit`: V-1 for a stored plan of catalog 4. `validate` and
//!   `validate_clip` refuse a plan stamped above `CATALOG_VERSION`, and their
//!   tests say so; a caller that reads catalog 4 passes its plan through
//!   `admit` first. Which kinds are then kept is V-2's, by the config's
//!   catalog (`PlanConfig::for_catalog`): a plan of catalog 4 read at catalog
//!   2 keeps its old kinds and loses the rest (TS §41.3 rule 7).
//! - `written_in`: whether an item uses only what a catalog holds. The
//!   server's parse leaves out an item that does not (D-690), so a request of
//!   catalog 2 is answered with exactly the items a build of before V6.6b
//!   could read: that build's types had no name for the rest.
//! - `params`: the checks and the resolved params of catalog 4's own kinds,
//!   one arm a kind, called from `validate_params.rs`' dispatch. A kind
//!   answers `NotInThisBuild` until the prompt that makes it drawable writes
//!   its arm; it has no row before that, so V-2 has dropped it already.

use std::collections::BTreeMap;

use offcut_text::{Token, TokenKind};
use offcut_types::{
    EditPlan, EmojiPlace, EventKind, EventParams, ItemParams, Label, ListItem, ListPoint, PlanItem,
    QuantityRef, TimeMs, Transcript, WordIdx, WordRange,
};

use crate::catalog::{CATALOG_VERSION, EVENT_ZONE, ItemSpec, ParamTy};
use crate::catalog_look::{CATALOG_LOOK, PLACE_BIG, spec_at};
use crate::resolve::{inherit, label_digits_ok};
use crate::validate::{DENSITY_WINDOW_MS, DropReason, Dropped, ValidItem, ValidPlan};
use crate::validate_moment::{MOMENT_MAX_WORDS, MOMENT_MIN_WORDS};
use crate::validate_params::{
    in_one_sentence, kind_of_params, points_max, quantity_of, word_in_anchors, word_start,
    words_in_anchors,
};

/// The fewest rows a card of points shows (plan section 8: a list of one is
/// not a list).
pub const MIN_POINTS: usize = 2;

/// A plan stamped exactly `CATALOG_LOOK` as `validate` reads it: stamped
/// `CATALOG_VERSION`, with nothing else changed. Any other plan comes back
/// as it is, so a plan stamped 3, or 5 and above, is still refused by V-1.
pub fn admit(mut plan: EditPlan) -> EditPlan {
    if plan.catalog == CATALOG_LOOK {
        plan.catalog = CATALOG_VERSION;
    }
    plan
}

/// Whether `item` is written only with what `catalog` holds: its kind has a
/// row there, its params are of a kind that has a row there (whichever arm
/// they are written in), and an emoji's place is one that catalog's `emoji`
/// row offers. Nothing here checks the item against a transcript, a producer
/// or a limit: an item whose params are another kind's is `validate`'s to drop,
/// as it was before V6.6b.
pub fn written_in(catalog: u32, item: &PlanItem) -> bool {
    let has = |kind: EventKind| spec_at(catalog, kind).is_some();
    has(item.kind) && has(kind_of_params(&item.params)) && place_offered(catalog, &item.params)
}

/// An emoji's place is among the values of the catalog's `emoji` row; params
/// without a place pass.
fn place_offered(catalog: u32, params: &ItemParams) -> bool {
    let (ItemParams::Emoji { place, .. } | ItemParams::Detected(EventParams::Emoji { place, .. })) =
        params
    else {
        return true;
    };
    let name = match place {
        EmojiPlace::Beside => "beside",
        EmojiPlace::Under => "under",
        EmojiPlace::Big => "big",
    };
    spec_at(catalog, EventKind::Emoji).is_some_and(|row| {
        row.params.iter().any(|param| {
            param.name == "place"
                && matches!(param.ty, ParamTy::Enum(values) if values.contains(&name))
        })
    })
}

/// Whether a resolved emoji is a big one (D-679).
fn is_big(params: &EventParams) -> bool {
    matches!(
        params,
        EventParams::Emoji {
            place: EmojiPlace::Big,
            ..
        }
    )
}

/// V-6 for an emoji's place (P310): a big emoji is kept only where the row
/// of the catalog being read offers `big`. A plan of catalog 4 read by a
/// build without the look (catalog 2) therefore loses its big emoji and
/// keeps the rest, as it loses a kind without a row. Every other item passes.
pub(crate) fn place_in_row(row: &ItemSpec, params: &EventParams) -> bool {
    !is_big(params)
        || row.params.iter().any(|param| {
            param.name == "place"
                && matches!(param.ty, ParamTy::Enum(values) if values.contains(&PLACE_BIG))
        })
}

/// The row V-6 reads for an item: a big emoji is drawn in the event zone,
/// so it claims that zone as a card does (D-666); every other item's row is
/// its own.
pub(crate) fn zoned(row: &ItemSpec, params: &EventParams) -> ItemSpec {
    if is_big(params) {
        ItemSpec {
            zone: EVENT_ZONE,
            ..*row
        }
    } else {
        *row
    }
}

/// The resolved params and the marks of an item of one of catalog 4's own
/// kinds (V-3 to V-5 for it), or why it is dropped.
pub(crate) fn params(
    item: &PlanItem,
    row: &ItemSpec,
    tokens: &[Token],
    t: &Transcript,
) -> Result<(EventParams, Vec<TimeMs>), DropReason> {
    match &item.params {
        ItemParams::ListBuilder { header, items } => {
            let header = header.as_ref();
            let (items, marks) = points(item, row, (header, items), tokens, t)?;
            let header = header.map_or(String::new(), |l| l.as_str().trim().to_owned());
            Ok((EventParams::ListBuilder { header, items }, marks))
        }
        // P299 (D-667): the number is read from the words, never written. A
        // `bar` is kept whatever the quantity: the scene draws it as a
        // count unless it is a percentage from 0 to 100 (D-668).
        ItemParams::NumberMoment { value, form, label } => {
            if !words_in_anchors(item.anchors, value.words) {
                return Err(DropReason::AnchorRule);
            }
            if let Some(label) = label {
                label_ok(label, label_chars(row, "label"), tokens)?;
            }
            let params = EventParams::NumberMoment {
                value: quantity_of(tokens, *value)?,
                form: *form,
                label: label
                    .as_ref()
                    .map(|l| l.as_str().trim().to_owned())
                    .filter(|l| !l.is_empty()),
            };
            Ok((params, Vec::new()))
        }
        // P300 (D-667): the quote is the item's own words, inside one
        // sentence, as the person has them: never a text the model wrote.
        ItemParams::QuoteCard { quote } => {
            if *quote != item.anchors || !in_one_sentence(*quote, t) {
                return Err(DropReason::AnchorRule);
            }
            let text = quote_text(as_read(tokens, t, *quote).iter().map(String::as_str));
            if text.is_empty() {
                // The person hid every word of it.
                return Err(DropReason::ParamsMismatch);
            }
            Ok((EventParams::QuoteCard { text }, Vec::new()))
        }
        // P301 (D-667): a label a side; the numbers are read from the words,
        // both or neither. One alone is left out and the item kept: a
        // comparison without numbers is still a comparison.
        ItemParams::Versus {
            left,
            right,
            left_value,
            right_value,
        } => {
            let side = |label: &Label, name: &str| -> Result<String, DropReason> {
                label_ok(label, label_chars(row, name), tokens)?;
                let text = label.as_str().trim();
                if text.is_empty() {
                    return Err(DropReason::ParamsMismatch);
                }
                Ok(text.to_owned())
            };
            let (left, right) = (side(left, "left")?, side(right, "right")?);
            let (values, marks) = match (left_value, right_value) {
                (Some(a), Some(b)) => {
                    let inside = |value: &QuantityRef| words_in_anchors(item.anchors, value.words);
                    if !inside(a) || !inside(b) {
                        return Err(DropReason::AnchorRule);
                    }
                    // A bare number takes the other side's unit, as a change's two ends do (D-85).
                    let pair = inherit(quantity_of(tokens, *a)?, quantity_of(tokens, *b)?);
                    // The right side comes in as its number is said.
                    let mark = word_start(t, b.words.start).ok_or(DropReason::AnchorsOutOfRange)?;
                    (Some(pair), vec![mark])
                }
                (Some(_), None) | (None, Some(_)) | (None, None) => (None, Vec::new()),
            };
            let (left_value, right_value) = match values {
                Some((a, b)) => (Some(a), Some(b)),
                None => (None, None),
            };
            let params = EventParams::Versus {
                left,
                right,
                left_value,
                right_value,
            };
            Ok((params, marks))
        }
        // P317 (D-666): the term and its gloss, V-4 on each; a blank one is no
        // definition.
        ItemParams::DefinitionCard { term, gloss } => {
            let read = |label: &Label, name: &str| -> Result<String, DropReason> {
                label_ok(label, label_chars(row, name), tokens)?;
                let text = label.as_str().trim();
                if text.is_empty() {
                    return Err(DropReason::ParamsMismatch);
                }
                Ok(text.to_owned())
            };
            let params = EventParams::DefinitionCard {
                term: read(term, "term")?,
                gloss: read(gloss, "gloss")?,
            };
            Ok((params, Vec::new()))
        }
        // P318 (D-666): the steps are points as a list's rows are (2 to the
        // row's most, each at one of the anchors, V-4 on each label).
        ItemParams::StepTracker { steps } => {
            let (steps, marks) = points(item, row, (None, steps), tokens, t)?;
            Ok((EventParams::StepTracker { steps }, marks))
        }
        // P319 (D-666): the points as a list's rows are.
        ItemParams::Timeline { points: list } => {
            let (points, marks) = points(item, row, (None, list), tokens, t)?;
            Ok((EventParams::Timeline { points }, marks))
        }
        // P320 (D-666): the items as a list's rows are.
        ItemParams::Checklist { items } => {
            let (items, marks) = points(item, row, (None, items), tokens, t)?;
            Ok((EventParams::Checklist { items }, marks))
        }
        // P323 (D-684): the shape, one of the closed set; its span is the row's rule.
        ItemParams::ShapeFrame { shape } => {
            Ok((EventParams::ShapeFrame { shape: *shape }, Vec::new()))
        }
        // P324 (D-684): the word the wipe lands on is the item's own word; the wipe's time
        // is that word's start.
        ItemParams::Transition { at, kind } => {
            if !(item.anchors.start <= *at && *at < item.anchors.end) {
                return Err(DropReason::AnchorRule);
            }
            let start = word_start(t, *at).ok_or(DropReason::AnchorsOutOfRange)?;
            let wipe = EventParams::Transition {
                at: start,
                wipe: *kind,
            };
            Ok((wipe, vec![start]))
        }
        // P316 (F-1, D-685): the request, V-4 on its text (its length, no digit
        // the speaker did not say); a blank one is no request.
        // Entry 305 (known issue 10, the founder's Q8): a request over the row's
        // length is shortened at a word boundary (`cta_fitted`) and checked as
        // shortened; only one with nothing left that fits is dropped.
        ItemParams::EndCard { cta } => {
            let max = label_chars(row, "cta");
            let fitted = cta_fitted(cta.as_str(), max).ok_or(DropReason::LabelTooLong)?;
            let cta = &Label::new(fitted);
            label_ok(cta, max, tokens)?;
            let text = cta.as_str().trim();
            if text.is_empty() {
                return Err(DropReason::ParamsMismatch);
            }
            Ok((
                EventParams::EndCard {
                    cta: text.to_owned(),
                },
                Vec::new(),
            ))
        }
        // P321c (D-710, D-711): the moment's words are its anchors as the person
        // has them, inside one sentence; its keys two different words among them.
        ItemParams::KineticMoment { key, also } => moment(item, (*key, *also), tokens, t),
        // Catalog 2's kinds are resolved in `validate_params.rs`; none is sent here.
        ItemParams::Detected(_)
        | ItemParams::NumberReveal { .. }
        | ItemParams::ListReveal { .. }
        | ItemParams::FromTo { .. }
        | ItemParams::KeywordPop { .. }
        | ItemParams::Emphasis { .. }
        | ItemParams::PunchIn { .. }
        | ItemParams::IconPop { .. }
        | ItemParams::Emoji { .. }
        | ItemParams::HookTitle { .. } => Err(DropReason::ParamsMismatch),
    }
}

/// Whether `kind` is one of the eight cards (D-666).
fn is_card(kind: EventKind) -> bool {
    match kind {
        EventKind::ListBuilder
        | EventKind::NumberMoment
        | EventKind::QuoteCard
        | EventKind::Versus
        | EventKind::DefinitionCard
        | EventKind::StepTracker
        | EventKind::Timeline
        | EventKind::Checklist => true,
        EventKind::NumberReveal
        | EventKind::ListReveal
        | EventKind::FromTo
        | EventKind::KeywordPop
        | EventKind::Emphasis
        | EventKind::IconPop
        | EventKind::PunchIn
        | EventKind::Emoji
        | EventKind::HookTitle
        | EventKind::ShapeFrame
        | EventKind::Transition
        | EventKind::EndCard
        | EventKind::KineticMoment => false,
    }
}

/// P324 (D-684): a transition is not one of V-9's visuals, but none sweeps within
/// `DENSITY_WINDOW_MS` of a card's start, before it or after: that transition is dropped
/// (`Density`), whichever the plan names first, and the card is kept. A plan without a
/// transition (every plan of catalog 2) comes back as it is, with nothing dropped.
///
/// A rule of its own after `validate`, which is not edited (plan section 15.2): called
/// where `quotes_as_edited` is, before the text moment's rule (QT1: a transition kept
/// here gives way to a moment that is kept, `validate_moment::swept`).
pub fn wipes_kept(mut plan: ValidPlan) -> (ValidPlan, Vec<Dropped>) {
    let cards: Vec<u32> = plan
        .items()
        .iter()
        .filter(|item| is_card(item.kind))
        .map(|item| item.span.start.get())
        .collect();
    let crowded = |item: &ValidItem| {
        let at = item.span.start.get();
        item.kind == EventKind::Transition
            && cards
                .iter()
                .any(|card| at.abs_diff(*card) < DENSITY_WINDOW_MS)
    };
    let dropped: Vec<Dropped> = plan
        .items()
        .iter()
        .filter(|item| crowded(item))
        .map(|item| Dropped {
            kind: Some(item.kind),
            reason: DropReason::Density,
        })
        .collect();
    if !dropped.is_empty() {
        plan.retain_items(|item| !crowded(item));
    }
    (plan, dropped)
}

/// The marks that close a sentence or a clause: a quote on a card ends
/// without them.
const QUOTE_CLOSERS: [char; 7] = ['.', ',', ';', ':', '!', '?', '\u{2026}'];

/// A quote's text from its `words`, in order: joined by single spaces, a
/// hidden (empty) word left out, and without the punctuation that closes it.
pub fn quote_text<'a>(words: impl Iterator<Item = &'a str>) -> String {
    let said: Vec<&str> = words
        .flat_map(str::split_whitespace)
        .filter(|word| !word.is_empty())
        .collect();
    said.join(" ").trim_end_matches(QUOTE_CLOSERS).to_owned()
}

/// The words of `range` as `validate` can read them: a word no edit touched
/// is the transcript's own text; an edited word is its tokens (lower case,
/// its punctuation kept beside it); a hidden word is left out. A caller that
/// holds the edits themselves finishes the text with `quotes_as_edited`.
fn as_read(tokens: &[Token], t: &Transcript, range: WordRange) -> Vec<String> {
    let mut out = Vec::new();
    for index in range.start.get()..range.end.get() {
        let Some(word) = t.words.get(index as usize) else {
            continue;
        };
        let own: Vec<&Token> = tokens
            .iter()
            .filter(|token| token.word.get() == index)
            .collect();
        if own.is_empty() {
            continue;
        }
        let transcribed = offcut_text::tokenize(std::slice::from_ref(word), &BTreeMap::new());
        let untouched = transcribed.len() == own.len()
            && transcribed
                .iter()
                .zip(&own)
                .all(|(a, b)| a.kind == b.kind && a.text == b.text);
        if untouched {
            out.push(word.text.clone());
            continue;
        }
        let mut text = String::new();
        for token in own {
            let joins = token.kind == TokenKind::Punct || text.is_empty();
            if !joins {
                text.push(' ');
            }
            text.push_str(&token.text);
        }
        out.push(text);
    }
    out
}

/// V6.6b (P321c, D-710, D-711): a text moment's resolved params and marks.
/// Its anchors lie inside one sentence (else `AnchorRule`); `key` and `also`
/// are two different words among them (else `ParamsMismatch`). Each word
/// the person still shows is a word of the block: lower case, without the
/// marks that close or wrap it, its mark its start. A hidden word is left
/// out, and so is a moment whose key is hidden (`ParamsMismatch`) or that
/// shows fewer than 4 or more than 6 words (`AnchorRule`; 9 until P327d).
fn moment(
    item: &PlanItem,
    (key, also): (WordIdx, Option<WordIdx>),
    tokens: &[Token],
    t: &Transcript,
) -> Result<(EventParams, Vec<TimeMs>), DropReason> {
    if !in_one_sentence(item.anchors, t) {
        return Err(DropReason::AnchorRule);
    }
    let named: Vec<WordIdx> = std::iter::once(key).chain(also).collect();
    if also == Some(key)
        || !named
            .iter()
            .all(|&word| word_in_anchors(item.anchors, word))
    {
        return Err(DropReason::ParamsMismatch);
    }
    let (mut words, mut keys, mut marks) = (Vec::new(), Vec::new(), Vec::new());
    for index in item.anchors.start.get()..item.anchors.end.get() {
        let word = WordIdx::new(index);
        let one = WordRange {
            start: word,
            end: WordIdx::new(index.saturating_add(1)),
        };
        let shown: String = as_read(tokens, t, one)
            .concat()
            .trim_matches(|c: char| QUOTE_CLOSERS.contains(&c) || MOMENT_WRAPS.contains(&c))
            .to_lowercase();
        if shown.is_empty() {
            continue;
        }
        if named.contains(&word) {
            keys.push(u8::try_from(words.len()).map_err(|_| DropReason::AnchorRule)?);
        }
        marks.push(word_start(t, word).ok_or(DropReason::AnchorsOutOfRange)?);
        words.push(shown);
    }
    if keys.len() != named.len() {
        return Err(DropReason::ParamsMismatch);
    }
    let count = u32::try_from(words.len()).unwrap_or(u32::MAX);
    if !(MOMENT_MIN_WORDS..=MOMENT_MAX_WORDS).contains(&count) {
        return Err(DropReason::AnchorRule);
    }
    Ok((EventParams::KineticMoment { words, keys }, marks))
}

/// The marks that wrap a word of a moment (its quotes and brackets), left out
/// as the marks that close it are.
const MOMENT_WRAPS: [char; 8] = [
    '"', '\u{201C}', '\u{201D}', '\u{2018}', '\u{2019}', '(', ')', '\'',
];

/// `plan` with every quote's text read from the words as the person has
/// them: each word's edit in place of what was transcribed, exactly as
/// typed, a hidden word left out (D-667). `validate` reads the edits only as
/// lower-case tokens, so the worker calls this after it, with the same
/// transcript and edits; a plan without a quote comes back as it is.
pub fn quotes_as_edited(
    mut plan: ValidPlan,
    t: &Transcript,
    edits: &BTreeMap<WordIdx, String>,
) -> ValidPlan {
    for item in plan.items_mut() {
        let EventParams::QuoteCard { text } = &mut item.params else {
            continue;
        };
        let range = item.anchors.start.get()..item.anchors.end.get();
        let words = range.filter_map(|index| {
            let word = t.words.get(index as usize)?;
            let shown = edits.get(&WordIdx::new(index)).unwrap_or(&word.text);
            Some(shown.as_str())
        });
        let exact = quote_text(words);
        if !exact.is_empty() {
            *text = exact;
        }
    }
    plan
}

/// The longest text `row` takes in its label param `name`, in characters; 0
/// when it has no such param.
fn label_chars(row: &ItemSpec, name: &str) -> u32 {
    row.params
        .iter()
        .find_map(|param| match param.ty {
            ParamTy::Label { max_chars } if param.name == name => Some(max_chars),
            ParamTy::Label { .. }
            | ParamTy::QuantityRef
            | ParamTy::WordIdx
            | ParamTy::ListPoints { .. }
            | ParamTy::Enum(_)
            | ParamTy::Bool
            | ParamTy::WordRange
            | ParamTy::Index { .. } => None,
        })
        .unwrap_or(0)
}

/// The longest header and the longest label of a point that `row` takes, in
/// characters.
fn label_limits(row: &ItemSpec) -> (u32, u32) {
    let (mut header, mut label) = (0, 0);
    for param in row.params {
        match param.ty {
            ParamTy::Label { max_chars } if param.name == "header" => header = max_chars,
            ParamTy::ListPoints { label_chars, .. } => label = label_chars,
            ParamTy::Label { .. }
            | ParamTy::QuantityRef
            | ParamTy::WordIdx
            | ParamTy::Enum(_)
            | ParamTy::Bool
            | ParamTy::WordRange
            | ParamTy::Index { .. } => {}
        }
    }
    (header, label)
}

/// Entry 305: words a shortened request does not end on ("Subscribe and share it with a" → "Subscribe and share it").
const CTA_TAIL_WORDS: [&str; 17] = [
    "a", "an", "the", "and", "or", "but", "with", "to", "for", "of", "in", "on", "at", "your",
    "my", "our", "this",
];

/// Entry 305 (known issue 10): an end card's request that fits in
/// `max_chars`: itself when it fits; else its words from the start while they
/// fit, without a closing small word or mark; `None` when no word fits.
pub fn cta_fitted(text: &str, max_chars: u32) -> Option<String> {
    let text = text.trim();
    let max = usize::try_from(max_chars).unwrap_or(usize::MAX);
    if text.chars().count() <= max {
        return Some(text.to_owned());
    }
    let mut kept: Vec<&str> = Vec::new();
    let mut length = 0usize;
    for word in text.split_whitespace() {
        let more = word.chars().count() + usize::from(!kept.is_empty());
        if length + more > max {
            break;
        }
        length += more;
        kept.push(word);
    }
    while let Some(last) = kept.last() {
        let bare = last.trim_end_matches([',', ';', ':', '-', '–', '—']);
        if bare.is_empty() || CTA_TAIL_WORDS.contains(&bare.to_lowercase().as_str()) {
            kept.pop();
        } else {
            break;
        }
    }
    let fitted = kept.join(" ");
    let fitted = fitted.trim_end_matches([',', ';', ':', '-', '–', '—']);
    (!fitted.is_empty()).then(|| fitted.to_owned())
}

/// V-4 for one label: its length, in characters, and no digit the transcript
/// does not say.
fn label_ok(label: &Label, max_chars: u32, tokens: &[Token]) -> Result<(), DropReason> {
    let chars = u32::try_from(label.as_str().chars().count()).unwrap_or(u32::MAX);
    if chars > max_chars {
        return Err(DropReason::LabelTooLong);
    }
    if !label_digits_ok(label.as_str(), tokens) {
        return Err(DropReason::LabelDigits);
    }
    Ok(())
}

/// The points of a card that builds a row at a time (`ListBuilder`, and the
/// other kinds of points from their prompts), checked and resolved as
/// `ListReveal`'s are: from `MIN_POINTS` to the row's most (`ParamsMismatch`),
/// each pointing at one of the item's anchors (`AnchorRule`), every label and
/// the header inside its length and its digits (V-4), no label blank
/// (`ParamsMismatch`). Each point's time is its word's start, and the marks
/// are those times in order.
fn points(
    item: &PlanItem,
    row: &ItemSpec,
    (header, points): (Option<&Label>, &[ListPoint]),
    tokens: &[Token],
    t: &Transcript,
) -> Result<(Vec<ListItem>, Vec<TimeMs>), DropReason> {
    let most = usize::try_from(points_max(row)).unwrap_or(usize::MAX);
    if points.len() < MIN_POINTS || points.len() > most {
        return Err(DropReason::ParamsMismatch);
    }
    if !points
        .iter()
        .all(|point| word_in_anchors(item.anchors, point.at))
    {
        return Err(DropReason::AnchorRule);
    }
    let (header_chars, label_chars) = label_limits(row);
    if let Some(header) = header {
        label_ok(header, header_chars, tokens)?;
    }
    let mut list = Vec::with_capacity(points.len());
    for (ordinal, point) in (1u8..).zip(points) {
        label_ok(&point.label, label_chars, tokens)?;
        let text = point.label.as_str().trim();
        if text.is_empty() {
            return Err(DropReason::ParamsMismatch);
        }
        list.push(ListItem {
            ordinal,
            text: text.to_owned(),
            at: word_start(t, point.at).ok_or(DropReason::AnchorsOutOfRange)?,
        });
    }
    let marks = list.iter().map(|point| point.at).collect();
    Ok((list, marks))
}

#[cfg(test)]
mod tests {
    use offcut_text::{RawWord, normalize_transcript};
    use offcut_types::{EventId, EventKind, WordIdx, WordRange};
    use serde_json::json;

    use super::*;
    use crate::catalog::spec;

    #[test]
    fn a_plan_stamped_4_is_read_as_catalog_2_and_nothing_else_changes() {
        let mut stored = EditPlan::empty_rules(CATALOG_LOOK);
        stored.extras.post_caption = Some("as stored".to_owned());
        let admitted = admit(stored.clone());
        assert_eq!(admitted.catalog, CATALOG_VERSION);
        assert_eq!(
            admitted,
            EditPlan {
                catalog: CATALOG_VERSION,
                ..stored
            }
        );
    }

    #[test]
    fn every_other_stamp_comes_back_as_it_is() {
        for stamp in [0, 1, 2, 3, 5, 6, u32::MAX] {
            let plan = EditPlan::empty_rules(stamp);
            assert_eq!(admit(plan.clone()), plan, "{stamp}");
        }
    }

    fn item(kind: EventKind, params: serde_json::Value) -> PlanItem {
        let name = serde_json::to_value(kind).unwrap();
        PlanItem {
            id: EventId::new(1),
            kind,
            anchors: WordRange {
                start: WordIdx::new(0),
                end: WordIdx::new(4),
            },
            params: serde_json::from_value(json!({ "kind": name, "params": params })).unwrap(),
            confidence: None,
        }
    }

    /// A kind of catalog 4 without a row is not in this build yet: its arm
    /// says so. A kind's prompt gives it its row and its arm together, and it
    /// leaves this list by that (P298: `list_builder`; P299: `number_moment`; P300: `quote_card`; P301: `versus`; seven are left).
    #[test]
    fn each_kind_of_catalog_4_without_a_row_is_not_in_this_build_yet() {
        let words = ["Rent", "or", "buy", "today."];
        let raw = (0u32..)
            .zip(words)
            .map(|(i, text)| RawWord {
                text: text.to_owned(),
                start_ms: 500 + i * 400,
                end_ms: 800 + i * 400,
                confidence: 1.0,
            })
            .collect();
        let t = normalize_transcript(raw, "test");
        let row = spec(EventKind::Emoji).unwrap();
        let items = items_of_catalog_4();
        let without = items
            .iter()
            .filter(|item| spec_at(CATALOG_LOOK, item.kind).is_none());
        let mut left = 0;
        for item in without {
            left += 1;
            assert_eq!(
                params(item, row, &[], &t),
                Err(DropReason::NotInThisBuild),
                "{:?}",
                item.kind
            );
        }
        // P324: none is left. Every kind of catalog 4 has its row and its arm.
        assert_eq!(left, 0);
        assert!(
            items
                .iter()
                .all(|item| spec_at(CATALOG_LOOK, item.kind).is_some())
        );
    }

    #[test]
    fn a_rows_label_limits_are_read_from_its_params() {
        let row = spec_at(CATALOG_LOOK, EventKind::ListBuilder).unwrap();
        assert_eq!(label_limits(row), (24, 32));
        assert_eq!(points_max(row), 6);
        let number = spec_at(CATALOG_LOOK, EventKind::NumberMoment).unwrap();
        assert_eq!(label_chars(number, "label"), 24);
        assert_eq!(label_chars(number, "header"), 0, "no such param");
        let versus = spec_at(CATALOG_LOOK, EventKind::Versus).unwrap();
        assert_eq!(
            (label_chars(versus, "left"), label_chars(versus, "right")),
            (36, 36)
        );
        // A row without a header or points has neither limit.
        assert_eq!(label_limits(spec(EventKind::Emoji).unwrap()), (0, 0));
    }

    /// One item of each of catalog 4's own kinds, as a model writes them.
    fn items_of_catalog_4() -> [PlanItem; 11] {
        let words = json!({ "start": 0, "end": 2 });
        let point = json!({ "at": 1, "label": "rent" });
        [
            item(
                EventKind::ListBuilder,
                json!({ "header": "Two ways", "items": [point] }),
            ),
            item(
                EventKind::NumberMoment,
                json!({ "value": { "words": words }, "form": "count", "label": null }),
            ),
            item(EventKind::QuoteCard, json!({ "quote": words })),
            item(
                EventKind::Versus,
                json!({ "left": "rent", "right": "buy", "left_value": null, "right_value": null }),
            ),
            item(
                EventKind::DefinitionCard,
                json!({ "term": "rent", "gloss": "paying to stay" }),
            ),
            item(EventKind::StepTracker, json!({ "steps": [point] })),
            item(EventKind::Timeline, json!({ "points": [point] })),
            item(EventKind::Checklist, json!({ "items": [point] })),
            item(EventKind::ShapeFrame, json!({ "shape": "circle" })),
            item(
                EventKind::Transition,
                json!({ "at": 2, "kind": "circle_wipe" }),
            ),
            item(EventKind::EndCard, json!({ "cta": "Buy today" })),
        ]
    }

    #[test]
    fn a_kind_of_catalog_2_is_never_resolved_here() {
        let t = normalize_transcript(Vec::new(), "test");
        let row = spec(EventKind::KeywordPop).unwrap();
        let pop = item(EventKind::KeywordPop, json!({ "word": 1 }));
        assert_eq!(params(&pop, row, &[], &t), Err(DropReason::ParamsMismatch));
    }

    /// One item of each of catalog 2's kinds, as a model writes them.
    fn items_of_catalog_2() -> [PlanItem; 9] {
        let words = json!({ "start": 0, "end": 2 });
        [
            item(
                EventKind::NumberReveal,
                json!({ "value": { "words": words }, "label": null }),
            ),
            item(
                EventKind::ListReveal,
                json!({ "header": null, "items": [{ "at": 1, "label": "rent" }] }),
            ),
            item(
                EventKind::FromTo,
                json!({ "from": { "words": words }, "to": { "words": words }, "label": null }),
            ),
            item(EventKind::KeywordPop, json!({ "word": 1 })),
            item(
                EventKind::Emphasis,
                json!({ "word": 1, "treatment": "colour", "size": "normal" }),
            ),
            item(
                EventKind::PunchIn,
                json!({ "scale": "mild", "motion": "snap" }),
            ),
            item(EventKind::IconPop, json!({ "word": 1, "icon": "calendar" })),
            item(
                EventKind::Emoji,
                json!({ "word": 1, "emoji": "fire", "place": "under" }),
            ),
            item(EventKind::HookTitle, json!({ "accent": 0 })),
        ]
    }

    #[test]
    fn every_item_of_catalog_2_is_written_in_both_catalogs() {
        for item in &items_of_catalog_2() {
            assert!(written_in(CATALOG_VERSION, item), "{:?}", item.kind);
            assert!(written_in(CATALOG_LOOK, item), "{:?}", item.kind);
        }
    }

    #[test]
    fn an_item_of_a_kind_without_a_row_is_not_written_in_that_catalog() {
        for item in &items_of_catalog_4() {
            assert!(!written_in(CATALOG_VERSION, item), "{:?}", item.kind);
            // P293: catalog 4 has no row of its own yet. A kind's prompt changes its line.
            assert_eq!(
                written_in(CATALOG_LOOK, item),
                spec_at(CATALOG_LOOK, item.kind).is_some(),
                "{:?}",
                item.kind
            );
        }
    }

    /// What a build of before V6.6b could not read is left out at catalog 2
    /// wherever the new name sits: in the params of an old kind, in the
    /// detector's arm, or as an emoji's place.
    #[test]
    fn a_new_name_inside_an_item_of_an_old_kind_is_not_catalog_2_s() {
        let quote = items_of_catalog_4()
            .into_iter()
            .find(|item| item.kind == EventKind::QuoteCard)
            .unwrap();
        let old_kind_new_params = PlanItem {
            kind: EventKind::Emoji,
            ..quote.clone()
        };
        assert!(!written_in(CATALOG_VERSION, &old_kind_new_params));
        let new_kind_old_params = PlanItem {
            kind: EventKind::QuoteCard,
            ..item(EventKind::KeywordPop, json!({ "word": 1 }))
        };
        assert!(!written_in(CATALOG_VERSION, &new_kind_old_params));
        let detected_new = PlanItem {
            kind: EventKind::KeywordPop,
            params: ItemParams::Detected(EventParams::QuoteCard {
                text: "Rent or buy".to_owned(),
            }),
            ..quote
        };
        assert!(!written_in(CATALOG_VERSION, &detected_new));
        let big = item(
            EventKind::Emoji,
            json!({ "word": 1, "emoji": "fire", "place": "big" }),
        );
        assert!(!written_in(CATALOG_VERSION, &big));
        // Catalog 4's `emoji` row offers `big` (P310, D-679).
        assert!(written_in(CATALOG_LOOK, &big));
        let ItemParams::Emoji { word, emoji, place } = big.params.clone() else {
            panic!("an emoji item");
        };
        let detected_big = PlanItem {
            params: ItemParams::Detected(EventParams::Emoji { word, emoji, place }),
            ..big
        };
        assert!(!written_in(CATALOG_VERSION, &detected_big));
        assert!(written_in(CATALOG_LOOK, &detected_big));
    }

    /// P310: V-6's two readings of an emoji's place.
    #[test]
    fn a_big_emoji_is_in_catalog_4_s_row_only_and_claims_the_event_zone() {
        let emoji = |place| EventParams::Emoji {
            word: WordIdx::new(1),
            emoji: offcut_types::EmojiId::Fire,
            place,
        };
        let (Some(two), Some(four)) = (
            spec_at(CATALOG_VERSION, EventKind::Emoji),
            spec_at(CATALOG_LOOK, EventKind::Emoji),
        ) else {
            panic!("no emoji row");
        };
        for place in [EmojiPlace::Under, EmojiPlace::Beside] {
            assert!(place_in_row(two, &emoji(place)) && place_in_row(four, &emoji(place)));
            assert_eq!(zoned(two, &emoji(place)), *two);
            assert_eq!(zoned(four, &emoji(place)), *four);
        }
        assert!(!place_in_row(two, &emoji(EmojiPlace::Big)));
        assert!(place_in_row(four, &emoji(EmojiPlace::Big)));
        let big = zoned(four, &emoji(EmojiPlace::Big));
        assert_eq!(big.zone, EVENT_ZONE);
        assert_eq!(
            ItemSpec {
                zone: four.zone,
                ..big
            },
            *four
        );
        // An item that is no emoji is read by its own row, whatever the catalog.
        let pop = EventParams::KeywordPop {
            word: WordIdx::new(1),
        };
        for kind in [EventKind::KeywordPop, EventKind::IconPop] {
            let Some(row) = spec_at(CATALOG_VERSION, kind) else {
                panic!("no row");
            };
            assert!(place_in_row(row, &pop));
            assert_eq!(zoned(row, &pop), *row);
        }
    }

    /// As before V6.6b: the parse keeps an item whose params are another old
    /// kind's, or the detector's; `validate` drops it with its reason.
    #[test]
    fn an_item_of_old_names_only_is_catalog_2_s_whatever_it_mixes() {
        let mixed = PlanItem {
            kind: EventKind::Emoji,
            ..item(EventKind::KeywordPop, json!({ "word": 1 }))
        };
        assert!(written_in(CATALOG_VERSION, &mixed));
        let detected = PlanItem {
            params: ItemParams::Detected(EventParams::KeywordPop {
                word: WordIdx::new(1),
            }),
            ..mixed
        };
        assert!(written_in(CATALOG_VERSION, &detected));
    }
}
