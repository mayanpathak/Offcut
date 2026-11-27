// The long source being worked on (v6.1implementation §9.4, D-417, TS §43.8):
// idle → probing → extracting_audio → transcribing → transcribed. A drop on the
// long page may be gated (signed out, cloud unknown or off), rejected, or
// handed to the clip page (it goes back to idle). Either working stage pauses
// with a reason and continues where it left. After a reload, a source still
// extracting waits for its file; one transcribing continues without it. V6.4
// adds the states after `transcribed` (v6.4implementation §11.1, D-582, D-600,
// DECLARED CHANGE): a job started at the gate with `director` on, or "Make
// shorts from it" on a transcribed source, goes on to `directing`, then
// `copying_parts` (the file needed), `preparing_shorts` and `shorts_ready`;
// each working one pauses, fails, is cancelled and is restored after a reload.

import type { MachineDef } from "./transition";

export type SourceStatus =
  | "idle"
  | "probing"
  | "gated"
  | "rejected"
  | "extracting_audio"
  | "transcribing"
  | "paused"
  | "awaiting_file"
  | "transcribed"
  | "cancelled"
  | "failed"
  | "directing"
  | "copying_parts"
  | "preparing_shorts"
  | "shorts_ready";

export type SourceEvent =
  | "drop"
  | "gate"
  | "ungate"
  | "reject"
  | "hand_over"
  | "accept"
  | "audio_done"
  | "transcribed"
  | "pause"
  | "continue_audio"
  | "continue_transcribe"
  | "restore_audio"
  | "restore_transcribe"
  | "restore_transcribed"
  | "file_again"
  | "cancel"
  | "fail"
  | "retry_audio"
  | "retry_transcribe"
  | "reset"
  // V6.4 (D-582, D-600, D-601): the Director's stages.
  | "direct"
  | "directed"
  | "no_shorts"
  | "parts_copied"
  | "prepared"
  | "continue_directing"
  | "continue_copying"
  | "continue_preparing"
  | "restore_directing"
  | "restore_copying"
  | "restore_preparing"
  | "restore_shorts_ready"
  | "copy_again"
  | "keep_copied"
  | "retry_directing"
  | "retry_copying"
  | "retry_preparing";

// Absent on purpose: nothing is transcribed before its sound is written; a
// rejected or handed-over file starts no work; a paused job continues only to
// the stage it left (the use-case says which); `transcribed` ends V6.1. V6.4:
// nothing directs but from `transcribed` (D-600); a list with no short is
// `shorts_ready` at once (`no_shorts`); the file is asked for again only for
// copying (`awaiting_file`, then the same file or the shorts already kept: D-601).
export const SOURCE_MACHINE: MachineDef<SourceStatus, SourceEvent> = {
  idle: {
    drop: "probing",
    restore_audio: "awaiting_file",
    restore_transcribe: "transcribing",
    restore_transcribed: "transcribed",
    restore_directing: "directing",
    restore_copying: "awaiting_file",
    restore_preparing: "preparing_shorts",
    restore_shorts_ready: "shorts_ready",
  },
  probing: {
    gate: "gated",
    reject: "rejected",
    hand_over: "idle",
    accept: "extracting_audio",
    fail: "failed",
  },
  gated: { ungate: "probing", reset: "idle" },
  rejected: { reset: "idle" },
  extracting_audio: { audio_done: "transcribing", pause: "paused", cancel: "cancelled", fail: "failed" },
  transcribing: { transcribed: "transcribed", pause: "paused", cancel: "cancelled", fail: "failed" },
  paused: {
    continue_audio: "extracting_audio",
    continue_transcribe: "transcribing",
    cancel: "cancelled",
    fail: "failed",
    continue_directing: "directing",
    continue_copying: "copying_parts",
    continue_preparing: "preparing_shorts",
  },
  awaiting_file: { file_again: "extracting_audio", cancel: "cancelled", reset: "idle", copy_again: "copying_parts", keep_copied: "preparing_shorts" },
  transcribed: { reset: "idle", direct: "directing" },
  cancelled: { reset: "idle" },
  failed: {
    retry_audio: "awaiting_file",
    retry_transcribe: "transcribing",
    cancel: "cancelled",
    reset: "idle",
    retry_directing: "directing",
    retry_copying: "awaiting_file",
    retry_preparing: "preparing_shorts",
  },
  directing: { directed: "copying_parts", no_shorts: "shorts_ready", pause: "paused", cancel: "cancelled", fail: "failed" },
  copying_parts: { parts_copied: "preparing_shorts", pause: "paused", cancel: "cancelled", fail: "failed" },
  preparing_shorts: { prepared: "shorts_ready", pause: "paused", cancel: "cancelled", fail: "failed" },
  shorts_ready: { reset: "idle" },
};
