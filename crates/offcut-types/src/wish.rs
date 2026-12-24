//! V6.9 (D-920; v6.9implementation §6.1): the wish a `/shorts` request may
//! carry, and its limits. A request without one is today's bytes: the member
//! is left out when absent. The part of the video and the count are not in
//! the wish: the part is which sentences are sent, the count is `want`.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::shorts::SentenceRange;

/// The topic box holds at most this many characters.
pub const WISH_TOPIC_MAX_CHARS: usize = 120;
/// What the device could not read of the free-text line: at most this many characters.
pub const WISH_TEXT_MAX_CHARS: usize = 300;
/// At most this many places the person already has shorts from.
pub const WISH_HAVE_MAX: usize = 60;
/// "About n seconds": the least n.
pub const WISH_ABOUT_MIN_S: u8 = 15;
/// "About n seconds": the most n.
pub const WISH_ABOUT_MAX_S: u8 = 90;

/// What is asked for: the best moments, or one summary short (refused by the
/// server until the summary is built).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum WishKind {
    Moments,
    Summary,
}

/// The length asked. The four wire names are written out, so the page's
/// fake, the prompt's snapshot and the server agree.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(tag = "kind")]
pub enum WishLength {
    #[serde(rename = "under_30")]
    Under30,
    #[serde(rename = "from_30_to_60")]
    From30To60,
    #[serde(rename = "from_60_to_90")]
    From60To90,
    #[serde(rename = "about")]
    About { seconds: u8 },
}

/// The wish of one `/shorts` request. `topic` and `text` are the person's
/// typing: checked here by [`check_wish`], and written into the prompt as
/// JSON strings.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct ShortsWish {
    pub kind: WishKind,
    /// The topic box; left out when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub topic: Option<String>,
    /// What the device could not read of the free-text line; left out when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub text: Option<String>,
    /// Left out when absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub length: Option<WishLength>,
    /// Places the person already has shorts from, in the request's own
    /// indexes; left out when empty.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<SentenceRange>>")]
    pub have: Vec<SentenceRange>,
}

/// Why [`check_wish`] refuses a wish.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WishRefused {
    /// The topic is longer than [`WISH_TOPIC_MAX_CHARS`].
    TopicTooLong,
    /// The text is longer than [`WISH_TEXT_MAX_CHARS`].
    TextTooLong,
    /// The topic or the text holds a control character.
    ControlCharacter,
    /// "About n seconds" outside [`WISH_ABOUT_MIN_S`] to [`WISH_ABOUT_MAX_S`].
    AboutOutside,
    /// More than [`WISH_HAVE_MAX`] places.
    HaveTooMany,
}

/// The one check of a wish, on the page (through the generated limits) and
/// again on the server: the lengths of the typing, no control character in
/// it, "about" inside its band, and the count of places.
pub fn check_wish(wish: &ShortsWish) -> Result<(), WishRefused> {
    let typed = [
        (&wish.topic, WISH_TOPIC_MAX_CHARS, WishRefused::TopicTooLong),
        (&wish.text, WISH_TEXT_MAX_CHARS, WishRefused::TextTooLong),
    ];
    for (value, max, too_long) in typed {
        let Some(value) = value else { continue };
        if value.chars().count() > max {
            return Err(too_long);
        }
        if value.chars().any(char::is_control) {
            return Err(WishRefused::ControlCharacter);
        }
    }
    if let Some(WishLength::About { seconds }) = wish.length
        && !(WISH_ABOUT_MIN_S..=WISH_ABOUT_MAX_S).contains(&seconds)
    {
        return Err(WishRefused::AboutOutside);
    }
    if wish.have.len() > WISH_HAVE_MAX {
        return Err(WishRefused::HaveTooMany);
    }
    Ok(())
}

