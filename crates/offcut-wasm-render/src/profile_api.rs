//! The exports of `offcut-entitlement`: from a token to the profile an export
//! is made with. The token goes to `verify_token` and nowhere else: it is in
//! no error, no message and no value this file returns.

use js_sys::{Array, Uint8Array};
use offcut_entitlement::{TokenError, export_profile, verify_token};
use offcut_types::{ErrorCode, UnixSecs};
// V6.6b (QT20): the Creator's second size.
use offcut_types::limits::{FREE_HEIGHT, FREE_WIDTH};
use offcut_types::{BitsPerSec, ExportProfile, ProfileKind};
use wasm_bindgen::prelude::wasm_bindgen;
use wasm_bindgen::{JsCast, JsValue};

use crate::{failure, to_js, to_plain};

const KEY_BYTES: u32 = 32;

/// The variant's name: the `detail` of a failure.
fn token_error_name(error: TokenError) -> &'static str {
    match error {
        TokenError::Format => "Format",
        TokenError::Base64 => "Base64",
        TokenError::Json => "Json",
        TokenError::Version => "Version",
        TokenError::Signature => "Signature",
    }
}

/// The keys of the list that are 32-byte `Uint8Array`s. Anything else in the
/// list is passed over.
fn keys(public_keys: &Array) -> Vec<[u8; 32]> {
    public_keys
        .iter()
        .filter_map(|entry| entry.dyn_into::<Uint8Array>().ok())
        .filter(|bytes| bytes.length() == KEY_BYTES)
        .map(|bytes| {
            let mut key = [0u8; 32];
            bytes.copy_to(&mut key);
            key
        })
        .collect()
}

/// The `ExportProfile` of a token that one of `public_keys` verifies, at the
/// time `now_unix_secs`. Every reason a token is refused for is
/// `E_ENTITLEMENT_INVALID`.
#[wasm_bindgen]
pub fn export_profile_from_token(
    token: &str,
    public_keys: Array,
    now_unix_secs: f64,
) -> Result<JsValue, JsValue> {
    // A time that is no number would read as the year 1970, when no token
    // has run out yet.
    if !now_unix_secs.is_finite() {
        return Err(failure(ErrorCode::Internal, "Now"));
    }
    let claims = verify_token(token, &keys(&public_keys))
        .map_err(|error| failure(ErrorCode::EntitlementInvalid, token_error_name(error)))?;
    to_js(&export_profile(
        Some(&claims),
        UnixSecs::new(now_unix_secs as i64),
    ))
}

/// V6.6b (QT20, known issue 3; the founder's Q6 and N1-Q4 "Keep the lock"):
/// the video bitrate of the Creator's second size, "Faster: 720p": Creator's
/// 8 Mb/s scaled by the pixels (3.6 Mb/s) is under Free's 4 Mb/s at the same
/// size, so it is rounded up above it (assumption: measured at the end of
/// Night 1).
pub const FASTER_VIDEO_BITRATE: BitsPerSec = BitsPerSec::new(5_000_000);

/// V6.6b (QT20): `profile` at the Creator's second size: a Creator profile at
/// Free's size (720 x 1280) and `FASTER_VIDEO_BITRATE`, still without the
/// watermark, its audio as it is; any other profile (Free, a Creator whose
/// claims ran out and so is Free, the preview) exactly as it is.
/// `offcut-entitlement` is not changed: the account decides who may have it,
/// there as before; the person only asks for less.
fn faster(profile: ExportProfile) -> ExportProfile {
    if profile.kind != ProfileKind::Creator {
        return profile;
    }
    ExportProfile {
        width: FREE_WIDTH,
        height: FREE_HEIGHT,
        video_bitrate: FASTER_VIDEO_BITRATE,
        ..profile
    }
}

/// V6.6b (QT20): `export_profile_from_token` for the export "Faster: 720p":
/// the token verified as there, every refusal the same, then `faster`.
#[wasm_bindgen]
pub fn export_profile_720_from_token(
    token: &str,
    public_keys: Array,
    now_unix_secs: f64,
) -> Result<JsValue, JsValue> {
    if !now_unix_secs.is_finite() {
        return Err(failure(ErrorCode::Internal, "Now"));
    }
    let claims = verify_token(token, &keys(&public_keys))
        .map_err(|error| failure(ErrorCode::EntitlementInvalid, token_error_name(error)))?;
    let now = UnixSecs::new(now_unix_secs as i64);
    to_js(&faster(export_profile(Some(&claims), now)))
}

/// The profile the preview is drawn with: no token, no watermark (D-53).
#[wasm_bindgen]
pub fn preview_profile() -> JsValue {
    // A struct of numbers and a flag always serializes.
    to_plain(&export_profile(None, UnixSecs::new(0))).unwrap_or(JsValue::NULL)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_detail_of_a_refused_token_is_the_name_of_its_fault() {
        let names = [
            (TokenError::Format, "Format"),
            (TokenError::Base64, "Base64"),
            (TokenError::Json, "Json"),
            (TokenError::Version, "Version"),
            (TokenError::Signature, "Signature"),
        ];
        for (error, name) in names {
            assert_eq!(token_error_name(error), name);
        }
        // The code all five are thrown with, as JavaScript reads it.
        let code = serde_json::to_value(ErrorCode::EntitlementInvalid).unwrap();
        assert_eq!(code, "E_ENTITLEMENT_INVALID");
    }

    /// V6.6b (QT20): the Creator's second size is Free's, at 5 Mb/s, without
    /// the watermark; Free, a Creator whose claims ran out, and the preview
    /// are given exactly what `export_profile` gives them.
    #[test]
    fn faster_is_720p_without_the_watermark_for_creator_only() {
        use offcut_entitlement::EntitlementClaims;
        let claims = |plan: &str| -> EntitlementClaims {
            serde_json::from_value(serde_json::json!({
                "v": 1, "sub": "00000000-0000-0000-0000-000000000001", "plan": plan,
                "free_exports_remaining": 3, "period_end": 2_000, "iat": 1_000, "exp": 3_000,
            }))
            .unwrap()
        };
        let (creator, free) = (claims("creator"), claims("free"));
        let full = export_profile(Some(&creator), UnixSecs::new(1_500));
        let fast = faster(full.clone());
        assert_eq!((fast.width, fast.height), (FREE_WIDTH, FREE_HEIGHT));
        assert_eq!(fast.video_bitrate, FASTER_VIDEO_BITRATE);
        assert!(!fast.watermark);
        assert_eq!(
            (fast.kind, fast.audio_bitrate),
            (ProfileKind::Creator, full.audio_bitrate)
        );
        assert!(fast.video_bitrate > offcut_entitlement::profile::FREE_VIDEO_BITRATE);
        let free_now = export_profile(Some(&free), UnixSecs::new(1_500));
        let ran_out = export_profile(Some(&creator), UnixSecs::new(2_500));
        let preview = export_profile(None, UnixSecs::new(0));
        assert_eq!(ran_out.kind, ProfileKind::Free);
        for given in [free_now, ran_out, preview] {
            assert_eq!(faster(given.clone()), given);
        }
    }
}
