//! (V6.5) The export of `offcut-vision`: a clip's face samples to the keys
//! of its `FramePath` (v6.5implementation §6, D-635). The vision worker
//! calls it at the end of a pass; nothing here reads a picture.

use offcut_types::{ClipInfo, ErrorCode, FaceSample, LUMA_BINS, TimeMs};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::{failure, to_js};

/// `samples` is an array of `FaceSample`, `joins` an array of the clip's
/// recording times (whole milliseconds) where two of its parts meet, `clip`
/// its `ClipInfo`; `maps` (P288a) each sample's cell map, `CELL_MAP_BYTES`
/// apiece in the order of `samples`, or empty (a map of another length is
/// read as none). Returns the path's keys, an array of `FrameKey`: empty
/// for no path. Anything else is a fault of the caller (`E_INTERNAL`).
#[wasm_bindgen]
pub fn build_frame_path(
    samples: JsValue,
    joins: JsValue,
    clip: JsValue,
    maps: &[u8],
) -> Result<JsValue, JsValue> {
    let samples: Vec<FaceSample> = serde_wasm_bindgen::from_value(samples)
        .map_err(|_| failure(ErrorCode::Internal, "FaceSamples"))?;
    let joins: Vec<TimeMs> =
        serde_wasm_bindgen::from_value(joins).map_err(|_| failure(ErrorCode::Internal, "Joins"))?;
    let clip: ClipInfo = serde_wasm_bindgen::from_value(clip)
        .map_err(|_| failure(ErrorCode::Internal, "ClipInfo"))?;
    to_js(&offcut_vision::build_path_with(&samples, maps, &joins, &clip).keys())
}

/// V6.6b (QT2): `build_frame_path` for a build with `finished_look`: the
/// same arguments, read the same way, and the base's path with the clip's
/// one speaker's window (`offcut_vision::build_path_look`). The vision
/// worker calls it only when the page says the look is on; without the
/// look `build_frame_path` is called as before, and is not edited.
#[wasm_bindgen]
pub fn build_frame_path_look(
    samples: JsValue,
    joins: JsValue,
    clip: JsValue,
    maps: &[u8],
) -> Result<JsValue, JsValue> {
    let samples: Vec<FaceSample> = serde_wasm_bindgen::from_value(samples)
        .map_err(|_| failure(ErrorCode::Internal, "FaceSamples"))?;
    let joins: Vec<TimeMs> =
        serde_wasm_bindgen::from_value(joins).map_err(|_| failure(ErrorCode::Internal, "Joins"))?;
    let clip: ClipInfo = serde_wasm_bindgen::from_value(clip)
        .map_err(|_| failure(ErrorCode::Internal, "ClipInfo"))?;
    to_js(&offcut_vision::build_path_look(&samples, maps, &joins, &clip).keys())
}

/// Whether two samples' luma histograms (16 bins each) are one shot's, by
/// `offcut-vision`'s own rule (D-634): the sampler does not take a jump
/// across a cut for a move. Histograms of another length are not one shot.
#[wasm_bindgen]
pub fn same_shot(a: &[u8], b: &[u8]) -> bool {
    match (
        <[u8; LUMA_BINS]>::try_from(a),
        <[u8; LUMA_BINS]>::try_from(b),
    ) {
        (Ok(a), Ok(b)) => offcut_vision::luma_diff(&a, &b) <= offcut_vision::SHOT_DIFF,
        _ => false,
    }
}

/// Whether the one sure face of `before` (a `FaceSample`) is, in `after`,
/// somewhere a person could not have got to in the time between them, by
/// `offcut-vision`'s own rule (P280a): the sampler then reads every frame
/// between the two, so the path's cut is on the cut's own frame. Anything
/// that is not two samples is no jump.
#[wasm_bindgen]
pub fn face_jump(before: JsValue, after: JsValue) -> bool {
    match (
        serde_wasm_bindgen::from_value::<FaceSample>(before),
        serde_wasm_bindgen::from_value::<FaceSample>(after),
    ) {
        (Ok(before), Ok(after)) => offcut_vision::face_jump(&before, &after),
        _ => false,
    }
}

