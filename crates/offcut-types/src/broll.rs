//! B-roll of one clip: another picture shown full screen while the speaker
//! goes on talking (V6.8; v6.8implementation §6.1, D-845 to D-847, D-853,
//! D-854, D-880, DC-46, DC-56).
//!
//! A B-roll points at words, so it follows every cut (D-845). What it shows
//! is named by an `AssetRef`, which carries the size, the rotation and the
//! length: the render module needs no list of the person's clips. The label
//! and the origin stay in the page's own record and are in no edit.
//! `EditState` leaves its three members out of its JSON while they are empty,
//! so every stored record, hash and render-cache key stays as it was (DC-46,
//! the rule `look` and `sound` follow).

use serde::de::Error as _;
use serde::{Deserialize, Deserializer, Serialize};
use ts_rs::TS;

use crate::ids::WordIdx;
use crate::media::Rotation;
use crate::units::{DurMs, Px};

/// The digits of an id the page makes (D-853).
pub const BROLL_ID_DIGITS: usize = 16;

/// One B-roll of a clip's edit.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Broll {
    /// 16 lower-case hex digits, checked on read; the page makes them (D-853).
    #[serde(deserialize_with = "hex_id")]
    pub id: String,
    pub at: BrollAt,
    pub asset: AssetRef,
    pub fit: BrollFit,
    pub by: PlacedBy,
    /// Switched off by the person; left out while it is on (D-854).
    #[serde(default, skip_serializing_if = "is_on")]
    #[ts(optional, as = "Option<bool>")]
    pub off: bool,
}

/// Where a B-roll stands. A tag with one value today (D-845, DC-56).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum BrollAt {
    /// Half-open, as every range of words: `start` is included, `end` is not.
    Words { start: WordIdx, end: WordIdx },
}

/// The clip or the picture a B-roll shows.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct AssetRef {
    /// 16 lower-case hex digits, checked on read.
    #[serde(deserialize_with = "hex_id")]
    pub id: String,
    /// A picture, not a video.
    pub picture: bool,
    /// As shown: after its rotation.
    pub width: Px,
    /// As shown: after its rotation.
    pub height: Px,
    pub rotation: Rotation,
    /// 0 for a picture.
    pub duration: DurMs,
    /// Where in the clip the B-roll begins.
    pub start: DurMs,
}

/// How the B-roll's picture stands in the frame (D-846).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum BrollFit {
    /// Fills the frame, cropped from the centre.
    Cover,
    /// The whole picture, over its own blur.
    Whole,
}

/// Who placed a B-roll: §8 has its numbers for each.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum PlacedBy {
    Ai,
    Person,
}

/// A suggestion of the AI: the words, and what to search for. Never drawn (D-880).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct BrollIdea {
    pub at: BrollAt,
    pub search: String,
}

/// The serde skip of `off`: `false` is not written.
fn is_on(off: &bool) -> bool {
    !*off
}

/// An id as the page makes one: `BROLL_ID_DIGITS` lower-case hex digits.
fn hex_id<'de, D: Deserializer<'de>>(deserializer: D) -> Result<String, D::Error> {
    let id = String::deserialize(deserializer)?;
    let ok = id.len() == BROLL_ID_DIGITS
        && id
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b));
    if ok {
        Ok(id)
    } else {
        Err(D::Error::custom("an id is 16 lower-case hex digits"))
    }
}

impl<'de> Deserialize<'de> for BrollAt {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        #[serde(tag = "kind", rename_all = "snake_case")]
        enum Read {
            Words { start: WordIdx, end: WordIdx },
        }
        match Read::deserialize(deserializer)? {
            Read::Words { start, end } if start < end => Ok(BrollAt::Words { start, end }),
            Read::Words { .. } => Err(D::Error::custom(
                "a range of words ends after the word it starts with",
            )),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROW: &str = r#"{"id":"00ff00ff00ff00ff","at":{"kind":"words","start":4,"end":9},"asset":{"id":"0123456789abcdef","picture":false,"width":1080,"height":1920,"rotation":"r90","duration":6000,"start":700},"fit":"cover","by":"person"}"#;

    #[test]
    fn a_row_reads_and_writes_the_same_bytes_and_off_is_left_out_while_it_is_on() {
        let row: Broll = serde_json::from_str(ROW).unwrap();
        assert_eq!(serde_json::to_string(&row).unwrap(), ROW);
        let off = Broll { off: true, ..row };
        let json = serde_json::to_string(&off).unwrap();
        assert!(json.ends_with(r#","by":"person","off":true}"#), "{json}");
        assert_eq!(serde_json::from_str::<Broll>(&json).unwrap(), off);
    }

    #[test]
    fn an_id_that_is_not_16_lower_case_hex_digits_is_refused() {
        for bad in [
            "",
            "00ff",
            "00FF00FF00FF00FF",
            "00ff00ff00ff00fg",
            "00ff00ff00ff00ff0",
        ] {
            let row = ROW.replace("00ff00ff00ff00ff", bad);
            assert!(serde_json::from_str::<Broll>(&row).is_err(), "{bad}");
            let asset = ROW.replace("0123456789abcdef", bad);
            assert!(serde_json::from_str::<Broll>(&asset).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_range_that_holds_no_word_is_refused() {
        for (start, end, ok) in [(4, 5, true), (4, 4, false), (9, 4, false)] {
            let at = format!(r#"{{"kind":"words","start":{start},"end":{end}}}"#);
            assert_eq!(serde_json::from_str::<BrollAt>(&at).is_ok(), ok, "{at}");
        }
        // A kind this build does not know is refused, not guessed (D-845).
        assert!(serde_json::from_str::<BrollAt>(r#"{"kind":"source","at":4}"#).is_err());
    }

    #[test]
    fn the_typescript_tag_and_the_optional_member() {
        let cfg = ts_rs::Config::default();
        let at = BrollAt::decl(&cfg);
        assert!(at.contains(r#""kind": "words""#), "{at}");
        let row = Broll::decl(&cfg);
        assert!(row.contains("off?: boolean"), "{row}");
    }
}
