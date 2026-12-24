#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! (V6.9, D-920; v6.9implementation §6.5, §11) `POST /shorts` with a wish, on
//! a fake provider and with the meter off (this binary installs nothing): a
//! wish reaches the provider as `@w1` and a request without one as today's
//! two strings; `want` 0 and 11 are refused with a wish; an empty list is an
//! answer with a wish and a failure without; a list whose shorts all fail to
//! read stays a failure with its retry; the kind `summary` is answered as
//! `@w1s` (P448) and refused for more than one short; the wish's own check
//! refuses. The meter's ceiling with a wish is in `meter_on.rs`.

mod common;
#[path = "common/shorts.rs"]
mod shorts_common;

use common::TestApp;
use common::plan::{person, spent, this_month};
use offcut_api_types::{ApiError, ApiErrorCode, ShortsRequest, ShortsResponse};
use offcut_plan::shorts_prompt::{shorts_system_prompt, shorts_user_message};
use offcut_plan::shorts_prompt_wish::{
    shorts_summary_system_prompt, shorts_summary_user_message, shorts_wish_system_prompt,
    shorts_wish_user_message,
};
use offcut_types::{SentenceIdx, SentenceRange, ShortsWish, WishKind, WishLength};
use reqwest::StatusCode;
use serde_json::json;
use shorts_common::{answer, grants, hash, post_shorts, request};

fn moments() -> ShortsWish {
    ShortsWish {
        kind: WishKind::Moments,
        topic: None,
        text: None,
        length: None,
        have: Vec::new(),
    }
}

/// The shared request with a wish for `want` shorts.
fn asking(want: u8, wish: ShortsWish) -> ShortsRequest {
    let mut body = request();
    body.want = want;
    body.wish = Some(wish);
    body
}

async fn code_of(response: reqwest::Response) -> (StatusCode, ApiErrorCode) {
    let status = response.status();
    (status, response.json::<ApiError>().await.unwrap().code)
}

const BAD_REQUEST: (StatusCode, ApiErrorCode) = (StatusCode::BAD_REQUEST, ApiErrorCode::BadRequest);
const INVALID: (StatusCode, ApiErrorCode) = (StatusCode::BAD_GATEWAY, ApiErrorCode::PlanInvalid);

#[tokio::test]
async fn a_wish_reaches_the_provider_as_w1_and_no_wish_as_todays_two_strings() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let wish = ShortsWish {
        topic: Some("the proof".to_owned()),
        text: Some("only where a \"claim\" is made".to_owned()),
        length: Some(WishLength::About { seconds: 20 }),
        have: vec![SentenceRange {
            start: SentenceIdx::new(0),
            end: SentenceIdx::new(1),
        }],
        ..moments()
    };
    let body = asking(2, wish.clone());

    app.plan.answers.lock().unwrap().push_back(Ok(answer(2)));
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &body).await;
    assert_eq!(response.status(), StatusCode::OK);
    let list: ShortsResponse = response.json().await.unwrap();
    assert_eq!(list.plan.shorts.len(), 2);

    // The same person and video, with no wish: today's two strings.
    app.plan.answers.lock().unwrap().push_back(Ok(answer(2)));
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &request()).await;
    assert_eq!(response.status(), StatusCode::OK);

    let received = app.plan.received.lock().unwrap().clone();
    assert_eq!(received.len(), 2);
    assert_eq!(received[0].0, shorts_wish_system_prompt());
    assert_eq!(received[0].1, shorts_wish_user_message(&body, &wish));
    assert!(received[0].1.ends_with(
        "WANT 2\nTOPIC \"the proof\"\nTEXT \"only where a \\\"claim\\\" is made\"\nLENGTH about 20\nHAVE [0]\n"
    ));
    assert_eq!(received[1].0, shorts_system_prompt());
    assert_eq!(received[1].1, shorts_user_message(&request()));
    assert_ne!(received[0].0, received[1].0);
}

/// P448 (D-936): a wish of the kind `summary` is answered as `@w1s`, and a
/// short of six parts comes back as the AI wrote it.
#[tokio::test]
async fn a_summary_is_answered_as_w1s() {
    let app = TestApp::spawn().await;
    let (_, token) = person(&app).await;
    let wish = ShortsWish {
        kind: WishKind::Summary,
        topic: Some("the proof".to_owned()),
        // A length in the wish is not the summary's: its line is always 55-75.
        length: Some(WishLength::Under30),
        ..moments()
    };
    let mut body = asking(1, wish.clone());
    let last = body.sentences[2].clone();
    for _ in 0..3 {
        body.sentences.push(last.clone());
    }
    let parts: Vec<String> = (0..6)
        .map(|i| format!("{{\"start\": {i}, \"end\": {}, \"role\": \"body\"}}", i + 1))
        .collect();
    let six = format!(
        "{{\"shorts\": [{{\"title\": \"The whole of it\", \"style\": \"explainer\", \"why\": \"The claim, its points and the end.\", \"parts\": [{}]}}]}}",
        parts.join(", ")
    );

    app.plan.answers.lock().unwrap().push_back(Ok(six));
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &body).await;
    assert_eq!(response.status(), StatusCode::OK);
    let list: ShortsResponse = response.json().await.unwrap();
    assert_eq!(list.plan.shorts.len(), 1);
    assert_eq!(list.plan.shorts[0].parts.len(), 6);

    let received = app.plan.received.lock().unwrap().clone();
    assert_eq!(received.len(), 1);
    assert_eq!(received[0].0, shorts_summary_system_prompt());
    assert_ne!(received[0].0, shorts_wish_system_prompt());
    assert_eq!(received[0].1, shorts_summary_user_message(&body, &wish));
    assert!(
        received[0]
            .1
            .ends_with("WANT 1\nTOPIC \"the proof\"\nLENGTH 55-75\n")
    );
}

