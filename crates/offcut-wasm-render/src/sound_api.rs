//! V6.7 (v6.7implementation D-732, §6): the render worker's sound entries.
//! P332 adds the first: the music library's ids as `offcut-plan` holds them,
//! so a page test can hold them equal to the page's manifest
//! (`web/src/config/sound/library-v1.json`). Later prompts add the cue list
//! (P339) and the choice of track (P346) here.

use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::to_js;

/// The ids of the library this code ships (`MUSIC_LIBRARY`), in its order.
#[wasm_bindgen]
pub fn music_library_ids() -> Result<JsValue, JsValue> {
    to_js(&offcut_plan::music_library::music_library_ids())
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used)]

    use offcut_plan::{MUSIC_LIBRARY, library};

    #[test]
    fn the_ids_are_the_shipped_library_s_in_its_order() {
        let ids = offcut_plan::music_library::music_library_ids();
        let tracks = library(MUSIC_LIBRARY).unwrap();
        assert_eq!(ids.len(), tracks.len());
        assert!(ids.iter().zip(tracks).all(|(id, t)| *id == t.id));
    }
}
