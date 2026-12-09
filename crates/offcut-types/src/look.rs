//! The Look settings of one clip (V6.6b; v6.6bimplementation D-673, DC-29):
//! the finished look's per-clip switches. `progress_bar` is the person's
//! (F-2: off unless they ask, and then remembered); `reveal` is on for every
//! new clip of a build with the `finished_look` flag; `glass` is off unless a
//! clip's look turns it on (CP 1: the founder chose the solid panel in both
//! blind pairs, so a card is solid by default).
//!
//! `Look::none()` is the look of before V6.6b: nothing of this release is
//! drawn. `EditState` leaves the field out of its JSON when it is `none()`,
//! so every stored record, hash and render-cache key stays as it was (DC-29,
//! the rule `enhance` follows, DC-16). A later field joins with
//! `#[serde(default)]`, so a record of an earlier build still reads.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
pub struct Look {
    /// The thin bar that fills as the short plays (F-2).
    pub progress_bar: bool,
    /// The opening blur-zoom of the first frames (F-6).
    pub reveal: bool,
    /// Frosted glass behind the cards, where the device can draw it.
    pub glass: bool,
}

impl Look {
    /// The look of before V6.6b: every switch off.
    pub const fn none() -> Look {
        Look {
            progress_bar: false,
            reveal: false,
            glass: false,
        }
    }

    /// True when this is `none()`; `EditState` then leaves the field out.
    pub fn is_none(&self) -> bool {
        *self == Look::none()
    }

    /// A new clip's settings on a build with the flag: the reveal on, the
    /// progress bar as the person last left it (F-2), the glass off (CP 1:
    /// a card's panel is solid unless the clip's look asks for glass).
    pub const fn defaults(progress_bar: bool) -> Look {
        Look {
            progress_bar,
            reveal: true,
            glass: false,
        }
    }
}

impl Default for Look {
    fn default() -> Self {
        Look::none()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::edit::EditState;

    #[test]
    fn none_is_every_switch_off() {
        let none = Look::none();
        assert_eq!(
            (none.progress_bar, none.reveal, none.glass),
            (false, false, false)
        );
        assert!(none.is_none());
        assert_eq!(Look::default(), none);
    }

    #[test]
    fn defaults_sets_the_reveal_and_leaves_the_glass_off() {
        // CP 1 (2026-12-07): solid in both blind pairs, so glass is not a default.
        let plain = Look::defaults(false);
        assert_eq!(
            (plain.progress_bar, plain.reveal, plain.glass),
            (false, true, false)
        );
        let with_bar = Look::defaults(true);
        assert_eq!(
            (with_bar.progress_bar, with_bar.reveal, with_bar.glass),
            (true, true, false)
        );
        assert!(!plain.is_none());
        assert!(!with_bar.is_none());
    }

    #[test]
    fn each_switch_alone_is_not_none() {
        for look in [
            Look {
                progress_bar: true,
                ..Look::none()
            },
            Look {
                reveal: true,
                ..Look::none()
            },
            Look {
                glass: true,
                ..Look::none()
            },
        ] {
            assert!(!look.is_none(), "{look:?}");
        }
    }

    #[test]
    fn look_serializes_with_snake_case_names() {
        let look = Look {
            progress_bar: true,
            reveal: true,
            glass: true,
        };
        let json = serde_json::to_string(&look).unwrap();
        assert_eq!(json, r#"{"progress_bar":true,"reveal":true,"glass":true}"#);
        assert_eq!(serde_json::from_str::<Look>(&json).unwrap(), look);
    }

    #[test]
    fn none_is_left_out_of_the_edit_json() {
        // DC-29: an edit without a look is written as V6.5.1 wrote it.
        let before = serde_json::to_string(&EditState::default()).unwrap();
        assert!(!before.contains("look"), "{before}");
        let state = EditState {
            look: Look::none(),
            ..EditState::default()
        };
        assert_eq!(serde_json::to_string(&state).unwrap(), before);
    }

    #[test]
    fn a_record_without_the_field_reads_none() {
        // Every record V6.5.1 and earlier wrote.
        let stored = serde_json::to_string(&EditState::default()).unwrap();
        let read: EditState = serde_json::from_str(&stored).unwrap();
        assert_eq!(read.look, Look::none());
        assert_eq!(read, EditState::default());
    }

    #[test]
    fn a_look_is_written_and_read_back() {
        let state = EditState {
            look: Look {
                progress_bar: false,
                reveal: true,
                glass: true,
            },
            ..EditState::default()
        };
        let json = serde_json::to_string(&state).unwrap();
        assert!(
            json.contains(r#""look":{"progress_bar":false,"reveal":true,"glass":true}"#),
            "{json}"
        );
        assert_eq!(serde_json::from_str::<EditState>(&json).unwrap(), state);
    }

    #[test]
    fn a_later_field_is_read_past() {
        // A later release appends a switch; this build reads such a record
        // without it (no `deny_unknown_fields`).
        let later = r#"{"progress_bar":true,"reveal":true,"glass":true,"sparkle":true}"#;
        let read: Look = serde_json::from_str(later).unwrap();
        assert_eq!(
            read,
            Look {
                progress_bar: true,
                reveal: true,
                glass: true,
            }
        );
    }
}
