//! [ONLY] The limits `validate` applies (v4implementation D-165): per kind,
//! read from the catalog, and the cut and chapter limits of TS §40.4, which
//! nothing reads until V6.3 and V6.6.

use std::collections::BTreeMap;

use offcut_types::{DurMs, EventKind};

use crate::catalog::{ParamTy, catalog};
// V6.6b (P293, D-664): the config says which catalog a plan is validated against.
use crate::catalog::CATALOG_VERSION;
use crate::catalog_look::{known_catalog, rows_at};

/// V6.6b (D-685): how long a short's end card holds its last frame, appended
/// to the map by `timemap::with_end_hold`. Assumption, read at CP 3.
pub const END_CARD_DUR: DurMs = DurMs::new(2_500);

/// The limits of one kind.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct KindLimits {
    pub max_per_clip: u8,
    /// The least time from the end of a kept item to the start of the next of its kind.
    pub min_gap: DurMs,
    /// The longest label of the kind (a list point's label too), in characters; 0 when it has none.
    pub label_chars: u32,
    /// The longest header (ListReveal), in characters; 0 when it has none.
    pub header_chars: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PlanConfig {
    pub per_kind: BTreeMap<EventKind, KindLimits>,
    /// A shortened pause keeps at least this much (V6.3).
    pub min_keep_gap: DurMs,
    /// At most this share of the clip is removed, in thousandths (V6.3).
    pub max_cut_share_permille: u32,
    /// At most this many chapters (post-launch, TS §42).
    pub max_chapters: u32,
    /// The least kept material between two joins (V6.3, D-517, V-7 steps 5 and 7).
    pub min_join_gap: DurMs,
    /// A `Lead` cut keeps at least this much silence before the first word (V6.3).
    pub lead_keep_min: DurMs,
    /// A `Trail` cut keeps at least this much silence after the last word (V6.3).
    pub trail_keep_min: DurMs,
    /// V6.6b (D-664): the catalog whose rows V-2 and V-6 read, `CATALOG_VERSION`
    /// or `CATALOG_LOOK`. A kind with no row in it is dropped; `per_kind` holds
    /// the limits of its rows.
    pub catalog: u32,
}

/// The longest label among the params of a kind, ignoring the header.
fn limits(row: &crate::catalog::ItemSpec) -> KindLimits {
    let (mut label_chars, mut header_chars) = (0, 0);
    for param in row.params {
        match param.ty {
            ParamTy::Label { max_chars } if param.name == "header" => header_chars = max_chars,
            ParamTy::Label { max_chars } => label_chars = label_chars.max(max_chars),
            ParamTy::ListPoints {
                label_chars: chars, ..
            } => label_chars = label_chars.max(chars),
            ParamTy::QuantityRef
            | ParamTy::WordIdx
            | ParamTy::Enum(_)
            | ParamTy::Bool
            | ParamTy::WordRange
            | ParamTy::Index { .. } => {}
        }
    }
    KindLimits {
        max_per_clip: row.max_per_clip,
        min_gap: DurMs::new(row.min_gap_ms),
        label_chars,
        header_chars,
    }
}

impl Default for PlanConfig {
    /// The catalog's numbers; the cut fields at TS §40.4's 150 ms, 40% and 6.
    fn default() -> Self {
        PlanConfig {
            per_kind: catalog()
                .iter()
                .map(|row| (row.kind, limits(row)))
                .collect(),
            min_keep_gap: DurMs::new(150),
            max_cut_share_permille: 400,
            max_chapters: 6,
            // V6.3 (v6.3 plan §6 constants, D-517): read at CP 1 and CP 2b.
            min_join_gap: DurMs::new(1_500),
            // V6.3 quality drills (QD-2, V6 CL Entry 127): 100 ms, from 250; the
            // references keep 40-110 ms before the first word. The rules keep 250.
            lead_keep_min: DurMs::new(100),
            // V6.3 quality drills (QD-3, V6 CL Entry 128): 200 ms, from 400; the
            // references end 180-550 ms after the last word. The rules keep 400.
            trail_keep_min: DurMs::new(200),
            // V6.6b (D-664): catalog 2, as before; `for_catalog` names another.
            catalog: CATALOG_VERSION,
        }
    }
}

impl PlanConfig {
    /// V6.6b (D-664): the config of a catalog: the limits of that catalog's
    /// rows, and every other field `default()`'s. `for_catalog(CATALOG_VERSION)`
    /// is `default()`; any number but `CATALOG_LOOK` reads as catalog 2, which
    /// is what a build without the look validates against.
    pub fn for_catalog(catalog: u32) -> Self {
        let catalog = known_catalog(catalog);
        PlanConfig {
            per_kind: rows_at(catalog)
                .iter()
                .map(|row| (row.kind, limits(row)))
                .collect(),
            catalog,
            ..PlanConfig::default()
        }
    }

