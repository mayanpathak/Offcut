// App (docs/app P519): a section of one video counts its words and its times from its own start, so both are made anew when
// a section is cut out and when its plan is moved back. Here, because a number becomes a word's place or a time in `gen/`
// and in this folder only (TS §10.1); `usecases/plan-sections.ts` and its test are the readers.

import type { DurMs, EventId, TimeMs, WordIdx } from "../gen/domain";

export const wordPlace = (place: number): WordIdx => place as WordIdx;
export const timeAt = (ms: number): TimeMs => ms as TimeMs;
export const lengthOf = (ms: number): DurMs => ms as DurMs;
export const itemId = (place: number): EventId => String(place) as EventId;
