//! The long path's two limits (docs/link D-812, DC-44). With
//! `LINK_SOURCE_ENABLED` unset they are V6.1's, 45 minutes and 35 windows, and
//! every answer of the server is as before, byte for byte. On, a video that
//! came from a pasted link may be 90 minutes. The server cannot tell such a
//! video from a dropped one, so the page keeps the 45 minutes of a dropped
//! file (L-5).
//!
//! The value is the process's, set once at boot, so that neither `Config` nor
//! `AppState` gains a field that their existing constructions do not set.

use std::sync::OnceLock;

use offcut_types::{
    DurMs, MAX_LINK_SOURCE_DURATION, MAX_LINK_SOURCE_WINDOWS, MAX_SOURCE_DURATION,
    MAX_SOURCE_WINDOWS,
};

use crate::config::ConfigError;

/// The variable's name: optional, `true` or `false`.
pub const LINK_SOURCE_ENABLED: &str = "LINK_SOURCE_ENABLED";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LinkLimits {
    /// The longest source `/shorts` and `/shorts/allowance` take.
    pub max_duration: DurMs,
    /// The most windows `X-Offcut-Window` may name.
    pub max_windows: u32,
}

pub fn limits_for(enabled: bool) -> LinkLimits {
    if enabled {
        LinkLimits {
            max_duration: MAX_LINK_SOURCE_DURATION,
            max_windows: MAX_LINK_SOURCE_WINDOWS,
        }
    } else {
        LinkLimits {
            max_duration: MAX_SOURCE_DURATION,
            max_windows: MAX_SOURCE_WINDOWS,
        }
    }
}

static ENABLED: OnceLock<bool> = OnceLock::new();

/// Sets the process's value, at boot. Only the first call counts.
pub fn install(enabled: bool) {
    let _ = ENABLED.set(enabled);
}

/// Whether sources of 90 minutes are taken; `false` until `install`.
pub fn enabled() -> bool {
    ENABLED.get().copied().unwrap_or(false)
}

/// The limits in force.
pub fn current() -> LinkLimits {
    limits_for(enabled())
}

/// The setting: unset, empty or `false` is off, `true` is on, and anything
/// else stops the boot with the variable's name.
pub fn enabled_from(get: impl Fn(&str) -> Option<String>) -> Result<bool, ConfigError> {
    match get(LINK_SOURCE_ENABLED).as_deref() {
        None | Some("" | "false") => Ok(false),
        Some("true") => Ok(true),
        Some(_) => Err(ConfigError::Malformed(LINK_SOURCE_ENABLED)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_setting_is_off_unless_it_says_true() {
        let read = |value: Option<&str>| {
            enabled_from(|name| {
                assert_eq!(name, "LINK_SOURCE_ENABLED");
                value.map(str::to_owned)
            })
        };
        for off in [None, Some(""), Some("false")] {
            assert_eq!(read(off).ok(), Some(false), "{off:?}");
        }
        assert_eq!(read(Some("true")).ok(), Some(true));
        for bad in ["1", "yes", "TRUE", " true", "on"] {
            let error = read(Some(bad)).unwrap_err().to_string();
            assert_eq!(error, "config error: LINK_SOURCE_ENABLED", "{bad}");
        }
    }

    #[test]
    fn off_is_v6_1s_limits_and_on_is_the_links() {
        let off = limits_for(false);
        assert_eq!((off.max_duration.get(), off.max_windows), (2_700_000, 35));
        assert_eq!(
            limits_for(true),
            LinkLimits {
                max_duration: MAX_LINK_SOURCE_DURATION,
                max_windows: MAX_LINK_SOURCE_WINDOWS,
            }
        );
        // Nothing in this binary installs a value.
        assert_eq!(current(), off);
    }
}