    /// V6.6b (D-691): this config read at `catalog`: that catalog's rows' limits
    /// and its number, and every other field kept as it is here. The worker
    /// reads the config a call was written with at the catalog its input names.
    pub fn at_catalog(&self, catalog: u32) -> Self {
        let of = PlanConfig::for_catalog(catalog);
        PlanConfig {
            per_kind: of.per_kind,
            catalog: of.catalog,
            ..self.clone()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_default_reads_the_catalog() {
        let cfg = PlanConfig::default();
        assert_eq!(cfg.per_kind.len(), 9);
        let limits = |kind| *cfg.per_kind.get(&kind).unwrap();
        assert_eq!(
            limits(EventKind::NumberReveal),
            KindLimits {
                max_per_clip: 8,
                min_gap: DurMs::new(1_500),
                label_chars: 32,
                header_chars: 0
            }
        );
        assert_eq!(
            limits(EventKind::ListReveal),
            KindLimits {
                max_per_clip: 3,
                min_gap: DurMs::new(10_000),
                label_chars: 32,
                header_chars: 24
            }
        );
        assert_eq!(limits(EventKind::FromTo).max_per_clip, 4);
        assert_eq!(limits(EventKind::FromTo).min_gap, DurMs::new(3_000));
        assert_eq!(limits(EventKind::KeywordPop).label_chars, 0);
        assert_eq!(limits(EventKind::KeywordPop).min_gap, DurMs::new(800));
        assert_eq!(
            (
                cfg.min_keep_gap,
                cfg.max_cut_share_permille,
                cfg.max_chapters
            ),
            (DurMs::new(150), 400, 6)
        );
    }
    /// V6.6b (P293, D-664): `default()` is `for_catalog(CATALOG_VERSION)`, and
    /// each field is the value it had before the config carried its catalog.
    #[test]
    fn the_default_is_catalog_2_s_config_field_by_field() {
        let (default, two) = (
            PlanConfig::default(),
            PlanConfig::for_catalog(CATALOG_VERSION),
        );
        assert_eq!(default, two);
        let PlanConfig {
            per_kind,
            min_keep_gap,
            max_cut_share_permille,
            max_chapters,
            min_join_gap,
            lead_keep_min,
            trail_keep_min,
            catalog: number,
        } = two;
        assert_eq!(number, CATALOG_VERSION);
        assert_eq!(min_keep_gap, DurMs::new(150));
        assert_eq!(max_cut_share_permille, 400);
        assert_eq!(max_chapters, 6);
        assert_eq!(min_join_gap, DurMs::new(1_500));
        assert_eq!(lead_keep_min, DurMs::new(100));
        assert_eq!(trail_keep_min, DurMs::new(200));
        let rows: BTreeMap<EventKind, KindLimits> = catalog()
            .iter()
            .map(|row| (row.kind, limits(row)))
            .collect();
        assert_eq!(per_kind, rows);
        assert_eq!(per_kind.len(), 9);
    }

    #[test]
    fn the_config_of_catalog_4_differs_in_its_rows_limits_and_its_number_only() {
        let look = PlanConfig::for_catalog(crate::catalog_look::CATALOG_LOOK);
        assert_eq!(look.catalog, 4);
        let rows: BTreeMap<EventKind, KindLimits> = crate::catalog_look::catalog_look()
            .iter()
            .map(|row| (row.kind, limits(row)))
            .collect();
        assert_eq!(look.per_kind, rows);
        let default = PlanConfig::default();
        // Catalog 2's kinds keep catalog 2's limits (until `emoji` gains `big`, which adds none).
        for (kind, limits) in &default.per_kind {
            assert_eq!(look.per_kind.get(kind), Some(limits), "{kind:?}");
        }
        assert_eq!(
            PlanConfig {
                per_kind: default.per_kind.clone(),
                catalog: default.catalog,
                ..look
            },
            default
        );
    }

    #[test]
    fn a_config_read_at_a_catalog_keeps_its_other_fields() {
        let default = PlanConfig::default();
        assert_eq!(default.at_catalog(CATALOG_VERSION), default);
        let look = crate::catalog_look::CATALOG_LOOK;
        assert_eq!(default.at_catalog(look), PlanConfig::for_catalog(look));
        let rules = PlanConfig {
            lead_keep_min: DurMs::new(250),
            max_chapters: 3,
            ..PlanConfig::default()
        };
        let at = rules.at_catalog(look);
        assert_eq!((at.lead_keep_min, at.max_chapters), (DurMs::new(250), 3));
        assert_eq!(at.catalog, look);
        assert_eq!(at.per_kind, PlanConfig::for_catalog(look).per_kind);
        assert_eq!(rules.at_catalog(CATALOG_VERSION), rules);
    }

    #[test]
    fn a_number_that_is_no_catalog_reads_as_catalog_2() {
        for other in [0, 1, 3, 5, u32::MAX] {
            assert_eq!(
                PlanConfig::for_catalog(other),
                PlanConfig::default(),
                "{other}"
            );
        }
    }
}
