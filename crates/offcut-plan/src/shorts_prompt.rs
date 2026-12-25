//! (V6.4) What the Director's model is told and must answer with (TS §45.4,
//! v6.4implementation §8.2): the system prompt, the user message built from
//! a `ShortsRequest`, and the output schema. Snapshot-tested by
//! `SHORTS_PROMPT_VERSION` (`tests/shorts_prompt_snapshot.rs`): a change to
//! any of the three needs a new version and new snapshot files. Behind the
//! feature `prompt`, so the render bundle carries none of it (D-122).

use std::fmt::Write as _;

use offcut_types::{MAX_DIRECTOR_PARTS, MAX_SHORT_DURATION, MIN_SHORT_DURATION, ShortsRequest};
use serde_json::{Value, json};

use crate::shorts::SHORT_TITLE_MAX_CHARS;

/// The version of the Director's prompt and schema (§8.2).
pub const SHORTS_PROMPT_VERSION: u32 = 2;

/// The duration the prompt aims at, in seconds (§8.2, TS §45.4 rule 2;
/// D-608 (b): was 30-60; 45-60 after QT4's second iteration).
const AIM_SECONDS: (u32, u32) = (45, 60);
/// The number of shorts the prompt asks for at most (D-573: 5-10).
const MOST_SHORTS: u32 = 10;
/// The fewest it asks for.
const FEWEST_SHORTS: u32 = 5;

pub(crate) const PREAMBLE: &str = "\
You choose the moments of a long talking video that make good short videos \
for social media. You read its transcript, sentence by sentence, and you \
answer with a list of shorts. Each short is made of whole sentences of the \
video, in the order a viewer will hear them.";

const TRANSCRIPT_FORMAT: &str = "\
The transcript arrives as plain text. Its first line is DURATION and the \
length of the video as minutes and seconds, and its second line is WANT and \
how many shorts are wanted. Then each sentence has one line: its index in \
square brackets; in parentheses its start in the video (minutes:seconds), \
its length in seconds, its energy (how much louder it was said than the \
speaker's average sentence, in standard deviations) and the pause before it \
in seconds; then its text, as the speaker said it.";

pub(crate) const STYLES: &str = "\
Styles: hook (a striking claim or question), story (something that \
happened), listicle (a list of points), explainer (how or why something \
works), quote (one strong line with its context), reaction (the speaker's \
take on something), trivia (a surprising fact).";

pub(crate) const ROLES: &str = "\
Roles of a part: hook (the opening that makes a viewer stay), setup (the \
context), body (the point itself), payoff (the answer, the result or the \
punchline), cta (an ask to the viewer; use it rarely).";

/// The content rules (TS §45.4) and the lessons of V6.3's measured runs (§8.2).
pub(crate) fn rules() -> Vec<String> {
    let (min_s, max_s) = (
        MIN_SHORT_DURATION.get() / 1000,
        MAX_SHORT_DURATION.get() / 1000,
    );
    let (aim_lo, aim_hi) = AIM_SECONDS;
    vec![
        "Choose moments that stand alone for a viewer who never saw the video. A short opens with a hook in its first sentence, delivers one idea, and ends on a payoff. Do not end on a setup.".to_owned(),
        format!("Prefer whole thoughts over a fixed length. Aim for {aim_lo} to {aim_hi} seconds, and end where the speaker finishes the thought; never under {min_s} or over {max_s} seconds in all. A short under 30 seconds rarely holds a whole thought: take in the setup before the point and the payoff after it."),
        format!("A short may join up to {MAX_DIRECTOR_PARTS} runs of sentences from anywhere in the video when that makes one complete point: a claim from minute 3 with its proof from minute 8. Do not join sentences whose meaning changes when moved. Do not create a claim the speaker did not make."),
        "A hook may be moved to the front only if it still means the same out of its place.".to_owned(),
        "A short starts on a sentence that makes sense without the one before it: no opener such as \"So\", \"And that's why\" or \"Because of that\", unless a stronger sentence is moved first as the hook.".to_owned(),
        "The last sentence completes the thought: no question left open, no \"first\" without its \"second\".".to_owned(),
        "Vary the styles. Do not use a sentence in two shorts.".to_owned(),
        format!("Give each short a title of at most {SHORT_TITLE_MAX_CHARS} characters, in the speaker's words or close to them, with no number the speaker did not say, and a reason (why) of one sentence a person can read."),
        "Skip intros, sponsor reads, \"like and subscribe\", and passages that lean on something shown on screen that the words do not explain.".to_owned(),
        format!("Return the {FEWEST_SHORTS} to {MOST_SHORTS} best shorts, best first, as many as WANT asks when the video has them; fewer good ones are better than weak ones."),
        "A part is written {\"start\": first sentence index, \"end\": the index after its last sentence, \"role\": its role}; its sentences are consecutive. Parts are listed in play order and never share a sentence.".to_owned(),
        "Return JSON matching the schema; no prose.".to_owned(),
    ]
}

