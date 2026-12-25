// V6.9 P440 (D-912): `X-Offcut-Ask` on the wire. A request that is given its id carries it beside
// `X-Offcut-Source`; a request that is not given one has today's headers and no other.

import { describe, expect, it } from "vitest";

import { createHttp, type HttpDeps } from "./http";

const ID = "ab".repeat(32);
const SOURCE = "cd".repeat(32);

function setup() {
  const sent: Record<string, string>[] = [];
  const deps: HttpDeps = {
    fetch: (_url, init) => {
      sent.push({ ...(init?.headers as Record<string, string>) });
      return Promise.resolve(new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } }));
    },
    now: () => 0,
    sleep: () => Promise.resolve(),
    onLine: () => true,
  };
  return { http: createHttp(deps), sent };
}

describe("the ask id's header (P440)", () => {
  it("is sent when the request is given its id", async () => {
    const { http, sent } = setup();
    await http.request({ method: "POST", path: "/shorts", body: {}, source: SOURCE, ask: ID, retry: "none" });
    expect(sent[0]).toEqual({ "Content-Type": "application/json", "X-Offcut-Source": SOURCE, "X-Offcut-Ask": ID });
  });

  it("is left out otherwise: the headers are today's", async () => {
    const { http, sent } = setup();
    await http.request({ method: "POST", path: "/shorts", body: {}, source: SOURCE, retry: "none" });
    expect(sent[0]).toEqual({ "Content-Type": "application/json", "X-Offcut-Source": SOURCE });
  });
});
