//! V6.7 (v6.7implementation D-732, §6): the render worker's sound entries.
//! P332 adds the first: the music library's ids as `offcut-plan` holds them,
//! so a page test can hold them equal to the page's manifest
//! (`web/src/config/sound/library-v1.json`). Later prompts add the cue list
//! (P339) and the choice of track (P346) here. P339: `sound_cues`, the kept
//! cues of the session's scene (D-745).

use offcut_render::scene::Scene;
use offcut_types::SoundCue;
use wasm_bindgen::JsValue;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::session::RenderSession;
use crate::to_js;

/// The ids of the library this code ships (`MUSIC_LIBRARY`), in its order.
#[wasm_bindgen]
pub fn music_library_ids() -> Result<JsValue, JsValue> {
    to_js(&offcut_plan::music_library::music_library_ids())
}

/// V6.7 (P339, D-745): the cues of `scene`, kept (`Scene::sound_cues`); none
/// without a scene.
fn cues_of(scene: Option<&Scene>) -> Vec<SoundCue> {
    scene.map(Scene::sound_cues).unwrap_or_default()
}

#[wasm_bindgen]
impl RenderSession {
    /// V6.7 (P339, D-745): the kept sound cues of the scene the session holds,
    /// in time order: numbers and ids only (`at`, `sound`, `align`, `rel_db`,
    /// `priority`), no word of the clip. `[]` before a scene is set. The page
    /// gives them to the audio worker's `mixProgram`.
    pub fn sound_cues(&self) -> Result<JsValue, JsValue> {
        to_js(&cues_of(self.scene.as_ref()))
    }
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

    #[test]
    fn no_scene_has_no_cue() {
        assert_eq!(super::cues_of(None), []);
    }
}
