//! V6.8 (v6.8implementation §6.3): what the page asks about the B-roll and
//! the join zoom. `scene_api.rs` is at its line limit and only gains the lines
//! that call in here; it gave up one function, moved unchanged (plan §6.3).

use offcut_types::EditState;

/// `EditState`'s default for `highlight_numbers`, read from its one home.
pub(crate) fn highlighted() -> bool {
    EditState::default().highlight_numbers
}