/// Whether a shot starts at `at`, the `FaceSample` after `before`, by
/// `offcut-vision`'s own rule (P281: the histogram changed, the face
/// jumped, or the picture changed all at once). `after` is the sample
/// after `at`, or `null`. The sampler then reads every frame between
/// `before` and `at`, so the cut is on its own frame. Anything that is not
/// two samples is no cut.
#[wasm_bindgen]
pub fn cut_between(before: JsValue, at: JsValue, after: JsValue) -> bool {
    match (
        serde_wasm_bindgen::from_value::<FaceSample>(before),
        serde_wasm_bindgen::from_value::<FaceSample>(at),
    ) {
        (Ok(before), Ok(at)) => {
            let after = serde_wasm_bindgen::from_value::<FaceSample>(after).ok();
            offcut_vision::cut_between(&before, &at, after.as_ref())
        }
        _ => false,
    }
}

/// V6.6b (QT6): `cut_between` for a build with `finished_look`: the base's
/// rule, or the look's (`offcut_vision::cut_between_look`: a picture that
/// is all new, its histogram moved, the face not where it was). The vision
/// worker gives it to the sampler only when the page says the look is on;
/// `cut_between` is called as before without it, and is not edited.
#[wasm_bindgen]
pub fn cut_between_look(before: JsValue, at: JsValue, after: JsValue) -> bool {
    match (
        serde_wasm_bindgen::from_value::<FaceSample>(before),
        serde_wasm_bindgen::from_value::<FaceSample>(at),
    ) {
        (Ok(before), Ok(at)) => {
            let after = serde_wasm_bindgen::from_value::<FaceSample>(after).ok();
            offcut_vision::cut_between_look(&before, &at, after.as_ref())
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use offcut_types::{FaceSample, FrameKey};

    use super::same_shot;

    #[test]
    fn two_histograms_are_one_shot_until_they_differ_by_more_than_the_limit() {
        let even = [16_u8; 16];
        let mut dark = [0_u8; 16];
        dark[0] = 255;
        assert!(same_shot(&even, &even));
        assert!(!same_shot(&even, &dark));
        // Not 16 bins: not a histogram, so not one shot.
        assert!(!same_shot(&even[..15], &even));
        assert!(!same_shot(&[], &[]));
    }

    /// The shapes the worker sends and gets, read natively: the binding
    /// itself needs a JavaScript engine.
    #[test]
    fn a_sample_is_read_and_a_key_is_written_as_the_generated_types_say() {
        let samples: Vec<FaceSample> = serde_json::from_str(
            r#"[{"at":1200,"faces":[{"rect":{"x":0.4,"y":0.2,"w":0.2,"h":0.3},"eyes_y":0.3,"mouth_y":0.42,"score":0.9}],
                "luma":[16,16,16,16,16,16,16,16,16,16,16,16,16,16,16,15],"still":0.98,"edges":0.1}]"#,
        )
        .unwrap();
        assert_eq!(samples.len(), 1);
        assert_eq!(samples[0].at.get(), 1200);
        assert_eq!(samples[0].faces[0].rect.w, 0.2);

        let keys: Vec<FrameKey> = serde_json::from_str(
            r#"[{"at":0,"cx":0.5,"cut":true,"layout":{"kind":"single"},"zone":null}]"#,
        )
        .unwrap();
        assert_eq!(
            serde_json::to_string(&keys).unwrap(),
            r#"[{"at":0,"cx":0.5,"cut":true,"layout":{"kind":"single"},"zone":null}]"#
        );
        // A sample with a missing field is refused, not guessed.
        assert!(serde_json::from_str::<Vec<FaceSample>>(r#"[{"at":0,"faces":[]}]"#).is_err());
    }
}
