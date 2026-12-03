//! (V6.5) The export of `offcut-vision`: a clip's face samples to the keys
//! of its `FramePath` (v6.5implementation §6, D-635). The vision worker
//! calls it at the end of a pass; nothing here reads a picture.

use offcut_types::{ClipInfo, ErrorCode, FaceSample, TimeMs};
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::{failure, to_js};

/// `samples` is an array of `FaceSample`, `joins` an array of the clip's
/// recording times (whole milliseconds) where two of its parts meet, `clip`
/// its `ClipInfo`. Returns the path's keys, an array of `FrameKey`: empty
/// for no path. Anything else is a fault of the caller (`E_INTERNAL`).
#[wasm_bindgen]
pub fn build_frame_path(
    samples: JsValue,
    joins: JsValue,
    clip: JsValue,
) -> Result<JsValue, JsValue> {
    let samples: Vec<FaceSample> = serde_wasm_bindgen::from_value(samples)
        .map_err(|_| failure(ErrorCode::Internal, "FaceSamples"))?;
    let joins: Vec<TimeMs> =
        serde_wasm_bindgen::from_value(joins).map_err(|_| failure(ErrorCode::Internal, "Joins"))?;
    let clip: ClipInfo = serde_wasm_bindgen::from_value(clip)
        .map_err(|_| failure(ErrorCode::Internal, "ClipInfo"))?;
    to_js(&offcut_vision::build_path(&samples, &joins, &clip).keys())
}

#[cfg(test)]
mod tests {
    use offcut_types::{FaceSample, FrameKey};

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
