// V6.7 (v6.7implementation §6, D-724): the sound's worker entries, new
// entries only. `protocol.ts` is at its size limit, so the entries are
// declared here and merged into its worker interfaces; each later prompt adds
// its own (P337, P339, P344, P346, P350).

export {};

declare module "./protocol" {
  interface RenderWorkerApi {
    /** V6.7 (P332, D-732): the ids of the library this code ships, in its order (`offcut-plan`'s `music_library.rs`). */
    musicLibraryIds(): Promise<string[]>;
  }
}
