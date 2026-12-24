// V6.9 (v6.9implementation §4): what this release's files may import, in the form of `eslint.layers.js`, which
// hands these on (`eslint.config.js` is at the line limit and takes everything from there). Each edge is refused
// without its row.

/** `to` and `fromFile` are `eslint.config.js`' own helpers. */
export function controlPolicies(to, fromFile) {
  return [
    // P440 (§6.4): a request with a wish has its own send. Of `request-shorts.ts` it takes the three helpers only
    // (the sending there stays private); whether to ask at all is `request-plan.ts`', as `request-shorts.ts` has it;
    // the meter's switch and what the device could not read of the typed line are their own files'.
    {
      from: fromFile("usecases", "ask-shorts.ts"),
      allow: [
        { to: to("usecases", "request-shorts.ts"), dependency: { specifiers: ["bodyBytes", "gateAllowance", "prefixHashOf"] } },
        { to: to("usecases", "request-plan.ts"), dependency: { specifiers: ["reasonNotToAsk"] } },
        { to: to("usecases", "read-meter.ts"), dependency: { specifiers: ["meterOn", "readMeter"] } },
        { to: to("usecases", "wish-text.ts"), dependency: { specifiers: ["wishRest"] } },
        // The part's sentences get their unit type where a cast to one is allowed: in workers/.
        { to: to("workers", "protocol-control.ts"), dependency: { specifiers: ["sentenceRange"] } },
      ],
    },
    // P440 (D-930, D-939): the first request's three branches, reached by a dynamic import under the flag.
    { from: fromFile("usecases", "direct-source.ts"), allow: { to: to("usecases", "ask-shorts.ts") } },
  ];
}
