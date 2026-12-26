// V6.10 (v6.10implementation §10.1 to §10.3, §14): the words of the person's brand. Loaded only with `brand_kit` on.
// The founder approved them at CP 2 (2026-12-26). The colours' names (D-1156) and "or a big number" came after it.

export const brandForm = {
  title: "Your brand",
  /** A small mark beside the title, for everybody: the plan that exports it. */
  plan: "Creator",
  line: "Your colours, font and logo on every short.",
  colour: {
    main: "Main colour",
    second: "Second colour",
    secondHint: "For marked words and numbers in your captions.",
    mainFirst: "Choose a main colour first",
    none: "Not set",
    /** The colours by name, for whoever has no code (CP 2, Q3). */
    byName: (name: string) => `${name}: choose it by name`,
    named: { red: "Red", orange: "Orange", yellow: "Yellow", green: "Green", teal: "Teal", blue: "Blue", purple: "Purple", pink: "Pink" },
    /** Before the six characters of a colour. */
    sign: "#",
    /** The two controls of one colour, by what the colour is called. */
    pick: (name: string) => `${name}: choose it`,
    code: (name: string) => `${name}: its six characters`,
    remove: "Remove",
    removeNamed: (name: string) => `Remove ${name.toLowerCase()}`,
    exact: "Exact",
    drawn: "On your shorts",
    lifted: "Made lighter so that words stay readable.",
    neutral: "Black, white and grey are shown as white. Words in white do not stand out from the other words.",
    /** After it, while no second colour is set. */
    neutralHelp: "A second colour helps.",
    pale: "This colour is close to white. Coloured words will not stand out much.",
    wrong: "Six characters, 0 to 9 and A to F, like #1A73E8.",
  },
  font: {
    label: "Font",
    names: { modern: "Modern", heavy: "Heavy", narrow: "Narrow", comic: "Comic", slanted: "Slanted" },
    where: "Used for the opening title, most cards, and the captions of Clean, Bold, Glow and Type. The other styles keep their own.",
    letters:
      "Heavy, Narrow, Comic and Slanted have Western European letters only. A short with other letters, with the ₹ sign, or with a title or a big number too wide for the font, keeps Modern.",
  },
  logo: {
    label: "Logo",
    choose: "Choose a picture",
    change: "Change",
    remove: "Remove",
    removeNamed: "Remove logo",
    reading: "Reading your logo…",
    help: "PNG with a transparent background works best. PNG, JPEG or WebP, up to 5 MB.",
    opaque: "This picture has no transparent background, so it shows as a box.",
    onDark: "Your logo on a dark picture",
    onLight: "Your logo on a light picture",
    corner: "Corner",
    corners: { top_left: "Top left", top_right: "Top right" },
    show: "Show the logo",
    showHint: "It fades out while a card or big words need the place.",
    refused: {
      not_a_picture: "This file could not be read as a picture.",
      too_large: "This picture is over 5 MB.",
      svg: "SVG files are not supported. Save it as PNG.",
      no_room: "There is no room on this device to keep the logo.",
      failed: "This could not be saved on this device. Try again.",
    },
  },
  notSaved: "This could not be saved on this device. Try again.",
  notDrawn: "Your brand could not be drawn. It is as it was before.",
  removeAll: {
    button: "Remove my brand",
    ask: "Remove your colours, font and logo from every short?",
    yes: "Remove",
    no: "Cancel",
  },
  signedOut: { line: "Sign in to set your brand.", button: "Sign in" },
} as const;

/** §10.2: the switch of one short, in the Style tab only. */
export const brandSwitch = {
  label: "Use my brand",
  hint: "Off: this short keeps Offcut's own colours, font and no logo.",
} as const;

/** §10.3: beside Export, and after an export without its logo. */
export const brandExport = {
  free: "Your brand is exported on Creator.",
  noLogo: "Your logo could not be read, so this file was made without it. Choose your logo again in the Style tab.",
  /** On the list, after a batch; the last word is a link to Settings, and the full stop follows it. */
  noLogos: (count: number): string =>
    `${count === 1 ? "1 file was" : `${String(count)} files were`} made without your logo: it could not be read. Choose it again in `,
  settings: "Settings",
  stop: ".",
} as const;

/** §14: the row of "What leaves your device", and the privacy page's own words. */
export const brandPrivacy = {
  what: "Your logo, colours and font",
  leaves: "Never. They stay in this browser. Your logo is part of the videos you export.",
  updated: "Last updated 27 December 2026.",
  page: "Your logo, colours and font are kept in this browser only. They are never uploaded. When you export a video on Creator, your logo and colours are part of that video.",
} as const;
