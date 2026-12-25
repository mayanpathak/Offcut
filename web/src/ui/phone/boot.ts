// App (docs/app §6.3): the first of the phone's own files, fetched by `main.tsx` on a phone only, before the app
// starts. No top-level `await` here or in `main.tsx`: this file imports from the entry's, which would be waiting for it.

/** Makes the page a phone's. If it throws, `main.tsx` starts the app as on any phone today. */
export function bootPhone(): void {
  // The words and the root are laid here from P459 on.
}
