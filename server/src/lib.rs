//! The Offcut API. The modules live in this library so that the integration
//! tests under `tests/` can build the router; `main.rs` is the thin entry point.

pub mod account;
pub mod analytics;
pub mod auth;
pub mod billing;
// V6.8 (v6.8implementation D-863): the stock search.
pub mod broll;
pub mod client_ip;
pub mod config;
pub mod db;
pub mod entitlement;
pub mod error;
pub mod headers;
// Link release (docs/link D-812): the long path's limits.
pub mod link_limits;
pub mod log;
pub mod mail;
pub mod plan;
pub mod rate_limit;
pub mod router;
pub mod state;
pub mod transcribe;
pub mod usage;