/// The system prompt: what the task is, how the transcript reads, the styles
/// and roles, and the rules.
pub fn shorts_system_prompt() -> String {
    let mut out = String::new();
    let _ = writeln!(
        out,
        "{PREAMBLE}\n\n{TRANSCRIPT_FORMAT}\n\n{STYLES}\n\n{ROLES}"
    );
    out.push_str("\nRules:\n");
    for rule in rules() {
        let _ = writeln!(out, "- {rule}");
    }
    out
}

/// `ms` as minutes:seconds.
pub(crate) fn clock(ms: u32) -> String {
    let s = ms / 1000;
    format!("{}:{:02}", s / 60, s % 60)
}

/// `ms` as seconds with one decimal.
pub(crate) fn seconds(ms: u32) -> String {
    format!("{}.{}", ms / 1000, (ms % 1000) / 100)
}

/// The user message: the request as the transcript format describes it,
/// one line per sentence, `[i] (mm:ss, 4.2 s, energy +1.3, pause 0.8 s) text`.
pub fn shorts_user_message(r: &ShortsRequest) -> String {
    let mut out = String::new();
    let _ = writeln!(out, "DURATION {}", clock(r.duration.get()));
    let _ = writeln!(out, "WANT {}", r.want);
    for (i, s) in r.sentences.iter().enumerate() {
        let len = s.end.get().saturating_sub(s.start.get());
        let _ = writeln!(
            out,
            "[{i}] ({}, {} s, energy {:+.1}, pause {} s) {}",
            clock(s.start.get()),
            seconds(len),
            s.energy_z,
            seconds(s.pause_before.get()),
            s.text
        );
    }
    out
}

/// The output schema: `{ "shorts": [ { "title", "style", "why", "parts":
/// [ { "start", "end", "role" } ] } ] }` with sentence indexes. No `format`
/// or `source`: the server sets them (TS §40.7).
pub fn shorts_output_schema() -> Value {
    json!({
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "Shorts",
        "type": "object",
        "additionalProperties": false,
        "required": ["shorts"],
        "properties": {
            "shorts": {
                "type": "array",
                "maxItems": MOST_SHORTS,
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["title", "style", "why", "parts"],
                    "properties": {
                        "title": { "type": "string", "maxLength": SHORT_TITLE_MAX_CHARS },
                        "style": {
                            "enum": ["hook", "story", "listicle", "explainer", "quote", "reaction", "trivia"]
                        },
                        "why": { "type": "string" },
                        "parts": {
                            "type": "array",
                            "minItems": 1,
                            "maxItems": MAX_DIRECTOR_PARTS,
                            "items": {
                                "type": "object",
                                "additionalProperties": false,
                                "required": ["start", "end", "role"],
                                "properties": {
                                    "start": { "type": "integer", "minimum": 0 },
                                    "end": { "type": "integer", "minimum": 1 },
                                    "role": { "enum": ["hook", "setup", "body", "payoff", "cta"] }
                                }
                            }
                        }
                    }
                }
            }
        }
    })
}
