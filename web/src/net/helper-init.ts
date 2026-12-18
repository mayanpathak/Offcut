// The fields of every request to the Offcut Helper (docs/link/linkimplementation.md D-784; the helper's contract,
// section 2). Apart from `helper-client.ts`, so that the download worker can use them without the client.

/** TypeScript does not know the field yet: it names the request as one to this computer. */
type LoopbackInit = RequestInit & { targetAddressSpace: "loopback" };

export function helperInit(init: RequestInit = {}): LoopbackInit {
  return {
    ...init,
    headers: { "X-Offcut-Helper": "1", ...(init.headers as Record<string, string> | undefined) },
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    targetAddressSpace: "loopback",
  };
}