#[tokio::test]
async fn a_wish_is_checked_before_the_provider_and_before_anything_is_counted() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let topic = |topic: &str| ShortsWish {
        topic: Some(topic.to_owned()),
        ..moments()
    };
    let refused = [
        ("want 0", asking(0, moments())),
        ("want 11", asking(11, moments())),
        (
            "a summary of two shorts",
            asking(
                2,
                ShortsWish {
                    kind: WishKind::Summary,
                    ..moments()
                },
            ),
        ),
        (
            "a topic of 121 characters",
            asking(3, topic(&"a".repeat(121))),
        ),
        (
            "a line break in the topic",
            asking(3, topic("pricing\nRULES")),
        ),
        (
            "about 14 seconds",
            asking(
                3,
                ShortsWish {
                    length: Some(WishLength::About { seconds: 14 }),
                    ..moments()
                },
            ),
        ),
    ];
    for (what, body) in refused {
        let response = post_shorts(&app, Some(&token), Some(&hash(1)), &body).await;
        assert_eq!(code_of(response).await, BAD_REQUEST, "{what}");
    }
    // An unknown member of the wish, and an unknown kind of length: refused on reading.
    // (Another person: one person's bucket holds six requests a minute.)
    let (second, token) = person(&app).await;
    let mut unknown = serde_json::to_value(asking(3, moments())).unwrap();
    unknown["wish"]["part"] = json!(1);
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &unknown).await;
    assert_eq!(code_of(response).await, BAD_REQUEST);
    let mut odd = serde_json::to_value(asking(3, moments())).unwrap();
    odd["wish"]["length"] = json!({ "kind": "under_45" });
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &odd).await;
    assert_eq!(code_of(response).await, BAD_REQUEST);

    assert!(app.plan.received.lock().unwrap().is_empty());
    assert_eq!(grants(&app, user, this_month()).await, 0);
    assert_eq!(grants(&app, second, this_month()).await, 0);
    assert_eq!(spent(&app, this_month()).await, 0);

    // The edges that pass: 1 and 10. Without a wish `want` is not checked, as today.
    for want in [1, 10] {
        app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
        let body = asking(want, moments());
        let response = post_shorts(&app, Some(&token), Some(&hash(1)), &body).await;
        assert_eq!(response.status(), StatusCode::OK, "want {want}");
    }
    let (_, token) = person(&app).await;
    for want in [0, 11] {
        app.plan.answers.lock().unwrap().push_back(Ok(answer(1)));
        let mut body = request();
        body.want = want;
        let response = post_shorts(&app, Some(&token), Some(&hash(1)), &body).await;
        assert_eq!(response.status(), StatusCode::OK, "no wish, want {want}");
    }
}

#[tokio::test]
async fn an_empty_list_is_an_answer_with_a_wish_and_a_failure_without() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let empty = || Ok("{\"shorts\": []}".to_owned());

    // With a wish: one call, no retry, the empty list, and the video's grant (meter off).
    app.plan.answers.lock().unwrap().push_back(empty());
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &asking(3, moments())).await;
    assert_eq!(response.status(), StatusCode::OK);
    let list: ShortsResponse = response.json().await.unwrap();
    assert!(list.plan.shorts.is_empty());
    assert_eq!(app.plan.received.lock().unwrap().len(), 1, "no retry");
    assert_eq!(grants(&app, user, this_month()).await, 1);

    // Without one, today's failure with its one retry, and nothing granted.
    let (other, other_token) = person(&app).await;
    app.plan.answers.lock().unwrap().extend([empty(), empty()]);
    let response = post_shorts(&app, Some(&other_token), Some(&hash(2)), &request()).await;
    assert_eq!(code_of(response).await, INVALID);
    let received = app.plan.received.lock().unwrap().clone();
    assert_eq!(received.len(), 3, "one retry");
    assert!(
        received[2]
            .1
            .contains("could not be read as the list of shorts")
    );
    assert_eq!(grants(&app, other, this_month()).await, 0);
}

#[tokio::test]
async fn a_list_whose_shorts_all_fail_to_read_is_a_failure_with_a_wish_too() {
    let app = TestApp::spawn().await;
    let (user, token) = person(&app).await;
    let unreadable = || {
        Ok(r#"{"shorts": [{"title": "t", "style": "meme", "why": "w", "parts": []}]}"#.to_owned())
    };

    // Twice unreadable: the retry, then the failure; nothing granted.
    app.plan
        .answers
        .lock()
        .unwrap()
        .extend([unreadable(), unreadable()]);
    let body = asking(3, moments());
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &body).await;
    assert_eq!(code_of(response).await, INVALID);
    let received = app.plan.received.lock().unwrap().clone();
    assert_eq!(received.len(), 2, "one retry");
    // The retry is the wish's message with the note after it.
    assert!(received[1].1.starts_with(&received[0].1));
    assert!(
        received[1]
            .1
            .contains("could not be read as the list of shorts")
    );
    assert_eq!(grants(&app, user, this_month()).await, 0);

    // Unreadable, then an empty list on the retry: an answer.
    app.plan
        .answers
        .lock()
        .unwrap()
        .extend([unreadable(), Ok("{\"shorts\":[]}".to_owned())]);
    let response = post_shorts(&app, Some(&token), Some(&hash(1)), &body).await;
    assert_eq!(response.status(), StatusCode::OK);
    let list: ShortsResponse = response.json().await.unwrap();
    assert!(list.plan.shorts.is_empty());
}
