#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! V6.9 (plan §15.4): with the meter on, the ask id is in no log line, also
//! when its count cannot be written. A binary of its own, with one test, as
//! `log_redaction.rs` is: a log subscriber is process-wide.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use std::io::Write;
use std::sync::{Arc, Mutex};

use common::TestApp;
use common::plan::person;
use offcut_api::plan::meter;
use reqwest::StatusCode;
use shorts_common::{answer, hash, request};
use tracing_subscriber::fmt::MakeWriter;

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

async fn post(app: &TestApp, token: &str, ask: &str, want: u8) -> StatusCode {
    let mut body = request();
    body.want = want;
    app.client
        .post(format!("{}/shorts", app.base_url))
        .header("x-offcut-source", hash(1))
        .header("x-offcut-ask", ask)
        .bearer_auth(token)
        .json(&body)
        .send()
        .await
        .unwrap()
        .status()
}

#[tokio::test]
async fn the_ask_id_is_in_no_log_line() {
    meter::install(true);
    let logs = Captured::default();
    tracing_subscriber::fmt()
        .json()
        .with_max_level(tracing::Level::DEBUG)
        .with_writer(logs.clone())
        .init();

    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let (kept, unwritten) = ("5e".repeat(32), "7a".repeat(32));
    for _ in 0..2 {
        app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
    }
    assert_eq!(post(&app, &token, &kept, 8).await, StatusCode::OK);
    // The same id with another request, then a write that fails.
    assert_eq!(post(&app, &token, &kept, 7).await, StatusCode::BAD_REQUEST);
    for statement in [
        "CREATE FUNCTION no_write() RETURNS trigger LANGUAGE plpgsql
         AS $$ BEGIN RAISE EXCEPTION 'no write'; END $$",
        "CREATE TRIGGER no_write BEFORE INSERT OR UPDATE ON ai_asks
         FOR EACH ROW EXECUTE FUNCTION no_write()",
    ] {
        sqlx::query(statement).execute(&app.pool).await.unwrap();
    }
    assert_eq!(post(&app, &token, &unwritten, 8).await, StatusCode::OK);

    let text = String::from_utf8(logs.0.lock().unwrap().clone()).unwrap();
    assert!(
        text.lines()
            .any(|line| line.contains("\"message\":\"meter\"")
                && line.contains("\"step\":\"ask_count\"")),
        "{text}"
    );
    for id in [kept, unwritten] {
        assert!(!text.contains(&id[..16]), "{text}");
    }
    // Nor as its bytes, the way a `{:?}` of the id would write them (0x5e, 0x7a).
    for bytes in ["94, 94, 94", "122, 122, 122"] {
        assert!(!text.contains(bytes), "{text}");
    }
}
