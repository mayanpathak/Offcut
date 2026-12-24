//! The meter (V6.9 D-911, DC-65): the limits of one person's month. With
//! `AI_METER_ENABLED` unset every quota, answer and log line of the server is
//! as before, byte for byte.
//!
//! The value is the process's, set once at boot, as `link_limits` sets its own.

use std::sync::OnceLock;

use crate::config::ConfigError;

/// The variable's name: optional, `true` or `false`.
pub const AI_METER_ENABLED: &str = "AI_METER_ENABLED";

static ENABLED: OnceLock<bool> = OnceLock::new();

/// Sets the process's value, at boot; the first line of an on-state test. Only
/// the first call counts.
pub fn install(on: bool) {
    let _ = ENABLED.set(on);
}

/// Whether the meter is on; `false` until `install`.
pub fn enabled() -> bool {
    ENABLED.get().copied().unwrap_or(false)
}

/// The setting: unset, empty or `false` is off, `true` is on, and anything
/// else stops the boot with the variable's name.
pub fn enabled_from(value: Option<&str>) -> Result<bool, ConfigError> {
    match value {
        None | Some("" | "false") => Ok(false),
        Some("true") => Ok(true),
        Some(_) => Err(ConfigError::Malformed(AI_METER_ENABLED)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_setting_is_off_unless_it_says_true() {
        for off in [None, Some(""), Some("false")] {
            assert_eq!(enabled_from(off).ok(), Some(false), "{off:?}");
        }
        assert_eq!(enabled_from(Some("true")).ok(), Some(true));
        for bad in ["1", "yes", "TRUE", " true", "on"] {
            let error = enabled_from(Some(bad)).unwrap_err().to_string();
            assert_eq!(error, "config error: AI_METER_ENABLED", "{bad}");
        }
        // Nothing in this binary installs a value.
        assert!(!enabled());
    }
}
