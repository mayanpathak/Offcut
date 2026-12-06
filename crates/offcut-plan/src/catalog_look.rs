//! V6.6b (v6.6bimplementation D-663, DC-28): catalog 4, beside catalog 2.
//! `catalog()`, `spec()` and `CATALOG_VERSION` in `catalog.rs` are not
//! touched: every prompt, schema, snapshot and limit of catalog 2 stays as it
//! is. Catalog 4 is catalog 2's rows, read from `catalog()` itself (so a
//! change to catalog 2 cannot hide), followed by the rows of `LOOK_ROWS`.
//! The number 3 is skipped: prompt 3 is catalog 2's kinds with cuts (D-519).
//!
//! Today `LOOK_ROWS` is empty: catalog 4 holds catalog 2's nine kinds and
//! nothing else. A kind gets its row in the prompt that makes it drawable,
//! so the model is never offered a kind this build cannot draw (D-662).

use std::sync::OnceLock;

use offcut_types::EventKind;

use crate::catalog::{CATALOG_VERSION, ItemSpec, catalog, spec};

/// The catalog of the finished look (the flag `finished_look`).
pub const CATALOG_LOOK: u32 = 4;

/// The rows catalog 4 adds to catalog 2's, in code order (D-661's order).
const LOOK_ROWS: [ItemSpec; 0] = [];

static ROWS: OnceLock<Vec<ItemSpec>> = OnceLock::new();

/// Catalog 4: every row of `catalog()`, as it is, then `LOOK_ROWS`.
pub fn catalog_look() -> &'static [ItemSpec] {
    ROWS.get_or_init(|| catalog().iter().copied().chain(LOOK_ROWS).collect())
}

/// The number a catalog is read as: `CATALOG_LOOK` is itself, and every
/// other number is catalog 2, which is what a build without the look reads.
pub fn known_catalog(catalog: u32) -> u32 {
    if catalog == CATALOG_LOOK {
        CATALOG_LOOK
    } else {
        CATALOG_VERSION
    }
}

/// The rows of a catalog (`known_catalog`'s reading of its number).
pub fn rows_at(catalog: u32) -> &'static [ItemSpec] {
    if known_catalog(catalog) == CATALOG_LOOK {
        catalog_look()
    } else {
        self::catalog()
    }
}

/// The row of a kind in a catalog; `None` when that catalog does not hold it.
/// At catalog 2 this is `spec(kind)`, the same lookup as before V6.6b.
pub fn spec_at(catalog: u32, kind: EventKind) -> Option<&'static ItemSpec> {
    if known_catalog(catalog) == CATALOG_LOOK {
        catalog_look().iter().find(|row| row.kind == kind)
    } else {
        spec(kind)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use super::*;

    /// Every kind the types hold: catalog 2's nine, then V6.6b's eleven.
    const KINDS: [EventKind; 20] = [
        EventKind::NumberReveal,
        EventKind::ListReveal,
        EventKind::FromTo,
        EventKind::KeywordPop,
        EventKind::Emphasis,
        EventKind::PunchIn,
        EventKind::IconPop,
        EventKind::Emoji,
        EventKind::HookTitle,
        EventKind::ListBuilder,
        EventKind::NumberMoment,
        EventKind::QuoteCard,
        EventKind::Versus,
        EventKind::DefinitionCard,
        EventKind::StepTracker,
        EventKind::Timeline,
        EventKind::Checklist,
        EventKind::ShapeFrame,
        EventKind::Transition,
        EventKind::EndCard,
    ];

    #[test]
    fn the_numbers_are_2_and_4() {
        assert_eq!((CATALOG_VERSION, CATALOG_LOOK), (2, 4));
    }

    #[test]
    fn catalog_4_starts_with_every_row_of_catalog_2_as_it_is() {
        let (two, four) = (catalog(), catalog_look());
        assert!(four.len() >= two.len());
        for (old, new) in two.iter().zip(four) {
            assert_eq!(old, new, "{}", old.name);
        }
        assert_eq!(four.len(), two.len() + LOOK_ROWS.len());
    }

    #[test]
    fn a_row_s_kind_and_name_are_its_own_in_catalog_4() {
        let kinds: BTreeSet<EventKind> = catalog_look().iter().map(|row| row.kind).collect();
        let names: BTreeSet<&str> = catalog_look().iter().map(|row| row.name).collect();
        assert_eq!(kinds.len(), catalog_look().len());
        assert_eq!(names.len(), catalog_look().len());
    }

    #[test]
    fn at_catalog_2_a_row_is_spec_s_for_every_kind() {
        for kind in KINDS {
            assert_eq!(spec_at(CATALOG_VERSION, kind), spec(kind), "{kind:?}");
        }
        assert_eq!(rows_at(CATALOG_VERSION), catalog());
    }

    #[test]
    fn at_catalog_4_a_kind_has_a_row_only_when_catalog_4_lists_it() {
        for kind in KINDS {
            let listed = catalog_look().iter().find(|row| row.kind == kind);
            assert_eq!(spec_at(CATALOG_LOOK, kind), listed, "{kind:?}");
            // Catalog 2's kinds keep catalog 2's row until a prompt gives one its own.
            if let Some(old) = spec(kind) {
                assert_eq!(listed.map(|row| row.kind), Some(old.kind));
            }
        }
        assert_eq!(rows_at(CATALOG_LOOK), catalog_look());
    }

    /// P293: no kind of V6.6b is drawable yet, so none has a row. Each
    /// kind's prompt takes its name out of this list with its row.
    #[test]
    fn the_kinds_of_v6_6b_without_a_row_yet() {
        let without: Vec<EventKind> = KINDS
            .into_iter()
            .filter(|&kind| spec_at(CATALOG_LOOK, kind).is_none())
            .collect();
        assert_eq!(without, KINDS.get(9..).unwrap_or_default());
    }

    #[test]
    fn any_other_number_reads_as_catalog_2() {
        for other in [0, 1, 2, 3, 5, 6, u32::MAX] {
            assert_eq!(known_catalog(other), CATALOG_VERSION, "{other}");
            assert_eq!(rows_at(other), catalog(), "{other}");
            assert_eq!(
                spec_at(other, EventKind::Emoji),
                spec(EventKind::Emoji),
                "{other}"
            );
            assert_eq!(spec_at(other, EventKind::QuoteCard), None, "{other}");
        }
        assert_eq!(known_catalog(CATALOG_LOOK), CATALOG_LOOK);
    }
}
