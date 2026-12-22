//! (V6.8) The stock search by hand (v6.8implementation §6.5, D-863, D-866):
//! what the page sends to `POST /broll/search`, and the clips it gets back.
//! The words are sent only when a person searches, or clicks a suggestion; the
//! server asks Pixabay and keeps no word of them (DC-52).

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The most characters a search may have.
pub const BROLL_QUERY_CHARS: usize = 40;
/// The most clips an answer holds.
pub const BROLL_MAX_RESULTS: usize = 12;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct BrollSearchRequest {
    /// Letters, digits, spaces, `-` and `'`; at most 40 characters.
    pub query: String,
}

/// One clip: the file the server chose for it, as Pixabay describes it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct StockClip {
    pub id: u32,
    pub duration_ms: u32,
    pub width: u32,
    pub height: u32,
    /// Approximate: the page counts what it receives.
    pub bytes: u32,
    /// Shown only while the results are (D-864).
    pub thumb_url: String,
    pub video_url: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(deny_unknown_fields)]
pub struct BrollSearchResponse {
    pub results: Vec<StockClip>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_request_and_the_answer_as_the_page_writes_and_reads_them() {
        let json = r#"{"query":"city at night"}"#;
        let request: BrollSearchRequest = serde_json::from_str(json).unwrap();
        assert_eq!(serde_json::to_string(&request).unwrap(), json);
        assert!(
            serde_json::from_str::<BrollSearchRequest>(r#"{"query":"a","page":2}"#).is_err(),
            "nothing else is taken"
        );
        let json = r#"{"results":[{"id":1,"duration_ms":12000,"width":1920,"height":1080,"bytes":9,"thumb_url":"t","video_url":"v"}]}"#;
        let answer: BrollSearchResponse = serde_json::from_str(json).unwrap();
        assert_eq!(serde_json::to_string(&answer).unwrap(), json);
    }
}
