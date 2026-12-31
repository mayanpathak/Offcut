# Offcut on Google Play: the listing's words and the forms' answers

Everything the Play Console asks for, ready to paste. `console-steps.md` says where each piece goes. The words marked ★ are drafts until the founder has approved them at CP B. **No price and no "buy" stands anywhere here (AP-1).**

The pictures are not in the repository: `C:/Users/Mayan/app-review/store/` holds the icon (`icon-512.png`), the feature picture (`feature-1024x500.png`) and the screenshots (`shot-1.png` to `shot-6.png`, taken from the full-screen app on the test phone).

`<SITE>` below is the site's final address (D-1013). Today it is `https://offcut-one.vercel.app`.

## 1. The store listing

| Field | Text |
|---|---|
| App name (30 at most) | Offcut |
| Short description (80 at most) ★ | Record or choose a video. Get finished shorts with captions, cuts and B-roll. |
| Category | Video Players & Editors |
| Tags | Video editor; Short video; Captions |
| Contact email | the website's own contact address (`messages.legal.contactEmail`; the founder's answer of 2026-12-31) |
| Website | `<SITE>` |
| Privacy policy | `<SITE>/legal/privacy` |

### Full description ★

```text
Offcut turns a talking video into finished shorts, on your phone.

Record in the app, or choose a video you already have. Offcut writes the captions, cuts the pauses and the filler words, adds music and sound effects, and frames you for an upright video. Change anything you do not like, then export and share.

WHAT YOU CAN DO
• Captions you can correct word by word, in several styles
• Pauses and filler words cut for you; any cut comes back with one tap
• B-roll in front of your video: stock clips, or clips of your own
• Music and sound effects, on from the start, off with one switch
• A long video, up to 45 minutes: say what you want from it, get a list of shorts, keep the ones you like
• A recording of up to 3 minutes as one edited video, on phones that can hold it
• Your own colours, font and logo
• Share to another app, or save to your phone

YOUR VIDEO STAYS ON YOUR PHONE
The video itself is never uploaded: the editing happens on your phone. To write the captions, the sound is sent to our server and a captions provider; neither keeps the sound or the words after the request. To plan the edit, the words of the transcript are sent to an AI provider. The privacy page lists everything that leaves your phone.

WHICH PHONES WORK
Offcut needs Android 12 or later and an up-to-date Chrome. It is made for phones with Qualcomm (Adreno) or ARM (Mali, Immortalis) graphics. It does not work yet on Samsung phones with an Exynos "Xclipse" chip, such as the Galaxy S24, S24+, S24 FE, A55 and A56: Chrome does not yet give those chips the graphics Offcut needs. Phones with less than 4 GB of memory are not supported. On some older phones the finished video is 720p, and an export takes a few minutes.

GOOD TO KNOW
• English speech, one speaker.
• You sign in with your email address. There is no password.
• Offcut is new. If something goes wrong, write to us.
```

What it must not say: a price, "buy", "upgrade", "subscribe", "free trial", "100%", "looks real". It names no competitor.

### Pictures

| Picture | File | What it shows |
|---|---|---|
| Icon, 512 x 512 | `icon-512.png` | drawing 1, as in the app (D-1271) |
| Feature picture, 1024 x 500 | `feature-1024x500.png` | the icon, "Offcut", "Your recording, turned into finished shorts on your phone." ★ |
| Phone screenshots, 2 to 8, upright | `shot-1.png` … | Home; the editor with captions; B-roll; the list of shorts of a long video; the export's "ready" screen with Share; the account. No address bar, no "localhost", nothing private: the kit's own clip only |

## 2. Data safety

Google counts sending off the device as collecting. A provider that works only on our behalf is not "sharing".

**The first questions:** Does the app collect or share any of the required user data types? **Yes.** Is all of it encrypted in transit? **Yes.** Can users ask for their data to be deleted? **Yes**, at `<SITE>/delete-account`.

