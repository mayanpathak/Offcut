#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! The DeepSeek adapter's log (P-14, D-464), alone in its test binary. V6.3
//! (P240, the founder's B8-Q6): moved word for word from `deepseek_adapter.rs`,
//! where tests running beside it on other threads could make its thread-local
//! log capture miss the adapter's lines on a slow runner (red twice on CI at
//! push 5, once at push 2; never locally). As the only test here, nothing runs
//! beside it. The mock is a copy of `deepseek_adapter.rs`' own. Never a real call.

use std::io::Write;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use axum::body::Bytes;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::IntoResponse;
use axum::routing::post;
use offcut_api::config::{PlanProvider as Provider, PlanSettings};
use offcut_api::plan::deepseek::DeepseekProvider;
use offcut_api::plan::provider::{PlanProvider, ProviderRequest};
use offcut_plan::prompt::{output_schema, system_prompt};
use tracing_subscriber::fmt::MakeWriter;

const FLASH_A01: &[u8] = include_bytes!("fixtures/deepseek/flash_a01.response.json");

const MARKER_TEXT: &str = "markermodeltext";

// --- The mock (as `deepseek_adapter.rs`) -----------------------------------

/// Fixed values pointing the adapter at `base_url`. Nothing here is a real key.
fn settings(base_url: String) -> PlanSettings {
    // As `main.rs` does. Only the first call in a process installs it.
    let _ = rustls::crypto::ring::default_provider().install_default();
    PlanSettings {
        enabled: true,
        provider: Provider::Deepseek,
        model: "deepseek-flash".to_owned(),
        api_key: "test-plan-key".to_owned(),
        api_base_url: base_url,
        monthly_cap_micro_usd: 5_000_000,
        price_in_usd_per_mtok: 0.30,
        price_out_usd_per_mtok: 1.20,
    }
}

/// What the mock received, and what it answers.
#[derive(Default)]
struct Mock {
    received: Mutex<Vec<(HeaderMap, Vec<u8>)>>,
    answer: Mutex<Option<(u16, Vec<u8>, Duration)>>,
}

async fn answer(
    State(mock): State<Arc<Mock>>,
    headers: HeaderMap,
    body: Bytes,
) -> impl IntoResponse {
    mock.received.lock().unwrap().push((headers, body.to_vec()));
    let (status, body, delay) =
        mock.answer
            .lock()
            .unwrap()
            .clone()
            .unwrap_or((200, FLASH_A01.to_vec(), Duration::ZERO));
    tokio::time::sleep(delay).await;
    (StatusCode::from_u16(status).unwrap(), body)
}

/// A mock of DeepSeek on a local port, and an adapter pointed at it.
async fn mock(timeout: Duration) -> (Arc<Mock>, DeepseekProvider) {
    let state = Arc::new(Mock::default());
    let app = Router::new()
        .route("/chat/completions", post(answer))
        .with_state(state.clone());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let settings = settings(format!("http://{address}"));
    (
        state,
        DeepseekProvider::with_timeout(&settings, timeout).unwrap(),
    )
}

fn request(user: &str) -> ProviderRequest {
    ProviderRequest {
        system: system_prompt(),
        user: user.to_owned(),
        schema: output_schema(),
    }
}

// --- The log ---------------------------------------------------------------

#[derive(Clone, Default)]
struct Captured(Arc<Mutex<Vec<u8>>>);

impl Write for Captured {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

impl<'a> MakeWriter<'a> for Captured {
    type Writer = Captured;

    fn make_writer(&'a self) -> Captured {
        self.clone()
    }
}

/// Nothing the model or the provider wrote, and nothing of the request,
/// reaches a log: not on success, not on any failure (P-14, D-464).
#[tokio::test]
async fn no_text_of_the_request_or_the_answer_is_logged() {
    let logs = Captured::default();
    let subscriber = tracing_subscriber::fmt()
        .json()
        .with_max_level(tracing::Level::TRACE)
        .with_writer(logs.clone())
        .finish();
    let _guard = tracing::subscriber::set_default(subscriber);

    let (state, deepseek) = mock(Duration::from_millis(500)).await;
    let user = "markerusertranscript";
    let content = format!(
        r#"{{"choices":[{{"message":{{"content":"{MARKER_TEXT}"}},"finish_reason":"stop"}}],
            "usage":{{"prompt_tokens":1,"completion_tokens":1}}}}"#
    );
    let error = format!("{{\"error\":{{\"message\":\"{MARKER_TEXT}\"}}}}");
    for (status, body) in [
        (200, content.clone()),
        (429, error.clone()),
        (500, error),
        (200, content.replace("\"stop\"", "\"content_filter\"")),
        (200, format!("{MARKER_TEXT} not json")),
    ] {
        *state.answer.lock().unwrap() = Some((status, body.into_bytes(), Duration::ZERO));
        let _ = deepseek.complete(request(user)).await;
    }
    let text = String::from_utf8(logs.0.lock().unwrap().clone()).unwrap();
    assert!(
        text.contains("plan request failed"),
        "the failures are logged: {text}"
    );
    for marker in [MARKER_TEXT, user, "test-plan-key", "You plan the edit"] {
        assert!(!text.contains(marker), "{marker} is in the log: {text}");
    }
}
