# Offcut on Google Play: the founder's sheet for the Play Console

Each step says what to click and what to paste. The words to paste are in `listing.md`; the pictures and the two app files are on this computer:

- `C:/Users/Mayan/app-review/store/`: the icon, the feature picture, the screenshots.
- `C:/Users/Mayan/app-review/kit/release/`: `app-release.aab` (for Google Play) and `app-release.apk` (for the USB install), both signed with your upload key.

The Play Console moves its menus now and then. If a name below is not where the sheet says, type the **bold** words into the Console's search box.

**Before you start:** the pull request is merged, and `phone` is in the GitHub variable `OFFCUT_FEATURES_ON` (the Close, steps 2 and 4). The address for deleting an account exists only after that.

## 1. The account (done once)

1. Open `https://play.google.com/console` and sign in with the Google account that owns the developer account ($25, paid once).
2. If the Console still shows "Verify your identity" or "Verify your phone": finish these first. Google lets nothing be uploaded before them. It can take a few hours to five days.

## 2. Make the app

1. **Home → Create app.**
2. App name: `Offcut`. Default language: English (United States). **App**, not Game. **Free**.
3. Tick the two declarations, **Create app**.

"Free" here means the download costs nothing. It cannot be changed to paid later, and it does not need to be.

## 3. Take the USB app off your phone first

The Play version is signed by Google's key, and Android refuses to put one over the other.

1. On the phone: hold the **Offcut** icon → **Uninstall**. If there are two (the test app says "Offcut" too), remove both.
2. Your videos in Offcut are kept by Chrome, not by the app: they are still there afterwards.

## 4. Internal testing: the first upload

1. **Test and release → Testing → Internal testing → Create new release.**
2. The Console asks about **Play App Signing**: keep Google's choice (**Use Google-generated key**). Our key is only the upload key.
3. **Upload** `app-release.aab`.
4. Release name: `1.0.0 (1)`. Release notes: `First test version.`
5. **Next → Save and publish.**
6. **Testers** tab: make an email list, add your own address (and anybody else's), **Save**. Copy the **join link** and open it on the phone. The first link can take some hours to work.

Internal testing needs no review, no Data safety form and no way in for reviewers.

## 5. Give Claude Google's fingerprint

1. **Test and release → Setup → App signing** (or search **App signing**).
2. Under **App signing key certificate**, copy the line **SHA-256 certificate fingerprint**. It is public; it can be pasted into the chat.
3. Tell Claude: `Google's fingerprint: <the line>`. Claude adds it to the site's link file and opens a small pull request. Merge it.
4. Until that is live, the Play version opens with an address bar on top. After it: full screen.

## 6. Leave out the phones that cannot run Offcut

1. **Test and release → Reach and devices → Device catalog** (or search **Device catalog**).
2. **Manage exclusion rules → RAM:** exclude devices with **less than 4 GB**. The Console counts memory in MB, and a phone sold as "4 GB" is listed a little under 4,000. Choose the number so that 4 GB phones stay in and 3 GB phones go out: about 3,500 MB. (Not verified in the Console: look at how two phones you know are listed before you save.)
3. **Manage exclusion rules → System on Chip:** exclude each of Samsung's Xclipse chips. Search the list for these names and tick each: **Exynos 2200, Exynos 2400, Exynos 2400e, Exynos 2500, Exynos 2600, Exynos 1480, Exynos 1580, Exynos 1680**.
4. **Tablets and Chromebooks (added after the audit, P531):** in the same catalogue, filter by **Form factor: Tablet**, select all, **Exclude**; the same for **Chromebook**. Version 1 is made for phones: on a tablet the app would show the computer's page (with no price and no way to pay: the app hides them there too). (Not verified in the Console: if the catalogue has no such filter in your account, tell Claude what it shows.)
5. **Save.** The catalogue then says how many devices are left out.

If the Console has no rule for chips in your account: use the catalogue's search for each chip name, select all its devices, **Exclude**. This step is listed in the plan as "to verify in the Console": tell Claude what you saw.

When Chrome opens these chips, the rule is taken out again.

## 7. The store listing

**Grow users → Store presence → Main store listing** (or search **Main store listing**). From `listing.md`, section 1:

1. App name, Short description, Full description: paste.
2. **App icon:** `icon-512.png`. **Feature graphic:** `feature-1024x500.png`. **Phone screenshots:** `shot-1.png` to `shot-6.png`.
3. **Save.**
4. **Store settings:** Category **Video Players & Editors**; the tags; the contact email; the website.

## 8. App content (the forms)

**Policy and programs → App content** (or search **App content**). One line each, from `listing.md`, sections 2 and 3:

1. **Privacy policy:** paste the privacy address.
2. **Ads:** No.
3. **App access:** see step 9.
4. **Content ratings:** start the questionnaire, the contact email, the category, then the answers.
5. **Target audience:** 18 and over.
6. **Data safety:** answer row by row from the table. At the end the form shows a preview: it must name email address, user IDs, voice or sound recordings, other user-generated content, app interactions and diagnostics, and say "No data shared with third parties".
7. **Data deletion** (inside Data safety): the address `<SITE>/delete-account`. Open it once in a private window first: it must load without signing in.
8. **Government apps, Financial features, Health, News:** No.

## 9. The way in for Google's reviewers (needed for the closed test and for production, not for internal testing)

Google's reviewers cannot open a link in your mail, and Offcut shows nothing before the sign-in. Choose one (D-1082):

- **A. One sign-in made only for the reviewer (recommended).** A small server change, its own prompt after the merge, with its own tests and your yes. Google's rule asks for exactly this: details that work at any time and need no one-time code. Then in **App access**: "All or some functionality is restricted" → **Add instructions** → the review account's email and what to type.
- **B. A mailbox made only for review.** No change to the product. Make a new mailbox (for example a new Gmail), sign in to Offcut with it once. In **App access** → **Add instructions**: the mailbox's address and password, and this text: `Enter this email address in Offcut. A sign-in link arrives in this mailbox within a minute. Open it on the same phone.` **Try it yourself from a second phone first.** The review may still refuse it, which costs days.

Tell Claude which one.

## 10. The closed test

A new personal developer account must run a closed test before the public listing: **at least 12 testers, opted in for 14 days in a row**. A tester who leaves and comes back starts again.

1. **Test and release → Testing → Closed testing → Create track** (or use the track "Closed testing - Alpha").
2. **Create new release → Add from library:** the same `1.0.0 (1)`. **Save and publish**; this one goes through Google's review (usually a few days).
3. **Testers:** an email list with the twelve (better fifteen) addresses. Send each the join link. Each must open the link, tap **Become a tester**, and install Offcut from Google Play.
4. **Countries:** India, and wherever your testers are.
5. The Console's dashboard counts the testers and the days.

## 11. A new version of the app (only if the app's own package changes)

The app shows the website, so almost every change arrives without a new upload. A new upload is needed only when the icon, the name or the list of addresses changes. Then: Claude raises the version code, you run the signing command again, and upload the new `.aab` to the same track.

## 12. Production

1. After the 14 days: **Dashboard → Apply for production access**, and answer Google's questions about the test (how many testers, what you learned, what you changed).
2. When Google has said yes: **Test and release → Production → Create new release → Add from library.**
3. **Countries/regions:** choose them.
4. Paste the note to the reviewer (`listing.md`, section 5) into the review notes.
5. **Send for review.** Usually a week or less.