| Data type (Google's name) | What it is in Offcut | Collected | Shared | Processed ephemerally | Required or optional | Why |
|---|---|---|---|---|---|---|
| Personal info → Email address | the address a person signs in with | Yes | No | No | Required | Account management |
| Personal info → User IDs | the account's id | Yes | No | No | Required | Account management, App functionality |
| Audio → Voice or sound recordings | the sound of a video, sent to write its captions | Yes | No | **Yes** (kept by nobody after the request) | Required (captions on a phone always come from the cloud, AP-10) | App functionality |
| App activity → Other user-generated content | the words of the transcript, sent to plan the edit; what a person types on the wish card; the words of a stock search | Yes | No | **Yes** | Optional (the AI plan can be switched off) | App functionality |
| App activity → App interactions | the counts of exports and of AI use, kept with the account; anonymous usage events from a fixed list | Yes | No | No | Required | App functionality, Analytics |
| App info and performance → Diagnostics | stage timings and error codes among those anonymous events | Yes | No | No | Required | Analytics |
| Photos and videos | the video itself, its frames, the finished shorts | **No**: they never leave the phone | | | | |
| Financial info | nothing: the app has no way to pay | **No** | | | | |
| Location, Contacts, Messages, Files and docs, Calendar, Health, Web browsing, Device or other IDs | | **No** | | | | |

**Diagnostics is one row more than the plan's list (§11.3 step 6).** The anonymous events hold a random id kept on the phone, so they are not "anonymous" in Google's sense; declaring them is the safe answer. The founder may strike the row if Google's form reads otherwise at the Close.

**"Processed ephemerally" must stay true:** at our server (it keeps neither sound nor words) and at the captions provider (Groq or DeepInfra: neither keeps them after the request, as the privacy page says).

Nothing is sold. No ads. No data is used for tracking.

## 3. The other forms

| Form | Answer |
|---|---|
| Ads | No, the app has no ads |
| App access | **All or some functionality is restricted**: the app asks for a sign-in before a video is worked on. The way in for Google's reviewers is the founder's choice at the Close (D-1082); `console-steps.md`, step 9, has both |
| Content rating (the questionnaire) | Category: **Utility, Productivity, Communication or Other**. Violence, sexual content, bad language, drugs, gambling: **No** to all. Can users interact or exchange content inside the app? **No** (Share hands a finished file to another app; Offcut shows nobody else's content). Shares the user's location? **No**. Digital purchases? **No** |
| Target audience | **18 and over** only (recommended: it keeps the app out of Google's rules for children). The app does not appeal to children |
| News app, Health app, Financial features, Government app | No to each |
| Data deletion | In the app: Account → "Delete my account". On the web: `<SITE>/delete-account` |

## 4. The page for deleting an account

`<SITE>/delete-account`, in `web/src/copy/delete-account.ts` (★). It exists once the app's switch (`phone`) is on. Its words:

> **Delete your Offcut account.** Offcut is a video tool: a website, and an Android app of the same name. This page is for accounts of both. You do not need the app to delete your account.
>
> **Delete it yourself.** 1. Sign in to Offcut, in the app or on the website. 2. Open your account. 3. Choose to delete your account, and confirm. Your account is deleted at once.
>
> **Or ask us to delete it.** Write to (the contact address) from the email address of your account, and ask us to delete the account. We delete it within 30 days.
>
> **What is deleted.** Your email address, your plan and subscription status, your usage counts and your sign-ins are removed from our servers. Any subscription is cancelled at once, and you are signed out everywhere. This cannot be undone.
>
> **What is kept.** Dodo Payments, which handles payment, may keep its own billing records for tax reasons. Anonymous usage events hold no link to an account; we delete them after 90 days. Your videos are not on our servers. The videos that Offcut keeps on your own device stay there until you clear Offcut's data on that device: deleting the account does not remove them.

## 5. The note to the reviewer (production, step 12 of the sheet) ★

```text
Offcut is a video editor that runs in Chrome's engine on the phone (a Trusted Web Activity). It needs Android 12 or later, an up-to-date Chrome, and Qualcomm (Adreno) or ARM (Mali) graphics; please review on such a phone, for example a Pixel 6, 7, 8 or 9. Phones with Samsung's Xclipse graphics are excluded in the device catalogue, because Chrome does not yet enable WebGPU on them.
Sign-in is by an emailed link, with no password. The access details for review are in "App access".
The app has no purchases and shows no price.
```
