// App (docs/app/appimplementation.md §4): what the phone's files may import beyond their layer, in the form of
// `eslint.control.js`; `eslint.layers.js` hands these on. Each edge is refused without its row, and each prompt that
// needs one adds it here. The start, the store and the boot need none: their layers allow what they import.

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function phonePolicies(to, fromFile) {
  return [
    // P476: the page and the workers follow one constant for HDR (D-1058).
    { from: fromFile("usecases", "phone-video.ts", "phone-video.test.ts"), allow: { to: to("workers", "media/phone-hevc.ts") } },
    // P476: both ways in ask whether HDR is taken, and whether this phone can play the file (D-1087).
    { from: fromFile("usecases", "import-clip.ts", "import-source.ts"), allow: { to: to("usecases", "phone-video.ts"), dependency: { specifiers: ["hdrOk", "phoneRefusal"] } } },
  ];
}
