// V6.4 (D-587, F-10, P264): a short's parts, read from its assembly (play
// order, the index `EditState.part_removals` names): each part's span of the
// short's recording, what the parts list shows of it, and the removed parts
// as `buildTimeMap` takes them. Pure; the clip store holds the assembly
// beside the cuts (`ClipState.cuts.assembly`).

import type { Assembly, EditState, PartRole, Transcript } from "../gen/domain";
import type { RemovedParts } from "../workers/protocol";

/** How many words of a part its row shows before "…". */
export const PART_WORDS = 6;

/** A part's span of the short's recording, in ms. */
export type PartSpan = { start: number; end: number };

/** A row of the parts list. */
export type PartRow = {
  index: number;
  role: PartRole;
  span: PartSpan;
  /** Its first words as the captions show them (word edits applied, hidden words left out). */
  words: string;
  /** Its length, to the second (at least 1). */
  seconds: number;
  removed: boolean;
};

/** Each part's span of the recording: the parts end to end, as `Assembly::joins` places them. */
export function partSpans(assembly: Assembly): PartSpan[] {
  let at = 0;
  return assembly.parts.map((part) => {
    const start = at;
    at += part.src.end - part.src.start;
    return { start, end: at };
  });
}

/** The removed parts of `edit` that `assembly` has, ascending. */
export function removedOf(edit: EditState, assembly: Assembly): number[] {
  const count = assembly.parts.length;
  return [...new Set(edit.part_removals ?? [])].filter((n) => n >= 0 && n < count).sort((a, b) => a - b);
}

/** `buildTimeMap`'s `removedParts` for `edit` on a short of `assembly`; nothing for a clip or no removal. */
export function removedPartsOf(edit: EditState, assembly: Assembly | undefined): { removedParts?: RemovedParts } {
  if (assembly === undefined) {
    return {};
  }
  const parts = removedOf(edit, assembly);
  return parts.length === 0 ? {} : { removedParts: { assembly, parts } };
}

/** The first words in `span`, with `edits` applied; "…" when there are more. */
function firstWords(transcript: Transcript, edits: EditState["word_edits"], span: PartSpan): string {
  const shown: string[] = [];
  let more = false;
  const edited = new Map<number, string>(Object.entries(edits).map(([at, text]) => [Number(at), text]));
  transcript.words.forEach((word, i) => {
    if (word.start_ms < span.start || word.start_ms >= span.end) {
      return;
    }
    const text = edited.get(i) ?? word.text;
    if (text === "") {
      return;
    }
    if (shown.length < PART_WORDS) {
      shown.push(text);
    } else {
      more = true;
    }
  });
  return more ? `${shown.join(" ")}…` : shown.join(" ");
}

/** The parts list's rows (§12): role, first words, length, and whether each is removed. */
export function partRows(assembly: Assembly, transcript: Transcript, edit: EditState): PartRow[] {
  const removed = new Set(removedOf(edit, assembly));
  const spans = partSpans(assembly);
  return assembly.parts.flatMap((part, index) => {
    const span = spans[index];
    if (span === undefined) {
      return [];
    }
    return [
      {
        index,
        role: part.role,
        span,
        words: firstWords(transcript, edit.word_edits, span),
        seconds: Math.max(1, Math.round((span.end - span.start) / 1000)),
        removed: removed.has(index),
      },
    ];
  });
}

/** Whether `span` (recording time) lies inside one of the applied part removals `parts`. */
export function insideRemoved(span: PartSpan, parts: readonly PartSpan[]): boolean {
  return parts.some((p) => span.start >= p.start && span.end <= p.end);
}