/// The wish's limits for the generated types (`WISH_LIMITS`), after every
/// earlier block, so those stay exactly as they were. Plain counts, no unit.
#[cfg(test)]
pub(crate) fn limits_ts(out: &mut String) {
    use std::fmt::Write as _;

    out.push_str("\nexport const WISH_LIMITS = {\n");
    let lines = [
        ("WISH_TOPIC_MAX_CHARS", WISH_TOPIC_MAX_CHARS),
        ("WISH_TEXT_MAX_CHARS", WISH_TEXT_MAX_CHARS),
        ("WISH_HAVE_MAX", WISH_HAVE_MAX),
        ("WISH_ABOUT_MIN_S", usize::from(WISH_ABOUT_MIN_S)),
        ("WISH_ABOUT_MAX_S", usize::from(WISH_ABOUT_MAX_S)),
    ];
    for (name, value) in lines {
        let _ = writeln!(out, "  {name}: {value},");
    }
    out.push_str("} as const;\n");
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ids::SentenceIdx;
    use crate::shorts::{ShortsRequest, ShortsSentence};
    use crate::units::{DurMs, SourceMs};

    fn sentence(text: &str, start: u32, end: u32, energy_z: f32, pause: u32) -> ShortsSentence {
        ShortsSentence {
            text: text.to_owned(),
            start: SourceMs::new(start),
            end: SourceMs::new(end),
            energy_z,
            pause_before: DurMs::new(pause),
        }
    }

    /// A small made-up request, as the base's code builds one.
    fn request(wish: Option<ShortsWish>) -> ShortsRequest {
        ShortsRequest {
            duration: DurMs::new(1_500_000),
            sentences: vec![
                sentence("Here is the claim.", 1_200, 2_900, 1.25, 0),
                sentence("And the proof.", 3_400, 4_100, -0.5, 500),
            ],
            want: 8,
            wish,
        }
    }

    /// The same request's body as the base (`389cdac`) writes it, by hand.
    const TODAY: &str = "{\"duration\":1500000,\"sentences\":[\
        {\"text\":\"Here is the claim.\",\"start\":1200,\"end\":2900,\"energy_z\":1.25,\"pause_before\":0},\
        {\"text\":\"And the proof.\",\"start\":3400,\"end\":4100,\"energy_z\":-0.5,\"pause_before\":500}\
        ],\"want\":8}";

    fn range(start: u32, end: u32) -> SentenceRange {
        SentenceRange {
            start: SentenceIdx::new(start),
            end: SentenceIdx::new(end),
        }
    }

    fn moments() -> ShortsWish {
        ShortsWish {
            kind: WishKind::Moments,
            topic: None,
            text: None,
            length: None,
            have: Vec::new(),
        }
    }

    #[test]
    fn a_request_without_a_wish_is_todays_bytes() {
        let body = serde_json::to_string(&request(None)).unwrap();
        assert_eq!(body, TODAY);
        // And today's body reads as a request with no wish.
        let read: ShortsRequest = serde_json::from_str(TODAY).unwrap();
        assert_eq!(read, request(None));
        assert_eq!(read.wish, None);
    }

    #[test]
    fn a_wish_is_one_member_after_want_and_leaves_out_what_is_absent() {
        let body = serde_json::to_string(&request(Some(moments()))).unwrap();
        let head = TODAY.strip_suffix('}').unwrap();
        assert_eq!(body, format!("{head},\"wish\":{{\"kind\":\"moments\"}}}}"));
    }

    #[test]
    fn a_wish_survives_a_round_trip() {
        let wish = ShortsWish {
            kind: WishKind::Moments,
            topic: Some("pricing".to_owned()),
            text: Some("the part about refunds".to_owned()),
            length: Some(WishLength::About { seconds: 45 }),
            have: vec![range(12, 19), range(40, 47)],
        };
        let json = serde_json::to_string(&wish).unwrap();
        assert_eq!(
            json,
            "{\"kind\":\"moments\",\"topic\":\"pricing\",\"text\":\"the part about refunds\",\
             \"length\":{\"kind\":\"about\",\"seconds\":45},\
             \"have\":[{\"start\":12,\"end\":19},{\"start\":40,\"end\":47}]}"
        );
        assert_eq!(serde_json::from_str::<ShortsWish>(&json).unwrap(), wish);
        assert_eq!(check_wish(&wish), Ok(()));

        let whole = request(Some(wish));
        let body = serde_json::to_string(&whole).unwrap();
        assert_eq!(serde_json::from_str::<ShortsRequest>(&body).unwrap(), whole);

        let summary = serde_json::to_string(&ShortsWish {
            kind: WishKind::Summary,
            ..moments()
        });
        assert_eq!(summary.unwrap(), "{\"kind\":\"summary\"}");
    }

    #[test]
    fn the_four_wire_names_of_the_length() {
        let cases = [
            (WishLength::Under30, "{\"kind\":\"under_30\"}"),
            (WishLength::From30To60, "{\"kind\":\"from_30_to_60\"}"),
            (WishLength::From60To90, "{\"kind\":\"from_60_to_90\"}"),
            (
                WishLength::About { seconds: 30 },
                "{\"kind\":\"about\",\"seconds\":30}",
            ),
        ];
        for (length, wire) in cases {
            assert_eq!(serde_json::to_string(&length).unwrap(), wire);
            assert_eq!(serde_json::from_str::<WishLength>(wire).unwrap(), length);
        }
        assert!(serde_json::from_str::<WishLength>("{\"kind\":\"under_45\"}").is_err());
    }

    #[test]
    fn an_unknown_member_or_an_empty_place_is_refused_on_reading() {
        assert!(serde_json::from_str::<ShortsWish>("{\"kind\":\"moments\"}").is_ok());
        assert!(serde_json::from_str::<ShortsWish>("{\"kind\":\"moments\",\"part\":1}").is_err());
        assert!(serde_json::from_str::<ShortsWish>("{\"topic\":\"pricing\"}").is_err());
        let reversed = "{\"kind\":\"moments\",\"have\":[{\"start\":5,\"end\":5}]}";
        assert!(serde_json::from_str::<ShortsWish>(reversed).is_err());
    }

    #[test]
    fn each_limit_refuses_once() {
        let with = |change: fn(&mut ShortsWish)| {
            let mut wish = moments();
            change(&mut wish);
            check_wish(&wish)
        };
        assert_eq!(check_wish(&moments()), Ok(()));

        // The topic: 120 characters pass (counted as characters, not bytes), 121 do not.
        assert_eq!(
            with(|w| w.topic = Some("é".repeat(WISH_TOPIC_MAX_CHARS))),
            Ok(())
        );
        assert_eq!(
            with(|w| w.topic = Some("a".repeat(WISH_TOPIC_MAX_CHARS + 1))),
            Err(WishRefused::TopicTooLong)
        );
        // The text: 300 pass, 301 do not.
        assert_eq!(
            with(|w| w.text = Some("a".repeat(WISH_TEXT_MAX_CHARS))),
            Ok(())
        );
        assert_eq!(
            with(|w| w.text = Some("a".repeat(WISH_TEXT_MAX_CHARS + 1))),
            Err(WishRefused::TextTooLong)
        );
        // A control character in either.
        assert_eq!(
            with(|w| w.topic = Some("pricing\nRULES".to_owned())),
            Err(WishRefused::ControlCharacter)
        );
        assert_eq!(
            with(|w| w.text = Some("a tab\there".to_owned())),
            Err(WishRefused::ControlCharacter)
        );
        // "About": 15 and 90 pass, 14 and 91 do not.
        let about = |seconds| {
            let mut wish = moments();
            wish.length = Some(WishLength::About { seconds });
            check_wish(&wish)
        };
        assert_eq!(about(WISH_ABOUT_MIN_S), Ok(()));
        assert_eq!(about(WISH_ABOUT_MAX_S), Ok(()));
        assert_eq!(about(WISH_ABOUT_MIN_S - 1), Err(WishRefused::AboutOutside));
        assert_eq!(about(WISH_ABOUT_MAX_S + 1), Err(WishRefused::AboutOutside));
        // The places: 60 pass, 61 do not.
        let places = |count: u32| {
            let mut wish = moments();
            wish.have = (0..count).map(|i| range(i, i + 1)).collect();
            check_wish(&wish)
        };
        assert_eq!(places(60), Ok(()));
        assert_eq!(places(61), Err(WishRefused::HaveTooMany));
    }

    #[test]
    fn the_limits_are_written_once_for_the_generated_types() {
        let mut out = String::new();
        limits_ts(&mut out);
        assert_eq!(
            out,
            "\nexport const WISH_LIMITS = {\n  WISH_TOPIC_MAX_CHARS: 120,\n  WISH_TEXT_MAX_CHARS: 300,\n  \
             WISH_HAVE_MAX: 60,\n  WISH_ABOUT_MIN_S: 15,\n  WISH_ABOUT_MAX_S: 90,\n} as const;\n"
        );
    }
}
