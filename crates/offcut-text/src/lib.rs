//! The text of a transcript: tokens, sentences, and the numbers that were
//! spoken, read and written. Nothing here decides what becomes a visual
//! event, and a `Transcript` is never changed once it is built.

mod cardinals;
pub mod normalize;
pub mod numbers;
// V6.3 (P225, TS §44.4): a short's transcript.
pub mod rebase;
pub mod sentences;
pub mod tokenize;
pub mod units_lex;

pub use normalize::{RawWord, normalize_transcript};
pub use numbers::{format_quantity, parse_quantity};
pub use rebase::rebase_transcript;
pub use sentences::{SENTENCE_GAP, SENTENCE_MAX_WORDS, segment_sentences};
pub use tokenize::{Token, TokenKind, tokenize};
