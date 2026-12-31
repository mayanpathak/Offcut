// App (docs/app §12): the words only a phone's own screens say. What a reused screen says differently on a phone is in
// `phone-overlay.ts`. No word of §12.5's list, and no price (AP-1). The founder reads them all at CP B.

export const phoneWords = {
  home: {
    title: "Offcut",
    account: "Account",
    record: "Record",
    choose: "Choose a video",
    limits: "Up to 45 minutes. English, one speaker.",
    /** Why Record and Choose stand still (D-1075). */
    busy: "Offcut is still working on your last video.",
    /** D-993. */
    lost: "Your recording is in your gallery. Tap Choose a video.",
    /** The page was closed or loaded again, and a single clip does not outlive it. */
    closedWorking: "Offcut was closed while it worked. Start it again.",
    closedOpen: "Offcut was closed, and your video with it. Choose it again.",
    yours: "Your shorts",
    opened: "Your video",
    seconds: (seconds: number): string => `${String(seconds)} ${seconds === 1 ? "second" : "seconds"}`,
    ready: "Ready",
    working: "Making your short",
    stopped: "Not finished",
    continue: "Continue",
    longTitle: "Your long video",
    longWorking: "Finding your shorts",
    longPaused: "Paused",
    longWaiting: "Waiting for you",
    shorts: (count: number): string => (count === 1 ? "1 short is ready" : `${String(count)} shorts are ready`),
    opening: "Opening your video",
    signIn: "Sign in to go on",
    connecting: "Connecting. This can take a minute.",
    sampleHead: "Made with Offcut",
    sampleTitle: "Captions, word by word",
    sampleBody: "Cuts, framing and visuals too, all added for you.",
    sample: "Try a sample",
    another: "Choose another video",
    tryAgain: "Try again",
    notNow: "Not now",
    chooseAgain: "You're signed in. Choose your video again.",
    noCaptions: {
      title: "Offcut could not make captions",
      body: "Check your connection and try again.",
    },
  },
  /** §12.1. */
  work: {
    keepOpen: "Keep Offcut open until it is done.",
    heard: (count: number): string => (count === 1 ? "1 word" : `${String(count)} words`),
    found: (count: number): string => (count === 1 ? "1 moment" : `${String(count)} moments`),
    cancelled: "Cancelled",
  },
  /** §12.2. */
  signIn: {
    title: "Sign in to start",
    noPassword: "We email you a link. No password.",
    captions: "Offcut sends the sound of your video to make captions. The video itself never leaves your phone.",
    privacy: "How your data is handled",
    send: "Email me a link",
    sentTitle: "Check your email",
    sent: (email: string): string => `We sent a link to ${email}. Open the link on this phone.`,
    again: "Send again",
    sentAgain: "Sent again.",
    other: "Use another email",
  },
  /** §12.3. */
  editor: {
    back: "Back",
    sheet: "Edit your short",
    frameBack: "One frame back",
    frameForward: "One frame forward",
    left: (left: string): string => `${left}, with watermark`,
  },
  /** §9.2: a word of the captions. */
  word: {
    title: "Fix this word",
    hide: "Hide",
    restore: "Restore",
    broll: "Add B-roll",
    next: "Next word",
    done: "Done",
  },
  /** §12.3a ★: B-roll in front. */
  broll: {
    button: "B-roll",
    /** Said after a tap on the end card (D-1245): it has no room on the button. */
    endCard: "Move back into the video.",
    /** The picker's first step: where the clip comes from. */
    choose: "Where the clip comes from",
    stock: "Stock",
    stockHint: "Free clips to search",
    own: "My clips",
    ownHint: "From your phone",
    /** A row in the Visuals tab, and its sheet (P500). */
    times: (from: string, to: string): string => `${from} to ${to}`,
    edit: "Edit",
    change: "Change clip",
    /** The timing (P499). */
    from: "From",
    to: "To",
    startEarlier: "Start one word earlier",
    startLater: "Start one word later",
    endEarlier: "End one word earlier",
    endLater: "End one word later",
    seconds: (ms: number): string => {
      const seconds = Math.round(ms / 100) / 10;
      return `${String(seconds)} ${seconds === 1 ? "second" : "seconds"}`;
    },
  },
  /** §9.3: the list of tracks; the brand (P488b). */
  style: { close: "Close the list", closeBrand: "Close your brand" },
  /** §12.3. */
  exporting: {
    title: "Exporting your short",
    preparing: "Getting ready",
    making: "Making the video",
    finishing: "Finishing",
    /** After "Stop", until the job has let go: up to ten seconds in an export's beginning. */
    stopping: "Stopping",
    /** D-1084: every export of such a phone. */
    size720: "720p",
    ready: "Your short is ready",
    megabytes: (mb: number): string => `${String(mb)} MB`,
    share: "Share",
    save: "Save to phone",
    saved: "Saved",
    /** A little after "Saved": Chrome may have asked where to save, and does not tell the page that it was cancelled. */
    saveAgain: "Save again",
    /** TE-76: a saved short is in the phone's gallery. */
    look: "Saved. Look in your gallery.",
    tooLarge: "This short is too large to share from here. Save it, then share it from your gallery.",
    done: "Done",
    /** In the editor after "Done": the way back to the file, while it is kept. */
    again: "Share or save it again.",
    failed: "The export stopped",
    failedBody: "Start it again.",
  },
  /** §8.6, D-1056: the shorts kept in the list, one after the other. */
  kept: {
    making: (n: number, of: number): string => `Short ${String(n)} of ${String(of)}`,
    ready: (n: number, of: number): string => `Short ${String(n)} of ${String(of)} is ready`,
    skip: "Skip this short",
    next: "Next short",
    finish: "Finish",
    /** Chrome may have asked where to save it, and says nothing of a "Cancel" (D-1093, D-1256). */
    saveAgain: (n: number): string => `Save short ${String(n)} again`,
    saved: (n: number): string => (n === 0 ? "No short was saved" : `${String(n)} ${n === 1 ? "short" : "shorts"} saved or shared`),
    failed: (n: number): string => `${String(n)} ${n === 1 ? "short" : "shorts"} could not be made.`,
    stopping: "Stopping",
  },
  sheet: {
    larger: "Show more of this panel",
    smaller: "Show more of the video",
  },
  /** §12.4 and §8.7: the account. ★, all of it. */
  account: {
    signIn: "Sign in",
    free: "Your plan: Free",
    creator: "Your plan: Creator",
    exportsLeft: (left: number, total: number): string => `${String(left)} of ${String(total)} exports left this month`,
    watermark: "Free exports carry a small watermark.",
    /** Inside the app, without a link (D-1239). */
    managed: "Plans are managed on Offcut's website. Go there to upgrade or cancel.",
    /** The fact alone: a phone has no place to mend it, and points nowhere. */
    pastDue: "Your last payment did not go through.",
    /** Back from paying (D-1238); the second sentence in the browser alone. */
    nowCreator: "You are on Creator now.",
    goBack: "Go back to the app.",
    download: "Download my data",
    /** Chrome may ask where to save the file, and does not tell the page what was answered. */
    dataReady: "Your file is ready. Your phone may ask where to save it.",
    remove: "Delete my account",
    ask: {
      title: "Delete your account?",
      body: "Any subscription is cancelled at once, you are signed out everywhere, and your email, plan and export counts are removed from our servers. The videos on this phone stay as they are. This cannot be undone.",
      yes: "Delete my account",
      no: "Keep my account",
    },
    deleted: "Your account is deleted. The videos on this phone stay as they are.",
  },
  /** §6.8c, §12.4 ★: `/plans`, in a phone's own browser alone. The prices are not here: they are the website's own words. */
  plans: {
    /** The link to it, in a phone's ordinary Chrome alone. */
    see: "See plans",
    title: "Offcut plans",
    creator: "Creator",
    holds: "No watermark and no monthly limit on exports, in up to 1080p where your phone can.",
    upi: "Paying by UPI? Your UPI app may show a limit of ₹15,000. You pay only the price shown here.",
    first: "Sign in first, then choose.",
    comeBack: "When you have opened the link, come back to this page and choose.",
    reading: "Looking up your plan…",
    again: "Try again",
    manage: "Manage or cancel",
  },
  /** §12.4: a limit that is used up, without a price. */
  usedUp: {
    exports: (total: number): string => `You have used this month's ${String(total)} free exports`,
    /** `day`: "1 January". */
    comeBack: (day: string): string => `They come back on ${day}.`,
    /** Inside the app, without a link: the sentence Google's own example has (D-1239). */
    goOn: "To go on now, go to Offcut's website to upgrade.",
    close: "Done",
  },
  /** §12.3b, §12.3c ★: a recording that stays whole. */
  oneVideo: {
    question: "What should this become?",
    one: "One video",
    oneSays: "The whole recording, edited as one.",
    shorts: "Shorts",
    shortsSay: "The best moments as separate shorts.",
    noRoom: "This phone does not have enough free space for one video. Free some space, or choose Shorts.",
    making: "Making your video",
    ready: "Your video is ready",
    failed: "Offcut could not finish this video.",
    chooseAgain: "Choose the video again",
    /** P524: under One video. The numbers are the person's own; no line without them, or with the AI off. */
    uses: (stylings: number, limit: number): string => `Uses about ${String(stylings)} of your ${String(limit)} stylings this month.`,
    newPlanUses: (stylings: number): string => `A new plan uses about ${String(stylings)} of your stylings.`,
    missing: "The AI did not reach part of this video. Make a new plan to try again.",
    /** What a screen reader calls the editor's sheet. */
    sheet: "Edit your video",
    /** P523: its export, where a short's screens say "short". */
    exporting: "Exporting your video",
    /** P525: what an export could not add, where the website says "the short" (`soundCopy.export`). */
    voiceAlone: "The music could not be added; the video was exported with the voice alone.",
    musicAlone: "The sound effects could not be added; the video was exported with its music.",
    tooLarge: "This video is too large to share from here. Save it, then share it from your gallery.",
    takes: (minutes: number): string => `This takes about ${String(minutes)} ${minutes === 1 ? "minute" : "minutes"}. Keep Offcut open.`,
  },
  /** §12.3c. */
  ask: {
    startOver: {
      title: "Start over?",
      body: "Your edits to this video are removed.",
      yes: "Start over",
      no: "Keep editing",
    },
    /** P505: from the list of shorts. */
    leaveList: {
      title: "Start over?",
      body: "This list of shorts closes. Save the ones you want to keep first.",
      yes: "Start over",
      no: "Keep the list",
    },
    stopExport: {
      title: "Stop the export?",
      body: "The export starts from the beginning next time.",
      yes: "Stop",
      no: "Keep going",
    },
    /** P507: while kept shorts are made. */
    stopKept: {
      title: "Stop here?",
      body: "What you saved stays in your gallery.",
      yes: "Stop",
      no: "Keep going",
    },
    newPlan: {
      title: "Make a new plan?",
      body: "The AI's choices are replaced. Your caption edits stay.",
      yes: "Make a new plan",
      no: "Cancel",
    },
    /** P523: one video takes minutes, and that is said before it starts. */
    exportVideo: {
      title: "Export your video?",
      body: "Keep Offcut open.",
      yes: "Export it",
      no: "Not now",
    },
    lastExport: {
      title: "This is your last free export this month",
      body: "They come back on the 1st.",
      yes: "Export it",
      no: "Not now",
    },
  },
} as const;
