// App (docs/app P529a; AP-29, D-1272): the words of `/delete-account`, the address the store's listing gives for deleting an
// account without the app. It names Offcut, says how to ask and what is kept. Drafts until CP B (★). No price stands here.

export const deleteAccountWords = {
  title: "Delete your Offcut account",
  lead: "Offcut is a video tool: a website, and an Android app of the same name. This page is for accounts of both. You do not need the app to delete your account.",
  back: "Back to Offcut",
  /** On a phone the bar says where its arrow leads. */
  bar: "Offcut",
  self: {
    heading: "Delete it yourself",
    steps: ["Sign in to Offcut, in the app or on the website.", "Open your account.", "Choose to delete your account, and confirm."],
    after: "Your account is deleted at once.",
  },
  ask: {
    heading: "Or ask us to delete it",
    before: "Write to",
    after: "from the email address of your account, and ask us to delete the account. We delete it within 30 days.",
  },
  deleted: {
    heading: "What is deleted",
    body: "Your email address, your plan and subscription status, your usage counts and your sign-ins are removed from our servers. Any subscription is cancelled at once, and you are signed out everywhere. This cannot be undone.",
  },
  kept: {
    heading: "What is kept",
    items: [
      "Dodo Payments, which handles payment, may keep its own billing records for tax reasons.",
      "Anonymous usage events hold no link to an account. We delete them after 90 days.",
      "Your videos are not on our servers. The videos that Offcut keeps on your own device stay there until you clear Offcut's data on that device: deleting the account does not remove them.",
    ],
  },
} as const;
